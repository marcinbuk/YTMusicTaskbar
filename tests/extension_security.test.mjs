// What websites and other programs on this PC cannot do through the browser extension: pose as another site or as the
// widget, take over another tab, make the extension ask addresses inside the PC, or press buttons that nobody clicked.
//   node --test tests/extension_security.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { hmac } from "./bridge_harness.mjs";
import { hello, list, player, readExt, SECRET, settle, startPage, startWorker, until, YT } from "./extension_harness.mjs";

const SPOTIFY = "https://open.spotify.com/";
const TWITCH = "https://www.twitch.tv/somebody";
const fields = (line) => line.split(/(?<!\\)\|/);

// --- Tabs ----------------------------------------------------------------

test("the browser says which site a tab shows, not the page", async (t) => {
  const w = await startWorker(t);
  const twitch = w.openTab("11", TWITCH, 1);
  twitch.say(player("YouTube Music", "Song"));
  assert.equal(fields(w.widget.take(/^0 11 /)[0])[1], "Twitch");
  twitch.say(list("YouTube", "Song"));
  assert.deepEqual(w.plugin.take(/^SITE/).at(-1), "SITE Twitch");

  const strangers = [
    w.openTab("21", "https://evil.example/", 2), w.openTab("22", "http://www.youtube.com/watch?v=1", 3),
    w.openTab("23", "https://soundcloud.com/x", 4, 7), w.openTab("24", "https://bandcamp.com.evil.example/", 5),
    w.openTab("25", "https://evilbandcamp.com/", 6), w.openTab("26", "", 7), w.openTab("27", "https://toString/", 8),
  ];
  w.tick(250);
  for (const s of strangers) {
    s.say(player("YouTube", "Song"));
    s.say(list("YouTube", "Song"));
    assert.deepEqual(s.got, [], `${s.port.sender.url} is not asked for anything`);
  }
  assert.deepEqual(w.widget.take(/^0 2\d /), []);

  w.openTab("31", "https://www.youtube.com/embed/abc", 9, 12).say(player("Spotify", "Clip"));
  assert.equal(fields(w.widget.take(/^0 31 /)[0])[1], "YouTube Embeds", "only YouTube's player works inside other pages");
  w.openTab("32", "https://somebody.bandcamp.com/album/x", 10).say(player("Bandcamp", "Song"));
  assert.equal(fields(w.widget.take(/^0 32 /)[0])[1], "Bandcamp");
});

test("a tab cannot take over the connection of another one", async (t) => {
  const w = await startWorker(t);
  const yt = w.openTab("11", YT, 1);
  yt.say(player("YouTube", "Song"));
  const thief = w.openTab("11", TWITCH, 2);
  const frame = w.openTab("11", "https://www.youtube.com/embed/x", 1, 5);
  w.widget.sent.length = 0;
  for (const other of [thief, frame]) {
    other.say(player("Twitch", "Not a song"));
    assert.equal(other.port.hear, undefined, "nobody listens to it");
    assert.equal(other.port.closed, false, "or it would come back twice a second");
    other.close();
  }
  w.tick(6000);
  assert.deepEqual(w.widget.take(/^[012] /), [], "the player of the first tab stays as it was");
  assert.ok(yt.asked("getPlayerOptimized").length > 0);

  yt.close();
  const early = w.openTab("11", TWITCH, 2);
  assert.equal(early.port.hear, undefined, "its place is kept while the page connects again");
  w.tick(5001);
  assert.deepEqual(w.widget.take(/^2 /), ["2 11"]);
  for (const name of ["info", "0", "-5", "01", "1e3", "1.5", "1000000001", "__proto__", ""]) {
    assert.equal(w.openTab(name, YT, 3).port.hear, undefined, `name: "${name}"`);
  }
});

test("a tab that is closed while its connection is being replaced leaves no player behind", async (t) => {
  const w = await startWorker(t);
  w.openTab("11", YT, 1).say(player("YouTube", "Song"));
  w.widget.sent.length = 0;
  w.tick(250_000);
  assert.deepEqual(w.widget.take(/^2 /), []);
  w.tick(5001);
  assert.deepEqual(w.widget.take(/^2 /), ["2 11"]);
});

