/* How the parts of the widget recognize each other on 127.0.0.1: the same rules as in bridge/ytm_auth.mjs.
   All of them know a random secret from a file that only this Windows user can read, and sign what they send with
   HMAC-SHA256. The secret itself is never sent.

   Included by YTMQueue.c and YTMHotkeys.c after their Windows declarations. There is no C library here, so nothing in this
   file may need memset or memcpy: no "= {0}" and no struct copies. */

#define AUTH_HEADER_CAP 128 /* "<unix seconds>:<32 hex>:<64 hex>" */

typedef struct {
  unsigned int h[8];
  unsigned int fill;
  ULONGLONG total;
  BYTE block[64];
} Sha256;

static const unsigned int SHA256_K[64] = {
  0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u, 0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
  0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u, 0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
  0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu, 0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
  0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u, 0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
  0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u, 0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
  0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u, 0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
  0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u, 0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
  0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u, 0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u
};

static unsigned int ror32(unsigned int v, int n) { return (v >> n) | (v << (32 - n)); }

static void sha256_block(Sha256* s) {
  unsigned int w[64], v[8];
  for (int i = 0; i < 16; i++) {
    const BYTE* p = s->block + i * 4;
    w[i] = ((unsigned int)p[0] << 24) | ((unsigned int)p[1] << 16) | ((unsigned int)p[2] << 8) | p[3];
  }
  for (int i = 16; i < 64; i++) {
    unsigned int a = ror32(w[i - 15], 7) ^ ror32(w[i - 15], 18) ^ (w[i - 15] >> 3);
    unsigned int b = ror32(w[i - 2], 17) ^ ror32(w[i - 2], 19) ^ (w[i - 2] >> 10);
    w[i] = w[i - 16] + a + w[i - 7] + b;
  }
  for (int i = 0; i < 8; i++) v[i] = s->h[i];
  for (int i = 0; i < 64; i++) {
    unsigned int e = ror32(v[4], 6) ^ ror32(v[4], 11) ^ ror32(v[4], 25);
    unsigned int t1 = v[7] + e + ((v[4] & v[5]) ^ (~v[4] & v[6])) + SHA256_K[i] + w[i];
    unsigned int a = ror32(v[0], 2) ^ ror32(v[0], 13) ^ ror32(v[0], 22);
    unsigned int t2 = a + ((v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]));
    v[7] = v[6]; v[6] = v[5]; v[5] = v[4]; v[4] = v[3] + t1;
    v[3] = v[2]; v[2] = v[1]; v[1] = v[0]; v[0] = t1 + t2;
  }
  for (int i = 0; i < 8; i++) s->h[i] += v[i];
}

static void sha256_start(Sha256* s) {
  s->h[0] = 0x6a09e667u; s->h[1] = 0xbb67ae85u; s->h[2] = 0x3c6ef372u; s->h[3] = 0xa54ff53au;
  s->h[4] = 0x510e527fu; s->h[5] = 0x9b05688cu; s->h[6] = 0x1f83d9abu; s->h[7] = 0x5be0cd19u;
  s->fill = 0;
  s->total = 0;
}

static void sha256_add(Sha256* s, const void* data, int len) {
  const BYTE* p = (const BYTE*)data;
  s->total += (ULONGLONG)len;
  while (len-- > 0) {
    s->block[s->fill++] = *p++;
    if (s->fill == 64) {
      sha256_block(s);
      s->fill = 0;
    }
  }
}

static void sha256_end(Sha256* s, BYTE out[32]) {
  ULONGLONG bits = s->total * 8ULL;
  BYTE b = 0x80;
  sha256_add(s, &b, 1);
  b = 0;
  while (s->fill != 56) sha256_add(s, &b, 1);
  for (int i = 7; i >= 0; i--) {
    b = (BYTE)(bits >> (i * 8));
    sha256_add(s, &b, 1);
  }
  for (int i = 0; i < 32; i++) out[i] = (BYTE)(s->h[i / 4] >> (24 - 8 * (i % 4)));
}

static void to_hex(const BYTE* in, int n, char* out) {
  static const char digits[] = "0123456789abcdef";
  for (int i = 0; i < n; i++) {
    out[i * 2] = digits[in[i] >> 4];
    out[i * 2 + 1] = digits[in[i] & 15];
  }
  out[n * 2] = 0;
}

static int is_hex(const char* s, int n) {
  for (int i = 0; i < n; i++) {
    if (!((s[i] >= '0' && s[i] <= '9') || (s[i] >= 'a' && s[i] <= 'f'))) return 0;
  }
  return 1;
}

/* Takes the same time for every wrong answer */
static int same_hex(const char* a, const char* b, int n) {
  unsigned int diff = 0;
  for (int i = 0; i < n; i++) diff |= (unsigned int)(BYTE)(a[i] ^ b[i]);
  return diff == 0;
}

/* HMAC-SHA256 of several pieces of text. A key is always 64 characters, exactly one block of SHA-256. */
typedef struct {
  Sha256 sum;
  BYTE key[64];
} Mac;

static void mac_start(Mac* m, const char* key) {
  BYTE pad[64];
  for (int i = 0; i < 64; i++) {
    m->key[i] = (BYTE)key[i];
    pad[i] = m->key[i] ^ 0x36;
  }
  sha256_start(&m->sum);
  sha256_add(&m->sum, pad, 64);
}

static void mac_add(Mac* m, const char* text) {
  int n = 0;
  while (text[n]) n++;
  sha256_add(&m->sum, text, n);
}

