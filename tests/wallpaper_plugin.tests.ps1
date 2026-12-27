#Requires -Version 5.1
<#
.SYNOPSIS
    Tests the wallpaper plugin (plugins\YTMWall*.dll): the user's own wallpaper has to come back
    whenever playback stops.
.DESCRIPTION
    Loads the real DLL in WallpaperHarness.exe, which simulates the Windows desktop and Rainmeter.
    The real wallpaper, %APPDATA% and %TEMP% are never touched. Needs nothing but Windows itself:
    the harness is compiled with the C# compiler of .NET Framework.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\tests\wallpaper_plugin.tests.ps1
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\tests\wallpaper_plugin.tests.ps1 -Plugin C:\old\YTMWall7.dll
#>
param(
    [string]$Plugin = "",
    [string]$Filter = "*"
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
if (-not $Plugin) {
    $Plugin = Join-Path $repoRoot ("plugins\" + (Get-Content (Join-Path $repoRoot "version.json") -Raw | ConvertFrom-Json).components.wallPlugin)
}
$Plugin = (Resolve-Path -LiteralPath $Plugin).ProviderPath

$work = Join-Path ([IO.Path]::GetTempPath()) "ytm-wall-tests-$PID"
New-Item -ItemType Directory -Force -Path $work | Out-Null
$work = (Get-Item -LiteralPath $work).FullName
$harness = Join-Path $work "WallpaperHarness.exe"
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /platform:x64 /optimize "/out:$harness" (Join-Path $PSScriptRoot "WallpaperHarness.cs")
if ($LASTEXITCODE -ne 0) { throw "The test harness did not compile" }

Add-Type -AssemblyName System.Drawing
function New-Picture {
    param([string]$Path, [string]$Color, [string]$Label)
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Path) | Out-Null
    $bmp = New-Object System.Drawing.Bitmap 320, 200
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::FromName($Color))
    $g.DrawString($Label, (New-Object System.Drawing.Font "Arial", 24), [System.Drawing.Brushes]::White, 10, 80)
    $g.Dispose()
    $format = if ($Path -like "*.png") { [System.Drawing.Imaging.ImageFormat]::Png } else { [System.Drawing.Imaging.ImageFormat]::Jpeg }
    $bmp.Save($Path, $format)
    $bmp.Dispose()
    return $Path
}

# Every test gets a fresh user profile. Spaces, brackets and Polish letters are there on purpose.
function New-Sandbox {
    param([int]$Number)
    $script:box = Join-Path $work "test$Number"
    $script:appData = Join-Path $box "AppData\Roaming"
    $script:temp = Join-Path $box "AppData\Local\Temp"
    $script:savedFile = Join-Path $appData "Rainmeter\YTMOriginalWallpaper.txt"
    foreach ($d in $temp, "$appData\Rainmeter", "$appData\Microsoft\Windows\Themes") { New-Item -ItemType Directory -Force -Path $d | Out-Null }
    $script:pictures = Join-Path $box "Zdj$([char]0x0119)cia"
    $script:movies = Join-Path $pictures "Tapety film$([char]0x00F3)w"
    $script:old = New-Picture "$pictures\old wallpaper.jpg" "DarkRed" "old"
    $script:new = New-Picture "$pictures\new (1) [$([char]0x017C)].jpg" "DarkGreen" "new"
    $script:newer = New-Picture "$pictures\newer.png" "DarkBlue" "newer"
    # WebNowPlaying writes the covers to %TEMP%
    $script:cover1 = New-Picture "$temp\cover1.png" "Purple" "cover 1"
    $script:cover2 = New-Picture "$temp\cover2.png" "Orange" "cover 2"
}

# What an earlier version of the plugin left behind: the wallpaper from its very first run
function Save-Original {
    param([string]$Path)
    [IO.File]::WriteAllText($savedFile, $Path, (New-Object Text.UnicodeEncoding $false, $true))
}

function Get-SavedOriginal {
    if (-not (Test-Path -LiteralPath $savedFile)) { return "" }
    return ([IO.File]::ReadAllText($savedFile, [Text.Encoding]::Unicode) -split "`r?`n")[0]
}

