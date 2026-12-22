#Requires -Version 5.1
<#
Installs YTMusicTaskbar for real, updates it the way ytm_updater.ps1 does, and uninstalls it. Everything goes into the
folders of the signed-in user, so this runs only on a CI machine, or with -Force on a computer where nothing is lost.

    powershell -ExecutionPolicy Bypass -File .\tests\installer.tests.ps1 -OldSetup <last release> -NewSetup <this version>
#>
param([string]$OldSetup, [string]$NewSetup, [switch]$Force)
$ErrorActionPreference = "Stop"

if ($env:CI -ne "true" -and -not $Force) {
  Write-Host "SKIPPED: this test installs and removes YTMusicTaskbar for the signed-in user. Use -Force on a test computer."
  exit 0
}

$pass = 0
$fail = 0
function Assert-Eq($actual, $expected, $name) {
  if ($actual -ceq $expected) {
    $script:pass++
    Write-Host "  PASS: $name" -ForegroundColor Green
  } else {
    $script:fail++
    Write-Host "  FAIL: $name (expected=$expected, actual=$actual)" -ForegroundColor Red
  }
}
function Assert-True($cond, $name) { Assert-Eq ([bool]$cond) $true $name }

$repoRoot = Split-Path -Parent $PSScriptRoot
$new = Get-Content "$repoRoot\version.json" -Raw | ConvertFrom-Json
$plugins = @($new.components.PSObject.Properties | Where-Object { $_.Name -like "*Plugin" } | ForEach-Object { $_.Value })
$app = "$env:LOCALAPPDATA\YTMusicTaskbar"
$data = "$env:APPDATA\Rainmeter"
$skin = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "Rainmeter\Skins\YTMusicTaskbar"
$settings = "$skin\@Resources\Settings.inc"
$launcher = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\YTMusicPearBridge.vbs"
$installLog = "$app\logs\install.log"
$rainmeter = "$env:ProgramFiles\Rainmeter\Rainmeter.exe"
$hasRainmeter = Test-Path $rainmeter

function Invoke-Setup([string]$exe, [string[]]$options = @()) {
  $p = Start-Process -FilePath $exe -ArgumentList (@("/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART") + $options) -PassThru
  $null = $p.Handle # without this Windows PowerShell forgets the exit code
  if (-not $p.WaitForExit(240000)) { $p.Kill(); return "still running after 4 minutes" }
  return $p.ExitCode
}
function Get-InstalledVersion([string]$folder) {
  try { return [string](Get-Content "$folder\version.json" -Raw | ConvertFrom-Json).version } catch { return "none" }
}
# Waits up to 20 seconds, because the bridge and Rainmeter need a moment to start
function Wait-For([scriptblock]$check) {
  for ($i = 0; $i -lt 40; $i++) {
    if (& $check) { return $true }
    Start-Sleep -Milliseconds 500
  }
  return $false
}
function Get-BridgeStatus {
  try { return Invoke-RestMethod "http://127.0.0.1:26539/status" -TimeoutSec 2 } catch { return $null }
}
# The queue plugin opens this port, so the widget is there and its plugin has loaded
function Test-WidgetLoaded {
  $owner = Get-NetTCPConnection -LocalPort 8975 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty OwningProcess
  return ($owner -and (Get-Process -Id $owner).Name -eq "Rainmeter")
}

Write-Host "=== 1. First installation, with the last release ==="
Assert-Eq (Invoke-Setup $OldSetup @("/COMPONENTS=core,autostart")) 0 "Setup ends without an error"
Write-Host "  installed: $(Get-InstalledVersion $data)"
Assert-True (Test-Path "$skin\YTMusicTaskbar.ini") "the widget is in the skins folder"
Assert-True (Test-Path $launcher) "the bridge starts with Windows"
Assert-True (Wait-For { Get-BridgeStatus }) "the bridge runs"
if ($hasRainmeter) { Assert-True (Wait-For { Test-WidgetLoaded }) "the widget runs" } else { Write-Host "  Rainmeter is not installed here: the widget itself is not checked" }

# What the user changes before the update
$text = [IO.File]::ReadAllText($settings)
$encoding = if ([IO.File]::ReadAllBytes($settings)[0] -eq 0xFF) { [Text.Encoding]::Unicode } else { New-Object Text.UTF8Encoding $false }
[IO.File]::WriteAllText($settings, ($text -replace '(?m)^AutoUpdate=\w+', 'AutoUpdate=Prompt'), $encoding)
$settingsBefore = [Convert]::ToBase64String([IO.File]::ReadAllBytes($settings))
Remove-Item $launcher

