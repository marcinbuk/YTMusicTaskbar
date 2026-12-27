#Requires -Version 5.1
<#
.SYNOPSIS
    YTMusicTaskbar Sanitized Diagnostic & Bug Log Reporter.
    Collects sanitized logs (no username, no API keys, no cookies/tokens),
    packages a ZIP on Desktop, copies a summary to the clipboard, and opens a new GitHub issue
    on marcinbuk/YTMusicTaskbar. The page gets only the versions: the logs stay on this PC until
    the user has looked at them and pastes or attaches them.
#>
param(
    [string]$Repo = "marcinbuk/YTMusicTaskbar",
    [string]$SettingsPath = "",
    [string]$RainmeterAppData = "$env:APPDATA\Rainmeter",
    [string]$KodiLogPath = "$env:APPDATA\Kodi\kodi.log",
    [int]$BridgePort = 26539,
    [string]$OutDir = "",
    [switch]$DryRun
)

$ErrorActionPreference = "Continue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Sanitize-DiagText {
    param([string]$Text)
    if (-not $Text) { return "" }
    $s = $Text
    $secretKey = '(?:api[_-]?key|access[_-]?token|refresh[_-]?token|token|password|passwd|secret|cookie|authorization|sapisid|session[_-]?id)'
    # Addresses: user:password@server, the user and password in the path of a TV stream, and keys in the query
    $s = [regex]::Replace($s, '(?i)\b([a-z][a-z0-9+.-]*://)[^/\s"''<>]+@', '${1}<REDACTED>@')
    $s = [regex]::Replace($s, '(?i)(://[^/\s"''<>]+/(?:live|movie|series)/)[^/\s"''<>]+/[^/\s"''<>]+/', '${1}<REDACTED>/')
    $s = [regex]::Replace($s, '(?i)([?&](?:key|sig|signature|auth|pass|pwd|jwt|user|username|login)=)[^\s&"''<>]+', '${1}<REDACTED>')
    # Whole header values: "Authorization: Basic xyz", "Cookie: a=1; b=2", also with = instead of :
    $s = [regex]::Replace($s, '(?i)\b((?:(?:proxy-)?authorization|(?:set-)?cookie)\s*[:=]\s*)[^\r\n"''<]+', '${1}<REDACTED>')
    # Quoted values whose name says that they are secret, in JSON, Python ('Cookie': b'a=1; b=2') and INI files (password="a b"),
    # and in JSON inside a JSON text (\"token\":\"...\"). The end of the line ends a text that was cut off.
    $s = [regex]::Replace($s, '(?i)((?:["''][A-Za-z0-9_-]*' + $secretKey + '[A-Za-z0-9_-]*["'']|' + $secretKey + ')\s*[:=]\s*[ubr]{0,2})(["''])(?:(?!\2)[^\\\r\n]|\\.)*(?:\2|(?=[\r\n])|\z)', '${1}${2}<REDACTED>${2}')
    $s = [regex]::Replace($s, '(?i)(' + $secretKey + '[A-Za-z0-9_-]*\\+["'']\s*[:=]\s*\\+["''])(?:(?!\\+["''])[^\r\n])*', '${1}<REDACTED>')
    # key=value and key: value (URLs, INI lines, log lines)
    $s = [regex]::Replace($s, '(?i)(' + $secretKey + '["'']?\s*[:=]\s*["'']?)(?![ubr]{1,2}["''])[^\s&;"'',}<>]+', '${1}<REDACTED>')
    # The same without a name: "Bearer ...", "SAPISIDHASH ...", "Basic dXNlcjpw", and signed tokens (JWT)
    $s = [regex]::Replace($s, '(?i)\b((?:Bearer|SAPISID\w*HASH|Digest|Negotiate|NTLM)\s+)[A-Za-z0-9._\-~+/=]{8,}', '${1}<REDACTED>')
    $s = [regex]::Replace($s, '\b([Bb]asic\s+)(?=[A-Za-z0-9+/]*[A-Z0-9+/=])[A-Za-z0-9+/]{8,}={0,2}(?![A-Za-z0-9])', '${1}<REDACTED>')
    $s = [regex]::Replace($s, '\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*', '<REDACTED>')
    # Personal settings
    $s = [regex]::Replace($s, '(?im)^(\s*TmdbApiKey\s*=).*$', '${1}<REDACTED>')
    $s = [regex]::Replace($s, '(?im)^(\s*MovieWallFolder\s*=\s*)\S.*$', '${1}<CUSTOM_FOLDER_SET>')
    # Windows profile paths: C:\Users\<name>, C:/Users/<name>, JSON's C:\\Users\\<name>, \\PC\Users\<name>, and C%3A%5CUsers%5C<name> from addresses
    $slash = '(?:\\|/|%(?:25)*(?:5c|2f))'
    $s = [regex]::Replace($s, '(?i)((?::|%(?:25)*3a|(?:\\\\|//)[^\\/\s"'']+)' + $slash + '+Users' + $slash + '+)(?:(?!' + $slash + ')[^\r\n"''&?<])+', '${1}<USER>')
    # The Windows account name anywhere else (custom folders, messages), also right after an escaped character (%5C<name>)
    if ($env:USERNAME -and $env:USERNAME.Length -ge 4) {
        $names = @($env:USERNAME, [Uri]::EscapeDataString($env:USERNAME)) | Select-Object -Unique | ForEach-Object { [regex]::Escape($_) }
        $s = [regex]::Replace($s, '(?i)(?:(?<![A-Za-z0-9])|(?<=%[0-9A-F]{2}))(?:' + ($names -join '|') + ')(?![A-Za-z0-9])', '<USER>')
    }
    # E-mail addresses
    $s = [regex]::Replace($s, '(?i)[a-z0-9._%+-]+(?:@|%40)[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}', '<EMAIL>')
    return $s
}

