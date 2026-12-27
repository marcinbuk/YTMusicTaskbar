# Clean Windows Pre-Release QA Checklist

Automated tests cover the bridge, native plugins, updater, bug reporter, extension sites/search, version consistency, and Kodi migration on temporary directories. Before cutting a public GitHub release, run through this manual checklist on a clean 64-bit Windows 10 or 11 machine (Windows Sandbox or a clean VM) plus one real upgrade test.

---

## 0. Automated Pre-Flight Gate

Run locally (or confirm the GitHub Actions **CI** workflow is green on the target commit):

- [ ] `powershell -ExecutionPolicy Bypass -File .\tools\sync_version.ps1 -Check` prints `VERSION SYNC OK`
- [ ] `node --test "tests/*.test.mjs"` passes (every suite, with `$env:YTM_TEST_WINDOWS = '1'` set)
- [ ] All PowerShell test suites pass (`updater`, `report_bug`, `kodi_migration`, `admin_helper`, `taskbartop_plugin`, `wallpaper_plugin`, `queue_plugin`)
- [ ] The CI step **Install, update and uninstall** is green: it installs the last release, updates it silently to this version and removes it, also with Kodi and after an old installation for all users (`tests\installer.tests.ps1`; on other computers it skips itself)
- [ ] On the maintainer's PC: `.\tools\sync_live_to_repo.ps1 -Mode Check` prints `PARITY OK` and `.\tools\verify_desktop.ps1` passes
- [ ] Built artifacts exist in `dist/`: `YTMusicTaskbar-Setup-v<ver>.exe`, `YTMusicTaskbar-Bridge-v<ext>.zip`, `script.ytmusictaskbar.pip-<kodi>.zip`, and `SHA256SUMS.txt` matches every file
- [ ] **Add-ons by other authors:** look for newer versions of the ones in `$upstreamAddons` (`installer\install_kodi_stack.ps1`). A new version needs its new address and the SHA-256 of a file that you have looked into
- [ ] **WebNowPlaying.dll** in `installer\third_party\WebNowPlaying\` is the one described in the README there (the installer does not compile with another one)

### Signature

The updater on people's computers installs a release only when `SHA256SUMS.txt.sig` fits a key in `$releaseKeys` (`bridge\ytm_updater.ps1`). While that list is empty, there is nothing to sign.

- [ ] Once, on the maintainer's computer: `installer\new_release_key.ps1 -Backup <file>` makes the key. Keep the backup file and its passphrase away from this computer and from GitHub: without the key **and** the backup, everybody has to install the next version by hand
- [ ] For every release after that: `installer\sign_release.ps1 -Dist <folder with the three files>` writes `SHA256SUMS.txt` and `SHA256SUMS.txt.sig`. Attach **both** before publishing. Nobody gets a release without them, and no error shows up anywhere
- [ ] The workflow **Build & Release Installer** makes only a draft. Download its files, sign them as above, replace `SHA256SUMS.txt`, add the `.sig` and publish the draft by hand

---

## 1. Clean Install From Scratch (Fresh Windows 10 / 11)

Environment: clean Windows user profile with **no** Rainmeter, Node.js, YouTube Music (Pear Desktop), or Kodi preinstalled.

- [ ] Run `YTMusicTaskbar-Setup-v<ver>.exe` as a standard (non-admin) user
- [ ] **Component defaults:** `core`, `deps`, `pear`, `autostart` are checked; `kodi` and `kodi\elementum` are **unchecked** automatically when `%APPDATA%\Kodi` does not exist
- [ ] **Wallpaper wizard page:** defaults to `Ambient`; selecting another mode (e.g. `Center` or `Off`) writes that exact `WallpaperMode` into `Settings.inc` (preserving UTF-16 LE BOM)
- [ ] **Prerequisites & patching:** installer installs Rainmeter, Node.js, and YouTube Music (Pear Desktop) via `winget`, bundles `WebNowPlaying.dll`, and patches `app.asar` (check `%LOCALAPPDATA%\YTMusicTaskbar\logs\install.log` for zero unexpected errors)
- [ ] **First-run sign-in & no autoplay:** YouTube Music opens once for Google sign-in; after closing the window, playback does **not** start unexpectedly on its own, and the widget does not show a fake playing state stuck at `0:00`
- [ ] **Taskbar widget geometry:** widget activates on the taskbar, stays visible above the taskbar without overlapping the clock/tray, and renders crisply at 100%, 125%, and 150% DPI scaling
- [ ] **Autostart:** `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\YTMusicPearBridge.vbs` exists; after signing out and back in, both the widget and background bridge come up cleanly
- [ ] **Core playback:** Play/Pause, Next/Previous, Like/Dislike, Shuffle on/off (restores original order), Volume popup, Queue popup (Up Next / Playlists / Liked / Search / drag-to-reorder), and Lyrics hover tooltip work
- [ ] **Wallpaper sync:** cover art appears on desktop during playback and restores the user's original Windows wallpaper (or solid color / Spotlight / slideshow) immediately on pause or stop

---

## 2. Upgrade Over an Existing Installation

Environment: a Windows machine with the **previous released version** installed, customized user files, and optionally the legacy Kodi add-on (`script.obrazwobrazie`) or current `script.ytmusictaskbar.pip`.

- [ ] **Pre-upgrade state recorded:** custom values in `Settings.inc` (e.g. `WallpaperMode`, `AutoUpdate`, `TmdbApiKey`), custom `Local.inc`, and Kodi PiP settings (`settings.xml`) + custom dragged window position (`okienko.json`)
- [ ] **Interactive upgrade:** run the new `YTMusicTaskbar-Setup-v<ver>.exe` over the existing install; verify the installer remembers previously selected components (does not unexpectedly enable Kodi if it was unchecked) and pre-selects the current `WallpaperMode`
- [ ] **Silent updater path:** verify `ytm_updater.ps1 -Mode Auto` defers while music is playing or a fullscreen app/game is active, verifies `SHA256SUMS.txt` (and its signature, when there is a key), and upgrades cleanly with `/VERYSILENT /NORESTART /SUPPRESSMSGBOXES` when idle
- [ ] **Silent update keeps the user's choices:** what was closed, turned off or removed before the update (YouTube Music, its start at sign-in, Rainmeter, the bridge at startup) is still so afterwards
- [ ] **Running administrator helper:** a silent update finishes while `YTMHotkeys.exe` runs as administrator (task `YTMusicHotkeysAdmin`). When the helper has changed since, the widget asks once whether to replace it, then Windows asks for permission; afterwards Page Up and Page Down work in a game that runs as administrator
- [ ] **User files preserved:** `Settings.inc` and `Local.inc` retain all custom values and UTF-16 LE encoding
- [ ] **Old plugin DLL cleanup:** previous DLL versions listed under `[InstallDelete]` in `installer/YTMusicTaskbar.iss` are removed from `%APPDATA%\Rainmeter\Plugins\`, and Rainmeter loads only the current DLLs named in `version.json`
- [ ] **Version reported accurately:** `%APPDATA%\Rainmeter\version.json` and `%LOCALAPPDATA%\YTMusicTaskbar\version.json` show the new version; **Check for updates** reports up to date (no update loop)
- [ ] **Kodi PiP upgrade / migration (if installed):** `settings.xml` and `okienko.json` (remembered PiP window size & corner/position) survive intact; if upgrading from `script.obrazwobrazie`, the old add-on is disabled/removed and `keymaps\obrazwobrazie.xml` is replaced by `ytmusictaskbar_pip.xml`
- [ ] **Kodi's remote control:** after an update from a PC where v2.3.0 had opened it to the network, **Allow remote control from applications on other systems** is off, and it stays on when somebody turns it on again

---

## 3. Sleep / Hibernate & Wake Recovery

- [ ] **Sleep while paused:** put the PC to sleep for at least 60 seconds, wake it, and click Play on the widget — playback starts without restarting Rainmeter or the bridge
- [ ] **Sleep while playing:** put the PC to sleep during playback, wake it, and verify the bridge reconnects to Pear Desktop and Rainmeter automatically (no frozen cover, stale progress bar, or runaway elapsed timer)
- [ ] **Taskbar Z-order & fullscreen hiding:** after wake, the widget remains visible on top of the taskbar, hides cleanly when entering a fullscreen video or game, and reappears immediately on exit (and stays visible while taking a screenshot or screen recording with Snipping Tool)
- [ ] **Wallpaper after wake:** pausing or stopping after wake restores the original Windows wallpaper cleanly

---

## 4. Browser Extension ↔ Widget Connection

Test with `YTMusicTaskbar Bridge` (either Chrome Web Store package or unpacked from `dist\YTMusicTaskbar-Bridge-v<ext>.zip`) in Chrome and/or Edge.

- [ ] **Local ports connected:** opening the extension popup shows green **Connected** for both **Taskbar widget (`:8974`)** and **Queue, playlists & PiP (`:8975`)**. An unpacked copy has another ID: write it into `%APPDATA%\Rainmeter\ytm_dev_extensions.txt` first
- [ ] **Pairing:** after deleting `%APPDATA%\Rainmeter\.bridge_token` and restarting the widget, the popup says that another program answers and **Pair again** connects it. The version of the extension that the store still offers works with the new widget, and the new extension with the last released widget
- [ ] **Version handshake (`ws://127.0.0.1:26539/ext`):** popup displays matching extension and widget versions with **Up to date** (no false "Update available" badge)
- [ ] **Missing desktop app state:** with Rainmeter/bridge stopped, popup cleanly shows the **Taskbar widget not found** card with **Download installer** and recovers when clicking **Reconnect** after restarting the app
- [ ] **Media playback & sync:** test at least YouTube, Spotify (or SoundCloud), and Twitch/Kick — title, artist, cover art, progress bar, play/pause, skip, and seek stay in sync with the taskbar widget, and YouTube Music pauses automatically when a browser video/stream starts
- [ ] **Queue, search & browser PiP:** opening the widget Queue popup shows the active site's queue/playlists; widget Search finds results on an open tab; clicking the PiP button toggles Picture-in-Picture on video tabs (and PiP button stays hidden for audio-only music players)
- [ ] **Popup UI & theme:** check both Windows Dark and Light mode, keyboard tab/focus visibility, site checkboxes persisting across popup reopen and service worker restart, and **Report a bug** / **Suggest an idea** links pre-filling versions

---

## 5. Uninstall Sanity Check

- [ ] Uninstall via **Windows Settings → Apps → Installed apps → YTMusicTaskbar → Uninstall**
- [ ] Running bridge/hotkeys stop cleanly, `Startup\YTMusicPearBridge.vbs` is removed, and the user's original Windows wallpaper is restored if playback was active
- [ ] **Administrator helper, if it was set up:** uninstalling asks for permission once and removes the task `YTMusicHotkeysAdmin` and the folder `%ProgramFiles%\YTMusicTaskbar`
- [ ] **Kodi, if it was set up:** the PiP add-on is gone, and remote control and unknown sources are as they were before the installation
- [ ] **YouTube Music:** it starts without the widget's changes, and its own updates are on again
- [ ] Re-running `ytm_report_bug.ps1 -DryRun` before uninstall verifies diagnostic ZIP redacts user account name, `TmdbApiKey`, tokens, and cookies
