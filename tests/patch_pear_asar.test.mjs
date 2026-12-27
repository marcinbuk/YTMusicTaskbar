// Tests of bridge/patch_pear_asar.mjs and of the way installer/post_install.ps1 runs it.
// They use tiny app.asar files in a temporary folder and never touch an installed YouTube Music app.
//
// Run all:                node --test tests/patch_pear_asar.test.mjs
// Test another patcher:   set PATCHER=C:\path\to\patch_pear_asar.mjs first

import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const patcher = process.env.PATCHER || path.join(repoRoot, "bridge", "patch_pear_asar.mjs");

const RENDERER = "dist/renderer/youtube-music.iife.js";
const API = "dist/main/api-server-Ab12.js";
const GUARD = "window.__ytmGuardInstalled=1;";
const ROUTE = 'this.app.get("/api/v1/win-state");';

const PATCHES = {
  version: 1,
  targetApp: "Test app 3.12.x",
  files: [
    { id: "renderer", match: "^dist/renderer/youtube-music\\.iife\\.js$", edits: [{ find: "(function(){", replace: `(function(){${GUARD}` }] },
    { id: "api-server", match: "^dist/main/api-server-[^/]+\\.js$", edits: [{ find: 'this.app.get("/swagger")', replace: `${ROUTE}this.app.get("/swagger")` }] },
  ],
};

// The app as its own installer delivers it. "supported: false" is a version whose code the patches do not fit.
function appFiles(version, { supported = true } = {}) {
  return {
    "package.json": JSON.stringify({ name: "youtube-music", version }),
    [RENDERER]: `(function(){/* renderer ${version} */})();`,
    [API]: supported ? `/* api ${version} */this.app.get("/swagger")` : `/* api ${version} */this.app.docs("/swagger")`,
    "license": "MIT",
  };
}

function patchedFiles(version) {
  const files = appFiles(version);
  files[RENDERER] = files[RENDERER].replace("(function(){", `(function(){${GUARD}`);
  files[API] = files[API].replace('this.app.get("/swagger")', `${ROUTE}this.app.get("/swagger")`);
  return files;
}

function makeAsar(files) {
  const header = { files: {} };
  const parts = [];
  let offset = 0;
  for (const [rel, text] of Object.entries(files)) {
    const data = Buffer.from(text, "utf8");
    const names = rel.split("/");
    let dir = header;
    for (const name of names.slice(0, -1)) dir = dir.files[name] ??= { files: {} };
    const hash = crypto.createHash("sha256").update(data).digest("hex");
    dir.files[names.at(-1)] = { size: data.length, offset: String(offset), integrity: { algorithm: "SHA256", hash, blockSize: 4194304, blocks: [hash] } };
    parts.push(data);
    offset += data.length;
  }
  const json = Buffer.from(JSON.stringify(header), "utf8");
  const aligned = Math.ceil(json.length / 4) * 4;
  const prefix = Buffer.alloc(16);
  [4, aligned + 8, aligned + 4, json.length].forEach((n, i) => prefix.writeUInt32LE(n, i * 4));
  return Buffer.concat([prefix, json, Buffer.alloc(aligned - json.length), ...parts]);
}

function readAsarFiles(file) {
  const buf = fs.readFileSync(file);
  const header = JSON.parse(buf.subarray(16, 16 + buf.readUInt32LE(12)).toString("utf8"));
  const start = 8 + buf.readUInt32LE(4);
  const out = {};
  const walk = (node, prefix) => {
    for (const [name, child] of Object.entries(node.files)) {
      if (child.files) walk(child, `${prefix}${name}/`);
      else out[prefix + name] = buf.subarray(start + Number(child.offset), start + Number(child.offset) + child.size).toString("utf8");
    }
  };
  walk(header, "");
  return out;
}

