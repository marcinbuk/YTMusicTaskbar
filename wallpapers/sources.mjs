// Multi-source HD/4K wallpaper finder with zero API keys (13 sources).
// Pure Node.js ESM (zero npm dependencies).

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) " +
  "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const BLOCKED_HOSTS = [
  "shutterstock.com",
  "gettyimages.com",
  "alamy.com",
  "istockphoto.com",
  "depositphotos.com",
  "123rf.com",
  "dreamstime.com",
  "vecteezy.com",
  "stock.adobe.com",
  "pinimg.com",
  "pinterest.com",
  "tiktok.com",
  "fbcdn.net",
  "lookaside.fbsbx.com",
  "lookaside.instagram.com",
  "static.wikia.nocookie.net/central",
  "ytimg.com/vi/",
];

export const SOURCES_META = [
  { id: "metahub",         name: "Metahub (IMDb)",        tier: 1, paginated: false, types: "all" },
  { id: "letterboxd",      name: "Letterboxd (IMDb)",     tier: 1, paginated: false, types: "movie" },
  { id: "tvmaze",          name: "TVMaze (IMDb)",         tier: 1, paginated: false, types: "tv" },
  { id: "steam",           name: "Steam (Gry)",           tier: 1, paginated: false, types: "game" },
  { id: "wallhaven",       name: "Wallhaven",             tier: 1, paginated: true,  types: "all" },
  { id: "bing_wallpaper",  name: "Bing · Tapety 4K/HD",   tier: 1, paginated: true,  types: "all" },
  { id: "wallpapercat",    name: "WallpaperCat 4K",       tier: 2, paginated: false, types: "all" },
  { id: "wallpaperaccess", name: "WallpaperAccess",       tier: 2, paginated: false, types: "all" },
  { id: "bing_stills",     name: "Bing · Kadry z filmu",  tier: 2, paginated: true,  types: "all" },
  { id: "bing_textless",   name: "Bing · Textless/Fanart",tier: 2, paginated: true,  types: "all" },
  { id: "wallpapersafari", name: "WallpaperSafari",       tier: 2, paginated: false, types: "all" },
  { id: "filmgrab",        name: "Film-Grab (Kadry)",     tier: 2, paginated: false, types: "movie" },
  { id: "reddit",          name: "Reddit CineShots",      tier: 2, paginated: false, types: "all" },
];

const STOPWORDS = new Set([
  "the", "a", "an", "of", "and", "in", "on", "to", "for", "at", "by", "from",
  "with", "part", "episode", "movie", "film", "wallpaper", "wallpapers", "hd", "4k",
]);

const ROMAN_MAP = {
  ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10",
};

const SEQUEL_TOKENS = new Set([
  "rises", "returns", "reloaded", "revolutions", "resurrections", "forever",
  "begins", "2", "3", "4", "ii", "iii", "iv",
]);

export function mediaKind(titleType) {
  const t = String(titleType || "").toLowerCase();
  if (t.includes("game")) return "game";
  if (t.includes("tv series") || t.includes("mini series") || t === "tv") return "tv";
  return "movie";
}

