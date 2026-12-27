// Background bridge connecting YouTube Music Desktop (Pear Desktop) to the Rainmeter taskbar widget
// Serves WebNowPlaying (port 8974, rev 3) and the YTMQueue plugin (port 8976: queue, playlists, controls, covers)
// Kodi (JSON-RPC 127.0.0.1:9090) appears as a secondary player; music and Kodi auto-pause each other.
import net from "node:net";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkAnswer, checkRequest, ensureSecret, isFromBrowser, isLocalHost, isOurExtension, pearToken, signRequest } from "./ytm_auth.mjs";
import { downloadImage, isPicture } from "./ytm_images.mjs";

const PEAR_HOST = "127.0.0.1";
const PEAR_PORT = parseInt(process.env.PEAR_PORT || "26538", 10);
const WNP_PORT = parseInt(process.env.WNP_PORT || "8974", 10);
const QUEUE_PORT = parseInt(process.env.QUEUE_PORT || "8976", 10);
const LOCK_PORT = parseInt(process.env.LOCK_PORT || "26539", 10);
const PLAYER_ID = 777001;
const PEAR_BASE = `http://${PEAR_HOST}:${PEAR_PORT}`;
const LOG_FILE = process.env.BRIDGE_LOG || path.join(path.dirname(fileURLToPath(import.meta.url)), "ytm_pear_bridge.log");

// Short log for diagnosing problems (rotates at 256 KB).
function logLine(msg) {
  try {
    const st = fs.statSync(LOG_FILE, { throwIfNoEntry: false });
    if (st && st.size > 256 * 1024) fs.renameSync(LOG_FILE, LOG_FILE + ".1");
    fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} ${msg}\n`);
  } catch {}
}

// For things that repeat every few seconds until someone fixes them
const loggedAt = new Map();
function logSometimes(what, msg) {
  const now = Date.now();
  if (now - (loggedAt.get(what) ?? -Infinity) < 15 * 60 * 1000) return;
  loggedAt.set(what, now);
  logLine(msg);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Programs of Windows are started by their full paths. For a bare name, Windows also looks in the current folder.
const SYSTEM32 = path.join(process.env.SystemRoot || "C:\\Windows", "System32");
const POWERSHELL = path.join(SYSTEM32, "WindowsPowerShell", "v1.0", "powershell.exe");

// Starts a hidden Windows PowerShell for a helper script. Never pass detached: true here: it takes the console away,
// and without one powershell.exe quits at once with code 0, so the helper does nothing and nobody notices.
// onExit(code) may return true for a code that is expected and needs no line in the log.
function startPowerShell(what, args, onExit) {
  const failed = (why) => logLine(`${what}: PowerShell ${why}`);
  try {
    const child = spawn(POWERSHELL, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", ...args], { stdio: "ignore", windowsHide: true });
    child.on("error", (err) => failed(`did not start (${err?.message || err})`));
    child.on("exit", (code) => { if (!onExit?.(code) && code) failed(`ended with code ${code}`); });
    child.unref();
  } catch (err) {
    failed(`did not start (${err?.message || err})`);
  }
}
let extras = null; // ytm_extras.mjs (section 14): search, recently played, playlists, auto-resume, quieter games, sleep timer

// --- 1. Single-instance lock (also a tiny local control endpoint for the widget: /status, /kodi/pip) ---
const lockSrv = http.createServer({ headersTimeout: 5000, requestTimeout: 10000 }, (req, res) => {
  handleCtlRequest(req, res).catch(() => {
    try { res.writeHead(500); res.end(); } catch {}
  });
});
const RESTARTED = process.env.YTM_BRIDGE_RESTART === "1";
await new Promise((resolve) => {
  let tries = 0;
  const tryListen = () => {
    lockSrv.once("error", (err) => {
      // After an automatic restart the old copy may still hold the port for a moment.
      if (RESTARTED && err?.code === "EADDRINUSE" && ++tries < 20) {
        setTimeout(tryListen, 500);
        return;
      }
      process.exit(0);
    });
    lockSrv.listen(LOCK_PORT, "127.0.0.1", () => {
      lockSrv.removeAllListeners("error");
      lockSrv.on("error", () => {});
      resolve();
    });
  };
  tryListen();
});

logLine(`bridge started (pid ${process.pid})`);
if (!ensureSecret()) logLine("WARN .bridge_token cannot be read or created: the widget will not accept this bridge");

// --- 2. Minimal RFC 6455 WebSocket client (Title-Case Sec-WebSocket-Key for libwnp cws.c) ---
const WS_MAX_HEAD = 16 * 1024;
const WS_MAX_FRAME = 16 * 1024 * 1024;
const wsAccept = (key) => crypto.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");

class RawWS {
  // headers: more lines for the request. trust(answerHeaders, key): false when another program than ours has answered.
  constructor(host, port, path = "/", { headers = {}, trust = null } = {}) {
    this.host = host;
    this.port = port;
    this.path = path;
    this.headers = headers;
    this.trust = trust;
    this.key = crypto.randomBytes(16).toString("base64");
    this.sock = null;
    this.open = false;
    this.upgraded = false;
    this.closed = false;
    this.closeCode = 0;
    this.buf = Buffer.alloc(0);
    this.onopen = null;
    this.onmessage = null;
    this.onclose = null;
    this._connect();
  }

  _connect() {
    const s = net.connect({ host: this.host, port: this.port });
    this.sock = s;
    s.setNoDelay(true);
    s.on("connect", () => {
      const req =
        `GET ${this.path} HTTP/1.1\r\n` +
        `Host: ${this.host}:${this.port}\r\n` +
        `Upgrade: websocket\r\n` +
        `Connection: Upgrade\r\n` +
        `Sec-WebSocket-Key: ${this.key}\r\n` +
        Object.entries(this.headers).map(([name, value]) => `${name}: ${value}\r\n`).join("") +
        `Sec-WebSocket-Version: 13\r\n\r\n`;
      s.write(req);
    });
    s.on("data", (chunk) => this._onData(chunk));
    s.on("error", () => this._handleClose());
    s.on("close", () => this._handleClose());
  }

  drop() {
    try { this.sock?.destroy(); } catch {}
    this._handleClose();
  }

  _isUpgrade(head) {
    const [status, ...lines] = head.split("\r\n");
    const answer = {};
    for (const line of lines) {
      const colon = line.indexOf(":");
      if (colon > 0) answer[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
    }
    return /^HTTP\/1\.1 101\b/.test(status) && answer["sec-websocket-accept"] === wsAccept(this.key) && (!this.trust || this.trust(answer, this.key));
  }

  _onData(chunk) {
    if (this.closed) return;
    this.buf = Buffer.concat([this.buf, chunk]);
    if (!this.upgraded) {
      const idx = this.buf.indexOf("\r\n\r\n");
      if (idx < 0 ? this.buf.length > WS_MAX_HEAD : idx > WS_MAX_HEAD || !this._isUpgrade(this.buf.subarray(0, idx).toString("latin1"))) {
        this.drop();
        return;
      }
      if (idx < 0) return;
      this.buf = this.buf.subarray(idx + 4);
      this.upgraded = true;
      this.open = true;
      if (this.onopen) this.onopen();
    }
    while (this.buf.length >= 2 && !this.closed) {
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let plen = b1 & 0x7f;
      let off = 2;
      if (plen === 126) {
        if (this.buf.length < 4) return;
        plen = this.buf.readUInt16BE(2);
        off = 4;
      } else if (plen === 127) {
        if (this.buf.length < 10) return;
        plen = Number(this.buf.readBigUInt64BE(2));
        off = 10;
      }
      if (plen > (opcode >= 8 ? 125 : WS_MAX_FRAME)) {
        this.drop();
        return;
      }
      if (masked) off += 4;
      if (this.buf.length < off + plen) return;
      const payload = Buffer.from(this.buf.subarray(off, off + plen));
      if (masked) {
        const mask = this.buf.subarray(off - 4, off);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }
      this.buf = this.buf.subarray(off + plen);
      if (opcode === 8) {
        this.closeCode = payload.length >= 2 ? payload.readUInt16BE(0) : 0;
        this.drop();
        return;
      } else if (opcode === 9) {
        this._sendFrame(0x0a, payload);
      } else if (opcode === 1) {
        if (this.onmessage) this.onmessage(payload.toString("utf8"));
      } else if (opcode === 2) {
        if (this.onmessage) this.onmessage(payload);
      }
    }
  }

  _sendFrame(opcode, payloadBuf) {
    if (!this.open || !this.sock || this.sock.destroyed) return false;
    const len = payloadBuf.length;
    const mask = crypto.randomBytes(4);
    let hdr;
    if (len < 126) {
      hdr = Buffer.alloc(6);
      hdr[0] = 0x80 | opcode;
      hdr[1] = 0x80 | len;
      mask.copy(hdr, 2);
    } else if (len < 65536) {
      hdr = Buffer.alloc(8);
      hdr[0] = 0x80 | opcode;
      hdr[1] = 0x80 | 126;
      hdr.writeUInt16BE(len, 2);
      mask.copy(hdr, 4);
    } else {
      hdr = Buffer.alloc(14);
      hdr[0] = 0x80 | opcode;
      hdr[1] = 0x80 | 127;
      hdr.writeBigUInt64BE(BigInt(len), 2);
      mask.copy(hdr, 10);
    }
    const masked = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i & 3];
    try {
      this.sock.write(Buffer.concat([hdr, masked]));
      return true;
    } catch {
      return false;
    }
  }

  sendText(str) {
    return this._sendFrame(0x01, Buffer.from(str, "utf8"));
  }

  sendBinary(buf) {
    return this._sendFrame(0x02, Buffer.isBuffer(buf) ? buf : Buffer.from(buf));
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.open = false;
    try { this.sock?.destroy(); } catch {}
  }

  _handleClose() {
    if (this.closed) return;
    this.closed = true;
    this.open = false;
    if (this.onclose) this.onclose();
  }
}

// --- 3. Helpers ---
function qHash(url) {
  let h = 2166136261;
  for (let i = 0; i < url.length; i++) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function toJpegUrl(rawUrl, size = 544) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  let u = rawUrl.trim();
  if (u.startsWith("//")) u = "https:" + u;
  if (!u.startsWith("http")) return "";
  if (u.includes("googleusercontent.com") || u.includes("ggpht.com")) {
    if (/=w\d+-h\d+/.test(u)) {
      u = u.replace(/=w\d+-h\d+([^&]*)/, (_, rest) => {
        let r = rest.replace(/-rw\b/g, "-rj");
        if (!r.includes("-rj")) r += "-rj";
        return `=w${size}-h${size}${r}`;
      });
    } else if (/=s\d+/.test(u)) {
      u = u.replace(/=s\d+([^&]*)/, (_, rest) => {
        let r = rest.replace(/-rw\b/g, "-rj");
        if (!r.includes("-rj")) r += "-rj";
        return `=s${size}${r}`;
      });
    }
  } else if (u.includes("i.ytimg.com/vi_webp/")) {
    const m = u.match(/i\.ytimg\.com\/vi_webp\/([^/]+)\//);
    if (m) u = `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg`;
  }
  return u;
}

async function fetchImgBytes(url) {
  const buf = url ? await downloadImage(url) : null;
  return isPicture(buf) ? buf : null;
}

// --- 3b. Unified version, Pear API health / stale-data tracking & bounded backoff retries ---
function readAppVersion() {
  const selfDir = path.dirname(fileURLToPath(import.meta.url));
  for (const cand of [
    path.join(selfDir, "version.json"),
    path.join(process.env.APPDATA || "", "Rainmeter", "version.json"),
    path.join(process.env.LOCALAPPDATA || "", "YTMusicTaskbar", "version.json"),
    path.join(selfDir, "..", "version.json"),
  ]) {
    try {
      if (cand && fs.existsSync(cand)) {
        const j = JSON.parse(fs.readFileSync(cand, "utf8").replace(/^\uFEFF/, ""));
        if (j?.version) return String(j.version).trim().replace(/^v/i, "");
      }
    } catch {}
  }
  return "0.0.0";
}
const APP_VERSION = readAppVersion();

const pearHealth = {
  consecutiveFailures: 0,
  totalFailures: 0,
  lastOkAt: 0,
  lastErrorAt: 0,
  lastError: "",
  lastErrorPath: "",
  stale: { queue: false, playlists: false, liked: false, likeState: false },
  lastStaleNoteAt: 0,
};
let lastWakeMs = 0; // when the PC last woke up from sleep (section 16)
let lastPlayingMs = RESTARTED ? Date.now() : 0; // when YouTube Music or Kodi last played; an update waits for a longer pause

function anyPearStale() {
  const s = pearHealth.stale;
  return Boolean(s.queue || s.playlists || s.liked || s.likeState);
}

function sendQueueNote(text, ms = 3500) {
  try {
    if (qWs && qWs.open) qWs.sendText(`NOTE ${ms} ${cleanField(text)}`);
  } catch {}
}

function markPearStale(kind, reason = "") {
  const wasStale = anyPearStale();
  pearHealth.stale[kind] = true;
  pearHealth.consecutiveFailures++;
  pearHealth.totalFailures++;
  pearHealth.lastErrorAt = Date.now();
  pearHealth.lastError = String(reason || "connection error").slice(0, 140);
  pearHealth.lastErrorPath = kind;
  const now = Date.now();
  // Requests that the sleep cut off fail right after waking up: no "reconnecting" note for those
  const justWoke = now - lastWakeMs < 20000;
  if (!justWoke && (!wasStale || now - pearHealth.lastStaleNoteAt > 15000)) {
    pearHealth.lastStaleNoteAt = now;
    sendQueueNote("Reconnecting…", 4500);
  }
}

function markPearFresh(kind) {
  const wasAnyStale = anyPearStale();
  pearHealth.stale[kind] = false;
  pearHealth.consecutiveFailures = 0;
  pearHealth.lastOkAt = Date.now();
  if (wasAnyStale && !anyPearStale()) {
    logLine(`pear API recovered (${kind})`);
    sendQueueNote("YouTube Music reconnected", 2000);
  }
}

async function pearFetchRetry(reqPath, method = "GET", body = null, timeoutMs = 4500, maxRetries = 2, baseDelayMs = 450) {
  let last = { ok: false, status: 0, error: "not attempted" };
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) {
      if (!state.pearAlive) break;
      const delay = Math.round(baseDelayMs * Math.pow(2, attempt - 1) + Math.random() * 180);
      await sleep(delay);
      if (!state.pearAlive) break;
    }
    last = await pearFetch(reqPath, method, body, timeoutMs);
    if (last.ok) {
      pearHealth.consecutiveFailures = 0;
      pearHealth.lastOkAt = Date.now();
      return last;
    }
    // Never retry 4xx (e.g. 404 on unpatched Pear)
    if (last.status >= 400 && last.status < 500) return last;
  }
  return last;
}

process.on("uncaughtException", (err) => {
  logLine(`FATAL uncaughtException: ${err?.stack || err?.message || err}`);
});
process.on("unhandledRejection", (reason) => {
  logLine(`WARN unhandledRejection: ${reason?.stack || reason?.message || reason}`);
});

async function pearFetch(path, method = "GET", body = null, timeoutMs = 4500) {
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const opts = { method, signal: ac.signal, headers: {} };
    const token = pearToken();
    if (token) opts.headers.Authorization = `Bearer ${token}`;
    if (body !== null) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(`${PEAR_BASE}${path}`, opts);
    if (res.status === 204) return { ok: true, status: 204, data: null };
    if (!res.ok) {
      if (state.pearAlive && res.status !== 404) {
        logLine(`pearFetch ${method} ${path} -> HTTP ${res.status} (${Date.now() - t0}ms)`);
      }
      return { ok: false, status: res.status, error: `HTTP ${res.status}` };
    }
    const text = await res.text();
    if (!text) return { ok: true, status: res.status, data: null };
    try { return { ok: true, status: res.status, data: JSON.parse(text) }; } catch { return { ok: true, status: res.status, data: text }; }
  } catch (err) {
    const elapsed = Date.now() - t0;
    const isAbort = err?.name === "AbortError";
    const code = err?.cause?.code || err?.code || err?.name || "error";
    const reason = isAbort ? `timeout(${timeoutMs}ms)` : `${code}${err?.message ? ": " + err.message : ""}`;
    if (state.pearAlive) {
      logLine(`pearFetch ${method} ${path} failed: ${reason} (${elapsed}ms)`);
    }
    return { ok: false, status: 0, error: reason };
  } finally {
    clearTimeout(tm);
  }
}

function qText(obj) {
  if (!obj) return "";
  if (Array.isArray(obj.runs)) return obj.runs.map((r) => r.text || "").join("");
  return obj.simpleText || "";
}

function qThumb(renderer) {
  const arr = renderer?.thumbnail?.thumbnails;
  if (!Array.isArray(arr) || !arr.length) return "";
  const pick = arr.find((t) => (t.width || 0) >= 80) || arr[arr.length - 1];
  return toJpegUrl(pick?.url || "", 120);
}

// --- 4. Player state + accurate real-time progress clock ---
const state = {
  pearAlive: false,
  addedToWnp: false,
  title: "",
  artist: "",
  album: "",
  cover: "",
  lastUploadedCover: "",
  playState: 2, // 0=PLAYING, 1=PAUSED, 2=STOPPED
  position: 0,
  posAnchorVal: 0,
  posAnchorTime: Date.now(),
  lastSeekMs: 0,
  lastTrackChangeMs: 0,
  lastPushedSec: -1,
  duration: 0,
  volume: 100,
  muted: false,
  rating: 0,
  repeat: 1,
  shuffle: false,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  activeAt: Date.now(),
  videoId: "",
  playlistId: "",
  lastAdvanceMs: 0,     // last time Pear reported a new playback position
  lastReportedPos: -1,
  playStartMs: 0,       // last time playState became 0 (playing)
  pearUpMs: 0,          // when Pear connection came up (startup autoplay-guard window)
  lastAutoPauseMs: 0,   // brief guard against stale playing echoes right after auto-pause
};

function getEffectivePos() {
  let pos = state.posAnchorVal;
  if (state.playState === 0 && state.duration > 0) {
    // Do not advance fake progress bar while track sits silently at 0:00 waiting on autoplay guard
    const stalledAtZero = state.posAnchorVal === 0 && state.lastAdvanceMs < state.playStartMs && (Date.now() - state.playStartMs) > 1200;
    if (!stalledAtZero) {
      pos += (Date.now() - state.posAnchorTime) / 1000;
    }
  }
  if (pos < 0) pos = 0;
  if (state.duration > 0 && pos > state.duration) pos = state.duration;
  return pos;
}

function setPosAnchor(sec) {
  let s = Number(sec);
  if (!Number.isFinite(s) || s < 0) s = 0;
  if (state.duration > 0 && s > state.duration) s = state.duration;
  state.posAnchorVal = s;
  state.posAnchorTime = Date.now();
  state.position = Math.round(s);
}

// YouTube writes the link before the last artist in the app language ("A, B i C" in the player, "A, B oraz C" in the queue): show "A, B & C"
function ampArtists(a) {
  return String(a || "").replace(/ (?:i|oraz) /g, " & ");
}

function sanitizeArtist(a) {
  return String(a || "").replace(/\s?-\s?topic/i, "").replace(/\s?VEVO/i, "").trim();
}

function formatWnpPlayer() {
  const sec = Math.max(0, Math.round(getEffectivePos()));
  state.position = sec;
  state.lastPushedSec = sec;
  const fields = [
    PLAYER_ID,
    "YouTube Music Desktop",
    state.title,
    sanitizeArtist(state.artist),
    state.album,
    state.cover,
    state.playState,
    sec,
    Math.max(0, Math.round(state.duration || 0)),
    state.muted ? 0 : Math.max(0, Math.min(100, Math.round(state.volume ?? 100))),
    state.rating,
    state.repeat,
    state.shuffle ? 1 : 0,
    2,
    7,
    1, 1, 1, 1, 1, 1, 1, 1,
    state.createdAt,
    state.updatedAt,
    state.activeAt,
  ];
  return fields
    .map((v) =>
      typeof v === "string"
        ? v.length === 0 ? String.fromCharCode(1) : v.replaceAll("|", "\\|")
        : v
    )
    .join("|") + "|";
}

// --- 5. WebNowPlaying (8974) connection ---
// It is someone else's plugin and cannot prove who it is. Ours runs in the same Rainmeter and can look: is that Rainmeter really
// the other end of our connection to port 8974 (`localPort` is our end of it)? Nothing is sent before.
function wnpIsRainmeter(localPort) {
  return new Promise((resolve) => {
    const target = `/wnp?port=${localPort}`;
    const signature = signRequest("queue", "GET", target);
    const req = http.get({ host: "127.0.0.1", port: QUEUE_PORT, path: target, agent: false, timeout: 3000, headers: { "X-YTM-Auth": signature } }, (res) => {
      let text = "";
      res.setEncoding("latin1");
      res.on("data", (part) => {
        text += part;
        if (text.length > 1024) req.destroy();
      });
      res.on("end", () => resolve(checkAnswer("wnp", `OK\n${signature.split(":")[1]}`, text.trim())));
      res.on("error", () => resolve(false));
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve(false));
    req.on("close", () => resolve(false));
  });
}

let wnpWs = null;
let wnpReady = false;
let wnpRetryTimer = null;

function disconnectWnp() {
  if (wnpRetryTimer) { clearTimeout(wnpRetryTimer); wnpRetryTimer = null; }
  if (wnpWs) {
    if (wnpWs.open && state.addedToWnp) {
      wnpWs.sendText(`2 ${PLAYER_ID}`);
    }
    if (wnpWs.open && kodi.addedToWnp) {
      wnpWs.sendText(`2 ${KODI_PLAYER_ID}`);
    }
    const old = wnpWs;
    wnpWs = null;
    wnpReady = false;
    state.addedToWnp = false;
    state.lastUploadedCover = "";
    kodi.addedToWnp = false;
    kodi.lastUploadedCover = "";
    old.onclose = null;
    old.close();
  }
}

function connectWnp() {
  if ((!state.pearAlive && !kodi.alive) || wnpWs) return;
  const ws = new RawWS("127.0.0.1", WNP_PORT, "/");
  wnpWs = ws;
  wnpReady = false;
  state.addedToWnp = false;
  state.lastUploadedCover = "";
  kodi.addedToWnp = false;
  kodi.lastUploadedCover = "";
  let greeted = false;
  let trusted = false;
  const startWhenReady = () => {
    if (!greeted || !trusted || wnpReady || wnpWs !== ws) return;
    wnpReady = true;
    pushWnpState(true);
    kodiPush();
  };

  ws.onopen = async () => {
    trusted = await wnpIsRainmeter(ws.sock.localPort);
    if (!trusted && !ws.closed) {
      logSometimes("wnp", `port ${WNP_PORT} does not belong to Rainmeter with the widget's current plugin - nothing is sent there`);
      ws.drop();
    }
    startWhenReady();
  };
  ws.onmessage = (msg) => {
    if (typeof msg !== "string") return;
    if (!greeted && msg.startsWith("ADAPTER_VERSION ")) {
      greeted = true;
      startWhenReady();
      return;
    }
    if (wnpReady) handleWnpEvent(msg);
  };
  ws.onclose = () => {
    if (wnpWs === ws) {
      wnpWs = null;
      wnpReady = false;
      state.addedToWnp = false;
      state.lastUploadedCover = "";
      kodi.addedToWnp = false;
      kodi.lastUploadedCover = "";
      if ((state.pearAlive || kodi.alive) && !wnpRetryTimer) {
        wnpRetryTimer = setTimeout(() => { wnpRetryTimer = null; connectWnp(); }, 2000);
      }
    }
  };
}

async function uploadWnpCover(url) {
  if (!url || !wnpWs || !wnpWs.open || !wnpReady) return;
  const jpg = await fetchImgBytes(url);
  if (!jpg || state.cover !== url || !wnpWs || !wnpWs.open) return;
  const pkt = Buffer.allocUnsafe(4 + jpg.length);
  pkt.writeUInt32LE(PLAYER_ID, 0);
  jpg.copy(pkt, 4);
  wnpWs.sendBinary(pkt);
}

function pushWnpState(forceAdd = false) {
  if (!wnpWs || !wnpWs.open || !wnpReady) return;
  if (!state.title) {
    if (state.addedToWnp) {
      wnpWs.sendText(`2 ${PLAYER_ID}`);
      state.addedToWnp = false;
      state.lastUploadedCover = "";
    }
    return;
  }
  state.updatedAt = Date.now();
  const payload = formatWnpPlayer();
  if (!state.addedToWnp || forceAdd) {
    state.addedToWnp = true;
    wnpWs.sendText(`0 ${PLAYER_ID} ${payload}`);
    if (state.cover) {
      state.lastUploadedCover = state.cover;
      uploadWnpCover(state.cover);
    }
  } else {
    wnpWs.sendText(`1 ${PLAYER_ID} ${payload}`);
    if (state.cover && state.cover !== state.lastUploadedCover) {
      state.lastUploadedCover = state.cover;
      uploadWnpCover(state.cover);
    }
  }
}

async function handleWnpEvent(raw) {
  const parts = raw.trim().split(" ");
  if (parts.length < 3) return;
  const pid = parseInt(parts[0], 10);
  const eventId = parts[1];
  const evType = parseInt(parts[2], 10);
  const arg = parts.slice(3).join(" ");
  if (pid === KODI_PLAYER_ID) {
    await handleKodiWnpEvent(eventId, evType, arg);
    return;
  }
  if (pid !== PLAYER_ID) return;

  let ok = true;
  try {
    switch (evType) {
      case 0: {
        startupPrep.userInteracted = true;
        const st = parseInt(arg, 10);
        if (st === 0) {
          state.lastAutoPauseMs = 0;
          pauseKodiForMusic("music started from the widget");
          await pearFetch("/api/v1/play", "POST");
        } else {
          await pearFetch("/api/v1/pause", "POST");
        }
        break;
      }
      case 1:
        startupPrep.userInteracted = true;
        await pearFetch("/api/v1/previous", "POST");
        break;
      case 2:
        startupPrep.userInteracted = true;
        await pearFetch("/api/v1/next", "POST");
        break;
      case 3: {
        startupPrep.userInteracted = true;
        const sec = parseInt(arg, 10);
        if (!Number.isNaN(sec)) {
          state.lastSeekMs = Date.now();
          setPosAnchor(sec);
          await pearFetch("/api/v1/seek-to", "POST", { seconds: sec });
          pushWnpState();
        }
        break;
      }
      case 4: {
        startupPrep.userChangedVol = true;
        const vol = Math.max(0, Math.min(100, parseInt(arg, 10)));
        if (!Number.isNaN(vol)) {
          if (vol > 0 && state.muted) {
            await pearFetch("/api/v1/toggle-mute", "POST");
            state.muted = false;
          }
          state.volume = vol;
          if (vol === 0) state.muted = false;
          await pearFetch("/api/v1/volume", "POST", { volume: vol });
          pushWnpState();
        }
        break;
      }
      case 5: {
        const target = parseInt(arg, 10);
        if (target >= 4) {
          if (state.rating !== 5) await pearFetch("/api/v1/like", "POST");
          state.rating = 5;
        } else if (target >= 1 && target <= 2) {
          if (state.rating !== 1) await pearFetch("/api/v1/dislike", "POST");
          state.rating = 1;
        } else {
          if (state.rating === 5) await pearFetch("/api/v1/like", "POST");
          else if (state.rating === 1) await pearFetch("/api/v1/dislike", "POST");
          state.rating = 0;
        }
        pushWnpState();
        setTimeout(syncLikeState, 300);
        setTimeout(syncLikeState, 800);
        invalidateLikedSoon();
        break;
      }
      case 6:
        await pearFetch("/api/v1/switch-repeat", "POST", { iteration: 1 });
        break;
      case 7: {
        startupPrep.userInteracted = true;
        const want = arg === "" ? !state.shuffle : (arg === "1" || arg === "true");
        setShuffle(want, true);
        break;
      }
      default:
        ok = false;
    }
  } catch {
    ok = false;
  }
  if (wnpWs && wnpWs.open) {
    wnpWs.sendText(`3 ${eventId} ${ok ? 1 : 2}`);
  }
}

// --- 6. YTMQueue plugin (8976) connection: Full Queue + Liked Songs + Playlists + on-demand cover streaming ---
const MAX_QUEUE_ITEMS = 5000;
const cmdCooldowns = new Map();
function cmdDebounced(key, windowMs) {
  const now = Date.now();
  const prev = cmdCooldowns.get(key) || 0;
  if (now - prev < windowMs) {
    logLine(`ui cmd debounced: ${key} (${now - prev}ms < ${windowMs}ms)`);
    return true;
  }
  cmdCooldowns.set(key, now);
  return false;
}
let likedRefreshTimer = null;
function invalidateLikedSoon(delayMs = 1200) {
  likedLastFetchMs = 0;
  if (likedRefreshTimer) clearTimeout(likedRefreshTimer);
  likedRefreshTimer = setTimeout(() => {
    likedRefreshTimer = null;
    if (state.pearAlive) syncLikedSongs(true);
  }, delayMs);
}
let qWs = null;
let qRetryTimer = null;
let qLastMsg = "";
let qLastItems = [];
let qViewOffset = 0;
let likedLastMsg = "";
let likedLastItems = [];
let likedInFlight = false;
let likedLastFetchMs = 0;
let likedLastTryMs = 0;
let likedViewOffset = -1;
let qExpActiveKey = "";
let qExpRunning = false;
let qExpDoneKey = "";
let qExpDelayTimer = null;
// While expand-queue runs, YouTube Music's hidden window is busy: other requests only time out and slow it down.
// They wait instead: queue and like-state refreshes run between expand steps, the heavy liked/playlist loads after it.
const qExpWait = { queue: false, likeState: false, liked: 0, playlists: 0 }; // liked/playlists: 1 = normal, 2 = forced
let qExpAfterLoad = false; // an expand was due while the liked/playlist load was still running
let qUnfinished = false; // YouTube Music has more songs than the queue shows and nothing here is loading them
let qChecking = false; // the watchdog's queue refresh still waits for an answer
const qExpFail = { key: "", count: 0, until: 0 }; // songs that YouTube Music could not load: asked for again later and later
const WATCHDOG_MS = parseInt(process.env.YTM_WATCHDOG_MS || "5000", 10);
const EXPAND_TIMEOUT_MS = parseInt(process.env.YTM_EXPAND_TIMEOUT_MS || "25000", 10);
let plLastMsg = "";
let plLastItems = [];
let plInFlight = false;
let plLastFetchMs = 0;
const qImgCache = new Map();
const Q_IMG_CACHE_MAX = 48 * 1024 * 1024;
let qImgCacheBytes = 0;
const qSent = new Set();
const qJobQueue = [];
let qWorkers = 0;

function disconnectQueue() {
  if (qRetryTimer) { clearTimeout(qRetryTimer); qRetryTimer = null; }
  qJobQueue.length = 0;
  qSent.clear();
  if (qWs) {
    const old = qWs;
    qWs = null;
    old.onclose = null;
    old.close();
  }
}

function connectQueue() {
  if (!state.pearAlive || qWs) return;
  const ws = new RawWS("127.0.0.1", QUEUE_PORT, "/", {
    headers: { "X-YTM-Auth": signRequest("queue", "GET", "/") },
    trust: (answer, key) => {
      const ours = checkAnswer("queue-server", key, answer["x-ytm-auth"]);
      if (!ours) logSometimes("queue", `port ${QUEUE_PORT} is not the widget's current plugin - nothing is sent there`);
      return ours;
    },
  });
  qWs = ws;
  ws.onopen = () => {
    qSent.clear();
    extras?.onQueueOpen();
    if (qLastMsg) {
      ws.sendText(qLastMsg);
      enqueueCovers(qLastItems, true);
    }
    if (likedLastMsg) {
      ws.sendText(likedLastMsg);
    }
    if (plLastMsg) {
      ws.sendText(plLastMsg);
      enqueueCovers(plLastItems, false);
    }
    syncQueue();
    syncPlaylists();
  };
  ws.onmessage = async (msg) => {
    if (typeof msg !== "string") return;
    const cmd = msg.trim();
    if (extras?.onQueueCmd(cmd)) return;
    if (cmd === "GET") {
      if (qLastMsg && ws.open) ws.sendText(qLastMsg);
      if (likedLastMsg && ws.open) ws.sendText(likedLastMsg);
      if (plLastMsg && ws.open) ws.sendText(plLastMsg);
      syncQueue();
      if (!plLastItems.length || Date.now() - plLastFetchMs > 120000) syncPlaylists(!plLastItems.length);
    } else if (cmd === "GETPL") {
      syncPlaylists(true);
    } else if (cmd === "GETLIKED" || cmd === "GETLIKED FORCE") {
      syncLikedSongs(cmd.includes("FORCE"));
    } else if (cmd.startsWith("VIEWLIKED ")) {
      const off = parseInt(cmd.slice(10), 10);
      if (!Number.isNaN(off) && off >= 0 && off !== likedViewOffset) {
        likedViewOffset = off;
        enqueueCovers(likedLastItems, true, off, 40);
      }
    } else if (cmd.startsWith("PLAYLIKED ")) {
      const idx = parseInt(cmd.slice(10), 10);
      const it = !Number.isNaN(idx) ? likedLastItems[idx] : null;
      if (it?.vid && !cmdDebounced(`PLAYLIKED:${it.vid}`, 1500)) {
        startupPrep.userInteracted = true;
        logLine(`ui cmd: PLAYLIKED ${idx} (${it.vid} "${it.title}")`);
        state.lastAutoPauseMs = 0;
        state.activeAt = Date.now();
        state.playlistId = "LM";
        pauseKodiForMusic("music started from the widget");
        const r = await pearFetch("/api/v1/play-liked", "POST", { videoId: it.vid }, 8000);
        if (r.ok) {
          setTimeout(() => { syncSong(); syncQueue(); }, 450);
          setTimeout(() => { syncSong(); syncQueue(); }, 1300);
        }
      }
    } else if (cmd.startsWith("VIEW ")) {
      const off = parseInt(cmd.slice(5), 10);
      if (!Number.isNaN(off) && off >= 0 && off !== qViewOffset) {
        qViewOffset = off;
        enqueueCovers(qLastItems, true, off, 40);
      }
    } else if (cmd.startsWith("PLAY ")) {
      const idx = parseInt(cmd.slice(5), 10);
      if (!Number.isNaN(idx) && !cmdDebounced(`PLAY:${idx}`, 1500)) {
        startupPrep.userInteracted = true;
        const it = qLastItems.find((x) => x.idx === idx) || qLastItems[idx];
        logLine(`ui cmd: PLAY ${idx}${it?.vid ? ` (${it.vid} "${it.title}")` : ""}`);
        state.lastAutoPauseMs = 0;
        state.activeAt = Date.now();
        pauseKodiForMusic("music started from the widget");
        let played = false;
        if (it?.vid) {
          const r = await pearFetch("/api/v1/play-queue-vid", "POST", { videoId: it.vid }, 8000);
          if (r.ok) played = true;
          else if (r.status !== 404) played = true; // do not double-play on transient timeout
        }
        if (!played) {
          await pearFetch("/api/v1/queue", "PATCH", { index: idx });
        }
        setTimeout(() => { syncSong(); syncQueue(); }, 400);
        setTimeout(() => { syncSong(); syncQueue(); }, 1200);
      }
    } else if (cmd.startsWith("PLAYPL ")) {
      const pid = cmd.slice(7).trim();
      if (pid && !cmdDebounced(`PLAYPL:${pid}`, 2000)) {
        startupPrep.userInteracted = true;
        logLine(`ui cmd: PLAYPL ${pid}`);
        const prevVideoId = state.videoId;
        state.lastAutoPauseMs = 0;
        state.playlistId = pid;
        state.activeAt = Date.now();
        pauseKodiForMusic("music started from the widget");
        qExpDoneKey = "";
        qViewOffset = 0;
        sendPlaylistsFrame();
        if (state.shuffle) shuffleState.newPlaylistUntil = Date.now() + 12000;
        await pearFetch("/api/v1/play-playlist", "POST", { playlistId: pid });
        setTimeout(() => { syncSong(); syncQueue(); }, 650);
        if (state.shuffle) {
          logLine(`playlist ${pid} started with shuffle on`);
          runShuffleJob(() => newPlaylistShuffleJob(prevVideoId));
        } else {
          setTimeout(() => { syncSong(); syncQueue(); }, 1600);
        }
      }
    } else if (cmd.startsWith("CMD ")) {
      await handleDirectCmd(cmd.slice(4).trim());
    }
  };
  ws.onclose = () => {
    if (qWs === ws) {
      qWs = null;
      qJobQueue.length = 0;
      if (state.pearAlive && !qRetryTimer) {
        qRetryTimer = setTimeout(() => { qRetryTimer = null; connectQueue(); }, 2000);
      }
    }
  };
}