test("a player holds only what a player has", async (t) => {
  const w = await startWorker(t);
  const yt = w.openTab("11", YT, 1);
  yt.say(player("YouTube", `${"x".repeat(900)}`, 0, {
    id: 99, artist: "a|b\nc\\", album: { x: 1 }, duration: "abc", position: Infinity, shuffle: "yes", canSetState: 1,
    activeAt: Date.now() + 1e9, cover: "http://127.0.0.1:26539/status", extra: "field",
  }));
  const [line] = w.widget.take(/^0 /);
  const f = fields(line);
  assert.equal(f[0], "0 11 11", "it cannot choose another number");
  assert.equal(f[2].length, 500);
  assert.equal(f[3], "a\\|b c", "nothing that would move the fields after it");
  assert.deepEqual([f[4], f[5]], ["\u0001", "\u0001"], "no album, no cover");
  assert.deepEqual([f[7], f[8]], ["0", "0"]);
  assert.deepEqual([f[12], f[15]], ["1", "1"]);
  assert.equal(f[25], String(Date.now()), "nobody is active in the future: that player could never be replaced");
  assert.equal(f.length, 27);
  assert.deepEqual(w.calls.fetched, []);
});

test("the settings belong to the popup, not to the pages", async (t) => {
  const w = await startWorker(t);
  const page = { id: "test", url: YT, tab: { id: 1 }, frameId: 0 };
  for (const event of ["saveSettings", "reconnectAll", "pairAgain", "getBridgeStatus"]) {
    assert.equal(await w.message({ event, settings: { disabledSites: ["YouTube"] } }, page), null, event);
    assert.equal(await w.message({ event, settings: { disabledSites: ["YouTube"] } }, { id: "another", url: "chrome-extension://another/popup.html" }), null, event);
  }
  assert.equal(w.store.disabledSites, undefined);
  assert.equal(w.store.ytmPairing.key.length, 64, "the pairing is still there");
  assert.deepEqual([...(await w.message({ event: "getSettings" }, page)).disabledSites], []);
  assert.ok(Number.isInteger(await w.message({ event: "getPortId" }, page)));
  assert.equal(w.calls.access, "TRUSTED_CONTEXTS", "pages cannot read the storage with the widget's key");

  await w.popup({ event: "saveSettings", settings: { disabledSites: ["Kick"], useDesktopPlayers: "yes", enabledSanitizationId: [1], ytmPairing: {}, other: 1 } });
  assert.deepEqual([w.store.disabledSites, w.store.useDesktopPlayers, w.store.enabledSanitizationId], [["Kick"], true, ["sanitizeArtist"]]);
  assert.deepEqual([w.store.other, w.store.ytmPairing.key.length], [undefined, 64]);

  w.widget.sent.length = 0;
  const report = (eventId, eventResult) => w.message({ event: "sendEventResult", eventSocketPort: 8974, eventId, eventResult }, page);
  await report("17", 1);
  await report("18 1\n2 11", 1);
  await report("19", "1 2 3");
  assert.deepEqual(w.widget.take(/./), ["3 17 1"]);
});

test("a site that is turned off is not asked and not heard, the players inside other pages neither", async (t) => {
  const w = await startWorker(t);
  const embed = w.openTab("11", "https://www.youtube.com/embed/abc", 1, 3);
  embed.say(player("YouTube Embeds", "Clip"));
  embed.say({ event: "pipState", active: true });
  w.plugin.sent.length = 0;
  await w.turnOff("YouTube");
  assert.deepEqual(w.widget.take(/^2 /), ["2 11"]);
  assert.ok(w.plugin.take(/^PIPSTATE/).includes("PIPSTATE 0"));
  embed.got.length = 0;
  w.tick(1000);
  assert.deepEqual(embed.asked("getPlayerOptimized"), []);
  embed.say({ event: "pipState", active: true });
  assert.deepEqual(w.plugin.take(/^PIPSTATE/), []);
});

// --- Picture-in-Picture --------------------------------------------------

