# Publish YTMusicTaskbar Bridge

The `extension/ytmusic-taskbar-bridge/` folder contains the browser extension source. A packaging script creates a clean ZIP that can be submitted to the Chrome Web Store and Microsoft Edge Add-ons.

## 1. Build the store package

From the repository root, run:

```powershell
powershell -ExecutionPolicy Bypass -File .\extension\build_extension.ps1
```

The package is written to:

```text
dist\YTMusicTaskbar-Bridge-v1.0.1.zip
```

The version in the filename comes from `manifest.json`. GitHub Actions also builds the extension ZIP when a `v*` release tag is pushed.

## 2. Submit or update in a browser store

- **Chrome Web Store (published):** [YTMusicTaskbar Bridge](https://chromewebstore.google.com/detail/ytmusictaskbar-bridge/pahklfafaclenfchmekchpddimkffmak) — upload new ZIPs via the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) (Package → Upload new package).
- **Microsoft Edge Add-ons:** [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge)

The live Chrome Web Store listing URL is configured as the default `ExtStoreUrl` in `installer/YTMusicTaskbar.iss`, so the installer Finish page opens the store listing directly.

## 3. Suggested listing details

Use the following copy as a starting point. Review it against the current extension manifest and each store’s submission rules before submitting.

### Single purpose

> Connects supported browser media players to the YTMusicTaskbar Windows widget over localhost (`127.0.0.1`) so you can control playback and use queues, playlists, search, and Picture-in-Picture features from your taskbar.

### Permission justifications

- **`storage`:** Saves your local preferences, including which supported sites are enabled, artist-name cleanup, and desktop player priority.
- **Host permissions:** The service worker fetches artwork thumbnails from supported media platforms’ image CDNs, resizes them locally with `OffscreenCanvas`, and passes them to the desktop widget over localhost. It does not send requests to a YTMusicTaskbar analytics or backend service.
- **Content scripts:** Run only on the supported media player sites listed in `manifest.json`. They read playback state and pass playback controls between the page and the local desktop widget.
- **Remote code:** No. JavaScript is included in the extension package.

### Privacy disclosures

- **Privacy policy:** `https://github.com/marcinbuk/YTMusicTaskbar/blob/main/PRIVACY.md`
- **Data use:** Describe the current implementation accurately in the store’s questionnaire. The project does not collect user data for an analytics or backend service; the extension reads playback state on supported sites and communicates with the local widget.
- **Certifications:** Complete the store’s current certification questions according to the extension’s actual data practices.

### Store assets

- **Icon:** `extension/ytmusic-taskbar-bridge/icons/icon-128.png`
- **Screenshots:** Capture the real widget, its queue, and the extension popup. Use the dimensions and formats requested by the store at submission time.
