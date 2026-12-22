// Black-box tests for bridge/ytm_pear_bridge.mjs. The real bridge runs as a child process against a fake
// YouTube Music (Pear Desktop) API and fake WebNowPlaying / queue-plugin sockets. Nothing touches the real
// Rainmeter, YouTube Music or Kodi: every port, file and folder the bridge uses points into a temp folder.
//   node --test tests/pear_bridge.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const BRIDGE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "bridge", "ytm_pear_bridge.mjs");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(check, timeoutMs, what) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = await check();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out after ${timeoutMs} ms waiting for ${what}`);
    await sleep(50);
  }
}

// --- The server side of a WebSocket (the bridge is the client of all three) ---
function acceptUpgrade(req, socket) {
  const accept = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
}

class WsPeer {
  constructor(socket, head, onText) {
    this.socket = socket;
    this.buf = head?.length ? Buffer.from(head) : Buffer.alloc(0);
    this.onText = onText;
    this.closed = false;
    socket.setNoDelay(true);
    socket.on("data", (c) => { this.buf = Buffer.concat([this.buf, c]); this.parse(); });
    socket.on("close", () => { this.closed = true; });
    socket.on("error", () => {});
    this.parse();
  }

  parse() {
    while (this.buf.length >= 2) {
      const op = this.buf[0] & 0x0f;
      const masked = (this.buf[1] & 0x80) !== 0;
      let len = this.buf[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        off = 10;
      }
      const maskAt = off;
      if (masked) off += 4;
      if (this.buf.length < off + len) return;
      const payload = Buffer.from(this.buf.subarray(off, off + len));
      if (masked) for (let i = 0; i < len; i++) payload[i] ^= this.buf[maskAt + (i & 3)];
      this.buf = this.buf.subarray(off + len);
      if (op === 1) this.onText(payload.toString("utf8"));
      else if (op === 8) this.close();
      // binary frames are cover images: not needed here
    }
  }

  send(text) {
    if (this.closed) return;
    const body = Buffer.from(text, "utf8");
    let head;
    if (body.length < 126) {
      head = Buffer.from([0x81, body.length]);
    } else {
      head = Buffer.alloc(4);
      head[0] = 0x81;
      head[1] = 126;
      head.writeUInt16BE(body.length, 2);
    }
    this.socket.write(Buffer.concat([head, body]));
  }

  close() {
    this.closed = true;
    try { this.socket.destroy(); } catch {}
  }
}

function listen(server) {
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
}

async function freePort() {
  const s = net.createServer();
  const port = await listen(s);
  await new Promise((r) => s.close(r));
  return port;
}

// --- Fake YouTube Music (Pear Desktop API) ---
const SONG = {
  title: "Test Song", artist: "Test Artist", album: "Test Album", videoId: "vid0001", playlistId: "PLtest",
  imageSrc: "", songDuration: 240, elapsedSeconds: 10, isPaused: false,
};

function liteItems(n) {
  return Array.from({ length: n }, (_, i) => ({ i, v: `vid${String(i + 1).padStart(4, "0")}`, s: i === 0, d: "4:00", t: `Song ${i + 1}`, a: "Test Artist", c: "" }));
}

function liteQueue(n, extra = {}) {
  return { status: 200, body: { items: liteItems(n), playlistId: "PLtest", firstVid: "vid0001", hasCont: false, expanded: true, expanding: false, videoPaused: false, videoTime: 10, ...extra } };
}

