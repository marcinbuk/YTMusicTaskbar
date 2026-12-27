#Requires -Version 5.1
<#
Tests bridge\AdminGameHotkeys.ps1 without administrator rights: a copy of it works in a temporary folder that stands in for
Program Files, starts its commands without the question of Windows, and talks to a made-up schtasks.exe.

    powershell -ExecutionPolicy Bypass -File .\tests\admin_helper.tests.ps1
#>
$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot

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

$source = [IO.File]::ReadAllText("$repoRoot\bridge\AdminGameHotkeys.ps1")
$helper = [IO.File]::ReadAllBytes("$repoRoot\bridge\YTMHotkeys.exe")
$hash = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($helper)).Replace("-", "").ToLowerInvariant()

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("ytm-admin-test-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
$folder = "$tmp\O'Brien & Co; 100% `$HOME\Rainmeter" # a folder name must not end its place in the command line
$programFiles = "$tmp\Program Files & more"
$installed = "$programFiles\YTMusicTaskbar\YTMHotkeys.exe"
New-Item -ItemType Directory -Force -Path $folder, $programFiles | Out-Null
$running = $null
try {
  Write-Host "=== 1. What runs as administrator ==="
  Assert-True ($source.Contains("`$helperSha256 = `"$hash`"")) "the script knows the SHA-256 of bridge\YTMHotkeys.exe ($hash)"
  $ast = [Management.Automation.Language.Parser]::ParseInput($source, [ref]$null, [ref]$null)
  $fn = $ast.Find({ param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq "Get-AdminCommands" }, $true)
  . ([scriptblock]::Create($fn.Extent.Text.Replace('$PSScriptRoot', "'C:\Some where'")))
  $helperSha256 = $hash
  foreach ($commands in (Get-AdminCommands), (Get-AdminCommands -Remove)) {
    $errors = $null
    $parsed = [Management.Automation.Language.Parser]::ParseInput($commands, [ref]$null, [ref]$errors)
    $called = $parsed.FindAll({ param($n) $n -is [Management.Automation.Language.CommandAst] }, $true)
    $byName = @($called | Where-Object { $_.CommandElements[0].Extent.Text -ne "(`$sys + '\schtasks.exe')" } | ForEach-Object { $_.Extent.Text })
    $byName += @([regex]::Matches($commands, "ProcessStartInfo\]::new\((.*?),") | Where-Object { $_.Groups[1].Value -ne "`$sys + '\schtasks.exe'" } | ForEach-Object { $_.Value })
    Assert-Eq "$($errors.Count) $($called.Count -gt 0) $($byName -join ', ')" "0 True " "the only program is schtasks.exe with its full path, and no cmdlet is used"
    Assert-True (-not $commands.Contains('"') -and -not $commands.Contains("`n")) "no quote and no line end, which would cut the command line"
    Assert-True ($commands.Length -lt 2000) "short enough to read in the question of Windows ($($commands.Length) characters)"
  }

  Write-Host "=== 2. Turning the helper on and off ==="
  # Keeps the task in a file and writes down what it was called with
  Add-Type -OutputAssembly "$tmp\schtasks.exe" -OutputType ConsoleApplication -TypeDefinition @"
using System; using System.IO;
class Schtasks {
  static int Main(string[] a) {
    string dir = AppDomain.CurrentDomain.BaseDirectory, task = dir + "task.txt";
    if (a[0] != "/Query") File.AppendAllText(dir + "calls.txt", string.Join("|", a) + "\n");
    if (a[0] == "/Create") File.WriteAllText(task, a[4]);
    if (a[0] == "/Delete") File.Delete(task);
    if (a[0] == "/Query" && !File.Exists(task)) { Console.Error.WriteLine("ERROR: not found"); return 1; }
    if (a[0] == "/Query") Console.WriteLine("<?xml version=\"1.0\" encoding=\"UTF-16\"?>\n<Task xmlns=\"http://schemas.microsoft.com/windows/2004/02/mit/task\">\n <Actions Context=\"Author\">\n  <Exec>\n   <Command>"
      + File.ReadAllText(task).Replace("&", "&amp;") + "</Command>\n  </Exec>\n </Actions>\n</Task>");
    return 0;
  }
}
"@
  Add-Type -TypeDefinition @"
public class YtmFakeBox {
  public static string Answer, Asked;
  public static string Show(string text, string title, object buttons, object icon, object first, object options) { Asked = text; return Answer; }
}
"@
  $copy = $source
  $process = "YTMHotkeysTest$PID" # the real helper of this computer keeps running
  foreach ($swap in @(
      @('[Environment]::GetFolderPath("ProgramFiles")', "'$programFiles'"),
      @("[Environment]::GetFolderPath('ProgramFiles')", "'$programFiles'"),
      @("`$sys + '\schtasks.exe'", "'$tmp\schtasks.exe'"),
      @('"$sys\schtasks.exe"', "'$tmp\schtasks.exe'"),
      @("GetProcessesByName('YTMHotkeys')", "GetProcessesByName('$process')"),
      @('$info.Verb = "runas"', '$info.Verb = "open"'),
      @('[Windows.Forms.MessageBox]::Show(', '[YtmFakeBox]::Show(')
    )) {
    if (-not $copy.Contains($swap[0])) { throw "AdminGameHotkeys.ps1 does not contain $($swap[0])" }
    $copy = $copy.Replace($swap[0], $swap[1])
  }
  $script = "$folder\AdminGameHotkeys.ps1"
  [IO.File]::WriteAllText($script, $copy, (New-Object Text.UTF8Encoding($true)))
  [IO.File]::WriteAllBytes("$folder\YTMHotkeys.exe", $helper)
  function Get-Calls {
    $calls = if (Test-Path "$tmp\calls.txt") { [IO.File]::ReadAllText("$tmp\calls.txt").TrimEnd("`n") -replace "`n", " + " } else { "" }
    Remove-Item "$tmp\calls.txt" -ErrorAction SilentlyContinue
    return $calls
  }
  Assert-Eq (& $script) "off" "at first the helper is off"

  # A running helper of an older version
  Add-Type -OutputAssembly "$tmp\$process.exe" -OutputType ConsoleApplication -TypeDefinition "class Busy { static void Main() { System.Threading.Thread.Sleep(600000); } }"
  $running = Start-Process "$tmp\$process.exe" -WindowStyle Hidden -PassThru

  & $script -Enable | Out-Null
  Assert-Eq "$LASTEXITCODE $(& $script)" "0 on" "the helper is on"
  Assert-Eq (Get-Calls) "/Create|/TN|YTMusicHotkeysAdmin|/TR|`"$installed`"|/SC|ONLOGON|/RL|HIGHEST|/F + /Run|/TN|YTMusicHotkeysAdmin" "the task starts the copy in Program Files, with quotes around its path"
  Assert-Eq ([Convert]::ToBase64String([IO.File]::ReadAllBytes($installed)) -eq [Convert]::ToBase64String($helper)) $true "Program Files has the very file from this version"
  Assert-True $running.HasExited "the old helper was stopped"

  Write-Host "=== 3. Files that other programs have changed ==="
  $changed = [byte[]]$helper.Clone()
  $changed[2000] = $changed[2000] -bxor 1
  [IO.File]::WriteAllBytes("$folder\YTMHotkeys.exe", $changed)
  Remove-Item $installed
  $said = & $script -Enable | Out-String
  Assert-Eq "$LASTEXITCODE $(Test-Path $installed) $($said -match 'ERROR') $(Get-Calls)" "1 False True " "a changed YTMHotkeys.exe gets no administrator rights, and the script says that it failed"
  [IO.File]::WriteAllBytes($installed, $changed)
  Assert-Eq (& $script) "outdated" "a helper of another version is outdated"
  [IO.File]::WriteAllBytes($installed, $helper)
  Assert-Eq (& $script) "on" "the right one is not"
  [IO.File]::WriteAllText("$tmp\task.txt", "`"C:\Users\x\AppData\Roaming\Rainmeter\YTMHotkeys.exe`"")
  Assert-Eq (& $script) "unsafe" "a task that starts the copy in AppData is unsafe"

  Write-Host "=== 4. The question after an update ==="
  [IO.File]::WriteAllBytes("$folder\YTMHotkeys.exe", $helper)
  [YtmFakeBox]::Answer = "No"
  & $script -Offer | Out-Null
  Assert-Eq "$([YtmFakeBox]::Asked -match 'become administrator') $(Get-Calls) $(& $script)" "True  unsafe" "the question names the danger, and No changes nothing"
  [YtmFakeBox]::Answer = "Yes"
  & $script -Offer | Out-Null
  Assert-Eq "$LASTEXITCODE $(& $script)" "0 on" "Yes replaces the helper"
  [YtmFakeBox]::Asked = $null
  & $script -Offer | Out-Null
  Assert-Eq "$LASTEXITCODE $([YtmFakeBox]::Asked)" "0 " "no question when the helper is up to date"
  $null = Get-Calls

  Write-Host "=== 5. Removing it ==="
  [IO.File]::WriteAllText("$programFiles\YTMusicTaskbar\other.txt", "somebody else's")
  & $script -Disable | Out-Null
  Assert-Eq "$LASTEXITCODE $(& $script) $(Get-Calls) $(Test-Path $installed) $(Test-Path "$programFiles\YTMusicTaskbar\other.txt")" "0 off /Delete|/TN|YTMusicHotkeysAdmin|/F False True" "the task and the helper are gone, another file stays"
  Remove-Item "$programFiles\YTMusicTaskbar\other.txt"
  [IO.File]::WriteAllBytes($installed, $helper) # left behind without its task
  & $script -Disable | Out-Null
  Assert-Eq "$LASTEXITCODE $(Test-Path "$programFiles\YTMusicTaskbar")" "0 False" "a file without its task is removed too, with the empty folder"
  $null = Get-Calls
  & $script -Disable | Out-Null
  Assert-Eq "$LASTEXITCODE $(Get-Calls)" "0 " "nothing there: Windows is not asked for permission"
} finally {
  if ($running -and -not $running.HasExited) { $running.Kill() }
  Start-Sleep -Milliseconds 200
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "Administrator helper tests: $pass passed, $fail failed"
if ($fail -gt 0) { exit 1 }