test("a page cannot come to the front by itself, only once after a click on the PiP button", async (t) => {
  const w = await startWorker(t);
  const yt = w.openTab("11", YT, 1);
  const twitch = w.openTab("12", TWITCH, 2);
  yt.say(player("YouTube", "Song"));
  const answer = (tab, reqId, res = { ok: false, needGesture: true }) => tab.say({ event: "pipToggleResult", reqId, res });
  const focused = async () => { await settle(); w.tick(50); return [w.calls.windows.splice(0).length, w.plugin.take(/^PIP_NEED_KEY/).length]; };
  answer(yt, 1);
  assert.deepEqual(await focused(), [0, 0], "nobody has clicked");

  w.plugin.say("TOGGLEPIP");
  const { reqId } = yt.asked("togglePip").at(-1);
  answer(twitch, reqId);
  answer(yt, reqId + 1);
  assert.deepEqual(await focused(), [0, 0], "another tab was asked, or something else");
  twitch.say({ event: "pipAck" });
  assert.deepEqual(w.plugin.take(/^PIP_ACK/), []);
  answer(yt, reqId);
  assert.deepEqual(await focused(), [1, 1]);
  yt.say({ event: "pipAck" });
  assert.deepEqual(w.plugin.take(/^PIP_ACK/), ["PIP_ACK"]);
  answer(yt, reqId);
  assert.deepEqual(await focused(), [0, 0], "once");

  w.plugin.say("TOGGLEPIP");
  w.tick(5001);
  answer(yt, yt.asked("togglePip").at(-1).reqId);
  assert.deepEqual(await focused(), [0, 0], "too late");
});

test("a tab that only claims to show PiP does not get the click", async (t) => {
  const w = await startWorker(t);
  const yt = w.openTab("11", YT, 1);
  yt.say(player("YouTube", "Song"));
  const twitch = w.openTab("12", TWITCH, 2);
  const spotify = w.openTab("13", SPOTIFY, 3);
  spotify.say({ event: "pipState", active: true });
  assert.deepEqual(w.plugin.take(/^PIPSTATE/), [], "this site has no videos");
  twitch.say({ event: "pipState", active: true });
  w.plugin.say("TOGGLEPIP");
  assert.deepEqual(yt.asked("togglePip"), []);
  twitch.say({ event: "pipToggleResult", reqId: twitch.asked("togglePip")[0].reqId, res: { ok: false, needGesture: true } });
  await settle();
  assert.deepEqual(w.calls.windows, [], "it does not come to the front");
  assert.equal(yt.asked("togglePip").length, 1, "the video that plays gets the click");
});

// --- Playlists -----------------------------------------------------------

test("only names of playlists go to the pages", async (t) => {
  const w = await startWorker(t);
  const cases = {
    [YT]: { good: ["PLabc_-123", "LL", "RDCLAK5uy"], bad: ["PL x", "a/../../b", "x&list=y", "javascript:alert(1)", "a", "x".repeat(101)] },
    [SPOTIFY]: { good: ["sp:collection", "sp:spotify:playlist:37i9dQ", "sp:spotify:user:some%20body:collection"], bad: ["sp:", "sp:/x", "spotify:playlist:1", "sp:spotify:x/../y", "sp:collection/x"] },
    "https://soundcloud.com/discover": { good: ["sc:/somebody/sets/mix", "sc:/discover/sets/your-mix::user:1"], bad: ["sc://evil.example", "sc:/\\evil.example", "sc:evil.example", "sc:/a b", "/x"] },
  };
  let id = 10;
  for (const [url, { good, bad }] of Object.entries(cases)) {
    const tab = w.openTab(String(++id), url, id);
    t.mock.timers.tick(10);
    tab.say(player("?", "Song"));
    for (const pid of [...good, ...bad]) w.plugin.say(`PLAYPL ${pid}`);
    assert.deepEqual(tab.asked("playPlaylist").map((m) => m.pid), good, url);
  }
});

// --- Covers --------------------------------------------------------------