async function autoPausePear(src) {
  if (cmdDebounced("AUTOPAUSE", 800)) return;
  let needPause = state.playState === 0;
  if (!needPause && state.pearAlive) {
    const live = await pearFetch("/api/v1/song", "GET", null, 2500);
    if (live.ok && live.data && live.data.isPaused === false) needPause = true;
  }
  if (needPause) {
    logLine(`auto-pause Pear (${src} started playing)`);
    extras?.onAutoPaused(src);
    state.lastAutoPauseMs = Date.now();
    state.playState = 1;
    pushWnpState();
    await pearFetch("/api/v1/pause", "POST");
    setTimeout(syncSong, 450);
  }
}

async function handleDirectCmd(sub) {
  if (extras?.onDirectCmd(sub)) return;
  if (!sub.startsWith("VOL")) logLine(`ui cmd: ${sub}`);
  if (sub === "NEXT") {
    if (cmdDebounced("NEXT", 250)) return;
    startupPrep.userInteracted = true;
    state.lastAutoPauseMs = 0;
    await pearFetch("/api/v1/next", "POST");
    setTimeout(() => { syncSong(); syncQueue(); }, 450);
  } else if (sub === "PREV") {
    if (cmdDebounced("PREV", 250)) return;
    startupPrep.userInteracted = true;
    state.lastAutoPauseMs = 0;
    await pearFetch("/api/v1/previous", "POST");
    setTimeout(() => { syncSong(); syncQueue(); }, 450);
  } else if (sub === "PLAYPAUSE") {
    if (cmdDebounced("PLAYPAUSE", 1200)) return;
    startupPrep.userInteracted = true;
    state.lastAutoPauseMs = 0;
    if (state.playState !== 0) pauseKodiForMusic("music resumed from the widget");
    await pearFetch("/api/v1/toggle-play", "POST");
    setTimeout(syncSong, 350);
  } else if (sub === "AUTOPAUSE" || sub.startsWith("AUTOPAUSE ")) {
    const src = sub.length > 9 ? sub.slice(10).trim() : "external";
    await autoPausePear(src);
  } else if (sub === "LIKE") {
    if (cmdDebounced("LIKE", 800)) return;
    await pearFetch("/api/v1/like", "POST");
    state.rating = state.rating === 5 ? 0 : 5;
    pushWnpState();
    setTimeout(syncLikeState, 400);
    invalidateLikedSoon(1200);
  } else if (sub === "DISLIKE") {
    if (cmdDebounced("DISLIKE", 800)) return;
    await pearFetch("/api/v1/dislike", "POST");
    state.rating = state.rating === 1 ? 0 : 1;
    pushWnpState();
    setTimeout(syncLikeState, 400);
    invalidateLikedSoon(1200);
  } else if (sub === "SHUFFLE") {
    if (cmdDebounced("SHUFFLE", 1200)) return;
    startupPrep.userInteracted = true;
    setShuffle(!state.shuffle, true);
  } else if (sub === "SHOWWIN") {
    if (cmdDebounced("SHOWWIN", 1000)) return;
    await pearFetch("/api/v1/show-window", "POST", null, 5000);
  } else if (sub === "HIDEWIN") {
    if (cmdDebounced("HIDEWIN", 1000)) return;
    await pearFetch("/api/v1/hide-window", "POST", null, 5000);
  } else if (sub === "MUTE") {
    startupPrep.userChangedVol = true;
    await pearFetch("/api/v1/toggle-mute", "POST");
    state.muted = !state.muted;
    pushWnpState();
    setTimeout(syncVolume, 250);
  } else if (sub.startsWith("VOL ")) {
    startupPrep.userChangedVol = true;
    const v = Math.max(0, Math.min(100, parseInt(sub.slice(4), 10)));
    if (!Number.isNaN(v)) {
      state.volume = v;
      state.muted = v === 0;
      pushWnpState();
      await pearFetch("/api/v1/volume", "POST", { volume: v });
    }
  } else if (sub.startsWith("VOLSTEP ")) {
    startupPrep.userChangedVol = true;
    const dv = parseInt(sub.slice(8), 10);
    if (!Number.isNaN(dv) && dv !== 0) {
      const base = state.muted ? 0 : (state.volume ?? 50);
      const v = Math.max(0, Math.min(100, Math.round(base + dv)));
      state.volume = v;
      state.muted = v === 0;
      pushWnpState();
      await pearFetch("/api/v1/volume", "POST", { volume: v });
    }
  }
}

function packQueueCover(hash8, imgBuf) {
  const pkt = Buffer.allocUnsafe(8 + imgBuf.length);
  pkt.write(hash8, 0, 8, "ascii");
  imgBuf.copy(pkt, 8);
  return pkt;
}

function rememberCover(h, pkt) {
  qImgCacheBytes += pkt.length - (qImgCache.get(h)?.length || 0);
  qImgCache.delete(h);
  qImgCache.set(h, pkt);
  for (const [oldest, old] of qImgCache) {
    if (qImgCache.size <= 450 && qImgCacheBytes <= Q_IMG_CACHE_MAX) break;
    qImgCache.delete(oldest);
    qImgCacheBytes -= old.length;
  }
}

function pumpCovers() {
  while (qWorkers < 6 && qJobQueue.length > 0 && qWs && qWs.open) {
    const { h, u } = qJobQueue.shift();
    if (qSent.has(h)) continue;
    qSent.add(h);
    const cached = qImgCache.get(h);
    if (cached) {
      qWs.sendBinary(cached);
      continue;
    }
    qWorkers++;
    (async () => {
      try {
        const img = await fetchImgBytes(u);
        if (img) {
          const pkt = packQueueCover(h, img);
          rememberCover(h, pkt);
          if (qWs && qWs.open) qWs.sendBinary(pkt);
        }
      } catch {
        qSent.delete(h);
      } finally {
        qWorkers--;
        pumpCovers();
      }
    })();
  }
}

function enqueueCovers(items, prioritizeSelected = true, centerIdx = null, maxCount = 70) {
  if (!Array.isArray(items) || !items.length) return;
  let ordered = items;
  if (prioritizeSelected) {
    let anchor = (typeof centerIdx === "number" && centerIdx >= 0) ? centerIdx : items.findIndex((x) => x.sel);
    if (anchor < 0) anchor = 0;
    const before = Math.min(20, Math.floor(maxCount / 3));
    const after = Math.max(24, maxCount - before);
    const lo = Math.max(0, anchor - before);
    const hi = Math.min(items.length, anchor + after);
    const picked = [];
    const seenIdx = new Set();
    for (let i = lo; i < hi; i++) {
      seenIdx.add(i);
      picked.push([items[i], Math.abs(i - anchor)]);
    }
    if (centerIdx === null && qViewOffset > 0 && Math.abs(qViewOffset - anchor) > 12) {
      const vlo = Math.max(0, qViewOffset - 6);
      const vhi = Math.min(items.length, qViewOffset + 22);
      for (let i = vlo; i < vhi; i++) {
        if (!seenIdx.has(i)) {
          seenIdx.add(i);
          picked.push([items[i], Math.abs(i - qViewOffset)]);
        }
      }
    }
    picked.sort((a, b) => a[1] - b[1]);
    ordered = picked.map(([x]) => x);
  }
  const seen = new Set(qJobQueue.map((j) => j.h));
  for (const it of ordered) {
    if (!it.cover) continue;
    const h = qHash(it.cover);
    if (!seen.has(h) && !qSent.has(h)) {
      seen.add(h);
      qJobQueue.push({ h, u: it.cover });
    }
  }
  pumpCovers();
}

const cleanField = (s) => String(s || "").replace(/[\t\r\n]+/g, " ").trim();

function startExpandQueue(expKey) {
  if (!state.pearAlive || !expKey) return;
  if (qExpRunning && qExpActiveKey === expKey) return;
  if (qExpDoneKey === expKey) return;
  if (qExpRunning) return;
  qExpRunning = true;
  qExpActiveKey = expKey;
  (async () => {
    let totalAdded = 0;
    let finalTotal = qLastItems.length;
    let lastDomCount = 0;
    let lastReason = "";
    try {
      logLine(`queue expand start (${expKey}, initial ${qLastItems.length})`);
      // A failed request for missing songs is retried by the page after a pause, one step each: leave room for that
      for (let step = 0; step < 150 && state.pearAlive; step++) {
        const res = await pearFetch("/api/v1/expand-queue", "POST", { maxPages: 4, maxTotal: MAX_QUEUE_ITEMS }, EXPAND_TIMEOUT_MS);
        if (!res.ok || !res.data) {
          lastReason = `http-${res.status}${res.error ? ` (${res.error})` : ""}`;
          break;
        }
        const d = res.data;
        if (d.busy) {
          await sleep(500);
          continue;
        }
        totalAdded += Number(d.added || 0);
        finalTotal = Number(d.total || finalTotal);
        if (typeof d.domCount === "number") lastDomCount = d.domCount;
        lastReason = String(d.reason || "");
        // Between steps the window is free: refresh the queue (new songs, or a refresh someone asked for meanwhile)
        if (d.added > 0 || qExpWait.queue) {
          qExpWait.queue = false;
          await syncQueue(true, true);
        }
        if (qExpWait.likeState) {
          qExpWait.likeState = false;
          await syncLikeState(true);
        }
        if (d.done) {
          if (lastReason !== "playlist-changed" && !lastReason.startsWith("fetch-error:")) {
            qExpDoneKey = expKey;
          }
          break;
        }
        await sleep(180);
      }
      logLine(`queue expand finished (${expKey}): +${totalAdded} -> ${finalTotal} items (dom=${lastDomCount}, ${lastReason || "ok"})`);
      if (totalAdded > 0 && state.shuffle) {
        await sleep(600);
        if (state.pearAlive) await syncQueue(true, true);
      }
    } catch (e) {
      logLine(`queue expand error: ${e?.message || e}`);
    } finally {
      qExpRunning = false;
      qExpActiveKey = "";
      const failed = lastReason.startsWith("fetch-error:");
      qExpFail.count = !failed ? 0 : qExpFail.key === expKey ? qExpFail.count + 1 : 1;
      qExpFail.key = expKey;
      qExpFail.until = failed ? Date.now() + Math.min(60000, WATCHDOG_MS * 2 ** (qExpFail.count - 1)) : 0;
      const retry = (lastReason === "playlist-changed" || lastReason.startsWith("http-")) && state.pearAlive && qExpDoneKey !== expKey;
      if (retry) {
        setTimeout(() => { if (state.pearAlive) syncQueue(); }, lastReason === "playlist-changed" ? 250 : 3000);
      }
      runExpandWaiters(!retry);
    }
  })();
}

function clearExpandWaiters() {
  qExpWait.queue = false;
  qExpWait.likeState = false;
  qExpWait.liked = 0;
  qExpWait.playlists = 0;
  qExpAfterLoad = false;
}

// Runs what waited for the expand-queue run that just ended
function runExpandWaiters(syncQueueNow) {
  const w = { ...qExpWait };
  clearExpandWaiters();
  if (!state.pearAlive) return;
  if (w.queue && syncQueueNow) setTimeout(() => { if (state.pearAlive) syncQueue(true); }, 300);
  if (w.likeState) syncLikeState();
  if (w.liked) setTimeout(() => { if (state.pearAlive) syncLikedSongs(w.liked === 2); }, 500);
  if (w.playlists) setTimeout(() => { if (state.pearAlive) syncPlaylists(w.playlists === 2); }, 500);
}

// An expand that was due while the liked/playlist load ran starts once both are done
function resumeExpandAfterLoad() {
  if (!qExpAfterLoad || likedInFlight || plInFlight) return;
  qExpAfterLoad = false;
  setTimeout(() => { if (state.pearAlive) syncQueue(); }, 300);
}

async function syncQueue(forceSend = false, fromExpand = false) {
  if (!state.pearAlive) return;
  // The expand run refreshes the queue between its own steps; a request now would only compete with it
  if (qExpRunning && !fromExpand) {
    qExpWait.queue = true;
    return;
  }
  const items = [];
  let canExpand = false;
  let expKey = "";

  const lite = await pearFetchRetry("/api/v1/queue-lite", "GET", null, 8000, 2, 450);
  if (lite.ok && lite.data && Array.isArray(lite.data.items)) {
    markPearFresh("queue");
    // Immediate correction for false "playing" at 0:00 while startup autoplay-guard keeps <video> paused (startup window only!)
    if (Date.now() - state.pearUpMs < 25000 && lite.data.videoPaused === true && state.playState === 0 && (Number(lite.data.videoTime) || 0) < 0.5) {
      state.playState = 1;
      setPosAnchor(0);
      pushWnpState();
      logLine("autoplay-guard: video paused at 0:00 -> corrected state to paused");
    }
    const rawItems = lite.data.items;
    for (let i = 0; i < rawItems.length && items.length < MAX_QUEUE_ITEMS; i++) {
      const it = rawItems[i];
      if (!it || !it.t) continue;
      items.push({
        idx: typeof it.i === "number" ? it.i : i,
        vid: String(it.v || ""),
        sel: Boolean(it.s),
        dur: String(it.d || ""),
        title: String(it.t || ""),
        artist: ampArtists(it.a),
        cover: toJpegUrl(it.c || "", 120),
      });
    }
    const pid = String(lite.data.playlistId || state.playlistId || "");
    const firstVid = String(lite.data.firstVid || "");
    expKey = `${pid}|${firstVid}`;
    canExpand = Boolean(
      lite.data.hasCont &&
      !lite.data.expanded &&
      !lite.data.expanding &&
      items.length > 0 &&
      items.length < MAX_QUEUE_ITEMS &&
      firstVid
    );
    qUnfinished = Boolean(lite.data.hasCont && !lite.data.expanded && items.length < MAX_QUEUE_ITEMS && firstVid && expKey !== qExpDoneKey);
  } else if (lite.status === 404) {
    // Only fall back to legacy /api/v1/queue on genuinely unpatched Pear Desktop (HTTP 404), NEVER on timeout/error!
    qUnfinished = false;
    const res = await pearFetchRetry("/api/v1/queue", "GET", null, 8000, 1, 500);
    if (!res.ok || !res.data) {
      markPearStale("queue", res.error || `HTTP ${res.status}`);
      return;
    }
    markPearFresh("queue");
    const rawItems = Array.isArray(res.data.items) ? res.data.items : [];
    for (let i = 0; i < rawItems.length && items.length < MAX_QUEUE_ITEMS; i++) {
      const x = rawItems[i];
      const r = x?.playlistPanelVideoRenderer || x?.playlistPanelVideoWrapperRenderer?.primaryRenderer?.playlistPanelVideoRenderer;
      if (!r) continue;
      const title = qText(r.title).trim();
      if (!title) continue;
      const artist = ampArtists((qText(r.shortBylineText) || qText(r.longBylineText)).split("•")[0].trim());
      const dur = qText(r.lengthText).trim();
      const cover = qThumb(r);
      items.push({ idx: i, vid: String(r.videoId || ""), sel: Boolean(r.selected), dur, title, artist, cover });
    }
  } else {
    markPearStale("queue", lite.error || `HTTP ${lite.status}`);
    return;
  }

  extras?.decorateQueue(items);
  const nextMsg = "QUEUE\n" + items.map((it) => {
    const cid = it.cover ? qHash(it.cover) : "";
    return `${it.idx}\t${it.sel ? 1 : 0}\t${cleanField(it.dur)}\t${cleanField(it.title)}\t${cleanField(it.artist)}\t${cid}`;
  }).join("\n");
  const changed = nextMsg !== qLastMsg;
  qLastItems = items;
  qLastMsg = nextMsg;
  if (qWs && qWs.open) {
    if (changed || forceSend) qWs.sendText(qLastMsg);
    enqueueCovers(items, true);
  }

  // Not while the startup random Liked song is still being decided: it replaces the queue and the two would mix
  const startupPending = startupPrep.pending && Date.now() - state.pearUpMs < 60000;
  const failedNow = expKey === qExpFail.key && Date.now() < qExpFail.until;
  if (canExpand && expKey && expKey !== qExpDoneKey && !qExpRunning && !startupPrep.active && !startupPending && !failedNow) {
    if (shuffleState.busy && Date.now() < shuffleState.newPlaylistUntil) {
      if (!qExpDelayTimer) {
        qExpDelayTimer = setTimeout(() => {
          qExpDelayTimer = null;
          if (state.pearAlive) syncQueue();
        }, 1500);
      }
    } else if (likedInFlight || plInFlight) {
      // Both at once kept YouTube Music busy until expand-queue timed out (25 s): expand right after the load
      qExpAfterLoad = true;
    } else {
      startExpandQueue(expKey);
    }
  }
}

function sendPlaylistsFrame() {
  plLastMsg = "PLAYLISTS\n" + plLastItems.map((it) => {
    const cid = it.cover ? qHash(it.cover) : "";
    const act = (state.playlistId && it.id === state.playlistId) ? 1 : 0;
    return `${cleanField(it.id)}\t${it.cat}\t${act}\t${cleanField(it.title)}\t${cleanField(it.sub)}\t${cid}`;
  }).join("\n");
  if (qWs && qWs.open) {
    qWs.sendText(plLastMsg);
    enqueueCovers(plLastItems, false);
  }
}

async function syncPlaylists(force = false) {
  if (!state.pearAlive || plInFlight) return;
  if (!force && plLastItems.length > 0 && Date.now() - plLastFetchMs < 30000) return;
  if (qExpRunning) {
    qExpWait.playlists = Math.max(qExpWait.playlists, force ? 2 : 1);
    return;
  }
  plInFlight = true;
  try {
    const res = await pearFetchRetry("/api/v1/playlists", "GET", null, 20000, 2, 600);
    if (!res.ok || !res.data || !Array.isArray(res.data.mine) || !Array.isArray(res.data.yt)) {
      markPearStale("playlists", res.error || `HTTP ${res.status}`);
      return;
    }
    markPearFresh("playlists");
    // A list that YouTube Music could not load is not an empty list: keep the one we have
    const before = (cat) => plLastItems.filter((p) => p.cat === cat);
    const mine = res.data.mineOk === false ? [] : res.data.mine;
    const yt = res.data.ytOk === false ? [] : res.data.yt;
    const out = res.data.mineOk === false ? before(1) : [];
    for (const x of mine) {
      if (!x?.id || !x?.title) continue;
      const id = String(x.id);
      let sub = String(x.sub || "Playlist");
      // YouTube Music calls it "Auto playlist", in the user's language: the number of songs says more
      if (id === "LM" && (likedLastItems.length > 0 || sub.toLowerCase().includes("autoplaylista"))) {
        sub = songCount(likedLastItems.length);
      }
      out.push({ id, cat: 1, title: String(x.title), sub, cover: toJpegUrl(x.cover || "", 120) });
    }
    for (const x of yt) {
      if (!x?.id || !x?.title) continue;
      out.push({ id: String(x.id), cat: 2, title: String(x.title), sub: String(x.sub || "YouTube Music"), cover: toJpegUrl(x.cover || "", 120) });
    }
    if (res.data.ytOk === false) out.push(...before(2));
    // Valid API response: update even when empty (preserving previous list only on network/API errors above)
    plLastFetchMs = Date.now();
    plLastItems = out.slice(0, 160);
    sendPlaylistsFrame();
  } finally {
    plInFlight = false;
    resumeExpandAfterLoad();
  }
}

function songCount(n) {
  return n > 0 ? `${n} ${n === 1 ? "song" : "songs"}` : "Playlist";
}

function sendLikedFrame(enqueueCenter = null) {
  likedLastMsg = "LIKED\n" + likedLastItems.map((it) => {
    const cid = it.cover ? qHash(it.cover) : "";
    const sel = (state.videoId && it.vid === state.videoId) ? 1 : 0;
    return `${it.idx}\t${sel}\t${cleanField(it.dur)}\t${cleanField(it.title)}\t${cleanField(it.artist)}\t${cid}`;
  }).join("\n");
  if (qWs && qWs.open) {
    qWs.sendText(likedLastMsg);
    if (enqueueCenter !== null && likedLastItems.length > 0) enqueueCovers(likedLastItems, true, enqueueCenter, 50);
  }
}

async function syncLikedSongs(force = false) {
  if (!state.pearAlive || likedInFlight) return;
  if (!force && likedLastItems.length > 0 && Date.now() - likedLastFetchMs < 300000) {
    sendLikedFrame(likedViewOffset >= 0 ? likedViewOffset : 0);
    return;
  }
  if (qExpRunning) {
    qExpWait.liked = Math.max(qExpWait.liked, force ? 2 : 1);
    if (likedLastItems.length > 0) sendLikedFrame(likedViewOffset >= 0 ? likedViewOffset : 0);
    return;
  }
  likedInFlight = true;
  likedLastTryMs = Date.now();
  try {
    const res = await pearFetchRetry(force ? "/api/v1/liked-songs?force=1" : "/api/v1/liked-songs", "GET", null, 45000, 2, 800);
    if (!res.ok || !res.data || res.data.ok === false || !Array.isArray(res.data.items)) {
      markPearStale("liked", res.error || `HTTP ${res.status}`);
      return;
    }
    markPearFresh("liked");
    const raw = res.data.items;
    const out = [];
    for (let i = 0; i < raw.length && out.length < MAX_QUEUE_ITEMS; i++) {
      const it = raw[i];
      if (!it || !it.v || !it.t) continue;
      out.push({
        idx: out.length,
        vid: String(it.v),
        dur: String(it.d || ""),
        title: String(it.t || ""),
        artist: ampArtists(it.a),
        cover: toJpegUrl(it.c || "", 120),
      });
    }
    // One of the later pages failed: a longer list we already have is better, and the next look at this one loads it again
    const partial = Boolean(res.data.partial);
    logLine(`liked songs loaded: ${out.length} unique (raw=${res.data.rawTotal ?? out.length}, cached=${Boolean(res.data.cached)}${partial ? ", incomplete" : ""})`);
    if (partial && out.length < likedLastItems.length) return;
    // Valid API response: always apply (including genuinely empty list), keeping previous only on errors above
    likedLastFetchMs = partial ? Date.now() - 270000 : Date.now();
    likedLastItems = out;
    if (out.length > 0 && !partial) saveStartupLikedVids(out.map((x) => x.vid));
    sendLikedFrame(likedViewOffset >= 0 ? likedViewOffset : 0);
    const lm = plLastItems.find((p) => p.id === "LM");
    if (lm) {
      lm.sub = songCount(out.length);
      sendPlaylistsFrame();
    }
  } finally {
    likedInFlight = false;
    resumeExpandAfterLoad();
  }
}

// --- 7. Pear Desktop sync & WebSocket ---
let pearWs = null;
let likePollTimer = null;
let posTickTimer = null;
let plPollTimer = null;
let watchdogTimer = null;

function applySongObj(song, explicitPos = null) {
  if (!song || !song.title) {
    const hadVid = Boolean(state.videoId);
    state.title = "";
    state.artist = "";
    state.album = "";
    state.cover = "";
    state.videoId = "";
    state.playState = 2;
    state.duration = 0;
    setPosAnchor(0);
    pushWnpState();
    if (hadVid && likedLastItems.length > 0) sendLikedFrame(null);
    return;
  }
  const prevPlayState = state.playState;
  const trackChanged = song.title !== state.title || (song.videoId && song.videoId !== state.videoId);
  const plChanged = song.playlistId && song.playlistId !== state.playlistId;
  state.title = String(song.title || "").trim();
  state.artist = ampArtists(String(song.artist || "").trim());
  state.album = String(song.album || "").trim();
  state.videoId = String(song.videoId || "");
  if (song.playlistId) state.playlistId = String(song.playlistId);
  state.cover = toJpegUrl(song.imageSrc || "", 544);
  state.duration = Math.max(0, Number(song.songDuration || 0));

  if (typeof song.isPaused === "boolean") {
    const wantPaused = song.isPaused || (startupPrep.active && !startupPrep.userInteracted) || (Date.now() - state.lastAutoPauseMs < 1200);
    state.playState = wantPaused ? 1 : 0;
  }
  if (state.playState === 0 && (prevPlayState !== 0 || trackChanged)) {
    state.playStartMs = Date.now();
  }

  if (trackChanged) {
    logLine(`track changed: ${state.videoId} "${state.title}" (pid=${state.playlistId})`);
    extras?.onTrackChanged();
    if (likedLastItems.length > 0) sendLikedFrame(null);
    state.lastTrackChangeMs = Date.now();
    const initPos = (explicitPos !== null && explicitPos >= 0 && (state.duration <= 0 || explicitPos <= state.duration))
      ? explicitPos : 0;
    setPosAnchor(initPos);
  } else if (explicitPos !== null && explicitPos >= 0 && (state.duration <= 0 || explicitPos <= state.duration)) {
    if (Date.now() - state.lastSeekMs >= 1500) setPosAnchor(explicitPos);
  } else if (typeof song.elapsedSeconds === "number" && song.elapsedSeconds > 0 && (state.duration <= 0 || song.elapsedSeconds <= state.duration)) {
    // Only trust song.elapsedSeconds if strictly within [1..duration] and not right after a seek or track change
    if (Date.now() - state.lastSeekMs >= 1500 && Date.now() - state.lastTrackChangeMs >= 1200 && Math.abs(song.elapsedSeconds - getEffectivePos()) > 2) {
      setPosAnchor(song.elapsedSeconds);
    }
  }

  // Only bump activeAt when Pear starts playing or advances tracks while playing (never steal priority from Chrome!)
  const becamePlaying = prevPlayState !== 0 && state.playState === 0;
  if (!startupPrep.active && ((trackChanged && state.playState === 0) || becamePlaying)) {
    state.activeAt = Date.now();
  }
  pushWnpState();
  if (plChanged && plLastItems.length > 0) sendPlaylistsFrame();
  if (state.shuffle && (trackChanged || plChanged) && Date.now() > shuffleState.newPlaylistUntil) {
    scheduleShuffleRefresh(plChanged ? 1300 : 1600, Boolean(plChanged));
  }
  if (trackChanged) {
    setTimeout(syncLikeState, 250);
    setTimeout(syncQueue, 350);
    setTimeout(() => { if (state.pearAlive && qLastItems.length === 0) syncQueue(); }, 1800);
    if (plLastItems.length === 0) {
      setTimeout(() => { if (state.pearAlive && plLastItems.length === 0) syncPlaylists(true); }, 700);
      setTimeout(() => { if (state.pearAlive && plLastItems.length === 0) syncPlaylists(true); }, 3500);
    }
  }
}

async function syncSong() {
  if (!state.pearAlive) return;
  const res = await pearFetch("/api/v1/song");
  if (res.ok && res.data) applySongObj(res.data);
}

async function syncLikeState(fromExpand = false) {
  if (!state.pearAlive) return;
  if (qExpRunning && !fromExpand) {
    qExpWait.likeState = true;
    return;
  }
  const res = await pearFetchRetry("/api/v1/like-state", "GET", null, 4500, 1, 400);
  if (!res.ok || !res.data) {
    markPearStale("likeState", res.error || `HTTP ${res.status}`);
    return;
  }
  markPearFresh("likeState");
  const st = res.data.state;
  const rating = st === "LIKE" ? 5 : st === "DISLIKE" ? 1 : 0;
  if (rating !== state.rating) {
    const prev = state.rating;
    state.rating = rating;
    pushWnpState();
    if (prev === 5 || rating === 5) invalidateLikedSoon(1500);
  }
}

async function syncVolume() {
  if (!state.pearAlive || startupPrep.active) return;
  const res = await pearFetch("/api/v1/volume");
  if (!res.ok || !res.data) return;
  if (typeof res.data.state === "number") state.volume = res.data.state;
  if (typeof res.data.isMuted === "boolean") state.muted = res.data.isMuted;
  pushWnpState();
}

// --- 7a. Startup random Liked song + full LM queue (silent, stays paused at 0:00!) ---
// Pear Desktop's resumeOnStart restores the exact same single watch?v=... URL with an empty playlistId
// (causing only 1 track in Up Next on every boot). Once per fresh Pear Desktop process, when Pear starts
// idle/paused at 0:00, silently load a different random Liked song inside playlist LM and expand the full queue.
const STARTUP_STATE_FILE = process.env.STARTUP_STATE_FILE || path.join(path.dirname(fileURLToPath(import.meta.url)), "ytm_startup_state.json");
const startupPrep = {
  active: false,
  running: false,
  pending: false,
  userInteracted: false,
  userChangedVol: false,
  savedVol: 100,
  savedMuted: false,
  timer: null,
};

function loadStartupState() {
  try {
    const raw = fs.readFileSync(STARTUP_STATE_FILE, "utf8");
    const j = JSON.parse(raw);
    return (j && typeof j === "object") ? j : {};
  } catch {
    return {};
  }
}

function writeStartupState(patch) {
  try {
    const cur = loadStartupState();
    const next = { ...cur, ...patch, updatedAt: Date.now() };
    fs.writeFileSync(STARTUP_STATE_FILE, JSON.stringify(next));
  } catch {}
}

function saveStartupLikedVids(vids) {
  if (!Array.isArray(vids) || !vids.length) return;
  writeStartupState({ likedVids: vids.slice(0, MAX_QUEUE_ITEMS) });
}

function detectPearInstanceKey() {
  if (process.env.PEAR_INSTANCE_KEY) return String(process.env.PEAR_INSTANCE_KEY);
  let pearPid = "";
  try {
    const out = spawnSync(path.join(SYSTEM32, "netstat.exe"), ["-ano", "-p", "tcp"], { encoding: "utf8", windowsHide: true, timeout: 4000 }).stdout || "";
    const re = new RegExp(`^\\s*TCP\\s+\\S+:${PEAR_PORT}\\s+0\\.0\\.0\\.0:0\\s+\\S+\\s+(\\d+)`, "im");
    const m = out.match(re);
    if (m) pearPid = m[1];
  } catch {}
  const bootMin = Math.round((Date.now() - os.uptime() * 1000) / 60000);
  return pearPid ? `${bootMin}:${pearPid}` : `${bootMin}:unknown`;
}

function pickRandomStartupVid(vids, curVid, recentVids) {
  if (!Array.isArray(vids) || !vids.length) return "";
  // Prefer indices that leave >=25 upcoming songs in LM even with Shuffle off
  const maxPool = vids.length > 35 ? vids.length - 25 : vids.length;
  const recent = new Set(Array.isArray(recentVids) ? recentVids : []);
  if (curVid) recent.add(curVid);
  let pool = [];
  for (let i = 0; i < maxPool; i++) {
    const v = vids[i];
    if (v && !recent.has(v)) pool.push(v);
  }
  if (!pool.length) {
    pool = vids.filter((v) => v && v !== curVid);
  }
  if (!pool.length) pool = vids.filter(Boolean);
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : "";
}

