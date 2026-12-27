/* The plugin's own server on test ports, without Rainmeter. tests/queue_server.mjs starts this program and tells it through
   stdin what to do, one line at a time; every line gets one line back. Built and run by queue_plugin.tests.ps1. */
#define PIPTEST_NO_SENDINPUT /* no key presses on the PC that runs the test */
static int t_queuePort, t_browserPort, t_wnpPort, t_bridgePort;
#define QUEUE_PORT t_queuePort
#define BROWSER_QUEUE_PORT t_browserPort
#define WNP_PORT t_wnpPort
#define BRIDGE_CTL_PORT t_bridgePort
#include "YTMQueue.c"

__declspec(dllimport) HANDLE __stdcall GetStdHandle(DWORD which);
__declspec(dllimport) void __stdcall ExitProcess(UINT code);

static MeasureData t_measure;
static SOCKET t_wnp = INVALID_SOCKET;

static int read_line(char* line, int cap) {
  int n = 0;
  DWORD got = 0;
  char c;
  while (ReadFile(GetStdHandle((DWORD)-10), &c, 1, &got, (void*)0) && got == 1) {
    if (c == '\n') { line[n] = 0; return 1; }
    if (c != '\r' && n < cap - 1) line[n++] = c;
  }
  return 0;
}

static void say(const char* text) {
  DWORD n;
  char out[200];
  int k = append_a(out, append_a(out, 0, 200, text), 200, "\n");
  WriteFile(GetStdHandle((DWORD)-11), out, (DWORD)k, &n, (void*)0);
}

static void say_numbers(const int* v, int count) {
  char out[120];
  int k = 0;
  for (int i = 0; i < count; i++) {
    if (i) out[k++] = ' ';
    k += int_to_ascii(v[i], out + k);
  }
  out[k] = 0;
  say(out);
}

static int next_number(const char** p) {
  while (**p == ' ') (*p)++;
  int v = parse_int_a(*p, str_len(*p));
  while (**p >= '0' && **p <= '9') (*p)++;
  return v;
}

/* Stands in for WebNowPlaying.dll: a port that belongs to this program */
static DWORD __stdcall wnp_fn(void* param) {
  (void)param;
  while (accept(t_wnp, (void*)0, (int*)0) != INVALID_SOCKET) {}
  return 0;
}

static int listen_wnp(void) {
  SOCKADDR_IN a;
  zero_mem(&a, sizeof(a));
  a.sin_family = AF_INET;
  a.sin_addr = htonl(0x7F000001u);
  a.sin_port = htons((unsigned short)t_wnpPort);
  t_wnp = socket(AF_INET, SOCK_STREAM, 0);
  if (bind(t_wnp, &a, (int)sizeof(a)) || listen(t_wnp, 4)) return 0;
  CloseHandle(CreateThread((void*)0, 0, wnp_fn, (void*)0, 0, (DWORD*)0));
  return 1;
}

static int used_slots(QueueChannel* ch) {
  int n = 0;
  EnterCriticalSection(&g_cs);
  for (int i = 0; i < MAX_CLIENTS; i++) if (ch->clients[i].sock != INVALID_SOCKET) n++;
  LeaveCriticalSection(&g_cs);
  return n;
}

void __stdcall test_main(void) {
  static char line[600];
  WSADATA wsa;
  WSAStartup(0x0202, &wsa);
  InitializeCriticalSection(&g_cs);
  g_csInit = 1;
  while (read_line(line, 600)) {
    int len = str_len(line), v[8];
    if (starts_a(line, len, "start ")) { /* start <8976> <8975> <8974> <26539> */
      const char* p = line + 6;
      t_queuePort = next_number(&p);
      t_browserPort = next_number(&p);
      t_wnpPort = next_number(&p);
      t_bridgePort = next_number(&p);
      ensure_server_started();
      for (int i = 0; i < 300 && (g_pearCh.listenSock == INVALID_SOCKET || g_brCh.listenSock == INVALID_SOCKET); i++) Sleep(10);
      say(g_pearCh.listenSock != INVALID_SOCKET && g_brCh.listenSock != INVALID_SOCKET ? "ok" : "no port");
    } else if (starts_a(line, len, "wnp")) {
      say(listen_wnp() ? "ok" : "no port");
    } else if (starts_a(line, len, "state")) { /* bridge connected, extension connected, songs of both, connections of both */
      v[0] = g_pearCh.connected; v[1] = g_brCh.connected; v[2] = g_pearCh.count; v[3] = g_brCh.count;
      v[4] = used_slots(&g_pearCh); v[5] = used_slots(&g_brCh);
      say_numbers(v, 6);
    } else if (starts_a(line, len, "ui ")) { /* ui <ms>: the longest time that drawing the widget had to wait */
      const char* p = line + 3;
      ULONGLONG until = GetTickCount64() + (ULONGLONG)next_number(&p), worst = 0;
      t_measure.kind = MK_HEADER;
      do {
        ULONGLONG from = GetTickCount64();
        Update(&t_measure);
        if (GetTickCount64() - from > worst) worst = GetTickCount64() - from;
        Sleep(1);
      } while (GetTickCount64() < until);
      v[0] = (int)worst;
      say_numbers(v, 1);
    } else if (starts_a(line, len, "click")) { /* the PiP button */
      g_lastPipBangMs = 0;
      t_measure.kind = MK_PIP_ACTIVE;
      ExecuteBang(&t_measure, L"TogglePip");
      say("ok");
    } else if (starts_a(line, len, "keys")) { /* would a key have been pressed in the browser since the last time? */
      Sleep(150);
      HANDLE th = g_pipThread;
      v[0] = wait_thread(&th, GetTickCount64() + 2000ULL) && g_pipThread != (HANDLE)0;
      g_pipThread = (HANDLE)0;
      say_numbers(v, 1);
    } else if (starts_a(line, len, "run ")) { /* a button that calls the bridge */
      t_measure.kind = MK_BRIDGE;
      utf8_to_wide(line + 4, len - 4, t_measure.strBuf, PATH_CAP);
      ExecuteBang(&t_measure, L"Run");
      say("ok");
    } else if (starts_a(line, len, "stop")) {
      ULONGLONG from = GetTickCount64();
      stop_server();
      v[0] = (int)(GetTickCount64() - from);
      v[1] = g_pinnedDll;
      say_numbers(v, 2);
    } else {
      say("?");
    }
  }
  ExitProcess(0);
}
