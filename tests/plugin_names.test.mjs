// The native plugins get a new file name with every change. A single old name left in a skin or an include makes
// Rainmeter load two versions at once: they fight over the same ports and the queue popup says "Disconnected".
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { components } = JSON.parse(fs.readFileSync(path.join(ROOT, "version.json"), "utf8"));
const current = Object.entries(components).filter(([key]) => key.endsWith("Plugin")).map(([, dll]) => dll);
const family = (name) => name.replace(/\.dll$/i, "").replace(/\d+$/, "").toLowerCase();
const families = new Map(current.map((dll) => [family(dll), dll]));

function readSkinFile(file) {
  const buf = fs.readFileSync(file);
  return buf[0] === 0xff && buf[1] === 0xfe ? buf.subarray(2).toString("utf16le") : buf.toString("utf8");
}

test("every skin and include loads the plugin versions named in version.json", () => {
  const used = new Set();
  const wrong = [];
  for (const rel of fs.readdirSync(path.join(ROOT, "skin"), { recursive: true })) {
    if (!/\.(ini|inc)$/i.test(rel)) continue;
    readSkinFile(path.join(ROOT, "skin", rel)).split(/\r?\n/).forEach((line, i) => {
      const name = line.match(/^\s*Plugin\s*=\s*(?:.*[\\/])?([^\\/\s]+?)(?:\.dll)?\s*$/i)?.[1];
      const want = name && families.get(family(name));
      if (!want) return; // Rainmeter's own plugins and WebNowPlaying
      used.add(want);
      if (`${name}.dll`.toLowerCase() !== want.toLowerCase()) wrong.push(`${rel}:${i + 1} loads ${name}, not ${want}`);
    });
  }
  assert.deepEqual(wrong, []);
  assert.ok(used.has(components.queuePlugin), "the skins use the queue plugin");
});

test("plugins/ holds exactly these DLLs and the installer never deletes them", () => {
  const dlls = fs.readdirSync(path.join(ROOT, "plugins")).filter((f) => families.has(family(f)) && /\.dll$/i.test(f));
  assert.deepEqual(dlls.sort(), [...current].sort());
  const iss = fs.readFileSync(path.join(ROOT, "installer", "YTMusicTaskbar.iss"), "utf8");
  const deleted = [...iss.matchAll(/^Type: files; Name: "\{userappdata\}\\Rainmeter\\Plugins\\([^"]+)"/gm)].map((m) => m[1]);
  assert.ok(deleted.length > 0, "the installer removes old versions");
  assert.deepEqual(deleted.filter((dll) => current.includes(dll)), []);
});