async function fakePear() {
  const pear = { requests: [], routes: new Map(), ws: null };
  pear.routes.set("GET /api/v1/song", () => ({ status: 200, body: SONG }));
  pear.routes.set("GET /api/v1/volume", () => ({ status: 200, body: { state: 50, isMuted: false } }));
  pear.routes.set("GET /api/v1/like-state", () => ({ status: 200, body: { state: "INDIFFERENT" } }));
  pear.routes.set("GET /api/v1/shuffle", () => ({ status: 200, body: { state: false } }));
  pear.routes.set("GET /api/v1/queue-lite", () => liteQueue(3));
  pear.routes.set("GET /api/v1/playlists", () => ({ status: 200, body: { mine: [{ id: "LM", title: "Liked Music", sub: "Playlist", cover: "" }], yt: [] } }));
  pear.routes.set("GET /api/v1/liked-songs", () => ({ status: 200, body: { ok: true, items: [{ v: "vid0001", t: "Song 1", a: "Test Artist", d: "4:00", c: "" }], rawTotal: 1, cached: false } }));
  pear.routes.set("POST /api/v1/expand-queue", () => ({ status: 200, body: { added: 0, total: 3, done: true, reason: "complete" } }));

  const srv = http.createServer(async (req, res) => {
    const p = req.url.split("?")[0];
    const rec = { method: req.method, path: p, start: Date.now(), end: 0, status: 0 };
    pear.requests.push(rec);
    for await (const _ of req) { /* drain the body */ }
    const route = pear.routes.get(`${req.method} ${p}`);
    const out = route ? await route() : { status: 404, body: { error: "not found" } };
    rec.status = out.status;
    rec.end = Date.now();
    try {
      res.writeHead(out.status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(out.body ?? {}));
    } catch {}
  });
  srv.on("upgrade", (req, socket, head) => {
    if (!req.url.startsWith("/api/v1/ws")) { socket.destroy(); return; }
    acceptUpgrade(req, socket);
    pear.ws = new WsPeer(socket, head, () => {});
    // What Pear sends first: the song plays at 0:10
    pear.ws.send(JSON.stringify({ type: "PLAYER_INFO", song: SONG, isPlaying: true, position: 10, volume: 50, muted: false, repeat: "NONE" }));
  });
  pear.srv = srv;
  pear.port = await listen(srv);
  pear.of = (p) => pear.requests.filter((r) => r.path === p);
  return pear;
}

// --- Fake WebNowPlaying plugin (the widget's player data) ---
async function fakeWnp() {
  const wnp = { frames: [], peers: [] };
  const srv = http.createServer((req, res) => { res.writeHead(404); res.end(); });
  srv.on("upgrade", (req, socket, head) => {
    acceptUpgrade(req, socket);
    const peer = new WsPeer(socket, head, (text) => wnp.frames.push({ at: Date.now(), text }));
    wnp.peers.push(peer);
    peer.send("ADAPTER_VERSION 2.0.0;WNPRLIB_REVISION 3");
  });
  wnp.srv = srv;
  wnp.port = await listen(srv);
  return wnp;
}

// "0|1 777001 777001|YouTube Music Desktop|title|artist|album|cover|state|position|duration|..."
function wnpPlayer(frame) {
  const m = /^[01] 777001 (.*)$/s.exec(frame.text);
  if (!m) return null;
  const f = m[1].split("|");
  return { at: frame.at, title: f[2], state: Number(f[6]), position: Number(f[7]), duration: Number(f[8]) };
}

// --- Fake queue plugin (YTMQueue*.dll in Rainmeter) ---
async function fakeQueuePlugin() {
  const q = { msgs: [], peer: null };
  const srv = http.createServer((req, res) => { res.writeHead(404); res.end(); });
  srv.on("upgrade", (req, socket, head) => {
    acceptUpgrade(req, socket);
    q.peer = new WsPeer(socket, head, (text) => q.msgs.push({ at: Date.now(), text }));
  });
  q.srv = srv;
  q.port = await listen(srv);
  q.send = (text) => q.peer?.send(text);
  q.notes = () => q.msgs.filter((m) => m.text.startsWith("NOTE "));
  q.lastQueue = () => q.msgs.filter((m) => m.text.startsWith("QUEUE\n")).pop() || null;
  return q;
}

const queueTitles = (msg) => msg.text.split("\n").slice(1).filter(Boolean).map((l) => l.split("\t")[3]);

