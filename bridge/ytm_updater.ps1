#Requires -Version 5.1
<#
.SYNOPSIS
    YTMusicTaskbar Auto-Updater.
    Checks GitHub Releases for newer versions, verifies the signature of SHA256SUMS.txt and the SHA-256 in it,
    and runs the unified one-file installer so skin, bridge, plugins, and the Kodi add-on
    stay 100% version-locked.
    Exit code 10: there is an update, but it has to wait for a game, a film or music. The bridge asks again sooner then.
#>
param(
    [ValidateSet("Auto", "Prompt", "Manual")]
    [string]$Mode = "Manual",
    [switch]$SilentCheck,
    [switch]$CheckOnly,
    [string]$Repo = "marcinbuk/YTMusicTaskbar",
    [string]$CurrentVersion = "",
    [string]$RunSetup = "" # the script passes this to its own second stage: the checked installer to run
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$logDir = Join-Path $env:LOCALAPPDATA "YTMusicTaskbar\logs"
New-Item -ItemType Directory -Force -Path $logDir -ErrorAction SilentlyContinue | Out-Null
$logFile = Join-Path $logDir "updater.log"
$skipFile = Join-Path $env:LOCALAPPDATA "YTMusicTaskbar\update_skip.txt"

# The public keys of the maintainer (installer\new_release_key.ps1 adds one). With a key here, only a release that
# installer\sign_release.ps1 has signed is installed, so whoever gets into the GitHub account cannot send anybody a program.
$releaseKeys = @(
)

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
    try {
        . (Join-Path $PSScriptRoot "ytm_auth.ps1")
        return (Invoke-YtmBridge "/status" -Method GET -TimeoutMs 2000 | ConvertFrom-Json)
    } catch { return $null }
}

function Test-PlaybackActive {
    param($Status)
    if ($Status.pear -and $Status.pear.alive -and $Status.pear.state -eq 0) { return $true }
    if ($Status.kodi -and $Status.kodi.alive -and $Status.kodi.state -eq 0) { return $true }
    return $false
}

# Windows itself knows about a full-screen program. The widget reports one only while YouTube Music runs.
function Test-FullScreen {
    try {
        if (-not ("YTMusicTaskbar.Shell" -as [type])) {
            Add-Type -Namespace YTMusicTaskbar -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int state);'
        }
        $state = 0
        [void][YTMusicTaskbar.Shell]::SHQueryUserNotificationState([ref]$state)
        return ($state -in 2, 3, 4) # full screen, full-screen Direct3D, presentation
    } catch { return $false }
}

# Why the background check has to leave the update for later. It never takes anyone out of a full-screen game or film,
# and Auto never interrupts music or Kodi, a short pause included.
function Get-WaitReason {
    if (-not $SilentCheck -or $Mode -eq "Manual") { return "" }
    $status = Get-BridgeStatus
    if ($status.pear.alive -and $status.extras.fullScreen) { return "$($status.extras.fullScreen) is in full screen" }
    if (Test-FullScreen) { return "a program is in full screen" }
    if ($Mode -ne "Auto") { return "" }
    if (Test-PlaybackActive $status) { return "media is playing" }
    if ($null -ne $status.quietSec -and $status.quietSec -lt 600) { return "media was playing a moment ago" }
    return ""
}

# The background check leaves a version alone once the user said No to it or its Setup failed. "Check for updates" still offers it.
function Get-SkippedVersion {
    try { return ([string](Get-Content -Path $skipFile -TotalCount 1 -ErrorAction Stop)).Trim() } catch { return "" }
}
function Set-SkippedVersion {
    param([string]$Version)
    Set-Content -Path $skipFile -Value $Version -Encoding ASCII -ErrorAction SilentlyContinue
}

# The start of the release notes for the question: without the marks of Markdown, and no word cut in half
function Get-ShortNotes {
    param([string]$Text, [int]$Max = 480)
    $t = $Text.Trim() -replace "`r", "" -replace '(?m)^#+\s*', '' -replace '(?m)^[-*]\s+', "• " -replace '\*\*|`', '' -replace '\[([^\]]+)\]\([^)]+\)', '$1'
    if ($t.Length -le $Max) { return $t }
    return ($t.Substring(0, $Max) -replace '\s+\S*$', '') + "…"
}

$onTop = [int]0x40000 # MB_TOPMOST: the box comes a moment after the click and must not open behind other windows
function Show-Msg {
    param([string]$Text, [string]$Title = "YTMusicTaskbar — Updates", [string]$Icon = "Information")
    Add-Type -AssemblyName System.Windows.Forms
    $ic = [System.Windows.Forms.MessageBoxIcon]::$Icon
    [System.Windows.Forms.MessageBox]::Show($Text, $Title, [System.Windows.Forms.MessageBoxButtons]::OK, $ic, [System.Windows.Forms.MessageBoxDefaultButton]::Button1, [System.Windows.Forms.MessageBoxOptions]$onTop) | Out-Null
}