async function maybeStartupRandomLiked() {
  if (process.env.YTM_NO_STARTUP_RANDOM === "1") return;
  if (!state.pearAlive || startupPrep.running || startupPrep.userInteracted) return;
  const saved = loadStartupState();
  const instKey = detectPearInstanceKey();
  // Wait briefly for Pear's renderer to report initial queue-lite state
  let ql = null;
  for (let i = 0; i < 6 && state.pearAlive && !startupPrep.userInteracted; i++) {
    const r = await pearFetch("/api/v1/queue-lite", "GET", null, 6000);
    if (r.ok && r.data && Array.isArray(r.data.items) && r.data.items.length > 0) {
      ql = r.data;
      break;
    }
    await sleep(900);
  }
  if (!state.pearAlive || startupPrep.userInteracted || !ql) return;

  const isStuckSingle = !ql.playlistId && ql.items.length <= 1;
  const isFreshPear = !saved.pearInstanceKey || saved.pearInstanceKey !== instKey;
  if (!isFreshPear && !isStuckSingle) return;

  // Never interrupt if user already started playing (or seeked past 2s)
  const pausedAtStart = ql.videoPaused === true && (Number(ql.videoTime) || 0) < 2 && state.playState !== 0;
  if (!pausedAtStart) {
    writeStartupState({ pearInstanceKey: instKey });
    return;
  }

  // Obtain candidate Liked video IDs (instant from local disk cache on reboots; fresh fetch on first run)
  let vids = likedLastItems.length > 0
    ? likedLastItems.map((x) => x.vid)
    : (Array.isArray(saved.likedVids) && saved.likedVids.length > 0 ? saved.likedVids : []);
  if (!vids.length) {
    await syncLikedSongs(false);
    vids = likedLastItems.map((x) => x.vid);
  }
  if (!vids.length || !state.pearAlive || startupPrep.userInteracted) return;

  // Re-check live player state right before switching (in case user pressed Play while liked songs loaded)
  const ql2 = await pearFetch("/api/v1/queue-lite", "GET", null, 5000);
  if (!ql2.ok || !ql2.data || ql2.data.videoPaused !== true || (Number(ql2.data.videoTime) || 0) >= 2 || state.playState === 0 || startupPrep.userInteracted) {
    writeStartupState({ pearInstanceKey: instKey });
    return;
  }

  const prevVid = String(state.videoId || ql2.data.firstVid || "");
  const chosenVid = pickRandomStartupVid(vids, prevVid, saved.recentVids);
  if (!chosenVid) return;

  // Snapshot real volume/mute before silencing to 0 (window.__ytmAllowPlay unmutes video.muted, NOT video.volume=0!)
  const volRes = await pearFetch("/api/v1/volume", "GET", null, 3000);
  let savedVol = (volRes.ok && typeof volRes.data?.state === "number") ? volRes.data.state : (typeof state.volume === "number" ? state.volume : 100);
  let savedMuted = (volRes.ok && typeof volRes.data?.isMuted === "boolean") ? volRes.data.isMuted : Boolean(state.muted);
  if (typeof saved.pendingRestoreVol === "number" && savedVol === 0) {
    savedVol = saved.pendingRestoreVol;
    savedMuted = Boolean(saved.pendingRestoreMuted);
  }

  startupPrep.running = true;
  startupPrep.active = true;
  startupPrep.userChangedVol = false;
  startupPrep.savedVol = savedVol;
  startupPrep.savedMuted = savedMuted;
  writeStartupState({ pendingRestoreVol: savedVol, pendingRestoreMuted: savedMuted });
  logLine(`startup-random: loading random liked track ${chosenVid} (from ${vids.length} liked, prev=${prevVid || "none"}, key=${instKey})`);

  try {
    await pearFetch("/api/v1/volume", "POST", { volume: 0 }, 4000);
    await sleep(120);
    if (!state.pearAlive || startupPrep.userInteracted) return;

    qExpDoneKey = "";
    qViewOffset = 0;
    state.playlistId = "LM";
    const playRes = await pearFetch("/api/v1/play-liked", "POST", { videoId: chosenVid }, 10000);
    if (!playRes.ok) {
      logLine(`startup-random: /api/v1/play-liked failed (status=${playRes.status})`);
      return;
    }

    // Wait for YouTube Music to switch to chosenVid (and immediately pause as soon as it starts!)
    let switched = false;
    for (let i = 0; i < 45 && state.pearAlive && !startupPrep.userInteracted; i++) {
      await sleep(160);
      if (state.videoId === chosenVid) { switched = true; break; }
      if (i % 3 === 2) {
        const sr = await pearFetch("/api/v1/song", "GET", null, 3000);
        if (sr.ok && sr.data?.videoId === chosenVid) {
          applySongObj({ ...sr.data, isPaused: true }, 0);
          switched = true;
          break;
        }
      }
    }
    if (!state.pearAlive || startupPrep.userInteracted) return;

    // Repeatedly ensure paused at 0:00 until 2 consecutive checks confirm <video> is truly paused
    let quietChecks = 0;
    for (let i = 0; i < 14 && state.pearAlive && !startupPrep.userInteracted; i++) {
      const chk = i === 0 ? null : await pearFetch("/api/v1/queue-lite", "GET", null, 4000);
      const pausedNow = chk?.ok && chk.data?.videoPaused === true;
      const timeNow = Number(chk?.data?.videoTime) || 0;
      if (i === 0 || !pausedNow || timeNow >= 0.8) {
        if (timeNow >= 0.8) await pearFetch("/api/v1/seek-to", "POST", { seconds: 0 }, 3000);
        await pearFetch("/api/v1/pause", "POST", null, 3000);
        quietChecks = 0;
      } else {
        quietChecks++;
        if (quietChecks >= 2) break;
      }
      await sleep(300);
    }

    const recentNext = [chosenVid, ...(Array.isArray(saved.recentVids) ? saved.recentVids.filter((v) => v !== chosenVid) : [])].slice(0, 25);
    writeStartupState({ pearInstanceKey: instKey, recentVids: recentNext, pendingRestoreVol: null, pendingRestoreMuted: null });
    logLine(`startup-random: ready paused at 0:00 (${chosenVid} "${state.title}", switched=${switched})`);
  } finally {
    if (state.pearAlive && !startupPrep.userChangedVol) {
      await pearFetch("/api/v1/volume", "POST", { volume: savedVol }, 4000).catch(() => {});
      if (savedMuted && savedVol > 0) {
        await pearFetch("/api/v1/toggle-mute", "POST", null, 3000).catch(() => {});
      }
      state.volume = savedVol;
      state.muted = savedMuted;
    }
    writeStartupState({ pendingRestoreVol: null, pendingRestoreMuted: null });
    startupPrep.active = false;
    startupPrep.running = false;
    if (state.pearAlive && !startupPrep.userInteracted) {
      state.playState = 1;
      setPosAnchor(0);
      pushWnpState();
      setTimeout(() => { if (state.pearAlive) { syncSong(); syncQueue(true); } }, 300);
      setTimeout(() => { if (state.pearAlive) syncQueue(true); }, 1400);
    }
  }
}

// --- 7b. Shuffle ---
// Normally YouTube Music does it: the patched app (app.asar) reorders the songs after the playing one in a single
// step, keeps YouTube Music's own shuffle flag, mixes in songs loaded later and restores playlist order when
// switched off (POST /api/v1/shuffle toggles it, GET /api/v1/shuffle reads it, SHUFFLE_CHANGED reports it).
// Fallback for an unpatched app: the bridge moves songs itself with PATCH /api/v1/queue/{from} {toIndex}, in
// small batches, waiting for the hidden window to catch up (each move costs it ~0.4 s; ~160 moves at once froze
// it). The playing song and the songs before it are never moved.
const SHUFFLE_WINDOW = 15;
const SHUFFLE_REFILL = 10;
const MOVE_BATCH = 6;
const shuffleState = {
  mode: "unknown",         // "native" (patched YouTube Music) or "moves" (fallback)
  busy: false,
  queued: null,            // latest job requested while another one was running
  applied: false,          // the upcoming songs are currently in shuffled order
  shuffledIds: new Set(),  // upcoming songs already placed at random
  origRank: new Map(),     // videoId -> position in playlist order
  maxRank: 0,
  refreshTimer: null,
  newPlaylistUntil: 0,
};

function qRenderer(x) {
  return x?.playlistPanelVideoRenderer || x?.playlistPanelVideoWrapperRenderer?.primaryRenderer?.playlistPanelVideoRenderer;
}

// Reads the queue as a list of video ids. With retries it waits for YouTube Music to load the queue.
async function readQueueIds(retries = 0, delayMs = 650) {
  for (let attempt = 0; ; attempt++) {
    const lite = await pearFetch("/api/v1/queue-lite", "GET", null, 8000);
    if (lite.ok && lite.data && Array.isArray(lite.data.items)) {
      const items = lite.data.items;
      if (items.length >= 2) {
        const ids = items.map((x, i) => x.v || `#${i}`);
        const sel = Math.max(0, items.findIndex((x) => Boolean(x.s)));
        return { ids, sel };
      }
    } else if (lite.status === 404) {
      const res = await pearFetch("/api/v1/queue", "GET", null, 8000);
      const items = res.ok && res.data && Array.isArray(res.data.items) ? res.data.items : [];
      if (items.length >= 2) {
        const ids = items.map((x, i) => qRenderer(x)?.videoId || `#${i}`);
        const sel = Math.max(0, items.findIndex((x) => Boolean(qRenderer(x)?.selected)));
        return { ids, sel };
      }
    }
    if (attempt >= retries) return null;
    await sleep(delayMs);
  }
}

// Sends moves in small batches; between batches it waits until YouTube Music answers with the queue
// (it answers only once the earlier moves are done) and checks that the queue looks as expected.
function makeMover(ids, extra = null) {
  let moves = 0;
  let sinceCheck = 0;
  const mv = async (from, to) => {
    if (from === to) return true;
    if (sinceCheck >= MOVE_BATCH) {
      const t0 = Date.now();
      const q = await readQueueIds(6, 800); // the window answers once it has applied the earlier moves
      sinceCheck = 0;
      const waited = Date.now() - t0;
      if (!q || q.ids.join("\n") !== ids.join("\n")) {
        logLine(`queue ${q ? "changed meanwhile" : "did not answer"} after ${moves} moves (${waited} ms), stopping`);
        return false;
      }
      if (waited > 1200) await sleep(Math.min(3000, waited));
    }
    const r = await pearFetch(`/api/v1/queue/${from}`, "PATCH", { toIndex: to });
    if (!r.ok) {
      logLine(`move ${from}->${to} failed (status ${r.status})`);
      return false;
    }
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    if (extra) {
      const [e] = extra.splice(from, 1);
      extra.splice(to, 0, e);
    }
    moves++;
    sinceCheck++;
    return true;
  };
  mv.count = () => moves;
  return mv;
}

function snapshotOrder(ids) {
  shuffleState.origRank = new Map();
  ids.forEach((id, i) => { if (!shuffleState.origRank.has(id)) shuffleState.origRank.set(id, i); });
  shuffleState.maxRank = ids.length;
}

// Songs YouTube Music appended later keep their playlist order for a later "shuffle off".
function noteNewSongs(ids) {
  for (const id of ids) {
    if (!shuffleState.origRank.has(id)) shuffleState.origRank.set(id, shuffleState.maxRank++);
  }
}

// Draws the next songs at random from all upcoming songs (lazy Fisher-Yates over the upcoming part).
async function shuffleAhead(q, fromScratch) {
  const ids = q.ids.slice();
  const mv = makeMover(ids);
  const start = q.sel + 1;
  if (fromScratch) shuffleState.shuffledIds.clear();
  let k = start;
  if (!fromScratch) while (k < ids.length && shuffleState.shuffledIds.has(ids[k])) k++;
  const already = k - start;
  if (!fromScratch && already >= SHUFFLE_REFILL) return true;
  const end = Math.min(ids.length, start + SHUFFLE_WINDOW);
  let ok = true;
  for (; k < end; k++) {
    const j = k + Math.floor(Math.random() * (ids.length - k));
    if (!(await mv(j, k))) { ok = false; break; }
    shuffleState.shuffledIds.add(ids[k]);
  }
  logLine(`shuffle: ${fromScratch ? "new order" : "topped up"} for ${k - start} of ${ids.length - start} upcoming songs, ${mv.count()} moves${ok ? "" : " (stopped early)"}`);
  return ok;
}

// Upcoming songs back to playlist order (songs before the playing one stay where they are).
async function restoreOrder() {
  const q = await readQueueIds(0);
  if (!q || !shuffleState.origRank.size) return;
  const ids = q.ids.slice();
  const keys = ids.map((id, i) => (shuffleState.origRank.has(id) ? shuffleState.origRank.get(id) : 1e6 + i));
  const mv = makeMover(ids, keys);
  for (let k = q.sel + 1; k < keys.length; k++) {
    let best = k;
    for (let j = k + 1; j < keys.length; j++) if (keys[j] < keys[best]) best = j;
    if (best !== k && !(await mv(best, k))) break;
  }
  logLine(`shuffle off: playlist order restored, ${mv.count()} moves`);
}

// Starts the song after the current one (the first shuffled song).
async function playNextInQueue() {
  const q = await readQueueIds(10); // waits a little if YouTube Music is still loading the queue
  if (!q || q.sel + 1 >= q.ids.length) return;
  state.activeAt = Date.now();
  const nextVid = q.ids[q.sel + 1];
  const r = (nextVid && !nextVid.startsWith("#"))
    ? await pearFetch("/api/v1/play-queue-vid", "POST", { videoId: nextVid }, 8000)
    : { ok: false, status: 404 };
  if (!r.ok && r.status === 404) {
    await pearFetch("/api/v1/queue", "PATCH", { index: q.sel + 1 });
  }
  logLine("shuffle play: started the first shuffled song");
  setTimeout(() => { syncSong(); syncQueue(); }, 450);
}

// YouTube Music's own shuffle (needs the patched app.asar). Returns null when the app cannot tell.
async function getNativeShuffle() {
  const r = await pearFetch("/api/v1/shuffle");
  return r.ok && r.data && typeof r.data.state === "boolean" ? r.data.state : null;
}

// Switches YouTube Music's shuffle on/off; false when the app did not react (unpatched app).
async function setNativeShuffle(want) {
  const before = await getNativeShuffle();
  if (before === want) return before === true || shuffleState.mode === "native";
  await pearFetch("/api/v1/shuffle", "POST");
  for (let i = 0; i < 8; i++) {
    await sleep(250);
    if ((await getNativeShuffle()) === want) return true;
  }
  return false;
}

// Pear reports "playing" right after start-up although the song waits at 0:00, so the clock decides:
// it is playing when the position moved in the last few seconds (Pear sends the time every ~4 s).
async function isReallyPlaying() {
  if (state.playState !== 0) return false;
  if (Date.now() - state.lastAdvanceMs < 6000) return true;
  const a = await pearFetch("/api/v1/song");
  if (!a.ok || !a.data || a.data.isPaused) return false;
  for (let i = 0; i < 5; i++) {
    await sleep(1000);
    if (Date.now() - state.lastAdvanceMs < 6000) return true;
    const b = await pearFetch("/api/v1/song");
    if (!b.ok || !b.data || b.data.isPaused) return false;
    if (Number(b.data.elapsedSeconds) !== Number(a.data.elapsedSeconds) || b.data.videoId !== a.data.videoId) return true;
  }
  return false;
}

function runShuffleJob(job) {
  if (shuffleState.busy) {
    shuffleState.queued = job;
    return;
  }
  shuffleState.busy = true;
  (async () => {
    try {
      if (state.pearAlive) await job();
    } catch (e) {
      logLine(`shuffle error: ${e?.stack || e}`);
    } finally {
      shuffleState.busy = false;
      const next = shuffleState.queued;
      shuffleState.queued = null;
      if (next) runShuffleJob(next);
    }
  })();
}

async function shuffleOnJob(startIfIdle) {
  if (!state.shuffle) return shuffleOffJob();
  if (shuffleState.mode !== "moves" && (await setNativeShuffle(true))) {
    shuffleState.mode = "native";
    logLine("shuffle on: YouTube Music shuffled the queue");
    if (startIfIdle && !(await isReallyPlaying())) await playNextInQueue();
    setTimeout(syncQueue, 700);
    return;
  }
  shuffleState.mode = "moves";
  const q = await readQueueIds(12);
  if (!q) {
    logLine("shuffle on: the queue is empty, nothing to shuffle yet");
    return;
  }
  if (!shuffleState.applied) snapshotOrder(q.ids);
  else noteNewSongs(q.ids);
  shuffleState.applied = true;
  await shuffleAhead(q, true);
  if (startIfIdle && !(await isReallyPlaying())) await playNextInQueue();
  syncQueue();
}

async function shuffleOffJob() {
  if (state.shuffle) return;
  if (shuffleState.mode === "moves") {
    if (shuffleState.applied) await restoreOrder();
  } else if (await setNativeShuffle(false)) {
    logLine("shuffle off: YouTube Music restored the playlist order");
  }
  shuffleState.applied = false;
  shuffleState.shuffledIds.clear();
  setTimeout(syncQueue, 700);
}

// After a track change: keep enough random songs ahead (this also mixes in songs YouTube Music loaded later).
async function shuffleRefreshJob(freshPlaylist) {
  if (!state.shuffle) return;
  const q = await readQueueIds(0);
  if (!q) return;
  if (freshPlaylist) {
    snapshotOrder(q.ids);
    shuffleState.applied = true;
    await shuffleAhead(q, true);
  } else {
    noteNewSongs(q.ids);
    shuffleState.applied = true;
    await shuffleAhead(q, false);
  }
  syncQueue();
}

// A playlist was started from the queue window while Shuffle is on: shuffle it and start on a random song.
async function newPlaylistShuffleJob(prevVideoId) {
  let q = null;
  for (let i = 0; i < 16; i++) {
    await sleep(i === 0 ? 900 : 600);
    q = await readQueueIds(0);
    if (q && q.ids[q.sel] && q.ids[q.sel] !== prevVideoId) break;
  }
  if (!q || !state.shuffle) return;
  if (shuffleState.mode !== "moves" && (await setNativeShuffle(true))) {
    shuffleState.mode = "native";
    await sleep(1200); // YouTube Music mixes the new queue on its own
  } else {
    shuffleState.mode = "moves";
    snapshotOrder(q.ids);
    shuffleState.applied = true;
    await shuffleAhead(q, true);
  }
  await playNextInQueue();
  syncQueue();
}

function scheduleShuffleRefresh(delayMs, freshPlaylist) {
  if (shuffleState.mode !== "moves") return; // the patched YouTube Music mixes new songs in by itself
  if (shuffleState.refreshTimer) clearTimeout(shuffleState.refreshTimer);
  shuffleState.refreshTimer = setTimeout(() => {
    shuffleState.refreshTimer = null;
    runShuffleJob(() => shuffleRefreshJob(freshPlaylist));
  }, delayMs);
}

function setShuffle(on, startIfIdle) {
  const want = Boolean(on);
  const changed = want !== state.shuffle;
  state.shuffle = want;
  pushWnpState();
  if (!changed && !want) return;
  logLine(`shuffle ${want ? "on" : "off"} (player ${state.playState === 0 ? "playing" : "not playing"})`);
  runShuffleJob(() => (state.shuffle ? shuffleOnJob(startIfIdle) : shuffleOffJob()));
}

function resetShuffleBookkeeping() {
  shuffleState.mode = "unknown";
  shuffleState.applied = false;
  shuffleState.shuffledIds.clear();
  shuffleState.origRank.clear();
  shuffleState.maxRank = 0;
  shuffleState.newPlaylistUntil = 0;
  if (shuffleState.refreshTimer) { clearTimeout(shuffleState.refreshTimer); shuffleState.refreshTimer = null; }
}

function onPearUp() {
  if (state.pearAlive) return;
  state.pearAlive = true;
  qExpDoneKey = "";
  qExpActiveKey = "";
  qExpRunning = false;
  qUnfinished = false;
  clearExpandWaiters();
  if (qExpDelayTimer) { clearTimeout(qExpDelayTimer); qExpDelayTimer = null; }
  resetShuffleBookkeeping();
  logLine("connected to YouTube Music (Pear Desktop)");
  state.createdAt = Date.now();
  state.pearUpMs = Date.now();
  state.activeAt = Date.now();
  connectWnp();
  connectQueue();
  syncSong();
  syncVolume();
  syncLikeState();
  syncQueue();
  setTimeout(syncPlaylists, 600);
  setTimeout(() => { if (state.pearAlive && likedLastItems.length === 0) syncLikedSongs(false); }, 4500);
  if (startupPrep.timer) clearTimeout(startupPrep.timer);
  startupPrep.userInteracted = false;
  startupPrep.pending = true;
  startupPrep.timer = setTimeout(() => {
    startupPrep.timer = null;
    maybeStartupRandomLiked()
      .catch((err) => logLine(`startup-random error: ${err?.message || err}`))
      .finally(() => {
        if (!startupPrep.pending) return;
        startupPrep.pending = false;
        if (state.pearAlive) syncQueue();
      });
  }, 1500);
  getNativeShuffle().then((on) => {
    if (on === true) {
      shuffleState.mode = "native";
      state.shuffle = true;
      pushWnpState();
    }
  });
  if (!likePollTimer) {
    likePollTimer = setInterval(() => {
      // Not while the queue expands: a track change during it still refreshes the like state between expand steps
      if (state.pearAlive && state.title && !qExpRunning) syncLikeState();
    }, 15000);
  }
  if (!posTickTimer) {
    posTickTimer = setInterval(() => {
      if (!state.pearAlive || state.playState !== 0 || !state.title || state.duration <= 0) return;
      // Autoplay-guard stall detector (startup window only — never falsely pause while buffering a newly skipped track!)
      if (Date.now() - state.pearUpMs < 25000 && state.posAnchorVal === 0 && state.lastAdvanceMs < state.playStartMs && (Date.now() - state.playStartMs) >= 4000) {
        state.playState = 1;
        setPosAnchor(0);
        pushWnpState();
        logLine("autoplay-guard: stalled at 0:00 for 4s -> corrected state to paused");
        return;
      }
      const cur = Math.round(getEffectivePos());
      if (cur !== state.lastPushedSec) pushWnpState();
    }, 500);
  }
  if (!plPollTimer) {
    plPollTimer = setInterval(() => {
      if (state.pearAlive) syncPlaylists(true);
    }, 300000);
  }
  if (!watchdogTimer) {
    watchdogTimer = setInterval(() => {
      if (!state.pearAlive) return;
      if (!wnpWs || wnpWs.closed) { wnpWs = null; connectWnp(); }
      if (!qWs || qWs.closed) { qWs = null; connectQueue(); }
      // An expand step that ran out of time keeps running in YouTube Music, and so does one from before a bridge restart.
      // Look again until the queue is complete: otherwise it stayed short until the next song.
      if (state.title && !qChecking && (qLastItems.length === 0 || (qUnfinished && !qExpRunning && Date.now() >= qExpFail.until))) {
        qChecking = true;
        syncQueue().finally(() => { qChecking = false; });
      }
      if (plLastItems.length === 0 && !plInFlight) syncPlaylists(true);
      if (likedLastItems.length === 0 && !likedInFlight && !startupPrep.active && Date.now() - state.pearUpMs > 15000 && Date.now() - likedLastTryMs > 30000) syncLikedSongs(false);
    }, WATCHDOG_MS);
  }
}

function onPearDown() {
  if (!state.pearAlive) return;
  state.pearAlive = false;
  qExpDoneKey = "";
  qExpActiveKey = "";
  qExpRunning = false;
  qUnfinished = false;
  clearExpandWaiters();
  likedInFlight = false;
  likedViewOffset = -1;
  if (qExpDelayTimer) { clearTimeout(qExpDelayTimer); qExpDelayTimer = null; }
  if (likedRefreshTimer) { clearTimeout(likedRefreshTimer); likedRefreshTimer = null; }
  if (startupPrep.timer) { clearTimeout(startupPrep.timer); startupPrep.timer = null; }
  startupPrep.active = false;
  startupPrep.running = false;
  startupPrep.pending = false;
  state.title = "";
  state.videoId = "";
  state.playState = 2;
  if (likePollTimer) { clearInterval(likePollTimer); likePollTimer = null; }
  if (posTickTimer) { clearInterval(posTickTimer); posTickTimer = null; }
  if (plPollTimer) { clearInterval(plPollTimer); plPollTimer = null; }
  if (watchdogTimer) { clearInterval(watchdogTimer); watchdogTimer = null; }
  if (kodi.alive) {
    if (wnpWs && wnpWs.open && state.addedToWnp) wnpWs.sendText(`2 ${PLAYER_ID}`);
    state.addedToWnp = false;
    state.lastUploadedCover = "";
  } else {
    disconnectWnp();
  }
  disconnectQueue();
}

function connectPearWs() {
  if (pearWs) return;
  const token = pearToken();
  const ws = new RawWS(PEAR_HOST, PEAR_PORT, token ? `/api/v1/ws?token=${token}` : "/api/v1/ws");
  pearWs = ws;
  let accepted = false;
  ws.onmessage = (raw) => {
    if (typeof raw !== "string") return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    // The app greets with what is playing. A connection without a valid token it opens as well, but only to close it again.
    if (!accepted) {
      accepted = true;
      onPearUp();
    }
    switch (m?.type) {
      case "PLAYER_INFO": {
        if (typeof m.volume === "number") state.volume = m.volume;
        if (typeof m.muted === "boolean") state.muted = m.muted;
        if (typeof m.isPlaying === "boolean") state.playState = m.isPlaying ? 0 : (m.song ? 1 : 2);
        if (m.repeat) state.repeat = m.repeat === "ONE" ? 4 : m.repeat === "ALL" ? 2 : 1;
        const dur = Number(m.song?.songDuration || 0);
        const validPos = (typeof m.position === "number" && m.position >= 0 && (dur <= 0 || m.position <= dur)) ? m.position : 0;
        if (m.song) applySongObj({ ...m.song, isPaused: !m.isPlaying }, validPos);
        break;
      }
      case "VIDEO_CHANGED":
        if (m.song) applySongObj(m.song, 0);
        break;
      case "PLAYER_STATE_CHANGED": {
        if (startupPrep.active && !startupPrep.userInteracted) {
          if (m.isPlaying === true) pearFetch("/api/v1/pause", "POST").catch(() => {});
          state.playState = 1;
          setPosAnchor(0);
          pushWnpState();
          break;
        }
        const curPos = getEffectivePos();
        const validPos = (typeof m.position === "number" && m.position > 0 && (state.duration <= 0 || m.position <= state.duration))
          ? m.position : curPos;
        if (typeof m.isPlaying === "boolean") {
          if (m.isPlaying && Date.now() - state.lastAutoPauseMs < 1200) break;
          const wasPlaying = state.playState === 0;
          state.playState = m.isPlaying ? 0 : (state.title ? 1 : 2);
          if (m.isPlaying && !wasPlaying) {
            state.activeAt = Date.now();
            state.playStartMs = Date.now();
          }
          if (Date.now() - state.lastSeekMs >= 1500) setPosAnchor(validPos);
          else setPosAnchor(curPos);
          pushWnpState();
        }
        break;
      }
      case "POSITION_CHANGED": {
        if (startupPrep.active && !startupPrep.userInteracted) break;
        // Strictly reject Pear Desktop cumulative MSE video.currentTime spikes (> songDuration) or stale pre-track-change echoes
        const p = Number(m.position);
        const now = Date.now();
        if (Number.isFinite(p) && p !== state.lastReportedPos) {
          if (p > 0) state.lastAdvanceMs = now;
          state.lastReportedPos = p;
        }
        if (Number.isFinite(p) && p >= 0 && (state.duration <= 0 || p <= state.duration + 1)) {
          const staleAfterTrack = (now - state.lastTrackChangeMs < 1200) && (state.lastSeekMs < state.lastTrackChangeMs) && p > 5;
          if (!staleAfterTrack && now - state.lastSeekMs >= 1500) {
            setPosAnchor(p);
            pushWnpState();
          }
        }
        break;
      }
      case "VOLUME_CHANGED":
        if (startupPrep.active && !startupPrep.userChangedVol) break;
        if (typeof m.volume === "number") state.volume = m.volume;
        if (typeof m.muted === "boolean") state.muted = m.muted;
        pushWnpState();
        break;
      case "REPEAT_CHANGED":
        state.repeat = m.repeat === "ONE" ? 4 : m.repeat === "ALL" ? 2 : 1;
        pushWnpState();
        break;
      case "SHUFFLE_CHANGED":
        if (typeof m.shuffle === "boolean") {
          shuffleState.mode = "native";
          if (state.shuffle !== m.shuffle) {
            state.shuffle = m.shuffle;
            pushWnpState();
          }
        }
        break;
    }
  };
  ws.onclose = () => {
    if (pearWs === ws) {
      pearWs = null;
      if (ws.closeCode === 1008) logSometimes("pear", "YouTube Music refused this bridge - close it and run ReapplyPearPatches.cmd");
      onPearDown();
      setTimeout(connectPearWs, 2000);
    }
  };
}


