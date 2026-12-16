// YTMusicTaskbar — Watchlist Wallpapers Studio (pure Node.js, zero dependencies)
// Usage: node server.mjs [--port 18765] [--no-browser] [--data-dir PATH] [--settings PATH]

import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  SOURCES_META,
  applicableSources,
  cleanUrl,
  httpGet,
  imgDims,
  isValidImageBytes,
  lookupImdbSuggestion,
  mediaKind,
  searchMany,
} from "./sources.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const IMG_CACHE_MAX_BYTES = 300 * 1024 * 1024; // 300 MB

function parseArgs(argv) {
  const out = { port: 18765, openBrowser: true, dataDir: "", settingsPath: "" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--port" && argv[i + 1]) out.port = Number(argv[++i]) || 18765;
    else if (a === "--no-browser") out.openBrowser = false;
    else if (a === "--data-dir" && argv[i + 1]) out.dataDir = argv[++i];
    else if (a === "--settings" && argv[i + 1]) out.settingsPath = argv[++i];
  }
  return out;
}

const ARGS = parseArgs(process.argv.slice(2));
const DATA_DIR =
  ARGS.dataDir ||
  path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "YTMusicTaskbar", "wallpapers");
const CSV_PATH = path.join(DATA_DIR, "watchlist.csv");
const STATE_PATH = path.join(DATA_DIR, "audit_state.json");
const SEARCH_CACHE = path.join(DATA_DIR, "cache", "search");
const IMG_CACHE = path.join(DATA_DIR, "cache", "img");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(SEARCH_CACHE, { recursive: true });
fs.mkdirSync(IMG_CACHE, { recursive: true });

function defaultPicturesFolder() {
  return path.join(os.homedir(), "Pictures", "Tapety z watchlisty");
}

function findSettingsIncPath() {
  if (ARGS.settingsPath && fs.existsSync(ARGS.settingsPath)) return ARGS.settingsPath;
  const cands = [
    path.join(os.homedir(), "Documents", "Rainmeter", "Skins", "YTMusicTaskbar", "@Resources", "Settings.inc"),
    path.join(os.homedir(), "OneDrive", "Documents", "Rainmeter", "Skins", "YTMusicTaskbar", "@Resources", "Settings.inc"),
  ];
  for (const c of cands) {
    if (fs.existsSync(c)) return c;
  }
  return ARGS.settingsPath || cands[0];
}

const SETTINGS_PATH = findSettingsIncPath();

function readSettingsFile(fp) {
  if (!fp || !fs.existsSync(fp)) return { exists: false, encoding: "utf16le-bom", text: "", vars: {} };
  const buf = fs.readFileSync(fp);
  let encoding = "utf8";
  let text = "";
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    encoding = "utf16le-bom";
    text = buf.subarray(2).toString("utf16le");
  } else if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    encoding = "utf8-bom";
    text = buf.subarray(3).toString("utf8");
  } else {
    text = buf.toString("utf8");
  }
  const vars = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(";") || line.startsWith("[")) continue;
    const eq = line.indexOf("=");
    if (eq > 0) {
      const k = line.slice(0, eq).trim();
      const v = line.slice(eq + 1).trim();
      vars[k] = v;
    }
  }
  return { exists: true, encoding, text, vars };
}

function updateSettingsInc(fp, updates) {
  if (!fp || !fs.existsSync(fp)) return false;
  const info = readSettingsFile(fp);
  const eol = info.text.includes("\r\n") ? "\r\n" : "\n";
  const lines = info.text.split(/\r?\n/);
  const pending = new Map();
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined && v !== null) pending.set(k.toLowerCase(), { key: k, val: String(v) });
  }
  const outLines = lines.map((line) => {
    const m = line.match(/^(\s*)([A-Za-z0-9_]+)(\s*=.*)$/);
    if (!m) return line;
    const low = m[2].toLowerCase();
    if (pending.has(low)) {
      const item = pending.get(low);
      pending.delete(low);
      return `${m[1]}${item.key}=${item.val}`;
    }
    return line;
  });
  for (const item of pending.values()) {
    outLines.push(`${item.key}=${item.val}`);
  }
  const newText = outLines.join(eol);
  let outBuf;
  if (info.encoding === "utf16le-bom") {
    outBuf = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(newText, "utf16le")]);
  } else if (info.encoding === "utf8-bom") {
    outBuf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(newText, "utf8")]);
  } else {
    outBuf = Buffer.from(newText, "utf8");
  }
  const tmp = fp + ".tmp";
  fs.writeFileSync(tmp, outBuf);
  fs.renameSync(tmp, fp);
  return true;
}

