#Requires -Version 5.1
<#
.SYNOPSIS
    Verifies or synchronizes 1-to-1 parity between the GitHub repository and the local
    Windows live installation (preserving private Settings.inc values: TmdbApiKey & MovieWallFolder).
#>
param(
    [ValidateSet("Check", "DeployToLive", "PullFromLive")]
    [string]$Mode = "Check",
    [string]$RepoRoot = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = "Stop"
$liveSkin = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "Rainmeter\Skins\YTMusicTaskbar"
$liveRm   = "$env:APPDATA\Rainmeter"
$liveWall = "$env:LOCALAPPDATA\YTMusicTaskbar\wallpapers"

$skinFiles = @(
    "YTMusicTaskbar.ini",
    "@Resources\Sources.inc",
    "Kodi\Kodi.ini",
    "Queue\Queue.ini",
    "Streams\Streams.ini",
    "TitleTip\TitleTip.ini",
    "Volume\Volume.ini"
)

$bridgeFiles = @(
    "AktywujPlaylisty.cmd",
    "OdswiezMostek.cmd",
    "patch_pear_asar.mjs",
    "pear_asar_patches.json",
    "WlaczKlawiszeDlaGierAdmin.cmd",
    "WylaczKlawiszeDlaGierAdmin.cmd",
    "YTMHotkeys.exe",
    "ytm_daemon.vbs",
    "ytm_extras.mjs",
    "ytm_kodi_search.ps1",
    "ytm_pear_bridge.mjs",
    "ytm_pear_bridge.vbs",
    "ytm_queue_save.ps1",
    "ytm_report_bug.ps1",
    "ytm_skin_files.json",
    "ytm_updater.ps1",
    "ytm_wall_tool.ps1"
)

$pluginFiles = @("TaskbarTop6.dll", "YTMKeySkip.dll", "YTMQueue22.dll", "YTMSeek.dll", "YTMWall7.dll")
$wallFiles   = @("index.html", "server.mjs", "set_slideshow.ps1", "sources.mjs")

$pairs = @()
foreach ($f in $skinFiles)   { $pairs += @{ Repo = "$RepoRoot\skin\$f";       Live = "$liveSkin\$f";        Label = "skin\$f" } }
foreach ($f in $bridgeFiles) { $pairs += @{ Repo = "$RepoRoot\bridge\$f";     Live = "$liveRm\$f";          Label = "bridge\$f" } }
foreach ($f in $pluginFiles) { $pairs += @{ Repo = "$RepoRoot\plugins\$f";    Live = "$liveRm\Plugins\$f";  Label = "plugins\$f" } }
foreach ($f in $wallFiles)   { $pairs += @{ Repo = "$RepoRoot\wallpapers\$f"; Live = "$liveWall\$f";        Label = "wallpapers\$f" } }
$pairs += @{ Repo = "$RepoRoot\version.json"; Live = "$liveRm\version.json"; Label = "version.json" }

$diffs = 0
foreach ($p in $pairs) {
    if ($Mode -eq "DeployToLive") {
        $dir = Split-Path -Parent $p.Live
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
        Copy-Item -Path $p.Repo -Destination $p.Live -Force
    } elseif ($Mode -eq "PullFromLive") {
        if (Test-Path $p.Live) {
            Copy-Item -Path $p.Live -Destination $p.Repo -Force
        }
    }

    $rOk = Test-Path $p.Repo
    $lOk = Test-Path $p.Live
    if (-not $rOk -or -not $lOk) {
        Write-Host "MISSING: $($p.Label) (repo=$rOk live=$lOk)"
        $diffs++
        continue
    }
    $h1 = (Get-FileHash $p.Repo -Algorithm SHA256).Hash
    $h2 = (Get-FileHash $p.Live -Algorithm SHA256).Hash
    if ($h1 -ne $h2) {
        Write-Host "DIFF: $($p.Label)"
        $diffs++
    }
}

if ($diffs -eq 0) {
    Write-Host "1-TO-1 PARITY OK ($($pairs.Count) files identical between repo and live installation)!"
} else {
    Write-Host "Found $diffs differing/missing files."
    exit 1
}
