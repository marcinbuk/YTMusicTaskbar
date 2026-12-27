# Third-Party Notices & Dependencies

YTMusicTaskbar integrates with or builds upon the following third-party open-source projects:

1. **WebNowPlaying-Rainmeter (`WebNowPlaying.dll`, x64)**
   - Repository: https://github.com/keifufu/WebNowPlaying-Rainmeter
   - License: MIT License (Copyright keifufu & tjhrulz)
   - Note: Required by `skin/@Resources/Sources.inc`. Bundled in the installer (`YTMusicTaskbar-Setup-v*.exe`), never downloaded. The file and its license are in `installer/third_party/WebNowPlaying/`; the README there says how it differs from the official download. Must match Rainmeter's architecture (64-bit x64).

2. **WebNowPlaying-Redux (Browser Adapter Base)**
   - Repository: https://github.com/keifufu/WebNowPlaying-Redux
   - License: MIT License (Copyright keifufu)
   - Note: `extension/ytmusic-taskbar-bridge/` is based in part on WebNowPlaying-Redux with scoped permissions (no `*://*/*`), custom queues/playlists/search, Twitch/Kick live streams, and Picture-in-Picture extensions.

3. **Rainmeter Plugin SDK (`RainmeterAPI.h`)**
   - Repository: https://github.com/rainmeter/rainmeter-plugin-sdk
   - License: GNU General Public License v2 / Rainmeter SDK headers.

4. **Pear Desktop / YouTube Music Desktop App (`th-ch.YouTubeMusic`)**
   - Repository: https://github.com/th-ch/youtube-music
   - License: MIT License
   - Note: Installed via official `winget` package when selected; patched locally on-device by `bridge/patch_pear_asar.mjs` with automatic `.orig` backup and `--restore` support on uninstall.

5. **Optional Kodi Ecosystem Addons** (only when the user selects the Kodi / Elementum components; Kodi comes from `winget`, the add-ons come in fixed versions with a known SHA-256 from GitHub and Kodi's own server):
   - **Kodi** (`XBMCFoundation.Kodi`, GPLv2) — https://kodi.tv/
   - **Elementum** (`elgatito/plugin.video.elementum`, GPLv3) — https://github.com/elgatito/plugin.video.elementum
   - **Elementum Burst** (`elgatito/script.elementum.burst`) — https://github.com/elgatito/script.elementum.burst
   - **ElementumOrg Repository** (`ElementumOrg/repository.elementumorg`) — https://github.com/ElementumOrg/repository.elementumorg
   - **TMDb Helper** (`jurialmunkey/plugin.video.themoviedb.helper`, GPLv3) — https://github.com/jurialmunkey/plugin.video.themoviedb.helper