const jpeg = (width, height, size = 4000) => {
  const b = new Uint8Array(size);
  b.set([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3]);
  return b;
};
const png = (width, height) => {
  const b = new Uint8Array(4000);
  b.set([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  return b;
};
const webp = (kind, write) => {
  const b = new Uint8Array(4000);
  b.set(new TextEncoder().encode(`RIFF....WEBP${kind}`));
  write(new DataView(b.buffer));
  return b;
};
const COVER = "https://i.scdn.co/image/abc";
const play = (w, cover) => w.openTab("11", SPOTIFY, 1).say(player("Spotify", "Song", 0, { cover }));

test("covers come only from the picture servers of the sites, over HTTPS", async (t) => {
  const w = await startWorker(t);
  const yt = w.openTab("11", YT, 1);
  const refused = [
    "http://127.0.0.1:26538/api/v1/next", "http://localhost/", "http://192.168.1.1/reboot", "https://evil.example/a.jpg",
    "https://i.ytimg.com.evil.example/a.jpg", "https://evilytimg.com/a.jpg", "https://i.ytimg.com:8443/a.jpg",
    "https://me:secret@i.ytimg.com/a.jpg", "file:///C:/Windows/win.ini", "\\\\server\\share\\a.jpg", "data:image/png;base64,AAAA",
    "blob:https://www.youtube.com/1", "javascript:alert(1)", "//i.ytimg.com/a.jpg", `https://i.ytimg.com/${"a".repeat(2100)}`, 5, { x: 1 },
  ];
  yt.say(player("YouTube", "Song"));
  yt.say({ event: "ytmQueue", items: refused.map((cover, idx) => ({ idx, title: `T${idx}`, cover })) });
  yt.say({ event: "ytmPlaylists", items: refused.map((cover, idx) => ({ id: `P${idx}`, cat: 1, title: `T${idx}`, cover })) });
  yt.say({ event: "ytmLiked", items: refused.map((cover, idx) => ({ idx, title: `T${idx}`, cover })) });
  for (const cover of refused) yt.say(player("YouTube", "Song", 0, { cover }));
  await settle();
  assert.deepEqual(w.calls.fetched, []);
  for (const line of w.widget.take(/^[01] 11 /)) assert.ok(["", "\u0001"].includes(fields(line)[5]), line);

  yt.say({ event: "ytmQueue", items: [{ idx: 0, title: "A", cover: "http://i.ytimg.com/vi/x/mqdefault.jpg" }] });
  await until("the picture", () => w.calls.fetched.length === 1);
  const [asked] = w.calls.fetched;
  assert.equal(asked.url, "https://i.ytimg.com/vi/x/mqdefault.jpg");
  assert.deepEqual([asked.credentials, asked.redirect], ["omit", "error"], "no cookies, and no way on to another address");
  assert.ok(asked.signal, "and not for ever");
});

test("a cover is unpacked only when its size is sensible, and always packed again", async (t) => {
  const endless = () => new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(1 << 20)); } });
  const headers = { "content-type": "image/jpeg" };
  const answers = {
    "a JPEG": { body: jpeg(640, 640), type: "image/jpeg" },
    "a PNG": { body: png(640, 640), type: "image/png" },
    "a small WebP": { body: webp("VP8 ", (v) => { v.setUint16(26, 640, true); v.setUint16(28, 360, true); }), type: "image/jpeg" },
    "a WebP without losses": { body: webp("VP8L", (v) => { v.setUint32(21, 639 | (359 << 14), true); }), type: "image/jpeg" },
    "a big WebP": { body: webp("VP8X", (v) => { v.setUint32(24, 1279, true); v.setUint32(26, 719 << 8, true); }), type: "image/jpeg" },
    "a JPEG that needs gigabytes": { body: jpeg(60000, 60000) },
    "a PNG that needs gigabytes": { body: png(100000, 100000) },
    "a WebP that needs gigabytes": { body: webp("VP8X", (v) => { v.setUint32(24, 16383, true); v.setUint32(26, 16383 << 8, true); }) },
    "an SVG": { body: "<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'></svg>" },
    "a page": { body: "<html>".padEnd(5000, "x") },
    "a file that ends too early": { body: new Uint8Array([0xff, 0xd8, 0xff]) },
    "nothing": { body: "" },
    "a file that says how big it is": { body: jpeg(640, 640), headers: { ...headers, "content-length": "9000000" } },
    "a file that never ends": { body: endless() },
    "an error": { body: jpeg(640, 640), status: 404 },
  };
  for (const [what, { body, type, status = 200, headers: h = headers }] of Object.entries(answers)) {
    await t.test(what, async (st) => {
      const w = await startWorker(st, { fetch: async () => new Response(body, { status, headers: h }) });
      play(w, COVER);
      if (!type) {
        await until("the download", () => w.calls.fetched.length === 1);
        for (let i = 0; i < 20; i++) await settle();
        assert.deepEqual([w.calls.canvases.length, w.widget.pictures.length], [0, 0]);
        return;
      }
      const [sent] = await until("the cover", () => w.widget.pictures.length && w.widget.pictures);
      assert.equal(new DataView(sent.buffer).getUint32(0, true), 11, "for this player");
      assert.deepEqual([sent.length, sent[4]], [204, 7], "the picture from the canvas, not the file from the internet");
      assert.equal(w.calls.canvases[0].type, type);
      assert.deepEqual([w.calls.canvases[0].width, w.calls.canvases[0].height], [640, 320]);
    });
  }
});

