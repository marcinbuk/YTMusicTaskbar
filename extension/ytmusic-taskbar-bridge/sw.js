/**
 * YTMusicTaskbar Bridge — Manifest V3 Service Worker
 *
 * Bridges browser media tabs to the local YTMusicTaskbar Windows widget:
 *  - ws://127.0.0.1:8975 : YTMusicTaskbar queue, playlists, liked tracks, live streams & PiP bridge
 *  - ws://127.0.0.1:8974 : WebNowPlaying-compatible Rainmeter adapter protocol (rev 3)
 *
 * Playback data stays on localhost (127.0.0.1), and goes only to a program that has proved to be the widget.
 * The popup asks the public GitHub API for the newest release version only. No telemetry or analytics.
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

  // Only the settings we know, with values of the right kind
  function cleanSettings(from) {
    const out = {};
    for (const [key, standard] of Object.entries(DEFAULT_SETTINGS)) {
      const v = from?.[key];
      const fits = Array.isArray(standard)
        ? Array.isArray(v) && v.length <= 100 && v.every((x) => typeof x === "string" && x.length <= 100)
        : typeof v === typeof standard;
      out[key] = fits ? v : standard;
    }
    return out;
  }

  async function loadSettings() {
    try {
      return cleanSettings(await chrome.storage.local.get({ ...DEFAULT_SETTINGS }));
    } catch {
      return cleanSettings();
    }
  }

  async function saveSettingsToStorage(next) {
    try {
      await chrome.storage.local.set(cleanSettings(next));
    } catch {}
  }

  // The content scripts live inside websites and do not need the storage: the widget's key is in it
  try {
    chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" })?.catch?.(() => {});
  } catch {}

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
            // A backslash at the end would hide the "|" that ends the field
            return val.replace(/\\+$/, "").replaceAll("|", "\\|") || String.fromCharCode(1);
          }
          if (typeof val === "boolean") return val ? 1 : 0;
          return val;
        })
        .join("|") + "|"
    );
  }

  // --- Covers ---------------------------------------------------------------
  // Their addresses come from websites. So we ask only the picture servers of the supported sites, only over HTTPS: no
  // page can make the extension call a program on this PC or a device at home. And we pass on only pictures that we have
  // unpacked and packed again ourselves.
  const COVER_HOSTS = [
    "ytimg.com", "googleusercontent.com", "ggpht.com", "www.gstatic.com", "scdn.co", "spotifycdn.com", "sndcdn.com",
    "jtvnw.net", "kick.com", "mzstatic.com", "dzcdn.net", "bcbits.com", "nflxso.net", "nflximg.net", "resources.tidal.com",
    "pandora.com", "p-cdn.com", "radio-addict.com", "userapi.com", "yandex.net",
  ];
  const COVER_BYTES = 8 * 1024 * 1024;
  const COVER_PIXELS = 40e6;
  const COVER_SIDE = 1280;
  const COVER_MS = 8000;

  // The address as it may be fetched, or ""
  function coverUrl(value) {
    if (typeof value !== "string" || value.length > 2048) return "";
    let url;
    try { url = new URL(value); } catch { return ""; }
    if (url.protocol === "http:") url.protocol = "https:"; // the picture servers have both
    if (url.protocol !== "https:" || url.port || url.username || url.password) return "";
    return COVER_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`)) ? url.href : "";
  }

  // Width and height of a PNG, WebP or JPEG, read before it is unpacked: a small file can hold a picture that needs
  // gigabytes of memory. [0, 0] = something else.
  function pictureSize(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const tag = (at) => String.fromCharCode(...b.subarray(at, at + 4));
    try {
      if (v.getUint32(0) === 0x89504e47) return [v.getUint32(16), v.getUint32(20)];
      if (tag(0) === "RIFF" && tag(8) === "WEBP") {
        if (tag(12) === "VP8X") return [(v.getUint32(24, true) & 0xffffff) + 1, (v.getUint32(26, true) >>> 8) + 1];
        if (tag(12) === "VP8L") return [(v.getUint32(21, true) & 0x3fff) + 1, ((v.getUint32(21, true) >>> 14) & 0x3fff) + 1];
        if (tag(12) === "VP8 ") return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
      }
      if (v.getUint16(0) !== 0xffd8) return [0, 0];
      for (let at = 2; b[at] === 0xff; ) {
        const kind = b[at + 1];
        if (kind === 0xff) at += 1;
        else if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) return [v.getUint16(at + 7), v.getUint16(at + 5)];
        else at += 2 + v.getUint16(at + 2);
      }
    } catch {} // the file ends too early
    return [0, 0];
  }

  // Downloads and unpacks a picture; null = there is none that we would show
  async function openPicture(url) {
    const res = await fetch(url, { credentials: "omit", redirect: "error", signal: AbortSignal.timeout(COVER_MS) });
    if (!res.ok || !res.body || Number(res.headers.get("content-length")) > COVER_BYTES) {
      res.body?.cancel().catch(() => {});
      return null;
    }
    const reader = res.body.getReader();
    const parts = [];
    let size = 0;
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      size += part.value.byteLength;
      if (size > COVER_BYTES) {
        reader.cancel().catch(() => {});
        return null;
      }
      parts.push(part.value);
    }
    const blob = new Blob(parts);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const [width, height] = pictureSize(bytes);
    if (!width || !height || width * height > COVER_PIXELS) return null;
    return { bmp: await createImageBitmap(blob), size, png: bytes[0] === 0x89 };
  }

  // A part of the picture in the size and format we want
  async function packPicture(bmp, type, quality, [x, y, w, h], [width, height]) {
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext("2d")?.drawImage(bmp, x, y, w, h, 0, 0, width, height);
    bmp.close();
    return (await canvas.convertToBlob({ type, quality })).arrayBuffer();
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

  async function sendCoverArt(adapterConn, playerId, coverAddress, isRetry) {
    if (!coverAddress) return false;
    if (isRetry) {
      const prev = adapterConn.coverTry.get(playerId);
      if (prev && prev.u === coverAddress && Date.now() - prev.ts < 3000) return false;
    }
    adapterConn.coverTry.set(playerId, { u: coverAddress, ts: Date.now() });

    for (const url of ytCoverCandidates(coverAddress)) {
      try {
        const pic = await openPicture(url);
        if (!pic) continue;
        const { width, height } = pic.bmp;
        if (pic.size < 1200 && url.includes("ytimg.com") && url.includes("maxresdefault")) {
          pic.bmp.close(); // the grey picture that YouTube has instead of a missing one
          continue;
        }
        const scale = Math.min(1, COVER_SIDE / Math.max(width, height));
        const size = [width, height].map((side) => Math.max(1, Math.round(side * scale)));
        const buf = await packPicture(pic.bmp, pic.png ? "image/png" : "image/jpeg", 0.92, [0, 0, width, height], size);
        if (buf.byteLength < 64) continue;
        if (players.get(String(playerId))?.cover && players.get(String(playerId)).cover !== coverAddress) {
          return false;
        }
        const packet = new ArrayBuffer(4 + buf.byteLength);
        new DataView(packet).setUint32(0, playerId, true);
        new Uint8Array(packet, 4).set(new Uint8Array(buf));
        adapterConn.send(packet);
        adapterConn.coverOk.set(playerId, coverAddress);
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
    turn = 0; // of the attempts to connect: only the last one counts
    executeEvent;

    constructor(adapter, executeEvent) {
      this.adapter = adapter;
      this.executeEvent = executeEvent;
      this.init();
    }

    // WebNowPlaying cannot prove who it is, so the widget is asked about it first. While the widget is not connected there
    // is nobody to ask; as soon as it is, it starts this again (qReady).
    async init() {
      const turn = ++this.turn;
      const ours = qw ? await qWnpIsOurs() : null;
      if (ours === null || turn !== this.turn || this.isClosed) return;
      if (!ours) return this.retry();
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
      this.turn++;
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
  const portOwners = new Map(); // the name of a connection -> the tab and frame that it belongs to
  const sockets = new Map();
  let activePortId = null;
  let currentSettings = { ...DEFAULT_SETTINGS };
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
          if (siteIsOff(portSite(p))) continue;
          try { p.postMessage({ event: "getPlayerOptimized" }); } catch {}
        }
      }, 250);
    } else if (ports.size === 0 && pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  // Which site a tab shows. The browser tells us the address of the page behind a connection; what the page says about
  // itself does not count, any page could call itself "YouTube". Frames inside a page count only for YouTube's player.
  const SITE_HOSTS = {
    "www.youtube.com": "YouTube",
    "music.youtube.com": "YouTube Music",
    "open.spotify.com": "Spotify",
    "soundcloud.com": "SoundCloud",
    "www.twitch.tv": "Twitch",
    "kick.com": "Kick",
    "www.netflix.com": "Netflix",
    "music.apple.com": "Apple Music",
    "www.deezer.com": "Deezer",
    "listen.tidal.com": "Tidal",
    "www.pandora.com": "Pandora",
    "www.radio-addict.com": "Radio Addict",
    "vk.com": "VK",
    "music.yandex.ru": "Yandex Music",
    "music.yandex.com": "Yandex Music",
  };

  function portSite(port) {
    let url;
    try { url = new URL(port.sender?.url); } catch { return ""; }
    if (url.protocol !== "https:") return "";
    if (url.hostname === "www.youtube.com" && url.pathname.startsWith("/embed")) return "YouTube Embeds";
    if (port.sender.frameId) return "";
    if (url.hostname === "bandcamp.com" || url.hostname.endsWith(".bandcamp.com")) return "Bandcamp";
    return Object.hasOwn(SITE_HOSTS, url.hostname) ? SITE_HOSTS[url.hostname] : "";
  }

  function siteIsOff(name) {
    const off = currentSettings.disabledSites;
    return off.includes(name) || (name === "YouTube Embeds" && off.includes("YouTube")); // one switch for both
  }

  // The popup turned a site off: its player leaves the widget at once, not when the tab is closed
  function dropTurnedOffPlayers() {
    if (qPipPortId && ports.has(qPipPortId) && siteIsOff(portSite(ports.get(qPipPortId)))) {
      qPipPortId = null;
      qSendPipState(false);
    }
    const off = [...players].filter(([, pl]) => siteIsOff(pl.name));
    if (off.length === 0) return;
    for (const [id] of off) players.delete(id);
    recomputeActivePlayer();
    broadcastUpdate(null, {});
    qForgetGoneSite();
  }

  // A player as the page describes it: known fields only, of the right kind. Its site is not the page's to decide.
  function cleanPlayer(raw, site) {
    const out = {};
    for (const [key, standard] of Object.entries(EMPTY_PLAYER)) {
      const v = raw[key];
      if (key === "id" || v === undefined || v === null) continue;
      if (key === "name") out.name = v ? site : "";
      else if (key === "cover") out.cover = coverUrl(v);
      else if (typeof standard === "string") out[key] = cleanCell(v, 500);
      else if (typeof standard === "boolean") out[key] = Boolean(v);
      else if (Number.isFinite(Number(v))) out[key] = key.endsWith("At") ? Math.min(Number(v), Date.now()) : Number(v);
    }
    return out;
  }

  function onPortMessage(msg, port) {
    const site = portSite(port);
    if (!msg || typeof msg !== "object" || siteIsOff(site)) return;
    switch (msg.event) {
      case "ytmQueue":
        qOnMsg(port, msg.items);
        break;
      case "ytmPlaylists":
        plOnMsg(port, msg.items);
        break;
      case "ytmLiked":
        likedOnMsg(port, msg.items);
        break;
      case "ytmSearchRes":
        searchOnMsg(port, msg);
        break;
      case "pipState":
        qOnPipState(port.name, site, Boolean(msg.active));
        break;
      case "pipAck":
        qOnPipAck(port.name);
        break;
      case "pipToggleResult":
        qOnPipToggleResult(port.name, msg);
        break;
      case "player": {
        if (!msg.player || Object.keys(msg.player).length === 0) break;
        const prev = players.get(port.name);
        // The first message of a player names its site. Without a name it is a late change of a player that is gone.
        if (!prev && msg.player.name === undefined) break;
        const delta = cleanPlayer(msg.player, site);
        const wasPlaying = Boolean(
          prev && prev.state === StateMode.PLAYING && (prev.volume ?? 100) > 0 && (prev.title || "").length > 0
        );
        const prevTitle = prev?.title || "";
        let clearedTitle = false;
        let activeAt = delta.activeAt ?? prev?.activeAt ?? 0;
        if ((delta.title ?? prev?.title ?? "").length === 0) {
          activeAt = 0;
          clearedTitle = true;
        }
        const next = {
          ...(prev || EMPTY_PLAYER),
          ...delta,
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
        if (delta.activeAt || clearedTitle) recomputeActivePlayer();
        if (clearedTitle) delta.activeAt = activeAt;
        broadcastUpdate(prev ?? null, delta);
        break;
      }
    }
  }

  async function initSockets() {
    currentSettings = await loadSettings();
    dropTurnedOffPlayers();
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

  // A name belongs to the tab and frame that came with it first: nobody can take over or end the connection of another
  // tab. The names themselves are only known to their owners.
  function portIsWelcome(port) {
    const id = Number(port.name);
    if (!Number.isInteger(id) || id < 1 || id > 1e9 || String(id) !== port.name) return false;
    if (!port.sender?.tab || !portSite(port)) return false;
    const owner = `${port.sender.tab.id}/${port.sender.frameId || 0}`;
    if ((portOwners.get(port.name) ?? owner) !== owner) return false;
    portOwners.set(port.name, owner);
    return true;
  }

  function forgetPort(name) {
    disconnectTimers.delete(name);
    portOwners.delete(name);
    players.delete(name);
    qPortTabs.delete(name);
    if (qPipPortId === name) {
      qPipPortId = null;
      qSendPipState(false);
    }
    recomputeActivePlayer();
    broadcastUpdate(null, {});
    qForgetGoneSite();
  }

  chrome.runtime.onConnect.addListener((port) => {
    if (!portIsWelcome(port)) return;
    clearTimeout(disconnectTimers.get(port.name));
    disconnectTimers.delete(port.name);
    ports.set(port.name, port);
    ensurePollTimer();
    qPortTabs.set(port.name, { tabId: port.sender.tab.id, windowId: port.sender.tab.windowId });

    const lost = () => {
      clearTimeout(recycleTimer);
      if (ports.get(port.name) !== port) return; // the page has already connected again
      ports.delete(port.name);
      ensurePollTimer();
      disconnectTimers.set(port.name, setTimeout(() => forgetPort(port.name), 5000));
    };
    // Recycle port before Chrome's 5-minute MV3 port timeout
    const recycleTimer = setTimeout(() => {
      lost();
      try { port.disconnect(); } catch {}
    }, 250000);

    port.onMessage.addListener(onPortMessage);
    port.onDisconnect.addListener(lost);
  });

  chrome.runtime.onInstalled.addListener(async ({ reason }) => {
    try {
      if (reason === "install") {
        await saveSettingsToStorage(await chrome.storage.local.get(null));
      } else if (reason === "update") {
        await chrome.storage.local.remove("ytmLatestRelease");
      }
    } catch {}
  });

  chrome.runtime.onStartup.addListener(() => {
    sockets.forEach((conn) => conn.reconnectNow());
    qReconnectNow();
  });

  // The settings and the list of all tabs are the popup's business. A content script lives inside a website: it may only
  // read the settings, get a name for its connection and report how a button press ended.
  const POPUP_ONLY = new Set(["saveSettings", "reconnectAll", "pairAgain", "getBridgeStatus"]);

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    const ours = sender?.id === chrome.runtime.id;
    const popup = ours && sender.url?.startsWith(chrome.runtime.getURL("popup.html"));
    if (!msg || typeof msg !== "object" || !ours || (!popup && POPUP_ONLY.has(msg.event))) {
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
          case "pairAgain":
            await forgetWidget();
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
              pairing: pairState,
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
            if (/^\d{1,15}$/.test(msg.eventId) && Object.values(EventResult).includes(msg.eventResult)) {
              sendEventResult(msg.eventSocketPort, msg.eventId, msg.eventResult);
            }
            sendResponse({ ok: true });
            break;
          case "getPortId": {
            if (!sender.tab?.id) {
              sendResponse(null);
              break;
            }
            let id;
            do {
              id = (crypto.getRandomValues(new Uint32Array(1))[0] % 1e9) + 1;
            } while (portOwners.has(String(id)) || players.has(String(id)));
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
  let qw = null; // the connection to the widget, once it has proved to be the widget
  let qTrying = null; // a connection that is still being opened or checked
  let qTurn = 0; // of the attempts to connect: only the last one counts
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
  const PIP_SITES = new Set(["YouTube", "YouTube Embeds", "Twitch", "Kick", "Netflix", "VK"]);
  const Q_SITES = new Set(["YouTube", "SoundCloud", "Spotify", "YouTube Music", "Twitch", "Kick"]);

  let qPipPortId = null;
  let qPipActive = false;
  let qPipRestore = null;
  let qPipReqSeq = 0;
  let qPipAsked = null; // the last click on the PiP button, until the tab it went to has answered
  const PIP_ANSWER_MS = 5000;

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

  // The page got the key that we asked the widget to press
  function qOnPipAck(portId) {
    if (qPipRestore?.portId !== portId || Date.now() - qPipRestore.ts > PIP_ANSWER_MS) return;
    if (qw && qw.readyState === WebSocket.OPEN) {
      try { qw.send("PIP_ACK"); } catch {}
    }
  }

  function qOnPipState(portId, site, active) {
    if (!PIP_SITES.has(site)) return;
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
    qPipAsked = { portId: id, reqId: ++qPipReqSeq, ts: Date.now(), closing: qPipActive && id === qPipPortId };
    try {
      ports.get(id).postMessage({ event: "togglePip", reqId: qPipAsked.reqId });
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

  // The answer can bring a window to the front and have a key pressed in it, so it counts only from the tab that was
  // asked, once, and soon after the click
  function qOnPipToggleResult(portId, { reqId, res }) {
    const asked = qPipAsked;
    if (!asked || asked.portId !== portId || asked.reqId !== reqId || Date.now() - asked.ts > PIP_ANSWER_MS) return;
    qPipAsked = null;
    if (!res) return;
    if (res.ok) {
      qPipPortId = res.active ? portId : null;
      qSendPipState(!!res.active);
      return;
    }
    if (!res.needGesture) return;
    if (asked.closing) {
      // It had told us that its video was in PiP, but it was not. So the click was meant for the video that plays.
      qPipPortId = null;
      qSendPipState(false);
      qHandleTogglePip();
      return;
    }
    const ti = qPortTabs.get(portId);
    if (ti?.tabId && ti?.windowId) qFocusTabForPip(portId, ti);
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
  const THUMBS_WAITING = 400;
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
    const pic = await openPicture(url);
    if (!pic) return null;
    const { width, height } = pic.bmp;
    const side = Math.min(width, height);
    const middle = [Math.floor((width - side) / 2), Math.floor((height - side) / 2), side, side];
    return packPicture(pic.bmp, "image/jpeg", 0.85, middle, [64, 64]);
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
      if (qSent.size > 5000) qSent.clear();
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
      if (!url) continue;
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
    } else {
      const waiting = new Set(qThumbQueue.map((j) => j.h));
      qThumbQueue.push(...add.filter((j) => !waiting.has(j.h)));
    }
    if (qThumbQueue.length > THUMBS_WAITING) qThumbQueue.length = THUMBS_WAITING;
    qPumpThumbs();
  }

  function qPickEntry() {
    const active = ports.get(activePortId);
    if (active) {
      const site = qPortSite(active);
      if (site) return { id: activePortId, port: active, site };
      if (players.get(activePortId)?.state === StateMode.PLAYING) return null;
    }
    let best = null;
    let bestAt = -1;
    for (const [id, port] of ports) {
      const pl = players.get(id);
      const site = pl?.name ? qPortSite(port) : "";
      const at = pl?.activeAt || 0;
      if (site && at >= bestAt) {
        bestAt = at;
        best = { id, port, site };
      }
    }
    return best;
  }

  function qPickPort() {
    return qPickEntry()?.port || null;
  }

  // The site whose lists and search a tab can give to the widget, "" for all other tabs. It needs no player for that.
  function qPortSite(port) {
    const site = portSite(port);
    return Q_SITES.has(site) && !siteIsOff(site) ? site : "";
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
    if (e) return e.port;
    let other = null;
    for (const port of ports.values()) {
      const site = qPortSite(port);
      if (site && site === qCurSite) return port;
      if (site && !other) other = port;
    }
    return other;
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
    const failed = () => qSearchDone(seq, null);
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
  function qTakesList(port) {
    const site = qPortSite(port);
    if (!site) return false;
    const entry = qPickEntry();
    if (entry) return entry.id === port.name;
    return !qCurSite || site === qCurSite || !qSiteHasTab(qCurSite);
  }

  function qOnMsg(port, items) {
    if (!qTakesList(port)) return;
    qSendSite(qPortSite(port));
    qSend(items);
  }

  function plOnMsg(port, items) {
    if (!qTakesList(port)) return;
    qSendSite(qPortSite(port));
    if (Array.isArray(items) && items.length > 0) {
      plSite = qCurSite;
      plLastFetch = Date.now();
      plSend(items, true);
    }
  }

  function likedOnMsg(port, items) {
    if (!qTakesList(port)) return;
    qSendSite(qPortSite(port));
    likedInFlight = 0;
    if (Array.isArray(items)) {
      likedSite = qCurSite;
      likedLastFetch = Date.now();
      likedSend(items, true, 0);
    }
  }

  function searchOnMsg(port, msg) {
    const from = port.sender;
    if (from.tab.id !== qSearchFrom.tabId || (from.frameId || 0) !== qSearchFrom.frameId) return; // it was not asked
    qSearchDone(msg.seq, msg.err ? null : msg.items, qPortSite(port));
  }

  // items: null = the search has failed
  function qSearchDone(seq, items, site = "") {
    if (seq !== qSearchFrom.seq || !qSearchFrom.open) return; // a newer search, or this one was already given up
    qSearchFrom.open = false;
    clearTimeout(qSearchTimer);
    if (!qw || qw.readyState !== WebSocket.OPEN) return;
    if (!Array.isArray(items)) {
      try { qw.send(`SEARCHRES ${seq} ERR\n`); } catch {}
      return;
    }
    searchItems = trackRows(items.slice(0, 200));
    try {
      qw.send(`SEARCHRES ${seq} NEW${site ? ` ${site}` : ""}\n${trackText(searchItems)}`);
      qEnqueueCovers(searchItems, true, 0);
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

  // The rows of the lists come from the pages: known fields only, as plain text of a sensible length
  const MAX_ROWS = 5000;

  function cleanCell(v, max = 200) {
    const text = typeof v === "string" || typeof v === "number" ? String(v) : "";
    return text.slice(0, max).replace(/[\u0000-\u001f]+/g, " ").trim();
  }

  function rowsOf(items, toRow) {
    const list = Array.isArray(items) ? items.slice(0, MAX_ROWS) : [];
    return list.filter((it) => it && typeof it === "object").map(toRow);
  }

  const trackRows = (items) => rowsOf(items, (it, i) => ({
    idx: Number.isInteger(it.idx) ? it.idx : i,
    sel: Boolean(it.sel),
    dur: cleanCell(it.dur, 40),
    title: cleanCell(it.title),
    artist: cleanCell(it.artist),
    cover: coverUrl(it.cover),
  }));

  const playlistRows = (items) => rowsOf(items, (it) => ({
    id: cleanCell(it.id, 400),
    cat: it.cat === 1 ? 1 : 2,
    active: Boolean(it.active),
    title: cleanCell(it.title),
    sub: cleanCell(it.sub),
    cover: coverUrl(it.cover),
  }));

  const coverTag = (it) => (it.cover ? qHash(it.cover) : "");
  const trackText = (rows) =>
    rows.map((it) => `${it.idx}\t${it.sel ? 1 : 0}\t${it.dur}\t${it.title}\t${it.artist}\t${coverTag(it)}`).join("\n");

  function qSend(items) {
    qItems = trackRows(items);
    qLast = `QUEUE\n${trackText(qItems)}`;
    if (qw && qw.readyState === WebSocket.OPEN) {
      qw.send(qLast);
      qEnqueueCovers(qItems, true);
    }
  }

  function likedSend(items, allowClear = false, centerIdx = 0) {
    if (Array.isArray(items) && (items.length > 0 || allowClear)) likedItems = trackRows(items);
    likedLast = `LIKED\n${trackText(likedItems)}`;
    if (qw && qw.readyState === WebSocket.OPEN) {
      qw.send(likedLast);
      if (likedItems.length > 0) qEnqueueCovers(likedItems, true, centerIdx);
    }
  }

  function plSend(items, allowClear = false) {
    if (Array.isArray(items) && (items.length > 0 || allowClear)) plItems = playlistRows(items);
    const rows = plItems.map(
      (it) => `${it.id}\t${it.cat}\t${it.active ? 1 : 0}\t${it.title}\t${it.sub}\t${coverTag(it)}`
    );
    plLast = `PLAYLISTS\n${rows.join("\n")}`;
    if (qw && qw.readyState === WebSocket.OPEN) {
      qw.send(plLast);
      qEnqueueCovers(plItems, false);
    }
  }

  // --- The widget: who is on the other side? ----------------------------------
  // While the widget is not running, any program on this PC could open its ports, even one of another Windows user. So
  // the widget gives us a key when we meet for the first time. After that every connection starts with a random question
  // that only a program with this key can answer. Until it has, we send it nothing and do nothing that it says.
  const PAIRING = "ytmPairing";
  const MEETING_MS = 5000;
  let pairing = null; // { id: this copy of the extension, key: "" before the first meeting }
  let pairState = ""; // "ok"; "old" = a widget from before the keys; "changed" = not the widget that we know

  const toHex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const randomHex = () => toHex(crypto.getRandomValues(new Uint8Array(16)));

  async function hmac(key, text) {
    const utf8 = new TextEncoder();
    const k = await crypto.subtle.importKey("raw", utf8.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return toHex(await crypto.subtle.sign("HMAC", k, utf8.encode(text)));
  }

  async function getPairing() {
    if (pairing) return pairing;
    const saved = (await chrome.storage.local.get(PAIRING))?.[PAIRING];
    const known = /^[0-9a-f]{32}$/.test(saved?.id) && /^[0-9a-f]{64}$/.test(saved?.key);
    pairing ??= known ? { id: saved.id, key: saved.key } : { id: randomHex(), key: "" };
    return pairing;
  }

  function setPairState(state) {
    pairState = state;
    try {
      chrome.action?.setBadgeText({ text: state === "changed" ? "!" : "" })?.catch?.(() => {});
    } catch {}
  }

  // The first message on a connection decides. Gives back the state and, when it is "ok", the key.
  async function qMeet(first, pair, question) {
    const [, proof, offered] = /^HELLO ([0-9a-f]{64})(?: ([0-9a-f]{64}))?$/.exec(first) || [];
    if (!proof) return [pair.key ? "changed" : "old"]; // an old widget starts with a command
    const key = pair.key || offered;
    return key && proof === (await hmac(key, `hello\n${question}`)) ? ["ok", key] : ["changed"];
  }

  // The user says that this is the widget: the next one that answers may introduce itself
  async function forgetWidget() {
    const ws = qw || qTrying;
    qw = qTrying = null;
    ws?.close();
    pairing = { id: randomHex(), key: "" };
    setPairState("");
    await chrome.storage.local.remove(PAIRING);
    qReconnectNow();
  }

  // WebNowPlaying, the other half of the widget, has no key. The widget looks up whether its port belongs to the same
  // Rainmeter; if not, we do not even connect to it. An old widget cannot be asked.
  let qWnpAnswer = null;

  function qWnpIsOurs() {
    if (pairState !== "ok") return Promise.resolve(true);
    return new Promise((resolve) => {
      qWnpAnswer?.(false);
      const answer = (ours) => {
        clearTimeout(limit);
        qWnpAnswer = null;
        resolve(ours);
      };
      const limit = setTimeout(() => answer(false), MEETING_MS);
      qWnpAnswer = answer;
      try { qw.send("WNPCHECK"); } catch { answer(false); }
    });
  }

  function qReconnectDelay() {
    const n = Math.min(qReconnectAttempts, 6);
    qReconnectAttempts++;
    return Math.min(30000, 500 * 2 ** n);
  }

  function qReconnectNow() {
    if (qw || qTrying) return;
    qReconnectAttempts = 0;
    qInit();
  }

  function qTryLater() {
    clearTimeout(qTimer);
    qTimer = setTimeout(qInit, qReconnectDelay());
  }

  async function qInit() {
    clearTimeout(qTimer);
    const turn = ++qTurn;
    const question = randomHex();
    let pair;
    let ws;
    try {
      pair = await getPairing();
      if (turn !== qTurn) return;
      ws = new WebSocket(`ws://127.0.0.1:8975/v2?id=${pair.id}&n=${question}${pair.key ? "" : "&new=1"}`);
    } catch {
      if (turn === qTurn) qTryLater();
      return;
    }
    qTrying = ws;
    const limit = setTimeout(() => ws.close(), MEETING_MS);
    let waiting = null; // what the widget says while its first message is being checked
    ws.onmessage = async (ev) => {
      const text = String(ev.data || "").trim();
      if (qw === ws) return qOnCommand(text);
      if (waiting) return waiting.push(text);
      waiting = [];
      const [state, key] = await qMeet(text, pair, question).catch(() => ["changed"]);
      if (qTrying !== ws) return;
      setPairState(state);
      if (state === "changed") return ws.close();
      if (key && !pair.key) {
        pairing = { id: pair.id, key };
        chrome.storage.local.set({ [PAIRING]: pairing }).catch(() => {});
      }
      clearTimeout(limit);
      qTrying = null;
      qw = ws;
      qReady();
      if (state === "old") qOnCommand(text);
      waiting.forEach(qOnCommand);
    };
    ws.onclose = () => {
      clearTimeout(limit);
      if (qTrying === ws) qTrying = null;
      else if (qw === ws) qw = null;
      else return;
      qTryLater();
    };
    ws.onerror = () => {
      try { ws.close(); } catch {}
    };
  }

  // The widget is there and is ours: it gets everything we know
  function qReady() {
    qReconnectAttempts = 0;
    qThumbQueue.length = 0;
    qSent.clear();
    sockets.forEach((conn) => conn.reconnectNow());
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
  }

  // How the sites name their playlists; the pages put these names into addresses
  const PLAYLIST_NAMES = {
    "YouTube": /^[\w-]{2,100}$/,
    "YouTube Music": /^[\w-]{2,100}$/,
    "Spotify": /^sp:(collection|spotify:[\w:%.~-]{1,300})$/,
    "SoundCloud": /^sc:\/(?!\/)[^\s\\]{1,300}$/,
  };

  function qOnCommand(cmd) {
    if (cmd === "GET") {
      qReqAll();
      plReqAll(false);
      if (likedLast && qw && qw.readyState === WebSocket.OPEN) qw.send(likedLast);
    } else if (cmd === "WNPCHECK 1" || cmd === "WNPCHECK 0") {
      qWnpAnswer?.(cmd === "WNPCHECK 1");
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
      const e = qPickEntry();
      if (PLAYLIST_NAMES[e?.site]?.test(pid)) {
        try { e.port.postMessage({ event: "playPlaylist", pid }); } catch {}
      }
    } else if (cmd.startsWith("SEARCH ")) {
      const m = cmd.match(/^SEARCH\s+(\d+)\s+(.+)$/);
      if (m) qSearch(parseInt(m[1], 10), m[2].trim().slice(0, 300));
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
  }

  restoreSessionState();
  initSockets();
  qInit();
})();
