#Requires -Version 5.1
<#
.SYNOPSIS
    Writes SHA256SUMS.txt for the files of a release and signs it (SHA256SUMS.txt.sig). Both go into the release.
.DESCRIPTION
    The updater on people's computers installs a release only when the signature fits one of the keys in
    bridge\ytm_updater.ps1. So a stolen password or token for GitHub is not enough to send anybody a program.
    The key is made once with installer\new_release_key.ps1. Until then this script writes only SHA256SUMS.txt.
.PARAMETER SumsOnly
    Leave out the signature, on a computer that does not have the key.
.PARAMETER KeyFile
    Sign with this .pfx file (the backup of the key) instead of the key that Windows keeps for this user.
#>
param(
    [string]$Dist = "",
    [switch]$SumsOnly,
    [string]$KeyFile = "",
    [securestring]$Passphrase,
    [string]$Updater = "",
    [string]$StoreName = "My"
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
if (-not $Dist) { $Dist = Join-Path $repoRoot "dist" }
if (-not $Updater) { $Updater = Join-Path $repoRoot "bridge\ytm_updater.ps1" }
$Dist = (Resolve-Path $Dist).ProviderPath
$meta = Get-Content -Path (Join-Path $repoRoot "version.json") -Raw -Encoding UTF8 | ConvertFrom-Json

# The three files of this version. dist\ also keeps older ones.
$names = "YTMusicTaskbar-Setup-v$($meta.version).exe",
    "YTMusicTaskbar-Bridge-v$($meta.components.extension).zip",
    "script.ytmusictaskbar.pip-$($meta.components.kodiPip).zip"
$sha = [Security.Cryptography.SHA256]::Create()
$lines = foreach ($name in $names) {
    $stream = [IO.File]::OpenRead((Join-Path $Dist $name))
    try { "$([BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '').ToLowerInvariant())  $name" } finally { $stream.Dispose() }
}
$sums = [Text.Encoding]::ASCII.GetBytes(($lines -join "`n") + "`n")
$sumsPath = Join-Path $Dist "SHA256SUMS.txt"
$sigPath = "$sumsPath.sig"
[IO.File]::WriteAllBytes($sumsPath, $sums)
if (Test-Path $sigPath) { Remove-Item $sigPath } # it belonged to other files
Write-Output "Written: $sumsPath"
if ($SumsOnly) { exit 0 }

# The keys and the check are the updater's own, so what passes here also passes on people's computers
$ast = [Management.Automation.Language.Parser]::ParseFile((Resolve-Path $Updater).ProviderPath, [ref]$null, [ref]$null)
$parts = $ast.FindAll({ param($n)
        ($n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq "Test-Signature") -or
        ($n -is [Management.Automation.Language.AssignmentStatementAst] -and $n.Left.Extent.Text -eq '$releaseKeys') }, $true)
foreach ($part in $parts) { . ([scriptblock]::Create($part.Extent.Text)) }
if (-not $releaseKeys) {
    Write-Output "Not signed: bridge\ytm_updater.ps1 has no key yet (installer\new_release_key.ps1 makes one)."
    exit 0
}

if ($KeyFile) {
    if (-not $Passphrase) { $Passphrase = Read-Host "Passphrase of $KeyFile" -AsSecureString }
    $certs = @(New-Object Security.Cryptography.X509Certificates.X509Certificate2 -ArgumentList (Resolve-Path $KeyFile).ProviderPath, $Passphrase, ([Security.Cryptography.X509Certificates.X509KeyStorageFlags]::EphemeralKeySet))
} else {
    $store = New-Object Security.Cryptography.X509Certificates.X509Store -ArgumentList $StoreName, "CurrentUser"
    $store.Open("ReadOnly")
    $certs = @($store.Certificates | Where-Object { $_.Subject -eq "CN=YTMusicTaskbar release key" -and $_.HasPrivateKey })
    $store.Close()
}
foreach ($cert in $certs) {
    $rsa = [Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($cert)
    $signature = [Convert]::ToBase64String($rsa.SignData($sums, [Security.Cryptography.HashAlgorithmName]::SHA256, [Security.Cryptography.RSASignaturePadding]::Pkcs1))
    if (Test-Signature -Data $sums -Signature $signature -Keys $releaseKeys) {
        [IO.File]::WriteAllText($sigPath, "$signature`n")
        Write-Output "Signed: $sigPath"
        exit 0
    }
}
throw "The private key for the release was not found on this computer (looked at $($certs.Count)). Without its signature nobody gets this update by itself. Use -KeyFile with the backup of the key."
