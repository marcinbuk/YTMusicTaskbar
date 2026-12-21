// Search from the taskbar in browser tabs: which tab answers, and what the page script does when a site says no.
// The functions are cut out of the extension's files and run against made-up answers; no site is contacted.
//   node --test tests/extension_search.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EXT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "extension", "ytmusic-taskbar-bridge");
const read = (f) => fs.readFileSync(path.join(EXT, f), "utf8");
const cut = (src, from, to) => {
  const a = src.indexOf(from);
  const b = src.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `"${from}" to "${to}" is in the file`);
  return src.slice(a, b);
};
const sw = read("sw.js");
const page = read("injected.js");
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

const tab = (url, frameId = 0) => ({ sender: { url, frameId } });
function pickPort({ ports, entry = null, site = "" }) {
  const code = `${cut(sw, "  const Q_HOSTS = {", "  function qSendSite(")}\nreturn qPickSearchPort();`;
  return new Function("ports", "qPickEntry", "qCurSite", code)(new Map(ports.map((p, i) => [String(i), p])), () => entry, site);
}

test("a tab that plays nothing still answers a search", () => {
  const netflix = tab("https://www.netflix.com/browse");
  const sc = tab("https://soundcloud.com/discover");
  const tw = tab("https://www.twitch.tv/directory");
  const embed = tab("https://www.youtube.com/embed/abc", 7);
  assert.equal(pickPort({ ports: [netflix, embed, sc, tw] }), sc, "any searchable tab when the widget shows none of them");
  assert.equal(pickPort({ ports: [netflix, sc, tw], site: "Twitch" }), tw, "first the site shown in the widget");
  assert.equal(pickPort({ ports: [netflix, embed] }), null, "a player embedded in another page cannot search");
  const playing = tab("https://www.youtube.com/watch?v=1");
  assert.equal(pickPort({ ports: [sc, playing], entry: { port: playing, site: "YouTube" }, site: "SoundCloud" }), playing, "the playing tab comes first");
});

test("the background script and the page script can search the same sites", () => {
  const hosts = new Function(`${cut(sw, "  const Q_HOSTS = {", "  let qSearchFrom")}\nreturn Q_HOSTS;`)();
  const inPage = [...cut(page, "async function _wnpSiteSearch(", "async function _wnpSiteSearchPlay(").matchAll(/"([\w.]+)"===h/g)].map((m) => m[1]);
  assert.deepEqual(Object.keys(hosts).sort(), inPage.sort());
  const names = new Function(`${cut(sw, "  const Q_SITES = new Set(", "\n")}\nreturn Q_SITES;`)();
  for (const name of Object.values(hosts)) assert.ok(names.has(name), `${name} is in Q_SITES`);
});

test("SoundCloud: 'OAuth undefined' is not a key, and a refused key is dropped", async () => {
  const note = /const _scNoteAuth=(v=>\{.*?_scAuth=s\});/s.exec(page)?.[1];
  assert.ok(note, "_scNoteAuth is in injected.js");
  const noted = (v) => new Function("v", `let _scAuth="";(${note})(v);return _scAuth;`)(v);
  assert.equal(noted("OAuth undefined"), "", "soundcloud.com itself sends this when nobody is signed in");
  assert.equal(noted("OAuth 2-123456-abcDEF"), "OAuth 2-123456-abcDEF");

  const asked = [];
  const fetch = async (url, { headers }) => {
    asked.push(headers.Authorization || "");
    return headers.Authorization ? json(401, {}) : json(200, { collection: [1, 2] });
  };
  const code = `let _scAuth="OAuth expired";${cut(page, "async function _scApi(", "function _scGetQueue(")};return {_scApi,auth:()=>_scAuth};`;
  const api = new Function("fetch", "_scEnsureClient", code)(fetch, async () => "client");
  assert.deepEqual(await api._scApi("/search/tracks?q=a"), { collection: [1, 2] });
  assert.deepEqual(asked, ["OAuth expired", ""]);
  assert.equal(api.auth(), "");
});

test("Twitch: the exact name comes first, then live channels by viewers, then the rest", async () => {
  const user = (login, viewers = null) => ({
    login, displayName: login, profileImageURL: "https://x/y.png",
    stream: viewers === null ? null : { viewersCount: viewers, title: "t", game: { name: "Music" } },
  });
  const run = (answer) => {
    const code = `${cut(page, "async function _twSearchChannels(", "async function _kickSearchChannels(")};return _twSearchChannels;`;
    return new Function("fetch", "_ytCleanTxt", "_wnpFmtViewers", code)(async () => answer, (s) => String(s || "").trim(), String)("Super Sonic");
  };
  const users = { edges: [user("supersonic_"), user("supersonic"), user("sonicfan", 5)].map((node) => ({ node })) };
  const streams = { edges: [user("bigstream", 900), user("sonicfan", 5)].map((broadcaster) => ({ node: { broadcaster } })) };
  const r = await run(json(200, { data: { searchUsers: users, searchStreams: streams } }));
  assert.equal(r.err, false);
  assert.deepEqual(r.items.map((x) => x.title), ["supersonic", "bigstream", "sonicfan", "supersonic_"]);
  assert.deepEqual(r.entries.map((x) => x.login), r.items.map((x) => x.title), "each row opens its own channel");
  // When Twitch changes its search again, say "failed" rather than "no results"
  const changed = await run(json(200, { errors: [{ message: "cannot select field" }], data: null }));
  assert.equal(changed.err, true);
});