static void mac_end(Mac* m, char hex[65]) {
  BYTE inner[32], pad[64];
  sha256_end(&m->sum, inner);
  for (int i = 0; i < 64; i++) pad[i] = m->key[i] ^ 0x5c;
  sha256_start(&m->sum);
  sha256_add(&m->sum, pad, 64);
  sha256_add(&m->sum, inner, 32);
  sha256_end(&m->sum, inner);
  to_hex(inner, 32, hex);
}

/* A file on a disk, and nothing that only looks like one (a named pipe, a device). `max` bytes at most; -1 = not readable. */
static int read_small_file(LPCWSTR path, BYTE* buf, int max) {
  HANDLE h = CreateFileW(path, 0x80000000u /* GENERIC_READ */, 7u /* others may read, write and delete it */, (void*)0,
                         3u /* OPEN_EXISTING */, 0x00100000u /* SECURITY_SQOS_PRESENT, SECURITY_ANONYMOUS */, (HANDLE)0);
  if (h == INVALID_HANDLE_VALUE) return -1;
  DWORD got = 0;
  int ok = GetFileType(h) == 1u /* FILE_TYPE_DISK */ && ReadFile(h, buf, (DWORD)max, &got, (void*)0);
  CloseHandle(h);
  return ok ? (int)got : -1;
}

/* The secret: 64 hexadecimal digits. Setup and the bridge create the file; everybody else only reads it. */
static int auth_secret(char secret[65]) {
  WCHAR path[400];
  BYTE raw[100];
  DWORD n = ExpandEnvironmentStringsW(L"%YTM_TOKEN_FILE%", path, 400); /* for tests; stays as it is when there is no such variable */
  if (n < 3 || n > 400 || path[0] == L'%') {
    n = ExpandEnvironmentStringsW(L"%APPDATA%\\Rainmeter\\.bridge_token", path, 400);
    if (n < 3 || n > 400) return 0;
  }
  int len = read_small_file(path, raw, (int)sizeof(raw));
  int at = (len >= 3 && raw[0] == 0xEF && raw[1] == 0xBB && raw[2] == 0xBF) ? 3 : 0;
  while (len > at && (raw[len - 1] == '\n' || raw[len - 1] == '\r' || raw[len - 1] == ' ')) len--;
  if (len - at != 64 || !is_hex((const char*)raw + at, 64)) return 0;
  for (int i = 0; i < 64; i++) secret[i] = (char)raw[at + i];
  secret[64] = 0;
  return 1;
}

static int random_hex32(char out[33]) {
  BYTE r[16];
  if (!SystemFunction036(r, 16)) return 0; /* RtlGenRandom */
  to_hex(r, 16, out);
  return 1;
}

static void request_mac(const char* secret, const char* kind, const char* method, const char* target, const char* sec, const char* nonce, char hex[65]) {
  Mac m;
  mac_start(&m, secret);
  mac_add(&m, kind);
  mac_add(&m, "\n");
  mac_add(&m, method);
  mac_add(&m, "\n");
  mac_add(&m, target);
  mac_add(&m, "\n");
  mac_add(&m, sec);
  mac_add(&m, "\n");
  mac_add(&m, nonce);
  mac_end(&m, hex);
}

static ULONGLONG auth_now_sec(void) {
  FILETIME ft;
  GetSystemTimeAsFileTime(&ft);
  return ((((ULONGLONG)ft.dwHighDateTime) << 32) | (ULONGLONG)ft.dwLowDateTime) / 10000000ULL - 11644473600ULL;
}

static void number_text(ULONGLONG v, char out[24]) {
  char rev[24];
  int n = 0, k = 0;
  do { rev[n++] = (char)('0' + (int)(v % 10ULL)); v /= 10ULL; } while (v > 0);
  while (n > 0) out[k++] = rev[--n];
  out[k] = 0;
}

/* All parts one after another; the length, or 0 when they do not fit */
static int join_text(char* out, int cap, const char* const* part, int parts) {
  int k = 0;
  for (int i = 0; i < parts; i++) {
    for (const char* p = part[i]; *p; p++) {
      if (k >= cap - 1) return 0;
      out[k++] = *p;
    }
  }
  out[k] = 0;
  return k;
}

/* The value of the header X-YTM-Auth for one request; 0 when there is no secret */
static int sign_request(const char* kind, const char* method, const char* target, char out[AUTH_HEADER_CAP]) {
  char secret[65], sec[24], nonce[33], hex[65];
  if (!auth_secret(secret) || !random_hex32(nonce)) return 0;
  number_text(auth_now_sec(), sec);
  request_mac(secret, kind, method, target, sec, nonce, hex);
  const char* part[5];
  part[0] = sec; part[1] = ":"; part[2] = nonce; part[3] = ":"; part[4] = hex;
  return join_text(out, AUTH_HEADER_CAP, part, 5) > 0;
}

/* A whole signed POST to the bridge, ready to send; its length, or 0 */
static int bridge_request(const char* target, int port, char* out, int cap) {
  char sig[AUTH_HEADER_CAP], number[24];
  if (!sign_request("ctl", "POST", target, sig)) return 0;
  number_text((ULONGLONG)port, number);
  const char* part[7];
  part[0] = "POST "; part[1] = target; part[2] = " HTTP/1.1\r\nHost: 127.0.0.1:"; part[3] = number;
  part[4] = "\r\nX-YTM-Auth: "; part[5] = sig; part[6] = "\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
  return join_text(out, cap, part, 7);
}
