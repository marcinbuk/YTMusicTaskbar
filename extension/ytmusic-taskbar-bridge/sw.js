/**
 * YTMusicTaskbar Bridge — Manifest V3 Service Worker
 *
 * Bridges browser media tabs to the local YTMusicTaskbar Windows widget:
 *  - ws://127.0.0.1:8974 : WebNowPlaying-compatible Rainmeter adapter protocol (rev 3)
 *  - ws://127.0.0.1:8975 : YTMusicTaskbar queue, playlists, liked tracks, live streams & PiP bridge
 *
 * Playback data stays on localhost (127.0.0.1). The popup asks the public GitHub API for the
 * newest release version only. No telemetry or analytics.
 * Based in part on WebNowPlaying by keifufu (MIT License).
 */
(() => {
  "use strict";

  const EventResult = { SUCCEEDED: 1, FAILED: 2 };
  const StateMode = { PLAYING: 0, PAUSED: 1, STOPPED: 2 };
  const RatingSystem = { NONE: 0, LIKE: 1, LIKE_DISLIKE: 2, SCALE: 3 };
  const RepeatMode = { NONE: 1, ALL: 2, ONE: 4 };
  const Rev3Msg = {
    PLAYER_ADDED: 0,
    PLAYER_UPDATED: 1,
    PLAYER_REMOVED: 2,
    EVENT_RESULT: 3,
    USE_DESKTOP_PLAYERS: 4,
  };

  const DEFAULT_SETTINGS = {
    useGeneric: false,
    useGenericList: false,
    isListBlocked: false,
    genericList: [],
    customAdapters: [],
    enabledBuiltInAdapters: ["Rainmeter Adapter"],
    disabledSites: [],
    useTelemetry: false,
    useDesktopPlayers: true,
    enabledSanitizationId: ["sanitizeArtist"],
    rejectedPermissions: false,
    YouTubeSkipChapters: false,
  };

  const BUILTIN_ADAPTERS = [
    { name: "Rainmeter Adapter", displayName: "YTMusicTaskbar (Rainmeter)", port: 8974 },
  ];

  const EMPTY_PLAYER = {
    id: 0,
    name: "",
    title: "",
    artist: "",
    album: "",
    cover: "",
    state: StateMode.STOPPED,
    duration: 0,
    position: 0,
    volume: 100,
    rating: 0,
    repeat: RepeatMode.NONE,
    shuffle: false,
    ratingSystem: RatingSystem.NONE,
    availableRepeat: RepeatMode.NONE,
    canSetState: false,
    canSkipPrevious: false,
    canSkipNext: false,
    canSetPosition: false,
    canSetVolume: false,
    canSetRating: false,
    canSetRepeat: false,
    canSetShuffle: false,
    createdAt: 0,
    updatedAt: 0,
    activeAt: 0,
  };

  function pad2(n) {
    return n.toString().padStart(2, "0");
  }

  function formatDuration(sec) {
    if (isNaN(sec)) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m < 60 ? `${m}:${pad2(s)}` : `${Math.floor(m / 60)}:${pad2(m % 60)}:${pad2(s)}`;
  }

  async function loadSettings() {
    try {
      const res = await chrome.storage.local.get({ ...DEFAULT_SETTINGS });
      return { ...DEFAULT_SETTINGS, ...(res || {}) };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  async function saveSettingsToStorage(next) {
    try {
      await chrome.storage.local.set({ ...DEFAULT_SETTINGS, ...next });
    } catch {}
  }

  const SESSION_STATE_KEY = "ytmBridgeSession";
  let sessionPipResolved = false;

  function persistSessionState() {
    try {
      chrome.storage.session
        ?.set({ [SESSION_STATE_KEY]: { qCurSite, qPipActive } })
        ?.catch?.(() => {});
    } catch {}
  }

  async function restoreSessionState() {
    try {
      const res = await chrome.storage.session?.get(SESSION_STATE_KEY);
      const saved = res?.[SESSION_STATE_KEY];
      if (!saved || typeof saved !== "object") return;
      if (!qCurSite && typeof saved.qCurSite === "string" && saved.qCurSite) {
        qCurSite = saved.qCurSite;
        if (qw && qw.readyState === WebSocket.OPEN) {
          try { qw.send("SITE " + qCurSite); } catch {}
        }
      }
      if (!sessionPipResolved && typeof saved.qPipActive === "boolean" && saved.qPipActive) {
        qPipActive = true;
        if (qw && qw.readyState === WebSocket.OPEN) {
          try { qw.send("PIPSTATE 1"); } catch {}
        }
      }
    } catch {}
  }

  function serializeRev3Player(p) {
    return (
      [
        p.id, p.name, p.title, p.artist, p.album, p.cover, p.state, p.position, p.duration,
        p.volume, p.rating, p.repeat, p.shuffle, p.ratingSystem, p.availableRepeat,
        p.canSetState, p.canSkipPrevious, p.canSkipNext, p.canSetPosition, p.canSetVolume,
        p.canSetRating, p.canSetRepeat, p.canSetShuffle, p.createdAt, p.updatedAt, p.activeAt,
      ]
        .map((val) => {
          if (typeof val === "string") {
            return val.length === 0 ? String.fromCharCode(1) : val.replaceAll("|", "\\|");
          }
          if (typeof val === "boolean") return val ? 1 : 0;
          return val;
        })
        .join("|") + "|"
    );
  }

  async function convertBlobToJpeg(blob) {
    const bmp = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(bmp, 0, 0);
    bmp.close();
    return await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 });
  }

  function ytCoverCandidates(url) {
    const out = [url];
    const seen = new Set([url]);
    const add = (u) => {
      if (u && !seen.has(u)) {
        seen.add(u);
        out.push(u);
      }
    };
    if (url.includes("?")) add(url.split("?")[0]);
    const m = url.match(/https?:\/\/i\d*\.ytimg\.com\/vi(?:_webp)?\/([^/?#]+)\//);
    if (m) {
      const vid = m[1];
      add(`https://i.ytimg.com/vi/${vid}/maxresdefault.jpg`);
      add(`https://i.ytimg.com/vi/${vid}/maxresdefault_live.jpg`);
      add(`https://i.ytimg.com/vi/${vid}/sddefault.jpg`);
      add(`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
      add(`https://i.ytimg.com/vi/${vid}/hqdefault_live.jpg`);
    }
    return out;
  }

  async function sendCoverArt(adapterConn, playerId, coverUrl, isRetry) {
    if (!coverUrl) return false;
    if (isRetry) {
      const prev = adapterConn.coverTry.get(playerId);
      if (prev && prev.u === coverUrl && Date.now() - prev.ts < 3000) return false;
    }
    adapterConn.coverTry.set(playerId, { u: coverUrl, ts: Date.now() });

    for (const url of ytCoverCandidates(coverUrl)) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const ct = (res.headers.get("content-type") || "").toLowerCase();
        const blob = await res.blob();
        if (blob.size < 1200 && url.includes("ytimg.com") && url.includes("maxresdefault")) continue;
        const buf =
          ct.includes("image/jpeg") || ct.includes("image/jpg") || ct.includes("image/png")
            ? await blob.arrayBuffer()
            : await (await convertBlobToJpeg(blob)).arrayBuffer();
        if (buf.byteLength < 64) continue;
        if (players.get(String(playerId))?.cover && players.get(String(playerId)).cover !== coverUrl) {
          return false;
        }
        const packet = new ArrayBuffer(4 + buf.byteLength);
        new DataView(packet).setUint32(0, playerId, true);
        new Uint8Array(packet, 4).set(new Uint8Array(buf));
        adapterConn.send(packet);
        adapterConn.coverOk.set(playerId, coverUrl);
        return true;
      } catch {}
    }
    return false;
  }

  class LocalAdapterSocket {
    ws = null;
    adapter;
    cache = new Map();
    coverOk = new Map();
    coverTry = new Map();
    reconnectAttempts = 0;
    reconnectTimer = null;
    version = "0.0.0";
    communicationRevision = null;
    versionTimeout = null;
    isClosed = false;
    executeEvent;

    constructor(adapter, executeEvent) {
      this.adapter = adapter;
      this.executeEvent = executeEvent;
      this.init();
    }

    init() {
      if (this.isClosed) return;
      try {
        this.ws = new WebSocket(`ws://127.0.0.1:${this.adapter.port}`);
        this.ws.onopen = this.onOpen.bind(this);
        this.ws.onclose = this.onClose.bind(this);
        this.ws.onerror = this.onError.bind(this);
        this.ws.onmessage = this.onMessage.bind(this);
      } catch {
        this.retry();
      }
    }

    get isConnected() {
      return this.ws?.readyState === WebSocket.OPEN;
    }

    get isConnecting() {
      return !this.isClosed && this.ws?.readyState !== WebSocket.OPEN;
    }

    close() {
      this.isClosed = true;
      this.cleanup();
    }

    cleanup() {
      this.cache = new Map();
      this.coverOk = new Map();
      this.coverTry = new Map();
      this.communicationRevision = null;
      this.version = "0.0.0";
      if (this.versionTimeout) {
        clearTimeout(this.versionTimeout);
        this.versionTimeout = null;
      }
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (this.ws) {
        this.ws.onclose = null;
        this.ws.onerror = null;
        try { this.ws.close(); } catch {}
        this.ws = null;
      }
    }

    retry() {
      if (this.isClosed || this.reconnectTimer) return;
      this.cleanup();
      this.reconnectAttempts++;
      const delay = Math.min(30000, 500 * 2 ** Math.min(this.reconnectAttempts - 1, 6));
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.init();
      }, delay);
    }

    reconnectNow() {
      if (this.isClosed || this.isConnected || this.ws?.readyState === WebSocket.CONNECTING) return;
      this.cleanup();
      this.reconnectAttempts = 0;
      this.init();
    }

    send(data) {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try { this.ws.send(data); } catch {}
      }
    }

    onOpen() {
      this.reconnectAttempts = 0;
      this.versionTimeout = setTimeout(() => {
        if (this.communicationRevision === null) {
          this.communicationRevision = "legacy";
          this.version = "0.5.0";
        }
      }, 1000);
    }

    onClose() {
      this.retry();
    }

    onError() {
      this.retry();
    }

    async onMessage(ev) {
      const data = String(ev.data || "");
      if (this.communicationRevision) {
        this.executeEvent(this.adapter.port, this.communicationRevision, data);
        return;
      }
      if (data.startsWith("Version:")) {
        this.communicationRevision = "legacy";
        this.version = "0.5.0";
      } else if (data.startsWith("ADAPTER_VERSION ")) {
        const parts = data.split(";");
        this.version = (data.split(" ")[1] || "0.0.0").split(";")[0];
        this.communicationRevision = parts[1]?.trim().split(" ")[1] || "3";
        await this.sendSettings();
        this.sendUpdate(players.get(activePortId ?? "") ?? EMPTY_PLAYER, players, null, {});
      } else {
        this.communicationRevision = "legacy";
        this.version = "0.5.0";
      }
    }

    async sendSettings(cfg) {
      const s = cfg || (await loadSettings());
      switch (this.communicationRevision) {
        case "2":
          this.send(`USE_NATIVE_APIS ${s.useDesktopPlayers}`);
          break;
        case "3":
          this.send(`${Rev3Msg.USE_DESKTOP_PLAYERS} ${s.useDesktopPlayers ? 1 : 0}`);
          break;
      }
    }

    sendUpdate(activePlayer, allPlayers, prevPlayer, delta) {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      switch (this.communicationRevision) {
        case "legacy": {
          const skip = new Set([
            "id", "availableRepeat", "canSetState", "canSkipPrevious", "canSkipNext",
            "canSetPosition", "canSetVolume", "canSetRating", "canSetRepeat", "canSetShuffle",
            "ratingSystem", "createdAt", "updatedAt", "activeAt",
          ]);
          for (const key in activePlayer) {
            if (skip.has(key)) continue;
            let k = key;
            let val = activePlayer[key];
            if (k === "name") k = "player";
            if (k === "state") val = val === StateMode.PLAYING ? 1 : val === StateMode.PAUSED ? 2 : 0;
            else if (k === "duration" || k === "position") val = formatDuration(val);
            else if (k === "repeat") val = val === RepeatMode.ALL ? 2 : val === RepeatMode.ONE ? 1 : 0;
            else if (k === "shuffle") val = val ? 1 : 0;
            if (val !== null && val !== this.cache.get(k)) {
              this.send(`${k.toUpperCase()}:${val}`);
              this.cache.set(k, val);
            }
          }
          break;
        }
        case "1": {
          const skip = new Set([
            "id", "ratingSystem", "availableRepeat", "canSetState", "canSkipPrevious", "canSkipNext",
            "canSetPosition", "canSetVolume", "canSetRating", "canSetRepeat", "canSetShuffle",
            "createdAt", "updatedAt", "activeAt",
          ]);
          for (const key in activePlayer) {
            if (skip.has(key)) continue;
            let k = key;
            let val = activePlayer[key];
            if (k === "name") k = "player";
            if (k === "duration" || k === "position") val = formatDuration(val);
            else if (k === "state") val = val === StateMode.PAUSED ? "PAUSED" : val === StateMode.PLAYING ? "PLAYING" : "STOPPED";
            else if (k === "repeat") val = val === RepeatMode.NONE ? "NONE" : val === RepeatMode.ALL ? "ALL" : "ONE";
            if (val !== null && val !== this.cache.get(k)) {
              this.send(`${k.toUpperCase()} ${val}`);
              this.cache.set(k, val);
            }
          }
          break;
        }
        case "2": {
          const toUpperSnake = (str) => str.replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase();
          const skip = new Set([
            "id", "ratingSystem", "availableRepeat", "canSkipPrevious", "canSkipNext",
            "canSetPosition", "canSetVolume", "canSetRepeat", "canSetShuffle", "canSetRating",
            "createdAt", "updatedAt", "activeAt",
          ]);
          for (const key in activePlayer) {
            if (skip.has(key)) continue;
            let k = key;
            let val = activePlayer[key];
            if (k === "name") k = "playerName";
            else if (k === "cover") k = "coverUrl";
            else if (k === "position") k = "positionSeconds";
            else if (k === "duration") k = "durationSeconds";
            else if (k === "repeat") k = "repeatMode";
            else if (k === "shuffle") k = "shuffleActive";
            if (k === "state") val = val === StateMode.PAUSED ? "PAUSED" : val === StateMode.PLAYING ? "PLAYING" : "STOPPED";
            else if (k === "repeatMode") val = val === RepeatMode.NONE ? "NONE" : val === RepeatMode.ALL ? "ALL" : "ONE";
            else if (k === "canSetState") {
              k = "playerControls";
              val = JSON.stringify({
                supports_play_pause: activePlayer.canSetState,
                supports_skip_previous: activePlayer.canSkipPrevious,
                supports_skip_next: activePlayer.canSkipNext,
                supports_set_position: activePlayer.canSetPosition,
                supports_set_volume: activePlayer.canSetVolume,
                supports_toggle_repeat_mode: activePlayer.canSetRepeat,
                supports_toggle_shuffle_active: activePlayer.canSetShuffle,
                supports_set_rating: activePlayer.canSetRating,
                rating_system:
                  activePlayer.ratingSystem === RatingSystem.NONE
                    ? "NONE"
                    : activePlayer.ratingSystem === RatingSystem.LIKE
                    ? "LIKE"
                    : activePlayer.ratingSystem === RatingSystem.LIKE_DISLIKE
                    ? "LIKE_DISLIKE"
                    : "SCALE",
              });
            }
            if (val !== null && val !== this.cache.get(k)) {
              this.send(`${toUpperSnake(k)} ${val}`);
              this.cache.set(k, val);
            }
          }
          break;
        }
        case "3": {
          allPlayers.forEach((player, key) => {
            if (this.cache.has(key)) {
              if (prevPlayer && player.id === prevPlayer.id) {
                if (Object.keys(delta).length === 0) return;
                this.send(`${Rev3Msg.PLAYER_UPDATED} ${player.id} ${serializeRev3Player(delta)}`);
                const wantCover =
                  delta.cover ||
                  (player.state === StateMode.PLAYING && player.cover && this.coverOk.get(player.id) !== player.cover
                    ? player.cover
                    : "");
                if (wantCover) sendCoverArt(this, player.id, wantCover, !delta.cover);
              }
            } else {
              this.cache.set(key, player);
              this.send(`${Rev3Msg.PLAYER_ADDED} ${player.id} ${serializeRev3Player(player)}`);
              if (player.cover) sendCoverArt(this, player.id, player.cover, false);
            }
          });
          this.cache.forEach((cached, key) => {
            if (!allPlayers.has(key)) {
              this.send(`${Rev3Msg.PLAYER_REMOVED} ${cached.id}`);
              this.cache.delete(key);
              this.coverOk.delete(cached.id);
              this.coverTry.delete(cached.id);
            }
          });
          break;
        }
      }
    }
  }

  // Active tab state maps
  const disconnectTimers = new Map();
  const players = new Map();
  const ports = new Map();
  const sockets = new Map();
  const infoPorts = new Map();
  let activePortId = null;
  let currentSettings = { ...DEFAULT_SETTINGS };
  let infoSeq = 0;
  let pollTimer = null;

  function sendEventResult(portNum, eventId, result) {
    const conn = sockets.get(portNum);
    if (conn && conn.communicationRevision === "3") {
      conn.send(`${Rev3Msg.EVENT_RESULT} ${eventId} ${result}`);
    }
  }

  function broadcastUpdate(prevPlayer, delta) {
    const active = players.get(activePortId ?? "") ?? EMPTY_PLAYER;
    for (const conn of sockets.values()) {
      conn.sendUpdate(active, players, prevPlayer, delta);
    }
    for (const p of infoPorts.values()) {
      try { p.postMessage({ player: active }); } catch {}
    }
  }

  function executeEvent(socketPort, revision, rawData) {
    if (revision === "3") {
      const [pid, eventId, ...rest] = rawData.split(" ");
      const port = ports.get(pid);
      if (!port) return sendEventResult(socketPort, eventId, EventResult.FAILED);
      try {
        port.postMessage({
          event: "executeEvent",
          communicationRevision: revision,
          eventId,
          eventData: rest.join(" "),
          eventSocketPort: socketPort,
        });
        port.postMessage({ event: "getPlayer" });
      } catch {
        sendEventResult(socketPort, eventId, EventResult.FAILED);
      }
      return;
    }
    const port = ports.get(activePortId ?? "");
    if (!port) return;
    try {
      port.postMessage({ event: "executeEvent", communicationRevision: revision, eventData: rawData });
      port.postMessage({ event: "getPlayer" });
    } catch {}
  }

  function recomputeActivePlayer() {
    let bestId = null;
    let bestAt = 0;
    let foundAudiblePlaying = false;
    for (const [id, pl] of players) {
      if (pl.state === StateMode.PLAYING && pl.volume > 0 && pl.activeAt > bestAt) {
        bestId = id;
        bestAt = pl.activeAt;
        foundAudiblePlaying = true;
      } else if (pl.state === StateMode.PLAYING && !foundAudiblePlaying) {
        bestId = id;
        bestAt = pl.activeAt;
      } else if (pl.state !== StateMode.PLAYING && pl.activeAt > bestAt && !foundAudiblePlaying) {
        if (bestId === null || players.get(bestId)?.state !== StateMode.PLAYING) {
          bestId = id;
          bestAt = pl.activeAt;
        }
      }
    }
    const prev = activePortId;
    activePortId = bestId;
    if (activePortId !== prev) qOnActiveChange(activePortId);
  }

  function ensurePollTimer() {
    if (ports.size > 0 && !pollTimer) {
      pollTimer = setInterval(() => {
        if (ports.size === 0) {
          clearInterval(pollTimer);
          pollTimer = null;
          return;
        }
        for (const p of ports.values()) {
          try { p.postMessage({ event: "getPlayerOptimized" }); } catch {}
        }
      }, 250);
    } else if (ports.size === 0 && pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function siteIsOff(name) {
    return Boolean(name) && (currentSettings.disabledSites || []).includes(name);
  }

  // The popup turned a site off: its player leaves the widget at once, not when the tab is closed
  function dropTurnedOffPlayers() {
    const off = [...players].filter(([, pl]) => siteIsOff(pl.name));
    if (off.length === 0) return;
    for (const [id] of off) players.delete(id);
    recomputeActivePlayer();
    broadcastUpdate(null, {});
    qForgetGoneSite();
  }

  function onPortMessage(msg, port) {
    switch (msg.event) {
      case "ytmQueue":
        qOnMsg(port.name, msg.items, msg.site);
        break;
      case "ytmPlaylists":
        plOnMsg(port.name, msg.items, msg.site);
        break;
      case "ytmLiked":
        likedOnMsg(port.name, msg.items, msg.site);
        break;
      case "ytmSearchRes":
        searchOnMsg(port.name, msg.seq, msg.items, msg.err, msg.label || msg.site);
        break;
      case "pipState":
        qOnPipState(port.name, !!msg.active);
        break;
      case "pipAck":
        qOnPipAck();
        break;
      case "pipToggleResult":
        qOnPipToggleResult(port.name, msg.res);
        break;
      case "player": {
        if (!msg.player || Object.keys(msg.player).length === 0) break;
        const prev = players.get(port.name);
        // The first message of a player names its site. Without a name it is a late change of a player that is gone.
        if (siteIsOff(msg.player.name) || (!prev && msg.player.name === undefined)) break;
        const wasPlaying = Boolean(
          prev && prev.state === StateMode.PLAYING && (prev.volume ?? 100) > 0 && (prev.title || "").length > 0
        );
        const prevTitle = prev?.title || "";
        let clearedTitle = false;
        let activeAt = msg.player.activeAt ?? prev?.activeAt ?? 0;
        if ((msg.player.title ?? prev?.title ?? "").length === 0) {
          activeAt = 0;
          clearedTitle = true;
        }
        const next = {
          ...(prev || EMPTY_PLAYER),
          ...msg.player,
          id: prev?.id ?? parseInt(port.name, 10),
          activeAt,
        };
        players.set(port.name, next);
        const nowPlaying = Boolean(
          next.state === StateMode.PLAYING && (next.volume ?? 100) > 0 && (next.title || "").length > 0
        );
        if (nowPlaying && (!wasPlaying || (next.title !== prevTitle && next.title.length > 0))) {
          qNotifyExtPlaying(next.name || "Browser");
        }
        if (msg.player.activeAt || clearedTitle) recomputeActivePlayer();
        if (clearedTitle) msg.player.activeAt = activeAt;
        broadcastUpdate(prev ?? null, msg.player);
        break;
      }
    }
  }

  async function initSockets() {
    currentSettings = await loadSettings();
    for (const [portNum, conn] of sockets.entries()) {
      conn.close();
      sockets.delete(portNum);
    }
    for (const adapter of BUILTIN_ADAPTERS) {
      if (currentSettings.enabledBuiltInAdapters.includes(adapter.name)) {
        sockets.set(adapter.port, new LocalAdapterSocket(adapter, executeEvent));
      }
    }
    ensurePollTimer();
  }

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name === "info") {
      const id = infoSeq++;
      infoPorts.set(id, port);
      port.onDisconnect.addListener(() => infoPorts.delete(id));
      port.onMessage.addListener((cmd) => executeEvent(0, "3", `${activePortId} 0 ${cmd}`));
      return;
    }

    clearTimeout(disconnectTimers.get(port.name));
    disconnectTimers.delete(port.name);
    ports.set(port.name, port);
    ensurePollTimer();

    if (port.sender?.tab) {
      qPortTabs.set(port.name, { tabId: port.sender.tab.id, windowId: port.sender.tab.windowId });
    }

    // Recycle port before Chrome's 5-minute MV3 port timeout
    const recycleTimer = setTimeout(() => {
      ports.delete(port.name);
      try { port.disconnect(); } catch {}
    }, 250000);

    port.onMessage.addListener(onPortMessage);
    port.onDisconnect.addListener(() => {
      clearTimeout(recycleTimer);
      ports.delete(port.name);
      ensurePollTimer();
      disconnectTimers.set(
        port.name,
        setTimeout(() => {
          players.delete(port.name);
          qPortTabs.delete(port.name);
          if (qPipPortId === port.name) {
            qPipPortId = null;
            qSendPipState(false);
          }
          recomputeActivePlayer();
          broadcastUpdate(null, {});
          qForgetGoneSite();
        }, 5000)
      );
    });
  });

  chrome.runtime.onInstalled.addListener(async ({ reason }) => {
    try {
      if (reason === "install") {
        const existing = await chrome.storage.local.get(null);
        await chrome.storage.local.set({ ...DEFAULT_SETTINGS, ...(existing || {}) });
      } else if (reason === "update") {
        await chrome.storage.local.remove("ytmLatestRelease");
      }
    } catch {}
  });

  chrome.runtime.onStartup.addListener(() => {
    sockets.forEach((conn) => conn.reconnectNow());
    qReconnectNow();
  });

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg !== "object") {
      sendResponse(null);
      return false;
    }
    (async () => {
      try {
        switch (msg.event) {
          case "getSettings":
            sendResponse(await loadSettings());
            break;
          case "saveSettings":
            if (!msg.settings) return sendResponse({ ok: false });
            await saveSettingsToStorage(msg.settings);
            currentSettings = await loadSettings();
            sockets.forEach((conn) => conn.sendSettings(currentSettings));
            for (const p of ports.values()) {
              try { p.postMessage({ event: "settingsUpdated", settings: currentSettings }); } catch {}
            }
            dropTurnedOffPlayers();
            sendResponse({ ok: true });
            break;
          case "setColorScheme":
            sendResponse({ ok: true });
            break;
          case "reconnectAll":
            sockets.forEach((conn) => conn.reconnectNow());
            qReconnectNow();
            sendResponse({ ok: true });
            break;
          case "getBridgeStatus": {
            const wnpConn = sockets.get(8974);
            const active = players.get(activePortId ?? "") ?? null;
            const tabs = [];
            for (const [id, pl] of players.entries()) {
              if (!pl.name) continue;
              tabs.push({
                id,
                name: pl.name,
                title: pl.title || "",
                artist: pl.artist || "",
                state: pl.state,
                active: id === activePortId,
              });
            }
            sendResponse({
              wnpConnected: Boolean(wnpConn?.isConnected),
              wnpVersion: wnpConn?.version || "",
              queueConnected: Boolean(qw && qw.readyState === WebSocket.OPEN),
              pipActive: qPipActive,
              activeSite: qCurSite || active?.name || "",
              activePlayer: active
                ? {
                    name: active.name,
                    title: active.title,
                    artist: active.artist,
                    state: active.state,
                    position: active.position,
                    duration: active.duration,
                  }
                : null,
              tabs,
              settings: await loadSettings(),
            });
            break;
          }
          case "sendEventResult":
            sendEventResult(msg.eventSocketPort, msg.eventId, msg.eventResult);
            sendResponse({ ok: true });
            break;
          case "getPortId": {
            if (!sender.tab?.id) {
              sendResponse(null);
              break;
            }
            let id;
            do {
              id = Math.floor(Math.random() * 1e9) + 1;
            } while (ports.has(String(id)) || players.has(String(id)));
            sendResponse(id);
            break;
          }
          default:
            sendResponse(null);
        }
      } catch {
        try { sendResponse(null); } catch {}
      }
    })();
    return true;
  });

  // =========================================================================
  // YTMusicTaskbar Queue, Playlists, Liked Tracks & Picture-in-Picture Bridge
  // Local WebSocket server on ws://127.0.0.1:8975 (hosted by the widget's YTMQueue plugin)
  // =========================================================================
  let qw = null;
  let qTimer = null;
  let qReconnectAttempts = 0;
  let qLast = "";
  let qItems = [];
  let plLast = "";
  let plItems = [];
  let plLastFetch = 0;
  let likedLast = "";
  let likedItems = [];
  let likedLastFetch = 0;
  let likedSite = "";
  let likedInFlight = 0;
  let likedPrefetchTimer = null;
  let qCurSite = "";
  let plSite = "";
  let qPendingExtPlay = "";
  let searchItems = [];

  const qPortTabs = new Map();
  const PIP_SITES = new Set([
    "YouTube", "YouTube Embeds", "Twitch", "Kick", "Netflix",
    "Plex", "Jellyfin", "Invidious", "VK", "Generic",
  ]);
  const Q_SITES = new Set(["YouTube", "SoundCloud", "Spotify", "YouTube Music", "Twitch", "Kick"]);

  let qPipPortId = null;
  let qPipActive = false;
  let qPipRestore = null;
  let qPipReqSeq = 0;

  function qSendPipState(active) {
    sessionPipResolved = true;
    const next = !!active;
    if (next !== qPipActive) {
      qPipActive = next;
      persistSessionState();
    } else {
      qPipActive = next;
    }
    if (qw && qw.readyState === WebSocket.OPEN) {
      try { qw.send("PIPSTATE " + (qPipActive ? "1" : "0")); } catch {}
    }
  }

  function qOnPipAck() {
    if (qw && qw.readyState === WebSocket.OPEN) {
      try { qw.send("PIP_ACK"); } catch {}
    }
  }

  function qOnPipState(portId, active) {
    if (active) {
      qPipPortId = portId;
      qSendPipState(true);
      if (qPipRestore && qPipRestore.portId === portId && Date.now() - qPipRestore.ts < 5000) {
        const info = qPipRestore;
        qPipRestore = null;
        if (info.prevTabId) {
          setTimeout(() => {
            try { chrome.tabs.update(info.prevTabId, { active: true }); } catch {}
          }, 80);
        }
        if (info.wasMin) {
          setTimeout(() => {
            try { chrome.windows.update(info.windowId, { state: "minimized" }); } catch {}
          }, 170);
        }
      }
    } else if (!qPipPortId || qPipPortId === portId) {
      qPipPortId = null;
      qSendPipState(false);
    }
  }

  // A paused video can still go to PiP for a few minutes after it stopped playing
  const PIP_PAUSED_MS = 5 * 60 * 1000;

  // Only a video that is playing, or one paused a moment ago. Never an idle tab picked at random:
  // that switched tabs and opened some old video in PiP while music was playing.
  function qPickPipPortId() {
    if (qPipActive && qPipPortId && ports.has(qPipPortId)) return qPipPortId;
    const isVideo = (pl) => Boolean(pl && PIP_SITES.has(pl.name) && (pl.title || "").length > 0);
    const active = activePortId && ports.has(activePortId) ? players.get(activePortId) : null;
    if (isVideo(active) && active.state === StateMode.PLAYING) return activePortId;
    let bestPlay = null;
    let bestPlayAt = -1;
    for (const [id] of ports) {
      const pl = players.get(id);
      if (!isVideo(pl) || pl.state !== StateMode.PLAYING) continue;
      const at = pl.activeAt || 0;
      if (at >= bestPlayAt) {
        bestPlayAt = at;
        bestPlay = id;
      }
    }
    if (bestPlay) return bestPlay;
    if (isVideo(active) && active.state === StateMode.PAUSED && Date.now() - (active.activeAt || 0) < PIP_PAUSED_MS) {
      return activePortId;
    }
    return null;
  }

  function qHandleTogglePip() {
    const id = qPickPipPortId();
    if (!id || !ports.has(id)) return;
    try {
      ports.get(id).postMessage({ event: "togglePip", reqId: ++qPipReqSeq });
    } catch {}
  }

  async function qFocusTabForPip(portId, tabInfo) {
    let wasMin = false;
    let prevTabId = null;
    try {
      const w = await chrome.windows.get(tabInfo.windowId);
      wasMin = w?.state === "minimized";
    } catch {}
    try {
      const activeTabs = await chrome.tabs.query({ windowId: tabInfo.windowId, active: true });
      if (activeTabs?.[0]?.id && activeTabs[0].id !== tabInfo.tabId) {
        prevTabId = activeTabs[0].id;
      }
    } catch {}

    qPipRestore = { portId, windowId: tabInfo.windowId, prevTabId, wasMin, ts: Date.now() };
    try { ports.get(portId)?.postMessage({ event: "armPip" }); } catch {}
    try {
      if (wasMin) await chrome.windows.update(tabInfo.windowId, { state: "normal", focused: true });
      else await chrome.windows.update(tabInfo.windowId, { focused: true });
    } catch {}
    try { await chrome.tabs.update(tabInfo.tabId, { active: true }); } catch {}
    try { ports.get(portId)?.postMessage({ event: "armPip" }); } catch {}

    setTimeout(() => {
      if (qw && qw.readyState === WebSocket.OPEN) {
        try { qw.send("PIP_NEED_KEY " + (wasMin ? "1" : "0")); } catch {}
      }
    }, 45);
  }

  function qOnPipToggleResult(portId, res) {
    if (!res) return;
    if (res.ok) {
      qPipPortId = res.active ? portId : null;
      qSendPipState(!!res.active);
      return;
    }
    if (res.needGesture) {
      const ti = qPortTabs.get(portId);
      if (ti?.tabId && ti?.windowId) qFocusTabForPip(portId, ti);
    }
  }

  function qNotifyExtPlaying(site) {
    sockets.get(8974)?.reconnectNow();
    qReconnectNow();
    const msg = "EXT_PLAYING " + String(site || "Browser").replace(/[\r\n]+/g, " ").trim();
    if (qw && qw.readyState === WebSocket.OPEN) {
      try { qw.send(msg); } catch {}
      qPendingExtPlay = "";
    } else {
      qPendingExtPlay = msg;
    }
  }

  // 64x64 JPEG thumbnail cache & worker queue
  const qImgCache = new Map();
  const qSent = new Set();
  const qThumbQueue = [];
  let qThumbActive = 0;

  function qHash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  }

  async function qMakeThumb(url) {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const bmp = await createImageBitmap(blob);
    const side = Math.min(bmp.width, bmp.height);
    const sx = Math.floor((bmp.width - side) / 2);
    const sy = Math.floor((bmp.height - side) / 2);
    const canvas = new OffscreenCanvas(64, 64);
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(bmp, sx, sy, side, side, 0, 0, 64, 64);
    bmp.close();
    const jpg = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
    return await jpg.arrayBuffer();
  }

  function qPackThumb(hash8, buf) {
    const out = new ArrayBuffer(8 + buf.byteLength);
    const u8 = new Uint8Array(out);
    for (let i = 0; i < 8; i++) u8[i] = hash8.charCodeAt(i);
    u8.set(new Uint8Array(buf), 8);
    return out;
  }

  function qPumpThumbs() {
    while (qThumbActive < 4 && qThumbQueue.length > 0 && qw && qw.readyState === WebSocket.OPEN) {
      const { h, u } = qThumbQueue.shift();
      if (qSent.has(h)) continue;
      qSent.add(h);
      const cached = qImgCache.get(h);
      if (cached) {
        try { qw.send(cached); } catch {}
        continue;
      }
      qThumbActive++;
      (async () => {
        try {
          const buf = await qMakeThumb(u);
          if (buf && buf.byteLength > 16) {
            const pkt = qPackThumb(h, buf);
            if (qImgCache.size >= 500) {
              const oldest = qImgCache.keys().next().value;
              qImgCache.delete(oldest);
            }
            qImgCache.set(h, pkt);
            if (qw && qw.readyState === WebSocket.OPEN) qw.send(pkt);
          }
        } catch {
          qSent.delete(h);
        } finally {
          qThumbActive--;
          qPumpThumbs();
        }
      })();
    }
  }

  function qEnqueueCovers(items, priority = true, centerIdx = null) {
    if (!Array.isArray(items) || items.length === 0) return;
    let center =
      typeof centerIdx === "number" && centerIdx >= 0
        ? centerIdx
        : items.findIndex((it) => it.sel);
    if (center < 0) center = 0;
    const ranked = priority
      ? items
          .slice(Math.max(0, center - 16), Math.min(items.length, center + 44))
          .map((x, i) => [x, Math.abs(Math.max(0, center - 16) + i - center)])
          .sort((a, b) => a[1] - b[1])
      : items.map((x, i) => [x, i]);

    const add = [];
    const addSet = new Set();
    for (const [it] of ranked) {
      const url = it.cover;
      if (!url || !url.startsWith("http")) continue;
      const h = qHash(url);
      if (!addSet.has(h) && !qSent.has(h)) {
        addSet.add(h);
        add.push({ h, u: url });
      }
    }
    if (add.length === 0) return;
    if (priority) {
      const rest = qThumbQueue.filter((j) => !addSet.has(j.h));
      qThumbQueue.length = 0;
      qThumbQueue.push(...add, ...rest);
      if (qThumbQueue.length > 220) qThumbQueue.length = 220;
    } else {
      const existing = new Set(qThumbQueue.map((j) => j.h));
      for (const j of add) {
        if (!existing.has(j.h)) {
          existing.add(j.h);
          qThumbQueue.push(j);
        }
      }
    }
    qPumpThumbs();
  }

  function qPickEntry() {
    if (activePortId && ports.has(activePortId)) {
      const pl = players.get(activePortId);
      const nm = pl?.name || "";
      if (!nm || Q_SITES.has(nm)) return { id: activePortId, port: ports.get(activePortId), site: nm };
      if (pl?.state === StateMode.PLAYING) return null;
    }
    let best = null;
    let bestAt = -1;
    for (const [id, port] of ports) {
      const pl = players.get(id);
      const nm = pl?.name || "";
      if (Q_SITES.has(nm)) {
        const at = pl?.activeAt || 0;
        if (at >= bestAt) {
          bestAt = at;
          best = { id, port, site: nm };
        }
      }
    }
    return best;
  }

  function qPickPort() {
    return qPickEntry()?.port || null;
  }

  // A tab that plays nothing has no player name, but its address still says which site it is.
  const Q_HOSTS = {
    "www.youtube.com": "YouTube",
    "music.youtube.com": "YouTube Music",
    "open.spotify.com": "Spotify",
    "soundcloud.com": "SoundCloud",
    "www.twitch.tv": "Twitch",
    "kick.com": "Kick",
  };

  function qPortSite(port) {
    if (port.sender?.frameId) return "";
    let site = "";
    try { site = Q_HOSTS[new URL(port.sender?.url || "").hostname] || ""; } catch {}
    return siteIsOff(site) ? "" : site;
  }

  function qSiteHasTab(site) {
    return [...ports.values()].some((port) => qPortSite(port) === site);
  }

  // The lists in the widget belong to one site and go away with its last tab
  function qForgetGoneSite() {
    if (players.size > 0) {
      if (!qCurSite || qSiteHasTab(qCurSite)) return;
      if ([...players.values()].some((pl) => pl.name === qCurSite)) return;
    }
    qSend([]);
    plSend([], true);
    likedSend([], true);
    qSendSite("");
  }

  // Search needs no playback, so an open tab of a searchable site will do: first the site the widget shows, then any other.
  function qPickSearchPort() {
    const e = qPickEntry();
    if (e?.site) return e.port;
    let other = null;
    for (const port of ports.values()) {
      const site = qPortSite(port);
      if (site && site === qCurSite) return port;
      if (site && !other) other = port;
    }
    return other || e?.port || null;
  }

  // Only the tab that ran a search knows its rows. It is remembered by tab and frame: its port is replaced
  // every few minutes and with every page load.
  const SEARCH_LIMIT_MS = 15000;
  let qSearchFrom = { seq: 0 };
  let qSearchTimer = 0;

  function qSearchTabPort() {
    for (const port of ports.values()) {
      const from = port.sender;
      if (from?.tab?.id === qSearchFrom.tabId && (from?.frameId || 0) === qSearchFrom.frameId) return port;
    }
    return null;
  }

  function qSearch(seq, query) {
    const port = query ? qPickSearchPort() : null;
    clearTimeout(qSearchTimer);
    qSearchFrom = { seq, tabId: port?.sender?.tab?.id, frameId: port?.sender?.frameId || 0, open: true };
    const failed = () => searchOnMsg("", seq, null, true);
    if (!port) return failed();
    try { port.postMessage({ event: "search", seq, query }); } catch { return failed(); }
    qSearchTimer = setTimeout(failed, SEARCH_LIMIT_MS); // a tab that hangs or sleeps never answers
  }

  function qPlaySearchRow(seq, idx, tries = 4) {
    const port = qSearchFrom.seq === seq ? qSearchTabPort() : qPickSearchPort();
    try {
      if (port) return port.postMessage({ event: "searchPlay", seq, idx });
    } catch {}
    if (tries > 0) setTimeout(() => qPlaySearchRow(seq, idx, tries - 1), 700); // its port is being replaced
  }

  function qSendSite(site) {
    const s = String(site || "");
    if (s !== qCurSite) {
      qCurSite = s;
      persistSessionState();
    }
    if (qw && qw.readyState === WebSocket.OPEN) {
      try { qw.send("SITE " + qCurSite); } catch {}
    }
  }

  function qScheduleLikedPrefetch(site) {
    if (likedPrefetchTimer) clearTimeout(likedPrefetchTimer);
    if (site === "YouTube" || site === "YouTube Music" || site === "SoundCloud" || site === "Spotify") {
      likedPrefetchTimer = setTimeout(() => {
        likedPrefetchTimer = null;
        const e = qPickEntry();
        if (e?.site === site && likedItems.length === 0) likedReqAll(false);
      }, 1800);
    }
  }

  function qOnActiveChange() {
    const entry = qPickEntry();
    const ns = entry?.site || "";
    if (ns && ns !== qCurSite) {
      qSendSite(ns);
      qSend([]);
      plSend([], true);
      plLastFetch = 0;
      likedItems = [];
      likedLast = "";
      likedLastFetch = 0;
      likedInFlight = 0;
      likedSite = "";
      if (qw && qw.readyState === WebSocket.OPEN) {
        try { qw.send("LIKED\n"); } catch {}
      }
    }
    if (entry?.port) {
      try { entry.port.postMessage({ event: "getQueue" }); } catch {}
      try { entry.port.postMessage({ event: "getPlaylists", force: false }); } catch {}
      qScheduleLikedPrefetch(ns || qCurSite);
    }
  }

  // Which tab may fill the lists: the one the widget plays. With none, the site that is shown keeps its place
  // while one of its tabs is open: another idle tab must not take it over and end a search being typed.
  function qTakesList(portId, site) {
    if (siteIsOff(site)) return false;
    const entry = qPickEntry();
    if (entry?.id === portId) return true;
    if (entry && Q_SITES.has(entry.site)) return false;
    return !site || !qCurSite || site === qCurSite || !qSiteHasTab(qCurSite);
  }

  function qOnMsg(portId, items, site) {
    if (!qTakesList(portId, site)) return;
    const s = site || players.get(portId)?.name || qCurSite;
    if (s) qSendSite(s);
    qSend(items);
  }

  function plOnMsg(portId, items, site) {
    if (!qTakesList(portId, site)) return;
    const s = site || players.get(portId)?.name || qCurSite;
    if (s) qSendSite(s);
    if (Array.isArray(items) && items.length > 0) {
      plSite = s;
      plLastFetch = Date.now();
      plSend(items, true);
    }
  }

  function likedOnMsg(portId, items, site) {
    if (!qTakesList(portId, site)) return;
    const s = site || players.get(portId)?.name || qCurSite;
    if (s) qSendSite(s);
    likedInFlight = 0;
    if (Array.isArray(items)) {
      likedSite = s;
      likedLastFetch = Date.now();
      likedSend(items, true, 0);
    }
  }

  function searchOnMsg(portId, seq, items, err, label) {
    if (seq !== qSearchFrom.seq || !qSearchFrom.open) return; // a newer search, or this one was already given up
    qSearchFrom.open = false;
    clearTimeout(qSearchTimer);
    if (!qw || qw.readyState !== WebSocket.OPEN) return;
    if (err || !Array.isArray(items)) {
      try { qw.send(`SEARCHRES ${seq} ERR\n`); } catch {}
      return;
    }
    searchItems = items;
    const lbl = cleanCell(label || players.get(portId)?.name || qCurSite || "");
    const header = `SEARCHRES ${seq} NEW${lbl ? " " + lbl : ""}`;
    const body = searchItems
      .map((it, i) => {
        const idx = typeof it.idx === "number" ? it.idx : i;
        const h = it.cover && it.cover.startsWith("http") ? qHash(it.cover) : "";
        return `${idx}\t${it.sel ? 1 : 0}\t${cleanCell(it.dur)}\t${cleanCell(it.title)}\t${cleanCell(it.artist)}\t${h}`;
      })
      .join("\n");
    try {
      qw.send(body ? `${header}\n${body}` : `${header}\n`);
      if (searchItems.length > 0) qEnqueueCovers(searchItems, true, 0);
    } catch {}
  }

  function qReqAll() {
    const e = qPickEntry();
    if (e?.site) qSendSite(e.site);
    if (e?.port) {
      try { e.port.postMessage({ event: "getQueue" }); } catch {}
    }
  }

  function plReqAll(force = false) {
    const e = qPickEntry();
    if (!e?.port) return;
    if (e.site) qSendSite(e.site);
    if (!force && plItems.length > 0 && plSite === qCurSite && Date.now() - plLastFetch < 90000) {
      if (plLast && qw && qw.readyState === WebSocket.OPEN) {
        try {
          qw.send(plLast);
          qEnqueueCovers(plItems, false);
        } catch {}
      }
      return;
    }
    plLastFetch = Date.now();
    try { e.port.postMessage({ event: "getPlaylists", force: !!force }); } catch {}
  }

  function likedReqAll(force = false) {
    const e = qPickEntry();
    if (!e?.port) {
      if (qw && qw.readyState === WebSocket.OPEN) {
        try { qw.send("LIKED\n"); } catch {}
      }
      return;
    }
    if (e.site) qSendSite(e.site);
    if (!force && likedItems.length > 0 && likedSite === qCurSite && Date.now() - likedLastFetch < 300000) {
      if (likedLast && qw && qw.readyState === WebSocket.OPEN) {
        try {
          qw.send(likedLast);
          qEnqueueCovers(likedItems, true, 0);
        } catch {}
      }
      return;
    }
    if (!force && likedInFlight && Date.now() - likedInFlight < 20000) return;
    likedInFlight = Date.now();
    try {
      e.port.postMessage({ event: "getLiked", force: !!force });
    } catch {
      likedInFlight = 0;
    }
  }

  function cleanCell(v) {
    return String(v ?? "").replace(/[\t\r\n]+/g, " ").trim();
  }

  function qSend(items) {
    qItems = Array.isArray(items) ? items : [];
    const msg =
      "QUEUE\n" +
      qItems
        .map((it) => {
          const h = it.cover && it.cover.startsWith("http") ? qHash(it.cover) : "";
          return `${it.idx}\t${it.sel ? 1 : 0}\t${cleanCell(it.dur)}\t${cleanCell(it.title)}\t${cleanCell(it.artist)}\t${h}`;
        })
        .join("\n");
    qLast = msg;
    if (qw && qw.readyState === WebSocket.OPEN) {
      qw.send(msg);
      qEnqueueCovers(qItems, true);
    }
  }

  function likedSend(items, allowClear = false, centerIdx = 0) {
    if (Array.isArray(items) && (items.length > 0 || allowClear)) likedItems = items;
    const msg =
      "LIKED\n" +
      likedItems
        .map((it) => {
          const h = it.cover && it.cover.startsWith("http") ? qHash(it.cover) : "";
          return `${it.idx}\t${it.sel ? 1 : 0}\t${cleanCell(it.dur)}\t${cleanCell(it.title)}\t${cleanCell(it.artist)}\t${h}`;
        })
        .join("\n");
    likedLast = msg;
    if (qw && qw.readyState === WebSocket.OPEN) {
      qw.send(msg);
      if (likedItems.length > 0) qEnqueueCovers(likedItems, true, centerIdx);
    }
  }

  function plSend(items, allowClear = false) {
    if (Array.isArray(items) && (items.length > 0 || allowClear)) plItems = items;
    const msg =
      "PLAYLISTS\n" +
      plItems
        .map((it) => {
          const h = it.cover && it.cover.startsWith("http") ? qHash(it.cover) : "";
          return `${cleanCell(it.id)}\t${it.cat || 2}\t${it.active ? 1 : 0}\t${cleanCell(it.title)}\t${cleanCell(it.sub)}\t${h}`;
        })
        .join("\n");
    plLast = msg;
    if (qw && qw.readyState === WebSocket.OPEN) {
      qw.send(msg);
      qEnqueueCovers(plItems, false);
    }
  }

  function qReconnectDelay() {
    const n = Math.min(qReconnectAttempts, 6);
    qReconnectAttempts++;
    return Math.min(30000, 500 * 2 ** n);
  }

  function qReconnectNow() {
    if (qw && (qw.readyState === WebSocket.OPEN || qw.readyState === WebSocket.CONNECTING)) return;
    if (qTimer) {
      clearTimeout(qTimer);
      qTimer = null;
    }
    qReconnectAttempts = 0;
    qInit();
  }

  function qInit() {
    if (qTimer) {
      clearTimeout(qTimer);
      qTimer = null;
    }
    try {
      qw = new WebSocket("ws://127.0.0.1:8975");
      qw.onopen = () => {
        qReconnectAttempts = 0;
        qSent.clear();
        if (qPendingExtPlay) {
          qw.send(qPendingExtPlay);
          qPendingExtPlay = "";
        }
        qw.send("PIPSTATE " + (qPipActive ? "1" : "0"));
        if (qCurSite) qw.send("SITE " + qCurSite);
        if (qLast) {
          qw.send(qLast);
          qEnqueueCovers(qItems, true);
        }
        if (plLast) {
          qw.send(plLast);
          qEnqueueCovers(plItems, false);
        }
        if (likedLast) qw.send(likedLast);
        qReqAll();
        plReqAll(false);
      };
      qw.onmessage = (ev) => {
        const cmd = String(ev.data || "").trim();
        if (cmd === "GET") {
          qReqAll();
          plReqAll(false);
          if (likedLast && qw && qw.readyState === WebSocket.OPEN) qw.send(likedLast);
        } else if (cmd === "GETPL") {
          plReqAll(true);
        } else if (cmd === "GETLIKED" || cmd === "GETLIKED FORCE") {
          likedReqAll(cmd.includes("FORCE"));
        } else if (cmd.startsWith("VIEWLIKED ")) {
          const idx = parseInt(cmd.slice(10), 10);
          if (!isNaN(idx) && idx >= 0) qEnqueueCovers(likedItems, true, idx);
        } else if (cmd.startsWith("PLAYLIKED ")) {
          const idx = parseInt(cmd.slice(10), 10);
          if (!isNaN(idx)) {
            const p = qPickPort();
            if (p) {
              try { p.postMessage({ event: "playLiked", idx }); } catch {}
            }
          }
        } else if (cmd.startsWith("VIEW ")) {
          const idx = parseInt(cmd.slice(5), 10);
          if (!isNaN(idx) && idx >= 0) qEnqueueCovers(qItems, true, idx);
        } else if (cmd.startsWith("PLAY ")) {
          const idx = parseInt(cmd.slice(5), 10);
          if (!isNaN(idx)) {
            const p = qPickPort();
            if (p) {
              try { p.postMessage({ event: "playQueueIndex", idx }); } catch {}
            }
          }
        } else if (cmd.startsWith("PLAYPL ")) {
          const pid = cmd.slice(7).trim();
          if (pid) {
            const p = qPickPort();
            if (p) {
              try { p.postMessage({ event: "playPlaylist", pid }); } catch {}
            }
          }
        } else if (cmd.startsWith("SEARCH ")) {
          const m = cmd.match(/^SEARCH\s+(\d+)\s+(.+)$/);
          if (m) qSearch(parseInt(m[1], 10), m[2].trim());
        } else if (cmd.startsWith("SEARCHPLAY ")) {
          const m = cmd.match(/^SEARCHPLAY\s+(\d+)\s+(\d+)$/);
          if (m) qPlaySearchRow(parseInt(m[1], 10), parseInt(m[2], 10));
        } else if (cmd.startsWith("VIEWX ")) {
          const parts = cmd.slice(6).trim().split(/\s+/);
          const mode = parseInt(parts[0], 10);
          const off = parseInt(parts[1], 10);
          if (mode === 3 && !isNaN(off) && off >= 0) qEnqueueCovers(searchItems, true, off);
        } else if (cmd === "TOGGLEPIP") {
          qHandleTogglePip();
        }
      };
      qw.onclose = () => {
        qw = null;
        qThumbQueue.length = 0;
        qTimer = setTimeout(() => {
          qTimer = null;
          qInit();
        }, qReconnectDelay());
      };
      qw.onerror = () => {
        try { qw?.close(); } catch {}
      };
    } catch {
      qTimer = setTimeout(() => {
        qTimer = null;
        qInit();
      }, qReconnectDelay());
    }
  }

  restoreSessionState();
  initSockets();
  qInit();
})();
