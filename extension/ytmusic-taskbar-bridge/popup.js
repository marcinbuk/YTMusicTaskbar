(() => {
  "use strict";

  const REPO = "marcinbuk/YTMusicTaskbar";
  const RELEASES_URL = `https://github.com/${REPO}/releases/latest`;
  const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;
  const STORE_URL = "https://chromewebstore.google.com/detail/ytmusictaskbar-bridge/pahklfafaclenfchmekchpddimkffmak";
  const ISSUE_URL = `https://github.com/${REPO}/issues/new`;
  // The desktop bridge answers here with its version (only to extension pages)
  const BRIDGE_INFO_WS = "ws://127.0.0.1:26539/ext";
  const RELEASE_CACHE_KEY = "ytmLatestRelease";
  const RELEASE_CACHE_MS = 6 * 3600 * 1000;
  // Only an installer of this project is downloaded, whatever the answer or the copy in the storage says
  const SETUP_URL = new RegExp(`^https://github\\.com/${REPO}/releases/download/v\\d[\\w.-]*/YTMusicTaskbar-Setup-v[\\d.]+\\.exe$`, "i");
  // Right after opening, a missing connection may only be reconnecting
  const GRACE_MS = 1800;

  // Every site in the manifest's content_scripts, named as content.js names it (tests/extension_sites.test.mjs checks this)
  const SITES = [
    "YouTube",
    "YouTube Music",
    "Spotify",
    "SoundCloud",
    "Twitch",
    "Kick",
    "Netflix",
    "Apple Music",
    "Deezer",
    "Tidal",
    "Bandcamp",
    "Pandora",
    "Radio Addict",
    "VK",
    "Yandex Music",
  ];

  const STATE_KEY = { 0: "statePlaying", 1: "statePaused", 2: "stateStopped" };

  // Text in the browser's language; the HTML already holds the English text
  function t(key, subs) {
    try {
      return chrome.i18n.getMessage(key, subs) || "";
    } catch {
      return "";
    }
  }

  function localize() {
    for (const el of document.querySelectorAll("[data-i18n]")) {
      const m = t(el.dataset.i18n);
      if (m) el.textContent = m;
    }
    for (const el of document.querySelectorAll("[data-i18n-title]")) {
      const m = t(el.dataset.i18nTitle);
      if (m) el.title = m;
    }
    try {
      document.documentElement.lang = (chrome.i18n.getUILanguage() || "en").split("-")[0];
    } catch {}
  }

  localize();

  const $ = (id) => document.getElementById(id);
  const dotWnp = $("dotWnp");
  const txtWnp = $("txtWnp");
  const dotQueue = $("dotQueue");
  const txtQueue = $("txtQueue");
  const siteBadge = $("siteBadge");
  const npTitle = $("npTitle");
  const npArtist = $("npArtist");
  const npProgress = $("npProgress");
  const npProgressFill = $("npProgressFill");
  const siteList = $("siteList");
  const optSanitize = $("optSanitizeArtist");
  const optDesktop = $("optDesktopPlayers");
  const reconnectBtn = $("reconnectBtn");
  const versionLabel = $("versionLabel");
  const pairCard = $("pairCard");
  const pairBtn = $("pairBtn");
  const setupCard = $("setupCard");
  const setupTitle = $("setupTitle");
  const setupText = $("setupText");
  const setupActions = $("setupActions");
  const setupNote = $("setupNote");
  const setupMsg = $("setupMsg");
  const downloadBtn = $("downloadBtn");
  const verExt = $("verExt");
  const verExtState = $("verExtState");
  const verApp = $("verApp");
  const verAppState = $("verAppState");
  const verMsg = $("verMsg");
  const verActions = $("verActions");
  const updateExtBtn = $("updateExtBtn");
  const updateAppBtn = $("updateAppBtn");
  const updHint = $("updHint");

  // The popup is taller than Chrome shows at once: a hint at the top leads to the update buttons
  updHint.addEventListener("click", () => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const card = $("verCard");
    card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    card.focus({ preventScroll: true });
  });

  let extVersion = "";
  let fromStore = false; // the browser fetches updates from a store; a copy loaded from a folder has no update_url
  try {
    const manifest = chrome.runtime.getManifest();
    extVersion = manifest?.version || "";
    fromStore = Boolean(manifest?.update_url);
  } catch {}
  if (extVersion) {
    versionLabel.textContent = `v${extVersion}`;
    verExt.textContent = `v${extVersion}`;
  }

  const openedAt = Date.now();
  let currentSettings = null;
  let lastStatus = null;
  let appInfo = null; // { version } from the desktop bridge
  let appChecked = false;
  let latest = null; // newest GitHub release: { app, ext, setupUrl, setupName }
  let latestChecked = false;
  let storeUpdate = ""; // the newer version that the store already offers

  async function sendMsg(payload) {
    try {
      return (await chrome.runtime.sendMessage(payload)) || null;
    } catch {
      return null;
    }
  }

  function showMsg(el, text) {
    el.textContent = text || "";
    el.hidden = !text;
  }

  function cmpVer(a, b) {
    const pa = String(a || "").split(".").map((n) => parseInt(n, 10) || 0);
    const pb = String(b || "").split(".").map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  // --- Settings -------------------------------------------------------------

  async function saveUpdatedSettings(next) {
    currentSettings = next;
    renderSettings(next);
    await sendMsg({ event: "saveSettings", settings: next });
  }

  const siteBoxes = new Map();

  function renderSettings(settings) {
    if (!settings) return;
    const disabled = new Set(Array.isArray(settings.disabledSites) ? settings.disabledSites : []);
    if (siteBoxes.size === 0) {
      for (const site of SITES) {
        const label = document.createElement("label");
        label.className = "check";
        const box = document.createElement("input");
        box.type = "checkbox";
        box.addEventListener("change", () => {
          if (!currentSettings) return;
          const nextDisabled = new Set(currentSettings.disabledSites || []);
          if (box.checked) nextDisabled.delete(site);
          else nextDisabled.add(site);
          saveUpdatedSettings({ ...currentSettings, disabledSites: Array.from(nextDisabled) });
        });
        label.append(box, site);
        siteBoxes.set(site, box);
        siteList.appendChild(label);
      }
    }
    for (const [site, box] of siteBoxes) box.checked = !disabled.has(site);

    const san = Array.isArray(settings.enabledSanitizationId) ? settings.enabledSanitizationId : [];
    optSanitize.checked = san.includes("sanitizeArtist");
    optDesktop.checked = settings.useDesktopPlayers !== false;
  }

  optSanitize.addEventListener("change", () => {
    if (!currentSettings) return;
    const set = new Set(currentSettings.enabledSanitizationId || []);
    if (optSanitize.checked) set.add("sanitizeArtist");
    else set.delete("sanitizeArtist");
    saveUpdatedSettings({ ...currentSettings, enabledSanitizationId: Array.from(set) });
  });

  optDesktop.addEventListener("change", () => {
    if (!currentSettings) return;
    saveUpdatedSettings({ ...currentSettings, useDesktopPlayers: optDesktop.checked });
  });

  // --- Connection status and the download card -----------------------------

  function setConn(dot, txt, ok, early) {
    dot.classList.toggle("ok", ok);
    if (ok) txt.textContent = t("connected") || "Connected";
    else if (early) txt.textContent = t("checking") || "Checking…";
    else txt.textContent = t("unavailable") || "Not available";
  }

  function renderStatus(st) {
    if (!st) return;
    lastStatus = st;
    const early = Date.now() - openedAt < GRACE_MS;
    setConn(dotWnp, txtWnp, Boolean(st.wnpConnected), early);
    setConn(dotQueue, txtQueue, Boolean(st.queueConnected), early);

    // Something answers on the widget's port, but it is not the widget that this extension knows
    const stranger = st.pairing === "changed";
    pairCard.hidden = !stranger;

    // Neither connection works: the desktop app is missing or not running
    const down = !st.wnpConnected && !st.queueConnected && !stranger;
    setupCard.hidden = !(down && !early);
    if (!down) showMsg(setupMsg, "");
    // The app's bridge answers, so it is installed and only the widget (Rainmeter) is off: nothing to download
    const installed = Boolean(appInfo?.version);
    setupTitle.textContent = t(installed ? "setupOffTitle" : "setupTitle") || (installed ? "Taskbar widget is not running" : "Taskbar widget not found");
    setupText.textContent = t(installed ? "setupOffText" : "setupText") || setupText.textContent;
    setupActions.hidden = installed;
    setupNote.hidden = installed;

    const ap = st.activePlayer;
    if (ap && ap.title) {
      const stateTxt = t(STATE_KEY[ap.state]) || "";
      const pipTxt = st.pipActive ? " • PiP" : "";
      const badgeTxt = `${ap.name || st.activeSite || "Browser"}${stateTxt ? " • " + stateTxt : ""}${pipTxt}`;
      siteBadge.textContent = badgeTxt;
      siteBadge.title = badgeTxt;
      npTitle.textContent = ap.title;
      npTitle.title = ap.title;
      const artistTxt = ap.artist || ap.name || "";
      npArtist.textContent = artistTxt;
      npArtist.title = artistTxt;
      // Live streams have no length, so no line
      npProgress.hidden = !(ap.duration > 0);
      if (ap.duration > 0) {
        const pct = Math.min(1, Math.max(0, ap.position / ap.duration));
        npProgressFill.style.transform = `scaleX(${pct})`;
        npProgress.setAttribute("aria-valuenow", String(Math.round(pct * 100)));
      }
    } else {
      siteBadge.textContent = st.activeSite || "";
      siteBadge.title = st.activeSite || "";
      npProgress.hidden = true;
      npTitle.textContent = t("noMediaTitle") || "Nothing is playing";
      npTitle.title = "";
      npArtist.textContent = t("noMediaHint") || "Open YouTube, Spotify, Twitch, Kick or SoundCloud";
      npArtist.title = "";
    }

    if (!currentSettings && st.settings) {
      currentSettings = st.settings;
      renderSettings(currentSettings);
    }
  }

  async function connectAgain(btn, event) {
    const label = btn.textContent;
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    btn.textContent = t("connecting") || "Connecting…";
    await sendMsg({ event });
    setTimeout(async () => {
      btn.disabled = false;
      btn.removeAttribute("aria-busy");
      btn.textContent = label;
      renderStatus(await sendMsg({ event: "getBridgeStatus" }));
      refreshAppInfo();
    }, 600);
  }

  reconnectBtn.addEventListener("click", () => connectAgain(reconnectBtn, "reconnectAll"));
  pairBtn.addEventListener("click", () => connectAgain(pairBtn, "pairAgain"));

  // --- Latest release on GitHub, the desktop app's version -----------------

  const cleanVersion = (v) => (typeof v === "string" && /^\d[\w.-]{0,30}$/.test(v) ? v : "");

  function cleanRelease(r) {
    const setupUrl = SETUP_URL.test(r?.setupUrl) ? r.setupUrl : "";
    return {
      ts: Number(r?.ts) || 0,
      app: cleanVersion(r?.app),
      ext: cleanVersion(r?.ext),
      setupUrl,
      setupName: setupUrl.split("/").pop(),
    };
  }

  async function loadLatest(force) {
    if (!force) {
      try {
        const c = cleanRelease((await chrome.storage.local.get(RELEASE_CACHE_KEY))?.[RELEASE_CACHE_KEY]);
        const age = Date.now() - c.ts;
        if (c.app && age >= 0 && age < RELEASE_CACHE_MS) return c;
      } catch {}
    }
    try {
      const r = await fetch(RELEASE_API, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" });
      if (!r.ok) return null;
      const j = await r.json();
      const assets = Array.isArray(j.assets) ? j.assets : [];
      const setup = assets.find((a) => /^YTMusicTaskbar-Setup-v[\d.]+\.exe$/i.test(a.name || ""));
      const extZip = assets.find((a) => /^YTMusicTaskbar-Bridge-v[\d.]+\.zip$/i.test(a.name || ""));
      const out = cleanRelease({
        ts: Date.now(),
        app: String(j.tag_name || "").replace(/^v/i, ""),
        ext: extZip?.name.match(/-v([\d.]+)\.zip$/i)?.[1],
        setupUrl: setup?.browser_download_url,
      });
      if (!out.app) return null;
      try {
        await chrome.storage.local.set({ [RELEASE_CACHE_KEY]: out });
      } catch {}
      return out;
    } catch {
      return null;
    }
  }

  function loadAppInfo() {
    return new Promise((resolve) => {
      let ws = null;
      let done = false;
      let timer = 0;
      const finish = (v) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try {
          ws?.close();
        } catch {}
        resolve(v);
      };
      try {
        ws = new WebSocket(BRIDGE_INFO_WS);
      } catch {
        finish(null);
        return;
      }
      timer = setTimeout(() => finish(null), 1500);
      ws.onmessage = (ev) => {
        try {
          const version = cleanVersion(JSON.parse(String(ev.data || ""))?.version);
          finish(version ? { version } : null);
        } catch {
          finish(null);
        }
      };
      ws.onerror = () => finish(null);
      ws.onclose = () => finish(null);
    });
  }

  function setVerState(el, isNew, text) {
    el.classList.toggle("new", isNew);
    el.textContent = text || "";
  }

  function renderVersions() {
    if (latest?.ext && extVersion) {
      // A new version is on GitHub days before the store has it, and until then there is nothing to update to
      const offered = fromStore ? storeUpdate : latest.ext;
      const newer = cmpVer(offered, extVersion) > 0;
      setVerState(verExtState, newer, newer ? t("updateAvailable", [offered]) : t("upToDate"));
      updateExtBtn.hidden = !newer;
    } else {
      setVerState(verExtState, false, latestChecked && !latest ? t("cantCheck") : "");
      updateExtBtn.hidden = true;
    }

    if (appInfo?.version) {
      verApp.textContent = `v${appInfo.version}`;
      if (latest?.app) {
        const newer = cmpVer(latest.app, appInfo.version) > 0;
        setVerState(verAppState, newer, newer ? t("updateAvailable", [latest.app]) : t("upToDate"));
        updateAppBtn.hidden = !newer;
      } else {
        setVerState(verAppState, false, latestChecked ? t("cantCheck") : "");
        updateAppBtn.hidden = true;
      }
    } else {
      verApp.textContent = "–";
      setVerState(verAppState, false, appChecked ? t("notRunning") : "");
      updateAppBtn.hidden = true;
    }
    verActions.hidden = updateExtBtn.hidden && updateAppBtn.hidden;
    updHint.hidden = verActions.hidden;
  }

  async function refreshAppInfo() {
    appInfo = await loadAppInfo();
    appChecked = true;
    renderVersions();
    if (lastStatus) renderStatus(lastStatus);
  }

  // One click: the newest installer goes to the browser's downloads
  async function downloadInstaller(btn, msgEl) {
    const label = btn.textContent;
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    btn.textContent = t("downloading") || "Starting download…";
    try {
      let rel = latest?.setupUrl ? latest : await loadLatest(false);
      if (!rel?.setupUrl) rel = await loadLatest(true);
      if (rel) latest = rel;
      if (rel?.setupUrl) {
        // A tab that only downloads a file closes by itself
        await chrome.tabs.create({ url: rel.setupUrl, active: false });
        showMsg(msgEl, t("downloadStarted", [rel.setupName]));
      } else {
        await chrome.tabs.create({ url: RELEASES_URL });
        showMsg(msgEl, t("downloadPage"));
      }
    } catch {
      try {
        await chrome.tabs.create({ url: RELEASES_URL });
      } catch {}
    } finally {
      btn.disabled = false;
      btn.removeAttribute("aria-busy");
      btn.textContent = label;
    }
  }

  downloadBtn.addEventListener("click", () => downloadInstaller(downloadBtn, setupMsg));
  updateAppBtn.addEventListener("click", () => downloadInstaller(updateAppBtn, verMsg));

  updateExtBtn.addEventListener("click", async () => {
    updateExtBtn.disabled = true;
    updateExtBtn.setAttribute("aria-busy", "true");
    updateExtBtn.textContent = t("updating") || "Updating…";
    let status = storeUpdate ? "update_available" : "";
    if (!status) {
      try {
        const r = await chrome.runtime.requestUpdateCheck();
        status = r?.status || "";
      } catch {}
    }
    if (status === "update_available") {
      // Chrome downloads the update; restart the extension to switch to it
      try {
        chrome.runtime.onUpdateAvailable.addListener(() => chrome.runtime.reload());
      } catch {}
      setTimeout(() => chrome.runtime.reload(), 8000);
      return;
    }
    try {
      await chrome.tabs.create({ url: STORE_URL });
    } catch {}
    showMsg(verMsg, t("updateStore"));
    updateExtBtn.disabled = false;
    updateExtBtn.removeAttribute("aria-busy");
    updateExtBtn.textContent = t("updateExt") || "Update extension";
  });

  // --- Feedback: GitHub issue forms with versions filled in ----------------

  function browserLine() {
    const ua = navigator.userAgent || "";
    const edge = ua.match(/Edg\/([\d.]+)/);
    if (edge) return `Edge ${edge[1]}`;
    const chrome = ua.match(/Chrome\/([\d.]+)/);
    return chrome ? `Chrome ${chrome[1]}` : "unknown";
  }

  function osLine() {
    const ua = navigator.userAgent || "";
    if (/Windows NT 10/.test(ua)) return "Windows 10/11";
    if (/Windows/.test(ua)) return "Windows";
    return navigator.userAgentData?.platform || "other";
  }

  function versionsLine() {
    const app = appInfo?.version ? `v${appInfo.version}` : "not detected";
    return `Widget ${app} · Extension v${extVersion}`;
  }

  function diagText() {
    const st = lastStatus || {};
    let lang = "";
    try {
      lang = chrome.i18n.getUILanguage();
    } catch {}
    return [
      `Extension: v${extVersion}`,
      `Widget: ${appInfo?.version ? "v" + appInfo.version : "not detected"}`,
      `Browser: ${browserLine()}`,
      `OS: ${osLine()}`,
      `Widget link (:8974): ${st.wnpConnected ? "connected" : "not connected"}`,
      `Queue link (:8975): ${st.queueConnected ? "connected" : st.pairing === "changed" ? "not the paired widget" : "not connected"}`,
      `Active site: ${st.activeSite || "none"}`,
      `UI language: ${lang || "?"}`,
    ].join("\n");
  }

  function openIssue(kind) {
    const q = [];
    const add = (k, v) => q.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
    if (kind === "bug") {
      add("template", "bug_report.yml");
      add("title", "[Extension] ");
      add("version", versionsLine());
      add("logs", diagText());
    } else if (kind === "idea") {
      add("template", "feature_request.yml");
      add("title", "[Idea] ");
      add("context", `Sent from the browser extension.\n${versionsLine()}`);
    } else {
      add("template", "question.yml");
      add("title", "[Help] ");
      add("version", versionsLine());
      add("env", diagText());
    }
    try {
      chrome.tabs.create({ url: `${ISSUE_URL}?${q.join("&")}` });
    } catch {}
  }

  $("fbBug").addEventListener("click", () => openIssue("bug"));
  $("fbIdea").addEventListener("click", () => openIssue("idea"));
  $("fbHelp").addEventListener("click", () => openIssue("help"));

  // --- Start ----------------------------------------------------------------

  async function refresh() {
    renderStatus(await sendMsg({ event: "getBridgeStatus" }));
  }

  // Ask for fresh connections first, so the status is current and not a waiting retry
  (async () => {
    await sendMsg({ event: "reconnectAll" });
    await refresh();
  })();
  setInterval(refresh, 1000);
  setTimeout(refresh, GRACE_MS + 50);

  refreshAppInfo();
  setInterval(() => {
    if (!appInfo) refreshAppInfo();
  }, 4000);

  (async () => {
    latest = await loadLatest(false);
    latestChecked = true;
    renderVersions();
    if (!fromStore || cmpVer(latest?.ext, extVersion) <= 0) return;
    try {
      const r = await chrome.runtime.requestUpdateCheck();
      if (r?.status === "update_available") storeUpdate = r.version || latest.ext;
    } catch {}
    renderVersions();
  })();
})();
