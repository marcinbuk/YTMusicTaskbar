// Who may talk to the bridge, and whom the bridge talks to. See bridge/ytm_auth.mjs and bridge/ytm_images.mjs.
//   node --test tests/bridge_auth.test.mjs
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { BRIDGE, control, fakeKodi, signed, sleep, startBridge, waitFor } from "./bridge_harness.mjs";
import { downloadImage, isPicture, isPublicAddress, publicImageUrl } from "../bridge/ytm_images.mjs";

const EXTENSION = "chrome-extension://pahklfafaclenfchmekchpddimkffmak";

// fetch does not let us choose the Host header, so this is a plain request. Resolves with the status code.
function ask(port, method, target, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method, path: target, headers, agent: false }, (res) => {
      res.resume();
      res.on("end", () => resolve(res.statusCode));
    });
    req.on("upgrade", (res, socket) => { socket.destroy(); resolve(res.statusCode); });
    req.on("error", reject);
    req.end();
  });
}

describe("the bridge and strangers", { concurrency: 4 }, () => {
  test("only a fresh request that is signed with this user's secret gets an answer", async (t) => {
    const b = await startBridge(t);
    const go = (sig, { method = "GET", target = "/status", ...headers } = {}) => ask(b.lockPort, method, target, { ...(sig && { "X-YTM-Auth": sig }), ...headers });
    const good = (opts) => signed(b.secret, "ctl", "GET", "/status", opts);

    assert.equal(await go(good()), 200);
    assert.equal(await go(good(), { Host: `localhost:${b.lockPort}` }), 200);

    assert.equal(await go(""), 403, "not signed");
    assert.equal(await go("", { "X-YTM-Bridge": "1" }), 403, "the header of older versions");
    assert.equal(await go(signed(crypto.randomBytes(32).toString("hex"), "ctl", "GET", "/status")), 403, "another secret");
    assert.equal(await go(signed(b.secret, "queue", "GET", "/status")), 403, "signed for the plugin");
    assert.equal(await go(signed(b.secret, "ctl", "POST", "/status")), 403, "signed for another method");
    assert.equal(await go(signed(b.secret, "ctl", "GET", "/kodi/rpc?method=JSONRPC.Version")), 403, "signed for another address");
    assert.equal(await go(good({ ageSec: 120 })), 403, "two minutes old");
    assert.equal(await go(good({ ageSec: -120 })), 403, "from the future");
    const once = good();
    assert.equal(await go(once), 200);
    assert.equal(await go(once), 403, "used a second time");

    // A web page: under its own name (DNS rebinding), or with the headers that browsers add
    assert.equal(await go(good(), { Host: `attacker.example:${b.lockPort}` }), 403);
    assert.equal(await go(good(), { Host: "127.0.0.1" }), 403);
    assert.equal(await go(good(), { Origin: "null" }), 403);
    assert.equal(await go(good(), { "Sec-Fetch-Site": "same-origin" }), 403);
  });

  test("a request that changes something has to be a POST, and Kodi's files and settings are not for reading", async (t) => {
    const kodi = await fakeKodi(t, { "JSONRPC.Version": { version: { major: 13 } } });
    const b = await startBridge(t, { env: { KODI_PORT: String(kodi.port) } });
    const go = (method, target) => ask(b.lockPort, method, target, { "X-YTM-Auth": signed(b.secret, "ctl", method, target) });
    for (const target of ["/cmd?c=NEXT", "/queue/save?title=x", "/kodi/pip", "/kodi/next", "/kodi/search/prompt", "/kodi/related/open?i=0", "/wnp/preview"]) {
      assert.equal(await go("GET", target), 405, target);
    }
    assert.equal(await go("POST", "/status"), 405);
    await waitFor(async () => (await b.status()).kodi.alive, 10000, "Kodi");
    assert.equal(await go("GET", "/kodi/rpc?method=JSONRPC.Version"), 200);
    for (const method of ["Files.GetDirectory", "Files.GetFileDetails", "Settings.GetSettingValue", "Player.Open"]) {
      assert.equal(await go("GET", `/kodi/rpc?method=${method}`), 400, method);
    }
    assert.deepEqual(kodi.calls.filter((c) => /^(Files|Settings|Player\.Open)/.test(c.method)), []);
  });

  test("Page Up and Page Down in games reach YouTube Music through the bridge", async (t) => {
    const b = await startBridge(t);
    await control(b, "/cmd?c=NEXT");
    await control(b, "/cmd?c=PREV");
    await waitFor(() => b.pear.of("/api/v1/next").length === 1 && b.pear.of("/api/v1/previous").length === 1, 3000, "both commands");
    await assert.rejects(control(b, "/cmd?c=DISLIKE"), /400/, "the other commands stay with the plugin's own channel");
  });

  test("the PowerShell windows sign their requests in the same way", async (t) => {
    const b = await startBridge(t);
    const script = [
      `. '${path.join(path.dirname(BRIDGE), "ytm_auth.ps1")}'`,
      `(Invoke-YtmBridge '/status' -Method GET -Port ${b.lockPort} | ConvertFrom-Json).pid`,
      `Invoke-YtmBridge ('/queue/save?title=' + [Uri]::EscapeDataString('Zażółć gęślą (100%) & + ? ''jaźń''') + '&fromCur=1') -Port ${b.lockPort}`,
      `try { Invoke-YtmBridge '/cmd?c=NOPE' -Port ${b.lockPort} } catch { [int]$_.Exception.InnerException.Response.StatusCode }`,
      "$env:YTM_TOKEN_FILE = 'missing'",
      `try { Invoke-YtmBridge '/status' -Method GET -Port ${b.lockPort} } catch { $_.Exception.Message }`,
    ];
    const env = { ...process.env, YTM_TOKEN_FILE: path.join(b.tmp, "Roaming", "Rainmeter", ".bridge_token") };
    const { stdout } = await promisify(execFile)("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script.join("; ")], { env, windowsHide: true });
    assert.deepEqual(stdout.trim().split(/\r?\n/), [String(b.child.pid), "OK", "400", "The bridge has not made its secret yet."]);
  });

  test("the popup's question about the version is answered to our extension only", async (t) => {
    const b = await startBridge(t, {
      setup(pear, { roaming }) {
        fs.writeFileSync(path.join(roaming, "Rainmeter", "ytm_dev_extensions.txt"), `# mine\r\n${"b".repeat(32)}\r\n`);
      },
    });
    const popup = (Origin, more = {}) => ask(b.lockPort, "GET", "/ext", {
      Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": crypto.randomBytes(16).toString("base64"), ...(Origin && { Origin }), ...more,
    });
    assert.equal(await popup(EXTENSION), 101);
    assert.equal(await popup(`chrome-extension://${"b".repeat(32)}`), 101, "a copy that the developer has added");
    assert.equal(await popup(`chrome-extension://${"a".repeat(32)}`), 403, "another extension");
    assert.equal(await popup("https://attacker.example"), 403);
    assert.equal(await popup("null"), 403);
    assert.equal(await popup(""), 403);
    assert.equal(await popup(EXTENSION, { Host: `attacker.example:${b.lockPort}` }), 403);
  });

  test("another program on the plugin's port learns nothing and cannot give commands", async (t) => {
    const b = await startBridge(t, { connected: false, setup: (pear, { queue }) => { queue.secret = "0".repeat(64); } });
    await waitFor(() => b.logText().includes("is not the widget's current plugin"), 10000, "the warning in the log");
    b.queue.send("CMD NEXT");
    await sleep(2500);
    assert.deepEqual(b.queue.msgs, []);
    assert.deepEqual(b.pear.of("/api/v1/next"), []);
    assert.deepEqual(b.wnp.frames, [], "without the plugin nobody can say whose port 8974 is");
    b.queue.secret = b.secret; // the real plugin is back
    await waitFor(() => b.queue.lastQueue() && b.wnp.frames.length, 10000, "the bridge to connect");
  });

  test("another program on the WebNowPlaying port learns nothing", async (t) => {
    const b = await startBridge(t, { connected: false, setup: (pear, { queue }) => { queue.wnpIsOurs = false; } });
    await waitFor(() => b.logText().includes("does not belong to Rainmeter"), 10000, "the warning in the log");
    b.wnp.peers.at(-1).send("777001 1 2");
    await sleep(1500);
    assert.deepEqual(b.wnp.frames, []);
    assert.deepEqual(b.pear.of("/api/v1/next"), []);
  });

  test("YouTube Music gets a fresh token with every request, and a refusal is written to the log", async (t) => {
    const b = await startBridge(t);
    assert.ok(b.pear.requests.length > 3);
    assert.equal(b.pear.refused, 0);

    const other = await startBridge(t, { connected: false, setup: (pear, { pearConfig }) => fs.writeFileSync(pearConfig, "{}") });
    await waitFor(() => other.logText().includes("YouTube Music refused this bridge"), 10000, "the refusal in the log");
    assert.equal((await other.status()).pear.alive, false);
  });

  test("a missing or damaged secret is replaced by the bridge", async (t) => {
    for (const damaged of [null, "", "not a secret"]) {
      let file;
      const b = await startBridge(t, {
        connected: false,
        setup(pear, { roaming }) {
          file = path.join(roaming, "Rainmeter", ".bridge_token");
          if (damaged === null) fs.rmSync(file);
          else fs.writeFileSync(file, damaged);
        },
      });
      const secret = await waitFor(() => fs.existsSync(file) && /^[0-9a-f]{64}$/.exec(fs.readFileSync(file, "utf8"))?.[0], 5000, "a new secret");
      assert.deepEqual(fs.readdirSync(path.dirname(file)).filter((f) => f.endsWith(".tmp")), []);
      b.secret = secret;
      assert.equal((await b.status()).pid, b.child.pid);
    }
  });
});

describe("pictures from addresses that others have chosen", () => {
  test("only the public internet over HTTPS", () => {
    for (const a of ["127.0.0.1", "0.0.0.0", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.100.1.1", "224.0.0.1", "255.255.255.255",
      "::", "::1", "::ffff:127.0.0.1", "fe80::1", "fd00::1", "ff02::1", "2002:7f00:1::", "64:ff9b::7f00:1", "localhost", ""]) {
      assert.equal(isPublicAddress(a), false, a);
    }
    for (const a of ["8.8.8.8", "142.250.1.1", "2a00:1450:401b::1"]) assert.equal(isPublicAddress(a), true, a);

    assert.equal(publicImageUrl("http://i.ytimg.com/vi/x/hqdefault.jpg").href, "https://i.ytimg.com/vi/x/hqdefault.jpg");
    for (const u of ["https://127.0.0.1/x.jpg", "https://2130706433/x.jpg", "https://0x7f.1/x.jpg", "https://[::1]/x.jpg", "https://[::ffff:192.168.1.1]/x.jpg",
      "http://192.168.1.1:8080/x.jpg", "http://example.com:26539/kodi/pip", "file:///C:/x.jpg", "\\\\server\\share\\x.jpg", "https://user:pw@example.com/x.jpg", "ftp://example.com/x.jpg", ""]) {
      assert.equal(publicImageUrl(u), null, u);
    }
  });

  test("a redirect is checked like the first address, and there is an end to them", async () => {
    const asked = [];
    const web = (answers) => async (url) => { asked.push(url.href); return answers[url.pathname] ?? { body: Buffer.from("picture") }; };
    assert.equal(String(await downloadImage("https://example.com/a", web({ "/a": { location: "/b" }, "/b": { location: "https://cdn.example.com/c" } }))), "picture");
    assert.deepEqual(asked.splice(0), ["https://example.com/a", "https://example.com/b", "https://cdn.example.com/c"]);
    assert.equal(await downloadImage("https://example.com/a", web({ "/a": { location: "https://127.0.0.1/kodi/pip" } })), null);
    assert.deepEqual(asked.splice(0), ["https://example.com/a"]);
    assert.equal(await downloadImage("https://example.com/a", web({ "/a": { location: "/a" } })), null);
    assert.equal(asked.length, 5);
  });

  test("a public name that leads to this PC is not connected to", async () => {
    assert.equal(await downloadImage("https://localhost/x.jpg"), null);
  });

  test("only a JPEG or PNG of a sensible size is passed on", () => {
    const u32 = (...values) => Buffer.concat(values.map((v) => { const b = Buffer.alloc(4); b.writeUInt32BE(v); return b; }));
    const png = (w, h) => Buffer.concat([u32(0x89504e47, 0x0d0a1a0a, 13), Buffer.from("IHDR"), u32(w, h, 0)]);
    // A long comment stands before the size, as in photos with a preview or a color profile
    const jpeg = (w, h) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xfe, 0xea, 0x62]), Buffer.alloc(60000), Buffer.from([0xff, 0xc2, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3])]);
    for (const make of [png, jpeg]) {
      for (const [w, h] of [[320, 180], [1, 1], [8192, 4096]]) assert.equal(isPicture(make(w, h)), true, `${make.name} ${w} x ${h}`);
      for (const [w, h] of [[60000, 60000], [8193, 1], [8192, 4097], [0, 100]]) assert.equal(isPicture(make(w, h)), false, `${make.name} ${w} x ${h}`);
    }
    for (const b of [null, Buffer.alloc(0), Buffer.from("GIF89a"), Buffer.from("<html></html>"), png(320, 180).subarray(0, 20), jpeg(320, 180).subarray(0, 5000)]) {
      assert.equal(isPicture(b), false, String(b).slice(0, 10));
    }
  });
});
