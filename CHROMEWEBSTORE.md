# Chrome Web Store Listing — YTMusicTaskbar Bridge

> Last Updated: 2026-12-27

## Store Listing

**Extension Name**
YTMusicTaskbar Bridge

**Short Description**
Control YouTube, Spotify, Twitch, Kick & more from the Windows taskbar: see what's playing, play/pause, skip, seek and open PiP.

**Detailed Description**
See what's playing in your browser on the Windows taskbar, and control it from there.

YTMusicTaskbar Bridge connects the media playing in your browser to the free YTMusicTaskbar widget for Windows 10 and 11, so you don't have to look for the right tab.

What you get
• Title, artist and progress on your taskbar, from YouTube Music, YouTube, Spotify and other music and video sites.
• Play, pause, skip, seek and volume without leaving your game, document or call.
• Picture-in-Picture from the taskbar: keep a video or stream in a small window while you work.
• Music that waits: the YouTube Music app pauses when a video or stream starts and comes back when it ends.
• Queues and playlists in a popup above the taskbar, with search.
• Live lyrics for YouTube Music songs: hover over the title to see the line being sung.
• Album art as your wallpaper while music plays. You can turn it off.

New in 1.3
• The extension and the widget recognize each other, so another program can't pose as the widget.
• Ads and other frames inside a page can't control your player.
• YouTube players inside other pages follow the YouTube switch in the popup.

Get started
1. Add this extension.
2. Click its icon and press Download installer.
3. Run the installer. The widget appears on your taskbar and the extension connects by itself.

Privacy
• What you play stays on your PC. The extension passes it only to the widget, on 127.0.0.1.
• No account, no ads, no tracking, no analytics.
• It runs only on the media sites it supports and can't read other pages.
• Free and open source under the MIT license: github.com/marcinbuk/YTMusicTaskbar

Requires Windows 10 or 11 (64-bit) and the free YTMusicTaskbar app. Works in Google Chrome and Microsoft Edge.

Found a problem? Use "Report a bug" in the extension's popup. If you like it, a rating here helps other people find it.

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
| Store Icon [REQUIRED] | 128×128 PNG | Ready | `extension/ytmusic-taskbar-bridge/icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 | Ready | `store-1-taskbar-en.png` |
| Screenshot 2 | 1280×800 | Ready | `store-2-lyrics-en.png` |
| Screenshot 3 | 1280×800 | Ready | `store-3-download-en.png` |
| Screenshot 4 | 1280×800 | Ready | `store-4-versions-en.png` |
| Small Promo Tile | 440×280 | Ready | `promo-tile-440x280.png` |
| Marquee Promo Tile | 1400×560 | Ready | `promo-marquee-1400x560.png` |

### Screenshot Notes
- Screenshot 1: the Windows 11 taskbar with the widget and the song card above it.
- Screenshot 2: the song card up close. The lyrics are blurred for copyright.
- Screenshot 3: the popup when the taskbar widget is not installed yet, with **Download installer**.
- Screenshot 4: the popup's site switches, versions and help buttons.

### Listing Rules
- Name at most a few services in the description, inside a sentence. The store rejected 1.1.1 as keyword spam ("Yellow Argon") for a list of 11 supported sites.

---

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | permissions | Saves the user's preferences locally in the browser (which supported media sites are enabled, artist name cleanup toggle, desktop-player priority, and a 6-hour cache of the latest GitHub release version for the popup's update indicator), keeps the key by which the extension recognizes the widget on this PC, and preserves the active site and Picture-in-Picture status across background worker restarts. |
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
| 1.3.0 | 2026-12-27 | Security: the extension pairs with the widget at the first connection and talks only to that widget afterwards; the popup says when another program answers. Messages from ads and other frames in a page are ignored, a tab can report only the site it is on, and artwork is fetched only from the sites' image servers. Works with older widgets too. No new permissions. Includes 1.2.1. | GitHub release v2.6.0 |
| 1.2.1 | 2026-12-22 | Search from the widget: a result opens in the tab that found it, a search that fails says so, and an idle tab no longer clears what is being typed. A site turned off leaves the widget at once. The popup offers an extension update only when the store already has it. Checkboxes are easier to see, and keyboard focus and screen reader labels are better. No new permissions. Includes 1.2.0. | Published |
| 1.2.0 | 2026-12-22 | Popup redrawn in the widget's look for dark and light mode: progress of the current song or video, supported sites as one list of checkboxes, shorter texts. Search from the widget fixed for tabs that are not playing, Twitch, and SoundCloud when signed out. No new permissions. Includes 1.1.5 and 1.1.4. | GitHub release v2.5.0 (in 1.2.1) |
| 1.1.5 | 2026-12-21 | Popup on/off switches for Pandora, Radio Addict, VK and Yandex Music, which the extension already supported. Includes the unpublished 1.1.4. | Not published (in 1.2.0) |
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