test("every picture server is one that the extension may ask", () => {
  const { host_permissions: allowed, permissions } = JSON.parse(readExt("manifest.json"));
  assert.deepEqual(permissions, ["storage"]);
  const hosts = new Function(`${/const COVER_HOSTS = \[[\s\S]*?\];/.exec(readExt("sw.js"))[0]}return COVER_HOSTS;`)();
  const covers = (host, pattern) => host === pattern || host.endsWith(`.${pattern}`);
  for (const p of allowed) {
    const domain = /^https:\/\/\*\.([\w.-]+)\/\*$/.exec(p)?.[1];
    assert.ok(domain, `${p} is one domain over HTTPS`);
    assert.ok(hosts.some((h) => covers(h, domain)), `the extension does not need ${p}`);
  }
});

// --- The widget ----------------------------------------------------------

const pairing = { id: "ab".repeat(16), key: hmac(SECRET, `ext\n${"ab".repeat(16)}`) };

test("at the first meeting the widget gives a key, later it has to prove that it has it", async (t) => {
  const w = await startWorker(t, { meet: false });
  const first = await w.next(8975);
  const url = new URL(first.url);
  assert.equal(url.pathname, "/v2");
  assert.match(url.search, /^\?id=[0-9a-f]{32}&n=[0-9a-f]{32}&new=1$/);
  const yt = w.openTab("11", YT, 1);
  yt.say(player("YouTube", "Song"));
  first.open();
  await settle();
  assert.deepEqual(first.sent, [], "nothing is sent before the widget has said who it is");
  first.say(hello(first.url));
  first.say("SEARCH 3 oasis");
  await until("the search", () => yt.asked("search").length === 1);
  assert.ok(first.sent.includes("SITE YouTube"));
  assert.equal((await w.popup({ event: "getBridgeStatus" })).pairing, "ok");
  const { id, key } = w.store.ytmPairing;
  assert.equal(id, url.searchParams.get("id"));
  assert.match(key, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(w.store).includes(SECRET));

  first.close();
  w.tick(501);
  const again = await w.greet(first);
  assert.match(new URL(again.url).search, new RegExp(`^\\?id=${id}&n=[0-9a-f]{32}$`), "the key is not asked for again");
  assert.notEqual(new URL(again.url).searchParams.get("n"), url.searchParams.get("n"));
  assert.ok(again.sent.includes("SITE YouTube"));
});

test("another program on the widget's port learns nothing and cannot do anything", async (t) => {
  const old = hello(`ws://x/?id=${pairing.id}&n=${"0".repeat(32)}`);
  const says = {
    "an old widget's first word": () => "GET",
    "a search": () => "SEARCH 1 x",
    "no key": () => "HELLO none",
    "another key": (url) => hello(url, "00".repeat(32)),
    "another key, offered as new": (url) => hello(`${url}&new=1`, "00".repeat(32)),
    "a proof from an earlier connection": () => old,
    "an empty message": () => "",
  };
  for (const [what, say] of Object.entries(says)) {
    await t.test(what, async (st) => {
      const w = await startWorker(st, { meet: false, storage: { ytmPairing: { ...pairing } } });
      const yt = w.openTab("11", YT, 1);
      yt.say(player("YouTube", "Song"));
      const ws = await w.next(8975);
      ws.open();
      ws.say(say(ws.url));
      for (const more of ["GET", "SEARCH 2 y", "TOGGLEPIP", "PLAY 0"]) ws.say(more);
      await until("the end of the connection", () => ws.readyState === 3);
      assert.deepEqual([ws.sent, ws.pictures], [[], []]);
      assert.deepEqual([yt.asked("search"), yt.asked("togglePip"), yt.asked("playQueueIndex")], [[], [], []]);
      assert.equal(w.WebSocket.all.filter((s) => s.url.includes(":8974")).length, 0, "nor is anything sent to port 8974");
      const status = await w.popup({ event: "getBridgeStatus" });
      assert.deepEqual([status.queueConnected, status.pairing, w.calls.badge], [false, "changed", "!"], "the user is told");
      assert.deepEqual(w.store.ytmPairing, pairing);

      w.tick(501); // the real widget is back
      await w.greet(ws);
      assert.equal(w.calls.badge, "");
    });
  }
});

