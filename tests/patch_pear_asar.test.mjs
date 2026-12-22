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

// The same two cases through the installer script that a silent widget update runs
function runPostInstall(app) {
  const inside = (...p) => path.join(app.dir, ...p);
  const rainmeter = inside("Rainmeter");
  fs.mkdirSync(path.join(rainmeter, "Plugins"), { recursive: true });
  fs.writeFileSync(path.join(rainmeter, "Plugins", "WebNowPlaying.dll"), ""); // otherwise it would be downloaded
  fs.copyFileSync(patcher, path.join(rainmeter, "patch_pear_asar.mjs"));
  fs.copyFileSync(app.patches, path.join(rainmeter, "pear_asar_patches.json"));
  const r = spawnSync("powershell.exe", [
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(repoRoot, "installer", "post_install.ps1"),
    "-PatchPear", "-SkipStopProcesses",
    "-InstallRoot", inside("install"), "-RainmeterAppData", rainmeter, "-RainmeterSkinsDir", inside("skin"),
    "-PearResourcesDir", app.dir, "-PearConfigPath", app.config,
    "-KodiAppData", inside("Kodi"), "-StartupDir", inside("Startup"),
  ], { encoding: "utf8" });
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