// A folder with app.asar, optionally app.asar.orig, and a way to run the patcher on it
function setup(t, { current, backup }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ytm-patch-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const asar = path.join(dir, "app.asar");
  const orig = `${asar}.orig`;
  const config = path.join(dir, "config", "config.json");
  const patches = path.join(dir, "patches.json");
  fs.writeFileSync(asar, makeAsar(current));
  if (backup) fs.writeFileSync(orig, makeAsar(backup));
  fs.writeFileSync(patches, JSON.stringify(PATCHES));
  const run = (...args) => {
    const r = spawnSync(process.execPath, [patcher, "--asar", asar, "--config", config, "--patches", patches, ...args], { encoding: "utf8" });
    return { code: r.status, output: r.stdout + r.stderr };
  };
  return { dir, asar, orig, config, patches, run };
}

const INSTALLER_ARGS = ["--configure-config", "--force"];

function assertNoLeftovers(dir) {
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.includes(".tmp")), []);
}

for (const args of [INSTALLER_ARGS, ["--configure-config"]]) {
  test(`an updated app is patched in its new version (${args.join(" ")})`, (t) => {
    const app = setup(t, { current: appFiles("3.12.2"), backup: appFiles("3.12.1") });
    const r = app.run(...args);
    assert.equal(r.code, 0, r.output);
    assert.deepEqual(readAsarFiles(app.asar), patchedFiles("3.12.2"));
    assert.deepEqual(fs.readFileSync(app.orig), makeAsar(appFiles("3.12.2")), "the backup must be the original file of the new version");
    assertNoLeftovers(app.dir);
  });
}

test("an app that was replaced by an older version is patched in that version", (t) => {
  const app = setup(t, { current: appFiles("3.11.0"), backup: appFiles("3.12.1") });
  const r = app.run(...INSTALLER_ARGS);
  assert.equal(r.code, 0, r.output);
  assert.deepEqual(readAsarFiles(app.asar), patchedFiles("3.11.0"));
});

test("a new version that the patches do not fit is left alone, with a clear warning", (t) => {
  const app = setup(t, { current: appFiles("3.13.0", { supported: false }), backup: appFiles("3.12.1") });
  const r = app.run(...INSTALLER_ARGS);
  assert.deepEqual(readAsarFiles(app.asar), appFiles("3.13.0", { supported: false }));
  assert.equal(r.code, 2, r.output);
  assert.match(r.output, /WARNING: .*3\.13\.0.*left unchanged/);
  assert.doesNotMatch(r.output, /Patched/);
  assert.equal(fs.existsSync(app.config), false, "the settings of an unpatched app must not change");
  assertNoLeftovers(app.dir);
});

test("restoring after that does not bring the old version back", (t) => {
  const app = setup(t, { current: appFiles("3.13.0", { supported: false }), backup: appFiles("3.12.1") });
  app.run(...INSTALLER_ARGS);
  const r = app.run("--restore");
  assert.equal(r.code, 0, r.output);
  assert.deepEqual(readAsarFiles(app.asar), appFiles("3.13.0", { supported: false }));
});

test("the first patch keeps a backup of the original file", (t) => {
  const app = setup(t, { current: appFiles("3.12.1") });
  const r = app.run(...INSTALLER_ARGS);
  assert.equal(r.code, 0, r.output);
  assert.deepEqual(readAsarFiles(app.asar), patchedFiles("3.12.1"));
  assert.deepEqual(fs.readFileSync(app.orig), makeAsar(appFiles("3.12.1")));
  assert.equal(JSON.parse(fs.readFileSync(app.config, "utf8")).plugins["api-server"].enabled, true);
});

test("the first patch of an unsupported version changes nothing", (t) => {
  const app = setup(t, { current: appFiles("3.13.0", { supported: false }) });
  const r = app.run(...INSTALLER_ARGS);
  assert.equal(r.code, 2, r.output);
  assert.deepEqual(readAsarFiles(app.asar), appFiles("3.13.0", { supported: false }));
});

