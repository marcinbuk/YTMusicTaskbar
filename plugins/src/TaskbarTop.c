typedef void* HWND;
typedef void* HMODULE;
typedef void* HMONITOR;
typedef void* HANDLE;
typedef void* LPVOID;
typedef int BOOL;
typedef unsigned int UINT;
typedef unsigned int DWORD;
typedef unsigned short WORD;
typedef unsigned char BYTE;
typedef long LONG;
typedef long HRESULT;
typedef long long LONG_PTR;
typedef unsigned long long SIZE_T;
typedef unsigned short WCHAR;
typedef const WCHAR* LPCWSTR;
typedef const char* LPCSTR;

typedef struct {
  LONG left;
  LONG top;
  LONG right;
  LONG bottom;
} RECT;

typedef struct {
  DWORD cbSize;
  RECT rcMonitor;
  RECT rcWork;
  DWORD dwFlags;
} MONITORINFO;

typedef struct {
  DWORD Data1;
  WORD Data2;
  WORD Data3;
  BYTE Data4[8];
} GUID;

typedef struct {
  WORD vt;
  WORD r1;
  WORD r2;
  WORD r3;
  void* ptrVal;
  void* pad;
} VARIANT_X64;

_Static_assert(sizeof(VARIANT_X64) == 24, "VARIANT_X64 must be 24 bytes on x64");

__declspec(dllimport) HMODULE __stdcall GetModuleHandleW(LPCWSTR lpModuleName);
__declspec(dllimport) HMODULE __stdcall LoadLibraryW(LPCWSTR lpLibFileName);
__declspec(dllimport) void* __stdcall GetProcAddress(HMODULE hModule, LPCSTR lpProcName);
__declspec(dllimport) HANDLE __stdcall GetProcessHeap(void);
__declspec(dllimport) void* __stdcall HeapAlloc(HANDLE hHeap, DWORD dwFlags, SIZE_T dwBytes);
__declspec(dllimport) BOOL __stdcall HeapFree(HANDLE hHeap, DWORD dwFlags, void* lpMem);
__declspec(dllimport) HANDLE __stdcall CreateThread(void* sa, SIZE_T stack, DWORD (__stdcall *fn)(void*), void* param, DWORD flags, DWORD* tid);
__declspec(dllimport) BOOL __stdcall CloseHandle(HANDLE h);
__declspec(dllimport) DWORD __stdcall WaitForSingleObject(HANDLE hHandle, DWORD dwMilliseconds);
__declspec(dllimport) void __stdcall Sleep(DWORD dwMilliseconds);

__declspec(dllimport) HWND __stdcall FindWindowW(LPCWSTR lpClassName, LPCWSTR lpWindowName);
__declspec(dllimport) BOOL __stdcall IsWindow(HWND hWnd);
__declspec(dllimport) BOOL __stdcall IsWindowVisible(HWND hWnd);
__declspec(dllimport) HWND __stdcall GetForegroundWindow(void);
__declspec(dllimport) int __stdcall GetClassNameW(HWND hWnd, WCHAR* lpClassName, int nMaxCount);
__declspec(dllimport) HMONITOR __stdcall MonitorFromWindow(HWND hwnd, DWORD dwFlags);
__declspec(dllimport) BOOL __stdcall GetMonitorInfoW(HMONITOR hMonitor, MONITORINFO* lpmi);
__declspec(dllimport) BOOL __stdcall GetWindowRect(HWND hWnd, RECT* lpRect);
__declspec(dllimport) LONG_PTR __stdcall GetWindowLongPtrW(HWND hWnd, int nIndex);
__declspec(dllimport) HWND __stdcall GetWindow(HWND hWnd, UINT uCmd);
__declspec(dllimport) BOOL __stdcall SetWindowPos(HWND hWnd, HWND hWndInsertAfter, int X, int Y, int cx, int cy, UINT uFlags);

typedef LPCWSTR (__stdcall *RmReadStringFn)(void* rm, LPCWSTR option, LPCWSTR defValue, BOOL replaceMeasures);
typedef double (__stdcall *RmReadFormulaFn)(void* rm, LPCWSTR option, double defValue);
typedef void* (__stdcall *RmGetFn)(void* rm, int type);
typedef void (__stdcall *RmExecuteFn)(void* skin, LPCWSTR command);

typedef HRESULT (__stdcall *CoInitExFn)(void* pvReserved, DWORD dwCoInit);
typedef void (__stdcall *CoUninitFn)(void);
typedef HRESULT (__stdcall *CoCreateInstFn)(const GUID* rclsid, void* pUnkOuter, DWORD dwClsContext, const GUID* riid, void** ppv);
typedef WCHAR* (__stdcall *SysAllocStrFn)(const WCHAR* psz);
typedef void (__stdcall *SysFreeStrFn)(WCHAR* bstr);

typedef unsigned long (__stdcall *IUnkReleaseFn)(void* self);
typedef HRESULT (__stdcall *UiaElemFromHwndFn)(void* self, HWND hwnd, void** elem);
typedef HRESULT (__stdcall *UiaCreatePropCondFn)(void* self, int propId, VARIANT_X64 val, void** cond);
typedef HRESULT (__stdcall *UiaFindFirstFn)(void* self, int scope, void* cond, void** found);
typedef HRESULT (__stdcall *UiaGetBoundsFn)(void* self, RECT* rc);

