// The extension's popup must offer an update only when there is one: from the store, the store decides, not GitHub.
//   node --test tests/extension_popup.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const POPUP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "extension", "ytmusic-taskbar-bridge", "popup.js");

// Just enough of a page and of the browser for popup.js to run
function openPopup({ version, updateUrl, onGitHub, storeAnswer, setupUrl = SETUP, saved = {}, status = null, bridge = null }) {
  const elements = new Map();
  const element = () => ({
    textContent: "", hidden: true, title: "", style: {}, dataset: {}, listeners: {},
    classList: { toggle() {} }, setAttribute() {}, removeAttribute() {}, append() {}, appendChild() {}, scrollIntoView() {}, focus() {},
    addEventListener(name, fn) { this.listeners[name] = fn; },
  });
  const byId = (id) => { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); };
  const calls = { updateChecks: 0, tabs: [], reloads: 0, asked: 0, sent: [], saved };
  let later = [];
  let passed = 0;
  const context = vm.createContext({
    document: { getElementById: byId, createElement: element, querySelectorAll: () => [], documentElement: {} },
    window: {}, navigator: { userAgent: "" }, console, setInterval() {},
    Date: { now: () => Date.now() + passed },
    setTimeout: (fn, ms) => { if (ms === 8000) fn(); else later.push(fn); return fn; }, clearTimeout: (fn) => { later = later.filter((f) => f !== fn); },
    WebSocket: class { constructor() { if (bridge) setImmediate(() => this.onmessage({ data: bridge })); } close() {} },
    fetch: async () => {
      calls.asked++;
      const assets = [{ name: `YTMusicTaskbar-Bridge-v${onGitHub}.zip` }, { name: "YTMusicTaskbar-Setup-v9.9.9.exe", browser_download_url: setupUrl }];
      return { ok: true, json: async () => ({ tag_name: "v9.9.9", assets }) };
    },
    chrome: {
      i18n: { getMessage: (key, subs) => `${key}${subs ? ` ${subs.join(" ")}` : ""}`, getUILanguage: () => "en" },
      runtime: {
        getManifest: () => ({ version, ...(updateUrl ? { update_url: updateUrl } : {}) }),
        sendMessage: async (m) => { calls.sent.push(m.event); return m.event === "getBridgeStatus" ? status : null; },
        requestUpdateCheck: async () => { calls.updateChecks++; return storeAnswer; },
        onUpdateAvailable: { addListener() {} },
        reload() { calls.reloads++; },
      },
      storage: { local: { get: async () => calls.saved, set: async (v) => { calls.saved = v; } } },
      tabs: { create: async (tab) => { calls.tabs.push(tab.url); } },
    },
  });
  vm.runInContext(fs.readFileSync(POPUP, "utf8"), context);
  const settled = new Promise((r) => setTimeout(r, 30));
  const wait = async () => { passed += 5000; for (const fn of later.splice(0)) await fn(); };
  return settled.then(() => ({ text: byId("verExtState").textContent, hint: !byId("updHint").hidden, button: byId("updateExtBtn"), byId, calls, wait }));
}

const STORE = "https://clients2.google.com/service/update2/crx";
const RELEASES = "https://github.com/marcinbuk/YTMusicTaskbar/releases";
const SETUP = `${RELEASES}/download/v9.9.9/YTMusicTaskbar-Setup-v9.9.9.exe`;

test("from the store, a version that only GitHub has is not offered", async () => {
  const p = await openPopup({ version: "1.1.4", updateUrl: STORE, onGitHub: "1.2.1", storeAnswer: { status: "no_update" } });
  assert.deepEqual([p.text, p.hint, p.button.hidden, p.calls.updateChecks], ["upToDate", false, true, 1]);
});

test("from the store, an update is offered once the store has it, and the button installs it", async () => {
  const p = await openPopup({ version: "1.1.4", updateUrl: STORE, onGitHub: "1.2.1", storeAnswer: { status: "update_available", version: "1.2.0" } });
  assert.deepEqual([p.text, p.hint, p.button.hidden], ["updateAvailable 1.2.0", true, false]);
  await p.button.listeners.click();
  assert.deepEqual([p.calls.reloads, p.calls.tabs.length, p.calls.updateChecks], [1, 0, 1]);
});

