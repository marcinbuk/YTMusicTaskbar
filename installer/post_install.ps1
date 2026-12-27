#Requires -Version 5.1
<#
.SYNOPSIS
    Post-install configurator for YTMusicTaskbar.
    Handles missing prerequisites (winget),
    Pear Desktop app.asar patching & config.json setup, Windows autostart,
    Rainmeter skin activation, and optional Kodi / Admin Hotkeys setup.
.PARAMETER Update
    A silent update, where nobody has chosen anything: refresh what is there, leave out what was removed or
    turned off since the installation, and start only the programs that Setup has closed.
#>
param(
    [switch]$InstallDeps,
    [switch]$PatchPear,
    [switch]$EnableAutostart,
    [switch]$InstallKodi,
    [switch]$InstallElementum,
    [switch]$InstallAdminHotkeys,
    [switch]$LaunchAll,
    [switch]$OpenPearForLogin,
    [string]$WallpaperMode = "",
    [string]$InstallRoot = "$env:LOCALAPPDATA\YTMusicTaskbar",
    [string]$RainmeterAppData = "$env:APPDATA\Rainmeter",
    [string]$RainmeterSkinsDir = "",
    [string]$KodiAppData = "$env:APPDATA\Kodi",
    [string]$StartupDir = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup",
    [string]$PearResourcesDir = "",
    [string]$PearConfigPath = "",
    [string]$RainmeterExe = "",
    [switch]$Update,
    [switch]$PearWasClosed,
    [switch]$RainmeterWasClosed,
    [switch]$SkipStopProcesses,
    [switch]$DryRun
)

$ErrorActionPreference = "Continue"
$system = [Environment]::SystemDirectory
$logDir = Join-Path $InstallRoot "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$logFile = Join-Path $logDir "install.log"

function Write-Log {
    param([string]$Msg, [string]$Level = "INFO")
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') [$Level] $Msg"
    Add-Content -Path $logFile -Value $line -Encoding UTF8 -ErrorAction SilentlyContinue
    Write-Output $line
}

function Find-RainmeterExe {
    if ($RainmeterExe) { return $RainmeterExe }
    $cands = @(
        "$env:ProgramFiles\Rainmeter\Rainmeter.exe",
        "${env:ProgramFiles(x86)}\Rainmeter\Rainmeter.exe",
        "$env:LOCALAPPDATA\Programs\Rainmeter\Rainmeter.exe"
    )
    foreach ($c in $cands) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    foreach ($regPath in @("HKLM:\SOFTWARE\Rainmeter", "HKLM:\SOFTWARE\WOW6432Node\Rainmeter", "HKCU:\SOFTWARE\Rainmeter")) {
        try {
            $dir = (Get-ItemProperty -Path $regPath -ErrorAction Stop)."(default)"
            if ($dir -and (Test-Path (Join-Path $dir "Rainmeter.exe"))) {
                return (Join-Path $dir "Rainmeter.exe")
            }
        } catch {}
    }
    return $null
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

function Find-PearResourcesDir {
    if ($PearResourcesDir -and (Test-Path $PearResourcesDir)) { return $PearResourcesDir }
    $cands = @(
        "$env:LOCALAPPDATA\Programs\youtube-music\resources",
        "$env:LOCALAPPDATA\Programs\pear-desktop\resources",
        "$env:ProgramFiles\YouTube Music\resources",
        "$env:ProgramFiles\Pear Desktop\resources"
    )
    foreach ($c in $cands) {
        if ($c -and (Test-Path (Join-Path $c "app.asar"))) { return $c }
    }
    return $null
}

function Invoke-WingetInstall {
    param([string]$PackageId, [string]$DisplayName)
    $wg = Get-Command winget.exe -ErrorAction SilentlyContinue
    if (-not $wg) {
        Write-Log "winget is not available; skipping automatic installation of $DisplayName ($PackageId)." "WARN"
        return $false
    }
    Write-Log "Installing $DisplayName ($PackageId) via winget..."
    if ($DryRun) { return $true }
    $args = @(
        "install", "--id", $PackageId, "-e",
        "--silent", "--accept-package-agreements", "--accept-source-agreements",
        "--disable-interactivity"
    )
    $proc = Start-Process -FilePath $wg.Source -ArgumentList $args -Wait -PassThru -NoNewWindow
    Write-Log "winget exit code for ${PackageId}: $($proc.ExitCode)"
    return ($proc.ExitCode -eq 0 -or $proc.ExitCode -eq -1978335189)
}

function Stop-RunningProcesses {
    if ($DryRun -or $SkipStopProcesses) {
        Write-Log "[Skip] Skipping Stop-RunningProcesses."
        return
    }
    Get-Process -Name "YouTube Music", "Pear Desktop" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    try {
        Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
            Where-Object { $_.CommandLine -like "*ytm_pear_bridge.mjs*" } |
            ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    } catch {}
    Start-Sleep -Milliseconds 900
}

function Test-PearSignedIn {
    $cookieFile = if ($PearConfigPath) {
        Join-Path (Split-Path -Parent $PearConfigPath) "Network\Cookies"
    } else {
        "$env:APPDATA\YouTube Music\Network\Cookies"
    }
    if (Test-Path $cookieFile) {
        try {
            return ((Get-Item $cookieFile).Length -gt 4096)
        } catch {}
    }
    return $false
}

# Rainmeter keeps in Rainmeter.ini which skins are open
function Test-WidgetClosed {
    $ini = Join-Path $RainmeterAppData "Rainmeter.ini"
    if (-not (Test-Path $ini)) { return $false }
    return [IO.File]::ReadAllText($ini) -match '(?ms)^\[YTMusicTaskbar\]\s*$(?:(?!^\[).)*?^Active=0\s*$'
}

Write-Log "=== YTMusicTaskbar Post-Install Starting ==="
Write-Log "Flags: Update=$Update InstallDeps=$InstallDeps PatchPear=$PatchPear EnableAutostart=$EnableAutostart InstallKodi=$InstallKodi InstallAdminHotkeys=$InstallAdminHotkeys LaunchAll=$LaunchAll DryRun=$DryRun"

# 1. The secret that the parts of the widget sign their requests with. The bridge makes it too, but the plugin needs it
# for the browser extension also on a PC without Node.js.
# A browser names an extension that was loaded from a folder ("Load unpacked") after the path of that folder.
function Get-FolderExtensionId([string]$Folder) {
    $path = $Folder.Substring(0, 1).ToUpperInvariant() + $Folder.Substring(1)
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $hash = $sha.ComputeHash([Text.Encoding]::Unicode.GetBytes($path)) } finally { $sha.Dispose() }
    return -join ($hash[0..15] | ForEach-Object { [char](97 + ($_ -shr 4)); [char](97 + ($_ -band 15)) })
}