#define RMG_SKIN 1
#define RMG_SKINWINDOWHANDLE 4
#define HEAP_ZERO_MEMORY 0x00000008u
#define GWL_EXSTYLE (-20)
#define WS_EX_TOPMOST 0x00000008LL
#define WS_EX_TRANSPARENT 0x00000020LL
#define WDA_EXCLUDEFROMCAPTURE 0x00000011u
#define PROCESS_QUERY_LIMITED_INFORMATION 0x1000u
#define GW_HWNDPREV 3
#define HWND_TOP ((HWND)0)
#define HWND_TOPMOST ((HWND)(LONG_PTR)-1)
#define HWND_NOTOPMOST ((HWND)(LONG_PTR)-2)
#define SWP_NOSIZE 0x0001u
#define SWP_NOMOVE 0x0002u
#define SWP_NOACTIVATE 0x0010u
#define SWP_NOOWNERZORDER 0x0200u
#define SWP_NOSENDCHANGING 0x0400u
#define ZPOS_FLAGS (SWP_NOMOVE | SWP_NOSIZE | SWP_NOOWNERZORDER | SWP_NOACTIVATE | SWP_NOSENDCHANGING)
#define MONITOR_DEFAULTTOPRIMARY 1u
#define MONITOR_DEFAULTTONEAREST 2u

#define COINIT_MULTITHREADED 0x0u
#define CLSCTX_INPROC_SERVER 0x1u
#define VT_BSTR 8u
#define TreeScope_Descendants 4
#define UIA_NamePropertyId 30005
#define UIA_AutomationIdPropertyId 30011

/* Verified directly from C:\Windows\System32\UIAutomationCore.dll TypeLib */
static const GUID CLSID_CUIAutomation = {
  0xFF48DBA4u, 0x60EFu, 0x4201u, { 0xAA, 0x87, 0x54, 0x10, 0x3E, 0xEF, 0x59, 0x4E }
};
static const GUID IID_IUIAutomation = {
  0x30CBE57Du, 0xD9D0u, 0x452Au, { 0xAB, 0x13, 0x7A, 0xC5, 0xAC, 0x48, 0x25, 0xEE }
};

int _fltused = 0;

static RmReadStringFn pRmReadString = 0;
static RmReadFormulaFn pRmReadFormula = 0;
static RmGetFn pRmGet = 0;
static RmExecuteFn pRmExecute = 0;

static volatile LONG g_startLeftPx = -1; /* relative to taskbar left, physical px; -1 = unknown */
static volatile LONG g_stopUia = 0;
static HANDLE g_uiaThread = (HANDLE)0;
static int g_instCount = 0;

static void com_release(void* obj) {
  if (!obj) return;
  void** vtbl = *(void***)obj;
  ((IUnkReleaseFn)vtbl[2])(obj);
}

static void* uia_find_by_prop(void* uia, void* root, int propId, const WCHAR* text,
                              SysAllocStrFn pAlloc, SysFreeStrFn pFree) {
  void** uiaVtbl = *(void***)uia;
  void** rootVtbl = *(void***)root;
  WCHAR* bstr = pAlloc(text);
  if (!bstr) return (void*)0;
  VARIANT_X64 v;
  v.vt = VT_BSTR;
  v.r1 = 0; v.r2 = 0; v.r3 = 0;
  v.ptrVal = (void*)bstr;
  v.pad = (void*)0;
  void* cond = (void*)0;
  HRESULT hr = ((UiaCreatePropCondFn)uiaVtbl[23])(uia, propId, v, &cond);
  pFree(bstr);
  if (hr != 0 || !cond) return (void*)0;
  void* found = (void*)0;
  hr = ((UiaFindFirstFn)rootVtbl[5])(root, TreeScope_Descendants, cond, &found);
  com_release(cond);
  if (hr != 0) return (void*)0;
  return found;
}

/* Exposed helper for unit tests: find child element bounds inside an HWND by AutomationId or Name */
__declspec(dllexport) int UiaFindChildRect(HWND targetHwnd, LPCWSTR propVal, int useNameProp, RECT* outRect) {
  if (!targetHwnd || !propVal || !outRect) return 0;
  HMODULE hOle = LoadLibraryW(L"ole32.dll");
  HMODULE hAut = LoadLibraryW(L"oleaut32.dll");
  if (!hOle || !hAut) return 0;
  CoInitExFn pCoInit = (CoInitExFn)GetProcAddress(hOle, "CoInitializeEx");
  CoUninitFn pCoUninit = (CoUninitFn)GetProcAddress(hOle, "CoUninitialize");
  CoCreateInstFn pCoCreate = (CoCreateInstFn)GetProcAddress(hOle, "CoCreateInstance");
  SysAllocStrFn pAlloc = (SysAllocStrFn)GetProcAddress(hAut, "SysAllocString");
  SysFreeStrFn pFree = (SysFreeStrFn)GetProcAddress(hAut, "SysFreeString");
  if (!pCoInit || !pCoUninit || !pCoCreate || !pAlloc || !pFree) return 0;

  HRESULT hrInit = pCoInit((void*)0, COINIT_MULTITHREADED);
  void* uia = (void*)0;
  int ok = 0;
  if (pCoCreate(&CLSID_CUIAutomation, (void*)0, CLSCTX_INPROC_SERVER, &IID_IUIAutomation, &uia) == 0 && uia) {
    void** uiaVtbl = *(void***)uia;
    void* root = (void*)0;
    if (((UiaElemFromHwndFn)uiaVtbl[6])(uia, targetHwnd, &root) == 0 && root) {
      int pid = useNameProp ? UIA_NamePropertyId : UIA_AutomationIdPropertyId;
      void* child = uia_find_by_prop(uia, root, pid, propVal, pAlloc, pFree);
      if (child) {
        void** cv = *(void***)child;
        if (((UiaGetBoundsFn)cv[43])(child, outRect) == 0 && outRect->right > outRect->left) {
          ok = 1;
        }
        com_release(child);
      }
      com_release(root);
    }
    com_release(uia);
  }
  if (hrInit == 0 || hrInit == 1) pCoUninit();
  return ok;
}

