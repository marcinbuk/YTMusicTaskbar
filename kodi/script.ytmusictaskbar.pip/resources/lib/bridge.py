# -*- coding: utf-8 -*-
"""The YTMusicTaskbar widget on the same PC. Its background program, the bridge, knows
the next episode and what is loading: it leaves both in small files in the user's own
folder, and starts the next episode when it gets a request that is signed with the
user's secret (the same rules as in bridge/ytm_auth.mjs). Without the widget there are
no such files, and the add-on works on its own."""
import binascii
import hashlib
import hmac
import io
import math
import os
import re
import socket
import stat
import time

BRIDGE_PORT = 26539
NEXT_FILE = 'ytm_kodi_pip_next.txt'        # "1", then the name of the next episode
STATUS_FILE = 'ytm_kodi_pip_status.txt'    # title, details, the time until which it counts
MAX_FILE = 4096         # bytes; the bridge writes a line or two
MAX_ANSWER = 4096       # bytes
ANSWER_WITHIN = 3.5     # seconds for the whole request, however slowly the answer comes
MAX_SWITCHING = 300.0   # seconds; the bridge gives an episode 150 to start


def _data_file(name):
    appdata = os.environ.get('APPDATA')
    return os.path.join(appdata, 'Rainmeter', name) if appdata else ''


def _read(path, max_age=None, now=None):
    """The text of a small regular file, or '' (missing, too old, too big, a link)."""
    try:
        info = os.lstat(path)
        if not stat.S_ISREG(info.st_mode) or info.st_size > MAX_FILE:
            return ''
        if max_age is not None and (time.time() if now is None else now) - info.st_mtime > max_age:
            return ''
        with io.open(path, 'rb') as handle:
            return handle.read(MAX_FILE).decode('utf-8')
    except (IOError, OSError, ValueError):
        return ''


def _lines(name, max_age, now):
    return [line.strip() for line in _read(_data_file(name), max_age, now).split('\n')]


def next_episode(now):
    """(is there a next episode, its name)"""
    lines = _lines(NEXT_FILE, 7200.0, now) + ['']
    return (True, lines[1]) if lines[0] == '1' else (False, '')


def loading_status(now):
    """(title, details, deadline) while the bridge is loading another video, else None"""
    lines = _lines(STATUS_FILE, 150.0, now) + ['', '']
    try:
        deadline = float(lines[2])
    except ValueError:
        return None
    if not is_deadline(deadline, now):
        return None
    return (lines[0], lines[1], deadline)


def is_deadline(deadline, now):
    return math.isfinite(deadline) and now < deadline <= now + MAX_SWITCHING


def forget_loading_status():
    try:
        os.remove(_data_file(STATUS_FILE))
    except OSError:
        pass


def _signature(method, target):
    secret = _read(os.environ.get('YTM_TOKEN_FILE') or _data_file('.bridge_token')).strip()
    if not re.match(r'^[0-9a-f]{64}\Z', secret):
        return ''
    second = str(int(time.time()))
    nonce = binascii.hexlify(os.urandom(16)).decode('ascii')
    text = '\n'.join(('ctl', method, target, second, nonce))
    mac = hmac.new(secret.encode('ascii'), text.encode('ascii'), hashlib.sha256).hexdigest()
    return ':'.join((second, nonce, mac))


def post(target, port=BRIDGE_PORT):
    """The answer of the bridge to a signed request: (status, text), or (0, '').

    One direct connection to this PC: no proxy, no redirects, and an end to how much is
    read and how long it takes, because any program can wait on that port."""
    signature = _signature('POST', target)
    if not signature:
        return (0, '')
    end = time.time() + ANSWER_WITHIN
    data = b''
    try:
        conn = socket.create_connection(('127.0.0.1', port), timeout=ANSWER_WITHIN)
        try:
            # HTTP/1.0: the answer ends with the connection
            conn.sendall(('POST %s HTTP/1.0\r\nHost: 127.0.0.1:%d\r\nX-YTM-Auth: %s\r\n'
                          'Content-Length: 0\r\n\r\n' % (target, port, signature)).encode('ascii'))
            while len(data) < MAX_ANSWER:
                left = end - time.time()
                if left <= 0:
                    return (0, '')
                conn.settimeout(left)
                part = conn.recv(1024)
                if not part:
                    break
                data += part
        finally:
            conn.close()
    except (IOError, OSError):
        return (0, '')
    head, _, body = data.partition(b'\r\n\r\n')
    status = re.match(br'HTTP/1\.[01] (\d{3})\b', head)
    return (int(status.group(1)) if status else 0, body.decode('utf-8', 'ignore').strip())


def request_next_episode(port=BRIDGE_PORT):
    """True when the bridge starts the next episode"""
    return post('/kodi/next', port) in ((200, 'OK'), (200, 'debounced'))
