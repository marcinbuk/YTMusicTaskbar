#Requires -Version 5.1
<#
.SYNOPSIS
    Helper for YTMusicTaskbar wallpaper actions (native folder picker,
    Watchlist Wallpapers Studio launcher, and UTF-16 Settings.inc updater).
#>
param(
    [ValidateSet("PickFolder", "OpenStudio", "SetSettings")]
    [string]$Action = "OpenStudio",
    [string]$SettingsPath = "",
    [string]$WallpaperMode = "",
    [string]$MovieWallFolder = "",
    [string]$MovieWallMinutes = "",
    [switch]$ClearMovieWallFolder,
    [int]$Port = 18765
)

$ErrorActionPreference = "Stop"

function Resolve-SettingsInc {
    param([string]$Hint)
    if ($Hint -and (Test-Path $Hint)) { return $Hint }
    $docs = [Environment]::GetFolderPath("MyDocuments")
    $cands = @(
        (Join-Path $docs "Rainmeter\Skins\YTMusicTaskbar\@Resources\Settings.inc"),
        (Join-Path $env:USERPROFILE "Documents\Rainmeter\Skins\YTMusicTaskbar\@Resources\Settings.inc")
    )
    foreach ($c in $cands) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    return $Hint
}

function Read-SettingsInc {
    param([string]$Path)
    $bytes = [System.IO.File]::ReadAllBytes($Path)
    $enc = "utf8"
    if ($bytes.Length -ge 2 -and $bytes[0] -eq 0xFF -and $bytes[1] -eq 0xFE) {
        $enc = "utf16le-bom"
        $text = [System.Text.Encoding]::Unicode.GetString($bytes, 2, $bytes.Length - 2)
    } elseif ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF) {
        $enc = "utf8-bom"
        $text = [System.Text.Encoding]::UTF8.GetString($bytes, 3, $bytes.Length - 3)
    } else {
        $text = [System.Text.Encoding]::UTF8.GetString($bytes)
    }
    $vars = @{}
    foreach ($raw in ($text -split "`r?`n")) {
        $line = $raw.Trim()
        if (-not $line -or $line.StartsWith(";") -or $line.StartsWith("[")) { continue }
        $eq = $line.IndexOf("=")
        if ($eq -gt 0) {
            $vars[$line.Substring(0, $eq).Trim()] = $line.Substring($eq + 1).Trim()
        }
    }
    return @{ Encoding = $enc; Text = $text; Vars = $vars }
}

function Update-SettingsInc {
    param([string]$Path, [hashtable]$Updates)
    if (-not $Path -or -not (Test-Path $Path)) { return $false }
    $info = Read-SettingsInc -Path $Path
    $eol = if ($info.Text.Contains("`r`n")) { "`r`n" } else { "`n" }
    $lines = $info.Text -split "`r?`n"
    $pending = @{}
    foreach ($k in $Updates.Keys) {
        $pending[$k.ToLowerInvariant()] = @{ Key = $k; Val = [string]$Updates[$k] }
    }
    $outLines = New-Object System.Collections.Generic.List[string]
    foreach ($line in $lines) {
        if ($line -match '^(\s*)([A-Za-z0-9_]+)(\s*=.*)$') {
            $low = $Matches[2].ToLowerInvariant()
            if ($pending.ContainsKey($low)) {
                $item = $pending[$low]
                $pending.Remove($low)
                $outLines.Add("$($Matches[1])$($item.Key)=$($item.Val)")
                continue
            }
        }
        $outLines.Add($line)
    }
    foreach ($item in $pending.Values) {
        $outLines.Add("$($item.Key)=$($item.Val)")
    }
    $newText = ($outLines.ToArray() -join $eol)
    if ($info.Encoding -eq "utf16le-bom") {
        $bodyBytes = [System.Text.Encoding]::Unicode.GetBytes($newText)
        $outBytes = New-Object byte[] ($bodyBytes.Length + 2)
        $outBytes[0] = 0xFF; $outBytes[1] = 0xFE
        [Array]::Copy($bodyBytes, 0, $outBytes, 2, $bodyBytes.Length)
    } elseif ($info.Encoding -eq "utf8-bom") {
        $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($newText)
        $outBytes = New-Object byte[] ($bodyBytes.Length + 3)
        $outBytes[0] = 0xEF; $outBytes[1] = 0xBB; $outBytes[2] = 0xBF
        [Array]::Copy($bodyBytes, 0, $outBytes, 3, $bodyBytes.Length)
    } else {
        $outBytes = [System.Text.Encoding]::UTF8.GetBytes($newText)
    }
    $tmp = "$Path.tmp"
    [System.IO.File]::WriteAllBytes($tmp, $outBytes)
    Move-Item -Path $tmp -Destination $Path -Force
    return $true
}

function Find-RainmeterExe {
    $cands = @(
        "$env:ProgramFiles\Rainmeter\Rainmeter.exe",
        "${env:ProgramFiles(x86)}\Rainmeter\Rainmeter.exe",
        "$env:LOCALAPPDATA\Programs\Rainmeter\Rainmeter.exe"
    )
    foreach ($c in $cands) { if ($c -and (Test-Path $c)) { return $c } }
    return $null
}

