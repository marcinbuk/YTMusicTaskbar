#Requires -Version 5.1
<#
.SYNOPSIS
    Makes the key that releases are signed with. Run it once, on the maintainer's computer.
.DESCRIPTION
    - The private key goes into the certificate store of this Windows user, from where it cannot be copied.
    - Its only copy is the file given with -Backup, locked with a passphrase that you type in. Keep the file and the
      passphrase away from this computer and out of GitHub. If both the store and this file are gone, everybody has to
      install the next version by hand.
    - The public key is added to bridge\ytm_updater.ps1. From the release that carries it on, the updater installs only
      releases signed with installer\sign_release.ps1.
    To change the key: run this again, release a version signed with the old key, then remove the old key from
    bridge\ytm_updater.ps1.
#>
param(
    [Parameter(Mandatory = $true)][string]$Backup,
    [securestring]$Passphrase,
    [string]$Updater = "",
    [string]$StoreName = "My"
)

$ErrorActionPreference = "Stop"
if (-not $Updater) { $Updater = Join-Path (Split-Path -Parent $PSScriptRoot) "bridge\ytm_updater.ps1" }
$Backup = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Backup)
if (Test-Path $Backup) { throw "$Backup exists already. An old key is never overwritten." }
$text = [IO.File]::ReadAllText($Updater)
$place = [regex]::Match($text, '(?m)^\$releaseKeys = @\(\r?\n')
if (-not $place.Success) { throw "The list of keys was not found in $Updater" }

if (-not $Passphrase) {
    $plain = { param($s) (New-Object Net.NetworkCredential("", $s)).Password }
    do {
        $Passphrase = Read-Host "Passphrase for the backup (at least 12 characters)" -AsSecureString
        $again = Read-Host "The same once more" -AsSecureString
        $good = (& $plain $Passphrase) -ceq (& $plain $again) -and $Passphrase.Length -ge 12
        if (-not $good) { Write-Output "They differ, or it is too short." }
    } until ($good)
}

$rsa = New-Object Security.Cryptography.RSACng -ArgumentList 3072
$request = New-Object Security.Cryptography.X509Certificates.CertificateRequest -ArgumentList "CN=YTMusicTaskbar release key", $rsa,
    ([Security.Cryptography.HashAlgorithmName]::SHA256), ([Security.Cryptography.RSASignaturePadding]::Pkcs1)
$now = [DateTimeOffset]::UtcNow
$cert = $request.CreateSelfSigned($now.AddDays(-1), $now.AddYears(50))
[IO.File]::WriteAllBytes($Backup, $cert.Export([Security.Cryptography.X509Certificates.X509ContentType]::Pfx, $Passphrase))
# Read back from the file: this also proves that the backup can be opened. Without the flag "Exportable" the key stays in the store.
$flags = [Security.Cryptography.X509Certificates.X509KeyStorageFlags]"UserKeySet, PersistKeySet"
$stored = New-Object Security.Cryptography.X509Certificates.X509Certificate2 -ArgumentList $Backup, $Passphrase, $flags
$store = New-Object Security.Cryptography.X509Certificates.X509Store -ArgumentList $StoreName, "CurrentUser"
$store.Open("ReadWrite")
$store.Add($stored)
$store.Close()

$public = $rsa.ToXmlString($false)
[IO.File]::WriteAllText($Updater, $text.Insert($place.Index + $place.Length, "    '$public'`r`n"), (New-Object Text.UTF8Encoding($true)))
Write-Output "The key is ready: $($stored.Thumbprint)"
Write-Output "Backup:      $Backup"
Write-Output "Public key:  added to $Updater"
