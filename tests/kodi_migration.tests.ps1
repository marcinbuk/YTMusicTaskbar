#Requires -Version 5.1
<#
.SYNOPSIS
    Tests Kodi PiP add-on migration and upgrade scenarios (script.obrazwobrazie -> script.ytmusictaskbar.pip).
.DESCRIPTION
    Exercises both layers of migration in isolated temporary folders (never touches %APPDATA%\Kodi or
    running Kodi):
      1. Installer-side migration in installer\install_kodi_stack.ps1:
         - Migrates settings.xml, saved PiP window position (okienko.json), crash-recovery data
           (naprawa.json) and nested files from legacy script.obrazwobrazie to script.ytmusictaskbar.pip.
         - Removes the old add-on folder and migrates Addons33.db (both single-row rename and
           deduplication when both add-on IDs already exist in the database).
         - Preserves newer user settings and PiP window position on re-run / upgrade (idempotency).
         - Handles upgrades while Kodi is running without deleting locked files or touching Addons33.db.
         - Handles fresh installs cleanly and enables JSON-RPC TCP locally without exposing LAN access.
         - Closes the LAN access that v2.3.0 had opened, checks the add-ons of other authors before unpacking them,
           and puts Kodi's settings back when the widget is uninstalled.
      2. Runtime add-on migration in kodi\script.ytmusictaskbar.pip\resources\lib\{common,keymap,pip_service}.py:
         - Migrates legacy profile files on first import without clobbering existing new files.
         - Sends Addons.SetAddonEnabled(enabled=False) for script.obrazwobrazie via JSON-RPC.
         - Replaces legacy keymaps\obrazwobrazie.xml with keymaps\ytmusictaskbar_pip.xml.
         - Loads migrated Settings + okienko.json in PipController and restores the exact saved PiP
           window coordinates on startup without wiping okienko.json during apply_settings(first=True).

    powershell -ExecutionPolicy Bypass -File .\tests\kodi_migration.tests.ps1
#>
param(
    [string]$NodeExe = "",
    [string]$PythonExe = ""
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$installer = Join-Path $repoRoot "installer\install_kodi_stack.ps1"
$kodiPayload = Join-Path $repoRoot "kodi"
$addonSrc = Join-Path $kodiPayload "script.ytmusictaskbar.pip"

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

function Resolve-Tool {
    param([string]$Explicit, [string[]]$Names, [string[]]$FallbackPaths)
    if ($Explicit -and (Test-Path -LiteralPath $Explicit)) { return $Explicit }
    foreach ($n in $Names) {
        try {
            $cmd = Get-Command $n -ErrorAction SilentlyContinue
            if ($cmd -and $cmd.Source -and (Test-Path -LiteralPath $cmd.Source)) { return $cmd.Source }
        } catch {}
    }
    foreach ($p in $FallbackPaths) {
        if ($p -and (Test-Path -LiteralPath $p)) { return $p }
    }
    return $null
}

$nodeCandidates = @(
    "$env:ProgramFiles\nodejs\node.exe",
    "$env:LOCALAPPDATA\Programs\nodejs\node.exe"
)
if (Test-Path "$env:USERPROFILE\.tools\node") {
    $nodeCandidates += @(Get-ChildItem "$env:USERPROFILE\.tools\node" -Directory -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.FullName "node.exe" })
}
$NodeExe = Resolve-Tool -Explicit $NodeExe -Names @("node.exe", "node") -FallbackPaths $nodeCandidates
if (-not $NodeExe) { throw "Node.js not found (needed for node:sqlite Addons33.db tests)" }

$pythonCandidates = @(
    "$env:LOCALAPPDATA\Programs\Python\Python313\python.exe",
    "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe",
    "$env:LOCALAPPDATA\Programs\Python\Python311\python.exe",
    "$env:ProgramFiles\Python312\python.exe"
)
$PythonExe = Resolve-Tool -Explicit $PythonExe -Names @("python.exe", "python3.exe", "python") -FallbackPaths $pythonCandidates
if (-not $PythonExe) { throw "Python 3 not found (needed for Kodi add-on runtime migration tests)" }

# Parse check first
$errors = $null
[void][System.Management.Automation.Language.Parser]::ParseFile($installer, [ref]$null, [ref]$errors)
Assert-Eq $errors.Count 0 "install_kodi_stack.ps1 parses cleanly"

# Helpers for SQLite Addons33.db via Node's built-in node:sqlite
$sqliteInitJs = @'
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[1]);
db.exec('CREATE TABLE IF NOT EXISTS installed (id INTEGER PRIMARY KEY AUTOINCREMENT, addonID TEXT UNIQUE, enabled INTEGER DEFAULT 0)');
db.exec('DELETE FROM installed');
const ins = db.prepare('INSERT OR REPLACE INTO installed (addonID, enabled) VALUES (?, ?)');
for (const entry of (process.argv[2] || '').split(',').filter(Boolean)) {
  const [id, enabled] = entry.split(':');
  ins.run(id, Number(enabled));
}
db.close();
'@

$sqliteDumpJs = @'
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[1]);
const rows = db.prepare('SELECT addonID, enabled FROM installed ORDER BY addonID').all();
db.close();
process.stdout.write(JSON.stringify(rows));
'@

function New-AddonsDb([string]$DbPath, [string[]]$Entries) {
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $DbPath) | Out-Null
    & $NodeExe --no-warnings --input-type=module -e $sqliteInitJs $DbPath ($Entries -join ",")
    if ($LASTEXITCODE -ne 0) { throw "Failed to create test Addons33.db" }
}

function Get-AddonsDbRows([string]$DbPath) {
    $raw = & $NodeExe --no-warnings --input-type=module -e $sqliteDumpJs $DbPath | Out-String
    if ($LASTEXITCODE -ne 0) { throw "Failed to read test Addons33.db" }
    $parsed = $raw | ConvertFrom-Json
    return ,@($parsed)
}

