/* Search in the queue popup, tested on the plugin's own source: which player is asked, and what happens
   when it cannot answer. Two loopback connections stand in for the bridge and for the browser extension.
   Built and run by queue_plugin.tests.ps1. */
#include "YTMQueue.c"

__declspec(dllimport) HANDLE __stdcall GetStdHandle(DWORD which);
__declspec(dllimport) void __stdcall ExitProcess(UINT code);
__declspec(dllimport) int __stdcall getsockname(SOCKET s, void* name, int* namelen);

static int t_passed, t_failed;
static SOCKET t_bridge, t_browser; /* the far ends of the plugin's two connections */
static MeasureData t_measure;

static void print(const char* s) {
  DWORD n;
  WriteFile(GetStdHandle((DWORD)-11), s, (DWORD)str_len(s), &n, (void*)0);
}

static void print_int(int v) {
  char b[16];
  b[int_to_ascii(v, b)] = 0;
  print(b);
}

static void check(int ok, const char* name) {
  print(ok ? "  PASS: " : "  FAIL: ");
  print(name);
  print("\r\n");
  if (ok) t_passed++;
  else t_failed++;
}

static void connect_pair(QueueChannel* ch, SOCKET* far) {
  SOCKET l = socket(AF_INET, SOCK_STREAM, 0);
  SOCKADDR_IN a;
  zero_mem(&a, sizeof(a));
  a.sin_family = AF_INET;
  a.sin_addr = htonl(0x7F000001u);
  int n = (int)sizeof(a);
  bind(l, &a, n);
  listen(l, 1);
  getsockname(l, &a, &n);
  *far = socket(AF_INET, SOCK_STREAM, 0);
  connect(*far, &a, (int)sizeof(a));
  ch->clientSock = accept(l, (void*)0, (int*)0);
  ch->connected = 1;
  closesocket(l);
  int ms = 120;
  setsockopt(*far, SOL_SOCKET, SO_RCVTIMEO, (const char*)&ms, (int)sizeof(ms));
}

/* The next command the plugin sent on this connection; empty when there is none */
static const char* next_cmd(SOCKET s) {
  static char buf[256];
  char h[2];
  int got = 0, len;
  buf[0] = 0;
  if (recv(s, h, 1, 0) != 1 || recv(s, h + 1, 1, 0) != 1) return buf;
  len = h[1] & 127;
  while (got < len) {
    int r = recv(s, buf + got, len - got, 0);
    if (r <= 0) break;
    got += r;
  }
  buf[got] = 0;
  return buf;
}

/* "<verb> <number of the search> <rest>" */
static int is_cmd_of(int nr, const char* got, const char* verb, const char* rest) {
  char want[256];
  int k = append_a(want, 0, 256, verb);
  k = append_a(want, k, 256, " ");
  k += int_to_ascii(nr, want + k);
  want[k] = 0;
  k = append_a(want, k, 256, " ");
  append_a(want, k, 256, rest);
  int i = 0;
  while (got[i] && got[i] == want[i]) i++;
  return got[i] == want[i];
}

static int is_cmd(const char* got, const char* verb, const char* rest) {
  return is_cmd_of(g_sSeq, got, verb, rest);
}

static void drop(QueueChannel* ch, SOCKET* far) {
  SOCKET s = ch->clientSock;
  EnterCriticalSection(&g_cs);
  channel_closed_locked(ch);
  LeaveCriticalSection(&g_cs);
  closesocket(s);
  closesocket(*far);
}

/* The far end connects again and gets the "GET" that every connection starts with */
static int reconnect(QueueChannel* ch, SOCKET* far) {
  connect_pair(ch, far);
  EnterCriticalSection(&g_cs);
  channel_opened_locked(ch);
  LeaveCriticalSection(&g_cs);
  const char* got = next_cmd(*far);
  return got[0] == 'G' && got[1] == 'E' && got[2] == 'T' && !got[3];
}

static double value(int kind, int row) {
  t_measure.kind = kind;
  t_measure.row = row;
  return Update(&t_measure);
}

static void type_text(const WCHAR* s) {
  int n = 0;
  while (s[n]) n++;
  EnterCriticalSection(&g_cs);
  g_sLen = 0;
  g_sCaret = 0;
  search_insert(s, n);
  search_changed_locked((HWND)0);
  send_search_locked();
  LeaveCriticalSection(&g_cs);
}

static void answer(QueueChannel* ch, int nr, const char* rest) {
  char f[256];
  int k = append_a(f, 0, 256, "SEARCHRES ");
  k += int_to_ascii(nr, f + k);
  f[k] = 0;
  k = append_a(f, k, 256, rest);
  parse_search_frame(ch, f, k);
}

static ExtraView* results(void) { return &g_xv[XV_SEARCH - XV_HISTORY]; }

static const WCHAR* header(void) {
  ViewRef v;
  get_view(&v);
  fill_xview_header(&t_measure, &v);
  return t_measure.strBuf;
}

static int play(int row) {
  ViewRef v;
  EnterCriticalSection(&g_cs);
  get_view(&v);
  int ok = play_row_locked(&v, row);
  LeaveCriticalSection(&g_cs);
  return ok;
}

