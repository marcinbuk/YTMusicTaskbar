#Requires -Version 5.1
<#
Tests bridge\ytm_updater.ps1 without the network: GitHub, the downloads, the message boxes and the installer start are
replaced by fakes, so the test checks which release it picks, when it waits, the SHA-256 check and what it would run.

    powershell -ExecutionPolicy Bypass -File .\tests\updater.tests.ps1
#>
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$updater = Join-Path $repoRoot "bridge\ytm_updater.ps1"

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
function Assert-Throws([scriptblock]$code, [string]$pattern, [string]$name) {
  try {
    & $code | Out-Null
    $script:fail++
    Write-Host "  FAIL: $name (no error)" -ForegroundColor Red
  } catch {
    Assert-True ($_.Exception.Message -match $pattern) "$name ($($_.Exception.Message))"
  }
}

# --- 1. The functions on their own ---
$errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($updater, [ref]$null, [ref]$errors)
Assert-Eq $errors.Count 0 "ytm_updater.ps1 parses"
$functions = @($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $false))
foreach ($fn in $functions) {
  if ($fn.Name -in @("Parse-SemVer", "Verify-Sha256", "Get-ShortNotes")) { . ([scriptblock]::Create($fn.Extent.Text)) }
}

Write-Host "=== 1. Parse-SemVer ==="
Assert-Eq ([string](Parse-SemVer "v2.4.2")) "2.4.2" "v prefix"
Assert-Eq ([string](Parse-SemVer " V1.2 ")) "1.2" "spaces and capital V"
Assert-Eq ([string](Parse-SemVer "2.5.0-beta.1")) "2.5.0" "pre-release suffix"
Assert-Eq ([string](Parse-SemVer "latest")) "0.0.0" "not a version"
Assert-True ((Parse-SemVer "2.4.10") -gt (Parse-SemVer "2.4.9")) "2.4.10 is newer than 2.4.9 (numbers, not text)"