test("patching the same version again starts from the clean backup", (t) => {
  const outdated = patchedFiles("3.12.1");
  outdated[API] += "/* route from an older widget */";
  const app = setup(t, { current: outdated, backup: appFiles("3.12.1") });
  const r = app.run(...INSTALLER_ARGS);
  assert.equal(r.code, 0, r.output);
  assert.deepEqual(readAsarFiles(app.asar), patchedFiles("3.12.1"));
  assert.deepEqual(readAsarFiles(app.orig), appFiles("3.12.1"));
});

test("a patched app is not replaced by a backup of another version", (t) => {
  const app = setup(t, { current: patchedFiles("3.12.2"), backup: appFiles("3.12.1") });
  const r = app.run(...INSTALLER_ARGS);
  assert.equal(r.code, 0, r.output);
  assert.deepEqual(readAsarFiles(app.asar), patchedFiles("3.12.2"));
  assert.deepEqual(readAsarFiles(app.orig), appFiles("3.12.1"));
});

test("--check tells current, older and missing patches apart and changes nothing", (t) => {
  const older = patchedFiles("3.12.1");
  older[API] += "/* route from an older widget */";
  for (const [current, code, says] of [
    [patchedFiles("3.12.1"), 0, /has the current patches/],
    [older, 3, /has older patches/],
    [appFiles("3.12.1"), 3, /is not patched/],
  ]) {
    const app = setup(t, { current, backup: appFiles("3.12.1") });
    const before = fs.readFileSync(app.asar);
    const r = app.run("--check");
    assert.equal(r.code, code, r.output);
    assert.match(r.output, says);
    assert.deepEqual(fs.readFileSync(app.asar), before);
    assert.equal(fs.existsSync(app.config), false);
  }
});

test("restore puts the original file back", (t) => {
  const app = setup(t, { current: appFiles("3.12.1") });
  app.run(...INSTALLER_ARGS);
  const r = app.run("--restore");
  assert.equal(r.code, 0, r.output);
  assert.deepEqual(fs.readFileSync(app.asar), makeAsar(appFiles("3.12.1")));
});

test("restore leaves an updated app alone", (t) => {
  const app = setup(t, { current: appFiles("3.12.2"), backup: appFiles("3.12.1") });
  const r = app.run("--restore");
  assert.equal(r.code, 0, r.output);
  assert.deepEqual(readAsarFiles(app.asar), appFiles("3.12.2"));
});

// What somebody has chosen in the app itself
const OWN_OPTIONS = { tray: false, appVisible: true, startAtLogin: false, resumeOnStart: false, autoUpdates: true, language: "pl" };

function writeConfig(app, config) {
  fs.mkdirSync(path.dirname(app.config), { recursive: true });
  fs.writeFileSync(app.config, JSON.stringify(config));
}
const readConfig = (app) => JSON.parse(fs.readFileSync(app.config, "utf8"));

test("--keep-options: only the first setup chooses how the app starts", (t) => {
  const app = setup(t, { current: appFiles("3.12.1") });
  writeConfig(app, { options: OWN_OPTIONS });
  app.run(...INSTALLER_ARGS, "--keep-options");
  assert.deepEqual(readConfig(app).options, { ...OWN_OPTIONS, tray: true, appVisible: false, startAtLogin: true, resumeOnStart: true, autoUpdates: false });

  writeConfig(app, { options: OWN_OPTIONS, plugins: { "api-server": { enabled: true, port: 1 } } });
  app.run(...INSTALLER_ARGS, "--keep-options");
  assert.deepEqual(readConfig(app).options, OWN_OPTIONS);
  assert.equal(readConfig(app).plugins["api-server"].port, 26538, "what the bridge needs is always set");

  app.run(...INSTALLER_ARGS);
  assert.equal(readConfig(app).options.startAtLogin, true, "running the installer by hand sets it up again");
});

const OUR_CLIENT = /^ytmusictaskbar-[0-9a-f]{32}$/;
const openApi = (more = {}) => ({ enabled: true, hostname: "127.0.0.1", port: 26538, authStrategy: "NONE", useHttps: false, secret: Date.now().toString(36), authorizedClients: [], ...more });

