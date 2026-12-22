// Single source of truth for versions: version.json drives the installer, release workflow, bridge,
// browser extension and Kodi PiP add-on. Fails if any literal copy drifts or a dynamic consumer
// reintroduces a hardcoded app version.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const SEMVER = /^\d+\.\d+\.\d+$/;

const meta = JSON.parse(read("version.json").replace(/^\uFEFF/, ""));

test("version.json defines valid semver values and keeps skin/bridge aligned with app version", () => {
  assert.match(meta.version, SEMVER, "top-level version is X.Y.Z");
  assert.equal(meta.components.skin, meta.version, "components.skin matches top-level version");
  assert.equal(meta.components.bridge, meta.version, "components.bridge matches top-level version");
  assert.match(meta.components.extension, SEMVER, "components.extension is X.Y.Z");
  assert.match(meta.components.kodiPip, SEMVER, "components.kodiPip is X.Y.Z");
});

test("literal component version files match version.json", () => {
  const manifest = JSON.parse(read("extension/ytmusic-taskbar-bridge/manifest.json"));
  assert.equal(manifest.version, meta.components.extension, "extension manifest.json version matches version.json");

  const popupHtml = read("extension/ytmusic-taskbar-bridge/popup.html");
  const popupMatch = popupHtml.match(/<span id="versionLabel">v([^<]+)<\/span>/);
  assert.ok(popupMatch, "popup.html contains #versionLabel");
  assert.equal(popupMatch[1], meta.components.extension, "popup.html fallback version matches extension version");

  const storeDoc = read("extension/STORE_PUBLISHING.md");
  assert.ok(
    storeDoc.includes(`dist\\YTMusicTaskbar-Bridge-v${meta.components.extension}.zip`),
    `extension/STORE_PUBLISHING.md references dist\\YTMusicTaskbar-Bridge-v${meta.components.extension}.zip`,
  );

  const addonXml = read("kodi/script.ytmusictaskbar.pip/addon.xml");
  const addonMatch = addonXml.match(/<addon\s+id="script\.ytmusictaskbar\.pip"[^>]*\sversion="([^"]+)"/);
  assert.ok(addonMatch, "kodi addon.xml declares version");
  assert.equal(addonMatch[1], meta.components.kodiPip, "Kodi PiP addon.xml version matches version.json");
});

test("installer, release workflow, and bridge read version.json dynamically instead of hardcoding the release version", () => {
  const buildPs1 = read("installer/build_installer.ps1");
  assert.match(buildPs1, /\[string\]\$Version\s*=\s*""/, "build_installer.ps1 defaults -Version to empty string");
  assert.match(buildPs1, /version\.json/, "build_installer.ps1 reads version.json");

  const iss = read("installer/YTMusicTaskbar.iss");
  assert.doesNotMatch(iss, /^\s*#define\s+MyAppVersion\s+"\d+\.\d+\.\d+"/m, "YTMusicTaskbar.iss does not hardcode MyAppVersion");
  assert.match(iss, /version\.json/, "YTMusicTaskbar.iss reads version.json when MyAppVersion is not passed");

  const releaseYml = read(".github/workflows/release.yml");
  assert.match(releaseYml, /default:\s*""/, "release.yml input version defaults to empty string");
  assert.match(releaseYml, /version\.json/, "release.yml reads version.json");

  const bridgeJs = read("bridge/ytm_pear_bridge.mjs");
  const fnMatch = bridgeJs.match(/function readAppVersion\(\)\s*\{[\s\S]*?\n\}/);
  assert.ok(fnMatch, "readAppVersion() exists in ytm_pear_bridge.mjs");
  assert.doesNotMatch(fnMatch[0], /return\s+"[1-9]\d*\.\d+\.\d+"/, "readAppVersion() does not hardcode a release version fallback");
  assert.match(fnMatch[0], /"\.\.",\s*"version\.json"/, "readAppVersion() checks repo-root ../version.json too");
});