$authScript = Join-Path $RainmeterAppData "ytm_auth.ps1"
if ((Test-Path $authScript) -and -not $DryRun) {
    try {
        . $authScript
        Initialize-YtmSecret (Join-Path $RainmeterAppData ".bridge_token")
        # Besides the extension from the store, the widget answers only to those in this list: here the copy that Setup puts on this PC
        $listFile = Join-Path $RainmeterAppData "ytm_dev_extensions.txt"
        $list = if (Test-Path $listFile) { @([IO.File]::ReadAllLines($listFile)) } else { @() }
        $ownCopy = Get-FolderExtensionId (Join-Path $InstallRoot "extension")
        if ($list -notcontains $ownCopy) { [IO.File]::WriteAllLines($listFile, [string[]]($list + $ownCopy)) }
    } catch { Write-Log "The secret of the widget could not be saved: $($_.Exception.Message)" "WARN" }
}

# 1b. Check & optionally install prerequisites via winget
$rmExe = Find-RainmeterExe
$nodeExe = Find-NodeExe
$pearRes = Find-PearResourcesDir

if ($InstallDeps -and -not $Update) {
    if (-not $rmExe) {
        Invoke-WingetInstall -PackageId "Rainmeter.Rainmeter" -DisplayName "Rainmeter" | Out-Null
        $rmExe = Find-RainmeterExe
    } else {
        Write-Log "Rainmeter found: $rmExe"
    }

    if (-not $nodeExe) {
        Invoke-WingetInstall -PackageId "OpenJS.NodeJS.LTS" -DisplayName "Node.js LTS" | Out-Null
        $nodeExe = Find-NodeExe
    } else {
        Write-Log "Node.js found: $nodeExe"
    }

    if (-not $pearRes) {
        Invoke-WingetInstall -PackageId "th-ch.YouTubeMusic" -DisplayName "YouTube Music Desktop (Pear Desktop)" | Out-Null
        $pearRes = Find-PearResourcesDir
    } else {
        Write-Log "Pear Desktop resources found: $pearRes"
    }
}