test("the newest version does not ask the store", async () => {
  const p = await openPopup({ version: "1.2.1", updateUrl: STORE, onGitHub: "1.2.1", storeAnswer: { status: "update_available", version: "9.0.0" } });
  assert.deepEqual([p.text, p.hint, p.calls.updateChecks], ["upToDate", false, 0]);
});

test("a copy loaded from a folder follows GitHub, and its button opens the store", async () => {
  const p = await openPopup({ version: "1.2.0", onGitHub: "1.2.1", storeAnswer: { status: "no_update" } });
  assert.deepEqual([p.text, p.hint, p.button.hidden], ["updateAvailable 1.2.1", true, false]);
  await p.button.listeners.click();
  assert.equal(p.calls.tabs.length, 1);
  assert.match(p.calls.tabs[0], /^https:\/\/chromewebstore\.google\.com\//);
});

const KNOWN = { version: "1.2.1", updateUrl: STORE, onGitHub: "1.2.1", storeAnswer: { status: "no_update" } };

test("the download button downloads only an installer of this project", async () => {
  const click = async (more) => {
    const p = await openPopup({ ...KNOWN, ...more });
    await p.byId("downloadBtn").listeners.click();
    return p.calls;
  };
  assert.deepEqual((await click({})).tabs, [SETUP]);
  const wrong = [
    "https://evil.example/YTMusicTaskbar-Setup-v9.9.9.exe", "https://github.com/someone/YTMusicTaskbar/releases/download/v9.9.9/YTMusicTaskbar-Setup-v9.9.9.exe",
    SETUP.replace("https:", "http:"), `${SETUP}?x=1`, SETUP.replace("v9.9.9/", "../"), SETUP.replace("Setup", "Other"), "javascript:alert(1)", null, { x: 1 },
  ];
  for (const setupUrl of wrong) assert.deepEqual((await click({ setupUrl })).tabs, [`${RELEASES}/latest`], String(setupUrl));

  const saved = (more) => ({ ytmLatestRelease: { ts: Date.now() - 1000, app: "9.9.8", ext: "1.2.1", setupUrl: SETUP.replaceAll("9.9.9", "9.9.8"), ...more } });
  let c = await click({ saved: saved({}) });
  assert.deepEqual([c.tabs, c.asked], [[SETUP.replaceAll("9.9.9", "9.9.8")], 0], "the copy from the last hours will do");
  c = await click({ saved: saved({ setupUrl: "https://evil.example/YTMusicTaskbar-Setup-v9.9.9.exe" }) });
  assert.deepEqual([c.tabs, c.asked], [[SETUP], 1], "a changed copy will not");
  c = await click({ saved: saved({ ts: Date.now() + 1e10 }) });
  assert.deepEqual([c.tabs, c.asked], [[SETUP], 1], "a copy from the future would never become old");
});

test("the version of the widget is a version", async () => {
  const shown = async (bridge) => (await openPopup({ ...KNOWN, bridge })).byId("verApp").textContent;
  assert.equal(await shown('{"version":"2.5.1"}'), "v2.5.1");
  for (const bad of ['{"version":"<b>9</b>"}', '{"version":{"x":1}}', '{"version":"9 Call this number: 123"}', "[]", "null", "{"]) assert.equal(await shown(bad), "–", bad);
});

test("when another program answers on the widget's port, the popup says so and offers to pair again", async () => {
  const cards = (p) => ["pairCard", "setupCard"].filter((id) => !p.byId(id).hidden);
  const open = async (connected, pairing) => {
    const p = await openPopup({ ...KNOWN, status: { wnpConnected: connected, queueConnected: connected, pairing } });
    await p.wait(); // right after opening, a missing connection may only be reconnecting
    return p;
  };
  assert.deepEqual(cards(await open(true, "ok")), []);
  assert.deepEqual(cards(await open(false, "")), ["setupCard"]);
  const p = await open(false, "changed");
  assert.deepEqual(cards(p), ["pairCard"], "there is nothing to install");
  await p.byId("pairBtn").listeners.click();
  assert.equal(p.calls.sent.at(-1), "pairAgain");
});