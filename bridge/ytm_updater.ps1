#Requires -Version 5.1
<#
.SYNOPSIS
    YTMusicTaskbar Auto-Updater.
    Checks GitHub Releases for newer versions, verifies SHA-256 against SHA256SUMS.txt,
    and runs the unified one-file installer so skin, bridge, plugins, wallpapers, and Kodi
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

function Test-PlaybackActive {
    try {
        $st = Invoke-RestMethod -Uri "http://127.0.0.1:26539/status" -TimeoutSec 2 -ErrorAction Stop
        if ($st.pear -and $st.pear.alive -and $st.pear.state -eq 0) { return $true }
        if ($st.kodi -and $st.kodi.alive -and $st.kodi.state -eq 0) { return $true }
    } catch {}
    return $false
}

function Show-Msg {
    param([string]$Text, [string]$Title = "YTMusicTaskbar — Aktualizacja", [string]$Icon = "Information")
    Add-Type -AssemblyName System.Windows.Forms
    $ic = [System.Windows.Forms.MessageBoxIcon]::$Icon
    [System.Windows.Forms.MessageBox]::Show($Text, $Title, [System.Windows.Forms.MessageBoxButtons]::OK, $ic) | Out-Null
}

function Ask-YesNo {
    param([string]$Text, [string]$Title = "YTMusicTaskbar — Aktualizacja")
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
        throw "Brak sumy kontrolnej SHA-256 dla pliku $fileName w SHA256SUMS.txt."
    }
    $actual = (Get-FileHash -Path $FilePath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $expected) {
        throw "Niezgodna suma SHA-256 dla $fileName (oczekiwano $expected, otrzymano $actual)."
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
        Show-Msg "Nie udało się sprawdzić aktualizacji (brak połączenia z GitHub).`n$($_.Exception.Message)" "YTMusicTaskbar — Aktualizacja" "Warning"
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
        Show-Msg "Masz najnowszą wersję YTMusicTaskbar (v$localVerStr)."
    }
    exit 0
}

if (-not $exeAsset -or -not $sumAsset) {
    Write-UpdLog "Release $remoteTag missing installer or SHA256SUMS.txt; skipping."
    if ($Mode -eq "Manual" -and -not $SilentCheck) {
        Show-Msg "Nowa wersja v$remoteVerStr jest na GitHubie, ale brakuje pliku instalatora lub SHA256SUMS.txt.`nSprawdź stronę: $($rel.html_url)" "YTMusicTaskbar — Aktualizacja" "Warning"
    }
    exit 0
}

# In background Auto mode, never interrupt active music or Kodi playback
if ($Mode -eq "Auto" -and $SilentCheck -and (Test-PlaybackActive)) {
    Write-UpdLog "Update v$remoteVerStr available, deferring silent install while media is actively playing."
    exit 0
}

# Prompt user in Prompt / Manual modes
if ($Mode -ne "Auto") {
    $notes = ([string]$rel.body).Trim()
    if ($notes.Length -gt 480) { $notes = $notes.Substring(0, 480) + "..." }
    $msg = "Dostępna jest nowa wersja YTMusicTaskbar: v$remoteVerStr (obecna: v$localVerStr).`n`n$notes`n`nCzy pobrać, zweryfikować SHA-256 i zainstalować aktualizację teraz?"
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
        Show-Msg "Aktualizacja do v$remoteVerStr nie powiodła się:`n$($_.Exception.Message)" "YTMusicTaskbar — Błąd aktualizacji" "Error"
    }
    exit 1
}