export function slugify(text) {
  return String(text || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x00-\x7f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function tokens(text) {
  const s = slugify(text);
  const parts = s.split("-").filter(Boolean);
  const filtered = parts.filter((w) => !STOPWORDS.has(w));
  return new Set(filtered.length ? filtered : parts);
}

export function slugMatchesTitle(slug, title) {
  const tToks = tokens(title);
  if (!tToks.size) return false;
  const sToks = new Set(slugify(slug).split("-").filter((w) => w && !STOPWORDS.has(w)));
  let hits = 0;
  for (const w of tToks) {
    if (sToks.has(w)) hits++;
  }
  if (tToks.size <= 2) {
    if (hits < tToks.size) return false;
  } else {
    if (hits / tToks.size < 0.75) return false;
  }
  for (const w of sToks) {
    if (!tToks.has(w) && SEQUEL_TOKENS.has(w)) return false;
  }
  return true;
}

export function romanToArabic(title) {
  return String(title || "").replace(/\b(II|III|IV|V|VI|VII|VIII|IX|X)\b/g, (w) => ROMAN_MAP[w.toLowerCase()] || w);
}

export function cleanUrl(url) {
  let u = String(url || "").trim();
  if (!u) return "";
  if (u.includes(" ")) {
    try {
      const p = new URL(u);
      p.pathname = p.pathname
        .split("/")
        .map((seg) => encodeURIComponent(decodeURIComponent(seg)))
        .join("/");
      u = p.toString();
    } catch {
      u = u.replace(/ /g, "%20");
    }
  }
  return u;
}

export function isBlockedUrl(url) {
  const low = String(url || "").toLowerCase();
  if (!low.startsWith("http://") && !low.startsWith("https://")) return true;
  if (BLOCKED_HOSTS.some((b) => low.includes(b))) return true;
  if (/\.(?:svg|gif|ico|bmp|mp4|webm)(?:\?|$)/i.test(low)) return true;
  return false;
}

function hostLabel(url) {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h.startsWith("www.") ? h.slice(4) : h;
  } catch {
    return "";
  }
}

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&times;/g, "×")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&amp;/g, "&");
}

export async function httpGet(url, { headers = {}, timeoutMs = 12000, headOnly = false } = {}) {
  const hdrs = {
    "User-Agent": UA,
    "Accept-Language": "en-US,en;q=0.9",
    ...headers,
  };
  const res = await fetch(url, {
    method: headOnly ? "HEAD" : "GET",
    headers: hdrs,
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const contentType = res.headers.get("content-type") || "";
  const buf = headOnly ? Buffer.alloc(0) : Buffer.from(await res.arrayBuffer());
  return { status: res.status, finalUrl: res.url || url, contentType, data: buf };
}

export function imgDims(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return [0, 0];
  // PNG
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  }
  // WebP
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    const chunk = buf.subarray(12, 16).toString("ascii");
    if (chunk === "VP8X" && buf.length >= 30) {
      const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return [w, h];
    }
    if (chunk === "VP8 " && buf.length >= 30) {
      const w = buf.readUInt16LE(26) & 0x3fff;
      const h = buf.readUInt16LE(28) & 0x3fff;
      return [w, h];
    }
    if (chunk === "VP8L" && buf.length >= 25) {
      const b = buf.readUInt32LE(21);
      return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1];
    }
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    const n = buf.length;
    while (i < n - 9) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      while (i < n && buf[i] === 0xff) i++;
      if (i >= n) break;
      const marker = buf[i++];
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (i + 7 <= n) {
          const h = buf.readUInt16BE(i + 3);
          const w = buf.readUInt16BE(i + 5);
          return [w, h];
        }
        break;
      }
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (i + 2 > n) break;
      const segLen = buf.readUInt16BE(i);
      if (segLen < 2) break;
      i += segLen;
    }
  }
  return [0, 0];
}

export function isValidImageBytes(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 1024) return { ok: false, ext: "" };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ok: true, ext: ".jpg" };
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return { ok: true, ext: ".png" };
  }
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    return { ok: true, ext: ".webp" };
  }
  return { ok: false, ext: "" };
}

function makeItem({ url, source, sourceName, thumb = "", w = 0, h = 0, label = "", referer = "" }) {
  const cu = cleanUrl(url);
  if (isBlockedUrl(cu)) return null;
  const wi = Number(w) || 0;
  const hi = Number(h) || 0;
  if (wi > 0 && hi > 0) {
    if (wi < hi * 1.15) return null;
    if (wi < 1000) return null;
  }
  return {
    url: cu,
    thumb: thumb ? cleanUrl(thumb) : cu,
    w: wi,
    h: hi,
    source,
    source_name: sourceName,
    label: String(label || "").trim().slice(0, 140),
    referer,
  };
}