test("a program that opens the port and says nothing does not hold the extension up", async (t) => {
  const w = await startWorker(t, { meet: false, storage: { ytmPairing: { ...pairing } } });
  const ws = await w.next(8975);
  ws.open();
  w.tick(5001);
  assert.equal(ws.readyState, 3);
  assert.equal((await w.popup({ event: "getBridgeStatus" })).pairing, "", "that alone is no reason to worry anybody");
  w.tick(501);
  await w.next(8975, ws);
});

test("after a new installation the user pairs the extension again in the popup", async (t) => {
  const w = await startWorker(t, { meet: false, storage: { ytmPairing: { id: "cd".repeat(16), key: "12".repeat(32) } } });
  const ws = await w.next(8975);
  ws.open();
  ws.say(hello(ws.url));
  await until("the refusal", () => w.calls.badge === "!");
  assert.deepEqual({ ...(await w.popup({ event: "pairAgain" })) }, { ok: true });
  assert.equal(w.calls.badge, "");
  const second = await w.greet(ws);
  const { id } = w.store.ytmPairing;
  assert.notEqual(id, "cd".repeat(16));
  assert.equal((await w.popup({ event: "getBridgeStatus" })).pairing, "ok");
  await w.popup({ event: "pairAgain" }); // also while everything works
  await w.greet(second);
  assert.equal(second.readyState, 3);
  assert.notEqual(w.store.ytmPairing.id, id);
});

test("a widget from before the keys still works, until the extension has met a newer one", async (t) => {
  const w = await startWorker(t, { meet: false });
  const yt = w.openTab("11", YT, 1);
  yt.say(player("YouTube", "Song"));
  const ws = await w.next(8975);
  ws.open();
  ws.say("GET");
  await until("the lists", () => ws.sent.includes("SITE YouTube"));
  assert.ok(yt.asked("getQueue").length > 0);
  assert.ok(!ws.sent.includes("WNPCHECK"), "it would not understand this");
  await w.next(8974);
  assert.equal((await w.popup({ event: "getBridgeStatus" })).pairing, "old");
  assert.equal(w.store.ytmPairing, undefined);
  ws.close(); // the widget is updated
  w.tick(501);
  await w.greet(ws);
  assert.equal((await w.popup({ event: "getBridgeStatus" })).pairing, "ok");
  assert.equal(w.store.ytmPairing.key.length, 64);
});

test("port 8974 is used only when the widget says that it is its own", async (t) => {
  const w = await startWorker(t, { meet: false });
  await settle();
  assert.equal(w.WebSocket.all.filter((s) => s.url.includes(":8974")).length, 0, "not before the widget is there");
  const ws = await w.next(8975);
  ws.open();
  ws.say(hello(ws.url));
  const questions = () => ws.sent.filter((s) => s === "WNPCHECK").length;
  const count = () => w.WebSocket.all.filter((s) => s.url.includes(":8974")).length;
  await until("the question", () => questions() === 1);
  ws.say("WNPCHECK 0");
  await settle();
  assert.equal(count(), 0);
  w.tick(501);
  await until("the next question", () => questions() === 2);
  w.tick(5001); // no answer
  await settle();
  assert.equal(count(), 0);
  w.tick(1001);
  await until("one more", () => questions() === 3);
  ws.say("WNPCHECK 1");
  const wnp = await w.next(8974);
  assert.equal(new URL(wnp.url).hostname, "127.0.0.1");
});