// --- The bridge itself, cut off from everything real ---
async function startBridge(t, { setup = null, env = {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ytm-bridge-test-"));
  const pear = await fakePear();
  const wnp = await fakeWnp();
  const queue = await fakeQueuePlugin();
  const lockPort = await freePort();
  const deadPort = await freePort();
  const roaming = path.join(tmp, "Roaming");
  const local = path.join(tmp, "Local");
  fs.mkdirSync(roaming);
  fs.mkdirSync(local);
  if (setup) setup(pear, { tmp, roaming });
  const log = path.join(tmp, "bridge.log");
  const childEnv = {
    ...process.env,
    PEAR_PORT: String(pear.port),
    WNP_PORT: String(wnp.port),
    QUEUE_PORT: String(queue.port),
    LOCK_PORT: String(lockPort),
    KODI_PORT: String(deadPort),
    ELEMENTUM_PORT: String(deadPort),
    TMDB_API_BASE: `http://127.0.0.1:${deadPort}`,
    TMDB_API_KEY: "",
    BRIDGE_LOG: log,
    STARTUP_STATE_FILE: path.join(tmp, "startup_state.json"),
    YTM_EXTRAS_FILE: path.join(tmp, "no_extras.mjs"),
    YTM_SETTINGS_INC: path.join(tmp, "Settings.inc"),
    YTM_SKIN_DIR: path.join(tmp, "Skin"),
    YTM_DISABLE_AUTOUPDATE: "1",
    YTM_NO_STARTUP_RANDOM: "1",
    YTM_NO_SKIN_WATCH: "1",
    YTM_NO_KODI_LAUNCH: "1",
    RAINMETER_EXE: path.join(tmp, "no-rainmeter.exe"),
    KODI_EXE: path.join(tmp, "no-kodi.exe"),
    KODI_HISTORY_FILE: path.join(tmp, "kodi_history.json"),
    KODI_DB_DIR: path.join(tmp, "KodiDb"),
    KODI_PIP_NEXT_FILE: path.join(tmp, "pip_next.txt"),
    KODI_DATA_INC: path.join(tmp, "KodiData.inc"),
    PEAR_INSTANCE_KEY: "test",
    USERPROFILE: tmp,
    APPDATA: roaming,
    LOCALAPPDATA: local,
    TEMP: tmp,
    TMP: tmp,
    ...env,
  };
  delete childEnv.YTM_BRIDGE_RESTART;
  const child = spawn(process.execPath, [BRIDGE], { env: childEnv, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  let stderr = "";
  child.stderr.on("data", (c) => { stderr += c; });
  const exited = new Promise((r) => child.once("exit", r));

  const b = {
    tmp, pear, wnp, queue, child, lockPort,
    logText: () => { try { return fs.readFileSync(log, "utf8"); } catch { return ""; } },
    status: async () => (await fetch(`http://127.0.0.1:${lockPort}/status`)).json(),
  };
  t.after(async () => {
    child.kill();
    await exited;
    for (const peer of [pear.ws, queue.peer, ...wnp.peers]) peer?.close();
    for (const srv of [pear.srv, wnp.srv, queue.srv]) {
      srv.closeAllConnections?.();
      await new Promise((r) => srv.close(r));
    }
    if (t.passed === false || process.env.YTM_TEST_KEEP_LOG) {
      t.diagnostic(`bridge log:\n${b.logText()}${stderr ? `\nstderr:\n${stderr}` : ""}`);
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  await waitFor(() => pear.ws && queue.peer && wnp.peers.length > 0, 15000, `the bridge to connect (stderr: ${stderr})`);
  return b;
}

test("the skin folder is found where Rainmeter keeps it, also when Documents is inside OneDrive", async (t) => {
  let skin;
  const b = await startBridge(t, {
    env: { YTM_SKIN_DIR: "", KODI_DATA_INC: "" },
    setup(pear, { tmp, roaming }) {
      const skins = path.join(tmp, "OneDrive", "Dokumenty – Łódź", "Rainmeter", "Skins");
      skin = path.join(skins, "YTMusicTaskbar");
      fs.mkdirSync(path.join(skin, "@Resources"), { recursive: true });
      fs.writeFileSync(path.join(skin, "YTMusicTaskbar.ini"), "");
      fs.mkdirSync(path.join(roaming, "Rainmeter"));
      fs.writeFileSync(path.join(roaming, "Rainmeter", "Rainmeter.ini"), Buffer.from(`\ufeff[Rainmeter]\r\nSkinPath=${skins}\\\r\nTrayIcon=0\r\n`, "utf16le"));
    },
  });
  // The rows of the Kodi popup are a file in that folder
  const res = await fetch(`http://127.0.0.1:${b.lockPort}/kodi/related/tab?t=hist`, { headers: { "x-ytm-bridge": "1" } });
  assert.equal(res.status, 200);
  await waitFor(() => fs.existsSync(path.join(skin, "@Resources", "KodiData.inc")), 5000, "KodiData.inc in the skin folder");
});

test("an update that has to wait is offered again soon, not half a day later", async (t) => {
  let runs;
  const env = { YTM_DISABLE_AUTOUPDATE: "", YTM_UPDATE_FIRST_MS: "200", YTM_UPDATE_RETRY_MS: "300" };
  const b = await startBridge(t, {
    env,
    setup(pear, { tmp }) {
      env.YTM_HELPER_DIR = path.join(tmp, "helpers");
      runs = path.join(tmp, "runs.txt");
      fs.mkdirSync(env.YTM_HELPER_DIR);
      // Says "something is playing" twice, then "done"
      fs.writeFileSync(path.join(env.YTM_HELPER_DIR, "ytm_updater.ps1"),
        `param([string]$Mode, [switch]$SilentCheck)\r\nAdd-Content -Path '${runs}' -Value "$Mode $SilentCheck"\r\nif (@(Get-Content '${runs}').Count -lt 3) { exit 10 }\r\nexit 0\r\n`);
    },
  });
  const ran = () => { try { return fs.readFileSync(runs, "utf8").trim().split(/\r?\n/); } catch { return []; } };
  await waitFor(() => ran().length >= 3, 30000, "three update checks");
  await sleep(2500);
  assert.deepEqual(ran(), ["Auto True", "Auto True", "Auto True"], "no further check once the update does not have to wait");
  assert.ok(!/Update check: PowerShell/.test(b.logText()), "waiting is not logged as a failure");
  const { quietSec } = await b.status();
  assert.ok(quietSec !== null && quietSec <= 5, `music plays, so it has been quiet for ${quietSec} s`);
});

test("a failed queue request is retried and recovers without a warning", async (t) => {
  let failures = 2;
  const b = await startBridge(t, {
    setup(pear) {
      pear.routes.set("GET /api/v1/queue-lite", () => (failures-- > 0 ? { status: 503, body: { error: "busy" } } : liteQueue(3)));
    },
  });
  const q = await waitFor(() => b.queue.lastQueue(), 10000, "a QUEUE frame");
  assert.deepEqual(queueTitles(q), ["Song 1", "Song 2", "Song 3"]);
  const lite = b.pear.of("/api/v1/queue-lite");
  assert.equal(lite.filter((r) => r.status === 503).length, 2);
  assert.ok(lite.length >= 3, `${lite.length} queue requests`);
  await sleep(1500); // both refreshes that got a 503 have retried by now
  // Without the retry, each 503 would have marked the queue as stale and shown "reconnecting"
  assert.equal(b.queue.notes().length, 0, "no 'reconnecting' note for an error the retry fixed");
  assert.equal((await b.status()).pearHealth.stale, false);
});

test("HTTP 404 is not retried and falls back to the old /api/v1/queue", async (t) => {
  const b = await startBridge(t, {
    setup(pear) {
      pear.routes.delete("GET /api/v1/queue-lite");
      const r = {
        videoId: "old0001", selected: true, thumbnail: { thumbnails: [] },
        title: { runs: [{ text: "Legacy Song" }] }, shortBylineText: { runs: [{ text: "Old Artist • Old Album" }] }, lengthText: { runs: [{ text: "3:21" }] },
      };
      pear.routes.set("GET /api/v1/queue", () => ({ status: 200, body: { items: [{ playlistPanelVideoRenderer: r }] } }));
    },
  });
  const q = await waitFor(() => b.queue.lastQueue(), 10000, "a QUEUE frame from the old endpoint");
  assert.deepEqual(queueTitles(q), ["Legacy Song"]);
  assert.equal(q.text.split("\n")[1].split("\t")[4], "Old Artist");
  await sleep(2500); // let the start-up refreshes finish
  const lite = b.pear.of("/api/v1/queue-lite").length;
  const legacy = b.pear.of("/api/v1/queue").length;
  assert.ok(lite >= 1);
  assert.equal(lite, legacy, "one /api/v1/queue per 404 and no repeated 404 requests");
  assert.equal(b.queue.notes().length, 0);
});

test("repeated failures show one 'reconnecting' note, and the next good answer shows 'reconnected'", async (t) => {
  let down = true;
  const b = await startBridge(t, {
    setup(pear) {
      pear.routes.set("GET /api/v1/queue-lite", () => (down ? { status: 500, body: { error: "renderer busy" } } : liteQueue(3)));
    },
  });
  const note = await waitFor(() => b.queue.notes().find((m) => m.text.includes("Reconnecting to YouTube Music")), 10000, "the 'reconnecting' note");
  assert.match(note.text, /^NOTE 4500 Reconnecting to YouTube Music/);
  const firstTry = b.pear.of("/api/v1/queue-lite")[0].start;
  // Three tries with pauses of ~450 and ~900 ms come before the note
  assert.ok(note.at - firstTry >= 1300, `the note came ${note.at - firstTry} ms after the first try`);
  await sleep(2500); // the start-up refresh fails as well
  const st = await b.status();
  assert.equal(st.pearHealth.stale, true);
  assert.equal(st.pearHealth.staleEndpoints.queue, true);
  assert.ok(b.pear.of("/api/v1/queue-lite").length >= 6, "every failed refresh tried three times");
  assert.equal(b.queue.notes().filter((m) => m.text.includes("Reconnecting to YouTube Music")).length, 1, "one note, not one per failure");

  down = false;
  b.queue.send("GET");
  await waitFor(() => b.queue.notes().find((m) => m.text.includes("YouTube Music reconnected")), 10000, "the 'reconnected' note");
  assert.match(b.logText(), /pear API recovered \(queue\)/);
  assert.equal((await b.status()).pearHealth.stale, false);
  assert.deepEqual(queueTitles(b.queue.lastQueue()), ["Song 1", "Song 2", "Song 3"]);
});

test("while expand-queue runs, other refreshes wait instead of competing with it", async (t) => {
  let steps = 0;
  let expandStarted = 0;
  const b = await startBridge(t, {
    setup(pear) {
      pear.routes.set("GET /api/v1/queue-lite", () => liteQueue(5 + steps * 5, { hasCont: steps < 2, expanded: steps >= 2 }));
      pear.routes.set("POST /api/v1/expand-queue", async () => {
        if (!expandStarted) expandStarted = Date.now();
        await sleep(2000); // the hidden YouTube Music window loads more songs
        steps++;
        const done = steps >= 2;
        return { status: 200, body: { added: 5, total: 5 + steps * 5, domCount: 5 + steps * 5, done, reason: done ? "complete" : "" } };
      });
    },
  });
  await waitFor(() => expandStarted, 15000, "expand-queue to start");
  await sleep(400);
  b.queue.send("GET"); // the widget asks for the queue
  b.queue.send("GETLIKED"); // and for the liked songs
  const songChangedAt = Date.now();
  b.pear.ws.send(JSON.stringify({ type: "VIDEO_CHANGED", song: { ...SONG, title: "Next Song", videoId: "vid0002" } }));
  await sleep(600);
  const mid = await b.status();
  assert.equal(mid.queue.expanding, true);
  assert.equal(mid.queue.waiting.liked, 1, "the liked songs wait for the expand");

  await waitFor(() => /queue expand finished/.test(b.logText()), 15000, "the expand to finish");
  await waitFor(() => b.pear.of("/api/v1/liked-songs").length > 0, 5000, "the liked songs after the expand");
  await sleep(800);

  const expands = b.pear.of("/api/v1/expand-queue");
  assert.equal(expands.length, 2);
  const heavy = ["/api/v1/queue-lite", "/api/v1/like-state", "/api/v1/liked-songs", "/api/v1/playlists"];
  for (const r of b.pear.requests.filter((x) => heavy.includes(x.path))) {
    for (const e of expands) {
      const overlaps = r.start < e.end && e.start < (r.end || Infinity);
      assert.ok(!overlaps, `${r.path} started ${r.start - e.start} ms into an expand-queue request`);
    }
  }
  assert.ok(b.pear.of("/api/v1/liked-songs")[0].start >= expands[1].end, "liked songs load after the expand");
  const likeAfterChange = b.pear.of("/api/v1/like-state").filter((r) => r.start > songChangedAt);
  assert.ok(likeAfterChange.length >= 1, "the new song's like state is still refreshed (between expand steps)");
  assert.ok(likeAfterChange[0].start < expands[1].start, "... without waiting for the whole expand");
  assert.equal(queueTitles(b.queue.lastQueue()).length, 15, "the widget gets the expanded queue");
});

test("an expand step that runs out of time is picked up again, without waiting for the next song", async (t) => {
  let loaded = 5; // songs YouTube Music has loaded so far, of 15
  let working = false;
  const b = await startBridge(t, {
    env: { YTM_EXPAND_TIMEOUT_MS: "1000" },
    setup(pear) {
      pear.routes.set("GET /api/v1/queue-lite", () => liteQueue(loaded, { hasCont: loaded < 15, expanded: loaded >= 15, expanding: working }));
      pear.routes.set("POST /api/v1/expand-queue", async () => {
        if (working) return { status: 200, body: { ok: true, busy: true, added: 0, total: loaded, done: false, reason: "busy" } };
        working = true;
        await sleep(loaded === 5 ? 6000 : 100); // the first step is slow: the computer has just started
        working = false;
        loaded += 5;
        return { status: 200, body: { ok: true, added: 5, total: loaded, domCount: 5, done: loaded >= 15, reason: loaded >= 15 ? "complete" : "more" } };
      });
    },
  });
  await waitFor(() => /queue expand finished .*http-0 \(timeout/.test(b.logText()), 15000, "the first step to run out of time");
  const full = await waitFor(() => { const q = b.queue.lastQueue(); return q && queueTitles(q).length === 15 && q; }, 20000, "the complete queue");
  assert.equal(queueTitles(full).length, 15);
  assert.equal(b.pear.requests.filter((r) => r.path === "/api/v1/song").length <= 3, true, "nothing else had to happen for it");
  const asked = b.pear.of("/api/v1/queue-lite").length;
  await sleep(6500); // longer than one round of the watchdog
  assert.equal(b.pear.of("/api/v1/queue-lite").length, asked, "a complete queue is not asked for again and again");
});
// Windows stops every program while the PC sleeps. NtSuspendProcess does the same to the bridge alone.
function suspendProcess(pid, ms) {
  const ps = [
    "$ErrorActionPreference = 'Stop'",
    "Add-Type -Namespace YtmTest -Name Nt -MemberDefinition '[DllImport(\"ntdll.dll\")] public static extern int NtSuspendProcess(IntPtr h); [DllImport(\"ntdll.dll\")] public static extern int NtResumeProcess(IntPtr h);'",
    `$p = [System.Diagnostics.Process]::GetProcessById(${pid})`,
    "[void][YtmTest.Nt]::NtSuspendProcess($p.Handle)",
    "[Console]::Out.WriteLine('SUSPENDED'); [Console]::Out.Flush()",
    `Start-Sleep -Milliseconds ${ms}`,
    "[void][YtmTest.Nt]::NtResumeProcess($p.Handle)",
    "[Console]::Out.WriteLine('RESUMED'); [Console]::Out.Flush()",
  ].join("\n");
  return new Promise((resolve, reject) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(ps, "utf16le").toString("base64")], { windowsHide: true });
    const times = {};
    let out = "";
    let err = "";
    child.stdout.on("data", (c) => {
      out += c;
      if (!times.suspendedAt && out.includes("SUSPENDED")) times.suspendedAt = Date.now();
      if (!times.resumedAt && out.includes("RESUMED")) times.resumedAt = Date.now();
    });
    child.stderr.on("data", (c) => { err += c; });
    child.on("exit", (code) => (code === 0 && times.resumedAt ? resolve(times) : reject(new Error(`could not suspend the bridge (${code}): ${err}`))));
  });
}

test("after waking up, the sleep does not count as listening time and the bridge asks YouTube Music again", { skip: process.platform !== "win32" && "needs Windows" }, async (t) => {
  let liteDown = false;
  const b = await startBridge(t, {
    env: { YTM_WAKE_GAP_MS: "3000" },
    setup(pear) {
      pear.routes.set("GET /api/v1/queue-lite", () => (liteDown ? { status: 500, body: { error: "still waking up" } } : liteQueue(3)));
    },
  });
  const players = () => b.wnp.frames.map(wnpPlayer).filter(Boolean);
  await waitFor(() => players().some((p) => p.state === 0 && p.position >= 11), 10000, "the song to play in the widget");

  const { suspendedAt, resumedAt } = await suspendProcess(b.child.pid, 8000);
  liteDown = true; // the first queue refresh after waking fails
  const before = players().filter((p) => p.at < suspendedAt).pop();
  await sleep(1000);
  const after = players().filter((p) => p.at >= resumedAt).pop();
  assert.ok(before && after, "widget frames before and after the sleep");
  const passed = (after.at - before.at) / 1000;
  assert.ok(after.position - before.position <= passed - 5,
    `position went ${before.position} -> ${after.position} over ${passed.toFixed(1)} s, of which ~8 s asleep`);
  assert.ok(after.position >= before.position, "the position does not go back");
  assert.equal(after.state, 0, "still playing");

  const woke = /woke up after (\d+)s of sleep/.exec(b.logText());
  assert.ok(woke && Number(woke[1]) >= 5, "the wake-up is logged");
  await waitFor(() => b.pear.of("/api/v1/song").some((r) => r.start >= resumedAt + 1500), 8000, "the song to be asked for again");
  await waitFor(async () => (await b.status()).pearHealth.staleEndpoints.queue, 10000, "the failed refresh after waking");
  assert.equal(b.queue.notes().filter((m) => m.at >= resumedAt && m.text.includes("Reconnecting to YouTube Music")).length, 0,
    "no 'reconnecting' note for requests that fail right after waking");
  assert.ok((await b.status()).lastWakeAt >= suspendedAt);
});

test("the Kodi search box really starts, and a helper that fails is written to the log", { skip: process.platform !== "win32" && "needs Windows" }, async (t) => {
  // PowerShell without a console quits at once with code 0, so only the script itself can prove that it ran
  const helpers = fs.mkdtempSync(path.join(os.tmpdir(), "ytm-bridge-helpers-"));
  t.after(() => fs.rmSync(helpers, { recursive: true, force: true }));
  const ran = path.join(helpers, "ran.txt");
  fs.writeFileSync(path.join(helpers, "ytm_kodi_search.ps1"),
    "param([int]$Port, [string]$Initial, [int]$OffsetX)\r\n[IO.File]::WriteAllText(\"$PSScriptRoot\\ran.txt\", \"$Port\")\r\nexit 3\r\n");
  const b = await startBridge(t, { env: { YTM_HELPER_DIR: helpers } });
  const res = await fetch(`http://127.0.0.1:${b.lockPort}/kodi/search/prompt`, { headers: { "X-YTM-Bridge": "1" } });
  assert.equal(res.status, 200);
  assert.equal(await waitFor(() => fs.existsSync(ran) && fs.readFileSync(ran, "utf8"), 15000, "the search box script to run"), String(b.lockPort));
  await waitFor(() => b.logText().includes("Kodi search box: PowerShell ended with code 3"), 5000, "the failure in the log");
});