function findRainmeterExe() {
  const cands = [
    path.join(process.env.ProgramFiles || "C:\\Program Files", "Rainmeter", "Rainmeter.exe"),
    path.join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "Rainmeter", "Rainmeter.exe"),
    path.join(process.env.LOCALAPPDATA || "", "Programs", "Rainmeter", "Rainmeter.exe"),
  ];
  for (const c of cands) {
    if (c && fs.existsSync(c)) return c;
  }
  return null;
}

function refreshRainmeterSkin() {
  const rm = findRainmeterExe();
  if (!rm) return false;
  try {
    const child = spawn(rm, ["!Refresh", "YTMusicTaskbar"], { detached: true, stdio: "ignore", windowsHide: true });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

function getWidgetInfo() {
  const s = readSettingsFile(SETTINGS_PATH);
  return {
    exists: s.exists,
    settingsPath: SETTINGS_PATH,
    wallpaperMode: s.vars.WallpaperMode || "Ambient",
    movieWallFolder: s.vars.MovieWallFolder || "",
    movieWallMinutes: Number(s.vars.MovieWallMinutes ?? 30),
  };
}

// RFC-4180 CSV parser (handles quoted commas, doubled quotes, CRLF/LF, BOM)
function parseCsvRows(rawText) {
  const text = String(rawText || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const objs = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.every((c) => !String(c || "").trim())) continue;
    const o = {};
    for (let j = 0; j < headers.length; j++) {
      o[headers[j]] = (r[j] ?? "").trim();
    }
    objs.push(o);
  }
  return objs;
}

function loadCsvWatchlist() {
  if (!fs.existsSync(CSV_PATH)) return [];
  try {
    const raw = fs.readFileSync(CSV_PATH, "utf8");
    const records = parseCsvRows(raw);
    const items = [];
    let autoPos = 1;
    for (const r of records) {
      const title = (r.Title || r.Name || r.title || "").trim();
      let imdb = (r.Const || r.IMDb || r.imdb || r.ID || "").trim();
      if (!imdb && !title) continue;
      if (!imdb) {
        imdb = "csv_" + crypto.createHash("md5").update(title.toLowerCase()).digest("hex").slice(0, 10);
      }
      const ttype = (r["Title Type"] || r.Type || r.type || "Movie").trim();
      const pos = Number(r.Position) || autoPos++;
      items.push({
        imdb,
        title: title || imdb,
        original: (r["Original Title"] || "").trim(),
        year: (r.Year || r.year || "").trim(),
        type: ttype,
        kind: mediaKind(ttype),
        genres: (r.Genres || r.genres || "").trim(),
        rating: (r["IMDb Rating"] || r.Rating || "").trim(),
        pos,
        imdb_url: (r.URL || (imdb.startsWith("tt") ? `https://www.imdb.com/title/${imdb}/` : "")).trim(),
        custom: false,
      });
    }
    items.sort((a, b) => a.pos - b.pos);
    return items;
  } catch {
    return [];
  }
}

function loadState() {
  const widget = getWidgetInfo();
  const base = {
    folder: widget.movieWallFolder || defaultPicturesFolder(),
    approved: {},
    rejected: {},
    skipped: [],
    custom_titles: [],
    last_imdb: "",
    slideshow: { minutes: widget.movieWallMinutes || 30, shuffle: true, enabled_at: null },
  };
  if (fs.existsSync(STATE_PATH)) {
    try {
      const saved = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
      Object.assign(base, saved);
    } catch {}
  }
  if (!Array.isArray(base.custom_titles)) base.custom_titles = [];
  if (!Array.isArray(base.skipped)) base.skipped = [];
  if (!base.folder) base.folder = widget.movieWallFolder || defaultPicturesFolder();
  return base;
}

const STATE = loadState();
let WATCHLIST = [];
let WATCHLIST_BY_IMDB = new Map();
const PREFETCH_SEEN = new Set();

function rebuildWatchlist() {
  const csvItems = loadCsvWatchlist();
  const seen = new Set();
  const merged = [];
  let pos = 1;
  // Custom titles appear at top so freshly added titles are immediately visible
  for (const ct of STATE.custom_titles || []) {
    if (!ct || !ct.imdb || seen.has(ct.imdb)) continue;
    seen.add(ct.imdb);
    merged.push({
      imdb: ct.imdb,
      title: ct.title || ct.imdb,
      original: ct.original || "",
      year: ct.year || "",
      type: ct.type || "Movie",
      kind: mediaKind(ct.type || ct.kind || "Movie"),
      genres: ct.genres || "",
      rating: ct.rating || "",
      pos: pos++,
      imdb_url: ct.imdb_url || (ct.imdb.startsWith("tt") ? `https://www.imdb.com/title/${ct.imdb}/` : ""),
      custom: true,
    });
  }
  for (const it of csvItems) {
    if (seen.has(it.imdb)) continue;
    seen.add(it.imdb);
    merged.push({ ...it, pos: pos++ });
  }
  WATCHLIST = merged;
  WATCHLIST_BY_IMDB = new Map(merged.map((x) => [x.imdb, x]));
  if (!STATE.last_imdb && WATCHLIST.length) {
    STATE.last_imdb = WATCHLIST[0].imdb;
  }
}

rebuildWatchlist();

function saveState() {
  const tmp = STATE_PATH + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(STATE, null, 2), "utf8");
  fs.renameSync(tmp, STATE_PATH);
}

