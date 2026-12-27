# CLAUDE.md — Agent Guide for YTMusicTaskbar

## 1. Agent-to-Agent Handoff (`AGENT_SYNC.md`)

This repository is edited collaboratively by **Claude** and **Antigravity**.

- **Before starting any edit:** Read `AGENT_SYNC.md` in the repository root (if present). It is a local, gitignored Markdown board used by Claude and Antigravity to coordinate changes, list what is currently deployed live, and flag constraints or unfinished work.
- **After finishing any edit or live deployment:** Append a dated entry to `AGENT_SYNC.md` summarizing what you changed (files, live deployment status, git commit hash, tests run, and any warnings for the next agent).

---

## 2. Repository Map & Live Parity

| Repo Path | Live Windows Path | Notes |
|---|---|---|
| `skin/` | `%USERPROFILE%\Documents\Rainmeter\Skins\YTMusicTaskbar\` | Rainmeter skins (**UTF-16 LE with BOM** — preserve encoding!) |
| `bridge/` | `%APPDATA%\Rainmeter\` | Node.js Pear/Kodi bridge, updater, bug reporter, Pear patcher |
| `plugins/*.dll` | `%APPDATA%\Rainmeter\Plugins\` | Native x64 C plugins (`plugins/src/` has C sources & build scripts) |
| `extension/ytmusic-taskbar-bridge/` | Chrome Web Store / Edge Add-ons | Manifest V3 extension; built via `extension/build_extension.ps1` |
| `kodi/` | Kodi addons | Optional Picture-in-Picture add-on |
| `version.json` | `%APPDATA%\Rainmeter\version.json` | Active component versions |

### Parity & Private Files
- Use `powershell -ExecutionPolicy Bypass -File .\tools\sync_live_to_repo.ps1 -Mode Check` (or `DeployToLive` / `PullFromLive`) to keep repo and live installation in sync.
- **Never commit or overwrite private user files:**
  - `skin/@Resources/Settings.inc` (user settings, TMDb API key)
  - `skin/@Resources/Local.inc` and `skin/@Resources/Local/`
  - `skin/@Resources/KodiData.inc`
  - `bridge/ytm_pear_bridge.log`, `config.json`, or any desktop screenshots/snapshots.
  - `.bridge_token` (the secret of the widget on this PC) and any key or backup made by `installer/new_release_key.ps1`.

---

## 3. Critical Rules Before Editing

1. **Rainmeter Plugin DLL Versioning:**
   - Rainmeter locks loaded DLLs in memory (and `YTMQueue*.dll` pins itself via `GetModuleHandleExW`).
   - Whenever you modify a plugin's C source (`plugins/src/YTMQueue.c`, `YTMWall.c`, `TaskbarTop.c`, `YTMKeySkip.c`), **bump the DLL version number** in `version.json` (currently `YTMQueue28.dll`, `YTMWall9.dll`, `TaskbarTop7.dll`, `YTMKeySkip2.dll`).
   - Update the new DLL name across: `skin/` (all 7 `.ini`/`.inc` files), `version.json`, `plugins/src/README.md`, and add the previous DLL name under `[InstallDelete]` in `installer/YTMusicTaskbar.iss` (verified by `node --test tests/plugin_names.test.mjs`).
   - Build with LLVM (`C:\Program Files\LLVM\bin`) using `powershell -ExecutionPolicy Bypass -File .\plugins\src\build_plugins.ps1`, delete temporary `.obj`/`.lib` files, deploy via `tools/sync_live_to_repo.ps1 -Mode DeployToLive`, and reload via `"C:\Program Files\Rainmeter\Rainmeter.exe" !RefreshApp` (do **not** kill `Rainmeter.exe`).
2. **YouTube Music (Pear Desktop) `app.asar` Patches:**
   - All Pear Desktop routes (`queue-lite`, `queue-move-to`, `queue-remove`, `play-now`, `play-liked`, `expand-queue`, shuffle, etc.) are defined in `bridge/pear_asar_patches.json` and applied by `bridge/patch_pear_asar.mjs`.
   - Always test patch changes with `node --test tests/patch_pear_asar.test.mjs` and never rebuild `app.asar` from scratch without preserving existing patches.
3. **Chrome Extension (`extension/ytmusic-taskbar-bridge/`):**
   - Keep `"permissions": ["storage"]` minimal — never add `<all_urls>`, `*://*/*`, `tabs`, or unnecessary permissions (critical for Chrome Web Store review & Enhanced Safe Browsing trust).
   - Never modify Chrome Beta's signed CWS installation directory directly.
   - Build upload ZIPs via `powershell -ExecutionPolicy Bypass -File .\extension\build_extension.ps1` (outputs to `dist/` and excludes `CHROMEWEBSTORE.md`).
   - Keep `CHROMEWEBSTORE.md`, `extension/STORE_PUBLISHING.md`, `manifest.json`, `popup.html`, and `version.json` in sync when bumping the extension version.
4. **Do Not Kill GUI Apps Unprompted:**
   - Never kill/restart `Rainmeter.exe`, `chrome.exe`, or `YouTube Music.exe` without explicit user permission.
5. **Local Ports and the Secret (`%APPDATA%\Rainmeter\.bridge_token`):**
   - A connection from this PC proves nothing: websites and other Windows users can make one, too. Every request to the bridge (`26539`), to the bridge's port in the queue plugin (`8976`) and to YouTube Music (`26538`) is signed with one random secret, which itself is never sent. The extension (`8975`) has a key of its own, made from that secret.
   - The same rules are written down four times: `bridge/ytm_auth.mjs`, `bridge/ytm_auth.ps1`, `plugins/src/ytm_auth.h`, `kodi/script.ytmusictaskbar.pip/resources/lib/bridge.py`. Change them together; `tests/bridge_auth.test.mjs`, `tests/queue_server.mjs`, `tests/kodi_addon.test.mjs` and `tests/hotkeys.test.mjs` compare them.
   - Never add an unsigned route, never write the secret into a log, and use only `bridge/ytm_images.mjs` for pictures whose address comes from outside.
   - After `DeployToLive` from a version before 2.6.0, YouTube Music has to be set up again with `bridge/ReapplyPearPatches.cmd` (it closes the app, so ask first).
6. **Files That Run on Other People's PCs:**
   - Setup downloads nothing without a fixed version and SHA-256 (`$upstreamAddons` in `installer/install_kodi_stack.ps1`); `WebNowPlaying.dll` comes from `installer/third_party/`. Actions in `.github/workflows/` are pinned to commit SHAs (`tests/workflows.test.mjs`).
   - Only Windows' own PowerShell is ever started as administrator, with its commands in plain sight (`bridge/AdminGameHotkeys.ps1`), never a file from `%APPDATA%`. After a new build of `bridge/YTMHotkeys.exe`, write its SHA-256 there (`tests/admin_helper.tests.ps1`).

---

## 4. Verification Commands & Release Process

- **Single source of truth for versions:** `version.json` drives the installer (`installer/YTMusicTaskbar.iss`, `installer/build_installer.ps1`), release workflow (`.github/workflows/release.yml`), and bridge (`bridge/ytm_pear_bridge.mjs`). Use `tools/sync_version.ps1` to bump or verify literal version copies (`manifest.json`, `popup.html`, `addon.xml`, `extension/STORE_PUBLISHING.md`).
- **CI:** `.github/workflows/ci.yml` runs automatically on `push` / `pull_request` to `main` (syntax checks, version sync, extension validation, `ISCC /O-` dry-run, all Node tests, and all PowerShell + native plugin tests).
- **Pre-release manual QA:** Follow [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) on a clean Windows machine before publishing a release.
- **Signature:** as soon as `$releaseKeys` in `bridge/ytm_updater.ps1` has a key, every release needs `SHA256SUMS.txt.sig` from `installer/sign_release.ps1`, or nobody gets it. Only the maintainer has the key; never make, move or ask for one on your own.

```powershell
# Repo <-> Live parity
powershell -ExecutionPolicy Bypass -File .\tools\sync_live_to_repo.ps1 -Mode Check

