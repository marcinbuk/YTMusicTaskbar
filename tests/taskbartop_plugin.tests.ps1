#Requires -Version 5.1
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
# The current DLL names come from version.json
$components = (Get-Content (Join-Path $repoRoot "version.json") -Raw | ConvertFrom-Json).components
$ttName = $components.topPlugin
$ksName = $components.keySkipPlugin
$ttDll = Join-Path $repoRoot "plugins\$ttName"
$ksDll = Join-Path $repoRoot "plugins\$ksName"

$pass = 0
$fail = 0
function Assert-Eq($actual, $expected, $name) {
  if ($actual -eq $expected) {
    $script:pass++
    Write-Host "  PASS: $name" -ForegroundColor Green
  } else {
    $script:fail++
    Write-Host "  FAIL: $name (expected=$expected, actual=$actual)" -ForegroundColor Red
  }
}

Write-Host "=== 1. Binary Rainmeter API export audit ==="
foreach ($pair in @(@($ttName, $ttDll), @($ksName, $ksDll))) {
  $bytes = [System.IO.File]::ReadAllBytes($pair[1])
  $ascii = [System.Text.Encoding]::ASCII.GetString($bytes)
  Assert-Eq ($ascii.Contains("RmReadFormula")) $true "$($pair[0]) resolves RmReadFormula"
  Assert-Eq ($ascii.Contains("RmReadDouble"))  $false "$($pair[0]) does not resolve non-existent RmReadDouble"
}

Write-Host "=== 2. $ttName exported unit tests ==="
$cs = @"
using System;
using System.Runtime.InteropServices;

public static class TaskbarTop7Native {
  [DllImport(@"$($ttDll.Replace('\','\\'))", CharSet = CharSet.Unicode)]
  public static extern int IsIgnoredFullscreenWindow(IntPtr exStyle, uint displayAffinity, string cls, string exeName);

  [DllImport(@"$($ttDll.Replace('\','\\'))")]
  public static extern int IsFullscreenRect(int fl, int ft, int fr, int fb, int ml, int mt, int mr, int mb);

  [DllImport(@"$($ttDll.Replace('\','\\'))")]
  public static extern void ComputeTaskbarLayoutPip(
    int availLogical, int maxTextW, int showPip,
    out int stage, out int effTextW, out int showText, out int showRate, out int showPrev,
    out int b1, out int b2, out int dv, out int b3, out int b4, out int b5, out int b6,
    out int dv2, out int vb, out int bp, out int tw);
}
"@
Add-Type -TypeDefinition $cs

# Screen recording & capture overlays MUST be ignored so the widget stays visible while recording
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x801A8, 0, "RecordingAreaIndicatorWindow", "SnippingTool.exe")) 1 "Snipping Tool RecordingAreaIndicatorWindow ignored"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x200188, 0, "XamlWindow", "SnippingTool.exe")) 1 "Snipping Tool selection XamlWindow ignored by exe"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x200188, 0, "SnipOverlayRootWindow", "")) 1 "SnipOverlayRootWindow ignored by class"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x200108, 17, "XamlWindow", "UnknownApp.exe")) 1 "WDA_EXCLUDEFROMCAPTURE window ignored"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x20, 0, "AnyOverlay", "AnyRecorder.exe")) 1 "WS_EX_TRANSPARENT click-through overlay ignored"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x100, 0, "Windows.UI.Core.CoreWindow", "ScreenClippingHost.exe")) 1 "ScreenClippingHost ignored"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x100, 0, "CEF-OSC-WIDGET", "NVIDIA Overlay.exe")) 1 "NVIDIA Overlay ignored"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x100, 0, "Win32Window", "SHAREX.EXE")) 1 "ShareX ignored (case-insensitive)"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x100, 0, "Win32Window", "GameBar.exe")) 1 "Xbox GameBar ignored"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x100, 0, "Win32Window", "amdow.exe")) 1 "AMD overlay ignored"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x80088, 0, "RainmeterMeterWindow", "Rainmeter.exe")) 1 "Rainmeter skin window ignored"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x88, 0, "Shell_TrayWnd", "explorer.exe")) 1 "Shell_TrayWnd ignored"

# Real fullscreen games, videos, and presentations MUST NOT be ignored
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x100, 0, "Chrome_WidgetWin_1", "chrome.exe")) 0 "Chrome fullscreen video NOT ignored"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x100, 0, "UnityWndClass", "fm.exe")) 0 "Unity fullscreen game NOT ignored"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x100, 0, "Kodi", "kodi.exe")) 0 "Kodi fullscreen video NOT ignored"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x100, 0, "screenClass", "POWERPNT.EXE")) 0 "PowerPoint slideshow NOT ignored"
Assert-Eq ([TaskbarTop7Native]::IsIgnoredFullscreenWindow([IntPtr]0x0, 0, "UnrealWindow", "Game.exe")) 0 "Unreal fullscreen game NOT ignored"