test("only the bridge gets into the app's API, with a secret that stays the same", (t) => {
  const app = setup(t, { current: appFiles("3.12.1") });
  assert.equal(app.run(...INSTALLER_ARGS).code, 0);
  const api = readConfig(app).plugins["api-server"];
  assert.deepEqual([api.enabled, api.hostname, api.authStrategy, api.authorizedClients.length], [true, "127.0.0.1", "AUTH_AT_FIRST", 1]);
  assert.match(api.authorizedClients[0], OUR_CLIENT);
  assert.ok(api.secret.length >= 43);

  // What the bridge makes of these settings is a token that the app accepts
  const module = new URL("../bridge/ytm_auth.mjs", import.meta.url).href;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", `import { pearToken } from ${JSON.stringify(module)}; process.stdout.write(pearToken());`],
    { encoding: "utf8", env: { ...process.env, PEAR_CONFIG: app.config } });
  const [head, body, mac] = r.stdout.split(".");
  assert.equal(mac, crypto.createHmac("sha256", api.secret).update(`${head}.${body}`).digest("base64url"), r.stderr);
  assert.equal(JSON.parse(Buffer.from(body, "base64url")).id, api.authorizedClients[0]);

  app.run(...INSTALLER_ARGS, "--keep-options");
  assert.deepEqual(readConfig(app).plugins["api-server"], api, "an update changes nothing");
});

test("an API that was open to everybody gets closed, also in an app that cannot be patched", (t) => {
  for (const supported of [true, false]) {
    const app = setup(t, { current: appFiles("3.13.0", { supported }) });
    writeConfig(app, { options: OWN_OPTIONS, plugins: { "api-server": openApi({ authorizedClients: ["a program that let itself in"] }) } });
    const r = app.run(...INSTALLER_ARGS, "--keep-options");
    assert.equal(r.code, supported ? 0 : 2, r.output);
    const { options, plugins: { "api-server": api } } = readConfig(app);
    assert.deepEqual(options, OWN_OPTIONS);
    assert.equal(api.authStrategy, "AUTH_AT_FIRST");
    assert.equal(api.authorizedClients.length, 1);
    assert.match(api.authorizedClients[0], OUR_CLIENT);
    assert.ok(api.secret.length >= 43);
  }
});

test("programs that somebody has allowed in the app itself keep their access", (t) => {
  const app = setup(t, { current: appFiles("3.12.1") });
  const secret = "k".repeat(40);
  writeConfig(app, { plugins: { "api-server": openApi({ authStrategy: "AUTH_AT_FIRST", secret, authorizedClients: ["my remote"] }), sponsorblock: { enabled: true } } });
  app.run(...INSTALLER_ARGS);
  const { plugins } = readConfig(app);
  assert.equal(plugins["api-server"].secret, secret);
  assert.equal(plugins["api-server"].authorizedClients[0], "my remote");
  assert.match(plugins["api-server"].authorizedClients[1], OUR_CLIENT);
  assert.deepEqual(plugins.sponsorblock, { enabled: true });
});

test("restore puts the settings back, but keeps what was changed since then", (t) => {
  const ownApi = { enabled: true, hostname: "0.0.0.0", port: 26538, authStrategy: "AUTH_AT_FIRST", secret: "own", authorizedClients: ["my remote"], useHttps: false };
  for (const api of [undefined, ownApi]) {
    const app = setup(t, { current: appFiles("3.12.1") });
    const before = { url: "https://music.youtube.com", options: OWN_OPTIONS, plugins: api ? { "api-server": api } : {} };
    writeConfig(app, before);
    app.run(...INSTALLER_ARGS);
    app.run(...INSTALLER_ARGS); // the second run must not take the widget's settings for the original ones
    assert.equal(app.run("--restore").code, 0);
    assert.deepEqual(readConfig(app), before);
    assert.deepEqual(fs.readdirSync(path.dirname(app.config)), ["config.json"]);

    app.run(...INSTALLER_ARGS);
    const changed = readConfig(app);
    changed.options.startAtLogin = false;
    changed.options.language = "de";
    writeConfig(app, changed);
    app.run("--restore");
    assert.deepEqual(readConfig(app).options, { ...OWN_OPTIONS, startAtLogin: false, language: "de" });
  }
});

