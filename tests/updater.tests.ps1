#Requires -Version 5.1
<#
Tests bridge\ytm_updater.ps1 without the network: GitHub, the downloads and the installer start are replaced
by fakes, so the test checks which release it picks, when it waits, the SHA-256 check and what it would run.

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
foreach ($fn in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $false)) {
  if ($fn.Name -in @("Parse-SemVer", "Verify-Sha256")) { . ([scriptblock]::Create($fn.Extent.Text)) }
}

Write-Host "=== 1. Parse-SemVer ==="
Assert-Eq ([string](Parse-SemVer "v2.4.2")) "2.4.2" "v prefix"
Assert-Eq ([string](Parse-SemVer " V1.2 ")) "1.2" "spaces and capital V"
Assert-Eq ([string](Parse-SemVer "2.5.0-beta.1")) "2.5.0" "pre-release suffix"
Assert-Eq ([string](Parse-SemVer "latest")) "0.0.0" "not a version"
Assert-True ((Parse-SemVer "2.4.10") -gt (Parse-SemVer "2.4.9")) "2.4.10 is newer than 2.4.9 (numbers, not text)"

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("ytm-updater-test-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
$saved = @{ LOCALAPPDATA = $env:LOCALAPPDATA; APPDATA = $env:APPDATA; TEMP = $env:TEMP }
try {
  Write-Host "=== 2. Verify-Sha256 ==="
  $file = Join-Path $tmp "YTMusicTaskbar-Setup-v9.9.9.exe"
  [IO.File]::WriteAllText($file, "fake installer")
  $hash = (Get-FileHash $file -Algorithm SHA256).Hash.ToLowerInvariant()
  Assert-True (Verify-Sha256 -FilePath $file -SumsText "$hash  YTMusicTaskbar-Setup-v9.9.9.exe") "matching checksum"
  Assert-True (Verify-Sha256 -FilePath $file -SumsText "0000000000000000000000000000000000000000000000000000000000000000  other.zip`r`n$($hash.ToUpperInvariant()) *ytmusictaskbar-setup-v9.9.9.EXE`r`n") "upper-case hash, binary marker, other files listed"
  Assert-Throws { Verify-Sha256 -FilePath $file -SumsText ("1" * 64 + "  YTMusicTaskbar-Setup-v9.9.9.exe") } "mismatch" "wrong checksum is refused"
  Assert-Throws { Verify-Sha256 -FilePath $file -SumsText "$hash  YTMusicTaskbar-Setup-v9.9.8.exe" } "No SHA-256 checksum" "file missing from SHA256SUMS.txt is refused"

  # --- The whole script with fakes for GitHub, the bridge, the download and the installer ---
  # Functions win over cmdlets of the same name, and the updater runs in a child scope that sees them.
  $mock = @{ release = $null; status = $null; files = @{}; downloads = @(); started = @() }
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
  }
  function Start-Process {
    [CmdletBinding()]
    param([string]$FilePath, [object[]]$ArgumentList)
    $mock.started += [PSCustomObject]@{ FilePath = $FilePath; Args = ($ArgumentList -join " ") }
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
  Assert-Eq $mock.downloads.Count 0 "waits while music plays: nothing downloaded"
  Assert-True ((Get-Content $logFile -Raw) -match "deferring silent install") "waits while music plays: logged"

  # Music paused, a game in full screen: neither the update nor the question may take the player out of it
  function New-GameStatus([string]$FullScreen) {
    [PSCustomObject]@{ pear = [PSCustomObject]@{ alive = $true; state = 1 }; kodi = [PSCustomObject]@{ alive = $false; state = 2 }; extras = [PSCustomObject]@{ fullScreen = $FullScreen } }
  }
  foreach ($mode in "Auto", "Prompt") {
    New-Release "v2.4.2"
    $mock.status = New-GameStatus "game.exe"
    & $updater -Mode $mode -SilentCheck -CurrentVersion 2.4.1 | Out-Null
    Assert-Eq $mock.downloads.Count 0 "waits while a game is in full screen ($mode)"
  }
  Assert-Eq ([regex]::Matches((Get-Content $logFile -Raw), "waiting while game\.exe is in full screen").Count) 2 "waits while a game is in full screen: logged"

  New-Release "v2.4.2"
  $mock.status = New-GameStatus ""
  & $updater -Mode Auto -SilentCheck -CurrentVersion 2.4.1 | Out-Null
  Assert-Eq $LASTEXITCODE 0 "update: exit code 0"
  Assert-Eq $mock.downloads.Count 2 "update: downloads SHA256SUMS.txt and the installer"
  Assert-Eq $mock.started.Count 1 "update: starts the installer once"
  if ($mock.started.Count -eq 1) {
    Assert-Eq (Split-Path -Leaf $mock.started[0].FilePath) "YTMusicTaskbar-Setup-v2.4.2.exe" "update: runs the downloaded installer"
    Assert-Eq $mock.started[0].Args "/VERYSILENT /NORESTART /SUPPRESSMSGBOXES" "update: silent installer switches"
  }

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
