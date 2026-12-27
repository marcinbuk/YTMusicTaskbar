# WebNowPlaying.dll

The Rainmeter plugin that passes on what the browser plays. It is not ours: see [LICENSE.txt](LICENSE.txt).

| | |
|---|---|
| Version | 3.0.0-alpha.5, 64-bit |
| Size | 116,224 bytes |
| SHA-256 | `a7d40b40ace888c338cd5ada2daf0841ea4fb74e84e93b5ad481aef006bf9765` |

**This is not the file from the project's release page.** The official DLL of 3.0.0-alpha.5 needs the debug libraries of
Visual Studio (`MSVCP140D.dll`, `VCRUNTIME140D.dll`, `ucrtbased.dll`), so Rainmeter cannot load it on an ordinary PC. The
newest version that is not an alpha, 2.0.7, speaks an older protocol than the widget. This file is a build of
3.0.0-alpha.5 with a MinGW-w64 toolchain and without the part for Windows' own media controls. It is the file that the
installers since v2.1.1 were built with. It opens no connections of its own: it only listens on `127.0.0.1:8974`.

It lies in the repository so that every build takes the same file. The installer script compares the SHA-256 above and
does not compile with another one; nothing is taken from the Internet or from the PC that builds.

To change it: put the new file here, write down here where it comes from, and change `WnpSha256` in
`installer/YTMusicTaskbar.iss`.
