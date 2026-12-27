# Publish YTMusicTaskbar Bridge

The `extension/ytmusic-taskbar-bridge/` folder contains the browser extension source. A packaging script creates a clean ZIP that can be submitted to the Chrome Web Store and Microsoft Edge Add-ons.

## 1. Build the store package

From the repository root, run:

```powershell
powershell -ExecutionPolicy Bypass -File .\extension\build_extension.ps1
```

The package is written to:

```text
dist\YTMusicTaskbar-Bridge-v1.3.0.zip
```

The version in the filename comes from `manifest.json`. The release workflow in GitHub Actions builds it too when it is started by hand (Actions -> Build & Release Installer -> Run workflow).

### What's new in 1.3

1.3.0 is about security. The extension pairs with the widget at the first connection and talks only to that widget afterwards; the popup says when another program answers, and **Pair again** starts over (needed once after the widget was removed and installed again). Messages from ads and other frames in a page are ignored, a tab can report only the site it is on, and artwork is fetched only from the sites' image servers. It still works with widgets up to 2.5.1, which cannot pair. No new permissions, sites, or network requests. It also includes 1.2.1.

To test a copy that did not come from the Chrome Web Store, add its ID (from `chrome://extensions`) as a line to `%APPDATA%\Rainmeter\ytm_dev_extensions.txt`: the widget answers only to the extension from the store and to the IDs in this file.

### What's new in 1.2

1.2.0 redraws the popup in the widget's own look, in dark and light mode. It shows how far the current song or video has played, and the supported sites are one list of checkboxes. Search from the widget now works on a tab that is open but not playing, on Twitch after a change on its side, and on SoundCloud when signed out. No new permissions, sites, or network requests. It also includes everything from 1.1.4 and 1.1.5 (switches for Pandora, Radio Addict, VK and Yandex Music, and state kept when the browser restarts the service worker).

1.2.1 repairs search from the widget: a result opens in the tab that found it, a search that fails says so, and an idle tab no longer clears what is being typed. A site turned off in the popup leaves the widget at once. The popup offers an update of the extension only when the store already has it (before, it followed GitHub, which is days ahead). Checkboxes are easier to see, and keyboard focus and screen reader labels are better.

Compared with 1.0.0:

- The popup shows **Download installer** when the taskbar widget is not found, so new users get the installer in one click.
- The popup shows whether the extension and the widget are up to date, with buttons to update either one.
- **Report a bug**, **Suggest an idea**, and **Get help** open a GitHub form with the version details filled in.
- The popup and the store summary are available in English and Polish.
- A **Rate this extension** link in the popup opens the store's reviews.
- Picture-in-Picture from the widget picks only a tab that is playing, or one paused in the last 5 minutes, so an idle tab no longer opens a random video.

## 2. Submit or update in a browser store

- **Chrome Web Store (published):** [YTMusicTaskbar Bridge](https://chromewebstore.google.com/detail/ytmusictaskbar-bridge/pahklfafaclenfchmekchpddimkffmak) — upload new ZIPs via the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) (Package → Upload new package).
- **Microsoft Edge Add-ons:** [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge) — not used so far; Edge installs the extension from the Chrome Web Store too. This store would give the extension another ID, which the widget does not answer until it is added in `plugins/src/YTMQueue.c` (`EXTENSION_ID`) and `bridge/ytm_auth.mjs`.

The live Chrome Web Store listing URL is configured as the default `ExtStoreUrl` in `installer/YTMusicTaskbar.iss`, so the installer Finish page opens the store listing directly.

## 3. Suggested listing details

The texts below are the same as in `CHROMEWEBSTORE.md`; change both together. Review them against the current extension manifest and each store’s submission rules before submitting.

### Single purpose

> Connects supported media tabs in your browser to the YTMusicTaskbar Windows desktop widget so you can view playback info, manage queues and playlists, and control playback or Picture-in-Picture from the Windows taskbar.

### Permission justifications

- **`storage`:** Saves the user's preferences locally in the browser (which supported media sites are enabled, artist name cleanup toggle, desktop-player priority, and a 6-hour cache of the latest GitHub release version for the popup's update indicator), keeps the key by which the extension recognizes the widget on this PC, and preserves the active site and Picture-in-Picture status across background worker restarts.
- **Host permissions:** The service worker fetches artwork thumbnails from supported media platforms’ image CDNs, resizes them locally with `OffscreenCanvas`, and passes them to the desktop widget over localhost. It does not send requests to a YTMusicTaskbar analytics or backend service.
- **Content scripts:** Run only on the supported media player sites listed in `manifest.json`. They read playback state and pass playback controls between the page and the local desktop widget.
- **Remote code:** No. JavaScript is included in the extension package.
- **Popup requests (no extra permission):** The popup reads the newest release version from the public GitHub API (`api.github.com`, which allows cross-origin requests) and the installed widget version from the desktop app at `ws://127.0.0.1:26539/ext`. Neither request carries playback or personal data.

### Privacy disclosures

- **Privacy policy:** `https://github.com/marcinbuk/YTMusicTaskbar/blob/main/PRIVACY.md`
- **Data use:** Describe the current implementation accurately in the store’s questionnaire. The project does not collect user data for an analytics or backend service; the extension reads playback state on supported sites and communicates with the local widget.
- **Certifications:** Complete the store’s current certification questions according to the extension’s actual data practices.

### Store assets

- **Icon:** `extension/ytmusic-taskbar-bridge/icons/icon-128.png`
- **Screenshots:** Use real pictures of the widget and the popup, with lyrics blurred, and replace them when the popup changes. Use the dimensions and formats requested by the store at submission time (Chrome Web Store: 1280×800 or 640×400, up to 5).
- **Video:** The Chrome Web Store takes a YouTube link for the promo video, not a file. Upload the recording to YouTube (Public or Unlisted) and paste its link in the listing.
