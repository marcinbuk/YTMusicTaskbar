param([string]$Src="YTMKeySkip.c",[string]$Out="..\YTMKeySkip2.dll",[string[]]$Defs=@())
$ErrorActionPreference='Stop'
$L='C:\Program Files\LLVM\bin'
Push-Location $PSScriptRoot
try {
  foreach($d in 'ksk32','ksu32'){
    & "$L\llvm-dlltool.exe" -m i386:x86-64 -d "$d.def" -l "$d.lib"
    if($LASTEXITCODE){throw "dlltool $d"}
  }
  $obj=[IO.Path]::ChangeExtension($Src,'.obj')
  # There is no __chkstk without the CRT, so every stack frame must stay below one 4 KB page.
  & "$L\clang.exe" --target=x86_64-pc-windows-msvc -O2 -ffreestanding -fno-builtin -fno-stack-protector -mno-stack-arg-probe -funwind-tables -Wall -Wextra -Wframe-larger-than=4000 @Defs -c $Src -o $obj
  if($LASTEXITCODE){throw 'clang'}
  & "$L\lld-link.exe" /NOLOGO /DLL /ENTRY:DllMain /NODEFAULTLIB /SUBSYSTEM:WINDOWS /NOIMPLIB /OUT:$Out $obj ksk32.lib ksu32.lib
  if($LASTEXITCODE){throw 'lld-link'}
  Get-Item $Out | Select-Object Name,Length
} finally { Pop-Location }
