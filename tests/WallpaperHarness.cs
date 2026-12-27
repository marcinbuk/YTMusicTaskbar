// Runs the real YTMWall*.dll outside Rainmeter, against a simulated Windows desktop.
//
// SystemParametersInfoW, the registry lookup and the Rainmeter API are replaced in the import table of
// the loaded DLL, so the real wallpaper is never read or changed. Files written by the plugin go to
// %APPDATA% and %TEMP%; the harness refuses to run unless both point inside the sandbox folder.
//
// Usage: WallpaperHarness.exe <sandbox dir> <plugin dll> <step> [<step> ...]
//
//   user:<file>         the user picks this picture in Windows Settings
//   slideshow:<file>    Windows shows this picture itself (slideshow, Spotlight): the wallpaper path is
//                       ...\Themes\TranscodedWallpaper, which every later change overwrites
//   color               the user picks a solid color background in Windows Settings
//   clear               a script removes the wallpaper, so Settings does not know about the solid color
//   hidden              a remote session that does not show the wallpaper: its path is empty for
//                       programs, but stays in the registry
//   delete:<file>       the file disappears from the disk
//   option:<Name>=<V>   sets an option of the measure (MovieFolder, Mode, ...)
//   start               Rainmeter loads the skin
//   play:<cover>        a track with this cover is playing (also before "start": music is already on)
//   begin:<cover>       the same, but nobody waits until the cover is on the desktop
//   slow:<ms>           the next time that the plugin changes the wallpaper, Windows needs so long for it
//   pause | stop        playback is paused | nothing is playing
//   bang:<command>      !CommandMeasure with this command
//   wait:<ms>           time passes
//   refresh             the skin is refreshed (Finalize, unload, load, Initialize)
//   exit                Rainmeter closes normally
//   kill                Rainmeter dies without Finalize (taskkill /F, crash, power loss)
//
// After every step one line is printed: <step> TAB <wallpaper path> TAB <SHA-256 of the visible image>

using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Threading;

static class WallpaperHarness
{
    const uint SPI_SETDESKWALLPAPER = 0x0014, SPI_GETDESKWALLPAPER = 0x0073;
    static readonly IntPtr FakeRainmeter = new IntPtr(0x5259544D);
    static readonly IntPtr FakeRm = new IntPtr(0x1000), FakeSkin = new IntPtr(0x2000);

