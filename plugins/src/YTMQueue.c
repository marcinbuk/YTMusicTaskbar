typedef void* HWND;
typedef void* HMODULE;
typedef void* HANDLE;
typedef void* LPVOID;
typedef int BOOL;
typedef unsigned int UINT;
typedef unsigned int DWORD;
typedef unsigned long long ULONGLONG;
typedef unsigned short WORD;
typedef unsigned char BYTE;
typedef long long INT_PTR;
typedef unsigned long long UINT_PTR;
typedef unsigned long long SIZE_T;
typedef UINT_PTR SOCKET;
typedef unsigned short WCHAR;
typedef const WCHAR* LPCWSTR;
typedef const char* LPCSTR;
typedef long long LONG_PTR;
typedef unsigned long long WPARAM;
typedef long long LPARAM;
typedef long long LRESULT;
typedef void* HMONITOR;
typedef LRESULT (__stdcall *WNDPROC)(HWND, UINT, WPARAM, LPARAM);

#define INVALID_SOCKET ((SOCKET)(~0ULL))
#define SOCKET_ERROR (-1)
#define AF_INET 2
#define SOCK_STREAM 1
#define SOL_SOCKET 0xFFFF
#define SO_EXCLUSIVEADDRUSE ((int)(~0x0004))
#define SO_SNDTIMEO 0x1005
#define SO_RCVTIMEO 0x1006
#define WSAETIMEDOUT 10060
#define WSAECONNRESET 10054
#define WAIT_OBJECT_0 0u
#define SD_BOTH 2
#define CP_UTF8 65001u
#define HEAP_ZERO_MEMORY 0x00000008u
#define GENERIC_WRITE 0x40000000u
#define CREATE_ALWAYS 2u
#define FILE_ATTRIBUTE_NORMAL 0x80u
#define INVALID_HANDLE_VALUE ((HANDLE)(INT_PTR)-1)
#define INVALID_FILE_ATTRIBUTES 0xFFFFFFFFu
#define MOVEFILE_REPLACE_EXISTING 0x1u

typedef struct {
  void* DebugInfo;
  long LockCount;
  long RecursionCount;
  HANDLE OwningThread;
  HANDLE LockSemaphore;
  UINT_PTR SpinCount;
} CRITICAL_SECTION;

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
__declspec(dllimport) int __stdcall MultiByteToWideChar(UINT cp, DWORD flags, const char* src, int srcLen, WCHAR* dst, int dstLen);
__declspec(dllimport) ULONGLONG __stdcall GetTickCount64(void);
__declspec(dllimport) void __stdcall Sleep(DWORD dwMilliseconds);
__declspec(dllimport) DWORD __stdcall GetTempPathW(DWORD nBufferLength, WCHAR* lpBuffer);
__declspec(dllimport) BOOL __stdcall CreateDirectoryW(LPCWSTR lpPathName, void* lpSecurityAttributes);
__declspec(dllimport) HANDLE __stdcall CreateFileW(LPCWSTR lpFileName, DWORD dwDesiredAccess, DWORD dwShareMode, void* lpSA, DWORD dwCreationDisposition, DWORD dwFlagsAndAttributes, HANDLE hTemplateFile);
__declspec(dllimport) BOOL __stdcall WriteFile(HANDLE hFile, const void* lpBuffer, DWORD nNumberOfBytesToWrite, DWORD* lpNumberOfBytesWritten, void* lpOverlapped);
typedef struct {
  DWORD dwLowDateTime;
  DWORD dwHighDateTime;
} FILETIME;

typedef struct {
  DWORD dwFileAttributes;
  FILETIME ftCreationTime;
  FILETIME ftLastAccessTime;
  FILETIME ftLastWriteTime;
  DWORD nFileSizeHigh;
  DWORD nFileSizeLow;
  DWORD dwReserved0;
  DWORD dwReserved1;
  WCHAR cFileName[260];
  WCHAR cAlternateFileName[14];
} WIN32_FIND_DATAW;

__declspec(dllimport) BOOL __stdcall MoveFileExW(LPCWSTR lpExistingFileName, LPCWSTR lpNewFileName, DWORD dwFlags);
__declspec(dllimport) DWORD __stdcall GetFileAttributesW(LPCWSTR lpFileName);
__declspec(dllimport) HANDLE __stdcall FindFirstFileW(LPCWSTR lpFileName, WIN32_FIND_DATAW* lpFindFileData);
__declspec(dllimport) BOOL __stdcall FindNextFileW(HANDLE hFindFile, WIN32_FIND_DATAW* lpFindFileData);
__declspec(dllimport) BOOL __stdcall FindClose(HANDLE hFindFile);
__declspec(dllimport) BOOL __stdcall DeleteFileW(LPCWSTR lpFileName);
__declspec(dllimport) void __stdcall GetSystemTimeAsFileTime(FILETIME* lpSystemTimeAsFileTime);
__declspec(dllimport) int __stdcall WideCharToMultiByte(UINT cp, DWORD flags, const WCHAR* src, int srcLen, char* dst, int dstLen, const char* defChar, BOOL* usedDef);
__declspec(dllimport) void* __stdcall GlobalLock(HANDLE hMem);
__declspec(dllimport) BOOL __stdcall GlobalUnlock(HANDLE hMem);
__declspec(dllimport) HANDLE __stdcall OpenProcess(DWORD access, BOOL inherit, DWORD pid);
__declspec(dllimport) BOOL __stdcall QueryFullProcessImageNameW(HANDLE hProcess, DWORD flags, WCHAR* path, DWORD* size);
__declspec(dllimport) BOOL __stdcall GetModuleHandleExW(DWORD flags, LPCWSTR name, HMODULE* out);
__declspec(dllimport) BOOL __stdcall ReadFile(HANDLE hFile, void* lpBuffer, DWORD nNumberOfBytesToRead, DWORD* lpNumberOfBytesRead, void* lpOverlapped);
__declspec(dllimport) DWORD __stdcall GetFileType(HANDLE hFile);
__declspec(dllimport) DWORD __stdcall ExpandEnvironmentStringsW(LPCWSTR lpSrc, WCHAR* lpDst, DWORD nSize);
__declspec(dllimport) HANDLE __stdcall GetCurrentProcess(void);
__declspec(dllimport) DWORD __stdcall GetCurrentProcessId(void);
__declspec(dllimport) BOOL __stdcall OpenProcessToken(HANDLE ProcessHandle, DWORD DesiredAccess, HANDLE* TokenHandle);
__declspec(dllimport) BOOL __stdcall GetTokenInformation(HANDLE TokenHandle, int cls, void* info, DWORD size, DWORD* needed);
__declspec(dllimport) BOOL __stdcall EqualSid(void* a, void* b);
__declspec(dllimport) BYTE __stdcall SystemFunction036(void* buf, DWORD len);
__declspec(dllimport) DWORD __stdcall GetExtendedTcpTable(void* table, DWORD* size, BOOL order, DWORD family, int cls, DWORD reserved);

typedef struct {
  long x;
  long y;
} POINT;

typedef struct {
  long left;
  long top;
  long right;
  long bottom;
} RECT;

typedef struct {
  WORD wVk;
  WORD wScan;
  DWORD dwFlags;
  DWORD time;
  UINT_PTR dwExtraInfo;
} KEYBDINPUT;

typedef struct {
  DWORD type;
  DWORD _pad0;
  union {
    KEYBDINPUT ki;
    BYTE _pad[32];
  };
} INPUT_X64;

_Static_assert(sizeof(INPUT_X64) == 40, "INPUT_X64 must be 40 bytes on x64");
#define INPUT_KEYBOARD 1u
#define KEYEVENTF_KEYUP 0x0002u
#define ASFW_ANY 0xFFFFFFFFu
#define VK_F6_KEY 0x75
#define VK_F20_KEY 0x83

__declspec(dllimport) BOOL __stdcall SetForegroundWindow(HWND hWnd);
__declspec(dllimport) HWND __stdcall GetForegroundWindow(void);
__declspec(dllimport) int __stdcall GetClassNameW(HWND hWnd, WCHAR* lpClassName, int nMaxCount);
__declspec(dllimport) BOOL __stdcall IsWindow(HWND hWnd);
__declspec(dllimport) BOOL __stdcall IsWindowVisible(HWND hWnd);
__declspec(dllimport) BOOL __stdcall IsIconic(HWND hWnd);
__declspec(dllimport) BOOL __stdcall AllowSetForegroundWindow(DWORD dwProcessId);
__declspec(dllimport) UINT __stdcall SendInput(UINT cInputs, INPUT_X64* pInputs, int cbSize);
__declspec(dllimport) UINT __stdcall MapVirtualKeyW(UINT uCode, UINT uMapType);
__declspec(dllimport) BOOL __stdcall GetCursorPos(POINT* lpPoint);
__declspec(dllimport) BOOL __stdcall GetWindowRect(HWND hWnd, RECT* lpRect);
__declspec(dllimport) short __stdcall GetAsyncKeyState(int vKey);
typedef struct {
  DWORD cbSize;
  RECT rcMonitor;
  RECT rcWork;
  DWORD dwFlags;
} MONITORINFO;
__declspec(dllimport) short __stdcall GetKeyState(int vKey);
__declspec(dllimport) LONG_PTR __stdcall GetWindowLongPtrW(HWND hWnd, int nIndex);
__declspec(dllimport) LONG_PTR __stdcall SetWindowLongPtrW(HWND hWnd, int nIndex, LONG_PTR v);
__declspec(dllimport) LRESULT __stdcall CallWindowProcW(WNDPROC prev, HWND hWnd, UINT msg, WPARAM wp, LPARAM lp);
__declspec(dllimport) LRESULT __stdcall DefWindowProcW(HWND hWnd, UINT msg, WPARAM wp, LPARAM lp);
__declspec(dllimport) UINT_PTR __stdcall SetTimer(HWND hWnd, UINT_PTR id, UINT ms, void* fn);
__declspec(dllimport) BOOL __stdcall KillTimer(HWND hWnd, UINT_PTR id);
__declspec(dllimport) HWND __stdcall SetCapture(HWND hWnd);
__declspec(dllimport) BOOL __stdcall ReleaseCapture(void);
__declspec(dllimport) HWND __stdcall GetCapture(void);
__declspec(dllimport) HANDLE __stdcall LoadCursorW(HMODULE hInstance, LPCWSTR name);
__declspec(dllimport) HANDLE __stdcall SetCursor(HANDLE cursor);
__declspec(dllimport) BOOL __stdcall OpenClipboard(HWND hWnd);
__declspec(dllimport) BOOL __stdcall CloseClipboard(void);
__declspec(dllimport) HANDLE __stdcall GetClipboardData(UINT fmt);
__declspec(dllimport) DWORD __stdcall GetWindowThreadProcessId(HWND hWnd, DWORD* pid);
__declspec(dllimport) HMONITOR __stdcall MonitorFromWindow(HWND hWnd, DWORD flags);
__declspec(dllimport) BOOL __stdcall GetMonitorInfoW(HMONITOR mon, MONITORINFO* mi);
__declspec(dllimport) int __stdcall SHQueryUserNotificationState(int* state);
__declspec(dllimport) int __stdcall connect(UINT_PTR s, const void* name, int namelen);

#define GWLP_WNDPROC (-4)
#define WM_SETCURSOR 0x0020u
#define WM_NCDESTROY 0x0082u
#define WM_KEYDOWN 0x0100u
#define WM_CHAR 0x0102u
#define WM_TIMER 0x0113u
#define WM_MOUSEMOVE 0x0200u
#define WM_LBUTTONUP 0x0202u
#define WM_CAPTURECHANGED 0x0215u
#define CF_UNICODETEXT 13u
#define PROCESS_QUERY_LIMITED_INFORMATION 0x1000u
#ifndef BRIDGE_CTL_PORT
#define BRIDGE_CTL_PORT 26539
#endif

__declspec(dllimport) int __stdcall WSAStartup(WORD wVersionRequested, WSADATA* lpWSAData);
__declspec(dllimport) SOCKET __stdcall socket(int af, int type, int protocol);
__declspec(dllimport) int __stdcall setsockopt(SOCKET s, int level, int optname, const char* optval, int optlen);
__declspec(dllimport) int __stdcall bind(SOCKET s, const void* name, int namelen);
__declspec(dllimport) int __stdcall listen(SOCKET s, int backlog);
__declspec(dllimport) SOCKET __stdcall accept(SOCKET s, void* addr, int* addrlen);
__declspec(dllimport) int __stdcall recv(SOCKET s, char* buf, int len, int flags);
__declspec(dllimport) int __stdcall send(SOCKET s, const char* buf, int len, int flags);
__declspec(dllimport) int __stdcall closesocket(SOCKET s);
__declspec(dllimport) int __stdcall shutdown(SOCKET s, int how);
__declspec(dllimport) unsigned short __stdcall htons(unsigned short hostshort);
__declspec(dllimport) unsigned int __stdcall htonl(unsigned int hostlong);
__declspec(dllimport) int __stdcall WSAGetLastError(void);

typedef LPCWSTR (__stdcall *RmReadStringFn)(void* rm, LPCWSTR option, LPCWSTR defValue, BOOL replaceMeasures);
typedef void* (__stdcall *RmGetFn)(void* rm, int type);
typedef void (__stdcall *RmExecuteFn)(void* skin, LPCWSTR command);
typedef LPCWSTR (__stdcall *RmReplaceVariablesFn)(void* rm, LPCWSTR str);

#define RMG_SKIN 1
#define RMG_SKINWINDOWHANDLE 4

#define MAX_QUEUE_ITEMS 5000
#define VISIBLE_ROWS 8
#define MAX_PLAYLISTS 160
#define VISIBLE_PL 2
#define PL_ID_CAP 256
#define STR_CAP 160
#define PATH_CAP 320
#define DUR_CAP 24
#ifndef QUEUE_PORT
#define QUEUE_PORT 8976
#endif
#ifndef BROWSER_QUEUE_PORT
#define BROWSER_QUEUE_PORT 8975
#endif
#ifndef WNP_PORT
#define WNP_PORT 8974 /* WebNowPlaying.dll, another plugin in this Rainmeter */
#endif

#include "ytm_auth.h"

typedef struct {
  int origIdx;
  int selected;
  WCHAR dur[DUR_CAP];
  WCHAR title[STR_CAP];
  WCHAR artist[STR_CAP];
  WCHAR coverId[12];
} QueueItem;

typedef struct {
  char idUtf8[PL_ID_CAP];
  int cat; /* 1=Moje, 2=YouTube */
  int active;
  WCHAR title[STR_CAP];
  WCHAR sub[STR_CAP];
  WCHAR coverId[12];
} PlaylistItem;

/* One connection, from the moment it is accepted. More than this many at once are closed right away. */
#define MAX_CLIENTS 16
typedef struct {
  HANDLE thread;
  SOCKET sock; /* INVALID_SOCKET as soon as its thread is about to close it (g_cs) */
} ClientSlot;

typedef struct {
  SOCKET listenSock;
  SOCKET clientSock;
  HANDLE serverThread;
  ClientSlot clients[MAX_CLIENTS];
  int port;
  int connected;
  int isPear;
  QueueItem* items;
  int count;
  int offset;
  int selectedPos;
  QueueItem* likedItems;
  int likedCount;
  int likedOffset;
  int likedSelectedPos;
  int likedLoaded;
  int viewMode; /* 0=Up next, 1=Liked */
  ULONGLONG loadingUntilMs;
  PlaylistItem pl[MAX_PLAYLISTS];
  int plCount;
  int plFilter; /* 0=Wszystkie, 1=Moje, 2=YouTube/SoundCloud */
  int plOffset;
  WCHAR tab2Label[32];
  WCHAR siteName[40];
} QueueChannel;

typedef struct {
  QueueChannel* ch;
  ClientSlot* slot;
  SOCKET sock;
  int peerPort;
} ClientParam;

/* --- v19: extra popup views (Recently played / Search results / Add to playlist) --- */
#define XV_NONE 0
#define XV_HISTORY 2
#define XV_SEARCH 3
#define XV_PICKER 4
#define XV_CAP 300
#define SEARCH_CAP 96
#define KB_TIMER_ID 0x59544D31u
#define KB_DEBOUNCE_MS 320u

typedef struct {
  QueueItem* items;
  int count;
  int offset;
  int selectedPos;
  int loaded;
  WCHAR sub[STR_CAP]; /* header subtitle, e.g. the name of a track being added */
} ExtraView;

/* Single source for the popup list: queue, Liked, or another view */
typedef struct {
  QueueChannel* q;
  ExtraView* xv;
  QueueItem* arr;
  int cnt;
  int* pOff;
  int* pSel;
  int mode; /* 0=Up next, 1=Liked, 2=Recently played, 3=Search results, 4=Choose a playlist */
} ViewRef;

typedef struct {
  HWND hwnd;
  WNDPROC prev;
  void* skin;
} KbHook;

#define SRC_MAX 16
typedef struct {
  int slot;
  int playing;
  double activeAt;
  WCHAR name[40];
} SrcItem;

static CRITICAL_SECTION g_cs;
static int g_csInit = 0;
static int g_serverStarted = 0;
static volatile int g_stopServer = 0;
static QueueChannel g_pearCh;
static QueueChannel g_brCh;
static int g_measureCount = 0;
static int g_isPearActive = 1;
static ULONGLONG g_lastPopupCloseMs = 0;
static int g_volDragging = 0;
static int g_lastDragVol = -1;
static int g_savedVol = 50;
static double g_dragSlX = 384.0;
static double g_dragSlW = 64.0;
static double g_dragTotalW = 460.0;
static WCHAR g_coverDir[260];
static int g_coverDirInit = 0;
static int g_seekDragging = 0;
static int g_lastSeekPct = -1;
static double g_seekSlX = 46.0;
static double g_seekSlW = 120.0;
static double g_seekTotalW = 460.0;
static volatile int g_pipActive = 0;
static volatile int g_pipAcked = 0;
static volatile int g_pipThreadBusy = 0;
static volatile int g_pipWasMin = 0;
static volatile ULONGLONG g_pipPendingUntilMs = 0; /* after a click on the PiP button the extension may ask for a key press */
static HANDLE g_pipThread = (HANDLE)0;
static HWND g_lastNonRmFg = (HWND)0;
static HWND g_pipPrevFg = (HWND)0;
static ULONGLONG g_lastPipBangMs = 0;

static ExtraView g_xv[3];
static int g_xView = XV_NONE;
static WCHAR g_note[STR_CAP];
static ULONGLONG g_noteUntilMs = 0;
static WCHAR g_sText[SEARCH_CAP];
static int g_sLen = 0;
static int g_sCaret = 0;
static int g_sSeq = 0;     /* numer ostatniej zmiany tekstu */
static int g_sSentSeq = 0; /* request sent to the bridge */
static int g_sDoneSeq = 0; /* request that received a response */
static int g_sErr = 0;
static QueueChannel* g_sChan = (QueueChannel*)0;     /* asked for the current text */
static QueueChannel* g_sDoneChan = (QueueChannel*)0; /* gave the results in the list, which may belong to the text before */
static int g_hiRow = -1;   /* list row highlighted with the arrow keys */
static int g_hiVis = -1;   /* ... and its row in the popup */
static KbHook g_kb[4];

/* Drag and drop in the queue popup (see drag_start) */
#define DRAG_TIMER_ID 0x59544D32u
#define DRAG_TICK_MS 40u
#define DRAG_START_PX 6
#define DRAG_PENDING_MS 2500ULL
typedef struct {
  int active;   /* the button went down on a queue row */
  int moved;    /* the mouse moved far enough: a drag, not a click */
  int blocked;  /* 0 = real queue drag, 1 = Liked view, 2 = currently playing track */
  int srcIdx;   /* list index of the dragged song */
  int srcOrig;  /* its number on the bridge side */
  int shownGap; /* visible row the drop line is drawn above, -1 = hidden */
  long startY;  /* screen y where the button went down */
  int listTop;  /* list position in unscaled skin units */
  int pitch;
  int totalH;
  HWND hwnd;
  void* skin;
  ULONGLONG lastScrollMs;
  WCHAR title[STR_CAP];
  WCHAR artist[STR_CAP];
} QueueDrag;
static QueueDrag g_drag;
static QueueItem g_dragTmp;
static ULONGLONG g_dropPendingUntil = 0; /* after a drop, until the bridge sends the new queue (g_cs) */
static int g_pinnedDll = 0;

static SrcItem g_src[SRC_MAX];
static int g_srcCount = 0;
static int g_srcId = -1;   /* -1 = automatic */
static int g_srcAuto = -1; /* slot selected automatically by WebNowPlaying */
static unsigned int g_srcPinMask = 0;
static WCHAR g_srcPinName[40];
static WCHAR g_srcCurName[40];
static int g_extPlaying = 0;
static int g_extNearEnd = 0;
static WCHAR g_extName[40];
static volatile int g_stateResend = 0;
static volatile int g_pauseExtReq = 0;
static int g_fsState = 0;
static int g_fsStable = 0;
static WCHAR g_fsExe[64];
static ULONGLONG g_fsLastMs = 0;

static int g_sleepMode = 0; /* 0=off, 1=countdown, 2=after the track or episode */
static ULONGLONG g_sleepUntilSec = 0;
static WCHAR g_sleepLabel[48];
static int g_optAutoResume = 1;
static int g_optDuck = 0;

static RmReadStringFn pRmReadString = 0;
static RmGetFn pRmGet = 0;
static RmExecuteFn pRmExecute = 0;
static RmReplaceVariablesFn pRmReplaceVariables = 0;

int _fltused = 0;

/* --- Minimal CRT-free helpers --- */
static void zero_mem(void* dst, SIZE_T n) {
  BYTE* p = (BYTE*)dst;
  while (n--) *p++ = 0;
}

static void copy_mem(void* dst, const void* src, SIZE_T n) {
  BYTE* d = (BYTE*)dst;
  const BYTE* s = (const BYTE*)src;
  while (n--) *d++ = *s++;
}

static int str_len(const char* s) {
  int n = 0;
  while (s[n]) n++;
  return n;
}

static const char* str_find(const char* hay, const char* needle) {
  int nlen = str_len(needle);
  if (nlen == 0) return hay;
  for (int i = 0; hay[i]; i++) {
    int j = 0;
    while (j < nlen && hay[i + j] == needle[j]) j++;
    if (j == nlen) return hay + i;
  }
  return (const char*)0;
}

static int wcs_ieq(const WCHAR* a, const WCHAR* b) {
  while (*a && *b) {
    WCHAR ca = *a, cb = *b;
    if (ca >= L'A' && ca <= L'Z') ca += 32;
    if (cb >= L'A' && cb <= L'Z') cb += 32;
    if (ca != cb) return 0;
    a++; b++;
  }
  return *a == *b;
}