test("restore after an older widget, which kept no copy of the settings, gives the app's own defaults", (t) => {
  const byWidget = { tray: true, appVisible: false, startAtLogin: true, resumeOnStart: true, autoUpdates: false, language: "pl" };
  const defaults = { tray: false, appVisible: true, startAtLogin: false, resumeOnStart: true, autoUpdates: true, language: "pl" };
  for (const updatedFirst of [true, false]) {
    const app = setup(t, { current: patchedFiles("3.12.1"), backup: appFiles("3.12.1") });
    writeConfig(app, { options: byWidget, plugins: { "api-server": openApi() } });
    if (updatedFirst) app.run(...INSTALLER_ARGS, "--keep-options");
    app.run("--restore");
    assert.deepEqual(readConfig(app), { options: defaults, plugins: {} });
  }
});

test("restore leaves the settings alone where the widget has never been", (t) => {
  const app = setup(t, { current: appFiles("3.12.1") });
  const own = { options: { startAtLogin: true, autoUpdates: false }, plugins: { "api-server": { enabled: true, authStrategy: "AUTH_AT_FIRST", authorizedClients: ["my remote"] } } };
  writeConfig(app, own);
  app.run("--restore");
  assert.deepEqual(readConfig(app), own);
});

// The same two cases through the installer script that a silent widget update runs
function runPostInstall(app, ...extra) {
  const inside = (...p) => path.join(app.dir, ...p);
  const rainmeter = inside("Rainmeter");
  fs.mkdirSync(path.join(rainmeter, "Plugins"), { recursive: true });
  fs.writeFileSync(path.join(rainmeter, "Plugins", "WebNowPlaying.dll"), ""); // otherwise the log has a warning about it
  fs.copyFileSync(patcher, path.join(rainmeter, "patch_pear_asar.mjs"));
  fs.copyFileSync(path.join(repoRoot, "bridge", "ytm_auth.ps1"), path.join(rainmeter, "ytm_auth.ps1"));
  fs.copyFileSync(app.patches, path.join(rainmeter, "pear_asar_patches.json"));
  const r = spawnSync("powershell.exe", [
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(repoRoot, "installer", "post_install.ps1"),
    "-PatchPear", "-SkipStopProcesses",
    "-InstallRoot", inside("install"), "-RainmeterAppData", rainmeter, "-RainmeterSkinsDir", inside("skin"),
    "-PearResourcesDir", app.dir, "-PearConfigPath", app.config,
    "-KodiAppData", inside("Kodi"), "-StartupDir", inside("Startup"), ...extra,
  ], { encoding: "utf8", windowsHide: true });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return fs.readFileSync(inside("install", "logs", "install.log"), "utf8");
}

const windowsOnly = { skip: process.platform !== "win32" && "needs Windows PowerShell" };

test("installer: a widget update keeps the updated app", windowsOnly, (t) => {
  const app = setup(t, { current: appFiles("3.12.2"), backup: appFiles("3.12.1") });
  const log = runPostInstall(app);
  assert.deepEqual(readAsarFiles(app.asar), patchedFiles("3.12.2"));
  assert.doesNotMatch(log, /\[WARN\]/);
});

test("installer: an unsupported app version is left alone and reported in the log", windowsOnly, (t) => {
  const app = setup(t, { current: appFiles("3.13.0", { supported: false }), backup: appFiles("3.12.1") });
  const log = runPostInstall(app);
  assert.deepEqual(readAsarFiles(app.asar), appFiles("3.13.0", { supported: false }));
  assert.match(log, /\[WARN\] .*3\.13\.0.*left unchanged/);
});

