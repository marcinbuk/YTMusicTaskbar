#Requires -Version 5.1
<#
.SYNOPSIS
    Turnkey installer for the YTMusicTaskbar Kodi stack:
      - Optionally installs Kodi via winget (XBMCFoundation.Kodi) if missing
      - Installs custom Kodi Picture-in-Picture addon (script.ytmusictaskbar.pip)
      - Enables Kodi JSON-RPC TCP (127.0.0.1:9090) in guisettings.xml
      - Optionally downloads & installs official upstream Elementum (windows_x64),
        Elementum Burst, ElementumOrg repository, TMDb Helper, and our elementum.json player
      - Enables installed addons in Kodi's Addons33.db (via Node.js built-in sqlite)
.PARAMETER Update
    A silent update of the widget: refresh our own files where they are still installed, and leave Kodi's settings,
    removed or disabled add-ons, and the add-ons that Kodi updates itself alone.
#>
param(
    [switch]$InstallKodiApp,
    [switch]$InstallPiP,
    [switch]$InstallElementum,
    [string]$KodiPayloadDir = "",
    [string]$KodiAppData = "$env:APPDATA\Kodi",
    [string]$NodeExe = "",
    [string]$LogFile = "",
    [switch]$Update,
    [switch]$DryRun
)

$ErrorActionPreference = "Continue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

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
    param([string]$GuiPath, [hashtable]$Settings)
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
        Write-KLog "Created initial guisettings.xml with JSON-RPC TCP enabled."
        return
    }

    # Backup once before modifying
    $bak = "$GuiPath.ytm.bak"
    if (-not (Test-Path $bak)) {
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

function Install-GitHubKodiAddon {
    param(
        [string]$Repo,
        [string]$AddonId,
        [string]$AssetRegex,
        [string]$AddonsDir
    )
    $dstDir = Join-Path $AddonsDir $AddonId
    Write-KLog "Fetching latest release of $AddonId from github.com/$Repo..."
    if ($DryRun) { return $true }

    try {
        $hdr = @{ "User-Agent" = "YTMusicTaskbar-KodiInstaller" }
        $rel = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" -Headers $hdr -TimeoutSec 20
        $dlUrl = $null
        if ($AssetRegex -and $rel.assets) {
            $asset = $rel.assets | Where-Object { $_.name -match $AssetRegex } | Select-Object -First 1
            if ($asset) { $dlUrl = $asset.browser_download_url }
        }
        if (-not $dlUrl -and $rel.assets) {
            $asset = $rel.assets | Where-Object { $_.name -match '\.zip$' } | Select-Object -First 1
            if ($asset) { $dlUrl = $asset.browser_download_url }
        }
        if (-not $dlUrl -and $rel.zipball_url) {
            $dlUrl = $rel.zipball_url
        }
        if (-not $dlUrl) {
            Write-KLog "No downloadable ZIP found for $AddonId ($Repo)." "WARN"
            return $false
        }

        $tmpZip = Join-Path $env:TEMP "ytm_kodi_${AddonId}_$(Get-Random).zip"
        $tmpExt = Join-Path $env:TEMP "ytm_kodi_${AddonId}_ext_$(Get-Random)"
        try {
            Invoke-WebRequest -Uri $dlUrl -OutFile $tmpZip -Headers $hdr -UseBasicParsing -TimeoutSec 90
            Add-Type -AssemblyName System.IO.Compression.FileSystem
            [System.IO.Compression.ZipFile]::ExtractToDirectory($tmpZip, $tmpExt)

            # Locate the directory containing addon.xml
            $addonXml = Get-ChildItem -Path $tmpExt -Recurse -Filter "addon.xml" -ErrorAction SilentlyContinue | Select-Object -First 1
            if (-not $addonXml) {
                Write-KLog "Extracted archive for $AddonId does not contain addon.xml." "WARN"
                return $false
            }
            $srcRoot = $addonXml.DirectoryName
            New-Item -ItemType Directory -Force -Path $dstDir | Out-Null
            Copy-Item -Path (Join-Path $srcRoot "*") -Destination $dstDir -Recurse -Force
            Write-KLog "Installed $AddonId ($($rel.tag_name)) -> $dstDir"
            return $true
        } finally {
            Remove-Item -Path $tmpZip -Force -ErrorAction SilentlyContinue
            Remove-Item -Path $tmpExt -Recurse -Force -ErrorAction SilentlyContinue
        }
    } catch {
        Write-KLog "Could not install $AddonId from $Repo : $($_.Exception.Message)" "WARN"
        return $false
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

$addonsDir = Join-Path $KodiAppData "addons"
$userDataDir = Join-Path $KodiAppData "userdata"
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
    $kodiRunning = [bool](Get-Process -Name "kodi" -ErrorAction SilentlyContinue)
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

    # Enable Kodi JSON-RPC TCP (127.0.0.1:9090) & Unknown Sources so PiP + taskbar controls work immediately.
    # services.esallinterfaces is left alone on purpose: it would open this password-less port to the whole
    # local network, and the bridge only ever connects to 127.0.0.1.
    if (-not $Update) {
        Ensure-GuiSetting -GuiPath (Join-Path $userDataDir "guisettings.xml") -Settings @{
            "services.esenabled"    = "true"
            "addons.unknownsources" = "true"
        }
    }
}

# 3. Optionally install Elementum + Elementum Burst + ElementumOrg repo + TMDb Helper + elementum.json player
if ($InstallElementum) {
    $upstream = @(
        @{ Repo = "ElementumOrg/repository.elementumorg";        Id = "repository.elementumorg";        Regex = '\.zip$' },
        @{ Repo = "elgatito/plugin.video.elementum";             Id = "plugin.video.elementum";         Regex = 'windows_x64\.zip$' },
        @{ Repo = "elgatito/script.elementum.burst";             Id = "script.elementum.burst";         Regex = '\.zip$' },
        @{ Repo = "jurialmunkey/plugin.video.themoviedb.helper"; Id = "plugin.video.themoviedb.helper"; Regex = '\.zip$' }
    )
    if ($Update) { $upstream = @() }
    foreach ($u in $upstream) {
        $existing = Join-Path $addonsDir $u.Id
        if (Test-Path (Join-Path $existing "addon.xml")) {
            Write-KLog "$($u.Id) is already installed; keeping existing installation."
            $installedAddonIds.Add($u.Id)
        } else {
            if (Install-GitHubKodiAddon -Repo $u.Repo -AddonId $u.Id -AssetRegex $u.Regex -AddonsDir $addonsDir) {
                $installedAddonIds.Add($u.Id)
            }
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
