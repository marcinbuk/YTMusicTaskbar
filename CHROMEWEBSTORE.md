# Chrome Web Store Listing — YTMusicTaskbar Bridge

> Last Updated: 2026-12-21

## Store Listing

**Extension Name**
YTMusicTaskbar Bridge

**Short Description**
Control YouTube, Spotify, Twitch, Kick & more from the Windows taskbar: see what's playing, play/pause, skip, seek and open PiP.

**Detailed Description**
Control music and videos playing in your browser directly from your Windows taskbar with the YTMusicTaskbar desktop widget.

See the current track or video title, artist, album artwork, and progress bar right on your taskbar without switching browser tabs.
Play, pause, skip tracks, seek, adjust volume, shuffle, repeat, and like songs from one compact taskbar control.
Browse and pick tracks from your YouTube, YouTube Music, Spotify, and SoundCloud queues, playlists, and liked songs, or switch live streams on Twitch and Kick.
Open and close Picture-in-Picture on supported video sites with a single click from your taskbar.
Choose which supported media sites stay active from the extension popup, and clean up extra labels like "- Topic" or "VEVO" in artist names.

How to use it:
1. Install the YTMusicTaskbar desktop app for Windows (available free from GitHub Releases, or click Download inside the extension popup).
2. Add YTMusicTaskbar Bridge to Chrome or Edge.
3. Open any supported media site such as YouTube, YouTube Music, Spotify, SoundCloud, Twitch, Kick, Netflix, Apple Music, Deezer, Tidal, Bandcamp, Pandora, Radio Addict, VK, or Yandex Music.
4. Your currently playing media appears automatically on your Windows taskbar.

Privacy first:
All playback information stays on your own computer and is exchanged only with your local YTMusicTaskbar desktop widget. The extension runs strictly on the supported media sites listed in its manifest — it does not request access to all websites, and it collects no personal data, browsing history, or analytics.

Need help or want to suggest an improvement? Open an issue anytime at https://github.com/marcinbuk/YTMusicTaskbar/issues or use the feedback links in the extension popup.

**Category**
Productivity

**Single Purpose**
Connects supported media tabs in your browser to the YTMusicTaskbar Windows desktop widget so you can view playback info, manage queues and playlists, and control playback or Picture-in-Picture from the Windows taskbar.

**Primary Language**
English (Polish localization also bundled via `_locales/pl`)

---

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `dist/store-assets/store_icon_128x128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 | ✅ Ready | `dist/store-assets/screenshot_1_overview_1280x800.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 | ✅ Ready | `dist/store-assets/screenshot_2_popup_1280x800.png` |
| Small Promo Tile [RECOMMENDED] | 440×280 | ✅ Ready | `dist/store-assets/promo_small_440x280.png` |
| Marquee Promo Tile | 1400×560 | ✅ Ready | `dist/store-assets/promo_marquee_1400x560.png` |

### Screenshot Notes
- Screenshot 1: Windows 11 taskbar showing the YTMusicTaskbar widget playing a track alongside a supported browser media tab.
- Screenshot 2: Extension popup showing connected status, active media tab, site toggles, and version status.
- Screenshot 3: Taskbar widget queue and playlist flyout panel in action.

