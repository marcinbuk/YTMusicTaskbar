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
typedef UINT_PTR SOCKET;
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

typedef struct {
  WORD wVersion;
  WORD wHighVersion;
  unsigned short iMaxSockets;
  unsigned short iMaxUdpDg;
  char* lpVendorInfo;
  char szDescription[257];
  char szSystemStatus[129];
} WSADATA;

typedef struct {
  short sin_family;
  unsigned short sin_port;
  unsigned int sin_addr;
  char sin_zero[8];
} SOCKADDR_IN;

/* kernel32.dll */
__declspec(dllimport) HMODULE __stdcall GetModuleHandleW(LPCWSTR lpModuleName);
__declspec(dllimport) HANDLE __stdcall CreateMutexW(void* sa, BOOL bInitialOwner, LPCWSTR lpName);
__declspec(dllimport) DWORD __stdcall GetLastError(void);
__declspec(dllimport) HANDLE __stdcall GetCurrentProcess(void);
__declspec(dllimport) HANDLE __stdcall OpenProcess(DWORD dwDesiredAccess, BOOL bInheritHandle, DWORD dwProcessId);
__declspec(dllimport) BOOL __stdcall CloseHandle(HANDLE hObject);
__declspec(dllimport) HANDLE __stdcall CreateFileW(LPCWSTR lpFileName, DWORD dwDesiredAccess, DWORD dwShareMode, void* sa, DWORD dwCreationDisposition, DWORD dwFlagsAndAttributes, HANDLE hTemplate);
__declspec(dllimport) BOOL __stdcall ReadFile(HANDLE hFile, void* lpBuffer, DWORD nNumberOfBytesToRead, DWORD* lpNumberOfBytesRead, void* lpOverlapped);
__declspec(dllimport) HANDLE __stdcall CreateThread(void* sa, SIZE_T stack, DWORD (__stdcall *fn)(void*), void* param, DWORD flags, DWORD* tid);
__declspec(dllimport) ULONGLONG __stdcall GetTickCount64(void);
__declspec(dllimport) LPCWSTR __stdcall GetCommandLineW(void);
__declspec(dllimport) DWORD __stdcall ExpandEnvironmentStringsW(LPCWSTR lpSrc, WCHAR* lpDst, DWORD nSize);
__declspec(dllimport) DWORD __stdcall GetPrivateProfileStringW(LPCWSTR lpAppName, LPCWSTR lpKeyName, LPCWSTR lpDefault, WCHAR* lpReturnedString, DWORD nSize, LPCWSTR lpFileName);
__declspec(dllimport) void __stdcall ExitProcess(UINT uExitCode);

/* advapi32.dll */
__declspec(dllimport) BOOL __stdcall OpenProcessToken(HANDLE ProcessHandle, DWORD DesiredAccess, HANDLE* TokenHandle);
__declspec(dllimport) BOOL __stdcall GetTokenInformation(HANDLE TokenHandle, int TokenInformationClass, void* TokenInformation, DWORD TokenInformationLength, DWORD* ReturnLength);

/* user32.dll */
__declspec(dllimport) WORD __stdcall RegisterClassExW(const WNDCLASSEXW* wcx);
__declspec(dllimport) HWND __stdcall CreateWindowExW(DWORD dwExStyle, LPCWSTR lpClassName, LPCWSTR lpWindowName, DWORD dwStyle, int X, int Y, int nWidth, int nHeight, HWND hWndParent, HMENU hMenu, HINSTANCE hInstance, LPVOID lpParam);
__declspec(dllimport) LONG_PTR __stdcall DefWindowProcW(HWND hWnd, UINT Msg, UINT_PTR wParam, LONG_PTR lParam);
__declspec(dllimport) BOOL __stdcall GetMessageW(MSG* lpMsg, HWND hWnd, UINT wMsgFilterMin, UINT wMsgFilterMax);
__declspec(dllimport) BOOL __stdcall TranslateMessage(const MSG* lpMsg);
__declspec(dllimport) LONG_PTR __stdcall DispatchMessageW(const MSG* lpMsg);
__declspec(dllimport) UINT_PTR __stdcall SetTimer(HWND hWnd, UINT_PTR nIDEvent, UINT uElapse, void* lpTimerFunc);
__declspec(dllimport) BOOL __stdcall RegisterRawInputDevices(const RAWINPUTDEVICE* pRawInputDevices, UINT uiNumDevices, UINT cbSize);
__declspec(dllimport) UINT __stdcall GetRawInputData(HANDLE hRawInput, UINT uiCommand, LPVOID pData, UINT* pcbSize, UINT cbSizeHeader);
__declspec(dllimport) short __stdcall GetAsyncKeyState(int vKey);
__declspec(dllimport) HWND __stdcall GetForegroundWindow(void);
__declspec(dllimport) DWORD __stdcall GetWindowThreadProcessId(HWND hWnd, DWORD* lpdwProcessId);