# Runs one Rainmeter session and returns the desktop after each step
function Invoke-Widget {
    param([Parameter(ValueFromRemainingArguments)][string[]]$Steps)
    $psi = New-Object System.Diagnostics.ProcessStartInfo $harness
    $psi.Arguments = (@($box, $Plugin) + $Steps | ForEach-Object { '"' + $_ + '"' }) -join " "
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.StandardOutputEncoding = New-Object Text.UTF8Encoding $false
    $psi.EnvironmentVariables["APPDATA"] = $appData
    $psi.EnvironmentVariables["TEMP"] = $temp
    $psi.EnvironmentVariables["TMP"] = $temp
    $p = [System.Diagnostics.Process]::Start($psi)
    $errText = $p.StandardError.ReadToEndAsync()
    $out = $p.StandardOutput.ReadToEnd()
    $p.WaitForExit()
    if ($p.ExitCode -ne 0) { throw "Harness failed ($($p.ExitCode)): $($errText.Result.Trim())" }
    foreach ($line in ($out -split "`r?`n" | Where-Object { $_ })) {
        $c = $line -split "`t"
        [PSCustomObject]@{ Step = $c[0]; Path = $c[1]; Hash = $c[2] }
    }
}

# Not Get-FileHash: Windows PowerShell does not find it when this script was started from PowerShell 7
function Get-Sha256 {
    param([string]$Path)
    return [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([IO.File]::ReadAllBytes($Path))).Replace("-", "")
}

# Same picture on the desktop, whatever file it was loaded from
function Assert-Shows {
    param($State, [string]$Picture, [string]$Hash = "")
    if (-not $Hash) { $Hash = Get-Sha256 $Picture }
    if ($State.Hash -ne $Hash) {
        $seen = if ($State.Path) { Split-Path -Leaf $State.Path } else { "a solid color" }
        throw "after '$($State.Step)' the desktop should show '$(Split-Path -Leaf $Picture)', but it shows '$seen'"
    }
}

function Assert-Cover {
    param($State)
    if ($State.Path -notlike "*\YTMAlbumWallpaper_*") { throw "after '$($State.Step)' the cover should be on the desktop, not '$($State.Path)'" }
}

function Assert-True {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) { throw $Message }
}

$script:count = 0
$script:failures = 0
function Test-Case {
    param([string]$Name, [scriptblock]$Body)
    if ($Name -notlike $Filter) { return }
    $script:count++
    New-Sandbox $script:count
    try {
        & $Body
        Write-Output "  ok    $Name"
    } catch {
        $script:failures++
        Write-Output "  FAIL  $Name"
        Write-Output "          $($_.Exception.Message)"
    }
}

Write-Output "Testing $Plugin"

Test-Case "a wallpaper changed in Windows comes back on pause" {
    Save-Original $old
    $s = Invoke-Widget "user:$new" "start" "play:$cover1" "pause" "exit"
    Assert-Cover $s[2]
    Assert-Shows $s[3] $new
}

Test-Case "starting Rainmeter without music leaves a changed wallpaper alone" {
    Save-Original $old
    $s = Invoke-Widget "user:$new" "start" "exit"
    Assert-Shows $s[1] $new
}

Test-Case "a wallpaper changed during a pause comes back on the next pause" {
    $s = Invoke-Widget "user:$old" "start" "play:$cover1" "pause" "user:$new" "play:$cover1" "pause" "exit"
    Assert-Shows $s[3] $old
    Assert-Cover $s[5]
    Assert-Shows $s[6] $new
}

Test-Case "a wallpaper changed while music plays stays on pause" {
    $s = Invoke-Widget "user:$old" "start" "play:$cover1" "user:$new" "pause" "exit"
    Assert-Shows $s[4] $new
}

Test-Case "a wallpaper changed while music plays comes back after the next track" {
    $s = Invoke-Widget "user:$old" "start" "play:$cover1" "user:$new" "play:$cover2" "pause" "exit"
    Assert-Cover $s[4]
    Assert-Shows $s[5] $new
}