#define TWO_SONGS "\n0\t0\t3:20\tSupersonic\tOasis\t\n1\t0\t4:01\tSuper Sonic\tMusic Instructor\t"

void __stdcall test_main(void) {
  WSADATA wsa;
  WSAStartup(0x0202, &wsa);
  InitializeCriticalSection(&g_cs);
  g_csInit = 1;
  init_channel(&g_pearCh, 0, 1);
  init_channel(&g_brCh, 0, 0);
  for (int i = 0; i < 3; i++) g_xv[i].items = (QueueItem*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, (SIZE_T)XV_CAP * sizeof(QueueItem));
  connect_pair(&g_pearCh, &t_bridge);
  connect_pair(&g_brCh, &t_browser);

  g_isPearActive = 0;
  wcs_copy(g_srcCurName, 40, L"YouTube");
  type_text(L"supersonic");
  check(is_cmd(next_cmd(t_browser), "SEARCH", "supersonic"), "a browser tab is playing: the browser is asked");
  check(next_cmd(t_bridge)[0] == 0, "and the bridge is not");

  answer(&g_brCh, g_sSeq, " ERR\n");
  check(is_cmd(next_cmd(t_bridge), "SEARCH", "supersonic"), "the browser cannot search: YouTube Music is asked instead");
  check(search_pending() && wcs_ieq(header(), L"Searching\u2026"), "the popup keeps showing 'Searching', not an error");
  answer(&g_brCh, g_sSeq, " ERR\n");
  check(next_cmd(t_bridge)[0] == 0 && search_pending(), "a second refusal from the browser changes nothing");

  answer(&g_pearCh, g_sSeq, " NEW" TWO_SONGS);
  check(results()->count == 2 && !search_pending() && !g_sErr, "the songs from YouTube Music are listed");
  check(wcs_ieq(header(), L"YouTube Music"), "the header says where they come from");
  check(play(1) && is_cmd(next_cmd(t_bridge), "SEARCHPLAY", "1"), "a click plays the song in YouTube Music");
  check(next_cmd(t_browser)[0] == 0, "and leaves the browser alone");

  int old = g_sSeq;
  type_text(L"oasis");
  check(is_cmd(next_cmd(t_browser), "SEARCH", "oasis"), "the next search asks the browser again");
  answer(&g_brCh, old, " ERR\n");
  check(next_cmd(t_bridge)[0] == 0 && search_pending(), "a late refusal of the previous search is ignored");
  answer(&g_brCh, g_sSeq, " NEW YouTube" TWO_SONGS);
  check(results()->count == 2 && wcs_ieq(header(), L"YouTube"), "results from the browser are listed as before");
  check(play(0) && is_cmd(next_cmd(t_browser), "SEARCHPLAY", "0"), "and play in the browser");

  SOCKET keep = g_pearCh.clientSock;
  g_pearCh.clientSock = INVALID_SOCKET;
  type_text(L"lost");
  next_cmd(t_browser);
  answer(&g_brCh, g_sSeq, " ERR\n");
  check(wcs_ieq(header(), L"Search failed"), "without the bridge a refusal is shown as 'Search failed'");
  g_pearCh.clientSock = keep;

  g_isPearActive = 1;
  type_text(L"solarflare");
  check(is_cmd(next_cmd(t_bridge), "SEARCH", "solarflare") && next_cmd(t_browser)[0] == 0, "YouTube Music is playing: only the bridge is asked");
  answer(&g_pearCh, g_sSeq, " NEW" TWO_SONGS);
  check(wcs_ieq(header(), L"Enter plays the first"), "its own results need no source in the header");
  type_text(L"again");
  next_cmd(t_bridge);
  answer(&g_pearCh, g_sSeq, " ERR\n");
  check(wcs_ieq(header(), L"Search failed") && next_cmd(t_bridge)[0] == 0 && next_cmd(t_browser)[0] == 0, "a refusal from the bridge is shown and not passed on");

  /* Whose results are on the screen */
  g_isPearActive = 0;
  type_text(L"supersonic");
  next_cmd(t_browser);
  answer(&g_brCh, g_sSeq, " ERR\n");
  next_cmd(t_bridge);
  answer(&g_pearCh, g_sSeq, " NEW" TWO_SONGS);
  old = g_sSeq;
  type_text(L"oasis");
  next_cmd(t_browser);
  check(wcs_ieq(header(), L"Searching\u2026") && results()->count == 2, "the old results stay until the next ones arrive");
  check(play(1) && is_cmd_of(old, next_cmd(t_bridge), "SEARCHPLAY", "1"), "a click on an old result goes to the player that found it");
  check(next_cmd(t_browser)[0] == 0, "and not to the one that is searching now");
  answer(&g_brCh, g_sSeq, " NEW YouTube" TWO_SONGS);

  /* Lost and new connections */
  drop(&g_pearCh, &t_bridge);
  check(results()->count == 2 && wcs_ieq(header(), L"YouTube"), "the bridge restarts: results from the browser stay");
  check(reconnect(&g_pearCh, &t_bridge) && next_cmd(t_bridge)[0] == 0, "and nothing is searched again");
  type_text(L"supersonic");
  next_cmd(t_browser);
  answer(&g_brCh, g_sSeq, " ERR\n");
  next_cmd(t_bridge);
  answer(&g_pearCh, g_sSeq, " NEW" TWO_SONGS);
  drop(&g_pearCh, &t_bridge);
  check(results()->count == 0 && wcs_ieq(header(), L"Disconnected"), "results from YouTube Music go away with the bridge");
  check(reconnect(&g_pearCh, &t_bridge) && is_cmd(next_cmd(t_bridge), "SEARCH", "supersonic"), "and the bridge is asked again when it is back");
  answer(&g_pearCh, g_sSeq, " NEW" TWO_SONGS);
  check(results()->count == 2 && wcs_ieq(header(), L"YouTube Music"), "so the popup does not stay on 'Searching'");

  /* Twitch and Kick: the field looks for channels */
  wcs_copy(g_srcCurName, 40, L"Twitch");
  wcs_copy(g_brCh.siteName, 40, L"Twitch");
  type_text(L"gorgc");
  next_cmd(t_browser);
  answer(&g_brCh, g_sSeq, " ERR\n");
  check(next_cmd(t_bridge)[0] == 0 && wcs_ieq(header(), L"Search failed"), "a failed channel search does not turn into songs");
  drop(&g_brCh, &t_browser);
  type_text(L"gorgc2");
  check(next_cmd(t_bridge)[0] == 0 && wcs_ieq(header(), L"Disconnected"), "nor does one without the browser");
  check(reconnect(&g_brCh, &t_browser) && is_cmd(next_cmd(t_browser), "SEARCH", "gorgc2"), "the browser is asked once it is back");
  EnterCriticalSection(&g_cs);
  search_reset_locked();
  LeaveCriticalSection(&g_cs);

  g_brCh.count = 0;
  wcs_copy(g_brCh.siteName, 40, L"Twitch");
  value(MK_HEADER, 0);
  check(wcs_ieq(t_measure.strBuf, L"No live channels"), "an empty channel list is not called a queue");

  /* The marked row and the progress line under it */
#define SAME_NAME "QUEUE\n0\t0\t3:20\tIntro\tA\t\n1\t1\t4:01\tHome\tB\t\n2\t0\t3:00\tOutro\tC\t\n3\t1\t3:33\tHome\tD\t"
  wcs_copy(g_srcCurName, 40, L"Spotify");
  wcs_copy(g_brCh.siteName, 40, L"Spotify");
  parse_queue_payload(&g_brCh, SAME_NAME, str_len(SAME_NAME));
  g_brCh.offset = 0;
  check(value(MK_ROW_ACTIVE, 1) == 1.0 && value(MK_ROW_ACTIVE, 3) == 0.0, "of two songs with the same name one is marked");
  check(value(MK_LIST_SHOWN, 0) == 1.0, "the list is from the player in the widget: its progress may be shown");
  wcs_copy(g_srcCurName, 40, L"YouTube");
  check(value(MK_LIST_SHOWN, 0) == 0.0, "another tab is in the widget: no progress line");
  EnterCriticalSection(&g_cs);
  open_xview_locked(XV_HISTORY);
  LeaveCriticalSection(&g_cs);
  next_cmd(t_bridge);
  check(value(MK_LIST_SHOWN, 0) == 0.0, "nor in 'Recently played', which belongs to YouTube Music");
  g_isPearActive = 1;
  check(value(MK_LIST_SHOWN, 0) == 1.0, "with YouTube Music in the widget it is back");
  g_xView = XV_NONE;

  g_isPearActive = 0;
  wcs_copy(g_srcCurName, 40, L"Kodi");
  check(wcs_ieq(search_placeholder_locked(), L"|Search songs"), "with Kodi playing the field promises songs");
  type_text(L"numb");
  check(is_cmd(next_cmd(t_bridge), "SEARCH", "numb"), "and searches YouTube Music");

  /* The bridge keeps the sleep timer while YouTube Music is closed, but it cannot report it then */
  char f[40];
  int k = append_a(f, 0, 40, "SLEEP ");
  k += int_to_ascii((int)unix_now_sec() + 590, f + k);
  handle_bridge_frame(f, k);
  drop(&g_pearCh, &t_bridge);
  check(value(MK_SLEEP_MENU, 0) == 1.0 && wcs_ieq(t_measure.strBuf, L"Cancel sleep timer (in 10 min)"), "YouTube Music is closed: the menu still shows the sleep timer");
  g_sleepUntilSec = unix_now_sec();
  check(value(MK_SLEEP_MENU, 0) == 0.0 && wcs_ieq(t_measure.strBuf, L"Sleep timer: off"), "and shows it as off when the time is up");

  print("Queue plugin search tests: ");
  print_int(t_passed);
  print(" passed, ");
  print_int(t_failed);
  print(" failed\r\n");
  ExitProcess(t_failed ? 1u : 0u);
}
