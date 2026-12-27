// Who may talk to the queue plugin inside Rainmeter (plugins/src/YTMQueue.c), tested on its own server: the bridge with a
// signature, our browser extension from this Windows user, and nobody else. Also that no visitor can make the widget hang.
// tests/queue_plugin.tests.ps1 builds the program and runs this file:  YTM_QUEUE_SERVER=<exe> node --test tests/queue_server.mjs
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { freePort, hmac, signed, sleep, startBridge, waitFor, WsPeer } from "./bridge_harness.mjs";
import { list, player, startWorker, YT } from "./extension_harness.mjs";

const EXE = process.env.YTM_QUEUE_SERVER;
const STORE = "chrome-extension://pahklfafaclenfchmekchpddimkffmak";
const id = () => crypto.randomBytes(16).toString("hex");

// The plugin's server as a program of its own: q.say("...") sends it one line and gives back its answer
async function startPlugin(t, { ports = {}, secret = crypto.randomBytes(32).toString("hex") } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ytm-queue-server-"));
  const data = path.join(tmp, "Rainmeter");
  fs.mkdirSync(data);
  if (secret) fs.writeFileSync(path.join(data, ".bridge_token"), secret);
  const env = { ...process.env, APPDATA: tmp, TEMP: tmp, TMP: tmp };
  delete env.YTM_TOKEN_FILE;
  const child = spawn(EXE, [], { env, stdio: ["pipe", "pipe", "inherit"], windowsHide: true });
  const lines = readline.createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const q = {
    tmp, data, secret, child,
    port: ports.queue || await freePort(),
    browserPort: ports.browser || await freePort(),
    wnpPort: ports.wnp || await freePort(),
    bridgePort: ports.bridge || await freePort(),
    say: async (line) => {
      const watchdog = setTimeout(() => child.kill(), 15000);
      child.stdin.write(`${line}\n`);
      const answer = await lines.next();
      clearTimeout(watchdog);
      assert.ok(!answer.done, `the program hangs or has ended: ${line}`);
      return answer.value;
    },
    numbers: async (line) => (await q.say(line)).split(" ").map(Number),
    state: async () => {
      const [bridge, browser, songs, browserSongs, slots, browserSlots] = await q.numbers("state");
      return { bridge, browser, songs, browserSongs, slots, browserSlots };
    },
  };
  t.after(async () => {
    const exited = new Promise((r) => child.once("exit", r));
    if (child.exitCode === null) { child.stdin.end(); await exited; }
    assert.equal(child.exitCode, 0, "the program did not crash");
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  q.start = () => q.say(`start ${q.port} ${q.browserPort} ${q.wnpPort} ${q.bridgePort}`);
  assert.equal(await q.start(), "ok");
  return q;
}

// One request, written by hand; gives back the answer and, after "101", the open WebSocket with the messages it got so far
function ask(t, port, target, headers = {}, method = "GET") {
  return new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString("base64");
    const socket = net.connect(port, "127.0.0.1", () => {
      const all = { Host: `127.0.0.1:${port}`, "Sec-WebSocket-Key": key, ...headers };
      const text = Object.entries(all).filter(([, v]) => v !== null).map(([k, v]) => `${k}: ${v}\r\n`).join("");
      socket.write(`${method} ${target} HTTP/1.1\r\n${text}\r\n`);
    });
    t.after(() => socket.destroy());
    let buf = Buffer.alloc(0);
    const parse = () => {
      const end = buf.indexOf("\r\n\r\n");
      if (end < 0) return { status: 0 };
      const [first, ...rest] = buf.subarray(0, end).toString("latin1").split("\r\n");
      const answer = Object.fromEntries(rest.map((l) => [l.slice(0, l.indexOf(":")).toLowerCase(), l.slice(l.indexOf(":") + 1).trim()]));
      return { status: Number(first.split(" ")[1]), headers: answer, key, socket, msgs: [], rest: buf.subarray(end + 4) };
    };
    const onData = (part) => {
      buf = Buffer.concat([buf, part]);
      const res = parse();
      if (res.status !== 101) return;
      socket.off("data", onData);
      res.ws = new WsPeer(socket, res.rest, (m) => res.msgs.push(m));
      resolve(res);
    };
    socket.on("data", onData);
    socket.on("error", reject);
    socket.on("close", () => { const res = parse(); resolve({ ...res, body: res.rest?.toString("latin1") }); });
  });
}