// --- 8. Local control endpoint (127.0.0.1 only): /status for diagnostics, /kodi/pip for the widget's PiP button ---
// The popup of our browser extension asks which widget version runs here. Nobody else gets an answer,
// so neither websites nor other extensions can use it to tell that the widget is installed.
lockSrv.on("upgrade", (req, socket) => {
  socket.on("error", () => {});
  socket.setTimeout(5000, () => socket.destroy());
  try {
    const key = String(req.headers["sec-websocket-key"] || "");
    if (req.url !== "/ext" || !key || !isLocalHost(req, LOCK_PORT) || !isOurExtension(req.headers.origin)) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${wsAccept(key)}\r\n\r\n`
    );
    const body = Buffer.from(JSON.stringify({ app: "YTMusicTaskbar", version: APP_VERSION, youtubeMusic: Boolean(state.pearAlive) }), "utf8");
    const head = body.length < 126
      ? Buffer.from([0x81, body.length])
      : Buffer.from([0x81, 126, (body.length >> 8) & 0xff, body.length & 0xff]);
    socket.write(Buffer.concat([head, body]));
    socket.end(Buffer.from([0x88, 0x00]));
  } catch {
    try { socket.destroy(); } catch {}
  }
});

// Every request has to be signed by a program that can read this user's secret (ytm_auth.mjs); browsers are refused before that.
const CTL_READS = new Set(["/status", "/kodi/rpc"]); // the others do something, so they are POST

async function handleCtlRequest(req, res) {
  const send = (code, body, type = "text/plain; charset=utf-8") => {
    res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
    res.end(body);
  };
  req.resume();
  if (!isLocalHost(req, LOCK_PORT) || isFromBrowser(req) || !checkRequest("ctl", req.method, req.url, req.headers["x-ytm-auth"])) {
    send(403, "forbidden");
    return;
  }
  const url = new URL(req.url, "http://127.0.0.1");
  if (req.method !== (CTL_READS.has(url.pathname) ? "GET" : "POST")) {
    send(405, "method not allowed");
    return;
  }
  if (url.pathname === "/status") {
    send(200, JSON.stringify(bridgeStatus(), null, 2), "application/json; charset=utf-8");
    return;
  }
  if (url.pathname === "/cmd") {
    // From the widget while YouTube Music is closed (the queue channel is down then): sleep timer, refresh after a source switch.
    // From YTMHotkeys.exe: Page Up and Page Down in games that run as administrator. From Setup: the window to sign in.
    const c = url.searchParams.get("c") || "";
    let known = c === "NEXT" || c === "PREV" || c === "SHOWWIN";
    if (known) handleDirectCmd(c).catch(() => {});
    else known = /^(SLEEP (\d{1,3}|END|OFF)|WNPPOKE)$/i.test(c) && extras?.onDirectCmd(c);
    send(known ? 200 : 400, known ? "OK" : "unknown command");
    return;
  }
  if (url.pathname === "/queue/save") {
    const title = String(url.searchParams.get("title") || "").trim();
    const fromCur = url.searchParams.get("fromCur") === "1";
    if (!title) {
      send(400, "missing title");
      return;
    }
    send(200, "OK");
    extras?.saveQueuePlaylist?.(title, fromCur);
    return;
  }
  if (url.pathname === "/kodi/rpc") {
    // Read-only Kodi queries for diagnostics
    const method = url.searchParams.get("method") || "";
    if (!KODI_RPC_READONLY.has(method)) {
      send(400, "method not allowed");
      return;
    }
    let params;
    try { params = JSON.parse(url.searchParams.get("params") || "{}"); } catch { send(400, "bad params"); return; }
    try {
      const r = await kodiCall(method, params, 25000);
      send(200, JSON.stringify(r), "application/json; charset=utf-8");
    } catch (err) {
      send(502, JSON.stringify({ error: err?.kodi || String(err?.message || err) }), "application/json; charset=utf-8");
    }
    return;
  }
  if (url.pathname === "/wnp/preview") {
    send(wnpPreview(url.searchParams) ? 200 : 409, wnpWs && wnpReady ? "OK" : "WebNowPlaying not connected");
    return;
  }
  if (url.pathname === "/kodi/related/opened" || url.pathname === "/kodi/related/open" ||
      url.pathname === "/kodi/related/tab" || url.pathname === "/kodi/related/scroll") {
    if (url.pathname === "/kodi/related/opened") {
      kodiRel.popupOpenedAt = Date.now();
      if (kodiRel.status === "error" && Date.now() - kodiRel.errorAt > 20000) {
        kodiRel.key = "";
        kodiRelOnItem();
      }
      if (kodi.alive && kodi.playerid >= 0 && kodi.type === "video") {
        kodiRefreshStreams().catch(() => {});
      } else {
        kodiHistoryRefreshFromDb().catch(() => {});
      }
      send(200, "OK");
      return;
    }
    if (url.pathname === "/kodi/related/tab") {
      const t = url.searchParams.get("t") || "ep";
      kodiRelSetTab(t);
      send(200, "OK");
      return;
    }
    if (url.pathname === "/kodi/related/scroll") {
      const d = parseInt(url.searchParams.get("d") || "0", 10) || 0;
      kodiRelScroll(d);
      send(200, "OK");
      return;
    }
    const which = url.searchParams.get("i") || "";
    const rowIdx = parseInt(which, 10);
    const activeItem = which === "all" || Number.isNaN(rowIdx) ? null : kodiRelActiveList()[kodiRel.offset + rowIdx];
    const debKey = `KODIOPEN:${kodiRel.tab}:${kodiRel.offset}:${which}:${activeItem?.open || kodiRel.browseTitle || ""}`;
    if (cmdDebounced(debKey, 900)) {
      send(200, "debounced");
      return;
    }
    send(200, "OK");
    kodiRelOpen(which).catch((err) => logLine(`Kodi open failed: ${err?.message || err}`));
    return;
  }
  if (url.pathname === "/kodi/next") {
    if (cmdDebounced("KODINEXT", 1500)) {
      send(200, "debounced");
      return;
    }
    if (!kodi.alive || kodi.playerid < 0) {
      send(409, "not playing");
      return;
    }
    if (kodiRel.isSeries && kodiRel.epItems[0]?.open) {
      send(200, "OK");
      kodiRelLaunchItem(kodiRel.epItems[0], { forcePipKeep: true }).catch((err) =>
        logLine(`Kodi PiP next episode failed: ${err?.message || err}`)
      );
      return;
    }
    send(200, "fallback");
    return;
  }
  if (url.pathname === "/kodi/audio/cycle" || url.pathname === "/kodi/subs/cycle") {
    const isAudio = url.pathname === "/kodi/audio/cycle";
    if (cmdDebounced(isAudio ? "KODIAUDIO" : "KODISUBS", 300)) {
      send(200, JSON.stringify({ ok: true, debounced: true }), "application/json; charset=utf-8");
      return;
    }
    try {
      const r = isAudio ? await kodiCycleAudio() : await kodiCycleSubs();
      send(200, JSON.stringify(r), "application/json; charset=utf-8");
    } catch (err) {
      send(502, JSON.stringify({ ok: false, error: String(err?.message || err) }), "application/json; charset=utf-8");
    }
    return;
  }
  if (url.pathname === "/kodi/search/prompt") {
    if (!cmdDebounced("KODISEARCHPROMPT", 700)) {
      kodiLaunchSearchPrompt();
    }
    send(200, "OK");
    return;
  }
  if (url.pathname === "/kodi/search") {
    const q = String(url.searchParams.get("q") || "").trim();
    if (!q) {
      send(400, "missing query");
      return;
    }
    const sync = url.searchParams.get("sync") === "1";
    if (sync) {
      await kodiDoSearch(q).catch((err) => logLine(`Kodi search failed: ${err?.message || err}`));
      send(200, JSON.stringify({ ok: true, count: kodiRel.searchItems.length }), "application/json; charset=utf-8");
    } else {
      send(200, "OK");
      kodiDoSearch(q).catch((err) => logLine(`Kodi search failed: ${err?.message || err}`));
    }
    return;
  }
  if (url.pathname === "/kodi/pip") {
    if (cmdDebounced("KODIPIP", 1200)) {
      send(200, "debounced");
      return;
    }
    try {
      send(200, await kodiTogglePip());
    } catch (err) {
      send(502, String(err?.message || err));
    }
    return;
  }
  send(404, "not found");
}

function bridgeStatus() {
  return {
    pid: process.pid,
    version: readAppVersion(),
    pear: { alive: state.pearAlive, title: state.title, artist: state.artist, state: state.playState, inWidget: state.addedToWnp, activeAt: state.activeAt },
    pearHealth: {
      stale: anyPearStale(),
      staleEndpoints: { ...pearHealth.stale },
      consecutiveFailures: pearHealth.consecutiveFailures,
      totalFailures: pearHealth.totalFailures,
      lastOkAt: pearHealth.lastOkAt,
      lastErrorAt: pearHealth.lastErrorAt,
      lastError: pearHealth.lastError,
      lastErrorPath: pearHealth.lastErrorPath,
    },
    kodi: {
      alive: kodi.alive,
      version: kodi.version,
      playerid: kodi.playerid,
      type: kodi.type,
      itemType: kodi.itemType,
      title: kodi.title,
      artist: kodi.artist,
      album: kodi.album,
      state: kodi.state,
      position: Math.round(kodiEffPos()),
      duration: Math.round(kodi.duration),
      volume: kodi.volume,
      muted: kodi.muted,
      cover: kodiCoverKey === "placeholder" ? "placeholder" : (kodiCoverKey ? "found" : ""),
      inWidget: kodi.addedToWnp,
      activeAt: kodi.activeAt,
      audio: kodiStreamDisplay().audioLbl,
      subtitles: kodiStreamDisplay().subLbl,
      hasNext: Boolean(kodiRel.isSeries && kodiRel.epItems.length > 0),
      historyCount: kodiHistory.length,
    },
    queue: { items: qLastItems.length, expanding: qExpRunning, waiting: { ...qExpWait }, expandAfterLoad: qExpAfterLoad },
    lastWakeAt: lastWakeMs,
    quietSec: lastPlayingMs ? Math.round((Date.now() - lastPlayingMs) / 1000) : null,
    widget: { connected: Boolean(wnpWs && wnpWs.open && wnpReady) },
    extras: extras ? extras.status() : "not loaded",
  };
}

const KODI_RPC_READONLY = new Set([
  "JSONRPC.Version", "JSONRPC.Introspect", "Application.GetProperties", "Player.GetActivePlayers", "Player.GetItem", "Player.GetProperties",
  "Playlist.GetPlaylists", "Playlist.GetItems", "VideoLibrary.GetMovies", "VideoLibrary.GetMovieDetails", "VideoLibrary.GetTVShows",
  "VideoLibrary.GetTVShowDetails", "VideoLibrary.GetSeasons", "VideoLibrary.GetEpisodes", "VideoLibrary.GetEpisodeDetails",
  "Addons.GetAddons", "Addons.GetAddonDetails", "XBMC.GetInfoLabels", "XBMC.GetInfoBooleans", "GUI.GetProperties",
]);

// --- 11. Widget skin changed on disk: refresh it in Rainmeter so updates apply without clicking ---
// The skin is in the Documents folder, and that is often not in the user's own folder: OneDrive moves it.
function findSkinDir() {
  const usual = path.join(process.env.USERPROFILE || "", "Documents", "Rainmeter", "Skins");
  const places = [
    () => { // where Rainmeter itself looks
      const buf = fs.readFileSync(path.join(process.env.APPDATA || "", "Rainmeter", "Rainmeter.ini"));
      const text = buf[0] === 0xff && buf[1] === 0xfe ? buf.toString("utf16le", 2) : buf.toString("utf8");
      return text.match(/^\s*SkinPath\s*=\s*(.+?)\s*$/im)[1].replace(/%(\w+)%/g, (all, name) => process.env[name] ?? all);
    },
    () => usual,
    () => { // Rainmeter has never run, so it has no settings yet: ask Windows
      const cmd = "[Console]::OutputEncoding = [Text.Encoding]::UTF8; [Environment]::GetFolderPath('MyDocuments')";
      const r = spawnSync(POWERSHELL, ["-NoProfile", "-Command", cmd], { windowsHide: true, timeout: 15000, encoding: "utf8" });
      return path.join(r.stdout.trim(), "Rainmeter", "Skins");
    },
  ];
  for (const place of places) {
    try {
      const dir = path.join(place(), "YTMusicTaskbar");
      if (fs.existsSync(path.join(dir, "YTMusicTaskbar.ini"))) return dir;
    } catch {}
  }
  return path.join(usual, "YTMusicTaskbar");
}
const SKIN_DIR = process.env.YTM_SKIN_DIR || findSkinDir();
const RAINMETER_EXE = process.env.RAINMETER_EXE || path.join(process.env.ProgramFiles || "C:\\Program Files", "Rainmeter", "Rainmeter.exe");
const SKIN_WATCH_FILES = ["YTMusicTaskbar.ini", path.join("@Resources", "Settings.inc")];
let skinRefreshTimer = null;
// Rainmeter only learns about new skin files (e.g. a new popup window) after a full "Refresh all".
function skinIniList() {
  const out = [];
  const walk = (dir, rel, depth) => {
    let ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.isFile() && /\.ini$/i.test(e.name)) out.push(rel ? `${rel}\\${e.name}` : e.name);
      else if (e.isDirectory() && !e.name.startsWith("@") && depth < 3) walk(path.join(dir, e.name), rel ? `${rel}\\${e.name}` : e.name, depth + 1);
    }
  };
  walk(SKIN_DIR, "", 0);
  return out.sort();
}
function refreshWidgetSkin(reason) {
  if (skinRefreshTimer) clearTimeout(skinRefreshTimer);
  skinRefreshTimer = setTimeout(() => {
    skinRefreshTimer = null;
    const listFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "ytm_skin_files.json");
    const list = JSON.stringify(skinIniList());
    let known = "";
    try { known = fs.readFileSync(listFile, "utf8"); } catch {}
    const rescan = known !== list;
    try {
      const args = rescan ? ["!RefreshApp"] : ["!Refresh", "YTMusicTaskbar"];
      const child = spawn(RAINMETER_EXE, args, { detached: true, stdio: "ignore", windowsHide: true });
      child.on("error", () => {});
      child.unref();
      if (rescan) {
        try { fs.writeFileSync(listFile, list); } catch {}
      }
      logLine(`widget refreshed in Rainmeter (${reason}${rescan ? "; skin files changed - full refresh" : ""})`);
    } catch (err) {
      logLine(`widget refresh failed: ${err?.message || err}`);
    }
  }, 2000);
}
if (process.env.YTM_NO_SKIN_WATCH !== "1" && fs.existsSync(path.join(SKIN_DIR, "YTMusicTaskbar.ini"))) {
  for (const rel of SKIN_WATCH_FILES) {
    const f = path.join(SKIN_DIR, rel);
    let last = 0;
    try { last = fs.statSync(f).mtimeMs; } catch {}
    fs.watchFile(f, { interval: 2000, persistent: false }, (cur) => {
      if (!cur || !cur.mtimeMs || cur.mtimeMs === last) return;
      last = cur.mtimeMs;
      if (rel.endsWith("Settings.inc") && extras?.settingsChanged()) return; // only options the bridge reads itself
      refreshWidgetSkin(`${rel} changed`);
    });
  }
}

// --- 10. Restart automatically after this file is updated (checks the new file first) ---
const SELF_FILE = fileURLToPath(import.meta.url);
let selfMtimeMs = 0;
try { selfMtimeMs = fs.statSync(SELF_FILE).mtimeMs; } catch {}
let selfRestarting = false;
fs.watchFile(SELF_FILE, { interval: 3000, persistent: false }, (cur) => {
  if (selfRestarting || !cur || !cur.mtimeMs || cur.mtimeMs === selfMtimeMs) return;
  selfMtimeMs = cur.mtimeMs;
  setTimeout(restartSelf, 1500);
});
for (const name of ["ytm_auth.mjs", "ytm_images.mjs"]) watchPart(path.join(path.dirname(SELF_FILE), name));

function watchPart(file) {
  let mtimeMs = 0;
  try { mtimeMs = fs.statSync(file).mtimeMs; } catch {}
  fs.watchFile(file, { interval: 3000, persistent: false }, (cur) => {
    if (selfRestarting || !cur || !cur.mtimeMs || cur.mtimeMs === mtimeMs) return;
    mtimeMs = cur.mtimeMs;
    setTimeout(() => {
      const chk = spawnSync(process.execPath, ["--check", file], { windowsHide: true, timeout: 20000, encoding: "utf8" });
      if (chk.status === 0) restartSelf();
      else logLine(`${path.basename(file)} changed but does not parse - keeping the running copy`);
    }, 1500);
  });
}

function restartSelf() {
  if (selfRestarting) return;
  const chk = spawnSync(process.execPath, ["--check", SELF_FILE], { windowsHide: true, timeout: 20000, encoding: "utf8" });
  if (chk.status !== 0) {
    const why = String(chk.stderr || chk.error || "").split("\n").find((l) => l.trim()) || "error";
    logLine(`bridge file changed but does not parse - keeping the running copy (${why.trim()})`);
    return;
  }
  selfRestarting = true;
  logLine("bridge file changed - restarting");
  try {
    if (wnpWs && wnpWs.open) {
      if (state.addedToWnp) wnpWs.sendText(`2 ${PLAYER_ID}`);
      if (kodi.addedToWnp) wnpWs.sendText(`2 ${KODI_PLAYER_ID}`);
    }
  } catch {}
  let spawned = false;
  const go = () => {
    if (spawned) return;
    spawned = true;
    try {
      const child = spawn(process.execPath, [SELF_FILE], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: { ...process.env, YTM_BRIDGE_RESTART: "1" },
      });
      child.unref();
    } catch (err) {
      logLine(`restart failed: ${err?.message || err}`);
    }
    setTimeout(() => process.exit(0), 200);
  };
  try { lockSrv.close(go); } catch { go(); }
  try { lockSrv.closeAllConnections?.(); } catch {}
  setTimeout(go, 2500);
}

// --- 9. Kodi (JSON-RPC over TCP 127.0.0.1:9090): shows and controls what plays in Kodi ---
// Kodi appears in the widget as a second WebNowPlaying player ("Kodi" for video, "Kodi Music" for audio).
// When Kodi starts playing, YouTube Music pauses; when music is started from the widget, Kodi pauses.
const KODI_HOST = "127.0.0.1";
const KODI_PORT = parseInt(process.env.KODI_PORT || "9090", 10);
const KODI_PLAYER_ID = 777002;
const KODI_PIP_ADDON = "script.ytmusictaskbar.pip";
const KODI_PIP_LEGACY_ADDON = "script.obrazwobrazie";
const KODI_PIP_ADDON_IDS = [KODI_PIP_ADDON, KODI_PIP_LEGACY_ADDON];
const KODI_THUMBS = path.join(process.env.APPDATA || "", "Kodi", "userdata", "Thumbnails");
const KODI_ITEM_PROPS = ["title", "artist", "displayartist", "album", "showtitle", "season", "episode", "year", "thumbnail", "fanart", "art", "file", "channel", "duration", "uniqueid", "imdbnumber", "tvshowid"];
const KODI_POLL_PROPS = ["time", "totaltime", "speed", "shuffled", "repeat", "canseek", "live"];
const KODI_STREAM_PROPS = ["audiostreams", "currentaudiostream", "subtitles", "currentsubtitle", "subtitleenabled"];
const KODI_PLAYER_PROPS = [...KODI_POLL_PROPS, ...KODI_STREAM_PROPS];
const KODI_ART_VIDEO = ["poster", "tvshow.poster", "season.poster", "thumb", "icon", "fanart", "tvshow.fanart"];
const KODI_ART_AUDIO = ["thumb", "album.thumb", "poster", "artist.thumb", "icon", "fanart", "artist.fanart"];
const KODI_PLACEHOLDER = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAYAAACLz2ctAAATbUlEQVR4Xu2dfXSU1Z3H78szk2SSISG8xCooLym0AcKbHHG3GPSg2FMr9SWnditt95zdP7q267asrt1zXMBtqaJSVNSixUpXgRqUVqi8SF1Td7uwSN3yklYKJOvy0oAQJq+TzDz37vneeZ44hIRMSGaeJ8zvc5xTTWFm8sxnfvf+fvf33MtZ/+AVFRWyuro67j5NefnN+Uq2lHNl38A5m6k1H6O1ulIIcZXWWjPGeP9ekkgzmnPOlVLHORcnONd1WrO9WsjfCDt/3759b7e4r19RUWFVV1fbjDF8rpfEpcrAKysrRVVVFV6clZbemhMKn7tFK72AcX4T03qMENJ5bs3gXcI9YrDAOTcPN14oZWvGeR3T+h0u+C9bm4p2HD68rR2/T2VlpayqqlKXImKfBXRezIg3efJ1JVyyb3LO7xFCTMSbVUoxrRVjWtuM4/nNS3zymxCDBUQM7fwD+STnggkhzI+VUh9qrTdomz1/4MDu+iQRjRup0icBnZAbLysrC8pA+EHG+belkCMhnVI2vgGK410yhgdx+aG0iS7wUArIaCv7FNP6GTvWtLympqbDdSTVXz1VATljizljS1V5+az5WsgnpZCTlLLxTYiTdFmJkVEIYQkhIeJBruxF+/bt2c7YYsHYUieCXpxUBEQ0g/VsytTrlgghFuPfbduGeJKSiqwHuaUtpbRwJZRSS/f/fvcS56p0utMTFx0qFy+GyUxNmfK5oVOmzd4mLWuxUkrZto2hFi+YisDE5Q2SZgtOADgCV+AM3HEc6pEeBcJfXLp0qZGPidh2aVmz4rF4jHMWuLyvJ9EftGYxK2AF7Hh8D1OB+fv3/0eD61J3z9uTgJ2Rj4n4dinFrHjcJvmIlDASWjJg22oPU5aR0ElML5CwuyEYUurPfGbWMBP5jHzxOEU+IlXgCpyBO3DIuJQoVl8Q8C4QEAVm/OFAjthghl0T+cx8jyBSBs7AHTgEl+CU49Z5nCcgajhY3Zg0ZdYSKa15sY6YGXZpFYPoK3AG7sAhuASn4BYcS36uzpDornBMmXLtPC6tHYnCsimzEEQ/0TYK19qO37J///s7k1fTXAFNobmsrMoSsmC/kGKCU2qhFQ2i36BgLaUUylaHlN08paamMu4Wqo1gibF5qeIy/wFpWZDPXd0giH6DlTI4BbfgGFxz54OdTQITZs4cFozJDznnQ505HxWZiYEEbV6Ihg0dAXviob17z+DJBfr5kKEEY/I+Ka1iLHTQCgeRBtBjaMMxuAbn4J6JgLNnz85talUHBBdjlVKac+pmIQYerRmaF7jSqjYcEpN37doVNTW/5qi+0ZJynNY2yUekDQQ2OAbX4BzcM0mI1uouzjmmft2u1xHEQAHHEq6pu/CcvKysooDLtoNC8Kvpng0iAzj3nOiPtJ03yZKybbLm7EqSj8gQCH+Y6l0pZNtkoRibg2ZCp9WaINKOU5i24J6lmZ6tnDvWaM2XyBRwDu4JxvTVmBlS7Y/IIKhII/29WjDNPkUrH0SGMSUXuIdb67BjAUVAIpMYAeGecLJfgsg4cA+FaGo6ILyC+v0Ib6GGU8JTSEDCU0hAwlNIQMJTSEDCU9CE4OkbILIbioCEp5CAhKeQgISnkICEp5CAhKcMmm3XEmdWEKkyWKobvhYQxwBAPNu2WTye8s7/WQ8qa1IKZlmJjxfXz6/4UsDEKT2MNTc3m4sXCoVYUVERtS6miBBcNze3iEgkYv5Gfn4+k1KaQ4T8hu8ExDe3vb2DxWJxdsMNn+u4/YtfaJ84odQefc1oW9vKiEn0DKKfZUlWX39KHDlSK9/e+U7wra07cltaW1lBfr7voiEvm3ytL5ZCMGfBt7SlpYWVlIxUj/3wkSYImHSpSb2+0fm51tbWWQ8+9HDB7t3vBwoLh/gqEvLPTprpCwEx32tpaWVTyyfHX355daSosBDnkZh7Bz45OI/oC+6Qa1mW+Yz/6aGHw+t/vjG3cMgQ30RCXwgIwWKxGBtWXKy2bt3UAPlisRgPBD45ksSP8xc/kzhUMAESOCch0V/7+t8WVb/3n4Eh4bAvJPSFgG70++lLzzfOrZjT3lU+JCIYnonUwTXDF9sV0b2GZ8+e5bd+/o7iSGMjh5Rel2s8T0JwgZDt3jDnL2OQD8NucuQDUkrd1tYmotF2ZHiXfjryZY454EUzhgNLCwvDSHmxKaS5xvgCY5QpLi62v/pXX257fMVToaFFRZ5HQc8FxLc0btvs9tu/EDXXT+uuyYb+4aNPFGzesjXHnJeDNNgXs1Yf4l45zdi0aeWx5Y//oKkwHNbJEmJX3Nu++Pn21S++FPJDfdBzAXFx8kP5bOLECWZrYHfFwxkyjHwrVq7KKx6Ks++IVMA1/MWbW4KRSKRww/q155Lng2DUqKvsK0pGqv87dlwEg0FPh2FPBTTRLx5nQ4uK9NXXjO4UEFJiyIhGo3zz5q25kA8XihKR1CkZOZLt/u+91t4Pfm/NnD41hqkNrim+2DnBoIaER2vrRE5OTvYK6IKJsO6mSt8WjXJ3mIB8Xk+YBxPul7W1pbXb+qlfrqWvu2GoAaH/IGnzM74WkLj8IQEJT/H8rjgz/7vInXnu/9/bnyPOp7fr5ZfrShGwmw8ueQXhcsYP5VQSsAuJ8k+76cpBW1PXGhoxsJCADm5NMhwO6xdXP9N+7bUz1OnTZ1CLNAv5lJGnBxIwCbf9f+7cOfbG116JrnrmyY6xY6/Rp09/bArm1BAx8JCAXYCEkUjEFM/uvutLsS1vbmz73kOLYkVFhfrs2Qbzp0nEgYME7AZXsI6OGM/NzWX3//3fdby15Y3ownvvMXdGNTY2mrkhzQ/7Dwl4EZCEYEkL/YnDhw/Tjz36r+1b3qyK3jzvJhstZLjPArKSiJcOCdgLkAv9iRAR7WDjx49Ta37yXPuGdS+3z5g2VZ05c5YSlX5AAqYIREQ2jOYIPK6//rr4G6+vo0Sln5CAfQRDLh6Ihvird925gBKVfkACJtGXlQF31wGI2F2iEolQopIKOCnpgnXBjP8MH313n775cebfX1+AiF0Tlc0mUbnRbmpqYs3NLc4WI+Z+g4w/nIMoL8AcFejB++n6mhQBB4CuiUrp+HHqpTXPt29Yv7Z9xnQ3UWmnFZVuIAEHkK6Jyl9cf1180xvrnURlDK2okICZoWuighWVX22mFRUSMMO4iUrMSVT+4f77Orb+KrGigrlQQ0NiaS+boSE4AwTOS1SG6+WPfb9921ub2u6++w7c6JyBd+BfSMAMkbzZJhg7doyePKlMS5HdRzZ7el9wtuDeWursUsU3vv6LwOoX1lgHDtSIIUOGZHWvIQmYRlAfxMOdC/72v3Zbzz33gvXrd6plbm4O9mnxfG8WryEB0wR2eA0ELAy9+ujROrHy6WeDmza9KTHnKy4eagqyftibxWtIwAHG3YsvELB0JNIoVj61Kvjqutes1tZWlhhu/b1peKah2zKT6O1WxosB8ZxCNFa5+KpnXwi+vPbfrBMnTvJwOGzky2TE61zy6ulNd1mG8wqKgP2kuwTjhRd/au3bf0DkJ3b372zh8h196b5IEyTgJXJBgvHb3dazz63uTDCGDR3KbKUyGvUGIyTgJXB+glErfvTUhQkGNt0keocE7ANdE4wVK1cF1637OSUY/YAETIGeEozjJ05y7DZfWFhIQ+0lQgJeBHdTzOQVjOQEw93kO5PZ7eUGCdgN7m5dnSsYlGCkDRKwC5DPOSZCHzlaK1ZSgpFWSMAkIJ8lJTt3LsJW/GhVcO3PXg20tbUlVjB8fuzpYIUEdHDla2tr41+68yu5x44d50OGFFCCkWZIwCQB0SjQFo1iyw0+tKjQFJKRAWd702g6obXgLkMwZEPykVxI9suRBn2ht3Vt2qLXxwxG4QYr1JJPeAoJSHiKbwSkYS+z+OV6+0JAHCflrjokg3NvAWWhfcfdNLOna4fNNy9yPEvG8LwMgwvV1NTC6+tPiXC4wPQw4WdYX8WhyzOmT429sWlzcOTIEb751vodZ59rNnr0KDV9Wjm2Fe48Bhe7Niil+KnTH4tAwPtT6D0V0BR/LYudO9fIDh85IktLx2HHAHOntvPN5U88+WhTw7nIkN273w/4/YP3D9rIt/rHTzeGQiHlHtXqHlxdf+q0OHbshPT6rGDgqYAgMRfRbMeOX+fcOv/mqCsgoiAuWGE4rDa+9kpk794P0HfH8XMfdJL7F60ZF4Ih8iXLBxwB1bvvvpeLHf+LUGz3uHGWf3riVN98nlvf2tQwftzYODZ9dOeE7rfWWEr0BXPWsrvjf/J1nHfLbcV/+tMRmZeX5/kh4J5HQHfO19LSyv7xgX8Ob3p9fYO7F3PyDvQYRvpy9bMdTGGS5YOMQgi19JFl4YMH/yj9EP3MVKt0QrkvIgsuFrpQ7v3ql6NPPL6sCW8OxyMIIc29tHQUQt9B1MN6NjZHwgj8yqsbQg99718KQqGQbxI63wjoRsLGxiZ249w5saefeqJp+PBhJoPDw+u5ymAj6TQnc5/ykqXL8n+yZm1eXl6uiY5+qQP6SkCAC4eTiEpKRqqF934lumDBbe2jR11lB4NBX0TqwQJKLfWnTonqd98LvLhmbehgzR8k7l/5JPHzB74T0JWwo6PDHJmKZtArrihRo0ePsrVSiXhI9AiKCgHL0vWnTsljx06Is2cbeDAYYBh2/TiK+FJAMznlvLMg3dERw3yQtEuZRH0VtxbggeEW80E/4ossuDuSd4/KyQkybGdG9I3BsAOXbwVMprfmSmLwMigEzCTpbnzwS/bpF0jAJJCBY66plDa1x3TgzslIxAQkYBIohONcYMw50yEInrO+/jTH87siZjskoANKFN/9zrda//obC6PBYI7WGp1hAxkGEVUl2/H2zuAPli0viEQaOUmY5REQEcldAlz03W+1PvjAd7AEiC7YgTTvPCrvvqNtxIjhauHX/qbQ2YEhq/H8tkwvQcKBOd+IEcP0N76+MIqFGHcnrHRh27aYWzGnY+bM6fE9e/Za+fn5vq3RZYKsH4LdvWDy8vLMUh+aHtLZ+OCuRuD1kOxkO764J8QrXPn+/Od6vm3bjmCiZzOxrW46Hoi2gUAAxzZYv/vdB1YolJeWZGcwQRFQa5aTk8u+v2x5wYiRIxSGx3R9gJhv1tbWWd++f1G4paWVY33Wr0tkmYKP//SUrB8H3Lkgot7MGdPjofw8rWw0PgxwLqI1++B/9gXQZEHyJSAB3QvhyIYDZRJRaYDlc8Cw69yZlqkg42uyfgh2cQvPyErTiZ87U7yABOxCts/JMk1WZ8GE95CAhKeQgISnZPVSHOE9FAEJTyEBCU8hAQlPIQEJTyEBCU+BgFnfjEB4hhade7cSRIaBe0IpddzpBKFISGQKDefgnmCcnXRaj0hAIlNo4xxnJwVj/COKgESGMREQ7lla6V2aqzu1Tl8TJkGcj2Y4DAHuWVrY7+FUUsa494dGEFmCyT3icE+0RsQBzdgJzgViIs0DiXSj4Rqcg3vi9OmaZsb0TiG4dvajIIi0AcfgGpyDe2YlRGvxOg6IQVkmba9MEImdbwVcg3P4b7MPit1R8O/Kto8mitImGyGINKAVHINrcA7uCcYq5LFju9q4ED/jZhxmJCCRFuAWHINrcA7umWIMXu1TEyYMy7UDH3LOhzq3KKbnxlgiWzG1P611Q1TGJp48dOiMOwRrxirFyUOHPmaMrUhEQbM5HkEMGHAKbsGxhGuVphHGjXImEpaVlVmt7Xy/FGKCSuxNQUkJMQBoJYQUtlKHQjl6Sk1NDU7AMsekuoIhCvKampoOrsR9yJEZQ6pMEAMBUgum4RYcg2tuzTkpwlXZFRUVVm3t/p1aqUeElFJrTafDEP0CDhmXlHoEbsExxqo6p3jdJBqVEn9gzLiyt6WU8+LxeIxzTqeVE30G8lmWFbBte2fd0ZqbmeNW8hN1M8erMl0JHVF1j63sPdKyAlprjNkEkTJwBu7AIbiUqLYYt86juyTDHO954sQfz6iYnK8gobRwAzsNx0RKwBU4A3fgEFxyyn0X5BU9ZbkwVXz00f4GI6G29yCUkoREb7jDLpyBO3DIWXHrdoHjYmWW8yW07e2QEPsoOw+CSMZ4AUfgSirygVRWOyCpsfeasZ9dIqRcjL+kbDtuTl5J7TmIyxd0l9pCSgvjq7Ltpf9b+4clzq/b6U5PpCKgK6rxbsyYSfOZYE8KKSbhAGk0FjpdNFS0zi6U1igwC4sLwZStDjLFFtXVHdzuDLmm0NzbJUlVGiM3q6iw8AKhXD1D2ephzfQpaVlWQkB00ZhsmZoZLl+cz9h0tQh89nAALsAJI5+p8xkHepUv1SG4Kxh2TS1n7NjJJUrobwrG7uGcT8RojHtLnGaG5MPWOpseiEFDcgTDv0s0EyRaRjHq6g8VYxuE4s/X1h6od36rTjdSJdUhuCs8sZicqGiXlpbm2CznFq30AsbYTYyxMSKx8Ny5+Xc6Tp8k0od7aoD7vypxrFMdY+wdLvgvJWvfcfjw4fbEOzCLFylHvWQuVUAXzioqJKuu7ixUl5SU5xcUqHJbqxs4YzM1Z2O00ldyIa5yLOzvaxLpBcd6co0NCwQ/wTWr04ztlVz8prlZ7Kuv39fS+fIYbqurEYRSGm674/8BVjPJufaq/X8AAAAASUVORK5CYII=", "base64");

const kodi = {
  sock: null,
  alive: false,
  buf: Buffer.alloc(0),
  nextId: 1,
  pending: new Map(),
  retryTimer: null,
  pollTimer: null,
  refreshTimer: null,
  stopTimer: null,
  pollTick: 0,
  version: "",
  playerid: -1,
  type: "",
  itemType: "",
  title: "",
  artist: "",
  album: "",
  state: 2, // 0=PLAYING, 1=PAUSED, 2=STOPPED (WebNowPlaying)
  speed: 0,
  posAnchorVal: 0,
  posAnchorTime: Date.now(),
  duration: 0,
  canSeek: true,
  live: false,
  volume: 100,
  muted: false,
  repeat: 1,
  shuffle: false,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  activeAt: 0,
  addedToWnp: false,
  lastUploadedCover: "",
  lastPushedSec: -1,
  lastAutoPauseMs: 0,
  lastErrLogMs: 0,
  switchingUntil: 0,
  switchingLabel: "",
  switchingStartAt: 0,
  switchPollTimer: null,
  switchPrevIds: new Set(),
  wasPip: false,
  resumePipUntil: 0,
  audioStreams: [],
  curAudio: null,
  subtitles: [],
  curSub: null,
  subEnabled: false,
  streamsSig: "",
  lastHistSaveMs: 0,
};
let kodiRefreshBusy = false;
let kodiRefreshAgain = false;
let kodiRefreshActivate = false;
let kodiCoverBuf = null;
let kodiCoverKey = "";
let kodiCoverResolveKey = "";
let kodiCoverSeq = 0;

// Kodi's texture cache file name: CRC-32 (poly 0x04C11DB7, MSB first, no final xor) of the lowercased URL.
function kodiCrc(url) {
  const bytes = Buffer.from(String(url).toLowerCase(), "utf8");
  let crc = 0xffffffff;
  for (const b of bytes) {
    crc ^= b << 24;
    for (let i = 0; i < 8; i++) crc = (crc & 0x80000000) ? ((crc << 1) ^ 0x04c11db7) : (crc << 1);
    crc >>>= 0;
  }
  return crc.toString(16).padStart(8, "0");
}

function kodiStrip(s) {
  return String(s ?? "")
    .replace(/\[CR\]/gi, " ")
    .replace(/\[COLOR [^\]]*\]|\[\/COLOR\]/gi, "")
    .replace(/\[\/?(?:B|I|LIGHT|UPPERCASE|LOWERCASE|CAPITALIZE|TABS)\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function kodiFileTitle(file) {
  const f = String(file || "");
  if (!f || /^(plugin|pvr|upnp|http|https|rtmp|rtsp):/i.test(f)) return "";
  const base = f.split(/[\\/]/).pop() || "";
  return base.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[._]+/g, " ").trim();
}

function kodiTimeToSec(t) {
  if (!t || typeof t !== "object") return 0;
  return (Number(t.hours) || 0) * 3600 + (Number(t.minutes) || 0) * 60 + (Number(t.seconds) || 0) + (Number(t.milliseconds) || 0) / 1000;
}

function kodiEffPos() {
  let p = kodi.posAnchorVal;
  if (kodi.state === 0) p += ((Date.now() - kodi.posAnchorTime) / 1000) * (kodi.speed || 1);
  if (p < 0) p = 0;
  if (kodi.duration > 0 && p > kodi.duration) p = kodi.duration;
  return p;
}

function kodiSetAnchor(sec) {
  let s = Number(sec);
  if (!Number.isFinite(s) || s < 0) s = 0;
  if (kodi.duration > 0 && s > kodi.duration) s = kodi.duration;
  kodi.posAnchorVal = s;
  kodi.posAnchorTime = Date.now();
}

function kodiLogError(msg) {
  const now = Date.now();
  if (now - kodi.lastErrLogMs < 30000) return;
  kodi.lastErrLogMs = now;
  logLine(msg);
}

// --- JSON-RPC transport (raw TCP: concatenated JSON objects, no delimiters) ---
function connectKodi() {
  if (kodi.sock) return;
  const s = net.connect({ host: KODI_HOST, port: KODI_PORT });
  kodi.sock = s;
  s.setNoDelay(true);
  s.on("connect", () => {
    kodi.alive = true;
    kodi.buf = Buffer.alloc(0);
    kodi.createdAt = Date.now();
    logLine(`connected to Kodi (JSON-RPC ${KODI_HOST}:${KODI_PORT})`);
    connectWnp();
    kodiCall("JSONRPC.Version")
      .then((r) => {
        const v = r?.version;
        if (v) {
          kodi.version = `${v.major}.${v.minor}.${v.patch}`;
          logLine(`Kodi JSON-RPC v${kodi.version}`);
        }
      })
      .catch(() => {});
    kodiSyncVolume();
    kodiScheduleRefresh(false, 50);
    startKodiPoll();
  });
  s.on("data", kodiOnData);
  s.on("error", () => {});
  s.on("close", () => {
    if (kodi.sock !== s) return;
    kodi.sock = null;
    const was = kodi.alive;
    kodi.alive = false;
    for (const [, p] of kodi.pending) {
      clearTimeout(p.tm);
      p.reject(new Error("closed"));
    }
    kodi.pending.clear();
    if (was) {
      logLine("Kodi disconnected");
      kodiOnDown();
    }
    if (!kodi.retryTimer) {
      kodi.retryTimer = setTimeout(() => { kodi.retryTimer = null; connectKodi(); }, was ? 2000 : 4000);
    }
  });
}

function kodiOnData(chunk) {
  const b = kodi.buf.length ? Buffer.concat([kodi.buf, chunk]) : chunk;
  let depth = 0;
  let inStr = false;
  let esc = false;
  let start = -1;
  let consumed = 0;
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === 0x5c) esc = true;
      else if (c === 0x22) inStr = false;
      continue;
    }
    if (c === 0x22) {
      if (depth > 0) inStr = true;
      continue;
    }
    if (c === 0x7b || c === 0x5b) {
      if (depth === 0) start = i;
      depth++;
    } else if (c === 0x7d || c === 0x5d) {
      if (depth === 0) { consumed = i + 1; continue; }
      depth--;
      if (depth === 0 && start >= 0) {
        const txt = b.subarray(start, i + 1).toString("utf8");
        consumed = i + 1;
        start = -1;
        let msg = null;
        try { msg = JSON.parse(txt); } catch {}
        if (msg) {
          try { kodiOnMessage(msg); } catch (err) { kodiLogError(`Kodi message error: ${err?.message || err}`); }
        }
      }
    }
  }
  kodi.buf = consumed >= b.length ? Buffer.alloc(0) : Buffer.from(b.subarray(consumed));
  if (kodi.buf.length > 16 * 1024 * 1024) kodi.buf = Buffer.alloc(0);
}

function kodiOnMessage(m) {
  if (Array.isArray(m)) {
    for (const x of m) kodiOnMessage(x);
    return;
  }
  if (m.id !== undefined && m.id !== null && kodi.pending.has(m.id)) {
    const p = kodi.pending.get(m.id);
    kodi.pending.delete(m.id);
    clearTimeout(p.tm);
    if (m.error) {
      const e = new Error(m.error.message || "Kodi error");
      e.kodi = m.error;
      p.reject(e);
    } else {
      p.resolve(m.result);
    }
    return;
  }
  if (typeof m.method === "string") kodiOnNotification(m.method, m.params?.data);
}

function kodiCall(method, params, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    if (!kodi.sock || !kodi.alive) {
      reject(new Error("Kodi not running"));
      return;
    }
    const id = kodi.nextId++;
    const tm = setTimeout(() => {
      kodi.pending.delete(id);
      reject(new Error(`${method} timeout`));
    }, timeoutMs);
    kodi.pending.set(id, { resolve, reject, tm });
    const msg = { jsonrpc: "2.0", id, method };
    if (params !== undefined) msg.params = params;
    kodi.sock.write(JSON.stringify(msg));
  });
}

async function kodiExecutePip(params = [], timeoutMs = 4000, wait) {
  let lastError = null;
  for (const addonid of KODI_PIP_ADDON_IDS) {
    const request = { addonid };
    if (params.length) request.params = params;
    if (wait !== undefined) request.wait = wait;
    try {
      await kodiCall("Addons.ExecuteAddon", request, timeoutMs);
      return addonid;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error("Kodi PiP add-on is unavailable");
}

// --- Kodi events ---
function kodiOnNotification(method, data) {
  switch (method) {
    case "Player.OnPlay":
    case "Player.OnResume":
    case "Player.OnAVStart":
      kodi.switchingUntil = 0;
      kodiStopSwitchProgress();
      if (kodi.stopTimer) { clearTimeout(kodi.stopTimer); kodi.stopTimer = null; }
      kodiScheduleRefresh(true, 120);
      break;
    case "Player.OnAVChange":
    case "Player.OnPause":
    case "Player.OnSeek":
    case "Player.OnSpeedChanged":
    case "Player.OnPropertyChanged":
      if (method === "Player.OnPause") kodiHistoryRecordPlayback(true);
      kodiScheduleRefresh(false, 80);
      break;
    case "Player.OnStop": {
      kodiHistoryRecordPlayback(true);
      // If an episode ended naturally while watching in PiP, keep PiP open & show live progress while Elementum buffers the next episode.
      if (data?.end === true && kodi.wasPip && kodiRel.isSeries && kodiRel.epItems.length > 0) {
        const until = Date.now() + 150000;
        if (until > kodi.resumePipUntil) kodi.resumePipUntil = until;
        if (until > kodi.switchingUntil) kodi.switchingUntil = until;
        const nextLabel = kodiRel.epItems[0]?.title || "Next episode";
        kodiNotifyPipSwitching(nextLabel, "Finding sources in Elementum…").catch(() => {});
        kodiStartSwitchProgress(nextLabel);
      }
      // Between playlist items (or while Elementum searches/buffers a newly chosen episode/movie) Kodi sends OnStop before OnPlay.
      if (kodi.stopTimer) clearTimeout(kodi.stopTimer);
      const waitMs = Date.now() < kodi.switchingUntil ? Math.max(1500, kodi.switchingUntil - Date.now()) : 1500;
      kodi.stopTimer = setTimeout(() => { kodi.stopTimer = null; kodiScheduleRefresh(false, 0); }, waitMs);
      break;
    }
    case "Application.OnVolumeChanged":
      if (data && typeof data.volume === "number") kodi.volume = Math.round(data.volume);
      if (data && typeof data.muted === "boolean") kodi.muted = data.muted;
      kodiPush();
      break;
    case "System.OnQuit":
    case "System.OnRestart":
    case "System.OnSleep":
      kodiClearPlayer("Kodi is closing");
      break;
    case "System.OnWake":
      // OnSleep cleared the player and the poll only follows a known player: ask Kodi again
      kodiScheduleRefresh(false, 1500);
      break;
    default:
      break;
  }
}

function kodiScheduleRefresh(activate, delayMs) {
  if (activate) kodiRefreshActivate = true;
  if (kodi.refreshTimer) return;
  kodi.refreshTimer = setTimeout(() => {
    kodi.refreshTimer = null;
    kodiRefresh();
  }, delayMs);
}

async function kodiRefresh() {
  if (!kodi.alive) return;
  if (kodiRefreshBusy) {
    kodiRefreshAgain = true;
    return;
  }
  kodiRefreshBusy = true;
  try {
    do {
      kodiRefreshAgain = false;
      const activate = kodiRefreshActivate;
      kodiRefreshActivate = false;
      await kodiRefreshOnce(activate);
    } while (kodiRefreshAgain && kodi.alive);
  } catch (err) {
    kodiLogError(`Kodi refresh failed: ${err?.message || err}`);
  } finally {
    kodiRefreshBusy = false;
  }
}

async function kodiRefreshOnce(activate) {
  const players = await kodiCall("Player.GetActivePlayers");
  const list = Array.isArray(players) ? players : [];
  const p = list.find((x) => x.type === "video") || list.find((x) => x.type === "audio");
  if (!p) {
    if (Date.now() < kodi.switchingUntil) return;
    kodiClearPlayer("stopped");
    return;
  }
  kodi.switchingUntil = 0;
  kodiStopSwitchProgress();
  const [itemRes, props] = await Promise.all([
    kodiCall("Player.GetItem", { playerid: p.playerid, properties: KODI_ITEM_PROPS }),
    kodiCall("Player.GetProperties", { playerid: p.playerid, properties: KODI_PLAYER_PROPS }),
  ]);
  const item = itemRes?.item || {};
  if (p.type === "video") {
    try { await kodiEnrichFromElementum(item); } catch {}
  }
  const hadPlayer = kodi.playerid >= 0;
  const wasPlaying = kodi.state === 0;
  const prevTitle = kodi.title;
  kodi.playerid = p.playerid;
  kodi.type = p.type;
  kodiApplyItem(item);
  kodiApplyProps(props);
  kodi.rawItem = item;
  kodiRelOnItem();
  kodiHistoryRecordPlayback(false);
  if (!hadPlayer || prevTitle !== kodi.title) {
    logLine(`Kodi ${kodi.state === 0 ? "playing" : "paused"}: "${kodi.title}" (${kodi.artist})`);
  }
  if (kodi.state === 0 && (!wasPlaying || activate)) {
    kodi.activeAt = Date.now();
    onKodiStartedPlaying();
  } else if (!hadPlayer) {
    kodi.activeAt = Date.now();
  }
  if (kodi.type === "video" && kodi.state === 0 && Date.now() < kodi.resumePipUntil) {
    kodiRestorePipIfWanted().catch(() => {});
  }
  kodiResolveCover(item);
  kodiPush();
}

function kodiApplyItem(item) {
  const type = String(item.type || "unknown");
  kodi.itemType = type;
  const title = kodiStrip(item.title) || kodiStrip(item.label) || kodiFileTitle(item.file) || "Kodi";
  const artists = Array.isArray(item.artist) ? item.artist.join(", ") : (item.artist || "");
  let artist = "";
  let album = "";
  if (type === "episode") {
    const s = Number(item.season);
    const e = Number(item.episode);
    const se = (s >= 0 && e >= 0) ? ` • S${String(s).padStart(2, "0")}E${String(e).padStart(2, "0")}` : "";
    artist = (kodiStrip(item.showtitle) || "TV show") + se;
  } else if (type === "movie") {
    artist = Number(item.year) > 0 ? `Movie • ${item.year}` : "Movie";
  } else if (type === "channel") {
    artist = kodiStrip(item.channel) || "Live TV";
  } else if (type === "song" || type === "musicvideo" || kodi.type === "audio") {
    artist = kodiStrip(item.displayartist) || kodiStrip(artists);
    album = kodiStrip(item.album);
  }
  if (!artist) {
    artist = kodiStrip(item.showtitle) || kodiStrip(artists) || (Number(item.year) > 0 ? `Kodi • ${item.year}` : "Kodi");
  }
  kodi.title = title;
  kodi.artist = artist;
  kodi.album = album;
}

function kodiApplyProps(pr) {
  if (!pr) return;
  const tt = kodiTimeToSec(pr.totaltime);
  kodi.duration = tt > 0 ? tt : 0;
  kodi.speed = Number(pr.speed) || 0;
  kodi.state = kodi.speed !== 0 ? 0 : 1;
  kodi.canSeek = pr.canseek !== false;
  kodi.live = Boolean(pr.live);
  if (typeof pr.shuffled === "boolean") kodi.shuffle = pr.shuffled;
  if (pr.repeat) kodi.repeat = pr.repeat === "one" ? 4 : pr.repeat === "all" ? 2 : 1;
  kodiSetAnchor(kodiTimeToSec(pr.time));
  if (
    Array.isArray(pr.audiostreams) ||
    Array.isArray(pr.subtitles) ||
    typeof pr.subtitleenabled === "boolean" ||
    pr.currentaudiostream !== undefined ||
    pr.currentsubtitle !== undefined
  ) {
    if (Array.isArray(pr.audiostreams)) kodi.audioStreams = pr.audiostreams;
    if (pr.currentaudiostream && typeof pr.currentaudiostream === "object") kodi.curAudio = pr.currentaudiostream;
    else if (pr.currentaudiostream === null) kodi.curAudio = null;
    if (Array.isArray(pr.subtitles)) kodi.subtitles = pr.subtitles;
    if (pr.currentsubtitle && typeof pr.currentsubtitle === "object") kodi.curSub = pr.currentsubtitle;
    else if (pr.currentsubtitle === null) kodi.curSub = null;
    if (typeof pr.subtitleenabled === "boolean") kodi.subEnabled = pr.subtitleenabled;
    const sig = `${kodi.audioStreams.length}:${kodi.curAudio?.index ?? -1}:${kodi.subtitles.length}:${kodi.subEnabled ? 1 : 0}:${kodi.curSub?.index ?? -1}`;
    if (sig !== kodi.streamsSig) {
      kodi.streamsSig = sig;
      if (typeof kodiRelWriteInc === "function") kodiRelWriteInc(false);
    }
  }
}

const KODI_LANG_MAP = {
  pol: ["PL", "Polish", 0],
  pl: ["PL", "Polish", 0],
  polish: ["PL", "Polish", 0],
  polski: ["PL", "Polish", 0],
  eng: ["EN", "English", 1],
  en: ["EN", "English", 1],
  english: ["EN", "English", 1],
  angielski: ["EN", "English", 1],
  ger: ["DE", "German", 2],
  deu: ["DE", "German", 2],
  de: ["DE", "German", 2],
  fre: ["FR", "French", 2],
  fra: ["FR", "French", 2],
  fr: ["FR", "French", 2],
  spa: ["ES", "Spanish", 2],
  es: ["ES", "Spanish", 2],
  ita: ["IT", "Italian", 2],
  it: ["IT", "Italian", 2],
  jpn: ["JA", "Japanese", 2],
  ja: ["JA", "Japanese", 2],
  kor: ["KO", "Korean", 2],
  ko: ["KO", "Korean", 2],
  rus: ["RU", "Russian", 2],
  ru: ["RU", "Russian", 2],
  ukr: ["UK", "Ukrainian", 2],
  uk: ["UK", "Ukrainian", 2],
  ces: ["CS", "Czech", 2],
  cze: ["CS", "Czech", 2],
  cs: ["CS", "Czech", 2],
  por: ["PT", "Portuguese", 2],
  pt: ["PT", "Portuguese", 2],
};

function kodiNormLang(langRaw, nameRaw) {
  const l = String(langRaw || "").trim().toLowerCase().split(/[-_]/)[0];
  const nm = String(nameRaw || "").trim();
  const forced = /\b(forced|wymuszon\w*)\b/i.test(nm);
  const sdh = /\b(sdh|cc|hi|hearing)\b/i.test(nm);
  if (l && KODI_LANG_MAP[l]) {
    const [code, full, prio] = KODI_LANG_MAP[l];
    return { code, full, prio, forced, sdh };
  }
  if (/\b(pol|polish|polski|lektor)\b/i.test(nm)) return { code: "PL", full: "Polish", prio: 0, forced, sdh };
  if (/\b(eng|english|angielski)\b/i.test(nm)) return { code: "EN", full: "English", prio: 1, forced, sdh };
  if (l && l !== "und" && l !== "unk" && l !== "zxx" && /^[a-z]{2,3}$/.test(l)) {
    return { code: l.toUpperCase(), full: l.toUpperCase(), prio: 2, forced, sdh };
  }
  return { code: "—", full: nm || "Unknown", prio: 3, forced, sdh };
}

function kodiBuildAudioCycle() {
  const streams = Array.isArray(kodi.audioStreams) ? kodi.audioStreams : [];
  if (!streams.length) return [];
  const enriched = streams.map((s, pos) => {
    const idx = typeof s.index === "number" ? s.index : pos;
    const info = kodiNormLang(s.language, s.name);
    const aPrio = info.code === "EN" ? 0 : info.code === "PL" ? 1 : 2;
    return { ...s, index: idx, info, aPrio };
  });
  if (enriched.length <= 4) {
    return enriched.sort((a, b) => (a.aPrio - b.aPrio) || (a.index - b.index));
  }
  const preferred = [];
  const seen = new Set();
  const add = (x) => {
    if (!x || seen.has(x.index)) return;
    seen.add(x.index);
    preferred.push(x);
  };
  for (const x of enriched) if (x.info.code === "EN") add(x);
  for (const x of enriched) if (x.info.code === "PL") add(x);
  if (preferred.length === 0) return enriched;
  add(enriched[0]);
  const curIdx = kodi.curAudio?.index;
  if (typeof curIdx === "number") add(enriched.find((x) => x.index === curIdx));
  return preferred;
}

function kodiBuildSubCycle() {
  const subs = Array.isArray(kodi.subtitles) ? kodi.subtitles : [];
  if (!subs.length) return [];
  const enriched = subs.map((s, pos) => {
    const idx = typeof s.index === "number" ? s.index : pos;
    const info = kodiNormLang(s.language, s.name);
    const forced = Boolean(s.isforced || info.forced);
    const rank = (forced ? 2 : 0) + (info.sdh ? 1 : 0);
    return { ...s, index: idx, info, forced, rank };
  });
  const byCode = (code, limit) =>
    enriched
      .filter((x) => x.info.code === code)
      .sort((a, b) => (a.rank - b.rank) || (a.index - b.index))
      .slice(0, limit);
  const pl = byCode("PL", 2);
  const en = byCode("EN", 2);
  const cycle = [...pl, ...en];
  if (cycle.length === 0) {
    cycle.push(...enriched.sort((a, b) => (a.rank - b.rank) || (a.index - b.index)).slice(0, 4));
  }
  cycle.push({ off: true });
  return cycle;
}

function kodiTrackSuffix(list, curIdx, code) {
  const same = list.filter((x) => !x.off && x.info.code === code);
  if (same.length <= 1) return "";
  const pos = same.findIndex((x) => x.index === curIdx);
  return pos > 0 ? ` (${pos + 1})` : "";
}

function kodiStreamDisplay() {
  const hasStreams = Boolean(kodi.alive && kodi.playerid >= 0 && kodi.type === "video");
  if (!hasStreams) {
    return { hasStreams: 0, audioLbl: "Audio: —", audioTip: "", audioAct: 0, subLbl: "Subtitles: —", subTip: "", subAct: 0 };
  }
  const aCycle = kodiBuildAudioCycle();
  const curA = kodi.curAudio || aCycle[0] || null;
  let audioLbl = "Audio: —";
  let audioTip = "No extra audio tracks";
  if (curA) {
    const info = kodiNormLang(curA.language, curA.name);
    const suf = kodiTrackSuffix(aCycle, curA.index, info.code);
    audioLbl = `Audio: ${info.code}${suf}`;
    const bits = [curA.name || info.full];
    if (curA.codec) bits.push(String(curA.codec).toUpperCase());
    if (Number(curA.channels) > 0) bits.push(`${curA.channels}ch`);
    if (aCycle.length > 1) {
      const langs = [...new Set(aCycle.map((x) => x.info.code))].join(" / ");
      bits.push(`click: ${langs}`);
    }
    audioTip = bits.filter(Boolean).join(" • ");
  }

  const sCycle = kodiBuildSubCycle();
  let subLbl = "Subtitles: None";
  let subTip = "No subtitles in this file";
  let subAct = 0;
  if (kodi.subtitles.length > 0) {
    const langs = [...new Set(sCycle.filter((x) => !x.off).map((x) => x.info.code)), "Off"].join(" → ");
    if (!kodi.subEnabled || !kodi.curSub) {
      subLbl = "Subtitles: Off";
      subTip = `Subtitles off • click: ${langs}`;
      subAct = 0;
    } else {
      const info = kodiNormLang(kodi.curSub.language, kodi.curSub.name);
      const suf = kodiTrackSuffix(sCycle, kodi.curSub.index, info.code);
      subLbl = `Subtitles: ${info.code}${suf}`;
      subTip = `${kodi.curSub.name || info.full} • click: ${langs}`;
      subAct = 1;
    }
  }
  return {
    hasStreams: 1,
    audioLbl,
    audioTip,
    audioAct: aCycle.length > 1 ? 1 : 0,
    subLbl,
    subTip,
    subAct,
  };
}

async function kodiRefreshStreams() {
  if (!kodi.alive || kodi.playerid < 0 || kodi.type !== "video") return;
  const pr = await kodiCall("Player.GetProperties", { playerid: kodi.playerid, properties: KODI_STREAM_PROPS }, 3000);
  if (pr) kodiApplyProps(pr);
}

async function kodiCycleAudio() {
  if (!kodi.alive || kodi.playerid < 0 || kodi.type !== "video") return { ok: false, error: "not playing video" };
  await kodiRefreshStreams().catch(() => {});
  const cycle = kodiBuildAudioCycle();
  if (cycle.length <= 1) {
    kodiRelWriteInc(true);
    return { ok: true, unchanged: true, label: kodiStreamDisplay().audioLbl };
  }
  const curIdx = typeof kodi.curAudio?.index === "number" ? kodi.curAudio.index : -1;
  const pos = cycle.findIndex((x) => x.index === curIdx);
  const target = cycle[(pos + 1) % cycle.length];
  await kodiCall("Player.SetAudioStream", { playerid: kodi.playerid, stream: target.index }, 4000);
  kodi.curAudio = target;
  await sleep(120);
  await kodiRefreshStreams().catch(() => {});
  kodiRel.popupOpenedAt = Date.now();
  kodiRelWriteInc(true);
  const disp = kodiStreamDisplay();
  logLine(`Kodi audio switched -> ${disp.audioLbl} (stream #${target.index})`);
  return { ok: true, index: target.index, language: target.info.code, label: disp.audioLbl };
}

async function kodiCycleSubs() {
  if (!kodi.alive || kodi.playerid < 0 || kodi.type !== "video") return { ok: false, error: "not playing video" };
  await kodiRefreshStreams().catch(() => {});
  const cycle = kodiBuildSubCycle();
  if (!cycle.length) {
    kodiRelWriteInc(true);
    return { ok: true, unchanged: true, label: kodiStreamDisplay().subLbl };
  }
  let target;
  if (!kodi.subEnabled || !kodi.curSub) {
    target = cycle[0];
  } else {
    const curIdx = typeof kodi.curSub.index === "number" ? kodi.curSub.index : -1;
    const pos = cycle.findIndex((x) => !x.off && x.index === curIdx);
    target = pos >= 0 ? cycle[(pos + 1) % cycle.length] : cycle[0];
  }
  if (target.off) {
    await kodiCall("Player.SetSubtitle", { playerid: kodi.playerid, subtitle: "off" }, 4000);
    kodi.subEnabled = false;
  } else {
    await kodiCall("Player.SetSubtitle", { playerid: kodi.playerid, subtitle: target.index, enable: true }, 4000);
    kodi.curSub = target;
    kodi.subEnabled = true;
  }
  await sleep(120);
  await kodiRefreshStreams().catch(() => {});
  kodiRel.popupOpenedAt = Date.now();
  kodiRelWriteInc(true);
  const disp = kodiStreamDisplay();
  logLine(`Kodi subtitles switched -> ${disp.subLbl}`);
  return {
    ok: true,
    enabled: !target.off,
    index: target.off ? -1 : target.index,
    language: target.off ? "OFF" : target.info.code,
    label: disp.subLbl,
  };
}

async function kodiSyncVolume() {
  try {
    const r = await kodiCall("Application.GetProperties", { properties: ["volume", "muted"] });
    if (typeof r?.volume === "number") kodi.volume = Math.round(r.volume);
    if (typeof r?.muted === "boolean") kodi.muted = r.muted;
    kodiPush();
  } catch {}
}

function startKodiPoll() {
  if (kodi.pollTimer) return;
  kodi.pollTimer = setInterval(async () => {
    if (!kodi.alive) return;
    if (!wnpWs || wnpWs.closed) { wnpWs = null; connectWnp(); }
    if (kodi.playerid < 0) return;
    if (Date.now() < kodi.switchingUntil) return;
    kodi.pollTick++;
    if (kodi.pollTick % 30 === 0) { kodiScheduleRefresh(false, 0); return; }
    if (kodi.type === "video" && kodi.pollTick % 3 === 0) {
      kodiIsPipActive().catch(() => {});
    }
    if (kodi.type === "video" && kodi.pollTick % 15 === 0) {
      kodiHistoryRecordPlayback(false);
    }
    if (kodi.state !== 0 && kodi.pollTick % 5 !== 0) return;
    if (kodiRefreshBusy) return;
    try {
      const pr = await kodiCall("Player.GetProperties", { playerid: kodi.playerid, properties: KODI_POLL_PROPS }, 3000);
      const wasPlaying = kodi.state === 0;
      kodiApplyProps(pr);
      if (kodi.state === 0 && !wasPlaying) {
        kodi.activeAt = Date.now();
        onKodiStartedPlaying();
        kodiPush();
      } else if (wasPlaying !== (kodi.state === 0) || Math.round(kodiEffPos()) !== kodi.lastPushedSec) {
        kodiPush();
      }
    } catch (err) {
      if (err?.kodi) kodiScheduleRefresh(false, 0);
    }
  }, 1000);
}

function kodiOnDown() {
  if (kodi.pollTimer) { clearInterval(kodi.pollTimer); kodi.pollTimer = null; }
  if (kodi.refreshTimer) { clearTimeout(kodi.refreshTimer); kodi.refreshTimer = null; }
  if (kodi.stopTimer) { clearTimeout(kodi.stopTimer); kodi.stopTimer = null; }
  kodiStopSwitchProgress();
  kodiClearPlayer("Kodi closed");
  if (!state.pearAlive) disconnectWnp();
}

function kodiClearPlayer(why) {
  kodiStopSwitchProgress();
  if (kodi.playerid < 0 && !kodi.addedToWnp) return;
  if (kodi.playerid >= 0) logLine(`Kodi: nothing playing (${why})`);
  kodi.playerid = -1;
  kodi.type = "";
  kodi.title = "";
  kodi.artist = "";
  kodi.album = "";
  kodi.state = 2;
  kodi.speed = 0;
  kodi.duration = 0;
  kodiCoverResolveKey = "";
  kodiCoverBuf = null;
  kodiCoverKey = "";
  kodi.rawItem = null;
  kodi.audioStreams = [];
  kodi.curAudio = null;
  kodi.subtitles = [];
  kodi.curSub = null;
  kodi.subEnabled = false;
  kodi.streamsSig = "";
  kodiWritePipNextFlag();
  kodiPush();
  kodiRelOnItem();
}

// --- Cover art: Kodi's own thumbnail cache first, then the web address ---
async function kodiLoadImage(raw) {
  const s = String(raw || "");
  if (!s) return null;
  const hashInputs = [];
  let direct = "";
  if (s.startsWith("image://")) {
    let body = s.slice(8);
    if (body.endsWith("/")) body = body.slice(0, -1);
    if (/^[a-z]+@/i.test(body)) {
      // Generated images (video@, music@ ...) live only in the cache, under the wrapped address.
      hashInputs.push(s, s.endsWith("/") ? s.slice(0, -1) : `${s}/`);
    } else {
      try { direct = decodeURIComponent(body); } catch { direct = body; }
      hashInputs.push(direct);
    }
  } else {
    direct = s;
    hashInputs.push(s);
  }
  for (const h0 of hashInputs) {
    const h = kodiCrc(h0);
    for (const ext of ["jpg", "png"]) {
      try {
        const file = path.join(KODI_THUMBS, h[0], `${h}.${ext}`);
        if ((await fs.promises.stat(file)).size > 20 * 1024 * 1024) continue;
        const b = await fs.promises.readFile(file);
        if (isPicture(b)) return b;
      } catch {}
    }
  }
  // Never a file from anywhere else: the address comes from add-ons and web services, and opening \\server\picture.jpg
  // would make Windows sign in to that server. Kodi has its own copy of every picture it shows, also of local ones.
  return /^https?:\/\//i.test(direct) ? fetchImgBytes(direct) : null;
}

async function kodiResolveCover(item) {
  const art = item.art || {};
  const keys = kodi.type === "audio" ? KODI_ART_AUDIO : KODI_ART_VIDEO;
  const cands = [];
  for (const k of keys) if (art[k]) cands.push(art[k]);
  if (item.thumbnail) cands.push(item.thumbnail);
  if (item.fanart) cands.push(item.fanart);
  const uniq = [...new Set(cands.map(String))];
  const resolveKey = `${kodi.title}\n${uniq.join("\n")}`;
  if (resolveKey === kodiCoverResolveKey) return;
  kodiCoverResolveKey = resolveKey;
  const seq = ++kodiCoverSeq;
  let buf = null;
  let src = "";
  for (const c of uniq) {
    buf = await kodiLoadImage(c);
    if (seq !== kodiCoverSeq) return;
    if (buf) { src = c; break; }
  }
  if (!buf) {
    buf = KODI_PLACEHOLDER;
    src = "placeholder";
  }
  kodiCoverBuf = buf;
  kodiCoverKey = src;
  kodiUploadCover(false);
}

function kodiUploadCover(force) {
  if (!kodiCoverBuf || !wnpWs || !wnpWs.open || !wnpReady || !kodi.addedToWnp) return;
  if (!force && kodi.lastUploadedCover === kodiCoverKey) return;
  kodi.lastUploadedCover = kodiCoverKey;
  const pkt = Buffer.allocUnsafe(4 + kodiCoverBuf.length);
  pkt.writeUInt32LE(KODI_PLAYER_ID, 0);
  kodiCoverBuf.copy(pkt, 4);
  wnpWs.sendBinary(pkt);
}

// --- WebNowPlaying player for Kodi ---
function formatKodiWnp() {
  const sec = Math.max(0, Math.round(kodiEffPos()));
  kodi.lastPushedSec = sec;
  const canSeek = kodi.canSeek && kodi.duration > 0 && !kodi.live ? 1 : 0;
  const vol = kodi.muted ? 0 : Math.max(0, Math.min(100, Math.round(kodi.volume)));
  const fields = [
    KODI_PLAYER_ID,
    kodi.type === "audio" ? "Kodi Music" : "Kodi",
    kodi.title,
    kodi.artist,
    kodi.album,
    "",
    kodi.state,
    sec,
    Math.max(0, Math.round(kodi.duration || 0)),
    vol,
    0,
    kodi.repeat,
    kodi.shuffle ? 1 : 0,
    0, // no rating system in Kodi
    7,
    // play/pause, previous, next, seek, volume, rating (none), repeat, shuffle (off: the widget shows no shuffle for Kodi)
    1, 1, 1, canSeek, 1, 0, 1, 0,
    kodi.createdAt,
    kodi.updatedAt,
    kodi.activeAt,
  ];
  return fields
    .map((v) =>
      typeof v === "string"
        ? v.length === 0 ? String.fromCharCode(1) : v.replaceAll("|", "\\|")
        : v
    )
    .join("|") + "|";
}

function kodiPush() {
  if (!wnpWs || !wnpWs.open || !wnpReady) return;
  if ((kodi.playerid < 0 && Date.now() >= kodi.switchingUntil) || !kodi.title) {
    if (kodi.addedToWnp) {
      wnpWs.sendText(`2 ${KODI_PLAYER_ID}`);
      kodi.addedToWnp = false;
      kodi.lastUploadedCover = "";
    }
    return;
  }
  kodi.updatedAt = Date.now();
  const payload = formatKodiWnp();
  if (!kodi.addedToWnp) {
    kodi.addedToWnp = true;
    wnpWs.sendText(`0 ${KODI_PLAYER_ID} ${payload}`);
    kodiUploadCover(true);
  } else {
    wnpWs.sendText(`1 ${KODI_PLAYER_ID} ${payload}`);
    kodiUploadCover(false);
  }
}

async function kodiSeekTo(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  await kodiCall("Player.Seek", {
    playerid: kodi.playerid,
    value: { time: { hours: Math.floor(s / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60, milliseconds: 0 } },
  });
  kodiSetAnchor(s);
  kodiPush();
}

async function handleKodiWnpEvent(eventId, evType, arg) {
  let ok = true;
  try {
    if (!kodi.alive || kodi.playerid < 0) {
      ok = false;
    } else {
      switch (evType) {
        case 0: {
          const play = parseInt(arg, 10) === 0;
          logLine(`Kodi cmd: ${play ? "play" : "pause"}`);
          kodiSetAnchor(kodiEffPos());
          await kodiCall("Player.PlayPause", { playerid: kodi.playerid, play });
          kodi.state = play ? 0 : 1;
          if (play) {
            kodi.activeAt = Date.now();
            onKodiStartedPlaying();
          }
          kodiPush();
          kodiScheduleRefresh(false, 400);
          break;
        }
        case 1:
          logLine("Kodi cmd: previous");
          if (kodiEffPos() > 3 && kodi.canSeek && kodi.duration > 0) {
            await kodiSeekTo(0);
          } else if (kodiRel.isSeries && kodiRel.prevEp?.open) {
            await kodiRelLaunchItem(kodiRel.prevEp);
          } else {
            const wasInPip = await kodiIsPipActive();
            if (wasInPip) {
              kodi.switchingUntil = Date.now() + 150000;
              kodi.resumePipUntil = Date.now() + 150000;
              await kodiNotifyPipSwitching("Previous episode", "Loading…");
              kodiStartSwitchProgress("Previous episode");
            }
            let moved = false;
            try {
              const ppr = await kodiCall("Player.GetProperties", { playerid: kodi.playerid, properties: ["playlistid", "position"] }, 2000);
              if (Number(ppr?.playlistid) >= 0 && Number(ppr?.position) > 0) {
                await kodiCall("Player.GoTo", { playerid: kodi.playerid, to: "previous" });
                moved = true;
              }
            } catch {}
            if (!moved) {
              await kodiCall("Player.GoTo", { playerid: kodi.playerid, to: "previous" });
            }
          }
          kodiScheduleRefresh(false, 500);
          break;
        case 2: {
          logLine("Kodi cmd: next");
          if (kodiRel.isSeries && kodiRel.epItems[0]?.open) {
            await kodiRelLaunchItem(kodiRel.epItems[0]);
          } else {
            const wasInPip = await kodiIsPipActive();
            if (wasInPip) {
              kodi.switchingUntil = Date.now() + 150000;
              kodi.resumePipUntil = Date.now() + 150000;
              await kodiNotifyPipSwitching("Next episode", "Loading…");
              kodiStartSwitchProgress("Next episode");
            }
            let moved = false;
            try {
              const ppr = await kodiCall("Player.GetProperties", { playerid: kodi.playerid, properties: ["playlistid", "position"] }, 2000);
              const plid = Number(ppr?.playlistid);
              const pos = Number(ppr?.position);
              if (plid >= 0 && pos >= 0) {
                const pli = await kodiCall("Playlist.GetItems", { playlistid: plid, properties: ["file"] }, 2000);
                const total = Array.isArray(pli?.items) ? pli.items.length : 0;
                if (pos + 1 < total) {
                  await kodiCall("Player.GoTo", { playerid: kodi.playerid, to: "next" });
                  moved = true;
                }
              }
            } catch {}
            if (!moved) {
              await kodiCall("Player.GoTo", { playerid: kodi.playerid, to: "next" });
            }
          }
          kodiScheduleRefresh(false, 500);
          break;
        }
        case 3: {
          const sec = parseInt(arg, 10);
          if (Number.isNaN(sec)) ok = false;
          else await kodiSeekTo(sec);
          break;
        }
        case 4: {
          const vol = Math.max(0, Math.min(100, parseInt(arg, 10)));
          if (Number.isNaN(vol)) {
            ok = false;
          } else {
            if (kodi.muted && vol > 0) await kodiCall("Application.SetMute", { mute: false });
            await kodiCall("Application.SetVolume", { volume: vol });
            kodi.volume = vol;
            kodi.muted = false;
            kodiPush();
          }
          break;
        }
        case 6:
          await kodiCall("Player.SetRepeat", { playerid: kodi.playerid, repeat: "cycle" });
          kodiScheduleRefresh(false, 200);
          break;
        case 7: {
          const want = arg === "" ? !kodi.shuffle : (arg === "1" || arg === "true");
          await kodiCall("Player.SetShuffle", { playerid: kodi.playerid, shuffle: want });
          kodi.shuffle = want;
          kodiPush();
          break;
        }
        default:
          ok = false;
      }
    }
  } catch (err) {
    ok = false;
    logLine(`Kodi cmd ${evType} failed: ${err?.message || err}`);
  }
  if (wnpWs && wnpWs.open) wnpWs.sendText(`3 ${eventId} ${ok ? 1 : 2}`);
}

// Kodi started (or resumed) playing: pause YouTube Music so two things never play at once.
function onKodiStartedPlaying() {
  const now = Date.now();
  if (now - kodi.lastAutoPauseMs < 1500) return;
  kodi.lastAutoPauseMs = now;
  if (state.pearAlive) autoPausePear("Kodi").catch(() => {});
}

// Music was started from the widget: pause Kodi if it is playing.
async function pauseKodiForMusic(reason) {
  if (!kodi.alive || kodi.playerid < 0 || kodi.state !== 0) return;
  logLine(`auto-pause Kodi (${reason})`);
  try {
    kodiSetAnchor(kodiEffPos());
    await kodiCall("Player.PlayPause", { playerid: kodi.playerid, play: false }, 3000);
    kodi.state = 1;
    kodiPush();
  } catch {}
}

async function kodiTogglePip() {
  if (!kodi.alive) return "Kodi is not running";
  await kodiExecutePip();
  logLine("Kodi: picture-in-picture toggled from the widget");
  return "OK";
}

connectKodi();

// --- 12. Kodi + Elementum: recommended films/shows & next episode queue (popup + Kodi video playlist) ---
// Metadata & episodes come from Elementum's local daemon (127.0.0.1:65220) with TMDb Helper fallback.
// Recommended movies & similar TV shows come from TMDb Helper, and clicking launches directly in Elementum!
// While watching a TV series, upcoming episodes are also queued into Kodi's video playlist (playlistid 1).
const ELEMENTUM_HOST = process.env.ELEMENTUM_HOST || "127.0.0.1";
const ELEMENTUM_PORT = parseInt(process.env.ELEMENTUM_PORT || "65220", 10);
const KODI_EXE = process.env.KODI_EXE || path.join(process.env.ProgramFiles || "C:\\Program Files", "Kodi", "kodi.exe");
const KODI_HISTORY_FILE = process.env.KODI_HISTORY_FILE || path.join(path.dirname(SELF_FILE), "ytm_kodi_history.json");
const KODI_DB_DIR = process.env.KODI_DB_DIR || path.join(process.env.APPDATA || "", "Kodi", "userdata", "Database");
// Read by the PiP add-on in Kodi (resources/lib/bridge.py)
const KODI_PIP_NEXT_FILE = path.join(process.env.APPDATA || os.homedir(), "Rainmeter", "ytm_kodi_pip_next.txt");
const KODI_PIP_STATUS_FILE = path.join(process.env.APPDATA || os.homedir(), "Rainmeter", "ytm_kodi_pip_status.txt");
const TMDB_API_KEY_ENV = String(process.env.TMDB_API_KEY || "").trim();
const TMDB_API_BASE = (process.env.TMDB_API_BASE || "https://api.themoviedb.org/3").replace(/\/+$/, "");
const KODI_REL_VISIBLE = 7;
const KODI_REL_MAX_REC = 20;
const KODI_REL_MAX_EP = 32;
const KODI_PLAYLIST_PREFILL = 12;
const KODI_TMDBH = "plugin://plugin.video.themoviedb.helper/";
const KODI_ELEMENTUM = "plugin://plugin.video.elementum";
const KODI_DATA_INC = process.env.KODI_DATA_INC || path.join(SKIN_DIR, "@Resources", "KodiData.inc");
const KODI_IMG_DIR = path.join(path.dirname(SELF_FILE), "ytm_kodi_cache");
const KODI_REL_PROPS = ["title", "year", "art", "uniqueid", "rating", "season", "episode", "showtitle", "thumbnail"];
let kodiHistory = [];
const kodiRel = {
  key: "",
  status: "none", // none | loading | ready | empty | error
  isSeries: false,
  tab: "cont", // "ep" | "rec" | "cont" | "search" | "browse"
  offset: 0,
  epItems: [],
  recItems: [],
  contItems: [],
  searchQuery: "",
  searchStatus: "idle", // idle | loading | ready | empty | error
  searchItems: [],
  searchMsg: "", // why there are no results, when nobody could be asked
  searchSeq: 0,
  browseTitle: "",
  browseSub: "",
  browseKind: "poster",
  browseStatus: "idle",
  browseItems: [],
  browseMsg: "",
  browseListPath: "",
  browseStack: [],
  prevEp: null,
  epListPath: "",
  recListPath: "",
  epMsg: "That was the last episode",
  recMsg: "No recommendations for this title",
  headBase: "Kodi",
  subBase: "",
  msg: "Nothing is playing in Kodi",
  seq: 0,
  lastInc: "",
  popupOpenedAt: 0,
  errorAt: 0,
  timer: null,
  refreshTimer: null,
  lastSyncedQueueKey: "",
};

const kodiEnrichCache = { key: "", ts: 0, patch: null };

function elementumGetJson(urlPath, timeoutMs = 4500) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const req = http.get(
      {
        host: ELEMENTUM_HOST,
        port: ELEMENTUM_PORT,
        path: urlPath,
        timeout: timeoutMs,
        headers: { "User-Agent": "plugin.video.elementum" },
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          done(null);
          return;
        }
        const chunks = [];
        let total = 0;
        res.on("data", (c) => {
          total += c.length;
          if (total <= 4 * 1024 * 1024) chunks.push(c);
        });
        res.on("end", () => {
          try {
            const txt = Buffer.concat(chunks).toString("utf8");
            done(txt ? JSON.parse(txt) : null);
          } catch {
            done(null);
          }
        });
        res.on("error", () => done(null));
      }
    );
    req.on("timeout", () => { try { req.destroy(); } catch {} done(null); });
    req.on("error", () => done(null));
  });
}