Test-Case "a slideshow or Spotlight picture comes back, although Windows overwrites TranscodedWallpaper" {
    $s = Invoke-Widget "slideshow:$new" "start" "play:$cover1" "pause" "exit"
    Assert-Cover $s[2]
    Assert-Shows $s[3] $new
}

Test-Case "the next slideshow picture replaces the previous backup" {
    Save-Original (Copy-Item -LiteralPath $old -Destination "$appData\Rainmeter\YTMOriginalWallpaper.png" -PassThru).FullName
    $s = Invoke-Widget "slideshow:$new" "start" "play:$cover1" "pause" "slideshow:$newer" "play:$cover2" "pause" "exit"
    Assert-Shows $s[3] $new
    Assert-Shows $s[6] $newer
}

Test-Case "a Spotlight picture comes back even if Windows has deleted its file" {
    $spot = New-Picture "$box\AppData\Local\Packages\MicrosoftWindows.Client.CBS_cw5n1h2txyewy\LocalCache\Microsoft\IrisService\1\spot.jpg" "Teal" "spot"
    $hash = Get-Sha256 $spot
    $s = Invoke-Widget "user:$spot" "start" "play:$cover1" "delete:$spot" "pause" "exit"
    Assert-Shows $s[4] $spot $hash
}

Test-Case "a wallpaper whose file was deleted comes back" {
    Save-Original $old
    $hash = Get-Sha256 $new
    $s = Invoke-Widget "user:$new" "delete:$new" "start" "play:$cover1" "pause" "exit"
    Assert-Shows $s[4] $new $hash
}

Test-Case "a solid color background comes back" {
    Save-Original $old
    $s = Invoke-Widget "color" "start" "play:$cover1" "pause" "play:$cover2" "pause" "exit"
    Assert-Cover $s[2]
    Assert-True ($s[3].Path -eq "" -and $s[5].Path -eq "") "the desktop should have no picture, but it shows '$($s[3].Path)' and '$($s[5].Path)'"
}

Test-Case "a background without a picture comes back, also when a script has set it" {
    Save-Original $old
    $s = Invoke-Widget "clear" "start" "play:$cover1" "pause" "exit"
    Assert-Cover $s[2]
    Assert-True ($s[1].Path -eq "" -and $s[3].Path -eq "") "the desktop should have no picture, but it shows '$($s[1].Path)' and '$($s[3].Path)'"
}

Test-Case "a wallpaper hidden by a remote session is not taken for a solid color" {
    $s = Invoke-Widget "user:$new" "start" "play:$cover1" "pause" "hidden" "play:$cover2" "pause" "exit"
    Assert-Shows $s[6] $new
}

Test-Case "a pause in a remote session that hides the wallpaper removes the cover too" {
    $s = Invoke-Widget "user:$new" "start" "play:$cover1" "hidden" "pause" "exit"
    Assert-Shows $s[4] $new
}

Test-Case "Rainmeter killed while playing, music still on: the wallpaper comes back, never the cover" {
    Save-Original $old
    Invoke-Widget "user:$new" "start" "play:$cover1" "kill" | Out-Null
    $s = Invoke-Widget "play:$cover2" "start" "pause" "exit"
    Assert-Cover $s[1]
    Assert-Shows $s[2] $new
    Assert-True ((Get-SavedOriginal) -eq $new) "the saved wallpaper is '$(Get-SavedOriginal)'"
}

Test-Case "Rainmeter killed while playing, music off: the wallpaper comes back on start" {
    Save-Original $old
    Invoke-Widget "user:$new" "start" "play:$cover1" "kill" | Out-Null
    $s = Invoke-Widget "start" "exit"
    Assert-Shows $s[0] $new
}

Test-Case "Rainmeter killed while playing over a slideshow picture" {
    Invoke-Widget "slideshow:$new" "start" "play:$cover1" "kill" | Out-Null
    $s = Invoke-Widget "play:$cover2" "start" "pause" "exit"
    Assert-Shows $s[2] $new
}

