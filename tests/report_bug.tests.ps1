#Requires -Version 5.1
<#
Tests bridge\ytm_report_bug.ps1: what it removes from the logs (keys, tokens, cookies, account name,
profile paths, e-mail addresses) and which Kodi lines it keeps. Nothing is sent anywhere: the full run
uses -DryRun, fake log files in a temp folder and a port nobody listens on.

    powershell -ExecutionPolicy Bypass -File .\tests\report_bug.tests.ps1
#>
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$script = Join-Path $repoRoot "bridge\ytm_report_bug.ps1"

$pass = 0
$fail = 0
function Assert-Eq($actual, $expected, $name) {
  if ($actual -ceq $expected) {
    $script:pass++
    Write-Host "  PASS: $name" -ForegroundColor Green
  } else {
    $script:fail++
    Write-Host "  FAIL: $name`n        expected: $expected`n        actual:   $actual" -ForegroundColor Red
  }
}
function Assert-True($cond, $name) { Assert-Eq ([bool]$cond) $true $name }

# Load only the functions; the script body would collect the real logs
$errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($script, [ref]$null, [ref]$errors)
Assert-Eq $errors.Count 0 "ytm_report_bug.ps1 parses"
foreach ($fn in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $false)) {
  if ($fn.Name -in @("Sanitize-DiagText", "Read-TailSanitized", "Read-SettingsSanitized")) {
    . ([scriptblock]::Create($fn.Extent.Text))
  }
}

