# YTMusicTaskbar

[![Latest release](https://img.shields.io/github/v/release/marcinbuk/YTMusicTaskbar?label=latest%20release)](https://github.com/marcinbuk/YTMusicTaskbar/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f.svg)](LICENSE)
[![Windows 10 and 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows)](https://github.com/marcinbuk/YTMusicTaskbar/releases/latest)

**Your music, one click away.** YTMusicTaskbar brings playback controls, queues, and playlists to your Windows taskbar, so you can stay in the moment instead of switching windows. It works with YouTube Music and, with the optional browser extension, supported media players in your browser.

No YTMusicTaskbar account, cloud sync, or telemetry. Playback and preferences stay on your PC; the widget and browser bridge communicate over localhost.

## What you can do

- **Control playback from your taskbar.** Play, pause, skip, seek, adjust volume, and check what’s playing without leaving your current app.
- **Get to the music you want.** Browse queues, playlists, liked tracks, and recently played items, or search from the widget.
- **Make playback part of your desktop.** Show album art or a supported video thumbnail as your Windows wallpaper while media is playing. Your usual wallpaper returns when playback stops or pauses.
- **Bring browser players into the widget.** The optional YTMusicTaskbar Bridge connects supported sites such as YouTube, Spotify, SoundCloud, Twitch, Kick, Netflix, Apple Music, and more.
- **Keep a video in view.** Use Picture-in-Picture in supported browser players or install the optional Kodi PiP add-on.
- **Stay up to date.** The updater checks GitHub Releases and verifies the installer’s SHA-256 checksum before running it.

## Get started

1. Download the latest **`YTMusicTaskbar-Setup-v*.exe`** from [Releases](https://github.com/marcinbuk/YTMusicTaskbar/releases/latest).
2. Run the installer. It can install the required components, set up YouTube Music for background playback, and add Kodi PiP if you choose it.
3. If YouTube Music asks you to sign in, finish signing in and close its window. It will keep running in the background.
4. Right-click the widget to browse your music, open settings, or check for updates.

**Requirements:** 64-bit Windows 10 or 11. An internet connection is needed during setup. The installer can install Rainmeter, Node.js, and YouTube Music if they are missing.

## Browser extension

The extension is optional. Install it if you want the widget to control media playing in supported browser tabs, show browser playback details, or use browser Picture-in-Picture controls.

Until YTMusicTaskbar Bridge is available in the Chrome Web Store or Microsoft Edge Add-ons, load it in developer mode:

1. Open `chrome://extensions` in Chrome, Brave, or Opera, or `edge://extensions` in Edge.
2. Turn on **Developer mode**, then choose **Load unpacked**.
3. Select the `extension` folder inside your YTMusicTaskbar installation. The installer also opens a short [setup guide](installer/extension_setup.html).

The extension runs only on the media sites listed in its manifest. See the [privacy policy](PRIVACY.md) for details.

## Kodi Picture-in-Picture

Kodi PiP is an optional installer component. It turns Kodi’s own video window into a small, always-on-top window, so the video keeps playing while you use other apps. You can install or repair Kodi and its add-on later from the YTMusicTaskbar shortcut in the Start menu. Elementum, Elementum Burst, and TMDb Helper are optional extras.

The PiP add-on is also available as a standalone ZIP in [Releases](https://github.com/marcinbuk/YTMusicTaskbar/releases/latest). For controls and manual installation steps, see the [Kodi add-on guide](kodi/script.ytmusictaskbar.pip/README.md).

## Updates, settings, and support

- **Updates:** Automatic checks run about every 12 hours. Set `AutoUpdate` in `Settings.inc` to `Auto`, `Prompt`, or `Off`, or choose **Check for Updates** from the widget menu.
- **Settings:** Right-click the widget and choose **Widget Settings**, or open `Settings.inc` from the Start menu. Your `Settings.inc` and `Local.inc` are preserved during updates.
- **Uninstall:** Go to **Windows Settings → Apps → Installed apps → YTMusicTaskbar → Uninstall**.
- **Report a problem:** Choose **Report Bug / Send Logs...** from the widget menu. The tool removes sensitive values from diagnostic logs, saves a ZIP on your Desktop, and opens an issue form. Review the report and submit it yourself.
- **Need help or have an idea?** [Report a bug](https://github.com/marcinbuk/YTMusicTaskbar/issues/new?template=bug_report.yml) or [suggest a feature](https://github.com/marcinbuk/YTMusicTaskbar/issues/new?template=feature_request.yml). Please check existing issues first.

## Privacy and license

The widget and extension exchange playback data over localhost. Some optional features connect to GitHub for updates or download Kodi add-ons from their project repositories. YTMusicTaskbar has no telemetry or project-run account service. Read the full [privacy policy](PRIVACY.md).

YTMusicTaskbar is open source under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) and the [plugin build guide](plugins/src/README.md) for component and source details.

Contributions are welcome. Start with the [contribution guide](CONTRIBUTING.md).

If YTMusicTaskbar makes your day a little easier, a ⭐ helps more people find it.