# A helper that Setup can neither stop nor overwrite, like the one for games that run as administrator.
# Setup looks for a program called YTMHotkeys.exe, and this one was started under another name.
Get-Process YTMHotkeys -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 500
Remove-Item "$data\YTMHotkeys.exe"
Add-Type -TypeDefinition "class Busy { static void Main() { System.Threading.Thread.Sleep(900000); } }" -OutputAssembly "$data\busy.exe" -OutputType ConsoleApplication
$busy = Start-Process "$data\busy.exe" -WindowStyle Hidden -PassThru
Rename-Item "$data\busy.exe" "YTMHotkeys.exe"

try {
  Write-Host "=== 2. Silent update to $($new.version), as the updater runs it ==="
  Assert-Eq (Invoke-Setup $NewSetup) 0 "Setup ends without an error"
  Assert-Eq (Get-InstalledVersion $data) $new.version "version.json next to the bridge"
  Assert-Eq (Get-InstalledVersion $app) $new.version "version.json in the program folder"
  Assert-Eq (@($plugins | Where-Object { -not (Test-Path "$data\Plugins\$_") }) -join ", ") "" "every plugin is there"
  $old = @(Get-ChildItem "$data\Plugins" -Filter *.dll | Where-Object { $_.Name -match '^(YTM|TaskbarTop)' -and $_.Name -notin $plugins } | ForEach-Object { $_.Name })
  Assert-Eq ($old -join ", ") "" "no plugin of an older version is left"
  $same = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$data\YTMHotkeys.exe")) -eq [Convert]::ToBase64String([IO.File]::ReadAllBytes("$repoRoot\bridge\YTMHotkeys.exe"))
  Assert-True $same "the helper that could not be stopped is replaced"
  Assert-True (-not $busy.HasExited) "the old helper works on until the next sign-in"
  Assert-True ([Convert]::ToBase64String([IO.File]::ReadAllBytes($settings)) -eq $settingsBefore) "Settings.inc is not touched"
  Assert-True (-not (Test-Path $launcher)) "the start with Windows stays off"
  $lastRun = ([IO.File]::ReadAllText($installLog) -split "Post-Install Starting")[-1]
  Assert-True ($lastRun -match "Update=True" -and $lastRun -match "Post-Install Finished") "the last step ran as an update, to its end"
  Assert-True (Wait-For { (Get-BridgeStatus).version -eq $new.version }) "the bridge runs again, in the new version"
  if ($hasRainmeter) { Assert-True (Wait-For { Test-WidgetLoaded }) "the widget runs again" }
} finally {
  Stop-Process -Id $busy.Id -Force -ErrorAction SilentlyContinue
}

Write-Host "=== 3. Uninstalling ==="
if ($hasRainmeter) {
  # Once the queue was opened, Rainmeter keeps its plugin loaded until it ends
  & $rainmeter !ActivateConfig "YTMusicTaskbar\Queue" "Queue.ini"
  Start-Sleep -Seconds 3
  Assert-True (Test-WidgetLoaded) "the widget runs with the queue open"
}
$uninstallLog = Join-Path ([IO.Path]::GetTempPath()) "ytm-uninstall.log"
Assert-Eq (Invoke-Setup "$app\unins000.exe" @("/LOG=`"$uninstallLog`"")) 0 "the uninstaller ends without an error"
Assert-True (-not (Get-BridgeStatus)) "the bridge is stopped"
$left = @("$data\ytm_pear_bridge.mjs", "$data\YTMHotkeys.exe", "$skin\YTMusicTaskbar.ini", "$app\post_install.ps1", $launcher, "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\YTMusicTaskbar") + @($plugins | ForEach-Object { "$data\Plugins\$_" }) | Where-Object { Test-Path $_ }
Assert-Eq ($left -join ", ") "" "no program files are left"
if ($hasRainmeter) { Assert-True (Wait-For { Get-Process Rainmeter -ErrorAction SilentlyContinue }) "Rainmeter runs again, for other skins" }

if ($fail) {
  foreach ($file in $installLog, $uninstallLog) {
    if ($file -and (Test-Path $file)) { Write-Host "`n--- $file ---"; Get-Content $file }
  }
  Write-Host "`n--- programs that crashed ---"
  Get-WinEvent -FilterHashtable @{ LogName = "Application"; ProviderName = "Application Error"; StartTime = (Get-Date).AddMinutes(-15) } -ErrorAction SilentlyContinue | ForEach-Object { $_.Message }
}
Write-Host "`nInstaller tests: $pass passed, $fail failed"
if ($fail) { exit 1 }