// Resolve an IMDb ID for manually added movie/TV titles (zero API key)
export async function lookupImdbSuggestion(title, preferredKind = "") {
  const q = String(title || "").trim();
  if (!q) return null;
  const firstChar = (slugify(q)[0] || "a").toLowerCase();
  const url = `https://v3.sg.media-imdb.com/suggestion/${encodeURIComponent(firstChar)}/${encodeURIComponent(q)}.json`;
  try {
    const { status, data } = await httpGet(url, { timeoutMs: 7000 });
    if (status !== 200) return null;
    const json = JSON.parse(data.toString("utf8"));
    const rows = Array.isArray(json.d) ? json.d : [];
    const titleRows = rows.filter((r) => r && typeof r.id === "string" && r.id.startsWith("tt"));
    if (!titleRows.length) return null;
    const pick =
      titleRows.find((r) => {
        const qid = String(r.qid || r.q || "").toLowerCase();
        if (preferredKind === "tv") return qid.includes("tv");
        if (preferredKind === "game") return qid.includes("game");
        if (preferredKind === "movie") return qid.includes("movie") || qid === "feature";
        return false;
      }) || titleRows[0];
    const qid = String(pick.qid || pick.q || "").toLowerCase();
    let type = "Movie";
    if (qid.includes("game")) type = "Video Game";
    else if (qid.includes("tv")) type = "TV Series";
    return {
      imdb: pick.id,
      title: pick.l || q,
      year: pick.y ? String(pick.y) : "",
      type,
    };
  } catch {
    return null;
  }
}

// ===================== 13 WALLPAPER SOURCES =====================

async function srcMetahub(item, page = 1, customQ = "") {
  if (page > 1 || customQ) return [];
  const imdb = item.imdb || "";
  if (!imdb || !imdb.startsWith("tt")) return [];
  const bgUrl = `https://images.metahub.space/background/large/${imdb}/img`;
  try {
    const { status, contentType } = await httpGet(bgUrl, { timeoutMs: 8000, headOnly: true });
    if (status === 200 && contentType.toLowerCase().includes("image/")) {
      const c = makeItem({
        url: bgUrl,
        source: "metahub",
        sourceName: "Metahub (Oficjalne tło IMDb)",
        w: 1920,
        h: 1080,
        label: `${item.title} — oficjalny backdrop`,
      });
      return c ? [c] : [];
    }
  } catch {}
  return [];
}

async function srcLetterboxd(item, page = 1, customQ = "") {
  if (page > 1 || customQ) return [];
  const imdb = item.imdb || "";
  if (!imdb || !imdb.startsWith("tt") || mediaKind(item.type) === "game") return [];
  try {
    const { status, data } = await httpGet(`https://letterboxd.com/imdb/${imdb}/`, { timeoutMs: 10000 });
    if (status !== 200) return [];
    const body = data.toString("utf8");
    const b2x = [...body.matchAll(/data-backdrop2x="(https:\/\/[^"]+)"/g)].map((m) => [m[1], 1920, 1080]);
    const b1x = [...body.matchAll(/data-backdrop="(https:\/\/[^"]+)"/g)].map((m) => [m[1], 1200, 675]);
    const seen = new Set();
    for (const [u, w, h] of [...b2x, ...b1x]) {
      if (seen.has(u)) continue;
      seen.add(u);
      const c = makeItem({
        url: u,
        source: "letterboxd",
        sourceName: "Letterboxd (Oficjalne tło)",
        w,
        h,
        label: `${item.title} — Letterboxd backdrop`,
      });
      if (c) return [c];
    }
  } catch {}
  return [];
}