# 2. Setup itself brings the plugin for browsers. Nothing is fetched here: the file would come from somewhere else, unchecked.
if (-not (Test-Path (Join-Path $RainmeterAppData "Plugins\WebNowPlaying.dll")) -and -not (Test-Path "$env:ProgramFiles\Rainmeter\Plugins\WebNowPlaying.dll")) {
    Write-Log "WebNowPlaying.dll is missing, so the widget will not show players in the browser. Run Setup again." "WARN"
}

# 2b. Apply WallpaperMode chosen in installer wizard into Settings.inc (preserving UTF-16 LE BOM & all other user settings)
if ($WallpaperMode) {
    $skinDir = if ($RainmeterSkinsDir) { $RainmeterSkinsDir } else { Join-Path ([Environment]::GetFolderPath("MyDocuments")) "Rainmeter\Skins\YTMusicTaskbar" }
    $settingsInc = Join-Path $skinDir "@Resources\Settings.inc"
    $wallTool = Join-Path $RainmeterAppData "ytm_wall_tool.ps1"
    if ((Test-Path $settingsInc) -and (Test-Path $wallTool)) {
        Write-Log "Applying WallpaperMode=$WallpaperMode to $settingsInc"
        if (-not $DryRun) {
            $wtParams = @{
                Action        = "SetSettings"
                SettingsPath  = $settingsInc
                WallpaperMode = $WallpaperMode
            }
            & $wallTool @wtParams
        }
    }
}

# 3. Patch Pear Desktop app.asar & configure api-server in config.json
$needsFirstLogin = $false
if ($PatchPear) {
    $patcherScript = Join-Path $RainmeterAppData "patch_pear_asar.mjs"
    if (-not $nodeExe) {
        Write-Log "Node.js not found; cannot run patch_pear_asar.mjs." "WARN"
    } elseif (-not $pearRes) {
        Write-Log "Pear Desktop app.asar not found; skipping ASAR patch." "WARN"
    } elseif (-not (Test-Path $patcherScript)) {
        Write-Log "patch_pear_asar.mjs missing at $patcherScript" "WARN"
    } else {
        $alreadySignedIn = Test-PearSignedIn
        $needsFirstLogin = (-not $Update) -and ((-not $alreadySignedIn) -or $OpenPearForLogin)
        Stop-RunningProcesses

        $asarPath = Join-Path $pearRes "app.asar"
        $patchArgs = @($patcherScript, "--asar", $asarPath, "--configure-config", "--force")
        if ($Update) { $patchArgs += "--keep-options" }
        if ($PearConfigPath) {
            $patchArgs += @("--config", $PearConfigPath)
        }
        Write-Log "Running Pear Desktop patcher on $asarPath (signedIn=$alreadySignedIn)"
        if (-not $DryRun) {
            $out = & $nodeExe @patchArgs 2>&1
            foreach ($line in $out) {
                $level = if ("$line" -match "\] (WARNING|ERROR):") { "WARN" } else { "INFO" }
                Write-Log "  $line" $level
            }
            # Exit code 2: the app version is not supported, the app is unchanged and the warning above says so
            if ($LASTEXITCODE -notin 0, 2) {
                Write-Log "Pear Desktop patching returned exit code $LASTEXITCODE (widget still works with browser extension)." "WARN"
            }
        }
    }
}

# 4. Windows Startup autostart launcher (portable VBS)
if ($EnableAutostart) {
    $srcVbs = Join-Path $RainmeterAppData "ytm_pear_bridge.vbs"
    $dstVbs = Join-Path $StartupDir "YTMusicPearBridge.vbs"
    if ($Update -and -not (Test-Path $dstVbs)) {
        Write-Log "The Windows Startup launcher was removed; leaving it that way."
    } elseif (Test-Path $srcVbs) {
        Write-Log "Installing Windows Startup launcher: $dstVbs"
        if (-not $DryRun) {
            New-Item -ItemType Directory -Force -Path $StartupDir | Out-Null
            Copy-Item -Path $srcVbs -Destination $dstVbs -Force
        }
    } else {
        Write-Log "Bridge VBS not found at $srcVbs; skipping autostart." "WARN"
    }
}

