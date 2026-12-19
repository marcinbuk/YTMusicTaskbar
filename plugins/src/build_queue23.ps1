param([string]$Src="YTMQueue22.c",[string]$Out="..\YTMQueue23.dll",[string[]]$Defs=@())
$ErrorActionPreference='Stop'
$L='C:\Program Files\LLVM\bin'
Push-Location $PSScriptRoot
try {
  foreach($d in 'k19_k32','k19_u32','k19_sh32','k19_ws2'){
    & "$L\llvm-dlltool.exe" -m i386:x86-64 -d "$d.def" -l "$d.lib"
    if($LASTEXITCODE){throw "dlltool $d"}
  }
  $obj=[IO.Path]::ChangeExtension($Src,'.obj')
  & "$L\clang.exe" --target=x86_64-pc-windows-msvc -O2 -ffreestanding -fno-builtin -fno-stack-protector -mno-stack-arg-probe -Wall -Wextra -Wno-unused-function -Wno-missing-field-initializers @Defs -c $Src -o $obj
  if($LASTEXITCODE){throw 'clang'}
  & "$L\lld-link.exe" /NOLOGO /DLL /ENTRY:DllMain /NODEFAULTLIB /SUBSYSTEM:WINDOWS /NOIMPLIB /OUT:$Out $obj k19_k32.lib k19_u32.lib k19_sh32.lib k19_ws2.lib
  if($LASTEXITCODE){throw 'lld-link'}
  Get-Item $Out | Select-Object Name,Length
} finally { Pop-Location }
