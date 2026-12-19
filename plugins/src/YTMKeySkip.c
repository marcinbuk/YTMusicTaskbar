typedef void* HWND;
typedef void* HMODULE;
typedef void* HINSTANCE;
typedef void* HICON;
typedef void* HCURSOR;
typedef void* HBRUSH;
typedef void* HMENU;
typedef void* HANDLE;
typedef void* LPVOID;
typedef int BOOL;
typedef unsigned int UINT;
typedef unsigned int DWORD;
typedef unsigned long long ULONGLONG;
typedef unsigned short WORD;
typedef unsigned char BYTE;
typedef long LONG;
typedef long long LONG_PTR;
typedef unsigned long long UINT_PTR;
typedef unsigned long long SIZE_T;
typedef unsigned short WCHAR;
typedef const WCHAR* LPCWSTR;
typedef const char* LPCSTR;

typedef LONG_PTR (__stdcall *WNDPROC)(HWND, UINT, UINT_PTR, LONG_PTR);

typedef struct { LONG x; LONG y; } POINT;

typedef struct {
  UINT cbSize;
  UINT style;
  WNDPROC lpfnWndProc;
  int cbClsExtra;
  int cbWndExtra;
  HINSTANCE hInstance;
  HICON hIcon;
  HCURSOR hCursor;
  HBRUSH hbrBackground;
  LPCWSTR lpszMenuName;
  LPCWSTR lpszClassName;
  HICON hIconSm;
} WNDCLASSEXW;
_Static_assert(sizeof(WNDCLASSEXW) == 80, "WNDCLASSEXW == 80");

typedef struct {
  HWND hwnd;
  UINT message;
  UINT_PTR wParam;
  LONG_PTR lParam;
  DWORD time;
  POINT pt;
} MSG;
_Static_assert(sizeof(MSG) == 48, "MSG == 48");

typedef struct {
  void* DebugInfo;
  long LockCount;
  long RecursionCount;
  HANDLE OwningThread;
  HANDLE LockSemaphore;
  UINT_PTR SpinCount;
} CRITICAL_SECTION;

typedef struct {
  WORD usUsagePage;
  WORD usUsage;
  DWORD dwFlags;
  HWND hwndTarget;
} RAWINPUTDEVICE;
_Static_assert(sizeof(RAWINPUTDEVICE) == 16, "RAWINPUTDEVICE == 16");

typedef struct {
  DWORD dwType;
  DWORD dwSize;
  HANDLE hDevice;
  UINT_PTR wParam;
} RAWINPUTHEADER;
_Static_assert(sizeof(RAWINPUTHEADER) == 24, "RAWINPUTHEADER == 24");

typedef struct {
  WORD MakeCode;
  WORD Flags;
  WORD Reserved;
  WORD VKey;
  UINT Message;
  DWORD ExtraInformation;
} RAWKEYBOARD;
_Static_assert(sizeof(RAWKEYBOARD) == 16, "RAWKEYBOARD == 16");

__declspec(dllimport) HMODULE __stdcall GetModuleHandleW(LPCWSTR lpModuleName);
__declspec(dllimport) void* __stdcall GetProcAddress(HMODULE hModule, LPCSTR lpProcName);
__declspec(dllimport) HANDLE __stdcall GetProcessHeap(void);
__declspec(dllimport) void* __stdcall HeapAlloc(HANDLE hHeap, DWORD dwFlags, SIZE_T dwBytes);
__declspec(dllimport) BOOL __stdcall HeapFree(HANDLE hHeap, DWORD dwFlags, void* lpMem);
__declspec(dllimport) void __stdcall InitializeCriticalSection(CRITICAL_SECTION* lpCS);
__declspec(dllimport) void __stdcall DeleteCriticalSection(CRITICAL_SECTION* lpCS);
__declspec(dllimport) void __stdcall EnterCriticalSection(CRITICAL_SECTION* lpCS);
__declspec(dllimport) void __stdcall LeaveCriticalSection(CRITICAL_SECTION* lpCS);
__declspec(dllimport) HANDLE __stdcall CreateThread(void* sa, SIZE_T stack, DWORD (__stdcall *fn)(void*), void* param, DWORD flags, DWORD* tid);
__declspec(dllimport) BOOL __stdcall CloseHandle(HANDLE h);
__declspec(dllimport) DWORD __stdcall WaitForSingleObject(HANDLE hHandle, DWORD dwMilliseconds);
__declspec(dllimport) ULONGLONG __stdcall GetTickCount64(void);

