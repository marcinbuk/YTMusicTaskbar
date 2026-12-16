#!/usr/bin/env node
// Pure Node.js patcher for Pear Desktop (th-ch/youtube-music) app.asar & config.json.
// Zero external dependencies. Safe, idempotent, preserves app.asar.orig backup.
//
// Usage:
//   node patch_pear_asar.mjs [--asar <path>] [--out <path>] [--config <path>]
//                            [--patches <path>] [--configure-config] [--visible]
//                            [--restore] [--force] [--quiet]

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INTEGRITY_BLOCK_SIZE = 4 * 1024 * 1024;

function parseArgs(argv) {
  const opts = {
    asar: "",
    out: "",
    config: "",
    patches: path.join(__dirname, "pear_asar_patches.json"),
    configureConfig: false,
    visible: false,
    restore: false,
    force: false,
    quiet: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--asar" && argv[i + 1]) opts.asar = argv[++i];
    else if (a === "--out" && argv[i + 1]) opts.out = argv[++i];
    else if (a === "--config" && argv[i + 1]) opts.config = argv[++i];
    else if (a === "--patches" && argv[i + 1]) opts.patches = argv[++i];
    else if (a === "--configure-config") opts.configureConfig = true;
    else if (a === "--visible") opts.visible = true;
    else if (a === "--restore") opts.restore = true;
    else if (a === "--force") opts.force = true;
    else if (a === "--quiet") opts.quiet = true;
  }
  const localAppData = process.env.LOCALAPPDATA || "";
  const appData = process.env.APPDATA || "";
  if (!opts.asar) {
    const candidates = [
      path.join(localAppData, "Programs", "youtube-music", "resources", "app.asar"),
      path.join(localAppData, "Programs", "pear-desktop", "resources", "app.asar"),
      path.join(process.env.ProgramFiles || "C:\\Program Files", "YouTube Music", "resources", "app.asar"),
    ];
    opts.asar = candidates.find((p) => fs.existsSync(p)) || candidates[0];
  }
  if (!opts.config) {
    const cfgCandidates = [
      path.join(appData, "YouTube Music", "config.json"),
      path.join(appData, "Pear Desktop", "config.json"),
    ];
    opts.config = cfgCandidates.find((p) => fs.existsSync(p)) || cfgCandidates[0];
  }
  return opts;
}

function log(opts, msg) {
  if (!opts.quiet) console.log(`[patch_pear_asar] ${msg}`);
}

function readAsar(asarPath) {
  const fd = fs.openSync(asarPath, "r");
  try {
    const hdrPrefix = Buffer.alloc(16);
    if (fs.readSync(fd, hdrPrefix, 0, 16, 0) !== 16) {
      throw new Error("Invalid ASAR archive (truncated header)");
    }
    const p0 = hdrPrefix.readUInt32LE(0);
    const s1 = hdrPrefix.readUInt32LE(4);
    const jlen = hdrPrefix.readUInt32LE(12);
    if (p0 !== 4 || jlen <= 2 || jlen > 64 * 1024 * 1024) {
      throw new Error(`Invalid ASAR pickle header (p0=${p0}, jlen=${jlen})`);
    }
    const jsonBuf = Buffer.alloc(jlen);
    if (fs.readSync(fd, jsonBuf, 0, jlen, 16) !== jlen) {
      throw new Error("Invalid ASAR archive (truncated JSON header)");
    }
    const header = JSON.parse(jsonBuf.toString("utf8"));
    const dataOffset = 8 + s1;
    const entries = new Map();
    const walk = (node, prefix = "") => {
      if (!node || typeof node !== "object" || !node.files) return;
      for (const [name, child] of Object.entries(node.files)) {
        const rel = prefix ? `${prefix}/${name}` : name;
        if (child && typeof child === "object" && child.files) {
          walk(child, rel);
        } else if (child && typeof child === "object" && child.offset !== undefined && !child.unpacked) {
          entries.set(rel, child);
        }
      }
    };
    walk(header);
    return { header, dataOffset, entries };
  } finally {
    fs.closeSync(fd);
  }
}

function readAsarFileBuffer(asarPath, dataOffset, entry) {
  const size = Number(entry.size);
  const offset = Number(entry.offset);
  const buf = Buffer.alloc(size);
  const fd = fs.openSync(asarPath, "r");
  try {
    let readTotal = 0;
    while (readTotal < size) {
      const n = fs.readSync(fd, buf, readTotal, size - readTotal, dataOffset + offset + readTotal);
      if (n <= 0) throw new Error("Unexpected EOF reading ASAR entry");
      readTotal += n;
    }
    return buf;
  } finally {
    fs.closeSync(fd);
  }
}

