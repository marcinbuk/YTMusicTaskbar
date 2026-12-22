// Runs the code that bridge/pear_asar_patches.json adds to YouTube Music's page against a fake page.
// Question: what do the queue loader, the liked songs and the playlists report when requests to YouTube fail?
//   node --test tests/pear_page.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const patches = JSON.parse(fs.readFileSync(new URL("../bridge/pear_asar_patches.json", import.meta.url), "utf8"));
const api = patches.files.find((f) => f.id === "api-server").edits.map((e) => e.replace).join("\n");

// The page function of a route: the text given to executeJavaScript, without the argument that is added to it
function pageCode(route) {
  const at = api.indexOf(`"${route}"`);
  assert.ok(at >= 0, `${route} is not in the patches`);
  const call = "executeJavaScript(";
  const literal = /^"(?:[^"\\]|\\.)*"/s.exec(api.slice(api.indexOf(call, at) + call.length));
  return vm.runInNewContext(literal[0]);
}

const PAGE = 100;
const vid = (i) => `v${String(i).padStart(4, "0")}`;
const text = (t) => ({ runs: [{ text: t }] });
const column = (t) => ({ musicResponsiveListItemFlexColumnRenderer: { text: text(t) } });
const queueEntry = (i) => ({ playlistPanelVideoRenderer: { videoId: vid(i), title: text(`Song ${i}`), shortBylineText: text("Artist"), lengthText: text("3:00"), selected: i === 0 } });
const listEntry = (i) => ({ musicResponsiveListItemRenderer: { playlistItemData: { videoId: vid(i) }, flexColumns: [column(`Song ${i}`), column("Artist")] } });
const tile = (id, title) => ({ musicTwoRowItemRenderer: { title: text(title), navigationEndpoint: { browseEndpoint: { browseId: `VL${id}` } } } });

// "Liked Music" with 968 songs is playing and the queue shows the first 100. The page has its own clock: a request takes `ms`.
// fails(what) says whether a request breaks off; what is a browseId, "page 3" of the songs, or "songs" for the queue data.
function fakePage({ total = 968, ms = 10, fails = () => false } = {}) {
  let now = 1_000_000;
  let queue = Array.from({ length: PAGE }, (_, i) => queueEntry(i));
  const asked = [];
  const shelf = (p) => ({
    contents: Array.from({ length: Math.max(0, Math.min(PAGE, total - p * PAGE)) }, (_, i) => listEntry(p * PAGE + i)),
    continuations: (p + 1) * PAGE < total ? [{ nextContinuationData: { continuation: `page ${p + 1}` } }] : [],
  });
  const fetch = async (url, body) => {
    const what = url === "/browse" ? body.browseId || body.continuation : url === "/music/get_queue" ? "songs" : url;
    asked.push(what);
    now += ms;
    if (fails(what)) throw new TypeError("Failed to fetch");
    if (what === "songs") return { queueDatas: body.videoIds.map((v) => ({ content: queueEntry(Number(v.slice(1))) })) };
    if (what === "VLLM") return { contents: { musicPlaylistShelfRenderer: shelf(0) } };
    if (what === "FEmusic_liked_playlists") return { contents: [tile("PLmine0001", "My list")] };
    if (what === "FEmusic_mixed_for_you") return { contents: [tile("RDTMAKmix01", "My mix")] };
    if (what === "FEmusic_home") return { contents: [tile("RDCLAKhome1", "From the home page")] };
    const page = /^page (\d+)$/.exec(what);
    if (page) return { continuationContents: { musicPlaylistShelfContinuation: shelf(Number(page[1])) } };
    throw new Error(`unexpected request ${what}`);
  };
  const state = { playlistId: "LM", queueContextParams: "ctx", nextQueueItemId: 1, shuffleEnabled: false };
  const el = {
    queue: { store: { getState: () => ({ queue: state }), dispatch() {}, subscribe() {} }, getItems: () => queue, getCurrentItemIndex: () => 0, continuation: "" },
    dispatch(a) { if (a.type === "UPDATE_ITEMS") queue = queue.slice(0, a.payload.currentIndex + 1).concat(a.payload.items); },
  };
  const nodes = {
    "#queue": el,
    "#movie_player": { getVideoData: () => ({ list: "LM", video_id: vid(0) }) },
    "ytmusic-app": { networkManager: { fetch } },
    video: { paused: false, currentTime: 10 },
  };
  const context = vm.createContext({
    window: {},
    document: { querySelector: (s) => nodes[s] || null },
    structuredClone,
    Date: { now: () => now },
    setTimeout: (fn, delay) => { const due = now + delay; setImmediate(() => { now = Math.max(now, due); fn(); }); return 1; },
    clearTimeout() {},
  });
  // A route's code is a function that gets an argument, or a whole call without one
  const run = async (route, arg) => {
    const r = await vm.runInContext(pageCode(route), context);
    return typeof r === "function" ? r(arg) : r;
  };
  return { asked, run, clock: () => now, expand: () => run("/api/v1/expand-queue", { maxPages: 4, maxTotal: 5000 }) };
}