    [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr LoadLibraryW(string name);
    [DllImport("kernel32", SetLastError = true)] static extern bool FreeLibrary(IntPtr module);
    [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Ansi)] static extern IntPtr GetProcAddress(IntPtr module, string name);
    [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr GetModuleHandleW(string name);
    [DllImport("kernel32", SetLastError = true)] static extern bool VirtualProtect(IntPtr address, IntPtr size, uint protect, out uint old);
    [DllImport("kernel32")] static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32")] static extern bool TerminateProcess(IntPtr process, uint exitCode);

    delegate int SpiFn(uint action, uint uiParam, IntPtr pvParam, uint winIni);
    delegate int RegGetValueFn(IntPtr key, IntPtr subKey, IntPtr value, uint flags, IntPtr type, IntPtr data, IntPtr size);
    delegate IntPtr GetModuleHandleFn(IntPtr name);
    delegate IntPtr GetProcAddressFn(IntPtr module, IntPtr name);
    delegate IntPtr RmReadStringFn(IntPtr rm, IntPtr option, IntPtr defValue, int replaceMeasures);
    delegate IntPtr RmGetFn(IntPtr rm, int type);
    delegate void RmExecuteFn(IntPtr skin, IntPtr command);

    delegate void InitializeFn(out IntPtr data, IntPtr rm);
    delegate void ReloadFn(IntPtr data, IntPtr rm, ref double maxValue);
    delegate double UpdateFn(IntPtr data);
    delegate void ExecuteBangFn(IntPtr data, [MarshalAs(UnmanagedType.LPWStr)] string args);
    delegate void FinalizeFn(IntPtr data);

    static readonly List<Delegate> KeepAlive = new List<Delegate>();
    static readonly object Gate = new object();
    static readonly Dictionary<string, string> Options = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
    static readonly Dictionary<string, IntPtr> Strings = new Dictionary<string, IntPtr>();

    static string sandbox, pluginPath, transcoded, stateFile, visibleFile;
    static int setCalls, slowMs;

    static IntPtr module, measure;
    static ReloadFn reload;
    static UpdateFn update;
    static ExecuteBangFn bang;
    static FinalizeFn finalize;

    // ---- simulated desktop, kept in files so that it survives a killed process ----

    // Path that Windows reports, background type, path in the registry
    static string[] Desktop { get { return File.ReadAllLines(stateFile); } }
    static string WallpaperPath { get { return Desktop[0]; } }

    static void SetDesktop(string path, int backgroundType, string image, string registryPath = null)
    {
        File.WriteAllText(stateFile, path + "\n" + backgroundType + "\n" + (registryPath ?? path) + "\n");
        if (image == null) { File.Delete(visibleFile); return; }
        byte[] bytes = File.ReadAllBytes(image);
        File.WriteAllBytes(visibleFile, bytes);
        // Windows keeps its own copy of whatever is on the desktop in this one file
        File.WriteAllBytes(transcoded, bytes);
    }

    static string VisibleHash()
    {
        if (!File.Exists(visibleFile)) return "none";
        using (SHA256 sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(File.ReadAllBytes(visibleFile))).Replace("-", "");
    }

    static int FakeSpi(uint action, uint uiParam, IntPtr pvParam, uint winIni)
    {
        if (action == SPI_SETDESKWALLPAPER) Thread.Sleep(Interlocked.Exchange(ref slowMs, 0));
        lock (Gate)
        {
            if (action == SPI_GETDESKWALLPAPER)
            {
                string path = WallpaperPath;
                if (path.Length + 1 > uiParam) return 0;
                Marshal.Copy((path + "\0").ToCharArray(), 0, pvParam, path.Length + 1);
                return 1;
            }
            if (action == SPI_SETDESKWALLPAPER)
            {
                string path = pvParam == IntPtr.Zero ? "" : Marshal.PtrToStringUni(pvParam);
                if (path.Length > 0 && !File.Exists(path)) return 0;
                // The worst case for the plugin: the background type does not go back to "solid color" by itself
                SetDesktop(path, 0, path.Length > 0 ? path : null);
                setCalls++;
                return 1;
            }
            return 0;
        }
    }

    static int FakeRegGetValue(IntPtr key, IntPtr subKey, IntPtr value, uint flags, IntPtr type, IntPtr data, IntPtr size)
    {
        lock (Gate)
        {
            switch (Marshal.PtrToStringUni(subKey) + "\\" + Marshal.PtrToStringUni(value))
            {
                case @"Software\Microsoft\Windows\CurrentVersion\Explorer\Wallpapers\BackgroundType":
                    Marshal.WriteInt32(data, int.Parse(Desktop[1]));
                    Marshal.WriteInt32(size, 4);
                    return 0;
                case @"Control Panel\Desktop\Wallpaper":
                    char[] text = (Desktop[2] + "\0").ToCharArray();
                    if (text.Length * 2 > Marshal.ReadInt32(size)) return 234; // ERROR_MORE_DATA
                    Marshal.Copy(text, 0, data, text.Length);
                    Marshal.WriteInt32(size, text.Length * 2);
                    return 0;
                default:
                    return 2; // ERROR_FILE_NOT_FOUND
            }
        }
    }

    // ---- simulated Rainmeter API ----

    static IntPtr NativeString(string s)
    {
        lock (Strings)
        {
            IntPtr p;
            if (!Strings.TryGetValue(s, out p)) { p = Marshal.StringToHGlobalUni(s); Strings[s] = p; }
            return p;
        }
    }

    static IntPtr FakeRmReadString(IntPtr rm, IntPtr option, IntPtr defValue, int replaceMeasures)
    {
        string v;
        return Options.TryGetValue(Marshal.PtrToStringUni(option), out v) ? NativeString(v) : defValue;
    }

    static IntPtr FakeGetModuleHandle(IntPtr name)
    {
        string n = name == IntPtr.Zero ? null : Marshal.PtrToStringUni(name);
        return string.Equals(n, "Rainmeter.dll", StringComparison.OrdinalIgnoreCase) ? FakeRainmeter : GetModuleHandleW(n);
    }

    static IntPtr rmReadString, rmGet, rmExecute, spi, regGetValue, getModuleHandle, getProcAddress;

    static IntPtr FakeGetProcAddress(IntPtr mod, IntPtr name)
    {
        string n = Marshal.PtrToStringAnsi(name);
        if (n == "SystemParametersInfoW") return spi;
        if (mod != FakeRainmeter) return GetProcAddress(mod, n);
        if (n == "RmReadString") return rmReadString;
        if (n == "RmGet") return rmGet;
        if (n == "RmExecute") return rmExecute;
        return IntPtr.Zero;
    }

    static IntPtr Native(Delegate d) { KeepAlive.Add(d); return Marshal.GetFunctionPointerForDelegate(d); }

    // ---- loading the plugin ----

    static bool ReplaceImport(string function, IntPtr replacement)
    {
        long b = module.ToInt64();
        IntPtr nt = new IntPtr(b + Marshal.ReadInt32(module, 0x3C));
        int importRva = Marshal.ReadInt32(nt, 24 + 112 + 8);
        for (IntPtr d = new IntPtr(b + importRva); Marshal.ReadInt32(d, 12) != 0; d = new IntPtr(d.ToInt64() + 20))
        {
            int names = Marshal.ReadInt32(d, 0), slots = Marshal.ReadInt32(d, 16);
            if (names == 0) names = slots;
            for (int i = 0; ; i++)
            {
                long thunk = Marshal.ReadInt64(new IntPtr(b + names + i * 8L));
                if (thunk == 0) break;
                if (thunk < 0 || Marshal.PtrToStringAnsi(new IntPtr(b + thunk + 2)) != function) continue;
                IntPtr slot = new IntPtr(b + slots + i * 8L);
                uint old;
                if (!VirtualProtect(slot, new IntPtr(8), 4, out old)) throw new Exception("VirtualProtect failed");
                Marshal.WriteIntPtr(slot, replacement);
                VirtualProtect(slot, new IntPtr(8), old, out old);
                return true;
            }
        }
        return false;
    }

    static T Export<T>(string name) where T : class
    {
        IntPtr p = GetProcAddress(module, name);
        if (p == IntPtr.Zero) throw new Exception("The plugin does not export " + name);
        return (T)(object)Marshal.GetDelegateForFunctionPointer(p, typeof(T));
    }

    static void Start()
    {
        module = LoadLibraryW(pluginPath);
        if (module == IntPtr.Zero) throw new Exception("Cannot load " + pluginPath + ", error " + Marshal.GetLastWin32Error());
        // Without these replacements the plugin would change the real desktop, so they must succeed
        if (!ReplaceImport("SystemParametersInfoW", spi) || !ReplaceImport("GetProcAddress", getProcAddress) ||
            !ReplaceImport("GetModuleHandleW", getModuleHandle)) throw new Exception("Cannot isolate the plugin from the real desktop");
        ReplaceImport("RegGetValueW", regGetValue);

        reload = Export<ReloadFn>("Reload");
        update = Export<UpdateFn>("Update");
        bang = Export<ExecuteBangFn>("ExecuteBang");
        finalize = Export<FinalizeFn>("Finalize");
        Export<InitializeFn>("Initialize")(out measure, FakeRm);
    }

    static void Unload()
    {
        finalize(measure);
        FreeLibrary(module);
        module = IntPtr.Zero;
    }

    static void Exit()
    {
        if (module == IntPtr.Zero) return;
        Unload();
        // A plugin that is still busy unloads itself later
        for (DateTime end = DateTime.UtcNow.AddSeconds(15); GetModuleHandleW(Path.GetFileName(pluginPath)) != IntPtr.Zero; Thread.Sleep(20))
            if (DateTime.UtcNow > end) throw new Exception("The plugin was not unloaded");
    }

    // One skin update, like Rainmeter with DynamicVariables=1
    static void Tick()
    {
        double max = 0;
        reload(measure, FakeRm, ref max);
        update(measure);
        Thread.Sleep(15);
    }

    static void Run(int ms)
    {
        if (module == IntPtr.Zero) { Thread.Sleep(ms); return; }
        for (DateTime end = DateTime.UtcNow.AddMilliseconds(ms); DateTime.UtcNow < end; ) Tick();
    }

    // While music plays, waits until the plugin has put its cover on the desktop
    static void Settle()
    {
        if (Options["State"] != "1" || Options["Mode"] == "Off") { Run(600); return; }
        int before = setCalls;
        for (DateTime end = DateTime.UtcNow.AddSeconds(15); setCalls == before || WallpaperPath.IndexOf("YTMAlbumWallpaper_") < 0; Tick())
            if (DateTime.UtcNow > end) throw new Exception("The cover never appeared on the desktop");
        Run(200);
    }

    static void Player(string state, string title, string cover)
    {
        Options["State"] = state; Options["Title"] = title; Options["CoverPath"] = cover;
    }

    static void Step(string step)
    {
        int colon = step.IndexOf(':');
        string verb = colon < 0 ? step : step.Substring(0, colon), arg = colon < 0 ? "" : step.Substring(colon + 1);
        switch (verb)
        {
            case "user": lock (Gate) SetDesktop(arg, 0, arg); break;
            case "slideshow": lock (Gate) SetDesktop(transcoded, 2, arg); break;
            case "color": lock (Gate) SetDesktop("", 1, null); break;
            case "clear": lock (Gate) SetDesktop("", 0, null); break;
            case "hidden": lock (Gate) SetDesktop("", int.Parse(Desktop[1]), null, WallpaperPath); break;
            case "delete": File.Delete(arg); break;
            case "option": Options[arg.Substring(0, arg.IndexOf('='))] = arg.Substring(arg.IndexOf('=') + 1); break;
            case "start": Start(); Settle(); break;
            case "play":
                Player("1", Path.GetFileNameWithoutExtension(arg), arg);
                if (module != IntPtr.Zero) Settle();
                break;
            case "begin": Player("1", Path.GetFileNameWithoutExtension(arg), arg); Run(700); break;
            case "slow": slowMs = int.Parse(arg); break;
            case "pause": Options["State"] = "2"; Run(700); break;
            case "stop": Player("0", "", ""); Run(1500); break;
            case "bang": bang(measure, arg); Run(700); break;
            case "wait": Run(int.Parse(arg)); break;
            case "refresh": Unload(); Start(); Settle(); break;
            case "exit": Exit(); break;
            case "kill": Console.Out.Flush(); TerminateProcess(GetCurrentProcess(), 0); break;
            default: throw new Exception("Unknown step " + step);
        }
        Console.WriteLine(step + "\t" + WallpaperPath + "\t" + VisibleHash());
    }

    static void RequireInsideSandbox(string variable)
    {
        string v = Environment.GetEnvironmentVariable(variable) ?? "";
        if (!Path.GetFullPath(v + "\\").StartsWith(sandbox + "\\", StringComparison.OrdinalIgnoreCase))
            throw new Exception(variable + " is outside the sandbox: " + v);
    }

    static int Main(string[] args)
    {
        try
        {
            Console.OutputEncoding = new System.Text.UTF8Encoding(false);
            sandbox = Path.GetFullPath(args[0]).TrimEnd('\\');
            pluginPath = Path.GetFullPath(args[1]);
            foreach (string v in new[] { "APPDATA", "TEMP", "TMP" }) RequireInsideSandbox(v);
            transcoded = Path.Combine(Environment.GetEnvironmentVariable("APPDATA"), @"Microsoft\Windows\Themes\TranscodedWallpaper");
            stateFile = Path.Combine(sandbox, "desktop.txt");
            visibleFile = Path.Combine(sandbox, "visible.img");
            if (!File.Exists(stateFile)) SetDesktop("", 1, null);

            spi = Native(new SpiFn(FakeSpi));
            regGetValue = Native(new RegGetValueFn(FakeRegGetValue));
            getModuleHandle = Native(new GetModuleHandleFn(FakeGetModuleHandle));
            getProcAddress = Native(new GetProcAddressFn(FakeGetProcAddress));
            rmReadString = Native(new RmReadStringFn(FakeRmReadString));
            rmGet = Native(new RmGetFn(delegate { return FakeSkin; }));
            rmExecute = Native(new RmExecuteFn(delegate { }));

            Options["Mode"] = "Ambient";
            Options["RestoreDelayMs"] = "100";
            Options["MovieMinutes"] = "0";
            Player("0", "", "");
            for (int i = 2; i < args.Length; i++) Step(args[i]);
            Exit();
            return 0;
        }
        catch (Exception e)
        {
            Console.Error.WriteLine(e.Message);
            return 1;
        }
    }
}