/* ws2_32.dll */
__declspec(dllimport) int __stdcall WSAStartup(WORD wVersionRequested, WSADATA* lpWSAData);
__declspec(dllimport) SOCKET __stdcall socket(int af, int type, int protocol);
__declspec(dllimport) int __stdcall setsockopt(SOCKET s, int level, int optname, const char* optval, int optlen);
__declspec(dllimport) int __stdcall connect(SOCKET s, const void* name, int namelen);
__declspec(dllimport) int __stdcall send(SOCKET s, const char* buf, int len, int flags);
__declspec(dllimport) int __stdcall recv(SOCKET s, char* buf, int len, int flags);
__declspec(dllimport) int __stdcall closesocket(SOCKET s);
__declspec(dllimport) unsigned short __stdcall htons(unsigned short hostshort);
__declspec(dllimport) unsigned int __stdcall htonl(unsigned int hostlong);

#define INVALID_HANDLE_VALUE ((HANDLE)(LONG_PTR)-1)
#define INVALID_SOCKET ((SOCKET)(~0ULL))
#define HWND_MESSAGE ((HWND)(LONG_PTR)-3)
#define ERROR_ALREADY_EXISTS 183u
#define PROCESS_QUERY_LIMITED_INFORMATION 0x1000u
#define TOKEN_QUERY 0x0008u
#define TokenElevation 20
#define GENERIC_READ 0x80000000u
#define FILE_SHARE_READ 0x00000001u
#define OPEN_EXISTING 3u
#define FILE_ATTRIBUTE_NORMAL 0x80u
#define WM_INPUT 0x00FFu
#define WM_TIMER 0x0113u
#define RIDEV_INPUTSINK 0x00000100u
#define RID_INPUT 0x10000003u
#define RIM_TYPEKEYBOARD 1u
#define AF_INET 2
#define SOCK_STREAM 1
#define SOL_SOCKET 0xFFFF
#define SO_RCVTIMEO 0x1006
#define SO_SNDTIMEO 0x1005
#define DEBOUNCE_MS 320ULL

int _fltused = 0;

static const WCHAR SETTINGS_IN_SKINS[] = L"YTMusicTaskbar\\@Resources\\Settings.inc";
static WCHAR g_cfgWide[16384];
static int g_selfElevated = 0;
static int g_enabled = 1;
static DWORD g_vkPrev = 0x21u; /* Page Up */
static DWORD g_vkNext = 0x22u; /* Page Down */
static int g_wasPrevDown = 0;
static int g_wasNextDown = 0;
static ULONGLONG g_lastPrevMs = 0;
static ULONGLONG g_lastNextMs = 0;
static int g_pearPort = 26538;