// Asks for more songs until the page says it is done, as the bridge does
async function expandAll(page) {
  for (let step = 0; step < 100; step++) {
    const r = await page.expand();
    if (r.done) return r;
  }
  throw new Error("the queue never ends");
}

test("the whole playlist gets into the queue, also when a request fails now and then", async () => {
  for (const broken of [null, "VLLM", "page 3", "songs"]) {
    let left = 1;
    const page = fakePage({ fails: (what) => what === broken && left-- > 0 });
    const r = await expandAll(page);
    assert.equal(r.total, 968, `${broken || "nothing"} fails once: ${r.total} songs, ${r.reason}`);
    assert.match(r.reason, /^complete/);
  }
});

test("when requests keep failing, the queue is not called complete and goes on where it stopped", async () => {
  let online = false;
  const page = fakePage({ fails: (what) => what === "page 3" && !online });
  const r = await expandAll(page);
  assert.match(r.reason, /^fetch-error:/, "the bridge asks again after this reason");
  const lite = await page.run("/api/v1/queue-lite");
  assert.equal(lite.hasCont, true, "there is more to load");
  assert.equal(lite.expanded, false);
  online = true;
  const rest = await expandAll(page);
  assert.equal(rest.total, 968);
  assert.equal(page.asked.filter((x) => x === "VLLM").length, 1, "the list is not read from the start again");
});

test("a page that never answers does not keep the bridge asking for ever", async () => {
  const page = fakePage({ fails: (what) => what === "page 3" });
  let rounds = 0;
  let r;
  do { r = await expandAll(page); rounds++; } while (r.reason.startsWith("fetch-error:") && rounds < 50);
  assert.ok(rounds > 1 && rounds <= 11, `${rounds} rounds`);
  assert.equal(r.total, 300, "the songs from the pages before it are in the queue");
});

test("on a slow connection one step still ends before the bridge stops waiting", async () => {
  const page = fakePage({ ms: 5000 });
  const before = page.clock();
  const r = await page.expand();
  assert.equal(r.done, false);
  assert.ok(page.clock() - before < 22000, `the step took ${(page.clock() - before) / 1000} s, the bridge waits 25 s`);
});

test("liked songs: a failed page is asked for again, and an incomplete list says so", async () => {
  let left = 1;
  const once = await fakePage({ fails: (what) => what === "page 3" && left-- > 0 }).run("/api/v1/liked-songs", false);
  assert.deepEqual([once.ok, once.items.length, Boolean(once.partial)], [true, 968, false]);

  let online = false;
  const page = fakePage({ fails: (what) => what === "page 3" && !online });
  const part = await page.run("/api/v1/liked-songs", false);
  assert.deepEqual([part.ok, part.items.length, part.partial], [true, 300, true]);
  online = true;
  const full = await page.run("/api/v1/liked-songs", false);
  assert.deepEqual([full.items.length, Boolean(full.cached), Boolean(full.partial)], [968, false, false], "the incomplete list was not kept");
});

test("liked songs: no answer at all is an error, not an empty list", async () => {
  const r = await fakePage({ fails: () => true }).run("/api/v1/liked-songs", false);
  assert.equal(r.ok, false);
});

test("playlists: a list that could not be loaded is marked, so that the bridge keeps the old one", async () => {
  const lists = (fails) => fakePage({ fails }).run("/api/v1/playlists");
  const all = await lists(() => false);
  assert.deepEqual([all.mine.length, all.yt.length, all.mineOk, all.ytOk], [1, 2, true, true]);
  let left = 1;
  const once = await lists((what) => what === "FEmusic_liked_playlists" && left-- > 0);
  assert.deepEqual([once.mine.length, once.mineOk], [1, true]);
  const none = await lists((what) => what === "FEmusic_liked_playlists");
  assert.deepEqual([none.mine.length, none.yt.length, none.mineOk, none.ytOk], [0, 2, false, true]);
});
