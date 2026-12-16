#Requires -Version 5.1
<#
.SYNOPSIS
    Helper for updating WallpaperMode in YTMusicTaskbar Settings.inc
    while preserving UTF-16 LE BOM / UTF-8 encoding and all other settings.
#>
param(
    [ValidateSet("SetSettings")]
    [string]$Action = "SetSettings",
    [string]$SettingsPath = "",
    [ValidateSet("", "Ambient", "Center", "Fill", "Off")]
    [string]$WallpaperMode = ""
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
    foreach ($c in $cands) { if ($c -and (Test-Path $c)) { return $c } }
    return $Hint
}

function Update-SettingsInc {
    param([string]$Path, [hashtable]$Updates)
    if (-not $Path -or -not (Test-Path $Path)) { return $false }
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
    $eol = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
    $lines = $text -split "`r?`n"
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
    if ($enc -eq "utf16le-bom") {
        $bodyBytes = [System.Text.Encoding]::Unicode.GetBytes($newText)
        $outBytes = New-Object byte[] ($bodyBytes.Length + 2)
        $outBytes[0] = 0xFF; $outBytes[1] = 0xFE
        [Array]::Copy($bodyBytes, 0, $outBytes, 2, $bodyBytes.Length)
    } elseif ($enc -eq "utf8-bom") {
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

$resolved = Resolve-SettingsInc -Hint $SettingsPath
if ($WallpaperMode -and $resolved -and (Test-Path $resolved)) {
    Update-SettingsInc -Path $resolved -Updates @{ WallpaperMode = $WallpaperMode } | Out-Null
}
exit 0
