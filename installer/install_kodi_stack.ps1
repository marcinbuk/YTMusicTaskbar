#Requires -Version 5.1
<#
.SYNOPSIS
    Turnkey installer for the YTMusicTaskbar Kodi stack:
      - Optionally installs Kodi via winget (XBMCFoundation.Kodi) if missing
      - Installs custom Kodi Picture-in-Picture addon (script.ytmusictaskbar.pip)
      - Enables Kodi JSON-RPC TCP (127.0.0.1:9090) in guisettings.xml
      - Optionally downloads & installs official upstream Elementum (windows_x64),
        Elementum Burst, ElementumOrg repository, TMDb Helper, and our elementum.json player:
        only the versions listed below, checked with their SHA-256
      - Enables installed addons in Kodi's Addons33.db (via Node.js built-in sqlite)
.PARAMETER Update
    A silent update of the widget: refresh our own files where they are still installed, and leave Kodi's settings,
    removed or disabled add-ons, and the add-ons that Kodi updates itself alone.
.PARAMETER Uninstall
    Take the PiP add-on out of Kodi and put back the settings that this script has changed. Kodi itself and the
    add-ons of other authors stay.
#>
param(
    [switch]$InstallKodiApp,
    [switch]$InstallPiP,
    [switch]$InstallElementum,
    [string]$KodiPayloadDir = "",
    [string]$KodiAppData = "$env:APPDATA\Kodi",
    [string]$NodeExe = "",
    [string]$LogFile = "",
    [int]$KodiPort = 9090,
    [switch]$Update,
    [switch]$Uninstall,
    [switch]$DryRun
)

$ErrorActionPreference = "Continue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# Add-ons of other authors, in the versions that were tried with the widget. Kodi updates them itself later.
# For new versions: GitHub shows the SHA-256 of every file of a release, Kodi's server gives it for the address with "?sha256".
$upstreamAddons = @(
    @{
        Id     = "repository.elementumorg"
        Url    = "https://github.com/ElementumOrg/repository.elementumorg/releases/download/v0.0.9/repository.elementumorg-0.0.9.zip"
        Sha256 = "3e2103a64b8c689b93ab95d25a2014e9a0f063559b2311c0a55fbf50b4224c14"
    },
    @{
        Id     = "plugin.video.elementum"
        Url    = "https://github.com/elgatito/plugin.video.elementum/releases/download/v0.1.119/plugin.video.elementum-0.1.119.windows_x64.zip"
        Sha256 = "e87357f63d08ff8e39c6e6f8555dea72d475e8bd6c5cf4e242f9a0d052f7bdd2"
    },
    @{
        Id     = "script.elementum.burst"
        Url    = "https://github.com/elgatito/script.elementum.burst/releases/download/v0.0.104/script.elementum.burst-0.0.104.zip"
        Sha256 = "19322df655028668fae10540ed53501cc9a93672949a7c60b3114c61409f5598"
    },
    @{
        Id     = "plugin.video.themoviedb.helper"
        Url    = "https://mirrors.kodi.tv/addons/omega/plugin.video.themoviedb.helper/plugin.video.themoviedb.helper-5.4.16.zip"
        Sha256 = "3e79b35ff103bf86cb99747dd092e22565af269d571beadab7ab40f86e9238dc"
    }
)

# The settings of Kodi that this script has ever changed, with the values that Kodi comes with
$kodiDefaults = @{ "services.esenabled" = "true"; "addons.unknownsources" = "false"; "services.esallinterfaces" = "false" }

function Write-KLog {
    param([string]$Msg, [string]$Level = "INFO")
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') [KODI/$Level] $Msg"
    if ($LogFile) {
        Add-Content -Path $LogFile -Value $line -Encoding UTF8 -ErrorAction SilentlyContinue
    }
    Write-Output $line
}

function Find-KodiExe {
    $cands = @(
        "$env:ProgramFiles\Kodi\kodi.exe",
        "${env:ProgramFiles(x86)}\Kodi\kodi.exe",
        "$env:LOCALAPPDATA\Programs\Kodi\kodi.exe"
    )
    foreach ($c in $cands) { if ($c -and (Test-Path $c)) { return $c } }
    return $null
}

