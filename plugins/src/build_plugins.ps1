#Requires -Version 5.1
<#
.SYNOPSIS
    Builds the native Rainmeter plugins (x64, LLVM clang + lld-link, no CRT).

.DESCRIPTION
    The DLL names come from version.json (components.*), so renaming a plugin needs no new build script:
    change its name in version.json first, then build it.

    Plugin      Source         Output
    queue       YTMQueue.c     plugins\<components.queuePlugin>
    wall        YTMWall.c      plugins\<components.wallPlugin>
    taskbartop  TaskbarTop.c   plugins\<components.topPlugin>
    keyskip     YTMKeySkip.c   plugins\<components.keySkipPlugin>
    hotkeys     YTMHotkeys.c   bridge\YTMHotkeys.exe (a program, not a plugin)

    YTMSeek.dll has no source here and is never rebuilt.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\plugins\src\build_plugins.ps1 -Plugin queue
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\plugins\src\build_plugins.ps1 -Plugin all -OutDir $env:TEMP\ytm-build
#>
param(
    # One or more of: all, queue, wall, taskbartop, keyskip, hotkeys (comma-separated also works with -File)
    [string[]]$Plugin = @("all"),
    # Build somewhere else, e.g. to try a change without replacing the shipped DLLs
    [string]$OutDir = "",
    # Extra clang arguments, e.g. -D defines
    [string[]]$Defs = @(),
    [string]$Llvm = "C:\Program Files\LLVM\bin"
)

$ErrorActionPreference = "Stop"
$srcDir = $PSScriptRoot
$repoRoot = Split-Path -Parent (Split-Path -Parent $srcDir)
$components = (Get-Content (Join-Path $repoRoot "version.json") -Raw | ConvertFrom-Json).components

# There is no __chkstk without the CRT, so every stack frame must stay below one 4 KB page.
$smallFrames = @("-funwind-tables", "-Wframe-larger-than=4000")
$targets = [ordered]@{
    queue      = @{ Src = "YTMQueue.c";   Libs = @("k19_k32", "k19_u32", "k19_sh32", "k19_ws2", "k19_adv", "k19_ip"); Name = $components.queuePlugin; Flags = $smallFrames + @("-Wno-unused-function", "-Wno-missing-field-initializers") }
    wall       = @{ Src = "YTMWall.c";    Libs = @("wk32", "wu32", "wadv", "wgdi");              Name = $components.wallPlugin;    Flags = $smallFrames }
    taskbartop = @{ Src = "TaskbarTop.c"; Libs = @("tk32", "tu32");                              Name = $components.topPlugin;     Flags = $smallFrames }
    keyskip    = @{ Src = "YTMKeySkip.c"; Libs = @("ksk32", "ksu32");                            Name = $components.keySkipPlugin; Flags = $smallFrames }
    hotkeys    = @{ Src = "YTMHotkeys.c"; Libs = @("hk_k32", "hk_u32", "hk_adv", "hk_ws2");    Name = "YTMHotkeys.exe";              Flags = $smallFrames + @("-Wno-unused-function") }
}

$names = @($Plugin | ForEach-Object { $_ -split '[,\s]+' } | Where-Object { $_ })
if ($names -contains "all") { $names = @($targets.Keys) }
foreach ($n in $names) {
    if (-not $targets.Contains($n)) { throw "Unknown plugin '$n'. Use: all, $($targets.Keys -join ', ')" }
}

Push-Location $srcDir
try {
    foreach ($n in $names) {
        $t = $targets[$n]
        if (-not $t.Name) { throw "version.json has no file name for '$n'" }
        $isExe = $t.Name -like "*.exe"
        $dir = if ($OutDir) { $OutDir } elseif ($isExe) { Join-Path $repoRoot "bridge" } else { Join-Path $repoRoot "plugins" }
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
        $out = Join-Path $dir $t.Name

        foreach ($d in $t.Libs) {
            & "$Llvm\llvm-dlltool.exe" -m i386:x86-64 -d "$d.def" -l "$d.lib"
            if ($LASTEXITCODE) { throw "llvm-dlltool $d" }
        }
        $obj = [IO.Path]::ChangeExtension($t.Src, ".obj")
        & "$Llvm\clang.exe" --target=x86_64-pc-windows-msvc -O2 -ffreestanding -fno-builtin -fno-stack-protector -mno-stack-arg-probe -Wall -Wextra @($t.Flags) @Defs -c $t.Src -o $obj
        if ($LASTEXITCODE) { throw "clang $($t.Src)" }

        $libs = @($t.Libs | ForEach-Object { "$_.lib" })
        $kind = @(if ($isExe) { "/ENTRY:WinMainCRTStartup" } else { "/DLL", "/ENTRY:DllMain", "/NOIMPLIB" })
        & "$Llvm\lld-link.exe" /NOLOGO @kind /NODEFAULTLIB /SUBSYSTEM:WINDOWS "/OUT:$out" $obj @libs
        if ($LASTEXITCODE) { throw "lld-link $($t.Name)" }
        Get-Item $out | Select-Object Name, Length
    }
} finally {
    Pop-Location
}
