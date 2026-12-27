// How the parts of the widget recognize each other on this PC.
// The bridge, the plugin inside Rainmeter, the Page Up / Page Down helper, the Kodi add-on and the helper scripts talk over
// 127.0.0.1. Any program can knock there, also one that another Windows user has started, and with a few tricks a web page too.
// So they all share a random secret in a file that only this Windows user can read, and sign what they send with it.
// The secret itself never leaves a program: whoever listens on one of our ports instead of us learns nothing useful.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const SECRET = /^[0-9a-f]{64}$/;
const SIGNATURE = /^(\d{9,12}):([0-9a-f]{32}):([0-9a-f]{64})$/;
const MAX_AGE_SEC = 60;
// The extension in the Chrome Web Store. Edge installs it from there too, so its address is the same everywhere.
const EXTENSION_ID = "pahklfafaclenfchmekchpddimkffmak";

const dataDir = () => path.join(process.env.APPDATA || "", "Rainmeter");
const secretFile = () => process.env.YTM_TOKEN_FILE || path.join(dataDir(), ".bridge_token");

// Reads a small file again only after it has changed
function cachedReader(parse) {
  let stamp = "";
  let value = null;
  return (file) => {
    const st = fs.statSync(file);
    const now = `${file}|${st.mtimeMs}|${st.size}`;
    if (now !== stamp) {
      value = parse(st.size <= 4 * 1024 * 1024 ? fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "") : "");
      stamp = now;
    }
    return value;
  };
}

const secretReader = cachedReader((text) => (SECRET.test(text.trim()) ? text.trim() : ""));

export function readSecret() {
  try { return secretReader(secretFile()); } catch { return ""; }
}

// Setup makes the file. The bridge makes it as well when it is missing or damaged; nobody else does.
export function ensureSecret() {
  if (readSecret()) return true;
  const file = secretFile();
  const fresh = `${file}.${process.pid}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(fresh, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
    fs.renameSync(fresh, file);
  } catch {
    try { fs.unlinkSync(fresh); } catch {}
  }
  return Boolean(readSecret());
}

const mac = (secret, text) => crypto.createHmac("sha256", secret).update(text, "utf8").digest("hex");

function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// The signature of one request: `kind` says who it is for ("ctl" = the bridge, "queue" = the plugin), so that nobody can
// play it back to someone else. Goes into the header X-YTM-Auth.
export function signRequest(kind, method, target) {
  const secret = readSecret();
  if (!secret) return "";
  const sec = Math.floor(Date.now() / 1000);
  const nonce = crypto.randomBytes(16).toString("hex");
  return `${sec}:${nonce}:${mac(secret, `${kind}\n${method}\n${target}\n${sec}\n${nonce}`)}`;
}

const usedNonces = new Map(); // nonce -> when it can be forgotten, oldest first

export function checkRequest(kind, method, target, signature) {
  const secret = readSecret();
  const m = SIGNATURE.exec(String(signature || ""));
  if (!secret || !m) return false;
  const [, sec, nonce, got] = m;
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(sec)) > MAX_AGE_SEC) return false;
  if (!same(got, mac(secret, `${kind}\n${method}\n${target}\n${sec}\n${nonce}`))) return false;
  for (const [old, until] of usedNonces) {
    if (until > now) break;
    usedNonces.delete(old);
  }
  if (usedNonces.has(nonce)) return false;
  usedNonces.set(nonce, now + 2 * MAX_AGE_SEC);
  return true;
}

// What the other side sends back to prove that it knows the secret as well
export function checkAnswer(kind, challenge, signature) {
  const secret = readSecret();
  return Boolean(secret) && same(signature, mac(secret, `${kind}\n${challenge}`));
}

// A web page can reach 127.0.0.1 under a host name of its own (DNS rebinding), and browsers name the page in these headers
export function isLocalHost(req, port) {
  const host = String(req.headers.host || "").toLowerCase();
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}
export const isFromBrowser = (req) => req.headers.origin !== undefined || req.headers["sec-fetch-site"] !== undefined;

// Our own extension. A copy loaded from a folder for development has another address: its ID can be added, one per line,
// to %APPDATA%\Rainmeter\ytm_dev_extensions.txt (the plugin in Rainmeter reads the same file).
export function isOurExtension(origin) {
  const m = /^(?:chrome-extension|extension):\/\/([a-p]{32})$/.exec(String(origin || ""));
  if (!m) return false;
  if (m[1] === EXTENSION_ID) return true;
  try {
    const list = path.join(dataDir(), "ytm_dev_extensions.txt");
    if (fs.statSync(list).size > 4096) return false;
    return fs.readFileSync(list, "utf8").split(/\r?\n/).some((line) => line.trim() === m[1]);
  } catch {
    return false;
  }
}

// --- YouTube Music's own API (port 26538) ---
// Setup (patch_pear_asar.mjs) puts a random secret and a random client name into the settings of the app. The app then answers
// only to signed tokens; the bridge signs a new one for every request, valid for half a minute.
function pearConfigFile() {
  if (process.env.PEAR_CONFIG) return process.env.PEAR_CONFIG;
  const files = ["YouTube Music", "Pear Desktop"].map((dir) => path.join(process.env.APPDATA || "", dir, "config.json"));
  return files.find((f) => fs.existsSync(f)) || files[0];
}

const pearReader = cachedReader((text) => {
  const api = JSON.parse(text).plugins?.["api-server"] || {};
  const clients = Array.isArray(api.authorizedClients) ? api.authorizedClients : [];
  return { secret: String(api.secret || ""), id: clients.find((c) => /^ytmusictaskbar-[0-9a-f]{32}$/.test(c)) || "" };
});

export function pearToken() {
  let own;
  try { own = pearReader(pearConfigFile()); } catch { return ""; }
  if (!own.secret || !own.id) return "";
  const now = Math.floor(Date.now() / 1000);
  const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const body = `${part({ alg: "HS256", typ: "JWT" })}.${part({ id: own.id, iat: now - 5, exp: now + 30 })}`;
  return `${body}.${crypto.createHmac("sha256", own.secret).update(body).digest("base64url")}`;
}
