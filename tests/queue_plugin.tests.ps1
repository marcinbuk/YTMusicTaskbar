#Requires -Version 5.1
<#
.SYNOPSIS
    Tests the queue plugin (plugins\src\YTMQueue.c): the search in the popup, and who may connect to its ports.
.DESCRIPTION
    Builds two programs that include the plugin's whole source and runs them: QueueSearchHarness.c (which player is
    asked, and what happens when it cannot answer) and QueueServerHarness.c with queue_server.mjs (signatures, web
    pages, slow visitors, closing). Rainmeter and the running widget are not used. Needs LLVM, like
    plugins\src\build_plugins.ps1; without it the test is skipped. The second part needs Node.js as well.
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
    # The harnesses need three functions the plugin itself does not use
    Copy-Item "$srcDir\k19_*.def" $work
    Add-Content "$work\k19_k32.def" "`nGetStdHandle`nExitProcess"
    Add-Content "$work\k19_ws2.def" "`ngetsockname"
    $libs = @(Get-ChildItem "$work\k19_*.def" | ForEach-Object { $_.BaseName })
    foreach ($l in $libs) {
        & "$Llvm\llvm-dlltool.exe" -m i386:x86-64 -d "$work\$l.def" -l "$work\$l.lib"
        if ($LASTEXITCODE) { throw "llvm-dlltool $l" }
    }
    foreach ($harness in "QueueSearchHarness", "QueueServerHarness") {
        & "$Llvm\clang.exe" --target=x86_64-pc-windows-msvc -O1 -ffreestanding -fno-builtin -fno-stack-protector -mno-stack-arg-probe -Wall -Wno-unused-function -Wno-missing-field-initializers -I $srcDir -c "$PSScriptRoot\$harness.c" -o "$work\$harness.obj"
        if ($LASTEXITCODE) { throw "$harness did not compile" }
        & "$Llvm\lld-link.exe" /NOLOGO /ENTRY:test_main /NODEFAULTLIB /SUBSYSTEM:CONSOLE "/OUT:$work\$harness.exe" "$work\$harness.obj" @($libs | ForEach-Object { "$work\$_.lib" })
        if ($LASTEXITCODE) { throw "$harness did not link" }
    }
    & "$work\QueueSearchHarness.exe"
    $code = $LASTEXITCODE
    if (Get-Command node -ErrorAction SilentlyContinue) {
        $env:YTM_QUEUE_SERVER = "$work\QueueServerHarness.exe"
        & node --test "$PSScriptRoot\queue_server.mjs"
        if ($LASTEXITCODE) { $code = 1 }
    } else {
        Write-Host "Queue plugin server tests: skipped, no Node.js"
    }
} finally {
    Remove-Item Env:YTM_QUEUE_SERVER -ErrorAction SilentlyContinue
    Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}
exit $code