function Read-TailSanitized {
    param([string]$Path, [int]$Lines = 80, [string]$FilterRegex = "")
    if (-not $Path -or -not (Test-Path $Path)) { return "(file not found)" }
    try {
        # With a filter, keep the last matching lines of a longer stretch: Kodi writes a lot between them
        $tail = if ($FilterRegex) { $Lines * 10 } else { $Lines }
        $raw = Get-Content -Path $Path -Tail $tail -ErrorAction Stop
        if ($FilterRegex) {
            $raw = @($raw | Where-Object { $_ -match $FilterRegex } | Select-Object -Last $Lines)
        }
        return Sanitize-DiagText (($raw -join "`n").Trim())
    } catch {
        return Sanitize-DiagText "(could not read file: $($_.Exception.Message))" # the message has the path in it
    }
}

function Read-SettingsSanitized {
    param([string]$Hint)
    $p = $Hint
    if (-not $p -or -not (Test-Path $p)) {
        $p = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "Rainmeter\Skins\YTMusicTaskbar\@Resources\Settings.inc"
    }
    if (-not $p -or -not (Test-Path $p)) { return "(Settings.inc not found)" }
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
        return "(could not read Settings.inc)"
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

$bridgeStatus = "(bridge is not responding at 127.0.0.1:26539)"
try {
    . (Join-Path $PSScriptRoot "ytm_auth.ps1")
    $bridgeStatus = Sanitize-DiagText (Invoke-YtmBridge "/status" -Method GET -Port $BridgePort -TimeoutMs 2000)
} catch {}

$bridgeLog = Read-TailSanitized -Path (Join-Path $RainmeterAppData "ytm_pear_bridge.log") -Lines 100
$installLog = Read-TailSanitized -Path "$env:LOCALAPPDATA\YTMusicTaskbar\logs\install.log" -Lines 60
$updaterLog = Read-TailSanitized -Path "$env:LOCALAPPDATA\YTMusicTaskbar\logs\updater.log" -Lines 40
$rmLog = Read-TailSanitized -Path (Join-Path $RainmeterAppData "Rainmeter.log") -Lines 120 -FilterRegex "ERRO|WARN|YTM|WebNowPlaying"
# The PiP add-on logs as [script.ytmusictaskbar.pip]; [script.obrazwobrazie] is its old name
$kodiLog = Read-TailSanitized -Path $KodiLogPath -Lines 200 -FilterRegex "ytmusictaskbar\.pip|obrazwobrazie|elementum|ERROR|WARNING"
$settingsText = Read-SettingsSanitized -Hint $SettingsPath

$stamp = Get-Date -Format "yyyyMMdd-HHmm"
$staging = Join-Path $env:TEMP "YTMusicTaskbar-Diag-$stamp"
New-Item -ItemType Directory -Force -Path $staging | Out-Null

$envSummary = @"
- YTMusicTaskbar: v$ver
- Windows: $osVer
- Node.js: $(if ($nodeVer) { $nodeVer } else { "not found on PATH" })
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

# Concise Markdown summary for the clipboard
$shortBridgeLog = (($bridgeLog -split "`r?`n") | Select-Object -Last 25) -join "`n"
if ($shortBridgeLog.Length -gt 1800) { $shortBridgeLog = $shortBridgeLog.Substring($shortBridgeLog.Length - 1800) }
$shortStatus = $bridgeStatus
if ($shortStatus.Length -gt 1000) { $shortStatus = $shortStatus.Substring(0, 1000) + "`n..." }

$issueBody = @"
### What happened?
*(Briefly describe what went wrong or what you expected to happen.)*

### Environment
$envSummary

### Bridge status (`/status`)
``````json
$shortStatus
``````

### Recent bridge logs (`ytm_pear_bridge.log`)
``````text
$shortBridgeLog
``````

*(A log bundle is available as `YTMusicTaskbar-Logs-$stamp.zip`. Review it before attaching it to this report.)*
"@

if ($DryRun) {
    Write-Output "DRYRUN_ZIP=$zipPath"
    Write-Output "DRYRUN_BODY_LEN=$($issueBody.Length)"
    exit 0
}

try { Set-Clipboard -Value $issueBody } catch {}

# Opening the page already sends its address to GitHub, so there is nothing from the logs in it
$titleEnc = [System.Uri]::EscapeDataString("[Bug v$ver] ")
$pageBody = "### What happened?`n`n`n### Environment`n$envSummary`n`n### Logs`n*(Paste the summary here with Ctrl+V, or attach YTMusicTaskbar-Logs-$stamp.zip from your Desktop.)*"
$issueUrl = "https://github.com/$Repo/issues/new?labels=bug&title=$titleEnc&body=$([System.Uri]::EscapeDataString($pageBody))"

Start-Process $issueUrl

Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.MessageBox]::Show(
    "Anonymized logs are ready. Passwords, API keys, and your Windows account name were removed.`n`n" +
    "1. A GitHub issue form is open. Describe the problem.`n" +
    "2. A short log summary is in your clipboard. Paste it into the form (Ctrl+V) and look through it.`n" +
    "3. The full log bundle is saved here. You can look inside and attach it as well:`n$zipPath`n`n" +
    "Nothing from the logs was sent. It is public once you click Create.",
    "YTMusicTaskbar — Send logs",
    [System.Windows.Forms.MessageBoxButtons]::OK,
    [System.Windows.Forms.MessageBoxIcon]::Information
) | Out-Null