function parseElementumUrl(raw) {
  const s = String(raw || "");
  let m = s.match(/plugin:\/\/plugin\.video\.elementum\/show\/(\d+)\/season\/(\d+)\/episode\/(\d+)/i);
  if (m) return { kind: "episode", showTmdb: m[1], season: Number(m[2]), episode: Number(m[3]) };
  m = s.match(/plugin:\/\/plugin\.video\.elementum\/library\/play\/show\/(\d+)\/season\/(\d+)\/episode\/(\d+)/i);
  if (m) return { kind: "episode", showTmdb: m[1], season: Number(m[2]), episode: Number(m[3]) };
  m = s.match(/plugin:\/\/plugin\.video\.elementum\/show\/play\/(\d+)\/(\d+)\/(\d+)/i);
  if (m) return { kind: "episode", showTmdb: m[1], season: Number(m[2]), episode: Number(m[3]) };
  m = s.match(/plugin:\/\/plugin\.video\.elementum\/movie\/(?:play\/)?(\d+)/i);
  if (m) return { kind: "movie", movieTmdb: m[1] };
  m = s.match(/plugin:\/\/plugin\.video\.elementum\/library\/play\/movie\/(\d+)/i);
  if (m) return { kind: "movie", movieTmdb: m[1] };
  return null;
}