static void zero_mem(void* dst, SIZE_T n) {
  BYTE* p = (BYTE*)dst;
  while (n--) *p++ = 0;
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

static int wcs_contains(const WCHAR* hay, const WCHAR* needle) {
  int nlen = 0;
  while (needle[nlen]) nlen++;
  if (nlen == 0) return 1;
  for (int i = 0; hay[i]; i++) {
    int j = 0;
    while (j < nlen && hay[i + j] == needle[j]) j++;
    if (j == nlen) return 1;
  }
  return 0;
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

static DWORD parse_key_val(const WCHAR* s, int len) {
  while (len > 0 && (*s == L' ' || *s == L'\t')) { s++; len--; }
  while (len > 0 && (s[len - 1] == L' ' || s[len - 1] == L'\t')) len--;
  if (len <= 0) return 0;
  /* Strip optional KEY: prefix */
  if (len > 4 && wcs_ieq_len(s, 4, L"KEY:")) { s += 4; len -= 4; }
  /* Stop at comma if multiple specs */
  for (int i = 0; i < len; i++) { if (s[i] == L',') { len = i; break; } }
  if (wcs_ieq_len(s, len, L"PGUP") || wcs_ieq_len(s, len, L"PAGEUP")) return 0x21u;
  if (wcs_ieq_len(s, len, L"PGDN") || wcs_ieq_len(s, len, L"PAGEDOWN")) return 0x22u;
  if (wcs_ieq_len(s, len, L"END")) return 0x23u;
  if (wcs_ieq_len(s, len, L"HOME")) return 0x24u;
  if (wcs_ieq_len(s, len, L"INS") || wcs_ieq_len(s, len, L"INSERT")) return 0x2Du;
  if (wcs_ieq_len(s, len, L"DEL") || wcs_ieq_len(s, len, L"DELETE")) return 0x2Eu;
  if (wcs_ieq_len(s, len, L"MEDIA_NEXT")) return 0xB0u;
  if (wcs_ieq_len(s, len, L"MEDIA_PREV")) return 0xB1u;
  if (len >= 2 && w_upper(s[0]) == L'F' && s[1] >= L'1' && s[1] <= L'9') {
    DWORD n = 0;
    if (parse_dec_w(s + 1, len - 1, &n) && n >= 1 && n <= 24) return 0x70u + (n - 1);
  }
  DWORD hv = 0;
  if (parse_hex_w(s, len, &hv) && hv > 0 && hv < 256) return hv;
  return 0;
}

static BYTE g_cfgRaw[16384];

/* Settings.inc below a skins folder. The folder may hold variables such as %USERPROFILE%. */
static HANDLE open_settings_in(LPCWSTR skins) {
  WCHAR path[520];
  DWORD n = ExpandEnvironmentStringsW(skins, path, 460); /* counts the final zero too */
  if (n < 2 || n > 460) return INVALID_HANDLE_VALUE;
  int at = (int)n - 1;
  if (path[at - 1] != L'\\') path[at++] = L'\\';
  for (int i = 0; (path[at + i] = SETTINGS_IN_SKINS[i]) != 0; i++) {}
  return CreateFileW(path, GENERIC_READ, FILE_SHARE_READ, (void*)0, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, (HANDLE)0);
}

/* Rainmeter.ini says where the skins are: Documents is often not in the user's own folder, OneDrive moves it. */
static HANDLE open_settings(void) {
  WCHAR ini[400], skins[400];
  DWORD n = ExpandEnvironmentStringsW(L"%APPDATA%\\Rainmeter\\Rainmeter.ini", ini, 400);
  if (n > 0 && n <= 400 && GetPrivateProfileStringW(L"Rainmeter", L"SkinPath", L"", skins, 400, ini) > 0) {
    HANDLE h = open_settings_in(skins);
    if (h != INVALID_HANDLE_VALUE) return h;
  }
  return open_settings_in(L"%USERPROFILE%\\Documents\\Rainmeter\\Skins");
}

static void reload_config(void) {
  HANDLE h = open_settings();
  if (h == INVALID_HANDLE_VALUE) return;
  DWORD rd = 0;
  BOOL ok = ReadFile(h, g_cfgRaw, sizeof(g_cfgRaw) - 2, &rd, (void*)0);
  CloseHandle(h);
  if (!ok || rd < 4) return;

  const WCHAR* ws;
  int wlen;
  if (g_cfgRaw[0] == 0xFF && g_cfgRaw[1] == 0xFE) {
    ws = (const WCHAR*)(g_cfgRaw + 2);
    wlen = (int)((rd - 2) / 2);
  } else {
    DWORD off = (rd >= 3 && g_cfgRaw[0] == 0xEF && g_cfgRaw[1] == 0xBB && g_cfgRaw[2] == 0xBF) ? 3u : 0u;
    int out = 0;
    for (DWORD i = off; i < rd && out < 16380; i++) g_cfgWide[out++] = (WCHAR)g_cfgRaw[i];
    ws = g_cfgWide;
    wlen = out;
  }
  int pos = 0;
  while (pos < wlen) {
    int st = pos;
    while (pos < wlen && ws[pos] != L'\n') pos++;
    int en = pos;
    if (pos < wlen && ws[pos] == L'\n') pos++;
    while (en > st && (ws[en - 1] == L'\r' || ws[en - 1] == L' ')) en--;
    while (st < en && (ws[st] == L' ' || ws[st] == L'\t')) st++;
    if (st >= en || ws[st] == L';' || ws[st] == L'[') continue;
    int eq = -1;
    for (int i = st; i < en; i++) { if (ws[i] == L'=') { eq = i; break; } }
    if (eq <= st) continue;
    const WCHAR* k = ws + st;
    int kl = eq - st;
    const WCHAR* v = ws + eq + 1;
    int vl = en - (eq + 1);
    if (wcs_ieq_len(k, kl, L"SkipKeysEnabled") || wcs_ieq_len(k, kl, L"PadEnabled")) {
      DWORD dv = 1;
      if (parse_dec_w(v, vl, &dv)) g_enabled = (dv != 0) ? 1 : 0;
    } else if (wcs_ieq_len(k, kl, L"PrevKey") || wcs_ieq_len(k, kl, L"PadPrev")) {
      g_vkPrev = parse_key_val(v, vl);
    } else if (wcs_ieq_len(k, kl, L"NextKey") || wcs_ieq_len(k, kl, L"PadNext")) {
      g_vkNext = parse_key_val(v, vl);
    }
  }
}

static int check_process_elevated(HANDLE hProc) {
  HANDLE tok = (HANDLE)0;
  if (!OpenProcessToken(hProc, TOKEN_QUERY, &tok) || !tok) return 0;
  DWORD elev = 0, retLen = 0;
  BOOL ok = GetTokenInformation(tok, TokenElevation, &elev, sizeof(elev), &retLen);
  CloseHandle(tok);
  return (ok && elev != 0) ? 1 : 0;
}

static int is_foreground_elevated_or_protected(void) {
  if (!g_selfElevated) return 0;
  HWND fg = GetForegroundWindow();
  if (!fg) return 0;
  DWORD pid = 0;
  GetWindowThreadProcessId(fg, &pid);
  if (pid == 0) return 0;
  HANDLE hp = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
  if (!hp) {
    /* Cannot open even with PROCESS_QUERY_LIMITED_INFORMATION while elevated -> protected anti-cheat game! */
    return 1;
  }
  int el = check_process_elevated(hp);
  CloseHandle(hp);
  return el;
}

static int post_pear_api(int isNext) {
  SOCKET s = socket(AF_INET, SOCK_STREAM, 0);
  if (s == INVALID_SOCKET) return 0;
  DWORD tmo = 1500;
  setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, (const char*)&tmo, sizeof(tmo));
  setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, (const char*)&tmo, sizeof(tmo));
  SOCKADDR_IN addr;
  zero_mem(&addr, sizeof(addr));
  addr.sin_family = AF_INET;
  addr.sin_addr = htonl(0x7F000001u);
  addr.sin_port = htons((unsigned short)g_pearPort);
  int ok = 0;
  if (connect(s, &addr, sizeof(addr)) == 0) {
    const char* req = isNext
      ? "POST /api/v1/next HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
      : "POST /api/v1/previous HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
    int rlen = 0;
    while (req[rlen]) rlen++;
    if (send(s, req, rlen, 0) == rlen) {
      char buf[128];
      recv(s, buf, sizeof(buf) - 1, 0);
      ok = 1;
    }
  }
  closesocket(s);
  return ok;
}