Write-Host "=== 1. Sanitize-DiagText ==="
$cases = @(
  @("profile path", 'C:\Users\Jan Kowalski\AppData\Roaming\Rainmeter\x.log', 'C:\Users\<USER>\AppData\Roaming\Rainmeter\x.log'),
  @("profile path in JSON", '{"path":"C:\\Users\\jan\\Music"}', '{"path":"C:\\Users\\<USER>\\Music"}'),
  @("profile path with slashes", 'file:///C:/Users/jan/Videos/a.mkv', 'file:///C:/Users/<USER>/Videos/a.mkv'),
  @("TMDb key line", 'TmdbApiKey=0123456789abcdef', 'TmdbApiKey=<REDACTED>'),
  @("movie folder line", 'MovieWallFolder=D:\Filmy\Moje', 'MovieWallFolder=<CUSTOM_FOLDER_SET>'),
  @("empty movie folder stays", 'MovieWallFolder=', 'MovieWallFolder='),
  @("api_key in a URL", 'GET https://api.themoviedb.org/3/search/movie?api_key=abc123def456&query=Dune', 'GET https://api.themoviedb.org/3/search/movie?api_key=<REDACTED>&query=Dune'),
  @("Bearer token", 'retrying with Bearer eyJhbGciOiJIUzI1NiJ9.e30.abc', 'retrying with Bearer <REDACTED>'),
  @("Authorization header", 'Authorization: Basic dXNlcjpwYXNzd29yZA==', 'Authorization: <REDACTED>'),
  @("JSON token value", '{"refresh_token":"1//0gAbC-dEf","items":3}', '{"refresh_token":"<REDACTED>","items":3}'),
  @("JSON value with an escaped quote", '{"apiKey":"ab\"cd","ok":true}', '{"apiKey":"<REDACTED>","ok":true}'),
  @("Cookie header", 'Cookie: SAPISID=abc; HSID=def', 'Cookie: <REDACTED>'),
  @("Set-Cookie header", 'Set-Cookie: SID=xyz; Path=/; HttpOnly', 'Set-Cookie: <REDACTED>'),
  @("password=", 'login password=hunter2 ok', 'login password=<REDACTED> ok'),
  @("e-mail address", 'contact: jan.kowalski+ytm@example.co.uk', 'contact: <EMAIL>'),
  @("e-mail address in a URL", 'https://x.test/a?mail=jan%40example.com&b=1', 'https://x.test/a?mail=<EMAIL>&b=1'),
  @("password in an address with an IP", 'open smb://jan:p@ss@192.168.1.5/films/a.mkv failed', 'open smb://<REDACTED>@192.168.1.5/films/a.mkv failed'),
  @("password of a proxy", 'proxy http://user:pass@proxy.example:8080', 'proxy http://<REDACTED>@proxy.example:8080'),
  @("TV stream with an account", 'http://tv.example:8080/live/jan/pass123/77.ts', 'http://tv.example:8080/live/<REDACTED>/77.ts'),
  @("signed stream address", 'https://v.example/a.m3u8?sig=0a1b2c&expire=5', 'https://v.example/a.m3u8?sig=<REDACTED>&expire=5'),
  @("Python dictionary", "{'Authorization': 'Basic dXNlcjpw', 'Cookie': b'a=1; b=2', 'Range': 'bytes=0-'}", "{'Authorization': '<REDACTED>', 'Cookie': b'<REDACTED>', 'Range': 'bytes=0-'}"),
  @("Python dictionary, cut off", "headers {'X-Api-Key': 'abc def", "headers {'X-Api-Key': '<REDACTED>'"),
  @("quoted header", 'curl -H "Authorization: Basic dXNlcjpw" -H ''Cookie: a=1; b=2'' x', 'curl -H "Authorization: <REDACTED>" -H ''Cookie: <REDACTED>'' x'),
  @("JSON Authorization", '{"Authorization": "SAPISIDHASH 1700000000_ab12", "n": 1}', '{"Authorization": "<REDACTED>", "n": 1}'),
  @("JSON inside JSON", '{"line":"{\"token\":\"ab c\",\"n\":1}"}', '{"line":"{\"token\":\"<REDACTED>\",\"n\":1}"}'),
  @("several cookies after =", 'Cookie=SID=x; HSID=y', 'Cookie=<REDACTED>'),
  @("password with spaces", 'password="my secret pass" ok', 'password="<REDACTED>" ok'),
  @("SAPISIDHASH", 'sent SAPISIDHASH 1700000000_0a1b2c3d4e', 'sent SAPISIDHASH <REDACTED>'),
  @("Basic without a header name", 'auth Basic dXNlcjpwYXNz sent', 'auth Basic <REDACTED> sent'),
  @("the word basic", 'basic functionality, Basic information', 'basic functionality, Basic information'),
  @("signed token", 'x eyJhbGciOiJIUzI1NiJ9.eyJpZCI6IjEifQ.abc-_1 y', 'x <REDACTED> y'),
  @("escaped profile path", 'plugin://x/?f=C%3a%5cUsers%5cJan%20K%5cVideos', 'plugin://x/?f=C%3a%5cUsers%5c<USER>%5cVideos'),
  @("profile path escaped twice", 'C%253A%252FUsers%252Fjan%252Fa', 'C%253A%252FUsers%252F<USER>%252Fa'),
  @("profile folder of another PC", '\\NAS\Users\jan\film.mkv', '\\NAS\Users\<USER>\film.mkv'),
  @("ordinary log line unchanged", 'queue expand finished (PL1|vid): +40 -> 140 items (dom=140, complete)', 'queue expand finished (PL1|vid): +40 -> 140 items (dom=140, complete)'),
  @("words that only contain a key name unchanged", 'tokenizer=on secretary: Anna', 'tokenizer=on secretary: Anna')
)
foreach ($c in $cases) { Assert-Eq (Sanitize-DiagText $c[1]) $c[2] $c[0] }
Assert-Eq (Sanitize-DiagText "") "" "empty text"

$savedUser = $env:USERNAME
try {
  $env:USERNAME = "Zenobiusz"
  Assert-Eq (Sanitize-DiagText 'D:\Zenobiusz\Muzyka, zenobiusz2, Zenobiusza') 'D:\<USER>\Muzyka, zenobiusz2, Zenobiusza' "account name outside the profile folder (whole word only)"
  Assert-Eq (Sanitize-DiagText 'D%3A%5CZenobiusz%5CMuzyka') 'D%3A%5C<USER>%5CMuzyka' "account name after an escaped character"
  $env:USERNAME = "Jan Kowalski"
  Assert-Eq (Sanitize-DiagText 'x=D:/Jan%20Kowalski/a') 'x=D:/<USER>/a' "account name with an escaped space"
  $env:USERNAME = "Bob"
  Assert-Eq (Sanitize-DiagText 'Bob likes Bobby') 'Bob likes Bobby' "account names under 4 letters are left alone"
} finally {
  $env:USERNAME = $savedUser
}