static DWORD __stdcall uia_thread_fn(void* param) {
  (void)param;
  HMODULE hOle = LoadLibraryW(L"ole32.dll");
  HMODULE hAut = LoadLibraryW(L"oleaut32.dll");
  if (!hOle || !hAut) return 0;
  CoInitExFn pCoInit = (CoInitExFn)GetProcAddress(hOle, "CoInitializeEx");
  CoUninitFn pCoUninit = (CoUninitFn)GetProcAddress(hOle, "CoUninitialize");
  CoCreateInstFn pCoCreate = (CoCreateInstFn)GetProcAddress(hOle, "CoCreateInstance");
  SysAllocStrFn pAlloc = (SysAllocStrFn)GetProcAddress(hAut, "SysAllocString");
  SysFreeStrFn pFree = (SysFreeStrFn)GetProcAddress(hAut, "SysFreeString");
  if (!pCoInit || !pCoUninit || !pCoCreate || !pAlloc || !pFree) return 0;

  HRESULT hrInit = pCoInit((void*)0, COINIT_MULTITHREADED);
  void* uia = (void*)0;
  if (pCoCreate(&CLSID_CUIAutomation, (void*)0, CLSCTX_INPROC_SERVER, &IID_IUIAutomation, &uia) != 0 || !uia) {
    if (hrInit == 0 || hrInit == 1) pCoUninit();
    return 0;
  }

  void** uiaVtbl = *(void***)uia;
  HWND cachedTb = (HWND)0;
  void* startEl = (void*)0;
  int failStreak = 0;

  while (!g_stopUia) {
    HWND tb = FindWindowW(L"Shell_TrayWnd", (LPCWSTR)0);
    if (!tb || !IsWindowVisible(tb)) {
      if (startEl) { com_release(startEl); startEl = (void*)0; }
      cachedTb = (HWND)0;
      g_startLeftPx = -1;
      for (int s = 0; s < 10 && !g_stopUia; s++) Sleep(50);
      continue;
    }

    if (tb != cachedTb || !startEl) {
      if (startEl) { com_release(startEl); startEl = (void*)0; }
      cachedTb = tb;
      void* tbEl = (void*)0;
      if (((UiaElemFromHwndFn)uiaVtbl[6])(uia, tb, &tbEl) == 0 && tbEl) {
        startEl = uia_find_by_prop(uia, tbEl, UIA_AutomationIdPropertyId, L"StartButton", pAlloc, pFree);
        if (!startEl) startEl = uia_find_by_prop(uia, tbEl, UIA_NamePropertyId, L"Start", pAlloc, pFree);
        if (!startEl) startEl = uia_find_by_prop(uia, tbEl, UIA_NamePropertyId, L"Rozpocznij", pAlloc, pFree);
        com_release(tbEl);
      }
    }

    if (startEl) {
      RECT rc, tbRc;
      void** sv = *(void***)startEl;
      if (((UiaGetBoundsFn)sv[43])(startEl, &rc) == 0 && GetWindowRect(tb, &tbRc) && rc.right > rc.left) {
        LONG rel = rc.left - tbRc.left;
        if (rel >= 0 && rel < (tbRc.right - tbRc.left)) {
          g_startLeftPx = rel;
          failStreak = 0;
        }
      } else {
        failStreak++;
        if (failStreak >= 4) {
          com_release(startEl);
          startEl = (void*)0;
          failStreak = 0;
        }
      }
    }
    for (int s = 0; s < 6 && !g_stopUia; s++) Sleep(50);
  }

  if (startEl) com_release(startEl);
  com_release(uia);
  if (hrInit == 0 || hrInit == 1) pCoUninit();
  return 0;
}

static int wcseq(const WCHAR* a, const WCHAR* b) {
  while (*a && *b) {
    if (*a != *b) return 0;
    a++; b++;
  }
  return *a == *b;
}

static int wcsieq(const WCHAR* a, const WCHAR* b) {
  if (!a || !b) return 0;
  while (*a && *b) {
    WCHAR ca = *a, cb = *b;
    if (ca >= L'A' && ca <= L'Z') ca += 32;
    if (cb >= L'A' && cb <= L'Z') cb += 32;
    if (ca != cb) return 0;
    a++; b++;
  }
  return *a == *b;
}

static void wcs_copy(WCHAR* dst, int cap, const WCHAR* src) {
  int i = 0;
  while (src[i] && i < cap - 1) { dst[i] = src[i]; i++; }
  dst[i] = 0;
}

