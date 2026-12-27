// The extension's scripts, run whole against a made-up browser, for the extension_*.test.mjs files.
// No site and no widget is contacted.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { hmac } from "./bridge_harness.mjs";

const EXT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "extension", "ytmusic-taskbar-bridge");
export const readExt = (f) => fs.readFileSync(path.join(EXT, f), "utf8");
export const settle = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); };
const loose = (timer) => { timer.unref?.(); return timer; }; // a script that waits does not keep the test running
const timers = {
  setTimeout: (...a) => loose(setTimeout(...a)), clearTimeout: (id) => clearTimeout(id),
  setInterval: (...a) => loose(setInterval(...a)), clearInterval: (id) => clearInterval(id),
};

// Waits in real time: the tests stop the clock of the scripts
export async function until(what, check) {
  for (const end = performance.now() + 5000; performance.now() < end; await new Promise(setImmediate)) {
    const value = check();
    if (value) return value;
  }
  assert.fail(`waited in vain for ${what}`);
}

export const SECRET = "5e".repeat(32);

// What the widget says first on a connection to port 8975 (plugins/src/YTMQueue.c)
export function hello(url, secret = SECRET) {
  const q = new URL(url).searchParams;
  const key = hmac(secret, `ext\n${q.get("id")}`);
  return `HELLO ${hmac(key, `hello\n${q.get("n")}`)}${q.get("new") ? ` ${key}` : ""}`;
}

function fakeSockets() {
  return class FakeSocket {
    static CONNECTING = 0; static OPEN = 1; static CLOSED = 3;
    static all = [];
    readyState = 0; sent = []; pictures = [];
    constructor(url) { this.url = url; FakeSocket.all.push(this); }
    send(data) { if (typeof data === "string") this.sent.push(data); else this.pictures.push(new Uint8Array(data)); }
    close() { if (this.readyState !== 3) { this.readyState = 3; this.onclose?.(); } }
    open() { this.readyState = 1; this.onopen?.(); }
    say(data) { this.onmessage?.({ data }); }
    take(re) { const hit = this.sent.filter((s) => re.test(s)); this.sent.length = 0; return hit; }
  };
}

// The background script. `storage` is what an earlier run has saved; with meet: false the widget has not answered yet.
export async function startWorker(t, { storage = {}, brokenStorage = false, meet = true, realTime = false, fetch, WebSocket = fakeSockets() } = {}) {
  if (!realTime) t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1_800_000_000_000 });
  const store = { ...storage };
  const calls = { badge: "", access: "", tabs: [], windows: [], fetched: [], canvases: [] };
  const listeners = {};
  const on = (name) => ({ addListener: (f) => { listeners[name] = f; } });
  const chrome = {
    runtime: { id: "test", getURL: (f) => `chrome-extension://test/${f}`, onConnect: on("connect"), onMessage: on("message"), onInstalled: on("installed"), onStartup: on("startup") },
    action: { setBadgeText: async ({ text }) => { calls.badge = text; } },
    storage: {
      local: {
        get: async (q) => {
          if (w.brokenStorage) throw new Error("cannot read");
          if (q === null) return { ...store };
          const keys = typeof q === "string" ? { [q]: undefined } : q;
          return Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, k in store ? structuredClone(store[k]) : v]).filter(([, v]) => v !== undefined));
        },
        set: async (v) => { Object.assign(store, JSON.parse(JSON.stringify(v))); },
        remove: async (key) => { delete store[key]; },
        setAccessLevel: async ({ accessLevel }) => { calls.access = accessLevel; },
      },
      session: { get: async () => ({}), set: async () => {} },
    },
    tabs: { query: async () => [{ id: 900 }], update: async (id, change) => { calls.tabs.push([id, { ...change }]); } },
    windows: { get: async () => ({ state: "normal" }), update: async (id, change) => { calls.windows.push([id, { ...change }]); } },
  };
  // Pictures: only their size and what is asked of the canvas matter
  const pictures = {
    Blob,
    createImageBitmap: async (blob) => ({ size: blob.size, width: 640, height: 320, closed: false, close() { this.closed = true; } }),
    OffscreenCanvas: class {
      constructor(width, height) { this.width = width; this.height = height; calls.canvases.push(this); }
      getContext() { return { drawImage: (...a) => { this.drawn = a.slice(1); } }; }
      convertToBlob({ type }) { this.type = type; return Promise.resolve(new Blob([new Uint8Array(200).fill(7)])); }
    },
  };
  const net = async (url, options) => {
    calls.fetched.push({ url, ...options });
    if (!fetch) throw new Error("no network in tests");
    return fetch(url, options);
  };
  const w = {
    store, brokenStorage, calls, listeners, WebSocket, widget: null, plugin: null,
    tick: (ms) => t.mock.timers.tick(ms),
    // The connection that the extension opens next on this port, after those that are known already
    next: (port, known = null) => until(`a connection to port ${port}`, () => {
      const last = WebSocket.all?.findLast((s) => new URL(s.url).port === String(port));
      return last !== known && last;
    }),
    // The widget answers as it should
    greet: async (known = w.plugin) => {
      const ws = await w.next(8975, known);
      ws.open();
      ws.say(hello(ws.url));
      await until("the state that the extension sends first", () => ws.sent.includes("PIPSTATE 0"));
      return ws;
    },
    // The same, and its WebNowPlaying half is connected as well
    meet: async () => {
      w.plugin = await w.greet();
      w.plugin.say("GET");
      await until("the question about port 8974", () => w.plugin.sent.includes("WNPCHECK"));
      w.plugin.say("WNPCHECK 1");
      w.widget = await w.next(8974, w.widget);
      w.widget.open();
      w.widget.say("ADAPTER_VERSION 2.0.0;WNPLIB_REVISION 3");
      await settle();
      w.widget.sent.length = 0;
      w.plugin.sent.length = 0;
    },
    // A tab as the worker sees it: one port after the other, always with the same name until the page is loaded again
    openTab(name, url, tabId, frameId = 0) {
      const tab = {
        got: [], port: null,
        connect(as = name) {
          const port = {
            name: as, sender: { url, frameId, tab: { id: tabId, windowId: 1 } }, closed: false,
            onMessage: { addListener: (f) => { port.hear = f; } },
            onDisconnect: { addListener: (f) => { port.lost = f; } },
            postMessage(m) { if (port.closed) throw new Error("disconnected port"); tab.got.push(m); },
            disconnect() { port.closed = true; },
          };
          tab.port = port;
          listeners.connect(port);
        },
        say(m) { tab.port.hear?.(m, tab.port); },
        close() { tab.port.closed = true; tab.port.lost?.(); },
        asked: (event) => tab.got.filter((m) => m.event === event),
      };
      tab.connect();
      return tab;
    },
    message: (msg, sender) => new Promise((resolve) => { listeners.message(msg, sender, resolve); }),
    popup: (msg) => w.message(msg, { id: "test", url: "chrome-extension://test/popup.html" }),
    turnOff: async (...sites) => { await w.popup({ event: "saveSettings", settings: { disabledSites: sites } }); await settle(); },
  };
  vm.runInNewContext(readExt("sw.js"), { chrome, WebSocket, URL, Date, fetch: net, crypto, TextEncoder, AbortSignal, console, ...pictures, ...timers });
  await settle();
  if (meet) await w.meet();
  return w;
}

