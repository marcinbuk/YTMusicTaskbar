# Publikacja rozszerzenia YTMusicTaskbar Bridge (Chrome Web Store i Microsoft Edge Add-ons)

Folder `extension/ytmusic-taskbar-bridge/` jest przygotowany bezpośrednio do publikacji w obu sklepach z jednego archiwum `.zip`.

## 1. Zbudowanie paczki `.zip`

Uruchom w PowerShell z katalogu repozytorium:

```powershell
powershell -ExecutionPolicy Bypass -File .\extension\build_extension.ps1
```

Gotowa paczka pojawi się w:
`dist\YTMusicTaskbar-Bridge-v1.0.0.zip`

*(Paczka jest też budowana automatycznie przez GitHub Actions przy każdym tagu `v*` i dołączana do GitHub Release.)*

## 2. Gdzie opublikować

1. **Microsoft Edge Add-ons** (darmowe — **0 USD**):
   - https://partner.microsoft.com/dashboard/microsoftedge
   - Zaloguj się kontem Microsoft → zarejestruj bezpłatne konto dewelopera → **New extension** → wgraj `YTMusicTaskbar-Bridge-v1.0.0.zip`.
2. **Chrome Web Store** (jednorazowa opłata rejestracyjna Google — **5 USD**):
   - https://chrome.google.com/webstore/devconsole
   - Zarejestruj konto dewelopera → **New Item** → wgraj `YTMusicTaskbar-Bridge-v1.0.0.zip`.

> Po opublikowaniu rozszerzenia w Chrome Web Store i/lub Edge Add-ons możesz wkleić jego URL w pliku `installer/YTMusicTaskbar.iss` (stała `ExtStoreUrl`), aby instalator `.exe` otwierał stronę sklepu jednym kliknięciem na końcu instalacji.

## 3. Gotowe teksty do formularza sklepu (kopiuj-wklej)

### Single Purpose (Jeden cel rozszerzenia)
> Connects supported browser media tabs (YouTube, YouTube Music, Spotify, SoundCloud, Twitch, Kick, Netflix, Apple Music, Deezer, Tidal, Bandcamp) to the local YTMusicTaskbar Windows desktop widget over localhost (127.0.0.1) for taskbar playback controls, track queues, playlists, and Picture-in-Picture toggling.

### Permission Justifications (Uzasadnienia uprawnień)

- **`storage`**:
  > Used strictly with `chrome.storage.local` to save user preferences (enabled/disabled supported media sites, artist-name cleanup, and desktop player priority).
- **Host permissions (`host_permissions`)**:
  > Used exclusively by the background service worker to fetch track/video/stream artwork thumbnails from the supported media platforms' official image CDNs, resize them locally to 64×64 thumbnails via OffscreenCanvas, and send them over localhost (`127.0.0.1`) to the YTMusicTaskbar Windows desktop widget. No requests are sent to any third-party analytics or backend servers.
- **Content scripts (`content_scripts`)**:
  > Injected only on the explicitly listed supported media player websites to read current playback state (title, artist, progress, queue, playlists) and forward play/pause/skip/volume/Picture-in-Picture commands from the local desktop taskbar widget.
- **Are you using remote code?**
  > **No, I am not using remote code.** All JavaScript is bundled inside the extension package.

### Privacy Practices (Zakładka prywatności)
- **Privacy Policy URL**:
  `https://github.com/marcinbuk/YTMusicTaskbar/blob/main/PRIVACY.md`
- **Data usage**:
  Do NOT check any personal data collection checkboxes (all data is processed locally in memory and transmitted only over `127.0.0.1` localhost to the user's desktop widget).
- **Certifications**:
  Check all 3 Google certification boxes (no sale of user data, no unrelated use, no creditworthiness/lending use).

### Wymagane grafiki w panelu sklepu
- **Store icon (128×128 PNG)**: gotowy plik `extension/ytmusic-taskbar-bridge/icons/icon-128.png`.
- **Zrzuty ekranu (1280×800 PNG)**: zrób 1–2 zrzuty ekranu paska zadań z widżetem + otwartą kolejką oraz okienkiem popup rozszerzenia.
