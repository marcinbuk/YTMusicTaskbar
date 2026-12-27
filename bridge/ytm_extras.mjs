// Extras for ytm_pear_bridge.mjs (popup = Queue\Queue.ini, plugin = YTMQueue*.dll, named in version.json):
//   1. song/artist search in the popup          4. music comes back after a film or stream stops
//   2. recently played                          5. quieter music while a full-screen game is in front
//   3. adding the playing song to a playlist    6. sleep timer (music, Kodi, browser)
//   7. song lyrics in time with the music (TitleTip\TitleTip.ini shows them on hover)
// The bridge loads this file at start and restarts itself when the file changes. Without it the bridge works as before.
import fs from "node:fs";
import path from "node:path";

const SONGS_FILTER = "EgWKAQIIAWoMEA4QChADEAQQCRAF"; // YouTube Music search filter: songs only
const ROW_OPENS_LIST = "›"; // the plugin does not mark rows with this sign as playing (they open another list)
const HISTORY_MAX = 200;
const HISTORY_MIN_PLAY_S = 3;
const FOREIGN_IDX = 900000; // queue row of a song that plays outside the current playlist
const VIEW_HISTORY = 2;
const VIEW_SEARCH = 3;
const VIEW_PICKER = 4;
const MINUTE_MS = Number(process.env.YTM_MINUTE_MS) || 60000; // shorter in tests

// Full-screen programs that are not games (DuckIgnore in Settings.inc adds more).
const NOT_GAMES = [
  "chrome", "msedge", "firefox", "opera", "brave", "vivaldi", "kodi", "vlc", "mpv", "mpc-hc64", "mpc-be64", "potplayermini64",
  "youtube music", "spotify", "netflix", "plex", "jellyfinmediaplayer", "explorer", "rainmeter", "searchhost", "startmenuexperiencehost",
  "shellexperiencehost", "lockapp", "logonui", "applicationframehost", "screenclippinghost", "snippingtool", "powerpnt", "winword",
  "excel", "acrobat", "acrord32", "photos", "code", "devenv", "windowsterminal", "mstsc", "teams", "ms-teams", "zoom", "obs64", "claude",
  "antigravity",
];

// ---------------------------------------------------------------- text and search results
const runsText = (o) => (o ? (Array.isArray(o.runs) ? o.runs.map((r) => r.text || "").join("") : String(o.simpleText || "")) : "");
// Artists are separate runs; YouTube writes the link before the last one in the app language ("i" / "oraz"): show "&"
const AMP_RUNS = new Set([" i ", " oraz "]);
const runsTextAmp = (o) => (Array.isArray(o?.runs) ? o.runs.map((r) => (!r?.navigationEndpoint && AMP_RUNS.has(r?.text) ? " & " : r?.text || "")).join("") : runsText(o));
const ampArtists = (a) => String(a || "").replace(/ (?:i|oraz) /g, " & ");

const normText = (s) => String(s || "")
  .toLowerCase()
  .replace(/ł/g, "l")
  .normalize("NFD")
  .replace(/[̀-ͯ]/g, "")
  .replace(/[^\p{L}\p{N}]+/gu, " ")
  .trim();

function walk(node, visit) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const x of node) walk(x, visit);
    return;
  }
  for (const k of Object.keys(node)) {
    if (visit(k, node[k]) !== true) walk(node[k], visit);
  }
}

function songFromRow(r) {
  const cols = (r.flexColumns || []).map((c) => c?.musicResponsiveListItemFlexColumnRenderer?.text);
  const title = runsText(cols[0]).trim();
  const vid = String(
    r.playlistItemData?.videoId ||
    r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId || "",
  );
  if (!title || !vid) return null;
  const parts = runsTextAmp(cols[1]).split("•").map((s) => s.trim()).filter(Boolean);
  let dur = "";
  if (/^\d{1,3}(:\d{2}){1,2}$/.test(parts[parts.length - 1] || "")) dur = parts.pop();
  const artists = [];
  for (const run of cols[1]?.runs || []) {
    const be = run?.navigationEndpoint?.browseEndpoint;
    const type = be?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType || "";
    if (be?.browseId && type === "MUSIC_PAGE_TYPE_ARTIST") artists.push({ id: String(be.browseId), name: String(run.text || "").trim() });
  }
  const th = r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
  const pick = th.find((t) => (t.width || 0) >= 80) || th[th.length - 1];
  return { vid, title, artist: parts.join(" • "), dur, artists, cover: String(pick?.url || "") };
}

export function parseSongSearch(json) {
  const songs = [];
  const seen = new Set();
  const queries = new Set();
  let more = "";
  walk(json, (k, v) => {
    if (k === "musicResponsiveListItemRenderer") {
      const s = songFromRow(v || {});
      if (s && !seen.has(s.vid)) {
        seen.add(s.vid);
        songs.push(s);
      }
      return true;
    }
    if (k === "searchEndpoint" && v?.query) queries.add(String(v.query));
    if (k === "nextContinuationData" && v?.continuation && !more) more = String(v.continuation);
    return false;
  });
  return { songs, more, queries };
}

// Artist whose name is (the beginning of) what was typed and who really dominates the results.
export function findArtist(query, songs) {
  const q = normText(query);
  if (q.length < 2 || !songs.length) return null;
  const byId = new Map();
  for (const s of songs) {
    for (const a of s.artists) {
      const e = byId.get(a.id) || { id: a.id, name: a.name, n: 0, cover: s.cover };
      e.n++;
      byId.set(a.id, e);
    }
  }
  let best = null;
  for (const a of byId.values()) {
    const n = normText(a.name);
    if (!n) continue;
    const exact = n === q || n.replace(/^the /, "") === q;
    const starts = q.length >= 3 && n.startsWith(q) && a.n >= Math.max(3, songs.length * 0.3);
    if (!exact && !starts) continue;
    const score = (exact ? 1000 : 0) + a.n;
    if (!best || score > best.score) best = { ...a, score };
  }
  return best;
}

function findArtistRadio(json, artistId, name) {
  let byId = "";
  let byName = "";
  const radioOf = (node) => {
    let id = "";
    walk(node?.menu, (k, v) => {
      if (k === "watchPlaylistEndpoint" && String(v?.playlistId || "").startsWith("RDEM") && !id) id = String(v.playlistId);
      return false;
    });
    return id;
  };
  const opens = (node) => {
    const ids = new Set();
    for (const part of [node?.onTap, node?.navigationEndpoint, node?.title]) {
      walk({ part }, (k, v) => {
        if (k === "browseEndpoint" && v?.browseId) ids.add(String(v.browseId));
        return false;
      });
    }
    return ids;
  };
  walk(json, (k, v) => {
    if (k !== "musicCardShelfRenderer" && k !== "musicResponsiveListItemRenderer") return false;
    const id = radioOf(v);
    if (id) {
      const title = runsText(v.title) || runsText(v.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text);
      if (!byId && opens(v).has(artistId)) byId = id;
      if (!byName && normText(title) === normText(name)) byName = id;
    }
    return false;
  });
  return byId || byName;
}

