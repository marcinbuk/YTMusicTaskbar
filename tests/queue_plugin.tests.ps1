#Requires -Version 5.1
<#
.SYNOPSIS
    Tests the search in the queue popup (plugins\src\YTMQueue.c): which player is asked, and what
    happens when it cannot answer.
.DESCRIPTION
    Builds QueueSearchHarness.c, which includes the plugin's whole source, and runs it. Rainmeter and
    the running widget are not used. Needs LLVM, like plugins\src\build_plugins.ps1; without it the
    test is skipped.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\tests\queue_plugin.tests.ps1
#>
param([string]$Llvm = "C:\Program Files\LLVM\bin")

$ErrorActionPreference = "Stop"
if (-not (Test-Path "$Llvm\clang.exe")) {
    Write-Host "Queue plugin search tests: skipped, no LLVM in $Llvm"
    exit 0
}

$srcDir = Join-Path (Split-Path -Parent $PSScriptRoot) "plugins\src"
$work = Join-Path ([IO.Path]::GetTempPath()) "ytm-queue-tests-$PID"
New-Item -ItemType Directory -Force -Path $work | Out-Null
try {
    # The harness needs three functions the plugin itself does not use
    Copy-Item "$srcDir\k19_*.def" $work
    Add-Content "$work\k19_k32.def" "`nGetStdHandle`nExitProcess"
    Add-Content "$work\k19_ws2.def" "`ngetsockname"
    $libs = @("k19_k32", "k19_u32", "k19_sh32", "k19_ws2")
    foreach ($l in $libs) {
        & "$Llvm\llvm-dlltool.exe" -m i386:x86-64 -d "$work\$l.def" -l "$work\$l.lib"
        if ($LASTEXITCODE) { throw "llvm-dlltool $l" }
    }
    & "$Llvm\clang.exe" --target=x86_64-pc-windows-msvc -O1 -ffreestanding -fno-builtin -fno-stack-protector -mno-stack-arg-probe -Wall -Wno-unused-function -Wno-missing-field-initializers -I $srcDir -c "$PSScriptRoot\QueueSearchHarness.c" -o "$work\harness.obj"
    if ($LASTEXITCODE) { throw "The test harness did not compile" }
    & "$Llvm\lld-link.exe" /NOLOGO /ENTRY:test_main /NODEFAULTLIB /SUBSYSTEM:CONSOLE "/OUT:$work\harness.exe" "$work\harness.obj" @($libs | ForEach-Object { "$work\$_.lib" })
    if ($LASTEXITCODE) { throw "The test harness did not link" }
    & "$work\harness.exe"
    $code = $LASTEXITCODE
} finally {
    Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}
exit $code