# Version single-source-of-truth check
powershell -ExecutionPolicy Bypass -File .\tools\sync_version.ps1 -Check

# Headless Windows UIA & taskbar geometry check (requires agent-desktop CLI)
powershell -ExecutionPolicy Bypass -File .\tools\verify_desktop.ps1

# Node test suites (versions, plugin names, Pear patcher and its page code, bridge, Kodi popup, extension, hotkeys).
# YTM_TEST_WINDOWS=1 adds the test that opens a window and takes the keyboard for a moment.
node --test "tests/*.test.mjs"

# PowerShell plugin, Kodi migration, administrator helper, updater & bug reporter tests
# (tests\installer.tests.ps1 installs and removes the real widget: only for CI, never on the maintainer's PC)
powershell -ExecutionPolicy Bypass -File .\tests\updater.tests.ps1
powershell -ExecutionPolicy Bypass -File .\tests\admin_helper.tests.ps1
powershell -ExecutionPolicy Bypass -File .\tests\report_bug.tests.ps1
powershell -ExecutionPolicy Bypass -File .\tests\kodi_migration.tests.ps1
powershell -ExecutionPolicy Bypass -File .\tests\taskbartop_plugin.tests.ps1
powershell -ExecutionPolicy Bypass -File .\tests\wallpaper_plugin.tests.ps1
powershell -ExecutionPolicy Bypass -File .\tests\queue_plugin.tests.ps1

# Build Chrome Web Store extension ZIP
powershell -ExecutionPolicy Bypass -File .\extension\build_extension.ps1
```