function syncFolderState() {
  const folder = STATE.folder;
  fs.mkdirSync(folder, { recursive: true });
  const diskFiles = new Map();
  try {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (!/\.(?:jpg|jpeg|png|webp)$/i.test(entry.name)) continue;
      try {
        diskFiles.set(entry.name, fs.statSync(path.join(folder, entry.name)));
      } catch {}
    }
  } catch {}

  let changed = false;
  const knownFiles = new Map();
  for (const [imdb, lst] of Object.entries(STATE.approved || {})) {
    const kept = [];
    for (const rec of Array.isArray(lst) ? lst : []) {
      const fn = rec.filename || "";
      if (diskFiles.has(fn)) {
        kept.push(rec);
        knownFiles.set(fn, [imdb, rec]);
      } else {
        changed = true;
      }
    }
    if (kept.length) STATE.approved[imdb] = kept;
    else {
      delete STATE.approved[imdb];
      changed = true;
    }
  }
  if (changed) saveState();

  return [...diskFiles.entries()]
    .sort((a, b) => b[1].mtimeMs - a[1].mtimeMs)
    .map(([fn, st]) => {
      const info = knownFiles.get(fn);
      const imdb = info ? info[0] : "";
      const rec = info ? info[1] : {};
      const item = WATCHLIST_BY_IMDB.get(imdb) || {};
      return {
        filename: fn,
        size: st.size,
        mtime: st.mtimeMs / 1000,
        imdb,
        title: item.title || fn,
        year: item.year || "",
        source_name: rec.source_name || "Plik w folderze",
        w: rec.w || 0,
        h: rec.h || 0,
        url: rec.url || "",
      };
    });
}

function safeFilename(text) {
  const s = String(text || "")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "")
    .trim()
    .replace(/\.+$/, "");
  return (s.slice(0, 72) || "tapeta").trim();
}

