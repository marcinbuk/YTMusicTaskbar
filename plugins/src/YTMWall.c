typedef void* HWND;
typedef void* HMODULE;
typedef void* HANDLE;
typedef void* LPVOID;
typedef int BOOL;
typedef int INT;
typedef unsigned int UINT;
typedef unsigned int DWORD;
typedef unsigned long ULONG;
typedef unsigned long long ULONGLONG;
typedef unsigned long long ULONG_PTR;
typedef unsigned short WORD;
typedef unsigned char BYTE;
typedef long long INT_PTR;
typedef unsigned long long UINT_PTR;
typedef unsigned long long SIZE_T;
typedef unsigned short WCHAR;
typedef const WCHAR* LPCWSTR;
typedef const char* LPCSTR;

#define HEAP_ZERO_MEMORY 0x00000008u
#define GENERIC_READ 0x80000000u
#define GENERIC_WRITE 0x40000000u
#define FILE_SHARE_READ 0x00000001u
#define OPEN_EXISTING 3u
#define CREATE_ALWAYS 2u
#define FILE_ATTRIBUTE_NORMAL 0x80u
#define INVALID_HANDLE_VALUE ((HANDLE)(INT_PTR)-1)
#define INVALID_FILE_ATTRIBUTES 0xFFFFFFFFu
#define INFINITE 0xFFFFFFFFu

#define SPI_SETDESKWALLPAPER 0x0014u
#define SPI_GETDESKWALLPAPER 0x0073u
#define SPIF_UPDATEINIFILE 0x0001u
#define SPIF_SENDCHANGE 0x0002u
#define ENUM_CURRENT_SETTINGS 0xFFFFFFFFu
#define SM_CXSCREEN 0
#define SM_CYSCREEN 1
#define HKEY_CURRENT_USER ((HANDLE)(INT_PTR)(int)0x80000001)
#define RRF_RT_REG_SZ 0x00000002u
#define RRF_RT_REG_DWORD 0x00000010u

/* GDI+ constants */
#define PixelFormat32bppARGB 0x0026200A
#define InterpolationModeHighQualityBicubic 7
#define SmoothingModeHighQuality 2
#define PixelOffsetModeHighQuality 2
#define WrapModeTileFlipXY 3
#define UnitPixel 2
#define EncoderParameterValueTypeLong 4

typedef struct {
  void* DebugInfo;
  long LockCount;
  long RecursionCount;
  HANDLE OwningThread;
  HANDLE LockSemaphore;
  UINT_PTR SpinCount;
} CRITICAL_SECTION;

typedef struct {
  DWORD dwFileAttributes;
  DWORD ftCreationTimeLow;
  DWORD ftCreationTimeHigh;
  DWORD ftLastAccessTimeLow;
  DWORD ftLastAccessTimeHigh;
  DWORD ftLastWriteTimeLow;
  DWORD ftLastWriteTimeHigh;
  DWORD nFileSizeHigh;
  DWORD nFileSizeLow;
} WIN32_FILE_ATTRIBUTE_DATA;

typedef struct {
  DWORD dwFileAttributes;
  DWORD ftCreationTimeLow;
  DWORD ftCreationTimeHigh;
  DWORD ftLastAccessTimeLow;
  DWORD ftLastAccessTimeHigh;
  DWORD ftLastWriteTimeLow;
  DWORD ftLastWriteTimeHigh;
  DWORD nFileSizeHigh;
  DWORD nFileSizeLow;
  DWORD dwReserved0;
  DWORD dwReserved1;
  WCHAR cFileName[260];
  WCHAR cAlternateFileName[14];
} WIN32_FIND_DATAW;

_Static_assert(sizeof(WIN32_FIND_DATAW) == 592, "WIN32_FIND_DATAW must be 592 bytes");

typedef struct {
  DWORD Data1;
  WORD Data2;
  WORD Data3;
  BYTE Data4[8];
} GUID;

typedef struct {
  UINT GdiplusVersion;
  void* DebugEventCallback;
  BOOL SuppressBackgroundThread;
  BOOL SuppressExternalCodecs;
} GdiplusStartupInput;

typedef struct {
  GUID Guid;
  ULONG NumberOfValues;
  ULONG Type;
  void* Value;
} EncoderParameter;

typedef struct {
  UINT Count;
  EncoderParameter Parameter[1];
} EncoderParameters;

/* kernel32.dll */
__declspec(dllimport) HMODULE __stdcall GetModuleHandleW(LPCWSTR lpModuleName);
__declspec(dllimport) BOOL __stdcall GetModuleHandleExW(DWORD flags, LPCWSTR lpModuleName, HMODULE* phModule);
__declspec(dllimport) BOOL __stdcall FreeLibrary(HMODULE hModule);
__declspec(dllimport) void __stdcall FreeLibraryAndExitThread(HMODULE hModule, DWORD exitCode);
__declspec(dllimport) void* __stdcall GetProcAddress(HMODULE hModule, LPCSTR lpProcName);
__declspec(dllimport) HANDLE __stdcall GetProcessHeap(void);
__declspec(dllimport) void* __stdcall HeapAlloc(HANDLE hHeap, DWORD dwFlags, SIZE_T dwBytes);
__declspec(dllimport) BOOL __stdcall HeapFree(HANDLE hHeap, DWORD dwFlags, void* lpMem);
__declspec(dllimport) void __stdcall InitializeCriticalSection(CRITICAL_SECTION* lpCS);
__declspec(dllimport) void __stdcall DeleteCriticalSection(CRITICAL_SECTION* lpCS);
__declspec(dllimport) void __stdcall EnterCriticalSection(CRITICAL_SECTION* lpCS);
__declspec(dllimport) void __stdcall LeaveCriticalSection(CRITICAL_SECTION* lpCS);
__declspec(dllimport) HANDLE __stdcall CreateThread(void* sa, SIZE_T stack, DWORD (__stdcall *fn)(void*), void* param, DWORD flags, DWORD* tid);
__declspec(dllimport) DWORD __stdcall WaitForSingleObject(HANDLE hHandle, DWORD dwMilliseconds);
__declspec(dllimport) BOOL __stdcall CloseHandle(HANDLE h);
__declspec(dllimport) HANDLE __stdcall CreateEventW(void* sa, BOOL bManualReset, BOOL bInitialState, LPCWSTR lpName);
__declspec(dllimport) BOOL __stdcall SetEvent(HANDLE hEvent);
__declspec(dllimport) ULONGLONG __stdcall GetTickCount64(void);
__declspec(dllimport) DWORD __stdcall GetCurrentProcessId(void);
__declspec(dllimport) void __stdcall Sleep(DWORD dwMilliseconds);
__declspec(dllimport) DWORD __stdcall GetTempPathW(DWORD nBufferLength, WCHAR* lpBuffer);
__declspec(dllimport) DWORD __stdcall GetEnvironmentVariableW(LPCWSTR lpName, WCHAR* lpBuffer, DWORD nSize);
__declspec(dllimport) DWORD __stdcall GetFileAttributesW(LPCWSTR lpFileName);
__declspec(dllimport) BOOL __stdcall GetFileAttributesExW(LPCWSTR lpFileName, INT fInfoLevelId, void* lpFileInformation);
__declspec(dllimport) HANDLE __stdcall FindFirstFileW(LPCWSTR lpFileName, WIN32_FIND_DATAW* lpFindFileData);
__declspec(dllimport) BOOL __stdcall FindNextFileW(HANDLE hFindFile, WIN32_FIND_DATAW* lpFindFileData);
__declspec(dllimport) BOOL __stdcall FindClose(HANDLE hFindFile);
__declspec(dllimport) HANDLE __stdcall CreateFileW(LPCWSTR lpFileName, DWORD dwDesiredAccess, DWORD dwShareMode, void* lpSA, DWORD dwCreationDisposition, DWORD dwFlagsAndAttributes, HANDLE hTemplateFile);
__declspec(dllimport) BOOL __stdcall ReadFile(HANDLE hFile, void* lpBuffer, DWORD nNumberOfBytesToRead, DWORD* lpNumberOfBytesRead, void* lpOverlapped);
__declspec(dllimport) BOOL __stdcall WriteFile(HANDLE hFile, const void* lpBuffer, DWORD nNumberOfBytesToWrite, DWORD* lpNumberOfBytesWritten, void* lpOverlapped);
__declspec(dllimport) BOOL __stdcall CopyFileW(LPCWSTR lpExistingFileName, LPCWSTR lpNewFileName, BOOL bFailIfExists);
__declspec(dllimport) BOOL __stdcall SetFileAttributesW(LPCWSTR lpFileName, DWORD dwFileAttributes);

