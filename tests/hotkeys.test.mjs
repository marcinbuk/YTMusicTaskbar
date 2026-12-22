// The helper for games that run as administrator (bridge/YTMHotkeys.exe) in its own test mode: it reads the settings,
// sends "previous" and "next" to port 26599 and says with its exit code what went wrong (4 and 8: other keys than Page Up/Down).
//   node --test tests/hotkeys.test.mjs          Another build: set YTM_HOTKEYS_EXE=C:\path\to\YTMHotkeys.exe first
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const EXE = process.env.YTM_HOTKEYS_EXE || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "bridge", "YTMHotkeys.exe");
const OTHER_KEYS = 4 | 8;
const utf16 = (text) => Buffer.from(`\ufeff${text}`, "utf16le");

test("the hotkeys program finds the settings where Rainmeter keeps the skins", { skip: process.platform !== "win32" && "needs Windows" }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ytm-hotkeys-test-"));
  const asked = [];
  const srv = http.createServer((req, res) => { asked.push(`${req.method} ${req.url}`); res.end(); });
  await new Promise((resolve, reject) => { srv.once("error", reject); srv.listen(26599, "127.0.0.1", resolve); });
  t.after(() => { srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

  // A user folder of its own for each case; skins: where the settings are, skinPath: what Rainmeter.ini says
  const run = async (name, { skins, skinPath }) => {
    const home = path.join(tmp, name);
    const ini = path.join(home, "Roaming", "Rainmeter");
    fs.mkdirSync(ini, { recursive: true });
    if (skinPath) fs.writeFileSync(path.join(ini, "Rainmeter.ini"), utf16(`[Rainmeter]\r\nSkinPath=${skinPath(home)}\r\n`));
    if (skins) {
      const dir = path.join(home, skins, "YTMusicTaskbar", "@Resources");
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "Settings.inc"), utf16("[Variables]\r\nPrevKey=0x70\r\nNextKey=0x71\r\n"));
    }
    const child = spawn(EXE, ["--test-http"], { env: { ...process.env, APPDATA: path.join(home, "Roaming"), USERPROFILE: home }, windowsHide: true });
    return new Promise((resolve, reject) => { child.once("error", reject); child.once("exit", resolve); });
  };

  assert.equal(await run("defaults", {}), 0, "no settings: Page Up and Page Down");
  assert.deepEqual(asked, ["POST /api/v1/previous", "POST /api/v1/next"]);
  const oneDrive = "OneDrive\\Dokumenty – Łódź\\Rainmeter\\Skins";
  assert.equal(await run("onedrive", { skins: oneDrive, skinPath: (home) => `${home}\\${oneDrive}\\` }), OTHER_KEYS, "Documents inside OneDrive");
  assert.equal(await run("variable", { skins: "Skins", skinPath: () => "%USERPROFILE%\\Skins" }), OTHER_KEYS, "a variable and no backslash at the end");
  assert.equal(await run("usual", { skins: "Documents\\Rainmeter\\Skins" }), OTHER_KEYS, "no Rainmeter.ini: the usual folder");
  assert.equal(await run("moved", { skins: "Documents\\Rainmeter\\Skins", skinPath: () => "Z:\\none\\" }), OTHER_KEYS, "a skins folder without the widget");
});