# 5. Optional Kodi + PiP + Elementum + TMDb Helper installation
if ($InstallKodi -or $InstallElementum) {
    $kodiInstaller = Join-Path $InstallRoot "install_kodi_stack.ps1"
    $kodiPayload = Join-Path $InstallRoot "kodi"
    if (Test-Path $kodiInstaller) {
        Write-Log "Running Kodi stack installer (InstallKodi=$InstallKodi, InstallElementum=$InstallElementum)..."
        $kp = @{
            KodiPayloadDir = $kodiPayload
            KodiAppData    = $KodiAppData
            LogFile        = $logFile
        }
        if ($Update) { $kp["Update"] = $true } elseif ($InstallDeps) { $kp["InstallKodiApp"] = $true }
        if ($InstallKodi) { $kp["InstallPiP"] = $true }
        if ($InstallElementum) { $kp["InstallElementum"] = $true }
        if ($nodeExe) { $kp["NodeExe"] = $nodeExe }
        if ($DryRun) { $kp["DryRun"] = $true }
        & $kodiInstaller @kp
    } else {
        Write-Log "install_kodi_stack.ps1 missing at $kodiInstaller" "WARN"
    }
}

# 6. The helper for games that run as administrator
$helperScript = Join-Path $RainmeterAppData "AdminGameHotkeys.ps1"
if ((Test-Path $helperScript) -and -not $DryRun) {
    $helper = & $helperScript
    if ($InstallAdminHotkeys -and $helper -ne "on") {
        Write-Log "Setting up the helper for games that run as administrator; Windows asks for permission..."
        & $helperScript -Enable | ForEach-Object { Write-Log "  $_" }
    } elseif ($helper -in "outdated", "unsafe") {
        # Nobody may be at the computer during a silent update, so Setup does not wait for the answer
        Write-Log "The helper for games that run as administrator is an older one; asking whether to replace it." "WARN"
        Start-Process -FilePath "$system\WindowsPowerShell\v1.0\powershell.exe" -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", "`"$helperScript`"", "-Offer" -WindowStyle Hidden
    }
}

# 7. Launch Pear Desktop, Bridge, and Rainmeter + Activate YTMusicTaskbar skin immediately!
if ($LaunchAll -and -not $DryRun) {
    $ytmVbs = Join-Path $RainmeterAppData "ytm_daemon.vbs"
    $bridgeVbs = Join-Path $RainmeterAppData "ytm_pear_bridge.vbs"

    if ($PearWasClosed) {
        Write-Log "YouTube Music was not running before the update; leaving it closed."
    } elseif (Test-Path $ytmVbs) {
        Write-Log "Starting YouTube Music (Pear Desktop) in background..."
        Start-Process -FilePath "$system\wscript.exe" -ArgumentList "//B", "`"$ytmVbs`"" -WindowStyle Hidden
        Start-Sleep -Seconds 2
    }

    if (Test-Path $bridgeVbs) {
        Write-Log "Starting YTMusicTaskbar bridge..."
        Start-Process -FilePath "$system\wscript.exe" -ArgumentList "//B", "`"$bridgeVbs`"" -WindowStyle Hidden
        Start-Sleep -Seconds 1
    }

    if ($RainmeterWasClosed) {
        Write-Log "Rainmeter was not running before the update; leaving it closed."
    } elseif ($rmExe -and (Test-Path $rmExe)) {
        $rmRunning = Get-Process -Name "Rainmeter" -ErrorAction SilentlyContinue
        if (-not $rmRunning) {
            Write-Log "Starting Rainmeter..."
            Start-Process -FilePath $rmExe
            Start-Sleep -Seconds 3
        } else {
            Write-Log "Refreshing Rainmeter..."
            & $rmExe !RefreshApp
            Start-Sleep -Seconds 2
        }
        if ($Update -and (Test-WidgetClosed)) {
            Write-Log "The widget was closed before the update; leaving it closed."
        } else {
            Write-Log "Activating YTMusicTaskbar skin on taskbar..."
            & $rmExe !ActivateConfig "YTMusicTaskbar" "YTMusicTaskbar.ini"
        }
    } else {
        Write-Log "Rainmeter executable not found; install Rainmeter and load YTMusicTaskbar\YTMusicTaskbar.ini." "WARN"
    }

    # On first-time Pear Desktop install (no Google cookies yet), open Pear window once so user can sign in
    if ($needsFirstLogin) {
        Write-Log "No Google sign-in detected in Pear Desktop; opening Pear Desktop window for one-time sign-in..."
        for ($i = 0; $i -lt 20; $i++) {
            try {
                if ((Invoke-YtmBridge "/status" -Method GET -TimeoutMs 2000 | ConvertFrom-Json).pear.alive) {
                    Invoke-YtmBridge "/cmd?c=SHOWWIN" | Out-Null
                    Write-Log "Opened Pear Desktop sign-in window."
                    break
                }
            } catch {}
            Start-Sleep -Seconds 1
        }
    }
}

Write-Log "=== YTMusicTaskbar Post-Install Finished ==="
exit 0