static void wcs_append(WCHAR* dst, int cap, const WCHAR* src) {
  int i = 0;
  while (dst[i] && i < cap - 1) i++;
  int j = 0;
  while (src[j] && i < cap - 1) { dst[i++] = src[j++]; }
  dst[i] = 0;
}

static void wcs_append_int(WCHAR* dst, int cap, int v) {
  WCHAR tmp[16];
  int k = 0;
  if (v < 0) { wcs_append(dst, cap, L"-"); v = -v; }
  if (v == 0) { wcs_append(dst, cap, L"0"); return; }
  while (v > 0 && k < 15) { tmp[k++] = (WCHAR)(L'0' + (v % 10)); v /= 10; }
  WCHAR rev[16];
  for (int i = 0; i < k; i++) rev[i] = tmp[k - 1 - i];
  rev[k] = 0;
  wcs_append(dst, cap, rev);
}

typedef HRESULT (__stdcall *SHQueryUserNotifFn)(int* pquns);
typedef BOOL (__stdcall *IsIconicFn)(HWND hWnd);
typedef DWORD (__stdcall *GetWinThreadPidFn)(HWND hWnd, DWORD* lpdwProcessId);
typedef BOOL (__stdcall *GetWinDispAffFn)(HWND hWnd, DWORD* pdwAffinity);
typedef HANDLE (__stdcall *OpenProcessFn)(DWORD dwDesiredAccess, BOOL bInheritHandle, DWORD dwProcessId);
typedef BOOL (__stdcall *QueryFullProcImgFn)(HANDLE hProcess, DWORD dwFlags, WCHAR* lpExeName, DWORD* lpdwSize);

static SHQueryUserNotifFn pSHQueryQuns = 0;
static IsIconicFn pIsIconic = 0;
static GetWinThreadPidFn pGetWinThreadPid = 0;
static GetWinDispAffFn pGetWinDispAff = 0;
static OpenProcessFn pOpenProcess = 0;
static QueryFullProcImgFn pQueryFullProcImg = 0;
static int g_fsApiInit = 0;

static void ensure_fs_api(void) {
  if (g_fsApiInit) return;
  g_fsApiInit = 1;
  HMODULE hSh = LoadLibraryW(L"shell32.dll");
  if (hSh) pSHQueryQuns = (SHQueryUserNotifFn)GetProcAddress(hSh, "SHQueryUserNotificationState");
  HMODULE hU32 = GetModuleHandleW(L"user32.dll");
  if (hU32) {
    pIsIconic = (IsIconicFn)GetProcAddress(hU32, "IsIconic");
    pGetWinThreadPid = (GetWinThreadPidFn)GetProcAddress(hU32, "GetWindowThreadProcessId");
    pGetWinDispAff = (GetWinDispAffFn)GetProcAddress(hU32, "GetWindowDisplayAffinity");
  }
  HMODULE hK32 = GetModuleHandleW(L"kernel32.dll");
  if (hK32) {
    pOpenProcess = (OpenProcessFn)GetProcAddress(hK32, "OpenProcess");
    pQueryFullProcImg = (QueryFullProcImgFn)GetProcAddress(hK32, "QueryFullProcessImageNameW");
  }
}

static int is_shell_or_desktop(const WCHAR* cls) {
  return wcseq(cls, L"Progman") ||
         wcseq(cls, L"WorkerW") ||
         wcseq(cls, L"Shell_TrayWnd") ||
         wcseq(cls, L"Shell_SecondaryTrayWnd") ||
         wcseq(cls, L"Windows.UI.Core.CoreWindow") ||
         wcseq(cls, L"XamlExplorerHostIslandWindow") ||
         wcseq(cls, L"TaskListThumbnailWnd") ||
         wcseq(cls, L"Shell_InputSwitchTopLevelWindow") ||
         wcseq(cls, L"RainmeterMeterWindow");
}

/* Pure classifier for non-fullscreen shell / screen-capture overlays — exported for unit tests */
__declspec(dllexport) int IsIgnoredFullscreenWindow(LONG_PTR exStyle, DWORD displayAffinity,
                                                    LPCWSTR cls, LPCWSTR exeName) {
  if ((exStyle & WS_EX_TRANSPARENT) != 0) return 1;
  if (displayAffinity == WDA_EXCLUDEFROMCAPTURE) return 1;
  if (cls && cls[0]) {
    if (is_shell_or_desktop(cls) ||
        wcseq(cls, L"SnipOverlayRootWindow") ||
        wcseq(cls, L"RecordingAreaIndicatorWindow") ||
        wcseq(cls, L"ScreenClippingHost") ||
        wcseq(cls, L"CEF-OSC-WIDGET")) {
      return 1;
    }
  }
  if (exeName && exeName[0]) {
    if (wcsieq(exeName, L"snippingtool.exe") ||
        wcsieq(exeName, L"screenclippinghost.exe") ||
        wcsieq(exeName, L"nvidia overlay.exe") ||
        wcsieq(exeName, L"gamebar.exe") ||
        wcsieq(exeName, L"sharex.exe") ||
        wcsieq(exeName, L"lightshot.exe") ||
        wcsieq(exeName, L"greenshot.exe") ||
        wcsieq(exeName, L"screentogif.exe") ||
        wcsieq(exeName, L"amdow.exe")) {
      return 1;
    }
  }
  return 0;
}