# Fullscreen rect geometry
Assert-Eq ([TaskbarTop7Native]::IsFullscreenRect(0, 0, 1920, 1200, 0, 0, 1920, 1200)) 1 "Exact monitor rect is fullscreen"
Assert-Eq ([TaskbarTop7Native]::IsFullscreenRect(-9, -9, 1929, 1149, 0, 0, 1920, 1200)) 0 "Maximized work-area rect is not fullscreen"
Assert-Eq ([TaskbarTop7Native]::IsFullscreenRect(100, 100, 1200, 800, 0, 0, 1920, 1200)) 0 "Windowed rect is not fullscreen"

# Adaptive layout sanity (stages 0..4)
$st=0;$eff=0;$stx=0;$sr=0;$sp=0;$b1=0;$b2=0;$dv=0;$b3=0;$b4=0;$b5=0;$b6=0;$dv2=0;$vb=0;$bp=0;$tw=0
[TaskbarTop7Native]::ComputeTaskbarLayoutPip(350, 80, 0, [ref]$st, [ref]$eff, [ref]$stx, [ref]$sr, [ref]$sp, [ref]$b1, [ref]$b2, [ref]$dv, [ref]$b3, [ref]$b4, [ref]$b5, [ref]$b6, [ref]$dv2, [ref]$vb, [ref]$bp, [ref]$tw)
Assert-Eq $st 0 "Layout avail=350 showPip=0 -> Stage 0"
Assert-Eq $eff 80 "Layout avail=350 maxTextW=80 -> effTextW=80"

[TaskbarTop7Native]::ComputeTaskbarLayoutPip(350, 120, 0, [ref]$st, [ref]$eff, [ref]$stx, [ref]$sr, [ref]$sp, [ref]$b1, [ref]$b2, [ref]$dv, [ref]$b3, [ref]$b4, [ref]$b5, [ref]$b6, [ref]$dv2, [ref]$vb, [ref]$bp, [ref]$tw)
Assert-Eq $st 0 "Layout avail=350 maxTextW=120 -> Stage 0"
Assert-Eq $eff 120 "Layout avail=350 maxTextW=120 -> effTextW=120"

[TaskbarTop7Native]::ComputeTaskbarLayoutPip(180, 80, 0, [ref]$st, [ref]$eff, [ref]$stx, [ref]$sr, [ref]$sp, [ref]$b1, [ref]$b2, [ref]$dv, [ref]$b3, [ref]$b4, [ref]$b5, [ref]$b6, [ref]$dv2, [ref]$vb, [ref]$bp, [ref]$tw)
Assert-Eq $st 1 "Layout avail=180 -> Stage 1"

[TaskbarTop7Native]::ComputeTaskbarLayoutPip(115, 80, 0, [ref]$st, [ref]$eff, [ref]$stx, [ref]$sr, [ref]$sp, [ref]$b1, [ref]$b2, [ref]$dv, [ref]$b3, [ref]$b4, [ref]$b5, [ref]$b6, [ref]$dv2, [ref]$vb, [ref]$bp, [ref]$tw)
Assert-Eq $st 2 "Layout avail=115 -> Stage 2"

[TaskbarTop7Native]::ComputeTaskbarLayoutPip(85, 80, 0, [ref]$st, [ref]$eff, [ref]$stx, [ref]$sr, [ref]$sp, [ref]$b1, [ref]$b2, [ref]$dv, [ref]$b3, [ref]$b4, [ref]$b5, [ref]$b6, [ref]$dv2, [ref]$vb, [ref]$bp, [ref]$tw)
Assert-Eq $st 3 "Layout avail=85 -> Stage 3"

[TaskbarTop7Native]::ComputeTaskbarLayoutPip(60, 80, 0, [ref]$st, [ref]$eff, [ref]$stx, [ref]$sr, [ref]$sp, [ref]$b1, [ref]$b2, [ref]$dv, [ref]$b3, [ref]$b4, [ref]$b5, [ref]$b6, [ref]$dv2, [ref]$vb, [ref]$bp, [ref]$tw)
Assert-Eq $st 4 "Layout avail=60 -> Stage 4"

Write-Host ""
Write-Host "$ttName tests: $pass passed, $fail failed" -ForegroundColor $(if ($fail -eq 0) { "Green" } else { "Red" })
if ($fail -gt 0) { exit 1 }