function Ask-YesNo {
    param([string]$Text, [string]$Title = "YTMusicTaskbar — Updates")
    Add-Type -AssemblyName System.Windows.Forms
    $res = [System.Windows.Forms.MessageBox]::Show(
        $Text, $Title,
        [System.Windows.Forms.MessageBoxButtons]::YesNo,
        [System.Windows.Forms.MessageBoxIcon]::Question,
        [System.Windows.Forms.MessageBoxDefaultButton]::Button1,
        [System.Windows.Forms.MessageBoxOptions]$onTop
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
    # Not Get-FileHash: Windows PowerShell does not find it when the bridge was started from a PowerShell 7 window
    $stream = [IO.File]::OpenRead($FilePath)
    try {
        $actual = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($stream)).Replace("-", "").ToLowerInvariant()
    } finally { $stream.Dispose() }
    if ($actual -ne $expected) {
        throw "SHA-256 checksum mismatch for $fileName (expected $expected, got $actual)."
    }
    return $true
}

function Test-Signature {
    param([byte[]]$Data, [string]$Signature, [string[]]$Keys)
    try { $sig = [Convert]::FromBase64String($Signature) } catch { return $false }
    foreach ($key in $Keys) {
        $rsa = New-Object Security.Cryptography.RSACryptoServiceProvider
        try {
            $rsa.FromXmlString($key)
            if ($rsa.VerifyData($Data, "SHA256", $sig)) { return $true }
        } finally { $rsa.Dispose() }
    }
    return $false
}

# One update at a time: the background check must not put a second question or a second Setup on top of an open one
if (-not $CheckOnly) {
    $free = $false
    $mutex = New-Object System.Threading.Mutex($true, "Local\YTMusicTaskbarUpdater", [ref]$free)
    if (-not $free) {
        $patience = if ($RunSetup) { 60000 } elseif ($SilentCheck) { 0 } else { 8000 }
        try { $free = $mutex.WaitOne($patience) } catch [System.Threading.AbandonedMutexException] { $free = $true }
    }
    if (-not $free) {
        Write-UpdLog "Another update check is still open."
        if ($Mode -eq "Manual" -and -not $SilentCheck -and -not $RunSetup) {
            Show-Msg "YTMusicTaskbar is already updating, or it is asking you about an update in another window."
        }
        exit 0
    }
}