__declspec(dllimport) WORD __stdcall RegisterClassExW(const WNDCLASSEXW* wcx);
__declspec(dllimport) BOOL __stdcall UnregisterClassW(LPCWSTR lpClassName, HINSTANCE hInstance);
__declspec(dllimport) HWND __stdcall CreateWindowExW(DWORD dwExStyle, LPCWSTR lpClassName, LPCWSTR lpWindowName, DWORD dwStyle, int X, int Y, int nWidth, int nHeight, HWND hWndParent, HMENU hMenu, HINSTANCE hInstance, LPVOID lpParam);
__declspec(dllimport) BOOL __stdcall DestroyWindow(HWND hWnd);
__declspec(dllimport) LONG_PTR __stdcall DefWindowProcW(HWND hWnd, UINT Msg, UINT_PTR wParam, LONG_PTR lParam);
__declspec(dllimport) BOOL __stdcall GetMessageW(MSG* lpMsg, HWND hWnd, UINT wMsgFilterMin, UINT wMsgFilterMax);
__declspec(dllimport) BOOL __stdcall TranslateMessage(const MSG* lpMsg);
__declspec(dllimport) LONG_PTR __stdcall DispatchMessageW(const MSG* lpMsg);
__declspec(dllimport) BOOL __stdcall PostMessageW(HWND hWnd, UINT Msg, UINT_PTR wParam, LONG_PTR lParam);
__declspec(dllimport) void __stdcall PostQuitMessage(int nExitCode);
__declspec(dllimport) UINT_PTR __stdcall SetTimer(HWND hWnd, UINT_PTR nIDEvent, UINT uElapse, void* lpTimerFunc);
__declspec(dllimport) BOOL __stdcall KillTimer(HWND hWnd, UINT_PTR uIDEvent);
__declspec(dllimport) BOOL __stdcall RegisterRawInputDevices(const RAWINPUTDEVICE* pRawInputDevices, UINT uiNumDevices, UINT cbSize);
__declspec(dllimport) UINT __stdcall GetRawInputData(HANDLE hRawInput, UINT uiCommand, LPVOID pData, UINT* pcbSize, UINT cbSizeHeader);
__declspec(dllimport) short __stdcall GetAsyncKeyState(int vKey);

typedef LPCWSTR (__stdcall *RmReadStringFn)(void* rm, LPCWSTR option, LPCWSTR defValue, BOOL replaceMeasures);
typedef double (__stdcall *RmReadFormulaFn)(void* rm, LPCWSTR option, double defValue);
typedef void* (__stdcall *RmGetFn)(void* rm, int type);
typedef void (__stdcall *RmExecuteFn)(void* skin, LPCWSTR command);

#define RMG_SKIN 1
#define HEAP_ZERO_MEMORY 0x00000008u
#define HWND_MESSAGE ((HWND)(LONG_PTR)-3)
#define WM_DESTROY 0x0002u
#define WM_INPUT 0x00FFu
#define WM_TIMER 0x0113u
#define WM_APP_STOP 0x8001u
#define RIDEV_INPUTSINK 0x00000100u
#define RID_INPUT 0x10000003u
#define RIM_TYPEKEYBOARD 1u
#define DEBOUNCE_MS 320ULL

typedef struct {
  void* skin;
  int enabled;
  WCHAR prevAction[256];
  WCHAR nextAction[256];
} MeasureData;

int _fltused = 0;

static HINSTANCE g_hInst = (HINSTANCE)0;
static CRITICAL_SECTION g_cs;
static int g_csInit = 0;
static int g_instCount = 0;

static RmReadStringFn pRmReadString = 0;
static RmReadFormulaFn pRmReadFormula = 0;
static RmGetFn pRmGet = 0;
static RmExecuteFn pRmExecute = 0;

static HANDLE g_thread = (HANDLE)0;
static volatile HWND g_hwnd = (HWND)0;
static volatile int g_stop = 0;
static volatile int g_enabled = 1;

static DWORD g_vkPrev = 0x21u; /* Page Up */
static DWORD g_vkNext = 0x22u; /* Page Down */
static int g_wasPrevDown = 0;
static int g_wasNextDown = 0;
static ULONGLONG g_lastPrevMs = 0;
static ULONGLONG g_lastNextMs = 0;
static int g_pendingPrev = 0;
static int g_pendingNext = 0;
static int g_firePrev = 0;
static int g_fireNext = 0;

static void zero_mem(void* dst, SIZE_T n) {
  BYTE* p = (BYTE*)dst;
  while (n--) *p++ = 0;
}

static void wcs_copy(WCHAR* dst, int cap, const WCHAR* src) {
  int i = 0;
  if (src) { while (src[i] && i < cap - 1) { dst[i] = src[i]; i++; } }
  dst[i] = 0;
}