Write-Host "=== 2. Read-TailSanitized and Read-SettingsSanitized ==="
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("ytm-report-test-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
try {
  $numbered = Join-Path $tmp "numbered.log"
  [IO.File]::WriteAllLines($numbered, [string[]](1..100 | ForEach-Object { if ($_ % 10 -eq 0) { "line $_ MATCH" } else { "line $_" } }))
  Assert-Eq (Read-TailSanitized -Path $numbered -Lines 2) "line 99`nline 100 MATCH" "without a filter: the last lines"
  Assert-Eq (Read-TailSanitized -Path $numbered -Lines 3 -FilterRegex "MATCH") "line 80 MATCH`nline 90 MATCH`nline 100 MATCH" "with a filter: the last matching lines of a longer stretch"
  Assert-Eq (Read-TailSanitized -Path (Join-Path $tmp "missing.log")) "(file not found)" "missing file"
  $inUse = Join-Path $tmp "in use.log"
  $handle = [IO.File]::Open($inUse, "Create", "Write", "None")
  try { $message = Read-TailSanitized -Path $inUse } finally { $handle.Close() }
  Assert-True ($message -like "(could not read file:*in use.log*") "a file that cannot be read"
  if ($tmp -match '\\Users\\([^\\]+)') { Assert-True ($message -like "*\Users\<USER>\*" -and $message -notlike "*$($Matches[1])*") "its message has no account name" }

  $utf16 = Join-Path $tmp "Settings16.inc"
  $settingsText = "[Variables]`r`n; a comment`r`nTmdbApiKey=0123456789abcdef`r`nMovieWallFolder=D:\Filmy`r`nVolume=50`r`n"
  [IO.File]::WriteAllText($utf16, $settingsText, (New-Object Text.UnicodeEncoding($false, $true)))
  Assert-Eq (Read-SettingsSanitized -Hint $utf16) "[Variables]`nTmdbApiKey=<REDACTED>`nMovieWallFolder=<CUSTOM_FOLDER_SET>`nVolume=50" "Settings.inc in UTF-16 (comments dropped, secrets removed)"
  $utf8 = Join-Path $tmp "Settings8.inc"
  [IO.File]::WriteAllText($utf8, $settingsText, (New-Object Text.UTF8Encoding($false)))
  Assert-Eq (Read-SettingsSanitized -Hint $utf8) "[Variables]`nTmdbApiKey=<REDACTED>`nMovieWallFolder=<CUSTOM_FOLDER_SET>`nVolume=50" "Settings.inc in UTF-8"

  Write-Host "=== 3. Full -DryRun with fake logs ==="
  $rm = Join-Path $tmp "Rainmeter"
  $local = Join-Path $tmp "Local"
  $out = Join-Path $tmp "out"
  New-Item -ItemType Directory -Force -Path $rm, $local, $out | Out-Null
  '{ "version": "9.8.7" }' | Set-Content -Path (Join-Path $rm "version.json") -Encoding ASCII
  $userPath = "C:\Users\$env:USERNAME\AppData\Roaming\Rainmeter"
  [IO.File]::WriteAllLines((Join-Path $rm "ytm_pear_bridge.log"), [string[]]@(
    "2026-12-21T10:00:00.000Z bridge started (pid 1234)",
    "2026-12-21T10:00:01.000Z loaded $userPath\ytm_extras.mjs",
    "2026-12-21T10:00:02.000Z tmdb GET https://api.themoviedb.org/3/movie/1?api_key=abcdef123456 failed",
    "2026-12-21T10:00:03.000Z header Authorization: Bearer abcdefghijklmnop",
    "2026-12-21T10:00:04.000Z queue synced: 42 items"
  ))
  $kodiLog = Join-Path $tmp "kodi.log"
  [IO.File]::WriteAllLines($kodiLog, [string[]]@(
    "2026-12-21 10:00:00.000 T:100     info <general>: Loading skin file: Home.xml",
    "2026-12-21 10:00:01.000 T:100     info <general>: [script.ytmusictaskbar.pip] PiP window opened",
    "2026-12-21 10:00:02.000 T:100     info <general>: [script.obrazwobrazie] legacy add-on line",
    "2026-12-21 10:00:03.000 T:100     info <general>: [plugin.video.elementum] Elementum started",
    "2026-12-21 10:00:04.000 T:100    error <general>: Could not open $userPath\x.strm",
    "2026-12-21 10:00:05.000 T:100     debug <general>: CWinSystemWin32::SetFullScreen"
  ))
  $settings = Join-Path $tmp "Settings.inc"
  [IO.File]::WriteAllText($settings, $settingsText, (New-Object Text.UnicodeEncoding($false, $true)))

  # The secret is there, but nothing listens on port 9 (discard) on Windows: the status request fails at once
  $ps = Join-Path $PSHOME "powershell.exe"
  $savedLocal = $env:LOCALAPPDATA
  try {
    $env:LOCALAPPDATA = $local
    $res = & $ps -NoProfile -ExecutionPolicy Bypass -File $script -DryRun -OutDir $out -RainmeterAppData $rm -KodiLogPath $kodiLog -SettingsPath $settings -BridgePort 9 2>&1
  } finally {
    $env:LOCALAPPDATA = $savedLocal
  }
  Assert-Eq $LASTEXITCODE 0 "dry run exits with 0"
  $zipLine = @($res | Where-Object { "$_" -like "DRYRUN_ZIP=*" }) | Select-Object -First 1
  $zip = if ($zipLine) { "$zipLine".Substring(11) } else { "" }
  Assert-True ($zip -and (Test-Path $zip)) "the log bundle was written to -OutDir"
  if ($zip -and (Test-Path $zip)) {
    $unz = Join-Path $tmp "unzipped"
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $unz)
    $read = { param($n) [IO.File]::ReadAllText((Join-Path $unz $n)) }

    $kodi = & $read "08_kodi_filtered.log"
    Assert-True ($kodi -match '\[script\.ytmusictaskbar\.pip\] PiP window opened') "Kodi log keeps the PiP add-on (script.ytmusictaskbar.pip)"
    Assert-True ($kodi -match '\[script\.obrazwobrazie\]') "Kodi log keeps the old add-on name"
    Assert-True ($kodi -match 'Elementum started') "Kodi log keeps Elementum"
    Assert-True ($kodi -match 'Could not open C:\\Users\\<USER>\\') "Kodi log keeps errors, without the account name"
    Assert-True ($kodi -notmatch 'Home\.xml|SetFullScreen') "Kodi log drops unrelated lines"

    $bridge = & $read "04_ytm_pear_bridge.log"
    Assert-True ($bridge -match 'api_key=<REDACTED>') "bridge log: TMDb key removed"
    Assert-True ($bridge -match 'Authorization: <REDACTED>') "bridge log: Authorization removed"
    Assert-True ($bridge -match 'queue synced: 42 items') "bridge log: ordinary lines kept"

    $all = (Get-ChildItem $unz -File | ForEach-Object { [IO.File]::ReadAllText($_.FullName) }) -join "`n"
    Assert-True ($all -notmatch [regex]::Escape("0123456789abcdef")) "no file contains the TMDb key"
    Assert-True ($all -notmatch [regex]::Escape("abcdef123456")) "no file contains the key from the URL"
    if ($env:USERNAME.Length -ge 4) {
      Assert-True ($all -notmatch ("(?<![A-Za-z0-9])" + [regex]::Escape($env:USERNAME) + "(?![A-Za-z0-9])")) "no file contains the Windows account name"
    }
    Assert-True ((& $read "01_environment.txt") -match 'YTMusicTaskbar: v9\.8\.7') "version comes from the Rainmeter folder"
    Assert-True ((& $read "02_bridge_status.json") -match 'bridge is not responding') "status says the bridge did not answer"
    Assert-True ((& $read "03_settings_sanitized.inc") -match 'TmdbApiKey=<REDACTED>') "settings copy has no TMDb key"
  }
} finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "Report-bug tests: $pass passed, $fail failed"
if ($fail -gt 0) { exit 1 }