# Deterministic Kodi running/stopped state regardless of the developer's live desktop
$mockState = @{ kodiRunning = $false }
function Get-Process {
    [CmdletBinding()]
    param(
        [Parameter(Position = 0)][string[]]$Name
    )
    if ($Name -and ($Name -contains "kodi")) {
        if ($mockState.kodiRunning) {
            return [PSCustomObject]@{ ProcessName = "kodi"; Id = 99999 }
        }
        return $null
    }
    return Microsoft.PowerShell.Management\Get-Process @PSBoundParameters
}

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("ytm-kodi-mig-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null

$legacySettingsXml = @'
<settings version="2">
    <setting id="pip_corner">3</setting>
    <setting id="pip_size">2</setting>
    <setting id="pip_margin">48</setting>
    <setting id="pip_remember">true</setting>
    <setting id="pip_rounded">false</setting>
    <setting id="pip_hotkey">1</setting>
    <setting id="pip_hotkey_global">false</setting>
    <setting id="pip_auto">true</setting>
</settings>
'@

$legacyOkienkoJson = '{"corner":"tr","dx":0.0625,"dy":0.08333333333333333,"wfrac":0.28}'
$legacyNaprawaJson = '{"windowed":{"rect":[100,100,1380,820]},"was_fullscreen":false,"was_maximized":false,"mouse":true}'

try {
    # =========================================================================
    Write-Host "=== 1. Installer migration: legacy script.obrazwobrazie -> script.ytmusictaskbar.pip ==="
    # =========================================================================
    $k1 = Join-Path $tmp "case1_legacy_upgrade"
    $legacyAddon1 = Join-Path $k1 "addons\script.obrazwobrazie"
    $legacyData1  = Join-Path $k1 "userdata\addon_data\script.obrazwobrazie"
    $newAddon1    = Join-Path $k1 "addons\script.ytmusictaskbar.pip"
    $newData1     = Join-Path $k1 "userdata\addon_data\script.ytmusictaskbar.pip"
    $db1          = Join-Path $k1 "userdata\Database\Addons33.db"
    $gui1         = Join-Path $k1 "userdata\guisettings.xml"

    New-Item -ItemType Directory -Force -Path $legacyAddon1, (Join-Path $legacyData1 "extra") | Out-Null
    [IO.File]::WriteAllText((Join-Path $legacyAddon1 "addon.xml"), '<addon id="script.obrazwobrazie" version="3.9.0"/>')
    [IO.File]::WriteAllText((Join-Path $legacyData1 "settings.xml"), $legacySettingsXml)
    [IO.File]::WriteAllText((Join-Path $legacyData1 "okienko.json"), $legacyOkienkoJson)
    [IO.File]::WriteAllText((Join-Path $legacyData1 "naprawa.json"), $legacyNaprawaJson)
    [IO.File]::WriteAllText((Join-Path $legacyData1 "extra\note.txt"), "kept")
    [IO.File]::WriteAllText($gui1, "<settings version=`"2`">`r`n    <setting id=`"services.esenabled`">false</setting>`r`n    <setting id=`"services.esallinterfaces`">false</setting>`r`n    <setting id=`"lookandfeel.skin`">skin.estuary</setting>`r`n</settings>`r`n")
    New-AddonsDb -DbPath $db1 -Entries @("script.obrazwobrazie:1", "plugin.video.elementum:1")

    $mockState.kodiRunning = $false
    & $installer -InstallPiP -KodiPayloadDir $kodiPayload -KodiAppData $k1 -NodeExe $NodeExe | Out-Null
    Assert-Eq $LASTEXITCODE 0 "installer exits 0 on legacy migration"
    Assert-True (Test-Path (Join-Path $newAddon1 "addon.xml")) "new add-on installed in addons\\script.ytmusictaskbar.pip"
    Assert-True (-not (Test-Path $legacyAddon1)) "old add-on folder addons\\script.obrazwobrazie removed"
    Assert-Eq ([IO.File]::ReadAllText((Join-Path $newData1 "settings.xml"))) $legacySettingsXml "settings.xml migrated verbatim"
    Assert-Eq ([IO.File]::ReadAllText((Join-Path $newData1 "okienko.json"))) $legacyOkienkoJson "okienko.json (saved PiP window position) migrated verbatim"
    Assert-Eq ([IO.File]::ReadAllText((Join-Path $newData1 "naprawa.json"))) $legacyNaprawaJson "naprawa.json (crash recovery state) migrated verbatim"
    Assert-Eq ([IO.File]::ReadAllText((Join-Path $newData1 "extra\note.txt"))) "kept" "nested addon_data files migrated"

    $rows1 = Get-AddonsDbRows $db1
    Assert-Eq $rows1.Count 2 "Addons33.db keeps exact row count after rename"
    Assert-True (-not ($rows1 | Where-Object { $_.addonID -eq "script.obrazwobrazie" })) "Addons33.db has no legacy script.obrazwobrazie row"
    $newRow1 = $rows1 | Where-Object { $_.addonID -eq "script.ytmusictaskbar.pip" } | Select-Object -First 1
    Assert-True ($null -ne $newRow1) "Addons33.db migrated row to script.ytmusictaskbar.pip"
    Assert-Eq ([int]$newRow1.enabled) 1 "Addons33.db enables script.ytmusictaskbar.pip"
    $elemRow1 = $rows1 | Where-Object { $_.addonID -eq "plugin.video.elementum" } | Select-Object -First 1
    Assert-Eq ([int]$elemRow1.enabled) 1 "Addons33.db leaves unrelated add-ons untouched"

    $guiText1 = [IO.File]::ReadAllText($gui1)
    Assert-True ($guiText1 -match '<setting id="services\.esenabled">true</setting>') "guisettings.xml enables local JSON-RPC TCP"
    Assert-True ($guiText1 -notmatch 'unknownsources') "unknown sources stay off, because our own add-on does not need them"
    Assert-True ($guiText1 -match '<setting id="services\.esallinterfaces">false</setting>') "guisettings.xml does NOT expose JSON-RPC to LAN"
    Assert-True ($guiText1 -match '<setting id="lookandfeel\.skin">skin\.estuary</setting>') "guisettings.xml preserves unrelated Kodi settings"

    # =========================================================================
    Write-Host "=== 2. Idempotency & upgrade over existing new add-on (no settings/position clobber) ==="
    # =========================================================================
    $newerSettingsXml = $legacySettingsXml -replace '<setting id="pip_margin">48</setting>', '<setting id="pip_margin">12</setting>'
    $newerOkienkoJson = '{"corner":"bl","dx":0.02,"dy":0.04,"wfrac":0.22}'
    [IO.File]::WriteAllText((Join-Path $newData1 "settings.xml"), $newerSettingsXml)
    [IO.File]::WriteAllText((Join-Path $newData1 "okienko.json"), $newerOkienkoJson)
    # Simulate stale legacy DB row still lingering alongside the new row
    New-AddonsDb -DbPath $db1 -Entries @("script.obrazwobrazie:1", "script.ytmusictaskbar.pip:0")

    & $installer -InstallPiP -KodiPayloadDir $kodiPayload -KodiAppData $k1 -NodeExe $NodeExe | Out-Null
    Assert-Eq $LASTEXITCODE 0 "installer exits 0 on re-run upgrade"
    Assert-Eq ([IO.File]::ReadAllText((Join-Path $newData1 "settings.xml"))) $newerSettingsXml "upgrade preserves newer settings.xml instead of overwriting from legacy"
    Assert-Eq ([IO.File]::ReadAllText((Join-Path $newData1 "okienko.json"))) $newerOkienkoJson "upgrade preserves newer okienko.json window position"

    $rows2 = Get-AddonsDbRows $db1
    Assert-Eq $rows2.Count 1 "Addons33.db deduplicates when both legacy and new rows exist"
    Assert-Eq $rows2[0].addonID "script.ytmusictaskbar.pip" "Addons33.db keeps script.ytmusictaskbar.pip"
    Assert-Eq ([int]$rows2[0].enabled) 1 "Addons33.db re-enables script.ytmusictaskbar.pip"

    # Standard in-place upgrade once legacy folder is completely gone
    Remove-Item -Recurse -Force $legacyData1
    & $installer -InstallPiP -KodiPayloadDir $kodiPayload -KodiAppData $k1 -NodeExe $NodeExe | Out-Null
    Assert-Eq $LASTEXITCODE 0 "in-place upgrade without legacy folder exits 0"
    Assert-Eq ([IO.File]::ReadAllText((Join-Path $newData1 "settings.xml"))) $newerSettingsXml "in-place upgrade keeps settings.xml intact"
    Assert-Eq ([IO.File]::ReadAllText((Join-Path $newData1 "okienko.json"))) $newerOkienkoJson "in-place upgrade keeps okienko.json window position intact"

    # =========================================================================
    Write-Host "=== 3. Upgrade while Kodi is running (safe defer to runtime migration) ==="
    # =========================================================================
    $k3 = Join-Path $tmp "case3_kodi_running"
    $legacyAddon3 = Join-Path $k3 "addons\script.obrazwobrazie"
    $legacyData3  = Join-Path $k3 "userdata\addon_data\script.obrazwobrazie"
    $newAddon3    = Join-Path $k3 "addons\script.ytmusictaskbar.pip"
    $db3          = Join-Path $k3 "userdata\Database\Addons33.db"

    New-Item -ItemType Directory -Force -Path $legacyAddon3, $legacyData3 | Out-Null
    [IO.File]::WriteAllText((Join-Path $legacyAddon3 "addon.xml"), '<addon id="script.obrazwobrazie" version="3.9.0"/>')
    [IO.File]::WriteAllText((Join-Path $legacyData3 "settings.xml"), $legacySettingsXml)
    New-AddonsDb -DbPath $db3 -Entries @("script.obrazwobrazie:1")

    $mockState.kodiRunning = $true
    & $installer -InstallPiP -KodiPayloadDir $kodiPayload -KodiAppData $k3 -NodeExe $NodeExe | Out-Null
    $mockState.kodiRunning = $false
    Assert-True (Test-Path (Join-Path $newAddon3 "addon.xml")) "new add-on copied even while Kodi runs"
    Assert-True (Test-Path $legacyAddon3) "old add-on folder is NOT deleted while Kodi is running"
    $rows3 = Get-AddonsDbRows $db3
    Assert-Eq $rows3[0].addonID "script.obrazwobrazie" "Addons33.db is NOT modified while Kodi holds the DB lock"

    # =========================================================================
    Write-Host "=== 4. Fresh install (no legacy add-on present) ==="
    # =========================================================================
    $k4 = Join-Path $tmp "case4_fresh"
    & $installer -InstallPiP -KodiPayloadDir $kodiPayload -KodiAppData $k4 -NodeExe $NodeExe | Out-Null
    Assert-Eq $LASTEXITCODE 0 "fresh install exits 0"
    Assert-True (Test-Path (Join-Path $k4 "addons\script.ytmusictaskbar.pip\addon.xml")) "fresh install deploys script.ytmusictaskbar.pip"
    Assert-True (Test-Path (Join-Path $k4 "userdata\guisettings.xml")) "fresh install creates guisettings.xml"

    # =========================================================================
    Write-Host "=== Silent update of the widget: nobody has chosen anything ==="
    # =========================================================================
    $guiOff = "<settings version=`"2`">`r`n    <setting id=`"services.esenabled`">false</setting>`r`n    <setting id=`"addons.unknownsources`">false</setting>`r`n</settings>`r`n"
    $gui4 = Join-Path $k4 "userdata\guisettings.xml"
    $db4 = Join-Path $k4 "userdata\Database\Addons33.db"
    [IO.File]::WriteAllText($gui4, $guiOff)
    [IO.File]::WriteAllText((Join-Path $k4 "addons\script.ytmusictaskbar.pip\addon.xml"), "old")
    New-AddonsDb -DbPath $db4 -Entries @("script.ytmusictaskbar.pip:0", "plugin.video.elementum:0")
    $silent = @{ Update = $true; InstallPiP = $true; InstallElementum = $true; KodiPayloadDir = $kodiPayload; NodeExe = $NodeExe }
    & $installer @silent -KodiAppData $k4 | Out-Null
    Assert-Eq $LASTEXITCODE 0 "silent update exits 0"
    Assert-True ([IO.File]::ReadAllText((Join-Path $k4 "addons\script.ytmusictaskbar.pip\addon.xml")) -match 'id="script\.ytmusictaskbar\.pip"') "silent update refreshes the PiP add-on"
    Assert-Eq ([IO.File]::ReadAllText($gui4)) $guiOff "silent update leaves guisettings.xml alone"
    Assert-Eq (@(Get-AddonsDbRows $db4 | ForEach-Object { $_ } | Where-Object { [int]$_.enabled -ne 0 }).Count) 0 "silent update does not enable add-ons that were disabled"
    Assert-Eq (@(Get-ChildItem (Join-Path $k4 "addons")).Count) 1 "silent update installs no other add-ons"

    Remove-Item -Recurse -Force (Join-Path $k4 "addons\script.ytmusictaskbar.pip")
    & $installer @silent -KodiAppData $k4 | Out-Null
    Assert-Eq (@(Get-ChildItem (Join-Path $k4 "addons")).Count) 0 "silent update leaves out a PiP add-on that was removed"
    & $installer @silent -KodiAppData (Join-Path $tmp "case5_no_kodi") | Out-Null
    Assert-True (-not (Test-Path (Join-Path $tmp "case5_no_kodi"))) "silent update creates no Kodi folder"

    $k6 = Join-Path $tmp "case6_silent_migration"
    New-Item -ItemType Directory -Force -Path (Join-Path $k6 "addons\script.obrazwobrazie") | Out-Null
    [IO.File]::WriteAllText((Join-Path $k6 "addons\script.obrazwobrazie\addon.xml"), '<addon id="script.obrazwobrazie" version="3.9.0"/>')
    New-AddonsDb -DbPath (Join-Path $k6 "userdata\Database\Addons33.db") -Entries @("script.obrazwobrazie:1")
    & $installer @silent -KodiAppData $k6 | Out-Null
    $rows6 = Get-AddonsDbRows (Join-Path $k6 "userdata\Database\Addons33.db")
    Assert-Eq "$($rows6.Count) $($rows6[0].addonID) $($rows6[0].enabled) $(Test-Path (Join-Path $k6 'addons\script.obrazwobrazie'))" "1 script.ytmusictaskbar.pip 1 False" "silent update still moves the old add-on to its new name"

    # A Kodi folder with our add-on, Elementum, the settings of now, and the backup that was made before we changed them
    function New-KodiFolder([string]$Name, [string]$Now, [string]$Before) {
        $root = Join-Path $tmp $Name
        $own = "script.ytmusictaskbar.pip"
        foreach ($file in "addons\$own\addon.xml", "addons\plugin.video.elementum\addon.xml", "userdata\addon_data\$own\settings.xml", "userdata\keymaps\ytmusictaskbar_pip.xml", "userdata\keymaps\mine.xml") {
            New-Item -ItemType Directory -Force -Path (Split-Path -Parent "$root\$file") | Out-Null
            [IO.File]::WriteAllText("$root\$file", "x")
        }
        foreach ($set in @("guisettings.xml", $Now), @("guisettings.xml.ytm.bak", $Before)) {
            if (-not $set[1]) { continue }
            $lines = $set[1] -split " " | ForEach-Object { "    <setting id=`"$(($_ -split '=')[0])`">$(($_ -split '=')[1])</setting>" }
            [IO.File]::WriteAllText("$root\userdata\$($set[0])", "<settings version=`"2`">`r`n$($lines -join "`r`n")`r`n</settings>`r`n")
        }
        return $root
    }
    function Get-Settings([string]$Root, [string]$File = "guisettings.xml") {
        $xml = [xml][IO.File]::ReadAllText("$Root\userdata\$File")
        return @($xml.settings.setting | ForEach-Object { "$($_.id)=$($_.InnerText)" }) -join " "
    }
    # Answers like a running Kodi, which also sends news about other things, and writes down what it was asked
    Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Net; using System.Net.Sockets; using System.Text; using System.Threading;
public class FakeKodi {
    readonly TcpListener listener = new TcpListener(IPAddress.Loopback, 0);
    public readonly List<string> Asked = new List<string>();
    public int Port;
    public FakeKodi() {
        listener.Start();
        Port = ((IPEndPoint)listener.LocalEndpoint).Port;
        new Thread(Run) { IsBackground = true }.Start();
    }
    void Run() {
        try {
            while (true) using (TcpClient client = listener.AcceptTcpClient()) {
                byte[] buffer = new byte[4096];
                string text = Encoding.UTF8.GetString(buffer, 0, client.GetStream().Read(buffer, 0, buffer.Length));
                lock (Asked) Asked.Add(text);
                foreach (string part in new[] { "{\"jsonrpc\":\"2.0\",\"method\":\"System.OnWake\"}", "{\"id\":1,\"jsonrpc\":\"2.0\",\"result\":" + (text.Contains("SetAddonEnabled") ? "\"OK\"" : "true") + "}" }) {
                    byte[] answer = Encoding.UTF8.GetBytes(part);
                    client.GetStream().Write(answer, 0, answer.Length);
                    Thread.Sleep(50);
                }
            }
        } catch { } // Stop was called
    }
    public void Stop() { listener.Stop(); }
}
'@
    function Get-Asked($Kodi) {
        $asked = $Kodi.Asked | ForEach-Object { $r = $_ | ConvertFrom-Json; "$($r.method):$($r.params.setting)$($r.params.addonid)=$($r.params.value)$($r.params.enabled)" }
        $Kodi.Asked.Clear()
        return $asked -join " "
    }

    # =========================================================================
    Write-Host "=== v2.3.0 had opened Kodi's remote control to the whole network ==="
    # =========================================================================
    $before = "services.esenabled=true services.esallinterfaces=false addons.unknownsources=false"
    $opened = "services.esenabled=true services.esallinterfaces=true addons.unknownsources=true"
    $closed = "services.esenabled=true services.esallinterfaces=false addons.unknownsources=true"
    $k7 = New-KodiFolder "case7_open_to_network" $opened $before
    & $installer @silent -KodiAppData $k7 | Out-Null
    Assert-Eq (Get-Settings $k7) $closed "the update closes it, and changes nothing else"
    [IO.File]::WriteAllText("$k7\userdata\guisettings.xml", [IO.File]::ReadAllText("$k7\userdata\guisettings.xml").Replace('esallinterfaces">false', 'esallinterfaces">true'))
    & $installer @silent -KodiAppData $k7 | Out-Null
    Assert-Eq (Get-Settings $k7) $opened "when the user opens it again, the next update leaves it open"
    $k7own = New-KodiFolder "case7_own_choice" $opened "services.esenabled=true services.esallinterfaces=true addons.unknownsources=false"
    & $installer @silent -KodiAppData $k7own | Out-Null
    Assert-Eq (Get-Settings $k7own) $opened "it stays open for those who had opened it themselves before"

    $mockState.kodiRunning = $true
    $k7run = New-KodiFolder "case7_running" $opened $before
    & $installer @silent -KodiAppData $k7run -KodiPort 1 | Out-Null
    Assert-Eq (Get-Settings $k7run "guisettings.xml.ytm.bak") $before "a running Kodi that does not answer: the next update tries again"
    $fake = New-Object FakeKodi
    & $installer @silent -KodiAppData $k7run -KodiPort $fake.Port | Out-Null
    Assert-Eq (Get-Asked $fake) "Settings.SetSettingValue:services.esallinterfaces=False" "a running Kodi is asked to close it"
    & $installer @silent -KodiAppData $k7run -KodiPort $fake.Port | Out-Null
    Assert-Eq "$(Get-Asked $fake)|$(Get-Settings $k7run)" "|$opened" "only once, and its file is left to Kodi"
    $mockState.kodiRunning = $false

    # =========================================================================
    Write-Host "=== Add-ons of other authors ==="
    # =========================================================================
    $table = [regex]::Matches([IO.File]::ReadAllText($installer), '(?s)Id\s+= "([^"]+)"\s+Url\s+= "([^"]+)"\s+Sha256 = "([^"]+)"')
    Assert-Eq $table.Count 4 "the installer lists four of them"
    $loose = @($table | Where-Object { $_.Groups[2].Value -notmatch '^https://(github\.com|mirrors\.kodi\.tv)/\S+/\S*-\d+\.\d+\.\d+(\.windows_x64)?\.zip$' -or $_.Groups[3].Value -notmatch '^[0-9a-f]{64}$' })
    Assert-Eq $loose.Count 0 "each with the address of one version and its SHA-256"

    # The installer with the checksums of made-up archives, which this function "downloads"
    $archives = @{}
    $asked = New-Object System.Collections.Generic.List[string]
    function Invoke-WebRequest {
        [CmdletBinding()] param($Uri, $OutFile, $UserAgent, [switch]$UseBasicParsing, $TimeoutSec)
        $asked.Add($Uri)
        [IO.File]::WriteAllBytes($OutFile, $archives[$Uri])
    }
    Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
    $testInstaller = [IO.File]::ReadAllText($installer)
    foreach ($one in $table) {
        $id = $one.Groups[1].Value
        $inside = if ($id -eq "script.elementum.burst") { "script.other" } else { $id } # one archive holds another add-on
        New-Item -ItemType Directory -Force -Path "$tmp\zip\$id\$id\lib" | Out-Null
        [IO.File]::WriteAllText("$tmp\zip\$id\$id\addon.xml", "<?xml version=`"1.0`" encoding=`"UTF-8`"?>`n<addon id=`"$inside`" version=`"1.0`"/>")
        [IO.File]::WriteAllText("$tmp\zip\$id\$id\lib\main.py", "pass")
        [IO.Compression.ZipFile]::CreateFromDirectory("$tmp\zip\$id", "$tmp\zip\$id.zip")
        $zip = [IO.File]::ReadAllBytes("$tmp\zip\$id.zip")
        $testInstaller = $testInstaller.Replace($one.Groups[3].Value, [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($zip)).Replace("-", "").ToLowerInvariant())
        if ($id -eq "plugin.video.themoviedb.helper") { $zip += [byte]0 } # one was changed on the server
        $archives[$one.Groups[2].Value] = $zip
    }
    $testScript = Join-Path $tmp "install_kodi_stack.ps1"
    [IO.File]::WriteAllText($testScript, $testInstaller, (New-Object Text.UTF8Encoding($true)))
    $k8 = Join-Path $tmp "case8_elementum"
    New-AddonsDb -DbPath "$k8\userdata\Database\Addons33.db" -Entries @($table | ForEach-Object { "$($_.Groups[1].Value):0" })
    $said = & $testScript -InstallPiP -InstallElementum -KodiPayloadDir $kodiPayload -KodiAppData $k8 -NodeExe $NodeExe | Out-String
    Assert-Eq (@(Get-ChildItem "$k8\addons" | ForEach-Object { $_.Name }) -join " ") "plugin.video.elementum repository.elementumorg script.ytmusictaskbar.pip" "only archives with the right checksum and the right add-on inside get into Kodi"
    Assert-Eq "$(Test-Path "$k8\addons\plugin.video.elementum\lib\main.py") $($said -match 'themoviedb\.helper: this is not the file that was checked') $($said -match 'burst: the archive holds another add-on')" "True True True" "and the log says why the others did not"
    Assert-Eq (@(Get-AddonsDbRows "$k8\userdata\Database\Addons33.db" | ForEach-Object { $_ } | Where-Object { [int]$_.enabled } | ForEach-Object { $_.addonID }) -join " ") "plugin.video.elementum repository.elementumorg" "only those that were installed are enabled"
    Assert-True ((Get-Settings $k8) -match "addons\.unknownsources=true") "Kodi may update them: unknown sources are on"
    Assert-Eq "$(@(Get-ChildItem $env:TEMP -Filter "ytm_kodi_*_ext_*").Count) $(@(Get-ChildItem $env:TEMP -Filter "ytm_kodi_*.zip").Count)" "0 0" "the downloads are cleaned up"
    $asked.Clear()
    [IO.File]::WriteAllText("$k8\addons\plugin.video.elementum\addon.xml", "newer")
    & $testScript -InstallPiP -InstallElementum -KodiPayloadDir $kodiPayload -KodiAppData $k8 -NodeExe $NodeExe | Out-Null
    Assert-Eq "$([IO.File]::ReadAllText("$k8\addons\plugin.video.elementum\addon.xml")) $($asked.Count)" "newer 2" "what is already there is neither downloaded again nor replaced"
    Remove-Item Function:\Invoke-WebRequest

    # =========================================================================
    Write-Host "=== Uninstalling ==="
    # =========================================================================
    function Get-Own([string]$Root) {
        return @("addons\script.ytmusictaskbar.pip", "userdata\addon_data\script.ytmusictaskbar.pip", "userdata\keymaps\ytmusictaskbar_pip.xml", "userdata\guisettings.xml.ytm.bak" | Where-Object { Test-Path "$Root\$_" }) -join " "
    }
    $k9 = New-KodiFolder "case9_uninstall" "services.esenabled=true addons.unknownsources=true lookandfeel.skin=skin.estuary" "services.esenabled=false addons.unknownsources=false lookandfeel.skin=skin.other"
    & $installer -Uninstall -KodiAppData $k9 | Out-Null
    Assert-Eq "$LASTEXITCODE $(Get-Settings $k9)" "0 services.esenabled=false addons.unknownsources=false lookandfeel.skin=skin.estuary" "both settings are as they were before the widget, the others stay"
    Assert-Eq "$(Get-Own $k9)|$(Test-Path "$k9\addons\plugin.video.elementum\addon.xml") $(Test-Path "$k9\userdata\keymaps\mine.xml")" "|True True" "our add-on is gone with its data and keys, and nothing else"

    $k9new = New-KodiFolder "case9_no_backup" "services.esenabled=true addons.unknownsources=true"
    & $installer -Uninstall -KodiAppData $k9new | Out-Null
    Assert-Eq (Get-Settings $k9new) "services.esenabled=true addons.unknownsources=false" "without a backup Kodi gets the values that it comes with"

    $k9none = New-KodiFolder "case9_not_ours" "services.esenabled=true addons.unknownsources=true"
    Remove-Item -Recurse -Force "$k9none\addons\script.ytmusictaskbar.pip", "$k9none\userdata\addon_data", "$k9none\userdata\keymaps\ytmusictaskbar_pip.xml"
    & $installer -Uninstall -KodiAppData $k9none | Out-Null
    Assert-Eq (Get-Settings $k9none) "services.esenabled=true addons.unknownsources=true" "a Kodi that the widget did not set up is left alone"
    & $installer -Uninstall -KodiAppData (Join-Path $tmp "case9_no_kodi") | Out-Null
    Assert-Eq "$LASTEXITCODE $(Test-Path (Join-Path $tmp "case9_no_kodi"))" "0 False" "no Kodi, nothing to do"

    $mockState.kodiRunning = $true
    $k9run = New-KodiFolder "case9_running" "services.esenabled=true services.esallinterfaces=true addons.unknownsources=true" "services.esenabled=false services.esallinterfaces=false addons.unknownsources=false"
    & $installer -Uninstall -KodiAppData $k9run -KodiPort $fake.Port | Out-Null
    $mockState.kodiRunning = $false
    Assert-Eq (Get-Asked $fake) ("Addons.SetAddonEnabled:script.ytmusictaskbar.pip=False Settings.SetSettingValue:services.esallinterfaces=False " +
        "Settings.SetSettingValue:addons.unknownsources=False Settings.SetSettingValue:services.esenabled=False") "a running Kodi stops our add-on and changes its settings itself, the remote control last"
    Assert-Eq (Get-Own $k9run) "" "and our files are gone"
    $fake.Stop()

    # =========================================================================
    Write-Host "=== 5. Kodi Python runtime migration (common.py, keymap.py, pip_service.py) ==="
    # =========================================================================
    $pyTest = @'
import importlib
import json
import os
import shutil
import sys
import tempfile
import types
import xml.etree.ElementTree as ET

addon_src = sys.argv[1]
sys.path.insert(0, addon_src)

def make_kodi_stubs(profile_root, rpc_log, rpc_error=False):
    xbmcvfs = types.ModuleType('xbmcvfs')
    def translatePath(p):
        prefix = 'special://profile/'
        if p.startswith(prefix):
            return os.path.join(profile_root, p[len(prefix):].replace('/', os.sep))
        if p.startswith('special://logpath/'):
            return os.path.join(profile_root, 'logs', p[len('special://logpath/'):].replace('/', os.sep))
        return p
    xbmcvfs.translatePath = translatePath

    xbmc = types.ModuleType('xbmc')
    xbmc.LOGINFO = 1
    xbmc.LOGWARNING = 2
    xbmc.LOGERROR = 3
    xbmc.PLAYLIST_VIDEO = 1
    xbmc._logs = []
    xbmc._builtins = []
    xbmc.log = lambda msg, level=1: xbmc._logs.append((level, msg))
    xbmc.executebuiltin = lambda cmd: xbmc._builtins.append(cmd)
    xbmc.getCondVisibility = lambda expr: False
    xbmc.getInfoLabel = lambda lbl: ''

    def executeJSONRPC(raw):
        req = json.loads(raw)
        rpc_log.append(req)
        if rpc_error:
            return json.dumps({'jsonrpc': '2.0', 'id': req.get('id', 1), 'error': {'code': -1, 'message': 'not installed'}})
        return json.dumps({'jsonrpc': '2.0', 'id': req.get('id', 1), 'result': 'OK'})
    xbmc.executeJSONRPC = executeJSONRPC

    class Monitor:
        def abortRequested(self): return False
        def waitForAbort(self, t=0): return False
    class Player:
        pass
    xbmc.Monitor = Monitor
    xbmc.Player = Player

    xbmcgui = types.ModuleType('xbmcgui')
    class Window:
        def __init__(self, wid):
            self.props = {}
        def setProperty(self, k, v): self.props[k] = str(v)
        def getProperty(self, k): return self.props.get(k, '')
        def clearProperty(self, k): self.props.pop(k, None)
    class WindowXMLDialog:
        pass
    class Dialog:
        def notification(self, *a, **kw): pass
    xbmcgui.Window = Window
    xbmcgui.WindowXMLDialog = WindowXMLDialog
    xbmcgui.Dialog = Dialog

    xbmcaddon = types.ModuleType('xbmcaddon')
    class Addon:
        def __init__(self, addon_id):
            self.addon_id = addon_id
            self.profile = 'special://profile/addon_data/' + addon_id + '/'
            self._settings = self._read_settings()

        def _read_settings(self):
            path = translatePath(self.profile + 'settings.xml')
            data = {}
            if os.path.isfile(path):
                tree = ET.parse(path)
                for elem in tree.getroot().findall('.//setting'):
                    sid = elem.attrib.get('id')
                    if sid:
                        data[sid] = (elem.text or '').strip()
            return data

        def getAddonInfo(self, key):
            if key == 'path': return addon_src
            if key == 'name': return 'Picture-in-Picture (PiP)'
            if key == 'profile': return self.profile
            return ''

        def getLocalizedString(self, sid): return str(sid)

        def getSettingInt(self, key):
            if key not in self._settings:
                raise KeyError(key)
            return int(self._settings[key])

        def getSettingBool(self, key):
            if key not in self._settings:
                raise KeyError(key)
            return self._settings[key].lower() == 'true'

    xbmcaddon.Addon = Addon

    for name in list(sys.modules):
        if name in ('xbmc', 'xbmcaddon', 'xbmcgui', 'xbmcvfs') or name.startswith('resources'):
            del sys.modules[name]
    sys.modules['xbmc'] = xbmc
    sys.modules['xbmcaddon'] = xbmcaddon
    sys.modules['xbmcgui'] = xbmcgui
    sys.modules['xbmcvfs'] = xbmcvfs
    return xbmc

class FakeBackend:
    def __init__(self, work=(0, 0, 1920, 1080), scale=1.0):
        self._work = work
        self._scale = scale
        self.registered = []
        self.unregistered = 0
    def work_area(self, hwnd=None, rect=None):
        return (self._work, self._work)
    def dpi_scale(self, hwnd): return self._scale
    def register_hotkey(self, mods, vk):
        self.registered.append((mods, vk))
        return True
    def unregister_hotkey(self):
        self.unregistered += 1
    def find_kodi_window(self): return 0

# --- Scenario A: Runtime migration copies settings + okienko.json, disables legacy addon,
#                 replaces legacy keymap, and preserves saved window position on startup ---
base = tempfile.mkdtemp(prefix='ytm-py-kodi-')
try:
    prof_a = os.path.join(base, 'prof_a')
    legacy_dir = os.path.join(prof_a, 'addon_data', 'script.obrazwobrazie')
    keymaps_dir = os.path.join(prof_a, 'keymaps')
    os.makedirs(legacy_dir)
    os.makedirs(keymaps_dir)

    with open(os.path.join(legacy_dir, 'settings.xml'), 'w', encoding='utf-8') as f:
        f.write(
            '<settings version="2">\n'
            '  <setting id="pip_corner">3</setting>\n'
            '  <setting id="pip_size">2</setting>\n'
            '  <setting id="pip_margin">48</setting>\n'
            '  <setting id="pip_remember">true</setting>\n'
            '  <setting id="pip_rounded">false</setting>\n'
            '  <setting id="pip_hotkey">1</setting>\n'
            '  <setting id="pip_hotkey_global">false</setting>\n'
            '  <setting id="pip_auto">true</setting>\n'
            '</settings>\n'
        )
    saved_memo = {'corner': 'tr', 'dx': 0.0625, 'dy': 0.08333333333333333, 'wfrac': 0.28}
    with open(os.path.join(legacy_dir, 'okienko.json'), 'w', encoding='utf-8') as f:
        json.dump(saved_memo, f)
    with open(os.path.join(keymaps_dir, 'obrazwobrazie.xml'), 'w', encoding='utf-8') as f:
        f.write('<keymap><global><keyboard><p mod="ctrl,alt">RunScript(script.obrazwobrazie)</p></keyboard></global></keymap>\n')

    rpc_log = []
    xbmc = make_kodi_stubs(prof_a, rpc_log)
    common = importlib.import_module('resources.lib.common')
    keymap = importlib.import_module('resources.lib.keymap')
    pip_service = importlib.import_module('resources.lib.pip_service')
    geometry = importlib.import_module('resources.lib.geometry')

    new_dir = os.path.join(prof_a, 'addon_data', 'script.ytmusictaskbar.pip')
    assert os.path.isfile(os.path.join(new_dir, 'settings.xml')), 'runtime migrated settings.xml'
    assert os.path.isfile(os.path.join(new_dir, 'okienko.json')), 'runtime migrated okienko.json'
    assert any(
        r.get('method') == 'Addons.SetAddonEnabled'
        and r.get('params', {}).get('addonid') == 'script.obrazwobrazie'
        and r.get('params', {}).get('enabled') is False
        for r in rpc_log
    ), 'runtime sent JSON-RPC to disable script.obrazwobrazie'

    backend = FakeBackend(work=(0, 0, 1920, 1080), scale=1.0)
    ctrl = pip_service.PipController(backend)
    assert ctrl.settings.corner == 3, f'migrated pip_corner=3, got {ctrl.settings.corner}'
    assert ctrl.settings.size == 2, f'migrated pip_size=2, got {ctrl.settings.size}'
    assert ctrl.settings.margin == 48, f'migrated pip_margin=48, got {ctrl.settings.margin}'
    assert ctrl.settings.remember is True, 'migrated pip_remember=True'
    assert ctrl.settings.rounded is False, 'migrated pip_rounded=False'
    assert ctrl.settings.hotkey == 1, f'migrated pip_hotkey=1 (Alt+P), got {ctrl.settings.hotkey}'
    assert ctrl.settings.hotkey_global is False, 'migrated pip_hotkey_global=False'
    assert ctrl.settings.auto_pip is True, 'migrated pip_auto=True'
    assert ctrl.memo == saved_memo, f'loaded migrated okienko.json memo, got {ctrl.memo}'

    ctrl.apply_settings(first=True)
    assert os.path.isfile(os.path.join(new_dir, 'okienko.json')), 'apply_settings(first=True) did NOT delete okienko.json'
    assert ctrl.memo == saved_memo, 'apply_settings(first=True) kept memo in memory'
    assert not os.path.exists(os.path.join(keymaps_dir, 'obrazwobrazie.xml')), 'legacy keymap removed'
    new_km_path = os.path.join(keymaps_dir, 'ytmusictaskbar_pip.xml')
    assert os.path.isfile(new_km_path), 'new keymap written'
    with open(new_km_path, 'r', encoding='utf-8') as f:
        km_text = f.read()
    assert 'mod="alt"' in km_text and 'RunScript(script.ytmusictaskbar.pip)' in km_text, f'new keymap uses migrated hotkey & new addon id: {km_text}'
    assert backend.registered == [], 'pip_hotkey_global=False respected (no Win32 global hotkey registered)'

    # Verify start_rect() uses the exact migrated window position & size from okienko.json!
    rect = ctrl.start_rect(hwnd=1, aspect=16.0 / 9.0)
    min_w, max_w, max_h = geometry.limits((0, 0, 1920, 1080), 1.0)
    ew, eh = geometry.fit(saved_memo['wfrac'] * 1920, 16.0 / 9.0, min_w, max_w, min(max_h, 0.6 * 1080))
    expected_rect = geometry.rect_from_anchor((0, 0, 1920, 1080), saved_memo, ew, eh)
    assert rect == expected_rect, f'start_rect preserved migrated position: expected {expected_rect}, got {rect}'

    # --- Scenario B: Re-importing when new profile already has newer settings & window position
    #                 does NOT overwrite them with older legacy files ---
    newer_memo = {'corner': 'bl', 'dx': 0.02, 'dy': 0.03, 'wfrac': 0.24}
    with open(os.path.join(new_dir, 'okienko.json'), 'w', encoding='utf-8') as f:
        json.dump(newer_memo, f)
    with open(os.path.join(new_dir, 'settings.xml'), 'w', encoding='utf-8') as f:
        f.write('<settings version="2"><setting id="pip_margin">16</setting></settings>\n')

    rpc_log_b = []
    make_kodi_stubs(prof_a, rpc_log_b, rpc_error=True)
    common_b = importlib.import_module('resources.lib.common')
    pip_service_b = importlib.import_module('resources.lib.pip_service')
    ctrl_b = pip_service_b.PipController(FakeBackend())
    assert ctrl_b.settings.margin == 16, f'existing new settings.xml not overwritten (got margin={ctrl_b.settings.margin})'
    assert ctrl_b.memo == newer_memo, f'existing new okienko.json not overwritten (got {ctrl_b.memo})'

    print('PY_KODI_MIGRATION_OK')
finally:
    shutil.rmtree(base, ignore_errors=True)
'@
    $pyFile = Join-Path $tmp "run_kodi_py_test.py"
    [IO.File]::WriteAllText($pyFile, $pyTest, (New-Object Text.UTF8Encoding $false))
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $pyOut = & $PythonExe -B $pyFile $addonSrc 2>&1
        $pyExit = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevEap
    }
    Assert-Eq $pyExit 0 "Python runtime migration & window-position preservation checks exited 0 ($($pyOut -join ' | '))"
    Assert-True (($pyOut -join "`n") -match "PY_KODI_MIGRATION_OK") "Python runtime migration verified settings, keymap, JSON-RPC disable, and okienko.json rect"
} finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "Kodi migration tests: $pass passed, $fail failed"
if ($fail -gt 0) { exit 1 }