function computeIntegrity(buf) {
  const fullHash = crypto.createHash("sha256").update(buf).digest("hex");
  const blocks = [];
  if (buf.length === 0) {
    blocks.push(fullHash);
  } else {
    for (let off = 0; off < buf.length; off += INTEGRITY_BLOCK_SIZE) {
      const slice = buf.subarray(off, Math.min(buf.length, off + INTEGRITY_BLOCK_SIZE));
      blocks.push(crypto.createHash("sha256").update(slice).digest("hex"));
    }
  }
  return {
    algorithm: "SHA256",
    hash: fullHash,
    blockSize: INTEGRITY_BLOCK_SIZE,
    blocks,
  };
}

function writePatchedAsar(srcPath, dstPath, modifiedMap) {
  const { header, dataOffset } = readAsar(srcPath);
  const newHeader = JSON.parse(JSON.stringify(header));
  const orderedFiles = [];

  const collect = (node, prefix = "") => {
    if (!node || typeof node !== "object" || !node.files) return;
    for (const [name, child] of Object.entries(node.files)) {
      const rel = prefix ? `${prefix}/${name}` : name;
      if (child && typeof child === "object" && child.files) {
        collect(child, rel);
      } else if (child && typeof child === "object" && child.offset !== undefined && !child.unpacked) {
        orderedFiles.push({ rel, node: child, oldOffset: Number(child.offset), oldSize: Number(child.size) });
      }
    }
  };
  collect(newHeader);

  // Assign new sequential offsets and update sizes/integrity for modified files
  let curOffset = 0;
  for (const item of orderedFiles) {
    const modBuf = modifiedMap.get(item.rel);
    if (modBuf) {
      item.node.size = modBuf.length;
      item.node.offset = String(curOffset);
      if (item.node.integrity) {
        item.node.integrity = computeIntegrity(modBuf);
      }
      curOffset += modBuf.length;
    } else {
      item.node.offset = String(curOffset);
      curOffset += item.oldSize;
    }
  }

  const jsonBuf = Buffer.from(JSON.stringify(newHeader), "utf8");
  const alignedLen = Math.ceil(jsonBuf.length / 4) * 4;
  const padLen = alignedLen - jsonBuf.length;
  const prefix = Buffer.alloc(16);
  prefix.writeUInt32LE(4, 0);
  prefix.writeUInt32LE(alignedLen + 8, 4);
  prefix.writeUInt32LE(alignedLen + 4, 8);
  prefix.writeUInt32LE(jsonBuf.length, 12);

  const tmpPath = `${dstPath}.tmp.${process.pid}`;
  const inFd = fs.openSync(srcPath, "r");
  const outFd = fs.openSync(tmpPath, "w");
  const copyChunk = Buffer.alloc(1024 * 1024);

  try {
    fs.writeSync(outFd, prefix);
    fs.writeSync(outFd, jsonBuf);
    if (padLen > 0) fs.writeSync(outFd, Buffer.alloc(padLen));

    for (const item of orderedFiles) {
      const modBuf = modifiedMap.get(item.rel);
      if (modBuf) {
        fs.writeSync(outFd, modBuf);
      } else {
        let remaining = item.oldSize;
        let srcPos = dataOffset + item.oldOffset;
        while (remaining > 0) {
          const toRead = Math.min(remaining, copyChunk.length);
          const n = fs.readSync(inFd, copyChunk, 0, toRead, srcPos);
          if (n <= 0) throw new Error(`Unexpected EOF copying ${item.rel}`);
          fs.writeSync(outFd, copyChunk, 0, n);
          srcPos += n;
          remaining -= n;
        }
      }
    }
  } catch (err) {
    try { fs.closeSync(outFd); } catch {}
    try { fs.closeSync(inFd); } catch {}
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }

  fs.closeSync(outFd);
  fs.closeSync(inFd);

  // Replace destination atomically with short retry loop (handles brief file locks after closing Pear)
  let lastErr = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      if (fs.existsSync(dstPath)) {
        fs.copyFileSync(tmpPath, dstPath);
        fs.unlinkSync(tmpPath);
      } else {
        fs.renameSync(tmpPath, dstPath);
      }
      return;
    } catch (err) {
      lastErr = err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 350);
    }
  }
  try { fs.unlinkSync(tmpPath); } catch {}
  throw lastErr;
}

function isAlreadyPatched(asarPath) {
  try {
    const { dataOffset, entries } = readAsar(asarPath);
    const renderer = entries.get("dist/renderer/youtube-music.iife.js");
    const apiKeys = Array.from(entries.keys()).filter((k) => /^dist\/main\/api-server-[^/]+\.js$/.test(k));
    if (!renderer || apiKeys.length === 0) return false;
    const rHead = readAsarFileBuffer(asarPath, dataOffset, { offset: renderer.offset, size: Math.min(512, Number(renderer.size)) }).toString("utf8");
    if (!rHead.includes("__ytmGuardInstalled")) return false;
    return apiKeys.some((k) => readAsarFileBuffer(asarPath, dataOffset, entries.get(k)).toString("utf8").includes('"/api/v1/win-state"'));
  } catch {
    return false;
  }
}