function Refresh-Widget {
    $rm = Find-RainmeterExe
    if ($rm) {
        Start-Process -FilePath $rm -ArgumentList "!Refresh", "YTMusicTaskbar" -WindowStyle Hidden -ErrorAction SilentlyContinue
    }
}

function Find-NodeExe {
    $cmd = $null
    try { $cmd = Get-Command node.exe -ErrorAction SilentlyContinue } catch {}
    if ($cmd -and (Test-Path $cmd.Source)) { return $cmd.Source }
    $cands = @(
        "$env:ProgramFiles\nodejs\node.exe",
        "$env:LOCALAPPDATA\Programs\nodejs\node.exe",
        "${env:ProgramFiles(x86)}\nodejs\node.exe",
        "$env:NVM_SYMLINK\node.exe",
        "$env:USERPROFILE\scoop\shims\node.exe",
        "$env:USERPROFILE\.volta\bin\node.exe"
    )
    foreach ($c in $cands) {
        if ($c -and ($c -notmatch "%") -and (Test-Path $c)) { return $c }
    }
    $toolsNode = "$env:USERPROFILE\.tools\node"
    if (Test-Path $toolsNode) {
        $found = Get-ChildItem -Path $toolsNode -Directory -ErrorAction SilentlyContinue | ForEach-Object {
            $p = Join-Path $_.FullName "node.exe"
            if (Test-Path $p) { $p }
        } | Select-Object -First 1
        if ($found) { return $found }
    }
    return $null
}

function Find-StudioScript {
    $cands = @(
        "$env:LOCALAPPDATA\YTMusicTaskbar\wallpapers\server.mjs",
        (Join-Path (Split-Path -Parent $PSScriptRoot) "wallpapers\server.mjs"),
        (Join-Path $PSScriptRoot "wallpapers\server.mjs")
    )
    foreach ($c in $cands) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    return $null
}

$resolvedSettings = Resolve-SettingsInc -Hint $SettingsPath

if ($Action -eq "SetSettings") {
    $upd = @{}
    if ($WallpaperMode -in @("Ambient", "Center", "Fill", "Off")) {
        $upd["WallpaperMode"] = $WallpaperMode
    }
    if ($ClearMovieWallFolder) {
        $upd["MovieWallFolder"] = ""
    } elseif ($MovieWallFolder) {
        New-Item -ItemType Directory -Force -Path $MovieWallFolder -ErrorAction SilentlyContinue | Out-Null
        $upd["MovieWallFolder"] = $MovieWallFolder
    }
    if ($MovieWallMinutes -match '^\d+$') {
        $upd["MovieWallMinutes"] = $MovieWallMinutes
    }
    if ($upd.Count -gt 0 -and $resolvedSettings -and (Test-Path $resolvedSettings)) {
        Update-SettingsInc -Path $resolvedSettings -Updates $upd | Out-Null
    }
    exit 0
}

if ($Action -eq "PickFolder") {
    $initDir = ""
    if ($resolvedSettings -and (Test-Path $resolvedSettings)) {
        $info = Read-SettingsInc -Path $resolvedSettings
        $initDir = $info.Vars["MovieWallFolder"]
    }
    if (-not $initDir -or -not (Test-Path $initDir)) {
        $defDir = Join-Path ([Environment]::GetFolderPath("MyPictures")) "Tapety z watchlisty"
        if (Test-Path $defDir) { $initDir = $defDir } else { $initDir = [Environment]::GetFolderPath("MyPictures") }
    }
    Add-Type -AssemblyName System.Windows.Forms
    $form = New-Object System.Windows.Forms.Form
    $form.TopMost = $true
    $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
    $dlg.Description = "Wybierz folder tapet rezerwowych dla YTMusicTaskbar (pauza / start)"
    $dlg.ShowNewFolderButton = $true
    if ($initDir -and (Test-Path $initDir)) { $dlg.SelectedPath = $initDir }
    $res = $dlg.ShowDialog($form)
    $form.Dispose()
    if ($res -eq [System.Windows.Forms.DialogResult]::OK -and $dlg.SelectedPath) {
        if ($resolvedSettings -and (Test-Path $resolvedSettings)) {
            Update-SettingsInc -Path $resolvedSettings -Updates @{ MovieWallFolder = $dlg.SelectedPath } | Out-Null
            Refresh-Widget
        }
    }
    exit 0
}

if ($Action -eq "OpenStudio") {
    $url = "http://127.0.0.1:$Port/"
    # If already running, just open the browser tab immediately
    try {
        $r = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 1 -ErrorAction Stop
        if ($r -and $r.ok) {
            Start-Process $url
            exit 0
        }
    } catch {}

    $nodeExe = Find-NodeExe
    $serverJs = Find-StudioScript
    if (-not $nodeExe -or -not $serverJs) {
        Add-Type -AssemblyName System.Windows.Forms
        [System.Windows.Forms.MessageBox]::Show(
            "Nie znaleziono Node.js lub plików Studia Tapet.`nUruchom ponownie instalator YTMusicTaskbar.",
            "YTMusicTaskbar — Studio Tapet",
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Warning
        ) | Out-Null
        exit 1
    }

    $argList = @("`"$serverJs`"", "--port", "$Port")
    if ($resolvedSettings) {
        $argList += @("--settings", "`"$resolvedSettings`"")
    }
    Start-Process -FilePath $nodeExe -ArgumentList $argList -WindowStyle Hidden
    exit 0
}