/* user32.dll */
__declspec(dllimport) BOOL __stdcall SystemParametersInfoW(UINT uiAction, UINT uiParam, void* pvParam, UINT fWinIni);
__declspec(dllimport) BOOL __stdcall EnumDisplaySettingsW(LPCWSTR lpszDeviceName, DWORD iModeNum, void* lpDevMode);
__declspec(dllimport) INT __stdcall GetSystemMetrics(INT nIndex);

/* advapi32.dll */
__declspec(dllimport) INT __stdcall RegGetValueW(HANDLE hkey, LPCWSTR lpSubKey, LPCWSTR lpValue, DWORD dwFlags, DWORD* pdwType, void* pvData, DWORD* pcbData);

/* gdiplus.dll */
__declspec(dllimport) INT __stdcall GdiplusStartup(ULONG_PTR* token, const GdiplusStartupInput* input, void* output);
__declspec(dllimport) void __stdcall GdiplusShutdown(ULONG_PTR token);
__declspec(dllimport) INT __stdcall GdipLoadImageFromFile(LPCWSTR filename, void** image);
__declspec(dllimport) INT __stdcall GdipGetImageWidth(void* image, UINT* width);
__declspec(dllimport) INT __stdcall GdipGetImageHeight(void* image, UINT* height);
__declspec(dllimport) INT __stdcall GdipBitmapGetPixel(void* bitmap, INT x, INT y, DWORD* color);
__declspec(dllimport) INT __stdcall GdipCreateBitmapFromScan0(INT width, INT height, INT stride, INT format, BYTE* scan0, void** bitmap);
__declspec(dllimport) INT __stdcall GdipGetImageGraphicsContext(void* image, void** graphics);
__declspec(dllimport) INT __stdcall GdipSetInterpolationMode(void* graphics, INT mode);
__declspec(dllimport) INT __stdcall GdipSetSmoothingMode(void* graphics, INT mode);
__declspec(dllimport) INT __stdcall GdipSetPixelOffsetMode(void* graphics, INT mode);
__declspec(dllimport) INT __stdcall GdipCreateImageAttributes(void** imageattr);
__declspec(dllimport) INT __stdcall GdipSetImageAttributesWrapMode(void* imageattr, INT wrap, DWORD argb, BOOL clamp);
__declspec(dllimport) INT __stdcall GdipDisposeImageAttributes(void* imageattr);
__declspec(dllimport) INT __stdcall GdipDrawImageRectRectI(void* graphics, void* image, INT dstx, INT dsty, INT dstw, INT dsth, INT srcx, INT srcy, INT srcw, INT srch, INT srcUnit, void* imageAttributes, void* callback, void* callbackData);
__declspec(dllimport) INT __stdcall GdipCreateSolidFill(DWORD color, void** brush);
__declspec(dllimport) INT __stdcall GdipFillRectangleI(void* graphics, void* brush, INT x, INT y, INT width, INT height);
__declspec(dllimport) INT __stdcall GdipCreatePen1(DWORD color, float width, INT unit, void** pen);
__declspec(dllimport) INT __stdcall GdipDrawRectangleI(void* graphics, void* pen, INT x, INT y, INT width, INT height);
__declspec(dllimport) INT __stdcall GdipDeleteBrush(void* brush);
__declspec(dllimport) INT __stdcall GdipDeletePen(void* pen);
__declspec(dllimport) INT __stdcall GdipDeleteGraphics(void* graphics);
__declspec(dllimport) INT __stdcall GdipDisposeImage(void* image);
__declspec(dllimport) INT __stdcall GdipSaveImageToFile(void* image, LPCWSTR filename, const GUID* clsidEncoder, const EncoderParameters* encoderParams);

typedef LPCWSTR (__stdcall *RmReadStringFn)(void* rm, LPCWSTR option, LPCWSTR defValue, BOOL replaceMeasures);
typedef void* (__stdcall *RmGetFn)(void* rm, int type);
typedef void (__stdcall *RmExecuteFn)(void* skin, LPCWSTR command);
#define RMG_SKIN 1

#define PATH_CAP 320
#define MODE_OFF 0
#define MODE_AMBIENT 1
#define MODE_FILL 2
#define MODE_CENTER 3

#define JOB_NONE 0
#define JOB_APPLY 1
#define JOB_MOVIE 2

#define WALL_NONE 0
#define WALL_MUSIC 1
#define WALL_MOVIE 2

#define RECENT_MOVIES_CAP 32

/* Limits for covers. A file of a few KB can claim to be 60000 pixels wide, and drawing it would take gigabytes of memory. */
#define COVER_MIN_BYTES 65u
#define COVER_MAX_BYTES (20u * 1024u * 1024u)
#define COVER_MIN_SIDE 16u
#define COVER_MAX_SIDE 8192u
#define COVER_MAX_PIXELS (32ULL * 1024ULL * 1024ULL)

static const GUID CLSID_JPEG = {
  0x557cf401u, 0x1a04u, 0x11d3u,
  { 0x9au, 0x73u, 0x00u, 0x00u, 0xf8u, 0x1eu, 0xf3u, 0x2eu }
};

static const GUID GUID_EncoderQuality = {
  0x1d5be4b5u, 0xfa4au, 0x452du,
  { 0x9cu, 0xddu, 0x5du, 0xb3u, 0x51u, 0x05u, 0xe7u, 0xebu }
};

int _fltused = 0;

static CRITICAL_SECTION g_cs;
static int g_csInit = 0;
static RmReadStringFn pRmReadString = 0;
static RmGetFn pRmGet = 0;
static RmExecuteFn pRmExecute = 0;
static ULONGLONG g_lastVolCloseMs = 0;

/* The thread that draws. When the skin is closed while it is busy, nobody waits for it for long: it keeps the DLL loaded,
   puts the wallpaper back itself and ends. Whoever needs this struct last frees it. */
typedef struct {
  volatile long stop;
  int finished;    /* under g_cs: the thread no longer touches anything that is shared */
  int alone;       /* under g_cs: nobody waits for the thread any more */
  HANDLE previous; /* a thread that was left alone; this one starts its work when that one has ended */
  HMODULE self;
} Worker;

static Worker* g_worker = 0;
static HANDLE g_thread = (HANDLE)0;   /* of g_worker */
static HANDLE g_previous = (HANDLE)0; /* of a thread that was left alone */
static HANDLE g_evWork = (HANDLE)0;
static int g_refCount = 0;

/* Used by the worker thread only, or after it has finished */
static WCHAR g_origWall[PATH_CAP];   /* the user's own wallpaper, put back when playback stops */
static WCHAR g_folderWall[PATH_CAP]; /* last MovieFolder picture set by this plugin */
static WCHAR g_tempDir[260];
static int g_toggleSlot = 0;

static volatile int g_wallState = WALL_NONE;
static volatile int g_jobInFlight = 0;
static volatile int g_jobFailed = 0;
static volatile ULONGLONG g_lastMovieChangeAt = 0;
static int g_jobType = JOB_NONE;
static int g_jobMode = MODE_AMBIENT;
static WCHAR g_jobCover[PATH_CAP];
static WCHAR g_movieFolder[PATH_CAP];
static WCHAR g_lastMoviePath[PATH_CAP];
static ULONGLONG g_rngState = 0;
static DWORD g_recentMovieHashes[RECENT_MOVIES_CAP];
static int g_recentMoviePos = 0;

/* --- CRT-free helpers --- */
static void zero_mem(void* dst, SIZE_T n) {
  BYTE* p = (BYTE*)dst;
  while (n--) *p++ = 0;
}

static int wcs_len(const WCHAR* s) {
  int n = 0;
  while (s && s[n]) n++;
  return n;
}

static void wcs_copy(WCHAR* dst, int cap, const WCHAR* src) {
  int i = 0;
  if (src) {
    while (src[i] && i < cap - 1) { dst[i] = src[i]; i++; }
  }
  dst[i] = 0;
}

static void wcs_append(WCHAR* dst, int cap, const WCHAR* src) {
  int i = 0;
  while (dst[i] && i < cap - 1) i++;
  int j = 0;
  if (src) {
    while (src[j] && i < cap - 1) dst[i++] = src[j++];
  }
  dst[i] = 0;
}

static int wcs_eq(const WCHAR* a, const WCHAR* b) {
  if (!a) a = L"";
  if (!b) b = L"";
  while (*a && *b) {
    if (*a != *b) return 0;
    a++; b++;
  }
  return *a == *b;
}

