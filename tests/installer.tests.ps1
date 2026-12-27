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
$skins = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "Rainmeter\Skins"
$skin = "$skins\YTMusicTaskbar"
$settings = "$skin\@Resources\Settings.inc"
$launcher = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\YTMusicPearBridge.vbs"
$installLog = "$app\logs\install.log"
$logs = Join-Path ([IO.Path]::GetTempPath()) "ytm-installer-tests" # shown when a check fails
New-Item -ItemType Directory -Force $logs | Out-Null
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
# Versions up to 2.5.1 answer everybody, the newer ones only questions that are signed with the secret of the widget
. "$repoRoot\bridge\ytm_auth.ps1"
function Get-BridgeStatus([switch]$Unsigned) {
  try {
    if ($Unsigned -or -not (Test-Path "$data\.bridge_token")) { return Invoke-RestMethod "http://127.0.0.1:26539/status" -TimeoutSec 2 }
    return Invoke-YtmBridge "/status" -Method GET -TimeoutMs 2000 | ConvertFrom-Json
  } catch { return $null }
}
function Test-BridgeRuns { return [bool](Get-NetTCPConnection -LocalPort 26539 -State Listen -ErrorAction SilentlyContinue) }
# The queue plugin opens this port, so the widget is there and its plugin has loaded
function Test-WidgetLoaded {
  $owner = Get-NetTCPConnection -LocalPort 8975 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty OwningProcess
  return ($owner -and (Get-Process -Id $owner).Name -eq "Rainmeter")
}