static void get_window_exe_basename(HWND hwnd, WCHAR* outBuf, int cap) {
  if (!outBuf || cap <= 0) return;
  outBuf[0] = 0;
  if (!hwnd || !pGetWinThreadPid || !pOpenProcess || !pQueryFullProcImg) return;
  DWORD pid = 0;
  pGetWinThreadPid(hwnd, &pid);
  if (!pid) return;
  HANDLE hProc = pOpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
  if (!hProc) return;
  WCHAR pathBuf[320];
  DWORD len = 320;
  if (pQueryFullProcImg(hProc, 0, pathBuf, &len) && len > 0) {
    if (len >= 320) len = 319;
    pathBuf[len] = 0;
    const WCHAR* base = pathBuf;
    for (DWORD i = 0; i < len; i++) {
      if (pathBuf[i] == L'\\' || pathBuf[i] == L'/') base = pathBuf + i + 1;
    }
    wcs_copy(outBuf, cap, base);
  }
  CloseHandle(hProc);
}

static int is_ignored_hwnd(HWND hwnd) {
  LONG_PTR exStyle = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
  DWORD aff = 0;
  if (pGetWinDispAff) pGetWinDispAff(hwnd, &aff);
  WCHAR cls[64];
  cls[0] = 0;
  GetClassNameW(hwnd, cls, 64);
  WCHAR exe[64];
  get_window_exe_basename(hwnd, exe, 64);
  return IsIgnoredFullscreenWindow(exStyle, aff, cls, exe);
}

static int is_above_in_zorder(HWND target, HWND ref) {
  HWND cur = GetWindow(ref, GW_HWNDPREV);
  int guard = 0;
  while (cur && guard++ < 512) {
    if (cur == target) return 1;
    cur = GetWindow(cur, GW_HWNDPREV);
  }
  return 0;
}

__declspec(dllexport) int IsFullscreenRect(LONG fl, LONG ft, LONG fr, LONG fb,
                                           LONG ml, LONG mt, LONG mr, LONG mb) {
  return (fl <= ml + 2 && ft <= mt + 2 && fr >= mr - 2 && fb >= mb - 2) ? 1 : 0;
}

static int is_quns_fullscreen_on_taskbar_mon(HWND skin, HWND taskbar) {
  ensure_fs_api();
  if (!pSHQueryQuns) return 0;
  int qns = 0;
  if (pSHQueryQuns(&qns) != 0) return 0;
  if (qns == 3) { /* QUNS_RUNNING_D3D_FULL_SCREEN (exclusive fullscreen game) */
    HWND fg = GetForegroundWindow();
    if (fg && fg != skin && fg != taskbar) {
      if (is_ignored_hwnd(fg)) return 0;
      if (taskbar) {
        HMONITOR monTb = MonitorFromWindow(taskbar, MONITOR_DEFAULTTOPRIMARY);
        HMONITOR monFg = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
        if (monFg != monTb) return 0;
      }
    }
    return 1;
  }
  /* QUNS_BUSY (2) is also raised by click-through screen-recording borders such as
     Windows Snipping Tool's RecordingAreaIndicatorWindow even when the active window
     is a normal desktop app. Borderless fullscreen games, videos, and presentations
     are verified directly against the foreground window in is_fullscreen_active(). */
  return 0;
}

static int is_fullscreen_active(HWND skin, HWND taskbar) {
  ensure_fs_api();
  HWND fg = GetForegroundWindow();
  if (!fg || fg == skin || fg == taskbar) return 0;
  if (!IsWindowVisible(fg)) return 0;
  if (pIsIconic && pIsIconic(fg)) return 0;
  if (is_ignored_hwnd(fg)) return 0;

  HMONITOR monTaskbar = MonitorFromWindow(taskbar, MONITOR_DEFAULTTOPRIMARY);
  HMONITOR monFg = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
  if (monFg != monTaskbar) return 0;

  MONITORINFO mi;
  mi.cbSize = sizeof(MONITORINFO);
  RECT fgRect;
  if (!GetMonitorInfoW(monTaskbar, &mi) || !GetWindowRect(fg, &fgRect)) return 0;

  return IsFullscreenRect(fgRect.left, fgRect.top, fgRect.right, fgRect.bottom,
                          mi.rcMonitor.left, mi.rcMonitor.top, mi.rcMonitor.right, mi.rcMonitor.bottom);
}

typedef struct {
  void* skin;
  HWND hwnd;
  int maxTextW;
  int offsetX;
  int gap;
  double cfgScale;
  int lastStage;
  int lastEffTextW;
  int showPip;
  int lastShowPip;
  int hiddenBySpace;
  int hideOnFullscreen;
  int hiddenByFs;
  int wasVisibleBeforeFs;
} MeasureData;

static void set_rm_var(void* skin, LPCWSTR name, int val) {
  WCHAR cmd[128];
  wcs_copy(cmd, 128, L"!SetVariable ");
  wcs_append(cmd, 128, name);
  wcs_append(cmd, 128, L" \"");
  wcs_append_int(cmd, 128, val);
  wcs_append(cmd, 128, L"\"");
  pRmExecute(skin, cmd);
}

