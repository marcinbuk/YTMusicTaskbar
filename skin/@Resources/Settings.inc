[Variables]
; ============================================================
;  YouTube Music Taskbar Widget – Settings
;  Save this file (Ctrl+S), then right-click the widget and
;  choose "Fit to Taskbar" (or refresh the skin) to apply.
; ============================================================

; Width of the title, artist, and progress bar area (px at 100% scale).
; Reduce this if you keep many pinned/open apps on the taskbar.
TextW=80

; Horizontal offset from the left edge of the screen (px at 100% scale).
OffsetX=2

; Vertical offset (px at 100% scale), e.g. -1 or 1.
OffsetY=0

; Scale: 0 = automatic (matches Windows taskbar height),
; or specify a fixed multiplier, e.g. 1.25.
Scale=0

; When nothing is playing: Show = show "YouTube Music" idle label, Hide = hide the widget.
IdleMode=Show

; Clickable / draggable progress bar below the title: 1 = show, 0 = hide.
ShowProgress=1

; Progress bar and volume slider accent color (R,G,B,Alpha).
ProgressColor=255,0,51,255

; Volume step (%) when scrolling the mouse wheel over the widget.
VolumeStep=5

; Reserved volume slider width setting (px at 100% scale).
VolW=40

; Current track cover art as Windows desktop wallpaper:
;   Ambient = blurred ambient backdrop + uncropped cover art in the center
;   Center  = clean uncropped cover art on a dark background
;   Fill    = cover art fills the entire screen
;   Off     = disabled (keeps your regular Windows wallpaper)
WallpaperMode=Ambient

; Optional folder with fallback wallpapers when idle / paused / on startup (leave blank to disable):
MovieWallFolder=

; Minutes between automatic fallback wallpaper changes while idle (0 = only on pause/startup):
MovieWallMinutes=30

; Automatically hide the widget while fullscreen games or videos are active (1 = on, 0 = off):
HideOnFullscreen=1

; Global keyboard shortcuts for Previous / Next track (also works inside fullscreen games, 1 = on, 0 = off):
; PGUP = Page Up (Previous track), PGDN = Page Down (Next track)
SkipKeysEnabled=1
PrevKey=PGUP
NextKey=PGDN

; Automatically resume music after a browser video, stream, or Kodi playback stops (1 = on, 0 = off):
AutoResume=1

; Seconds of silence before auto-resuming music:
AutoResumeDelay=4

; Automatically lower music volume while playing fullscreen games (1 = on, 0 = off):
DuckInGames=0

; Target music volume percentage during fullscreen games (e.g. 35 = 35% of current volume):
DuckVolume=35

; Extra fullscreen executables to ignore when ducking volume (comma-separated, e.g. app.exe):
DuckIgnore=

; Optional TMDB v3 API key for Kodi Elementum search metadata & artwork (leave blank to use Elementum only):
TmdbApiKey=

; Automatic updates from GitHub Releases (SHA-256 verified):
;   Auto   = check in background and update automatically while paused/idle
;   Prompt = ask before downloading and installing an update
;   Off    = disable background update checks (manual check via right-click menu still works)
AutoUpdate=Auto