// A computer where the widget is installed, and stand-ins for the programs that Setup starts: each one notes its name.
// "-Update" must stay in every run with "-LaunchAll": without it the script asks the real YouTube Music for its sign-in window.
function installed(t) {
  const app = setup(t, { current: patchedFiles("3.12.1"), backup: appFiles("3.12.1") });
  const inside = (...p) => path.join(app.dir, ...p);
  const notes = inside("started.txt");
  const vbs = (name) => `CreateObject("Scripting.FileSystemObject").OpenTextFile("${notes}", 8, True).WriteLine "${name}"\r\n`;
  fs.mkdirSync(inside("Rainmeter"));
  fs.writeFileSync(inside("Rainmeter", "ytm_daemon.vbs"), vbs("YouTube Music"));
  fs.writeFileSync(inside("Rainmeter", "ytm_pear_bridge.vbs"), vbs("bridge"));
  fs.writeFileSync(inside("Rainmeter.cmd"), `@echo Rainmeter %*>>"${notes}"\r\n`);
  fs.mkdirSync(inside("install"));
  fs.copyFileSync(path.join(repoRoot, "installer", "install_kodi_stack.ps1"), inside("install", "install_kodi_stack.ps1"));
  fs.cpSync(path.join(repoRoot, "kodi"), inside("install", "kodi"), { recursive: true });
  writeConfig(app, { options: OWN_OPTIONS, plugins: { "api-server": { enabled: true } } });
  const update = (...extra) => runPostInstall(app, "-Update", "-LaunchAll", "-RainmeterExe", inside("Rainmeter.cmd"),
    "-InstallDeps", "-EnableAutostart", "-InstallKodi", "-InstallElementum", ...extra);
  // On a busy computer a program may start only after the script has ended, so this waits for the expected ones
  const started = async (...expected) => {
    let lines = [];
    for (let i = 0; i < 150; i++) {
      if (fs.existsSync(notes)) lines = fs.readFileSync(notes, "utf8").trim().split(/\r?\n/).map((l) => l.trim());
      if (expected.every((e) => lines.some((l) => l.startsWith(e)))) break;
      await sleep(200);
    }
    return lines;
  };
  return { app, inside, update, started };
}
const SHOW_WIDGET = "Rainmeter !ActivateConfig YTMusicTaskbar YTMusicTaskbar.ini";

test("installer: a silent update brings nothing back that was removed, turned off or closed", windowsOnly, async (t) => {
  const { app, inside, update, started } = installed(t);
  const log = update("-PearWasClosed", "-RainmeterWasClosed");
  assert.deepEqual(await started("bridge"), ["bridge"], log);
  assert.deepEqual(readConfig(app).options, OWN_OPTIONS);
  assert.equal(fs.existsSync(inside("Startup")), false, "the bridge was not started with Windows");
  assert.equal(fs.existsSync(inside("Kodi")), false, "Kodi was removed");
  assert.doesNotMatch(log, /\[WARN\]|\/WARN\]/);
});