/* Pure layout calculator with optional PiP button — exported for unit tests */
__declspec(dllexport) void ComputeTaskbarLayoutPip(int availLogical, int maxTextW, int showPip,
                                                   int* outStage, int* outEffTextW,
                                                   int* outShowText, int* outShowRate, int* outShowPrev,
                                                   int* outB1, int* outB2, int* outDV, int* outB3,
                                                   int* outB4, int* outB5, int* outB6, int* outDV2,
                                                   int* outVB, int* outBP, int* outTW) {
  if (maxTextW < 28) maxTextW = 28;
  int pipExtra = showPip ? 23 : 0;
  int stage = 0, eff = maxTextW, showText = 1, showRate = 1, showPrev = 1;
  int b1 = 91, b2 = 114, dv = 138, b3 = 141, b4 = 164, b5 = 187, b6 = 210, dv2 = 234, vb = 237;
  int bp = showPip ? 260 : -200;
  int tw = 262 + pipExtra;

  if (availLogical >= 211 + pipExtra) {
    /* Stage 0: Full layout (Title + Dislike/Like + Prev/Play/Next/Shuffle + Vol [+ PiP]) */
    stage = 0;
    eff = availLogical - (182 + pipExtra);
    if (eff > maxTextW) eff = maxTextW;
    if (eff < 29) eff = 29;
    showText = 1; showRate = 1; showPrev = 1;
    b1 = 6 + eff + 5;
    b2 = b1 + 23;
    dv = b2 + 24;
    b3 = dv + 3;
    b4 = b3 + 23;
    b5 = b4 + 23;
    b6 = b5 + 23;
    dv2 = b6 + 24;
    vb = dv2 + 3;
    bp = showPip ? (vb + 23) : -200;
    tw = vb + 25 + pipExtra;
  } else if (availLogical >= 138 + pipExtra) {
    /* Stage 1: Compact layout (hides Dislike/Like & Shuffle -> saves 73px!) */
    stage = 1;
    eff = availLogical - (109 + pipExtra);
    if (eff > maxTextW) eff = maxTextW;
    if (eff < 29) eff = 29;
    showText = 1; showRate = 0; showPrev = 1;
    b1 = -200; b2 = -200; dv = -200; b6 = -200;
    b3 = 6 + eff + 5;
    b4 = b3 + 23;
    b5 = b4 + 23;
    dv2 = b5 + 24;
    vb = dv2 + 3;
    bp = showPip ? (vb + 23) : -200;
    tw = vb + 25 + pipExtra;
  } else if (availLogical >= 102 + pipExtra) {
    /* Stage 2: Controls only (Prev/Play/Next + Vol [+ PiP]) */
    stage = 2;
    eff = 0; showText = 0; showRate = 0; showPrev = 1;
    b1 = -200; b2 = -200; dv = -200; b6 = -200;
    b3 = 4; b4 = 27; b5 = 50; dv2 = 74; vb = 77;
    bp = showPip ? 100 : -200;
    tw = 102 + pipExtra;
  } else if (availLogical >= 79) {
    /* Stage 3: Mini controls (Play/Next + Vol [+ PiP if room]) */
    stage = 3;
    eff = 0; showText = 0; showRate = 0; showPrev = 0;
    b1 = -200; b2 = -200; dv = -200; b3 = -200; b6 = -200;
    b4 = 4; b5 = 27; dv2 = 51; vb = 54;
    if (showPip && availLogical >= 102) {
      bp = 77;
      tw = 102;
    } else {
      bp = -200;
      tw = 79;
    }
  } else {
    /* Stage 4: Too narrow (e.g. taskbar left-aligned or 25+ apps) -> hide gracefully */
    stage = 4;
    eff = 0; showText = 0; showRate = 0; showPrev = 0;
    b1 = -200; b2 = -200; dv = -200; b3 = -200; b6 = -200;
    b4 = 4; b5 = 27; dv2 = 51; vb = 54; bp = -200; tw = 79;
  }

  *outStage = stage; *outEffTextW = eff;
  *outShowText = showText; *outShowRate = showRate; *outShowPrev = showPrev;
  *outB1 = b1; *outB2 = b2; *outDV = dv; *outB3 = b3;
  *outB4 = b4; *outB5 = b5; *outB6 = b6; *outDV2 = dv2; *outVB = vb; *outBP = bp; *outTW = tw;
}

/* Backwards-compatible wrapper for existing unit tests */
__declspec(dllexport) void ComputeTaskbarLayout(int availLogical, int maxTextW, int* outStage, int* outEffTextW,
                                                int* outShowText, int* outShowRate, int* outShowPrev,
                                                int* outB1, int* outB2, int* outDV, int* outB3,
                                                int* outB4, int* outB5, int* outB6, int* outDV2, int* outVB, int* outTW) {
  int dummyBp = -200;
  ComputeTaskbarLayoutPip(availLogical, maxTextW, 0, outStage, outEffTextW,
                          outShowText, outShowRate, outShowPrev,
                          outB1, outB2, outDV, outB3, outB4, outB5, outB6, outDV2, outVB, &dummyBp, outTW);
}

