(() => {
  "use strict";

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
  ];

  const StateLabel = { 0: "Playing", 1: "Paused", 2: "Stopped" };

  const dotWnp = document.getElementById("dotWnp");
  const txtWnp = document.getElementById("txtWnp");
  const dotQueue = document.getElementById("dotQueue");
  const txtQueue = document.getElementById("txtQueue");
  const siteBadge = document.getElementById("siteBadge");
  const npTitle = document.getElementById("npTitle");
  const npArtist = document.getElementById("npArtist");
  const siteChips = document.getElementById("siteChips");
  const optSanitize = document.getElementById("optSanitizeArtist");
  const optDesktop = document.getElementById("optDesktopPlayers");
  const reconnectBtn = document.getElementById("reconnectBtn");
  const versionLabel = document.getElementById("versionLabel");

  try {
    const manifest = chrome.runtime.getManifest();
    if (manifest?.version) versionLabel.textContent = `v${manifest.version}`;
  } catch {}

  let currentSettings = null;

  function sendMsg(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(payload, (res) => {
          void chrome.runtime.lastError;
          resolve(res || null);
        });
      } catch {
        resolve(null);
      }
    });
  }

  async function saveUpdatedSettings(next) {
    currentSettings = next;
    await sendMsg({ event: "saveSettings", settings: next });
    renderSettings(next);
  }

  function renderSettings(settings) {
    if (!settings) return;
    const disabled = new Set(Array.isArray(settings.disabledSites) ? settings.disabledSites : []);
    siteChips.innerHTML = "";
    for (const site of SITES) {
      const btn = document.createElement("button");
      btn.type = "button";
      const enabled = !disabled.has(site);
      btn.className = "chip" + (enabled ? " on" : "");
      btn.textContent = site;
      btn.title = enabled ? `Disable ${site}` : `Enable ${site}`;
      btn.addEventListener("click", () => {
        const nextDisabled = new Set(currentSettings.disabledSites || []);
        if (nextDisabled.has(site)) nextDisabled.delete(site);
        else nextDisabled.add(site);
        saveUpdatedSettings({ ...currentSettings, disabledSites: Array.from(nextDisabled) });
      });
      siteChips.appendChild(btn);
    }

    const san = Array.isArray(settings.enabledSanitizationId) ? settings.enabledSanitizationId : [];
    optSanitize.checked = san.includes("sanitizeArtist");
    optDesktop.checked = settings.useDesktopPlayers !== false;
  }

  function renderStatus(st) {
    if (!st) return;

    dotWnp.classList.toggle("ok", !!st.wnpConnected);
    txtWnp.classList.toggle("ok", !!st.wnpConnected);
    txtWnp.textContent = st.wnpConnected ? "Connected" : "Waiting";

    dotQueue.classList.toggle("ok", !!st.queueConnected);
    txtQueue.classList.toggle("ok", !!st.queueConnected);
    txtQueue.textContent = st.queueConnected ? "Connected" : "Waiting";

    const ap = st.activePlayer;
    if (ap && ap.title) {
      const stateTxt = StateLabel[ap.state] || "";
      const pipTxt = st.pipActive ? " · PiP" : "";
      siteBadge.textContent = `${ap.name || st.activeSite || "Browser"}${stateTxt ? " · " + stateTxt : ""}${pipTxt}`;
      siteBadge.classList.toggle("live", ap.state === 0);
      npTitle.textContent = ap.title;
      npArtist.textContent = ap.artist || ap.name || "";
    } else {
      siteBadge.textContent = st.activeSite || "Idle";
      siteBadge.classList.remove("live");
      npTitle.textContent = "No active media tab";
      npArtist.textContent = "Open YouTube, Spotify, Twitch, Kick or SoundCloud";
    }

    if (!currentSettings && st.settings) {
      currentSettings = st.settings;
      renderSettings(currentSettings);
    }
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

  reconnectBtn.addEventListener("click", async () => {
    reconnectBtn.disabled = true;
    reconnectBtn.textContent = "Connecting…";
    await sendMsg({ event: "reconnectAll" });
    setTimeout(async () => {
      reconnectBtn.disabled = false;
      reconnectBtn.textContent = "Reconnect";
      renderStatus(await sendMsg({ event: "getBridgeStatus" }));
    }, 600);
  });

  async function refresh() {
    const st = await sendMsg({ event: "getBridgeStatus" });
    renderStatus(st);
  }

  refresh();
  setInterval(refresh, 1500);
})();