function elementumEpUrlKey(raw) {
  const p = parseElementumUrl(raw);
  return p && p.kind === "episode" ? `${p.showTmdb}:${p.season}:${p.episode}` : "";
}

function elementumMoviePlayUrl(tmdbId, title, year) {
  const cleanTitle = kodiStrip(title) + (Number(year) > 0 ? ` (${year})` : "");
  const tail = cleanTitle ? `/${encodeURIComponent(cleanTitle)}` : "";
  return `${KODI_ELEMENTUM}/movie/${encodeURIComponent(String(tmdbId))}/play${tail}`;
}

function elementumEpisodePlayUrl(showTmdb, season, episode, showTitle) {
  const s2 = String(season).padStart(2, "0");
  const e2 = String(episode).padStart(2, "0");
  const label = `${kodiStrip(showTitle) || "Show"} S${s2}E${e2}`;
  return `${KODI_ELEMENTUM}/show/${encodeURIComponent(String(showTmdb))}/season/${season}/episode/${episode}/play/${encodeURIComponent(label)}`;
}

function elementumShowSeasonsUrl(showTmdb) {
  return `${KODI_ELEMENTUM}/show/${encodeURIComponent(String(showTmdb))}/seasons`;
}

function elementumSeasonEpisodesUrl(showTmdb, season) {
  return `${KODI_ELEMENTUM}/show/${encodeURIComponent(String(showTmdb))}/season/${season}/episodes`;
}

function normalizeElementumPluginPath(p) {
  const s = String(p || "").trim();
  if (!s) return "";
  if (s.startsWith("plugin://")) return s;
  if (s.startsWith("/")) return `${KODI_ELEMENTUM}${s}`;
  return s;
}

function elementumAutoPlayUrl(rawUrl) {
  const s = normalizeElementumPluginPath(rawUrl);
  if (!s.startsWith("plugin://plugin.video.elementum/")) return s;
  // Elementum's ShowEpisodeLinks & MovieLinks skip DialogSelectLarge ONLY when action == "play" (4 chars).
  // Both /links and /forceplay open the manual torrent-source picker dialog!
  return s.replace(
    /^(plugin:\/\/plugin\.video\.elementum\/(?:movie\/\d+|show\/\d+\/season\/\d+\/episode\/\d+))\/(?:force)?(?:links|play)(\/|$|\?)/i,
    "$1/play$2"
  );
}

function cleanEpisodeTitle(rawTitle, epNum) {
  const t = kodiStrip(rawTitle);
  if (!t) return `Episode ${epNum}`;
  const stripped = t
    .replace(/^(?:S\d+E\d+|\d+x\d+)\s*[-–—.:]?\s*/i, "")
    .replace(/^0*(\d+)\s*[.\-–—:]\s*/, (m, n) => (Number(n) === Number(epNum) ? "" : m))
    .trim();
  return stripped || t;
}

function applyEnrichPatch(item, patch) {
  if (!item || !patch) return;
  if (!item.uniqueid || typeof item.uniqueid !== "object") item.uniqueid = {};
  if (patch.isElementum) item._isElementum = true;
  if (patch.type && (!item.type || item.type === "unknown")) item.type = patch.type;
  if (patch.title && !kodiStrip(item.title)) item.title = patch.title;
  if (patch.year > 0 && !(Number(item.year) > 0)) item.year = patch.year;
  if (patch.showtitle && !kodiStrip(item.showtitle)) item.showtitle = patch.showtitle;
  if (patch.season >= 0 && !(Number(item.season) >= 0)) item.season = patch.season;
  if (patch.episode >= 1 && !(Number(item.episode) >= 1)) item.episode = patch.episode;
  if (patch.movieTmdb) {
    item._elMovieTmdb = String(patch.movieTmdb);
    if (!item.uniqueid.tmdb) item.uniqueid.tmdb = String(patch.movieTmdb);
  }
  if (patch.showTmdb) {
    item._elShowTmdb = String(patch.showTmdb);
    item.uniqueid["tvshow.tmdb"] = String(patch.showTmdb);
  }
  if (patch.imdb && !item.uniqueid.imdb) item.uniqueid.imdb = patch.imdb;
}

async function kodiEnrichFromElementum(item) {
  if (!item || typeof item !== "object") return;
  if (!item.uniqueid || typeof item.uniqueid !== "object") item.uniqueid = {};

  const fileStr = String(item.file || "");
  const parsedFile = parseElementumUrl(fileStr);
  const looksElementum = Boolean(parsedFile) || /plugin\.video\.elementum/i.test(fileStr) || fileStr.includes(`:${ELEMENTUM_PORT}/files/`);
  if (parsedFile) {
    applyEnrichPatch(item, {
      isElementum: true,
      type: parsedFile.kind,
      movieTmdb: parsedFile.movieTmdb || "",
      showTmdb: parsedFile.showTmdb || "",
      season: parsedFile.season,
      episode: parsedFile.episode,
    });
  }

  const needsMore =
    (item.type === "episode" && !item.uniqueid["tvshow.tmdb"]) ||
    (item.type === "movie" && !item.uniqueid.tmdb) ||
    !item.type ||
    item.type === "unknown" ||
    !(Number(item.year) > 0 && item.type === "movie");

  if (!needsMore) return;

  const cacheKey = `${fileStr}|${item.title || item.label || ""}|${item.season ?? ""}|${item.episode ?? ""}`;
  if (kodiEnrichCache.key === cacheKey && kodiEnrichCache.patch && Date.now() - kodiEnrichCache.ts < 60000) {
    applyEnrichPatch(item, kodiEnrichCache.patch);
    return;
  }

  const patch = { isElementum: looksElementum };

  // 1) Kodi VideoPlayer InfoLabels (fast local RPC; catches original plugin:// path & ShowTMDBId on resume!)
  try {
    const lbls = await kodiCall(
      "XBMC.GetInfoLabels",
      {
        labels: [
          "Player.Filenameandpath",
          "VideoPlayer.Title",
          "VideoPlayer.TVShowTitle",
          "VideoPlayer.Season",
          "VideoPlayer.Episode",
          "VideoPlayer.Year",
          "VideoPlayer.UniqueID(tmdb)",
          "VideoPlayer.UniqueID(tvshow.tmdb)",
          "VideoPlayer.UniqueID(imdb)",
          "ListItem.Property(ShowTMDBId)",
        ],
      },
      1800
    );
    if (lbls && typeof lbls === "object") {
      const pFile = parseElementumUrl(lbls["Player.Filenameandpath"]);
      if (pFile) {
        patch.isElementum = true;
        patch.type = pFile.kind;
        if (pFile.movieTmdb) patch.movieTmdb = pFile.movieTmdb;
        if (pFile.showTmdb) patch.showTmdb = pFile.showTmdb;
        if (pFile.season >= 0) patch.season = pFile.season;
        if (pFile.episode >= 1) patch.episode = pFile.episode;
      }
      const tvt = kodiStrip(lbls["VideoPlayer.TVShowTitle"]);
      const sn = parseInt(lbls["VideoPlayer.Season"], 10);
      const en = parseInt(lbls["VideoPlayer.Episode"], 10);
      const yr = parseInt(lbls["VideoPlayer.Year"], 10);
      const vpTitle = kodiStrip(lbls["VideoPlayer.Title"]);
      const stmdb = String(lbls["VideoPlayer.UniqueID(tvshow.tmdb)"] || lbls["ListItem.Property(ShowTMDBId)"] || "").trim();
      const itmdb = String(lbls["VideoPlayer.UniqueID(tmdb)"] || "").trim();
      const imdb = String(lbls["VideoPlayer.UniqueID(imdb)"] || "").trim();
      if (tvt) patch.showtitle = tvt;
      if (sn >= 0 && en >= 1) {
        patch.type = "episode";
        patch.season = sn;
        patch.episode = en;
      }
      if (vpTitle && !patch.title) patch.title = vpTitle;
      if (yr > 1800 && yr < 2200) patch.year = yr;
      if (/^\d+$/.test(stmdb)) patch.showTmdb = stmdb;
      if (/^tt\d+$/.test(imdb)) patch.imdb = imdb;
      if (/^\d+$/.test(itmdb) && patch.type !== "episode" && item.type !== "episode") {
        patch.movieTmdb = itmdb;
      }
    }
  } catch {}

  // 2) Elementum daemon /infolabels (returns exact currently playing movie/episode metadata, even on resume!)
  const stillMissingId =
    ((patch.type === "episode" || item.type === "episode") && !patch.showTmdb && !item.uniqueid["tvshow.tmdb"]) ||
    ((patch.type === "movie" || item.type === "movie") && !patch.movieTmdb && !item.uniqueid.tmdb) ||
    (!patch.type && (!item.type || item.type === "unknown"));

  if (stillMissingId && (looksElementum || patch.isElementum || !item.type || item.type === "unknown")) {
    const elInfo = await elementumGetJson("/infolabels", 1800);
    if (elInfo && typeof elInfo === "object") {
      const info = elInfo.info || elInfo;
      const uids = elInfo.uniqueids || {};
      const props = elInfo.properties || {};
      const mt = String(info.mediatype || info.DBTYPE || "").toLowerCase();
      const showTmdb = String(props.ShowTMDBId || props.showtmdbid || uids["tvshow.tmdb"] || "").trim();
      const tmdb = String(uids.tmdb || "").trim();
      const imdb = String(uids.imdb || info.imdbnumber || "").trim();
      const sn = parseInt(info.season, 10);
      const en = parseInt(info.episode, 10);
      const yr = parseInt(info.year, 10);
      const tvt = kodiStrip(info.tvshowtitle);
      const ttl = kodiStrip(info.title || elInfo.label);
      if (mt === "episode" || (sn >= 0 && en >= 1)) {
        patch.isElementum = true;
        patch.type = "episode";
        if (sn >= 0) patch.season = sn;
        if (en >= 1) patch.episode = en;
        if (tvt) patch.showtitle = tvt;
        if (ttl) patch.title = ttl;
        if (/^\d+$/.test(showTmdb)) patch.showTmdb = showTmdb;
      } else if (mt === "movie" || (/^\d+$/.test(tmdb) && ttl)) {
        patch.isElementum = true;
        patch.type = "movie";
        if (ttl) patch.title = ttl;
        if (yr > 1800 && yr < 2200) patch.year = yr;
        if (/^\d+$/.test(tmdb)) patch.movieTmdb = tmdb;
      }
      if (/^tt\d+$/.test(imdb)) patch.imdb = imdb;
    }
  }

  // 3) If we have /movie/<id> from Elementum but missing year/title on resume, ask Elementum /movie/<id>/infolabels
  const mId = patch.movieTmdb || item._elMovieTmdb;
  if (mId && !(Number(patch.year || item.year) > 0)) {
    const mi = await elementumGetJson(`/movie/${encodeURIComponent(mId)}/infolabels`, 1500);
    const info = mi?.info || mi || {};
    const yr = parseInt(info.year, 10);
    if (yr > 1800 && yr < 2200) patch.year = yr;
    if (kodiStrip(info.title)) patch.title = kodiStrip(info.title);
  }

  applyEnrichPatch(item, patch);
  if (patch.movieTmdb || patch.showTmdb || patch.type) {
    kodiEnrichCache.key = cacheKey;
    kodiEnrichCache.ts = Date.now();
    kodiEnrichCache.patch = patch;
  }
}

function kodiImdb(it) {
  const uid = it?.uniqueid || {};
  for (const v of [uid.imdb, uid.unknown, it?.imdbnumber]) {
    if (typeof v === "string" && /^tt\d+$/.test(v)) return v;
  }
  return "";
}

function kodiRelIsEp(it) {
  if (!(Number(it?.season) >= 0 && Number(it?.episode) >= 1)) return false;
  return it.type === "episode" || Boolean(it._elShowTmdb) || (it.type !== "movie" && !!kodiStrip(it.showtitle));
}

function kodiRelIsMovie(it) {
  return it?.type === "movie" || Boolean(it?._elMovieTmdb) || (it?.type === "unknown" && !kodiRelIsEp(it) && (!!kodiImdb(it) || !!it?.uniqueid?.tmdb));
}

function kodiRelItemKey(it) {
  if (!it || kodi.playerid < 0 || kodi.type !== "video") return "";
  const uid = it.uniqueid || {};
  if (kodiRelIsEp(it)) {
    const show = it._elShowTmdb || uid["tvshow.tmdb"] || uid["tvshow.imdb"] || kodiStrip(it.showtitle);
    if (show) return `ep|${show}|${it.season}|${it.episode}`;
  }
  if (kodiRelIsMovie(it)) return `movie|${it._elMovieTmdb || uid.tmdb || kodiImdb(it) || kodiStrip(it.title)}|${it.year || ""}`;
  return `other|${kodi.title}`;
}

function incEsc(s) {
  return String(s ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\[/g, "(")
    .replace(/\]/g, ")")
    .replace(/#/g, "＃")
    .trim();
}

function refreshKodiPopup(immediate = false) {
  if (kodiRel.refreshTimer) clearTimeout(kodiRel.refreshTimer);
  const go = () => {
    kodiRel.refreshTimer = null;
    if (process.env.YTM_NO_SKIN_WATCH === "1") return;
    try {
      const child = spawn(RAINMETER_EXE, ["!Refresh", "YTMusicTaskbar\\Kodi"], { detached: true, stdio: "ignore", windowsHide: true });
      child.on("error", () => {});
      child.unref();
    } catch {}
  };
  if (immediate) go();
  else kodiRel.refreshTimer = setTimeout(go, 250);
}

function activateKodiPopup() {
  kodiRel.popupOpenedAt = Date.now();
  if (process.env.YTM_NO_SKIN_WATCH === "1") return;
  try {
    const child = spawn(RAINMETER_EXE, ["!ActivateConfig", "YTMusicTaskbar\\Kodi", "Kodi.ini"], { detached: true, stdio: "ignore", windowsHide: true });
    child.on("error", () => {});
    child.unref();
    setTimeout(() => refreshKodiPopup(true), 120);
  } catch {}
}

function closeKodiPopup() {
  if (process.env.YTM_NO_SKIN_WATCH === "1") return;
  try {
    const child = spawn(RAINMETER_EXE, ["!DeactivateConfig", "YTMusicTaskbar\\Kodi"], { detached: true, stdio: "ignore", windowsHide: true });
    child.on("error", () => {});
    child.unref();
  } catch {}
}

function kodiWritePipNextFlag() {
  try {
    if (kodi.alive && kodi.playerid >= 0 && kodi.type === "video" && kodiRel.isSeries && kodiRel.epItems.length > 0) {
      const lbl = kodiRel.epItems[0]?.title || "Next episode";
      fs.writeFileSync(KODI_PIP_NEXT_FILE, `1\n${String(lbl).replace(/[\r\n]+/g, " ").trim()}\n`, "utf8");
    } else {
      try { fs.unlinkSync(KODI_PIP_NEXT_FILE); } catch {}
    }
  } catch {}
}

function kodiRelActiveList() {
  if (kodiRel.tab === "cont") return kodiRel.contItems;
  if (kodiRel.tab === "search") return kodiRel.searchItems;
  if (kodiRel.tab === "browse") return kodiRel.browseItems;
  if (!kodiRel.isSeries) return kodiRel.recItems;
  return kodiRel.tab === "rec" ? kodiRel.recItems : kodiRel.epItems;
}

function kodiRelWriteInc(immediate = false) {
  const tab = kodiRel.tab;
  const isPlayingRel = Boolean(kodiRel.key && !kodiRel.key.startsWith("other|"));
  let viewStatus = kodiRel.status;
  if (tab === "cont") viewStatus = kodiRel.contItems.length > 0 ? "ready" : "empty";
  else if (tab === "search") viewStatus = kodiRel.searchStatus;
  else if (tab === "browse") viewStatus = kodiRel.browseStatus;

  const ready = viewStatus === "ready";
  const showEp =
    (tab === "ep" && kodiRel.isSeries) ||
    (tab === "browse" && kodiRel.browseKind === "still");
  const list = ready ? kodiRelActiveList() : [];
  const total = list.length;
  const maxOff = Math.max(0, total - KODI_REL_VISIBLE);
  if (kodiRel.offset > maxOff) kodiRel.offset = maxOff;
  if (kodiRel.offset < 0) kodiRel.offset = 0;
  const page = list.slice(kodiRel.offset, kodiRel.offset + KODI_REL_VISIBLE);

  let head = kodiRel.headBase;
  let sub = kodiRel.subBase;
  let msg = kodiRel.msg;
  let canOpenAll = 0;

  if (tab === "cont") {
    head = "Continue watching";
    sub = kodiRel.contItems.length > 0 ? "Click to play in PiP" : "";
    msg = "Nothing watched yet, start with Search";
  } else if (tab === "search") {
    head = kodiRel.searchQuery ? `Search: ${kodiRel.searchQuery}` : "Search Elementum";
    sub = total > 0 ? "Click to play or open" : "";
    msg = viewStatus === "loading"
      ? "Searching…"
      : (kodiRel.searchQuery ? kodiRel.searchMsg || `No results for "${kodiRel.searchQuery}"` : "Click the search icon to find a movie or show");
  } else if (tab === "browse") {
    head = kodiRel.browseTitle || "TV show";
    sub = kodiRel.browseSub;
    msg = viewStatus === "loading" ? "Loading…" : kodiRel.browseMsg || "Nothing here yet";
    canOpenAll = kodiRel.browseListPath ? 1 : 0;
  } else if (kodiRel.isSeries) {
    head = showEp ? "Next episodes" : "Recommended shows";
    if (ready && total === 0) msg = showEp ? kodiRel.epMsg : kodiRel.recMsg;
    canOpenAll = (showEp ? kodiRel.epListPath : kodiRel.recListPath) && total > 0 ? 1 : 0;
  } else {
    if (ready && total === 0) msg = kodiRel.recMsg;
    canOpenAll = kodiRel.recListPath && total > 0 ? 1 : 0;
  }
  if (ready && total > KODI_REL_VISIBLE) {
    const a = kodiRel.offset + 1;
    const b = Math.min(total, kodiRel.offset + KODI_REL_VISIBLE);
    // First, because the end of a long line is cut off
    sub = sub ? `${a}–${b} of ${total} • ${sub}` : `${a}–${b} of ${total}`;
  }

  // Up to 3 tabs; the skin shows the count after the name in a quieter color
  const counted = (name, n) => (n > 0 ? `${name} ${n}` : name);
  const slots = [];
  if (tab === "browse") {
    slots.push({ id: "back", lbl: "Back", act: 0 });
    slots.push({ id: "cont", lbl: "Continue", act: 0 });
    slots.push({ id: "search", lbl: "Search", act: 0 });
  } else if (tab === "search") {
    if (kodiRel.isSeries) slots.push({ id: "ep", lbl: counted("Episodes", kodiRel.epItems.length), act: 0 });
    else if (isPlayingRel) slots.push({ id: "rec", lbl: counted("Related", kodiRel.recItems.length), act: 0 });
    slots.push({ id: "search", lbl: counted("Results", kodiRel.searchItems.length), act: 1 });
    slots.push({ id: "cont", lbl: counted("Continue", kodiRel.contItems.length), act: 0 });
  } else if (kodiRel.isSeries) {
    slots.push({ id: "ep", lbl: counted("Episodes", kodiRel.epItems.length), act: tab === "ep" ? 1 : 0 });
    slots.push({ id: "rec", lbl: counted("Related", kodiRel.recItems.length), act: tab === "rec" ? 1 : 0 });
    slots.push({ id: "cont", lbl: "Continue", act: tab === "cont" ? 1 : 0 });
  } else if (isPlayingRel) {
    slots.push({ id: "rec", lbl: counted("Related", kodiRel.recItems.length), act: tab === "rec" ? 1 : 0 });
    slots.push({ id: "cont", lbl: counted("Continue", kodiRel.contItems.length), act: tab === "cont" ? 1 : 0 });
    slots.push({ id: "search", lbl: "Search", act: 0 });
  } else {
    slots.push({ id: "cont", lbl: counted("Continue", kodiRel.contItems.length), act: tab === "cont" ? 1 : 0 });
    slots.push({ id: "search", lbl: "Search", act: 0 });
  }
  while (slots.length < 3) slots.push({ id: "", lbl: "", act: 0, hidden: true });

  const strm = kodiStreamDisplay();

  const lines = [
    "[Variables]",
    `KMode=${viewStatus}`,
    `KEp=${showEp ? 1 : 0}`,
    `KHasTabs=${kodiRel.isSeries ? 1 : 0}`,
    `KTab=${tab === "rec" ? 1 : 0}`,
    `KEpTabAct=${tab === "ep" ? 1 : 0}`,
    `KRecTabAct=${tab === "rec" ? 1 : 0}`,
    `KEpCount=${kodiRel.epItems.length}`,
    `KRecCount=${kodiRel.recItems.length}`,
    `KContCount=${kodiRel.contItems.length}`,
    `KCanOpenAll=${canOpenAll}`,
    `KSlot1Vis=${slots[0].hidden ? 0 : 1}`,
    `KSlot1Id=${slots[0].id}`,
    `KSlot1Lbl=${incEsc(slots[0].lbl)}`,
    `KSlot1Act=${slots[0].act}`,
    `KSlot2Vis=${slots[1].hidden ? 0 : 1}`,
    `KSlot2Id=${slots[1].id}`,
    `KSlot2Lbl=${incEsc(slots[1].lbl)}`,
    `KSlot2Act=${slots[1].act}`,
    `KSlot3Vis=${slots[2].hidden ? 0 : 1}`,
    `KSlot3Id=${slots[2].id}`,
    `KSlot3Lbl=${incEsc(slots[2].lbl)}`,
    `KSlot3Act=${slots[2].act}`,
    `KHasStreams=${strm.hasStreams}`,
    `KAudioLbl=${incEsc(strm.audioLbl)}`,
    `KAudioTip=${incEsc(strm.audioTip)}`,
    `KAudioAct=${strm.audioAct}`,
    `KSubLbl=${incEsc(strm.subLbl)}`,
    `KSubTip=${incEsc(strm.subTip)}`,
    `KSubAct=${strm.subAct}`,
    `KHead=${incEsc(head)}`,
    `KSub=${incEsc(sub)}`,
    `KMsg=${incEsc(msg)}`,
    `KCount=${page.length}`,
    `KTotal=${total}`,
    `KCanUp=${kodiRel.offset > 0 ? 1 : 0}`,
    `KCanDown=${kodiRel.offset + KODI_REL_VISIBLE < total ? 1 : 0}`,
  ];
  for (let i = 0; i < KODI_REL_VISIBLE; i++) {
    const x = page[i] || null;
    lines.push(`KT${i}=${incEsc(x?.title)}`, `KS${i}=${incEsc(x?.sub)}`, `KI${i}=${x?.img || ""}`);
  }
  const text = lines.join("\r\n") + "\r\n";
  kodiWritePipNextFlag();
  if (text === kodiRel.lastInc && !immediate) return;
  kodiRel.lastInc = text;
  try {
    const tmp = KODI_DATA_INC + ".tmp";
    fs.writeFileSync(tmp, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]));
    fs.renameSync(tmp, KODI_DATA_INC);
  } catch (err) {
    try {
      fs.writeFileSync(KODI_DATA_INC, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]));
    } catch (err2) {
      kodiLogError(`KodiData.inc not written: ${err2?.message || err?.message || err}`);
      return;
    }
  }
  if (immediate || Date.now() - kodiRel.popupOpenedAt < 10 * 60 * 1000) refreshKodiPopup(immediate);
}

function kodiRelSet(patch, immediate = false) {
  Object.assign(kodiRel, patch);
  kodiRelWriteInc(immediate);
}

function kodiRelBrowseBack() {
  kodiRel.popupOpenedAt = Date.now();
  const prev = kodiRel.browseStack.pop();
  if (prev) {
    kodiRel.tab = prev.tab;
    kodiRel.offset = prev.offset || 0;
    kodiRel.browseTitle = prev.browseTitle || "";
    kodiRel.browseSub = prev.browseSub || "";
    kodiRel.browseKind = prev.browseKind || "poster";
    kodiRel.browseStatus = prev.browseStatus || "ready";
    kodiRel.browseItems = prev.browseItems || [];
    kodiRel.browseListPath = prev.browseListPath || "";
  } else {
    kodiRel.tab = kodiRel.searchItems.length > 0 ? "search" : "cont";
    kodiRel.offset = 0;
  }
  kodiRelWriteInc(true);
}

function kodiRelSetTab(tab) {
  kodiRel.popupOpenedAt = Date.now();
  if (tab === "back") {
    kodiRelBrowseBack();
    return;
  }
  if (tab === "search") {
    if (kodiRel.searchItems.length === 0 || kodiRel.tab === "search") {
      kodiLaunchSearchPrompt();
      return;
    }
    kodiRel.tab = "search";
    kodiRel.offset = 0;
    kodiRelWriteInc(true);
    return;
  }
  if (tab === "cont") {
    kodiRel.tab = "cont";
    kodiRel.offset = 0;
    kodiHistoryRefreshFromDb().catch(() => {});
    kodiRelWriteInc(true);
    return;
  }
  if (tab === "rec") {
    if (!kodiRel.key || kodiRel.key.startsWith("other|")) return;
    kodiRel.tab = "rec";
    kodiRel.offset = 0;
    kodiRelWriteInc(true);
    return;
  }
  if (tab === "ep") {
    if (!kodiRel.isSeries) return;
    kodiRel.tab = "ep";
    kodiRel.offset = 0;
    kodiRelWriteInc(true);
  }
}

function kodiRelScroll(delta) {
  kodiRel.popupOpenedAt = Date.now();
  const list = kodiRelActiveList();
  const maxOff = Math.max(0, list.length - KODI_REL_VISIBLE);
  const next = Math.max(0, Math.min(maxOff, kodiRel.offset + delta));
  if (next === kodiRel.offset) return;
  kodiRel.offset = next;
  kodiRelWriteInc(true);
}

function kodiRelOnItem() {
  const key = kodiRelItemKey(kodi.rawItem);
  if (key === kodiRel.key) return;
  kodiRel.key = key;
  const seq = ++kodiRel.seq;
  if (kodiRel.timer) { clearTimeout(kodiRel.timer); kodiRel.timer = null; }
  if (!key) {
    const keepBrowse = kodiRel.tab === "search" || kodiRel.tab === "browse";
    kodiRelSet({
      status: "none", isSeries: false, tab: keepBrowse ? kodiRel.tab : "cont", offset: keepBrowse ? kodiRel.offset : 0,
      headBase: "Kodi", subBase: "", msg: "Nothing is playing in Kodi",
      epItems: [], recItems: [], prevEp: null, epListPath: "", recListPath: "",
      lastSyncedQueueKey: "",
    });
    return;
  }
  if (key.startsWith("other|")) {
    kodiRelSet({
      status: "empty", isSeries: false, tab: "rec", offset: 0,
      headBase: "Recommended movies", subBase: kodi.title, msg: "No recommendations for this title",
      epItems: [], recItems: [], prevEp: null, epListPath: "", recListPath: "",
    });
    return;
  }
  const it = kodi.rawItem;
  const isSeries = kodiRelIsEp(it);
  const showTitle = kodiStrip(it.showtitle) || "TV show";
  kodiRelSet({
    status: "loading",
    isSeries,
    tab: isSeries ? "ep" : "rec",
    offset: 0,
    headBase: isSeries ? "Next episodes" : "Recommended movies",
    subBase: isSeries ? `${showTitle} • Season ${it.season}` : `Similar to ${kodi.title}`,
    msg: "Searching Elementum…",
    epItems: [],
    recItems: [],
    prevEp: null,
    epListPath: "",
    recListPath: "",
  });
  kodiRel.timer = setTimeout(() => {
    kodiRel.timer = null;
    kodiRelFetch(seq).catch((err) => {
      if (seq !== kodiRel.seq) return;
      kodiLogError(`Kodi suggestions failed: ${err?.message || err}`);
      kodiRel.errorAt = Date.now();
      kodiRelSet({ status: "error", msg: "Failed to load recommendations" });
    });
  }, 1500);
}

