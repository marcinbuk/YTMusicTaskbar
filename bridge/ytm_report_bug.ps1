#Requires -Version 5.1
<#
.SYNOPSIS
    YTMusicTaskbar Sanitized Diagnostic & Bug Log Reporter.
    Collects sanitized logs (no username, no API keys, no cookies/tokens),
    packages a ZIP on Desktop, copies summary to clipboard, and opens a pre-filled
    GitHub Issue on marcinbuk/YTMusicTaskbar so the author gets actionable logs.
#>
param(
    [string]$Repo = "marcinbuk/YTMusicTaskbar",
    [string]$SettingsPath = "",
    [string]$RainmeterAppData = "$env:APPDATA\Rainmeter",
    [string]$OutDir = "",
    [switch]$DryRun
)

$ErrorActionPreference = "Continue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Sanitize-DiagText {
    param([string]$Text)
    if (-not $Text) { return "" }
    $s = $Text
    # Mask Windows user profile paths (both current user and any C:\Users\<name>)
    if ($env:USERNAME) {
        $uEsc = [regex]::Escape($env:USERNAME)
        $s = [regex]::Replace($s, "(?i)([A-Z]:\\Users\\)$uEsc\b", '${1}<USER>')
        $s = [regex]::Replace($s, "(?i)(/Users/)$uEsc\b", '${1}<USER>')
    }
    $s = [regex]::Replace($s, "(?i)([A-Z]:\\Users\\)[^\\/\r\n\""']+", '${1}<USER>')
    # Mask personal keys / paths / tokens / auth headers
    $s = [regex]::Replace($s, "(?im)^(\s*TmdbApiKey\s*=).*$", '${1}<REDACTED>')
    $s = [regex]::Replace($s, "(?im)^(\s*MovieWallFolder\s*=\s*)\S.*$", '${1}<CUSTOM_FOLDER_SET>')
    $s = [regex]::Replace($s, "(?i)(Bearer\s+)[A-Za-z0-9._\-~+/=]+", '${1}<REDACTED>')
    $s = [regex]::Replace($s, "(?i)((?:api_?key|token|password|cookie|authorization)\s*[:=]\s*)[^\s&;""',}]+", '${1}<REDACTED>')
    return $s
}

function Read-TailSanitized {
    param([string]$Path, [int]$Lines = 80, [string]$FilterRegex = "")
    if (-not $Path -or -not (Test-Path $Path)) { return "(brak pliku)" }
    try {
        $raw = Get-Content -Path $Path -Tail $Lines -ErrorAction Stop
        if ($FilterRegex) {
            $raw = $raw | Where-Object { $_ -match $FilterRegex }
        }
        return Sanitize-DiagText (($raw -join "`n").Trim())
    } catch {
        return "(nie udało się odczytać: $($_.Exception.Message))"
    }
}

function Read-SettingsSanitized {
    param([string]$Hint)
    $p = $Hint
    if (-not $p -or -not (Test-Path $p)) {
        $p = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "Rainmeter\Skins\YTMusicTaskbar\@Resources\Settings.inc"
    }
    if (-not $p -or -not (Test-Path $p)) { return "(brak Settings.inc)" }
    try {
        $bytes = [System.IO.File]::ReadAllBytes($p)
        $txt = if ($bytes.Length -ge 2 -and $bytes[0] -eq 0xFF -and $bytes[1] -eq 0xFE) {
            [System.Text.Encoding]::Unicode.GetString($bytes, 2, $bytes.Length - 2)
        } else {
            [System.Text.Encoding]::UTF8.GetString($bytes)
        }
        $lines = ($txt -split "`r?`n") | Where-Object { $_.Trim() -and -not $_.Trim().StartsWith(";") }
        return Sanitize-DiagText ($lines -join "`n")
    } catch {
        return "(błąd odczytu Settings.inc)"
    }
}

function Get-VersionInfo {
    foreach ($c in @(
        (Join-Path $RainmeterAppData "version.json"),
        "$env:LOCALAPPDATA\YTMusicTaskbar\version.json",
        (Join-Path (Split-Path -Parent $PSScriptRoot) "version.json")
    )) {
        if ($c -and (Test-Path $c)) {
            try { return (Get-Content $c -Raw -Encoding UTF8 | ConvertFrom-Json) } catch {}
        }
    }
    return [PSCustomObject]@{ version = "unknown" }
}

$verObj = Get-VersionInfo
$ver = [string]$verObj.version
$osVer = [System.Environment]::OSVersion.VersionString
$nodeVer = ""
try {
    $nc = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($nc) { $nodeVer = (& $nc.Source -v 2>$null) }
} catch {}
$rmInstalled = Test-Path "$env:ProgramFiles\Rainmeter\Rainmeter.exe"
$pearInstalled = (Test-Path "$env:LOCALAPPDATA\Programs\youtube-music\YouTube Music.exe") -or (Test-Path "$env:LOCALAPPDATA\Programs\pear-desktop\Pear Desktop.exe")
$kodiInstalled = Test-Path "$env:APPDATA\Kodi"

$bridgeStatus = "(mostek nie odpowiada na 127.0.0.1:26539)"
try {
    $st = Invoke-RestMethod -Uri "http://127.0.0.1:26539/status" -TimeoutSec 2 -ErrorAction Stop
    $bridgeStatus = Sanitize-DiagText ($st | ConvertTo-Json -Depth 6)
} catch {}

