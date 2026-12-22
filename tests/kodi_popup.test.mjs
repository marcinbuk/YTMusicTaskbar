// Black-box tests for the Kodi popup: the real bridge with a fake Kodi, Elementum and TMDB, see bridge_harness.mjs.
//   node --test tests/kodi_popup.test.mjs
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { control, fakeJson, fakeKodi, kodiPopup, sleep, startBridge, waitFor } from "./bridge_harness.mjs";

const EPISODE = {
  type: "episode", title: "Second", label: "Second", showtitle: "Test Show", season: 1, episode: 2, year: 2020,
  file: "C:\\Videos\\s01e02.mkv", uniqueid: { "tvshow.tmdb": "100" }, art: {}, thumbnail: "",
};

function kodiPlaying(item) {
  const time = (minutes) => ({ hours: 0, minutes, seconds: 0, milliseconds: 0 });
  return {
    "JSONRPC.Version": { version: { major: 13, minor: 5, patch: 0 } },
    "Application.GetProperties": { volume: 100, muted: false },
    "Player.GetActivePlayers": item ? [{ playerid: 1, type: "video" }] : [],
    "Player.GetItem": { item },
    "Player.GetProperties": { time: time(5), totaltime: time(45), speed: 1, canseek: true, live: false, repeat: "off", shuffled: false, playlistid: 1, position: 0 },
    "XBMC.GetInfoLabels": {},
    "Files.GetDirectory": { files: [] },
    "Playlist.GetItems": { items: [] },
  };
}

const episodes = (season, count) => ({
  items: Array.from({ length: count }, (_, i) => ({
    label: `Episode ${i + 1}`,
    path: `plugin://plugin.video.elementum/show/100/season/${season}/episode/${i + 1}/play`,
    info: { season, episode: i + 1, title: `Episode title ${i + 1}` },
    art: {},
  })),
});

// Elementum that needs a moment for the episode list
const slowElementum = (t, ms) => fakeJson(t, async (route) => {
  if (route === "/show/100/season/1/episodes") { await sleep(ms); return episodes(1, 8); }
  if (route === "/torrents/list") return [];
  return undefined;
});

