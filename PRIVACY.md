# Privacy Policy

**YTMusicTaskbar and YTMusicTaskbar Bridge**
Last updated: 2026-12-27

## 1. No telemetry

YTMusicTaskbar and its browser extension run on your computer. The widget and extension exchange playback data through localhost (`127.0.0.1`). This project does not collect, track, or sell personal data, browsing history, passwords, or sign-in credentials. It does not operate an account or analytics service.

## 2. Browser extension permissions

The YTMusicTaskbar Bridge extension runs only on the media sites listed in its manifest: YouTube, YouTube Music, Spotify, SoundCloud, Twitch, Kick, Netflix, Apple Music, Deezer, Tidal, Bandcamp, Pandora, Radio Addict, VK, and Yandex Music. The manifest lists the two Yandex Music domains separately. The extension does not request broad access such as `<all_urls>` or `*://*/*`.

The extension reads playback information on those sites so the widget can show the current track or video and control playback, queues, and playlists. It uses `chrome.storage.local` for preferences and for a key by which it recognizes the widget on your PC, so that no other program gets this information. Its background service worker can fetch artwork thumbnails from the media platforms’ image CDNs; it resizes those images locally and passes them to the widget over localhost. It communicates with the desktop app on `127.0.0.1:8974` and `127.0.0.1:8975`. It does not send data to a YTMusicTaskbar analytics or backend service.

When you open the extension’s popup, it reads the installed widget version from the desktop app on `127.0.0.1:26539` and asks the public GitHub API for the newest release version. That request contains no playback data. **Download installer** opens the installer file from GitHub Releases. **Report a bug**, **Suggest an idea**, and **Get help** open a GitHub issue form filled in with the extension and widget versions, browser and Windows versions, whether the widget is connected, the name of the active media site, and the interface language. Nothing is sent until you review the form and submit it yourself.

## 3. Optional network connections

- **Updates:** When automatic updates are enabled, the app checks GitHub Releases about every 12 hours, or when you request a manual check. It downloads release metadata from the public GitHub API and verifies the installer’s SHA-256 checksum before running it. Set `AutoUpdate=Off` in `Settings.inc` to disable automatic checks.
- **Song lyrics:** While YouTube Music plays, the widget asks YouTube Music for the lyrics of the current song by its video ID. If YouTube Music has no timed lyrics for it, the widget sends the song title, artist, album, and length to [LRCLIB](https://lrclib.net). Lyrics are saved on your PC in `%APPDATA%\Rainmeter\ytm_lyrics`. Set `LyricsLrclib=0` in `Settings.inc` to skip LRCLIB, or `Lyrics=0` to turn lyrics off.
- **Playback artwork:** When enabled, the widget uses album art or a supported video thumbnail from the active media source as your Windows wallpaper. Image data is handled locally by the widget and browser extension.
- **Kodi add-ons:** If you choose Elementum in the installer, it downloads fixed versions of the add-ons from GitHub and from Kodi’s own server, and checks each file before Kodi gets it.
- **Diagnostic reports:** **Report a bug or send logs** is optional and runs only when you start it. The tool removes the Windows user name, the `TmdbApiKey` value, the wallpaper folder path, and detected tokens or passwords from its diagnostic output. It saves a ZIP on your Desktop and opens a GitHub issue form. Nothing is submitted until you review the form and click **Create** or **Submit**.

## 4. Questions

For privacy questions, open an issue on [GitHub](https://github.com/marcinbuk/YTMusicTaskbar/issues).