static int wcs_ieq(const WCHAR* a, const WCHAR* b) {
  if (!a) a = L"";
  if (!b) b = L"";
  while (*a && *b) {
    WCHAR ca = *a, cb = *b;
    if (ca >= L'A' && ca <= L'Z') ca += 32;
    if (cb >= L'A' && cb <= L'Z') cb += 32;
    if (ca != cb) return 0;
    a++; b++;
  }
  return *a == *b;
}

static int wcs_contains_i(const WCHAR* hay, const WCHAR* needle) {
  int nlen = wcs_len(needle);
  if (!hay || nlen == 0) return 0;
  for (int i = 0; hay[i]; i++) {
    int j = 0;
    while (j < nlen && hay[i + j]) {
      WCHAR ca = hay[i + j], cb = needle[j];
      if (ca >= L'A' && ca <= L'Z') ca += 32;
      if (cb >= L'A' && cb <= L'Z') cb += 32;
      if (ca != cb) break;
      j++;
    }
    if (j == nlen) return 1;
  }
  return 0;
}

static int parse_int_w(const WCHAR* s, int defVal) {
  if (!s) return defVal;
  while (*s == L' ' || *s == L'\t') s++;
  int neg = 0;
  if (*s == L'-') { neg = 1; s++; }
  if (*s < L'0' || *s > L'9') return defVal;
  int v = 0;
  while (*s >= L'0' && *s <= L'9') {
    v = v * 10 + (*s - L'0');
    s++;
  }
  return neg ? -v : v;
}

static int file_exists(LPCWSTR p) {
  if (!p || !p[0]) return 0;
  DWORD a = GetFileAttributesW(p);
  return (a != INVALID_FILE_ATTRIBUTES) && ((a & 0x10u) == 0);
}

static ULONGLONG rng_next(void) {
  if (g_rngState == 0) {
    ULONGLONG t = GetTickCount64();
    ULONGLONG pid = (ULONGLONG)GetCurrentProcessId();
    g_rngState = (t ^ (pid << 17) ^ 0x9E3779B97F4A7C15ULL);
    if (g_rngState == 0) g_rngState = 0xD1B54A32D192ED03ULL;
  }
  ULONGLONG x = g_rngState;
  x ^= x << 13;
  x ^= x >> 7;
  x ^= x << 17;
  g_rngState = x;
  return x;
}

static DWORD hash_wcs_i(const WCHAR* s) {
  DWORD h = 2166136261u;
  if (!s) return h;
  while (*s) {
    WCHAR c = *s++;
    if (c >= L'A' && c <= L'Z') c += 32;
    h ^= (DWORD)(c & 0xFFu);
    h *= 16777619u;
    h ^= (DWORD)((c >> 8) & 0xFFu);
    h *= 16777619u;
  }
  return h ? h : 1u;
}

static int is_recent_movie_hash(DWORD h) {
  for (int i = 0; i < RECENT_MOVIES_CAP; i++) {
    if (g_recentMovieHashes[i] == h) return 1;
  }
  return 0;
}

static void record_recent_movie_hash(DWORD h) {
  g_recentMovieHashes[g_recentMoviePos % RECENT_MOVIES_CAP] = h;
  g_recentMoviePos++;
}

static int has_image_ext(const WCHAR* name) {
  if (!name || name[0] == 0 || name[0] == L'.') return 0;
  int len = wcs_len(name);
  int dot = -1;
  for (int i = len - 1; i >= 0; i--) {
    if (name[i] == L'.') { dot = i; break; }
  }
  if (dot < 0) return 0;
  const WCHAR* ext = name + dot;
  return wcs_ieq(ext, L".jpg") || wcs_ieq(ext, L".jpeg") || wcs_ieq(ext, L".png") || wcs_ieq(ext, L".bmp");
}

static int pick_random_movie_wallpaper(LPCWSTR folder, WCHAR* outPath, int cap) {
  outPath[0] = 0;
  if (!folder || !folder[0]) return 0;
  WCHAR pattern[PATH_CAP];
  wcs_copy(pattern, PATH_CAP, folder);
  int flen = wcs_len(pattern);
  while (flen > 0 && (pattern[flen - 1] == L'\\' || pattern[flen - 1] == L'/')) {
    pattern[--flen] = 0;
  }
  if (flen <= 0 || flen >= PATH_CAP - 4) return 0;
  wcs_append(pattern, PATH_CAP, L"\\*");

  WIN32_FIND_DATAW fd;
  zero_mem(&fd, sizeof(fd));
  HANDLE hFind = FindFirstFileW(pattern, &fd);
  if (hFind == INVALID_HANDLE_VALUE) return 0;

  WCHAR bestFresh[260];
  WCHAR bestAny[260];
  bestFresh[0] = 0;
  bestAny[0] = 0;
  DWORD freshHash = 0;
  DWORD anyHash = 0;
  ULONGLONG freshCount = 0;
  ULONGLONG anyCount = 0;

  do {
    if ((fd.dwFileAttributes & 0x10u) == 0 && has_image_ext(fd.cFileName)) {
      DWORD h = hash_wcs_i(fd.cFileName);
      anyCount++;
      if ((rng_next() % anyCount) == 0) {
        wcs_copy(bestAny, 260, fd.cFileName);
        anyHash = h;
      }
      if (!is_recent_movie_hash(h)) {
        freshCount++;
        if ((rng_next() % freshCount) == 0) {
          wcs_copy(bestFresh, 260, fd.cFileName);
          freshHash = h;
        }
      }
    }
  } while (FindNextFileW(hFind, &fd));
  FindClose(hFind);

  const WCHAR* chosen = (freshCount > 0) ? bestFresh : bestAny;
  DWORD chosenHash = (freshCount > 0) ? freshHash : anyHash;
  if (!chosen[0]) return 0;

  record_recent_movie_hash(chosenHash);
  wcs_copy(outPath, cap, folder);
  int olen = wcs_len(outPath);
  while (olen > 0 && (outPath[olen - 1] == L'\\' || outPath[olen - 1] == L'/')) {
    outPath[--olen] = 0;
  }
  wcs_append(outPath, cap, L"\\");
  wcs_append(outPath, cap, chosen);
  return file_exists(outPath);
}

static int is_cover_size(const WIN32_FILE_ATTRIBUTE_DATA* fad) {
  return (fad->dwFileAttributes & 0x10u) == 0 && fad->nFileSizeHigh == 0 &&
         fad->nFileSizeLow >= COVER_MIN_BYTES && fad->nFileSizeLow <= COVER_MAX_BYTES;
}

/* Covers are JPEG or PNG files. Nothing else gets to GDI+, which also opens metafiles, for example. */
static int is_cover_file(LPCWSTR path) {
  WIN32_FILE_ATTRIBUTE_DATA fad;
  if (!GetFileAttributesExW(path, 0, &fad) || !is_cover_size(&fad)) return 0;
  HANDLE h = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ, (void*)0, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, (HANDLE)0);
  if (h == INVALID_HANDLE_VALUE) return 0;
  BYTE b[4];
  DWORD rd = 0;
  BOOL ok = ReadFile(h, b, sizeof(b), &rd, (void*)0);
  CloseHandle(h);
  if (!ok || rd != sizeof(b)) return 0;
  return (b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF) || (b[0] == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G');
}

static void init_temp_dir(void) {
  if (g_tempDir[0]) return;
  DWORD n = GetTempPathW(240, g_tempDir);
  if (n > 0 && n < 240 && g_tempDir[n - 1] != L'\\') {
    g_tempDir[n++] = L'\\';
    g_tempDir[n] = 0;
  }
}

static void save_text_utf16(LPCWSTR path, LPCWSTR text) {
  HANDLE h = CreateFileW(path, GENERIC_WRITE, 0, (void*)0, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, (HANDLE)0);
  if (h == INVALID_HANDLE_VALUE) return;
  BYTE bom[2] = { 0xFF, 0xFE };
  DWORD wr = 0;
  WriteFile(h, bom, 2, &wr, (void*)0);
  DWORD bytes = (DWORD)(wcs_len(text) * 2);
  if (bytes > 0) WriteFile(h, text, bytes, &wr, (void*)0);
  CloseHandle(h);
}

