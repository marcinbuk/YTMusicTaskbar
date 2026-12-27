// Search from the taskbar in browser tabs: which tab answers, and what the page script does when a site says no.
// The functions are cut out of the extension's files and run against made-up answers; no site is contacted.
//   node --test tests/extension_search.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { list, player, readExt, startWorker, YT } from "./extension_harness.mjs";

const cut = (src, from, to) => {
  const a = src.indexOf(from);
  const b = src.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `"${from}" to "${to}" is in the file`);
  return src.slice(a, b);
};
const sw = readExt("sw.js");
const page = readExt("injected.js");
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test("a tab that plays nothing still answers a search", async (t) => {
  const w = await startWorker(t);
  const tabs = {
    netflix: w.openTab("11", "https://www.netflix.com/browse", 1),
    embed: w.openTab("12", "https://www.youtube.com/embed/abc", 2, 7),
  };
  let seq = 0;
  const whoIsAsked = () => {
    w.plugin.say(`SEARCH ${++seq} oasis`);
    return Object.keys(tabs).filter((name) => tabs[name].asked("search").some((m) => m.seq === seq)).join();
  };
  assert.equal(whoIsAsked(), "", "a player embedded in another page cannot search");
  tabs.sc = w.openTab("13", "https://soundcloud.com/discover", 3);
  tabs.tw = w.openTab("14", "https://www.twitch.tv/directory", 4);
  assert.equal(whoIsAsked(), "sc", "any searchable tab when the widget shows none of them");
  w.tick(16_000);
  tabs.yt = w.openTab("15", YT, 5);
  tabs.yt.say(player("YouTube", "Song"));
  assert.equal(whoIsAsked(), "yt", "the playing tab comes first");
  await w.turnOff("YouTube");
  tabs.tw.say(list("Twitch", "channel"));
  assert.equal(whoIsAsked(), "tw", "first the site shown in the widget");
  await w.turnOff("YouTube", "Twitch");
  assert.equal(whoIsAsked(), "sc", "a site that is turned off is not searched");
});

test("the background script and the page script can search the same sites", () => {
  const hosts = new Function(`${cut(sw, "  const SITE_HOSTS = {", "  function portSite(")}\nreturn SITE_HOSTS;`)();
  const names = new Function(`${cut(sw, "  const Q_SITES = new Set(", "\n")}\nreturn Q_SITES;`)();
  const inPage = [...cut(page, "async function _wnpSiteSearch(", "async function _wnpSiteSearchPlay(").matchAll(/"([\w.]+)"===h/g)].map((m) => m[1]);
  assert.deepEqual(Object.keys(hosts).filter((h) => names.has(hosts[h])).sort(), inPage.sort());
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