async function srcTvmaze(item, page = 1, customQ = "") {
  if (page > 1 || customQ) return [];
  const imdb = item.imdb || "";
  if (!imdb || !imdb.startsWith("tt") || mediaKind(item.type) !== "tv") return [];
  const out = [];
  try {
    const r1 = await httpGet(`https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(imdb)}`, { timeoutMs: 10000 });
    if (r1.status !== 200) return [];
    const show = JSON.parse(r1.data.toString("utf8"));
    if (!show || !show.id) return [];
    const r2 = await httpGet(`https://api.tvmaze.com/shows/${show.id}/images`, { timeoutMs: 10000 });
    if (r2.status !== 200) return [];
    const imgs = JSON.parse(r2.data.toString("utf8"));
    for (const im of Array.isArray(imgs) ? imgs : []) {
      if (im.type !== "background" && im.type !== "banner") continue;
      const orig = im.resolutions?.original || {};
      const u = orig.url;
      if (!u) continue;
      const med = im.resolutions?.medium?.url || u;
      const c = makeItem({
        url: u,
        source: "tvmaze",
        sourceName: "TVMaze (Oficjalne tło serialu)",
        thumb: med,
        w: orig.width || 0,
        h: orig.height || 0,
        label: `${item.title} — TVMaze ${im.type}`,
      });
      if (c) out.push(c);
    }
  } catch {}
  return out;
}

async function srcSteam(item, page = 1, customQ = "") {
  if (page > 1) return [];
  if (!customQ && mediaKind(item.type) !== "game") return [];
  const queries = [...new Set(customQ ? [customQ] : [item.title, romanToArabic(item.title)])];
  let appid = null;
  for (const q of queries) {
    try {
      const qs = new URLSearchParams({ term: q, l: "english", cc: "US" });
      const { status, data } = await httpGet(`https://store.steampowered.com/api/storesearch/?${qs}`, { timeoutMs: 10000 });
      if (status !== 200) continue;
      const items = JSON.parse(data.toString("utf8")).items || [];
      if (items.length) {
        appid = items[0].id;
        break;
      }
    } catch {}
  }
  if (!appid) return [];
  const out = [];
  try {
    const { status, data } = await httpGet(`https://store.steampowered.com/api/appdetails?appids=${appid}`, { timeoutMs: 10000 });
    if (status !== 200) return [];
    const sd = JSON.parse(data.toString("utf8"))[String(appid)]?.data || {};
    const gname = sd.name || item.title;
    const hero = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appid}/library_hero.jpg`;
    try {
      const hr = await httpGet(hero, { timeoutMs: 6000, headOnly: true });
      if (hr.status === 200 && hr.contentType.toLowerCase().includes("image/")) {
        const c = makeItem({ url: hero, source: "steam", sourceName: "Steam · Library Hero", w: 1920, h: 620, label: `${gname} — Hero Art` });
        if (c) out.push(c);
      }
    } catch {}
    const bg = sd.background_raw || sd.background;
    if (bg) {
      const c = makeItem({ url: bg, source: "steam", sourceName: "Steam · Tło gry", w: 1920, h: 1080, label: `${gname} — Background` });
      if (c) out.push(c);
    }
    const shots = Array.isArray(sd.screenshots) ? sd.screenshots.slice(0, 18) : [];
    shots.forEach((ss, idx) => {
      if (ss.path_full) {
        const c = makeItem({
          url: ss.path_full,
          source: "steam",
          sourceName: "Steam · Zrzut ekranu",
          thumb: ss.path_thumbnail || ss.path_full,
          w: 1920,
          h: 1080,
          label: `${gname} — Screen #${idx + 1}`,
        });
        if (c) out.push(c);
      }
    });
  } catch {}
  return out;
}