static int read_text_utf16(LPCWSTR path, WCHAR* out, int cap) {
  out[0] = 0;
  HANDLE h = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ, (void*)0, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, (HANDLE)0);
  if (h == INVALID_HANDLE_VALUE) return 0;
  BYTE buf[640];
  DWORD rd = 0;
  BOOL ok = ReadFile(h, buf, sizeof(buf) - 2, &rd, (void*)0);
  CloseHandle(h);
  if (!ok || rd < 4) return 0;
  DWORD start = (buf[0] == 0xFF && buf[1] == 0xFE) ? 2 : 0;
  int chars = (int)((rd - start) / 2);
  if (chars >= cap) chars = cap - 1;
  const WCHAR* ws = (const WCHAR*)(buf + start);
  int j = 0;
  for (int i = 0; i < chars; i++) {
    if (ws[i] == L'\r' || ws[i] == L'\n' || ws[i] == 0) break;
    out[j++] = ws[i];
  }
  out[j] = 0;
  return j > 0;
}

/* Files in %APPDATA% that survive a restart of Rainmeter */
#define SAVED_ORIGINAL L"\\Rainmeter\\YTMOriginalWallpaper.txt"
#define SAVED_FOLDER_PICTURE L"\\Rainmeter\\YTMFolderWallpaper.txt"
#define BACKUP_PICTURE L"\\Rainmeter\\YTMOriginalWallpaper.png"
/* Saved instead of a path when the background is a solid color */
#define NO_PICTURE L"(none)"

static void appdata_path(WCHAR* out, LPCWSTR suffix) {
  DWORD n = GetEnvironmentVariableW(L"APPDATA", out, 210);
  if (n > 0 && n < 210) wcs_append(out, PATH_CAP, suffix);
  else out[0] = 0;
}

static void load_saved(LPCWSTR file, WCHAR* out) {
  WCHAR p[PATH_CAP];
  appdata_path(p, file);
  if (!out[0] && p[0]) read_text_utf16(p, out, PATH_CAP);
}

static void set_saved(LPCWSTR file, WCHAR* value, LPCWSTR newValue) {
  if (wcs_eq(value, newValue)) return;
  wcs_copy(value, PATH_CAP, newValue);
  WCHAR p[PATH_CAP];
  appdata_path(p, file);
  if (p[0]) save_text_utf16(p, value);
}

static int is_solid_color_background(void) {
  DWORD type = 0, size = sizeof(type);
  return RegGetValueW(HKEY_CURRENT_USER, L"Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Wallpapers",
                      L"BackgroundType", RRF_RT_REG_DWORD, (DWORD*)0, &type, &size) == 0 && type == 1;
}

/* Gives an empty path when there is no picture on the desktop */
static int query_wallpaper(WCHAR* out) {
  out[0] = 0;
  if (!SystemParametersInfoW(SPI_GETDESKWALLPAPER, PATH_CAP, out, 0)) return 0;
  if (!out[0] && !is_solid_color_background()) {
    /* Remote sessions can hide the wallpaper. It is still set, so its path is in the registry. */
    DWORD size = PATH_CAP * sizeof(WCHAR);
    if (RegGetValueW(HKEY_CURRENT_USER, L"Control Panel\\Desktop", L"Wallpaper", RRF_RT_REG_SZ, (DWORD*)0, out, &size) != 0) out[0] = 0;
  }
  return 1;
}

/* True for pictures that this plugin puts on the desktop: covers and the pictures directly in MovieFolder */
static int is_own_picture(LPCWSTR path, LPCWSTR movieFolder) {
  if (wcs_contains_i(path, L"YTMAlbumWallpaper")) return 1;
  if (g_folderWall[0] && wcs_ieq(path, g_folderWall)) return 1;
  WCHAR dir[PATH_CAP];
  wcs_copy(dir, PATH_CAP, path);
  int n = wcs_len(dir);
  while (n > 0 && dir[n - 1] != L'\\') n--;
  while (n > 0 && dir[n - 1] == L'\\') n--;
  dir[n] = 0;
  WCHAR folder[PATH_CAP];
  wcs_copy(folder, PATH_CAP, movieFolder);
  n = wcs_len(folder);
  while (n > 0 && folder[n - 1] == L'\\') folder[--n] = 0;
  return folder[0] && wcs_ieq(dir, folder);
}

/* True for files that Windows or a Store app overwrites and deletes on its own: the current slideshow
   picture (TranscodedWallpaper is replaced as soon as a cover is set), cached copies, Spotlight images */
static int is_volatile_picture(LPCWSTR path) {
  return wcs_contains_i(path, L"\\Microsoft\\Windows\\Themes\\Transcoded") ||
         wcs_contains_i(path, L"\\Microsoft\\Windows\\Themes\\CachedFiles\\") ||
         wcs_contains_i(path, L"\\AppData\\Local\\Packages\\");
}

/* Must run right before this plugin replaces the wallpaper. The user can change it in Windows at any time,
   even while a cover is shown, so the current one is read every time. */
static void remember_user_wallpaper(LPCWSTR movieFolder) {
  WCHAR cur[PATH_CAP];
  if (!query_wallpaper(cur)) return;
  if (!cur[0]) {
    set_saved(SAVED_ORIGINAL, g_origWall, NO_PICTURE);
    return;
  }
  if (is_own_picture(cur, movieFolder)) return;
  int exists = file_exists(cur);
  if (!exists || is_volatile_picture(cur)) {
    /* Keep a copy. When the file itself is gone, Windows still has the picture in TranscodedWallpaper. */
    WCHAR backup[PATH_CAP];
    appdata_path(backup, BACKUP_PICTURE);
    if (!exists) appdata_path(cur, L"\\Microsoft\\Windows\\Themes\\TranscodedWallpaper");
    if (!backup[0] || !file_exists(cur)) return;
    SetFileAttributesW(backup, FILE_ATTRIBUTE_NORMAL); /* CopyFileW does not overwrite read-only files */
    int copied = 0;
    for (int i = 0; i < 5 && !copied; i++) {
      if (i) Sleep(120); /* Windows may be writing the picture right now */
      copied = CopyFileW(cur, backup, 0);
    }
    if (!copied) return;
    wcs_copy(cur, PATH_CAP, backup);
  }
  set_saved(SAVED_ORIGINAL, g_origWall, cur);
}

static void get_physical_screen_size(int* outW, int* outH) {
  /* DEVMODEW is 220 bytes; dmSize at offset 68 (WORD), dmPelsWidth at 172 (DWORD), dmPelsHeight at 176 (DWORD) */
  BYTE dm[240];
  zero_mem(dm, sizeof(dm));
  *(WORD*)(dm + 68) = 220;
  if (EnumDisplaySettingsW((LPCWSTR)0, ENUM_CURRENT_SETTINGS, dm)) {
    DWORD w = *(DWORD*)(dm + 172);
    DWORD h = *(DWORD*)(dm + 176);
    if (w >= 640 && w <= 7680 && h >= 480 && h <= 4320) {
      *outW = (int)w;
      *outH = (int)h;
      return;
    }
  }
  int smW = GetSystemMetrics(SM_CXSCREEN);
  int smH = GetSystemMetrics(SM_CYSCREEN);
  *outW = (smW >= 640) ? smW : 1920;
  *outH = (smH >= 480) ? smH : 1080;
}

static void compute_aspect_fill_crop(int srcW, int srcH, int dstW, int dstH, int* sx, int* sy, int* sw, int* sh) {
  long long lhs = (long long)srcW * (long long)dstH;
  long long rhs = (long long)dstW * (long long)srcH;
  if (lhs > rhs) {
    int cw = (int)(((long long)srcH * (long long)dstW) / dstH);
    if (cw < 1) cw = 1;
    *sx = (srcW - cw) / 2;
    *sy = 0;
    *sw = cw;
    *sh = srcH;
  } else {
    int ch = (int)(((long long)srcW * (long long)dstH) / dstW);
    if (ch < 1) ch = 1;
    *sx = 0;
    *sy = (srcH - ch) / 2;
    *sw = srcW;
    *sh = ch;
  }
}

static int is_row_black(void* bmp, int w, int y) {
  for (int i = 1; i <= 7; i++) {
    int x = (w * i) / 8;
    DWORD argb = 0xFFFFFFFFu;
    if (GdipBitmapGetPixel(bmp, x, y, &argb) != 0) return 0;
    int r = (int)((argb >> 16) & 0xFFu);
    int g = (int)((argb >> 8) & 0xFFu);
    int b = (int)(argb & 0xFFu);
    if (r > 20 || g > 20 || b > 20) return 0;
  }
  return 1;
}

