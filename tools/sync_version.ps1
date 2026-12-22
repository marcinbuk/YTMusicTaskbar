#Requires -Version 5.1
<#
.SYNOPSIS
    Uses version.json as the single source of truth to verify or synchronize version numbers
    across the browser extension, Kodi PiP add-on, and store publishing guide.

.EXAMPLE
    # Check that all files match version.json (no writes)
    powershell -ExecutionPolicy Bypass -File .\tools\sync_version.ps1 -Check

.EXAMPLE
    # Update version.json to 2.6.0 (and extension to 1.3.0) and propagate to all dependent files
    powershell -ExecutionPolicy Bypass -File .\tools\sync_version.ps1 -AppVersion 2.6.0 -ExtensionVersion 1.3.0
#>
param(
    [string]$AppVersion = "",
    [string]$ExtensionVersion = "",
    [string]$KodiPipVersion = "",
    [string]$ReleasedAt = "",
    [switch]$Check,
    [string]$RepoRoot = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding $false

function Assert-SemVer([string]$Value, [string]$Label) {
    $clean = $Value.Trim() -replace '^[vV]', ''
    if ($clean -notmatch '^\d+\.\d+\.\d+$') {
        throw "Invalid $Label version '$Value' (expected X.Y.Z)"
    }
    return $clean
}

$versionPath = Join-Path $RepoRoot "version.json"
$rawVersionJson = [IO.File]::ReadAllText($versionPath, [Text.Encoding]::UTF8)
$meta = $rawVersionJson | ConvertFrom-Json

$wantApp = if ($AppVersion) { Assert-SemVer $AppVersion "app" } else { Assert-SemVer ([string]$meta.version) "version.json version" }
$wantExt = if ($ExtensionVersion) { Assert-SemVer $ExtensionVersion "extension" } else { Assert-SemVer ([string]$meta.components.extension) "version.json components.extension" }
$wantKodi = if ($KodiPipVersion) { Assert-SemVer $KodiPipVersion "kodiPip" } else { Assert-SemVer ([string]$meta.components.kodiPip) "version.json components.kodiPip" }
$wantDate = if ($ReleasedAt) { $ReleasedAt.Trim() } elseif ($AppVersion -or $ExtensionVersion -or $KodiPipVersion) { Get-Date -Format "yyyy-MM-dd" } else { [string]$meta.releasedAt }

$issues = New-Object System.Collections.Generic.List[string]
$updated = New-Object System.Collections.Generic.List[string]

function Sync-RegexFile {
    param(
        [string]$RelPath,
        [string]$Pattern,
        [string]$Replacement,
        [string]$ExpectedSnippet,
        [string]$Description
    )
    $full = Join-Path $RepoRoot $RelPath
    $content = [IO.File]::ReadAllText($full, [Text.Encoding]::UTF8)
    if ($content -notmatch $Pattern) {
        $issues.Add("$RelPath : pattern not found for $Description")
        return
    }
    $next = [regex]::Replace($content, $Pattern, $Replacement, 1)
    if ($next -cne $content) {
        if ($Check) {
            $issues.Add("$RelPath : out of sync with version.json ($Description; expected $ExpectedSnippet)")
        } else {
            [IO.File]::WriteAllText($full, $next, $utf8NoBom)
            $updated.Add("$RelPath ($Description -> $ExpectedSnippet)")
        }
    }
}

# 1. version.json itself (top-level version, skin, bridge, extension, kodiPip, releasedAt)
$newVersionJson = $rawVersionJson
$newVersionJson = [regex]::Replace($newVersionJson, '("version"\s*:\s*")[^"]+(")', "`${1}$wantApp`${2}", 1)
$newVersionJson = [regex]::Replace($newVersionJson, '("releasedAt"\s*:\s*")[^"]+(")', "`${1}$wantDate`${2}", 1)
$newVersionJson = [regex]::Replace($newVersionJson, '("skin"\s*:\s*")[^"]+(")', "`${1}$wantApp`${2}", 1)
$newVersionJson = [regex]::Replace($newVersionJson, '("bridge"\s*:\s*")[^"]+(")', "`${1}$wantApp`${2}", 1)
$newVersionJson = [regex]::Replace($newVersionJson, '("extension"\s*:\s*")[^"]+(")', "`${1}$wantExt`${2}", 1)
$newVersionJson = [regex]::Replace($newVersionJson, '("kodiPip"\s*:\s*")[^"]+(")', "`${1}$wantKodi`${2}", 1)
if ($newVersionJson -cne $rawVersionJson) {
    if ($Check) {
        $issues.Add("version.json : internal component fields (skin/bridge) do not match top-level version $wantApp")
    } else {
        [IO.File]::WriteAllText($versionPath, $newVersionJson, $utf8NoBom)
        $updated.Add("version.json (app=$wantApp, extension=$wantExt, kodiPip=$wantKodi)")
    }
}

# 2. Browser extension manifest.json
Sync-RegexFile -RelPath "extension\ytmusic-taskbar-bridge\manifest.json" `
    -Pattern '("version"\s*:\s*")[^"]+(")' `
    -Replacement "`${1}$wantExt`${2}" `
    -ExpectedSnippet $wantExt `
    -Description "extension manifest version"

# 3. Browser extension popup.html static fallback label
Sync-RegexFile -RelPath "extension\ytmusic-taskbar-bridge\popup.html" `
    -Pattern '(<span id="versionLabel">)v[^<]+(</span>)' `
    -Replacement "`${1}v$wantExt`${2}" `
    -ExpectedSnippet "v$wantExt" `
    -Description "popup.html fallback versionLabel"

# 4. Extension store publishing ZIP path
Sync-RegexFile -RelPath "extension\STORE_PUBLISHING.md" `
    -Pattern '(dist\\YTMusicTaskbar-Bridge-v)\d+\.\d+\.\d+(\.zip)' `
    -Replacement "`${1}$wantExt`${2}" `
    -ExpectedSnippet "dist\YTMusicTaskbar-Bridge-v$wantExt.zip" `
    -Description "STORE_PUBLISHING.md ZIP filename"

# 5. Kodi PiP add-on addon.xml
Sync-RegexFile -RelPath "kodi\script.ytmusictaskbar.pip\addon.xml" `
    -Pattern '(<addon\s+id="script\.ytmusictaskbar\.pip"[^>]*\sversion=")[^"]+(")' `
    -Replacement "`${1}$wantKodi`${2}" `
    -ExpectedSnippet $wantKodi `
    -Description "Kodi PiP addon.xml version"

if ($Check) {
    if ($issues.Count -gt 0) {
        Write-Host "Version sync check FAILED:" -ForegroundColor Red
        foreach ($i in $issues) { Write-Host "  - $i" -ForegroundColor Red }
        exit 1
    }
    Write-Host "VERSION SYNC OK (app=$wantApp, extension=$wantExt, kodiPip=$wantKodi)" -ForegroundColor Green
    exit 0
}

if ($updated.Count -eq 0) {
    Write-Host "All files already match version.json (app=$wantApp, extension=$wantExt, kodiPip=$wantKodi)."
} else {
    Write-Host "Synchronized versions from version.json:" -ForegroundColor Green
    foreach ($u in $updated) { Write-Host "  - $u" }
}
exit 0
