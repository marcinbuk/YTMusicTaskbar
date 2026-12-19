# Custom Rainmeter Plugins — C Source & Build Guide (Windows x64)

All custom Rainmeter plugins in `plugins/` are 64-bit (`x86_64`) native Windows DLLs built for 64-bit Rainmeter (matching Rainmeter's x64 architecture).

## Included Sources

| Binary | Source File | Purpose |
|---|---|---|
| `plugins/YTMQueue23.dll` | `YTMQueue22.c` | Queue (drag and drop to reorder), playlists, liked songs, multi-service search, history & Kodi popup WebSocket bridge (`127.0.0.1:8975` / `8976`) |
| `plugins/YTMWall8.dll` | `YTMWall.c` | Desktop wallpaper from the current song cover or video thumbnail (`Ambient` / `Center` / `Fill`); restores the wallpaper that was set right before playback when paused |
| `plugins/TaskbarTop7.dll` | `TaskbarTop2.c` | Keeps taskbar widget positioned cleanly above Windows 11 taskbar, hides during fullscreen games/videos (while staying visible during screen recording / capture overlays) |
| `plugins/YTMKeySkip2.dll` | `YTMKeySkip.c` | Global Previous/Next track hotkeys (`PGUP`/`PGDN`) |
| `bridge/YTMHotkeys.exe` | `YTMHotkeys.c` | Optional elevated-privilege hotkey helper for Administrator / anti-cheat games |
| `plugins/YTMSeek.dll` | *(precompiled binary)* | Click/drag progress-bar seek & hover timestamp preview plugin |

> **Required third-party plugin:** `WebNowPlaying.dll` (64-bit x64, MIT, from [keifufu/WebNowPlaying-Rainmeter](https://github.com/keifufu/WebNowPlaying-Rainmeter/releases)) is bundled automatically inside `YTMusicTaskbar-Setup-v*.exe` and installed to `%APPDATA%\Rainmeter\Plugins\WebNowPlaying.dll`.

## Building from Source (LLVM Clang + `lld-link`, zero MSVC CRT dependency)

Prerequisites:
- [LLVM for Windows (x64)](https://github.com/llvm/llvm-project/releases) installed at `C:\Program Files\LLVM\bin` (`clang.exe`, `lld-link.exe`, `llvm-dlltool.exe`).

Build `YTMQueue23.dll`:

```powershell
powershell -ExecutionPolicy Bypass -File .\plugins\src\build_queue23.ps1
```

Build `YTMWall8.dll` and test it on a simulated desktop (your real wallpaper is not touched):

```powershell
powershell -ExecutionPolicy Bypass -File .\plugins\src\build_wall8.ps1
powershell -ExecutionPolicy Bypass -File .\tests\wallpaper_plugin.tests.ps1
```

Build `TaskbarTop7.dll` and `YTMKeySkip2.dll` and run unit tests:

```powershell
powershell -ExecutionPolicy Bypass -File .\plugins\src\build_taskbartop7.ps1
powershell -ExecutionPolicy Bypass -File .\plugins\src\build_keyskip2.ps1
powershell -ExecutionPolicy Bypass -File .\tests\taskbartop_plugin.tests.ps1
```

Rainmeter locks loaded DLLs, so give a changed plugin a new number and update its name in `skin/`, `version.json`, `tools/sync_live_to_repo.ps1` and this file. Add the old name to `[InstallDelete]` in `installer/YTMusicTaskbar.iss`.

Manual compile example (freestanding Win64 DLL):

```powershell
cd plugins\src
foreach ($d in 'k19_k32','k19_u32','k19_sh32','k19_ws2') {
  & "C:\Program Files\LLVM\bin\llvm-dlltool.exe" -m i386:x86-64 -d "$d.def" -l "$d.lib"
}
& "C:\Program Files\LLVM\bin\clang.exe" --target=x86_64-pc-windows-msvc -O2 -ffreestanding -fno-builtin -fno-stack-protector -mno-stack-arg-probe -c YTMQueue22.c -o YTMQueue22.obj
& "C:\Program Files\LLVM\bin\lld-link.exe" /NOLOGO /DLL /ENTRY:DllMain /NODEFAULTLIB /SUBSYSTEM:WINDOWS /NOIMPLIB /OUT:..\YTMQueue23.dll YTMQueue22.obj k19_k32.lib k19_u32.lib k19_sh32.lib k19_ws2.lib
```