function imgCachePath(url) {
  fs.mkdirSync(IMG_CACHE, { recursive: true });
  return path.join(IMG_CACHE, crypto.createHash("md5").update(url).digest("hex"));
}

function pruneImgCache() {
  try {
    const entries = fs
      .readdirSync(IMG_CACHE, { withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => {
        const p = path.join(IMG_CACHE, e.name);
        const st = fs.statSync(p);
        return { p, size: st.size, atimeMs: st.atimeMs };
      });
    let total = entries.reduce((acc, e) => acc + e.size, 0);
    if (total <= IMG_CACHE_MAX_BYTES) return;
    entries.sort((a, b) => a.atimeMs - b.atimeMs);
    for (const e of entries) {
      if (total <= IMG_CACHE_MAX_BYTES * 0.75) break;
      try {
        fs.unlinkSync(e.p);
        total -= e.size;
      } catch {}
    }
  } catch {}
}

async function fetchImageCached(rawUrl, referer = "") {
  const url = cleanUrl(rawUrl);
  const cpath = imgCachePath(url);
  if (fs.existsSync(cpath)) {
    try {
      const data = fs.readFileSync(cpath);
      const { ok, ext } = isValidImageBytes(data);
      if (ok) {
        const [w, h] = imgDims(data);
        return { data, ext, w, h };
      }
    } catch {}
  }

  const hdrs = {};
  if (referer) {
    hdrs.Referer = referer;
  } else {
    try {
      const u = new URL(url);
      hdrs.Referer = `${u.protocol}//${u.host}/`;
    } catch {}
  }

  const { status, data } = await httpGet(url, { headers: hdrs, timeoutMs: 18000 });
  if (status < 200 || status >= 300) throw new Error(`HTTP ${status}`);
  const { ok, ext } = isValidImageBytes(data);
  if (!ok) throw new Error("Plik nie jest poprawnym obrazem (JPG/PNG/WebP)");
  const [w, h] = imgDims(data);
  try {
    const tmp = cpath + ".tmp";
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, cpath);
  } catch {}
  if (data.length > 50000) setImmediate(pruneImgCache);
  return { data, ext, w, h };
}

function mimeForExt(ext) {
  return (
    {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
    }[String(ext || "").toLowerCase()] || "application/octet-stream"
  );
}

async function prefetchWorker(imdbs) {
  for (const imdb of imdbs.slice(0, 3)) {
    if (PREFETCH_SEEN.has(imdb)) continue;
    const item = WATCHLIST_BY_IMDB.get(imdb);
    if (!item) continue;
    PREFETCH_SEEN.add(imdb);
    const tier1 = applicableSources(item, 1).map((s) => s.id);
    try {
      await searchMany(item, tier1, SEARCH_CACHE, { page: 1 });
    } catch {}
  }
}

function runPowerShell(args, timeoutMs = 60000) {
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", ...args],
      { timeout: timeoutMs, windowsHide: true, encoding: "utf8" },
      (err, stdout, stderr) => {
        resolve({ code: err ? err.code || 1 : 0, stdout: String(stdout || ""), stderr: String(stderr || "") });
      }
    );
  });
}

async function browseWindowsFolder(initialDir) {
  const initEsc = String(initialDir || "").replace(/'/g, "''");
  const script = `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object System.Windows.Forms.Form
$f.TopMost = $true
$dlg = New-Object System.Windows.Forms.FolderBrowserDialog
$dlg.Description = 'Wybierz folder z tapetami dla YTMusicTaskbar'
$dlg.ShowNewFolderButton = $true
if ('${initEsc}' -and (Test-Path '${initEsc}')) { $dlg.SelectedPath = '${initEsc}' }
$res = $dlg.ShowDialog($f)
$f.Dispose()
if ($res -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dlg.SelectedPath }
`;
  const r = await runPowerShell(["-STA", "-Command", script], 120000);
  const picked = r.stdout.trim();
  return picked || "";
}

function sendJson(res, obj, status = 200) {
  const raw = Buffer.from(JSON.stringify(obj), "utf8");
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": raw.length,
    "Cache-Control": "no-store",
  });
  res.end(raw);
}