# Second stage, in a process of its own. Setup closes the widget, YouTube Music and the bridge before it copies anything,
# and Windows ends the first stage together with the bridge that started it. So this one waits for Setup and, if Setup
# failed, starts everything again and leaves that version alone.
if ($RunSetup) {
    $setupArgs = if ($Mode -eq "Auto") { @("/VERYSILENT", "/NORESTART", "/SUPPRESSMSGBOXES") } else { @("/SILENT", "/NORESTART") }
    $code = -1
    try {
        $setup = Start-Process -FilePath $RunSetup -ArgumentList $setupArgs -PassThru
        $null = $setup.Handle # without this Windows PowerShell forgets the exit code
        $setup.WaitForExit()
        $code = $setup.ExitCode
    } catch { Write-UpdLog "Setup did not start: $($_.Exception.Message)" }
    # This one, and those that versions up to 2.5.0 left here after every update
    Get-ChildItem -Path (Split-Path -Parent $RunSetup) -Filter "YTMusicTaskbar-Setup-v*.exe" -File -ErrorAction SilentlyContinue |
        Remove-Item -Force -ErrorAction SilentlyContinue
    if ($code -eq 0) {
        Write-UpdLog "Setup finished."
        exit 0
    }
    Write-UpdLog "Setup ended with code $code. Starting the widget again."
    if ($RunSetup -match '-v(\d+(\.\d+)+)\.exe$') { Set-SkippedVersion $Matches[1] }
    Start-Process -FilePath (Join-Path $PSScriptRoot "RestartBridgeAndWidget.cmd") -WindowStyle Hidden
    if ($Mode -ne "Auto") { Show-Msg "The update did not finish (code $code). The widget is starting again." "YTMusicTaskbar — Update failed" "Error" }
    exit 1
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
if ($remoteTag -notmatch '^[vV]?\d+\.\d+\.\d+\z') {
    Write-UpdLog "The newest release is not a version: $remoteTag"
    $remoteTag = "v0.0.0"
}
$remoteVerStr = $remoteTag -replace '^[vV]', ''
$remoteVer = Parse-SemVer $remoteVerStr
$hasUpdate = ($remoteVer -gt $localVer)

# The files of a release have fixed names and addresses. The answer from GitHub only says whether they are there: the
# installer of another version, or a file from somewhere else, is not an update.
$exeName = "YTMusicTaskbar-Setup-v$remoteVerStr.exe"
$fileBase = "https://github.com/$Repo/releases/download/$remoteTag"
function Test-Asset([string]$Name) { return [bool]($rel.assets | Where-Object { $_.name -ceq $Name -and $_.browser_download_url -ceq "$fileBase/$Name" }) }
$needed = @($exeName, "SHA256SUMS.txt")
if ($releaseKeys) { $needed += "SHA256SUMS.txt.sig" }
$missing = @($needed | Where-Object { -not (Test-Asset $_) })

if ($CheckOnly) {
    [PSCustomObject]@{
        localVersion  = $localVerStr
        remoteVersion = $remoteVerStr
        remoteTag     = $remoteTag
        hasUpdate     = $hasUpdate
        installerUrl  = if ($missing -contains $exeName) { "" } else { "$fileBase/$exeName" }
        sumsUrl       = if ($missing -contains "SHA256SUMS.txt") { "" } else { "$fileBase/SHA256SUMS.txt" }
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

if ($missing) {
    Write-UpdLog "Release $remoteTag has no $($missing -join ', '); skipping."
    if ($Mode -eq "Manual" -and -not $SilentCheck) {
        Show-Msg "Version v$remoteVerStr is available, but it cannot be checked: $($missing -join ', ') is missing.`nTry again later, or see https://github.com/$Repo/releases" "YTMusicTaskbar — Updates" "Warning"
    }
    exit 0
}

if ($SilentCheck -and (Get-SkippedVersion) -eq $remoteVerStr) {
    Write-UpdLog "Update v$remoteVerStr available, but the user declined it or its Setup failed; leaving it for ""Check for updates""."
    exit 0
}

$wait = Get-WaitReason
if ($wait) {
    Write-UpdLog "Update v$remoteVerStr available, waiting: $wait."
    exit 10
}

# Prompt user in Prompt / Manual modes
if ($Mode -ne "Auto") {
    $notes = Get-ShortNotes ([string]$rel.body)
    $msg = "YTMusicTaskbar v$remoteVerStr is available (you have v$localVerStr).`n`n$notes`n`nDownload it, check that it is genuine, and install the update now?"
    if (-not (Ask-YesNo $msg)) {
        Write-UpdLog "User declined update to v$remoteVerStr."
        if ($SilentCheck) { Set-SkippedVersion $remoteVerStr }
        exit 0
    }
}

$dlDir = Join-Path $env:TEMP "YTMusicTaskbar-Update"
New-Item -ItemType Directory -Force -Path $dlDir | Out-Null
$exePath = Join-Path $dlDir $exeName
$sumsPath = Join-Path $dlDir "SHA256SUMS.txt"

try {
    Write-UpdLog "Downloading $($needed -join ', ') for v$remoteVerStr..."
    Invoke-WebRequest -Uri "$fileBase/SHA256SUMS.txt" -OutFile $sumsPath -UseBasicParsing -TimeoutSec 30
    $sums = [IO.File]::ReadAllBytes($sumsPath)
    if ($releaseKeys) {
        Invoke-WebRequest -Uri "$fileBase/SHA256SUMS.txt.sig" -OutFile "$sumsPath.sig" -UseBasicParsing -TimeoutSec 30
        if (-not (Test-Signature -Data $sums -Signature ([IO.File]::ReadAllText("$sumsPath.sig")) -Keys $releaseKeys)) {
            throw "The signature of SHA256SUMS.txt is wrong, so this release does not come from the maintainer."
        }
    }
    Invoke-WebRequest -Uri "$fileBase/$exeName" -OutFile $exePath -UseBasicParsing -TimeoutSec 180
    Verify-Sha256 -FilePath $exePath -SumsText ([Text.Encoding]::UTF8.GetString($sums)) | Out-Null
    Write-UpdLog "Checked OK: $exeName (SHA-256$(if ($releaseKeys) { ' and signature' }))."

    # Music or a game may have started during the download. After a Yes the update starts at once.
    $wait = if ($Mode -eq "Auto") { Get-WaitReason } else { "" }
    if ($wait) {
        Write-UpdLog "Update v$remoteVerStr downloaded, waiting: $wait."
        exit 10
    }

    Write-UpdLog "Launching installer..."
    $stage2 = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", "`"$PSCommandPath`"", "-Mode", $Mode, "-RunSetup", "`"$exePath`"")
    Start-Process -FilePath (Join-Path ([Environment]::SystemDirectory) "WindowsPowerShell\v1.0\powershell.exe") -ArgumentList $stage2 -WindowStyle Hidden
    exit 0
} catch {
    Write-UpdLog "Update failed: $($_.Exception.Message)"
    Remove-Item -Path $exePath -Force -ErrorAction SilentlyContinue
    if ($Mode -ne "Auto" -or -not $SilentCheck) {
        Show-Msg "Could not update to v$($remoteVerStr):`n$($_.Exception.Message)" "YTMusicTaskbar — Update failed" "Error"
    }
    exit 1
}