function configurePearConfig(opts) {
  const cfgPath = opts.config;
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  let cfg = {};
  if (fs.existsSync(cfgPath)) {
    try {
      cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    } catch {
      // Preserve unreadable file as backup before recreating
      try { fs.copyFileSync(cfgPath, `${cfgPath}.bak`); } catch {}
      cfg = {};
    }
  }
  cfg.options = cfg.options || {};
  cfg.options.tray = true;
  cfg.options.appVisible = opts.visible ? true : false;
  cfg.options.startAtLogin = true;
  cfg.options.resumeOnStart = true;
  cfg.options.autoUpdates = false;

  cfg.plugins = cfg.plugins || {};
  cfg.plugins["api-server"] = {
    ...(cfg.plugins["api-server"] || {}),
    enabled: true,
    hostname: "127.0.0.1",
    port: 26538,
    authStrategy: "NONE",
    useHttps: false,
    authorizedClients: Array.isArray(cfg.plugins["api-server"]?.authorizedClients)
      ? cfg.plugins["api-server"].authorizedClients
      : [],
  };

  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, "\t"), "utf8");
  log(opts, `Configured Pear Desktop config: ${cfgPath} (api-server=127.0.0.1:26538, appVisible=${cfg.options.appVisible})`);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.restore) {
    const origPath = `${opts.asar}.orig`;
    if (!fs.existsSync(origPath)) {
      log(opts, `No backup found at ${origPath}; nothing to restore.`);
      return;
    }
    fs.copyFileSync(origPath, opts.asar);
    log(opts, `Restored original ASAR from ${origPath}`);
    return;
  }

  if (!fs.existsSync(opts.asar)) {
    throw new Error(`Pear Desktop app.asar not found at: ${opts.asar}`);
  }
  if (!fs.existsSync(opts.patches)) {
    throw new Error(`Patch manifest not found at: ${opts.patches}`);
  }

  const outPath = opts.out || opts.asar;
  const origPath = `${opts.asar}.orig`;

  // Determine clean source ASAR: use .orig backup when patching in place
  let srcAsar = opts.asar;
  if (!opts.out) {
    if (fs.existsSync(origPath)) {
      if (!opts.force && isAlreadyPatched(opts.asar)) {
        log(opts, "Pear Desktop app.asar is already patched (use --force to re-apply).");
        if (opts.configureConfig) configurePearConfig(opts);
        return;
      }
      srcAsar = origPath;
    } else {
      if (isAlreadyPatched(opts.asar)) {
        log(opts, "Pear Desktop app.asar is already patched (no .orig backup present).");
        if (opts.configureConfig) configurePearConfig(opts);
        return;
      }
      log(opts, `Creating backup: ${origPath}`);
      fs.copyFileSync(opts.asar, origPath);
      srcAsar = origPath;
    }
  }

  const spec = JSON.parse(fs.readFileSync(opts.patches, "utf8"));
  const { dataOffset, entries } = readAsar(srcAsar);
  const entryKeys = Array.from(entries.keys());
  const modified = new Map();

  for (const fileSpec of spec.files) {
    const re = new RegExp(fileSpec.match);
    const candidates = entryKeys.filter((k) => re.test(k));
    if (candidates.length === 0) {
      throw new Error(`Target file not found in ASAR for '${fileSpec.id}' (pattern: ${fileSpec.match}). Pear Desktop version may be incompatible.`);
    }
    let matchedKey = null;
    let text = "";
    for (const cand of candidates) {
      const candText = readAsarFileBuffer(srcAsar, dataOffset, entries.get(cand)).toString("utf8");
      if (candText.includes(fileSpec.edits[0].find)) {
        matchedKey = cand;
        text = candText;
        break;
      }
    }
    if (!matchedKey) {
      throw new Error(`Patch anchor not found in [${candidates.join(", ")}] (rule '${fileSpec.id}' edit #0). Pear Desktop version may have changed.`);
    }
    for (let i = 0; i < fileSpec.edits.length; i++) {
      const { find, replace } = fileSpec.edits[i];
      const first = text.indexOf(find);
      if (first === -1) {
        throw new Error(`Patch anchor not found in ${matchedKey} (rule '${fileSpec.id}' edit #${i}). Pear Desktop version may have changed.`);
      }
      if (text.indexOf(find, first + 1) !== -1) {
        throw new Error(`Patch anchor matched multiple times in ${matchedKey} (rule '${fileSpec.id}' edit #${i}).`);
      }
      text = text.slice(0, first) + replace + text.slice(first + find.length);
    }
    modified.set(matchedKey, Buffer.from(text, "utf8"));
    log(opts, `Patched ${matchedKey} (${fileSpec.edits.length} edit${fileSpec.edits.length === 1 ? "" : "s"})`);
  }

  writePatchedAsar(srcAsar, outPath, modified);
  log(opts, `Successfully wrote patched ASAR: ${outPath}`);

  if (opts.configureConfig) {
    configurePearConfig(opts);
  }
}

try {
  main();
} catch (err) {
  console.error(`[patch_pear_asar] ERROR: ${err?.message || err}`);
  process.exit(1);
}