test("without its storage the extension does not connect, it would have to trust anybody", async (t) => {
  const w = await startWorker(t, { meet: false, brokenStorage: true, storage: { ytmPairing: { ...pairing } } });
  assert.deepEqual(w.WebSocket.all, []);
  w.tick(501);
  await settle();
  assert.deepEqual(w.WebSocket.all, []);
  w.brokenStorage = false;
  w.tick(1001);
  assert.equal(new URL((await w.next(8975)).url).searchParams.get("id"), pairing.id, "it can read it again");
});

// --- The content script and the page script --------------------------------

test("the content script works on the supported sites only, and only in the page itself", async (t) => {
  const cases = [
    ["https://soundcloud.com/discover", {}, 1], ["https://soundcloud.com/discover", { framed: true }, 0],
    ["https://www.youtube.com/embed/x", { framed: true }, 1], ["https://www.youtube.com/watch?v=1", { framed: true }, 0],
    ["https://www.youtube.com/embed/x", { framed: true, disabledSites: ["YouTube"] }, 0],
    ["https://bandcamp.com/x", {}, 1], ["https://somebody.bandcamp.com/x", {}, 1],
    ["https://somebody.bandcamp.com/x", { framed: true }, 0], ["https://notbandcamp.com/", { marker: '[content="@bandcamp"]' }, 0],
    ["https://evil.example/", { marker: "#plex" }, 0], ["https://evil.example/", { marker: 'link[title="Invidious"]' }, 0],
    ["https://evil.example/", { marker: '[content="Jellyfin"]' }, 0],
  ];
  for (const [url, options, connections] of cases) {
    await t.test(`${url} ${JSON.stringify(options)}`, async (st) => {
      const p = await startPage(st, () => [], url, options);
      assert.equal(p.ports.length, connections);
      assert.equal(p.scripts.length, connections);
    });
  }
});

test("the page can neither ask what other tabs play nor push lists that nobody wanted", async (t) => {
  let liked = null;
  const p = await startPage(t, (what) => (what === "getLiked" ? liked : []));
  p.hear({ type: "wnp-info", subscribe: true });
  p.hear({ type: "wnp-info", command: { x: 1 } });
  p.hear(null);
  await settle();
  assert.deepEqual(p.ports.map((x) => x.name), ["11"], "no second connection");
  assert.deepEqual(p.posted.filter((m) => m.data.type === "wnp-info"), []);

  const push = { type: "wnp-liked-push", items: [{ idx: 0, title: "Pushed" }] };
  p.hear(push);
  assert.deepEqual(p.sent("ytmLiked"), [], "nobody has asked");
  liked = undefined; // the page script is still collecting
  p.ask({ event: "getLiked", force: false });
  await settle();
  p.hear(push, {});
  assert.deepEqual(p.sent("ytmLiked"), [], "this came from another window");
  p.hear(push);
  assert.deepEqual(p.sent("ytmLiked").map((m) => m.items[0].title), ["Pushed"], "the first part of a long list");
  assert.ok(p.posted.length > 0);
  for (const m of p.posted) assert.equal(m.target, "https://www.youtube.com", `${m.data.type} is only for this page`);
});

test("on a site that is turned off no command reaches the page", async (t) => {
  const asked = [];
  const p = await startPage(t, (what) => { asked.push(what); return []; });
  await p.ask({ event: "settingsUpdated", settings: { disabledSites: ["YouTube"], enabledSanitizationId: [] } });
  asked.length = 0;
  for (const event of ["getQueue", "playQueueIndex", "getPlaylists", "playPlaylist", "getLiked", "playLiked", "togglePip", "armPip", "search", "searchPlay", "getPlayer"]) {
    await p.ask({ event, idx: 0, pid: "x", seq: 1, query: "x" });
  }
  p.hear({ type: "wnp-pip-state", active: true });
  assert.deepEqual(asked, []);
  assert.deepEqual(p.sent("pipState"), []);
});

// The page script's own part: who may give it orders
function pageScript() {
  const src = readExt("injected.js");
  const part = (from, to) => { const a = src.indexOf(from); const b = src.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return src.slice(a, b + to.length); };
  return { src, part };
}

