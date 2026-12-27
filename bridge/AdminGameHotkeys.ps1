#Requires -Version 5.1
<#
.SYNOPSIS
    Page Up and Page Down in games that run as administrator. Without a parameter it only says whether the helper for
    that is "on", "off", "outdated", or "unsafe" (up to v2.5.0 it was started from AppData, where any program can replace it).
.DESCRIPTION
    Windows starts the helper at every sign-in with administrator rights. So that no other program can make use of them:
    - the helper lies in Program Files, where only administrators can write, and only the very file that came with this
      version gets there: its SHA-256 is below (tests\admin_helper.tests.ps1 compares it with bridge\YTMHotkeys.exe);
    - only Windows' own PowerShell gets the rights, and its few commands are a part of the question that Windows asks
      ("Show more details"). No file from this folder, which every program of the user can change, runs with them.
    Exit code 0: done, 1: not done.
.PARAMETER Offer
    Do nothing unless the helper comes from an older version. Then ask whether to replace it.
#>
param([switch]$Enable, [switch]$Disable, [switch]$Offer)
$ErrorActionPreference = "Continue" # with "Stop" from the caller, a message of schtasks.exe would end this script

$helperSha256 = "4776daa697b7c43080e58218b6b2bf151bf56eb8e4ec4f7642f4adde410b271c"
$sys = [Environment]::SystemDirectory
$installedExe = Join-Path ([Environment]::GetFolderPath("ProgramFiles")) "YTMusicTaskbar\YTMHotkeys.exe"

function Get-Sha256([string]$Path) {
    [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([IO.File]::ReadAllBytes($Path))).Replace("-", "")
}

function Get-HelperStatus {
    $task = & "$sys\schtasks.exe" /Query /TN YTMusicHotkeysAdmin /XML 2>$null
    if ($LASTEXITCODE -ne 0) { return "off" }
    $started = try { ([xml]($task -join "`n").Trim()).Task.Actions.Exec.Command } catch { "" }
    if ("$started".Trim('"') -ne $installedExe) { return "unsafe" }
    if (-not (Test-Path $installedExe) -or (Get-Sha256 $installedExe) -ne $helperSha256) { return "outdated" }
    return "on"
}

# The commands that run as administrator. They use no cmdlets, because PowerShell would look for those in the user's
# modules too, and no double quotes, because they travel in a command line. Windows PowerShell itself would cut the path
# of the new task at the space in "Program Files", so .NET starts schtasks.exe there.
function Get-AdminCommands([switch]$Remove) {
    $start = @'
$ErrorActionPreference = 'Stop'
$sys = [Environment]::SystemDirectory
$env:PSModulePath = $sys + '\WindowsPowerShell\v1.0\Modules'
$dir = [Environment]::GetFolderPath('ProgramFiles') + '\YTMusicTaskbar'
$exe = $dir + '\YTMHotkeys.exe'
'@
    $stop = @'
foreach ($p in [Diagnostics.Process]::GetProcessesByName('YTMHotkeys')) { $p.Kill(); [void]$p.WaitForExit(5000) }
'@
    $install = @'
$bytes = [IO.File]::ReadAllBytes('SOURCE')
if ([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($bytes)).Replace('-', '') -ne 'SHA256') { exit 3 }
STOP
[void][IO.Directory]::CreateDirectory($dir)
[IO.File]::WriteAllBytes($exe, $bytes)
$q = [string][char]34
$task = [Diagnostics.ProcessStartInfo]::new($sys + '\schtasks.exe', '/Create /TN YTMusicHotkeysAdmin /TR ' + $q + '\' + $q + $exe + '\' + $q + $q + ' /SC ONLOGON /RL HIGHEST /F')
$task.UseShellExecute = $false
[Diagnostics.Process]::Start($task).WaitForExit()
& ($sys + '\schtasks.exe') /Run /TN YTMusicHotkeysAdmin
'@
    $uninstall = @'
& ($sys + '\schtasks.exe') /Delete /TN YTMusicHotkeysAdmin /F
STOP
[IO.File]::Delete($exe)
if ([IO.Directory]::GetFileSystemEntries($dir).Length -eq 0) { [IO.Directory]::Delete($dir) }
'@
    $source = (Join-Path $PSScriptRoot "YTMHotkeys.exe").Replace("'", "''")
    $lines = if ($Remove) { $uninstall } else { $install.Replace("SOURCE", $source).Replace("SHA256'", "$helperSha256'") }
    return ("$start`n$($lines.Replace('STOP', $stop))" -replace "\r?\n", "; ")
}

function Invoke-AsAdmin([string]$Commands) {
    $info = New-Object Diagnostics.ProcessStartInfo "$sys\WindowsPowerShell\v1.0\powershell.exe", "-NoProfile -NonInteractive -WindowStyle Hidden -Command `"$Commands`""
    $info.Verb = "runas"
    $info.UseShellExecute = $true
    $info.WindowStyle = "Hidden"
    try { [Diagnostics.Process]::Start($info).WaitForExit() } catch { Write-Output "Windows did not get the permission: $($_.Exception.InnerException.Message)" }
}

if ($Offer) {
    $status = Get-HelperStatus
    if ($status -notin "outdated", "unsafe") { exit 0 }
    $question = "Page Up and Page Down in games that run as administrator need a new version of their helper. The one on this PC no longer works there."
    if ($status -eq "unsafe") { $question += " Another program could also misuse it to become administrator." }
    $question += "`n`nReplace it now? Windows will ask for permission."
    Add-Type -AssemblyName System.Windows.Forms
    $onTop = [Enum]::ToObject([Windows.Forms.MessageBoxOptions], 0x40000)
    if ([Windows.Forms.MessageBox]::Show($question, "YTMusicTaskbar", "YesNo", "Question", "Button1", $onTop) -ne "Yes") { exit 0 }
    $Enable = $true
}

if ($Enable) {
    Invoke-AsAdmin (Get-AdminCommands)
    if ((Get-HelperStatus) -eq "on") {
        Write-Output "DONE! Page Up and Page Down now work in games that run as administrator, including games with anti-cheat."
        exit 0
    }
    Write-Output "ERROR: the helper is not installed. Its task in Task Scheduler would be YTMusicHotkeysAdmin, its file $installedExe."
    exit 1
}
if ($Disable) {
    if ((Get-HelperStatus) -ne "off" -or (Test-Path $installedExe)) { Invoke-AsAdmin (Get-AdminCommands -Remove) }
    if ((Get-HelperStatus) -eq "off") {
        Write-Output "The helper for games that run as administrator is off."
        exit 0
    }
    Write-Output "ERROR: the helper is still there. To remove it, open Task Scheduler and delete the task YTMusicHotkeysAdmin."
    exit 1
}
Get-HelperStatus
