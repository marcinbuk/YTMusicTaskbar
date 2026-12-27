// The helper for games that run as administrator (bridge/YTMHotkeys.exe) in its own test mode: it reads the settings,
// sends "previous" and "next" to port 26599 and tells with its exit code which of them were refused and which keys it watches.
//   node --test tests/hotkeys.test.mjs          Another build: set YTM_HOTKEYS_EXE=C:\path\to\YTMHotkeys.exe first
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { hmac } from "./bridge_harness.mjs";

const EXE = process.env.YTM_HOTKEYS_EXE || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "bridge", "YTMHotkeys.exe");
const SECRET = crypto.randomBytes(32).toString("hex");
const utf16 = (text) => Buffer.from(`\ufeff${text}`, "utf16le");

describe("the hotkeys program", { skip: process.platform !== "win32" && "needs Windows" }, () => {
  let tmp;
  let srv;
  const asked = [];

  before(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ytm-hotkeys-test-"));
    srv = http.createServer((req, res) => {
      const [sec, nonce, mac] = String(req.headers["x-ytm-auth"]).split(":");
      const ours = mac === hmac(SECRET, `ctl\n${req.method}\n${req.url}\n${sec}\n${nonce}`) && Math.abs(Date.now() / 1000 - Number(sec)) < 5;
      asked.push(`${req.method} ${req.url} at ${req.headers.host}`);
      res.writeHead(ours ? 200 : 403);
      res.end();
    });
    await new Promise((resolve, reject) => { srv.once("error", reject); srv.listen(26599, "127.0.0.1", resolve); });
  });
  after(() => { srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

  // A user folder of its own for each case; skins: where the settings are, skinPath: what Rainmeter.ini says
  const run = async (name, { skins, skinPath, keys = ["0x70", "0x71"], secret = SECRET } = {}) => {
    const home = path.join(tmp, name);
    const data = path.join(home, "Roaming", "Rainmeter");
    fs.mkdirSync(data, { recursive: true });
    if (secret) fs.writeFileSync(path.join(data, ".bridge_token"), `${secret}\r\n`);
    if (skinPath) fs.writeFileSync(path.join(data, "Rainmeter.ini"), utf16(`[Rainmeter]\r\nSkinPath=${skinPath(home)}\r\n`));
    if (skins) {
      const dir = path.join(home, skins, "YTMusicTaskbar", "@Resources");
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "Settings.inc"), utf16(`[Variables]\r\nPrevKey=${keys[0]}\r\nNextKey=${keys[1]}\r\n`));
    }
    const env = { ...process.env, APPDATA: path.join(home, "Roaming"), USERPROFILE: home };
    delete env.YTM_TOKEN_FILE;
    const child = spawn(EXE, ["--test-http"], { env, windowsHide: true, timeout: 15000 });
    const code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("exit", resolve); });
    return { refused: code & 3, prev: (code >> 8) & 255, next: code >> 16 };
  };
  const usual = "Documents\\Rainmeter\\Skins";
  const PAGE_KEYS = { refused: 0, prev: 0x21, next: 0x22 };
  const F1_F2 = { refused: 0, prev: 0x70, next: 0x71 };

  test("finds the settings where Rainmeter keeps the skins", async () => {
    asked.length = 0;
    assert.deepEqual(await run("defaults"), PAGE_KEYS, "no settings: Page Up and Page Down");
    assert.deepEqual(asked, ["POST /cmd?c=PREV at 127.0.0.1:26599", "POST /cmd?c=NEXT at 127.0.0.1:26599"]);
    const oneDrive = "OneDrive\\Dokumenty – Łódź\\Rainmeter\\Skins";
    assert.deepEqual(await run("onedrive", { skins: oneDrive, skinPath: (home) => `${home}\\${oneDrive}\\` }), F1_F2, "Documents inside OneDrive");
    assert.deepEqual(await run("variable", { skins: "Skins", skinPath: () => "%USERPROFILE%\\Skins" }), F1_F2, "a variable and no backslash at the end");
    assert.deepEqual(await run("usual", { skins: usual }), F1_F2, "no Rainmeter.ini: the usual folder");
    assert.deepEqual(await run("moved", { skins: usual, skinPath: () => "Z:\\none\\" }), F1_F2, "a skins folder without the widget");
  });

  test("signs what it sends, and sends nothing without the secret", async () => {
    asked.length = 0;
    assert.equal((await run("no secret", { secret: "" })).refused, 3);
    assert.equal((await run("damaged secret", { secret: SECRET.slice(1) })).refused, 3);
    assert.deepEqual(asked, []);
    assert.equal((await run("another secret", { secret: "0".repeat(64) })).refused, 3);
    assert.equal(asked.length, 2);
  });

  // The program sees the keys of administrator windows, and any program of the user can edit the settings
  test("watches only keys that nobody types with", async () => {
    const cases = {
      "PGDN,KEY:PgUp": [0x22, 0x21], "Home,END": [0x24, 0x23], "INS,DEL": [0x2d, 0x2e], "pause,scroll": [0x13, 0x91],
      "MEDIA_PREV,MEDIA_NEXT": [0xb1, 0xb0], "F13,F24": [0x7c, 0x87], "0xB3,2D": [0xb3, 0x2d], "OFF,": [0, 0],
      "A,0x41": [0, 0], "0x0D,0x20": [0, 0], "0x01,0x02": [0, 0], "0x100000021,0x10": [0, 0], "30,0x6F": [0, 0], "F0,F25": [0, 0],
    };
    for (const [keys, [prev, next]] of Object.entries(cases)) {
      const seen = await run(`keys ${prev} ${next} ${keys.length}`, { skins: usual, keys: keys.split(",") });
      assert.deepEqual([seen.prev, seen.next], [prev, next], keys);
    }
  });

  test("does not wait for a named pipe that pretends to be the settings", async (t) => {
    const pipe = `\\\\.\\pipe\\ytm-hotkeys-test-${process.pid}`;
    let opened = 0;
    const silent = net.createServer((s) => { opened++; s.on("error", () => {}); });
    await new Promise((resolve, reject) => { silent.once("error", reject); silent.listen(`${pipe}\\YTMusicTaskbar\\@Resources\\Settings.inc`, resolve); });
    t.after(() => silent.close());
    assert.deepEqual(await run("pipe", { skinPath: () => pipe }), PAGE_KEYS);
    assert.equal(opened, 1, "it did look there");
  });
});
