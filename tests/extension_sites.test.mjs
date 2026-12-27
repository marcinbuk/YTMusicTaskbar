// The popup's on/off switches must cover every site the extension runs on, using the names content.js
// compares against disabledSites; otherwise a site can be neither turned off nor on.
//   node --test tests/extension_sites.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EXT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "extension", "ytmusic-taskbar-bridge");
const read = (f) => fs.readFileSync(path.join(EXT, f), "utf8");

// Site in the manifest -> its name in content.js. A new site in the manifest has to be added here and to the popup.
const SITE_NAMES = {
  "www.youtube.com": "YouTube",
  "music.youtube.com": "YouTube Music",
  "open.spotify.com": "Spotify",
  "soundcloud.com": "SoundCloud",
  "www.twitch.tv": "Twitch",
  "kick.com": "Kick",
  "www.netflix.com": "Netflix",
  "music.apple.com": "Apple Music",
  "www.deezer.com": "Deezer",
  "listen.tidal.com": "Tidal",
  "*.bandcamp.com": "Bandcamp",
  "www.pandora.com": "Pandora",
  "www.radio-addict.com": "Radio Addict",
  "vk.com": "VK",
  "music.yandex.ru": "Yandex Music",
  "music.yandex.com": "Yandex Music",
};

function popupSites() {
  const m = /const SITES = \[([\s\S]*?)\];/.exec(read("popup.js"));
  assert.ok(m, "popup.js has a SITES list");
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}

test("every site the extension runs on has a switch in the popup", () => {
  const manifest = JSON.parse(read("manifest.json"));
  const hosts = new Set(manifest.content_scripts.flatMap((cs) => cs.matches).map((u) => new URL(u.replace("*.", "wildcard.")).host.replace("wildcard.", "*.")));
  const expected = new Set();
  for (const h of hosts) {
    assert.ok(SITE_NAMES[h], `no name for ${h} in this test: add it here and to SITES in popup.js`);
    expected.add(SITE_NAMES[h]);
  }
  const sites = popupSites();
  assert.equal(new Set(sites).size, sites.length, "no site twice in the popup");
  assert.deepEqual([...sites].sort(), [...expected].sort());
});

test("the popup, the page's script and the background script use the same names", () => {
  const names = new Set([...read("content.js").matchAll(/name\s*:\s*"([^"]+)"/g)].map((x) => x[1]));
  for (const s of popupSites()) assert.ok(names.has(s), `content.js has no site named "${s}"`);
  const table = /const SITE_HOSTS = (\{[\s\S]*?\});/.exec(read("sw.js"));
  assert.ok(table, "sw.js has a list of the sites");
  const { "*.bandcamp.com": _, ...hosts } = SITE_NAMES; // any artist's page: sw.js has a rule for it
  assert.deepEqual(new Function(`return ${table[1]}`)(), hosts);
});
