#Requires -Version 5.1
<#
.SYNOPSIS
    Builds the browser extension ZIP, the standalone Kodi PiP add-on ZIP, and the one-file
    Inno Setup Windows installer (YTMusicTaskbar-Setup.exe).
#>
param(
    [string]$Version = "",
    [string]$ExtStoreUrl = ""
)

$ErrorActionPreference = "Stop"
# Setup opens this address on other people's computers, so it can be nothing but a page of the Chrome Web Store
if ($ExtStoreUrl -and $ExtStoreUrl -cnotmatch '^https://chromewebstore\.google\.com/detail/[a-z0-9-]+/[a-p]{32}\z') {
    throw "-ExtStoreUrl is not the address of an extension in the Chrome Web Store: $ExtStoreUrl"
}
$repoRoot = Split-Path -Parent $PSScriptRoot
$versionFile = Join-Path $repoRoot "version.json"
$versionMeta = Get-Content -Path $versionFile -Raw -Encoding UTF8 | ConvertFrom-Json
$canonicalVersion = ([string]$versionMeta.version).Trim() -replace '^[vV]', ''
if (-not $canonicalVersion) { throw "version.json has no 'version' field" }
if (-not $Version) {
    $Version = $canonicalVersion
} else {
    $Version = $Version.Trim() -replace '^[vV]', ''
    if ($Version -ne $canonicalVersion) {
        throw "Requested -Version '$Version' does not match version.json ('$canonicalVersion'). Update version.json (or run tools\sync_version.ps1) first."
    }
}
$issPath = Join-Path $PSScriptRoot "YTMusicTaskbar.iss"

# 1. Build & validate browser extension ZIP package
Write-Output "[1/3] Building browser extension ZIP..."
$extManifest = Get-Content -Path (Join-Path $repoRoot "extension\ytmusic-taskbar-bridge\manifest.json") -Raw -Encoding UTF8 | ConvertFrom-Json
if ($versionMeta.components.extension -and $extManifest.version -ne $versionMeta.components.extension) {
    throw "Extension version mismatch: manifest.json ($($extManifest.version)) != version.json ($($versionMeta.components.extension)). Run tools\sync_version.ps1."
}
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $repoRoot "extension\build_extension.ps1")
if ($LASTEXITCODE -ne 0) { throw "Extension packaging failed" }

# 2. Build the standalone Kodi PiP add-on ZIP (Kodi -> Add-ons -> Install from zip file)
Write-Output "[2/3] Building Kodi PiP add-on ZIP..."
$addonId = "script.ytmusictaskbar.pip"
$addonDir = Join-Path $repoRoot "kodi\$addonId"
[xml]$addonXml = [System.IO.File]::ReadAllText((Join-Path $addonDir "addon.xml"), [System.Text.Encoding]::UTF8)
$addonVersion = $addonXml.addon.version
if ($addonXml.addon.id -ne $addonId -or -not $addonVersion) { throw "Unexpected add-on id or version in $addonDir\addon.xml" }
if ($versionMeta.components.kodiPip -and $addonVersion -ne $versionMeta.components.kodiPip) {
    throw "Kodi PiP version mismatch: addon.xml ($addonVersion) != version.json ($($versionMeta.components.kodiPip)). Run tools\sync_version.ps1."
}
$distDir = Join-Path $repoRoot "dist"
New-Item -ItemType Directory -Force -Path $distDir | Out-Null
$addonZip = Join-Path $distDir "$addonId-$addonVersion.zip"
if (Test-Path $addonZip) { Remove-Item -Force $addonZip }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($addonZip, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    Get-ChildItem -Path $addonDir -Recurse -File |
        Where-Object { $_.FullName -notmatch '\\__pycache__\\' -and $_.Extension -notin '.pyc', '.pyo' } |
        ForEach-Object {
            # Kodi needs a single top-level folder named after the add-on and forward slashes
            $entryName = "$addonId/" + ($_.FullName.Substring($addonDir.Length + 1) -replace "\\", "/")
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $zip, $_.FullName, $entryName, [System.IO.Compression.CompressionLevel]::Optimal
            ) | Out-Null
        }
} finally {
    $zip.Dispose()
}
Write-Output "Built Kodi add-on package: $addonZip ($([Math]::Round((Get-Item $addonZip).Length / 1KB, 1)) KB)"

# 3. Locate Inno Setup Compiler (ISCC.exe) and compile YTMusicTaskbar-Setup.exe
Write-Output "[3/3] Compiling Inno Setup installer..."
$iscc = @(
    (Get-Command ISCC.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source),
    "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
    "$env:ProgramFiles\Inno Setup 6\ISCC.exe",
    "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe"
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

if (-not $iscc) {
    throw "Inno Setup 6 (ISCC.exe) not found. Install it via: winget install JRSoftware.InnoSetup (or run the GitHub Actions Release workflow)."
}

$isccArgs = @("/DMyAppVersion=$Version")
if ($ExtStoreUrl) {
    $isccArgs += "/DExtStoreUrl=$ExtStoreUrl"
}
$isccArgs += $issPath

& $iscc @isccArgs
if ($LASTEXITCODE -ne 0) { throw "ISCC.exe failed with exit code $LASTEXITCODE" }

$outExe = Join-Path $repoRoot "dist\YTMusicTaskbar-Setup-v$Version.exe"
if (-not (Test-Path $outExe)) { throw "Expected installer not found at $outExe" }
$sizeMB = [Math]::Round((Get-Item $outExe).Length / 1MB, 2)
Write-Output "SUCCESS! Built one-file installer: $outExe ($sizeMB MB)"
