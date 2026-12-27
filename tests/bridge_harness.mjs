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

// --- How the parts of the widget sign what they send (written here again, so that the tests check bridge/ytm_auth.mjs) ---
export const hmac = (secret, text) => crypto.createHmac("sha256", secret).update(text).digest("hex");

export function signed(secret, kind, method, target, { ageSec = 0, nonce = crypto.randomBytes(16).toString("hex") } = {}) {
  const sec = Math.floor(Date.now() / 1000) - ageSec;
  return `${sec}:${nonce}:${hmac(secret, `${kind}\n${method}\n${target}\n${sec}\n${nonce}`)}`;
}

function isSigned(secret, kind, req) {
  const [sec, nonce, mac] = String(req.headers["x-ytm-auth"] || "").split(":");
  return mac === hmac(secret, `${kind}\n${req.method}\n${req.url}\n${sec}\n${nonce}`) && Math.abs(Date.now() / 1000 - Number(sec)) < 60;
}

// --- The server side of a WebSocket (the bridge is the client of all three) ---
function acceptUpgrade(req, socket, more = "") {
  const accept = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n${more}\r\n`);
}

export class WsPeer {
  constructor(socket, head, onText) {
    this.socket = socket;
    this.buf = head?.length ? Buffer.from(head) : Buffer.alloc(0);
    this.onText = onText;
    this.closed = false;
    socket.setNoDelay(true);
    socket.on("data", (c) => { this.buf = Buffer.concat([this.buf, c]); this.parse(); });
    socket.on("end", () => this.close()); // the sockets of an http server stay half open otherwise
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

export async function freePort() {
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

// The settings of the app after patch_pear_asar.mjs --configure-config
export const PEAR_API = { enabled: true, authStrategy: "AUTH_AT_FIRST", secret: "s".repeat(43), authorizedClients: ["other", `ytmusictaskbar-${"ab".repeat(16)}`] };

// What the app checks: a token that is signed with its secret, not too old, for a program that it knows
function hasPearToken(token) {
  const [head, body, mac] = String(token || "").split(".");
  if (!mac || mac !== crypto.createHmac("sha256", PEAR_API.secret).update(`${head}.${body}`).digest("base64url")) return false;
  const { id, iat, exp } = JSON.parse(Buffer.from(body, "base64url"));
  const now = Math.floor(Date.now() / 1000);
  return JSON.parse(Buffer.from(head, "base64url")).alg === "HS256" && PEAR_API.authorizedClients.includes(id) && iat <= now && exp > now;
}

async function fakePear() {
  const pear = { requests: [], routes: new Map(), ws: null, refused: 0 };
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
    const allowed = hasPearToken(String(req.headers.authorization || "").replace(/^Bearer /, ""));
    if (!allowed) pear.refused++;
    const out = !allowed ? { status: 401, body: {} } : route ? await route() : { status: 404, body: { error: "not found" } };
    rec.status = out.status;
    rec.end = Date.now();
    try {
      res.writeHead(out.status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(out.body ?? {}));
    } catch {}
  });
  srv.on("upgrade", (req, socket, head) => {
    socket.on("error", () => {});
    if (!req.url.startsWith("/api/v1/ws")) { socket.destroy(); return; }
    acceptUpgrade(req, socket);
    if (!hasPearToken(new URL(req.url, "http://x").searchParams.get("token"))) {
      pear.refused++;
      socket.end(Buffer.from([0x88, 2, 1008 >> 8, 1008 & 0xff]));
      return;
    }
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
// It proves that it knows the secret, and says whether a connection to the WebNowPlaying port leads to its own Rainmeter
async function fakeQueuePlugin(secret, wnp) {
  const q = { msgs: [], peer: null, refused: 0, secret, wnpIsOurs: true };
  const srv = http.createServer((req, res) => {
    const m = /^\/wnp\?port=(\d+)$/.exec(req.url);
    if (!m || !isSigned(secret, "queue", req)) {
      q.refused++;
      res.writeHead(403);
      res.end();
      return;
    }
    const answer = q.wnpIsOurs && wnp.peers.some((p) => p.socket.remotePort === Number(m[1])) ? "OK" : "NO";
    res.end(hmac(q.secret, `wnp\n${answer}\n${req.headers["x-ytm-auth"].split(":")[1]}`));
  });
  srv.on("upgrade", (req, socket, head) => {
    socket.on("error", () => {});
    if (!isSigned(secret, "queue", req)) {
      q.refused++;
      socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
      return;
    }
    acceptUpgrade(req, socket, `X-YTM-Auth: ${hmac(q.secret, `queue-server\n${req.headers["sec-websocket-key"]}`)}\r\n`);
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
export async function startBridge(t, { setup = null, env = {}, connected = true } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ytm-bridge-test-"));
  const secret = crypto.randomBytes(32).toString("hex");
  const pear = await fakePear();
  const wnp = await fakeWnp();
  const queue = await fakeQueuePlugin(secret, wnp);
  const lockPort = await freePort();
  const deadPort = await freePort();
  const roaming = path.join(tmp, "Roaming");
  const local = path.join(tmp, "Local");
  fs.mkdirSync(path.join(roaming, "Rainmeter"), { recursive: true });
  fs.mkdirSync(local);
  fs.writeFileSync(path.join(roaming, "Rainmeter", ".bridge_token"), secret);
  const pearConfig = path.join(tmp, "pear_config.json");
  fs.writeFileSync(pearConfig, JSON.stringify({ plugins: { "api-server": PEAR_API } }));
  if (setup) setup(pear, { tmp, roaming, queue, pearConfig });
  const log = path.join(tmp, "bridge.log");
  const childEnv = {
    ...process.env,
    PEAR_CONFIG: pearConfig,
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
  delete childEnv.YTM_TOKEN_FILE;
  const child = spawn(process.execPath, [BRIDGE], { env: childEnv, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  let stderr = "";
  child.stderr.on("data", (c) => { stderr += c; });
  const exited = new Promise((r) => child.once("exit", r));

  const b = {
    tmp, pear, wnp, queue, child, lockPort, secret,
    logText: () => { try { return fs.readFileSync(log, "utf8"); } catch { return ""; } },
    status: async () => JSON.parse(await control(b, "/status", "GET")),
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
  if (connected) {
    await waitFor(() => pear.ws && queue.peer && wnp.frames.length > 0, 15000, `the bridge to connect (stderr: ${stderr})`);
  } else {
    await waitFor(() => b.logText().includes("bridge started"), 15000, `the bridge to start (stderr: ${stderr})`);
  }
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

// Calls the bridge the way the plugin and the helper scripts do
export async function control(b, route, method = "POST") {
  const res = await fetch(`http://127.0.0.1:${b.lockPort}${route}`, { method, headers: { "X-YTM-Auth": signed(b.secret, "ctl", method, route) } });
  if (!res.ok) throw new Error(`${route}: HTTP ${res.status}`);
  return res.text();
}

// What the Kodi popup shows: the variables of KodiData.inc
export function kodiPopup(b) {
  let text = "";
  try { text = fs.readFileSync(path.join(b.tmp, "KodiData.inc"), "utf16le"); } catch {}
  return Object.fromEntries([...text.matchAll(/^(K\w+)=(.*)$/gm)].map((m) => [m[1], m[2].trimEnd()]));
}
