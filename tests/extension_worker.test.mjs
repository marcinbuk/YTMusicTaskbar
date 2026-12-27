// The extension's background script and content script, run whole against a made-up browser: tabs that come and go,
// sites that are turned off in the popup, searches that nobody answers. No site and no widget is contacted.
//   node --test tests/extension_worker.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { list, player, settle, startPage, startWorker, YT } from "./extension_harness.mjs";

test("a site turned off in the popup leaves the widget at once and comes back when it is turned on", async (t) => {
  const w = await startWorker(t);
  const yt = w.openTab("11", YT, 1);
  yt.say(player("YouTube", "Song"));
  yt.say(list("YouTube", "Song", "Next"));
  assert.equal(w.widget.take(/^0 11 /).length, 1, "the player is in the widget");
  assert.ok(w.plugin.take(/^QUEUE\n0\t1/).length > 0);

  await w.turnOff("YouTube");
  assert.deepEqual(w.widget.take(/^2 /), ["2 11"], "its player is removed");
  const sent = w.plugin.take(/^(QUEUE|LIKED|PLAYLISTS|SITE)/);
  for (const empty of ["QUEUE\n", "LIKED\n", "PLAYLISTS\n", "SITE "]) assert.ok(sent.includes(empty), `sent: ${JSON.stringify(empty)}`);
  assert.equal((await w.popup({ event: "getBridgeStatus" })).tabs.length, 0, "and it is gone from the popup");

  yt.say({ event: "player", player: { position: 2, updatedAt: Date.now() } });
  yt.say(player("YouTube", "Song"));
  yt.say(list("YouTube", "Song", "Next"));
  assert.deepEqual(w.widget.take(/^[01] /), [], "what the page still sends is ignored");
  assert.deepEqual(w.plugin.take(/^(QUEUE|SITE)/), []);
  w.plugin.say("SEARCH 3 oasis");
  assert.deepEqual(w.plugin.take(/^SEARCHRES/), ["SEARCHRES 3 ERR\n"], "it is not searched either");
  assert.deepEqual(yt.asked("search"), []);

  await w.turnOff();
  yt.say(player("YouTube", "Song"));
  assert.equal(w.widget.take(/^0 11 /).length, 1, "turned on again, the player is back");
});

test("turning one site off leaves the player of another site alone", async (t) => {
  const w = await startWorker(t);
  const yt = w.openTab("11", YT, 1);
  const sc = w.openTab("12", "https://soundcloud.com/discover", 2);
  sc.say(player("SoundCloud", "Track", 1));
  t.mock.timers.tick(100);
  yt.say(player("YouTube", "Song"));
  yt.say(list("YouTube", "Song"));
  w.widget.sent.length = w.plugin.sent.length = 0;
  await w.turnOff("YouTube");
  assert.deepEqual(w.widget.take(/^2 /), ["2 11"]);
  const sites = w.plugin.take(/^SITE/);
  assert.equal(sites.at(-1), "SITE SoundCloud", "the lists now belong to the other tab");
});

test("the lists of a site go away with its last tab, even while another player is open", async (t) => {
  const w = await startWorker(t);
  const yt = w.openTab("11", YT, 1);
  const netflix = w.openTab("12", "https://www.netflix.com/watch/1", 2);
  yt.say(player("YouTube", "Song", 1));
  yt.say(list("YouTube", "Song"));
  t.mock.timers.tick(100);
  netflix.say(player("Netflix", "Film"));
  w.plugin.sent.length = 0;
  yt.close();
  w.tick(5001);
  const sent = w.plugin.take(/^(QUEUE|SITE)/);
  assert.ok(sent.includes("QUEUE\n") && sent.includes("SITE "), JSON.stringify(sent));
});

test("an idle tab does not take the lists over while a tab of the shown site is open", async (t) => {
  const w = await startWorker(t);
  const yt = w.openTab("11", "https://www.youtube.com/", 1);
  yt.say(list("YouTube", "Video"));
  assert.deepEqual(w.plugin.take(/^SITE/), ["SITE YouTube"], "with nothing shown yet the first tab sets the site");
  w.plugin.say("SEARCH 4 daft punk");
  const twitch = w.openTab("12", "https://www.twitch.tv/directory", 2);
  twitch.say(list("Twitch", "channel"));
  assert.deepEqual(w.plugin.take(/^(SITE|QUEUE)/), [], "a change of the site would clear the text being typed");
  yt.close();
  w.tick(5001);
  w.plugin.sent.length = 0;
  twitch.say(list("Twitch", "channel"));
  assert.deepEqual(w.plugin.take(/^SITE/), ["SITE Twitch"], "its tab is closed: now the other one may");
});

