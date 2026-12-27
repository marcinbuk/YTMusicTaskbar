// The PiP add-on for Kodi and the bridge: signed requests, small files that are read with care, and Kodi's log.
//   node --test tests/kodi_addon.test.mjs          Needs Python 3; another one: set YTM_PYTHON=C:\path\to\python.exe first
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startBridge } from "./bridge_harness.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADDON = path.join(HERE, "..", "kodi", "script.ytmusictaskbar.pip");
const PYTHON = [process.env.YTM_PYTHON, "python", "python3"].find((exe) => exe && spawnSync(exe, ["-I", "-c", "print(1)"], { encoding: "utf8" }).stdout?.trim() === "1");

function addon(appdata, ...args) {
  const env = { ...process.env, APPDATA: appdata };
  delete env.YTM_TOKEN_FILE;
  const child = spawn(PYTHON, ["-I", "-B", "-X", "utf8", path.join(HERE, "kodi_addon.py"), ADDON, ...args], { env, windowsHide: true });
  let out = "";
  let err = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { err += d; });
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => (code === 0 ? resolve(JSON.parse(out)) : reject(new Error(`Python ended with ${code}: ${err}`))));
  });
}

function profile(t, secret = crypto.randomBytes(32).toString("hex")) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ytm-kodi-addon-"));
  fs.mkdirSync(path.join(dir, "Rainmeter"));
  if (secret) fs.writeFileSync(path.join(dir, "Rainmeter", ".bridge_token"), secret);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

describe("the Kodi add-on", { skip: !PYTHON && "needs Python 3", concurrency: 4 }, () => {
  test("the bridge accepts its request, and only with the user's secret", async (t) => {
    const b = await startBridge(t);
    const mine = path.join(b.tmp, "Roaming");
    assert.deepEqual((await addon(mine, "post", b.lockPort, "/kodi/next")).answer, [409, "not playing"]);
    assert.deepEqual((await addon(profile(t), "post", b.lockPort, "/kodi/next")).answer, [403, "forbidden"], "the secret of another user");
    assert.deepEqual((await addon(profile(t, ""), "post", b.lockPort, "/kodi/next")).answer, [0, ""], "nothing is sent without one");
  });

  test("another program on that port cannot hold it up, fill the memory or send it elsewhere", async (t) => {
    const seen = [];
    const serve = async (answer) => {
      const srv = net.createServer((s) => { s.on("error", () => {}); s.once("data", (d) => { seen.push(d.toString()); answer(s); }); });
      const port = await new Promise((r) => srv.listen(0, "127.0.0.1", () => r(srv.address().port)));
      t.after(() => srv.close());
      return port;
    };
    const dir = profile(t);
    const flood = Buffer.alloc(65536, "x");
    const cases = {
      endless: await serve((s) => { s.write("HTTP/1.1 200 OK\r\n\r\n"); const more = () => { while (!s.destroyed && s.write(flood)); }; s.on("drain", more); more(); }),
      dripping: await serve((s) => { s.write("HTTP/1.1 200 OK\r\n"); const timer = setInterval(() => s.write("X"), 300); s.on("close", () => clearInterval(timer)); }),
      redirect: await serve((s) => s.end("HTTP/1.1 302 Found\r\nLocation: http://127.0.0.1:1/\r\n\r\nOK")),
      right: await serve((s) => s.end("HTTP/1.1 200 OK\r\n\r\nOK")),
    };
    const got = Object.fromEntries(await Promise.all(Object.entries(cases).map(async ([name, port]) => [name, await addon(dir, "post", port, "/kodi/next")])));
    assert.ok(got.endless.answer[1].length <= 5120, `it has read ${got.endless.answer[1].length} bytes`);
    assert.equal(got.endless.next, false);
    assert.deepEqual(got.dripping.answer, [0, ""]);
    assert.ok(got.dripping.seconds < 4.5, `it waited ${got.dripping.seconds} s`);
    assert.deepEqual(got.redirect.answer, [302, "OK"]);
    assert.equal(got.redirect.next, false);
    assert.equal(got.right.next, true);
    const secret = fs.readFileSync(path.join(dir, "Rainmeter", ".bridge_token"), "utf8");
    assert.ok(seen.length >= 8 && seen.every((s) => /^POST \/kodi\/next HTTP\/1\.0\r\n/.test(s) && !s.includes(secret)), "the secret itself is never sent");
  });

  test("damaged or strange files of the bridge are ignored", async (t) => {
    const got = await addon(profile(t), "files");
    assert.deepEqual(got.good, ["Ą title", "Buffering 5%"]);
    assert.deepEqual(got.nothing, Array(11).fill(null));
    assert.equal(got.old, null);
    assert.deepEqual(got.separators, ["one\u2028two\u000bthree\u0085four", "S"], "only a real line break ends a line");
    assert.deepEqual(got.next, [true, "Episode 2"]);
    assert.deepEqual(got["no next"], Array(5).fill([false, ""]));
    assert.equal(got.forgotten, false);
    assert.deepEqual(got.folder, [false, ""]);
    assert.deepEqual(got["no profile"], [[false, ""], null, false]);
  });

  test("only Kodi's own line in the log counts as a reset of the graphics driver", async (t) => {
    const got = await addon(profile(t), "log");
    assert.deepEqual(got.real, [true, true]);
    assert.deepEqual(got["not one"], Array(7).fill(false));
  });
});
