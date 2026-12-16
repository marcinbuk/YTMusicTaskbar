# Sets the Windows desktop wallpaper slideshow from a wallpaper folder.
# Usage: powershell -ExecutionPolicy Bypass -File set_slideshow.ps1 [-Folder PATH] [-Minutes 30] [-NoShuffle] [-AdvanceOnly]
param(
    [string]$Folder = "",
    [int]$Minutes = 30,
    [switch]$NoShuffle,
    [switch]$AdvanceOnly
)
$ErrorActionPreference = "Stop"
if (-not $Folder) {
    $Folder = Join-Path ([Environment]::GetFolderPath("MyPictures")) "Tapety z watchlisty"
}

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

namespace Tapety {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }

  [ComImport, Guid("B92B56A9-8B55-4E14-9A89-0199BBB6F93B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IDesktopWallpaper {
    void SetWallpaper([MarshalAs(UnmanagedType.LPWStr)] string monitorID, [MarshalAs(UnmanagedType.LPWStr)] string wallpaper);
    [return: MarshalAs(UnmanagedType.LPWStr)] string GetWallpaper([MarshalAs(UnmanagedType.LPWStr)] string monitorID);
    [return: MarshalAs(UnmanagedType.LPWStr)] string GetMonitorDevicePathAt(uint monitorIndex);
    uint GetMonitorDevicePathCount();
    RECT GetMonitorRECT([MarshalAs(UnmanagedType.LPWStr)] string monitorID);
    void SetBackgroundColor(uint color);
    uint GetBackgroundColor();
    void SetPosition(int position);
    int GetPosition();
    void SetSlideshow(IntPtr items);
    IntPtr GetSlideshow();
    void SetSlideshowOptions(int options, uint slideshowTick);
    void GetSlideshowOptions(out int options, out uint slideshowTick);
    void AdvanceSlideshow([MarshalAs(UnmanagedType.LPWStr)] string monitorID, int direction);
    int GetStatus();
    void Enable([MarshalAs(UnmanagedType.Bool)] bool enable);
  }

  public static class Slideshow {
    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, ref Guid riid, out IntPtr ppv);
    [DllImport("shell32.dll", PreserveSig = false)]
    static extern void SHCreateShellItemArrayFromShellItem(IntPtr psi, ref Guid riid, out IntPtr ppv);

    static IDesktopWallpaper Create() {
      return (IDesktopWallpaper)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("C2CF3110-460E-4fc1-B9D0-8A1C0C9CC4BD")));
    }

    public static void Advance() {
      Create().AdvanceSlideshow(null, 0);
    }

    public static void Set(string folder, uint tickMs, bool shuffle) {
      var wp = Create();
      Guid iidItem = new Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe");
      Guid iidArray = new Guid("b63ea76d-1f85-456f-a19c-48159efa858b");
      IntPtr item, arr;
      SHCreateItemFromParsingName(folder, IntPtr.Zero, ref iidItem, out item);
      try {
        SHCreateShellItemArrayFromShellItem(item, ref iidArray, out arr);
        try {
          wp.SetPosition(4); // DWPOS_FILL
          wp.SetSlideshow(arr);
          wp.SetSlideshowOptions(shuffle ? 1 : 0, tickMs);
          wp.AdvanceSlideshow(null, 0);
        } finally { Marshal.Release(arr); }
      } finally { Marshal.Release(item); }
    }
  }
}
"@

if ($AdvanceOnly) {
    [Tapety.Slideshow]::Advance()
    Write-Host "Przełączono na kolejną tapetę."
    exit 0
}

if (-not (Test-Path $Folder)) { throw "Folder nie istnieje: $Folder" }
$count = (Get-ChildItem $Folder -File | Where-Object { $_.Extension -match '^\.(jpg|jpeg|png|webp)$' }).Count
if ($count -eq 0) { throw "W folderze nie ma jeszcze żadnych tapet: $Folder" }

$Folder = (Resolve-Path $Folder).Path
[Tapety.Slideshow]::Set($Folder, [uint32]($Minutes * 60 * 1000), -not $NoShuffle)
Write-Host "Pokaz slajdów ustawiony: $count tapet z '$Folder', zmiana co $Minutes min, losowo: $(-not $NoShuffle)"
