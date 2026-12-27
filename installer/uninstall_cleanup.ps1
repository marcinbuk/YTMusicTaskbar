#Requires -Version 5.1
<#
.SYNOPSIS
    Clean uninstaller helper for YTMusicTaskbar.
    Stops background bridge/hotkeys, deactivates the Rainmeter skin and closes Rainmeter, removes the startup
    shortcut, restores original Pear Desktop app.asar from app.asar.orig backup, and takes the PiP add-on out of Kodi.
    The helper for games that run as administrator is removed by the uninstaller itself (AdminGameHotkeys.ps1 -Disable).
#>
param(
    [string]$RainmeterAppData = "$env:APPDATA\Rainmeter",
    [string]$StartupDir = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup",
    [string]$KodiAppData = "$env:APPDATA\Kodi",
    [switch]$DryRun
)

$ErrorActionPreference = "Continue"

function Find-RainmeterExe {
    foreach ($c in @("$env:ProgramFiles\Rainmeter\Rainmeter.exe", "${env:ProgramFiles(x86)}\Rainmeter\Rainmeter.exe")) {
        if (Test-Path $c) { return $c }
    }
    return $null
}

function Find-NodeExe {
    $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($cmd -and (Test-Path $cmd.Source)) { return $cmd.Source }
    foreach ($c in @("$env:ProgramFiles\nodejs\node.exe", "$env:LOCALAPPDATA\Programs\nodejs\node.exe", "${env:ProgramFiles(x86)}\nodejs\node.exe")) {
        if (Test-Path $c) { return $c }
    }
    return $null
}

# 1. Deactivate Rainmeter skin & child popups, then close Rainmeter: once the queue was opened, it keeps that plugin
# loaded until it ends, and Windows does not delete a loaded file. The uninstaller starts Rainmeter again at the end
# when it shows other skins.
$rmExe = Find-RainmeterExe
if ($rmExe -and -not $DryRun) {
    foreach ($cfg in @("YTMusicTaskbar", "YTMusicTaskbar\Queue", "YTMusicTaskbar\Kodi", "YTMusicTaskbar\Streams", "YTMusicTaskbar\TitleTip", "YTMusicTaskbar\Volume")) {
        & $rmExe !DeactivateConfig $cfg 2>$null
    }
    Start-Sleep -Milliseconds 500
    & $rmExe !Quit 2>$null
    Wait-Process -Name "Rainmeter" -Timeout 8 -ErrorAction SilentlyContinue
    Get-Process -Name "Rainmeter" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
}

# 2. Stop running bridge, hotkeys, and Pear Desktop
if (-not $DryRun) {
    Get-Process -Name "YTMHotkeys" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Get-Process -Name "YouTube Music", "Pear Desktop" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    try {
        Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
            Where-Object { $_.CommandLine -like "*ytm_pear_bridge.mjs*" } |
            ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    } catch {}
    Start-Sleep -Milliseconds 800
}

# 3. Restore original Pear Desktop app.asar if backup exists
$nodeExe = Find-NodeExe
$patcher = Join-Path $RainmeterAppData "patch_pear_asar.mjs"
if ($nodeExe -and (Test-Path $patcher) -and -not $DryRun) {
    & $nodeExe $patcher --restore 2>$null
}

# 4. Remove the PiP add-on from Kodi and put Kodi's settings back
$kodiInstaller = Join-Path $PSScriptRoot "install_kodi_stack.ps1"
if ((Test-Path $kodiInstaller) -and -not $DryRun) {
    & $kodiInstaller -Uninstall -KodiAppData $KodiAppData
}

# 5. Remove Startup shortcut
$startupVbs = Join-Path $StartupDir "YTMusicPearBridge.vbs"
if ((Test-Path $startupVbs) -and -not $DryRun) {
    Remove-Item -Path $startupVbs -Force -ErrorAction SilentlyContinue
}

exit 0
