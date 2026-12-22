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
function openPopup({ version, updateUrl, onGitHub, storeAnswer }) {
  const elements = new Map();
  const element = () => ({
    textContent: "", hidden: true, title: "", style: {}, dataset: {}, listeners: {},
    classList: { toggle() {} }, setAttribute() {}, removeAttribute() {}, append() {}, appendChild() {}, scrollIntoView() {}, focus() {},
    addEventListener(name, fn) { this.listeners[name] = fn; },
  });
  const byId = (id) => { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); };
  const calls = { updateChecks: 0, tabs: [], reloads: 0 };
  const context = vm.createContext({
    document: { getElementById: byId, createElement: element, querySelectorAll: () => [], documentElement: {} },
    window: {}, navigator: { userAgent: "" }, console, setInterval() {},
    setTimeout: (fn, ms) => { if (ms === 8000) fn(); return 0; }, clearTimeout() {},
    WebSocket: class { close() {} },
    fetch: async () => ({ ok: true, json: async () => ({ tag_name: "v9.9.9", assets: [{ name: `YTMusicTaskbar-Bridge-v${onGitHub}.zip` }] }) }),
    chrome: {
      i18n: { getMessage: (key, subs) => `${key}${subs ? ` ${subs.join(" ")}` : ""}`, getUILanguage: () => "en" },
      runtime: {
        getManifest: () => ({ version, ...(updateUrl ? { update_url: updateUrl } : {}) }),
        sendMessage: async () => null,
        requestUpdateCheck: async () => { calls.updateChecks++; return storeAnswer; },
        onUpdateAvailable: { addListener() {} },
        reload() { calls.reloads++; },
      },
      storage: { local: { get: async () => ({}), set: async () => {} } },
      tabs: { create: async (tab) => { calls.tabs.push(tab.url); } },
    },
  });
  vm.runInContext(fs.readFileSync(POPUP, "utf8"), context);
  const settled = new Promise((r) => setTimeout(r, 30));
  return settled.then(() => ({ text: byId("verExtState").textContent, hint: !byId("updHint").hidden, button: byId("updateExtBtn"), calls }));
}

const STORE = "https://clients2.google.com/service/update2/crx";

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