static void apply_adaptive_layout(MeasureData* m, HWND taskbar, int allowFallback) {
  if (!m || !m->skin || !pRmExecute) return;
  LONG startPx = g_startLeftPx;
  int avail = 0;
  if (startPx < 0) {
    if (!allowFallback) return;
    avail = m->maxTextW + 250;
  } else {
    double scale = m->cfgScale;
    if (scale <= 0.0) {
      HMONITOR mon = MonitorFromWindow(taskbar, MONITOR_DEFAULTTOPRIMARY);
      MONITORINFO mi;
      mi.cbSize = sizeof(MONITORINFO);
      if (GetMonitorInfoW(mon, &mi)) {
        double tbH = (double)(mi.rcMonitor.bottom - mi.rcWork.bottom);
        if (tbH >= 24.0 && tbH <= 160.0) scale = tbH / 48.0;
      }
      if (scale <= 0.0) scale = 1.0;
    }
    avail = (int)((double)startPx / scale) - m->offsetX - m->gap;
  }

  int stage, eff, showText, showRate, showPrev;
  int b1, b2, dv, b3, b4, b5, b6, dv2, vb, bp, tw;
  ComputeTaskbarLayoutPip(avail, m->maxTextW, m->showPip, &stage, &eff, &showText, &showRate, &showPrev,
                          &b1, &b2, &dv, &b3, &b4, &b5, &b6, &dv2, &vb, &bp, &tw);

  /* Hysteresis: skip tiny +-2px wobble within the same stage unless hitting maxTextW or showPip changed */
  if (m->lastStage == stage && m->lastShowPip == m->showPip) {
    int diff = eff - m->lastEffTextW;
    if (diff < 0) diff = -diff;
    if (diff < 3 && !(eff == m->maxTextW && m->lastEffTextW != m->maxTextW)) {
      return;
    }
  }

  m->lastStage = stage;
  m->lastEffTextW = eff;
  m->lastShowPip = m->showPip;

  if (stage == 4) {
    if (!m->hiddenBySpace) {
      m->hiddenBySpace = 1;
      pRmExecute(m->skin, L"!HideFade");
    }
    return;
  }

  set_rm_var(m->skin, L"EffTextW", eff);
  set_rm_var(m->skin, L"ShowText", showText);
  set_rm_var(m->skin, L"ShowRate", showRate);
  set_rm_var(m->skin, L"ShowPrev", showPrev);
  set_rm_var(m->skin, L"B1", b1);
  set_rm_var(m->skin, L"B2", b2);
  set_rm_var(m->skin, L"DV", dv);
  set_rm_var(m->skin, L"B3", b3);
  set_rm_var(m->skin, L"B4", b4);
  set_rm_var(m->skin, L"B5", b5);
  set_rm_var(m->skin, L"B6", b6);
  set_rm_var(m->skin, L"DV2", dv2);
  set_rm_var(m->skin, L"VB", vb);
  set_rm_var(m->skin, L"BP", bp);
  set_rm_var(m->skin, L"TW", tw);

  pRmExecute(m->skin, L"!UpdateMeasure MeasureSeek");
  pRmExecute(m->skin, L"!UpdateMeasure MeasureProgressW");
  pRmExecute(m->skin, L"!UpdateMeter *");
  pRmExecute(m->skin, L"!Redraw");

  if (m->hiddenBySpace) {
    m->hiddenBySpace = 0;
    pRmExecute(m->skin, L"!ShowFade");
  }
}

BOOL __stdcall DllMain(HMODULE hInst, DWORD reason, LPVOID reserved) {
  (void)hInst; (void)reason; (void)reserved;
  return 1;
}

__declspec(dllexport) void Initialize(void** data, void* rm) {
  *data = (void*)0;
  HMODULE hRm = GetModuleHandleW(L"Rainmeter.dll");
  if (hRm) {
    if (!pRmReadString) pRmReadString = (RmReadStringFn)GetProcAddress(hRm, "RmReadString");
    if (!pRmReadFormula) pRmReadFormula = (RmReadFormulaFn)GetProcAddress(hRm, "RmReadFormula");
    if (!pRmGet) pRmGet = (RmGetFn)GetProcAddress(hRm, "RmGet");
    if (!pRmExecute) pRmExecute = (RmExecuteFn)GetProcAddress(hRm, "RmExecute");
  }
  MeasureData* m = (MeasureData*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(MeasureData));
  if (m) {
    if (pRmGet) {
      m->skin = pRmGet(rm, RMG_SKIN);
      m->hwnd = (HWND)pRmGet(rm, RMG_SKINWINDOWHANDLE);
    }
    m->maxTextW = 80;
    m->offsetX = 2;
    m->gap = 8;
    m->cfgScale = 0.0;
    m->lastStage = -1;
    m->lastEffTextW = -1;
    m->showPip = 0;
    m->lastShowPip = -1;
    m->hideOnFullscreen = 1;
    m->hiddenByFs = 0;
    m->wasVisibleBeforeFs = 1;
    *data = m;
  }
  g_instCount++;
  if (!g_uiaThread) {
    g_stopUia = 0;
    g_uiaThread = CreateThread((void*)0, 0, uia_thread_fn, (void*)0, 0, (DWORD*)0);
  }
}

__declspec(dllexport) void Reload(void* data, void* rm, double* maxValue) {
  (void)maxValue;
  MeasureData* m = (MeasureData*)data;
  if (!m || !pRmReadFormula) return;
  int mw = (int)pRmReadFormula(rm, L"MaxTextW", 80.0);
  if (mw >= 28 && mw <= 400) m->maxTextW = mw;
  m->offsetX = (int)pRmReadFormula(rm, L"OffsetX", 2.0);
  int g = (int)pRmReadFormula(rm, L"Gap", 8.0);
  if (g >= 2 && g <= 40) m->gap = g;
  m->cfgScale = pRmReadFormula(rm, L"Scale", 0.0);
  m->hideOnFullscreen = ((int)pRmReadFormula(rm, L"HideOnFullscreen", 1.0) != 0) ? 1 : 0;
  m->showPip = ((int)pRmReadFormula(rm, L"ShowPip", 0.0) != 0) ? 1 : 0;
  m->lastStage = -1;
  m->lastEffTextW = -1;
  m->lastShowPip = -1;
}