static void detect_clean_crop(void* srcImg, int srcW, int srcH, int* cx, int* cy, int* cw, int* ch) {
  *cx = 0; *cy = 0; *cw = srcW; *ch = srcH;
  /* Trim pure-black 4:3 letterbox bars (e.g. YouTube hqdefault 480x360 -> 480x270 16:9) */
  int ratio = (srcW * 100) / srcH;
  if (ratio >= 125 && ratio <= 142 && srcH >= 120) {
    int bar = srcH / 8; /* 12.5% top and bottom */
    if (is_row_black(srcImg, srcW, 2) &&
        is_row_black(srcImg, srcW, bar - 4) &&
        is_row_black(srcImg, srcW, srcH - 3) &&
        is_row_black(srcImg, srcW, srcH - bar + 3)) {
      *cy = bar;
      *ch = srcH - bar * 2;
    }
  }
}

static int render_wallpaper_gdi(LPCWSTR srcPath, LPCWSTR dstPath, int mode) {
  void* srcImg = 0;
  if (GdipLoadImageFromFile(srcPath, &srcImg) != 0 || !srcImg) return 0;

  /* So far GDI+ has only read the header */
  UINT uW = 0, uH = 0;
  GdipGetImageWidth(srcImg, &uW);
  GdipGetImageHeight(srcImg, &uH);
  if (uW < COVER_MIN_SIDE || uH < COVER_MIN_SIDE || uW > COVER_MAX_SIDE || uH > COVER_MAX_SIDE || (ULONGLONG)uW * uH > COVER_MAX_PIXELS) {
    GdipDisposeImage(srcImg);
    return 0;
  }
  int srcW = (int)uW, srcH = (int)uH;

  int W = 1920, H = 1200;
  get_physical_screen_size(&W, &H);

  void* outBmp = 0;
  if (GdipCreateBitmapFromScan0(W, H, 0, PixelFormat32bppARGB, (BYTE*)0, &outBmp) != 0 || !outBmp) {
    GdipDisposeImage(srcImg);
    return 0;
  }

  void* g = 0;
  if (GdipGetImageGraphicsContext(outBmp, &g) != 0 || !g) {
    GdipDisposeImage(outBmp);
    GdipDisposeImage(srcImg);
    return 0;
  }

  GdipSetInterpolationMode(g, InterpolationModeHighQualityBicubic);
  GdipSetSmoothingMode(g, SmoothingModeHighQuality);
  GdipSetPixelOffsetMode(g, PixelOffsetModeHighQuality);

  void* attr = 0;
  GdipCreateImageAttributes(&attr);
  if (attr) GdipSetImageAttributesWrapMode(attr, WrapModeTileFlipXY, 0xFF000000u, 0);

  /* Preserve full image aspect ratio (never crop 16:9 YouTube thumbnails to square!); trim 4:3 black bars if present */
  int cropX, cropY, cropW, cropH;
  detect_clean_crop(srcImg, srcW, srcH, &cropX, &cropY, &cropW, &cropH);

  if (mode == MODE_FILL) {
    int fx, fy, fw, fh;
    compute_aspect_fill_crop(cropW, cropH, W, H, &fx, &fy, &fw, &fh);
    GdipDrawImageRectRectI(g, srcImg, 0, 0, W, H, cropX + fx, cropY + fy, fw, fh, UnitPixel, attr, 0, 0);
    void* scrim = 0;
    if (GdipCreateSolidFill(0x28000000u, &scrim) == 0 && scrim) {
      GdipFillRectangleI(g, scrim, 0, 0, W, H);
      GdipDeleteBrush(scrim);
    }
  } else {
    if (mode == MODE_CENTER) {
      /* Clean dark studio background (zero stretching) */
      void* bgBrush = 0;
      if (GdipCreateSolidFill(0xFF121216u, &bgBrush) == 0 && bgBrush) {
        GdipFillRectangleI(g, bgBrush, 0, 0, W, H);
        GdipDeleteBrush(bgBrush);
      }
    } else {
      /* MODE_AMBIENT: creamy blurred ambient background + dark scrim */
      int bw = 36;
      int bh = (bw * H) / W;
      if (bh < 16) bh = 16;

      void* blurBmp = 0;
      if (GdipCreateBitmapFromScan0(bw, bh, 0, PixelFormat32bppARGB, (BYTE*)0, &blurBmp) == 0 && blurBmp) {
        void* bg = 0;
        if (GdipGetImageGraphicsContext(blurBmp, &bg) == 0 && bg) {
          GdipSetInterpolationMode(bg, InterpolationModeHighQualityBicubic);
          GdipSetPixelOffsetMode(bg, PixelOffsetModeHighQuality);
          int fx, fy, fw, fh;
          compute_aspect_fill_crop(cropW, cropH, W, H, &fx, &fy, &fw, &fh);
          GdipDrawImageRectRectI(bg, srcImg, 0, 0, bw, bh, cropX + fx, cropY + fy, fw, fh, UnitPixel, attr, 0, 0);
          GdipDeleteGraphics(bg);
        }
        GdipDrawImageRectRectI(g, blurBmp, 0, 0, W, H, 0, 0, bw, bh, UnitPixel, attr, 0, 0);
        GdipDisposeImage(blurBmp);
      } else {
        int fx, fy, fw, fh;
        compute_aspect_fill_crop(cropW, cropH, W, H, &fx, &fy, &fw, &fh);
        GdipDrawImageRectRectI(g, srcImg, 0, 0, W, H, cropX + fx, cropY + fy, fw, fh, UnitPixel, attr, 0, 0);
      }

      /* Dark ambient scrim so desktop icons stay crisp and readable */
      void* scrim = 0;
      if (GdipCreateSolidFill(0x6C000000u, &scrim) == 0 && scrim) {
        GdipFillRectangleI(g, scrim, 0, 0, W, H);
        GdipDeleteBrush(scrim);
      }
    }

    /* Fit artwork preserving exact aspect ratio:
       - Widescreen (e.g. 16:9 YouTube thumbnail): generous desktop fit (up to 68% width x 64% height -> ~1280x720 on 1920x1200)
       - Square/album art (1:1 YouTube Music): balanced centered square (up to 56% height -> ~672x672 on 1920x1200) */
    int isWide = (cropW * 100 > cropH * 118);
    int maxW = isWide ? (W * 68) / 100 : (H * 56) / 100;
    int maxH = isWide ? (H * 64) / 100 : (H * 56) / 100;
    if (maxW < 240) maxW = 240;
    if (maxH < 200) maxH = 200;

    int artW, artH;
    if ((long long)cropW * (long long)maxH >= (long long)maxW * (long long)cropH) {
      artW = maxW;
      artH = (int)(((long long)maxW * (long long)cropH) / cropW);
    } else {
      artH = maxH;
      artW = (int)(((long long)maxH * (long long)cropW) / cropH);
    }
    if (artW < 120) artW = 120;
    if (artH < 120) artH = 120;

    int artX = (W - artW) / 2;
    int artY = (H - 56 - artH) / 2;
    if (artY < 24) artY = 24;

    /* Smooth multi-step Gaussian-like drop shadow */
    for (int k = 24; k >= 1; k--) {
      int pad = k * 2;
      int offY = (k * 3) / 4 + 8;
      DWORD alpha = (k > 14) ? 3u : (k > 6 ? 5u : 8u);
      void* sh = 0;
      if (GdipCreateSolidFill((alpha << 24), &sh) == 0 && sh) {
        GdipFillRectangleI(g, sh, artX - pad, artY - pad + offY, artW + pad * 2, artH + pad * 2);
        GdipDeleteBrush(sh);
      }
    }

    /* Sharp uncropped artwork */
    GdipDrawImageRectRectI(g, srcImg, artX, artY, artW, artH, cropX, cropY, cropW, cropH, UnitPixel, attr, 0, 0);

    /* Subtle 1px edge highlight */
    void* pen = 0;
    if (GdipCreatePen1(0x38FFFFFFu, 1.0f, UnitPixel, &pen) == 0 && pen) {
      GdipDrawRectangleI(g, pen, artX, artY, artW - 1, artH - 1);
      GdipDeletePen(pen);
    }
  }

  ULONG quality = 92;
  EncoderParameters ep;
  ep.Count = 1;
  ep.Parameter[0].Guid = GUID_EncoderQuality;
  ep.Parameter[0].NumberOfValues = 1;
  ep.Parameter[0].Type = EncoderParameterValueTypeLong;
  ep.Parameter[0].Value = &quality;

  int ok = (GdipSaveImageToFile(outBmp, dstPath, &CLSID_JPEG, &ep) == 0) ? 1 : 0;

  if (attr) GdipDisposeImageAttributes(attr);
  GdipDeleteGraphics(g);
  GdipDisposeImage(outBmp);
  GdipDisposeImage(srcImg);
  return ok;
}