test("the page script takes orders only from its own page", async () => {
  const { src, part } = pageScript();
  assert.ok(!src.includes('},"*")'), "nothing is sent to windows of other sites");
  const fromUs = part("function _wnpFromUs(e){", "}");
  const players = part('window.addEventListener("message",(n=>{', "Xe(r,t.FAILED)}}));");
  const lists = `${part('window.addEventListener("message",(async e=>{', "window.location.origin)}))")};`;
  const origin = "https://www.youtube.com";
  const run = async (event) => {
    const heard = [];
    const done = [];
    const window = { location: { origin }, addEventListener: (_, f) => heard.push(f), postMessage: (m) => done.push(["answer", m.type, m.returnValue]) };
    const site = { info: { name: () => "YouTube" }, events: { setState: (v) => done.push(["setState", v]) } };
    const args = { window, ze: [site], Xe: (_, v) => done.push(["result", v]), t: { SUCCEEDED: 1, FAILED: 2 }, e: Error, console, _ytmPlayQueue: async (n) => { done.push(["play", n]); return true; } };
    new Function(...Object.keys(args), `${fromUs}${players}${lists}`)(...Object.values(args));
    const from = event.from === "another window" ? {} : window;
    for (const f of heard) await f({ source: from, origin: event.origin ?? origin, data: event.data });
    return done;
  };
  const order = (func, args) => ({ type: "wnp-message", messageId: "1", siteName: "YouTube", func, args });
  const queue = { type: "wnp-queue-req", messageId: "1", action: "play", idx: 4 };
  assert.deepEqual(await run({ data: order("setState", 1) }), [["setState", 1], ["result", 1]]);
  assert.deepEqual(await run({ data: queue }), [["play", 4], ["answer", "wnp-queue-res", true]]);
  for (const data of [order("setState", 1), queue]) {
    assert.deepEqual(await run({ data, from: "another window" }), []);
    assert.deepEqual(await run({ data, origin: "https://ads.example" }), []);
  }
  for (const name of ["constructor", "__proto__", "toString", "missing"]) {
    assert.deepEqual(await run({ data: order(name, "x") }), [["result", 2]], name);
  }
  assert.deepEqual(await run({ data: null }), []);
});

test("SoundCloud: a playlist is always a page of soundcloud.com", () => {
  const { part } = pageScript();
  const code = `${part("function _scPathFromUrl(u){", 'catch{return""}}')}${part("function _scPlayPlaylist(pid){", "}catch{return!1}}")}`;
  const { _scPathFromUrl: pathOf } = new Function(`${code};return {_scPathFromUrl};`)();
  assert.equal(pathOf("https://soundcloud.com/a/sets/b/"), "/a/sets/b");
  assert.equal(pathOf("https://m.soundcloud.com/a/sets/b?x=1#y"), "/a/sets/b");
  for (const bad of ["https://evilsoundcloud.com/a", "https://soundcloud.com.evil.example/a", "https://soundcloud.com//evil.example/a", "https://soundcloud.com/.//evil.example", "", "https://soundcloud.com/"]) {
    assert.equal(pathOf(bad), "", bad);
  }

  const open = (pid) => {
    const went = [];
    const location = { pathname: "/discover", set href(v) { went.push(v); } };
    const link = { style: {}, click() { went.push(new URL(this.href, "https://soundcloud.com").href); }, remove() {} };
    const document = { querySelector: () => null, createElement: () => link, body: { appendChild() {} } };
    const args = { location, document, sessionStorage: { setItem() {}, removeItem() {} }, setTimeout: (f) => f(), setInterval() {} };
    new Function(...Object.keys(args), "pid", `${code}return _scPlayPlaylist(pid);`)(...Object.values(args), pid);
    return went;
  };
  assert.deepEqual(open("sc:/a/sets/b"), ["https://soundcloud.com/a/sets/b", "https://soundcloud.com/a/sets/b"]);
  for (const pid of ["sc://evil.example/x", "sc:/\\evil.example", "sc:/.//evil.example", "sc:@evil.example/", "sc:.evil.example/", "sc:/\t/evil.example", "sc:", "https://evil.example", null, 5]) {
    assert.deepEqual(open(pid), [], String(pid));
  }
});