static WCHAR w_upper(WCHAR c) {
  return (c >= L'a' && c <= L'z') ? (WCHAR)(c - 32) : c;
}

static int wcs_ieq_len(const WCHAR* a, int len, const WCHAR* lit) {
  int i = 0;
  while (i < len && lit[i]) {
    if (w_upper(a[i]) != w_upper(lit[i])) return 0;
    i++;
  }
  return (i == len && lit[i] == 0) ? 1 : 0;
}

static int parse_hex_w(const WCHAR* s, int len, DWORD* out) {
  if (len <= 0) return 0;
  int i = 0;
  if (len >= 2 && s[0] == L'0' && (s[1] == L'x' || s[1] == L'X')) i = 2;
  if (i >= len) return 0;
  DWORD v = 0;
  for (; i < len; i++) {
    WCHAR c = s[i];
    DWORD d;
    if (c >= L'0' && c <= L'9') d = (DWORD)(c - L'0');
    else if (c >= L'a' && c <= L'f') d = (DWORD)(c - L'a' + 10);
    else if (c >= L'A' && c <= L'F') d = (DWORD)(c - L'A' + 10);
    else return 0;
    v = (v << 4) | d;
  }
  *out = v;
  return 1;
}

static int parse_dec_w(const WCHAR* s, int len, DWORD* out) {
  if (len <= 0) return 0;
  DWORD v = 0;
  for (int i = 0; i < len; i++) {
    if (s[i] < L'0' || s[i] > L'9') return 0;
    v = v * 10u + (DWORD)(s[i] - L'0');
  }
  *out = v;
  return 1;
}

static DWORD parse_key_spec(LPCWSTR raw) {
  if (!raw || !raw[0]) return 0;
  int len = 0;
  while (raw[len]) len++;
  int st = 0;
  while (st < len && (raw[st] == L' ' || raw[st] == L'\t')) st++;
  while (len > st && (raw[len - 1] == L' ' || raw[len - 1] == L'\t')) len--;
  const WCHAR* s = raw + st;
  int n = len - st;
  if (n <= 0 || wcs_ieq_len(s, n, L"NONE") || wcs_ieq_len(s, n, L"OFF")) return 0;
  if (n > 4 && wcs_ieq_len(s, 4, L"KEY:")) { s += 4; n -= 4; }
  if (wcs_ieq_len(s, n, L"PGUP") || wcs_ieq_len(s, n, L"PAGEUP")) return 0x21u;
  if (wcs_ieq_len(s, n, L"PGDN") || wcs_ieq_len(s, n, L"PAGEDOWN")) return 0x22u;
  if (wcs_ieq_len(s, n, L"END")) return 0x23u;
  if (wcs_ieq_len(s, n, L"HOME")) return 0x24u;
  if (wcs_ieq_len(s, n, L"INS") || wcs_ieq_len(s, n, L"INSERT")) return 0x2Du;
  if (wcs_ieq_len(s, n, L"DEL") || wcs_ieq_len(s, n, L"DELETE")) return 0x2Eu;
  if (wcs_ieq_len(s, n, L"PAUSE")) return 0x13u;
  if (wcs_ieq_len(s, n, L"SCROLL")) return 0x91u;
  if (wcs_ieq_len(s, n, L"MEDIA_NEXT")) return 0xB0u;
  if (wcs_ieq_len(s, n, L"MEDIA_PREV")) return 0xB1u;
  if (n >= 2 && w_upper(s[0]) == L'F' && s[1] >= L'1' && s[1] <= L'9') {
    DWORD fn = 0;
    if (parse_dec_w(s + 1, n - 1, &fn) && fn >= 1 && fn <= 24) return 0x70u + (fn - 1);
  }
  DWORD hv = 0;
  if (parse_hex_w(s, n, &hv) && hv > 0 && hv < 256) return hv;
  return 0;
}

static void on_key_edge(DWORD vk, int isDown, ULONGLONG now) {
  if (vk == 0) return;
  EnterCriticalSection(&g_cs);
  if (g_enabled) {
    if (g_vkPrev && vk == g_vkPrev) {
      if (isDown && !g_wasPrevDown && (now - g_lastPrevMs >= DEBOUNCE_MS)) {
        g_lastPrevMs = now;
        g_pendingPrev = 1;
        g_firePrev++;
      }
      g_wasPrevDown = isDown;
    }
    if (g_vkNext && vk == g_vkNext) {
      if (isDown && !g_wasNextDown && (now - g_lastNextMs >= DEBOUNCE_MS)) {
        g_lastNextMs = now;
        g_pendingNext = 1;
        g_fireNext++;
      }
      g_wasNextDown = isDown;
    }
  }
  LeaveCriticalSection(&g_cs);
}