Test-Case "a wallpaper changed after Rainmeter was killed while playing" {
    Invoke-Widget "user:$old" "start" "play:$cover1" "kill" | Out-Null
    $s = Invoke-Widget "user:$new" "start" "play:$cover2" "pause" "exit"
    Assert-Shows $s[1] $new
    Assert-Shows $s[3] $new
}

Test-Case "the cover is not saved as the wallpaper when nothing else is known" {
    Invoke-Widget "user:$new" "start" "play:$cover1" "kill" | Out-Null
    Remove-Item "$appData\Rainmeter\YTMOriginalWallpaper.*"
    Invoke-Widget "play:$cover2" "start" "pause" "exit" | Out-Null
    $saved = Get-SavedOriginal
    Assert-True (-not $saved) "'$saved' was saved as the user's wallpaper"
}

Test-Case "refreshing the skin while music plays" {
    Save-Original $old
    $s = Invoke-Widget "user:$new" "start" "play:$cover1" "refresh" "pause" "exit"
    Assert-Cover $s[3]
    Assert-Shows $s[4] $new
}

Test-Case "closing Rainmeter while music plays brings the wallpaper back" {
    Save-Original $old
    $s = Invoke-Widget "user:$new" "start" "play:$cover1" "exit"
    Assert-Shows $s[3] $new
}

Test-Case "closing Rainmeter keeps a wallpaper changed while music was playing" {
    $s = Invoke-Widget "user:$old" "start" "play:$cover1" "user:$new" "exit"
    Assert-Shows $s[4] $new
}

Test-Case "closing Rainmeter while Windows is still changing the wallpaper" {
    $s = Invoke-Widget "user:$new" "start" "play:$cover1" "slow:3500" "begin:$cover2" "exit" "wait:1500"
    Assert-Shows $s[6] $new
}

Test-Case "refreshing the skin while Windows is still changing the wallpaper" {
    $s = Invoke-Widget "user:$new" "start" "play:$cover1" "slow:3500" "begin:$cover2" "refresh" "wait:1500" "pause" "exit"
    Assert-Cover $s[6]
    Assert-Shows $s[7] $new
}

Test-Case "covers come from WebNowPlaying in the form file://<folder>/<file>" {
    $jpg = New-Picture "$temp\cover.jpg" "Navy" "jpg"
    $s = Invoke-Widget "user:$new" "start" "play:file://$temp/cover1.png" "play:$($jpg.ToUpper())" "pause" "exit"
    Assert-Cover $s[2]
    Assert-Cover $s[3]
}

# One session for all of them: whatever is refused leaves the user's wallpaper on the desktop
function Assert-Refused {
    param([hashtable]$Covers)
    $names = @($Covers.Keys | Sort-Object)
    $steps = @($names | ForEach-Object { "begin:$($Covers[$_])"; "wait:700" })
    $s = Invoke-Widget "user:$new" "start" @steps "play:$cover1" "exit"
    for ($i = 0; $i -lt $names.Count; $i++) {
        $path = $s[3 + 2 * $i].Path
        Assert-True ($path -eq $new) "$($names[$i]): the desktop shows '$path'"
    }
    Assert-Cover $s[2 + 2 * $names.Count] # the plugin still works
}

Test-Case "a path that does not lead to the folder of the covers is not opened" {
    $outside = New-Picture "$box\covers\outside.png" "Red" "outside"
    Assert-Refused @{
        "another folder" = $outside
        "a detour"       = "$temp\..\..\..\covers\outside.png"
        "a detour back"  = "$temp\..\Temp\cover1.png"
        "a device path"  = "\\?\$cover1"
        "a device URI"   = "file:////?/$($cover1.Replace('\', '/'))"
        "another PC"     = "\\localhost\$($cover1.Replace(':', '$'))"
    }
}

