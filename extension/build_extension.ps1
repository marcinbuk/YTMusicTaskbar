#Requires -Version 5.1
<#
.SYNOPSIS
    Validates and packages YTMusicTaskbar Bridge into a Chrome Web Store & Edge Add-ons ZIP archive.
#>
param(
    [string]$OutDir = ""
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$extDir = Join-Path $PSScriptRoot "ytmusic-taskbar-bridge"
if (-not $OutDir) { $OutDir = Join-Path $repoRoot "dist" }

$manifestPath = Join-Path $extDir "manifest.json"
if (-not (Test-Path $manifestPath)) { throw "manifest.json not found at $manifestPath" }

$manifest = Get-Content -Path $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($manifest.manifest_version -ne 3) { throw "Expected manifest_version 3" }
# The description may come from _locales (__MSG_key__): every language must fit the store's limit
$descriptions = @($manifest.description)
if ($manifest.description -match '^__MSG_(\w+)__$') {
    $key = $Matches[1]
    $descriptions = Get-ChildItem -Path (Join-Path $extDir "_locales") -Directory | ForEach-Object {
        $messages = Get-Content -Path (Join-Path $_.FullName "messages.json") -Raw -Encoding UTF8 | ConvertFrom-Json
        if (-not $messages.$key.message) { throw "_locales/$($_.Name)/messages.json has no '$key' message" }
        $messages.$key.message
    }
}
foreach ($description in $descriptions) {
    if ($description.Length -gt 132) {
        throw "Chrome Web Store description limit exceeded ($($description.Length) > 132 chars): $description"
    }
}

# Verify no overly broad host permissions exist
foreach ($hp in $manifest.host_permissions) {
    if ($hp -eq "*://*/*" -or $hp -eq "<all_urls>" -or $hp -eq "http://*/*" -or $hp -eq "https://*/*") {
        throw "Disallowed broad host permission found: $hp"
    }
}

# Verify required files exist
$required = @(
    "manifest.json", "sw.js", "content.js", "injected.js",
    "popup.html", "popup.css", "popup.js",
    "LICENSE", "THIRD_PARTY_NOTICES.txt",
    "_locales\en\messages.json", "_locales\pl\messages.json",
    "icons\icon-16.png", "icons\icon-32.png", "icons\icon-48.png", "icons\icon-128.png", "icons\icon-256.png"
)
foreach ($rel in $required) {
    $full = Join-Path $extDir $rel
    if (-not (Test-Path $full)) { throw "Missing required extension file: $rel" }
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$zipPath = Join-Path $OutDir "YTMusicTaskbar-Bridge-v$($manifest.version).zip"
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }

# Build clean ZIP using .NET ZipFile (ensures forward-slash entry paths for Chrome Web Store)
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($rel in $required) {
        $full = Join-Path $extDir $rel
        $entryName = $rel -replace "\\", "/"
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $zip, $full, $entryName, [System.IO.Compression.CompressionLevel]::Optimal
        ) | Out-Null
    }
} finally {
    $zip.Dispose()
}

$sizeKB = [Math]::Round((Get-Item $zipPath).Length / 1024, 1)
Write-Output "Built store-ready extension package: $zipPath ($sizeKB KB)"