static int wcs_istartswith(const WCHAR* s, const WCHAR* pfx) {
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

static int parse_int_w(const WCHAR* s, int defVal) {
  if (!s) return defVal;
  while (*s == L' ' || *s == L'\t') s++;
  int neg = 0;
  if (*s == L'-') { neg = 1; s++; }
  if (*s < L'0' || *s > L'9') return defVal;
  int v = 0;
  while (*s >= L'0' && *s <= L'9') {
    if (v < 100000000) v = v * 10 + (*s - L'0');
    s++;
  }
  return neg ? -v : v;
}

static int parse_int_advance(const WCHAR** pp, int defVal) {
  if (!pp || !*pp) return defVal;
  const WCHAR* s = *pp;
  while (*s == L' ' || *s == L'\t') s++;
  int neg = 0;
  if (*s == L'-') { neg = 1; s++; }
  if (*s < L'0' || *s > L'9') { *pp = s; return defVal; }
  int v = 0;
  while (*s >= L'0' && *s <= L'9') {
    if (v < 100000000) v = v * 10 + (*s - L'0');
    s++;
  }
  /* Skip optional decimal fraction (e.g. "384.00000") */
  if (*s == L'.' || *s == L',') {
    s++;
    while (*s >= L'0' && *s <= L'9') s++;
  }
  *pp = s;
  return neg ? -v : v;
}

static int is_hex8_ascii(const char* s, int len) {
  if (len != 8) return 0;
  for (int i = 0; i < 8; i++) {
    char c = s[i];
    if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return 0;
  }
  return 1;
}

static int parse_int_a(const char* s, int len) {
  int i = 0, neg = 0, v = 0;
  while (i < len && (s[i] == ' ' || s[i] == '\t')) i++;
  if (i < len && s[i] == '-') { neg = 1; i++; }
  while (i < len && s[i] >= '0' && s[i] <= '9') {
    if (v < 100000000) v = v * 10 + (s[i] - '0');
    i++;
  }
  return neg ? -v : v;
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

static int int_to_ascii(int v, char* out) {
  char tmp[16];
  int k = 0, n = 0;
  if (v < 0) { out[n++] = '-'; v = -v; }
  if (v == 0) { out[n++] = '0'; out[n] = 0; return n; }
  while (v > 0 && k < 15) { tmp[k++] = (char)('0' + (v % 10)); v /= 10; }
  for (int i = 0; i < k; i++) out[n++] = tmp[k - 1 - i];
  out[n] = 0;
  return n;
}

static int append_a(char* dst, int pos, int cap, const char* s) {
  while (*s && pos < cap - 1) dst[pos++] = *s++;
  dst[pos] = 0;
  return pos;
}

static int append_w8(char* dst, int pos, int cap, const WCHAR* s) {
  int n = 0;
  while (s[n]) n++;
  if (n > 0 && pos < cap - 1) {
    int w = WideCharToMultiByte(CP_UTF8, 0, s, n, dst + pos, cap - 1 - pos, (const char*)0, (BOOL*)0);
    if (w > 0) pos += w;
  }
  dst[pos] = 0;
  return pos;
}

static int starts_a(const char* s, int len, const char* pfx) {
  int i = 0;
  while (pfx[i]) {
    if (i >= len || s[i] != pfx[i]) return 0;
    i++;
  }
  return 1;
}

static ULONGLONG parse_u64_w(const WCHAR* s) {
  ULONGLONG v = 0;
  while (*s == L' ') s++;
  while (*s >= L'0' && *s <= L'9') { v = v * 10ULL + (ULONGLONG)(*s - L'0'); s++; }
  return v;
}

static ULONGLONG parse_u64_a(const char* s, int len) {
  ULONGLONG v = 0;
  for (int i = 0; i < len && s[i] >= '0' && s[i] <= '9'; i++) v = v * 10ULL + (ULONGLONG)(s[i] - '0');
  return v;
}

static ULONGLONG unix_now_sec(void) {
  return auth_now_sec();
}

static void utf8_to_wide(const char* src, int srcLen, WCHAR* dst, int dstCap) {
  if (srcLen <= 0 || dstCap <= 1) { dst[0] = 0; return; }
  int written = MultiByteToWideChar(CP_UTF8, 0, src, srcLen, dst, dstCap - 1);
  if (written < 0) written = 0;
  if (written >= dstCap) written = dstCap - 1;
  dst[written] = 0;
}

/* --- SHA-1 + Base64 for RFC 6455 WebSocket handshake --- */
static void sha1_calc(const BYTE* data, unsigned int size, BYTE output[20]) {
  #define ROL32(v, b) (((v) << (b)) | ((v) >> (32 - (b))))
  unsigned int W[80];
  unsigned int H[5] = { 0x67452301u, 0xEFCDAB89u, 0x98BADCFEu, 0x10325476u, 0xC3D2E1F0u };
  unsigned long long sizebits = ((unsigned long long)size) * 8ULL;
  unsigned int loopcount = (size + 8) / 64 + 1;
  unsigned int tailbytes = 64 * loopcount - size;
  BYTE datatail[128];
  zero_mem(datatail, 128);
  datatail[0] = 0x80;
  for (int i = 0; i < 8; i++) {
    datatail[tailbytes - 8 + i] = (BYTE)((sizebits >> (56 - 8 * i)) & 0xFF);
  }
  unsigned int didx = 0;
  for (unsigned int l = 0; l < loopcount; l++) {
    for (int w = 0; w < 16; w++) {
      unsigned int val = 0;
      for (int b = 0; b < 4; b++) {
        BYTE ch = (didx < size) ? data[didx] : datatail[didx - size];
        didx++;
        val = (val << 8) | ch;
      }
      W[w] = val;
    }
    for (int w = 16; w < 80; w++) {
      W[w] = ROL32(W[w - 3] ^ W[w - 8] ^ W[w - 14] ^ W[w - 16], 1);
    }
    unsigned int a = H[0], b = H[1], c = H[2], d = H[3], e = H[4];
    for (int i = 0; i < 80; i++) {
      unsigned int f, k;
      if (i < 20) { f = (b & c) | ((~b) & d); k = 0x5A827999u; }
      else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1u; }
      else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDCu; }
      else { f = b ^ c ^ d; k = 0xCA62C1D6u; }
      unsigned int t = ROL32(a, 5) + f + e + k + W[i];
      e = d; d = c; c = ROL32(b, 30); b = a; a = t;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e;
  }
  for (int i = 0; i < 5; i++) {
    output[i * 4 + 0] = (BYTE)(H[i] >> 24);
    output[i * 4 + 1] = (BYTE)(H[i] >> 16);
    output[i * 4 + 2] = (BYTE)(H[i] >> 8);
    output[i * 4 + 3] = (BYTE)(H[i]);
  }
  #undef ROL32
}

static void base64_enc20(const BYTE in[20], char out[32]) {
  static const char tbl[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  int j = 0;
  for (int i = 0; i < 20; i += 3) {
    unsigned int a = in[i];
    unsigned int b = (i + 1 < 20) ? in[i + 1] : 0;
    unsigned int c = (i + 2 < 20) ? in[i + 2] : 0;
    unsigned int t = (a << 16) | (b << 8) | c;
    out[j++] = tbl[(t >> 18) & 63];
    out[j++] = tbl[(t >> 12) & 63];
    out[j++] = (i + 1 < 20) ? tbl[(t >> 6) & 63] : '=';
    out[j++] = (i + 2 < 20) ? tbl[t & 63] : '=';
  }
  out[j] = 0;
}

/* --- Minimal RFC 6455 WebSocket helpers --- */
static int send_all(SOCKET s, const char* buf, int len) {
  int sent = 0;
  while (sent < len) {
    int r = send(s, buf + sent, len - sent, 0);
    if (r <= 0) return -1;
    sent += r;
  }
  return sent;
}

/* Often called with g_cs held, by the thread that draws the widget. Whoever does not read what we send is waited for
   once, for a quarter of a second (SO_SNDTIMEO), and then loses the connection. */
static int ws_send_frame(SOCKET s, int opcode, const char* data, int len) {
  char f[1100];
  int k = 0;
  if (s == INVALID_SOCKET || len > 1024) return -1;
  f[k++] = (char)(0x80 | opcode);
  if (len < 126) {
    f[k++] = (char)len;
  } else {
    f[k++] = 126;
    f[k++] = (char)(len >> 8);
    f[k++] = (char)(len & 0xFF);
  }
  copy_mem(f + k, data, (SIZE_T)len);
  int r = send_all(s, f, k + len);
  if (r < 0) shutdown(s, SD_BOTH);
  return r;
}

static int ws_send_text(SOCKET s, const char* text) {
  return ws_send_frame(s, 1, text, str_len(text));
}

static int recv_exact(QueueChannel* ch, SOCKET s, BYTE* buf, int len) {
  int got = 0;
  while (got < len) {
    if (g_stopServer) return -1;
    int r = recv(s, (char*)(buf + got), len - got, 0);
    if (r == 0) return -1;
    if (r < 0) {
      if (WSAGetLastError() == WSAETIMEDOUT) {
        EnterCriticalSection(&g_cs);
        int kicked = (ch && ch->clientSock != s) ? 1 : 0;
        LeaveCriticalSection(&g_cs);
        if (g_stopServer || kicked) return -1;
        continue;
      }
      return -1;
    }
    got += r;
  }
  return got;
}

#define FRAME_MAX 8388608ULL

/* The next message, or nothing when the connection ends; the caller frees it */
static char* read_frame(QueueChannel* ch, SOCKET c, int* opcode, int* len) {
  BYTE h[8], mask[4];
  if (recv_exact(ch, c, h, 2) < 0) return (char*)0;
  *opcode = h[0] & 0x0F;
  int masked = (h[1] & 0x80) != 0;
  int more = (h[1] & 0x7F) == 126 ? 2 : (h[1] & 0x7F) == 127 ? 8 : 0;
  ULONGLONG n = more ? 0ULL : (ULONGLONG)(h[1] & 0x7F);
  if (more && recv_exact(ch, c, h, more) < 0) return (char*)0;
  for (int i = 0; i < more; i++) n = (n << 8) | (ULONGLONG)h[i];
  if (n > FRAME_MAX || (masked && recv_exact(ch, c, mask, 4) < 0)) return (char*)0;
  BYTE* p = (BYTE*)HeapAlloc(GetProcessHeap(), 0, (SIZE_T)n + 1);
  if (!p) return (char*)0;
  if (n > 0 && recv_exact(ch, c, p, (int)n) < 0) {
    HeapFree(GetProcessHeap(), 0, p);
    return (char*)0;
  }
  for (ULONGLONG i = 0; masked && i < n; i++) p[i] ^= mask[i & 3];
  p[n] = 0;
  *len = (int)n;
  return (char*)p;
}

/* Deletes covers that are older than maxAgeSec and says how many are left */
static int delete_old_covers(const WCHAR* dir, ULONGLONG maxAgeSec, ULONGLONG maxTmpAgeSec, ULONGLONG* bytes) {
  FILETIME nowFt;
  GetSystemTimeAsFileTime(&nowFt);
  ULONGLONG now100 = (((ULONGLONG)nowFt.dwHighDateTime) << 32) | (ULONGLONG)nowFt.dwLowDateTime;

  WCHAR pat[PATH_CAP];
  wcs_copy(pat, PATH_CAP, dir);
  wcs_append(pat, PATH_CAP, L"*");

  WIN32_FIND_DATAW fd;
  HANDLE hf = FindFirstFileW(pat, &fd);
  *bytes = 0;
  if (hf == INVALID_HANDLE_VALUE) return 0;
  int kept = 0;
  do {
    if (fd.dwFileAttributes & 0x10u) continue; /* directory */
    int n = 0;
    while (fd.cFileName[n]) n++;
    int isTmp = (n >= 4 && fd.cFileName[n-4] == L'.' && fd.cFileName[n-3] == L't' && fd.cFileName[n-2] == L'm' && fd.cFileName[n-1] == L'p');
    int isJpg = (n >= 4 && fd.cFileName[n-4] == L'.' && fd.cFileName[n-3] == L'j' && fd.cFileName[n-2] == L'p' && fd.cFileName[n-1] == L'g');
    if (!isTmp && !isJpg) continue;
    ULONGLONG mtime = (((ULONGLONG)fd.ftLastWriteTime.dwHighDateTime) << 32) | (ULONGLONG)fd.ftLastWriteTime.dwLowDateTime;
    ULONGLONG age = now100 > mtime ? (now100 - mtime) / 10000000ULL : 0ULL;
    if (age >= (isTmp ? maxTmpAgeSec : maxAgeSec)) {
      WCHAR full[PATH_CAP];
      wcs_copy(full, PATH_CAP, dir);
      wcs_append(full, PATH_CAP, fd.cFileName);
      DeleteFileW(full);
    } else {
      kept++;
      *bytes += (((ULONGLONG)fd.nFileSizeHigh) << 32) | (ULONGLONG)fd.nFileSizeLow;
    }
  } while (FindNextFileW(hf, &fd));
  FindClose(hf);
  return kept;
}

static void cleanup_old_covers_dir(const WCHAR* dir) {
  ULONGLONG bytes;
  if (!dir || !dir[0]) return;
  if (delete_old_covers(dir, 7ULL * 86400ULL, 0ULL, &bytes) > 600) delete_old_covers(dir, 86400ULL, 0ULL, &bytes);
}

/* While the widget runs: when there are too many covers, the older ones go first */
static void limit_covers(const WCHAR* dir) {
  static const unsigned int ages[] = { 7 * 86400, 86400, 6 * 3600, 3600, 600, 60 };
  ULONGLONG bytes;
  for (int i = 0; i < 6; i++) {
    if (delete_old_covers(dir, ages[i], 3600ULL, &bytes) <= 2000 && bytes <= 96ULL * 1024ULL * 1024ULL) return;
  }
}

static void ensure_cover_dir(void) {
  if (g_coverDirInit) return;
  DWORD n = GetTempPathW(220, g_coverDir);
  if (n == 0 || n >= 220) {
    g_coverDir[0] = 0;
    return;
  }
  if (g_coverDir[n - 1] != L'\\') {
    g_coverDir[n++] = L'\\';
    g_coverDir[n] = 0;
  }
  wcs_append(g_coverDir, 260, L"YTMQueueCovers\\");
  CreateDirectoryW(g_coverDir, (void*)0);
  g_coverDirInit = 1;
  cleanup_old_covers_dir(g_coverDir);
}

static void build_cover_path(WCHAR* out, int cap, const WCHAR* id, const WCHAR* ext) {
  ensure_cover_dir();
  if (!g_coverDir[0] || !id || !id[0]) { out[0] = 0; return; }
  wcs_copy(out, cap, g_coverDir);
  wcs_append(out, cap, id);
  wcs_append(out, cap, ext);
}

/* A JPEG or PNG picture of a sensible size. A file of a few KB can claim to be 60000 pixels wide, and whoever draws it
   needs gigabytes of memory then. */
static int is_small_picture(const BYTE* p, int n) {
  unsigned int w = 0, h = 0;
  if (n > 24 && p[0] == 0x89 && p[1] == 'P' && p[2] == 'N' && p[3] == 'G' && p[12] == 'I' && p[13] == 'H' && p[14] == 'D' && p[15] == 'R') {
    w = ((unsigned int)p[16] << 24) | ((unsigned int)p[17] << 16) | ((unsigned int)p[18] << 8) | p[19];
    h = ((unsigned int)p[20] << 24) | ((unsigned int)p[21] << 16) | ((unsigned int)p[22] << 8) | p[23];
  } else if (n > 4 && p[0] == 0xFF && p[1] == 0xD8) {
    int i = 2;
    while (i + 9 < n && p[i] == 0xFF) {
      BYTE m = p[i + 1];
      if (m >= 0xC0 && m <= 0xCF && m != 0xC4 && m != 0xC8 && m != 0xCC) { /* start of the frame */
        h = ((unsigned int)p[i + 5] << 8) | p[i + 6];
        w = ((unsigned int)p[i + 7] << 8) | p[i + 8];
        break;
      }
      int size = (p[i + 2] << 8) | p[i + 3];
      if (m == 0xFF) i++;
      else if (m < 0xC0 || (m >= 0xD0 && m <= 0xDA) || size < 2) break;
      else i += 2 + size;
    }
  }
  return w > 0 && h > 0 && w <= 4096 && h <= 4096;
}

static void save_cover_frame(const BYTE* payload, int plen) {
  if (plen <= 16 || plen > 131072) return;
  if (!is_hex8_ascii((const char*)payload, 8) || !is_small_picture(payload + 8, plen - 8)) return;
  WCHAR id[12];
  for (int i = 0; i < 8; i++) id[i] = (WCHAR)payload[i];
  id[8] = 0;

  WCHAR tmpPath[PATH_CAP];
  WCHAR jpgPath[PATH_CAP];
  build_cover_path(tmpPath, PATH_CAP, id, L".tmp");
  build_cover_path(jpgPath, PATH_CAP, id, L".jpg");
  if (!tmpPath[0] || !jpgPath[0]) return;

  HANDLE h = CreateFileW(tmpPath, GENERIC_WRITE, 0, (void*)0, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, (HANDLE)0);
  if (h == INVALID_HANDLE_VALUE) return;
  DWORD written = 0;
  DWORD toWrite = (DWORD)(plen - 8);
  BOOL ok = WriteFile(h, payload + 8, toWrite, &written, (void*)0);
  CloseHandle(h);
  if (ok && written == toWrite) {
    MoveFileExW(tmpPath, jpgPath, MOVEFILE_REPLACE_EXISTING);
  }
  static volatile int saved = 0; /* two threads may count here; it only says when to look */
  if (++saved >= 200) {
    saved = 0;
    limit_covers(g_coverDir);
  }
}

/* parr: where the list is kept. It is looked up under the lock, because stop_server frees the lists. */
static void parse_items_payload(QueueItem** parr, int cap, int* pCount, int* pOffset, int* pSelPos, const char* data, int len, int autoCenter) {
  int pos = 0;
  while (pos < len && data[pos] != '\n') pos++;
  if (pos < len && data[pos] == '\n') pos++;

  EnterCriticalSection(&g_cs);
  QueueItem* arr = *parr;
  if (!arr || g_stopServer) {
    LeaveCriticalSection(&g_cs);
    return;
  }
  int wasEmpty = (*pCount == 0);
  *pCount = 0;
  *pSelPos = -1;

  while (pos < len && *pCount < cap) {
    int lineStart = pos;
    while (pos < len && data[pos] != '\n') pos++;
    int lineEnd = pos;
    if (pos < len && data[pos] == '\n') pos++;
    while (lineEnd > lineStart && data[lineEnd - 1] == '\r') lineEnd--;
    if (lineEnd <= lineStart) continue;

    /* Split up to 6 tab-separated fields: idx, sel, dur, title, artist, coverId */
    const char* fStart[6];
    int fLen[6];
    int fc = 0;
    int cur = lineStart;
    for (int i = lineStart; i <= lineEnd && fc < 6; i++) {
      if (i == lineEnd || (fc < 5 && data[i] == '\t')) {
        fStart[fc] = data + cur;
        fLen[fc] = i - cur;
        fc++;
        cur = i + 1;
      }
    }
    if (fc < 4) continue;

    QueueItem* it = &arr[*pCount];
    it->origIdx = parse_int_a(fStart[0], fLen[0]);
    it->selected = parse_int_a(fStart[1], fLen[1]) != 0 ? 1 : 0;
    utf8_to_wide(fStart[2], fLen[2], it->dur, DUR_CAP);
    utf8_to_wide(fStart[3], fLen[3], it->title, STR_CAP);
    if (fc >= 5) {
      utf8_to_wide(fStart[4], fLen[4], it->artist, STR_CAP);
    } else {
      it->artist[0] = 0;
    }
    if (fc >= 6 && is_hex8_ascii(fStart[5], fLen[5])) {
      for (int k = 0; k < 8; k++) it->coverId[k] = (WCHAR)fStart[5][k];
      it->coverId[8] = 0;
    } else {
      it->coverId[0] = 0;
    }
    if (it->selected && *pSelPos < 0) {
      *pSelPos = *pCount;
    }
    (*pCount)++;
  }

  int maxOff = *pCount > VISIBLE_ROWS ? *pCount - VISIBLE_ROWS : 0;
  if (autoCenter && wasEmpty && *pSelPos >= 0) {
    int off = *pSelPos - 1;
    if (off < 0) off = 0;
    if (off > maxOff) off = maxOff;
    *pOffset = off;
  }
  if (*pOffset > maxOff) *pOffset = maxOff;
  if (*pOffset < 0) *pOffset = 0;
  LeaveCriticalSection(&g_cs);
}

static void parse_queue_payload(QueueChannel* ch, const char* data, int len) {
  parse_items_payload(&ch->items, MAX_QUEUE_ITEMS, &ch->count, &ch->offset, &ch->selectedPos, data, len, 1);
  EnterCriticalSection(&g_cs);
  ch->loadingUntilMs = 0;
  if (ch == &g_pearCh) g_dropPendingUntil = 0; /* rows carry the new numbers again */
  LeaveCriticalSection(&g_cs);
}

static void parse_liked_payload(QueueChannel* ch, const char* data, int len) {
  parse_items_payload(&ch->likedItems, MAX_QUEUE_ITEMS, &ch->likedCount, &ch->likedOffset, &ch->likedSelectedPos, data, len, 0);
  EnterCriticalSection(&g_cs);
  ch->likedLoaded = 1;
  LeaveCriticalSection(&g_cs);
}

static int pl_filtered_count(QueueChannel* ch) {
  if (ch->plFilter == 0) return ch->plCount;
  int n = 0;
  for (int i = 0; i < ch->plCount; i++) {
    if (ch->pl[i].cat == ch->plFilter) n++;
  }
  return n;
}

static int pl_nth_filtered(QueueChannel* ch, int n) {
  if (n < 0) return -1;
  if (ch->plFilter == 0) return (n < ch->plCount) ? n : -1;
  int cur = 0;
  for (int i = 0; i < ch->plCount; i++) {
    if (ch->pl[i].cat == ch->plFilter) {
      if (cur == n) return i;
      cur++;
    }
  }
  return -1;
}

static void parse_playlists_payload(QueueChannel* ch, const char* data, int len) {
  /* Expects "PLAYLISTS\n" followed by: id\tcat\tactive\ttitle\tsub\tcoverId\n */
  int pos = 0;
  while (pos < len && data[pos] != '\n') pos++;
  if (pos < len && data[pos] == '\n') pos++;

  EnterCriticalSection(&g_cs);
  ch->plCount = 0;
  while (pos < len && ch->plCount < MAX_PLAYLISTS) {
    int lineStart = pos;
    while (pos < len && data[pos] != '\n') pos++;
    int lineEnd = pos;
    if (pos < len && data[pos] == '\n') pos++;
    while (lineEnd > lineStart && data[lineEnd - 1] == '\r') lineEnd--;
    if (lineEnd <= lineStart) continue;

    const char* fStart[6];
    int fLen[6];
    int fc = 0;
    int cur = lineStart;
    for (int i = lineStart; i <= lineEnd && fc < 6; i++) {
      if (i == lineEnd || (fc < 5 && data[i] == '\t')) {
        fStart[fc] = data + cur;
        fLen[fc] = i - cur;
        fc++;
        cur = i + 1;
      }
    }
    if (fc < 4 || fLen[0] <= 0) continue;

    PlaylistItem* p = &ch->pl[ch->plCount];
    int idn = fLen[0] < (PL_ID_CAP - 1) ? fLen[0] : (PL_ID_CAP - 1);
    copy_mem(p->idUtf8, fStart[0], (SIZE_T)idn);
    p->idUtf8[idn] = 0;
    p->cat = parse_int_a(fStart[1], fLen[1]);
    if (p->cat != 1 && p->cat != 2) p->cat = 2;
    p->active = parse_int_a(fStart[2], fLen[2]) != 0 ? 1 : 0;
    utf8_to_wide(fStart[3], fLen[3], p->title, STR_CAP);
    if (fc >= 5) utf8_to_wide(fStart[4], fLen[4], p->sub, STR_CAP);
    else p->sub[0] = 0;
    if (fc >= 6 && is_hex8_ascii(fStart[5], fLen[5])) {
      for (int k = 0; k < 8; k++) p->coverId[k] = (WCHAR)fStart[5][k];
      p->coverId[8] = 0;
    } else {
      p->coverId[0] = 0;
    }
    ch->plCount++;
  }
  int fc = pl_filtered_count(ch);
  int maxOff = fc > VISIBLE_PL ? fc - VISIBLE_PL : 0;
  if (ch->plOffset > maxOff) ch->plOffset = maxOff;
  if (ch->plOffset < 0) ch->plOffset = 0;
  LeaveCriticalSection(&g_cs);
}

static QueueChannel* active_q_channel(void) {
  if (g_isPearActive) {
    if (g_pearCh.connected) return &g_pearCh;
    if (g_brCh.connected) return &g_brCh;
    return &g_pearCh;
  }
  if (g_brCh.connected) {
    if (g_brCh.count == 0 && g_brCh.plCount == 0 && g_pearCh.connected && (g_pearCh.count > 0 || g_pearCh.plCount > 0)) {
      return &g_pearCh;
    }
    return &g_brCh;
  }
  return &g_pearCh;
}

static void send_bridge_cmd(const char* cmd);

/* Call every *_locked function while holding g_cs */
static int is_kodi_name(const WCHAR* n) {
  return wcs_istartswith(n, L"Kodi");
}

/* On these sites the search field looks for channels, so songs from YouTube Music are no answer */
static int is_channel_site(const WCHAR* n) {
  return wcs_ieq(n, L"Twitch") || wcs_ieq(n, L"Kick");
}

static QueueChannel* active_search_channel_locked(void) {
  if (g_isPearActive) {
    if (g_pearCh.connected) return &g_pearCh;
    if (g_brCh.connected) return &g_brCh;
    return &g_pearCh;
  }
  if (!is_kodi_name(g_srcCurName) && (g_brCh.connected || is_channel_site(g_srcCurName))) return &g_brCh;
  return &g_pearCh;
}

static QueueChannel* search_channel_locked(void) {
  return g_sChan ? g_sChan : active_search_channel_locked();
}

static void get_view(ViewRef* v) {
  if (g_xView >= XV_HISTORY && g_xView <= XV_PICKER) {
    ExtraView* x = &g_xv[g_xView - XV_HISTORY];
    v->q = (g_xView != XV_SEARCH) ? &g_pearCh : g_sDoneChan ? g_sDoneChan : search_channel_locked();
    v->xv = x;
    v->arr = x->items;
    v->cnt = x->count;
    v->pOff = &x->offset;
    v->pSel = &x->selectedPos;
    v->mode = g_xView;
    return;
  }
  QueueChannel* q = active_q_channel();
  v->q = q;
  v->xv = (ExtraView*)0;
  if (q->viewMode == 1) {
    v->arr = q->likedItems;
    v->cnt = q->likedCount;
    v->pOff = &q->likedOffset;
    v->pSel = &q->likedSelectedPos;
    v->mode = 1;
  } else {
    v->arr = q->items;
    v->cnt = q->count;
    v->pOff = &q->offset;
    v->pSel = &q->selectedPos;
    v->mode = 0;
  }
}

static int search_pending(void) {
  return (g_sLen > 0 && g_sDoneSeq != g_sSeq) ? 1 : 0;
}

static void send_search_to_locked(QueueChannel* ch) {
  g_sChan = ch;
  if (!ch || ch->clientSock == INVALID_SOCKET || g_sLen <= 0) return;
  char cmd[SEARCH_CAP * 3 + 40];
  int k = append_a(cmd, 0, (int)sizeof(cmd), "SEARCH ");
  k += int_to_ascii(g_sSeq, cmd + k);
  cmd[k++] = ' ';
  cmd[k] = 0;
  g_sText[g_sLen] = 0;
  append_w8(cmd, k, (int)sizeof(cmd), g_sText);
  ws_send_text(ch->clientSock, cmd);
  g_sSentSeq = g_sSeq;
}

static void send_search_locked(void) {
  send_search_to_locked(active_search_channel_locked());
}

static void request_xview_locked(void) {
  if (g_xView == XV_SEARCH) {
    if (g_sLen > 0) send_search_locked();
    return;
  }
  if (g_pearCh.clientSock == INVALID_SOCKET) return;
  if (g_xView == XV_HISTORY) ws_send_text(g_pearCh.clientSock, "HISTORY");
  else if (g_xView == XV_PICKER) ws_send_text(g_pearCh.clientSock, "PICKER");
}

static void clear_xv(ExtraView* x) {
  x->count = 0;
  x->offset = 0;
  x->selectedPos = -1;
  x->loaded = 0;
  x->sub[0] = 0;
}

static void clear_results_locked(void) {
  clear_xv(&g_xv[XV_SEARCH - XV_HISTORY]);
  g_sDoneSeq = 0;
  g_sDoneChan = (QueueChannel*)0;
}

static void open_xview_locked(int mode) {
  g_xView = mode;
  if (mode < XV_HISTORY || mode > XV_PICKER) { g_xView = XV_NONE; return; }
  if (mode != XV_SEARCH) clear_xv(&g_xv[mode - XV_HISTORY]);
  request_xview_locked();
}

static void search_reset_locked(void) {
  g_sLen = 0;
  g_sCaret = 0;
  g_sText[0] = 0;
  g_sSeq++;
  g_sErr = 0;
  g_sChan = (QueueChannel*)0;
  clear_results_locked();
  if (g_xView == XV_SEARCH) g_xView = XV_NONE;
}

static void channel_opened_locked(QueueChannel* ch) {
  ws_send_text(ch->clientSock, "GET"); /* the current queue */
  if (ch->isPear) g_stateResend = 1;
  if (g_xView == XV_SEARCH) {
    /* An answer that was lost with the old connection does not come by itself */
    if (search_pending() && search_channel_locked() == ch) send_search_to_locked(ch);
  } else if (ch->isPear) {
    request_xview_locked();
  }
}

static void channel_closed_locked(QueueChannel* ch) {
  ch->clientSock = INVALID_SOCKET;
  ch->connected = 0;
  ch->count = 0;
  ch->selectedPos = -1;
  ch->offset = 0;
  ch->likedCount = 0;
  ch->likedSelectedPos = -1;
  ch->likedOffset = 0;
  ch->likedLoaded = 0;
  ch->viewMode = 0;
  ch->loadingUntilMs = 0;
  ch->plCount = 0;
  ch->plOffset = 0;
  wcs_copy(ch->tab2Label, 32, L"YouTube");
  ch->siteName[0] = 0;
  if (g_sDoneChan == ch) clear_results_locked();
  if (ch->isPear) {
    clear_xv(&g_xv[0]); /* Recently played */
    clear_xv(&g_xv[XV_PICKER - XV_HISTORY]);
    /* The sleep timer stays: the bridge keeps it, and without YouTube Music it still stops Kodi */
    g_noteUntilMs = 0;
  } else {
    g_pipActive = 0;
    if (g_sChan == ch) {
      g_sChan = (QueueChannel*)0;
      if (g_xView == XV_SEARCH) g_xView = XV_NONE;
    }
  }
}

static void parse_search_frame(QueueChannel* ch, const char* data, int len) {
  /* "SEARCHRES <nr> <NEW|UPD|ERR> [opis]\n" + wiersze jak w kolejce */
  int p = 10;
  int seq = parse_int_a(data + p, len - p);
  while (p < len && data[p] != ' ' && data[p] != '\n') p++;
  int isErr = (p + 1 < len && data[p] == ' ' && data[p + 1] == 'E') ? 1 : 0;
  int isNew = (p + 1 < len && data[p] == ' ' && data[p + 1] == 'N') ? 1 : 0;
  int ls = (p < len && data[p] == ' ') ? p + 1 : p;
  while (ls < len && data[ls] != ' ' && data[ls] != '\n') ls++;
  if (ls < len && data[ls] == ' ') ls++;
  int le = ls;
  while (le < len && data[le] != '\n') le++;
  ExtraView* x = &g_xv[XV_SEARCH - XV_HISTORY];
  EnterCriticalSection(&g_cs);
  int stale = (seq != g_sSeq || (g_sChan && ch != g_sChan));
  /* The browser could not search (no such tab, a site without search): ask YouTube Music instead of showing an error */
  int moved = (!stale && isErr && ch == &g_brCh && g_pearCh.clientSock != INVALID_SOCKET &&
               !is_channel_site(g_srcCurName) && !is_channel_site(g_brCh.siteName)) ? 1 : 0;
  if (moved) send_search_to_locked(&g_pearCh);
  LeaveCriticalSection(&g_cs);
  if (stale || moved) return; /* the user has already entered something else, or the bridge will answer */
  parse_items_payload(&x->items, XV_CAP, &x->count, &x->offset, &x->selectedPos, data, len, 0);
  EnterCriticalSection(&g_cs);
  if (isNew) {
    x->offset = 0;
    g_hiRow = -1;
  }
  utf8_to_wide(data + ls, le - ls, x->sub, STR_CAP);
  if (!x->sub[0] && ch == &g_pearCh && !g_isPearActive) wcs_copy(x->sub, STR_CAP, L"YouTube Music"); /* the results are not from the player shown in the widget */
  x->loaded = 1;
  g_sDoneSeq = seq;
  g_sDoneChan = ch;
  g_sErr = isErr;
  LeaveCriticalSection(&g_cs);
}

static void parse_xlist_frame(ExtraView* x, const char* data, int len, int hdrLen) {
  /* "HISTORY\n..." albo "PICKER <opis>\n..." */
  int e = hdrLen;
  while (e < len && data[e] != '\n') e++;
  parse_items_payload(&x->items, XV_CAP, &x->count, &x->offset, &x->selectedPos, data, len, 0);
  EnterCriticalSection(&g_cs);
  int s = hdrLen;
  if (s < e && data[s] == ' ') s++;
  utf8_to_wide(data + s, e - s, x->sub, STR_CAP);
  x->loaded = 1;
  LeaveCriticalSection(&g_cs);
}

/* Frames come only from the bridge; 1 means handled */
static int handle_bridge_frame(const char* p, int len) {
  if (starts_a(p, len, "HISTORY")) {
    parse_xlist_frame(&g_xv[XV_HISTORY - XV_HISTORY], p, len, 7);
    return 1;
  }
  if (starts_a(p, len, "PICKER")) {
    parse_xlist_frame(&g_xv[XV_PICKER - XV_HISTORY], p, len, 6);
    return 1;
  }
  if (starts_a(p, len, "NOTE ")) { /* NOTE <ms> <tekst> */
    int i = 5;
    int ms = parse_int_a(p + i, len - i);
    while (i < len && p[i] != ' ') i++;
    if (i < len) i++;
    if (ms < 0) ms = 0;
    if (ms > 15000) ms = 15000;
    EnterCriticalSection(&g_cs);
    utf8_to_wide(p + i, len - i, g_note, STR_CAP);
    g_noteUntilMs = GetTickCount64() + (ULONGLONG)ms;
    LeaveCriticalSection(&g_cs);
    return 1;
  }
  if (starts_a(p, len, "SLEEP")) { /* SLEEP | SLEEP <epoka s> | SLEEP 0 <opis> */
    EnterCriticalSection(&g_cs);
    g_sleepMode = 0;
    g_sleepUntilSec = 0;
    g_sleepLabel[0] = 0;
    if (len > 6) {
      int i = 6;
      ULONGLONG t = parse_u64_a(p + i, len - i);
      while (i < len && p[i] != ' ') i++;
      if (i < len) i++;
      utf8_to_wide(p + i, len - i, g_sleepLabel, 48);
      if (t > 0ULL) { g_sleepMode = 1; g_sleepUntilSec = t; }
      else if (g_sleepLabel[0]) g_sleepMode = 2;
    }
    LeaveCriticalSection(&g_cs);
    return 1;
  }
  if (starts_a(p, len, "OPTS ")) {
    const char* a = str_find(p, "AutoResume=");
    const char* d = str_find(p, "Duck=");
    EnterCriticalSection(&g_cs);
    if (a) g_optAutoResume = (a[11] != '0') ? 1 : 0;
    if (d) g_optDuck = (d[5] != '0') ? 1 : 0;
    LeaveCriticalSection(&g_cs);
    return 1;
  }
  if (starts_a(p, len, "PAUSEEXT")) {
    g_pauseExtReq = 1;
    return 1;
  }
  return 0;
}

static int is_rm_or_taskbar_cls(const WCHAR* cls) {
  return wcs_ieq(cls, L"RainmeterMeterWindow") ||
         wcs_ieq(cls, L"Shell_TrayWnd") ||
         wcs_ieq(cls, L"Shell_SecondaryTrayWnd") ||
         wcs_ieq(cls, L"TaskListThumbnailWnd") ||
         wcs_ieq(cls, L"XamlExplorerHostIslandWindow");
}

static void sample_last_non_rm_fg(void) {
  HWND fg = GetForegroundWindow();
  if (!fg || !IsWindowVisible(fg) || IsIconic(fg)) return;
  WCHAR cls[64];
  cls[0] = 0;
  GetClassNameW(fg, cls, 64);
  if (cls[0] && !is_rm_or_taskbar_cls(cls)) {
    g_lastNonRmFg = fg;
  }
}

#ifndef PIPTEST_NO_SENDINPUT
static void send_vk_tap(WORD vk) {
  WORD scan = (WORD)MapVirtualKeyW((UINT)vk, 0);
  if (scan == 0 && vk == VK_F20_KEY) scan = 0x6B;
  INPUT_X64 inp[2];
  zero_mem(inp, sizeof(inp));
  inp[0].type = INPUT_KEYBOARD;
  inp[0].ki.wVk = vk;
  inp[0].ki.wScan = scan;
  inp[0].ki.dwFlags = 0;
  inp[1].type = INPUT_KEYBOARD;
  inp[1].ki.wVk = vk;
  inp[1].ki.wScan = scan;
  inp[1].ki.dwFlags = KEYEVENTF_KEYUP;
  SendInput(2, inp, (int)sizeof(INPUT_X64));
}
#endif

static DWORD __stdcall pip_key_thread_fn(void* param) {
  (void)param;
#ifdef PIPTEST_NO_SENDINPUT
  Sleep(20);
  g_pipThreadBusy = 0;
  return 0;
#else
  HWND chromeFg = (HWND)0;
  WCHAR cls[64];
  for (int i = 0; i < 40 && !g_stopServer; i++) {
    HWND fg = GetForegroundWindow();
    if (fg) {
      cls[0] = 0;
      GetClassNameW(fg, cls, 64);
      if (wcs_istartswith(cls, L"Chrome_WidgetWin_")) {
        chromeFg = fg;
        break;
      }
    }
    Sleep(15);
  }

  if (chromeFg && !g_stopServer && !g_pipActive) {
    Sleep(25);
    send_vk_tap(VK_F20_KEY);
    for (int i = 0; i < 12 && !g_stopServer && !g_pipAcked && !g_pipActive; i++) Sleep(15);

    /* If Chrome's omnibox/bookmarks bar had keyboard focus, F6 moves focus into the webpage */
    for (int hop = 0; hop < 2 && !g_stopServer && !g_pipAcked && !g_pipActive; hop++) {
      if (GetForegroundWindow() != chromeFg) break;
      send_vk_tap(VK_F6_KEY);
      Sleep(45);
      if (g_stopServer || g_pipAcked || g_pipActive) break;
      send_vk_tap(VK_F20_KEY);
      for (int i = 0; i < 11 && !g_stopServer && !g_pipAcked && !g_pipActive; i++) Sleep(15);
    }

    if (g_pipAcked || g_pipActive) {
      for (int i = 0; i < 14 && !g_stopServer && !g_pipActive; i++) Sleep(15);
      Sleep(g_pipWasMin ? 190 : 90);
      HWND prev = g_pipPrevFg;
      if (!g_stopServer && prev && prev != chromeFg && IsWindow(prev) && IsWindowVisible(prev) && !IsIconic(prev)) {
        cls[0] = 0;
        GetClassNameW(prev, cls, 64);
        if (cls[0] && !is_rm_or_taskbar_cls(cls)) {
          SetForegroundWindow(prev);
        }
      }
    }
  }

  g_pipThreadBusy = 0;
  return 0;
#endif
}

static void start_pip_key_worker(int wasMin) {
  EnterCriticalSection(&g_cs);
  if (g_pipThreadBusy || g_stopServer) {
    LeaveCriticalSection(&g_cs);
    return;
  }
  if (g_pipThread) {
    if (WaitForSingleObject(g_pipThread, 0) == WAIT_OBJECT_0) {
      CloseHandle(g_pipThread);
      g_pipThread = (HANDLE)0;
    } else {
      LeaveCriticalSection(&g_cs);
      return;
    }
  }
  g_pipWasMin = wasMin ? 1 : 0;
  g_pipThreadBusy = 1;
  HANDLE th = CreateThread((void*)0, 0, pip_key_thread_fn, (void*)0, 0, (DWORD*)0);
  if (th) g_pipThread = th;
  else g_pipThreadBusy = 0;
  LeaveCriticalSection(&g_cs);
}

/* --- Who may connect ---
   Port 8976 is for the bridge alone: it signs every request (ytm_auth.h), and our answer proves that we know the secret
   too. Port 8975 is for our browser extension: the browser names it in Origin, and the program at the other end must
   belong to this Windows user. A request has to be complete within 3 seconds. */
#define HANDSHAKE_MS 3000ULL
#define REQUEST_CAP 16384 /* a browser adds the cookies that other programs on 127.0.0.1 have set */
#define ANSWER_CAP 512
#define EXTENSION_ID "pahklfafaclenfchmekchpddimkffmak" /* Chrome Web Store; Edge installs it from there too */

static char lower_a(char c) { return (c >= 'A' && c <= 'Z') ? (char)(c + 32) : c; }

static int str_ieq(const char* a, const char* b) {
  while (*a && lower_a(*a) == lower_a(*b)) { a++; b++; }
  return lower_a(*a) == lower_a(*b);
}

/* Everything up to the empty line after the headers; the caller frees it */
static char* read_request(SOCKET c) {
  char* req = (char*)HeapAlloc(GetProcessHeap(), 0, REQUEST_CAP + 1);
  ULONGLONG until = GetTickCount64() + HANDSHAKE_MS;
  int total = 0;
  while (req && total < REQUEST_CAP && !g_stopServer && GetTickCount64() < until) {
    int r = recv(c, req + total, REQUEST_CAP - total, 0);
    if (r == 0 || (r < 0 && WSAGetLastError() != WSAETIMEDOUT)) break;
    if (r < 0) continue;
    int from = total > 3 ? total - 3 : 0;
    total += r;
    req[total] = 0;
    if (str_find(req + from, "\r\n\r\n")) return req;
  }
  if (req) HeapFree(GetProcessHeap(), 0, req);
  return (char*)0;
}

/* "GET /path HTTP/1.1" */
static int http_request_line(const char* req, char method[8], char* target, int cap) {
  int i = 0, n = 0;
  while (i < 7 && req[i] >= 'A' && req[i] <= 'Z') { method[i] = req[i]; i++; }
  method[i] = 0;
  if (req[i++] != ' ') return 0;
  while (req[i] > ' ' && req[i] < 127 && n < cap - 1) target[n++] = req[i++];
  target[n] = 0;
  return target[0] == '/' && starts_a(req + i, 6, " HTTP/");
}

/* The value of a header (its name in small letters here, in any case in the request); -1 when it is not there.
   A value that does not fit is cut. It cannot pass for a good one then, because all of those are shorter. */
static int http_header(const char* req, const char* name, char* out, int cap) {
  out[0] = 0;
  for (const char* p = str_find(req, "\r\n"); p && p[2] != '\r'; p = str_find(p + 2, "\r\n")) {
    const char* s = p + 2;
    int i = 0, n = 0;
    while (name[i] && lower_a(s[i]) == name[i]) i++;
    if (name[i] || s[i] != ':') continue;
    s += i + 1;
    while (*s == ' ' || *s == '\t') s++;
    while (*s && *s != '\r' && *s != '\n' && n < cap - 1) out[n++] = *s++;
    while (n > 0 && (out[n - 1] == ' ' || out[n - 1] == '\t')) n--;
    out[n] = 0;
    return n;
  }
  return -1;
}

/* A web page can reach us under a host name of its own (DNS rebinding) */
static int is_local_host(const char* req, int port) {
  char host[64], want[32];
  http_header(req, "host", host, 64);
  int_to_ascii(port, want + append_a(want, 0, 32, "127.0.0.1:"));
  if (str_ieq(host, want)) return 1;
  int_to_ascii(port, want + append_a(want, 0, 32, "localhost:"));
  return str_ieq(host, want);
}

/* Is this request to port 8976 signed by the bridge, and not a copy of an earlier one? Gives back the secret and the
   random part of the signature, which the answer needs. */
static int is_signed(const char* method, const char* target, const char* sig, char secret[65], char nonce[33]) {
  static struct { ULONGLONG until; char nonce[32]; } used[256];
  static int next = 0;
  char sec[16], hex[65];
  int n = 0;
  while (n < 12 && sig[n] >= '0' && sig[n] <= '9') { sec[n] = sig[n]; n++; }
  sec[n] = 0;
  const char* p = sig + n; /* ":<32 hex>:<64 hex>" */
  if (n < 9 || str_len(p) != 98 || p[0] != ':' || !is_hex(p + 1, 32) || p[33] != ':' || !is_hex(p + 34, 64)) return 0;
  for (int i = 0; i < 32; i++) nonce[i] = p[1 + i];
  nonce[32] = 0;
  ULONGLONG t = parse_u64_a(sec, n), now = auth_now_sec();
  if (t + 60ULL < now || t > now + 60ULL || !auth_secret(secret)) return 0;
  request_mac(secret, "queue", method, target, sec, nonce, hex);
  if (!same_hex(hex, p + 34, 64)) return 0;

  int fresh = 1;
  EnterCriticalSection(&g_cs);
  for (int i = 0; i < 256 && fresh; i++) fresh = used[i].until < now || !same_hex(used[i].nonce, nonce, 32);
  if (fresh) {
    for (int i = 0; i < 32; i++) used[next].nonce[i] = nonce[i];
    used[next].until = now + 120ULL;
    next = (next + 1) % 256;
  }
  LeaveCriticalSection(&g_cs);
  return fresh;
}

/* A copy of the extension loaded from a folder has an ID of its own: it can be added, one per line, to
   %APPDATA%\Rainmeter\ytm_dev_extensions.txt (the bridge reads the same file) */
static int is_our_extension(const char* origin) {
  const char* id = str_find(origin, "://");
  if (!id || !(starts_a(origin, str_len(origin), "chrome-extension://") || starts_a(origin, str_len(origin), "extension://"))) return 0;
  id += 3;
  if (str_len(id) != 32) return 0;
  for (int i = 0; i < 32; i++) if (id[i] < 'a' || id[i] > 'p') return 0;
  if (str_ieq(id, EXTENSION_ID)) return 1;

  WCHAR path[400];
  DWORD n = ExpandEnvironmentStringsW(L"%APPDATA%\\Rainmeter\\ytm_dev_extensions.txt", path, 400);
  char* list = n > 2 && n <= 400 ? (char*)HeapAlloc(GetProcessHeap(), 0, 4097) : (char*)0;
  int len = list ? read_small_file(path, (BYTE*)list, 4096) : -1;
  int found = 0;
  int at = len >= 3 && (BYTE)list[0] == 0xEF ? 3 : 0; /* Notepad may put a byte order mark first */
  for (; at < len && !found; at++) { /* `at` = the start of a line */
    int e = at;
    while (e < len && list[e] != '\n') e++;
    int end = e;
    while (end > at && (list[end - 1] == '\r' || list[end - 1] == ' ')) end--;
    found = end - at == 32 && starts_a(list + at, 32, id);
    at = e;
  }
  if (list) HeapFree(GetProcessHeap(), 0, list);
  return found;
}

typedef struct { DWORD state, localAddr, localPort, remoteAddr, remotePort, pid; } TcpRow; /* MIB_TCPROW_OWNER_PID */
#define TCP_LISTENS 2u
#define LOOPBACK 0x0100007Fu /* 127.0.0.1, as the table has it */

static int tcp_port(DWORD p) { return (int)(((p & 0xFFu) << 8) | ((p >> 8) & 0xFFu)); }

/* The number of rows, then all connections and listeners on this PC; the caller frees it */
static DWORD* tcp_table(void) {
  DWORD size = 65536;
  for (int tries = 0; tries < 5; tries++) {
    DWORD* t = (DWORD*)HeapAlloc(GetProcessHeap(), 0, size);
    DWORD need = size;
    DWORD err = t ? GetExtendedTcpTable(t, &need, 0, AF_INET, 5 /* TCP_TABLE_OWNER_PID_ALL */, 0) : 8u;
    if (!err) return t;
    if (t) HeapFree(GetProcessHeap(), 0, t);
    if (err != 122u /* ERROR_INSUFFICIENT_BUFFER */) break;
    size = need + 16384; /* new connections may appear before the next try */
  }
  return (DWORD*)0;
}

/* The program at the end `localPort` of a connection to `remotePort`, both on 127.0.0.1; 0 = there is no such connection */
static DWORD connection_owner(int localPort, int remotePort) {
  DWORD pid = 0;
  DWORD* t = tcp_table();
  if (!t) return 0;
  const TcpRow* row = (const TcpRow*)(t + 1);
  for (DWORD i = 0; i < t[0] && !pid; i++, row++) {
    if (row->state != TCP_LISTENS && row->localAddr == LOOPBACK && row->remoteAddr == LOOPBACK &&
        tcp_port(row->localPort) == localPort && tcp_port(row->remotePort) == remotePort) pid = row->pid;
  }
  HeapFree(GetProcessHeap(), 0, t);
  return pid;
}

/* WebNowPlaying is a plugin in this same Rainmeter. It cannot prove anything about itself, so we do it: whoever wants to
   talk to its port asks here first whether the port belongs to this program and to no other. */
static int wnp_port_is_ours(void) {
  int ours = 0, others = 0;
  DWORD* t = tcp_table();
  if (!t) return 0;
  const TcpRow* row = (const TcpRow*)(t + 1);
  for (DWORD i = 0; i < t[0]; i++, row++) {
    if (row->state != TCP_LISTENS || tcp_port(row->localPort) != WNP_PORT) continue;
    if (row->pid == GetCurrentProcessId()) ours++;
    else others++;
  }
  HeapFree(GetProcessHeap(), 0, t);
  return ours && !others;
}

static int token_user(HANDLE process, ULONGLONG* buf, DWORD size) {
  HANDLE tok = (HANDLE)0;
  DWORD n = 0;
  if (!OpenProcessToken(process, 0x0008u /* TOKEN_QUERY */, &tok)) return 0;
  BOOL ok = GetTokenInformation(tok, 1 /* TokenUser */, buf, size, &n);
  CloseHandle(tok);
  return ok != 0;
}

/* Windows lets nobody look into the programs of another user, so whatever we cannot check is not ours */
static int is_our_user(DWORD pid) {
  ULONGLONG a[16], b[16]; /* a pointer to the user's ID, and the ID itself: 84 bytes at most */
  if (!pid) return 0;
  if (pid == GetCurrentProcessId()) return 1;
  HANDLE p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
  if (!p) return 0;
  int ok = token_user(p, a, sizeof(a)) && token_user(GetCurrentProcess(), b, sizeof(b)) && EqualSid((void*)a[0], (void*)b[0]);
  CloseHandle(p);
  return ok;
}

/* The extension cannot read files, so it gets a key of its own when it meets this widget for the first time:
     /v2?id=<32 hex: this copy of the extension>&n=<32 hex: a random question>          and &new=1 while it has no key
     HELLO <the answer to the question, made with its key>[ <the key>]
   From then on it only talks to a widget that knows the key. 0 = not a proper request. */
static int extension_hello(const char* target, char* out, int cap) {
  char secret[65], part[33], key[65], hex[65];
  Mac m;
  const char* p = target + 7;
  if (!starts_a(target, str_len(target), "/v2?id=") || str_len(p) < 67 || !is_hex(p, 32) || !starts_a(p + 32, 3, "&n=") || !is_hex(p + 35, 32)) return 0;
  int isNew = str_ieq(p + 67, "&new=1");
  if (p[67] && !isNew) return 0;
  int k = append_a(out, 0, cap, "HELLO ");
  if (!auth_secret(secret)) {
    append_a(out, k, cap, "none");
    return 1;
  }
  for (int i = 0; i < 32; i++) part[i] = p[i];
  part[32] = 0;
  mac_start(&m, secret);
  mac_add(&m, "ext\n");
  mac_add(&m, part);
  mac_end(&m, key);
  for (int i = 0; i < 32; i++) part[i] = p[35 + i];
  mac_start(&m, key);
  mac_add(&m, "hello\n");
  mac_add(&m, part);
  mac_end(&m, hex);
  k = append_a(out, k, cap, hex);
  if (isNew) append_a(out, append_a(out, k, cap, " "), cap, key);
  return 1;
}

/* Writes the answer to a request. 1 = the connection becomes a WebSocket, and `hello` (if any) is its first message. */
static int answer_request(QueueChannel* ch, const char* req, int peerPort, char out[ANSWER_CAP], char hello[160]) {
  char method[8], target[200], origin[80], key[80], sig[AUTH_HEADER_CAP], secret[65], nonce[33], hex[65];
  Mac m;
  int k = append_a(out, 0, ANSWER_CAP, "HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
  if (!http_request_line(req, method, target, 200) || !is_local_host(req, ch->port)) return 0;
  int fromBrowser = http_header(req, "origin", origin, 80) >= 0;
  int isWs = http_header(req, "sec-websocket-key", key, 40) >= 0;
  if (isWs && (str_len(key) != 24 || !str_ieq(method, "GET"))) return 0;

  if (ch->isPear) {
    http_header(req, "x-ytm-auth", sig, AUTH_HEADER_CAP);
    if (fromBrowser || !is_signed(method, target, sig, secret, nonce)) return 0;
    if (!isWs) {
      /* /wnp?port=<n>: the bridge is connected to WebNowPlaying from this port. Is it really the plugin in here? */
      int len = str_len(target);
      int port = starts_a(target, len, "/wnp?port=") ? parse_int_a(target + 10, len - 10) : 0;
      int ours = port > 0 && connection_owner(WNP_PORT, port) == GetCurrentProcessId();
      if (ours) {
        mac_start(&m, secret);
        mac_add(&m, "wnp\nOK\n");
        mac_add(&m, nonce);
        mac_end(&m, hex);
      }
      k = append_a(out, 0, ANSWER_CAP, "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nConnection: close\r\nContent-Length: ");
      k = append_a(out, k, ANSWER_CAP, ours ? "64\r\n\r\n" : "2\r\n\r\n");
      append_a(out, k, ANSWER_CAP, ours ? hex : "NO");
      return 0;
    }
    if (!str_ieq(target, "/")) return 0;
  } else if (!isWs) {
    /* The extension quietly checks whether the widget is running before it opens a WebSocket */
    if (str_ieq(method, "GET") || str_ieq(method, "HEAD")) append_a(out, 0, ANSWER_CAP, "HTTP/1.1 204 No Content\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n");
    return 0;
  } else {
    if (!is_our_extension(origin) || !is_our_user(connection_owner(peerPort, ch->port))) return 0;
    if (starts_a(target, str_len(target), "/v2") && !extension_hello(target, hello, 160)) return 0; /* older versions ask for "/" */
  }

  BYTE hash[20];
  char b64[32];
  if (ch->isPear) {
    mac_start(&m, secret);
    mac_add(&m, "queue-server\n");
    mac_add(&m, key);
    mac_end(&m, hex);
  }
  int n = append_a(key, 24, 80, "258EAFA5-E914-47DA-95CA-C5AB0DC85B11");
  sha1_calc((const BYTE*)key, (unsigned int)n, hash);
  base64_enc20(hash, b64);
  k = append_a(out, 0, ANSWER_CAP, "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ");
  k = append_a(out, k, ANSWER_CAP, b64);
  if (ch->isPear) k = append_a(out, append_a(out, k, ANSWER_CAP, "\r\nX-YTM-Auth: "), ANSWER_CAP, hex);
  append_a(out, k, ANSWER_CAP, "\r\n\r\n");
  return 1;
}

static void handle_text(QueueChannel* ch, SOCKET c, const char* p, int len) {
  if (starts_a(p, len, "SEARCHRES ")) {
    parse_search_frame(ch, p, len);
  } else if (ch->isPear && handle_bridge_frame(p, len)) {
    /* handled */
  } else if (starts_a(p, len, "QUEUE")) {
    parse_queue_payload(ch, p, len);
  } else if (starts_a(p, len, "LIKED")) {
    parse_liked_payload(ch, p, len);
  } else if (starts_a(p, len, "PLAYLISTS")) {
    parse_playlists_payload(ch, p, len);
  } else if (starts_a(p, len, "SITE ")) {
    WCHAR newSite[40];
    int sn = len - 5;
    while (sn > 0 && (p[5 + sn - 1] == '\r' || p[5 + sn - 1] == '\n' || p[5 + sn - 1] == ' ')) sn--;
    utf8_to_wide(p + 5, sn, newSite, 40);
    EnterCriticalSection(&g_cs);
    int changed = !wcs_ieq(ch->siteName, newSite);
    wcs_copy(ch->siteName, 40, newSite);
    if (str_find(p + 5, "SoundCloud")) wcs_copy(ch->tab2Label, 32, L"SoundCloud");
    else if (str_find(p + 5, "Spotify")) wcs_copy(ch->tab2Label, 32, L"Spotify");
    else wcs_copy(ch->tab2Label, 32, L"YouTube");
    if (changed && g_xView == XV_SEARCH && g_sChan == ch) search_reset_locked();
    LeaveCriticalSection(&g_cs);
  } else if (ch->isPear) {
    /* everything below comes from the extension */
  } else if (starts_a(p, len, "EXT_PLAYING")) {
    char cmd[64];
    int k = append_a(cmd, 0, 64, "CMD AUTOPAUSE "), s = 11;
    while (s < len && p[s] == ' ') s++;
    if (s >= len) k = append_a(cmd, k, 64, "browser");
    while (s < len && k < 60 && p[s] >= 32 && p[s] < 127) cmd[k++] = p[s++];
    cmd[k] = 0;
    send_bridge_cmd(cmd);
  } else if (starts_a(p, len, "PIPSTATE ")) {
    g_pipActive = p[9] == '1';
    if (g_pipActive) g_pipAcked = 1;
  } else if (starts_a(p, len, "PIP_ACK")) {
    if (g_pipThreadBusy) g_pipAcked = 1;
  } else if (starts_a(p, len, "PIP_NEED_KEY")) {
    /* We press a key in the browser only when the user has just clicked the PiP button, and once for each click */
    if (GetTickCount64() < g_pipPendingUntilMs) {
      g_pipPendingUntilMs = 0;
      start_pip_key_worker(len >= 14 && p[13] == '1');
    }
  } else if (starts_a(p, len, "WNPCHECK")) {
    int ours = wnp_port_is_ours();
    EnterCriticalSection(&g_cs);
    if (ch->clientSock == c) ws_send_text(c, ours ? "WNPCHECK 1" : "WNPCHECK 0");
    LeaveCriticalSection(&g_cs);
  }
}

static void handle_client(QueueChannel* ch, SOCKET c, int peerPort) {
  DWORD rcvTmo = 250, sndTmo = 250;
  setsockopt(c, SOL_SOCKET, SO_RCVTIMEO, (const char*)&rcvTmo, sizeof(rcvTmo));
  setsockopt(c, SOL_SOCKET, SO_SNDTIMEO, (const char*)&sndTmo, sizeof(sndTmo));
  int noDelay = 1; /* without this, commands can wait ~40–200 ms for the frame header response */
  setsockopt(c, 6 /* IPPROTO_TCP */, 1 /* TCP_NODELAY */, (const char*)&noDelay, sizeof(noDelay));

  char answer[ANSWER_CAP], hello[160];
  hello[0] = 0;
  char* req = read_request(c);
  if (!req) return;
  int isWs = answer_request(ch, req, peerPort, answer, hello);
  HeapFree(GetProcessHeap(), 0, req);
  if (send_all(c, answer, str_len(answer)) < 0 || !isWs) return;
  if (hello[0] && ws_send_text(c, hello) < 0) return;

  EnterCriticalSection(&g_cs);
  if (g_stopServer) {
    LeaveCriticalSection(&g_cs);
    return;
  }
  if (ch->clientSock != INVALID_SOCKET) shutdown(ch->clientSock, SD_BOTH); /* its own client_thread_fn closes it */
  ch->clientSock = c;
  ch->connected = 1;
  channel_opened_locked(ch);
  LeaveCriticalSection(&g_cs);

  ULONGLONG coversSince = GetTickCount64();
  int covers = 0;
  while (!g_stopServer) {
    int opcode = 0, len = 0;
    char* p = read_frame(ch, c, &opcode, &len);
    if (!p) break;
    if (opcode == 9) { /* PING -> PONG */
      EnterCriticalSection(&g_cs);
      if (ch->clientSock == c) ws_send_frame(c, 10, p, len < 125 ? len : 125);
      LeaveCriticalSection(&g_cs);
    } else if (opcode == 1) { /* TEXT */
      handle_text(ch, c, p, len);
    } else if (opcode == 2) { /* BINARY: 8-char hex coverId + the picture. No list needs more than 600 of them a minute. */
      ULONGLONG now = GetTickCount64();
      if (now - coversSince > 60000ULL) { coversSince = now; covers = 0; }
      if (++covers <= 600) save_cover_frame((const BYTE*)p, len);
    }
    HeapFree(GetProcessHeap(), 0, p);
    if (opcode == 8) break; /* CLOSE */
  }

  EnterCriticalSection(&g_cs);
  if (ch->clientSock == c) channel_closed_locked(ch);
  LeaveCriticalSection(&g_cs);
}

static DWORD __stdcall client_thread_fn(void* param) {
  ClientParam* cp = (ClientParam*)param;
  QueueChannel* ch = cp->ch;
  ClientSlot* slot = cp->slot;
  SOCKET c = cp->sock;
  int peerPort = cp->peerPort;
  HeapFree(GetProcessHeap(), 0, cp);
  handle_client(ch, c, peerPort);
  EnterCriticalSection(&g_cs);
  if (slot->sock == c) slot->sock = INVALID_SOCKET;
  LeaveCriticalSection(&g_cs);
  shutdown(c, SD_BOTH);
  closesocket(c);
  return 0;
}

/* Starts a thread for a new connection, or closes it when there are too many already */
static void start_client(QueueChannel* ch, SOCKET c, int peerPort) {
  ClientParam* cp = (ClientParam*)HeapAlloc(GetProcessHeap(), 0, sizeof(ClientParam));
  ClientSlot* slot = (ClientSlot*)0;
  int started = 0;
  EnterCriticalSection(&g_cs);
  for (int i = 0; i < MAX_CLIENTS; i++) {
    ClientSlot* s = &ch->clients[i];
    if (s->thread && WaitForSingleObject(s->thread, 0) == WAIT_OBJECT_0) {
      CloseHandle(s->thread);
      s->thread = (HANDLE)0;
    }
    if (!s->thread && !slot) slot = s;
  }
  if (cp && slot && !g_stopServer) {
    cp->ch = ch;
    cp->slot = slot;
    cp->sock = c;
    cp->peerPort = peerPort;
    slot->sock = c;
    slot->thread = CreateThread((void*)0, 0, client_thread_fn, cp, 0, (DWORD*)0);
    started = slot->thread != (HANDLE)0;
    if (!started) slot->sock = INVALID_SOCKET;
  }
  LeaveCriticalSection(&g_cs);
  if (started) return;
  if (cp) HeapFree(GetProcessHeap(), 0, cp);
  shutdown(c, SD_BOTH);
  closesocket(c);
}

static DWORD __stdcall server_thread_fn(void* param) {
  QueueChannel* ch = (QueueChannel*)param;
  WSADATA wsa;
  if (WSAStartup(0x0202, &wsa) != 0) return 1;

  SOCKET ls = socket(AF_INET, SOCK_STREAM, 0);
  if (ls == INVALID_SOCKET) return 1;

  /* Exclusive access keeps an older plugin copy or another program from taking this port */
  int yes = 1;
  setsockopt(ls, SOL_SOCKET, SO_EXCLUSIVEADDRUSE, (const char*)&yes, sizeof(yes));

  SOCKADDR_IN addr;
  zero_mem(&addr, sizeof(addr));
  addr.sin_family = AF_INET;
  addr.sin_addr = htonl(0x7F000001u); /* 127.0.0.1 */
  addr.sin_port = htons((unsigned short)ch->port);

  int bound = 0;
  for (int tries = 0; !g_stopServer; tries++) {
    if (bind(ls, &addr, sizeof(addr)) != SOCKET_ERROR) {
      bound = 1;
      break;
    }
    for (int z = 0; z < (tries < 15 ? 2 : 10) && !g_stopServer; z++) Sleep(100);
  }
  if (!bound || g_stopServer || listen(ls, 16) == SOCKET_ERROR) {
    closesocket(ls);
    return 1;
  }

  EnterCriticalSection(&g_cs);
  if (g_stopServer) {
    LeaveCriticalSection(&g_cs);
    closesocket(ls);
    return 0;
  }
  ch->listenSock = ls;
  LeaveCriticalSection(&g_cs);

  while (!g_stopServer) {
    SOCKADDR_IN from;
    int fromLen = (int)sizeof(from);
    SOCKET c = accept(ls, &from, &fromLen);
    if (c != INVALID_SOCKET) start_client(ch, c, (int)htons(from.sin_port));
    else if (WSAGetLastError() != WSAECONNRESET) break; /* a visitor who left before we answered is no reason to close */
  }
  return 0;
}

static void init_channel(QueueChannel* ch, int port, int isPear) {
  zero_mem(ch, sizeof(QueueChannel));
  ch->listenSock = INVALID_SOCKET;
  ch->clientSock = INVALID_SOCKET;
  for (int i = 0; i < MAX_CLIENTS; i++) ch->clients[i].sock = INVALID_SOCKET;
  ch->port = port;
  ch->isPear = isPear;
  ch->selectedPos = -1;
  ch->likedSelectedPos = -1;
  ch->items = (QueueItem*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, (SIZE_T)MAX_QUEUE_ITEMS * sizeof(QueueItem));
  ch->likedItems = (QueueItem*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, (SIZE_T)MAX_QUEUE_ITEMS * sizeof(QueueItem));
  wcs_copy(ch->tab2Label, 32, L"YouTube");
}

/* Closes the port and all its connections; their threads notice it and end */
static void stop_channel(QueueChannel* ch) {
  EnterCriticalSection(&g_cs);
  SOCKET ls = ch->listenSock;
  ch->listenSock = INVALID_SOCKET;
  ch->clientSock = INVALID_SOCKET;
  ch->connected = 0;
  for (int i = 0; i < MAX_CLIENTS; i++) {
    if (ch->clients[i].sock != INVALID_SOCKET) shutdown(ch->clients[i].sock, SD_BOTH); /* client_thread_fn closes it */
  }
  LeaveCriticalSection(&g_cs);
  if (ls != INVALID_SOCKET) closesocket(ls);
}

static void ensure_server_started(void) {
  if (g_serverStarted) return;
  g_stopServer = 0;
  g_serverStarted = 1;
  ensure_cover_dir();
  init_channel(&g_pearCh, QUEUE_PORT, 1);
  init_channel(&g_brCh, BROWSER_QUEUE_PORT, 0);
  for (int i = 0; i < 3; i++) {
    g_xv[i].items = (QueueItem*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, (SIZE_T)XV_CAP * sizeof(QueueItem));
    clear_xv(&g_xv[i]);
  }
  g_xView = XV_NONE;
  g_sleepMode = 0;
  g_stateResend = 1;
  g_pearCh.serverThread = CreateThread((void*)0, 0, server_thread_fn, &g_pearCh, 0, (DWORD*)0);
  g_brCh.serverThread = CreateThread((void*)0, 0, server_thread_fn, &g_brCh, 0, (DWORD*)0);
}

/* 1 = the thread has ended by then (or never ran) */
static int wait_thread(HANDLE* th, ULONGLONG until) {
  if (!*th) return 1;
  ULONGLONG now = GetTickCount64();
  int ended = WaitForSingleObject(*th, now < until ? (DWORD)(until - now) : 0u) == WAIT_OBJECT_0;
  CloseHandle(*th);
  *th = (HANDLE)0;
  return ended;
}

static int pin_dll(void);

static void stop_server(void) {
  if (!g_serverStarted) return;
  g_stopServer = 1;
  stop_channel(&g_pearCh);
  stop_channel(&g_brCh);

  QueueChannel* chans[2];
  chans[0] = &g_pearCh;
  chans[1] = &g_brCh;
  ULONGLONG until = GetTickCount64() + 3000ULL;
  int ended = 1;
  for (int c = 0; c < 2; c++) {
    /* The port first: after that nobody starts new connections */
    ended &= wait_thread(&chans[c]->serverThread, until);
    for (int i = 0; i < MAX_CLIENTS; i++) ended &= wait_thread(&chans[c]->clients[i].thread, until);
  }
  EnterCriticalSection(&g_cs);
  HANDLE pipTh = g_pipThread;
  g_pipThread = (HANDLE)0;
  LeaveCriticalSection(&g_cs);
  ended &= wait_thread(&pipTh, until);
  g_pipActive = 0;
  g_pipAcked = 0;
  g_pipThreadBusy = 0;
  g_pipPendingUntilMs = 0;
  /* A thread that is still busy needs its code, and maybe the lists: leave both in memory */
  if (!ended) pin_dll();

  EnterCriticalSection(&g_cs);
  QueueItem** lists[7];
  lists[0] = &g_pearCh.items;
  lists[1] = &g_brCh.items;
  lists[2] = &g_pearCh.likedItems;
  lists[3] = &g_brCh.likedItems;
  for (int i = 0; i < 3; i++) lists[4 + i] = &g_xv[i].items;
  for (int i = 0; i < 7; i++) {
    if (*lists[i] && ended) HeapFree(GetProcessHeap(), 0, *lists[i]);
    *lists[i] = (QueueItem*)0;
  }
  g_pearCh.count = 0;
  g_brCh.count = 0;
  g_pearCh.likedCount = 0;
  g_brCh.likedCount = 0;
  for (int i = 0; i < 3; i++) clear_xv(&g_xv[i]);
  LeaveCriticalSection(&g_cs);
  g_serverStarted = 0;
}

static void resolve_rm_api(void) {
  if (pRmReadString && pRmGet && pRmExecute) return;
  HMODULE hRm = GetModuleHandleW(L"Rainmeter.dll");
  if (!hRm) return;
  pRmReadString = (RmReadStringFn)GetProcAddress(hRm, "RmReadString");
  pRmGet = (RmGetFn)GetProcAddress(hRm, "RmGet");
  pRmExecute = (RmExecuteFn)GetProcAddress(hRm, "RmExecute");
  pRmReplaceVariables = (RmReplaceVariablesFn)GetProcAddress(hRm, "RmReplaceVariables");
}

enum MeasureKind {
  MK_COUNT = 0,
  MK_OFFSET,
  MK_SELECTED,
  MK_HEADER,
  MK_SCROLLINFO,
  MK_ROW_TITLE,
  MK_ROW_ARTIST,
  MK_ROW_DUR,
  MK_ROW_ACTIVE,
  MK_ROW_VALID,
  MK_ROW_COVER,
  MK_PL_TITLE,
  MK_PL_SUB,
  MK_PL_COVER,
  MK_PL_VALID,
  MK_PL_ACTIVE,
  MK_PL_FILTER,
  MK_PL_INFO,
  MK_PL_TAB2,
  MK_VIEWMODE,
  MK_HDRTITLE,
  MK_PIP_ACTIVE,
  MK_HDRICON,
  MK_SEARCH_TEXT,
  MK_SEARCH_EMPTY,
  MK_SLEEP_MENU,
  MK_OPT_MENU,
  MK_SRC_SCAN,
  MK_SRC_ID,
  MK_SRC_COUNT,
  MK_SRC_ICON,
  MK_SRC_COLOR,
  MK_SRC_MENU,
  MK_NOTE,
  MK_QUEUE_MANAGE,
  MK_LIST_SHOWN,
  MK_BRIDGE /* Path=/kodi/...: "Run" sends it to the bridge */
};

typedef struct {
  int kind;
  int row;
  void* skin;
  HWND hwnd;
  void* rm;
  int kbOwner;
  int slots;
  WCHAR key[24];
  WCHAR strBuf[PATH_CAP];
} MeasureData;

static void center_on_selected(ViewRef* v) {
  int maxOff = v->cnt > VISIBLE_ROWS ? v->cnt - VISIBLE_ROWS : 0;
  int off = 0;
  if (v->mode <= 1 && *v->pSel >= 0) {
    off = *v->pSel - 1;
    if (off < 0) off = 0;
    if (off > maxOff) off = maxOff;
  }
  *v->pOff = off;
}

/* Tell the bridge and extension which rows are visible so they can fetch their artwork */
static void notify_view(ViewRef* v) {
  if (!v->q || v->q->clientSock == INVALID_SOCKET) return;
  char cmd[48];
  int k;
  if (v->mode >= XV_HISTORY) {
    k = append_a(cmd, 0, 48, "VIEWX ");
    k += int_to_ascii(v->mode, cmd + k);
    k = append_a(cmd, k, 48, " ");
  } else {
    k = append_a(cmd, 0, 48, v->mode == 1 ? "VIEWLIKED " : "VIEW ");
  }
  int_to_ascii(*v->pOff, cmd + k);
  ws_send_text(v->q->clientSock, cmd);
}

static void notify_channel_view(QueueChannel* q) {
  (void)q;
  ViewRef v;
  get_view(&v);
  notify_view(&v);
}

static void scroll_view(int delta) {
  EnterCriticalSection(&g_cs);
  ViewRef v;
  get_view(&v);
  int maxOff = v.cnt > VISIBLE_ROWS ? v.cnt - VISIBLE_ROWS : 0;
  int off = *v.pOff + delta;
  if (off > maxOff) off = maxOff;
  if (off < 0) off = 0;
  if (off != *v.pOff) {
    *v.pOff = off;
    notify_view(&v);
  }
  LeaveCriticalSection(&g_cs);
}

static void leave_xview_locked(void) {
  g_xView = XV_NONE;
  if (g_sLen > 0) search_reset_locked();
}

static int play_row_locked(ViewRef* v, int idx) {
  if (!v->arr || idx < 0 || idx >= v->cnt || !v->q || v->q->clientSock == INVALID_SOCKET) return 0;
  int orig = v->arr[idx].origIdx;
  char cmd[64];
  int k = 0;
  int mark = 1;
  if (v->mode == XV_HISTORY) {
    k = append_a(cmd, 0, 64, "HISTPLAY ");
  } else if (v->mode == XV_SEARCH) {
    k = append_a(cmd, 0, 64, "SEARCHPLAY ");
    k += int_to_ascii(g_sDoneSeq, cmd + k);
    k = append_a(cmd, k, 64, " ");
    if (v->arr[idx].dur[0] == 0x203A) mark = 0; /* artist row: opens a list without starting playback */
  } else if (v->mode == XV_PICKER) {
    k = append_a(cmd, 0, 64, "PICKERADD ");
    mark = 0;
  } else {
    k = append_a(cmd, 0, 64, v->mode == 1 ? "PLAYLIKED " : "PLAY ");
  }
  if (mark) {
    for (int i = 0; i < v->cnt; i++) v->arr[i].selected = (i == idx) ? 1 : 0;
    *v->pSel = idx;
  }
  int_to_ascii(orig, cmd + k);
  ws_send_text(v->q->clientSock, cmd);
  if (v->mode == 1) {
    v->q->viewMode = 0; /* playing from Liked switches straight to the active queue */
    notify_channel_view(v->q);
  }
  return 1;
}

/* ------------------------------------------------------------------
   Keyboard: the queue popup already receives focus, so keystrokes reach
   the search field directly (without a separate edit window).
   ------------------------------------------------------------------ */
static KbHook* kb_find(HWND h) {
  if (!h) return (KbHook*)0;
  for (int i = 0; i < 4; i++) {
    if (g_kb[i].hwnd == h) return &g_kb[i];
  }
  return (KbHook*)0;
}

static void kb_refresh(void* skin) {
  if (pRmExecute && skin) pRmExecute(skin, L"[!UpdateMeasure *][!UpdateMeter *][!Redraw]");
}

static void kb_row_hover(void* skin, int vis, int on) {
  if (!pRmExecute || !skin || vis < 0 || vis >= VISIBLE_ROWS) return;
  WCHAR b[120];
  wcs_copy(b, 120, L"[!SetVariable Hov");
  wcs_append_int(b, 120, vis);
  wcs_append(b, 120, on ? L" \"1\"][!UpdateMeter MeterRowBg" : L" \"0\"][!UpdateMeter MeterRowBg");
  wcs_append_int(b, 120, vis);
  wcs_append(b, 120, L"]");
  pRmExecute(skin, b);
}

static void kb_clear_highlight(void* skin) {
  int vis = g_hiVis;
  g_hiRow = -1;
  g_hiVis = -1;
  if (vis >= 0) kb_row_hover(skin, vis, 0);
}

/* ------------------------------------------------------------------
   Drag and drop in the queue: hold a song, move it and let go where it
   should play. The popup window is already subclassed (kb_wnd_proc) and
   holds the mouse during a drag, so the release reaches the plugin and
   not the row or button under the cursor.
   ------------------------------------------------------------------ */
static int drop_pending_locked(void) {
  return g_dropPendingUntil && GetTickCount64() < g_dropPendingUntil;
}

static int drag_view_ok(ViewRef* v) {
  return v->mode == 0 && v->q == &g_pearCh && g_pearCh.clientSock != INVALID_SOCKET && v->arr && v->cnt > 1;
}

static LPCWSTR skip_int_w(LPCWSTR s) {
  while (*s == L' ' || *s == L'\t') s++;
  if (*s == L'-') s++;
  while (*s >= L'0' && *s <= L'9') s++;
  return s;
}

/* Cursor height in unscaled skin units below the top of the list; 0 when it is far off the popup sideways */
static int drag_cursor(double* yy) {
  POINT pt;
  RECT rc;
  if (!g_drag.hwnd || !GetCursorPos(&pt) || !GetWindowRect(g_drag.hwnd, &rc)) return 0;
  long h = rc.bottom - rc.top;
  const long xPad = 64;
  if (h <= 0 || g_drag.totalH <= 0 || pt.x < rc.left - xPad || pt.x >= rc.right + xPad) return 0;
  double unit = (double)h / (double)g_drag.totalH;
  *yy = (double)(pt.y - rc.top) / unit - (double)g_drag.listTop;
  return 1;
}

/* Where the dragged song is now: the queue can change while the button is held */
static int drag_src_locked(ViewRef* v) {
  int i = g_drag.srcIdx;
  if (i >= 0 && i < v->cnt && v->arr[i].origIdx == g_drag.srcOrig && wcs_ieq(v->arr[i].title, g_drag.title)) return i;
  int best = -1, bestD = 0;
  for (int j = 0; j < v->cnt; j++) {
    if (!wcs_ieq(v->arr[j].title, g_drag.title) || !wcs_ieq(v->arr[j].artist, g_drag.artist)) continue;
    int d = j > i ? j - i : i - j;
    if (best < 0 || d < bestD) { best = j; bestD = d; }
  }
  return best;
}

/* List index the song would land before, or -1 when letting go there changes nothing */
static int drag_target_locked(ViewRef* v, int src, double yy) {
  if (src < 0 || src >= v->cnt || v->arr[src].selected) return -1;
  double t = yy / (double)g_drag.pitch + 0.5;
  int g = t <= 0.0 ? 0 : (int)t;
  int vis = v->cnt - *v->pOff;
  if (vis > VISIBLE_ROWS) vis = VISIBLE_ROWS;
  if (vis < 0) vis = 0;
  if (g > vis) g = vis;
  int at = *v->pOff + g;
  return (at == src || at == src + 1) ? -1 : at;
}

/* Show the move at once; the bridge sends the real queue right after */
static void move_row_locked(ViewRef* v, int from, int before) {
  int to = before > from ? before - 1 : before;
  if (from < 0 || from >= v->cnt || to < 0 || to >= v->cnt || to == from) return;
  copy_mem(&g_dragTmp, &v->arr[from], sizeof(QueueItem));
  if (from < to) {
    for (int i = from; i < to; i++) copy_mem(&v->arr[i], &v->arr[i + 1], sizeof(QueueItem));
  } else {
    for (int i = from; i > to; i--) copy_mem(&v->arr[i], &v->arr[i - 1], sizeof(QueueItem));
  }
  copy_mem(&v->arr[to], &g_dragTmp, sizeof(QueueItem));
  *v->pSel = -1;
  for (int i = 0; i < v->cnt; i++) {
    if (v->arr[i].selected) { *v->pSel = i; break; }
  }
}

static void drag_clear_hover(void* skin) {
  if (!pRmExecute || !skin) return;
  pRmExecute(
      skin,
      L"[!SetVariable Hov0 \"0\"][!SetVariable Hov1 \"0\"][!SetVariable Hov2 \"0\"][!SetVariable Hov3 \"0\"]"
      L"[!SetVariable Hov4 \"0\"][!SetVariable Hov5 \"0\"][!SetVariable Hov6 \"0\"][!SetVariable Hov7 \"0\"]"
      L"[!SetVariable UpHov0 \"0\"][!SetVariable UpHov1 \"0\"][!SetVariable UpHov2 \"0\"][!SetVariable UpHov3 \"0\"]"
      L"[!SetVariable UpHov4 \"0\"][!SetVariable UpHov5 \"0\"][!SetVariable UpHov6 \"0\"][!SetVariable UpHov7 \"0\"]"
      L"[!SetVariable DelHov0 \"0\"][!SetVariable DelHov1 \"0\"][!SetVariable DelHov2 \"0\"][!SetVariable DelHov3 \"0\"]"
      L"[!SetVariable DelHov4 \"0\"][!SetVariable DelHov5 \"0\"][!SetVariable DelHov6 \"0\"][!SetVariable DelHov7 \"0\"]"
      L"[!UpdateMeter *][!Redraw]");
}

static void drag_show_gap(int vis, int refreshAll) {
  if (!pRmExecute || !g_drag.skin || (vis == g_drag.shownGap && !refreshAll)) return;
  g_drag.shownGap = vis;
  WCHAR b[192];
  wcs_copy(b, 192, L"[!SetVariable DropGap \"");
  wcs_append_int(b, 192, vis);
  wcs_append(b, 192, vis >= 0 ? L"\"][!ShowMeter MeterDropLine]" : L"\"][!HideMeter MeterDropLine]");
  wcs_append(b, 192, refreshAll ? L"[!UpdateMeasure *][!UpdateMeter *][!Redraw]" : L"[!UpdateMeter MeterDropLine][!Redraw]");
  pRmExecute(g_drag.skin, b);
}

static void drag_set_cursor(void) {
  static HANDLE curMove = (HANDLE)0;
  static HANDLE curNo = (HANDLE)0;
  if (!curMove) curMove = LoadCursorW((HMODULE)0, (LPCWSTR)(UINT_PTR)32646u); /* IDC_SIZEALL */
  if (!curNo) curNo = LoadCursorW((HMODULE)0, (LPCWSTR)(UINT_PTR)32648u);     /* IDC_NO */
  HANDLE c = g_drag.blocked ? curNo : curMove;
  if (c) SetCursor(c);
}

static int drag_scroll(int dir) {
  EnterCriticalSection(&g_cs);
  ViewRef v;
  get_view(&v);
  int before = *v.pOff;
  LeaveCriticalSection(&g_cs);
  scroll_view(dir);
  EnterCriticalSection(&g_cs);
  get_view(&v);
  int changed = (*v.pOff != before) ? 1 : 0;
  LeaveCriticalSection(&g_cs);
  return changed;
}

static void drag_end(int drop) {
  if (!g_drag.active) return;
  HWND hwnd = g_drag.hwnd;
  void* skin = g_drag.skin;
  int moved = g_drag.moved;
  int blocked = g_drag.blocked;
  int sent = 0;
  double yy = 0.0;
  if (drop && moved && blocked) {
    EnterCriticalSection(&g_cs);
    wcs_copy(g_note, STR_CAP, blocked == 1 ? L"Reorder songs in Up next" : L"Can't move the playing song");
    g_noteUntilMs = GetTickCount64() + 2200ULL;
    LeaveCriticalSection(&g_cs);
    sent = 1;
  } else if (drop && moved && !blocked && drag_cursor(&yy)) {
    EnterCriticalSection(&g_cs);
    ViewRef v;
    get_view(&v);
    if (drag_view_ok(&v)) {
      int src = drag_src_locked(&v);
      int at = drag_target_locked(&v, src, yy);
      if (at >= 0) {
        char cmd[48];
        int k = append_a(cmd, 0, 48, "QMOVETO ");
        k += int_to_ascii(v.arr[src].origIdx, cmd + k);
        k = append_a(cmd, k, 48, " ");
        int_to_ascii(at < v.cnt ? v.arr[at].origIdx : -1, cmd + k);
        if (ws_send_text(g_pearCh.clientSock, cmd) >= 0) {
          move_row_locked(&v, src, at);
          g_dropPendingUntil = GetTickCount64() + DRAG_PENDING_MS;
          sent = 1;
        }
      }
    }
    LeaveCriticalSection(&g_cs);
  }
  /* clear the state before ReleaseCapture: it sends WM_CAPTURECHANGED */
  g_drag.active = 0;
  g_drag.moved = 0;
  g_drag.blocked = 0;
  g_drag.hwnd = (HWND)0;
  if (hwnd) {
    KillTimer(hwnd, DRAG_TIMER_ID);
    if (GetCapture() == hwnd) ReleaseCapture();
  }
  if (moved) {
    g_drag.skin = skin;
    g_drag.shownGap = -2;
    drag_show_gap(-1, sent);
  }
  g_drag.skin = (void*)0;
  g_drag.shownGap = -1;
}

/* Mouse moved, the list scrolled or the edge timer ticked: start the drag or move the drop line */
static void drag_update(int tick) {
  if (!g_drag.active) return;
  if (!g_drag.moved) {
    POINT pt;
    if (!GetCursorPos(&pt)) return;
    long dy = pt.y - g_drag.startY;
    if (dy < 0) dy = -dy;
    if (dy < DRAG_START_PX) return;
    g_drag.moved = 1;
    kb_clear_highlight(g_drag.skin);
    drag_clear_hover(g_drag.skin);
    if (!g_drag.blocked) SetTimer(g_drag.hwnd, DRAG_TIMER_ID, DRAG_TICK_MS, (void*)0);
  }
  drag_set_cursor();
  if (g_drag.blocked) return;
  double yy = 0.0;
  int inside = drag_cursor(&yy);
  int scrolled = 0;
  if (inside && tick) {
    /* near the top or bottom edge of the list it scrolls, faster further out */
    double listH = (double)(VISIBLE_ROWS * g_drag.pitch);
    double edge = (double)g_drag.pitch / 3.0;
    int dir = yy < edge ? -1 : (yy > listH - edge ? 1 : 0);
    if (dir) {
      double out = dir < 0 ? edge - yy : yy - (listH - edge);
      ULONGLONG wait = out > (double)g_drag.pitch ? 45ULL : 110ULL;
      ULONGLONG now = GetTickCount64();
      if (now - g_drag.lastScrollMs >= wait) {
        g_drag.lastScrollMs = now;
        scrolled = drag_scroll(dir);
      }
    }
  }
  int vis = -1;
  EnterCriticalSection(&g_cs);
  ViewRef v;
  get_view(&v);
  if (inside && drag_view_ok(&v)) {
    int at = drag_target_locked(&v, drag_src_locked(&v), yy);
    if (at >= 0) vis = at - *v.pOff;
  }
  LeaveCriticalSection(&g_cs);
  drag_show_gap(vis, scrolled);
}

static void kb_install(HWND hwnd, void* skin);

/* LeftMouseDownAction of a queue row: "DragStart <row> <list top> <row pitch> <popup height>", unscaled */
static void drag_start(MeasureData* m, LPCWSTR a) {
  if (g_drag.active) drag_end(0);
  int row = parse_int_w(a, -1);
  a = skip_int_w(a);
  int top = parse_int_w(a, -1);
  a = skip_int_w(a);
  int pitch = parse_int_w(a, 0);
  a = skip_int_w(a);
  int total = parse_int_w(a, 0);
  POINT pt;
  if (row < 0 || row >= VISIBLE_ROWS || top < 0 || pitch <= 0 || total <= 0) return;
  if (!m->hwnd || !m->skin || !GetCursorPos(&pt)) return;
  if (!kb_find(m->hwnd)) kb_install(m->hwnd, m->skin);
  if (!kb_find(m->hwnd)) return;
  int blocked = 0;
  int ok = 0;
  EnterCriticalSection(&g_cs);
  ViewRef v;
  get_view(&v);
  int idx = *v.pOff + row;
  if (drag_view_ok(&v) && idx < v.cnt && !v.arr[idx].selected && !drop_pending_locked()) {
    ok = 1;
    g_drag.srcIdx = idx;
    g_drag.srcOrig = v.arr[idx].origIdx;
    wcs_copy(g_drag.title, STR_CAP, v.arr[idx].title);
    wcs_copy(g_drag.artist, STR_CAP, v.arr[idx].artist);
  } else if (v.arr && idx >= 0 && idx < v.cnt) {
    if (v.mode == 1) { ok = 1; blocked = 1; }
    else if (v.mode == 0 && v.q == &g_pearCh && v.arr[idx].selected) { ok = 1; blocked = 2; }
  }
  LeaveCriticalSection(&g_cs);
  if (!ok) return;
  g_drag.moved = 0;
  g_drag.blocked = blocked;
  g_drag.shownGap = -1;
  g_drag.startY = pt.y;
  g_drag.listTop = top;
  g_drag.pitch = pitch;
  g_drag.totalH = total;
  g_drag.hwnd = m->hwnd;
  g_drag.skin = m->skin;
  g_drag.lastScrollMs = 0;
  g_drag.active = 1;
  SetCapture(m->hwnd);
}

static void search_changed_locked(HWND hwnd) {
  g_sText[g_sLen] = 0;
  g_sSeq++;
  g_sErr = 0;
  if (g_sLen > 0) {
    if (g_xView != XV_SEARCH) {
      clear_results_locked();
      g_xView = XV_SEARCH;
    }
    if (hwnd) SetTimer(hwnd, KB_TIMER_ID, KB_DEBOUNCE_MS, (void*)0);
  } else {
    if (hwnd) KillTimer(hwnd, KB_TIMER_ID);
    clear_results_locked();
    if (g_xView == XV_SEARCH) g_xView = XV_NONE;
  }
}

static int search_insert(const WCHAR* s, int n) {
  int added = 0;
  for (int i = 0; i < n && g_sLen < SEARCH_CAP - 1; i++) {
    WCHAR ch = s[i];
    if (ch < 0x20 || ch == 0x7F || ch == L'|' || ch == 0xA0) ch = L' ';
    if (ch == L' ' && (g_sCaret == 0 || g_sText[g_sCaret - 1] == L' ')) continue;
    for (int k = g_sLen; k > g_sCaret; k--) g_sText[k] = g_sText[k - 1];
    g_sText[g_sCaret++] = ch;
    g_sLen++;
    added = 1;
  }
  g_sText[g_sLen] = 0;
  return added;
}

static int is_low_surr(WCHAR c) { return c >= 0xDC00 && c <= 0xDFFF; }
static int is_high_surr(WCHAR c) { return c >= 0xD800 && c <= 0xDBFF; }

static void search_cut(int from, int to) {
  int n = to - from;
  for (int k = to; k <= g_sLen; k++) g_sText[k - n] = g_sText[k];
  g_sLen -= n;
  g_sCaret = from;
}

static int search_delete_before(int word) {
  if (g_sCaret <= 0) return 0;
  int from = g_sCaret - 1;
  if (word) {
    while (from > 0 && g_sText[from] == L' ') from--;
    while (from > 0 && g_sText[from - 1] != L' ') from--;
  } else if (from > 0 && is_low_surr(g_sText[from]) && is_high_surr(g_sText[from - 1])) {
    from--;
  }
  search_cut(from, g_sCaret);
  return 1;
}

static int search_delete_after(void) {
  if (g_sCaret >= g_sLen) return 0;
  int to = g_sCaret + 1;
  if (to < g_sLen && is_high_surr(g_sText[g_sCaret]) && is_low_surr(g_sText[to])) to++;
  search_cut(g_sCaret, to);
  return 1;
}

/* Read the clipboard outside the critical section because another app may respond slowly */
static int read_clipboard(HWND hwnd, WCHAR* out, int cap) {
  int n = 0;
  if (!OpenClipboard(hwnd)) return 0;
  HANDLE h = GetClipboardData(CF_UNICODETEXT);
  if (h) {
    const WCHAR* s = (const WCHAR*)GlobalLock(h);
    if (s) {
      while (n < cap && s[n]) { out[n] = s[n]; n++; }
      GlobalUnlock(h);
    }
  }
  CloseClipboard();
  return n;
}

static void kb_paste(HWND hwnd, void* skin) {
  WCHAR clip[SEARCH_CAP];
  int n = read_clipboard(hwnd, clip, SEARCH_CAP);
  if (n <= 0) return;
  EnterCriticalSection(&g_cs);
  int ch = search_insert(clip, n);
  if (ch) search_changed_locked(hwnd);
  LeaveCriticalSection(&g_cs);
  if (ch) {
    kb_clear_highlight(skin);
    kb_refresh(skin);
  }
}

static void kb_activate(HWND hwnd, void* skin) {
  int played = 0;
  EnterCriticalSection(&g_cs);
  ViewRef v;
  get_view(&v);
  if (v.mode == XV_SEARCH && search_pending()) {
    if (g_sSentSeq != g_sSeq) { /* Enter skraca czekanie na koniec pisania */
      KillTimer(hwnd, KB_TIMER_ID);
      send_search_locked();
    }
  } else {
    int idx = g_hiRow;
    if (idx < 0 && v.mode == XV_SEARCH && v.cnt > 0) idx = 0;
    if (idx >= 0) played = play_row_locked(&v, idx);
  }
  LeaveCriticalSection(&g_cs);
  if (played) kb_clear_highlight(skin);
  kb_refresh(skin);
}

static void kb_escape(HWND hwnd, void* skin) {
  EnterCriticalSection(&g_cs);
  int extra = (g_sLen > 0 || g_xView != XV_NONE) ? 1 : 0;
  if (extra) leave_xview_locked();
  LeaveCriticalSection(&g_cs);
  KillTimer(hwnd, KB_TIMER_ID);
  kb_clear_highlight(skin);
  if (extra) kb_refresh(skin);
  else if (pRmExecute && skin) pRmExecute(skin, L"[!CommandMeasure MeasureQueue \"MarkClosed\"][!DeactivateConfig]");
}

static void kb_move_highlight(void* skin, int d) {
  EnterCriticalSection(&g_cs);
  ViewRef v;
  get_view(&v);
  if (v.cnt <= 0) {
    LeaveCriticalSection(&g_cs);
    return;
  }
  int off = *v.pOff;
  int idx;
  if (g_hiRow < 0) {
    idx = d > 0 ? off : off + VISIBLE_ROWS - 1;
  } else {
    idx = g_hiRow + d;
  }
  if (idx >= v.cnt) idx = v.cnt - 1;
  if (idx < 0) idx = 0;
  if (idx < off) off = idx;
  if (idx >= off + VISIBLE_ROWS) off = idx - VISIBLE_ROWS + 1;
  int scrolled = (off != *v.pOff) ? 1 : 0;
  if (scrolled) {
    *v.pOff = off;
    notify_view(&v);
  }
  int oldVis = g_hiVis;
  g_hiRow = idx;
  g_hiVis = idx - off;
  int newVis = g_hiVis;
  LeaveCriticalSection(&g_cs);
  if (oldVis >= 0 && oldVis != newVis) kb_row_hover(skin, oldVis, 0);
  kb_row_hover(skin, newVis, 1);
  if (scrolled) kb_refresh(skin);
  else if (pRmExecute && skin) pRmExecute(skin, L"!Redraw");
}

static void kb_on_char(HWND hwnd, void* skin, WCHAR ch) {
  if (ch == 0x0D) { kb_activate(hwnd, skin); return; }
  if (ch == 0x16) { kb_paste(hwnd, skin); return; }
  int changed = 0;
  EnterCriticalSection(&g_cs);
  if (ch == 0x08) changed = search_delete_before(0);
  else if (ch == 0x7F) changed = search_delete_before(1); /* Ctrl+Backspace */
  else if (ch >= 0x20) changed = search_insert(&ch, 1);
  if (changed) search_changed_locked(hwnd);
  LeaveCriticalSection(&g_cs);
  if (changed) {
    kb_clear_highlight(skin);
    kb_refresh(skin);
  }
}

static int kb_on_key(HWND hwnd, void* skin, int vk) {
  if (vk == 0x1B) { kb_escape(hwnd, skin); return 1; }
  if (vk == 0x28) { kb_move_highlight(skin, 1); return 1; }
  if (vk == 0x26) { kb_move_highlight(skin, -1); return 1; }
  if (vk == 0x2D && (GetKeyState(0x10) & 0x8000)) { kb_paste(hwnd, skin); return 1; } /* Shift+Insert */
  if (vk != 0x25 && vk != 0x27 && vk != 0x24 && vk != 0x23 && vk != 0x2E) return 0;
  int changed = 0, moved = 0;
  EnterCriticalSection(&g_cs);
  int c = g_sCaret;
  if (vk == 0x25 && c > 0) {
    c--;
    if (c > 0 && is_low_surr(g_sText[c]) && is_high_surr(g_sText[c - 1])) c--;
  } else if (vk == 0x27 && c < g_sLen) {
    c++;
    if (c < g_sLen && is_low_surr(g_sText[c]) && is_high_surr(g_sText[c - 1])) c++;
  } else if (vk == 0x24) {
    c = 0;
  } else if (vk == 0x23) {
    c = g_sLen;
  }
  if (c != g_sCaret) { g_sCaret = c; moved = 1; }
  if (vk == 0x2E) changed = search_delete_after();
  if (changed) search_changed_locked(hwnd);
  LeaveCriticalSection(&g_cs);
  if (changed) kb_clear_highlight(skin);
  if (changed || moved) kb_refresh(skin);
  return 1;
}

static LRESULT __stdcall kb_wnd_proc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
  KbHook* kb = kb_find(hwnd);
  if (!kb) return DefWindowProcW(hwnd, msg, wp, lp);
  WNDPROC prev = kb->prev;
  void* skin = kb->skin;
  if (msg == WM_NCDESTROY) {
    if (g_drag.hwnd == hwnd) {
      g_drag.active = 0;
      g_drag.moved = 0;
      g_drag.blocked = 0;
      g_drag.hwnd = (HWND)0;
      g_drag.skin = (void*)0;
    }
    kb->hwnd = (HWND)0;
    kb->skin = (void*)0;
    SetWindowLongPtrW(hwnd, GWLP_WNDPROC, (LONG_PTR)prev);
  } else if (skin) {
    if (g_drag.active && g_drag.hwnd == hwnd) {
      if (msg == WM_LBUTTONUP) {
        if (g_drag.moved) {
          drag_end(1); /* the drop: no row or button under the cursor gets this release */
          return 0;
        }
        drag_end(0); /* a plain click: the row plays the song as before */
      } else if (msg == WM_MOUSEMOVE) {
        drag_update(0);
        if (g_drag.moved) return 0; /* swallow while dragging so hover buttons/tooltips do not fire */
        return CallWindowProcW(prev, hwnd, msg, wp, lp);
      } else if (msg == WM_SETCURSOR && g_drag.moved) {
        drag_set_cursor();
        return 1;
      } else if (msg == WM_TIMER && wp == DRAG_TIMER_ID) {
        drag_update(1);
        return 0;
      } else if (msg == WM_CAPTURECHANGED && (HWND)lp != hwnd) {
        drag_end(0);
      } else if (msg == WM_KEYDOWN && wp == 0x1B) {
        drag_end(0); /* Esc cancels the drag and keeps the popup open */
        return 0;
      }
    } else if (msg == WM_TIMER && wp == DRAG_TIMER_ID) {
      KillTimer(hwnd, DRAG_TIMER_ID);
      return 0;
    }
    if (msg == WM_CHAR) {
      kb_on_char(hwnd, skin, (WCHAR)wp);
      return 0;
    }
    if (msg == WM_KEYDOWN && kb_on_key(hwnd, skin, (int)wp)) return 0;
    if (msg == WM_TIMER && wp == KB_TIMER_ID) {
      KillTimer(hwnd, KB_TIMER_ID);
      EnterCriticalSection(&g_cs);
      if (g_sLen > 0 && g_sSentSeq != g_sSeq) send_search_locked();
      LeaveCriticalSection(&g_cs);
      return 0;
    }
  }
  return CallWindowProcW(prev, hwnd, msg, wp, lp);
}

/* Keep the library loaded until Rainmeter exits; the final Finalize call releases the ports */
static int pin_dll(void) {
  if (!g_pinnedDll) {
    HMODULE self = (HMODULE)0;
    if (GetModuleHandleExW(0x1u | 0x4u, (LPCWSTR)(void*)kb_wnd_proc, &self)) g_pinnedDll = 1;
  }
  return g_pinnedDll;
}

static void kb_install(HWND hwnd, void* skin) {
  if (!hwnd) return;
  KbHook* kb = kb_find(hwnd);
  if (kb) { kb->skin = skin; return; }
  for (int i = 0; i < 4 && !kb; i++) {
    if (!g_kb[i].hwnd || !IsWindow(g_kb[i].hwnd)) {
      g_kb[i].hwnd = (HWND)0;
      g_kb[i].skin = (void*)0;
      kb = &g_kb[i];
    }
  }
  if (!kb) return;
  if (!pin_dll()) return; /* the window closes inside its own procedure, so its code must stay loaded */
  LONG_PTR prev = GetWindowLongPtrW(hwnd, GWLP_WNDPROC);
  if (!prev || prev == (LONG_PTR)kb_wnd_proc) return;
  kb->prev = (WNDPROC)prev;
  kb->skin = skin;
  kb->hwnd = hwnd;
  SetWindowLongPtrW(hwnd, GWLP_WNDPROC, (LONG_PTR)kb_wnd_proc);
}

static void kb_uninstall(HWND hwnd) {
  KbHook* kb = kb_find(hwnd);
  if (!kb) return;
  if (g_drag.hwnd == hwnd) {
    g_drag.skin = (void*)0; /* the skin is going away: no bangs */
    drag_end(0);
  }
  kb->skin = (void*)0;
  if (!IsWindow(hwnd)) {
    kb->hwnd = (HWND)0;
    return;
  }
  KillTimer(hwnd, KB_TIMER_ID);
  if (GetWindowLongPtrW(hwnd, GWLP_WNDPROC) == (LONG_PTR)kb_wnd_proc) {
    SetWindowLongPtrW(hwnd, GWLP_WNDPROC, (LONG_PTR)kb->prev);
    kb->hwnd = (HWND)0;
  }
}

/* ------------------------------------------------------------------
   New measure strings
   ------------------------------------------------------------------ */
static int note_active(void) {
  return g_noteUntilMs && g_note[0] && GetTickCount64() < g_noteUntilMs;
}

static const WCHAR* search_placeholder_locked(void) {
  if (!g_isPearActive && !is_kodi_name(g_srcCurName) && g_brCh.connected && g_brCh.siteName[0]) {
    const WCHAR* s = g_brCh.siteName;
    if (wcs_ieq(s, L"YouTube") || wcs_ieq(s, L"YouTube Embeds")) return L"|Search YouTube";
    if (wcs_ieq(s, L"Spotify")) return L"|Search Spotify";
    if (wcs_ieq(s, L"SoundCloud")) return L"|Search SoundCloud";
    if (wcs_ieq(s, L"Twitch")) return L"|Search Twitch channels";
    if (wcs_ieq(s, L"Kick")) return L"|Search Kick channels";
    if (wcs_ieq(s, L"YouTube Music")) return L"|Search YouTube Music";
  }
  if (!g_isPearActive && g_srcCurName[0]) {
    if (wcs_ieq(g_srcCurName, L"YouTube") || wcs_ieq(g_srcCurName, L"YouTube Embeds")) return L"|Search YouTube";
    if (wcs_ieq(g_srcCurName, L"Spotify")) return L"|Search Spotify";
    if (wcs_ieq(g_srcCurName, L"SoundCloud")) return L"|Search SoundCloud";
    if (wcs_ieq(g_srcCurName, L"Twitch")) return L"|Search Twitch channels";
    if (wcs_ieq(g_srcCurName, L"Kick")) return L"|Search Kick channels";
  }
  return L"|Search songs";
}

static void fill_search_text(MeasureData* m) {
  if (g_sLen == 0) {
    wcs_copy(m->strBuf, STR_CAP, search_placeholder_locked());
    return;
  }
  int k = 0;
  for (int i = 0; i <= g_sLen && k < STR_CAP - 2; i++) {
    if (i == g_sCaret) m->strBuf[k++] = L'|';
    if (i < g_sLen) m->strBuf[k++] = g_sText[i];
  }
  m->strBuf[k] = 0;
}

static void append_plural(WCHAR* s, int cap, int n, const WCHAR* one, const WCHAR* few, const WCHAR* many) {
  wcs_append_int(s, cap, n);
  wcs_append(s, cap, L" ");
  int d = n % 10, h = n % 100;
  if (n == 1) wcs_append(s, cap, one);
  else if (d >= 2 && d <= 4 && !(h >= 12 && h <= 14)) wcs_append(s, cap, few);
  else wcs_append(s, cap, many);
}

/* What the queue on this site is made of, for the count in the header */
static const WCHAR* queue_noun_locked(QueueChannel* q, int n) {
  if (q == &g_brCh) {
    const WCHAR* s = q->siteName;
    if (wcs_ieq(s, L"YouTube") || wcs_ieq(s, L"YouTube Embeds")) return n == 1 ? L" video" : L" videos";
    if (is_channel_site(s)) return n == 1 ? L" channel" : L" channels";
  }
  return n == 1 ? L" song" : L" songs";
}

static void fill_xview_header(MeasureData* m, ViewRef* v) {
  WCHAR* s = m->strBuf;
  s[0] = 0;
  int conn = (v->mode != XV_SEARCH) ? g_pearCh.connected : search_pending() ? search_channel_locked()->connected : v->q->connected;
  if (!conn) {
    wcs_copy(s, STR_CAP, L"Disconnected");
  } else if (v->mode == XV_SEARCH) {
    if (search_pending()) wcs_copy(s, STR_CAP, L"Searching\u2026");
    else if (g_sErr) wcs_copy(s, STR_CAP, L"Search failed");
    else if (v->cnt == 0) wcs_copy(s, STR_CAP, L"No results");
    else if (v->xv->sub[0]) wcs_copy(s, STR_CAP, v->xv->sub);
    else wcs_copy(s, STR_CAP, L"Enter plays the first");
  } else if (!v->xv->loaded) {
    wcs_copy(s, STR_CAP, L"Loading\u2026");
  } else if (v->mode == XV_HISTORY) {
    if (v->cnt == 0) wcs_copy(s, STR_CAP, L"Nothing yet");
    else {
      wcs_append_int(s, STR_CAP, v->cnt);
      wcs_append(s, STR_CAP, v->cnt == 1 ? L" song" : L" songs");
    }
  } else {
    if (v->xv->sub[0]) wcs_copy(s, STR_CAP, v->xv->sub);
    else if (v->cnt == 0) wcs_copy(s, STR_CAP, L"No playlists");
  }
}

static double fill_sleep_menu(MeasureData* m) {
  WCHAR* s = m->strBuf;
  ULONGLONG now = unix_now_sec();
  /* While YouTube Music is closed the bridge cannot say that the time is up, but the clock can */
  if (g_sleepMode == 0 || (g_sleepMode == 1 && now >= g_sleepUntilSec)) {
    wcs_copy(s, STR_CAP, L"Sleep timer: off");
    return 0.0;
  }
  wcs_copy(s, STR_CAP, L"Cancel sleep timer (");
  if (g_sleepMode == 1) {
    int left = (int)(g_sleepUntilSec - now);
    wcs_append(s, STR_CAP, L"in ");
    wcs_append_int(s, STR_CAP, (left + 59) / 60);
    wcs_append(s, STR_CAP, L" min)");
  } else {
    wcs_append(s, STR_CAP, g_sleepLabel);
    wcs_append(s, STR_CAP, L")");
  }
  return (double)g_sleepMode;
}

static double fill_opt_menu(MeasureData* m) {
  int duck = wcs_ieq(m->key, L"Duck");
  int on = duck ? g_optDuck : g_optAutoResume;
  wcs_copy(m->strBuf, STR_CAP, duck ? L"Lower volume in games: " : L"Auto-resume music: ");
  wcs_append(m->strBuf, STR_CAP, on ? L"on" : L"off");
  return on ? 1.0 : 0.0;
}

/* ------------------------------------------------------------------
   Sources: what is open at the same time and which one the widget displays
   ------------------------------------------------------------------ */
static int is_ytm_name(const WCHAR* n) {
  return wcs_ieq(n, L"YouTube Music Desktop") || wcs_ieq(n, L"YouTube Music.exe") || wcs_ieq(n, L"YouTubeMusic.exe");
}

/* The marked row is what the widget shows now, so the widget's progress belongs to it */
static int list_shown_locked(const ViewRef* v) {
  if (v->q == &g_pearCh) return g_isPearActive;
  return !g_isPearActive && (!v->q->siteName[0] || wcs_ieq(v->q->siteName, g_srcCurName));
}

static WCHAR svc_icon(const WCHAR* n) {
  if (is_ytm_name(n) || wcs_istartswith(n, L"YouTube Music") || wcs_istartswith(n, L"Spotify") ||
      wcs_ieq(n, L"SoundCloud") || wcs_ieq(n, L"Deezer") || wcs_ieq(n, L"Tidal") || !n[0]) return 0xEC4F; /* nutka */
  if (wcs_istartswith(n, L"Kodi")) return 0xE7F4; /* telewizor */
  if (is_channel_site(n)) return 0xE93E; /* transmisja */
  if (wcs_istartswith(n, L"YouTube") || wcs_ieq(n, L"Netflix") || wcs_ieq(n, L"Plex") || wcs_ieq(n, L"Jellyfin")) return 0xE714; /* kamera */
  return 0xE774; /* globus */
}

static const WCHAR* svc_color(const WCHAR* n) {
  if (wcs_istartswith(n, L"Kodi")) return L"23,178,231,255";
  if (wcs_ieq(n, L"Twitch")) return L"169,112,255,255";
  if (wcs_ieq(n, L"Kick")) return L"83,220,44,255";
  if (wcs_istartswith(n, L"Spotify")) return L"29,185,84,255";
  if (wcs_ieq(n, L"SoundCloud")) return L"255,119,0,255";
  if (wcs_istartswith(n, L"YouTube") || !n[0]) return L"255,60,90,255";
  return L"140,160,180,255";
}

static const WCHAR* svc_label(const WCHAR* n) {
  if (is_ytm_name(n)) return L"YouTube Music";
  if (wcs_ieq(n, L"YouTube Music")) return L"YT Music (tab)";
  if (wcs_ieq(n, L"Kodi Music") || wcs_ieq(n, L"Kodi Muzyka")) return L"Kodi (music)";
  return n;
}

static int svc_rank(const WCHAR* n) {
  if (is_ytm_name(n)) return 0;
  if (wcs_istartswith(n, L"YouTube")) return 1;
  if (wcs_ieq(n, L"Twitch")) return 2;
  if (wcs_ieq(n, L"Kick")) return 3;
  if (wcs_istartswith(n, L"Kodi")) return 5;
  return 4;
}

static double fill_src_id(MeasureData* m) {
  if (g_srcId < 0) {
    wcs_copy(m->strBuf, 16, L"active");
    return -1.0;
  }
  m->strBuf[0] = 0;
  wcs_append_int(m->strBuf, 16, g_srcId);
  return (double)g_srcId;
}

static int src_current_index(void) {
  for (int i = 0; i < g_srcCount; i++) {
    if (wcs_ieq(g_src[i].name, g_srcCurName)) return i;
  }
  return -1;
}

static double fill_src_menu(MeasureData* m) {
  if (g_srcCount < 2) {
    wcs_copy(m->strBuf, STR_CAP, L"Source: ");
    wcs_append(m->strBuf, STR_CAP, g_srcCurName[0] ? svc_label(g_srcCurName) : L"YouTube Music");
    return 0.0;
  }
  int cur = src_current_index();
  int nxt = (cur + 1) % g_srcCount;
  wcs_copy(m->strBuf, STR_CAP, L"Switch to: ");
  wcs_append(m->strBuf, STR_CAP, svc_label(g_src[nxt].name));
  return 1.0;
}

static int bridge_http_cmd(const char* cmd);

static void src_apply(void* skin) {
  if (!pRmExecute || !skin) return;
  WCHAR b[96];
  wcs_copy(b, 96, L"!SetOptionGroup Source PlayerId \"");
  if (g_srcId >= 0) wcs_append_int(b, 96, g_srcId);
  else wcs_append(b, 96, L"active");
  wcs_append(b, 96, L"\"");
  pRmExecute(skin, b);
  /* WebNowPlaying refreshes values only after an event, so the bridge sends them immediately */
  if (g_pearCh.connected) send_bridge_cmd("CMD WNPPOKE");
  else bridge_http_cmd("WNPPOKE");
}

static void src_step(void* skin, int dir) {
  if (g_srcCount < 2) return;
  int cur = src_current_index();
  int nxt = cur < 0 ? 0 : (cur + dir + g_srcCount) % g_srcCount;
  if (g_src[nxt].slot == g_srcAuto) {
    g_srcId = -1;
  } else {
    g_srcId = g_src[nxt].slot;
    wcs_copy(g_srcPinName, 40, g_src[nxt].name);
    g_srcPinMask = 0xFFFFFFFFu; /* the next scan will set the exact mask */
  }
  wcs_copy(g_srcCurName, 40, g_src[nxt].name);
  src_apply(skin);
  if (pRmExecute && skin) pRmExecute(skin, L"[!UpdateMeasureGroup SourceInfo][!UpdateMeterGroup SourceInfo][!Redraw]");
}

typedef struct {
  int used;
  int web;
  int browser;
  int playing;
  double at;
  WCHAR name[40];
} RawSrc;
static RawSrc g_raw[SRC_MAX];

static int rm_measure_text(void* rm, const WCHAR* name, int slot, WCHAR* out, int cap) {
  WCHAR q[48];
  wcs_copy(q, 48, L"[");
  wcs_append(q, 48, name);
  if (slot >= 0) wcs_append_int(q, 48, slot);
  wcs_append(q, 48, L"]");
  LPCWSTR r = pRmReplaceVariables ? pRmReplaceVariables(rm, q) : (LPCWSTR)0;
  wcs_copy(out, cap, r ? r : L"");
  if (wcs_ieq(out, q)) out[0] = 0; /* the skin does not define this measure */
  return out[0] ? 1 : 0;
}

static int is_shell_cls(const WCHAR* cls) {
  return is_rm_or_taskbar_cls(cls) || wcs_ieq(cls, L"Progman") || wcs_ieq(cls, L"WorkerW") ||
         wcs_ieq(cls, L"Windows.UI.Core.CoreWindow") || wcs_ieq(cls, L"Shell_InputSwitchTopLevelWindow");
}

/* 1 = a full-screen app is in the foreground; exe = process name */
static int fs_probe(WCHAR* exe, int cap) {
  exe[0] = 0;
  HWND fg = GetForegroundWindow();
  if (!fg || !IsWindowVisible(fg) || IsIconic(fg)) return 0;
  WCHAR cls[64];
  cls[0] = 0;
  GetClassNameW(fg, cls, 64);
  if (is_shell_cls(cls)) return 0;
  int full = 0;
  MONITORINFO mi;
  RECT r;
  mi.cbSize = (DWORD)sizeof(mi);
  HMONITOR mon = MonitorFromWindow(fg, 2u);
  if (mon && GetMonitorInfoW(mon, &mi) && GetWindowRect(fg, &r)) {
    full = (r.left <= mi.rcMonitor.left + 2 && r.top <= mi.rcMonitor.top + 2 &&
            r.right >= mi.rcMonitor.right - 2 && r.bottom >= mi.rcMonitor.bottom - 2) ? 1 : 0;
  }
  if (!full) {
    int st = 0;
    if (SHQueryUserNotificationState(&st) == 0 && st == 3) full = 1; /* a game is using exclusive full screen */
  }
  if (!full) return 0;
  DWORD pid = 0;
  GetWindowThreadProcessId(fg, &pid);
  HANDLE h = pid ? OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) : (HANDLE)0;
  if (h) {
    WCHAR path[PATH_CAP];
    DWORD n = PATH_CAP - 1;
    path[0] = 0;
    if (QueryFullProcessImageNameW(h, 0, path, &n)) {
      int b = 0;
      for (int i = 0; path[i]; i++) if (path[i] == L'\\') b = i + 1;
      wcs_copy(exe, cap, path + b);
    }
    CloseHandle(h);
  }
  return 1;
}

static void fs_watch(int resend) {
  ULONGLONG now = GetTickCount64();
  if (!resend && now - g_fsLastMs < 900ULL) return;
  g_fsLastMs = now;
  WCHAR exe[64];
  int st = fs_probe(exe, 64);
  int same = (st == g_fsState && (!st || wcs_ieq(exe, g_fsExe)));
  if (same && !resend) { g_fsStable = 0; return; }
  if (!same && ++g_fsStable < 2 && !resend) return; /* wait for two matching readings in a row */
  g_fsStable = 0;
  g_fsState = st;
  wcs_copy(g_fsExe, 64, exe);
  char cmd[240];
  int k = append_a(cmd, 0, 240, st ? "CMD FULLSCREEN 1 " : "CMD FULLSCREEN 0");
  if (st) append_w8(cmd, k, 240, exe);
  send_bridge_cmd(cmd);
}

static double src_scan(MeasureData* m) {
  int n = m->slots;
  int anyWeb = 0, pear = 0, kodi = 0;
  WCHAR t[64];

  for (int i = 0; i < n; i++) {
    RawSrc* r = &g_raw[i];
    r->used = 0;
    r->playing = 0;
    r->name[0] = 0;
    rm_measure_text(m->rm, L"MeasureSrcP", i, t, 64);
    r->web = wcs_ieq(t, L"Web");
    if (r->web) anyWeb = 1;
    if (!rm_measure_text(m->rm, L"MeasureSrcT", i, t, 64)) continue;
    if (!rm_measure_text(m->rm, L"MeasureSrcN", i, r->name, 40)) continue;
    rm_measure_text(m->rm, L"MeasureSrcS", i, t, 64);
    r->playing = (t[0] == L'1' && !t[1]) ? 1 : 0;
    rm_measure_text(m->rm, L"MeasureSrcA", i, t, 64);
    r->at = (double)parse_u64_w(t);
    rm_measure_text(m->rm, L"MeasureSrcB", i, t, 64);
    r->browser = (t[0] == L'1') ? 1 : 0;
    r->used = 1;
    if (r->web && is_ytm_name(r->name)) pear = 1;
    if (r->web && wcs_istartswith(r->name, L"Kodi")) kodi = 1;
  }

  /* Windows can report the same app twice through media sessions; keep only one entry */
  for (int i = 0; i < n; i++) {
    RawSrc* r = &g_raw[i];
    if (!r->used || r->web) continue;
    if ((r->browser && anyWeb) || (pear && is_ytm_name(r->name)) || (kodi && wcs_istartswith(r->name, L"Kodi"))) r->used = 0;
  }

  /* Which slot WebNowPlaying selected automatically */
  WCHAR an[40];
  rm_measure_text(m->rm, L"MeasureActN", -1, an, 40);
  rm_measure_text(m->rm, L"MeasureActA", -1, t, 64);
  double aat = (double)parse_u64_w(t);
  int autoSlot = -1;
  if (an[0]) {
    for (int i = 0; i < n && autoSlot < 0; i++) {
      if (g_raw[i].used && g_raw[i].at == aat && wcs_ieq(g_raw[i].name, an)) autoSlot = i;
    }
    for (int i = 0; i < n && autoSlot < 0; i++) {
      if (g_raw[i].used && wcs_ieq(g_raw[i].name, an)) autoSlot = i;
    }
  }
  g_srcAuto = autoSlot;

  /* Keep a manual selection until its source disappears or something new starts playing */
  if (g_srcId >= 0) {
    unsigned int playMask = 0;
    for (int i = 0; i < n; i++) if (g_raw[i].used && g_raw[i].playing) playMask |= (1u << i);
    int drop = 0;
    if (g_srcId >= n || !g_raw[g_srcId].used || !wcs_ieq(g_raw[g_srcId].name, g_srcPinName)) drop = 1;
    else if (g_srcId == autoSlot) drop = 1;
    else if (g_srcPinMask != 0xFFFFFFFFu && (playMask & ~g_srcPinMask)) drop = 1;
    g_srcPinMask = playMask;
    if (drop) {
      g_srcId = -1;
      src_apply(m->skin);
    }
  }

  /* One entry per service: prefer the visible source, then the playing one, then the most recently used */
  int cnt = 0;
  for (int i = 0; i < n; i++) {
    RawSrc* r = &g_raw[i];
    if (!r->used) continue;
    int j = 0;
    while (j < cnt && !wcs_ieq(g_src[j].name, r->name)) j++;
    if (j < cnt) {
      SrcItem* s = &g_src[j];
      int keep = (s->slot == autoSlot || s->slot == g_srcId);
      int better = (i == autoSlot || i == g_srcId || r->playing > s->playing || (r->playing == s->playing && r->at > s->activeAt));
      if (keep || !better) continue;
    } else {
      cnt++;
    }
    g_src[j].slot = i;
    g_src[j].playing = r->playing;
    g_src[j].activeAt = r->at;
    wcs_copy(g_src[j].name, 40, r->name);
  }
  for (int a = 1; a < cnt; a++) {
    for (int b = a; b > 0 && svc_rank(g_src[b].name) < svc_rank(g_src[b - 1].name); b--) {
      SrcItem tmp;
      copy_mem(&tmp, &g_src[b], sizeof(tmp));
      copy_mem(&g_src[b], &g_src[b - 1], sizeof(tmp));
      copy_mem(&g_src[b - 1], &tmp, sizeof(tmp));
    }
  }
  g_srcCount = cnt;
  if (g_srcId >= 0) wcs_copy(g_srcCurName, 40, g_srcPinName);
  else wcs_copy(g_srcCurName, 40, autoSlot >= 0 ? g_raw[autoSlot].name : an);

  /* A video or stream is playing or just stopped; the bridge decides whether to resume music */
  int resend = g_stateResend;
  if (resend) g_stateResend = 0;
  int ext = 0;
  for (int i = 0; i < n; i++) {
    if (!g_raw[i].used || !g_raw[i].playing || is_ytm_name(g_raw[i].name)) continue;
    if (!ext || i == autoSlot) wcs_copy(g_extName, 40, g_raw[i].name);
    ext = 1;
  }
  if (ext && autoSlot >= 0 && g_raw[autoSlot].playing && !is_ytm_name(g_raw[autoSlot].name)) {
    rm_measure_text(m->rm, L"MeasureActDur:", -1, t, 64);
    ULONGLONG dur = parse_u64_w(t);
    rm_measure_text(m->rm, L"MeasureActPos:", -1, t, 64);
    ULONGLONG pos = parse_u64_w(t);
    g_extNearEnd = (dur >= 5ULL && dur < 86400ULL && pos + 4ULL >= dur) ? 1 : 0;
  }
  if (ext != g_extPlaying || resend) {
    char cmd[200];
    int k;
    if (ext) k = append_a(cmd, 0, 200, "CMD EXTPLAY ");
    else if (ext != g_extPlaying) k = append_a(cmd, 0, 200, g_extNearEnd ? "CMD EXTSTOP 1 " : "CMD EXTSTOP 0 ");
    else k = append_a(cmd, 0, 200, "CMD EXTIDLE ");
    append_w8(cmd, k, 200, g_extName);
    g_extPlaying = ext;
    send_bridge_cmd(cmd);
  }

  if (g_pauseExtReq) {
    g_pauseExtReq = 0;
    /* The bridge pauses Kodi and, after ducking its volume, YouTube Music */
    for (int i = 0; i < n && pRmExecute && m->skin; i++) {
      if (!g_raw[i].used || !g_raw[i].playing || is_ytm_name(g_raw[i].name) || wcs_istartswith(g_raw[i].name, L"Kodi")) continue;
      WCHAR b[64];
      wcs_copy(b, 64, L"!CommandMeasure MeasureSrcN");
      wcs_append_int(b, 64, i);
      wcs_append(b, 64, L" \"Pause\"");
      pRmExecute(m->skin, b);
    }
  }
  fs_watch(resend);
  return (double)cnt;
}

BOOL __stdcall DllMain(HMODULE hInst, DWORD reason, LPVOID reserved) {
  (void)hInst; (void)reserved;
  if (reason == 1 && !g_csInit) {
    InitializeCriticalSection(&g_cs);
    g_csInit = 1;
  } else if (reason == 0 && g_csInit) {
    DeleteCriticalSection(&g_cs);
    g_csInit = 0;
  }
  return 1;
}

__declspec(dllexport) void Initialize(void** data, void* rm) {
  resolve_rm_api();
  MeasureData* m = (MeasureData*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(MeasureData));
  *data = m;
  if (m && pRmGet) {
    m->rm = rm;
    m->skin = pRmGet(rm, RMG_SKIN);
    m->hwnd = (HWND)pRmGet(rm, RMG_SKINWINDOWHANDLE);
  }
  g_measureCount++;
  ensure_server_started();
}

__declspec(dllexport) void Reload(void* data, void* rm, double* maxValue) {
  (void)maxValue;
  MeasureData* m = (MeasureData*)data;
  if (!m || !pRmReadString) return;

  /* Copy Type BEFORE calling RmReadString again (Rainmeter reuses one static buffer!) */
  WCHAR typeBuf[32];
  LPCWSTR t = pRmReadString(rm, L"Type", L"Count", 1);
  wcs_copy(typeBuf, 32, t ? t : L"Count");

  LPCWSTR r = pRmReadString(rm, L"Row", L"0", 1);
  m->row = parse_int_w(r, 0);
  if (m->row < 0) m->row = 0;
  if (m->row >= VISIBLE_ROWS) m->row = VISIBLE_ROWS - 1;

  if (wcs_ieq(typeBuf, L"Count")) m->kind = MK_COUNT;
  else if (wcs_ieq(typeBuf, L"Offset")) m->kind = MK_OFFSET;
  else if (wcs_ieq(typeBuf, L"SelectedIndex")) m->kind = MK_SELECTED;
  else if (wcs_ieq(typeBuf, L"Header")) m->kind = MK_HEADER;
  else if (wcs_ieq(typeBuf, L"ScrollInfo")) m->kind = MK_SCROLLINFO;
  else if (wcs_ieq(typeBuf, L"RowTitle")) m->kind = MK_ROW_TITLE;
  else if (wcs_ieq(typeBuf, L"RowArtist")) m->kind = MK_ROW_ARTIST;
  else if (wcs_ieq(typeBuf, L"RowDuration")) m->kind = MK_ROW_DUR;
  else if (wcs_ieq(typeBuf, L"RowActive")) m->kind = MK_ROW_ACTIVE;
  else if (wcs_ieq(typeBuf, L"RowValid")) m->kind = MK_ROW_VALID;
  else if (wcs_ieq(typeBuf, L"RowCover")) m->kind = MK_ROW_COVER;
  else if (wcs_ieq(typeBuf, L"PlTitle")) m->kind = MK_PL_TITLE;
  else if (wcs_ieq(typeBuf, L"PlSub")) m->kind = MK_PL_SUB;
  else if (wcs_ieq(typeBuf, L"PlCover")) m->kind = MK_PL_COVER;
  else if (wcs_ieq(typeBuf, L"PlValid")) m->kind = MK_PL_VALID;
  else if (wcs_ieq(typeBuf, L"PlActive")) m->kind = MK_PL_ACTIVE;
  else if (wcs_ieq(typeBuf, L"PlFilter")) m->kind = MK_PL_FILTER;
  else if (wcs_ieq(typeBuf, L"PlInfo")) m->kind = MK_PL_INFO;
  else if (wcs_ieq(typeBuf, L"PlTab2")) m->kind = MK_PL_TAB2;
  else if (wcs_ieq(typeBuf, L"ViewMode")) m->kind = MK_VIEWMODE;
  else if (wcs_ieq(typeBuf, L"HeaderTitle")) m->kind = MK_HDRTITLE;
  else if (wcs_ieq(typeBuf, L"PipActive")) m->kind = MK_PIP_ACTIVE;
  else if (wcs_ieq(typeBuf, L"HeaderIcon")) m->kind = MK_HDRICON;
  else if (wcs_ieq(typeBuf, L"SearchText")) m->kind = MK_SEARCH_TEXT;
  else if (wcs_ieq(typeBuf, L"SearchEmpty")) m->kind = MK_SEARCH_EMPTY;
  else if (wcs_ieq(typeBuf, L"SleepMenu")) m->kind = MK_SLEEP_MENU;
  else if (wcs_ieq(typeBuf, L"OptMenu")) m->kind = MK_OPT_MENU;
  else if (wcs_ieq(typeBuf, L"SrcScan")) m->kind = MK_SRC_SCAN;
  else if (wcs_ieq(typeBuf, L"SrcId")) m->kind = MK_SRC_ID;
  else if (wcs_ieq(typeBuf, L"SrcCount")) m->kind = MK_SRC_COUNT;
  else if (wcs_ieq(typeBuf, L"SrcIcon")) m->kind = MK_SRC_ICON;
  else if (wcs_ieq(typeBuf, L"SrcColor")) m->kind = MK_SRC_COLOR;
  else if (wcs_ieq(typeBuf, L"SrcMenu")) m->kind = MK_SRC_MENU;
  else if (wcs_ieq(typeBuf, L"Note")) m->kind = MK_NOTE;
  else if (wcs_ieq(typeBuf, L"QueueManage")) m->kind = MK_QUEUE_MANAGE;
  else if (wcs_ieq(typeBuf, L"ListShown")) m->kind = MK_LIST_SHOWN;
  else if (wcs_ieq(typeBuf, L"Bridge")) m->kind = MK_BRIDGE;
  else m->kind = MK_COUNT;

  if (m->kind == MK_SEARCH_TEXT && !m->kbOwner) {
    m->kbOwner = 1;
    kb_install(m->hwnd, m->skin);
  } else if (m->kind == MK_SRC_ID) {
    fill_src_id(m); /* set this before WebNowPlaying measures read PlayerId */
  } else if (m->kind == MK_SRC_SCAN) {
    LPCWSTR s = pRmReadString(rm, L"Slots", L"12", 1);
    m->slots = parse_int_w(s, 12);
    if (m->slots < 1) m->slots = 1;
    if (m->slots > SRC_MAX) m->slots = SRC_MAX;
    g_srcId = -1; /* a freshly loaded widget shows the source selected by WebNowPlaying */
  } else if (m->kind == MK_OPT_MENU) {
    LPCWSTR s = pRmReadString(rm, L"Key", L"", 1);
    wcs_copy(m->key, 24, s ? s : L"");
  } else if (m->kind == MK_BRIDGE) {
    LPCWSTR s = pRmReadString(rm, L"Path", L"", 1);
    wcs_copy(m->strBuf, PATH_CAP, s ? s : L"");
  }
}

__declspec(dllexport) double Update(void* data) {
  MeasureData* m = (MeasureData*)data;
  if (!m) return 0.0;
  if (m->kind == MK_PIP_ACTIVE) {
    sample_last_non_rm_fg();
    return g_pipActive ? 1.0 : 0.0;
  }
  if (m->kind == MK_SRC_SCAN) return src_scan(m);
  if (m->kind == MK_BRIDGE) return 0.0;
  double val = 0.0;

  EnterCriticalSection(&g_cs);
  QueueChannel* q = active_q_channel(); /* karty playlist na dole */
  ViewRef v;
  get_view(&v);
  int liked = (v.mode == 1);
  QueueItem* arr = v.arr;
  int cnt = v.cnt;
  int curOff = *v.pOff;
  int selPos = *v.pSel;
  int idx = curOff + m->row;
  switch (m->kind) {
    case MK_COUNT:
      val = (double)cnt;
      break;
    case MK_OFFSET:
      val = (double)curOff;
      break;
    case MK_SELECTED:
      val = (double)selPos;
      break;
    case MK_VIEWMODE:
      val = (double)v.mode;
      break;
    case MK_NOTE:
      val = note_active() ? 1.0 : 0.0;
      wcs_copy(m->strBuf, STR_CAP, val > 0.0 ? g_note : L"");
      break;
    case MK_QUEUE_MANAGE:
      val = (v.mode == 0 && v.q == &g_pearCh && g_pearCh.connected && g_isPearActive) ? 1.0 : 0.0;
      break;
    case MK_LIST_SHOWN:
      val = list_shown_locked(&v) ? 1.0 : 0.0;
      break;
    case MK_HDRTITLE:
      if (note_active()) { /* the notice takes up the entire header */
        wcs_copy(m->strBuf, STR_CAP, g_note);
        if (m->strBuf[38]) { m->strBuf[37] = 0x2026; m->strBuf[38] = 0; }
        val = (double)v.mode;
        break;
      }
      wcs_copy(m->strBuf, STR_CAP,
               v.mode == 1 ? L"Liked" :
               v.mode == XV_HISTORY ? L"Recently played" :
               v.mode == XV_SEARCH ? L"Results" :
               v.mode == XV_PICKER ? L"Add to playlist" : L"Up next");
      val = (double)v.mode;
      break;
    case MK_HDRICON:
      m->strBuf[0] = note_active() ? 0xE946 : v.mode == 1 ? 0xEB52 : v.mode == XV_HISTORY ? 0xE81C : v.mode == XV_SEARCH ? 0xE721 : v.mode == XV_PICKER ? 0xE710 : 0xE8FD;
      m->strBuf[1] = 0;
      val = (double)v.mode;
      break;
    case MK_SEARCH_TEXT:
      fill_search_text(m);
      val = (double)g_sLen;
      break;
    case MK_SEARCH_EMPTY:
      val = g_sLen == 0 ? 1.0 : 0.0;
      break;
    case MK_SLEEP_MENU:
      val = fill_sleep_menu(m);
      break;
    case MK_OPT_MENU:
      val = fill_opt_menu(m);
      break;
    case MK_SRC_ID:
      val = fill_src_id(m);
      break;
    case MK_SRC_COUNT:
      val = (double)g_srcCount;
      break;
    case MK_SRC_ICON:
      m->strBuf[0] = svc_icon(g_srcCurName);
      m->strBuf[1] = 0;
      val = 1.0;
      break;
    case MK_SRC_COLOR:
      wcs_copy(m->strBuf, STR_CAP, svc_color(g_srcCurName));
      val = 1.0;
      break;
    case MK_SRC_MENU:
      val = fill_src_menu(m);
      break;
    case MK_HEADER:
      if (note_active()) {
        m->strBuf[0] = 0;
        val = (double)cnt;
        break;
      }
      if (v.xv) {
        fill_xview_header(m, &v);
        val = (double)cnt;
        break;
      }
      if (!q->connected) {
        wcs_copy(m->strBuf, STR_CAP, L"Disconnected");
      } else if (!liked && q->loadingUntilMs && GetTickCount64() < q->loadingUntilMs) {
        wcs_copy(m->strBuf, STR_CAP, L"Loading\u2026");
      } else if (cnt == 0) {
        if (liked) wcs_copy(m->strBuf, STR_CAP, q->likedLoaded ? L"No liked songs" : L"Loading liked songs\u2026");
        else wcs_copy(m->strBuf, STR_CAP, (q == &g_brCh && is_channel_site(q->siteName)) ? L"No live channels" : L"Queue is empty");
      } else {
        m->strBuf[0] = 0;
        wcs_append_int(m->strBuf, STR_CAP, cnt);
        wcs_append(m->strBuf, STR_CAP, queue_noun_locked(q, cnt));
      }
      val = (double)cnt;
      break;
    case MK_SCROLLINFO:
      if (cnt == 0) {
        wcs_copy(m->strBuf, STR_CAP, liked ? L"Loading liked songs\u2026" : L"Play a video or song");
      } else if (cnt <= VISIBLE_ROWS) {
        wcs_copy(m->strBuf, STR_CAP, L"Click to play");
      } else {
        int a = curOff + 1;
        int b = curOff + VISIBLE_ROWS;
        if (b > cnt) b = cnt;
        m->strBuf[0] = 0;
        wcs_append_int(m->strBuf, STR_CAP, a);
        wcs_append(m->strBuf, STR_CAP, L"\u2013");
        wcs_append_int(m->strBuf, STR_CAP, b);
        wcs_append(m->strBuf, STR_CAP, L" of ");
        wcs_append_int(m->strBuf, STR_CAP, cnt);
        wcs_append(m->strBuf, STR_CAP, L"  \u2022  scroll wheel = browse");
      }
      val = (double)curOff;
      break;
    case MK_ROW_TITLE:
      if (arr && idx >= 0 && idx < cnt) wcs_copy(m->strBuf, STR_CAP, arr[idx].title);
      else m->strBuf[0] = 0;
      val = (arr && idx >= 0 && idx < cnt) ? 1.0 : 0.0;
      break;
    case MK_ROW_ARTIST:
      if (arr && idx >= 0 && idx < cnt) wcs_copy(m->strBuf, STR_CAP, arr[idx].artist);
      else m->strBuf[0] = 0;
      val = (arr && idx >= 0 && idx < cnt) ? 1.0 : 0.0;
      break;
    case MK_ROW_DUR:
      if (arr && idx >= 0 && idx < cnt) wcs_copy(m->strBuf, STR_CAP, arr[idx].dur);
      else m->strBuf[0] = 0;
      val = (arr && idx >= 0 && idx < cnt) ? 1.0 : 0.0;
      break;
    case MK_ROW_ACTIVE: /* one row at most: a player may mark every song of the same name */
      val = (arr && idx < cnt && idx == selPos) ? 1.0 : 0.0;
      break;
    case MK_ROW_VALID:
      val = (arr && idx >= 0 && idx < cnt) ? 1.0 : 0.0;
      break;
    case MK_ROW_COVER:
      if (arr && idx >= 0 && idx < cnt && arr[idx].coverId[0]) {
        WCHAR path[PATH_CAP];
        build_cover_path(path, PATH_CAP, arr[idx].coverId, L".jpg");
        if (path[0] && GetFileAttributesW(path) != INVALID_FILE_ATTRIBUTES) {
          wcs_copy(m->strBuf, PATH_CAP, path);
          val = 1.0;
        } else {
          m->strBuf[0] = 0;
          val = 0.0;
        }
      } else {
        m->strBuf[0] = 0;
        val = 0.0;
      }
      break;
    case MK_PL_TITLE: {
      int pi = pl_nth_filtered(q, q->plOffset + m->row);
      if (pi >= 0) { wcs_copy(m->strBuf, STR_CAP, q->pl[pi].title); val = 1.0; }
      else { m->strBuf[0] = 0; val = 0.0; }
      break;
    }
    case MK_PL_SUB: {
      int pi = pl_nth_filtered(q, q->plOffset + m->row);
      if (pi >= 0) { wcs_copy(m->strBuf, STR_CAP, q->pl[pi].sub); val = 1.0; }
      else { m->strBuf[0] = 0; val = 0.0; }
      break;
    }
    case MK_PL_COVER: {
      int pi = pl_nth_filtered(q, q->plOffset + m->row);
      if (pi >= 0 && q->pl[pi].coverId[0]) {
        WCHAR path[PATH_CAP];
        build_cover_path(path, PATH_CAP, q->pl[pi].coverId, L".jpg");
        if (path[0] && GetFileAttributesW(path) != INVALID_FILE_ATTRIBUTES) {
          wcs_copy(m->strBuf, PATH_CAP, path);
          val = 1.0;
        } else {
          m->strBuf[0] = 0;
          val = 0.0;
        }
      } else {
        m->strBuf[0] = 0;
        val = 0.0;
      }
      break;
    }
    case MK_PL_VALID: {
      int pi = pl_nth_filtered(q, q->plOffset + m->row);
      val = (pi >= 0) ? 1.0 : 0.0;
      break;
    }
    case MK_PL_ACTIVE: {
      int pi = pl_nth_filtered(q, q->plOffset + m->row);
      val = (pi >= 0 && q->pl[pi].active) ? 1.0 : 0.0;
      break;
    }
    case MK_PL_FILTER:
      val = (double)q->plFilter;
      break;
    case MK_PL_INFO: {
      int fc = pl_filtered_count(q);
      if (!q->connected) {
        wcs_copy(m->strBuf, STR_CAP, L"Disconnected");
      } else if (q->plCount == 0) {
        wcs_copy(m->strBuf, STR_CAP, L"Loading playlists\u2026");
      } else if (fc == 0) {
        wcs_copy(m->strBuf, STR_CAP, L"No playlists here");
      } else {
        int a = q->plOffset + 1;
        int b = q->plOffset + VISIBLE_PL;
        if (b > fc) b = fc;
        m->strBuf[0] = 0;
        wcs_append_int(m->strBuf, STR_CAP, a);
        wcs_append(m->strBuf, STR_CAP, L"\u2013");
        wcs_append_int(m->strBuf, STR_CAP, b);
        wcs_append(m->strBuf, STR_CAP, L"/");
        wcs_append_int(m->strBuf, STR_CAP, fc);
      }
      val = (double)fc;
      break;
    }
    case MK_PL_TAB2:
      wcs_copy(m->strBuf, STR_CAP, q->tab2Label[0] ? q->tab2Label : L"YouTube");
      val = 1.0;
      break;
  }
  LeaveCriticalSection(&g_cs);
  return val;
}

__declspec(dllexport) LPCWSTR GetString(void* data) {
  MeasureData* m = (MeasureData*)data;
  if (!m) return (LPCWSTR)0;
  switch (m->kind) {
    case MK_HEADER:
    case MK_SCROLLINFO:
    case MK_ROW_TITLE:
    case MK_ROW_ARTIST:
    case MK_ROW_DUR:
    case MK_ROW_COVER:
    case MK_PL_TITLE:
    case MK_PL_SUB:
    case MK_PL_COVER:
    case MK_PL_INFO:
    case MK_PL_TAB2:
    case MK_HDRTITLE:
    case MK_HDRICON:
    case MK_SEARCH_TEXT:
    case MK_SLEEP_MENU:
    case MK_OPT_MENU:
    case MK_SRC_ID:
    case MK_SRC_ICON:
    case MK_SRC_COLOR:
    case MK_SRC_MENU:
    case MK_NOTE:
      return m->strBuf;
    default:
      return (LPCWSTR)0;
  }
}

static void send_bridge_cmd(const char* cmd) {
  EnterCriticalSection(&g_cs);
  if (g_pearCh.clientSock != INVALID_SOCKET) {
    ws_send_text(g_pearCh.clientSock, cmd);
  }
  LeaveCriticalSection(&g_cs);
}

static int use_pear_direct(void) {
  EnterCriticalSection(&g_cs);
  int ok = (g_isPearActive && g_pearCh.clientSock != INVALID_SOCKET) ? 1 : 0;
  LeaveCriticalSection(&g_cs);
  return ok;
}

static void apply_vol_pct(MeasureData* m, int pct) {
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  int pear = use_pear_direct();
  if (pear) {
    char vcmd[32];
    vcmd[0]='C'; vcmd[1]='M'; vcmd[2]='D'; vcmd[3]=' '; vcmd[4]='V'; vcmd[5]='O'; vcmd[6]='L'; vcmd[7]=' ';
    int_to_ascii(pct, vcmd + 8);
    send_bridge_cmd(vcmd);
  }

  if (!m || !pRmExecute || !m->skin) return;
  WCHAR bang[200];
  wcs_copy(bang, 200, L"!SetVariable VolOverride \"");
  wcs_append_int(bang, 200, pct);
  wcs_append(bang, 200, L"\"");
  pRmExecute(m->skin, bang);

  if (!pear) {
    wcs_copy(bang, 200, L"!CommandMeasure MeasureVolume \"SetVolume ");
    wcs_append_int(bang, 200, pct);
    wcs_append(bang, 200, L"\"");
    pRmExecute(m->skin, bang);
  }

  pRmExecute(m->skin, L"!UpdateMeasure MeasureVolEff");
  pRmExecute(m->skin, L"!UpdateMeasure MeasureVolW");
  pRmExecute(m->skin, L"!UpdateMeterGroup Vol");
  pRmExecute(m->skin, L"!Redraw");
}

static void vol_drag_apply_cursor(MeasureData* m) {
  if (!m || !m->hwnd || !pRmExecute || !m->skin) return;
  POINT pt;
  RECT rc;
  if (GetCursorPos(&pt) && GetWindowRect(m->hwnd, &rc)) {
    long winW = rc.right - rc.left;
    if (winW > 0 && g_dragTotalW > 0.0 && g_dragSlW > 0.0) {
      double scale = (double)winW / g_dragTotalW;
      double slLeft = (double)rc.left + g_dragSlX * scale;
      double slWidth = g_dragSlW * scale;
      int pct = (int)(((double)pt.x - slLeft) * 100.0 / slWidth + 0.5);
      if (pct < 0) pct = 0;
      if (pct > 100) pct = 100;
      if (pct != g_lastDragVol) {
        g_lastDragVol = pct;
        if (pct > 0) g_savedVol = pct;
        apply_vol_pct(m, pct);
      }
    }
  }
}

static int seek_cursor_pct(MeasureData* m) {
  if (!m || !m->hwnd) return -1;
  POINT pt;
  RECT rc;
  if (!GetCursorPos(&pt) || !GetWindowRect(m->hwnd, &rc)) return -1;
  long winW = rc.right - rc.left;
  if (winW <= 0 || g_seekTotalW <= 0.0 || g_seekSlW <= 0.0) return -1;
  double scale = (double)winW / g_seekTotalW;
  double left = (double)rc.left + g_seekSlX * scale;
  double width = g_seekSlW * scale;
  int pct = (int)(((double)pt.x - left) * 100.0 / width + 0.5);
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  return pct;
}

static void seek_preview(MeasureData* m, int pct) {
  if (!m || !pRmExecute || !m->skin || pct < 0) return;
  WCHAR bang[120];
  wcs_copy(bang, 120, L"!SetVariable SeekOverride \"");
  wcs_append_int(bang, 120, pct);
  wcs_append(bang, 120, L"\"");
  pRmExecute(m->skin, bang);
  pRmExecute(m->skin, L"!UpdateMeasure MeasureProgressW");
  pRmExecute(m->skin, L"!UpdateMeterGroup Seek");
  pRmExecute(m->skin, L"!Redraw");
}

static void seek_finish(MeasureData* m) {
  if (!g_seekDragging) return;
  g_seekDragging = 0;
  if (!m || !pRmExecute || !m->skin) return;
  int pct = seek_cursor_pct(m);
  if (pct < 0) pct = g_lastSeekPct;
  pRmExecute(m->skin, L"!CommandMeasure MeasureSeekDrag \"Stop 1\"");
  if (pct >= 0) {
    if (pct > 99) pct = 99; /* do not skip straight to the next track */
    seek_preview(m, pct);
    WCHAR bang[120];
    wcs_copy(bang, 120, L"!CommandMeasure MeasureTitle \"SetPosition ");
    wcs_append_int(bang, 120, pct);
    wcs_append(bang, 120, L"\"");
    pRmExecute(m->skin, bang);
  }
  pRmExecute(m->skin, L"!CommandMeasure MeasureSeekDrag \"Execute 2\"");
}

/* When YouTube Music is not running, the bridge cannot connect to the queue channel. Sleep (for Kodi alone)
   and refresh-after-source-change commands then reach its control port as regular HTTP requests, and so do
   the buttons for Kodi. Every request is signed (ytm_auth.h). */
static DWORD __stdcall ctl_thread_fn(void* param) {
  char* req = (char*)param;
  WSADATA wsa;
  if (WSAStartup(0x0202, &wsa) == 0) {
    SOCKET s = socket(AF_INET, SOCK_STREAM, 0);
    if (s != INVALID_SOCKET) {
      SOCKADDR_IN a;
      zero_mem(&a, sizeof(a));
      a.sin_family = AF_INET;
      a.sin_addr = htonl(0x7F000001u);
      a.sin_port = htons((unsigned short)BRIDGE_CTL_PORT);
      DWORD tmo = 3000;
      setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, (const char*)&tmo, sizeof(tmo));
      setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, (const char*)&tmo, sizeof(tmo));
      if (connect((UINT_PTR)s, &a, sizeof(a)) == 0 && send_all(s, req, str_len(req)) > 0) {
        char buf[256];
        ULONGLONG until = GetTickCount64() + 10000ULL;
        while (GetTickCount64() < until && recv(s, buf, sizeof(buf), 0) > 0) {}
      }
      closesocket(s);
    }
  }
  HeapFree(GetProcessHeap(), 0, req);
  return 0;
}