static int wcs_istartswith_tb(const WCHAR* s, const WCHAR* pfx) {
  while (*pfx) {
    WCHAR ca = *s, cb = *pfx;
    if (!ca) return 0;
    if (ca >= L'A' && ca <= L'Z') ca += 32;
    if (cb >= L'A' && cb <= L'Z') cb += 32;
    if (ca != cb) return 0;
    s++; pfx++;
  }
  return 1;
}

__declspec(dllexport) void ExecuteBang(void* data, LPCWSTR args) {
  MeasureData* m = (MeasureData*)data;
  if (!m || !args) return;
  if (wcs_istartswith_tb(args, L"SetShowPip ")) {
    const WCHAR* p = args + 11;
    while (*p == L' ' || *p == L'\t') p++;
    int v = (*p == L'1') ? 1 : 0;
    if (v != m->showPip || m->lastShowPip != v) {
      m->showPip = v;
      m->lastStage = -1;
      m->lastShowPip = -1;
      HWND taskbar = FindWindowW(L"Shell_TrayWnd", (LPCWSTR)0);
      if (taskbar && IsWindowVisible(taskbar) && !m->hiddenByFs) {
        apply_adaptive_layout(m, taskbar, 1);
      }
    }
  }
}

__declspec(dllexport) double Update(void* data) {
  MeasureData* m = (MeasureData*)data;
  if (!m || !m->hwnd || !IsWindow(m->hwnd)) return 0.0;

  HWND taskbar = FindWindowW(L"Shell_TrayWnd", (LPCWSTR)0);
  int tbVisible = (taskbar && IsWindowVisible(taskbar)) ? 1 : 0;

  int wantHideFs = 0;
  if (m->hideOnFullscreen) {
    if (!tbVisible) {
      wantHideFs = 1;
    } else if (is_quns_fullscreen_on_taskbar_mon(m->hwnd, taskbar) || is_fullscreen_active(m->hwnd, taskbar)) {
      wantHideFs = 1;
    }
  }

  if (wantHideFs) {
    if (!m->hiddenByFs) {
      m->wasVisibleBeforeFs = IsWindowVisible(m->hwnd) ? 1 : 0;
      m->hiddenByFs = 1;
      SetWindowPos(m->hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, ZPOS_FLAGS);
      if (pRmExecute && m->skin) {
        pRmExecute(m->skin, L"!Hide");
        pRmExecute(m->skin, L"!DeactivateConfig \"YTMusicTaskbar\\Queue\"");
        pRmExecute(m->skin, L"!DeactivateConfig \"YTMusicTaskbar\\Volume\"");
      }
    } else if (IsWindowVisible(m->hwnd)) {
      m->wasVisibleBeforeFs = 1;
      SetWindowPos(m->hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, ZPOS_FLAGS);
      if (pRmExecute && m->skin) pRmExecute(m->skin, L"!Hide");
    }
    return -1.0;
  }

  if (m->hiddenByFs) {
    m->hiddenByFs = 0;
    if (m->wasVisibleBeforeFs && !m->hiddenBySpace && pRmExecute && m->skin) {
      pRmExecute(m->skin, L"!Show");
    }
  }

  if (!tbVisible) return 0.0;

  /* 1. Dynamically adapt widget width/mode so it NEVER overlaps Windows 11 Start button */
  apply_adaptive_layout(m, taskbar, 0);

  if (!IsWindowVisible(m->hwnd)) return 0.0;

  /* 2. Keep taskbar widget cleanly above Shell_TrayWnd */
  LONG_PTR exStyle = GetWindowLongPtrW(m->hwnd, GWL_EXSTYLE);
  int notTopmost = ((exStyle & WS_EX_TOPMOST) == 0);
  if (notTopmost || is_above_in_zorder(taskbar, m->hwnd)) {
    if (notTopmost) {
      SetWindowPos(m->hwnd, HWND_TOPMOST, 0, 0, 0, 0, ZPOS_FLAGS);
    }
    SetWindowPos(m->hwnd, HWND_TOP, 0, 0, 0, 0, ZPOS_FLAGS);
    if (is_above_in_zorder(taskbar, m->hwnd)) {
      SetWindowPos(m->hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, ZPOS_FLAGS);
      SetWindowPos(m->hwnd, HWND_TOPMOST, 0, 0, 0, 0, ZPOS_FLAGS);
    }
  }
  return (double)g_startLeftPx;
}

__declspec(dllexport) void Finalize(void* data) {
  if (data) HeapFree(GetProcessHeap(), 0, data);
  g_instCount--;
  if (g_instCount <= 0) {
    g_instCount = 0;
    g_stopUia = 1;
    if (g_uiaThread) {
      WaitForSingleObject(g_uiaThread, 2500);
      CloseHandle(g_uiaThread);
      g_uiaThread = (HANDLE)0;
    }
  }
}