export const YT = "https://www.youtube.com/watch?v=1";
export const player = (name, title, state = 0, more = {}) => ({
  event: "player",
  player: { name, title, artist: "Artist", state, volume: 100, position: 1, duration: 200, createdAt: Date.now(), updatedAt: Date.now(), activeAt: Date.now(), ...more },
});
export const list = (site, ...titles) => ({ event: "ytmQueue", site, items: titles.map((title, idx) => ({ idx, sel: idx === 0, dur: "3:00", title, artist: "A", cover: "" })) });

// The content script in a page: `answer(action, args)` stands for the page script
export async function startPage(t, answer, url = YT, { disabledSites = [], framed = false, marker = null } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1_800_000_000_000 });
  const location = new URL(url);
  const heard = [];
  const ports = [];
  const posted = [];
  const window = {
    location,
    addEventListener: (_, f) => heard.push(f),
    removeEventListener: (_, f) => { const i = heard.indexOf(f); if (i >= 0) heard.splice(i, 1); },
    postMessage(data, target) {
      posted.push({ data, target });
      for (const f of [...heard]) f({ source: window, data });
      const reply = data.type === "wnp-queue-req" ? answer(data.action, data.idx) : data.type === "wnp-message" ? answer(data.func, data.args) : undefined;
      const type = data.type === "wnp-queue-req" ? "wnp-queue-res" : "wnp-response";
      if (reply !== undefined) queueMicrotask(() => { for (const f of [...heard]) f({ source: window, data: { type, messageId: data.messageId, returnValue: reply } }); });
    },
  };
  window.top = framed ? {} : window;
  const scripts = [];
  const element = { appendChild: (e) => { scripts.push(e.src); }, remove() {} };
  const document = { location, querySelector: (q) => (q === marker ? {} : null), createElement: () => ({}), documentElement: element };
  const chrome = {
    runtime: {
      id: "test", getURL: (f) => f,
      sendMessage: async (m) => (m.event === "getPortId" ? 11 : m.event === "getSettings" ? { disabledSites, enabledSanitizationId: [] } : null),
      connect({ name }) {
        const port = {
          name, sent: [], closed: false,
          onMessage: { addListener: (f) => { port.hear = f; } },
          onDisconnect: { addListener: (f) => { port.lost = f; } },
          postMessage(m) { if (port.closed) throw new Error("disconnected port"); port.sent.push(m); },
        };
        ports.push(port);
        return port;
      },
    },
  };
  vm.runInNewContext(readExt("content.js"), { chrome, window, document, location, Date, console, matchMedia: () => ({ matches: false, addEventListener() {} }), ...timers });
  await settle();
  const ask = async (m, port = ports.at(-1)) => { port.hear(m, port); await settle(); };
  return {
    ports, posted, scripts, ask,
    // A message in the page: from the page itself, or from another window
    hear: (data, source = window) => { for (const f of [...heard]) f({ source, data }); },
    sent: (event) => ports.flatMap((p) => p.sent).filter((m) => m.event === event),
  };
}