static DWORD __stdcall post_thread_fn(void* param) {
  int isNext = (int)(LONG_PTR)param;
  post_pear_api(isNext);
  return 0;
}

static void maybe_fire(int isNext) {
  if (!g_enabled) return;
  ULONGLONG now = GetTickCount64();
  if (isNext) {
    if (now - g_lastNextMs < DEBOUNCE_MS) return;
    if (!is_foreground_elevated_or_protected()) return;
    g_lastNextMs = now;
  } else {
    if (now - g_lastPrevMs < DEBOUNCE_MS) return;
    if (!is_foreground_elevated_or_protected()) return;
    g_lastPrevMs = now;
  }
  HANDLE th = CreateThread((void*)0, 0, post_thread_fn, (void*)(LONG_PTR)isNext, 0, (DWORD*)0);
  if (th) CloseHandle(th);
}

static void on_key_edge(DWORD vk, int isDown) {
  if (g_vkPrev && vk == g_vkPrev) {
    if (isDown && !g_wasPrevDown) maybe_fire(0);
    g_wasPrevDown = isDown;
  }
  if (g_vkNext && vk == g_vkNext) {
    if (isDown && !g_wasNextDown) maybe_fire(1);
    g_wasNextDown = isDown;
  }
}

static LONG_PTR __stdcall hk_wnd_proc(HWND hwnd, UINT msg, UINT_PTR wp, LONG_PTR lp) {
  if (msg == WM_INPUT) {
    UINT sz = 0;
    if (GetRawInputData((HANDLE)lp, RID_INPUT, (void*)0, &sz, sizeof(RAWINPUTHEADER)) == 0 && sz >= 40 && sz <= 256) {
      BYTE buf[256];
      if (GetRawInputData((HANDLE)lp, RID_INPUT, buf, &sz, sizeof(RAWINPUTHEADER)) == sz) {
        RAWINPUTHEADER* hdr = (RAWINPUTHEADER*)buf;
        if (hdr->dwType == RIM_TYPEKEYBOARD) {
          RAWKEYBOARD* rk = (RAWKEYBOARD*)(buf + 24);
          on_key_edge((DWORD)rk->VKey, (rk->Flags & 1) ? 0 : 1);
        }
      }
    }
    return 0;
  }
  if (msg == WM_TIMER) {
    if (wp == 1) {
      if (g_vkPrev) on_key_edge(g_vkPrev, (GetAsyncKeyState((int)g_vkPrev) & 0x8000) ? 1 : 0);
      if (g_vkNext) on_key_edge(g_vkNext, (GetAsyncKeyState((int)g_vkNext) & 0x8000) ? 1 : 0);
    } else if (wp == 2) {
      reload_config();
    }
    return 0;
  }
  return DefWindowProcW(hwnd, msg, wp, lp);
}

