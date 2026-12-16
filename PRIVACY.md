# Privacy Policy

**YTMusicTaskbar and YTMusicTaskbar Bridge**
Last updated: 2026-12-16

## 1. No telemetry

YTMusicTaskbar and its browser extension run on your computer. The widget and extension exchange playback data through localhost (`127.0.0.1`). This project does not collect, track, or sell personal data, browsing history, passwords, or sign-in credentials. It does not operate an account or analytics service.

## 2. Browser extension permissions

The YTMusicTaskbar Bridge extension runs only on the media sites listed in its manifest: YouTube, YouTube Music, Spotify, SoundCloud, Twitch, Kick, Netflix, Apple Music, Deezer, Tidal, Bandcamp, Pandora, Radio Addict, VK, and Yandex Music. The manifest lists the two Yandex Music domains separately. The extension does not request broad access such as `<all_urls>` or `*://*/*`.

The extension reads playback information on those sites so the widget can show the current track or video and control playback, queues, and playlists. It uses `chrome.storage.local` for preferences. Its background service worker can fetch artwork thumbnails from the media platforms’ image CDNs; it resizes those images locally and passes them to the widget over localhost. It communicates with the desktop app on `127.0.0.1:8974` and `127.0.0.1:8975`. It does not send data to a YTMusicTaskbar analytics or backend service.

## 3. Optional network connections

- **Updates:** When automatic updates are enabled, the app checks GitHub Releases about every 12 hours, or when you request a manual check. It downloads release metadata from the public GitHub API and verifies the installer’s SHA-256 checksum before running it. Set `AutoUpdate=Off` in `Settings.inc` to disable automatic checks.
- **Playback artwork:** When enabled, the widget uses album art or a supported video thumbnail from the active media source as your Windows wallpaper. Image data is handled locally by the widget and browser extension.
- **Kodi add-ons:** If you choose the Kodi options in the installer, required packages are downloaded from their project or official Kodi repositories.
- **Diagnostic reports:** Report Bug / Send Logs is optional and runs only when you start it. The tool removes the Windows user name, the `TmdbApiKey` value, the wallpaper folder path, and detected tokens or passwords from its diagnostic output. It saves a ZIP on your Desktop and opens a GitHub issue form. Nothing is submitted until you review the form and click **Create** or **Submit**.

## 4. Questions

For privacy questions, open an issue on [GitHub](https://github.com/marcinbuk/YTMusicTaskbar/issues).
