#Requires -Version 5.1
<#
.SYNOPSIS
    Verifies or synchronizes parity between the GitHub repository and the local Windows
    live installation, and tells whether the installed YouTube Music app has the current patches.

    Private files of the live installation are never compared or copied in either direction:
      - @Resources\Settings.inc  (personal settings, TMDb key)
      - @Resources\Local.inc and @Resources\Local\  (personal additions to the skin)
#>
param(
    [ValidateSet("Check", "DeployToLive", "PullFromLive")]
    [string]$Mode = "Check",
    [string]$RepoRoot = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = "Stop"
$liveSkin = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "Rainmeter\Skins\YTMusicTaskbar"
$liveRm   = "$env:APPDATA\Rainmeter"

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
    "ReapplyPearPatches.cmd",
    "RestartBridgeAndWidget.cmd",
    "patch_pear_asar.mjs",
    "pear_asar_patches.json",
    "AdminGameHotkeys.ps1",
    "EnableAdminGameHotkeys.cmd",
    "DisableAdminGameHotkeys.cmd",
    "YTMHotkeys.exe",
    "ytm_auth.mjs",
    "ytm_auth.ps1",
    "ytm_daemon.vbs",
    "ytm_extras.mjs",
    "ytm_images.mjs",
    "ytm_kodi_search.ps1",
    "ytm_pear_bridge.mjs",
    "ytm_pear_bridge.vbs",
    "ytm_queue_save.ps1",
    "ytm_report_bug.ps1",
    "ytm_skin_files.json",
    "ytm_updater.ps1",
    "ytm_wall_tool.ps1"
)

# Plugin names come from version.json, so a renamed plugin needs no change here
$components = (Get-Content (Join-Path $RepoRoot "version.json") -Raw | ConvertFrom-Json).components
$pluginFiles = @($components.topPlugin, $components.keySkipPlugin, $components.queuePlugin, $components.seekPlugin, $components.wallPlugin)

$pairs = @()
foreach ($f in $skinFiles)   { $pairs += @{ Repo = "$RepoRoot\skin\$f";       Live = "$liveSkin\$f";        Label = "skin\$f" } }
foreach ($f in $bridgeFiles) { $pairs += @{ Repo = "$RepoRoot\bridge\$f";     Live = "$liveRm\$f";          Label = "bridge\$f" } }
foreach ($f in $pluginFiles) { $pairs += @{ Repo = "$RepoRoot\plugins\$f";    Live = "$liveRm\Plugins\$f";  Label = "plugins\$f" } }
$pairs += @{ Repo = "$RepoRoot\version.json"; Live = "$liveRm\version.json"; Label = "version.json" }

# Line ends depend on the checkout (CRLF or LF) and are no difference; programs are compared byte by byte.
# "-ceq" would overlook characters such as NUL, and Get-FileHash is missing in some environments.
function Test-SameFile([string]$A, [string]$B) {
    $latin1 = [Text.Encoding]::GetEncoding(28591) # one character per byte
    $texts = foreach ($f in $A, $B) {
        $text = $latin1.GetString([IO.File]::ReadAllBytes($f))
        if ($A -match '\.(dll|exe)$') { $text } else { $text -replace "`r`0?", "" }
    }
    return [string]::Equals($texts[0], $texts[1], [StringComparison]::Ordinal)
}

$diffs = 0
foreach ($p in $pairs) {
    if ($Mode -eq "DeployToLive") {
        $needCopy = $true
        if (Test-Path $p.Live) {
            $needCopy = -not (Test-SameFile $p.Repo $p.Live)
        }
        if ($needCopy) {
            $dir = Split-Path -Parent $p.Live
            New-Item -ItemType Directory -Force -Path $dir | Out-Null
            Copy-Item -Path $p.Repo -Destination $p.Live -Force
        }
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
    if (-not (Test-SameFile $p.Repo $p.Live)) {
        Write-Host "DIFF: $($p.Label)"
        $diffs++
    }
}

# Copying the patch file does not change YouTube Music: the patches must also be inside its app.asar
$node = Get-Command node.exe -ErrorAction SilentlyContinue
$appNote = "YouTube Music not checked"
if ($node -and $Mode -ne "PullFromLive") {
    $said = & $node.Source (Join-Path $RepoRoot "bridge\patch_pear_asar.mjs") --check
    if ($LASTEXITCODE -eq 0) {
        $appNote = "YouTube Music has the current patches"
    } elseif ($LASTEXITCODE -eq 3) {
        Write-Host "DIFF: YouTube Music. $("$said" -replace '^\[patch_pear_asar\] ', '')"
        $diffs++
    }
}

if ($diffs -eq 0) {
    Write-Host "PARITY OK ($($pairs.Count) public files identical between repo and live installation, $appNote)!"
} else {
    Write-Host "Found $diffs differing/missing files."
    exit 1
}
