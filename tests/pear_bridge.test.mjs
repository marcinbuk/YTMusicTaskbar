// Black-box tests for bridge/ytm_pear_bridge.mjs. The real bridge runs as a child process against a fake
// YouTube Music (Pear Desktop) API and fake WebNowPlaying / queue-plugin sockets, see bridge_harness.mjs.
//   node --test tests/pear_bridge.test.mjs
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { SONG, liteQueue, queueTitles, sleep, startBridge, waitFor, wnpPlayer } from "./bridge_harness.mjs";

// Windows stops every program while the PC sleeps. NtSuspendProcess does the same to the bridge alone.
function suspendProcess(pid, ms) {
  const ps = [
    "$ErrorActionPreference = 'Stop'",
    "Add-Type -Namespace YtmTest -Name Nt -MemberDefinition '[DllImport(\"ntdll.dll\")] public static extern int NtSuspendProcess(IntPtr h); [DllImport(\"ntdll.dll\")] public static extern int NtResumeProcess(IntPtr h);'",
    `$p = [System.Diagnostics.Process]::GetProcessById(${pid})`,
    "[void][YtmTest.Nt]::NtSuspendProcess($p.Handle)",
    "[Console]::Out.WriteLine('SUSPENDED'); [Console]::Out.Flush()",
    `Start-Sleep -Milliseconds ${ms}`,
    "[void][YtmTest.Nt]::NtResumeProcess($p.Handle)",
    "[Console]::Out.WriteLine('RESUMED'); [Console]::Out.Flush()",
  ].join("\n");
  return new Promise((resolve, reject) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(ps, "utf16le").toString("base64")], { windowsHide: true });
    const times = {};
    let out = "";
    let err = "";
    child.stdout.on("data", (c) => {
      out += c;
      if (!times.suspendedAt && out.includes("SUSPENDED")) times.suspendedAt = Date.now();
      if (!times.resumedAt && out.includes("RESUMED")) times.resumedAt = Date.now();
    });
    child.stderr.on("data", (c) => { err += c; });
    child.on("exit", (code) => (code === 0 && times.resumedAt ? resolve(times) : reject(new Error(`could not suspend the bridge (${code}): ${err}`))));
  });
}