test("installer: a silent update refreshes what is there and starts again what Setup has closed", windowsOnly, async (t) => {
  const { app, inside, update, started } = installed(t);
  const addon = inside("Kodi", "addons", "script.ytmusictaskbar.pip");
  const gui = inside("Kodi", "userdata", "guisettings.xml");
  for (const dir of [inside("Startup"), addon, path.dirname(gui)]) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(inside("Startup", "YTMusicPearBridge.vbs"), "old");
  fs.writeFileSync(path.join(addon, "addon.xml"), "old");
  fs.writeFileSync(gui, '<settings version="2"><setting id="services.esenabled">false</setting></settings>');
  const log = update();
  const programs = ["YouTube Music", "bridge", SHOW_WIDGET];
  assert.deepEqual((await started(...programs)).filter((l) => l !== "Rainmeter" && l !== "Rainmeter !RefreshApp").sort(), programs.sort(), log);
  assert.deepEqual(readAsarFiles(app.asar), patchedFiles("3.12.1"));
  assert.deepEqual(readConfig(app).options, OWN_OPTIONS);
  assert.equal(fs.readFileSync(inside("Startup", "YTMusicPearBridge.vbs"), "utf8"), fs.readFileSync(inside("Rainmeter", "ytm_pear_bridge.vbs"), "utf8"));
  assert.match(fs.readFileSync(path.join(addon, "addon.xml"), "utf8"), /id="script\.ytmusictaskbar\.pip"/);
  assert.match(fs.readFileSync(gui, "utf8"), /esenabled">false</, "Kodi's settings are the user's own");
  assert.deepEqual(fs.readdirSync(inside("Kodi", "addons")), ["script.ytmusictaskbar.pip"], "no other add-ons are installed");
});

test("installer: makes the secret of the widget once, and lets in the copy of the extension that it puts on the PC", windowsOnly, (t) => {
  const app = setup(t, { current: appFiles("3.13.0", { supported: false }) });
  const file = (name) => path.join(app.dir, "Rainmeter", name);
  runPostInstall(app);
  const secret = fs.readFileSync(file(".bridge_token"), "utf8");
  assert.match(secret, /^[0-9a-f]{64}$/);
  // Chromium names an unpacked extension after its folder: the first half of SHA-256 over the path in UTF-16, with a-p for 0-f
  const folder = path.join(app.dir, "install", "extension");
  const id = [...crypto.createHash("sha256").update(folder[0].toUpperCase() + folder.slice(1), "utf16le").digest("hex").slice(0, 32)]
    .map((c) => String.fromCharCode(97 + parseInt(c, 16))).join("");
  assert.deepEqual(fs.readFileSync(file("ytm_dev_extensions.txt"), "utf8").trim().split(/\r?\n/), [id]);

  fs.writeFileSync(file("ytm_dev_extensions.txt"), `my own\r\n${id}\r\n`);
  runPostInstall(app);
  assert.equal(fs.readFileSync(file(".bridge_token"), "utf8"), secret, "a second installation keeps the secret");
  assert.equal(fs.readFileSync(file("ytm_dev_extensions.txt"), "utf8"), `my own\r\n${id}\r\n`);
});

test("installer: the helper for games that run as administrator is set up once, and an old one is not replaced without a question", windowsOnly, async (t) => {
  const { app, inside, started } = installed(t);
  // A stand-in for its script, which notes what it was asked to do
  const helper = (status) => fs.writeFileSync(inside("Rainmeter", "AdminGameHotkeys.ps1"), `param([switch]$Enable, [switch]$Disable, [switch]$Offer)
if (-not $PSBoundParameters.Count) { return "${status}" }
Add-Content "${inside("started.txt")}" "${status}: $($PSBoundParameters.Keys)"
`);
  helper("off");
  runPostInstall(app, "-InstallAdminHotkeys");
  helper("on");
  runPostInstall(app, "-InstallAdminHotkeys");
  helper("outdated");
  const log = runPostInstall(app, "-Update");
  assert.deepEqual(await started("outdated"), ["off: Enable", "outdated: Offer"], log);
  assert.match(log, /\[WARN\] The helper for games/);
});

test("installer: a widget that was closed stays closed after a silent update", windowsOnly, async (t) => {
  const { inside, update, started } = installed(t);
  const skins = (active) => `\ufeff[Rainmeter]\r\nSkinPath=C:\\Skins\\\r\n\r\n[Clock]\r\nActive=1\r\n\r\n[YTMusicTaskbar]\r\nWindowX=0\r\nActive=${active}\r\nDraggable=0\r\n\r\n[YTMusicTaskbar\\Queue]\r\nActive=0\r\n`;
  fs.writeFileSync(inside("Rainmeter", "Rainmeter.ini"), skins(0), "utf16le");
  update("-PearWasClosed");
  assert.equal((await started("bridge", "Rainmeter")).some((l) => l.includes("!ActivateConfig")), false);
  fs.writeFileSync(inside("Rainmeter", "Rainmeter.ini"), skins(1), "utf16le");
  update("-PearWasClosed");
  assert.ok((await started(SHOW_WIDGET)).includes(SHOW_WIDGET));
});
