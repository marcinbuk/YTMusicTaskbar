# Custom Rainmeter Plugins — C Source & Build Guide (Windows x64)

All custom Rainmeter plugins in `plugins/` are 64-bit (`x86_64`) native Windows DLLs built for 64-bit Rainmeter (matching Rainmeter's x64 architecture).

## Included Sources

The DLL names carry a number because Rainmeter locks a loaded DLL. The current names live in one place, `components` in `version.json`; the sources and the build script have no number, so they never need renaming.

| `version.json` key | Binary | Source File | Purpose |
|---|---|---|---|
| `queuePlugin` | `plugins/YTMQueue28.dll` | `YTMQueue.c` | Queue (drag and drop to reorder), playlists, liked songs, multi-service search, history & Kodi popup. Listens on `127.0.0.1:8975` for the browser extension and on `8976` for the bridge; both have to prove who they are (`ytm_auth.h`) |
| `wallPlugin` | `plugins/YTMWall9.dll` | `YTMWall.c` | Desktop wallpaper from the current song cover or video thumbnail (`Ambient` / `Center` / `Fill`); restores the wallpaper that was set right before playback when paused |
| `topPlugin` | `plugins/TaskbarTop7.dll` | `TaskbarTop.c` | Keeps taskbar widget positioned cleanly above Windows 11 taskbar, hides during fullscreen games/videos (while staying visible during screen recording / capture overlays) |
| `keySkipPlugin` | `plugins/YTMKeySkip2.dll` | `YTMKeySkip.c` | Global Previous/Next track hotkeys (`PGUP`/`PGDN`) |
| — | `bridge/YTMHotkeys.exe` | `YTMHotkeys.c` | Optional elevated-privilege hotkey helper for Administrator / anti-cheat games (imports from `hk_*.def`). `bridge/AdminGameHotkeys.ps1` installs only the file whose SHA-256 it knows, so write the new one there after a build |
| `seekPlugin` | `plugins/YTMSeek.dll` | *(precompiled binary)* | Click/drag progress-bar seek & hover timestamp preview plugin |

> **Required third-party plugin:** `WebNowPlaying.dll` (64-bit x64, MIT, from [keifufu/WebNowPlaying-Rainmeter](https://github.com/keifufu/WebNowPlaying-Rainmeter/releases)) is kept in [`installer/third_party/WebNowPlaying/`](../../installer/third_party/WebNowPlaying/README.md), bundled inside `YTMusicTaskbar-Setup-v*.exe` and installed to `%APPDATA%\Rainmeter\Plugins\WebNowPlaying.dll`.

## Building from Source (LLVM Clang + `lld-link`, zero MSVC CRT dependency)

Prerequisites:
- [LLVM for Windows (x64)](https://github.com/llvm/llvm-project/releases) installed at `C:\Program Files\LLVM\bin` (`clang.exe`, `lld-link.exe`, `llvm-dlltool.exe`).

`build_plugins.ps1` builds one plugin (`queue`, `wall`, `taskbartop`, `keyskip`), the `hotkeys` program, or `all`, and names each DLL as `version.json` says:

```powershell
powershell -ExecutionPolicy Bypass -File .\plugins\src\build_plugins.ps1 -Plugin queue
```

Test which player the search in the queue popup asks, and who gets into the plugin's two ports (the test builds its own copy, Rainmeter is not used):

```powershell
powershell -ExecutionPolicy Bypass -File .\tests\queue_plugin.tests.ps1
```

Build the wallpaper plugin and test it on a simulated desktop (your real wallpaper is not touched):

```powershell
powershell -ExecutionPolicy Bypass -File .\plugins\src\build_plugins.ps1 -Plugin wall
powershell -ExecutionPolicy Bypass -File .\tests\wallpaper_plugin.tests.ps1
```

Build the taskbar and key-skip plugins and run their unit tests:

```powershell
powershell -ExecutionPolicy Bypass -File .\plugins\src\build_plugins.ps1 -Plugin taskbartop,keyskip
powershell -ExecutionPolicy Bypass -File .\tests\taskbartop_plugin.tests.ps1
```

Build the hotkeys program and check that it reads the settings and reaches the bridge (the test uses its own port and folders):

```powershell
powershell -ExecutionPolicy Bypass -File .\plugins\src\build_plugins.ps1 -Plugin hotkeys
node --test tests/hotkeys.test.mjs
powershell -ExecutionPolicy Bypass -File .\tests\admin_helper.tests.ps1
```

To try a change without replacing the shipped DLLs, add `-OutDir $env:TEMP\ytm-build`. Built from unchanged sources, the DLLs match the shipped ones except for the link timestamp.

## Changing a plugin

Rainmeter keeps a loaded DLL locked, so a changed plugin gets a new number:

1. Change its name under `components` in `version.json` (for example `YTMQueue28.dll` → `YTMQueue29.dll`).
2. Build it with `build_plugins.ps1`; the new DLL takes the new name.
3. Use the new name in every `Plugin=` line under `skin/`, also in `skin/@Resources/Sources.inc`, and delete the old DLL from `plugins/`.
4. Add the old name to `[InstallDelete]` in `installer/YTMusicTaskbar.iss`.
5. Run `node --test tests/plugin_names.test.mjs`. Two versions loaded at once fight over the same ports, and the queue popup says "Disconnected".

`tools/sync_live_to_repo.ps1` and the tests read the names from `version.json`, so they need no change.