// Every test has its own bridge, ports and folder, so several can run at the same time
describe("the bridge", { concurrency: 4 }, () => {
  test("the skin folder is found where Rainmeter keeps it, also when Documents is inside OneDrive", async (t) => {
    let skin;
    const b = await startBridge(t, {
      env: { YTM_SKIN_DIR: "", KODI_DATA_INC: "" },
      setup(pear, { tmp, roaming }) {
        const skins = path.join(tmp, "OneDrive", "Dokumenty – Łódź", "Rainmeter", "Skins");
        skin = path.join(skins, "YTMusicTaskbar");
        fs.mkdirSync(path.join(skin, "@Resources"), { recursive: true });
        fs.writeFileSync(path.join(skin, "YTMusicTaskbar.ini"), "");
        fs.mkdirSync(path.join(roaming, "Rainmeter"));
        fs.writeFileSync(path.join(roaming, "Rainmeter", "Rainmeter.ini"), Buffer.from(`\ufeff[Rainmeter]\r\nSkinPath=${skins}\\\r\nTrayIcon=0\r\n`, "utf16le"));
      },
    });
    // The rows of the Kodi popup are a file in that folder
    const res = await fetch(`http://127.0.0.1:${b.lockPort}/kodi/related/tab?t=hist`, { headers: { "x-ytm-bridge": "1" } });
    assert.equal(res.status, 200);
    await waitFor(() => fs.existsSync(path.join(skin, "@Resources", "KodiData.inc")), 5000, "KodiData.inc in the skin folder");
  });

  test("an update that has to wait is offered again soon, not half a day later", async (t) => {
    let runs;
    const env = { YTM_DISABLE_AUTOUPDATE: "", YTM_UPDATE_FIRST_MS: "200", YTM_UPDATE_RETRY_MS: "300" };
    const b = await startBridge(t, {
      env,
      setup(pear, { tmp }) {
        env.YTM_HELPER_DIR = path.join(tmp, "helpers");
        runs = path.join(tmp, "runs.txt");
        fs.mkdirSync(env.YTM_HELPER_DIR);
        // Says "something is playing" twice, then "done"
        fs.writeFileSync(path.join(env.YTM_HELPER_DIR, "ytm_updater.ps1"),
          `param([string]$Mode, [switch]$SilentCheck)\r\nAdd-Content -Path '${runs}' -Value "$Mode $SilentCheck"\r\nif (@(Get-Content '${runs}').Count -lt 3) { exit 10 }\r\nexit 0\r\n`);
      },
    });
    const ran = () => { try { return fs.readFileSync(runs, "utf8").trim().split(/\r?\n/); } catch { return []; } };
    await waitFor(() => ran().length >= 3, 30000, "three update checks");
    await sleep(2500);
    assert.deepEqual(ran(), ["Auto True", "Auto True", "Auto True"], "no further check once the update does not have to wait");
    assert.ok(!/Update check: PowerShell/.test(b.logText()), "waiting is not logged as a failure");
    const { quietSec } = await b.status();
    assert.ok(quietSec !== null && quietSec <= 5, `music plays, so it has been quiet for ${quietSec} s`);
  });

  test("a failed queue request is retried and recovers without a warning", async (t) => {
    let failures = 2;
    const b = await startBridge(t, {
      setup(pear) {
        pear.routes.set("GET /api/v1/queue-lite", () => (failures-- > 0 ? { status: 503, body: { error: "busy" } } : liteQueue(3)));
      },
    });
    const q = await waitFor(() => b.queue.lastQueue(), 10000, "a QUEUE frame");
    assert.deepEqual(queueTitles(q), ["Song 1", "Song 2", "Song 3"]);
    const lite = b.pear.of("/api/v1/queue-lite");
    assert.equal(lite.filter((r) => r.status === 503).length, 2);
    assert.ok(lite.length >= 3, `${lite.length} queue requests`);
    await sleep(1500); // both refreshes that got a 503 have retried by now
    // Without the retry, each 503 would have marked the queue as stale and shown "reconnecting"
    assert.equal(b.queue.notes().length, 0, "no 'reconnecting' note for an error the retry fixed");
    assert.equal((await b.status()).pearHealth.stale, false);
  });

  test("HTTP 404 is not retried and falls back to the old /api/v1/queue", async (t) => {
    const b = await startBridge(t, {
      setup(pear) {
        pear.routes.delete("GET /api/v1/queue-lite");
        const r = {
          videoId: "old0001", selected: true, thumbnail: { thumbnails: [] },
          title: { runs: [{ text: "Legacy Song" }] }, shortBylineText: { runs: [{ text: "Old Artist • Old Album" }] }, lengthText: { runs: [{ text: "3:21" }] },
        };
        pear.routes.set("GET /api/v1/queue", () => ({ status: 200, body: { items: [{ playlistPanelVideoRenderer: r }] } }));
      },
    });
    const q = await waitFor(() => b.queue.lastQueue(), 10000, "a QUEUE frame from the old endpoint");
    assert.deepEqual(queueTitles(q), ["Legacy Song"]);
    assert.equal(q.text.split("\n")[1].split("\t")[4], "Old Artist");
    await sleep(2500); // let the start-up refreshes finish
    const lite = b.pear.of("/api/v1/queue-lite").length;
    const legacy = b.pear.of("/api/v1/queue").length;
    assert.ok(lite >= 1);
    assert.equal(lite, legacy, "one /api/v1/queue per 404 and no repeated 404 requests");
    assert.equal(b.queue.notes().length, 0);
  });

  test("repeated failures show one 'reconnecting' note, and the next good answer shows 'reconnected'", async (t) => {
    let down = true;
    const b = await startBridge(t, {
      setup(pear) {
        pear.routes.set("GET /api/v1/queue-lite", () => (down ? { status: 500, body: { error: "renderer busy" } } : liteQueue(3)));
      },
    });
    const note = await waitFor(() => b.queue.notes().find((m) => m.text.includes("Reconnecting to YouTube Music")), 10000, "the 'reconnecting' note");
    assert.match(note.text, /^NOTE 4500 Reconnecting to YouTube Music/);
    const firstTry = b.pear.of("/api/v1/queue-lite")[0].start;
    // Three tries with pauses of ~450 and ~900 ms come before the note
    assert.ok(note.at - firstTry >= 1300, `the note came ${note.at - firstTry} ms after the first try`);
    await sleep(2500); // the start-up refresh fails as well
    const st = await b.status();
    assert.equal(st.pearHealth.stale, true);
    assert.equal(st.pearHealth.staleEndpoints.queue, true);
    assert.ok(b.pear.of("/api/v1/queue-lite").length >= 6, "every failed refresh tried three times");
    assert.equal(b.queue.notes().filter((m) => m.text.includes("Reconnecting to YouTube Music")).length, 1, "one note, not one per failure");

    down = false;
    b.queue.send("GET");
    await waitFor(() => b.queue.notes().find((m) => m.text.includes("YouTube Music reconnected")), 10000, "the 'reconnected' note");
    assert.match(b.logText(), /pear API recovered \(queue\)/);
    assert.equal((await b.status()).pearHealth.stale, false);
    assert.deepEqual(queueTitles(b.queue.lastQueue()), ["Song 1", "Song 2", "Song 3"]);
  });

  test("while expand-queue runs, other refreshes wait instead of competing with it", async (t) => {
    let steps = 0;
    let expandStarted = 0;
    const b = await startBridge(t, {
      setup(pear) {
        pear.routes.set("GET /api/v1/queue-lite", () => liteQueue(5 + steps * 5, { hasCont: steps < 2, expanded: steps >= 2 }));
        pear.routes.set("POST /api/v1/expand-queue", async () => {
          if (!expandStarted) expandStarted = Date.now();
          await sleep(2000); // the hidden YouTube Music window loads more songs
          steps++;
          const done = steps >= 2;
          return { status: 200, body: { added: 5, total: 5 + steps * 5, domCount: 5 + steps * 5, done, reason: done ? "complete" : "" } };
        });
      },
    });
    await waitFor(() => expandStarted, 15000, "expand-queue to start");
    await sleep(400);
    b.queue.send("GET"); // the widget asks for the queue
    b.queue.send("GETLIKED"); // and for the liked songs
    const songChangedAt = Date.now();
    b.pear.ws.send(JSON.stringify({ type: "VIDEO_CHANGED", song: { ...SONG, title: "Next Song", videoId: "vid0002" } }));
    await sleep(600);
    const mid = await b.status();
    assert.equal(mid.queue.expanding, true);
    assert.equal(mid.queue.waiting.liked, 1, "the liked songs wait for the expand");

    await waitFor(() => /queue expand finished/.test(b.logText()), 15000, "the expand to finish");
    await waitFor(() => b.pear.of("/api/v1/liked-songs").length > 0, 5000, "the liked songs after the expand");
    await sleep(800);

    const expands = b.pear.of("/api/v1/expand-queue");
    assert.equal(expands.length, 2);
    const heavy = ["/api/v1/queue-lite", "/api/v1/like-state", "/api/v1/liked-songs", "/api/v1/playlists"];
    for (const r of b.pear.requests.filter((x) => heavy.includes(x.path))) {
      for (const e of expands) {
        const overlaps = r.start < e.end && e.start < (r.end || Infinity);
        assert.ok(!overlaps, `${r.path} started ${r.start - e.start} ms into an expand-queue request`);
      }
    }
    assert.ok(b.pear.of("/api/v1/liked-songs")[0].start >= expands[1].end, "liked songs load after the expand");
    const likeAfterChange = b.pear.of("/api/v1/like-state").filter((r) => r.start > songChangedAt);
    assert.ok(likeAfterChange.length >= 1, "the new song's like state is still refreshed (between expand steps)");
    assert.ok(likeAfterChange[0].start < expands[1].start, "... without waiting for the whole expand");
    assert.equal(queueTitles(b.queue.lastQueue()).length, 15, "the widget gets the expanded queue");
  });

  test("an expand step that runs out of time is picked up again, without waiting for the next song", async (t) => {
    let loaded = 5; // songs YouTube Music has loaded so far, of 15
    let working = false;
    const b = await startBridge(t, {
      env: { YTM_EXPAND_TIMEOUT_MS: "1000", YTM_WATCHDOG_MS: "500" },
      setup(pear) {
        pear.routes.set("GET /api/v1/queue-lite", () => liteQueue(loaded, { hasCont: loaded < 15, expanded: loaded >= 15, expanding: working }));
        pear.routes.set("POST /api/v1/expand-queue", async () => {
          if (working) return { status: 200, body: { ok: true, busy: true, added: 0, total: loaded, done: false, reason: "busy" } };
          working = true;
          await sleep(loaded === 5 ? 3000 : 100); // the first step is slow: the computer has just started
          working = false;
          loaded += 5;
          return { status: 200, body: { ok: true, added: 5, total: loaded, domCount: 5, done: loaded >= 15, reason: loaded >= 15 ? "complete" : "more" } };
        });
      },
    });
    await waitFor(() => /queue expand finished .*http-0 \(timeout/.test(b.logText()), 15000, "the first step to run out of time");
    const full = await waitFor(() => { const q = b.queue.lastQueue(); return q && queueTitles(q).length === 15 && q; }, 20000, "the complete queue");
    assert.equal(queueTitles(full).length, 15);
    assert.equal(b.pear.requests.filter((r) => r.path === "/api/v1/song").length <= 3, true, "nothing else had to happen for it");
    await sleep(1500); // a refresh that was already due may still come
    const asked = b.pear.of("/api/v1/queue-lite").length;
    await sleep(2000); // four rounds of the watchdog
    assert.equal(b.pear.of("/api/v1/queue-lite").length, asked, "a complete queue is not asked for again and again");
  });

  test("songs that YouTube Music could not load are asked for again, after longer and longer pauses", async (t) => {
    let fails = 3;
    let loaded = 5;
    const b = await startBridge(t, {
      env: { YTM_WATCHDOG_MS: "300" },
      setup(pear) {
        pear.routes.set("GET /api/v1/queue-lite", () => liteQueue(loaded, { hasCont: loaded < 15, expanded: loaded >= 15 }));
        pear.routes.set("POST /api/v1/expand-queue", () => {
          if (fails-- > 0) return { status: 200, body: { ok: true, added: 0, total: 5, domCount: 5, done: true, reason: "fetch-error:browse(5)" } };
          loaded = 15;
          return { status: 200, body: { ok: true, added: 10, total: 15, domCount: 5, done: true, reason: "complete" } };
        });
      },
    });
    await waitFor(() => { const q = b.queue.lastQueue(); return q && queueTitles(q).length === 15; }, 20000, "the complete queue");
    const at = b.pear.of("/api/v1/expand-queue").map((r) => r.start);
    assert.equal(at.length, 4);
    const pauses = at.slice(1).map((v, i) => v - at[i]);
    assert.ok(pauses[0] >= 300 && pauses[1] >= 600 && pauses[2] >= 1200, `pauses of ${pauses.join(", ")} ms`);
  });

  test("an endless radio is not asked for more songs again and again", async (t) => {
    const b = await startBridge(t, {
      env: { YTM_WATCHDOG_MS: "200" },
      setup(pear) {
        pear.routes.set("GET /api/v1/queue-lite", () => liteQueue(24, { playlistId: "RDAMVMvid0001", hasCont: true, expanded: false }));
        pear.routes.set("POST /api/v1/expand-queue", () => ({ status: 200, body: { ok: true, added: 0, total: 24, pages: 0, done: true, reason: "infinite-radio" } }));
      },
    });
    await waitFor(() => /queue expand finished .*infinite-radio/.test(b.logText()), 15000, "the answer about the radio");
    await sleep(1500);
    const before = b.pear.of("/api/v1/queue-lite").length;
    await sleep(1500); // seven rounds of the watchdog
    assert.equal(b.pear.of("/api/v1/expand-queue").length, 1);
    assert.equal(b.pear.of("/api/v1/queue-lite").length, before);
  });

  test("a list that could not be loaded, or only in part, does not replace the one in the widget", async (t) => {
    const song = (n) => ({ v: `vid000${n}`, t: `Song ${n}`, a: "Test Artist", d: "4:00", c: "" });
    let bad = false;
    const b = await startBridge(t, {
      setup(pear) {
        pear.routes.set("GET /api/v1/playlists", () => ({
          status: 200,
          body: bad
            ? { mine: [], yt: [{ id: "RDmix2", title: "New mix" }], mineOk: false, ytOk: true }
            : { mine: [{ id: "LM", title: "Liked Music", sub: "Auto playlist" }, { id: "PLmine", title: "My list", sub: "Playlist" }], yt: [{ id: "RDmix1", title: "Old mix" }], mineOk: true, ytOk: true },
        }));
        pear.routes.set("GET /api/v1/liked-songs", () => ({ status: 200, body: { ok: true, items: bad ? [song(1)] : [song(1), song(2), song(3)], partial: bad } }));
      },
    });
    const last = (kind) => b.queue.msgs.filter((m) => m.text.startsWith(`${kind}\n`)).pop()?.text.split("\n").slice(1).map((l) => l.split("\t")) || [];
    b.queue.send("GETLIKED");
    await waitFor(() => last("LIKED").length === 3, 15000, "the liked songs");
    await waitFor(() => last("PLAYLISTS").some((p) => p[0] === "LM" && p[4] === "3 songs"), 5000, "the number of liked songs");

    bad = true;
    b.queue.send("GETPL");
    await waitFor(() => last("PLAYLISTS").some((p) => p[3] === "New mix"), 5000, "the new playlists");
    assert.deepEqual(last("PLAYLISTS").map((p) => p[3]), ["Liked Music", "My list", "New mix"], "the own playlists stay, the others are new");
    assert.equal(last("PLAYLISTS")[0][4], "3 songs");
    b.queue.send("GETLIKED FORCE");
    await waitFor(() => /liked songs loaded: 1 unique .*incomplete/.test(b.logText()), 5000, "the incomplete list");
    await sleep(300);
    assert.equal(last("LIKED").length, 3, "the longer list stays");
  });

  test("after waking up, the sleep does not count as listening time and the bridge asks YouTube Music again", { skip: process.platform !== "win32" && "needs Windows" }, async (t) => {
    let liteDown = false;
    const b = await startBridge(t, {
      env: { YTM_WAKE_GAP_MS: "3000" },
      setup(pear) {
        pear.routes.set("GET /api/v1/queue-lite", () => (liteDown ? { status: 500, body: { error: "still waking up" } } : liteQueue(3)));
      },
    });
    const players = () => b.wnp.frames.map(wnpPlayer).filter(Boolean);
    await waitFor(() => players().some((p) => p.state === 0 && p.position >= 11), 10000, "the song to play in the widget");

    const { suspendedAt, resumedAt } = await suspendProcess(b.child.pid, 8000);
    liteDown = true; // the first queue refresh after waking fails
    const before = players().filter((p) => p.at < suspendedAt).pop();
    await sleep(1000);
    const after = players().filter((p) => p.at >= resumedAt).pop();
    assert.ok(before && after, "widget frames before and after the sleep");
    const passed = (after.at - before.at) / 1000;
    assert.ok(after.position - before.position <= passed - 5,
      `position went ${before.position} -> ${after.position} over ${passed.toFixed(1)} s, of which ~8 s asleep`);
    assert.ok(after.position >= before.position, "the position does not go back");
    assert.equal(after.state, 0, "still playing");

    const woke = /woke up after (\d+)s of sleep/.exec(b.logText());
    assert.ok(woke && Number(woke[1]) >= 5, "the wake-up is logged");
    await waitFor(() => b.pear.of("/api/v1/song").some((r) => r.start >= resumedAt + 1500), 8000, "the song to be asked for again");
    await waitFor(async () => (await b.status()).pearHealth.staleEndpoints.queue, 10000, "the failed refresh after waking");
    assert.equal(b.queue.notes().filter((m) => m.at >= resumedAt && m.text.includes("Reconnecting to YouTube Music")).length, 0,
      "no 'reconnecting' note for requests that fail right after waking");
    assert.ok((await b.status()).lastWakeAt >= suspendedAt);
  });

  test("the Kodi search box really starts, and a helper that fails is written to the log", { skip: process.platform !== "win32" && "needs Windows" }, async (t) => {
    // PowerShell without a console quits at once with code 0, so only the script itself can prove that it ran
    const helpers = fs.mkdtempSync(path.join(os.tmpdir(), "ytm-bridge-helpers-"));
    t.after(() => fs.rmSync(helpers, { recursive: true, force: true }));
    const ran = path.join(helpers, "ran.txt");
    fs.writeFileSync(path.join(helpers, "ytm_kodi_search.ps1"),
      "param([int]$Port, [string]$Initial, [int]$OffsetX)\r\n[IO.File]::WriteAllText(\"$PSScriptRoot\\ran.txt\", \"$Port\")\r\nexit 3\r\n");
    const b = await startBridge(t, { env: { YTM_HELPER_DIR: helpers } });
    const res = await fetch(`http://127.0.0.1:${b.lockPort}/kodi/search/prompt`, { headers: { "X-YTM-Bridge": "1" } });
    assert.equal(res.status, 200);
    assert.equal(await waitFor(() => fs.existsSync(ran) && fs.readFileSync(ran, "utf8"), 15000, "the search box script to run"), String(b.lockPort));
    await waitFor(() => b.logText().includes("Kodi search box: PowerShell ended with code 3"), 5000, "the failure in the log");
  });
});