static LONG_PTR __stdcall ks_wnd_proc(HWND hwnd, UINT msg, UINT_PTR wp, LONG_PTR lp) {
  if (msg == WM_INPUT) {
    UINT sz = 0;
    if (GetRawInputData((HANDLE)lp, RID_INPUT, (void*)0, &sz, sizeof(RAWINPUTHEADER)) == 0 && sz >= 40 && sz <= 256) {
      BYTE buf[256];
      if (GetRawInputData((HANDLE)lp, RID_INPUT, buf, &sz, sizeof(RAWINPUTHEADER)) == sz) {
        RAWINPUTHEADER* hdr = (RAWINPUTHEADER*)buf;
        if (hdr->dwType == RIM_TYPEKEYBOARD) {
          RAWKEYBOARD* rk = (RAWKEYBOARD*)(buf + 24);
          on_key_edge((DWORD)rk->VKey, (rk->Flags & 1) ? 0 : 1, GetTickCount64());
        }
      }
    }
    return 0;
  }
  if (msg == WM_TIMER) {
    ULONGLONG now = GetTickCount64();
    DWORD vp = g_vkPrev, vn = g_vkNext;
    if (vp) on_key_edge(vp, (GetAsyncKeyState((int)vp) & 0x8000) ? 1 : 0, now);
    if (vn) on_key_edge(vn, (GetAsyncKeyState((int)vn) & 0x8000) ? 1 : 0, now);
    return 0;
  }
  if (msg == WM_APP_STOP) {
    DestroyWindow(hwnd);
    return 0;
  }
  if (msg == WM_DESTROY) {
    KillTimer(hwnd, 1);
    PostQuitMessage(0);
    return 0;
  }
  return DefWindowProcW(hwnd, msg, wp, lp);
}

static const WCHAR* KS_WND_CLASS = L"YTMKeySkipRawWndClass";

static DWORD __stdcall ks_thread_fn(void* param) {
  (void)param;
  WNDCLASSEXW wc;
  zero_mem(&wc, sizeof(wc));
  wc.cbSize = sizeof(wc);
  wc.lpfnWndProc = ks_wnd_proc;
  wc.hInstance = g_hInst;
  wc.lpszClassName = KS_WND_CLASS;
  RegisterClassExW(&wc);

  HWND hw = CreateWindowExW(0, KS_WND_CLASS, L"YTMKeySkip", 0, 0, 0, 0, 0, HWND_MESSAGE, (HMENU)0, g_hInst, (void*)0);
  if (!hw) {
    UnregisterClassW(KS_WND_CLASS, g_hInst);
    return 0;
  }

  EnterCriticalSection(&g_cs);
  g_hwnd = hw;
  int alreadyStopped = g_stop;
  LeaveCriticalSection(&g_cs);

  /* Keyboard ONLY (zero gamepad / joystick hooks) */
  RAWINPUTDEVICE rid;
  zero_mem(&rid, sizeof(rid));
  rid.usUsagePage = 0x01;
  rid.usUsage = 0x06;
  rid.dwFlags = RIDEV_INPUTSINK;
  rid.hwndTarget = hw;
  RegisterRawInputDevices(&rid, 1, sizeof(rid));

  SetTimer(hw, 1, 25, (void*)0);
  if (alreadyStopped) DestroyWindow(hw);

  MSG msg;
  while (GetMessageW(&msg, (HWND)0, 0, 0) > 0) {
    TranslateMessage(&msg);
    DispatchMessageW(&msg);
  }

  EnterCriticalSection(&g_cs);
  g_hwnd = (HWND)0;
  LeaveCriticalSection(&g_cs);
  UnregisterClassW(KS_WND_CLASS, g_hInst);
  return 0;
}

static void start_ks_thread(void) {
  if (g_thread) return;
  EnterCriticalSection(&g_cs);
  g_stop = 0;
  LeaveCriticalSection(&g_cs);
  g_thread = CreateThread((void*)0, 0, ks_thread_fn, (void*)0, 0, (DWORD*)0);
}

static void stop_ks_thread(void) {
  if (!g_thread) return;
  EnterCriticalSection(&g_cs);
  g_stop = 1;
  HWND hw = g_hwnd;
  LeaveCriticalSection(&g_cs);
  if (hw) PostMessageW(hw, WM_APP_STOP, 0, 0);
  WaitForSingleObject(g_thread, 2000);
  CloseHandle(g_thread);
  g_thread = (HANDLE)0;
}