export function agoLabel(at, now = Date.now()) {
  const min = Math.floor((now - at) / 60000);
  if (min < 60) return `${Math.max(1, min)} min`;
  const d = new Date(at);
  const t = new Date(now);
  const p2 = (n) => String(n).padStart(2, "0");
  if (d.toDateString() === t.toDateString()) return `${d.getHours()}:${p2(d.getMinutes())}`;
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "yesterday";
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}`;
}

// ---------------------------------------------------------------- settings file (Rainmeter .inc, UTF-16 LE with BOM)
function readTextFile(file) {
  const b = fs.readFileSync(file);
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return { text: b.subarray(2).toString("utf16le"), enc: "utf16le" };
  if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return { text: b.subarray(3).toString("utf8"), enc: "utf8bom" };
  return { text: b.toString("utf8"), enc: "utf8" };
}

function writeFileAtomic(file, data) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

const OPTION_KEYS = ["AutoResume", "AutoResumeDelay", "DuckInGames", "DuckVolume", "DuckIgnore", "TmdbApiKey", "Lyrics", "LyricsLrclib"];

// ---------------------------------------------------------------- lyrics sources
const YTM_API = "https://music.youtube.com/youtubei/v1";
const YTM_WEB = { clientName: "WEB_REMIX", clientVersion: "1.20241211.01.00", hl: "en", gl: "US" };
const YTM_ANDROID = { clientName: "ANDROID_MUSIC", clientVersion: "7.21.50", androidSdkVersion: 30, hl: "en", gl: "US" };
const UA_ANDROID = "com.google.android.apps.youtube.music/7.21.50 (Linux; U; Android 11) gzip";
const UA_DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const LRCLIB_API = "https://lrclib.net/api";
const LRCLIB_UA = "YTMusicTaskbar (https://github.com/marcinbuk/YTMusicTaskbar)";

async function ytmPost(endpoint, client, ua, body) {
  const r = await fetch(`${YTM_API}/${endpoint}?prettyPrint=false`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": ua, Origin: "https://music.youtube.com", "X-Origin": "https://music.youtube.com" },
    body: JSON.stringify({ context: { client }, ...body }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`${endpoint} HTTP ${r.status}`);
  return r.json();
}

// YouTube Music's own lyrics (LyricFind, Musixmatch). Its Android app gets them with times; lyrics without times are no use here.
export async function lyricsFromYtm(videoId) {
  const nx = await ytmPost("next", YTM_WEB, UA_DESKTOP, { videoId, isAudioOnly: true });
  const tabs = nx?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs || [];
  const browseId = tabs.map((t) => t?.tabRenderer?.endpoint?.browseEndpoint?.browseId).find((id) => String(id || "").startsWith("MPLYt"));
  if (!browseId) return null;
  const br = await ytmPost("browse", YTM_ANDROID, UA_ANDROID, { browseId });
  const data = br?.contents?.elementRenderer?.newElement?.type?.componentType?.model?.timedLyricsModel?.lyricsData;
  const rows = Array.isArray(data?.timedLyricsData) ? data.timedLyricsData : [];
  const lines = [];
  for (const row of rows) {
    const t = Number(row?.cueRange?.startTimeMilliseconds);
    if (row?.cueRange?.startTimeMilliseconds == null || !Number.isFinite(t)) return null;
    const e = Number(row?.cueRange?.endTimeMilliseconds);
    lines.push({ t, e: Number.isFinite(e) ? e : 0, x: String(row?.lyricLine || "").trim() });
  }
  if (lines.length < 2) return null;
  lines.sort((a, b) => a.t - b.t);
  const by = String(data?.sourceMessage || "").replace(/^\s*source:\s*/i, "").trim();
  return { lines, src: by || "YouTube Music" };
}

// "[mm:ss.xx] text" lines; one line may carry several times. Anybody can upload lyrics, so there are limits.
const LRC_MAX_LINES = 1000;
const LRC_MAX_LINE = 600; // characters, with the times
const LRC_MAX_TAGS = 16;

export function parseLrc(text) {
  const out = [];
  for (const line of String(text || "").slice(0, LRC_MAX_LINES * LRC_MAX_LINE).split(/\r?\n/, LRC_MAX_LINES * 2)) {
    const raw = line.slice(0, LRC_MAX_LINE);
    const tags = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)].slice(0, LRC_MAX_TAGS);
    if (!tags.length) continue;
    const x = raw.replace(/\[[^\][]*\]/g, "").trim();
    for (const m of tags) {
      const t = Math.round((Number(m[1]) * 60 + Number(m[2].replace(":", "."))) * 1000);
      if (Number.isFinite(t)) out.push({ t, e: 0, x });
    }
    if (out.length >= LRC_MAX_LINES) break;
  }
  out.sort((a, b) => a.t - b.t);
  return out.length >= 2 ? out : null;
}

// The JSON of an answer, unless it is far bigger than lyrics can be
async function smallJson(res, maxBytes = 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > maxBytes) throw new Error("the answer is too big");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const firstArtist = (a) => String(a || "").split(/\s*(?:,|&| feat\.? | ft\.? | x )\s*/i)[0].trim();
// "Song (feat. X)", "Song (2007 Remaster)", "Song [Official Video]": the plain title finds more
const plainTitle = (t) => String(t || "")
  .replace(/\s*[([](?:feat\.?|ft\.?|with|prod\.?|[^)\]]*remaster[^)\]]*|radio edit|explicit|official[^)\]]*)[^)\]]*[)\]]/gi, "")
  .trim();

// lrclib.net: community lyrics with times, for songs YouTube Music has none for
export async function lyricsFromLrclib(title, artist, album, durSec) {
  const get = async (url) => {
    const r = await fetch(url, { headers: { "User-Agent": LRCLIB_UA }, signal: AbortSignal.timeout(8000) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`lrclib HTTP ${r.status}`);
    return smallJson(r);
  };
  const artist1 = firstArtist(artist);
  if (!title || !artist1) return null;
  const q = new URLSearchParams({ track_name: title, artist_name: artist1, album_name: album || "" });
  if (durSec > 0) q.set("duration", String(Math.round(durSec)));
  let hit = await get(`${LRCLIB_API}/get?${q}`);
  if (!hit?.syncedLyrics) {
    const fits = (x) => x?.syncedLyrics && !(durSec > 0 && Math.abs(Number(x.duration || 0) - durSec) > 3);
    for (const name of [...new Set([title, plainTitle(title)])].filter(Boolean)) {
      const list = await get(`${LRCLIB_API}/search?${new URLSearchParams({ track_name: name, artist_name: artist1 })}`);
      hit = (Array.isArray(list) ? list : []).find(fits) || null;
      if (hit) break;
    }
  }
  const lines = hit?.syncedLyrics ? parseLrc(hit.syncedLyrics) : null;
  return lines ? { lines, src: "LRCLIB" } : null;
}

// The line sung at posMs and the next one ("♪" while nothing is sung)
export function lyricAt(lines, posMs) {
  const NOTE = "♪";
  if (!Array.isArray(lines) || !lines.length) return null;
  let i = -1;
  let lo = 0;
  let hi = lines.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= posMs) {
      i = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  const nextText = (from) => {
    for (let k = from; k < lines.length; k++) if (lines[k].x) return lines[k].x;
    return "";
  };
  if (i < 0) return { cur: NOTE, nxt: nextText(0) };
  const line = lines[i];
  const over = line.e > 0 && posMs > line.e + 1500; // a break between lines
  return { cur: !line.x || over ? NOTE : line.x, nxt: nextText(i + 1) };
}
const optionLine = (key) => new RegExp(`^([ \\t]*${key}[ \\t]*=)([^\\r\\n]*)`, "im");

export function createExtras(ctx) {
  const { state, kodi, startupPrep, pearFetch, logLine, sleep, qHash, toJpegUrl, cleanField } = ctx;
  const STATE_FILE = ctx.stateFile || path.join(ctx.dir, "ytm_extras_state.json");
  const HISTORY_FILE = ctx.historyFile || path.join(ctx.dir, "ytm_history.json");
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const send = (text) => ctx.send(text);
  const note = (text, ms = 3000) => send(`NOTE ${ms} ${cleanField(text)}`);
  const rowsText = (rows) => rows
    .map((r, i) => `${i}\t${r.sel ? 1 : 0}\t${cleanField(r.dur)}\t${cleanField(r.title)}\t${cleanField(r.artist)}\t${r.cover ? qHash(r.cover) : ""}`)
    .join("\n");

  // Every entry point is guarded: an error here must never stop the bridge itself.
  const guard = (name, fn, fallback) => (...args) => {
    try {
      const r = fn(...args);
      if (r && typeof r.then === "function") {
        return r.catch((err) => {
          logLine(`extras ${name} error: ${err?.message || err}`);
          return fallback;
        });
      }
      return r;
    } catch (err) {
      logLine(`extras ${name} error: ${err?.message || err}`);
      return fallback;
    }
  };

  // ---------------------------------------------------------------- saved state
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) || {}; } catch {}
  let savedJson = "";
  function saveState() {
    const next = {
      sleep: timer.mode ? { mode: timer.mode, until: timer.until, target: timer.target, label: timer.label, setAt: timer.setAt } : null,
      duck: duck.active ? { normal: duck.normal, target: duck.target } : null,
      fadeRestore: fadeRestore,
      armed: resume.armed ? { by: resume.by, at: Date.now() } : null,
    };
    const json = JSON.stringify(next);
    if (json === savedJson) return;
    savedJson = json;
    try { writeFileAtomic(STATE_FILE, json); } catch (err) { logLine(`extras: cannot save state (${err?.message || err})`); }
  }

  // ---------------------------------------------------------------- options (Settings.inc)
  const opts = { autoResume: true, resumeDelay: 4, duck: false, duckVolume: 35, ignore: new Set(NOT_GAMES), lyrics: true, lyricsLrclib: true };
  let settingsRest = null;
  function loadOptions() {
    let text = "";
    try { text = readTextFile(ctx.settingsFile).text; } catch { return false; }
    const get = (key) => text.match(optionLine(key))?.[2].trim();
    const num = (key, def, lo, hi) => {
      const v = Number(String(get(key) ?? "").replace(",", "."));
      return get(key) && Number.isFinite(v) ? clamp(v, lo, hi) : def;
    };
    opts.autoResume = (get("AutoResume") ?? "1") !== "0";
    opts.resumeDelay = num("AutoResumeDelay", 4, 1, 120);
    opts.duck = (get("DuckInGames") ?? "0") === "1";
    opts.duckVolume = num("DuckVolume", 35, 1, 100);
    const extra = String(get("DuckIgnore") || "").split(/[|,;]/).map((s) => s.trim().toLowerCase().replace(/\.exe$/, "")).filter(Boolean);
    opts.ignore = new Set([...NOT_GAMES, ...extra]);
    opts.lyrics = (get("Lyrics") ?? "1") !== "0";
    opts.lyricsLrclib = (get("LyricsLrclib") ?? "1") !== "0";
    // What is left after removing our own options: tells whether the widget itself needs a refresh.
    let rest = text;
    for (const key of OPTION_KEYS) rest = rest.replace(optionLine(key), "$1");
    const onlyOurs = settingsRest !== null && rest === settingsRest;
    settingsRest = rest;
    return onlyOurs;
  }

  function writeOption(key, value) {
    const { text, enc } = readTextFile(ctx.settingsFile);
    let next;
    if (optionLine(key).test(text)) next = text.replace(optionLine(key), `$1${value}`);
    else next = `${text.replace(/\s*$/, "")}\r\n${key}=${value}\r\n`;
    if (next === text) return;
    const body = enc === "utf16le"
      ? Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(next, "utf16le")])
      : Buffer.concat([enc === "utf8bom" ? Buffer.from([0xef, 0xbb, 0xbf]) : Buffer.alloc(0), Buffer.from(next, "utf8")]);
    writeFileAtomic(ctx.settingsFile, body);
  }

  const sendOptions = () => send(`OPTS AutoResume=${opts.autoResume ? 1 : 0} Duck=${opts.duck ? 1 : 0}`);

  function toggleOption(name) {
    const isDuck = /^duck$/i.test(name);
    if (!isDuck && !/^autoresume$/i.test(name)) return;
    const on = isDuck ? !opts.duck : !opts.autoResume;
    try {
      writeOption(isDuck ? "DuckInGames" : "AutoResume", on ? 1 : 0);
    } catch (err) {
      logLine(`extras: cannot change ${name} in Settings.inc (${err?.message || err})`);
      note("Failed to save setting");
      return;
    }
    loadOptions();
    if (isDuck) opts.duck = on;
    else opts.autoResume = on;
    if (!isDuck && !on) cancelResume();
    sendOptions();
    note(isDuck ? (on ? "Lower volume in games: on" : "Lower volume in games: off")
      : (on ? "Auto-resume: on" : "Auto-resume: off"));
    logLine(`extras: ${isDuck ? "DuckInGames" : "AutoResume"}=${on ? 1 : 0}`);
    checkDuck();
  }

  // ---------------------------------------------------------------- volume
  let volToken = 0;
  let fadeRestore = null; // volume to bring back if the bridge stops in the middle of a fade
  async function liveVolume() {
    const r = await pearFetch("/api/v1/volume", "GET", null, 3000);
    if (r.ok && typeof r.data?.state === "number") return { vol: Math.round(r.data.state), muted: Boolean(r.data.isMuted) };
    return { vol: Math.round(state.volume ?? 100), muted: Boolean(state.muted) };
  }
  async function setVolume(v) {
    await pearFetch("/api/v1/volume", "POST", { volume: v }, 3000);
    state.volume = v;
  }
  // Returns true when the whole change was made (false = another change took over).
  async function rampVolume(from, to, ms) {
    const token = ++volToken;
    const steps = Math.max(1, Math.round(ms / 80));
    let last = from;
    const t0 = Date.now();
    for (let i = 1; i <= steps; i++) {
      const wait = t0 + (ms * i) / steps - Date.now();
      if (wait > 0) await sleep(wait);
      if (token !== volToken || !state.pearAlive) return false;
      const v = Math.round(from + ((to - from) * i) / steps);
      if (v !== last) {
        last = v;
        await setVolume(v);
      }
    }
    return token === volToken;
  }

  // ---------------------------------------------------------------- 1. search
  const search = { want: null, running: false, lists: new Map(), seq: 0, sentAt: 0, loadingMore: false };
  const searchCache = new Map();
  let searchBusy = Promise.resolve();

  // YouTube Music answers searches one at a time: two at once would both get the first answer.
  function rawSearch(body) {
    const run = async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const r = await pearFetch("/api/v1/search", "POST", body, 9000);
        if (!r.ok || !r.data || typeof r.data !== "object") {
          if (attempt === 0 && state.pearAlive && r.status !== 404) {
            await sleep(250);
            continue;
          }
          return null;
        }
        // A late answer to an earlier question (after a timeout): ask again.
        const echoed = body.continuation ? new Set() : parseSongSearch(r.data).queries;
        if (echoed.size && !echoed.has(body.query) && attempt === 0) continue;
        return r.data;
      }
      return null;
    };
    const p = searchBusy.then(run, run);
    searchBusy = p.catch(() => {});
    return p;
  }

  const coverSmall = (url) => toJpegUrl(url, 120);
  const songRow = (s) => ({ kind: "song", vid: s.vid, title: s.title, artist: s.artist, dur: s.dur, cover: coverSmall(s.cover), artists: s.artists });

  async function findSongs(query) {
    const key = query.toLowerCase();
    const hit = searchCache.get(key);
    if (hit && Date.now() - hit.at < 600000) return hit;
    const json = await rawSearch({ query, params: SONGS_FILTER });
    if (!json) return null;
    const { songs, more } = parseSongSearch(json);
    const res = { at: Date.now(), query, songs, more };
    searchCache.set(key, res);
    if (searchCache.size > 40) searchCache.delete(searchCache.keys().next().value);
    return res;
  }

  function sendSearch(seq, kind) {
    const list = search.lists.get(seq);
    if (!list) return;
    for (const r of list.rows) r.sel = r.kind === "song" && Boolean(state.videoId) && r.vid === state.videoId;
    search.seq = seq;
    search.sentAt = Date.now();
    send(`SEARCHRES ${seq} ${kind}${list.label ? ` ${cleanField(list.label)}` : ""}\n${rowsText(list.rows)}`);
    ctx.enqueueCovers(list.rows, true, kind === "NEW" ? 0 : list.offset || 0, 24);
  }

  function putList(seq, list) {
    search.lists.delete(seq);
    search.lists.set(seq, list);
    while (search.lists.size > 4) search.lists.delete(search.lists.keys().next().value);
  }

  async function runSearches() {
    if (search.running) return;
    search.running = true;
    try {
      while (search.want) {
        const { seq, text } = search.want;
        search.want = null;
        const t0 = Date.now();
        const res = state.pearAlive ? await findSongs(text) : null;
        if (search.want) continue; // typed more in the meantime
        if (!res) {
          send(`SEARCHRES ${seq} ERR\n`);
          continue;
        }
        const rows = res.songs.map(songRow);
        const artist = findArtist(text, res.songs);
        if (artist) {
          rows.unshift({ kind: "artist", id: artist.id, title: artist.name, artist: "Artist – show songs", dur: ROW_OPENS_LIST, cover: coverSmall(artist.cover), query: text });
        }
        putList(seq, { rows, label: "", query: text, more: res.more, offset: 0 });
        sendSearch(seq, "NEW");
        logLine(`search: ${rows.length} results in ${Date.now() - t0} ms`);
      }
    } finally {
      search.running = false;
    }
  }

  function onSearch(arg) {
    const m = arg.match(/^(\d+)\s+(.+)$/s);
    if (!m) return;
    search.want = { seq: Number(m[1]), text: m[2].trim().replace(/\s+/g, " ").slice(0, 120) };
    runSearches().catch((err) => logLine(`search error: ${err?.message || err}`));
  }

  async function openArtist(seq, row) {
    const list = search.lists.get(seq);
    note(`Searching: ${row.title}…`, 6000);
    let res = await findSongs(row.title);
    if (!res && list) res = { songs: list.rows.filter((r) => r.kind === "song"), more: "" };
    if (!res || search.lists.get(seq) !== list) return;
    let songs = res.songs.filter((s) => s.artists.some((a) => a.id === row.id));
    if (songs.length < 3) songs = res.songs;
    const rows = [
      { kind: "radio", id: row.id, name: row.title, title: "Artist Radio", artist: `${row.title} & similar`, dur: "", cover: row.cover, vid: songs[0]?.vid || "" },
      ...songs.map(songRow),
    ];
    putList(seq, { rows, label: row.title, query: row.title, more: res.more, offset: 0, artistId: row.id });
    note("", 1);
    sendSearch(seq, "NEW");
  }

  // Scrolled near the end of the results: add the next page.
  async function moreResults(seq) {
    const list = search.lists.get(seq);
    if (!list || !list.more || search.loadingMore || search.want || list.rows.length >= 200) return;
    search.loadingMore = true;
    try {
      const token = list.more;
      list.more = "";
      const json = await rawSearch({ query: list.query, params: SONGS_FILTER, continuation: token });
      if (!json || search.lists.get(seq) !== list) return;
      const next = parseSongSearch(json);
      const have = new Set(list.rows.map((r) => r.vid));
      let songs = next.songs.filter((s) => !have.has(s.vid));
      if (list.artistId) songs = songs.filter((s) => s.artists.some((a) => a.id === list.artistId));
      list.more = next.more && next.more !== token ? next.more : "";
      if (!songs.length) return;
      list.rows.push(...songs.map(songRow));
      if (search.seq === seq && !search.want) sendSearch(seq, "UPD");
    } finally {
      search.loadingMore = false;
    }
  }

  async function playRadio(row) {
    let pid = "";
    const json = await rawSearch({ query: row.name });
    if (json) pid = findArtistRadio(json, row.id, row.name);
    if (!pid && row.vid) pid = `RDAMVM${row.vid}`;
    if (!pid) {
      note("Failed to start radio");
      return;
    }
    logLine(`ui cmd: artist radio ${pid} ("${row.name}")`);
    await ctx.runQueueCmd(`PLAYPL ${pid}`);
  }

  async function onSearchPlay(arg) {
    const [seq, idx] = arg.split(/\s+/).map((x) => parseInt(x, 10));
    const row = search.lists.get(seq)?.rows[idx];
    if (!row) return;
    if (row.kind === "artist") await openArtist(seq, row);
    else if (row.kind === "radio") await playRadio(row);
    else await playSong(row.vid, `search "${row.title}"`);
  }

  // ---------------------------------------------------------------- playing one chosen song
  const inserted = new Map(); // video id -> track counter; songs the widget put into the queue
  let trackCounter = 0;
  let lastPlay = { vid: "", at: 0 };

  async function playSong(vid, why) {
    if (!vid || (lastPlay.vid === vid && Date.now() - lastPlay.at < 1500)) return;
    lastPlay = { vid, at: Date.now() };
    if (!state.pearAlive) return;
    logLine(`ui cmd: play ${vid} (${why})`);
    startupPrep.userInteracted = true;
    state.lastAutoPauseMs = 0;
    state.activeAt = Date.now();
    ctx.pauseKodiForMusic("music started from the widget");
    let r = await pearFetch("/api/v1/play-now", "POST", { videoId: vid }, 10000);
    if (r.status === 404) r = await playNowOldApp(vid);
    if (!r.ok || r.data?.ok === false) {
      logLine(`play ${vid} failed: ${r.error || r.data?.reason || r.status}`);
      note("Failed to play song", 4000);
    }
    setTimeout(() => { ctx.syncSong(); ctx.syncQueue(); }, 450);
    setTimeout(() => { ctx.syncSong(); ctx.syncQueue(); }, 1300);
  }

  // YouTube Music without the /play-now route: put the song after the current one, then jump to it.
  async function playNowOldApp(vid) {
    const q = await pearFetch("/api/v1/queue-lite", "GET", null, 6000);
    const before = Number(q.data?.domCount) || 0;
    const inQueue = Array.isArray(q.data?.items) && q.data.items.some((x) => x?.v === vid);
    const recent = inserted.has(vid) && trackCounter - inserted.get(vid) < 25;
    if (q.ok && before > 0 && !inQueue && !recent) {
      await pearFetch("/api/v1/queue", "POST", { videoId: vid, insertPosition: "INSERT_AFTER_CURRENT_VIDEO" }, 5000);
      const until = Date.now() + 4000;
      while (Date.now() < until && state.pearAlive) {
        await sleep(60);
        const now = await pearFetch("/api/v1/queue-lite", "GET", null, 3000);
        if ((Number(now.data?.domCount) || 0) > before) {
          inserted.set(vid, trackCounter);
          break;
        }
      }
    }
    return pearFetch("/api/v1/play-queue-vid", "POST", { videoId: vid }, 8000);
  }

  // The popup shows the playlist order, so a song played from search/history would not be on the list:
  // show it right after the song that played before it.
  let lastSelVid = "";
  function decorateQueue(items) {
    if (!Array.isArray(items) || !items.length) return;
    const sel = items.find((x) => x.sel);
    if (sel) {
      lastSelVid = sel.vid;
      return;
    }
    if (!state.videoId || !state.title || items.some((x) => x.vid === state.videoId)) return;
    const at = items.findIndex((x) => x.vid === lastSelVid);
    const s = Math.round(state.duration || 0);
    items.splice(at + 1, 0, {
      idx: FOREIGN_IDX,
      vid: state.videoId,
      sel: true,
      dur: s > 0 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "",
      title: state.title,
      artist: state.artist,
      cover: coverSmall(state.cover),
    });
  }

  // ---------------------------------------------------------------- 2. recently played
  let history = [];
  let historyView = null;
  let historyViewAt = 0;
  let historySaveTimer = null;
  const playing = { vid: "", secs: 0, done: false };
  try {
    const j = JSON.parse(fs.readFileSync(HISTORY_FILE, "utf8"));
    if (Array.isArray(j?.items)) history = j.items.filter((x) => x?.v && x?.t).slice(0, HISTORY_MAX);
  } catch {}

  function writeHistory() {
    if (historySaveTimer) { clearTimeout(historySaveTimer); historySaveTimer = null; }
    try { writeFileAtomic(HISTORY_FILE, JSON.stringify({ items: history })); } catch (err) { logLine(`extras: cannot save history (${err?.message || err})`); }
  }

  function recordPlayed() {
    history = history.filter((x) => x.v !== state.videoId);
    history.unshift({ v: state.videoId, t: state.title, a: state.artist, c: coverSmall(state.cover), d: Math.round(state.duration || 0), at: Date.now() });
    if (history.length > HISTORY_MAX) history.length = HISTORY_MAX;
    if (!historySaveTimer) historySaveTimer = setTimeout(writeHistory, 1500);
    if (historyView && Date.now() - historyViewAt < 900000) sendHistory();
  }

  function sendHistory() {
    if (!historyView) return;
    const now = Date.now();
    const rows = historyView.map((x) => {
      const cur = Boolean(state.videoId) && x.v === state.videoId;
      return { sel: cur, dur: cur ? "now" : agoLabel(x.at, now), title: x.t, artist: ampArtists(x.a), cover: x.c };
    });
    send(`HISTORY\n${rowsText(rows)}`);
  }

  function openHistory() {
    historyView = history.slice();
    historyViewAt = Date.now();
    sendHistory();
    ctx.enqueueCovers(historyView.map((x) => ({ cover: x.c })), true, 0, 24);
  }

  // ---------------------------------------------------------------- 3. add to playlist
  let picker = null;
  function sendPicker() {
    if (!picker) return;
    const rows = picker.items.map((p) => ({ sel: false, dur: p.has ? "✓" : "", title: p.title, artist: p.sub, cover: p.cover }));
    send(`PICKER ${cleanField(picker.label)}\n${rowsText(rows)}`);
    ctx.enqueueCovers(picker.items, true, 0, 24);
  }

  async function openPicker() {
    if (!state.pearAlive || !state.videoId || !state.title) {
      picker = { vid: "", label: "Play a song first", items: [] };
      sendPicker();
      return;
    }
    const mine = { vid: state.videoId, label: `${state.title} – ${state.artist}`, items: [] };
    picker = mine;
    const known = new Map(ctx.playlists().map((p) => [p.id, p]));
    const r = await pearFetch("/api/v1/playlist-options", "POST", { videoId: mine.vid }, 10000);
    if (picker !== mine) return;
    if (r.ok && Array.isArray(r.data?.items)) {
      mine.items = r.data.items
        .filter((p) => p?.id && p.id !== "LM" && p.id !== "WL")
        .map((p) => ({ id: String(p.id), title: String(p.title || ""), has: Boolean(p.has), sub: known.get(String(p.id))?.sub || String(p.sub || ""), cover: known.get(String(p.id))?.cover || coverSmall(p.cover) || "" }));
    } else {
      // Older YouTube Music window: the list known to the widget (without ticks).
      mine.items = ctx.playlists()
        .filter((p) => p.cat === 1 && p.id.startsWith("PL"))
        .map((p) => ({ id: p.id, title: p.title, has: false, sub: p.sub, cover: p.cover }));
    }
    sendPicker();
  }

  async function pickPlaylist(arg) {
    const it = picker?.items[parseInt(arg, 10)];
    const song = picker;
    if (!it || !song?.vid || it.busy) return;
    if (it.has) {
      note(`Already in: ${it.title}`);
      return;
    }
    it.busy = true;
    const r = await pearFetch("/api/v1/playlist-add", "POST", { playlistId: it.id, videoId: song.vid }, 12000);
    it.busy = false;
    if (r.ok && r.data?.ok) {
      it.has = true;
      logLine(`added ${song.vid} ("${song.label}") to playlist ${it.id} "${it.title}"`);
      if (picker === song) sendPicker();
      note(`Added to: ${it.title}`, 3500);
      setTimeout(() => ctx.syncPlaylists(true), 2500);
    } else if (r.data?.reason === "duplicate") {
      it.has = true;
      if (picker === song) sendPicker();
      note(`Already in: ${it.title}`);
    } else if (r.status === 404) {
      note("Restart YouTube Music", 6000);
    } else {
      logLine(`adding ${song.vid} to playlist ${it.id} failed: ${r.error || r.data?.reason || r.status}`);
      note("Failed to add song", 4000);
    }
  }

  // ---------------------------------------------------------------- 4. music comes back after a film/stream
  const ext = { playing: false, name: "", since: 0 };
  const resume = { armed: false, by: "", timer: null, at: 0 };

  function armResume(by) {
    resume.armed = true;
    resume.by = by;
    resume.at = Date.now();
    clearResumeTimer();
    saveState();
  }
  function clearResumeTimer() {
    if (resume.timer) { clearTimeout(resume.timer); resume.timer = null; }
  }
  function cancelResume(why) {
    clearResumeTimer();
    if (resume.armed && why) logLine(`auto-resume off: ${why}`);
    if (!resume.armed) return;
    resume.armed = false;
    saveState();
  }
  function scheduleResume(delayS) {
    clearResumeTimer();
    if (!resume.armed || !opts.autoResume) return;
    resume.timer = setTimeout(guard("resume", tryResume), delayS * 1000);
  }
  const kodiPlays = () => Boolean(kodi.alive && kodi.playerid >= 0 && kodi.state === 0);
  async function tryResume() {
    resume.timer = null;
    if (!resume.armed || !opts.autoResume || ext.playing) return;
    if (kodiPlays() || Date.now() < kodi.switchingUntil) { // Kodi still plays or is loading the next episode
      scheduleResume(1);
      return;
    }
    if (!state.pearAlive || !state.title || startupPrep.active || state.playState === 0) {
      cancelResume();
      return;
    }
    resume.armed = false;
    saveState();
    logLine(`auto-resume: music continues (${resume.by || "external player"} stopped)`);
    state.lastAutoPauseMs = 0;
    await pearFetch("/api/v1/play", "POST");
    setTimeout(ctx.syncSong, 400);
  }

  function onExtPlay(name) {
    ext.playing = true;
    ext.name = name;
    ext.since = Date.now();
    clearResumeTimer();
    if (quietExtUntil > Date.now() && !/^kodi/i.test(name)) { // the film ended, the site started the next one by itself
      quietExtUntil = 0;
      logLine(`sleep timer: pausing the next video (${name})`);
      send("PAUSEEXT");
    }
  }
  function onExtStop(nearEnd, name) {
    ext.playing = false;
    if (name) ext.name = name;
    if (timer.mode === 2 && timer.target === "ext" && nearEnd) {
      quietExtUntil = Date.now() + 25000;
      finishSleep("the video ended");
      return;
    }
    // YouTube counts down ~8 s to the next video: do not start music in between.
    scheduleResume(nearEnd && !/^kodi/i.test(ext.name) ? Math.max(12, opts.resumeDelay) : opts.resumeDelay);
  }

  // ---------------------------------------------------------------- 5. quieter during full-screen games
  const full = { on: false, exe: "" };
  const duck = { active: false, normal: 0, target: 0, busy: false, offTimer: null };
  const isGame = () => full.on && Boolean(full.exe) && !opts.ignore.has(full.exe.toLowerCase().replace(/\.exe$/, ""));
  function checkDuck() {
    const want = opts.duck && isGame();
    if (want) {
      if (duck.offTimer) { clearTimeout(duck.offTimer); duck.offTimer = null; }
      if (!duck.active) startDuck();
    } else if (duck.active && !duck.offTimer) {
      duck.offTimer = setTimeout(() => {
        duck.offTimer = null;
        if (!(opts.duck && isGame())) endDuck();
      }, opts.duck ? 1500 : 0);
    }
  }
  const startDuck = guard("duck", async () => {
    if (duck.busy || !state.pearAlive || startupPrep.active || sleeping) return;
    duck.busy = true;
    try {
      const { vol, muted } = await liveVolume();
      const target = Math.max(1, Math.round((vol * opts.duckVolume) / 100));
      if (muted || vol <= 2 || target >= vol) return;
      duck.active = true;
      duck.normal = vol;
      duck.target = target;
      saveState();
      logLine(`quieter music (${vol} -> ${target}) while ${full.exe} is in full screen`);
      await rampVolume(vol, target, 900);
    } finally {
      duck.busy = false;
    }
    checkDuck();
  });
  const endDuck = guard("duck", async () => {
    if (!duck.active || duck.busy || !state.pearAlive || startupPrep.active || sleeping) return;
    duck.busy = true;
    try {
      const { vol } = await liveVolume();
      const changedByUser = Math.abs(vol - duck.target) > 2;
      const back = duck.normal;
      duck.active = false;
      saveState();
      if (changedByUser) {
        logLine(`game closed: volume stays at ${vol} (changed by hand)`);
      } else {
        logLine(`game closed: volume back to ${back}`);
        await rampVolume(vol, back, 1200);
      }
    } finally {
      duck.busy = false;
    }
    checkDuck();
  });

  // ---------------------------------------------------------------- 6. sleep timer
  const timer = { mode: 0, until: 0, target: "", label: "", setAt: 0 }; // mode: 0 off, 1 minutes, 2 after the current item
  let sleeping = false;       // fading out / stopping right now
  let quietExtUntil = 0;
  let endFade = null;         // last seconds of the song: { vol }
  let endRemaining = Infinity;
  let kodiGoneSince = 0;

  function sendSleep() {
    if (timer.mode === 1) send(`SLEEP ${Math.round(timer.until / 1000)}`);
    else if (timer.mode === 2) send(`SLEEP 0 ${timer.label}`);
    else send("SLEEP");
  }
  function setTimer(mode, until = 0, target = "", label = "") {
    Object.assign(timer, { mode, until, target, label, setAt: Date.now() });
    endRemaining = Infinity;
    kodiGoneSince = 0;
    saveState();
    sendSleep();
  }
  function endTarget() {
    if (kodiPlays()) return ["kodi", kodi.itemType === "episode" ? "after episode" : (kodi.type === "audio" ? "after track" : "after video"), kodi.duration > 0];
    if (ext.playing && !/^kodi/i.test(ext.name)) return ["ext", "after video", !/^(twitch|kick)$/i.test(ext.name)];
    if (state.pearAlive && state.title && state.playState === 0) return ["music", "after track", state.duration > 0];
    if (kodi.alive && kodi.playerid >= 0) return ["kodi", kodi.itemType === "episode" ? "after episode" : "after video", kodi.duration > 0];
    if (state.pearAlive && state.title) return ["music", "after track", state.duration > 0];
    return ["", "", false];
  }
  function onSleep(arg) {
    const a = arg.trim().toUpperCase();
    if (a === "OFF") {
      if (!timer.mode) return;
      stopEndFade();
      setTimer(0);
      note("Sleep timer off");
      logLine("sleep timer off");
      return;
    }
    if (a === "END") {
      const [target, label, hasEnd] = endTarget();
      if (!target) { note("Nothing is playing"); return; }
      if (!hasEnd) { note("Live stream: choose minutes", 4000); return; }
      stopEndFade();
      setTimer(2, 0, target, label);
      note(`Sleep: ${label}`);
      logLine(`sleep timer: after the current item (${target})`);
      return;
    }
    const min = parseInt(a, 10);
    if (!(min > 0 && min <= 600)) return;
    stopEndFade();
    setTimer(1, Date.now() + min * MINUTE_MS);
    note(`Sleep in ${min} min`);
    logLine(`sleep timer: ${min} min`);
  }
  function stopEndFade() {
    if (!endFade) return;
    const back = endFade.vol;
    endFade = null;
    volToken++;
    fadeRestore = null;
    if (state.pearAlive) setVolume(back).catch(() => {});
    saveState();
  }
  function finishSleep(why) {
    logLine(`sleep timer done (${why})`);
    cancelResume();
    setTimer(0);
  }

  // Right after a track change the player can still start by itself, also after a pause command:
  // ask the player itself and repeat until it stays quiet. Returns the position of the paused song.
  async function pauseForSure() {
    let quiet = 0;
    let pos = 0;
    const until = Date.now() + 7000;
    while (quiet < 3 && Date.now() < until && state.pearAlive) {
      const q = await pearFetch("/api/v1/queue-lite", "GET", null, 4000);
      if (q.ok && q.data?.videoPaused === true) {
        quiet++;
        pos = Number(q.data.videoTime) || 0;
      } else {
        quiet = 0;
        state.lastAutoPauseMs = Date.now(); // ignore late "playing" reports
        await pearFetch("/api/v1/pause", "POST");
      }
      if (quiet < 3) await sleep(350);
    }
    state.playState = 1;
    ctx.pushWnpState();
    return pos;
  }

  async function fadeOutMusic(ms) {
    const { vol, muted } = await liveVolume();
    if (!muted && vol > 2) {
      fadeRestore = vol;
      saveState();
      await rampVolume(vol, 1, ms);
    }
    await pauseForSure();
    if (fadeRestore !== null && state.pearAlive) await setVolume(fadeRestore);
    fadeRestore = null;
    saveState();
    setTimeout(ctx.syncSong, 300);
  }

  async function stopKodi(fadeMs) {
    const pid = kodi.playerid;
    const vol = kodi.volume;
    const fade = fadeMs > 0 && !kodi.muted && vol > 4;
    if (fade) {
      const steps = Math.round(fadeMs / 250);
      for (let i = 1; i <= steps && kodiPlays(); i++) {
        await ctx.kodiCall("Application.SetVolume", { volume: Math.round(vol - ((vol - 2) * i) / steps) }, 3000).catch(() => {});
        await sleep(250);
      }
    }
    try {
      await ctx.kodiCall("Player.Stop", { playerid: pid }, 5000);
    } finally {
      if (fade) {
        await sleep(700);
        await ctx.kodiCall("Application.SetVolume", { volume: vol }, 3000).catch(() => {});
      }
    }
  }

  async function fireSleep() {
    if (sleeping) return;
    sleeping = true;
    try {
      const music = state.pearAlive && state.playState === 0;
      const film = kodiPlays();
      const browser = ext.playing && !/^kodi/i.test(ext.name);
      finishSleep(`stopping${music ? " music" : ""}${film ? " Kodi" : ""}${browser ? ` ${ext.name}` : ""}${music || film || browser ? "" : ": nothing was playing"}`);
      const jobs = [];
      if (music) jobs.push(fadeOutMusic(6000));
      if (film) jobs.push(stopKodi(6000));
      if (browser) send("PAUSEEXT");
      for (const r of await Promise.allSettled(jobs)) if (r.status === "rejected") logLine(`sleep timer: ${r.reason?.message || r.reason}`);
      cancelResume();
    } finally {
      sleeping = false;
    }
  }

  // "After this song": quiet during the last 3 seconds, then pause at the start of the next one.
  function watchSongEnd() {
    if (endFade && (state.playState !== 0 || !state.pearAlive)) {
      if (Date.now() - endFade.at > 4500) finishSongEnd(false);
      return;
    }
    if (state.playState !== 0 || state.duration <= 0) return;
    const left = state.duration - ctx.getEffectivePos();
    if (endFade && left > 10) { // the same song started again (repeat one)
      finishSongEnd(true);
      return;
    }
    endRemaining = left;
    if (!endFade && left <= 3.4 && state.duration > 12) {
      endFade = { vol: Math.round(state.volume ?? 100), at: Date.now() };
      if (!state.muted && endFade.vol > 2) {
        fadeRestore = endFade.vol;
        saveState();
        rampVolume(endFade.vol, 1, Math.max(600, (left - 0.5) * 1000)).catch(() => {});
      }
    }
  }
  const finishSongEnd = guard("sleep", async (pause) => {
    if (sleeping) return;
    sleeping = true;
    try {
      volToken++;
      endFade = null;
      finishSleep("the song ended");
      if (pause) {
        state.lastAutoPauseMs = Date.now();
        await pearFetch("/api/v1/pause", "POST");
        if ((await pauseForSure()) > 0.2) await pearFetch("/api/v1/seek-to", "POST", { seconds: 0 });
      }
      if (fadeRestore !== null && state.pearAlive) await setVolume(fadeRestore);
      fadeRestore = null;
      saveState();
      setTimeout(ctx.syncSong, 300);
    } finally {
      sleeping = false;
    }
  });

  function watchKodiEnd() {
    if (kodi.alive && kodi.playerid >= 0) {
      kodiGoneSince = 0;
      if (kodi.state === 0 && kodi.duration > 30 && kodi.duration - ctx.kodiEffPos() <= 1.6 && !sleeping) {
        sleeping = true;
        finishSleep("the Kodi video ended");
        stopKodi(0).catch((err) => logLine(`sleep timer: ${err?.message || err}`)).finally(() => {
          cancelResume();
          sleeping = false;
        });
      }
      return;
    }
    if (Date.now() < kodi.switchingUntil) return;
    if (!kodiGoneSince) kodiGoneSince = Date.now();
    else if (Date.now() - kodiGoneSince > 6000) finishSleep("Kodi stopped");
  }


  // ---------------------------------------------------------------- queue management (remove, move up/next, save as playlist)
  let qMut = Promise.resolve();
  const runQMut = (fn) => {
    const p = qMut.then(fn, fn);
    qMut = p.catch(() => {});
    return p;
  };

  function findQueueEntry(origIdx) {
    const items = (typeof ctx.queue === "function" ? ctx.queue() : []) || [];
    let pos = items.findIndex((x) => x.idx === origIdx);
    if (pos < 0 && origIdx >= 0 && origIdx < items.length) pos = origIdx;
    if (pos >= 0) return { item: items[pos], pos, total: items.length };
    if (origIdx === FOREIGN_IDX && state.videoId) return { item: { idx: FOREIGN_IDX, vid: state.videoId, title: state.title || "" }, pos: -1, total: items.length };
    return null;
  }

  async function removeFromQueue(arg) {
    const origIdx = parseInt(arg, 10);
    if (!Number.isFinite(origIdx) || !state.pearAlive) return;
    await runQMut(async () => {
      const found = findQueueEntry(origIdx);
      if (!found || !found.item?.vid) return;
      const vid = found.item.vid;
      const title = cleanField(found.item.title || "");
      const res = await pearFetch("/api/v1/queue-remove", "POST", { videoId: vid, index: found.pos }, 8000);
      if (res.status === 404) {
        // Fallback for older app.asar (v3) on short non-VQ queues
        if (found.pos >= 0 && found.total <= 45) {
          const dr = await pearFetch(`/api/v1/queue/${found.pos}`, "DELETE", null, 5000);
          if (dr.ok) {
            inserted.delete(vid);
            logLine(`queue remove (legacy): ${vid} "${title}"`);
            await ctx.syncQueue(true);
            setTimeout(ctx.syncSong, 250);
            if (title) note(`Removed: ${title}`, 2200);
            return;
          }
        }
        note("Restart YouTube Music", 5000);
        return;
      }
      if (!res.ok || !res.data?.ok) {
        logLine(`queue remove failed (${vid}): ${res.data?.reason || res.err || res.status}`);
        note("Failed to remove from queue", 2800);
        return;
      }
      inserted.delete(vid);
      logLine(`queue remove: ${vid} "${title}" (${res.data.mode}, remaining=${res.data.remaining})`);
      await ctx.syncQueue(true);
      setTimeout(ctx.syncSong, 250);
      if (title) note(`Removed: ${title}`, 2200);
    });
  }

  async function moveInQueue(arg, mode) {
    const origIdx = parseInt(arg, 10);
    if (!Number.isFinite(origIdx) || !state.pearAlive) return;
    await runQMut(async () => {
      const found = findQueueEntry(origIdx);
      if (!found || !found.item?.vid) return;
      const vid = found.item.vid;
      const title = cleanField(found.item.title || "");
      const res = await pearFetch("/api/v1/queue-move", "POST", { videoId: vid, index: found.pos, mode }, 8000);
      if (res.status === 404) {
        if (found.pos > 0 && found.total <= 45) {
          const items = (typeof ctx.queue === "function" ? ctx.queue() : []) || [];
          const cur = items.findIndex((x) => x.sel);
          const toIdx = mode === "next" ? (cur >= 0 ? (found.pos < cur ? cur : cur + 1) : 0) : found.pos - 1;
          if (mode === "up" && cur >= 0 && found.pos === cur + 1) { note("Already up next", 2000); return; }
          if (toIdx >= 0 && toIdx !== found.pos) {
            const pr = await pearFetch(`/api/v1/queue/${found.pos}`, "PATCH", { toIndex: toIdx }, 5000);
            if (pr.ok) {
              logLine(`queue move (legacy ${mode}): ${vid} ${found.pos} -> ${toIdx}`);
              await ctx.syncQueue(true);
              if (mode === "next" && title) note(`Up next: ${title}`, 2400);
              return;
            }
          }
        }
        note("Restart YouTube Music", 5000);
        return;
      }
      if (!res.ok || !res.data?.ok) {
        if (res.data?.reason === "is-current") { note("Currently playing", 2000); return; }
        logLine(`queue move (${mode}) failed (${vid}): ${res.data?.reason || res.err || res.status}`);
        note("Failed to move track", 2600);
        return;
      }
      if (res.data.noop === "already-next") { note("Already up next", 2000); return; }
      if (res.data.noop === "already-top") { note("Already at top of queue", 2000); return; }
      logLine(`queue move (${mode}): ${vid} "${title}" ${res.data.from} -> ${res.data.to}`);
      await ctx.syncQueue(true);
      if (mode === "next" && title) note(`Up next: ${title}`, 2400);
    });
  }

  // Drag and drop in the queue popup: "QMOVETO <idx> <idx of the song to land before | -1 = end>".
  // The popup has already moved the row, so every outcome ends by sending the real queue again.
  async function moveInQueueTo(arg) {
    const [srcIdx, beforeIdx] = String(arg || "").trim().split(/\s+/).map((x) => parseInt(x, 10));
    if (!Number.isFinite(srcIdx) || !Number.isFinite(beforeIdx) || !state.pearAlive) return;
    await runQMut(async () => {
      try {
        const found = findQueueEntry(srcIdx);
        if (!found || !found.item?.vid || found.pos < 0) return;
        const before = beforeIdx >= 0 ? findQueueEntry(beforeIdx) : null;
        if (beforeIdx >= 0 && (!before || !before.item?.vid || before.pos < 0)) return;
        const to = before ? (before.pos > found.pos ? before.pos - 1 : before.pos) : found.total - 1;
        if (to === found.pos) return;
        const vid = found.item.vid;
        const title = cleanField(found.item.title || "");
        const res = await pearFetch("/api/v1/queue-move-to", "POST", { videoId: vid, index: found.pos, beforeVideoId: before ? before.item.vid : "", to }, 8000);
        if (res.status === 404) {
          if (found.total <= 45) {
            const pr = await pearFetch(`/api/v1/queue/${found.pos}`, "PATCH", { toIndex: to }, 5000);
            if (pr.ok) { logLine(`queue move-to (legacy): ${vid} ${found.pos} -> ${to}`); return; }
          }
          note("Restart YouTube Music", 5000);
          return;
        }
        if (!res.ok || !res.data?.ok) {
          if (res.data?.reason === "is-current") { note("Currently playing", 2000); return; }
          logLine(`queue move-to failed (${vid}): ${res.data?.reason || res.err || res.status}`);
          note("Failed to move track", 2600);
          return;
        }
        if (!res.data.noop) logLine(`queue move-to: ${vid} "${title}" ${res.data.from} -> ${res.data.to}`);
      } finally {
        await ctx.syncQueue(true);
      }
    });
  }

  let savingQueue = false;
  function defaultQueueTitle() {
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, "0");
    return `Queue ${p2(d.getDate())}.${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
  }

  function openSaveQueuePrompt() {
    if (!state.pearAlive) { note("YouTube Music is not running", 2500); return; }
    const items = (typeof ctx.queue === "function" ? ctx.queue() : []) || [];
    if (!items.length) { note("Queue is empty", 2500); return; }
    const curPos = items.findIndex((x) => x.sel);
    const fromCurCount = curPos >= 0 ? items.length - curPos : items.length;
    const ps1 = path.join(ctx.dir, "ytm_queue_save.ps1");
    if (!fs.existsSync(ps1)) {
      guard("save-queue", saveQueuePlaylist)(defaultQueueTitle(), false);
      return;
    }
    const args = [
      "-STA",
      "-File", ps1,
      "-Port", String(ctx.lockPort || 26539),
      "-OffsetX", String(typeof ctx.offsetX === "function" ? ctx.offsetX() : 12),
      "-Initial", defaultQueueTitle(),
      "-Total", String(items.length),
      "-FromCurCount", String(fromCurCount),
    ];
    ctx.startPowerShell("Save queue box", args);
  }

  async function saveQueuePlaylist(title, fromCur = false) {
    if (!state.pearAlive) { note("YouTube Music is not running", 2500); return false; }
    if (savingQueue) { note("Already saving…", 2000); return false; }
    const cleanTitle = cleanField(title || defaultQueueTitle()).slice(0, 140);
    if (!cleanTitle) return false;
    savingQueue = true;
    try {
      let srcItems = [];
      const lite = await pearFetch("/api/v1/queue-lite", "GET", null, 6000);
      if (lite.ok && Array.isArray(lite.data?.items) && lite.data.items.length) {
        srcItems = lite.data.items.map((x) => ({ vid: String(x.v || ""), sel: Boolean(x.s) }));
      } else {
        srcItems = ((typeof ctx.queue === "function" ? ctx.queue() : []) || []).map((x) => ({ vid: String(x.vid || ""), sel: Boolean(x.sel) }));
      }
      if (fromCur) {
        const cp = srcItems.findIndex((x) => x.sel);
        if (cp > 0) srcItems = srcItems.slice(cp);
      }
      const seen = new Set();
      const vids = [];
      for (const it of srcItems) {
        if (/^[\w-]{6,20}$/.test(it.vid) && !seen.has(it.vid)) {
          seen.add(it.vid);
          vids.push(it.vid);
        }
      }
      if (!vids.length) { note("Queue is empty", 2500); return false; }
      note(`Saving playlist (${vids.length})…`, 9000);
      const res = await pearFetch("/api/v1/playlist-create", "POST", { title: cleanTitle, videoIds: vids, privacyStatus: "PRIVATE" }, 90000);
      if (res.status === 404) {
        note("Restart YouTube Music", 5500);
        return false;
      }
      if (!res.ok || !res.data?.ok) {
        logLine(`save queue failed ("${cleanTitle}"): ${res.data?.reason || res.err || res.status}`);
        note("Failed to save playlist", 4000);
        return false;
      }
      const added = Number(res.data.added) || vids.length;
      logLine(`queue saved as playlist "${cleanTitle}" (${res.data.playlistId}, ${added}/${vids.length} songs, fromCur=${fromCur})`);
      note(`Saved: ${cleanTitle} (${added})`, 4500);
      setTimeout(() => { if (state.pearAlive) ctx.syncPlaylists(true); }, 900);
      return true;
    } finally {
      savingQueue = false;
    }
  }

  // ---------------------------------------------------------------- 7. lyrics in time with the music
  // The title preview (TitleTip.ini) reads the line sung now from this file a few times a second.
  const LYRICS_FILE = ctx.lyricsFile || path.join(ctx.dir, "ytm_lyrics_now.txt");
  const LYRICS_CACHE = ctx.lyricsCacheDir || path.join(ctx.dir, "ytm_lyrics");
  const LYRICS_NONE_RETRY_MS = 3 * 24 * 3600000; // a song without lyrics is looked up again after 3 days
  const LYRICS_LEAD_MS = 250; // a line shows a moment before it is sung
  const lyr = { reqVid: "", vid: "", lines: null, src: "", seq: 0, shown: null };
  const oneLine = (v) => String(v || "").replace(/[\r\n]+/g, " ").trim();
  const cacheFile = (vid) => path.join(LYRICS_CACHE, `${String(vid).replace(/[^\w-]/g, "_")}.json`);

  function readLyricsCache(vid) {
    try {
      const j = JSON.parse(fs.readFileSync(cacheFile(vid), "utf8"));
      if (Array.isArray(j?.lines) && j.lines.length) return j;
      if (j?.none && Date.now() - (j.at || 0) < LYRICS_NONE_RETRY_MS) return j;
    } catch {}
    return null;
  }

  function writeLyricsCache(vid, data) {
    try {
      fs.mkdirSync(LYRICS_CACHE, { recursive: true });
      fs.writeFileSync(cacheFile(vid), JSON.stringify({ ...data, at: Date.now() }));
    } catch {}
  }

  // Keeps the cache small: the oldest files go once there are many
  function pruneLyricsCache() {
    try {
      const files = fs.readdirSync(LYRICS_CACHE).filter((f) => f.endsWith(".json"));
      if (files.length <= 3000) return;
      const aged = files.map((f) => {
        const p = path.join(LYRICS_CACHE, f);
        let m = 0;
        try { m = fs.statSync(p).mtimeMs; } catch {}
        return { p, m };
      }).sort((a, b) => a.m - b.m);
      for (const { p } of aged.slice(0, files.length - 2000)) {
        try { fs.unlinkSync(p); } catch {}
      }
    } catch {}
  }

  async function loadLyrics(vid, title, artist, album, dur) {
    const seq = ++lyr.seq;
    lyr.vid = vid;
    lyr.lines = null;
    lyr.src = "";
    let found = readLyricsCache(vid);
    if (!found) {
      let failed = false;
      try {
        found = await lyricsFromYtm(vid);
      } catch (err) {
        failed = true;
        logLine(`lyrics: YouTube Music: ${err?.message || err}`);
      }
      if (!found && opts.lyricsLrclib) {
        try {
          found = await lyricsFromLrclib(title, artist, album, dur);
        } catch (err) {
          failed = true;
          logLine(`lyrics: LRCLIB: ${err?.message || err}`);
        }
      }
      if (found) writeLyricsCache(vid, { lines: found.lines, src: found.src });
      else if (!failed) writeLyricsCache(vid, { none: true });
      if (seq === lyr.seq) logLine(`lyrics ${vid}: ${found ? `${found.src}, ${found.lines.length} lines` : failed ? "unavailable now" : "none"}`);
    }
    if (seq !== lyr.seq) return; // another song started meanwhile
    if (found?.lines?.length) {
      lyr.lines = found.lines;
      lyr.src = found.src || "";
    }
  }

  function writeLyricsFile(body) {
    const tmp = `${LYRICS_FILE}.tmp`;
    try {
      fs.writeFileSync(tmp, body, "utf8");
      fs.renameSync(tmp, LYRICS_FILE);
    } catch {
      try { fs.writeFileSync(LYRICS_FILE, body, "utf8"); } catch {}
    }
  }

  function lyricsTick() {
    const vid = state.videoId;
    const on = opts.lyrics && state.pearAlive && !startupPrep.active && Boolean(vid) && Boolean(state.title);
    if (on && lyr.reqVid !== vid) {
      lyr.reqVid = vid;
      loadLyrics(vid, state.title, state.artist, state.album, state.duration).catch((err) => logLine(`lyrics: ${err?.message || err}`));
    }
    if (!on) lyr.reqVid = "";
    const at = on && lyr.lines && lyr.vid === vid ? lyricAt(lyr.lines, ctx.getEffectivePos() * 1000 + LYRICS_LEAD_MS) : null;
    const body = `ttl=${oneLine(on ? state.title : "")}\ncur=${oneLine(at?.cur)}\nnxt=${oneLine(at?.nxt)}\nsrc=${oneLine(at ? lyr.src : "")}\n`;
    if (body === lyr.shown) return;
    lyr.shown = body;
    writeLyricsFile(body);
  }

  // ---------------------------------------------------------------- clock
  let lastTick = Date.now();
  let wasAlive = false;
  function tick() {
    const now = Date.now();
    const gap = now - lastTick;
    lastTick = now;
    if (gap > 90000) { // the computer was asleep
      cancelResume("the computer was asleep");
      if (timer.mode === 1 && now - timer.until > 60000) {
        logLine("sleep timer dropped: the computer was asleep");
        setTimer(0);
      }
    }
    if (wasAlive !== state.pearAlive) {
      wasAlive = state.pearAlive;
      inserted.clear();
      if (!wasAlive) {
        cancelResume();
        picker = null;
        endFade = null;
        playing.vid = "";
      } else if (fadeRestore !== null && !sleeping) {
        const back = fadeRestore;
        fadeRestore = null;
        setTimeout(() => { if (state.pearAlive && !startupPrep.active) setVolume(back).catch(() => {}); saveState(); }, 3000);
      }
    }
    if (state.pearAlive && !startupPrep.active) {
      if (state.videoId !== playing.vid) Object.assign(playing, { vid: state.videoId, secs: 0, done: false });
      if (state.playState === 0 && state.videoId && gap < 5000) {
        playing.secs += gap / 1000;
        if (!playing.done && playing.secs >= HISTORY_MIN_PLAY_S && state.title) {
          playing.done = true;
          recordPlayed();
        }
        if (resume.armed && now - resume.at > 2500 && now - state.lastAutoPauseMs > 2500) cancelResume(); // music plays again
      }
      if (duck.active !== (opts.duck && isGame()) && !duck.busy && !duck.offTimer) checkDuck();
    }
    if (timer.mode === 1 && now >= timer.until) fireSleep().catch((err) => logLine(`sleep timer: ${err?.message || err}`));
  }
  const slowClock = setInterval(guard("tick", tick), 1000);
  const fastClock = setInterval(guard("sleep", () => {
    if (timer.mode !== 2) return;
    if (timer.target === "music") watchSongEnd();
    else if (timer.target === "kodi") watchKodiEnd();
  }), 200);
  const lyricsClock = setInterval(guard("lyrics", lyricsTick), 200);

  // ---------------------------------------------------------------- what the bridge calls
  function onQueueOpen() {
    sendOptions();
    sendSleep();
  }

  function onQueueCmd(cmd) {
    const sp = cmd.indexOf(" ");
    const name = sp < 0 ? cmd : cmd.slice(0, sp);
    const arg = sp < 0 ? "" : cmd.slice(sp + 1).trim();
    switch (name) {
      case "SEARCH": onSearch(arg); return true;
      case "SEARCHPLAY": guard("search", onSearchPlay)(arg); return true;
      case "HISTORY": openHistory(); return true;
      case "HISTPLAY": {
        const it = historyView?.[parseInt(arg, 10)];
        if (it) guard("history", playSong)(it.v, `recently played "${it.t}"`);
        return true;
      }
      case "PICKER": guard("playlists", openPicker)(); return true;
      case "PICKERADD": guard("playlists", pickPlaylist)(arg); return true;
      case "QREMOVE": guard("queue-remove", removeFromQueue)(arg); return true;
      case "QMOVEUP": guard("queue-move", moveInQueue)(arg, "up"); return true;
      case "QMOVENEXT": guard("queue-move", moveInQueue)(arg, "next"); return true;
      case "QMOVETO": guard("queue-move", moveInQueueTo)(arg); return true;
      case "QSAVE": {
        if (arg) guard("save-queue", saveQueuePlaylist)(arg, false);
        else guard("save-queue", openSaveQueuePrompt)();
        return true;
      }
      case "VIEWX": {
        const [mode, off] = arg.split(/\s+/).map((x) => parseInt(x, 10));
        if (!(off >= 0)) return true;
        if (mode === VIEW_HISTORY && historyView) ctx.enqueueCovers(historyView.map((x) => ({ cover: x.c })), true, off, 30);
        else if (mode === VIEW_PICKER && picker) ctx.enqueueCovers(picker.items, true, off, 30);
        else if (mode === VIEW_SEARCH) {
          const list = search.lists.get(search.seq);
          if (list) {
            list.offset = off;
            ctx.enqueueCovers(list.rows, true, off, 30);
            if (off + 8 >= list.rows.length - 4) guard("search", moreResults)(search.seq);
          }
        }
        return true;
      }
      default: return false;
    }
  }

  function onDirectCmd(sub) {
    const sp = sub.indexOf(" ");
    const name = sp < 0 ? sub : sub.slice(0, sp);
    const arg = sp < 0 ? "" : sub.slice(sp + 1).trim();
    switch (name) {
      case "WNPPOKE": ctx.pushWnpState(); ctx.kodiPush(); return true;
      case "EXTPLAY": onExtPlay(arg); return true;
      case "EXTSTOP": onExtStop(arg.startsWith("1"), arg.slice(1).trim()); return true;
      case "EXTIDLE": ext.playing = false; return true;
      case "FULLSCREEN": {
        full.on = arg.startsWith("1");
        full.exe = full.on ? arg.slice(1).trim() : "";
        checkDuck();
        return true;
      }
      case "SLEEP": onSleep(arg); return true;
      case "OPT": toggleOption(arg); return true;
      default: return false;
    }
  }

  function onTrackChanged() {
    trackCounter++;
    if (timer.mode === 2 && timer.target === "music") {
      if (endFade || endRemaining <= 6) finishSongEnd(true);
      else endRemaining = Infinity; // skipped by hand: the timer now waits for the new song
    }
    if (historyView && Date.now() - historyViewAt < 900000) sendHistory();
    if (search.seq && Date.now() - search.sentAt < 900000 && !search.want && !search.running) sendSearch(search.seq, "UPD");
  }

  // ---------------------------------------------------------------- start
  loadOptions();
  if (saved.sleep?.mode === 1 && saved.sleep.until > Date.now()) Object.assign(timer, { mode: 1, until: saved.sleep.until, setAt: saved.sleep.setAt || Date.now() });
  else if (saved.sleep?.mode === 2 && Date.now() - (saved.sleep.setAt || 0) < 4 * 3600000) Object.assign(timer, { mode: 2, target: saved.sleep.target, label: saved.sleep.label, setAt: saved.sleep.setAt });
  if (saved.duck?.normal > 0) Object.assign(duck, { active: true, normal: saved.duck.normal, target: saved.duck.target });
  if (typeof saved.fadeRestore === "number" && saved.fadeRestore > 0) fadeRestore = saved.fadeRestore;
  if (ctx.restarted && saved.armed && Date.now() - saved.armed.at < 6 * 3600000) Object.assign(resume, { armed: true, by: saved.armed.by || "", at: Date.now() });
  saveState();
  pruneLyricsCache();
  guard("lyrics", lyricsTick)(); // no lyrics left over from an earlier run

  return {
    onQueueOpen: guard("open", onQueueOpen),
    onQueueCmd: guard("command", onQueueCmd, true),
    onDirectCmd: guard("command", onDirectCmd, true),
    onAutoPaused: guard("auto-pause", armResume),
    onTrackChanged: guard("track", onTrackChanged),
    decorateQueue: guard("queue", decorateQueue),
    saveQueuePlaylist: guard("save-queue", saveQueuePlaylist, false),
    settingsChanged: guard("settings", () => {
      const onlyOurs = loadOptions();
      sendOptions();
      checkDuck();
      return onlyOurs;
    }, false),
    status: guard("status", () => ({
      options: { autoResume: opts.autoResume, resumeDelay: opts.resumeDelay, duckInGames: opts.duck, duckVolume: opts.duckVolume },
      history: history.length,
      external: { playing: ext.playing, name: ext.name },
      autoResume: { armed: resume.armed, waiting: Boolean(resume.timer) },
      fullScreen: full.on ? full.exe || "?" : "",
      quieter: duck.active ? { normal: duck.normal, now: duck.target } : null,
      sleep: timer.mode === 1 ? { inSeconds: Math.max(0, Math.round((timer.until - Date.now()) / 1000)) } : timer.mode === 2 ? { after: timer.label } : null,
    }), {}),
    stop() {
      clearInterval(slowClock);
      clearInterval(fastClock);
      clearInterval(lyricsClock);
      clearResumeTimer();
      if (historySaveTimer) writeHistory();
    },
  };
}
