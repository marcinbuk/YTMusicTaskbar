# How the PowerShell helpers talk to the bridge on 127.0.0.1: the same rules as in ytm_auth.mjs. Loaded with ". ytm_auth.ps1".
# The secret is in a file that only this Windows user can read. It signs every request and is never sent itself.

function Get-YtmSecretPath {
    if ($env:YTM_TOKEN_FILE) { return $env:YTM_TOKEN_FILE } # for tests
    return (Join-Path $env:APPDATA "Rainmeter\.bridge_token")
}

function Get-YtmSecret {
    param([string]$Path = (Get-YtmSecretPath))
    try { $text = [IO.File]::ReadAllText($Path).Trim() } catch { return "" }
    if ($text -cmatch '^[0-9a-f]{64}\z') { return $text }
    return ""
}

# Setup makes the secret as well as the bridge, because the browser extension needs it on a PC without Node.js too
function Initialize-YtmSecret {
    param([string]$Path = (Get-YtmSecretPath))
    if (Get-YtmSecret $Path) { return }
    $bytes = New-Object byte[] 32
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $random.GetBytes($bytes) } finally { $random.Dispose() }
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($Path))
    [IO.File]::WriteAllText($Path, [BitConverter]::ToString($bytes).Replace("-", "").ToLowerInvariant())
}

function Get-YtmMac {
    param([string]$Key, [string]$Text)
    $hmac = New-Object Security.Cryptography.HMACSHA256 -ArgumentList (, [Text.Encoding]::ASCII.GetBytes($Key))
    try { return [BitConverter]::ToString($hmac.ComputeHash([Text.Encoding]::UTF8.GetBytes($Text))).Replace("-", "").ToLowerInvariant() } finally { $hmac.Dispose() }
}

# The text that the bridge answers; an error when it refuses or does not run. $Target is the path with its query.
# The connection goes straight to this PC (no proxy, no redirects), and the answer has a limit: any program can wait on a port.
function Invoke-YtmBridge {
    param([string]$Target, [string]$Method = "POST", [int]$Port = 26539, [int]$TimeoutMs = 4000)
    $secret = Get-YtmSecret
    if (-not $secret) { throw "The bridge has not made its secret yet." }
    $request = [Net.WebRequest]::Create([Uri]"http://127.0.0.1:$Port$Target")
    $request.Method = $Method
    $request.Proxy = $null
    $request.AllowAutoRedirect = $false
    $request.KeepAlive = $false
    $request.Timeout = $TimeoutMs
    $request.ReadWriteTimeout = $TimeoutMs
    if ($Method -ne "GET") { $request.ContentLength = 0 }
    $second = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    $nonce = [Guid]::NewGuid().ToString("N")
    $mac = Get-YtmMac $secret "ctl`n$Method`n$($request.RequestUri.PathAndQuery)`n$second`n$nonce"
    $request.Headers["X-YTM-Auth"] = "${second}:${nonce}:$mac"
    $response = $request.GetResponse()
    try {
        $reader = New-Object IO.StreamReader($response.GetResponseStream(), [Text.Encoding]::UTF8)
        $text = New-Object char[] 262144
        return (New-Object string($text, 0, $reader.ReadBlock($text, 0, $text.Length)))
    } finally { $response.Close() }
}