BOOL __stdcall DllMain(HMODULE hInst, DWORD reason, LPVOID reserved) {
  (void)reserved;
  if (reason == 1) {
    g_hInst = (HINSTANCE)hInst;
    if (!g_csInit) { InitializeCriticalSection(&g_cs); g_csInit = 1; }
  } else if (reason == 0 && g_csInit) {
    DeleteCriticalSection(&g_cs);
    g_csInit = 0;
  }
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
    if (pRmGet && rm) m->skin = pRmGet(rm, RMG_SKIN);
    m->enabled = 1;
    wcs_copy(m->prevAction, 256, L"!CommandMeasure MeasureQueueKeepAlive \"SmartPrev\"");
    wcs_copy(m->nextAction, 256, L"!CommandMeasure MeasureQueueKeepAlive \"SmartNext\"");
    *data = m;
  }
  g_instCount++;
  start_ks_thread();
}

__declspec(dllexport) void Reload(void* data, void* rm, double* maxValue) {
  (void)maxValue;
  MeasureData* m = (MeasureData*)data;
  if (!m || !pRmReadString) return;

  WCHAR prevBuf[64], nextBuf[64];
  LPCWSTR s;
  int en = pRmReadFormula ? (((int)pRmReadFormula(rm, L"Enabled", 1.0) != 0) ? 1 : 0) : 1;
  m->enabled = en;

  s = pRmReadString(rm, L"PrevKey", L"PGUP", 1);
  wcs_copy(prevBuf, 64, s ? s : L"PGUP");
  s = pRmReadString(rm, L"NextKey", L"PGDN", 1);
  wcs_copy(nextBuf, 64, s ? s : L"PGDN");
  s = pRmReadString(rm, L"PrevAction", L"!CommandMeasure MeasureQueueKeepAlive \"SmartPrev\"", 1);
  wcs_copy(m->prevAction, 256, s ? s : L"");
  s = pRmReadString(rm, L"NextAction", L"!CommandMeasure MeasureQueueKeepAlive \"SmartNext\"", 1);
  wcs_copy(m->nextAction, 256, s ? s : L"");

  EnterCriticalSection(&g_cs);
  g_enabled = en;
  g_vkPrev = parse_key_spec(prevBuf);
  g_vkNext = parse_key_spec(nextBuf);
  g_wasPrevDown = 0;
  g_wasNextDown = 0;
  LeaveCriticalSection(&g_cs);
}

__declspec(dllexport) double Update(void* data) {
  MeasureData* m = (MeasureData*)data;
  if (!m) return 0.0;
  int doPrev = 0, doNext = 0;
  EnterCriticalSection(&g_cs);
  if (g_pendingPrev) { doPrev = 1; g_pendingPrev = 0; }
  if (g_pendingNext) { doNext = 1; g_pendingNext = 0; }
  LeaveCriticalSection(&g_cs);
  if (m->enabled && pRmExecute && m->skin) {
    if (doPrev && m->prevAction[0]) pRmExecute(m->skin, m->prevAction);
    if (doNext && m->nextAction[0]) pRmExecute(m->skin, m->nextAction);
  }
  return (double)(g_firePrev + g_fireNext);
}

__declspec(dllexport) void Finalize(void* data) {
  if (data) HeapFree(GetProcessHeap(), 0, data);
  g_instCount--;
  if (g_instCount <= 0) {
    g_instCount = 0;
    stop_ks_thread();
  }
}

__declspec(dllexport) void TestSetKeys(LPCWSTR prevSpec, LPCWSTR nextSpec) {
  EnterCriticalSection(&g_cs);
  g_enabled = 1;
  g_vkPrev = parse_key_spec(prevSpec);
  g_vkNext = parse_key_spec(nextSpec);
  g_wasPrevDown = 0; g_wasNextDown = 0;
  g_lastPrevMs = 0; g_lastNextMs = 0;
  g_pendingPrev = 0; g_pendingNext = 0;
  g_firePrev = 0; g_fireNext = 0;
  LeaveCriticalSection(&g_cs);
}

__declspec(dllexport) void TestFeedKey(DWORD vk, int isDown, ULONGLONG nowMs) {
  on_key_edge(vk, isDown, nowMs);
}

__declspec(dllexport) int TestGetCounts(int* outPrev, int* outNext) {
  EnterCriticalSection(&g_cs);
  if (outPrev) *outPrev = g_firePrev;
  if (outNext) *outNext = g_fireNext;
  int p = g_pendingPrev | (g_pendingNext << 1);
  g_pendingPrev = 0; g_pendingNext = 0;
  LeaveCriticalSection(&g_cs);
  return p;
}
