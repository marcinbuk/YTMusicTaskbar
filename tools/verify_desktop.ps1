#Requires -Version 5.1
<#
.SYNOPSIS
    Headless Windows desktop verification for YTMusicTaskbar using agent-desktop.
.DESCRIPTION
    Verifies Windows UI Automation access, display DPI scaling, live Windows taskbar
    bounds, Rainmeter tray presence, and pixel-accurate YTMusicTaskbar widget placement
    without stealing focus or moving the mouse (strictly headless — never uses --headed).
#>
param(
    [string]$AgentDesktopPath = "",
    [string]$TaskbarCropOut = ""
)

$ErrorActionPreference = "Stop"
$OutputEncoding = [System.Text.UTF8Encoding]::new()

function Resolve-AgentDesktop {
    param([string]$Override)
    if ($Override -and (Test-Path $Override)) { return $Override }
    $cmd = Get-Command agent-desktop -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $candidates = @(
        (Join-Path $env:APPDATA "npm\node_modules\agent-desktop\bin\agent-desktop-win32-x64.exe"),
        (Join-Path $env:APPDATA "npm\agent-desktop.cmd")
    )
    $toolsNode = Join-Path $env:USERPROFILE ".tools\node"
    if (Test-Path $toolsNode) {
        Get-ChildItem -Path $toolsNode -Directory -ErrorAction SilentlyContinue | ForEach-Object {
            $candidates += (Join-Path $_.FullName "node_modules\agent-desktop\bin\agent-desktop-win32-x64.exe")
            $candidates += (Join-Path $_.FullName "agent-desktop.cmd")
        }
    }
    foreach ($c in $candidates) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    throw "agent-desktop CLI not found. Install it with: npm install -g agent-desktop"
}

function Invoke-AdJson {
    param([string]$Bin, [string[]]$CliArgs)
    $raw = & $Bin @CliArgs
    if ($LASTEXITCODE -ne 0 -and -not $raw) {
        throw "agent-desktop $($CliArgs -join ' ') failed with exit code $LASTEXITCODE"
    }
    $text = ($raw | Out-String).Trim()
    if (-not $text) { throw "Empty JSON output from agent-desktop $($CliArgs -join ' ')" }
    return ($text | ConvertFrom-Json)
}

function Find-UiaNode {
    param($Node, [scriptblock]$Predicate)
    if (-not $Node) { return $null }
    if (& $Predicate $Node) { return $Node }
    if ($Node.children) {
        foreach ($child in $Node.children) {
            $hit = Find-UiaNode -Node $child -Predicate $Predicate
            if ($hit) { return $hit }
        }
    }
    return $null
}

$ad = Resolve-AgentDesktop -Override $AgentDesktopPath
$failures = New-Object System.Collections.Generic.List[string]

# 1. Check agent-desktop status (permissions + state root privacy)
$status = Invoke-AdJson -Bin $ad -CliArgs @("status")
if (-not $status.ok) { throw "agent-desktop status failed: $($status.error.message)" }
$a11y = $status.data.permissions.accessibility.state
$privOk = [bool]$status.data.state_root_privacy.ok
Write-Output ("STATUS    : ok (agent-desktop v{0}, platform={1}, accessibility={2}, privacy_ok={3})" -f $status.data.version, $status.data.platform, $a11y, $privOk)
if ($a11y -ne "granted") { $failures.Add("UI Automation accessibility is '$a11y' (expected 'granted')") }
if (-not $privOk) { $failures.Add("agent-desktop state_root_privacy.ok is false ($($status.data.state_root))") }

# 2. Query primary display & DPI scale
$displays = Invoke-AdJson -Bin $ad -CliArgs @("list-displays")
$primary = @($displays.data | Where-Object { $_.is_primary }) | Select-Object -First 1
if (-not $primary) { $primary = @($displays.data) | Select-Object -First 1 }
$scale = if ($primary.scale) { [double]$primary.scale } else { 1.0 }
Write-Output ("DISPLAY   : {0}x{1} @ {2}x DPI" -f [int]$primary.bounds.width, [int]$primary.bounds.height, $scale)

# 3. Headless taskbar UIA snapshot & live StartButton / Rainmeter tray checks
$tb = Invoke-AdJson -Bin $ad -CliArgs @("snapshot", "--surface", "taskbar", "--compact")
if (-not $tb.ok) { throw "Taskbar snapshot failed: $($tb.error.message)" }
$startNode = Find-UiaNode -Node $tb.data.tree -Predicate { param($n) $n.native_id -and $n.native_id.value -eq "StartButton" }
$rmTray = Find-UiaNode -Node $tb.data.tree -Predicate { param($n) $n.name -eq "Rainmeter" -and $n.native_id -and $n.native_id.value -eq "NotifyItemIcon" }

$startBounds = $null
if ($startNode -and $startNode.ref_id) {
    $b = Invoke-AdJson -Bin $ad -CliArgs @("get", "$($startNode.ref_id)", "--property", "bounds")
    if ($b.ok) { $startBounds = $b.data.value }
}
if ($startBounds) {
    Write-Output ("TASKBAR   : y={0}..{1} ({2}px), StartButton x={3}..{4}" -f [int]$startBounds.y, [int]($startBounds.y + $startBounds.height), [int]$startBounds.height, [int]$startBounds.x, [int]($startBounds.x + $startBounds.width))
} else {
    $failures.Add("Could not read StartButton bounds from taskbar surface")
}
if ($rmTray) {
    Write-Output ("TRAY      : Rainmeter icon present ({0})" -f $rmTray.ref_id)
} else {
    Write-Output "TRAY      : Rainmeter icon not visible in primary tray (may be in overflow)"
}