describe("the Kodi popup", { concurrency: true }, () => {
  test("a search says what to do when nobody could be asked", async (t) => {
    const b = await startBridge(t); // Kodi is closed and there is no TMDB key, as after a fresh installation
    await control(b, "/kodi/search?sync=1&q=matrix");
    assert.equal(kodiPopup(b).KMsg, "Start Kodi, then search again");
    assert.equal(kodiPopup(b).KCount, "0");
  });

  test("a search says when Elementum does not answer", async (t) => {
    const kodi = await fakeKodi(t, kodiPlaying(null));
    const b = await startBridge(t, { env: { KODI_PORT: String(kodi.port) } });
    await waitFor(() => /connected to Kodi/.test(b.logText()), 10000, "Kodi to connect");
    await control(b, "/kodi/search?sync=1&q=matrix");
    assert.equal(kodiPopup(b).KMsg, "Elementum isn't answering. Try again in a moment");
  });

  test("'No results' and 'No seasons' are only said when somebody was asked", async (t) => {
    let down = false;
    const tmdb = await fakeJson(t, (route, url) => {
      if (down) return undefined;
      if (route === "/search/multi") {
        return { results: url.searchParams.get("query") === "show" ? [{ media_type: "tv", id: 100, name: "Test Show", first_air_date: "2020-01-01", popularity: 5 }] : [] };
      }
      return route === "/tv/100" ? { seasons: [] } : undefined;
    });
    const b = await startBridge(t, { env: { TMDB_API_BASE: `http://127.0.0.1:${tmdb.port}` } });
    await control(b, "/kodi/search?sync=1&q=matrix");
    assert.equal(kodiPopup(b).KMsg, 'No results for "matrix"');

    await control(b, "/kodi/search?sync=1&q=show");
    assert.equal(kodiPopup(b).KT0, "Test Show");
    await control(b, "/kodi/related/open?i=0");
    await waitFor(() => kodiPopup(b).KSub === "No seasons", 5000, "the show without seasons");
    assert.equal(kodiPopup(b).KMsg, "Nothing here yet");

    down = true;
    await control(b, "/kodi/search?sync=1&q=show");
    assert.equal(kodiPopup(b).KMsg, "Start Kodi, then search again", "a failed search does not show the answer to an older one");
  });

  test("a show says why its seasons are missing", async (t) => {
    const tmdb = await fakeJson(t, (route) => (route === "/search/multi" ? { results: [{ media_type: "tv", id: 100, name: "Test Show", popularity: 5 }] } : undefined));
    const b = await startBridge(t, { env: { TMDB_API_BASE: `http://127.0.0.1:${tmdb.port}`, TMDB_API_KEY: "test" } });
    await control(b, "/kodi/search?sync=1&q=show");
    await control(b, "/kodi/related/open?i=0");
    const p = await waitFor(() => { const v = kodiPopup(b); return v.KHead === "Test Show" && v.KMode === "empty" && v; }, 5000, "the show");
    assert.equal(p.KMsg, "TMDB isn't answering. Try again in a moment");
    assert.equal(p.KSub, "");
  });

  test("suggestions that finish loading open the episodes", async (t) => {
    const kodi = await fakeKodi(t, kodiPlaying(EPISODE));
    const elementum = await slowElementum(t, 200);
    const b = await startBridge(t, { env: { KODI_PORT: String(kodi.port), ELEMENTUM_PORT: String(elementum.port) } });
    await waitFor(() => /Kodi Elementum suggestions: 6 next episodes/.test(b.logText()), 15000, "the suggestions");
    const p = kodiPopup(b);
    assert.equal(p.KEpTabAct, "1");
    assert.equal(p.KT0, "3. Episode title 3");
  });

  test("... but not when another tab has been opened meanwhile", async (t) => {
    const kodi = await fakeKodi(t, kodiPlaying(EPISODE));
    const elementum = await slowElementum(t, 1500);
    const b = await startBridge(t, { env: { KODI_PORT: String(kodi.port), ELEMENTUM_PORT: String(elementum.port) } });
    await waitFor(() => kodiPopup(b).KMode === "loading", 10000, "the suggestions to start loading");
    await control(b, "/kodi/related/tab?t=cont");
    assert.equal(kodiPopup(b).KHead, "Continue watching");
    await waitFor(() => /Kodi Elementum suggestions: 6 next episodes/.test(b.logText()), 15000, "the suggestions");
    assert.equal(kodiPopup(b).KHead, "Continue watching", "the tab is still the one that was opened");
    await control(b, "/kodi/related/tab?t=ep");
    assert.equal(kodiPopup(b).KT0, "3. Episode title 3", "the episodes are there when asked for");
  });

  test("a long list shows its position before the hint", async (t) => {
    const many = (make) => Array.from({ length: 20 }, (_, i) => make(i + 1));
    const tmdb = await fakeJson(t, (route) => {
      if (route === "/search/multi") return { results: many((n) => ({ media_type: "tv", id: 99 + n, name: `Show ${n}`, popularity: 50 - n })) };
      if (route === "/tv/100") return { seasons: [{ season_number: 1, episode_count: 20, name: "Season 1" }] };
      if (route === "/tv/100/season/1") return { episodes: many((n) => ({ episode_number: n, name: `Episode title ${n}`, air_date: "2020-01-01" })) };
      return undefined;
    });
    const b = await startBridge(t, { env: { TMDB_API_BASE: `http://127.0.0.1:${tmdb.port}` } });
    await control(b, "/kodi/search?sync=1&q=show");
    assert.match(kodiPopup(b).KSub, /^1–7 of \d+ • Click to play or open$/);
    await control(b, "/kodi/related/open?i=0"); // a show with one season opens its episodes at once
    await waitFor(() => kodiPopup(b).KSub === "1–7 of 20 • Season 1", 5000, "the episodes");
  });

  test("'Continue watching' keeps the name of a show and skips what was marked as unwatched", async (t) => {
    const hour = 3600000;
    const saved = [
      { key: "show:100", kind: "show", tmdb: "100", title: "Test Show", season: 1, episode: 1, pos: 60, dur: 2700, updatedAt: Date.now() - hour },
      { key: "movie:603", kind: "movie", tmdb: "603", title: "Older Movie", year: 1999, pos: 1200, dur: 8160, updatedAt: Date.now() - 48 * hour },
    ];
    const kodi = await fakeKodi(t, kodiPlaying({ ...EPISODE, showtitle: "" }));
    const b = await startBridge(t, {
      env: { KODI_PORT: String(kodi.port) },
      setup: (_, { tmp }) => {
        fs.writeFileSync(path.join(tmp, "kodi_history.json"), JSON.stringify(saved));
        fs.mkdirSync(path.join(tmp, "KodiDb"));
        const db = new DatabaseSync(path.join(tmp, "KodiDb", "MyVideos131.db"));
        db.exec("CREATE TABLE files (idFile INTEGER PRIMARY KEY, strFilename TEXT, playCount INTEGER, lastPlayed TEXT); CREATE TABLE bookmark (idFile INTEGER, type INTEGER, timeInSeconds REAL, totalTimeInSeconds REAL)");
        const local = new Date(Date.now() - 24 * hour - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace("T", " ");
        const add = db.prepare("INSERT INTO files (strFilename, playCount, lastPlayed) VALUES (?, ?, ?)");
        add.run("plugin://plugin.video.elementum/movie/604/play/Newer%20Movie%20(2003)", 1, local);
        add.run("plugin://plugin.video.elementum/movie/603/play/Older%20Movie%20(1999)", null, null);
        add.run("plugin://plugin.video.elementum/movie/605/play/Never%20Watched%20(2003)", null, null);
        db.close();
      },
    });
    await waitFor(() => /"episode": 2/.test(fs.readFileSync(path.join(b.tmp, "kodi_history.json"), "utf8")), 10000, "the episode that plays now");
    await control(b, "/kodi/related/tab?t=cont");
    const p = await waitFor(() => { const v = kodiPopup(b); return v.KCount === "3" && v; }, 5000, "three entries");
    assert.deepEqual([p.KT0, p.KT1, p.KT2], ["Test Show", "Newer Movie", "Older Movie"]);
    assert.match(p.KS2, /20:00/, "the saved position is still there");
  });
});

// A small program with a window: it writes down when it is restored and when it gets the keyboard
const WINDOW = `
using System; using System.IO; using System.Windows.Forms;
class TestWindow : Form {
  [STAThread] static void Main(string[] a) {
    var f = new TestWindow { Text = "YTMusicTaskbar test", Width = 260, Height = 80, WindowState = FormWindowState.Minimized };
    Action<string> note = s => File.AppendAllText(a[0], s + "\\n");
    f.Shown += delegate { note("shown " + f.WindowState); };
    f.Resize += delegate { if (f.WindowState == FormWindowState.Normal) note("restored"); };
    f.Activated += delegate { if (f.WindowState == FormWindowState.Normal) note("active"); };
    var stop = new Timer { Interval = 25000 }; stop.Tick += delegate { f.Close(); }; stop.Start();
    Application.Run(f);
  }
}`;

// It takes the keyboard for a moment, so on a computer somebody is working on it runs only when asked for
const windowsOnly = process.platform !== "win32" ? "needs Windows" : !process.env.CI && !process.env.YTM_TEST_WINDOWS && "opens a window: set YTM_TEST_WINDOWS=1";

test("Kodi comes to the front, also when it is minimized", { skip: windowsOnly }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ytm-window-test-"));
  const exe = path.join(dir, "ytm_test_window.exe");
  const notes = path.join(dir, "notes.txt");
  const build = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
    `Add-Type -TypeDefinition ([Console]::In.ReadToEnd()) -ReferencedAssemblies System.Windows.Forms -OutputType WindowsApplication -OutputAssembly '${exe}'`], { input: WINDOW, encoding: "utf8", windowsHide: true });
  assert.ok(fs.existsSync(exe), build.stderr);
  const win = spawn(exe, [notes], { stdio: "ignore" });
  const gone = new Promise((r) => win.once("exit", r));
  t.after(async () => { win.kill(); await gone; fs.rmSync(dir, { recursive: true, force: true }); });
  const seen = () => { try { return fs.readFileSync(notes, "utf8").trim().split("\n"); } catch { return []; } };
  await waitFor(() => seen().includes("shown Minimized"), 10000, "the minimized window");

  const kodi = await fakeKodi(t, kodiPlaying(EPISODE));
  const elementum = await slowElementum(t, 0);
  const b = await startBridge(t, {
    env: {
      KODI_PORT: String(kodi.port), ELEMENTUM_PORT: String(elementum.port), KODI_EXE: exe,
      YTM_HELPER_DIR: path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "bridge"),
    },
  });
  await waitFor(() => /Kodi Elementum suggestions/.test(b.logText()), 15000, "the suggestions");
  await control(b, "/kodi/related/open?i=all");
  await waitFor(() => kodi.calls.some((c) => c.method === "GUI.ActivateWindow"), 5000, "Kodi to open the list");
  await waitFor(() => seen().includes("restored"), 15000, "the window to be restored");
  // A runner may have no user session that can give the keyboard away
  if (!process.env.CI) await waitFor(() => seen().includes("active"), 3000, "the window to get the keyboard");
});
