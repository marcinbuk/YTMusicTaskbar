# Contributing

Thanks for your interest in improving YTMusicTaskbar. Bug reports, thoughtful feature ideas, documentation fixes, and code contributions are welcome.

## Before you start

- For a bug, check the existing [issues](https://github.com/marcinbuk/YTMusicTaskbar/issues) first. Include the app version, Windows version, steps to reproduce, and what you expected to happen.
- To suggest a feature, use the [feature request form](https://github.com/marcinbuk/YTMusicTaskbar/issues/new?template=feature_request.yml) and describe who it helps and when.
- For a larger code change, open an issue first so we can agree on the approach before you spend time on it.

## Pull requests

- Keep each change focused and explain the user-facing result in the pull request.
- Include the steps you used to check the change. Never include personal settings, account details, or raw diagnostic logs.
- Preserve existing user settings and data when changing installers or update behavior.
- If you change a third-party component, document its source and license in the relevant notices file.

## Project map

- `skin/` — Rainmeter widget and taskbar interface
- `bridge/` — local media bridge, updater, diagnostics, and desktop helpers
- `extension/` — Chrome and Edge media bridge
- `plugins/src/` — native Rainmeter plugin sources and build notes
- `kodi/` — optional Kodi PiP integration
- `installer/` — Windows installer and setup flow
- `tests/` — automated tests for the bridge, the plugins, the extension, the updater and the YouTube Music app patcher
- `tools/` — repository maintenance scripts

## Tests

GitHub Actions runs the full Windows test suite (`.github/workflows/ci.yml`) on every push to `main` and every pull request. Run the same checks locally before sending a change. They need Windows, Node.js, and Python 3 (the queue plugin test also needs LLVM), and work only on temporary files and their own ports, so your wallpaper and installed apps stay as they are.

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\sync_version.ps1 -Check
node --test "tests/*.test.mjs"
Get-ChildItem .\tests\*.tests.ps1 | ForEach-Object { powershell -ExecutionPolicy Bypass -File $_.FullName }
```

### Versions and releases

`version.json` is the single source of truth for the app, extension, and Kodi PiP versions. When bumping a version, run `.\tools\sync_version.ps1 -AppVersion X.Y.Z` (and optionally `-ExtensionVersion` / `-KodiPipVersion`) so dependent manifests stay in sync. Before cutting a public release, complete the manual clean-Windows checks in [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md).

YTMusicTaskbar is distributed under the [MIT License](LICENSE). By contributing, you agree that your contribution can be released under the same license.