/* 1 = the request is on its way; nobody waits for the answer */
static int bridge_post(const char* target) {
  char* req = (char*)HeapAlloc(GetProcessHeap(), 0, 640);
  HANDLE th = (HANDLE)0;
  if (req && bridge_request(target, BRIDGE_CTL_PORT, req, 640) && pin_dll()) th = CreateThread((void*)0, 0, ctl_thread_fn, req, 0, (DWORD*)0);
  if (!th) {
    if (req) HeapFree(GetProcessHeap(), 0, req);
    return 0;
  }
  CloseHandle(th);
  return 1;
}

static int bridge_http_cmd(const char* cmd) { /* cmd: letters, digits and %20 instead of a space */
  char target[64];
  append_a(target, append_a(target, 0, 64, "/cmd?c="), 64, cmd);
  return bridge_post(target);
}

/* Type=Bridge: the path comes from the skin, and a variable in it from other programs, so only plain characters pass */
static void run_bridge_measure(MeasureData* m) {
  char target[200];
  int n = 0;
  for (; m->strBuf[n]; n++) {
    WCHAR c = m->strBuf[n];
    int ok = (c >= L'0' && c <= L'9') || (c >= L'A' && c <= L'Z') || (c >= L'a' && c <= L'z') || (n > 0 && (c == L'?' || c == L'=' || c == L'-')) || c == L'/';
    if (!ok || n >= 199) return;
    target[n] = (char)c;
  }
  target[n] = 0;
  if (target[0] == '/') bridge_post(target);
}

