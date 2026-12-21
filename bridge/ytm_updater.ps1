#Requires -Version 5.1
<#
.SYNOPSIS
    YTMusicTaskbar Auto-Updater.
    Checks GitHub Releases for newer versions, verifies SHA-256 against SHA256SUMS.txt,
    and runs the unified one-file installer so skin, bridge, plugins, and the Kodi add-on
    stay 100% version-locked.
#>
param(
    [ValidateSet("Auto", "Prompt", "Manual")]
    [string]$Mode = "Manual",
    [switch]$SilentCheck,
    [switch]$CheckOnly,
    [string]$Repo = "marcinbuk/YTMusicTaskbar",
    [string]$CurrentVersion = ""
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$logDir = Join-Path $env:LOCALAPPDATA "YTMusicTaskbar\logs"
New-Item -ItemType Directory -Force -Path $logDir -ErrorAction SilentlyContinue | Out-Null
$logFile = Join-Path $logDir "updater.log"

function Write-UpdLog {
    param([string]$Msg)
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $Msg"
    Add-Content -Path $logFile -Value $line -Encoding UTF8 -ErrorAction SilentlyContinue
}

function Get-LocalVersion {
    if ($CurrentVersion) { return ($CurrentVersion.Trim() -replace '^[vV]', '') }
    $cands = @(
        (Join-Path $PSScriptRoot "version.json"),
        "$env:APPDATA\Rainmeter\version.json",
        "$env:LOCALAPPDATA\YTMusicTaskbar\version.json",
        (Join-Path (Split-Path -Parent $PSScriptRoot) "version.json")
    )
    foreach ($c in $cands) {
        if ($c -and (Test-Path $c)) {
            try {
                $j = Get-Content -Path $c -Raw -Encoding UTF8 | ConvertFrom-Json
                if ($j.version) { return ([string]$j.version).Trim() -replace '^[vV]', '' }
            } catch {}
        }
    }
    return "0.0.0"
}

function Parse-SemVer {
    param([string]$V)
    $clean = ($V.Trim() -replace '^[vV]', '') -replace '-.*$', ''
    try { return [version]$clean } catch { return [version]"0.0.0" }
}

function Get-BridgeStatus {
    try { return Invoke-RestMethod -Uri "http://127.0.0.1:26539/status" -TimeoutSec 2 -ErrorAction Stop } catch { return $null }
}

function Test-PlaybackActive {
    param($Status)
    if ($Status.pear -and $Status.pear.alive -and $Status.pear.state -eq 0) { return $true }
    if ($Status.kodi -and $Status.kodi.alive -and $Status.kodi.state -eq 0) { return $true }
    return $false
}

function Show-Msg {
    param([string]$Text, [string]$Title = "YTMusicTaskbar — Updates", [string]$Icon = "Information")
    Add-Type -AssemblyName System.Windows.Forms
    $ic = [System.Windows.Forms.MessageBoxIcon]::$Icon
    [System.Windows.Forms.MessageBox]::Show($Text, $Title, [System.Windows.Forms.MessageBoxButtons]::OK, $ic) | Out-Null
}

function Ask-YesNo {
    param([string]$Text, [string]$Title = "YTMusicTaskbar — Updates")
    Add-Type -AssemblyName System.Windows.Forms
    $res = [System.Windows.Forms.MessageBox]::Show(
        $Text, $Title,
        [System.Windows.Forms.MessageBoxButtons]::YesNo,
        [System.Windows.Forms.MessageBoxIcon]::Question
    )
    return ($res -eq [System.Windows.Forms.DialogResult]::Yes)
}

function Verify-Sha256 {
    param([string]$FilePath, [string]$SumsText)
    $fileName = Split-Path -Leaf $FilePath
    $expected = $null
    foreach ($line in ($SumsText -split "`r?`n")) {
        if ($line -match '^\s*([0-9a-fA-F]{64})\s+\*?(.+?)\s*$') {
            if ($Matches[2].Trim() -ieq $fileName) {
                $expected = $Matches[1].ToLowerInvariant()
                break
            }
        }
    }
    if (-not $expected) {
        throw "No SHA-256 checksum was found for $fileName in SHA256SUMS.txt."
    }
    $actual = (Get-FileHash -Path $FilePath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $expected) {
        throw "SHA-256 checksum mismatch for $fileName (expected $expected, got $actual)."
    }
    return $true
}

$localVerStr = Get-LocalVersion
$localVer = Parse-SemVer $localVerStr

try {
    $rel = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" -Headers @{ "User-Agent" = "YTMusicTaskbar-Updater/$localVerStr" } -TimeoutSec 15
} catch {
    Write-UpdLog "Check failed: $($_.Exception.Message)"
    if ($Mode -eq "Manual" -and -not $SilentCheck -and -not $CheckOnly) {
        Show-Msg "Could not check for updates. Check your connection and try again.`n$($_.Exception.Message)" "YTMusicTaskbar — Updates" "Warning"
    }
    exit 0
}

$remoteTag = [string]$rel.tag_name
$remoteVerStr = $remoteTag -replace '^[vV]', ''
$remoteVer = Parse-SemVer $remoteVerStr
$hasUpdate = ($remoteVer -gt $localVer)

$exeAsset = $rel.assets | Where-Object { $_.name -match '^YTMusicTaskbar-Setup-v.*\.exe$' } | Select-Object -First 1
$sumAsset = $rel.assets | Where-Object { $_.name -ieq 'SHA256SUMS.txt' } | Select-Object -First 1

if ($CheckOnly) {
    [PSCustomObject]@{
        localVersion  = $localVerStr
        remoteVersion = $remoteVerStr
        remoteTag     = $remoteTag
        hasUpdate     = $hasUpdate
        installerUrl  = if ($exeAsset) { $exeAsset.browser_download_url } else { "" }
        sumsUrl       = if ($sumAsset) { $sumAsset.browser_download_url } else { "" }
        releaseUrl    = [string]$rel.html_url
    } | ConvertTo-Json -Depth 4
    exit 0
}

if (-not $hasUpdate) {
    Write-UpdLog "Up-to-date: local=$localVerStr remote=$remoteVerStr"
    if ($Mode -eq "Manual" -and -not $SilentCheck) {
        Show-Msg "You’re up to date with YTMusicTaskbar v$localVerStr."
    }
    exit 0
}

if (-not $exeAsset -or -not $sumAsset) {
    Write-UpdLog "Release $remoteTag missing installer or SHA256SUMS.txt; skipping."
    if ($Mode -eq "Manual" -and -not $SilentCheck) {
        Show-Msg "Version v$remoteVerStr is available, but its installer or SHA256SUMS.txt file is missing.`nSee: $($rel.html_url)" "YTMusicTaskbar — Updates" "Warning"
    }
    exit 0
}

# The background check never takes anyone out of a full-screen game or film, and Auto never interrupts music or Kodi
if ($SilentCheck -and $Mode -ne "Manual") {
    $status = Get-BridgeStatus
    if ($status.extras.fullScreen) {
        Write-UpdLog "Update v$remoteVerStr available, waiting while $($status.extras.fullScreen) is in full screen."
        exit 0
    }
    if ($Mode -eq "Auto" -and (Test-PlaybackActive $status)) {
        Write-UpdLog "Update v$remoteVerStr available, deferring silent install while media is actively playing."
        exit 0
    }
}

# Prompt user in Prompt / Manual modes
if ($Mode -ne "Auto") {
    $notes = ([string]$rel.body).Trim()
    if ($notes.Length -gt 480) { $notes = $notes.Substring(0, 480) + "..." }
    $msg = "YTMusicTaskbar v$remoteVerStr is available (you have v$localVerStr).`n`n$notes`n`nDownload it, verify the SHA-256 checksum, and install the update now?"
    if (-not (Ask-YesNo $msg)) {
        Write-UpdLog "User declined update to v$remoteVerStr."
        exit 0
    }
}

$dlDir = Join-Path $env:TEMP "YTMusicTaskbar-Update"
New-Item -ItemType Directory -Force -Path $dlDir | Out-Null
$exePath = Join-Path $dlDir $exeAsset.name
$sumsPath = Join-Path $dlDir "SHA256SUMS.txt"

try {
    Write-UpdLog "Downloading $($exeAsset.name) and SHA256SUMS.txt for v$remoteVerStr..."
    Invoke-WebRequest -Uri $sumAsset.browser_download_url -OutFile $sumsPath -UseBasicParsing -TimeoutSec 30
    Invoke-WebRequest -Uri $exeAsset.browser_download_url -OutFile $exePath -UseBasicParsing -TimeoutSec 180

    $sumsText = Get-Content -Path $sumsPath -Raw -Encoding UTF8
    Verify-Sha256 -FilePath $exePath -SumsText $sumsText | Out-Null
    Write-UpdLog "SHA-256 verified OK for $($exeAsset.name). Launching installer..."

    $instArgs = if ($Mode -eq "Auto" -and $SilentCheck) {
        @("/VERYSILENT", "/NORESTART", "/SUPPRESSMSGBOXES")
    } else {
        @("/SILENT", "/NORESTART")
    }
    Start-Process -FilePath $exePath -ArgumentList $instArgs
} catch {
    Write-UpdLog "Update failed: $($_.Exception.Message)"
    Remove-Item -Path $exePath -Force -ErrorAction SilentlyContinue
    if ($Mode -ne "Auto" -or -not $SilentCheck) {
        Show-Msg "Could not update to v$($remoteVerStr):`n$($_.Exception.Message)" "YTMusicTaskbar — Update failed" "Error"
    }
    exit 1
}
