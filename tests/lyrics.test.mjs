// The lyrics with times: anybody can put a text on lrclib.net, so the parser has to stay quick and small with any of them.
//   node --test tests/lyrics.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { lyricAt, lyricsFromLrclib, parseLrc } from "../bridge/ytm_extras.mjs";

const NOTE = "♪";

test("lines, repeated lines and the time in between", () => {
  const lines = parseLrc("[ar:Someone]\r\n[00:10.50]One\n[00:20]Two\n[00:30.00]\n[00:40:25][01:00.00] <Again> [live] \nno time\n");
  assert.deepEqual(lines.map((l) => [l.t, l.x]), [[10500, "One"], [20000, "Two"], [30000, ""], [40250, "<Again>"], [60000, "<Again>"]]);
  assert.deepEqual(lyricAt(lines, 0), { cur: NOTE, nxt: "One" });
  assert.deepEqual(lyricAt(lines, 10500), { cur: "One", nxt: "Two" });
  assert.deepEqual(lyricAt(lines, 35000), { cur: NOTE, nxt: "<Again>" });
  assert.deepEqual(lyricAt(lines, 9e9), { cur: "<Again>", nxt: "" });
  assert.deepEqual(lyricAt([{ t: 0, e: 1000, x: "Short" }, { t: 60000, e: 0, x: "Later" }], 5000), { cur: NOTE, nxt: "Later" });
  assert.equal(parseLrc("[00:01.00]only one line"), null);
  assert.equal(parseLrc(""), null);
  assert.equal(lyricAt([], 0), null);
});

test("a text that was made to keep the bridge busy", () => {
  const texts = {
    "times without an end": "[00:01.00]".repeat(400000),
    "a line for every tenth of a second": Array.from({ length: 200000 }, (_, i) => `[${String(Math.floor(i / 600) % 100).padStart(2, "0")}:${String(Math.floor(i / 10) % 60).padStart(2, "0")}.${i % 10}]x`).join("\n"),
    "empty lines": "[00:01.00]\n".repeat(400000),
    "open brackets": "[".repeat(4000000),
    "a single long line": `[00:01.00]${"x".repeat(4000000)}\n[00:02.00]y`,
  };
  for (const [name, text] of Object.entries(texts)) {
    const from = performance.now();
    const lines = parseLrc(text) || [];
    for (let ms = 0; ms < 200; ms++) lyricAt(lines, ms * 1000);
    const took = performance.now() - from;
    assert.ok(took < 500, `${name}: ${Math.round(took)} ms`);
    assert.ok(lines.length <= 1016, `${name}: ${lines.length} lines`);
    assert.ok(lines.every((l) => l.x.length <= 600), `${name}: a line that is too long`);
  }
});

test("an answer of lrclib.net that is far too big is not read to its end", async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  let sent = 0;
  const chunk = new TextEncoder().encode(" ".repeat(65536));
  globalThis.fetch = async () => new Response(new ReadableStream({
    pull(c) {
      sent += chunk.length;
      if (sent > 64 * 1024 * 1024) c.close();
      else c.enqueue(chunk);
    },
  }));
  await assert.rejects(lyricsFromLrclib("Title", "Artist", "", 100), /too big/);
  assert.ok(sent <= 2 * 1024 * 1024, `${sent} bytes were read`);

  globalThis.fetch = async (url) => Response.json(String(url).includes("/get?") ? { syncedLyrics: "[00:01.00]a\n[00:02.00]b" } : []);
  assert.deepEqual(await lyricsFromLrclib("Title", "Artist", "", 100), { lines: [{ t: 1000, e: 0, x: "a" }, { t: 2000, e: 0, x: "b" }], src: "LRCLIB" });
});