# 4. Inspect live Rainmeter YTMusicTaskbar window bounds in Per-Monitor V2 physical pixels
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public class YtmWinCheck {
    public struct RECT { public int Left, Top, Right, Bottom; }
    public struct Info {
        public long Hwnd;
        public string Title;
        public bool Visible;
        public int Left, Top, Right, Bottom;
        public int ExStyle;
    }
    public delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
    [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int idx);

    public static List<Info> GetRainmeterWindows() {
        // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = (HANDLE)-4
        IntPtr prev = SetThreadDpiAwarenessContext(new IntPtr(-4));
        var list = new List<Info>();
        try {
            EnumWindows((h, l) => {
                var cls = new StringBuilder(128);
                GetClassName(h, cls, 128);
                if (cls.ToString() == "RainmeterMeterWindow") {
                    var ttl = new StringBuilder(512);
                    GetWindowText(h, ttl, 512);
                    RECT r;
                    GetWindowRect(h, out r);
                    list.Add(new Info {
                        Hwnd = h.ToInt64(),
                        Title = ttl.ToString(),
                        Visible = IsWindowVisible(h),
                        Left = r.Left, Top = r.Top, Right = r.Right, Bottom = r.Bottom,
                        ExStyle = GetWindowLong(h, -20)
                    });
                }
                return true;
            }, IntPtr.Zero);
        } finally {
            if (prev != IntPtr.Zero) SetThreadDpiAwarenessContext(prev);
        }
        return list;
    }
}
"@

$rmWins = [YtmWinCheck]::GetRainmeterWindows()
$mainWin = $rmWins | Where-Object { $_.Title -match 'YTMusicTaskbar\\YTMusicTaskbar\.ini$' } | Select-Object -First 1
if (-not $mainWin) {
    $failures.Add("YTMusicTaskbar.ini Rainmeter window is not currently loaded")
} else {
    $w = $mainWin.Right - $mainWin.Left
    $h = $mainWin.Bottom - $mainWin.Top
    Write-Output ("WIDGET    : visible={0}, rect=({1},{2},{3},{4}) {5}x{6}px, exStyle=0x{7:X}" -f $mainWin.Visible, $mainWin.Left, $mainWin.Top, $mainWin.Right, $mainWin.Bottom, $w, $h, $mainWin.ExStyle)
    if (-not $mainWin.Visible) { $failures.Add("YTMusicTaskbar widget window is hidden") }
    if ($startBounds) {
        $topDelta = [Math]::Abs($mainWin.Top - [int]$startBounds.y)
        $botDelta = [Math]::Abs($mainWin.Bottom - [int]($startBounds.y + $startBounds.height))
        if ($topDelta -gt 3 -or $botDelta -gt 3) {
            $failures.Add("Widget vertical alignment differs from taskbar by top=${topDelta}px, bottom=${botDelta}px")
        }
        $gap = [int]$startBounds.x - $mainWin.Right
        if ($mainWin.Left -lt [int]$startBounds.x) {
            Write-Output ("CLEARANCE : {0}px before StartButton" -f $gap)
            if ($gap -lt 0) {
                $failures.Add("Widget overlaps StartButton by $(-$gap)px")
            }
        }
    }
}

# 5. Optional cropped taskbar screenshot (never leaves full-screen capture on disk)
if ($TaskbarCropOut) {
    $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("ytm_desktop_check_{0}.png" -f $PID)
    try {
        if (Test-Path $tmp) { Remove-Item -Force $tmp }
        & $ad screenshot --screen 0 $tmp | Out-Null
        Add-Type -AssemblyName System.Drawing
        $bmp = [System.Drawing.Bitmap]::FromFile($tmp)
        try {
            $stripH = if ($startBounds) { [int]$startBounds.height + 24 } else { 90 }
            $cropW = if ($startBounds) { [Math]::Min($bmp.Width, [int]($startBounds.x + $startBounds.width + 24)) } else { [Math]::Min(720, $bmp.Width) }
            $rect = New-Object System.Drawing.Rectangle(0, ($bmp.Height - $stripH), $cropW, $stripH)
            $crop = $bmp.Clone($rect, $bmp.PixelFormat)
            try {
                $crop.Save($TaskbarCropOut, [System.Drawing.Imaging.ImageFormat]::Png)
            } finally {
                $crop.Dispose()
            }
        } finally {
            $bmp.Dispose()
        }
        Write-Output "CROP      : saved to $TaskbarCropOut"
    } finally {
        if (Test-Path $tmp) { Remove-Item -Force $tmp -ErrorAction SilentlyContinue }
    }
}

if ($failures.Count -gt 0) {
    Write-Output "RESULT    : FAILED"
    foreach ($f in $failures) { Write-Output "  - $f" }
    exit 1
}

Write-Output "RESULT    : PASS (headless Windows UIA + taskbar geometry verified)"
exit 0