async function kodiRelGetDir(dir) {
  const r = await kodiCall("Files.GetDirectory", { directory: dir, media: "video", properties: KODI_REL_PROPS }, 30000);
  return Array.isArray(r?.files) ? r.files : [];
}

async function kodiRelMovies(it) {
  const uid = it.uniqueid || {};
  const tmdb = it._elMovieTmdb || uid.tmdb || "";
  const imdb = kodiImdb(it);
  const title = kodiStrip(it.title);
  const idp = tmdb
    ? `tmdb_id=${encodeURIComponent(tmdb)}`
    : imdb
      ? `imdb_id=${imdb}`
      : title
        ? `query=${encodeURIComponent(title)}${Number(it.year) > 0 ? `&year=${it.year}` : ""}`
        : "";
  if (!idp) return null;
  let listPath = `${KODI_TMDBH}?info=recommendations&tmdb_type=movie&${idp}`;
  let files = await kodiRelGetDir(listPath).catch(() => []);
  if (files.length < 5) {
    const origLen = files.length;
    const similar = `${KODI_TMDBH}?info=similar&tmdb_type=movie&${idp}`;
    const more = await kodiRelGetDir(similar).catch(() => []);
    if (more.length > 0) {
      files = [...files, ...more];
      if (origLen === 0) listPath = similar;
    }
  }
  const items = [];
  const seen = new Set([String(tmdb || "")]);
  for (const f of files) {
    const id = String(f.uniqueid?.tmdb || "");
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const t = kodiStrip(f.title || f.label);
    if (!t) continue;
    if (t.toLowerCase() === title.toLowerCase() && (!Number(it.year) || Number(f.year) === Number(it.year))) continue;
    const bits = [];
    if (Number(f.year) > 0) bits.push(String(f.year));
    if (Number(f.rating) > 0) bits.push(`★ ${Number(f.rating).toFixed(1)}`);
    items.push({
      title: t,
      sub: bits.join(" • "),
      art: f.art?.poster || f.art?.thumb || f.thumbnail || "",
      kind: "poster",
      action: "play",
      open: elementumMoviePlayUrl(id, t, f.year),
    });
    if (items.length >= KODI_REL_MAX_REC) break;
  }
  return { recItems: items, recListPath: listPath, recMsg: "No recommendations for this movie" };
}

async function kodiRelShowsRecommended(showTmdb, showImdb, showTitle) {
  const idp = showTmdb
    ? `tmdb_id=${encodeURIComponent(showTmdb)}`
    : showImdb
      ? `imdb_id=${showImdb}`
      : showTitle
        ? `query=${encodeURIComponent(showTitle)}`
        : "";
  if (!idp) return { items: [], listPath: "" };
  let listPath = `${KODI_TMDBH}?info=recommendations&tmdb_type=tv&${idp}`;
  let files = await kodiRelGetDir(listPath).catch(() => []);
  if (files.length < 5) {
    const similar = `${KODI_TMDBH}?info=similar&tmdb_type=tv&${idp}`;
    const more = await kodiRelGetDir(similar).catch(() => []);
    if (more.length > 0) files = [...files, ...more];
  }
  const items = [];
  const seen = new Set([String(showTmdb || "")]);
  for (const f of files) {
    const id = String(f.uniqueid?.tmdb || "");
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const t = kodiStrip(f.title || f.label);
    if (!t) continue;
    if (showTitle && t.toLowerCase() === showTitle.toLowerCase()) continue;
    const bits = [];
    if (Number(f.year) > 0) bits.push(String(f.year));
    if (Number(f.rating) > 0) bits.push(`★ ${Number(f.rating).toFixed(1)}`);
    items.push({
      title: t,
      sub: bits.join(" • "),
      art: f.art?.poster || f.art?.thumb || f.thumbnail || "",
      kind: "poster",
      action: "dir",
      open: elementumShowSeasonsUrl(id),
    });
    if (items.length >= KODI_REL_MAX_REC) break;
  }
  return { items, listPath };
}

async function elementumFetchSeasonEpisodes(showTmdb, season) {
  if (!showTmdb || !(season >= 0)) return null;
  const data = await elementumGetJson(`/show/${encodeURIComponent(showTmdb)}/season/${season}/episodes`, 10000);
  if (!data || !Array.isArray(data.items)) return null;
  const out = [];
  for (const x of data.items) {
    const info = x.info || {};
    const sn = Number(info.season);
    const en = Number(info.episode);
    if (!(sn === season && en >= 1)) continue;
    const pathUrl = elementumAutoPlayUrl(x.path);
    if (!pathUrl || !pathUrl.startsWith("plugin://plugin.video.elementum/")) continue;
    const art = x.art || {};
    out.push({
      season: sn,
      episode: en,
      title: cleanEpisodeTitle(info.title || x.label || info.originaltitle, en),
      art: art.thumb || art.fanart || art.poster || x.thumbnail || "",
      open: pathUrl,
      showTmdb: String(showTmdb),
    });
  }
  out.sort((a, b) => a.episode - b.episode);
  return out;
}

async function kodiRelEpisodes(it) {
  const uid = it.uniqueid || {};
  const s = Number(it.season);
  const e = Number(it.episode);
  const showTitle = kodiStrip(it.showtitle);
  const showImdb = typeof uid["tvshow.imdb"] === "string" && /^tt\d+$/.test(uid["tvshow.imdb"]) ? uid["tvshow.imdb"] : "";
  let showTmdb = String(it._elShowTmdb || uid["tvshow.tmdb"] || "").trim();
  if (!/^\d+$/.test(showTmdb)) showTmdb = "";

  if (!(s >= 0)) return null;

  const epItems = [];
  let prevEp = null;
  let epListPath = "";
  let fromElementum = false;

  // 1) Preferred: fetch episodes directly from Elementum daemon (instant, localized, exact Elementum /links or /play URLs!)
  if (showTmdb) {
    const curSeasonEps = await elementumFetchSeasonEpisodes(showTmdb, s);
    if (curSeasonEps && curSeasonEps.length) {
      fromElementum = true;
      epListPath = elementumSeasonEpisodesUrl(showTmdb, s);
      const prevCand = curSeasonEps.filter((x) => x.episode < e).pop();
      if (prevCand) {
        prevEp = {
          title: `S${String(s).padStart(2, "0")}E${String(prevCand.episode).padStart(2, "0")} • ${prevCand.title}`,
          action: "play",
          open: prevCand.open,
        };
      }
      for (const x of curSeasonEps) {
        if (x.episode <= e) continue;
        if (epItems.length >= KODI_REL_MAX_EP) break;
        epItems.push({
          title: `${x.episode}. ${x.title}`,
          sub: `S${String(s).padStart(2, "0")}E${String(x.episode).padStart(2, "0")}`,
          art: x.art,
          kind: "still",
          action: "play",
          open: x.open,
        });
      }
      if (epItems.length < KODI_REL_MAX_EP) {
        const nextSeasonEps = await elementumFetchSeasonEpisodes(showTmdb, s + 1);
        if (nextSeasonEps && nextSeasonEps.length) {
          for (const x of nextSeasonEps) {
            if (epItems.length >= KODI_REL_MAX_EP) break;
            epItems.push({
              title: `${x.episode}. ${x.title}`,
              sub: `S${String(s + 1).padStart(2, "0")}E${String(x.episode).padStart(2, "0")} • Next season`,
              art: x.art,
              kind: "still",
              action: "play",
              open: x.open,
            });
          }
        }
      }
    }
  }

  // 2) Fallback via TMDb Helper (if showTmdb was unknown or Elementum daemon didn't respond)
  if (epItems.length === 0) {
    const idp = showTmdb
      ? `tmdb_id=${encodeURIComponent(showTmdb)}`
      : showImdb
        ? `imdb_id=${showImdb}`
        : showTitle
          ? `query=${encodeURIComponent(showTitle)}`
          : "";
    if (idp) {
      const tmdbEpList = `${KODI_TMDBH}?info=episodes&tmdb_type=tv&${idp}&season=${s}`;
      const addTmdb = (files, season, after) => {
        const list = files
          .filter((f) => Number(f.season) === season && Number(f.episode) >= 1)
          .sort((a, b) => Number(a.episode) - Number(b.episode));
        for (const f of list) {
          const foundShow = String(f.uniqueid?.["tvshow.tmdb"] || "").trim();
          if (!showTmdb && /^\d+$/.test(foundShow)) showTmdb = foundShow;
        }
        if (season === s && !prevEp) {
          const p = list.filter((f) => Number(f.episode) < e).pop();
          if (p && showTmdb) {
            prevEp = {
              title: `${p.episode}. ${kodiStrip(p.title || p.label)}`,
              action: "play",
              open: elementumEpisodePlayUrl(showTmdb, season, Number(p.episode), showTitle),
            };
          }
        }
        for (const f of list) {
          if (Number(f.episode) <= after) continue;
          if (epItems.length >= KODI_REL_MAX_EP) break;
          const sid = String(f.uniqueid?.["tvshow.tmdb"] || showTmdb || "").trim();
          const epNum = Number(f.episode);
          const t = cleanEpisodeTitle(f.title || f.label, epNum);
          epItems.push({
            title: `${epNum}. ${t}`,
            sub: `S${String(season).padStart(2, "0")}E${String(epNum).padStart(2, "0")}${season !== s ? " • Next season" : ""}`,
            art: f.art?.thumb || f.thumbnail || f.art?.["tvshow.fanart"] || "",
            kind: "still",
            action: sid ? "play" : "dir",
            open: sid
              ? elementumEpisodePlayUrl(sid, season, epNum, showTitle)
              : `${KODI_TMDBH}?info=episodes&tmdb_type=tv&${idp}&season=${season}`,
          });
        }
      };
      addTmdb(await kodiRelGetDir(tmdbEpList).catch(() => []), s, e);
      if (epItems.length < KODI_REL_MAX_EP) {
        addTmdb(await kodiRelGetDir(`${KODI_TMDBH}?info=episodes&tmdb_type=tv&${idp}&season=${s + 1}`).catch(() => []), s + 1, 0);
      }
      epListPath = showTmdb ? elementumSeasonEpisodesUrl(showTmdb, s) : tmdbEpList;
    }
  }

  // 3) Also fetch recommended similar TV shows (for the Related tab)
  const rec = await kodiRelShowsRecommended(showTmdb, showImdb, showTitle);

  return {
    showTmdb,
    fromElementum,
    epItems,
    prevEp,
    epListPath,
    recItems: rec.items,
    recListPath: rec.listPath,
    epMsg: "That was the last episode",
    recMsg: "No recommended shows for this title",
  };
}

async function kodiSyncSeriesPlaylist(queueKey, showTmdb, nextEps) {
  if (!kodi.alive || kodi.playerid < 0 || kodi.type !== "video") return;
  if (!showTmdb || !Array.isArray(nextEps) || nextEps.length === 0) return;
  if (kodiRel.lastSyncedQueueKey === queueKey) return;
  kodiRel.lastSyncedQueueKey = queueKey;

  const toAdd = nextEps.filter((x) => x.action === "play" && x.open?.startsWith("plugin://plugin.video.elementum/")).slice(0, KODI_PLAYLIST_PREFILL);
  if (!toAdd.length) return;

  const curItem = kodi.rawItem || {};
  const curEpKey = (Number(curItem.season) >= 0 && Number(curItem.episode) >= 1)
    ? `${showTmdb}:${Number(curItem.season)}:${Number(curItem.episode)}`
    : "";

  try {
    const [pProps, plRes] = await Promise.all([
      kodiCall("Player.GetProperties", { playerid: kodi.playerid, properties: ["playlistid", "position"] }, 2500),
      kodiCall("Playlist.GetItems", { playlistid: 1, properties: ["file"] }, 2500).catch(() => ({ items: [] })),
    ]);
    let existing = Array.isArray(plRes?.items) ? plRes.items : [];
    const onVideoPlaylist = Number(pProps?.playlistid) === 1 && Number(pProps?.position) >= 0;
    let curIdx = onVideoPlaylist ? Number(pProps.position) : -1;
    if (curIdx < 0 && curEpKey) {
      curIdx = existing.findIndex((ex) => elementumEpUrlKey(ex?.file) === curEpKey);
    }

    let hasSameShow = false;
    for (const ex of existing) {
      const k = elementumEpUrlKey(ex?.file);
      if (k && k.startsWith(`${showTmdb}:`)) hasSameShow = true;
    }

    // If Kodi is not playing from playlist 1 and playlist 1 holds stale items from another show, clear it first
    if (!onVideoPlaylist && existing.length > 0 && !hasSameShow) {
      await kodiCall("Playlist.Clear", { playlistid: 1 }, 2000).catch(() => {});
      existing = [];
      curIdx = -1;
    } else if (existing.length > 0) {
      // Upgrade any upcoming non-/play/ entries (e.g. old /links/ or /forceplay/ entries) so auto-next picks the best stream directly
      const removePos = [];
      for (let idx = Math.max(0, curIdx + 1); idx < existing.length; idx++) {
        const f = String(existing[idx]?.file || "");
        const k = elementumEpUrlKey(f);
        if (k && k.startsWith(`${showTmdb}:`) && !/\/play(\/|$|\?)/i.test(f)) {
          removePos.push(idx);
        }
      }
      for (let r = removePos.length - 1; r >= 0; r--) {
        await kodiCall("Playlist.Remove", { playlistid: 1, position: removePos[r] }, 3000).catch(() => {});
        existing.splice(removePos[r], 1);
      }
    }

    const existingKeys = new Set();
    for (const ex of existing) {
      const k = elementumEpUrlKey(ex?.file);
      if (k) existingKeys.add(k);
    }
    let added = 0;
    for (const ep of toAdd) {
      const k = elementumEpUrlKey(ep.open);
      if (k && existingKeys.has(k)) continue;
      await kodiCall("Playlist.Add", { playlistid: 1, item: { file: ep.open } }, 2500);
      if (k) existingKeys.add(k);
      added++;
    }
    if (added > 0) {
      logLine(`Kodi queue: added ${added} next Elementum episode(s) to playlist 1 (show tmdb=${showTmdb})`);
    }
  } catch (err) {
    kodiLogError(`Kodi playlist sync failed: ${err?.message || err}`);
  }
}

function kodiSmallTmdb(art, kind) {
  let u = String(art || "");
  if (u.startsWith("image://")) {
    u = u.slice(8).replace(/\/$/, "");
    try { u = decodeURIComponent(u); } catch {}
  }
  const m = u.match(/^https?:\/\/image\.tmdb\.org\/t\/p\/[^/]+\/(.+)$/i);
  return m ? `https://image.tmdb.org/t/p/${kind === "still" ? "w300" : "w185"}/${m[1]}` : "";
}

async function kodiRelImages(items, seq) {
  try { await fs.promises.mkdir(KODI_IMG_DIR, { recursive: true }); } catch {}
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const x = items[next++];
      x.img = "";
      if (!x.art) continue;
      const base = path.join(KODI_IMG_DIR, kodiCrc(`${x.kind}|${x.art}`));
      let found = "";
      for (const ext of [".jpg", ".png"]) {
        try { await fs.promises.access(base + ext); found = base + ext; break; } catch {}
      }
      if (found) { x.img = found; continue; }
      const small = kodiSmallTmdb(x.art, x.kind);
      let buf = small ? await fetchImgBytes(small) : null;
      if (!buf) buf = await kodiLoadImage(x.art);
      if (seq !== kodiRel.seq) return;
      if (!buf) continue;
      const file = base + (buf[0] === 0x89 ? ".png" : ".jpg");
      try {
        await fs.promises.writeFile(file, buf);
        x.img = file;
      } catch {}
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  kodiRelTrimCache();
}

function kodiRelTrimCache() {
  try {
    const files = fs.readdirSync(KODI_IMG_DIR)
      .map((n) => ({ f: path.join(KODI_IMG_DIR, n), t: fs.statSync(path.join(KODI_IMG_DIR, n)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    for (const x of files.slice(300)) fs.unlinkSync(x.f);
  } catch {}
}

async function kodiRelFetch(seq) {
  const it = kodi.rawItem || {};
  const t0 = Date.now();
  const isEp = kodiRelIsEp(it);
  const res = isEp ? await kodiRelEpisodes(it) : kodiRelIsMovie(it) ? await kodiRelMovies(it) : null;
  if (seq !== kodiRel.seq) return;
  if (!res) {
    kodiRelSet({ status: "empty", epItems: [], recItems: [], msg: "No recommendations for this title" });
    logLine(`Kodi suggestions: none for "${kodi.title}"`);
    return;
  }

  const epItems = res.epItems || [];
  const recItems = res.recItems || [];
  if (!epItems.length && !recItems.length) {
    kodiRelSet({
      status: "empty",
      epItems: [],
      recItems: [],
      prevEp: res.prevEp || null,
      epListPath: res.epListPath || "",
      recListPath: res.recListPath || "",
      epMsg: res.epMsg || "That was the last episode",
      recMsg: res.recMsg || "No recommendations for this title",
      msg: isEp ? (res.epMsg || "That was the last episode") : (res.recMsg || "No recommendations for this title"),
    });
    logLine(`Kodi suggestions: empty for "${kodi.title}"`);
    return;
  }

  // Queue upcoming episodes in Kodi's video playlist when watching a series in Elementum
  if (isEp && epItems.length > 0 && res.showTmdb && (it._isElementum || res.fromElementum)) {
    kodiSyncSeriesPlaylist(kodiRel.key, res.showTmdb, epItems).catch(() => {});
    kodiHistoryAttachNextEp(res.showTmdb, epItems[0]);
  }

  // Fetch thumbnails for first page first, then background-fill remaining thumbnails
  const firstBatch = [...epItems.slice(0, KODI_REL_VISIBLE), ...recItems.slice(0, KODI_REL_VISIBLE)];
  await kodiRelImages(firstBatch, seq);
  if (seq !== kodiRel.seq) return;

  // This takes a few seconds. Whoever has opened another tab meanwhile stays there.
  const stillFirstTab = kodiRel.tab === (isEp ? "ep" : "rec");
  kodiRelSet({
    status: "ready",
    ...(stillFirstTab ? { tab: isEp && epItems.length > 0 ? "ep" : "rec", offset: 0 } : {}),
    epItems,
    recItems,
    prevEp: res.prevEp || null,
    epListPath: res.epListPath || "",
    recListPath: res.recListPath || "",
    epMsg: res.epMsg || "That was the last episode",
    recMsg: res.recMsg || "No recommended shows",
    msg: "",
  });
  logLine(`Kodi Elementum suggestions: ${epItems.length} next episodes, ${recItems.length} recommended for "${kodi.title}" (${Date.now() - t0} ms)`);

  const restBatch = [...epItems.slice(KODI_REL_VISIBLE), ...recItems.slice(KODI_REL_VISIBLE)];
  if (restBatch.length > 0) {
    kodiRelImages(restBatch, seq)
      .then(() => {
        if (seq === kodiRel.seq) kodiRelWriteInc(false);
      })
      .catch(() => {});
  }
}


function kodiWritePipStatus(title, sub) {
  try {
    const deadline = Math.floor((kodi.switchingUntil || (Date.now() + 150000)) / 1000);
    fs.writeFileSync(KODI_PIP_STATUS_FILE, `${cleanField(title)}\n${cleanField(sub)}\n${deadline}\n`, "utf8");
  } catch {}
}

function kodiFormatRate(bps) {
  const n = Number(bps) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB/s`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB/s`;
  return "";
}

function kodiStopSwitchProgress() {
  if (kodi.switchPollTimer) {
    clearInterval(kodi.switchPollTimer);
    kodi.switchPollTimer = null;
  }
  kodi.switchingLabel = "";
  kodi.switchingStartAt = 0;
  try { fs.unlinkSync(KODI_PIP_STATUS_FILE); } catch {}
}

function kodiStartSwitchProgress(label) {
  if (kodi.switchPollTimer) {
    clearInterval(kodi.switchPollTimer);
    kodi.switchPollTimer = null;
  }
  const cleanLabel = String(label || "Next episode").trim();
  kodi.switchingLabel = cleanLabel;
  kodi.switchingStartAt = Date.now();
  kodi.title = `Loading: ${cleanLabel}`;
  kodi.artist = "Finding sources in Elementum…";
  kodi.state = 1;
  kodi.duration = 0;
  kodiSetAnchor(0);
  kodiPush();
  kodiWritePipStatus(cleanLabel, "Finding sources in Elementum…");

  kodi.switchPollTimer = setInterval(async () => {
    if (!kodi.alive || !kodi.switchingLabel || Date.now() >= kodi.switchingUntil) {
      kodiStopSwitchProgress();
      return;
    }
    const elapsedSec = Math.max(1, Math.floor((Date.now() - kodi.switchingStartAt) / 1000));
    let sub = `Finding sources in Elementum… (${elapsedSec} s)`;
    try {
      const list = await elementumGetJson("/torrents/list", 2000);
      if (Array.isArray(list) && list.length > 0) {
        const minAdded = Math.floor(kodi.switchingStartAt / 1000) - 5;
        const fresh = list.find((t) => t && (!kodi.switchPrevIds.has(String(t.id || "")) || Number(t.added_time) >= minAdded));
        if (fresh) {
          const st = String(fresh.status || "Buffering").trim();
          const pct = Math.max(0, Math.min(100, Math.round(Number(fresh.progress) || 0)));
          const rate = kodiFormatRate(fresh.download_rate);
          const bits = [`${st} ${pct}%`];
          if (rate) bits.push(rate);
          if (Number(fresh.seeders) > 0) bits.push(`${fresh.seeders} ${Number(fresh.seeders) === 1 ? "seed" : "seeds"}`);
          sub = bits.join(" • ");
        }
      }
    } catch {}
    if (!kodi.switchingLabel || Date.now() >= kodi.switchingUntil) return;
    kodi.title = `Loading: ${cleanLabel}`;
    kodi.artist = sub;
    kodi.state = 1;
    kodiPush();
    kodiWritePipStatus(cleanLabel, sub);
  }, 1200);
}

async function kodiNotifyPipSwitching(label, sub) {
  kodiWritePipStatus(label || "Loading…", sub || "Finding sources in Elementum…");
  try {
    const addonId = await kodiExecutePip(
      ["switching", String(label || "Loading…"), String(sub || "Finding sources in Elementum…")],
      4000,
      true
    );
    // Kodi 21 JSON-RPC returns "OK" before default.py finishes setting Home properties (~200-400ms);
    // confirm the property is actually set before calling Player.Stop so onPlayBackStopped never races it!
    const t0 = Date.now();
    const prop = `Window(Home).Property(${addonId}.switching)`;
    while (Date.now() - t0 < 1200) {
      try {
        const r = await kodiCall("XBMC.GetInfoLabels", { labels: [prop] }, 1500);
        if (r && String(Object.values(r)[0] || "").trim()) return true;
      } catch {}
      await sleep(70);
    }
  } catch {}
  return false;
}

async function kodiClearPipSwitching() {
  try {
    await kodiExecutePip(["clear_switching"], 2500, false);
  } catch {}
}

async function kodiIsPipActive() {
  let checked = false;
  for (const addonId of KODI_PIP_ADDON_IDS) {
    try {
      const r = await kodiCall("XBMC.GetInfoLabels", { labels: [`Window(Home).Property(${addonId}.active)`] }, 2500);
      checked = true;
      if (r && String(Object.values(r)[0] || "") === "1") {
        kodi.wasPip = true;
        return true;
      }
    } catch {}
  }
  if (checked) kodi.wasPip = false;
  return kodi.wasPip;
}

async function kodiRestorePipIfWanted() {
  if (!kodi.alive || Date.now() >= kodi.resumePipUntil) return;
  const deadline = kodi.resumePipUntil;
  kodi.resumePipUntil = 0;
  const delays = [450, 900, 1400, 2000];
  for (let attempt = 0; attempt < delays.length; attempt++) {
    await sleep(delays[attempt]);
    if (!kodi.alive || kodi.playerid < 0 || kodi.type !== "video" || Date.now() > deadline) return;
    if (await kodiIsPipActive()) return;
    try {
      await kodiExecutePip(["enter"], 4000);
      await sleep(300);
      if (await kodiIsPipActive()) {
        kodi.wasPip = true;
        logLine(`Kodi: PiP automatically restored for next video${attempt > 0 ? ` (attempt ${attempt + 1})` : ""}`);
        return;
      }
    } catch (err) {
      logLine(`Kodi: PiP auto-restore failed: ${err?.message || err}`);
    }
  }
}

// The search box and the window helper are one script next to this file; the tests put their own folder here
function kodiHelperScript() {
  const dir = process.env.YTM_HELPER_DIR || (process.env.YTM_NO_SKIN_WATCH === "1" ? "" : path.dirname(SELF_FILE));
  if (!dir) return "";
  const ps1 = path.join(dir, "ytm_kodi_search.ps1");
  if (fs.existsSync(ps1)) return ps1;
  logLine(`Kodi search box: ${ps1} is missing`);
  return "";
}

// Shows Kodi's window, also when it is minimized
function kodiActivateWindow() {
  const ps1 = kodiHelperScript();
  if (ps1) startPowerShell("Kodi to the front", ["-NonInteractive", "-File", ps1, "-Front", path.basename(KODI_EXE, ".exe")]);
}

async function kodiLeavePipIfActive() {
  if (await kodiIsPipActive()) {
    try {
      await kodiExecutePip();
      await sleep(700);
      kodi.wasPip = false;
    } catch {}
  }
}

// --- 12b. Continue Watching (ytm_kodi_history.json + MyVideos*.db), Elementum Search & Auto-PiP Launch ---
function readSettingsIncText() {
  const f = process.env.YTM_SETTINGS_INC || path.join(SKIN_DIR, "@Resources", "Settings.inc");
  try {
    const buf = fs.readFileSync(f);
    if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return buf.subarray(2).toString("utf16le");
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.subarray(3).toString("utf8");
    return buf.toString("utf8");
  } catch {
    return "";
  }
}

function getTmdbApiKey() {
  if (TMDB_API_KEY_ENV) return TMDB_API_KEY_ENV;
  const raw = readSettingsIncText();
  const m = raw.match(/^\s*TmdbApiKey\s*=\s*([^\r\n;]+)/m);
  return m ? m[1].trim() : "";
}

async function tmdbGetJson(apiPath, timeoutMs = 6000) {
  try {
    const apiKey = getTmdbApiKey();
    const isLocalMock = /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/i.test(TMDB_API_BASE);
    if (!apiKey && !isLocalMock) return null;
    const sep = apiPath.includes("?") ? "&" : "?";
    const langPart = apiPath.includes("language=") ? "" : "&language=en-US";
    const keyPart = apiKey ? `api_key=${encodeURIComponent(apiKey)}` : "api_key=local";
    const url = `${TMDB_API_BASE}${apiPath}${sep}${keyPart}${langPart}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

function fmtMediaTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function kodiParseTitleFromElUrl(rawUrl, kind) {
  const s = String(rawUrl || "");
  const parts = s.split("/").filter(Boolean);
  let tail = parts[parts.length - 1] || "";
  if (/^(play|links|forceplay|forcelinks)$/i.test(tail)) return { title: "", year: 0 };
  try { tail = decodeURIComponent(tail); } catch {}
  tail = tail.replace(/[+\r\n\t]+/g, " ").trim();
  if (kind === "episode") {
    const cleaned = tail.replace(/\s+S\d{1,2}E\d{1,3}.*$/i, "").trim();
    return { title: cleaned || tail, year: 0 };
  }
  const ym = tail.match(/^(.*?)\s*\((\d{4})\)\s*$/);
  if (ym) return { title: ym[1].trim(), year: Number(ym[2]) };
  return { title: tail, year: 0 };
}

function kodiHistorySaveDisk() {
  try {
    fs.writeFileSync(KODI_HISTORY_FILE, JSON.stringify(kodiHistory.slice(0, 25), null, 2), "utf8");
  } catch {}
}

function kodiHistoryRebuildItems() {
  const items = [];
  for (const h of kodiHistory) {
    if (!h || !h.tmdb) continue;
    if (h.kind === "show") {
      const s = Number(h.season) || 1;
      const e = Number(h.episode) || 1;
      const dur = Number(h.dur) || 0;
      const pos = Number(h.pos) || 0;
      const finished = (Number(h.playCount) > 0 && !(pos > 30 && dur > 0 && pos / dur < 0.85)) || (dur > 0 && pos / dur >= 0.85);
      let targetS = s;
      let targetE = e;
      let openUrl = elementumEpisodePlayUrl(h.tmdb, s, e, h.title);
      let sub = "";
      if (finished) {
        if (h.nextEp && h.nextEp.open) {
          targetS = Number(h.nextEp.season) || s;
          targetE = Number(h.nextEp.episode) || (e + 1);
          openUrl = elementumAutoPlayUrl(h.nextEp.open);
        } else {
          targetE = e + 1;
          openUrl = elementumEpisodePlayUrl(h.tmdb, targetS, targetE, h.title);
        }
        const se = `S${String(targetS).padStart(2, "0")}E${String(targetE).padStart(2, "0")}`;
        sub = `Next: ${se}${h.nextEp?.epTitle ? ` • ${h.nextEp.epTitle}` : ""}`;
      } else {
        const se = `S${String(s).padStart(2, "0")}E${String(e).padStart(2, "0")}`;
        const prog = pos > 15 && dur > 0 ? `${fmtMediaTime(pos)} / ${fmtMediaTime(dur)}` : "";
        sub = [se, prog || h.epTitle].filter(Boolean).join(" • ");
      }
      items.push({
        title: h.title || `Show #${h.tmdb}`,
        sub,
        art: h.art || "",
        img: h._img || "",
        kind: "poster",
        action: "play",
        autoPip: true,
        open: openUrl,
        tmdb: String(h.tmdb),
        mediaType: "tv",
      });
    } else if (h.kind === "movie") {
      const dur = Number(h.dur) || 0;
      const pos = Number(h.pos) || 0;
      const prog = pos > 15 && dur > 0 && pos / dur < 0.9 ? `${fmtMediaTime(pos)} / ${fmtMediaTime(dur)}` : "";
      const bits = ["Movie"];
      if (Number(h.year) > 0) bits.push(String(h.year));
      if (prog) bits.push(prog);
      items.push({
        title: h.title || `Movie #${h.tmdb}`,
        sub: bits.join(" • "),
        art: h.art || "",
        img: h._img || "",
        kind: "poster",
        action: "play",
        autoPip: true,
        open: elementumMoviePlayUrl(h.tmdb, h.title, h.year),
        tmdb: String(h.tmdb),
        mediaType: "movie",
      });
    }
  }
  kodiRel.contItems = items;
  kodiRelWriteInc(false);
  if (items.length > 0) {
    const seqSnap = kodiRel.seq;
    kodiRelImages(items.slice(0, 14), seqSnap)
      .then(() => {
        for (let i = 0; i < items.length && i < kodiHistory.length; i++) {
          if (items[i].img) kodiHistory[i]._img = items[i].img;
        }
        kodiRelWriteInc(false);
      })
      .catch(() => {});
  }
}

function kodiHistoryUpsert(entry, saveNow = true) {
  if (!entry?.key || !entry?.tmdb) return;
  const idx = kodiHistory.findIndex((x) => x.key === entry.key);
  if (idx >= 0) {
    const prev = kodiHistory[idx];
    const merged = {
      ...prev,
      ...entry,
      title: entry.title || prev.title,
      art: entry.art || prev.art,
      year: entry.year || prev.year || 0,
      epTitle: entry.epTitle || (entry.season === prev.season && entry.episode === prev.episode ? prev.epTitle : ""),
      nextEp: (entry.season === prev.season && entry.episode === prev.episode) ? (entry.nextEp || prev.nextEp || null) : (entry.nextEp || null),
    };
    kodiHistory.splice(idx, 1);
    kodiHistory.unshift(merged);
  } else {
    kodiHistory.unshift(entry);
  }
  kodiHistory.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  if (kodiHistory.length > 25) kodiHistory.length = 25;
  if (saveNow) kodiHistorySaveDisk();
  kodiHistoryRebuildItems();
}

function kodiHistoryAttachNextEp(showTmdb, epItem) {
  if (!showTmdb || !epItem?.open) return;
  const h = kodiHistory.find((x) => x.key === `show:${showTmdb}`);
  if (!h) return;
  const parsed = parseElementumUrl(epItem.open);
  if (!parsed || parsed.kind !== "episode") return;
  h.nextEp = {
    season: parsed.season,
    episode: parsed.episode,
    epTitle: String(epItem.title || "").replace(/^\d+\.\s*/, ""),
    open: epItem.open,
  };
  kodiHistorySaveDisk();
  kodiHistoryRebuildItems();
}

function kodiHistoryRecordPlayback(force = false) {
  const it = kodi.rawItem;
  if (!it || kodi.type !== "video") return;
  const now = Date.now();
  if (!force && now - kodi.lastHistSaveMs < 12000) return;
  const isEp = kodiRelIsEp(it);
  const isMov = !isEp && kodiRelIsMovie(it);
  if (!isEp && !isMov) return;
  const uid = it.uniqueid || {};
  const art = it.art?.["tvshow.poster"] || it.art?.poster || it.art?.thumb || it.thumbnail || "";
  const pos = Math.round(kodiEffPos());
  const dur = Math.round(kodi.duration || 0);

  if (isEp) {
    const showTmdb = String(it._elShowTmdb || uid["tvshow.tmdb"] || "").trim();
    if (!/^\d+$/.test(showTmdb)) return;
    kodi.lastHistSaveMs = now;
    kodiHistoryUpsert({
      key: `show:${showTmdb}`,
      kind: "show",
      tmdb: showTmdb,
      title: kodiStrip(it.showtitle), // when Kodi leaves it out, the title we know stays, or TMDB is asked
      season: Number(it.season) || 1,
      episode: Number(it.episode) || 1,
      epTitle: cleanEpisodeTitle(it.title || it.label, Number(it.episode) || 1),
      art,
      pos,
      dur,
      playCount: dur > 0 && pos / dur >= 0.85 ? 1 : 0,
      updatedAt: now,
    }, true);
  } else if (isMov) {
    const movieTmdb = String(it._elMovieTmdb || uid.tmdb || "").trim();
    if (!/^\d+$/.test(movieTmdb)) return;
    kodi.lastHistSaveMs = now;
    kodiHistoryUpsert({
      key: `movie:${movieTmdb}`,
      kind: "movie",
      tmdb: movieTmdb,
      title: kodiStrip(it.title || it.label) || kodi.title,
      year: Number(it.year) || 0,
      art,
      pos,
      dur,
      playCount: dur > 0 && pos / dur >= 0.9 ? 1 : 0,
      updatedAt: now,
    }, true);
  }
}

function findLatestMyVideosDb() {
  if (process.env.KODI_MYVIDEOS_DB) {
    return fs.existsSync(process.env.KODI_MYVIDEOS_DB) ? process.env.KODI_MYVIDEOS_DB : "";
  }
  try {
    const files = fs.readdirSync(KODI_DB_DIR)
      .filter((n) => /^MyVideos\d+\.db$/i.test(n))
      .sort((a, b) => {
        const na = parseInt(a.replace(/\D/g, ""), 10) || 0;
        const nb = parseInt(b.replace(/\D/g, ""), 10) || 0;
        return nb - na;
      });
    return files[0] ? path.join(KODI_DB_DIR, files[0]) : "";
  } catch {
    return "";
  }
}

async function kodiImportFromMyVideosDb() {
  const dbPath = findLatestMyVideosDb();
  if (!dbPath) return false;
  let sqliteMod;
  try {
    sqliteMod = await import("node:sqlite");
  } catch {
    return false;
  }
  let db = null;
  let changed = false;
  try {
    db = new sqliteMod.DatabaseSync(dbPath, { readOnly: true });
    const rows = db.prepare(`
      SELECT f.strFilename, f.playCount, f.lastPlayed, b.timeInSeconds, b.totalTimeInSeconds
      FROM files f
      LEFT JOIN bookmark b ON f.idFile = b.idFile AND b.type = 1
      WHERE f.strFilename LIKE 'plugin://plugin.video.elementum/%'
      ORDER BY f.lastPlayed DESC
      LIMIT 60
    `).all();
    const seenKeys = new Set();
    for (const r of rows) {
      const p = parseElementumUrl(r.strFilename);
      if (!p) continue;
      const key = p.kind === "episode" ? `show:${p.showTmdb}` : `movie:${p.movieTmdb}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const updatedAt = Date.parse(String(r.lastPlayed || "").replace(" ", "T"));
      if (!(updatedAt > 0)) continue; // never watched, or marked as unwatched: nothing to continue
      const existing = kodiHistory.find((x) => x.key === key);
      if (existing && (Number(existing.updatedAt) || 0) >= updatedAt) continue;
      const parsedName = kodiParseTitleFromElUrl(r.strFilename, p.kind);
      const entry = p.kind === "episode"
        ? {
            key,
            kind: "show",
            tmdb: String(p.showTmdb),
            title: existing?.title || parsedName.title || `Show #${p.showTmdb}`,
            season: p.season,
            episode: p.episode,
            epTitle: existing?.season === p.season && existing?.episode === p.episode ? (existing.epTitle || "") : "",
            art: existing?.art || "",
            pos: Math.round(Number(r.timeInSeconds) || 0),
            dur: Math.round(Number(r.totalTimeInSeconds) || 0),
            playCount: Number(r.playCount) || 0,
            updatedAt,
          }
        : {
            key,
            kind: "movie",
            tmdb: String(p.movieTmdb),
            title: existing?.title || parsedName.title || `Movie #${p.movieTmdb}`,
            year: existing?.year || parsedName.year || 0,
            art: existing?.art || "",
            pos: Math.round(Number(r.timeInSeconds) || 0),
            dur: Math.round(Number(r.totalTimeInSeconds) || 0),
            playCount: Number(r.playCount) || 0,
            updatedAt,
          };
      const idx = kodiHistory.findIndex((x) => x.key === key);
      if (idx >= 0) kodiHistory[idx] = { ...kodiHistory[idx], ...entry };
      else kodiHistory.push(entry);
      changed = true;
    }
    if (changed) {
      kodiHistory.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
      if (kodiHistory.length > 25) kodiHistory.length = 25;
      kodiHistorySaveDisk();
    }
  } catch {
    return false;
  } finally {
    try { db?.close(); } catch {}
  }
  return changed;
}

