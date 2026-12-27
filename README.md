# YTMusicTaskbar

[![Latest release](https://img.shields.io/github/v/release/marcinbuk/YTMusicTaskbar?label=latest%20release)](https://github.com/marcinbuk/YTMusicTaskbar/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f.svg)](LICENSE)
[![Windows 10 and 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows)](https://github.com/marcinbuk/YTMusicTaskbar/releases/latest)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/pahklfafaclenfchmekchpddimkffmak?label=Chrome%20extension&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/ytmusictaskbar-bridge/pahklfafaclenfchmekchpddimkffmak)

![The YTMusicTaskbar widget on the Windows 11 taskbar, with the song card above it showing the line being sung (lyrics blurred for copyright)](docs/images/hero.png)

<p align="center"><a href="https://github.com/marcinbuk/YTMusicTaskbar/releases/latest"><b>Download for Windows</b></a> · <a href="https://chromewebstore.google.com/detail/ytmusictaskbar-bridge/pahklfafaclenfchmekchpddimkffmak"><b>Add the browser extension</b></a></p>

YTMusicTaskbar puts playback controls, queues, and playlists on your Windows taskbar, so you don’t have to switch windows. It works with YouTube Music and, with the optional browser extension, supported media players in your browser.

No YTMusicTaskbar account, cloud sync, or telemetry. Playback and preferences stay on your PC; the widget and browser bridge communicate over localhost.

## What you can do

- **Control playback from your taskbar.** Play, pause, skip, seek, adjust volume, and check what’s playing without leaving your current app.
- **Get to the music you want.** Browse queues, playlists, liked tracks, and recently played items, or search from the widget.
- **Sing along.** Hover over the song title to see the line being sung right now and the next one, in time with the music, for songs playing in the YouTube Music app.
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

Install the optional [YTMusicTaskbar Bridge extension from the Chrome Web Store](https://chromewebstore.google.com/detail/ytmusictaskbar-bridge/pahklfafaclenfchmekchpddimkffmak) to control media in supported browser tabs and use browser Picture-in-Picture controls.

The extension runs only on the media sites listed in its manifest. See the [privacy policy](PRIVACY.md) for details.

Open the extension’s popup to see whether the widget is connected. If the widget is not installed, **Download installer** gets it in one click. The popup also tells you when a newer version of the extension or the widget is available, and its **Report a bug**, **Suggest an idea**, and **Get help** buttons open a GitHub form with the version details already filled in.

## Kodi Picture-in-Picture

Kodi PiP is an optional installer component. It turns Kodi’s own video window into a small, always-on-top window, so the video keeps playing while you use other apps. You can install or repair Kodi and its add-on later from the YTMusicTaskbar shortcut in the Start menu.

The widget controls Kodi through Kodi’s own setting **Allow remote control from applications on this system**, which the installer turns on. Kodi has no password for it, so other programs on your PC can then control Kodi, too. Uninstalling YTMusicTaskbar puts the setting back.

Elementum, Elementum Burst, and TMDb Helper are optional extras by other authors. The installer downloads fixed versions of them, checks each file, and allows unknown sources in Kodi so that Kodi can update them.

The PiP add-on is also available as a standalone ZIP in [Releases](https://github.com/marcinbuk/YTMusicTaskbar/releases/latest). For controls and manual installation steps, see the [Kodi add-on guide](kodi/script.ytmusictaskbar.pip/README.md).

## Updates, settings, and support

- **Updates:** Automatic checks run about every 12 hours. Set `AutoUpdate` in `Settings.inc` to `Auto`, `Prompt`, or `Off`, or choose **Check for updates** from the widget menu.
- **Updating YouTube Music:** The installer turns off the app’s own updates, because each of them would undo the background start, playlists, and shuffle that the widget adds. To update the app, install its new version and then run `ReapplyPearPatches.cmd` in `%APPDATA%\Rainmeter`.
- **Settings:** Right-click the widget and choose **Widget settings**, or open `Settings.inc` from the Start menu. Your `Settings.inc` and `Local.inc` are preserved during updates.
- **Lyrics:** Lyrics come from YouTube Music. For songs it has no timed lyrics for, the widget also looks on [LRCLIB](https://lrclib.net). Add `LyricsLrclib=0` to `Settings.inc` to skip LRCLIB, or `Lyrics=0` to turn lyrics off.
- **Uninstall:** Go to **Windows Settings → Apps → Installed apps → YTMusicTaskbar → Uninstall**. Rainmeter, Node.js, and YouTube Music stay installed, because other things may use them. Remove them in the same list if you don’t need them. YouTube Music and Kodi get their earlier settings back, and Kodi loses the PiP add-on.
- **Report a problem:** Choose **Report a bug or send logs…** from the widget menu. The tool removes sensitive values from diagnostic logs, saves a ZIP on your Desktop, and opens an issue form. Review the report and submit it yourself.
- **Need help or have an idea?** [Report a bug](https://github.com/marcinbuk/YTMusicTaskbar/issues/new?template=bug_report.yml), [suggest a feature](https://github.com/marcinbuk/YTMusicTaskbar/issues/new?template=feature_request.yml), or [ask for help](https://github.com/marcinbuk/YTMusicTaskbar/issues/new?template=question.yml). Please check existing issues first.

## Privacy and license

The widget and extension exchange playback data over localhost. Some optional features connect to GitHub for updates, look up song lyrics on YouTube Music and LRCLIB, or download Kodi add-ons from GitHub and Kodi’s own server. YTMusicTaskbar has no telemetry or project-run account service. Read the full [privacy policy](PRIVACY.md).

YTMusicTaskbar is open source under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) and the [plugin build guide](plugins/src/README.md) for component and source details.

Contributions are welcome. Start with the [contribution guide](CONTRIBUTING.md).

If you like YTMusicTaskbar, star this repository and [rate the extension](https://chromewebstore.google.com/detail/ytmusictaskbar-bridge/pahklfafaclenfchmekchpddimkffmak/reviews). It helps more people find it.