$bridgeLog = Read-TailSanitized -Path (Join-Path $RainmeterAppData "ytm_pear_bridge.log") -Lines 100
$installLog = Read-TailSanitized -Path "$env:LOCALAPPDATA\YTMusicTaskbar\logs\install.log" -Lines 60
$updaterLog = Read-TailSanitized -Path "$env:LOCALAPPDATA\YTMusicTaskbar\logs\updater.log" -Lines 40
$rmLog = Read-TailSanitized -Path (Join-Path $RainmeterAppData "Rainmeter.log") -Lines 120 -FilterRegex "ERRO|WARN|YTM|WebNowPlaying"
$kodiLog = Read-TailSanitized -Path "$env:APPDATA\Kodi\kodi.log" -Lines 200 -FilterRegex "obrazwobrazie|elementum|ERROR|WARNING"
$settingsText = Read-SettingsSanitized -Hint $SettingsPath

$stamp = Get-Date -Format "yyyyMMdd-HHmm"
$staging = Join-Path $env:TEMP "YTMusicTaskbar-Diag-$stamp"
New-Item -ItemType Directory -Force -Path $staging | Out-Null

$envSummary = @"
- YTMusicTaskbar: v$ver
- Windows: $osVer
- Node.js: $(if ($nodeVer) { $nodeVer } else { "nie wykryto w PATH" })
- Rainmeter: $rmInstalled | Pear Desktop: $pearInstalled | Kodi: $kodiInstalled
- Timestamp: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss zzz")
"@

[System.IO.File]::WriteAllText((Join-Path $staging "01_environment.txt"), $envSummary, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText((Join-Path $staging "02_bridge_status.json"), $bridgeStatus, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText((Join-Path $staging "03_settings_sanitized.inc"), $settingsText, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText((Join-Path $staging "04_ytm_pear_bridge.log"), $bridgeLog, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText((Join-Path $staging "05_install.log"), $installLog, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText((Join-Path $staging "06_updater.log"), $updaterLog, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText((Join-Path $staging "07_rainmeter_errors.log"), $rmLog, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText((Join-Path $staging "08_kodi_filtered.log"), $kodiLog, [System.Text.UTF8Encoding]::new($false))

$destDir = if ($OutDir) { $OutDir } else {
    $desk = [Environment]::GetFolderPath("Desktop")
    if ($desk -and (Test-Path $desk)) { $desk } else { $env:TEMP }
}
New-Item -ItemType Directory -Force -Path $destDir -ErrorAction SilentlyContinue | Out-Null
$zipPath = Join-Path $destDir "YTMusicTaskbar-Logs-$stamp.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($staging, $zipPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)
Remove-Item -Path $staging -Recurse -Force -ErrorAction SilentlyContinue

# Concise Markdown summary for pre-filled GitHub Issue URL (kept safely under browser URL length limit)
$shortBridgeLog = (($bridgeLog -split "`r?`n") | Select-Object -Last 25) -join "`n"
if ($shortBridgeLog.Length -gt 1800) { $shortBridgeLog = $shortBridgeLog.Substring($shortBridgeLog.Length - 1800) }
$shortStatus = $bridgeStatus
if ($shortStatus.Length -gt 1000) { $shortStatus = $shortStatus.Substring(0, 1000) + "`n..." }

$issueBody = @"
### Opis problemu
*(Napisz krótko co nie działa lub co się wydarzyło)*

### Środowisko
$envSummary

### Status mostka (`/status`)
``````json
$shortStatus
``````

### Ostatnie logi mostka (`ytm_pear_bridge.log`)
``````text
$shortBridgeLog
``````

*(Pełna paczka zanonimizowanych logów została zapisana w: `YTMusicTaskbar-Logs-$stamp.zip` — możesz ją opcjonalnie przeciągnąć do tego zgłoszenia.)*
"@

if ($DryRun) {
    Write-Output "DRYRUN_ZIP=$zipPath"
    Write-Output "DRYRUN_BODY_LEN=$($issueBody.Length)"
    exit 0
}

try { Set-Clipboard -Value $issueBody } catch {}

$titleEnc = [System.Uri]::EscapeDataString("[Bug v$ver] ")
$bodyEnc = [System.Uri]::EscapeDataString($issueBody)
$issueUrl = "https://github.com/$Repo/issues/new?labels=bug&title=$titleEnc&body=$bodyEnc"
if ($issueUrl.Length -gt 7500) {
    $shortBody = "### Opis problemu`n`n### Środowisko`n$envSummary`n`n*(Wklej logi ze schowka Ctrl+V lub przeciągnij plik `YTMusicTaskbar-Logs-$stamp.zip` z pulpitu.)*"
    $issueUrl = "https://github.com/$Repo/issues/new?labels=bug&title=$titleEnc&body=$([System.Uri]::EscapeDataString($shortBody))"
}

Start-Process $issueUrl

Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.MessageBox]::Show(
    "Zebrano zanonimizowane logi (bez haseł, kluczy API i nazwy użytkownika).`n`n" +
    "1. Otworzyłem gotowy formularz zgłoszenia błędu na GitHubie — opisz krótko problem i kliknij Create.`n" +
    "2. Pełną paczkę logów zapisałem tutaj (możesz ją przeciągnąć do zgłoszenia):`n$zipPath`n`n" +
    "Podsumowanie logów zostało też skopiowane do schowka (Ctrl+V).",
    "YTMusicTaskbar — Wyślij logi",
    [System.Windows.Forms.MessageBoxButtons]::OK,
    [System.Windows.Forms.MessageBoxIcon]::Information
) | Out-Null