Write-Host "=== 1b. Release notes in the question ==="
$bullet = [string][char]0x2022
Assert-Eq (Get-ShortNotes "## Repairs`r`n`r`n- **They wait.** See [the page](https://x.test/y) and ``a.cmd```r`n") "Repairs`n`n$bullet They wait. See the page and a.cmd" "no marks of Markdown"
Assert-Eq (Get-ShortNotes ("word " * 9) 22) ("word word word word" + [char]0x2026) "a long text ends with a whole word"

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("ytm-updater-test-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
$saved = @{ LOCALAPPDATA = $env:LOCALAPPDATA; APPDATA = $env:APPDATA; TEMP = $env:TEMP }
try {
  Write-Host "=== 2. Verify-Sha256 ==="
  $file = Join-Path $tmp "YTMusicTaskbar-Setup-v9.9.9.exe"
  [IO.File]::WriteAllText($file, "fake installer")
  # Windows PowerShell does not have this command when the bridge was started from a PowerShell 7 window
  function Get-FileHash { throw "The term 'Get-FileHash' is not recognized" }
  $hash = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([IO.File]::ReadAllBytes($file))).Replace("-", "").ToLowerInvariant()
  Assert-True (Verify-Sha256 -FilePath $file -SumsText "$hash  YTMusicTaskbar-Setup-v9.9.9.exe") "matching checksum"
  Assert-True (Verify-Sha256 -FilePath $file -SumsText "0000000000000000000000000000000000000000000000000000000000000000  other.zip`r`n$($hash.ToUpperInvariant()) *ytmusictaskbar-setup-v9.9.9.EXE`r`n") "upper-case hash, binary marker, other files listed"
  Assert-Throws { Verify-Sha256 -FilePath $file -SumsText ("1" * 64 + "  YTMusicTaskbar-Setup-v9.9.9.exe") } "mismatch" "wrong checksum is refused"
  Assert-Throws { Verify-Sha256 -FilePath $file -SumsText "$hash  YTMusicTaskbar-Setup-v9.9.8.exe" } "No SHA-256 checksum" "file missing from SHA256SUMS.txt is refused"

  # --- The whole script with fakes for GitHub, the bridge, the download and the installer ---
  # Functions win over cmdlets of the same name, and the updater runs in a child scope that sees them.
  # Its own message boxes are swapped in a copy of the script, and the copy has its own mutex.
  $mock = @{ release = $null; status = $null; files = @{}; downloads = @(); started = @(); asked = 0; answer = $false; said = @(); exitCode = 0; onDownload = $null }
  $source = [IO.File]::ReadAllText($updater)
  foreach ($fn in $functions) {
    if ($fn.Name -eq "Ask-YesNo") { $source = $source.Replace($fn.Extent.Text, 'function Ask-YesNo { param([string]$Text) $mock.asked++; return $mock.answer }') }
    if ($fn.Name -eq "Show-Msg") { $source = $source.Replace($fn.Extent.Text, 'function Show-Msg { param([string]$Text) $mock.said += $Text }') }
  }
  $mutexName = "Local\YTMusicTaskbarUpdaterTest$PID"
  $source = $source.Replace('Local\YTMusicTaskbarUpdater', $mutexName)
  Assert-True ($source.Contains('$mock.asked++') -and $source.Contains('$mock.said +=') -and $source.Contains($mutexName)) "message boxes and mutex are swapped in the copy"
  $updater = Join-Path $tmp "ytm_updater.ps1"
  [IO.File]::WriteAllText($updater, $source, (New-Object Text.UTF8Encoding($true)))
  # What Windows says about full-screen programs: 5 = none, 2 = there is one
  Add-Type -TypeDefinition 'namespace YTMusicTaskbar { public static class Shell { public static int State = 5; public static int SHQueryUserNotificationState(out int state) { state = State; return 0; } } }'
  function Invoke-RestMethod {
    [CmdletBinding()]
    param([Parameter(Position = 0)][string]$Uri, [hashtable]$Headers, [int]$TimeoutSec)
    if ($Uri -like "*/releases/latest") { if ($mock.release) { return $mock.release }; throw "GitHub is not reachable" }
    if ($Uri -like "*/status") { if ($mock.status) { return $mock.status }; throw "the bridge is not running" }
    throw "unexpected request: $Uri"
  }
  function Invoke-WebRequest {
    [CmdletBinding()]
    param([string]$Uri, [string]$OutFile, [switch]$UseBasicParsing, [int]$TimeoutSec)
    $mock.downloads += $Uri
    if (-not $mock.files.ContainsKey($Uri)) { throw "404 $Uri" }
    [IO.File]::WriteAllBytes($OutFile, $mock.files[$Uri])
    if ($mock.onDownload) { & $mock.onDownload }
  }
  function Start-Process {
    [CmdletBinding()]
    param([string]$FilePath, [object[]]$ArgumentList, [string]$WindowStyle, [switch]$PassThru)
    $mock.started += [PSCustomObject]@{ FilePath = $FilePath; Args = ($ArgumentList -join " ") }
    if ($PassThru) {
      $p = [PSCustomObject]@{ Handle = 1; ExitCode = $mock.exitCode }
      $p | Add-Member -MemberType ScriptMethod -Name WaitForExit -Value {}
      return $p
    }
  }

  $env:LOCALAPPDATA = Join-Path $tmp "Local"
  $env:APPDATA = Join-Path $tmp "Roaming"
  $env:TEMP = Join-Path $tmp "Temp"
  New-Item -ItemType Directory -Force -Path $env:LOCALAPPDATA, $env:APPDATA, $env:TEMP | Out-Null
  $logFile = Join-Path $env:LOCALAPPDATA "YTMusicTaskbar\logs\updater.log"

  function New-Release([string]$Tag, [switch]$NoSums, [string]$SumsFor = "") {
    $v = $Tag -replace '^v', ''
    $exeName = "YTMusicTaskbar-Setup-v$v.exe"
    $base = "https://github.com/marcinbuk/YTMusicTaskbar/releases/download/$Tag"
    $exeBytes = [Text.Encoding]::ASCII.GetBytes("installer $Tag")
    $sha = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($exeBytes)).Replace("-", "").ToLowerInvariant()
    $mock.files = @{
      "$base/$exeName" = $exeBytes
      "$base/SHA256SUMS.txt" = [Text.Encoding]::UTF8.GetBytes("$(if ($SumsFor) { $SumsFor } else { $sha })  $exeName`n")
    }
    $assets = @(
      [PSCustomObject]@{ name = "YTMusicTaskbar-Bridge-v1.1.5.zip"; browser_download_url = "$base/YTMusicTaskbar-Bridge-v1.1.5.zip" },
      [PSCustomObject]@{ name = $exeName; browser_download_url = "$base/$exeName" }
    )
    if (-not $NoSums) { $assets += [PSCustomObject]@{ name = "SHA256SUMS.txt"; browser_download_url = "$base/SHA256SUMS.txt" } }
    $mock.release = [PSCustomObject]@{ tag_name = $Tag; html_url = "https://github.com/marcinbuk/YTMusicTaskbar/releases/tag/$Tag"; body = "Notes"; assets = $assets }
    $mock.downloads = @()
    $mock.started = @()
    $mock.said = @()
    $mock.asked = 0
    $mock.onDownload = $null
    $mock.status = $null
  }
  function Invoke-Check([hashtable]$UpdArgs) {
    $out = & $updater -CheckOnly @UpdArgs | Out-String
    if ($out.Trim()) { return ($out | ConvertFrom-Json) }
    return $null
  }

  Write-Host "=== 3. -CheckOnly ==="
  New-Release "v2.4.2"
  $r = Invoke-Check @{ CurrentVersion = "v2.4.1" }
  Assert-Eq $r.hasUpdate $true "2.4.1 -> 2.4.2 is an update"
  Assert-Eq $r.localVersion "2.4.1" "local version without the v"
  Assert-Eq $r.remoteVersion "2.4.2" "remote version from the tag"
  Assert-True ($r.installerUrl -like "*/YTMusicTaskbar-Setup-v2.4.2.exe") "picks the Setup .exe, not the extension ZIP"
  Assert-True ($r.sumsUrl -like "*/SHA256SUMS.txt") "finds SHA256SUMS.txt"
  Assert-Eq (Invoke-Check @{ CurrentVersion = "2.4.2" }).hasUpdate $false "same version is not an update"
  New-Release "v2.4.9"
  Assert-Eq (Invoke-Check @{ CurrentVersion = "2.4.10" }).hasUpdate $false "2.4.9 is older than 2.4.10"
  New-Release "v2.4.10"
  Assert-Eq (Invoke-Check @{ CurrentVersion = "2.4.9" }).hasUpdate $true "2.4.10 is newer than 2.4.9"

  New-Item -ItemType Directory -Force -Path (Join-Path $env:APPDATA "Rainmeter") | Out-Null
  '{ "version": "2.3.0" }' | Set-Content -Path (Join-Path $env:APPDATA "Rainmeter\version.json") -Encoding ASCII
  Assert-Eq (Invoke-Check @{}).localVersion "2.3.0" "without -CurrentVersion it reads the installed version.json"

  $mock.release = $null
  $r = Invoke-Check @{ CurrentVersion = "2.4.1" }
  Assert-Eq $LASTEXITCODE 0 "no connection: exits quietly"
  Assert-Eq $r $null "no connection: prints nothing"
  Assert-True ((Get-Content $logFile -Raw) -match "Check failed: GitHub is not reachable") "no connection: logged"

  Write-Host "=== 4. Silent automatic update ==="
  New-Release "v2.4.2"
  $mock.status = [PSCustomObject]@{ pear = [PSCustomObject]@{ alive = $true; state = 0 }; kodi = [PSCustomObject]@{ alive = $false; state = 2 } }
  & $updater -Mode Auto -SilentCheck -CurrentVersion 2.4.1 | Out-Null
  Assert-Eq $LASTEXITCODE 10 "waits while music plays: the exit code asks the bridge to try again sooner"
  Assert-Eq $mock.downloads.Count 0 "waits while music plays: nothing downloaded"
  Assert-True ((Get-Content $logFile -Raw) -match "waiting: media is playing") "waits while music plays: logged"

  # Music paused, a game in full screen: neither the update nor the question may take the player out of it
  function New-GameStatus([string]$FullScreen) {
    [PSCustomObject]@{ pear = [PSCustomObject]@{ alive = $true; state = 1 }; kodi = [PSCustomObject]@{ alive = $false; state = 2 }; extras = [PSCustomObject]@{ fullScreen = $FullScreen } }
  }
  foreach ($mode in "Auto", "Prompt") {
    New-Release "v2.4.2"
    $mock.status = New-GameStatus "game.exe"
    & $updater -Mode $mode -SilentCheck -CurrentVersion 2.4.1 | Out-Null
    Assert-Eq "$LASTEXITCODE $($mock.asked) $($mock.downloads.Count)" "10 0 0" "waits while a game is in full screen, without a question ($mode)"
    $mock.status = New-GameStatus ""
    [YTMusicTaskbar.Shell]::State = 2
    & $updater -Mode $mode -SilentCheck -CurrentVersion 2.4.1 | Out-Null
    Assert-Eq "$LASTEXITCODE $($mock.asked) $($mock.downloads.Count)" "10 0 0" "waits when only Windows knows about the full-screen program ($mode)"
    $mock.status = $null
    & $updater -Mode $mode -SilentCheck -CurrentVersion 2.4.1 | Out-Null
    Assert-Eq "$LASTEXITCODE $($mock.asked) $($mock.downloads.Count)" "10 0 0" "waits also when the bridge does not answer ($mode)"
    [YTMusicTaskbar.Shell]::State = 5
  }
  Assert-Eq ([regex]::Matches((Get-Content $logFile -Raw), "waiting: game\.exe is in full screen").Count) 2 "waits while a game is in full screen: logged"

  New-Release "v2.4.2"
  $mock.status = New-GameStatus ""
  $mock.status | Add-Member quietSec 300
  & $updater -Mode Auto -SilentCheck -CurrentVersion 2.4.1 | Out-Null
  Assert-Eq "$LASTEXITCODE $($mock.downloads.Count)" "10 0" "waits during a short pause: music played 5 minutes ago"
  $mock.status.quietSec = 700
  $mock.onDownload = { $mock.status = [PSCustomObject]@{ pear = [PSCustomObject]@{ alive = $true; state = 0 } } }
  & $updater -Mode Auto -SilentCheck -CurrentVersion 2.4.1 | Out-Null
  Assert-Eq "$LASTEXITCODE $($mock.downloads.Count) $($mock.started.Count)" "10 2 0" "music starts during the download: Setup does not start"

  New-Release "v2.4.2"
  $mock.status = New-GameStatus ""
  & $updater -Mode Auto -SilentCheck -CurrentVersion 2.4.1 | Out-Null
  Assert-Eq $LASTEXITCODE 0 "update: exit code 0"
  Assert-Eq $mock.downloads.Count 2 "update: downloads SHA256SUMS.txt and the installer"
  $setupExe = Join-Path $env:TEMP "YTMusicTaskbar-Update\YTMusicTaskbar-Setup-v2.4.2.exe"
  Assert-Eq $mock.started.Count 1 "update: starts one process"
  if ($mock.started.Count -eq 1) {
    Assert-Eq $mock.started[0].FilePath "powershell.exe" "update: a process of its own waits for Setup"
    Assert-True ($mock.started[0].Args.EndsWith("-File `"$updater`" -Mode Auto -RunSetup `"$setupExe`"")) "update: it gets the downloaded installer"
  }

  Write-Host "=== 5. Running Setup ==="
  $skipFile = Join-Path $env:LOCALAPPDATA "YTMusicTaskbar\update_skip.txt"
  $dlDir = Split-Path -Parent $setupExe
  "older" | Set-Content (Join-Path $dlDir "YTMusicTaskbar-Setup-v2.4.0.exe")
  $mock.started = @()
  & $updater -Mode Auto -RunSetup $setupExe | Out-Null
  Assert-Eq "$LASTEXITCODE $($mock.started.Count) $($mock.started[0].FilePath) $($mock.started[0].Args)" "0 1 $setupExe /VERYSILENT /NORESTART /SUPPRESSMSGBOXES" "Auto: Setup runs silently"
  Assert-Eq "$(@(Get-ChildItem $dlDir -Filter *.exe).Count) $(Test-Path $skipFile)" "0 False" "Setup finished: this download and older ones are deleted, the version is not skipped"

  New-Release "v2.4.2"
  $mock.exitCode = 5
  "setup" | Set-Content $setupExe
  & $updater -Mode Auto -RunSetup $setupExe | Out-Null
  Assert-Eq "$LASTEXITCODE $($mock.started.Count) $($mock.started[1].FilePath)" "1 2 $(Join-Path $tmp 'RestartBridgeAndWidget.cmd')" "Setup failed: everything is started again"
  Assert-True (-not (Test-Path $setupExe)) "Setup failed: the download is deleted"
  Assert-Eq $mock.said.Count 0 "Setup failed in Auto mode: no message box"
  $mock.started = @()
  & $updater -Mode Auto -SilentCheck -CurrentVersion 2.4.1 | Out-Null
  Assert-Eq "$LASTEXITCODE $($mock.downloads.Count) $($mock.started.Count)" "0 0 0" "Setup failed: the background check does not run it again"
  New-Release "v2.4.3"
  & $updater -Mode Auto -SilentCheck -CurrentVersion 2.4.1 | Out-Null
  Assert-Eq $mock.started.Count 1 "Setup failed: the next version is installed again"
  New-Release "v2.4.2"
  & $updater -Mode Manual -RunSetup $setupExe | Out-Null
  Assert-Eq "$($mock.started[0].Args) $($mock.said.Count)" "/SILENT /NORESTART 1" "Manual: Setup shows its progress, and a failure is reported"
  $mock.exitCode = 0
  Remove-Item $skipFile

  Write-Host "=== 6. Questions ==="
  New-Release "v2.4.2"
  $mock.answer = $false
  foreach ($i in 1, 2) { & $updater -Mode Prompt -SilentCheck -CurrentVersion 2.4.1 | Out-Null }
  Assert-Eq "$($mock.asked) $($mock.started.Count)" "1 0" "No is remembered: the background check asks once"
  & $updater -Mode Manual -CurrentVersion 2.4.1 | Out-Null
  Assert-Eq $mock.asked 2 "Check for updates still offers a declined version"
  New-Release "v2.4.3"
  $mock.answer = $true
  $mock.onDownload = { [YTMusicTaskbar.Shell]::State = 2 }
  & $updater -Mode Prompt -SilentCheck -CurrentVersion 2.4.1 | Out-Null
  [YTMusicTaskbar.Shell]::State = 5
  Assert-Eq "$($mock.asked) $($mock.started.Count)" "1 1" "the next version is offered, and Yes starts it at once"

  # Another check still has its question open: its process holds the mutex
  [GC]::Collect(); [GC]::WaitForPendingFinalizers()
  $ready = New-Object Threading.ManualResetEvent($false)
  $done = New-Object Threading.ManualResetEvent($false)
  $other = [PowerShell]::Create().AddScript('param($name, $ready, $done) $m = New-Object Threading.Mutex($true, $name); [void]$ready.Set(); [void]$done.WaitOne(30000); $m.ReleaseMutex(); $m.Dispose()').AddArgument($mutexName).AddArgument($ready).AddArgument($done)
  $running = $other.BeginInvoke()
  [void]$ready.WaitOne(10000)
  New-Release "v2.4.4"
  & $updater -Mode Prompt -SilentCheck -CurrentVersion 2.4.1 | Out-Null
  Assert-Eq "$LASTEXITCODE $($mock.asked) $($mock.said.Count)" "0 0 0" "a second background check does not ask on top of an open question"
  Assert-Eq (Invoke-Check @{ CurrentVersion = "2.4.1" }).hasUpdate $true "-CheckOnly works meanwhile"
  [void]$done.Set(); [void]$other.EndInvoke($running); $other.Dispose()
  $mock.answer = $false
  Remove-Item $skipFile

  Write-Host "=== 7. Damaged releases ==="

  New-Release "v2.4.2" -SumsFor ("ab" * 32)
  & $updater -Mode Auto -SilentCheck -CurrentVersion 2.4.1 | Out-Null
  Assert-Eq $LASTEXITCODE 1 "wrong checksum: exit code 1"
  Assert-Eq $mock.started.Count 0 "wrong checksum: installer not started"
  Assert-True (-not (Test-Path (Join-Path $env:TEMP "YTMusicTaskbar-Update\YTMusicTaskbar-Setup-v2.4.2.exe"))) "wrong checksum: download deleted"
  Assert-True ((Get-Content $logFile -Raw) -match "Update failed: SHA-256 checksum mismatch") "wrong checksum: logged"

  New-Release "v2.4.2" -NoSums
  & $updater -Mode Auto -SilentCheck -CurrentVersion 2.4.1 | Out-Null
  Assert-Eq $mock.downloads.Count 0 "release without SHA256SUMS.txt: nothing downloaded"
  Assert-True ((Get-Content $logFile -Raw) -match "missing installer or SHA256SUMS.txt") "release without SHA256SUMS.txt: logged"
} finally {
  foreach ($k in $saved.Keys) { Set-Item -Path "env:$k" -Value $saved[$k] }
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "Updater tests: $pass passed, $fail failed"
if ($fail -gt 0) { exit 1 }