test("a picked row goes to the tab that found it, also while its port is being replaced", async (t) => {
  const w = await startWorker(t);
  const first = w.openTab("11", "https://www.youtube.com/", 1);
  const other = w.openTab("12", "https://www.youtube.com/", 2);
  w.plugin.say("SEARCH 7 daft punk");
  assert.deepEqual(first.asked("search").map((m) => m.query), ["daft punk"]);
  first.say({ event: "ytmSearchRes", seq: 7, items: [{ idx: 0, title: "One" }], err: false, label: "YouTube" });
  assert.equal(w.plugin.take(/^SEARCHRES 7 NEW YouTube\n0\t/).length, 1);

  w.tick(250_000); // the worker replaces a port before Chrome does; the page connects again half a second later
  assert.equal(first.port.closed, true);
  w.plugin.say("SEARCHPLAY 7 0");
  w.tick(500);
  first.connect();
  w.tick(3000);
  assert.deepEqual(first.asked("searchPlay").map((m) => [m.seq, m.idx]), [[7, 0]]);

  first.close(); // the page is loaded again (music.youtube.com does that for every pick): a new port with a new name
  first.connect("99");
  w.plugin.say("SEARCHPLAY 7 1");
  assert.deepEqual(first.asked("searchPlay").map((m) => m.idx), [0, 1]);
  assert.deepEqual(other.asked("searchPlay"), [], "the other tab knows nothing about these rows");
});

test("a tab that never answers ends in 'failed', and its late answer changes nothing", async (t) => {
  const w = await startWorker(t);
  const yt = w.openTab("11", "https://www.youtube.com/", 1);
  w.plugin.say("SEARCH 8 oasis");
  w.tick(14_000);
  assert.deepEqual(w.plugin.take(/^SEARCHRES/), []);
  w.tick(1_500);
  assert.deepEqual(w.plugin.take(/^SEARCHRES/), ["SEARCHRES 8 ERR\n"]);
  yt.say({ event: "ytmSearchRes", seq: 8, items: [{ idx: 0, title: "Late" }], err: false });
  assert.deepEqual(w.plugin.take(/^SEARCHRES/), []);
  w.plugin.say("SEARCH 9 blur");
  yt.say({ event: "ytmSearchRes", seq: 9, items: [], err: false, label: "YouTube" });
  w.tick(20_000);
  assert.deepEqual(w.plugin.take(/^SEARCHRES/), ["SEARCHRES 9 NEW YouTube\n"], "an answer in time ends the wait");
});

test("the page: turned off and on again, the first message describes the whole player", async (t) => {
  const state = { name: "YouTube", title: "Song", artist: "Artist", state: 0, volume: 100, position: 1 };
  const p = await startPage(t, (what) => (/^getPlayer/.test(what) ? { ...state } : []));
  const settings = (disabledSites) => p.ask({ event: "settingsUpdated", settings: { disabledSites, enabledSanitizationId: [] } });
  const lastPlayer = async () => { await p.ask({ event: "getPlayerOptimized" }); return p.sent("player").at(-1).player; };
  assert.equal((await lastPlayer()).title, "Song");
  state.position = 2;
  assert.deepEqual(Object.keys(await lastPlayer()).sort(), ["position", "updatedAt"], "normally only what changed");
  await settings([]);
  state.position = 3;
  assert.deepEqual(Object.keys(await lastPlayer()).sort(), ["position", "updatedAt"], "also after another setting was changed");
  await settings(["YouTube"]);
  const before = p.sent("player").length;
  await p.ask({ event: "getPlayerOptimized" });
  assert.equal(p.sent("player").length, before, "off: nothing");
  await settings([]);
  const back = await lastPlayer();
  assert.deepEqual([back.name, back.title, back.artist, back.state], ["YouTube", "Song", "Artist", 0]);
});

test("the page: no answer from the page script is an error, not 'no results'", async (t) => {
  let reply = { err: false, items: [{ idx: 0, title: "One" }], label: "YouTube" };
  const p = await startPage(t, (what) => (what === "search" ? reply : []));
  const search = async (seq) => { await p.ask({ event: "search", seq, query: "x" }); return p.sent("ytmSearchRes").find((m) => m.seq === seq); };
  let r = await search(1);
  assert.deepEqual([r.err, r.items.length], [false, 1]);
  reply = { err: false, items: [], label: "YouTube" };
  r = await search(2);
  assert.deepEqual([r.err, r.items.length], [false, 0], "nothing found");
  reply = []; // what the page script sends when it fails
  assert.equal((await search(3)).err, true);
  reply = undefined; // no page script at all
  p.ask({ event: "search", seq: 4, query: "x" });
  t.mock.timers.tick(12_001);
  await settle();
  assert.equal(p.sent("ytmSearchRes").find((m) => m.seq === 4)?.err, true);
});

test("the page: an answer that comes while the port is being replaced is not lost", async (t) => {
  const p = await startPage(t, (what) => (what === "search" ? { err: false, items: [], label: "YouTube" } : []));
  const [old] = p.ports;
  old.closed = true; // disconnected by the worker
  await p.ask({ event: "search", seq: 5, query: "x" }, old);
  old.lost();
  t.mock.timers.tick(500);
  assert.equal(p.ports.length, 2, "connected again");
  t.mock.timers.tick(500);
  assert.deepEqual(p.ports[1].sent.filter((m) => m.event === "ytmSearchRes").map((m) => m.seq), [5]);
});
