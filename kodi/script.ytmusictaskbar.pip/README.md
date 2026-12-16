# Picture-in-Picture for Kodi on Windows

Keep Kodi’s video in a small, borderless window above your other apps. The add-on uses Kodi’s own window, so the video keeps playing once without interruption.

## Install

**With YTMusicTaskbar:** select **Kodi + Picture-in-Picture (PiP)** in the installer. You can also install or repair the add-on later using the Kodi setup shortcut in the Start menu.

**On its own:**

1. Download the latest `script.ytmusictaskbar.pip-*.zip` from [Releases](https://github.com/marcinbuk/YTMusicTaskbar/releases/latest).
2. In Kodi, choose **Add-ons → Install from zip file** and select the downloaded ZIP. If prompted, allow installation from unknown sources.
3. Restart Kodi. Existing `script.obrazwobrazie` installations are migrated automatically; your settings are copied and the old add-on is disabled when the new one starts.

## Use

- Start a video and press **Ctrl+Alt+P**. On a Polish keyboard, **Right Alt+P** also works. The shortcut can be used while another app is active.
- Hover over the PiP window to show pause, 10-second seek, mute, and progress controls. TV episodes also show a **Next Episode** button when available.
- Drag the video to move the window. Drag an edge or corner grip to resize it.
- Clicking the PiP window does not take focus away from the app you are using.
- Return to Kodi with the expand button in the upper-left corner, a double-click on the video, or the shortcut again.
- **X** pauses playback and minimizes Kodi to the taskbar. Open Kodi to return to its regular window.
- A spinner appears while the video is buffering. If playback stalls for 15 seconds or Kodi shows a dialog, the add-on restores Kodi so you can see what needs attention.
- While Kodi is active: **Space** pauses, **Left/Right** seeks 10 seconds, **Up/Down** changes volume, and **Esc** returns to Kodi.

To change the PiP corner, size, shortcut, or automatic behavior, open **Add-ons → My add-ons → Program add-ons → Picture-in-Picture (PiP) → Configure**.

While PiP is open, the add-on hides Kodi’s pointer so you can use the regular Windows cursor. It restores Kodi’s pointer when you return to the main window.