---

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | permissions | Saves the user's preferences locally in the browser (which supported media sites are enabled, artist name cleanup toggle, desktop-player priority, and a 6-hour cache of the latest GitHub release version for the popup's update indicator) and preserves the active site and Picture-in-Picture status across background worker restarts. |
| `https://*.ytimg.com/*` | host_permissions | Downloads YouTube and YouTube Music video/album artwork thumbnails so the extension can resize them locally and display them in the taskbar widget and queue panel. |
| `https://*.googleusercontent.com/*` | host_permissions | Downloads YouTube Music album and playlist artwork thumbnails for local display in the taskbar widget. |
| `https://*.ggpht.com/*` | host_permissions | Downloads YouTube channel and playlist artwork thumbnails for local display in the taskbar widget. |
| `https://*.scdn.co/*` | host_permissions | Downloads Spotify track and playlist cover artwork thumbnails for local display in the taskbar widget. |
| `https://*.spotifycdn.com/*` | host_permissions | Downloads Spotify playlist artwork thumbnails hosted on Spotify's CDN for local display in the taskbar widget. |
| `https://*.sndcdn.com/*` | host_permissions | Downloads SoundCloud track and playlist cover artwork thumbnails for local display in the taskbar widget. |
| `https://*.jtvnw.net/*` | host_permissions | Downloads Twitch channel avatar and stream preview artwork for local display in the taskbar widget. |
| `https://*.kick.com/*` | host_permissions | Downloads Kick channel avatar and stream preview artwork for local display in the taskbar widget. |
| `https://*.mzstatic.com/*` | host_permissions | Downloads Apple Music album artwork thumbnails for local display in the taskbar widget. |
| `https://*.dzcdn.net/*` | host_permissions | Downloads Deezer album artwork thumbnails for local display in the taskbar widget. |
| `https://*.bcbits.com/*` | host_permissions | Downloads Bandcamp album artwork thumbnails for local display in the taskbar widget. |
| `https://*.nflxso.net/*` | host_permissions | Downloads Netflix title artwork thumbnails for local display in the taskbar widget. |
| `https://*.tidal.com/*` | host_permissions | Downloads Tidal album artwork thumbnails for local display in the taskbar widget. |
| `https://*.pandora.com/*` | host_permissions | Downloads Pandora track artwork thumbnails for local display in the taskbar widget. |
| `https://*.userapi.com/*` | host_permissions | Downloads VK Music track artwork thumbnails for local display in the taskbar widget. |
| `https://*.yandex.net/*` | host_permissions | Downloads Yandex Music album artwork thumbnails for local display in the taskbar widget. |

**Note on content script site access:** Content scripts run exclusively on the 16 explicit supported media domains listed under `content_scripts[0].matches` in `manifest.json` (`youtube.com`, `music.youtube.com`, `open.spotify.com`, `soundcloud.com`, `twitch.tv`, `kick.com`, `netflix.com`, `music.apple.com`, `deezer.com`, `listen.tidal.com`, `*.bandcamp.com`, `pandora.com`, `radio-addict.com`, `vk.com`, `music.yandex.ru`, `music.yandex.com`). The extension never requests `<all_urls>`, `*://*/*`, `tabs`, `activeTab`, `cookies`, or `webRequest`.

---

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

All playback metadata, queue items, playlists, and resized artwork thumbnails stay strictly on the user's local machine and are exchanged only with the local YTMusicTaskbar desktop app over loopback (`127.0.0.1`). When the user opens the popup, a single anonymous request checks the public GitHub Releases API (`api.github.com/repos/marcinbuk/YTMusicTaskbar/releases/latest`) to display whether a newer widget or extension version is available; no playback or user data is sent.

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

---

## Privacy Policy

**Privacy Policy URL**
https://github.com/marcinbuk/YTMusicTaskbar/blob/main/PRIVACY.md

---

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name**
marcinbuk

**Support URL**
https://github.com/marcinbuk/YTMusicTaskbar/issues

**Homepage URL**
https://github.com/marcinbuk/YTMusicTaskbar

---

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.1.5 | 2026-12-21 | Popup on/off switches for Pandora, Radio Addict, VK and Yandex Music, which the extension already supported. Includes the unpublished 1.1.4. | Draft |
| 1.1.4 | 2026-12-21 | Added service worker lifecycle handlers (`onInstalled`, `onStartup`), session state preservation across worker restarts, `async/await` storage and messaging cleanup, `window` source verification on page bridge messages, and fixed repeat capability check. | Not published (in 1.1.5) |
| 1.1.3 | 2026-12-21 | Published Chrome Web Store update with refreshed popup layout, accessibility, motion polish, and synced version detection. | Published |
| 1.1.2 | 2026-12-20 | Published Chrome Web Store update with improved popup layout, localized UI, and connection status checks. | Published |
| 1.1.0 | 2026-12-19 | Added popup status card, update checker, direct installer download, and feedback shortcuts. | Published |
| 1.0.0 | 2026-12-18 | Initial public Chrome Web Store release of YTMusicTaskbar Bridge. | Published |

---

## Review Notes

### Known Issues / Limitations
- Requires the free YTMusicTaskbar Windows desktop app to be installed and running locally for taskbar controls to connect. Without the desktop app, the popup displays a clear status card with a direct download link to GitHub Releases.
- Chrome Enhanced Safe Browsing may show a temporary "not trusted by Enhanced Safe Browsing" notice for newly published extensions until the publisher account builds trust history on Chrome Web Store (typically a few months of clean policy compliance with no broad permissions).
- Packaging note: `CHROMEWEBSTORE.md` lives in the repository root and is excluded from the Chrome Web Store upload ZIP built by `extension/build_extension.ps1`.