static void write_diag(const WCHAR* tag, int state, int mode, int wallActive, LPCWSTR title, LPCWSTR cover, int extra) {
  init_temp_dir();
  if (!g_tempDir[0]) return;
  WCHAR p[PATH_CAP];
  wcs_copy(p, PATH_CAP, g_tempDir);
  wcs_append(p, PATH_CAP, L"YTMWall_status.txt");
  WCHAR line[640];
  line[0] = 0;
  wcs_copy(line, 640, tag);
  wcs_append(line, 640, L" state=");
  WCHAR num[16];
  int v = state, k = 0;
  if (v == 0) { num[k++] = L'0'; } else {
    if (v < 0) { num[k++] = L'-'; v = -v; }
    WCHAR rev[16]; int r = 0;
    while (v > 0 && r < 14) { rev[r++] = (WCHAR)(L'0' + (v % 10)); v /= 10; }
    while (r > 0) num[k++] = rev[--r];
  }
  num[k] = 0;
  wcs_append(line, 640, num);
  wcs_append(line, 640, L" mode=");
  num[0] = (WCHAR)(L'0' + (mode & 7)); num[1] = 0;
  wcs_append(line, 640, num);
  wcs_append(line, 640, L" active=");
  num[0] = wallActive ? L'1' : L'0'; num[1] = 0;
  wcs_append(line, 640, num);
  wcs_append(line, 640, L" ex=");
  num[0] = (WCHAR)(L'0' + (extra % 10)); num[1] = 0;
  wcs_append(line, 640, num);
  wcs_append(line, 640, L" title=[");
  wcs_append(line, 640, title ? title : L"");
  wcs_append(line, 640, L"] cover=[");
  wcs_append(line, 640, cover ? cover : L"");
  wcs_append(line, 640, L"]\r\n");
  save_text_utf16(p, line);
}

static void normalize_cover_path(WCHAR* dst, int cap, LPCWSTR raw) {
  if (!raw) { dst[0] = 0; return; }
  while (*raw == L' ' || *raw == L'\t' || *raw == L'"') raw++;
  /* Strip optional file:// or file:/// prefix */
  if ((raw[0] == L'f' || raw[0] == L'F') && (raw[1] == L'i' || raw[1] == L'I') &&
      (raw[2] == L'l' || raw[2] == L'L') && (raw[3] == L'e' || raw[3] == L'E') &&
      raw[4] == L':' && raw[5] == L'/' && raw[6] == L'/') {
    raw += 7;
    if (*raw == L'/' && raw[1] && raw[2] == L':') raw++;
  }
  int i = 0;
  while (raw[i] && raw[i] != L'"' && i < cap - 1) {
    dst[i] = (raw[i] == L'/') ? L'\\' : raw[i];
    i++;
  }
  while (i > 0 && (dst[i - 1] == L' ' || dst[i - 1] == L'\t')) i--;
  dst[i] = 0;
}

/* The length of dir, which ends with a backslash, when path is a file somewhere in it */
static int inside(LPCWSTR path, LPCWSTR dir) {
  int n = 0;
  while (dir[n]) {
    WCHAR a = path[n], b = dir[n];
    if (a >= L'A' && a <= L'Z') a += 32;
    if (b >= L'A' && b <= L'Z') b += 32;
    if (a != b) return 0;
    n++;
  }
  return path[n] ? n : 0;
}

/* WebNowPlaying writes every cover to %TEMP%. Other paths are not even looked at: one that leads to another computer would
   send it the user's Windows sign-in data. */
static int is_cover_path(LPCWSTR path) {
  static WCHAR envTemp[PATH_CAP]; /* GetTempPathW prefers %TMP%, WebNowPlaying takes %TEMP% */
  if (!envTemp[0]) {
    WCHAR raw[PATH_CAP];
    DWORD n = GetEnvironmentVariableW(L"TEMP", raw, PATH_CAP - 1);
    if (n > 0 && n < PATH_CAP - 1) {
      normalize_cover_path(envTemp, PATH_CAP - 1, raw);
      int len = wcs_len(envTemp);
      if (len > 0 && envTemp[len - 1] != L'\\') wcs_append(envTemp, PATH_CAP, L"\\");
    }
  }
  init_temp_dir();
  int n = inside(path, envTemp);
  if (!n) n = inside(path, g_tempDir);
  if (!n) return 0;
  for (int i = n; path[i]; i++) {
    if (path[i] == L':' || (path[i - 1] == L'\\' && path[i] == L'.' && path[i + 1] == L'.')) return 0;
  }
  return 1;
}

#ifdef WALL_TEST_NO_SPI
static WCHAR g_testLastApplied[PATH_CAP];
static int g_testApplyCount = 0;
static int apply_wallpaper_sync(LPCWSTR path) {
  if (!wcs_eq(path, NO_PICTURE) && !file_exists(path)) return 0;
  wcs_copy(g_testLastApplied, PATH_CAP, path);
  g_testApplyCount++;
  return 1;
}
__declspec(dllexport) LPCWSTR __stdcall TestGetLastApplied(void) { return g_testLastApplied; }
__declspec(dllexport) int __stdcall TestGetApplyCount(void) { return g_testApplyCount; }
__declspec(dllexport) LPCWSTR __stdcall TestGetMovieFolder(void) { return g_movieFolder; }
__declspec(dllexport) int __stdcall TestPickMovie(LPCWSTR folder, WCHAR* out, int cap) { return pick_random_movie_wallpaper(folder, out, cap); }
#else
static int apply_wallpaper_sync(LPCWSTR path) {
  if (wcs_eq(path, NO_PICTURE)) path = L""; /* removes the picture, so the solid color shows again */
  else if (!file_exists(path)) return 0;
  return SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, (void*)path, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE) ? 1 : 0;
}
#endif

static int apply_folder_picture(LPCWSTR path, LPCWSTR movieFolder) {
  remember_user_wallpaper(movieFolder);
  if (!apply_wallpaper_sync(path)) return 0;
  set_saved(SAVED_FOLDER_PICTURE, g_folderWall, path);
  return 1;
}

/* Only replaces a picture set by this plugin. Anything else on the desktop is the user's current choice. */
static int restore_user_wallpaper(LPCWSTR movieFolder) {
  WCHAR cur[PATH_CAP];
  if (query_wallpaper(cur) && !is_own_picture(cur, movieFolder)) return 0;
  if (!apply_wallpaper_sync(g_origWall)) return 0;
  set_saved(SAVED_FOLDER_PICTURE, g_folderWall, L"");
  return 1;
}

/* When the skin was closed while music was playing */
static void restore_after_music(void) {
  if (g_wallState != WALL_MUSIC) return;
  WCHAR folder[PATH_CAP];
  WCHAR fallback[PATH_CAP];
  EnterCriticalSection(&g_cs);
  wcs_copy(folder, PATH_CAP, g_movieFolder);
  wcs_copy(fallback, PATH_CAP, g_lastMoviePath);
  LeaveCriticalSection(&g_cs);
  if (!file_exists(fallback)) pick_random_movie_wallpaper(folder, fallback, PATH_CAP);
  if (fallback[0]) apply_folder_picture(fallback, folder);
  else restore_user_wallpaper(folder);
  g_wallState = WALL_MOVIE;
}