static void sleep_without_channel(const WCHAR* what) {
  char cmd[32];
  int k = append_a(cmd, 0, 32, "SLEEP%20");
  append_w8(cmd, k, 32, what);
  for (int i = k; cmd[i]; i++) {
    char c = cmd[i];
    if (!((c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z'))) return;
  }
  if (!bridge_http_cmd(cmd)) return;
  /* The bridge cannot report state, so the menu and notice show the requested action */
  int min = parse_int_w(what, 0);
  EnterCriticalSection(&g_cs);
  g_sleepMode = min > 0 ? 1 : wcs_ieq(what, L"END") ? 2 : 0;
  g_sleepUntilSec = min > 0 ? unix_now_sec() + (ULONGLONG)min * 60ULL : 0ULL;
  wcs_copy(g_sleepLabel, 48, L"after video");
  wcs_copy(g_note, STR_CAP, g_sleepMode ? L"Sleep timer set" : L"Sleep timer off");
  g_noteUntilMs = GetTickCount64() + 3000ULL;
  LeaveCriticalSection(&g_cs);
}

/* Commands added in v19; 1 means handled */
static int exec_v19(MeasureData* m, LPCWSTR args) {
  int wantHist = wcs_ieq(args, L"ToggleHistory");
  int wantPick = wcs_ieq(args, L"TogglePicker");
  if (wantHist || wantPick) {
    int target = wantHist ? XV_HISTORY : XV_PICKER;
    EnterCriticalSection(&g_cs);
    int was = g_xView;
    leave_xview_locked();
    if (was != target) open_xview_locked(target);
    else notify_channel_view(active_q_channel());
    LeaveCriticalSection(&g_cs);
    kb_clear_highlight(m->skin);
    return 1;
  }
  if (wcs_istartswith(args, L"OpenView ")) {
    int target = XV_NONE;
    if (wcs_ieq(args + 9, L"history")) target = XV_HISTORY;
    else if (wcs_ieq(args + 9, L"picker")) target = XV_PICKER;
    EnterCriticalSection(&g_cs);
    leave_xview_locked();
    open_xview_locked(target);
    LeaveCriticalSection(&g_cs);
    if (pRmExecute && m->skin) pRmExecute(m->skin, L"!ActivateConfig \"YTMusicTaskbar\\Queue\" \"Queue.ini\"");
    return 1;
  }
  if (wcs_ieq(args, L"SearchFocus")) {
    if (m->hwnd) SetForegroundWindow(m->hwnd);
    EnterCriticalSection(&g_cs);
    g_sCaret = g_sLen;
    LeaveCriticalSection(&g_cs);
    return 1;
  }
  if (wcs_ieq(args, L"SearchClear")) {
    if (m->hwnd) {
      KillTimer(m->hwnd, KB_TIMER_ID);
      SetForegroundWindow(m->hwnd);
    }
    EnterCriticalSection(&g_cs);
    leave_xview_locked();
    LeaveCriticalSection(&g_cs);
    kb_clear_highlight(m->skin);
    return 1;
  }
  if (wcs_ieq(args, L"SrcNext")) { src_step(m->skin, 1); return 1; }
  if (wcs_ieq(args, L"SrcPrev")) { src_step(m->skin, -1); return 1; }
  if (wcs_ieq(args, L"SrcAuto")) {
    if (g_srcId >= 0) {
      g_srcId = -1;
      src_apply(m->skin);
    }
    return 1;
  }
  if (wcs_istartswith(args, L"Sleep ") || wcs_istartswith(args, L"Opt ")) {
    /* Sleep 15|30|60|END|OFF and Opt AutoResume|Duck pass through to the bridge unchanged */
    int isSleep = wcs_istartswith(args, L"Sleep ");
    if (isSleep && !g_pearCh.connected) {
      sleep_without_channel(args + 6);
      return 1;
    }
    char cmd[64];
    int k = append_a(cmd, 0, 64, isSleep ? "CMD SLEEP " : "CMD OPT ");
    append_w8(cmd, k, 64, args + (isSleep ? 6 : 4));
    send_bridge_cmd(cmd);
    return 1;
  }
  return 0;
}

__declspec(dllexport) void ExecuteBang(void* data, LPCWSTR args) {
  MeasureData* m = (MeasureData*)data;
  if (!m || !args) return;
  if (m->kind == MK_BRIDGE) {
    if (wcs_ieq(args, L"Run")) run_bridge_measure(m);
    return;
  }

  if (wcs_istartswith(args, L"Play ")) {
    int row = parse_int_w(args + 5, -1);
    EnterCriticalSection(&g_cs);
    ViewRef v;
    get_view(&v);
    if (row >= 0) play_row_locked(&v, *v.pOff + row);
    LeaveCriticalSection(&g_cs);
  } else if (wcs_istartswith(args, L"DragStart ")) {
    drag_start(m, args + 10);
  } else if (wcs_ieq(args, L"ScrollDown")) {
    scroll_view(3);
    kb_clear_highlight(m->skin);
    if (g_drag.moved && !g_drag.blocked) drag_update(0);
  } else if (wcs_ieq(args, L"ScrollUp")) {
    scroll_view(-3);
    kb_clear_highlight(m->skin);
    if (g_drag.moved && !g_drag.blocked) drag_update(0);
  } else if (wcs_ieq(args, L"PageDown")) {
    scroll_view(24);
    kb_clear_highlight(m->skin);
  } else if (wcs_ieq(args, L"PageUp")) {
    scroll_view(-24);
    kb_clear_highlight(m->skin);
  } else if (wcs_ieq(args, L"Center")) {
    EnterCriticalSection(&g_cs);
    ViewRef v;
    get_view(&v);
    center_on_selected(&v);
    notify_view(&v);
    LeaveCriticalSection(&g_cs);
  } else if (wcs_ieq(args, L"ToggleLiked")) {
    EnterCriticalSection(&g_cs);
    QueueChannel* q = active_q_channel();
    if (g_xView != XV_NONE) { /* go straight from history or search results to Liked */
      leave_xview_locked();
      q->viewMode = 1;
    } else {
      q->viewMode = q->viewMode ? 0 : 1;
    }
    if (q->viewMode == 1 && q->clientSock != INVALID_SOCKET && q->likedCount == 0) ws_send_text(q->clientSock, "GETLIKED");
    notify_channel_view(q);
    LeaveCriticalSection(&g_cs);
    kb_clear_highlight(m->skin);
  } else if (wcs_ieq(args, L"ShowQueue")) {
    EnterCriticalSection(&g_cs);
    QueueChannel* q = active_q_channel();
    leave_xview_locked();
    q->viewMode = 0;
    notify_channel_view(q);
    LeaveCriticalSection(&g_cs);
  } else if (wcs_ieq(args, L"ShowLiked")) {
    EnterCriticalSection(&g_cs);
    QueueChannel* q = active_q_channel();
    leave_xview_locked();
    q->viewMode = 1;
    if (q->clientSock != INVALID_SOCKET) ws_send_text(q->clientSock, "GETLIKED");
    notify_channel_view(q);
    LeaveCriticalSection(&g_cs);
  } else if (wcs_ieq(args, L"Refresh")) {
    EnterCriticalSection(&g_cs);
    if (g_pearCh.clientSock != INVALID_SOCKET) ws_send_text(g_pearCh.clientSock, "GET");
    if (g_brCh.clientSock != INVALID_SOCKET) ws_send_text(g_brCh.clientSock, "GET");
    LeaveCriticalSection(&g_cs);
  } else if (wcs_ieq(args, L"RefreshPl")) {
    EnterCriticalSection(&g_cs);
    QueueChannel* q = active_q_channel();
    if (q->clientSock != INVALID_SOCKET) {
      ws_send_text(q->clientSock, "GETPL");
      if (q->viewMode == 1) ws_send_text(q->clientSock, "GETLIKED FORCE");
    }
    LeaveCriticalSection(&g_cs);
  } else if (wcs_ieq(args, L"PlNext")) {
    EnterCriticalSection(&g_cs);
    QueueChannel* q = active_q_channel();
    int fc = pl_filtered_count(q);
    int maxOff = fc > VISIBLE_PL ? fc - VISIBLE_PL : 0;
    if (q->plOffset < maxOff) q->plOffset++;
    LeaveCriticalSection(&g_cs);
  } else if (wcs_ieq(args, L"PlPrev")) {
    EnterCriticalSection(&g_cs);
    QueueChannel* q = active_q_channel();
    if (q->plOffset > 0) q->plOffset--;
    LeaveCriticalSection(&g_cs);
  } else if (wcs_istartswith(args, L"PlFilter ")) {
    int f = parse_int_w(args + 9, 0);
    if (f < 0 || f > 2) f = 0;
    EnterCriticalSection(&g_cs);
    QueueChannel* q = active_q_channel();
    q->plFilter = f;
    q->plOffset = 0;
    LeaveCriticalSection(&g_cs);
  } else if (wcs_istartswith(args, L"PlayPl ")) {
    int slot = parse_int_w(args + 7, -1);
    EnterCriticalSection(&g_cs);
    QueueChannel* q = active_q_channel();
    int pi = pl_nth_filtered(q, q->plOffset + slot);
    if (slot >= 0 && pi >= 0 && q->clientSock != INVALID_SOCKET && q->pl[pi].idUtf8[0]) {
      leave_xview_locked();
      q->viewMode = 0;
      q->loadingUntilMs = GetTickCount64() + 4500ULL;
      for (int i = 0; i < q->plCount; i++) q->pl[i].active = (i == pi) ? 1 : 0;
      char cmd[300];
      cmd[0] = 'P'; cmd[1] = 'L'; cmd[2] = 'A'; cmd[3] = 'Y'; cmd[4] = 'P'; cmd[5] = 'L'; cmd[6] = ' ';
      int k = 7;
      for (int j = 0; q->pl[pi].idUtf8[j] && k < 296; j++) cmd[k++] = q->pl[pi].idUtf8[j];
      cmd[k] = 0;
      ws_send_text(q->clientSock, cmd);
    }
    LeaveCriticalSection(&g_cs);
  } else if (wcs_istartswith(args, L"SetPearActive ")) {
    int nv = parse_int_w(args + 14, 1) ? 1 : 0;
    EnterCriticalSection(&g_cs);
    if (nv != g_isPearActive) {
      g_isPearActive = nv;
      if (g_xView == XV_SEARCH) search_reset_locked();
    }
    LeaveCriticalSection(&g_cs);
  } else if (wcs_istartswith(args, L"RemoveRow ") || wcs_istartswith(args, L"MoveUp ") || wcs_istartswith(args, L"MoveNext ")) {
    int isRem = wcs_istartswith(args, L"RemoveRow ");
    int isUp = wcs_istartswith(args, L"MoveUp ");
    int row = parse_int_w(args + (isRem ? 10 : isUp ? 7 : 9), -1);
    EnterCriticalSection(&g_cs);
    ViewRef v;
    get_view(&v);
    int idx = *v.pOff + row;
    /* right after a drop the rows still carry the old numbers until the bridge sends the new queue */
    if (row >= 0 && v.mode == 0 && v.q == &g_pearCh && g_pearCh.clientSock != INVALID_SOCKET && v.arr && idx >= 0 && idx < v.cnt && !drop_pending_locked()) {
      char cmd[48];
      int k = append_a(cmd, 0, 48, isRem ? "QREMOVE " : isUp ? "QMOVEUP " : "QMOVENEXT ");
      int_to_ascii(v.arr[idx].origIdx, cmd + k);
      ws_send_text(g_pearCh.clientSock, cmd);
    }
    LeaveCriticalSection(&g_cs);
  } else if (wcs_ieq(args, L"SaveQueue")) {
    send_bridge_cmd("QSAVE");
  } else if (wcs_ieq(args, L"SmartNext")) {
    if (use_pear_direct()) send_bridge_cmd("CMD NEXT");
    else if (pRmExecute && m->skin) pRmExecute(m->skin, L"!CommandMeasure MeasureTitle \"Next\"");
  } else if (wcs_ieq(args, L"SmartPrev")) {
    if (use_pear_direct()) send_bridge_cmd("CMD PREV");
    else if (pRmExecute && m->skin) pRmExecute(m->skin, L"!CommandMeasure MeasureTitle \"Previous\"");
  } else if (wcs_ieq(args, L"SmartPlayPause")) {
    if (use_pear_direct()) send_bridge_cmd("CMD PLAYPAUSE");
    else if (pRmExecute && m->skin) pRmExecute(m->skin, L"!CommandMeasure MeasureTitle \"PlayPause\"");
  } else if (wcs_ieq(args, L"SmartLike")) {
    if (use_pear_direct()) send_bridge_cmd("CMD LIKE");
    else if (pRmExecute && m->skin) pRmExecute(m->skin, L"!CommandMeasure MeasureTitle \"ToggleThumbsUp\"");
  } else if (wcs_ieq(args, L"SmartDislike")) {
    if (use_pear_direct()) send_bridge_cmd("CMD DISLIKE");
    else if (pRmExecute && m->skin) pRmExecute(m->skin, L"!CommandMeasure MeasureTitle \"ToggleThumbsDown\"");
  } else if (wcs_ieq(args, L"SmartShuffle") || wcs_istartswith(args, L"SmartShuffle ")) {
    if (use_pear_direct()) {
      send_bridge_cmd("CMD SHUFFLE");
    } else if (pRmExecute && m->skin) {
      int cur = wcs_istartswith(args, L"SmartShuffle ") ? parse_int_w(args + 13, 0) : 0;
      pRmExecute(m->skin, cur ? L"!CommandMeasure MeasureShuffle \"SetShuffle false\"" : L"!CommandMeasure MeasureShuffle \"SetShuffle true\"");
    }
  } else if (wcs_ieq(args, L"SmartMute") || wcs_istartswith(args, L"SmartMute ")) {
    if (use_pear_direct()) {
      send_bridge_cmd("CMD MUTE");
    } else if (pRmExecute && m->skin) {
      int cur = wcs_istartswith(args, L"SmartMute ") ? parse_int_w(args + 10, 50) : 50;
      int target;
      if (cur > 0) { g_savedVol = cur; target = 0; }
      else { target = (g_savedVol > 0 && g_savedVol <= 100) ? g_savedVol : 50; }
      WCHAR bang[160];
      wcs_copy(bang, 160, L"!CommandMeasure MeasureVolume \"SetVolume ");
      wcs_append_int(bang, 160, target);
      wcs_append(bang, 160, L"\"");
      pRmExecute(m->skin, bang);
    }
  } else if (wcs_istartswith(args, L"SmartVolStep ")) {
    const WCHAR* s = args + 13;
    while (*s == L' ' || *s == L'\t') s++;
    if (*s == L'+') s++;
    int dv = parse_int_w(s, 0);
    if (dv != 0) {
      if (use_pear_direct()) {
        char cmd[32];
        cmd[0]='C'; cmd[1]='M'; cmd[2]='D'; cmd[3]=' '; cmd[4]='V'; cmd[5]='O'; cmd[6]='L'; cmd[7]='S'; cmd[8]='T'; cmd[9]='E'; cmd[10]='P'; cmd[11]=' ';
        int_to_ascii(dv, cmd + 12);
        send_bridge_cmd(cmd);
      } else if (pRmExecute && m->skin) {
        WCHAR bang[160];
        wcs_copy(bang, 160, L"!CommandMeasure MeasureVolume \"SetVolume ");
        if (dv > 0) wcs_append(bang, 160, L"+");
        wcs_append_int(bang, 160, dv);
        wcs_append(bang, 160, L"\"");
        pRmExecute(m->skin, bang);
      }
    }
  } else if (wcs_ieq(args, L"CmdNext")) {
    send_bridge_cmd("CMD NEXT");
  } else if (wcs_ieq(args, L"CmdPrev")) {
    send_bridge_cmd("CMD PREV");
  } else if (wcs_ieq(args, L"CmdPlayPause")) {
    send_bridge_cmd("CMD PLAYPAUSE");
  } else if (wcs_ieq(args, L"CmdLike")) {
    send_bridge_cmd("CMD LIKE");
  } else if (wcs_ieq(args, L"CmdDislike")) {
    send_bridge_cmd("CMD DISLIKE");
  } else if (wcs_ieq(args, L"CmdMute")) {
    send_bridge_cmd("CMD MUTE");
  } else if (wcs_istartswith(args, L"CmdVol ")) {
    int v = parse_int_w(args + 7, -1);
    if (v >= 0 && v <= 100) {
      char cmd[32];
      cmd[0]='C'; cmd[1]='M'; cmd[2]='D'; cmd[3]=' '; cmd[4]='V'; cmd[5]='O'; cmd[6]='L'; cmd[7]=' ';
      int_to_ascii(v, cmd + 8);
      send_bridge_cmd(cmd);
    }
  } else if (wcs_istartswith(args, L"CmdVolStep ")) {
    const WCHAR* s = args + 11;
    while (*s == L' ' || *s == L'\t') s++;
    if (*s == L'+') s++;
    int dv = parse_int_w(s, 0);
    if (dv != 0) {
      char cmd[32];
      cmd[0]='C'; cmd[1]='M'; cmd[2]='D'; cmd[3]=' '; cmd[4]='V'; cmd[5]='O'; cmd[6]='L'; cmd[7]='S'; cmd[8]='T'; cmd[9]='E'; cmd[10]='P'; cmd[11]=' ';
      int_to_ascii(dv, cmd + 12);
      send_bridge_cmd(cmd);
    }
  } else if (wcs_ieq(args, L"ShowPearWindow")) {
    send_bridge_cmd("CMD SHOWWIN");
  } else if (wcs_ieq(args, L"HidePearWindow")) {
    send_bridge_cmd("CMD HIDEWIN");
  } else if (wcs_ieq(args, L"AutoPausePear")) {
    send_bridge_cmd("CMD AUTOPAUSE external");
  } else if (wcs_ieq(args, L"TogglePip")) {
    ULONGLONG now = GetTickCount64();
    if (now - g_lastPipBangMs >= 450ULL) {
      g_lastPipBangMs = now;
      HWND fg = GetForegroundWindow();
      if (fg) {
        WCHAR cls[64];
        cls[0] = 0;
        GetClassNameW(fg, cls, 64);
        if (cls[0] && !is_rm_or_taskbar_cls(cls)) g_pipPrevFg = fg;
        else g_pipPrevFg = g_lastNonRmFg;
      } else {
        g_pipPrevFg = g_lastNonRmFg;
      }
      AllowSetForegroundWindow(ASFW_ANY);
      g_pipAcked = 0;
      g_pipPendingUntilMs = now + 3000ULL;
      EnterCriticalSection(&g_cs);
      if (g_brCh.clientSock != INVALID_SOCKET) {
        ws_send_text(g_brCh.clientSock, "TOGGLEPIP");
      }
      LeaveCriticalSection(&g_cs);
    }
  } else if (wcs_ieq(args, L"Focus")) {
    if (m->hwnd) SetForegroundWindow(m->hwnd);
  } else if (wcs_ieq(args, L"MarkClosed")) {
    g_lastPopupCloseMs = GetTickCount64();
    g_volDragging = 0;
    drag_end(0);
    EnterCriticalSection(&g_cs);
    leave_xview_locked(); /* the next time it opens, start with the queue */
    g_pearCh.viewMode = 0;
    g_brCh.viewMode = 0;
    LeaveCriticalSection(&g_cs);
    g_hiRow = -1;
    g_hiVis = -1;
  } else if (wcs_ieq(args, L"TogglePopup")) {
    ULONGLONG now = GetTickCount64();
    if (now - g_lastPopupCloseMs > 300ULL && pRmExecute && m->skin) {
      pRmExecute(m->skin, L"!ToggleConfig \"YTMusicTaskbar\\Queue\" \"Queue.ini\"");
    }
  } else if (exec_v19(m, args)) {
    return;
  } else if (wcs_istartswith(args, L"MuteToggle ")) {
    int cur = parse_int_w(args + 11, 50);
    int target;
    if (cur > 0) {
      g_savedVol = cur;
      target = 0;
    } else {
      target = (g_savedVol > 0 && g_savedVol <= 100) ? g_savedVol : 50;
    }
    if (pRmExecute && m->skin) {
      pRmExecute(m->skin, L"!CommandMeasure MeasureVolDrag \"Stop 2\"");
      apply_vol_pct(m, target);
      pRmExecute(m->skin, L"!CommandMeasure MeasureVolDrag \"Execute 2\"");
    }
  } else if (wcs_ieq(args, L"VolDragStart") || wcs_istartswith(args, L"VolDragStart ")) {
    if (wcs_istartswith(args, L"VolDragStart ")) {
      const WCHAR* p = args + 13;
      int sx = parse_int_advance(&p, -1);
      int sw = parse_int_advance(&p, -1);
      int tw = parse_int_advance(&p, -1);
      if (sx >= 0 && sw > 0 && tw > 0) {
        g_dragSlX = (double)sx;
        g_dragSlW = (double)sw;
        g_dragTotalW = (double)tw;
      }
    }
    g_volDragging = 1;
    g_lastDragVol = -1;
    if (pRmExecute && m->skin) {
      pRmExecute(m->skin, L"!CommandMeasure MeasureVolDrag \"Stop 2\"");
      vol_drag_apply_cursor(m);
      pRmExecute(m->skin, L"!CommandMeasure MeasureVolDrag \"Execute 1\"");
    }
  } else if (wcs_istartswith(args, L"SeekDragStart")) {
    if (wcs_istartswith(args, L"SeekDragStart ")) {
      const WCHAR* p = args + 14;
      int sx = parse_int_advance(&p, -1);
      int sw = parse_int_advance(&p, -1);
      int tw = parse_int_advance(&p, -1);
      if (sx >= 0 && sw > 0 && tw > 0) {
        g_seekSlX = (double)sx;
        g_seekSlW = (double)sw;
        g_seekTotalW = (double)tw;
      }
    }
    g_seekDragging = 1;
    g_lastSeekPct = seek_cursor_pct(m);
    if (pRmExecute && m->skin) {
      pRmExecute(m->skin, L"!CommandMeasure MeasureSeekDrag \"Stop 2\"");
      seek_preview(m, g_lastSeekPct);
      pRmExecute(m->skin, L"!CommandMeasure MeasureSeekDrag \"Execute 1\"");
    }
  } else if (wcs_ieq(args, L"SeekDragTick")) {
    if (!g_seekDragging) return;
    if ((GetAsyncKeyState(0x01 /* VK_LBUTTON */) & 0x8000) == 0) {
      seek_finish(m);
      return;
    }
    int pct = seek_cursor_pct(m);
    if (pct >= 0 && pct != g_lastSeekPct) {
      g_lastSeekPct = pct;
      seek_preview(m, pct);
    }
  } else if (wcs_ieq(args, L"SeekDragEnd")) {
    seek_finish(m);
  } else if (wcs_ieq(args, L"VolDragTick")) {
    if (!g_volDragging || !m->hwnd || !pRmExecute || !m->skin) return;
    if ((GetAsyncKeyState(0x01 /* VK_LBUTTON */) & 0x8000) == 0) {
      g_volDragging = 0;
      pRmExecute(m->skin, L"!CommandMeasure MeasureVolDrag \"Stop 1\"");
      pRmExecute(m->skin, L"!CommandMeasure MeasureVolDrag \"Execute 2\"");
      return;
    }
    vol_drag_apply_cursor(m);
  }
}

__declspec(dllexport) void Finalize(void* data) {
  MeasureData* md = (MeasureData*)data;
  if (md && md->kbOwner) kb_uninstall(md->hwnd);
  if (data) HeapFree(GetProcessHeap(), 0, data);
  g_measureCount--;
  if (g_measureCount <= 0) {
    g_measureCount = 0;
    g_volDragging = 0;
    g_seekDragging = 0;
    stop_server();
  }
}