function Ensure-GuiSetting {
    param([string]$GuiPath, [hashtable]$Settings, [switch]$NoBackup)
    if ($DryRun) {
        Write-KLog "[DryRun] Would ensure guisettings.xml keys: $($Settings.Keys -join ', ')"
        return
    }
    $userData = Split-Path -Parent $GuiPath
    New-Item -ItemType Directory -Force -Path $userData | Out-Null

    if (-not (Test-Path $GuiPath)) {
        $items = foreach ($k in $Settings.Keys) { "    <setting id=`"$k`">$($Settings[$k])</setting>" }
        $minimal = "<settings version=`"2`">`r`n" + ($items -join "`r`n") + "`r`n</settings>`r`n"
        [System.IO.File]::WriteAllText($GuiPath, $minimal, [System.Text.UTF8Encoding]::new($false))
        Write-KLog "Created initial guisettings.xml ($($Settings.Keys -join ', '))."
        return
    }

    # Backup once before modifying
    $bak = "$GuiPath.ytm.bak"
    if (-not $NoBackup -and -not (Test-Path $bak)) {
        Copy-Item -Path $GuiPath -Destination $bak -Force -ErrorAction SilentlyContinue
    }

    $xml = [System.IO.File]::ReadAllText($GuiPath, [System.Text.Encoding]::UTF8)
    foreach ($k in $Settings.Keys) {
        $v = [string]$Settings[$k]
        $kEsc = [regex]::Escape($k)
        $pat = "<setting\s+id=`"$kEsc`"[^>]*>.*?</setting>"
        $rep = "<setting id=`"$k`">$v</setting>"
        if ([regex]::IsMatch($xml, $pat)) {
            $xml = [regex]::Replace($xml, $pat, $rep)
        } elseif ($xml -match "</settings>") {
            $xml = $xml -replace "</settings>", "    $rep`r`n</settings>"
        }
    }
    [System.IO.File]::WriteAllText($GuiPath, $xml, [System.Text.UTF8Encoding]::new($false))
    Write-KLog "Updated guisettings.xml ($($Settings.Keys -join ', '))."
}

function Get-KodiSetting([string]$File, [string]$Id) {
    if (-not (Test-Path -LiteralPath $File)) { return "" }
    return [regex]::Match([IO.File]::ReadAllText($File), "<setting\s+id=`"$([regex]::Escape($Id))`"[^>]*>(.*?)</setting>").Groups[1].Value
}

# A running Kodi writes its settings file anew when it ends, so it has to change them itself
function Invoke-KodiRpc([string]$Method, [hashtable]$Params) {
    $client = New-Object Net.Sockets.TcpClient
    try {
        $client.Connect("127.0.0.1", $KodiPort)
        $stream = $client.GetStream()
        $stream.ReadTimeout = 5000
        $request = [Text.Encoding]::UTF8.GetBytes((@{ jsonrpc = "2.0"; id = 1; method = $Method; params = $Params } | ConvertTo-Json -Compress))
        $stream.Write($request, 0, $request.Length)
        $buffer = New-Object byte[] 4096
        $answer = ""
        while ($answer -notmatch '"id"\s*:\s*1\b') { # Kodi also sends news about other things
            $n = $stream.Read($buffer, 0, $buffer.Length)
            if ($n -eq 0) { return $false }
            $answer += [Text.Encoding]::UTF8.GetString($buffer, 0, $n)
        }
        return $answer -match '"result"\s*:\s*(true|"OK")'
    } catch { return $false } finally { $client.Close() }
}

# Turns off what was off before this script turned it on: its backup says so, or Kodi's default where there was no file yet
$kodiRefused = $false
function Restore-KodiSettings([string[]]$Ids) {
    foreach ($id in $Ids) {
        $before = Get-KodiSetting "$guiSettings.ytm.bak" $id
        if (-not $before) { $before = $kodiDefaults[$id] }
        if ($before -ne "false") { continue }
        if ($kodiRunning) {
            if (Invoke-KodiRpc "Settings.SetSettingValue" @{ setting = $id; value = $false }) {
                Write-KLog "Turned off $id in Kodi."
            } else {
                $script:kodiRefused = $true
                Write-KLog "Kodi did not turn off $id. It is in Kodi's own settings, under Services or Add-ons." "WARN"
            }
        } elseif ((Get-KodiSetting $guiSettings $id) -eq "true") {
            Ensure-GuiSetting -GuiPath $guiSettings -Settings @{ $id = "false" }
        }
    }
}

function Install-UpstreamAddon([hashtable]$Addon, [string]$AddonsDir) {
    $id = $Addon.Id
    Write-KLog "Downloading $id from $($Addon.Url)"
    if ($DryRun) { return }

    $tmpZip = Join-Path $env:TEMP "ytm_kodi_${id}_$(Get-Random).zip"
    $tmpExt = Join-Path $env:TEMP "ytm_kodi_${id}_ext_$(Get-Random)"
    try {
        $ProgressPreference = "SilentlyContinue" # the progress bar of Windows PowerShell makes a download many times slower
        Invoke-WebRequest -Uri $Addon.Url -OutFile $tmpZip -UserAgent "YTMusicTaskbar-KodiInstaller" -UseBasicParsing -TimeoutSec 300 -ErrorAction Stop
        $zip = [IO.File]::ReadAllBytes($tmpZip)
        $sha256 = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($zip)).Replace("-", "")
        if ($sha256 -ne $Addon.Sha256) { throw "this is not the file that was checked for the widget (its SHA-256 is $sha256)" }

        Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
        $archive = New-Object IO.Compression.ZipArchive (New-Object IO.MemoryStream (, $zip))
        [IO.Compression.ZipFileExtensions]::ExtractToDirectory($archive, $tmpExt)
        $source = Get-ChildItem -LiteralPath $tmpExt -Directory | Where-Object { Test-Path -LiteralPath "$($_.FullName)\addon.xml" } | Select-Object -First 1
        if (-not $source -or ([xml][IO.File]::ReadAllText("$($source.FullName)\addon.xml")).addon.id -ne $id) { throw "the archive holds another add-on" }
        New-Item -ItemType Directory -Force -Path "$AddonsDir\$id" | Out-Null
        Copy-Item -Path "$($source.FullName)\*" -Destination "$AddonsDir\$id" -Recurse -Force -ErrorAction Stop
        Write-KLog "Installed $id"
        $installedAddonIds.Add($id)
    } catch {
        Write-KLog "Could not install ${id}: $($_.Exception.Message)" "WARN"
    } finally {
        Remove-Item -LiteralPath $tmpZip -Force -ErrorAction SilentlyContinue
        Remove-Item -LiteralPath $tmpExt -Recurse -Force -ErrorAction SilentlyContinue
    }
}

function Enable-KodiAddonsInDb {
    param([string]$DbPath, [string[]]$AddonIds, [string]$NodePath, [string]$LegacyAddonId = "")
    if ($DryRun -or -not (Test-Path $DbPath) -or -not $NodePath -or -not (Test-Path $NodePath)) { return }
    # Only run when Kodi is not locking the DB
    if (Get-Process -Name "kodi" -ErrorAction SilentlyContinue) {
        Write-KLog "Kodi is currently running; skipping direct Addons33.db enable (enable addons in Kodi UI if prompted)."
        return
    }
    $idsCsv = ($AddonIds | Where-Object { $_ }) -join ","
    if (-not $idsCsv) { return }
    # Pass comma-separated IDs and keep the inline script free of double quotes so Windows PowerShell 5.1
    # never strips quotes when forwarding arguments to node.exe.
    $js = @'
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[1]);
const ids = (process.argv[2] || '').split(',').map((s) => s.trim()).filter(Boolean);
const legacyId = (process.argv[3] || '').trim();
if (legacyId && ids.length) {
  const newId = ids.includes('script.ytmusictaskbar.pip') ? 'script.ytmusictaskbar.pip' : ids[0];
  try {
    const alreadyInstalled = db.prepare('SELECT addonID FROM installed WHERE addonID = ?').get(newId);
    if (alreadyInstalled) {
      db.prepare('DELETE FROM installed WHERE addonID = ?').run(legacyId);
    } else {
      db.prepare('UPDATE installed SET addonID = ?, enabled = 1 WHERE addonID = ?').run(newId, legacyId);
    }
  } catch {}
}
const upd = db.prepare('UPDATE installed SET enabled = 1 WHERE addonID = ?');
for (const id of ids) { try { upd.run(id); } catch {} }
db.close();
'@
    try {
        $errOut = & $NodePath --input-type=module -e $js $DbPath $idsCsv $LegacyAddonId 2>&1
        if ($LASTEXITCODE -ne 0) {
            Write-KLog "Addons33.db update failed (exit $LASTEXITCODE): $($errOut -join ' ')" "WARN"
        } else {
            Write-KLog "Enabled installed addons in Addons33.db: $($AddonIds -join ', ')"
        }
    } catch {
        Write-KLog "Addons33.db update skipped: $($_.Exception.Message)" "WARN"
    }
}

function Copy-LegacyKodiAddonProfile {
    param([string]$SourceDir, [string]$DestinationDir)
    if (-not (Test-Path -LiteralPath $SourceDir)) { return }
    if ($DryRun) {
        Write-KLog "[DryRun] Would migrate Kodi add-on data from $SourceDir to $DestinationDir"
        return
    }
    New-Item -ItemType Directory -Force -Path $DestinationDir | Out-Null
    $base = $SourceDir.TrimEnd('\')
    foreach ($item in (Get-ChildItem -LiteralPath $SourceDir -Recurse -File -ErrorAction SilentlyContinue)) {
        $relative = $item.FullName.Substring($base.Length).TrimStart('\')
        $target = Join-Path $DestinationDir $relative
        if (-not (Test-Path -LiteralPath $target)) {
            $targetParent = Split-Path -Parent $target
            New-Item -ItemType Directory -Force -Path $targetParent | Out-Null
            Copy-Item -LiteralPath $item.FullName -Destination $target -ErrorAction SilentlyContinue
        }
    }
    Write-KLog "Migrated Kodi add-on profile to $DestinationDir (existing files were kept)."
}

$addonsDir = Join-Path $KodiAppData "addons"
$userDataDir = Join-Path $KodiAppData "userdata"
$guiSettings = Join-Path $userDataDir "guisettings.xml"
$kodiRunning = [bool](Get-Process -Name "kodi" -ErrorAction SilentlyContinue)

if ($Uninstall) {
    $own = @("addons\script.ytmusictaskbar.pip", "userdata\addon_data\script.ytmusictaskbar.pip", "userdata\keymaps\ytmusictaskbar_pip.xml", "userdata\guisettings.xml.ytm.bak") |
        ForEach-Object { Join-Path $KodiAppData $_ } | Where-Object { Test-Path -LiteralPath $_ }
    if ($own -and -not $DryRun) {
        if ($kodiRunning) { $null = Invoke-KodiRpc "Addons.SetAddonEnabled" @{ addonid = "script.ytmusictaskbar.pip"; enabled = $false } }
        # The last one also turns off the way to talk to a running Kodi
        Restore-KodiSettings "services.esallinterfaces", "addons.unknownsources", "services.esenabled"
        Remove-Item -LiteralPath $own -Recurse -Force -ErrorAction SilentlyContinue
        Write-KLog "Removed the PiP add-on from Kodi."
    }
    exit 0
}

# 1. Optionally install Kodi desktop app via winget if not present
$kodiExe = Find-KodiExe
if ($InstallKodiApp -and -not $kodiExe) {
    $wg = $null
    try { $wg = Get-Command winget.exe -ErrorAction SilentlyContinue } catch {}
    if ($wg) {
        Write-KLog "Installing Kodi (XBMCFoundation.Kodi) via winget..."
        if (-not $DryRun) {
            $p = Start-Process -FilePath $wg.Source -ArgumentList @(
                "install", "--id", "XBMCFoundation.Kodi", "-e",
                "--silent", "--accept-package-agreements", "--accept-source-agreements", "--disable-interactivity"
            ) -Wait -PassThru -NoNewWindow
            Write-KLog "winget Kodi exit code: $($p.ExitCode)"
        }
        $kodiExe = Find-KodiExe
    } else {
        Write-KLog "winget unavailable; skipping automatic Kodi installation." "WARN"
    }
} elseif ($kodiExe) {
    Write-KLog "Kodi found: $kodiExe"
}

if (-not $DryRun -and -not $Update) {
    New-Item -ItemType Directory -Force -Path $addonsDir, $userDataDir | Out-Null
}

$installedAddonIds = New-Object System.Collections.Generic.List[string]

# 2. Install bundled Kodi Picture-in-Picture add-on
if ($InstallPiP) {
    if (-not $KodiPayloadDir) {
        $KodiPayloadDir = Join-Path (Split-Path -Parent $PSScriptRoot) "kodi"
    }
    $addonId = "script.ytmusictaskbar.pip"
    $legacyAddonId = "script.obrazwobrazie"
    $srcAddon = Join-Path $KodiPayloadDir $addonId
    $dstAddon = Join-Path $addonsDir $addonId
    $legacyAddonDir = Join-Path $addonsDir $legacyAddonId
    $legacyProfileDir = Join-Path (Join-Path $userDataDir "addon_data") $legacyAddonId
    $newProfileDir = Join-Path (Join-Path $userDataDir "addon_data") $addonId
    $hasLegacy = Test-Path -LiteralPath $legacyAddonDir
    if ($Update -and -not $hasLegacy -and -not (Test-Path -LiteralPath $dstAddon)) {
        Write-KLog "The PiP add-on is no longer in Kodi; leaving it that way."
    } elseif (Test-Path $srcAddon) {
        Write-KLog "Installing Kodi PiP add-on $addonId -> $dstAddon"
        if ($kodiRunning) {
            Write-KLog "Kodi is running; the new add-on will migrate the profile and disable the old add-on when it starts. Rerun setup with Kodi closed to remove the old add-on files and migrate its database entry." "WARN"
        } else {
            Copy-LegacyKodiAddonProfile -SourceDir $legacyProfileDir -DestinationDir $newProfileDir
        }
        if (-not $DryRun) {
            New-Item -ItemType Directory -Force -Path $dstAddon | Out-Null
            Copy-Item -Path (Join-Path $srcAddon "*") -Destination $dstAddon -Recurse -Force
            if (-not $kodiRunning -and (Test-Path -LiteralPath $legacyAddonDir)) {
                Remove-Item -LiteralPath $legacyAddonDir -Recurse -Force -ErrorAction SilentlyContinue
                Write-KLog "Removed old Kodi add-on files: $legacyAddonDir"
            }
        }
        if ($hasLegacy -or -not $Update) { $installedAddonIds.Add($addonId) }
    } else {
        Write-KLog "$addonId payload not found at $srcAddon" "WARN"
    }

    # Kodi JSON-RPC TCP (127.0.0.1:9090) is how the taskbar controls Kodi. Kodi has no password for it, so the text of
    # this component in Setup says so. services.esallinterfaces would open it to the whole local network, and the bridge
    # only ever connects to 127.0.0.1.
    if (-not $Update) {
        Ensure-GuiSetting -GuiPath $guiSettings -Settings @{ "services.esenabled" = "true" }
    }
    # v2.3.0 did open it to the network. This is taken back once: after that the backup says "true", which means that
    # the current value is the user's own.
    $backup = "$guiSettings.ytm.bak"
    if (-not $DryRun -and (Get-KodiSetting $backup "services.esallinterfaces") -eq "false") {
        Restore-KodiSettings "services.esallinterfaces"
        if (-not $kodiRefused) { Ensure-GuiSetting -GuiPath $backup -Settings @{ "services.esallinterfaces" = "true" } -NoBackup }
    }
}

# 3. Optionally install Elementum + Elementum Burst + ElementumOrg repo + TMDb Helper + elementum.json player
if ($InstallElementum) {
    if (-not $Update) {
        foreach ($addon in $upstreamAddons) {
            if (Test-Path (Join-Path $addonsDir "$($addon.Id)\addon.xml")) {
                Write-KLog "$($addon.Id) is already installed; keeping existing installation."
                $installedAddonIds.Add($addon.Id)
            } else {
                Install-UpstreamAddon $addon $addonsDir
            }
        }
        # Without this Kodi does not update add-ons that come from other places than its own server
        if ($upstreamAddons | Where-Object { $installedAddonIds.Contains($_.Id) }) {
            Ensure-GuiSetting -GuiPath $guiSettings -Settings @{ "addons.unknownsources" = "true" }
        }
    }

    # Install custom Elementum player for TMDb Helper
    $srcPlayer = Join-Path $KodiPayloadDir "players\elementum.json"
    $dstPlayerDir = Join-Path $userDataDir "addon_data\plugin.video.themoviedb.helper\players"
    if ((Test-Path $srcPlayer) -and (-not $Update -or (Test-Path (Join-Path $dstPlayerDir "elementum.json")))) {
        Write-KLog "Installing TMDb Helper Elementum player -> $dstPlayerDir\elementum.json"
        if (-not $DryRun) {
            New-Item -ItemType Directory -Force -Path $dstPlayerDir | Out-Null
            Copy-Item -Path $srcPlayer -Destination (Join-Path $dstPlayerDir "elementum.json") -Force
        }
    }
}

# 4. Enable installed addons in Kodi Addons33.db (if DB already exists)
if ($installedAddonIds.Count -gt 0) {
    $dbPath = Join-Path $userDataDir "Database\Addons33.db"
    $legacyAddonIdToMigrate = if ($installedAddonIds.Contains("script.ytmusictaskbar.pip")) { "script.obrazwobrazie" } else { "" }
    Enable-KodiAddonsInDb -DbPath $dbPath -AddonIds $installedAddonIds.ToArray() -NodePath $NodeExe -LegacyAddonId $legacyAddonIdToMigrate
}

Write-KLog "Kodi stack setup finished."
exit 0