void __stdcall WinMainCRTStartup(void) {
  WSADATA wsa;
  WSAStartup(0x0202, &wsa);

  LPCWSTR cmd = GetCommandLineW();
  if (cmd && wcs_contains(cmd, L"--test-http")) {
    /* Optional unit-test mode: parse config + send POST to test port 26599 */
    reload_config();
    g_pearPort = 26599;
    int ok1 = post_pear_api(0);
    int ok2 = post_pear_api(1);
    UINT code = 0u;
    if (!ok1) code |= 1u;
    if (!ok2) code |= 2u;
    if (g_vkPrev != 0x21u) code |= 4u;
    if (g_vkNext != 0x22u) code |= 8u;
    ExitProcess(code);
  }

  HANDLE hMux = CreateMutexW((void*)0, 0, L"Local\\YTMHotkeysSingleInstance");
  if (hMux && GetLastError() == ERROR_ALREADY_EXISTS) {
    CloseHandle(hMux);
    ExitProcess(0);
  }

  g_selfElevated = check_process_elevated(GetCurrentProcess());
  reload_config();

  HINSTANCE hInst = (HINSTANCE)GetModuleHandleW((LPCWSTR)0);
  WNDCLASSEXW wc;
  zero_mem(&wc, sizeof(wc));
  wc.cbSize = sizeof(wc);
  wc.lpfnWndProc = hk_wnd_proc;
  wc.hInstance = hInst;
  wc.lpszClassName = L"YTMHotkeysWndClass";
  RegisterClassExW(&wc);

  HWND hw = CreateWindowExW(0, L"YTMHotkeysWndClass", L"YTMHotkeys", 0, 0, 0, 0, 0, HWND_MESSAGE, (HMENU)0, hInst, (void*)0);
  if (!hw) ExitProcess(1);

  RAWINPUTDEVICE rid;
  zero_mem(&rid, sizeof(rid));
  rid.usUsagePage = 0x01;
  rid.usUsage = 0x06; /* Keyboard */
  rid.dwFlags = RIDEV_INPUTSINK;
  rid.hwndTarget = hw;
  RegisterRawInputDevices(&rid, 1, sizeof(rid));

  SetTimer(hw, 1, 25, (void*)0);
  SetTimer(hw, 2, 10000, (void*)0);

  MSG msg;
  while (GetMessageW(&msg, (HWND)0, 0, 0) > 0) {
    TranslateMessage(&msg);
    DispatchMessageW(&msg);
  }
  ExitProcess(0);
}