Test-Case "a file that is not a cover is not drawn" {
    $bmp = New-Object System.Drawing.Bitmap 320, 200
    $bmp.Save("$temp\bmp.png", [System.Drawing.Imaging.ImageFormat]::Bmp)
    $bmp.Save("$temp\tiff.png", [System.Drawing.Imaging.ImageFormat]::Tiff)
    $bmp.Dispose()
    # A few KB that become 40 million pixels, or a picture that is only very wide
    foreach ($size in (8000, 5000), (8200, 40)) {
        $bmp = New-Object System.Drawing.Bitmap $size[0], $size[1], ([System.Drawing.Imaging.PixelFormat]::Format1bppIndexed)
        $bmp.Save("$temp\$($size[0]).png", [System.Drawing.Imaging.ImageFormat]::Png)
        $bmp.Dispose()
    }
    $file = [IO.File]::OpenWrite((Copy-Item -LiteralPath $cover1 -Destination "$temp\long.png" -PassThru).FullName)
    $file.SetLength(21MB)
    $file.Dispose()
    Assert-Refused @{
        "BMP"             = "$temp\bmp.png"
        "TIFF"            = "$temp\tiff.png"
        "too many pixels" = "$temp\8000.png"
        "too wide"        = "$temp\8200.png"
        "a file of 21 MB" = "$temp\long.png"
    }
}

Test-Case "the menu switch turns the cover off and on again" {
    Save-Original $old
    $s = Invoke-Widget "user:$new" "start" "play:$cover1" "bang:Toggle" "bang:Toggle" "pause" "exit"
    Assert-Shows $s[3] $new
    Assert-Cover $s[4]
    Assert-Shows $s[5] $new
}

Test-Case "WallpaperMode=Off never touches the wallpaper" {
    Save-Original $old
    $s = Invoke-Widget "option:Mode=Off" "user:$new" "play:$cover1" "start" "pause" "stop" "exit"
    foreach ($state in $s[3..6]) { Assert-Shows $state $new }
}

# MovieFolder, MovieMinutes and NextMovie are not used by the public skin, but personal additions in
# Local.inc rely on them
function New-Movies {
    foreach ($i in 1..6) { New-Picture "$movies\movie $i.jpg" "DimGray" "movie $i" | Out-Null }
    New-Picture "$movies\own choice\picture.jpg" "Olive" "own" | Out-Null
}

Test-Case "MovieFolder: pause shows its pictures, NextMovie another one, none is saved" {
    New-Movies
    Save-Original $old
    $s = Invoke-Widget "option:MovieFolder=$movies" "option:MovieMinutes=30" "user:$movies\movie 1.jpg" "start" "play:$cover1" "pause" "bang:NextMovie" "play:$cover2" "pause" "exit"
    foreach ($i in 3, 5, 6, 8) { Assert-True ((Split-Path -Parent $s[$i].Path) -eq $movies) "after '$($s[$i].Step)' the desktop shows '$($s[$i].Path)'" }
    Assert-True ($s[5].Path -ne $s[6].Path) "NextMovie did not change the picture"
    Assert-Cover $s[4]
    Assert-Cover $s[7]
    Assert-True ((Get-SavedOriginal) -eq $old) "the saved wallpaper is '$(Get-SavedOriginal)'"
}

Test-Case "MovieFolder: the wallpaper changed in Windows comes back when the option is removed" {
    New-Movies
    Save-Original $old
    Invoke-Widget "option:MovieFolder=$movies" "user:$new" "start" "play:$cover1" "pause" "exit" | Out-Null
    $s = Invoke-Widget "start" "play:$cover1" "pause" "exit"
    Assert-Shows $s[0] $new
    Assert-Shows $s[2] $new
}

Test-Case "MovieFolder: a picture from a subfolder is the user's own choice" {
    New-Movies
    $own = "$movies\own choice\picture.jpg"
    Invoke-Widget "option:MovieFolder=$movies" "user:$own" "start" "play:$cover1" "pause" "exit" | Out-Null
    Assert-True ((Get-SavedOriginal) -eq $own) "the saved wallpaper is '$(Get-SavedOriginal)'"
}

Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
Write-Output "$($script:count - $script:failures) of $($script:count) tests passed"
if ($script:failures -or -not $script:count) { exit 1 }