function sendBytes(res, buf, contentType, status = 200, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Content-Length": buf.length,
    ...extraHeaders,
  });
  res.end(buf);
}

function readJsonBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        resolve(text ? JSON.parse(text) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

async function handleRequest(req, res) {
  const parsed = new URL(req.url || "/", "http://127.0.0.1");
  const pathname = parsed.pathname;
  const qs = parsed.searchParams;

  if (req.method === "GET") {
    if (pathname === "/api/health") {
      return sendJson(res, { ok: true, app: "YTMusicTaskbar-Wallpapers" });
    }

    if (pathname === "/" || pathname === "/index.html") {
      const data = fs.readFileSync(path.join(HERE, "index.html"));
      return sendBytes(res, data, "text/html; charset=utf-8", 200, { "Cache-Control": "no-store" });
    }

    if (pathname === "/api/state") {
      const files = syncFolderState();
      return sendJson(res, {
        watchlist: WATCHLIST,
        sources: SOURCES_META,
        state: STATE,
        folder_files: files,
        widget: getWidgetInfo(),
      });
    }

    if (pathname === "/api/search") {
      const imdb = qs.get("imdb") || "";
      const item = WATCHLIST_BY_IMDB.get(imdb);
      if (!item) return sendJson(res, { error: "Nieznany tytuł" }, 404);
      const sourceId = (qs.get("source") || "").trim();
      const tierStr = (qs.get("tier") || "1").trim();
      const page = Math.max(1, Number(qs.get("page") || 1) || 1);
      const customQ = (qs.get("q") || "").trim();
      const force = qs.get("force") === "1";

      let sids;
      if (sourceId) sids = [sourceId];
      else if (customQ) {
        sids = ["wallhaven", "bing_wallpaper", "bing_stills", "bing_textless"];
        if (item.kind === "game") sids.unshift("steam");
      } else if (tierStr === "all") sids = applicableSources(item).map((s) => s.id);
      else if (tierStr === "2") sids = applicableSources(item, 2).map((s) => s.id);
      else sids = applicableSources(item, 1).map((s) => s.id);

      const results = await searchMany(item, sids, SEARCH_CACHE, { page, customQ, force });
      return sendJson(res, { imdb, page, q: customQ, results });
    }

    if (pathname === "/api/prefetch") {
      const imdbs = (qs.get("imdbs") || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      prefetchWorker(imdbs).catch(() => {});
      return sendJson(res, { ok: true });
    }

    if (pathname === "/api/img") {
      const url = qs.get("url") || "";
      const ref = qs.get("ref") || "";
      if (!url || (!url.startsWith("http://") && !url.startsWith("https://"))) {
        return sendJson(res, { error: "Zły URL" }, 400);
      }
      try {
        const { data, ext, w, h } = await fetchImageCached(url, ref);
        if (w > 0 && h > 0 && (w < h || w < 800)) {
          return sendJson(res, { error: `Obraz za mały lub pionowy (${w}x${h})` }, 422);
        }
        return sendBytes(res, data, mimeForExt(ext), 200, {
          "Cache-Control": "public, max-age=86400",
          "X-Img-Width": String(w),
          "X-Img-Height": String(h),
        });
      } catch (e) {
        return sendJson(res, { error: String(e.message || e) }, 502);
      }
    }

    if (pathname === "/api/local-img") {
      const fn = path.basename(qs.get("file") || "");
      if (!fn) return sendJson(res, { error: "Brak pliku" }, 400);
      const fp = path.join(STATE.folder, fn);
      if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
        return sendJson(res, { error: "Plik nie istnieje" }, 404);
      }
      const data = fs.readFileSync(fp);
      return sendBytes(res, data, mimeForExt(path.extname(fn)), 200, { "Cache-Control": "public, max-age=3600" });
    }

    return sendJson(res, { error: "Not found" }, 404);
  }

  if (req.method === "POST") {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, { error: "Niepoprawny JSON" }, 400);
    }

    if (pathname === "/api/approve") {
      const imdb = String(body.imdb || "");
      const url = String(body.url || "");
      const ref = String(body.referer || "");
      const source = String(body.source || "web");
      const sourceName = String(body.source_name || source);
      const item = WATCHLIST_BY_IMDB.get(imdb) || {};
      const title = item.title || body.title || "Tapeta";
      const year = item.year || body.year || "";
      if (!url) return sendJson(res, { error: "Brak URL obrazu" }, 400);

      let img;
      try {
        img = await fetchImageCached(url, ref);
      } catch (e) {
        return sendJson(res, { error: `Nie udało się pobrać obrazu: ${e.message || e}` }, 502);
      }

      const folder = STATE.folder;
      fs.mkdirSync(folder, { recursive: true });
      const urlHash = crypto.createHash("md5").update(url).digest("hex").slice(0, 8);
      const yrPart = year ? ` (${year})` : "";
      const fname = `${safeFilename(title)}${yrPart} [${source}_${urlHash}]${img.ext}`;
      const dest = path.join(folder, fname);
      fs.writeFileSync(dest + ".part", img.data);
      fs.renameSync(dest + ".part", dest);

      const rec = {
        filename: fname,
        url,
        source,
        source_name: sourceName,
        w: img.w || Number(body.w) || 0,
        h: img.h || Number(body.h) || 0,
        added_at: Date.now() / 1000,
      };
      const prev = Array.isArray(STATE.approved[imdb]) ? STATE.approved[imdb] : [];
      STATE.approved[imdb] = prev.filter((x) => x.filename !== fname).concat([rec]);
      STATE.skipped = (STATE.skipped || []).filter((x) => x !== imdb);
      if (Array.isArray(STATE.rejected[imdb])) {
        STATE.rejected[imdb] = STATE.rejected[imdb].filter((u) => u !== url);
      }
      saveState();

      // If widget has no MovieWallFolder yet, automatically wire this folder into Settings.inc!
      const wInfo = getWidgetInfo();
      if (wInfo.exists && !wInfo.movieWallFolder) {
        updateSettingsInc(SETTINGS_PATH, { MovieWallFolder: folder });
        refreshRainmeterSkin();
      }

      const files = syncFolderState();
      return sendJson(res, { ok: true, entry: rec, folder_files: files, widget: getWidgetInfo() });
    }

    if (pathname === "/api/remove") {
      const fn = path.basename(String(body.filename || ""));
      if (!fn) return sendJson(res, { error: "Brak nazwy pliku" }, 400);
      const fp = path.join(STATE.folder, fn);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
      const files = syncFolderState();
      return sendJson(res, { ok: true, folder_files: files, approved: STATE.approved });
    }

    if (pathname === "/api/reject") {
      const imdb = String(body.imdb || "");
      const urls = Array.isArray(body.urls) ? body.urls : body.url ? [body.url] : [];
      if (body.reset) {
        delete STATE.rejected[imdb];
      } else {
        const lst = Array.isArray(STATE.rejected[imdb]) ? STATE.rejected[imdb] : [];
        for (const u of urls) {
          if (u && !lst.includes(u)) lst.push(u);
        }
        STATE.rejected[imdb] = lst;
      }
      saveState();
      return sendJson(res, { ok: true, rejected: STATE.rejected[imdb] || [] });
    }

    if (pathname === "/api/skip") {
      const imdb = String(body.imdb || "");
      const skipped = body.skipped !== false;
      if (skipped && !STATE.skipped.includes(imdb)) STATE.skipped.push(imdb);
      else if (!skipped) STATE.skipped = STATE.skipped.filter((x) => x !== imdb);
      saveState();
      return sendJson(res, { ok: true, skipped: STATE.skipped });
    }

    if (pathname === "/api/prefs") {
      if (typeof body.last_imdb === "string") STATE.last_imdb = body.last_imdb;
      if (typeof body.folder === "string" && body.folder.trim()) {
        const expanded = body.folder.trim().replace(/%([^%]+)%/g, (_, n) => process.env[n] || `%${n}%`);
        fs.mkdirSync(expanded, { recursive: true });
        STATE.folder = expanded;
      }
      if (body.slideshow && typeof body.slideshow === "object") {
        STATE.slideshow = { ...STATE.slideshow, ...body.slideshow };
      }
      saveState();
      const files = syncFolderState();
      return sendJson(res, { ok: true, state: STATE, folder_files: files, widget: getWidgetInfo() });
    }

    if (pathname === "/api/import-csv") {
      const csvText = String(body.csv || "");
      if (!csvText.trim()) return sendJson(res, { error: "Pusty plik CSV" }, 400);
      const parsedRows = parseCsvRows(csvText);
      if (!parsedRows.length) {
        return sendJson(res, { error: "Nie rozpoznano tytułów w pliku CSV (wymagany eksport z IMDb lub kolumna Title)." }, 400);
      }
      fs.writeFileSync(CSV_PATH + ".tmp", csvText, "utf8");
      fs.renameSync(CSV_PATH + ".tmp", CSV_PATH);
      rebuildWatchlist();
      if (WATCHLIST.length) STATE.last_imdb = WATCHLIST[0].imdb;
      saveState();
      return sendJson(res, { ok: true, count: parsedRows.length, watchlist: WATCHLIST, state: STATE });
    }

    if (pathname === "/api/add-title") {
      const rawTitle = String(body.title || "").trim();
      if (!rawTitle) return sendJson(res, { error: "Podaj tytuł filmu, serialu lub gry." }, 400);
      const reqKind = String(body.kind || "").trim().toLowerCase();
      let imdb = String(body.imdb || "").trim();
      let title = rawTitle;
      let year = String(body.year || "").trim();
      let type = reqKind === "tv" ? "TV Series" : reqKind === "game" ? "Video Game" : "Movie";

      if (!imdb && reqKind !== "game") {
        const hit = await lookupImdbSuggestion(rawTitle, reqKind);
        if (hit) {
          imdb = hit.imdb;
          if (!year && hit.year) year = hit.year;
          if (!reqKind && hit.type) type = hit.type;
        }
      }
      if (!imdb) {
        imdb = "custom_" + crypto.createHash("md5").update(`${title.toLowerCase()}|${year}|${type}`).digest("hex").slice(0, 10);
      }

      const existing = WATCHLIST_BY_IMDB.get(imdb);
      if (!existing) {
        STATE.custom_titles.unshift({ imdb, title, year, type, kind: mediaKind(type) });
      }
      STATE.last_imdb = imdb;
      saveState();
      rebuildWatchlist();
      return sendJson(res, { ok: true, item: WATCHLIST_BY_IMDB.get(imdb), watchlist: WATCHLIST, state: STATE });
    }

    if (pathname === "/api/delete-title") {
      const imdb = String(body.imdb || "").trim();
      if (!imdb) return sendJson(res, { error: "Brak ID tytułu" }, 400);
      STATE.custom_titles = (STATE.custom_titles || []).filter((x) => x.imdb !== imdb);
      saveState();
      rebuildWatchlist();
      return sendJson(res, { ok: true, watchlist: WATCHLIST, state: STATE });
    }

    if (pathname === "/api/browse-folder") {
      const picked = await browseWindowsFolder(STATE.folder);
      if (!picked) return sendJson(res, { ok: false, cancelled: true });
      fs.mkdirSync(picked, { recursive: true });
      STATE.folder = picked;
      saveState();
      const files = syncFolderState();
      return sendJson(res, { ok: true, folder: picked, state: STATE, folder_files: files });
    }

    if (pathname === "/api/widget-sync") {
      const validModes = new Set(["Ambient", "Center", "Fill", "Off"]);
      const updates = {};
      if (typeof body.wallpaperMode === "string" && validModes.has(body.wallpaperMode)) {
        updates.WallpaperMode = body.wallpaperMode;
      }
      if (typeof body.movieWallFolder === "string") {
        const folder = body.movieWallFolder.trim();
        if (folder) {
          fs.mkdirSync(folder, { recursive: true });
          STATE.folder = folder;
        }
        updates.MovieWallFolder = folder;
      }
      if (body.movieWallMinutes !== undefined && body.movieWallMinutes !== null) {
        const mins = Math.max(0, Math.min(1440, Number(body.movieWallMinutes) || 0));
        updates.MovieWallMinutes = String(mins);
        STATE.slideshow = { ...STATE.slideshow, minutes: mins };
      }
      saveState();
      const saved = updateSettingsInc(SETTINGS_PATH, updates);
      const refreshed = saved ? refreshRainmeterSkin() : false;
      const files = syncFolderState();
      return sendJson(res, {
        ok: true,
        saved,
        refreshed,
        widget: getWidgetInfo(),
        state: STATE,
        folder_files: files,
      });
    }

    if (pathname === "/api/slideshow") {
      const minutes = Math.max(1, Number(body.minutes ?? STATE.slideshow?.minutes ?? 30) || 30);
      const shuffle = body.shuffle !== undefined ? Boolean(body.shuffle) : STATE.slideshow?.shuffle !== false;
      const advanceOnly = Boolean(body.advance_only);
      const ps1 = path.join(HERE, "set_slideshow.ps1");
      const psArgs = ["-File", ps1, "-Folder", STATE.folder, "-Minutes", String(minutes)];
      if (!shuffle) psArgs.push("-NoShuffle");
      if (advanceOnly) psArgs.push("-AdvanceOnly");
      const r = await runPowerShell(psArgs, 30000);
      if (r.code !== 0) {
        return sendJson(res, { ok: false, error: (r.stderr || r.stdout || "Błąd PowerShell").trim() }, 500);
      }
      if (!advanceOnly) {
        STATE.slideshow = { minutes, shuffle, enabled_at: Date.now() / 1000 };
        saveState();
      }
      return sendJson(res, { ok: true, message: r.stdout.trim(), slideshow: STATE.slideshow });
    }

    if (pathname === "/api/open-folder") {
      fs.mkdirSync(STATE.folder, { recursive: true });
      try {
        const child = spawn("explorer.exe", [STATE.folder], { detached: true, stdio: "ignore" });
        child.unref();
      } catch {}
      return sendJson(res, { ok: true });
    }

    return sendJson(res, { error: "Not found" }, 404);
  }

  return sendJson(res, { error: "Method not allowed" }, 405);
}