Add-Type -Namespace YtmTest -Name User32 -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string className, string title);'
function Test-SkinShown([string]$file) { return [YtmTest.User32]::FindWindow("RainmeterMeterWindow", $file) -ne [IntPtr]::Zero }
function Invoke-Uninstall([string]$log) {
  Copy-Item $installLog "$logs\install-$log" -Force
  return Invoke-Setup "$app\unins000.exe" @("/LOG=`"$logs\uninstall-$log`"")
}
function Get-LeftFiles {
  $places = @("$data\ytm_*", "$data\.bridge_token*", "$data\YTMHotkeys.exe*", "$data\*.cmd", "$data\*.mjs", "$data\*.ps1", $app, $skin, $launcher, "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\YTMusicTaskbar", "$data\Plugins\*.keep") + @($plugins | ForEach-Object { "$data\Plugins\$_" })
  $left = @(Get-Item $places -Force -ErrorAction SilentlyContinue)
  $left += @($left | Where-Object { $_.PSIsContainer } | Get-ChildItem -Recurse -Force)
  return ($left | ForEach-Object { $_.FullName }) -join ", "
}
# The uninstaller ends a moment before its copy in the TEMP folder, which does the work
function Assert-NothingLeft {
  $null = Wait-For { -not (Get-LeftFiles) }
  Assert-Eq (Get-LeftFiles) "" "nothing is left"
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
  Assert-True (-not (Get-BridgeStatus -Unsigned)) "it does not answer a program that cannot sign its question"
  if ($hasRainmeter) { Assert-True (Wait-For { Test-WidgetLoaded }) "the widget runs again" }
} finally {
  Stop-Process -Id $busy.Id -Force -ErrorAction SilentlyContinue
}

Write-Host "=== 3. Uninstalling, with another skin on the screen ==="
$other = "$skins\Other\Other.ini"
if ($hasRainmeter) {
  New-Item -ItemType Directory -Force "$skins\Other" | Out-Null
  Set-Content $other "[Rainmeter]`r`nUpdate=1000`r`n[Text]`r`nMeter=String`r`nText=Other skin" -Encoding Unicode
  & $rainmeter !RefreshApp # finds the new skin
  Start-Sleep -Seconds 3
  & $rainmeter !ActivateConfig "Other" "Other.ini"
  # Once the queue was opened, Rainmeter keeps its plugin loaded until it ends
  & $rainmeter !ActivateConfig "YTMusicTaskbar\Queue" "Queue.ini"
  Start-Sleep -Seconds 3
  Assert-True ((Test-WidgetLoaded) -and (Test-SkinShown "$skin\Queue\Queue.ini") -and (Test-SkinShown $other)) "the widget, its queue and the other skin are shown"
}
Assert-Eq (Invoke-Uninstall "3.log") 0 "the uninstaller ends without an error"
Assert-True (-not (Test-BridgeRuns)) "the bridge is stopped"
Assert-NothingLeft
Assert-True (Test-Path "$data\Plugins\WebNowPlaying.dll") "WebNowPlaying stays, because other skins use it"
if ($hasRainmeter) {
  Assert-True (Wait-For { Test-SkinShown $other }) "Rainmeter shows the other skin again"

  Write-Host "=== 4. The same without another skin, but with Kodi ==="
  & $rainmeter !Quit
  Wait-Process -Name Rainmeter -Timeout 10 -ErrorAction SilentlyContinue
  Remove-Item "$skins\Other" -Recurse
  $kodi = "$env:APPDATA\Kodi"
  $hasKodi = Test-Path $kodi
  if (-not $hasKodi) {
    New-Item -ItemType Directory -Force "$kodi\userdata" | Out-Null
    Set-Content "$kodi\userdata\guisettings.xml" '<settings version="2"><setting id="services.esenabled">false</setting></settings>' -Encoding Ascii
  }
  function Get-KodiState { return "$(Test-Path "$kodi\addons\script.ytmusictaskbar.pip\addon.xml") $(([xml](Get-Content "$kodi\userdata\guisettings.xml" -Raw)).settings.setting.InnerText)" }
  Assert-Eq (Invoke-Setup $NewSetup @($(if ($hasKodi) { "/COMPONENTS=core" } else { "/COMPONENTS=core,kodi" }))) 0 "Setup ends without an error"
  Assert-True (Wait-For { Test-WidgetLoaded }) "the widget runs"
  if (-not $hasKodi) { Assert-Eq (Get-KodiState) "True true" "Kodi has the add-on and lets the bridge in" }
  Assert-Eq (Invoke-Uninstall "4.log") 0 "the uninstaller ends without an error"
  Assert-NothingLeft
  if (-not $hasKodi) {
    Assert-Eq (Get-KodiState) "False false" "Kodi is as it was before"
    Remove-Item $kodi -Recurse
  }
  Start-Sleep -Seconds 2
  Assert-True (-not (Get-Process Rainmeter -ErrorAction SilentlyContinue)) "Rainmeter stays closed, because it has nothing to show"
  # Rainmeter 5.0.1 crashes when the only skin folder has no skin in it
  $p = Start-Process $rainmeter -PassThru
  $null = $p.Handle
  Assert-True (-not $p.WaitForExit(4000)) "Rainmeter does not crash at its next start"
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
}

Write-Host "=== 5. An installation for all users, which was possible up to 2.5.1, is updated ==="
Assert-Eq (Invoke-Setup $OldSetup @("/ALLUSERS", "/COMPONENTS=core")) 0 "Setup ends without an error"
Assert-Eq (Invoke-Setup $NewSetup) 0 "the update ends without an error"
$lastRun = ([IO.File]::ReadAllText($installLog) -split "Post-Install Starting")[-1]
Assert-True ($lastRun -match "Update=True InstallDeps=False PatchPear=False EnableAutostart=False InstallKodi=False") "it counts as an update and brings no other components"
Assert-Eq (Invoke-Uninstall "5.log") 0 "the uninstaller ends without an error"
Assert-NothingLeft

if ($fail) {
  foreach ($file in Get-ChildItem $logs -Filter *.log) { Write-Host "`n--- $($file.Name) ---"; Get-Content $file.FullName }
  Write-Host "`n--- programs that crashed ---"
  Get-WinEvent -FilterHashtable @{ LogName = "Application"; ProviderName = "Application Error"; StartTime = (Get-Date).AddMinutes(-15) } -ErrorAction SilentlyContinue | ForEach-Object { $_.Message }
}
Write-Host "`nInstaller tests: $pass passed, $fail failed"
if ($fail) { exit 1 }