async function kodiHistoryEnrichMissingArt() {
  let dirty = false;
  for (const h of kodiHistory.slice(0, 12)) {
    if (h.art && h.title && !h.title.startsWith("Show #") && !h.title.startsWith("Movie #") && !h.title.startsWith("Serial #") && !h.title.startsWith("Film #")) continue;
    const data = await tmdbGetJson(h.kind === "show" ? `/tv/${encodeURIComponent(h.tmdb)}` : `/movie/${encodeURIComponent(h.tmdb)}`, 5000);
    if (!data) continue;
    if (data.poster_path && !h.art) {
      h.art = `https://image.tmdb.org/t/p/w185${data.poster_path}`;
      dirty = true;
    }
    const name = kodiStrip(data.name || data.title || data.original_name || data.original_title);
    if (name && (!h.title || h.title.startsWith("Show #") || h.title.startsWith("Movie #") || h.title.startsWith("Serial #") || h.title.startsWith("Film #"))) {
      h.title = name;
      dirty = true;
    }
    const yr = parseInt(String(data.release_date || data.first_air_date || "").slice(0, 4), 10);
    if (yr > 1800 && !h.year) {
      h.year = yr;
      dirty = true;
    }
  }
  if (dirty) {
    kodiHistorySaveDisk();
    kodiHistoryRebuildItems();
  }
}

async function kodiHistoryRefreshFromDb() {
  const changed = await kodiImportFromMyVideosDb();
  if (changed || kodiRel.contItems.length !== kodiHistory.length) {
    kodiHistoryRebuildItems();
  }
  kodiHistoryEnrichMissingArt().catch(() => {});
}

function kodiHistoryInit() {
  try {
    if (fs.existsSync(KODI_HISTORY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(KODI_HISTORY_FILE, "utf8"));
      if (Array.isArray(parsed)) kodiHistory = parsed.filter((x) => x && x.key && x.tmdb);
    }
  } catch {}
  kodiHistoryRebuildItems();
  kodiHistoryRefreshFromDb().catch(() => {});
}

function kodiReadOffsetX() {
  try {
    const raw = readSettingsIncText();
    const m = raw.match(/^\s*OffsetX\s*=\s*(-?\d+)/m);
    if (m) return parseInt(m[1], 10);
  } catch {}
  return 12;
}

function kodiLaunchSearchPrompt() {
  const ps1 = kodiHelperScript();
  if (!ps1) return;
  const args = [
    "-NonInteractive",
    "-STA",
    "-File",
    ps1,
    "-Port",
    String(LOCK_PORT),
    "-OffsetX",
    String(kodiReadOffsetX()),
  ];
  if (kodiRel.searchQuery) args.push("-Initial", kodiRel.searchQuery);
  startPowerShell("Kodi search box", args);
}

// Titles come from TMDB (with a key in Settings.inc) or from Elementum (inside Kodi). Neither answered: say what helps.
function kodiNoAnswerMsg(then) {
  if (kodi.alive) return "Elementum isn't answering. Try again in a moment";
  return getTmdbApiKey() ? "TMDB isn't answering. Try again in a moment" : `Start Kodi, then ${then}`;
}

async function kodiDoSearch(query) {
  const q = String(query || "").trim();
  if (!q) return;
  const sseq = ++kodiRel.searchSeq;
  kodiRel.searchQuery = q;
  kodiRel.searchStatus = "loading";
  kodiRel.searchItems = [];
  kodiRel.browseStack = [];
  kodiRel.tab = "search";
  kodiRel.offset = 0;
  kodiRel.popupOpenedAt = Date.now();
  kodiRelWriteInc(true);
  activateKodiPopup();

  const items = [];
  const seen = new Set();
  const data = await tmdbGetJson(`/search/multi?query=${encodeURIComponent(q)}&include_adult=false`, 7000);
  if (sseq !== kodiRel.searchSeq) return;
  let answered = Array.isArray(data?.results);
  if (data && Array.isArray(data.results)) {
    const ranked = data.results
      .filter((r) => r && (r.media_type === "movie" || r.media_type === "tv") && r.id)
      .sort((a, b) => (Number(b.popularity) || 0) - (Number(a.popularity) || 0));
    for (const r of ranked) {
      const mt = r.media_type;
      const id = String(r.id);
      const dedup = `${mt}:${id}`;
      if (seen.has(dedup)) continue;
      seen.add(dedup);
      const title = kodiStrip(mt === "tv" ? (r.name || r.original_name) : (r.title || r.original_title));
      if (!title) continue;
      const yr = parseInt(String(mt === "tv" ? r.first_air_date : r.release_date || "").slice(0, 4), 10) || 0;
      const bits = [mt === "tv" ? "TV show" : "Movie"];
      if (yr > 1800) bits.push(String(yr));
      if (Number(r.vote_average) > 0) bits.push(`★ ${Number(r.vote_average).toFixed(1)}`);
      const art = r.poster_path ? `https://image.tmdb.org/t/p/w185${r.poster_path}` : "";
      items.push({
        title,
        sub: bits.join(" • "),
        art,
        kind: "poster",
        action: mt === "tv" ? "browse_show" : "play",
        autoPip: true,
        tmdb: id,
        year: yr,
        mediaType: mt,
        open: mt === "tv" ? elementumShowSeasonsUrl(id) : elementumMoviePlayUrl(id, title, yr),
      });
      if (items.length >= 20) break;
    }
  }

  // Fallback to Elementum daemon search if TMDB returned nothing and Kodi/Elementum is alive
  if (items.length === 0 && kodi.alive) {
    const [mRes, sRes] = await Promise.all([
      elementumGetJson(`/movies/search?q=${encodeURIComponent(q)}`, 6000),
      elementumGetJson(`/shows/search?q=${encodeURIComponent(q)}`, 6000),
    ]);
    if (sseq !== kodiRel.searchSeq) return;
    answered ||= Boolean(mRes || sRes);
    for (const [resObj, mt] of [[mRes, "movie"], [sRes, "tv"]]) {
      const arr = Array.isArray(resObj?.items) ? resObj.items : [];
      for (const x of arr) {
        const p = parseElementumUrl(x.path);
        const id = mt === "movie" ? p?.movieTmdb : p?.showTmdb;
        if (!id || seen.has(`${mt}:${id}`)) continue;
        seen.add(`${mt}:${id}`);
        const title = kodiStrip(x.info?.title || x.label);
        if (!title) continue;
        const yr = Number(x.info?.year) || 0;
        const bits = [mt === "tv" ? "TV show" : "Movie"];
        if (yr > 1800) bits.push(String(yr));
        items.push({
          title,
          sub: bits.join(" • "),
          art: x.art?.poster || x.art?.thumb || x.thumbnail || "",
          kind: "poster",
          action: mt === "tv" ? "browse_show" : "play",
          autoPip: true,
          tmdb: String(id),
          year: yr,
          mediaType: mt,
          open: mt === "tv" ? elementumShowSeasonsUrl(id) : elementumMoviePlayUrl(id, title, yr),
        });
        if (items.length >= 20) break;
      }
    }
  }

  if (sseq !== kodiRel.searchSeq) return;
  kodiRel.searchItems = items;
  kodiRel.searchStatus = items.length > 0 ? "ready" : "empty";
  kodiRel.searchMsg = answered ? "" : kodiNoAnswerMsg("search again");
  if (items.length > 0) {
    await kodiRelImages(items.slice(0, KODI_REL_VISIBLE), kodiRel.seq);
  }
  if (sseq !== kodiRel.searchSeq) return;
  kodiRelWriteInc(true);
  logLine(`Kodi Elementum search "${q}": ${answered ? `${items.length} result(s)` : "nobody answered"}`);
  if (items.length > KODI_REL_VISIBLE) {
    kodiRelImages(items.slice(KODI_REL_VISIBLE), kodiRel.seq)
      .then(() => { if (sseq === kodiRel.searchSeq) kodiRelWriteInc(false); })
      .catch(() => {});
  }
}

async function kodiBrowseShow(showItem) {
  if (!showItem?.tmdb) return;
  const sseq = ++kodiRel.searchSeq;
  kodiRel.browseStack.push({
    tab: kodiRel.tab,
    offset: kodiRel.offset,
    browseTitle: kodiRel.browseTitle,
    browseSub: kodiRel.browseSub,
    browseKind: kodiRel.browseKind,
    browseStatus: kodiRel.browseStatus,
    browseItems: kodiRel.browseItems,
    browseListPath: kodiRel.browseListPath,
  });
  kodiRel.tab = "browse";
  kodiRel.offset = 0;
  kodiRel.browseTitle = showItem.title;
  kodiRel.browseSub = "Loading seasons…";
  kodiRel.browseKind = "poster";
  kodiRel.browseStatus = "loading";
  kodiRel.browseItems = [];
  kodiRel.browseListPath = elementumShowSeasonsUrl(showItem.tmdb);
  kodiRel.popupOpenedAt = Date.now();
  kodiRelWriteInc(true);

  let seasons = [];
  const data = await tmdbGetJson(`/tv/${encodeURIComponent(showItem.tmdb)}`, 6000);
  if (sseq !== kodiRel.searchSeq) return;
  let answered = Array.isArray(data?.seasons);
  if (data && Array.isArray(data.seasons)) {
    seasons = data.seasons
      .filter((s) => Number(s.season_number) >= 1)
      .map((s) => ({
        season: Number(s.season_number),
        name: kodiStrip(s.name) || `Season ${s.season_number}`,
        count: Number(s.episode_count) || 0,
        year: parseInt(String(s.air_date || "").slice(0, 4), 10) || 0,
        art: s.poster_path ? `https://image.tmdb.org/t/p/w185${s.poster_path}` : showItem.art || "",
      }));
  }
  if (seasons.length === 0 && kodi.alive) {
    const elS = await elementumGetJson(`/show/${encodeURIComponent(showItem.tmdb)}/seasons`, 6000);
    if (sseq !== kodiRel.searchSeq) return;
    answered ||= Boolean(elS);
    for (const x of (Array.isArray(elS?.items) ? elS.items : [])) {
      const sn = Number(x.info?.season);
      if (!(sn >= 1)) continue;
      seasons.push({
        season: sn,
        name: kodiStrip(x.label) || `Season ${sn}`,
        count: 0,
        year: Number(x.info?.year) || 0,
        art: x.art?.poster || x.art?.thumb || showItem.art || "",
      });
    }
  }
  if (sseq !== kodiRel.searchSeq) return;
  if (seasons.length === 1) {
    await kodiBrowseSeason(showItem, seasons[0].season, true, sseq);
    return;
  }
  const items = seasons.map((s) => {
    const bits = [];
    if (s.count > 0) bits.push(`${s.count} ${s.count === 1 ? "episode" : "episodes"}`);
    if (s.year > 1800) bits.push(String(s.year));
    return {
      title: s.name,
      sub: bits.join(" • "),
      art: s.art,
      kind: "poster",
      action: "browse_season",
      show: showItem,
      season: s.season,
      open: elementumSeasonEpisodesUrl(showItem.tmdb, s.season),
    };
  });
  kodiRel.browseSub = items.length > 0 ? "Choose a season" : answered ? "No seasons" : "";
  kodiRel.browseMsg = answered ? "" : kodiNoAnswerMsg("open the show again");
  kodiRel.browseItems = items;
  kodiRel.browseStatus = items.length > 0 ? "ready" : "empty";
  if (items.length > 0) await kodiRelImages(items.slice(0, KODI_REL_VISIBLE), kodiRel.seq);
  if (sseq !== kodiRel.searchSeq) return;
  kodiRelWriteInc(true);
}

async function kodiBrowseSeason(showItem, seasonNum, skipPush = false, existingSeq = null) {
  const sseq = existingSeq ?? ++kodiRel.searchSeq;
  if (!skipPush) {
    kodiRel.browseStack.push({
      tab: kodiRel.tab,
      offset: kodiRel.offset,
      browseTitle: kodiRel.browseTitle,
      browseSub: kodiRel.browseSub,
      browseKind: kodiRel.browseKind,
      browseStatus: kodiRel.browseStatus,
      browseItems: kodiRel.browseItems,
      browseListPath: kodiRel.browseListPath,
    });
  }
  kodiRel.tab = "browse";
  kodiRel.offset = 0;
  kodiRel.browseTitle = showItem.title;
  kodiRel.browseSub = `Season ${seasonNum}`;
  kodiRel.browseKind = "still";
  kodiRel.browseStatus = "loading";
  kodiRel.browseItems = [];
  kodiRel.browseListPath = elementumSeasonEpisodesUrl(showItem.tmdb, seasonNum);
  kodiRel.popupOpenedAt = Date.now();
  kodiRelWriteInc(true);

  let eps = [];
  let answered = false;
  if (kodi.alive) {
    const elEps = await elementumFetchSeasonEpisodes(showItem.tmdb, seasonNum);
    if (sseq !== kodiRel.searchSeq) return;
    answered = Boolean(elEps);
    if (elEps && elEps.length > 0) {
      eps = elEps.map((x) => ({
        title: `${x.episode}. ${x.title}`,
        sub: `S${String(seasonNum).padStart(2, "0")}E${String(x.episode).padStart(2, "0")}`,
        art: x.art,
        kind: "still",
        action: "play",
        autoPip: true,
        open: x.open,
      }));
    }
  }
  if (eps.length === 0) {
    const data = await tmdbGetJson(`/tv/${encodeURIComponent(showItem.tmdb)}/season/${seasonNum}`, 6000);
    if (sseq !== kodiRel.searchSeq) return;
    answered ||= Array.isArray(data?.episodes);
    for (const ep of (Array.isArray(data?.episodes) ? data.episodes : [])) {
      const en = Number(ep.episode_number);
      if (!(en >= 1)) continue;
      const ttl = cleanEpisodeTitle(ep.name, en);
      eps.push({
        title: `${en}. ${ttl}`,
        sub: `S${String(seasonNum).padStart(2, "0")}E${String(en).padStart(2, "0")}`,
        art: ep.still_path ? `https://image.tmdb.org/t/p/w300${ep.still_path}` : (showItem.art || ""),
        kind: "still",
        action: "play",
        autoPip: true,
        open: elementumEpisodePlayUrl(showItem.tmdb, seasonNum, en, showItem.title),
      });
    }
  }
  if (sseq !== kodiRel.searchSeq) return;
  // A longer list shows its position there, and that needs the room
  kodiRel.browseSub = eps.length > 0 && eps.length <= KODI_REL_VISIBLE ? `Season ${seasonNum} • Click to play in PiP` : `Season ${seasonNum}`;
  kodiRel.browseMsg = answered ? "" : kodiNoAnswerMsg("open the show again");
  kodiRel.browseItems = eps;
  kodiRel.browseStatus = eps.length > 0 ? "ready" : "empty";
  if (eps.length > 0) await kodiRelImages(eps.slice(0, KODI_REL_VISIBLE), kodiRel.seq);
  if (sseq !== kodiRel.searchSeq) return;
  kodiRelWriteInc(true);
  if (eps.length > KODI_REL_VISIBLE) {
    kodiRelImages(eps.slice(KODI_REL_VISIBLE), kodiRel.seq)
      .then(() => { if (sseq === kodiRel.searchSeq) kodiRelWriteInc(false); })
      .catch(() => {});
  }
}

async function kodiEnsureRunning(label) {
  if (kodi.alive) return true;
  kodi.switchingUntil = Date.now() + 180000;
  kodi.title = `Loading: ${label || "Kodi"}`;
  kodi.artist = "Starting Kodi and Elementum…";
  kodi.state = 1;
  kodi.duration = 0;
  kodiSetAnchor(0);
  kodiPush();

  if (process.env.YTM_NO_KODI_LAUNCH !== "1" && fs.existsSync(KODI_EXE)) {
    logLine(`Kodi not running — launching ${KODI_EXE} for "${label || ""}"`);
    try {
      const child = spawn(KODI_EXE, [], { detached: true, stdio: "ignore" });
      child.on("error", () => {});
      child.unref();
    } catch (err) {
      logLine(`Failed to launch Kodi: ${err?.message || err}`);
      kodi.switchingUntil = 0;
      kodiPush();
      return false;
    }
  }
  const t0 = Date.now();
  while (!kodi.alive && Date.now() - t0 < 35000) {
    if (!kodi.sock) connectKodi();
    await sleep(500);
  }
  if (!kodi.alive) {
    kodi.switchingUntil = 0;
    kodiPush();
    logLine("Kodi did not connect within 35s");
    return false;
  }
  // Wait for Elementum daemon HTTP server to become reachable before issuing plugin:// playback
  const tEl = Date.now();
  while (Date.now() - tEl < 20000) {
    const alive = await elementumGetJson("/torrents/list", 1500);
    if (alive !== null) break;
    await sleep(600);
  }
  return true;
}

async function kodiRelLaunchItem(item, opts = {}) {
  if (!item) return;
  if (item.action === "browse_show") {
    await kodiBrowseShow(item);
    return;
  }
  if (item.action === "browse_season") {
    await kodiBrowseSeason(item.show, item.season, false);
    return;
  }
  if (!item.open) return;
  if (item.action === "play") {
    if (!opts.forcePipKeep) closeKodiPopup();
    if (!kodi.alive) {
      const ok = await kodiEnsureRunning(item.title);
      if (!ok) return;
    }
    const playUrl = elementumAutoPlayUrl(item.open);
    const epKey = elementumEpUrlKey(playUrl);
    const wasInPip = await kodiIsPipActive();
    const wantPip = wasInPip || Boolean(opts.forcePipKeep || opts.autoPip || item.autoPip);
    kodi.switchPrevIds = new Set();
    try {
      const existingTorrents = await elementumGetJson("/torrents/list", 1500);
      if (Array.isArray(existingTorrents)) {
        for (const t of existingTorrents) if (t?.id) kodi.switchPrevIds.add(String(t.id));
      }
    } catch {}
    kodi.switchingUntil = Date.now() + 180000;
    if (wantPip) {
      kodi.resumePipUntil = Date.now() + 180000;
    }
    if (wasInPip) {
      // Notify the PiP add-on before Player.Stop so the window stays open with a loading overlay
      // instead of closing, flashing fullscreen, or minimizing while Elementum searches & buffers.
      await kodiNotifyPipSwitching(item.title, "Finding sources in Elementum…");
    }
    kodiStartSwitchProgress(item.title);
    // Stop current stream first so Elementum releases its active torrent buffer/bandwidth cleanly.
    if (kodi.playerid >= 0) {
      await kodiCall("Player.Stop", { playerid: kodi.playerid }, 5000).catch(() => {});
      await sleep(450);
    }
    // Play via Kodi's video playlist (playlistid: 1) so Kodi binds VideoPlayer to the video queue
    // (Player.Open with a raw plugin:// file has no extension and misroutes Kodi onto playlistid 0 / audio!)
    let targetPos = -1;
    if (epKey) {
      try {
        const pli = await kodiCall("Playlist.GetItems", { playlistid: 1, properties: ["file"] }, 6000);
        const items = Array.isArray(pli?.items) ? pli.items : [];
        targetPos = items.findIndex((ex) => {
          const f = String(ex?.file || "");
          return elementumEpUrlKey(f) === epKey && /\/play(\/|$|\?)/i.test(f);
        });
      } catch {}
    }
    try {
      if (targetPos < 0) {
        await kodiCall("Playlist.Clear", { playlistid: 1 }, 6000).catch(() => {});
        await kodiCall("Playlist.Add", { playlistid: 1, item: { file: playUrl } }, 8000);
        targetPos = 0;
      }
      await kodiCall("Player.Open", { item: { playlistid: 1, position: targetPos } }, 12000);
    } catch (err) {
      kodi.switchingUntil = 0;
      kodiStopSwitchProgress();
      if (wasInPip) await kodiClearPipSwitching();
      throw err;
    }
    if (!wantPip) kodiActivateWindow();
    logLine(`Kodi Elementum play${wantPip ? " (PiP)" : ""}: "${item.title}" -> playlist 1[${targetPos}] (${playUrl})`);
  } else {
    closeKodiPopup();
    if (!kodi.alive) {
      const ok = await kodiEnsureRunning(item.title);
      if (!ok) return;
    }
    await kodiLeavePipIfActive();
    await kodiCall("GUI.ActivateWindow", { window: "videos", parameters: [item.open, "return"] }, 5000);
    kodiActivateWindow();
    logLine(`Kodi Elementum open: "${item.title}" -> ${item.open}`);
  }
}

async function kodiRelOpen(which) {
  if (which === "all") {
    const target =
      kodiRel.tab === "browse"
        ? kodiRel.browseListPath
        : (kodiRel.isSeries && kodiRel.tab !== "rec")
          ? kodiRel.epListPath
          : kodiRel.recListPath;
    if (!target) return;
    closeKodiPopup();
    if (!kodi.alive) {
      const ok = await kodiEnsureRunning("Kodi");
      if (!ok) return;
    }
    await kodiLeavePipIfActive();
    await kodiCall("GUI.ActivateWindow", { window: "videos", parameters: [target, "return"] }, 5000);
    kodiActivateWindow();
    logLine(`Kodi: opened full list (${target}) from the widget`);
    return;
  }
  const row = parseInt(which, 10);
  if (Number.isNaN(row) || row < 0) return;
  const list = kodiRelActiveList();
  const item = list[kodiRel.offset + row];
  if (!item) return;
  await kodiRelLaunchItem(item);
}

kodiHistoryInit();
kodiRelSet({});

// --- 13. Layout preview: a temporary player in the widget, to check which buttons each kind of service gets ---
const PREVIEW_PLAYER_ID = 777100;
let previewTimer = null;
function wnpPreview(params) {
  if (!wnpWs || !wnpWs.open || !wnpReady) return false;
  if (params.get("off") === "1") {
    if (previewTimer) {
      clearTimeout(previewTimer);
      previewTimer = null;
      wnpWs.sendText(`2 ${PREVIEW_PLAYER_ID}`);
    }
    return true;
  }
  const E = String.fromCharCode(1);
  const str = (v) => (v ? String(v).replaceAll("|", "\\|") : E);
  const caps = String(params.get("caps") || "11111111").padEnd(8, "0").slice(0, 8).split("").map((c) => (c === "1" ? 1 : 0));
  const now = Date.now();
  const fields = [
    PREVIEW_PLAYER_ID,
    str(params.get("name") || "Podglad"),
    str(params.get("title") || "Podglad ukladu"),
    str(params.get("artist") || "Widzet"),
    str(params.get("album") || ""),
    E,
    parseInt(params.get("state") || "1", 10) || 0,
    30,
    parseInt(params.get("dur") || "600", 10) || 0,
    60,
    0,
    1,
    0,
    parseInt(params.get("rs") || "0", 10) || 0,
    1,
    ...caps,
    now,
    now,
    now,
  ];
  wnpWs.sendText(`${previewTimer ? 1 : 0} ${PREVIEW_PLAYER_ID} ${fields.join("|")}|`);
  if (previewTimer) clearTimeout(previewTimer);
  const secs = Math.max(2, Math.min(30, parseInt(params.get("secs") || "10", 10) || 10));
  previewTimer = setTimeout(() => {
    previewTimer = null;
    if (wnpWs && wnpWs.open) wnpWs.sendText(`2 ${PREVIEW_PLAYER_ID}`);
  }, secs * 1000);
  logLine(`layout preview: ${params.get("name") || "Podglad"} (${caps.join("")}) for ${secs} s`);
  return true;
}

// --- 14. Extras (ytm_extras.mjs): search in the popup, recently played, add to playlist, auto-resume, quieter games, sleep timer ---
const EXTRAS_FILE = process.env.YTM_EXTRAS_FILE || path.join(path.dirname(SELF_FILE), "ytm_extras.mjs");
try {
  const mod = await import(pathToFileURL(EXTRAS_FILE).href);
  extras = mod.createExtras({
    state, kodi, startupPrep, pearFetch, logLine, sleep, qHash, toJpegUrl, cleanField, enqueueCovers,
    send: (text) => Boolean(qWs && qWs.open && qWs.sendText(text)),
    runQueueCmd: (cmd) => qWs?.onmessage?.(cmd),
    playlists: () => plLastItems,
    queue: () => qLastItems,
    lockPort: LOCK_PORT,
    offsetX: () => kodiReadOffsetX(),
    syncSong, syncQueue, syncPlaylists, pushWnpState, getEffectivePos, kodiEffPos, kodiCall, kodiPush, pauseKodiForMusic,
    dir: path.dirname(SELF_FILE),
    startPowerShell,
    settingsFile: process.env.YTM_SETTINGS_INC || path.join(SKIN_DIR, "@Resources", "Settings.inc"),
    stateFile: process.env.YTM_EXTRAS_STATE || "",
    historyFile: process.env.YTM_HISTORY_FILE || "",
    restarted: RESTARTED,
  });
} catch (err) {
  logLine(`extras not loaded: ${err?.message || err}`);
}
watchPart(EXTRAS_FILE);

// --- 15. Background Auto-Update check (opt-out via AutoUpdate=Off in Settings.inc) ---
function readAutoUpdateMode() {
  const sf = process.env.YTM_SETTINGS_INC || path.join(SKIN_DIR, "@Resources", "Settings.inc");
  try {
    if (!fs.existsSync(sf)) return "Auto";
    const buf = fs.readFileSync(sf);
    const txt = (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe)
      ? buf.subarray(2).toString("utf16le")
      : buf.toString("utf8");
    const m = txt.match(/^\s*AutoUpdate\s*=\s*([^\r\n;]+)/im);
    const v = m ? m[1].trim() : "Auto";
    return /^(Auto|Prompt|Off)$/i.test(v) ? v : "Auto";
  } catch {
    return "Auto";
  }
}

const UPDATE_WAITS = 10; // exit code of ytm_updater.ps1: there is an update, but a game, a film or music is running
const UPDATE_EVERY_MS = 12 * 3600 * 1000;
const UPDATE_RETRY_MS = parseInt(process.env.YTM_UPDATE_RETRY_MS || "", 10) || 30 * 60 * 1000;
let updateTimer = null;

function planUpdateCheck(ms) {
  clearTimeout(updateTimer);
  updateTimer = setTimeout(triggerBackgroundUpdateCheck, ms);
  updateTimer.unref();
}

function triggerBackgroundUpdateCheck() {
  planUpdateCheck(UPDATE_EVERY_MS);
  const mode = readAutoUpdateMode();
  if (/^off$/i.test(mode)) return;
  const updater = path.join(process.env.YTM_HELPER_DIR || path.dirname(SELF_FILE), "ytm_updater.ps1");
  if (!fs.existsSync(updater)) return;
  startPowerShell("Update check", ["-File", updater, "-Mode", mode, "-SilentCheck"], (code) => {
    if (code !== UPDATE_WAITS) return false;
    planUpdateCheck(UPDATE_RETRY_MS);
    return true;
  });
}

if (process.env.YTM_DISABLE_AUTOUPDATE !== "1") planUpdateCheck(parseInt(process.env.YTM_UPDATE_FIRST_MS || "60000", 10));

// --- 16. Waking up from sleep ---
// Windows stops every timer while the PC sleeps, so a tick that comes far too late means it just woke up.
// The playback position must not count the sleep as listening time, and YouTube Music and Kodi are asked for
// their real state once they are back (Kodi cleared its player when it went to sleep).
const WAKE_TICK_MS = 2000;
const WAKE_GAP_MS = Math.max(3000, parseInt(process.env.YTM_WAKE_GAP_MS || "", 10) || 30000);
let wakeLastTick = Date.now();
let wakeResyncTimer = null;

function onSystemWake(sleptMs) {
  lastWakeMs = Date.now();
  logLine(`woke up after ${Math.round(sleptMs / 1000)}s of sleep - resyncing`);
  if (state.posAnchorTime) state.posAnchorTime += sleptMs;
  if (kodi.posAnchorTime) kodi.posAnchorTime += sleptMs;
  pushWnpState();
  kodiPush();
  if (wakeResyncTimer) clearTimeout(wakeResyncTimer);
  // Give the network and the apps a moment to come back before asking them
  wakeResyncTimer = setTimeout(() => {
    wakeResyncTimer = null;
    resyncAfterWake().catch((err) => logLine(`wake resync error: ${err?.message || err}`));
  }, 2500);
}

async function resyncAfterWake() {
  if (state.pearAlive) {
    const res = await pearFetch("/api/v1/song", "GET", null, 6000);
    if (res.ok) {
      if (res.data) applySongObj(res.data);
      syncVolume();
      syncLikeState();
      syncQueue(true);
    } else if (res.status === 0 && /ECONNREFUSED/i.test(res.error || "")) {
      // YouTube Music closed while the PC slept, but its socket never reported it: start over
      logLine("YouTube Music did not answer after waking up - reconnecting");
      dropPearConnection();
    }
    if (!wnpWs || wnpWs.closed) { wnpWs = null; connectWnp(); }
    if (!qWs || qWs.closed) { qWs = null; connectQueue(); }
  }
  if (kodi.alive) kodiScheduleRefresh(false, 0);
}

function dropPearConnection() {
  const ws = pearWs;
  if (!ws) return;
  pearWs = null;
  ws.onclose = null;
  ws.close();
  onPearDown();
  setTimeout(connectPearWs, 2000);
}

setInterval(() => {
  const now = Date.now();
  const gap = now - wakeLastTick;
  wakeLastTick = now;
  if (gap > WAKE_GAP_MS) onSystemWake(gap - WAKE_TICK_MS);
  if ((state.pearAlive && state.playState === 0) || (kodi.alive && kodi.state === 0)) lastPlayingMs = now;
}, WAKE_TICK_MS).unref();

connectPearWs();