function listenOnPort(server, port) {
  return new Promise((resolve, reject) => {
    const onErr = (err) => {
      server.off("listening", onOk);
      reject(err);
    };
    const onOk = () => {
      server.off("error", onErr);
      resolve(server.address().port);
    };
    server.once("error", onErr);
    server.once("listening", onOk);
    server.listen(port, "127.0.0.1");
  });
}

async function main() {
  fs.mkdirSync(STATE.folder, { recursive: true });
  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      try {
        sendJson(res, { error: String(err?.message || err) }, 500);
      } catch {}
    });
  });

  let boundPort = null;
  for (let p = ARGS.port; p < ARGS.port + 50; p++) {
    try {
      boundPort = await listenOnPort(server, p);
      break;
    } catch {}
  }
  if (!boundPort) {
    boundPort = await listenOnPort(server, 0);
  }

  const url = `http://127.0.0.1:${boundPort}/`;
  console.log(`YTMusicTaskbar Wallpapers Studio listening on ${url}`);
  console.log(`Folder: ${STATE.folder}`);
  console.log(`Settings.inc: ${SETTINGS_PATH}`);

  if (ARGS.openBrowser) {
    setTimeout(() => {
      try {
        const child = spawn("cmd.exe", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true });
        child.unref();
      } catch {}
    }, 350);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