async function srcWallhaven(item, page = 1, customQ = "") {
  const q = (customQ ? customQ.trim() : item.title) || "";
  const qClean = q.replace(/[:!?"']/g, " ").trim();
  const out = [];
  for (const atleast of ["1920x1080", ""]) {
    const params = new URLSearchParams({
      q: qClean,
      ratios: "16x9,16x10,21x9,32x9",
      sorting: "relevance",
      purity: "100",
      page: String(page),
    });
    if (atleast) params.set("atleast", atleast);
    try {
      const { status, data } = await httpGet(`https://wallhaven.cc/api/v1/search?${params}`, { timeoutMs: 12000 });
      if (status !== 200) break;
      const rows = JSON.parse(data.toString("utf8")).data || [];
      for (const d of rows) {
        if (!d.path) continue;
        const c = makeItem({
          url: d.path,
          source: "wallhaven",
          sourceName: "Wallhaven",
          thumb: d.thumbs?.large || d.path,
          w: d.dimension_x || 0,
          h: d.dimension_y || 0,
          label: `Wallhaven ${d.resolution || ""} · ♥ ${d.favorites || 0}`,
        });
        if (c) out.push(c);
      }
      if (out.length || page > 1) break;
    } catch {
      break;
    }
  }
  return out;
}

async function bingSearch(query, sourceId, prefix, page = 1, qft = "+filterui:imagesize-wallpaper+filterui:aspect-wide") {
  const first = 1 + (page - 1) * 35;
  const params = new URLSearchParams({
    q: query,
    first: String(first),
    count: "35",
    qft,
  });
  const out = [];
  try {
    const { status, data } = await httpGet(`https://www.bing.com/images/async?${params}`, { timeoutMs: 12000 });
    if (status !== 200) return [];
    const body = data.toString("utf8");
    const cards = body.split('class="iuscp');
    const seen = new Set();
    for (let i = 1; i < cards.length; i++) {
      const card = cards[i];
      const m = card.match(/m="(\{[^"]+murl[^"]+\})"/);
      if (!m) continue;
      let obj;
      try {
        obj = JSON.parse(decodeHtmlEntities(m[1]));
      } catch {
        continue;
      }
      const murl = obj.murl || "";
      if (!murl || seen.has(murl)) continue;
      seen.add(murl);
      let w = 0, h = 0;
      const dm = card.match(/(\d{3,4})\s*(?:×|x|&times;)\s*(\d{3,4})/);
      if (dm) {
        w = Number(dm[1]);
        h = Number(dm[2]);
      }
      const host = hostLabel(murl);
      const sname = host ? `${prefix} · ${host}` : prefix;
      const ref = host ? `https://${host}/` : "";
      const c = makeItem({
        url: murl,
        source: sourceId,
        sourceName: sname,
        thumb: obj.turl || murl,
        w,
        h,
        label: obj.t || "",
        referer: ref,
      });
      if (c) out.push(c);
    }
  } catch {}
  return out;
}

function mediaHint(item) {
  const k = mediaKind(item.type);
  if (k === "tv") return "tv series";
  if (k === "game") return "game";
  return "movie";
}

async function srcBingWallpaper(item, page = 1, customQ = "") {
  const yr = item.year ? ` ${item.year}` : "";
  const q = customQ ? `${customQ} wallpaper 4k` : `${item.title}${yr} ${mediaHint(item)} wallpaper 4k`;
  return bingSearch(q, "bing_wallpaper", "Bing 4K", page, "+filterui:imagesize-wallpaper+filterui:aspect-wide");
}

async function srcBingStills(item, page = 1, customQ = "") {
  const yr = item.year ? ` ${item.year}` : "";
  const hint = mediaKind(item.type) === "game" ? "screenshot hd" : "cinematography still frame scene";
  const q = customQ ? `${customQ} cinematography still scene hd` : `${item.title}${yr} ${hint}`;
  return bingSearch(q, "bing_stills", "Bing Kadry", page, "+filterui:imagesize-large+filterui:aspect-wide");
}

async function srcBingTextless(item, page = 1, customQ = "") {
  const yr = item.year ? ` ${item.year}` : "";
  const q = customQ
    ? `${customQ} textless backdrop fanart 1920x1080`
    : `${item.title}${yr} textless backdrop fanart 1920x1080`;
  return bingSearch(q, "bing_textless", "Bing Textless", page, "+filterui:imagesize-large+filterui:aspect-wide");
}

async function srcWallpapercat(item, page = 1, customQ = "") {
  if (page > 1) return [];
  const title = customQ ? customQ.trim() : item.title;
  const sl = slugify(title);
  const cands = [`https://wallpapercat.com/${sl}-wallpapers`];
  const alt = slugify(romanToArabic(title));
  if (alt !== sl) cands.push(`https://wallpapercat.com/${alt}-wallpapers`);
  const out = [];
  const seen = new Set();
  for (const colUrl of cands) {
    try {
      const { status, data } = await httpGet(colUrl, { timeoutMs: 10000 });
      if (status !== 200) continue;
      const body = data.toString("utf8");
      const fulls = [...body.matchAll(/(\/w\/full\/[^"'\s<>]+\.(?:jpg|jpeg|png|webp))/gi)].map((m) => m[1]);
      for (const rel of fulls) {
        if (seen.has(rel)) continue;
        seen.add(rel);
        const low = rel.toLowerCase();
        if (["iphone", "mobile", "phone", "android", "vertical", "portrait"].some((m) => low.includes(m))) continue;
        const dm = low.match(/-(\d{3,4})x(\d{3,4})-/);
        const w = dm ? Number(dm[1]) : 0;
        const h = dm ? Number(dm[2]) : 0;
        const c = makeItem({
          url: "https://wallpapercat.com" + rel,
          source: "wallpapercat",
          sourceName: "WallpaperCat 4K",
          w,
          h,
          label: w ? `WallpaperCat ${w}×${h}` : "WallpaperCat",
          referer: "https://wallpapercat.com/",
        });
        if (c) out.push(c);
      }
      if (out.length) break;
    } catch {}
  }
  out.sort((a, b) => b.w - a.w);
  return out.slice(0, 40);
}

async function srcWallpaperaccess(item, page = 1, customQ = "") {
  if (page > 1) return [];
  const title = customQ ? customQ.trim() : item.title;
  const sl = slugify(title);
  const colPaths = [`/${sl}`];
  try {
    const qs = new URLSearchParams({ q: title });
    const { status, data } = await httpGet(`https://wallpaperaccess.com/search?${qs}`, { timeoutMs: 10000 });
    if (status === 200) {
      const body = data.toString("utf8");
      const links = [...new Set([...body.matchAll(/href="(\/[a-z0-9-]+)"/g)].map((m) => m[1]))];
      const skip = new Set(["/search", "/upload", "/login", "/register", "/privacy", "/terms", "/contact", "/dmca"]);
      for (const lnk of links) {
        if (skip.has(lnk)) continue;
        if (slugMatchesTitle(lnk.replace(/^\/|\/$/g, ""), title) && !colPaths.includes(lnk)) {
          colPaths.push(lnk);
        }
        if (colPaths.length >= 3) break;
      }
    }
  } catch {}
  const out = [];
  const seen = new Set();
  for (const cp of colPaths.slice(0, 2)) {
    try {
      const { status, data } = await httpGet("https://wallpaperaccess.com" + cp, { timeoutMs: 10000 });
      if (status !== 200) continue;
      const body = data.toString("utf8");
      let imgs = [...body.matchAll(/data-src="(\/full\/\d+\.(?:jpg|jpeg|png|webp))"/gi)].map((m) => m[1]);
      if (!imgs.length) imgs = [...body.matchAll(/(\/full\/\d+\.(?:jpg|jpeg|png|webp))/gi)].map((m) => m[1]);
      for (const rel of imgs) {
        if (seen.has(rel)) continue;
        seen.add(rel);
        const c = makeItem({
          url: "https://wallpaperaccess.com" + rel,
          source: "wallpaperaccess",
          sourceName: "WallpaperAccess",
          label: `WallpaperAccess (${cp.replace(/^\/|\/$/g, "")})`,
          referer: "https://wallpaperaccess.com/",
        });
        if (c) out.push(c);
      }
    } catch {}
  }
  return out.slice(0, 40);
}

async function srcWallpapersafari(item, page = 1, customQ = "") {
  if (page > 1) return [];
  const title = customQ ? customQ.trim() : item.title;
  const sl = slugify(title);
  const cols = [`/${sl}-wallpapers/`];
  try {
    const qs = new URLSearchParams({ q: title });
    const { status, data } = await httpGet(`https://wallpapersafari.com/search?${qs}`, { timeoutMs: 10000 });
    if (status === 200) {
      const body = data.toString("utf8");
      const links = [...new Set([...body.matchAll(/href="(\/[a-z0-9-]+wallpapers?[a-z0-9-]*\/?)"/gi)].map((m) => m[1]))];
      for (const lnk of links) {
        const cleanSlug = lnk.replace(/^\/|\/$/g, "").replace("-wallpapers", "").replace("-wallpaper", "");
        if (slugMatchesTitle(cleanSlug, title) && !cols.includes(lnk)) cols.push(lnk);
        if (cols.length >= 3) break;
      }
    }
  } catch {}
  const out = [];
  const seen = new Set();
  for (const cp of cols.slice(0, 2)) {
    try {
      const { status, data } = await httpGet("https://wallpapersafari.com" + cp, { timeoutMs: 10000 });
      if (status !== 200) continue;
      const body = data.toString("utf8");
      const imgs = [...body.matchAll(/https:\/\/cdn\.wallpapersafari\.com\/\d+\/\d+\/[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp)/gi)].map((m) => m[0]);
      for (const u of imgs) {
        if (seen.has(u)) continue;
        seen.add(u);
        const c = makeItem({
          url: u,
          source: "wallpapersafari",
          sourceName: "WallpaperSafari",
          label: `WallpaperSafari (${cp.replace(/^\/|\/$/g, "")})`,
          referer: "https://wallpapersafari.com/",
        });
        if (c) out.push(c);
      }
    } catch {}
  }
  return out.slice(0, 35);
}

async function srcFilmgrab(item, page = 1, customQ = "") {
  if (page > 1) return [];
  if (!customQ && mediaKind(item.type) !== "movie") return [];
  const title = customQ ? customQ.trim() : item.title;
  const out = [];
  try {
    const qs = new URLSearchParams({ s: title });
    const { status, data } = await httpGet(`https://film-grab.com/?${qs}`, { timeoutMs: 10000 });
    if (status !== 200) return [];
    const body = data.toString("utf8");
    const links = [...body.matchAll(/href="(https:\/\/film-grab\.com\/\d{4}\/\d{2}\/\d{2}\/([^"\/]+)\/?)"/g)];
    let best = null;
    for (const m of links) {
      if (slugMatchesTitle(m[2], title)) {
        best = m[1];
        break;
      }
    }
    if (!best) return [];
    const pr = await httpGet(best, { timeoutMs: 12000 });
    if (pr.status !== 200) return [];
    const pBody = pr.data.toString("utf8");
    const imgs = [...pBody.matchAll(/(?:href|src|data-orig-file)="(https:\/\/film-grab\.com\/wp-content\/uploads\/photo-gallery\/[^"]+\.(?:jpg|jpeg|png)(?:\?[^"]*)?)"/gi)].map((m) => m[1]);
    const seen = new Set();
    for (const img of imgs) {
      if (img.includes("/thumb/")) continue;
      const base = img.split("?")[0];
      if (seen.has(base)) continue;
      seen.add(base);
      const thumb = base.replace("/photo-gallery/", "/photo-gallery/thumb/");
      const c = makeItem({
        url: base,
        source: "filmgrab",
        sourceName: "Film-Grab (Kadr kinowy)",
        thumb,
        label: `${title} — kadr Film-Grab`,
        referer: "https://film-grab.com/",
      });
      if (c) out.push(c);
    }
  } catch {}
  return out.slice(0, 65);
}

async function srcReddit(item, page = 1, customQ = "") {
  if (page > 1) return [];
  const title = customQ ? customQ.trim() : item.title;
  const subs = mediaKind(item.type) === "game" ? ["wallpapers", "WidescreenWallpaper"] : ["CineShots", "wallpapers"];
  const out = [];
  const seen = new Set();
  const titleToks = tokens(title);
  for (const sub of subs) {
    try {
      const qs = new URLSearchParams({ subreddit: sub, q: title, size: "20", sort: "desc", sort_type: "score" });
      const { status, data } = await httpGet(`https://api.pullpush.io/reddit/search/submission/?${qs}`, { timeoutMs: 8000 });
      if (status !== 200) continue;
      const posts = JSON.parse(data.toString("utf8")).data || [];
      for (const p of posts) {
        const url = p.url || "";
        if (!/\.(?:jpg|jpeg|png|webp)(?:\?|$)/i.test(url)) continue;
        if (seen.has(url)) continue;
        const ptitle = p.title || "";
        const pToks = new Set([...tokens(ptitle), ...slugify(ptitle).split("-")]);
        let hits = 0;
        for (const w of titleToks) if (pToks.has(w)) hits++;
        if (hits < Math.max(1, titleToks.size - 1)) continue;
        seen.add(url);
        const c = makeItem({
          url,
          source: "reddit",
          sourceName: `Reddit r/${sub}`,
          label: `${ptitle} (▲${p.score || 0})`,
        });
        if (c) out.push(c);
      }
    } catch {}
  }
  return out.slice(0, 30);
}

const SOURCE_FUNCS = {
  metahub: srcMetahub,
  letterboxd: srcLetterboxd,
  tvmaze: srcTvmaze,
  steam: srcSteam,
  wallhaven: srcWallhaven,
  bing_wallpaper: srcBingWallpaper,
  wallpapercat: srcWallpapercat,
  wallpaperaccess: srcWallpaperaccess,
  bing_stills: srcBingStills,
  bing_textless: srcBingTextless,
  wallpapersafari: srcWallpapersafari,
  filmgrab: srcFilmgrab,
  reddit: srcReddit,
};

export function applicableSources(item, tier = null) {
  const k = mediaKind(item?.type);
  return SOURCES_META.filter((s) => {
    if (tier !== null && s.tier !== tier) return false;
    return s.types === "all" || s.types === k;
  });
}

export async function searchSource(item, sourceId, cacheDir, { page = 1, customQ = "", force = false } = {}) {
  const fn = SOURCE_FUNCS[sourceId];
  if (!fn) return [];
  fs.mkdirSync(cacheDir, { recursive: true });
  const keyRaw = `${item.imdb || ""}|${sourceId}|p${page}|${String(customQ || "").trim().toLowerCase()}`;
  const keyHash = crypto.createHash("md5").update(keyRaw).digest("hex").slice(0, 16);
  const safeId = String(item.imdb || "q").replace(/[^a-zA-Z0-9_-]/g, "_");
  const cpath = path.join(cacheDir, `${safeId}_${sourceId}_p${page}_${keyHash}.json`);

  if (!force && fs.existsSync(cpath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cpath, "utf8"));
      const age = Date.now() / 1000 - (cached.ts || 0);
      if ((cached.items?.length && age < 7 * 86400) || (!cached.items?.length && age < 600)) {
        return cached.items;
      }
    } catch {}
  }

  let items = [];
  try {
    items = await fn(item, page, customQ);
  } catch {
    items = [];
  }
  try {
    fs.writeFileSync(cpath, JSON.stringify({ ts: Date.now() / 1000, source: sourceId, page, items }), "utf8");
  } catch {}
  return items;
}

export async function searchMany(item, sourceIds, cacheDir, opts = {}) {
  const results = {};
  await Promise.all(
    sourceIds.map(async (sid) => {
      try {
        results[sid] = await searchSource(item, sid, cacheDir, opts);
      } catch {
        results[sid] = [];
      }
    })
  );
  const ordered = {};
  for (const sid of sourceIds) ordered[sid] = results[sid] || [];
  return ordered;
}