static DWORD __stdcall wall_thread_fn(void* param) {
  Worker* w = (Worker*)param;
  HMODULE self = w->self;
  if (w->previous) {
    WaitForSingleObject(w->previous, INFINITE);
    CloseHandle(w->previous);
  }
  ULONG_PTR gdiToken = 0;
  GdiplusStartupInput gsi;
  zero_mem(&gsi, sizeof(gsi));
  gsi.GdiplusVersion = 1;
  int gdiOk = (GdiplusStartup(&gdiToken, &gsi, (void*)0) == 0);
  load_saved(SAVED_ORIGINAL, g_origWall);
  load_saved(SAVED_FOLDER_PICTURE, g_folderWall);

  while (!w->stop) {
    WaitForSingleObject(g_evWork, 1000);
    if (w->stop) break;

    int job = JOB_NONE;
    int mode = MODE_AMBIENT;
    WCHAR cover[PATH_CAP];
    WCHAR mFolder[PATH_CAP];
    cover[0] = 0;
    mFolder[0] = 0;

    EnterCriticalSection(&g_cs);
    job = g_jobType;
    mode = g_jobMode;
    wcs_copy(cover, PATH_CAP, g_jobCover);
    wcs_copy(mFolder, PATH_CAP, g_movieFolder);
    g_jobType = JOB_NONE;
    LeaveCriticalSection(&g_cs);

    if (job == JOB_APPLY && gdiOk && cover[0]) {
      init_temp_dir();
      WCHAR srcCopy[PATH_CAP];
      wcs_copy(srcCopy, PATH_CAP, g_tempDir);
      wcs_append(srcCopy, PATH_CAP, L"YTMWallSrc.png");

      /* Copy cover locally so we never lock WebNowPlaying's cover file */
      int copied = CopyFileW(cover, srcCopy, 0);
      if (!copied) {
        Sleep(120);
        copied = CopyFileW(cover, srcCopy, 0);
      }
      int appliedOk = 0;
      if (copied && is_cover_file(srcCopy)) {
        g_toggleSlot ^= 1;
        WCHAR outPath[PATH_CAP];
        wcs_copy(outPath, PATH_CAP, g_tempDir);
        wcs_append(outPath, PATH_CAP, g_toggleSlot ? L"YTMAlbumWallpaper_A.jpg" : L"YTMAlbumWallpaper_B.jpg");
        int ren = render_wallpaper_gdi(srcCopy, outPath, mode);
        int spi = 0;
        if (ren) {
          remember_user_wallpaper(mFolder);
          spi = apply_wallpaper_sync(outPath);
          if (spi) { g_wallState = WALL_MUSIC; appliedOk = 1; }
        }
        write_diag(L"APPLY", 1, mode, g_wallState, L"", outPath, (ren << 1) | spi);
      } else {
        write_diag(copied ? L"NOT_A_COVER" : L"COPY_FAIL", 1, mode, g_wallState, L"", cover, 0);
      }
      g_jobFailed = appliedOk ? 0 : 1;
      g_jobInFlight = 0;
    } else if (job == JOB_MOVIE) {
      g_jobFailed = 0;
      WCHAR moviePath[PATH_CAP];
      moviePath[0] = 0;
      int spi = 0;
      if (mFolder[0] && pick_random_movie_wallpaper(mFolder, moviePath, PATH_CAP)) {
        spi = apply_folder_picture(moviePath, mFolder);
        if (spi) {
          EnterCriticalSection(&g_cs);
          wcs_copy(g_lastMoviePath, PATH_CAP, moviePath);
          LeaveCriticalSection(&g_cs);
          g_wallState = WALL_MOVIE;
          g_lastMovieChangeAt = GetTickCount64();
        }
        write_diag(L"MOVIE", 0, mode, g_wallState, L"", moviePath, spi);
      } else {
        spi = restore_user_wallpaper(mFolder);
        g_wallState = WALL_MOVIE;
        g_lastMovieChangeAt = GetTickCount64();
        write_diag(L"RESTORE", 0, mode, g_wallState, L"", g_origWall, spi);
      }
      g_jobInFlight = 0;
    } else {
      g_jobInFlight = 0;
    }
  }

  if (gdiOk) GdiplusShutdown(gdiToken);

  EnterCriticalSection(&g_cs);
  w->finished = 1;
  int alone = w->alone;
  LeaveCriticalSection(&g_cs);
  if (alone) {
    restore_after_music();
    HeapFree(GetProcessHeap(), 0, w);
  }
  FreeLibraryAndExitThread(self, 0);
  return 0;
}

static void start_worker(void) {
  if (g_worker) return;
  if (!g_evWork) g_evWork = CreateEventW((void*)0, 0, 0, (LPCWSTR)0);
  Worker* w = g_evWork ? (Worker*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(Worker)) : (Worker*)0;
  if (!w) return;
  w->previous = g_previous;
  /* 4 = the module that contains this address. Windows does not unload the DLL before the thread gives this back. */
  if (GetModuleHandleExW(4u, (LPCWSTR)(void*)wall_thread_fn, &w->self)) {
    g_thread = CreateThread((void*)0, 0, wall_thread_fn, w, 0, (DWORD*)0);
    if (g_thread) {
      g_worker = w;
      g_previous = (HANDLE)0;
      return;
    }
    FreeLibrary(w->self);
  }
  HeapFree(GetProcessHeap(), 0, w);
}

static void stop_worker_and_restore(void) {
  Worker* w = g_worker;
  if (!w) return;
  EnterCriticalSection(&g_cs);
  if (g_jobType != JOB_NONE) { /* nobody is going to do it */
    g_jobType = JOB_NONE;
    g_jobInFlight = 0;
  }
  LeaveCriticalSection(&g_cs);
  w->stop = 1;
  SetEvent(g_evWork);
  WaitForSingleObject(g_thread, 2500);
  EnterCriticalSection(&g_cs);
  int finished = w->finished;
  w->alone = !finished;
  LeaveCriticalSection(&g_cs);
  if (finished) {
    CloseHandle(g_thread);
    HeapFree(GetProcessHeap(), 0, w);
    restore_after_music();
  } else {
    g_previous = g_thread;
  }
  g_thread = (HANDLE)0;
  g_worker = 0;
}

static void resolve_rm_api(void) {
  if (pRmReadString) return;
  HMODULE hRm = GetModuleHandleW(L"Rainmeter.dll");
  if (!hRm) return;
  pRmReadString = (RmReadStringFn)GetProcAddress(hRm, "RmReadString");
  pRmGet = (RmGetFn)GetProcAddress(hRm, "RmGet");
  pRmExecute = (RmExecuteFn)GetProcAddress(hRm, "RmExecute");
}

typedef struct {
  void* skin;
  int isHelper;
  WCHAR coverPath[PATH_CAP];
  WCHAR title[160];
  WCHAR movieFolder[PATH_CAP];
  int state;
  int mode;
  int userEnabled;
  DWORD restoreDelayMs;
  ULONGLONG movieIntervalMs;

  WCHAR lastCover[PATH_CAP];
  DWORD lastMtimeLo;
  DWORD lastMtimeHi;
  DWORD lastSizeLo;
  int lastMode;

  int pendingApply;
  int holdMovie;
  int debugLog;
  int applyRetries;
  ULONGLONG pendingAt;
  ULONGLONG pauseSince;
} WallMeasure;

BOOL __stdcall DllMain(HMODULE hInst, DWORD reason, LPVOID reserved) {
  (void)hInst;
  if (reason == 1 && !g_csInit) {
    InitializeCriticalSection(&g_cs);
    g_csInit = 1;
  } else if (reason == 0 && !reserved && g_csInit) {
    /* Unloaded, so the threads have ended: each of them keeps the DLL until then */
    if (g_previous) CloseHandle(g_previous);
    if (g_evWork) CloseHandle(g_evWork);
    DeleteCriticalSection(&g_cs);
    g_csInit = 0;
  }
  return 1;
}

__declspec(dllexport) void Initialize(void** data, void* rm) {
  resolve_rm_api();
  WallMeasure* m = (WallMeasure*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(WallMeasure));
  if (m) {
    m->userEnabled = 1;
    m->mode = MODE_AMBIENT;
    m->restoreDelayMs = 2000;
    m->movieIntervalMs = 30ULL * 60000ULL;
    if (pRmGet) m->skin = pRmGet(rm, RMG_SKIN);
  }
  *data = m;
  g_refCount++;
  init_temp_dir();
  start_worker();
}

