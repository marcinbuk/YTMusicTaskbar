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
function pickPort({ ports, entry = null, site = "", off = [] }) {
  const code = `${cut(sw, "  const Q_HOSTS = {", "  function qSendSite(")}\nreturn qPickSearchPort();`;
  const byId = new Map(ports.map((p, i) => [String(i), p]));
  return new Function("ports", "qPickEntry", "qCurSite", "siteIsOff", code)(byId, () => entry, site, (name) => off.includes(name));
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
  assert.equal(pickPort({ ports: [sc, tw], site: "SoundCloud", off: ["SoundCloud"] }), tw, "a site that is turned off is not searched");
});

test("the background script and the page script can search the same sites", () => {
  const hosts = new Function(`${cut(sw, "  const Q_HOSTS = {", "  function qPortSite(")}\nreturn Q_HOSTS;`)();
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

test("Kick: a refused search is a failure unless the name itself is a channel", async () => {
  const run = (search, channel) => {
    const code = `${cut(page, "async function _kickSearchChannels(", "async function _wnpSiteSearch(")};return _kickSearchChannels;`;
    const fetch = async (url) => (url.includes("/api/search") ? search : channel);
    return new Function("fetch", "_ytCleanTxt", "_wnpFmtViewers", code)(fetch, (s) => String(s || "").trim(), String)("someone");
  };
  const blocked = await run(json(403, {}), json(403, {}));
  assert.deepEqual([blocked.err, blocked.items.length], [true, 0]);
  const known = await run(json(403, {}), json(200, { slug: "someone", user: { username: "Someone" } }));
  assert.deepEqual([known.err, known.items.map((x) => x.title)], [false, ["Someone"]]);
  const nobody = await run(json(200, { channels: [] }), json(404, {}));
  assert.deepEqual([nobody.err, nobody.items.length], [false, 0]);
});

test("the rows of a search survive the page load that playing one of them causes", async () => {
  const saved = new Map();
  const sessionStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) };
  const load = (storage) => {
    const code = `${cut(page, "const _wnpSearchStore=new Map(", "async function _ytSearchVideos(")};return {keep:_wnpStoreSearch,rows:s=>_wnpSearchStore.get(s)};`;
    return new Function("sessionStorage", code)(storage);
  };
  const before = load(sessionStorage);
  for (let seq = 1; seq <= 6; seq++) before.keep(seq, [{ kind: "ytm", vid: `song${seq}` }]);
  const after = load(sessionStorage);
  assert.deepEqual(after.rows(6), [{ kind: "ytm", vid: "song6" }]);
  assert.equal(after.rows(1), undefined, "only the last few");
  saved.set("wnp-search", "{broken");
  assert.equal(load(sessionStorage).rows(6), undefined);
  const blocked = load({ getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } });
  blocked.keep(1, [{ kind: "yt", vid: "a" }]);
  assert.deepEqual(blocked.rows(1), [{ kind: "yt", vid: "a" }], "a page that forbids storage still works");
});

test("Spotify: of liked songs with the same name only the one that plays is marked", async () => {
  const liked = [["spotify:track:a", "Home"], ["spotify:track:b", "Home"], ["spotify:track:c", "Other"]].map(([uri, title]) => ({ uri, title, artist: "X" }));
  const marked = async (uri, title) => {
    const code = `let _ytLikedCache={ts:Date.now(),items:liked};${cut(page, "async function _spGetLiked(", "async function _spPlayLiked(")};return _spGetLiked();`;
    const Se = () => ({ PlayerAPI: { _state: { item: { uri } } } });
    const items = await new Function("Se", "fe", "liked", code)(Se, { info: { title: () => title } }, liked);
    return items.map((x) => x.sel);
  };
  assert.deepEqual(await marked("spotify:track:b", "Home"), [false, true, false]);
  assert.deepEqual(await marked("spotify:track:z", "Other"), [false, false, true], "another copy of a liked song is found by its name");
});
