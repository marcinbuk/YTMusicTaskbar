# Privacy Policy — YTMusicTaskbar Bridge

**Last updated:** December 2026

## Summary

**YTMusicTaskbar Bridge does not collect, store, sell, or transmit any personal data to any external or third-party server.**

All media metadata, playback commands, queue items, playlist lists, and Picture-in-Picture signals stay strictly on your local computer between your browser and the local YTMusicTaskbar desktop widget via `127.0.0.1` (localhost) WebSocket connections (ports `8974` and `8975`).

## Data Processed Locally

While you browse supported media websites (such as YouTube, YouTube Music, Spotify, SoundCloud, Twitch, Kick, Netflix, Apple Music, Deezer, Tidal, Bandcamp, Pandora, Radio Addict, VK, and Yandex Music), the extension reads only the media playback state needed to render and control the desktop taskbar widget:

- Track/video title, artist/channel name, album, playback state, elapsed time, duration, volume, like/shuffle/repeat status.
- Current playback queue, user playlists, liked items, and live channel lists displayed in the desktop widget popup.
- Album/video thumbnail images fetched from the respective media platform CDN and resized locally into 64×64 thumbnails for the local taskbar widget.

This data is processed transiently in browser memory and sent **only** to `ws://127.0.0.1:8974` and `ws://127.0.0.1:8975` on your own Windows PC. It is never uploaded to any remote server.

## Local Storage

The extension uses `chrome.storage.local` exclusively to remember your extension preferences (enabled/disabled media sites, artist-name cleanup toggle, desktop player priority). These settings never leave your browser profile.

## Third-Party Services & Analytics

- **Zero analytics or telemetry**
- **Zero ads or trackers**
- **Zero remote code execution**
- **Zero account creation or cloud sync**

## Contact & Source Code

The complete source code is publicly auditable at:
https://github.com/marcinbuk/YTMusicTaskbar

For questions or privacy requests, open an issue in the GitHub repository above.

---

# Polityka prywatności — YTMusicTaskbar Bridge (PL)

Rozszerzenie **YTMusicTaskbar Bridge** nie zbiera, nie przesyła ani nie sprzedaje żadnych danych osobowych na zewnętrzne serwery. Cała komunikacja odbywa się wyłącznie lokalnie na komputerze użytkownika (`127.0.0.1`, porty `8974` i `8975`) między przeglądarką a lokalnym widżetem YTMusicTaskbar. Ustawienia rozszerzenia (włączone serwisy, czyszczenie nazw wykonawców) zapisywane są wyłącznie lokalnie w `chrome.storage.local`. Brak telemetrii, reklam i zewnętrznych skryptów.