const asBridge = (t, q, headers = {}, target = "/") => ask(t, q.port, target, { "X-YTM-Auth": signed(q.secret, "queue", "GET", target), ...headers });
const asExtension = (t, q, headers = {}, target = "/") => ask(t, q.browserPort, target, { Origin: STORE, ...headers });
const firstMessage = (res, n = 1) => waitFor(() => res.msgs.length >= n && res.msgs[n - 1], 3000, "a message from the plugin");
const binary = (ws, body) => {
  const head = Buffer.alloc(4);
  head.writeUInt16BE(0x827e, 0);
  head.writeUInt16BE(body.length, 2);
  ws.socket.write(Buffer.concat([head, body]));
};

describe("the server of the queue plugin", { concurrency: 6 }, () => {
  test("port 8976 opens only for a signed request, and the answer is signed as well", async (t) => {
    const q = await startPlugin(t);
    const ok = await asBridge(t, q);
    assert.equal(ok.status, 101);
    assert.equal(ok.headers["sec-websocket-accept"], crypto.createHash("sha1").update(`${ok.key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64"));
    assert.equal(ok.headers["x-ytm-auth"], hmac(q.secret, `queue-server\n${ok.key}`));
    assert.equal(await firstMessage(ok), "GET");
    ok.ws.send("QUEUE\n0\t1\t3:20\tSupersonic\tOasis\t\n1\t0\t4:01\tHome\tB\t");
    await waitFor(async () => (await q.state()).songs === 2, 3000, "the songs");

    const sign = (...a) => signed(q.secret, ...a);
    const once = sign("queue", "GET", "/");
    assert.equal((await asBridge(t, q, { "X-YTM-Auth": once })).status, 101);
    const refused = {
      "no signature": { "X-YTM-Auth": null },
      "another secret": { "X-YTM-Auth": signed("0".repeat(64), "queue", "GET", "/") },
      "a signature used before": { "X-YTM-Auth": once },
      "an old one": { "X-YTM-Auth": sign("queue", "GET", "/", { ageSec: 90 }) },
      "one from the future": { "X-YTM-Auth": sign("queue", "GET", "/", { ageSec: -90 }) },
      "one for the bridge": { "X-YTM-Auth": sign("ctl", "GET", "/") },
      "one for another path": { "X-YTM-Auth": sign("queue", "GET", "/wnp?port=1") },
      "one for another method": { "X-YTM-Auth": sign("queue", "POST", "/") },
      "a cut one": { "X-YTM-Auth": sign("queue", "GET", "/").slice(0, -1) },
      "a web page": { Origin: "null" },
      "the extension": { Origin: STORE },
      "another host name": { Host: `rebind.example:${q.port}` },
      "another port": { Host: "127.0.0.1:80" },
      "a short key": { "Sec-WebSocket-Key": "abc" },
    };
    for (const [what, headers] of Object.entries(refused)) assert.equal((await asBridge(t, q, headers)).status, 403, what);
    assert.equal((await asBridge(t, q, { Host: `LocalHost:${q.port}` })).status, 101);
  });

  test("without the secret file nobody gets in", async (t) => {
    const q = await startPlugin(t, { secret: "" });
    assert.equal((await ask(t, q.port, "/", { "X-YTM-Auth": signed("", "queue", "GET", "/") })).status, 403);
    assert.equal((await asExtension(t, q)).status, 101, "an extension of before 1.3 still works");
    const res = await asExtension(t, q, {}, `/v2?id=${id()}&n=${id()}&new=1`);
    assert.equal(await firstMessage(res), "HELLO none");
  });

  test("port 8975 opens only for our extension", async (t) => {
    const q = await startPlugin(t);
    const ok = await asExtension(t, q);
    assert.equal(ok.status, 101);
    assert.equal(await firstMessage(ok), "GET", "version 1.2.1 of the extension waits for this");
    const other = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";
    for (const Origin of ["null", "https://evil.example", "http://127.0.0.1", "file://", other, `${STORE}.evil.example`, `https://x/?${STORE}`, "", null]) {
      assert.equal((await asExtension(t, q, { Origin })).status, 403, `Origin: ${Origin}`);
    }
    assert.equal((await asExtension(t, q, { Host: "rebind.example" })).status, 403);
    fs.writeFileSync(path.join(q.data, "ytm_dev_extensions.txt"), `\ufeff# mine\r\n${other.slice(-32)}\r\n`);
    assert.equal((await asExtension(t, q, { Origin: other })).status, 101, "a copy from a folder that the user has added");
    assert.equal((await asExtension(t, q, { Origin: null, "Sec-WebSocket-Key": null })).status, 204, "is the widget running?");
    assert.equal((await ask(t, q.browserPort, "/", { "Sec-WebSocket-Key": null }, "DELETE")).status, 403);
  });

  test("the extension gets a key at the first meeting and recognizes the widget by it", async (t) => {
    const q = await startPlugin(t);
    const me = id();
    const key = hmac(q.secret, `ext\n${me}`);
    const n1 = id();
    const first = await asExtension(t, q, {}, `/v2?id=${me}&n=${n1}&new=1`);
    assert.equal(await firstMessage(first), `HELLO ${hmac(key, `hello\n${n1}`)} ${key}`);
    assert.equal(await firstMessage(first, 2), "GET");
    const n2 = id();
    const later = await asExtension(t, q, {}, `/v2?id=${me}&n=${n2}`);
    assert.equal(await firstMessage(later), `HELLO ${hmac(key, `hello\n${n2}`)}`, "the key is not sent again");
    for (const bad of ["/v2", `/v2?id=${me}`, `/v2?id=${me}&n=xyz`, `/v2?id=${me}&n=${n2}&new=2`, `/v2?id=${me.toUpperCase()}&n=${n2}`]) {
      assert.equal((await asExtension(t, q, {}, bad)).status, 403, bad);
    }
  });

  test("it says whether the WebNowPlaying port belongs to this Rainmeter", async (t) => {
    const strangers = net.createServer((s) => s.on("error", () => {}));
    const strangePort = await new Promise((r) => strangers.listen(0, "127.0.0.1", () => r(strangers.address().port)));
    t.after(() => strangers.close());
    const check = async (q) => {
      const s = net.connect(q.wnpPort, "127.0.0.1");
      t.after(() => s.destroy());
      await new Promise((resolve, reject) => { s.on("connect", resolve); s.on("error", reject); });
      const target = `/wnp?port=${s.localPort}`;
      const sig = signed(q.secret, "queue", "GET", target);
      const res = await asBridge(t, q, { "X-YTM-Auth": sig, "Sec-WebSocket-Key": null }, target);
      assert.equal(res.status, 200);
      const ext = await asExtension(t, q);
      ext.ws.send("WNPCHECK");
      const seen = await firstMessage(ext, 2);
      s.destroy();
      return { bridge: res.body === hmac(q.secret, `wnp\nOK\n${sig.split(":")[1]}`), body: res.body, extension: seen };
    };
    const own = await startPlugin(t);
    assert.equal(await own.say("wnp"), "ok");
    const mine = await check(own);
    assert.equal(mine.bridge, true);
    assert.equal(mine.extension, "WNPCHECK 1");
    const wrong = await asBridge(t, own, { "Sec-WebSocket-Key": null }, "/wnp?port=1");
    assert.equal(wrong.body, "NO", "a connection that does not exist");
    const target = "/wnp?port=1";
    assert.equal((await ask(t, own.port, target, { "Sec-WebSocket-Key": null })).status, 403, "only for the bridge");

    const other = await startPlugin(t, { ports: { wnp: strangePort } });
    const theirs = await check(other);
    assert.equal(theirs.bridge, false);
    assert.equal(theirs.body, "NO");
    assert.equal(theirs.extension, "WNPCHECK 0");
  });

  test("slow and silent visitors are sent away and do not keep the others out", async (t) => {
    const q = await startPlugin(t);
    const from = Date.now();
    const gone = (s) => new Promise((r) => { s.on("error", () => {}); s.on("close", () => r(Date.now() - from)); });
    const drip = net.connect(q.port, "127.0.0.1");
    const timer = setInterval(() => drip.write("G"), 200);
    const silent = Array.from({ length: 12 }, () => net.connect(q.port, "127.0.0.1"));
    t.after(() => { clearInterval(timer); for (const s of [drip, ...silent]) s.destroy(); });
    const times = Promise.all([drip, ...silent].map(gone));
    assert.equal((await asBridge(t, q)).status, 101, "the bridge gets in meanwhile");
    const more = Array.from({ length: 10 }, () => net.connect(q.port, "127.0.0.1"));
    t.after(() => { for (const s of more) s.destroy(); });
    await sleep(500);
    assert.ok((await q.state()).slots <= 16, "no more than 16 connections at once");
    const slowest = Math.max(...await times);
    assert.ok(slowest < 5000, `everybody without a request is gone after ${slowest} ms`);
    await waitFor(async () => (await q.state()).slots === 1, 5000, "only the bridge to be left");
  });

  test("a visitor who never reads cannot stop the widget from being drawn", async (t) => {
    const q = await startPlugin(t);
    const res = await asBridge(t, q);
    res.socket.pause();
    res.socket.on("error", () => {});
    const ping = Buffer.alloc(4 + 100 * 102);
    for (let i = 0; i < 100; i++) { ping[i * 102] = 0x89; ping[i * 102 + 1] = 100; }
    let sending = true;
    t.after(() => { sending = false; });
    (async () => { while (sending && !res.socket.destroyed) { if (!res.socket.write(ping.subarray(0, 10200))) await sleep(1); } })();
    const [worst] = await q.numbers("ui 4000");
    sending = false;
    assert.ok(worst <= 600, `drawing waited for ${worst} ms`);
    assert.equal((await asBridge(t, q)).status, 101, "and a new connection works");
  });

  test("a key is pressed in the browser only after a click on the PiP button, once", async (t) => {
    const q = await startPlugin(t);
    const ext = await asExtension(t, q);
    ext.ws.send("PIP_NEED_KEY 1");
    assert.deepEqual(await q.numbers("keys"), [0], "nobody has clicked");
    await q.say("click");
    await waitFor(() => ext.msgs.includes("TOGGLEPIP"), 3000, "TOGGLEPIP");
    ext.ws.send("PIP_NEED_KEY 0");
    assert.deepEqual(await q.numbers("keys"), [1]);
    ext.ws.send("PIP_NEED_KEY 0");
    assert.deepEqual(await q.numbers("keys"), [0], "one click, one time");
    await q.say("click");
    await sleep(3100);
    ext.ws.send("PIP_NEED_KEY 0");
    assert.deepEqual(await q.numbers("keys"), [0], "too late");
  });

  test("only real pictures of a sensible size become covers", async (t) => {
    const q = await startPlugin(t);
    const res = await asBridge(t, q);
    const sized = (w, h) => {
      const sof = Buffer.from([0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
      return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0]), sof, Buffer.alloc(40)]);
    };
    const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"), Buffer.from([0, 0, 0, 120, 0, 0, 0, 120]), Buffer.alloc(30)]);
    const pictures = {
      aaaaaaa1: sized(120, 120), aaaaaaa2: png, aaaaaaa3: Buffer.from("<html>not a picture at all, but long enough</html>"),
      aaaaaaa4: sized(60000, 60000), aaaaaaa5: sized(0, 10), "../../x1": sized(120, 120), aaaaaaa6: sized(120, 120).subarray(0, 12),
      aaaaaaa7: sized(544, 544),
    };
    for (const [name, body] of Object.entries(pictures)) binary(res.ws, Buffer.concat([Buffer.from(name), body]));
    const dir = path.join(q.tmp, "YTMQueueCovers");
    await waitFor(() => fs.existsSync(path.join(dir, "aaaaaaa7.jpg")), 3000, "the last cover");
    assert.deepEqual(fs.readdirSync(dir).sort(), ["aaaaaaa1.jpg", "aaaaaaa2.jpg", "aaaaaaa7.jpg"]);
    assert.deepEqual(fs.readFileSync(path.join(dir, "aaaaaaa1.jpg")), pictures.aaaaaaa1);
  });

  test("no more than 600 covers a minute", async (t) => {
    const q = await startPlugin(t);
    const res = await asBridge(t, q);
    const body = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 120, 0, 120, 3]), Buffer.alloc(40)]);
    for (let i = 0; i < 700; i++) binary(res.ws, Buffer.concat([Buffer.from(i.toString(16).padStart(8, "0")), body]));
    res.ws.send("QUEUE\n0\t1\t3:20\tlast\tA\t");
    await waitFor(async () => (await q.state()).songs === 1, 20000, "all of them to be read");
    assert.equal(fs.readdirSync(path.join(q.tmp, "YTMQueueCovers")).length, 600);
  });

  test("the widget can be closed in the middle of the traffic, and started again", async (t) => {
    const q = await startPlugin(t);
    const songs = `QUEUE\n${Array.from({ length: 400 }, (_, i) => `${i}\t0\t3:20\tSong ${i}\tSomebody\t`).join("\n")}`;
    for (let round = 0; round < 3; round++) {
      const all = [];
      for (let i = 0; i < 6; i++) all.push(await asBridge(t, q).catch(() => null), await asExtension(t, q).catch(() => null));
      let busy = true;
      const work = all.filter((r) => r?.ws).map(async (r) => { while (busy && !r.ws.closed) { r.ws.send(songs); await sleep(1); } });
      await sleep(150);
      const [ms, pinned] = await q.numbers("stop");
      busy = false;
      await Promise.all(work);
      assert.ok(ms < 1500, `closing took ${ms} ms`);
      assert.equal(pinned, 0, "every thread has ended");
      assert.equal(await q.start(), "ok");
    }
    assert.equal((await asBridge(t, q)).status, 101);
  });

  test("the buttons of the widget send signed requests to the bridge", async (t) => {
    const seen = [];
    const srv = http.createServer((req, res) => { seen.push(req); res.end("ok"); });
    const port = await new Promise((r) => srv.listen(0, "127.0.0.1", () => r(srv.address().port)));
    t.after(() => { srv.closeAllConnections(); srv.close(); });
    const q = await startPlugin(t, { ports: { bridge: port } });
    for (const bad of ["kodi/pip", "/kodi/related/open?i=#Pick#", "/kodi/pip HTTP/1.1", "/kodi/related/tab?t=a&b", "/x\"y", "http://evil.example/", `/${"a".repeat(250)}`]) await q.say(`run ${bad}`);
    await q.say("run /kodi/related/open?i=3");
    await q.say("run /kodi/related/scroll?d=-3");
    await waitFor(() => seen.length >= 2, 3000, "the requests");
    await sleep(100);
    assert.deepEqual(seen.map((r) => r.url).sort(), ["/kodi/related/open?i=3", "/kodi/related/scroll?d=-3"]);
    for (const r of seen) {
      const [sec, nonce, mac] = r.headers["x-ytm-auth"].split(":");
      assert.equal(mac, hmac(q.secret, `ctl\nPOST\n${r.url}\n${sec}\n${nonce}`));
      assert.ok(Math.abs(Date.now() / 1000 - Number(sec)) < 5);
      assert.equal(r.method, "POST");
      assert.equal(r.headers.host, `127.0.0.1:${port}`);
    }
  });

  test("the real bridge and the real plugin accept each other", async (t) => {
    let q;
    const ports = { queue: await freePort(), wnp: await freePort() };
    const b = await startBridge(t, {
      connected: false,
      env: { QUEUE_PORT: String(ports.queue), WNP_PORT: String(ports.wnp) },
    });
    q = await startPlugin(t, { ports: { ...ports, bridge: b.lockPort }, secret: b.secret });
    assert.equal(await q.say("wnp"), "ok");
    await waitFor(async () => (await q.state()).songs === 3, 20000, "the queue of YouTube Music in the plugin");
    assert.doesNotMatch(b.logText(), /not the widget's current plugin|does not belong to Rainmeter/);
    await q.say("run /cmd?c=NEXT");
    await waitFor(() => b.pear.of("/api/v1/next").length === 1, 5000, "the next song");
  });

  test("the real extension and the real plugin recognize each other", async (t) => {
    const q = await startPlugin(t);
    assert.equal(await q.say("wnp"), "ok");
    const ports = { 8975: q.browserPort, 8974: q.wnpPort };
    const opened = [];
    class BrowserSocket extends WebSocket {
      constructor(url) {
        const to = new URL(url);
        opened.push(to.port);
        to.port = ports[to.port];
        super(to, { headers: { Origin: STORE } });
      }
    }
    const w = await startWorker(t, { WebSocket: BrowserSocket, realTime: true, meet: false });
    const yt = w.openTab("11", YT, 1);
    yt.say(player("YouTube", "Song"));
    yt.say(list("YouTube", "Song", "Next"));
    const songs = (plugin) => waitFor(async () => (await plugin.state()).browserSongs === 2, 8000, "the songs of the tab in the plugin");
    const pairing = async () => (await w.popup({ event: "getBridgeStatus" })).pairing;
    await songs(q);
    const { id: me, key } = w.store.ytmPairing;
    assert.equal(key, hmac(q.secret, `ext\n${me}`));
    await q.say("click");
    await waitFor(() => yt.asked("togglePip").length === 1, 3000, "the click on the PiP button");
    await waitFor(() => opened.includes("8974"), 3000, "WebNowPlaying, once the plugin has said that it is its own");

    await q.say("stop");
    await sleep(100);
    assert.equal(await q.start(), "ok");
    await songs(q);
    assert.equal(await pairing(), "ok", "the widget was started again");

    await q.say("stop");
    const other = await startPlugin(t, { ports: { browser: q.browserPort } });
    await waitFor(async () => (await pairing()) === "changed", 8000, "the extension to notice that this is another widget");
    assert.equal((await other.state()).browserSongs, 0, "it gets nothing");
    await w.popup({ event: "pairAgain" });
    await songs(other);
    assert.equal(await pairing(), "ok");
  });
});