__declspec(dllexport) void Reload(void* data, void* rm, double* maxValue) {
  (void)maxValue;
  WallMeasure* m = (WallMeasure*)data;
  if (!m || !pRmReadString) return;

  /* Copy each RmReadString result immediately (Rainmeter reuses a single static buffer!) */
  WCHAR buf[PATH_CAP];
  LPCWSTR s;

  s = pRmReadString(rm, L"Type", L"Wallpaper", 1);
  wcs_copy(buf, 32, s ? s : L"Wallpaper");
  m->isHelper = wcs_ieq(buf, L"Helper") ? 1 : 0;
  if (m->isHelper) return;

  s = pRmReadString(rm, L"CoverPath", L"", 1);
  normalize_cover_path(m->coverPath, PATH_CAP, s ? s : L"");
  if (!is_cover_path(m->coverPath)) m->coverPath[0] = 0;

  s = pRmReadString(rm, L"Title", L"", 1);
  wcs_copy(m->title, 160, s ? s : L"");

  s = pRmReadString(rm, L"State", L"0", 1);
  wcs_copy(buf, 32, s ? s : L"0");
  m->state = parse_int_w(buf, 0);

  s = pRmReadString(rm, L"Mode", L"Ambient", 1);
  wcs_copy(buf, 32, s ? s : L"Ambient");
  if (wcs_ieq(buf, L"Off") || wcs_ieq(buf, L"0")) m->mode = MODE_OFF;
  else if (wcs_ieq(buf, L"Fill")) m->mode = MODE_FILL;
  else if (wcs_ieq(buf, L"Center")) m->mode = MODE_CENTER;
  else m->mode = MODE_AMBIENT;

  s = pRmReadString(rm, L"RestoreDelayMs", L"2000", 1);
  wcs_copy(buf, 32, s ? s : L"2000");
  int d = parse_int_w(buf, 2000);
  if (d < 0) d = 0;
  if (d > 30000) d = 30000;
  m->restoreDelayMs = (DWORD)d;

  s = pRmReadString(rm, L"MovieFolder", L"", 1);
  normalize_cover_path(m->movieFolder, PATH_CAP, s ? s : L"");
  if (m->movieFolder[0]) {
    EnterCriticalSection(&g_cs);
    wcs_copy(g_movieFolder, PATH_CAP, m->movieFolder);
    LeaveCriticalSection(&g_cs);
  }

  s = pRmReadString(rm, L"MovieSeconds", L"0", 1);
  wcs_copy(buf, 32, s ? s : L"0");
  int sec = parse_int_w(buf, 0);
  if (sec > 0) {
    m->movieIntervalMs = (ULONGLONG)sec * 1000ULL;
  } else {
    s = pRmReadString(rm, L"MovieMinutes", L"30", 1);
    wcs_copy(buf, 32, s ? s : L"30");
    int mins = parse_int_w(buf, 30);
    if (mins < 0) mins = 0;
    if (mins > 1440) mins = 1440;
    m->movieIntervalMs = (ULONGLONG)mins * 60000ULL;
  }

  s = pRmReadString(rm, L"DebugLog", L"0", 1);
  wcs_copy(buf, 32, s ? s : L"0");
  m->debugLog = parse_int_w(buf, 0) ? 1 : 0;
}

static int g_diagTicks = 0;

static void dispatch_movie_job(void) {
  if (g_jobInFlight) return;
  g_jobInFlight = 1;
  EnterCriticalSection(&g_cs);
  g_jobType = JOB_MOVIE;
  LeaveCriticalSection(&g_cs);
  if (g_evWork) SetEvent(g_evWork);
}

__declspec(dllexport) double Update(void* data) {
  WallMeasure* m = (WallMeasure*)data;
  if (!m || m->isHelper) return 0.0;

  ULONGLONG now = GetTickCount64();
  int activeAllowed = (m->userEnabled && m->mode != MODE_OFF);

  if (m->debugLog && (g_diagTicks < 3 || (g_diagTicks % 20) == 0)) {
    write_diag(L"TICK", m->state, m->mode, g_wallState, m->title, m->coverPath, file_exists(m->coverPath));
  }
  if (m->debugLog) g_diagTicks++;

  /* Playing track (state == 1 ONLY) with a valid cover file -> show album / video wallpaper */
  if (activeAllowed && m->state == 1 && m->title[0] != 0 && m->coverPath[0] != 0) {
    WIN32_FILE_ATTRIBUTE_DATA fad;
    if (GetFileAttributesExW(m->coverPath, 0, &fad) && is_cover_size(&fad)) {
      m->pauseSince = 0;
      int fileChanged = (m->mode != m->lastMode) ||
                        !wcs_eq(m->coverPath, m->lastCover) ||
                        (fad.ftLastWriteTimeLow != m->lastMtimeLo) ||
                        (fad.ftLastWriteTimeHigh != m->lastMtimeHi) ||
                        (fad.nFileSizeLow != m->lastSizeLo);
      if (fileChanged) { m->holdMovie = 0; m->applyRetries = 0; g_jobFailed = 0; }
      if (!m->holdMovie) {
        int needInitial = (g_wallState != WALL_MUSIC && !m->pendingApply && !g_jobInFlight);
        int needRetry = (g_jobFailed && !m->pendingApply && !g_jobInFlight && m->applyRetries < 4);
        if (fileChanged || needInitial) {
          wcs_copy(m->lastCover, PATH_CAP, m->coverPath);
          m->lastMtimeLo = fad.ftLastWriteTimeLow;
          m->lastMtimeHi = fad.ftLastWriteTimeHigh;
          m->lastSizeLo = fad.nFileSizeLow;
          m->lastMode = m->mode;
          m->pendingApply = 1;
          m->pendingAt = now + 200ULL;
        } else if (needRetry) {
          g_jobFailed = 0;
          m->applyRetries++;
          m->pendingApply = 1;
          m->pendingAt = now + 450ULL;
        }
        if (m->pendingApply && now >= m->pendingAt && !g_jobInFlight) {
          m->pendingApply = 0;
          g_jobInFlight = 1;
          EnterCriticalSection(&g_cs);
          wcs_copy(g_jobCover, PATH_CAP, m->coverPath);
          g_jobMode = m->mode;
          g_jobType = JOB_APPLY;
          LeaveCriticalSection(&g_cs);
          if (g_evWork) SetEvent(g_evWork);
        }
        return (g_wallState == WALL_MUSIC) ? 1.0 : 0.0;
      }
      return 0.0;
    }
  }

  /* Paused (state == 2), stopped/idle (state == 0), or music cover disabled -> switch to movie wallpaper & auto-rotate! */
  m->pendingApply = 0;
  m->holdMovie = 0;
  m->applyRetries = 0;
  g_jobFailed = 0;
  if (g_wallState != WALL_MOVIE && !g_jobInFlight) {
    if (m->pauseSince == 0) m->pauseSince = now;
    DWORD delay;
    if (!activeAllowed) {
      delay = 0u;
    } else if (g_wallState == WALL_NONE) {
      /* Startup: brief grace window so active playing track isn't flashed over; otherwise show movie right away */
      delay = (m->restoreDelayMs < 1500u) ? m->restoreDelayMs : 1500u;
    } else {
      delay = (m->title[0] == 0) ? 800u : m->restoreDelayMs;
    }
    if (now - m->pauseSince >= (ULONGLONG)delay) {
      m->pauseSince = 0;
      dispatch_movie_job();
    }
  } else if (g_wallState == WALL_MOVIE) {
    m->pauseSince = 0;
    if (m->movieIntervalMs > 0 && g_lastMovieChangeAt > 0 && (now - g_lastMovieChangeAt >= m->movieIntervalMs) && !g_jobInFlight) {
      dispatch_movie_job();
    }
  }
  return (g_wallState == WALL_MUSIC) ? 1.0 : 0.0;
}

__declspec(dllexport) void ExecuteBang(void* data, LPCWSTR args) {
  WallMeasure* m = (WallMeasure*)data;
  if (!m || !args) return;
  if (wcs_ieq(args, L"MarkVolClosed")) {
    g_lastVolCloseMs = GetTickCount64();
  } else if (wcs_ieq(args, L"ToggleVol")) {
    ULONGLONG now = GetTickCount64();
    if (now - g_lastVolCloseMs > 300ULL && pRmExecute && m->skin) {
      pRmExecute(m->skin, L"!ToggleConfig \"YTMusicTaskbar\\Volume\" \"Volume.ini\"");
    }
  } else if (wcs_ieq(args, L"NextMovie")) {
    m->pendingApply = 0;
    m->pauseSince = 0;
    if (m->state == 1) m->holdMovie = 1;
    dispatch_movie_job();
  } else if (wcs_ieq(args, L"Toggle")) {
    m->userEnabled = !m->userEnabled;
    if (!m->userEnabled && g_wallState != WALL_MOVIE) {
      dispatch_movie_job();
    } else if (m->userEnabled) {
      m->lastCover[0] = 0; /* force immediate apply on next update if playing */
    }
  } else if (wcs_ieq(args, L"Restore")) {
    m->userEnabled = 0;
    dispatch_movie_job();
  }
}

__declspec(dllexport) void Finalize(void* data) {
  if (data) HeapFree(GetProcessHeap(), 0, data);
  g_refCount--;
  if (g_refCount <= 0) {
    g_refCount = 0;
    stop_worker_and_restore();
  }
}

/* Offline render helper used for sandbox verification (does NOT touch SystemParametersInfoW) */
__declspec(dllexport) int __stdcall RenderWallpaperPreview(LPCWSTR srcPath, LPCWSTR dstPath, int mode) {
  ULONG_PTR token = 0;
  GdiplusStartupInput gsi;
  zero_mem(&gsi, sizeof(gsi));
  gsi.GdiplusVersion = 1;
  if (!is_cover_file(srcPath) || GdiplusStartup(&token, &gsi, (void*)0) != 0) return 0;
  int ok = render_wallpaper_gdi(srcPath, dstPath, mode);
  GdiplusShutdown(token);
  return ok;
}
