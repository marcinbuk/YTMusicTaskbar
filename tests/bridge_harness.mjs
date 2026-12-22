// What the bridge tests share: the real bridge/ytm_pear_bridge.mjs as a child process, with stand-ins for everything it talks to.
// Nothing touches the real Rainmeter, YouTube Music or Kodi: every port, file and folder points into a temp folder.
import http from "node:http";
import net from "node:net";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

export const BRIDGE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "bridge", "ytm_pear_bridge.mjs");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitFor(check, timeoutMs, what) {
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
export const SONG = {
  title: "Test Song", artist: "Test Artist", album: "Test Album", videoId: "vid0001", playlistId: "PLtest",
  imageSrc: "", songDuration: 240, elapsedSeconds: 10, isPaused: false,
};

export function liteItems(n) {
  return Array.from({ length: n }, (_, i) => ({ i, v: `vid${String(i + 1).padStart(4, "0")}`, s: i === 0, d: "4:00", t: `Song ${i + 1}`, a: "Test Artist", c: "" }));
}

export function liteQueue(n, extra = {}) {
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
export function wnpPlayer(frame) {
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

export const queueTitles = (msg) => msg.text.split("\n").slice(1).filter(Boolean).map((l) => l.split("\t")[3]);

// --- The bridge itself, cut off from everything real ---
export async function startBridge(t, { setup = null, env = {} } = {}) {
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

// --- Fake Kodi: JSON-RPC over TCP, objects one after another with nothing between them ---
function objectEnd(s) {
  let depth = 0;
  let inText = false;
  for (let i = 0; i < s.length; i++) {
    if (inText) {
      if (s[i] === "\\") i++;
      else if (s[i] === '"') inText = false;
    } else if (s[i] === '"') inText = true;
    else if (s[i] === "{") depth++;
    else if (s[i] === "}" && --depth === 0) return i + 1;
  }
  return 0;
}

// answers: { "Player.GetItem": result or (params) => result }; anything else is answered with "OK"
export async function fakeKodi(t, answers = {}) {
  const kodi = { calls: [], answers };
  const socks = new Set();
  const srv = net.createServer((sock) => {
    let buf = "";
    socks.add(sock);
    sock.setEncoding("utf8");
    sock.on("error", () => {});
    sock.on("close", () => socks.delete(sock));
    sock.on("data", (c) => {
      buf += c;
      for (let end; (end = objectEnd(buf)) > 0; buf = buf.slice(end)) {
        const m = JSON.parse(buf.slice(0, end));
        kodi.calls.push(m);
        const a = kodi.answers[m.method];
        Promise.resolve(typeof a === "function" ? a(m.params) : a)
          .then((result) => sock.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: result ?? "OK" })));
      }
    });
  });
  kodi.port = await listen(srv);
  t.after(() => new Promise((r) => { for (const s of socks) s.destroy(); srv.close(r); }));
  return kodi;
}

// --- Fake JSON server (TMDB, Elementum): answer(path, url) returns the object, or undefined for a 404 ---
export async function fakeJson(t, answer) {
  const web = { requests: [] };
  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    web.requests.push(req.url);
    const body = await answer(url.pathname, url);
    res.writeHead(body === undefined ? 404 : 200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body ?? {}));
  });
  web.port = await listen(srv);
  t.after(() => new Promise((r) => { srv.closeAllConnections?.(); srv.close(r); }));
  return web;
}

// Calls the bridge the way the skins do
export async function control(b, route) {
  const res = await fetch(`http://127.0.0.1:${b.lockPort}${route}`, { headers: { "x-ytm-bridge": "1" } });
  if (!res.ok) throw new Error(`${route}: HTTP ${res.status}`);
  return res.text();
}

// What the Kodi popup shows: the variables of KodiData.inc
export function kodiPopup(b) {
  let text = "";
  try { text = fs.readFileSync(path.join(b.tmp, "KodiData.inc"), "utf16le"); } catch {}
  return Object.fromEntries([...text.matchAll(/^(K\w+)=(.*)$/gm)].map((m) => [m[1], m[2].trimEnd()]));
}
