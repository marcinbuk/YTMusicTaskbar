# -*- coding: utf-8 -*-
"""Background service of "Obraz w obrazie (PiP)".

Like picture-in-picture in Chrome: the shortcut (Ctrl+Alt+P by default, in any
program) turns Kodi's own window into a small borderless window with just the
video, above other programs. Because it is Kodi's window and not a copy of it,
the video is shown once and keeps playing whatever else you do.

The mouse is read from Windows by this service: buttons appear while the mouse
is over the window, dragging the picture moves it, dragging an edge or corner
resizes it, a double click or the expand button brings Kodi back. Kodi's own
mouse pointer is switched off meanwhile, so the normal Windows cursor is used
and clicks never take the focus from the program you are working in."""
import io
import json
import os
import re
import tempfile
import threading
import time
import urllib.request
from collections import deque
from datetime import datetime, timedelta

import xbmc
import xbmcgui
import xbmcvfs

from resources.lib import controls, geometry, keymap
from resources.lib.common import (CORNERS, HOME, HOTKEYS, PROFILE_DIR, PROP_ACTIVE,
                                  PROP_CONTROLS, PROP_HAS_NEXT, PROP_HOTRELOAD,
                                  PROP_LOADING, PROP_LOADING_SUB, PROP_REQUEST,
                                  PROP_SERVICE, PROP_SWITCHING, SIZE_FRACTIONS,
                                  ADDON_ID, Settings, cond, execute, log, notify)
from resources.lib.controls import (BTN_BACK10, BTN_CLOSE, BTN_FWD10, BTN_MUTE,
                                    BTN_NEXT, BTN_PLAY, BTN_RESTORE, SEEK_BAR,
                                    ZONES, ZONES_NO_NEXT)

IS_WINDOWS = os.name == 'nt'

PROP_DIALOG = ADDON_ID + '.dialog'   # set by the PiP window itself (onload/onunload)
PROP_HOVER = ADDON_ID + '.hover'     # id of the button under the mouse
PROP_VOLUME = ADDON_ID + '.volume'   # '1' shows the volume bar for a moment
OLD_FILES = ('overlay-window.json', 'window.json')   # left by versions 3.0.x
STATE_FILE = 'okienko.json'          # remembered position and size of the PiP window
REPAIR_FILE = 'naprawa.json'         # Kodi's normal window while PiP is on (crash recovery)
SWITCH_STATUS_FILE = os.path.join(tempfile.gettempdir(), 'ytm_kodi_pip_status.txt')
NEXT_FLAG_FILE = os.path.join(tempfile.gettempdir(), 'ytm_kodi_pip_next.txt')
BRIDGE_NEXT_URL = 'http://127.0.0.1:26539/kodi/next'

SHOW_BUTTONS_FOR = 2.5    # seconds without mouse movement before the buttons fade out
REVEAL_ON_START = 2.0     # buttons shown briefly when the PiP window opens
DRAG_THRESHOLD = 4        # pixels before a press on the video becomes a drag
RESIZE_INTERVAL = 0.03    # seconds between resizes while dragging an edge
SHOW_VOLUME_FOR = 1.5    # seconds the volume bar stays after a change
STALL_AFTER = 15.0       # seconds without progress (not paused, not buffering) -> back to Kodi
BUFFERING_LIMIT = 60.0   # seconds of buffering -> back to Kodi
# Kodi windows that wait for an answer: yes/no, OK, select, progress, text viewer.
# The PiP window covers them, so Kodi comes back when one opens.
ATTENTION_DIALOGS = (10100, 12002, 12000, 10147)
PYTHON_WINDOWS = range(13000, 13100)   # add-on dialogs (ours is one of them)

S_NO_VIDEO, S_WINDOWS_ONLY, S_SHRINK_FAILED, S_HOTKEY_TAKEN = 30300, 30301, 30302, 30303
S_STALLED, S_ATTENTION, S_GPU_RESET = 30305, 30306, 30307

# Kodi logs this line at startup and each time Windows resets the graphics driver
GPU_CREATED = 'DeviceResources::CreateDeviceResources: device is created'
GPU_RESET_WITHIN = 15    # seconds


def _number(text):
    match = re.search(r'\d+(?:\.\d+)?', text or '')
    return float(match.group(0)) if match else 0.0


def _digits(text):
    digits = re.sub(r'\D', '', text or '')
    return int(digits) if digits else 0


def gpu_was_reset(path=None, now=None):
    """True if Kodi had to create its graphics device again just now."""
    path = path or xbmcvfs.translatePath('special://logpath/kodi.log')
    since = (now or datetime.now()) - timedelta(seconds=GPU_RESET_WITHIN)
    try:
        with io.open(path, 'rb') as handle:
            handle.seek(0, os.SEEK_END)
            handle.seek(max(0, handle.tell() - 512 * 1024))
            tail = handle.read().decode('utf-8', 'replace')
    except (IOError, OSError):
        return False
    # the timestamps sort as text
    since = since.strftime('%Y-%m-%d %H:%M:%S')
    return any(GPU_CREATED in line and line[:19] >= since for line in tail.splitlines())


class _Monitor(xbmc.Monitor):
    def __init__(self, controller):
        super(_Monitor, self).__init__()
        self.controller = controller

    def onSettingsChanged(self):
        self.controller.settings_changed = True


class _Player(xbmc.Player):
    def __init__(self, controller):
        super(_Player, self).__init__()
        self.controller = controller

    def onAVStarted(self):
        self.controller.events.append('started')

    def onPlayBackStopped(self):
        self.controller.events.append('stopped')

    def onPlayBackError(self):
        self.controller.events.append('stopped')

    def onPlayBackEnded(self):
        self.controller.events.append('ended')


class Drag(object):
    def __init__(self, kind, zone, point, rect):
        # 'press' (a button or the seek bar), 'pending' (pressed on the picture,
        # not moved yet), 'move' or 'resize'
        self.kind = kind
        self.zone = zone
        self.start_point = point
        self.start_rect = rect
        self.last_rect = rect
        self.last_apply = 0.0
        self.sizemove = False


class Session(object):
    """One PiP period: what to put back afterwards and the mouse state."""

    def __init__(self, hwnd, windowed, was_fullscreen, was_maximized, aspect, rect):
        self.hwnd = hwnd
        self.windowed = windowed            # Kodi's normal window (style, size, position)
        self.was_fullscreen = was_fullscreen
        self.was_maximized = was_maximized
        self.mouse_was_on = False           # Kodi's own mouse pointer before PiP
        self.aspect = aspect
        self.rect = rect
        self.drag = None
        self.button_was_down = False
        self.last_point = None
        self.last_motion = 0.0
        self.reveal_until = 0.0
        self.last_click = 0.0
        self.last_click_point = (0, 0)
        self.volume_until = 0.0
        self.next_check = 0.0
        self.next_topmost = 0.0
        self.ended_at = None
        self.aspect_check_at = None
        self.dialog_seen = False
        self.dialog_reopened = False
        self.last_dialog_reopen = 0.0
        self.switch_stopped = False
        self.attention = ''                 # condition: another Kodi window needs you
        self.next_watch = 0.0
        self.last_time = None               # playback position at the last check
        self.stall_since = None
        self.buffering_since = None


def _jsonrpc(method, **params):
    request = {'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params}
    try:
        return json.loads(xbmc.executeJSONRPC(json.dumps(request))).get('result')
    except (ValueError, TypeError, AttributeError):
        return None


def kodi_mouse_enabled():
    result = _jsonrpc('Settings.GetSettingValue', setting='input.enablemouse')
    return bool(result.get('value')) if isinstance(result, dict) else None


def set_kodi_mouse(enabled):
    _jsonrpc('Settings.SetSettingValue', setting='input.enablemouse', value=bool(enabled))


class PipController(object):

    def __init__(self, backend):
        self.backend = backend
        self.settings = Settings()
        self.settings_changed = False
        self.monitor = _Monitor(self)
        self.player = _Player(self)
        self.session = None
        self.dialog = None
        self.dialog_id = None               # Kodi's window id of the dialog
        self.commands = deque()
        self.events = deque()
        self.busy = False
        self.controls_on = False
        self.hover = None
        self.has_next = False
        self.next_ep_label = ''
        self._last_next_click = 0.0
        self.bridge_next_url = BRIDGE_NEXT_URL
        self.hotkey_ok = False
        self.memo = self._load(STATE_FILE)
        self.repair = self._load(REPAIR_FILE)
        self.pending_fullscreen = None
        self.kodi_hwnd = None
        self.next_hwnd_refresh = 0.0
        self.kodi_was_foreground = False
        self.left_kodi_at = None
        self.next_repair_check = 0.0
        self.next_heartbeat = 0.0
        self._layout = self._layout_key()

    # ---- main loop -----------------------------------------------------------------
    def run(self):
        log('service started (%s)' % ('window control ready' if self.backend
                                      else 'no window control on this system'))
        self.apply_settings(first=True)
        try:
            while not self.monitor.abortRequested():
                delay = self.tick()
                if self.monitor.waitForAbort(delay):
                    break
        finally:
            self.shutdown()

    def tick(self):
        now = time.time()
        if now >= self.next_heartbeat:
            HOME.setProperty(PROP_SERVICE, '%d' % int(now))
            self.next_heartbeat = now + 2.0
        if self.settings_changed:
            self.settings_changed = False
            self.apply_settings()
        req = HOME.getProperty(PROP_REQUEST)
        if req:
            HOME.clearProperty(PROP_REQUEST)
            self.queue(req if req in ('toggle', 'enter', 'restore', 'close') else 'toggle')
        if self.backend is not None and self.hotkey_ok and self.backend.poll_hotkey():
            self.queue('toggle')
        while self.events:
            self.handle_event(self.events.popleft(), now)
        while self.commands:
            self.handle_command(self.commands.popleft())
        if self.session is not None:
            return self.tick_session(now)
        self.tick_idle(now)
        return 0.1

    def shutdown(self):
        # Kodi is closing or the add-on is being updated. Changing Kodi's window
        # now could hold up Kodi, so it is left as it is; the next start of the
        # service puts it back (see recover()).
        self.abandon_dialog()
        if self.backend is not None:
            try:
                self.backend.unregister_hotkey()
            except Exception:
                pass
        for prop in (PROP_ACTIVE, PROP_CONTROLS, PROP_HAS_NEXT, PROP_SERVICE, PROP_REQUEST,
                     PROP_HOVER, PROP_VOLUME, PROP_SWITCHING, PROP_LOADING, PROP_LOADING_SUB):
            HOME.clearProperty(prop)
        log('service stopped')

    # ---- what the buttons and keys do -------------------------------------------------
    def queue(self, command):
        self.commands.append(command)

    def press_button(self, button):
        if button == BTN_RESTORE:
            self.queue('restore')
        elif button == BTN_CLOSE:
            self.queue('close')
        elif button == BTN_PLAY:
            execute('PlayerControl(Play)')
        elif button == BTN_BACK10:
            execute('Seek(-10)')
        elif button == BTN_FWD10:
            execute('Seek(10)')
        elif button == BTN_NEXT:
            self.trigger_next_episode()
        elif button == BTN_MUTE:
            execute('Action(Mute)')
            self.show_volume()

    def _read_next_flag(self, now):
        try:
            st = os.stat(NEXT_FLAG_FILE)
            if now - st.st_mtime > 7200.0:
                return (False, '')
            with io.open(NEXT_FLAG_FILE, 'r', encoding='utf-8') as handle:
                lines = [line.strip() for line in handle.read().splitlines()]
            if lines and lines[0] == '1':
                return (True, lines[1] if len(lines) > 1 else '')
        except (IOError, OSError):
            pass
        return (False, '')

    def _sync_has_next(self, now=None):
        t = now if now is not None else time.time()
        has_pl = False
        try:
            pl = xbmc.PlayList(xbmc.PLAYLIST_VIDEO)
            pos = pl.getposition()
            has_pl = pl.size() > 1 and 0 <= pos < pl.size() - 1
        except Exception:
            has_pl = False
        flag_has, flag_label = self._read_next_flag(t)
        nxt = bool((has_pl or flag_has) and not self._switching_active(t))
        self.next_ep_label = flag_label
        if nxt != self.has_next:
            self.has_next = nxt
            if nxt:
                HOME.setProperty(PROP_HAS_NEXT, '1')
            else:
                HOME.clearProperty(PROP_HAS_NEXT)
                if self.hover == BTN_NEXT:
                    self.set_hover(None)
        return nxt

    def trigger_next_episode(self):
        now = time.time()
        if not self.has_next or now - self._last_next_click < 1.5:
            return
        self._last_next_click = now
        label = self.next_ep_label or 'Next episode'
        HOME.setProperty(PROP_SWITCHING, '%d' % int(now + 150))
        HOME.setProperty(PROP_LOADING, label)
        HOME.setProperty(PROP_LOADING_SUB, 'Finding sources in Elementum…')
        self.has_next = False
        HOME.clearProperty(PROP_HAS_NEXT)
        self.set_hover(None)
        threading.Thread(target=self._request_next_episode, daemon=True).start()

    def _request_next_episode(self):
        url = self.bridge_next_url
        if url:
            try:
                req = urllib.request.Request(url, headers={'X-YTM-Bridge': '1'})
                with urllib.request.urlopen(req, timeout=3.5) as resp:
                    body = resp.read().decode('utf-8', 'ignore').strip()
                    if resp.status == 200 and body in ('OK', 'debounced'):
                        log('next episode triggered from PiP via bridge')
                        return
            except Exception as error:
                log('bridge /kodi/next unavailable, falling back to PlayerControl(Next): %r' % error)
        execute('PlayerControl(Next)')

    def change_volume(self, up):
        execute('Action(VolumeUp)' if up else 'Action(VolumeDown)')
        self.show_volume()

    def seek_to(self, percent):
        execute('PlayerControl(SeekPercentage(%.2f))' % max(0.0, min(100.0, percent)))

    def show_volume(self):
        if self.session is not None:
            self.session.volume_until = time.time() + SHOW_VOLUME_FOR
            HOME.setProperty(PROP_VOLUME, '1')

    # ---- settings, shortcut ---------------------------------------------------------
    def _layout_key(self):
        s = self.settings
        return (s.corner, s.size, s.margin)

    def apply_settings(self, first=False):
        self.settings.load()
        layout = self._layout_key()
        if layout != self._layout:
            # a new corner or size in the settings wins over the remembered place
            self._layout = layout
            self.memo = None
            self._remove(STATE_FILE)
        try:
            if keymap.write_keymap(self.settings.hotkey):
                execute('Action(reloadkeymaps)')
        except (IOError, OSError) as error:
            log('could not write the keymap: %r' % error, xbmc.LOGWARNING)
        self.register_hotkey()
        if first:
            for name in OLD_FILES:
                self._remove(name)
            self.recover()

    def register_hotkey(self):
        backend = self.backend
        if backend is None:
            return
        backend.unregister_hotkey()
        self.hotkey_ok = False
        hotkey = HOTKEYS[self.settings.hotkey]
        if hotkey is None or not self.settings.hotkey_global:
            return
        # an older copy of the service (just updated) may hold it for a moment
        for _attempt in range(8):
            if backend.register_hotkey(hotkey[2], hotkey[3]):
                self.hotkey_ok = True
                log('system-wide shortcut registered')
                return
            if self.monitor.waitForAbort(0.4):
                return
        log('the shortcut is already used by another program', xbmc.LOGWARNING)
        notify(S_HOTKEY_TAKEN, 6000)

    # ---- events and commands --------------------------------------------------------
    def _read_switch_file(self, now):
        try:
            st = os.stat(SWITCH_STATUS_FILE)
            if now - st.st_mtime > 150.0:
                return None
            with io.open(SWITCH_STATUS_FILE, 'r', encoding='utf-8') as handle:
                lines = [line.strip() for line in handle.read().splitlines()]
            deadline = float(lines[2]) if len(lines) > 2 and lines[2] else 0.0
            if deadline > now:
                return (lines[0] if lines else '', lines[1] if len(lines) > 1 else '', deadline)
        except (IOError, OSError, ValueError):
            pass
        return None

    def _switching_active(self, now=None):
        t = now if now is not None else time.time()
        raw = HOME.getProperty(PROP_SWITCHING)
        if raw:
            try:
                if t < float(raw):
                    return True
            except ValueError:
                pass
            self._clear_switching()
            return False
        info = self._read_switch_file(t)
        if info:
            title, sub, deadline = info
            HOME.setProperty(PROP_SWITCHING, '%d' % int(deadline))
            if title:
                HOME.setProperty(PROP_LOADING, title)
            if sub:
                HOME.setProperty(PROP_LOADING_SUB, sub)
            return True
        return False

    def _clear_switching(self):
        HOME.clearProperty(PROP_SWITCHING)
        HOME.clearProperty(PROP_LOADING)
        HOME.clearProperty(PROP_LOADING_SUB)
        try:
            os.remove(SWITCH_STATUS_FILE)
        except OSError:
            pass
        if self.session is not None:
            self.session.switch_stopped = False

    def _sync_loading_status(self, now):
        info = self._read_switch_file(now)
        if not info:
            return
        title, sub, _deadline = info
        if title:
            HOME.setProperty(PROP_LOADING, title)
        if sub:
            HOME.setProperty(PROP_LOADING_SUB, sub)

    def handle_event(self, event, now):
        session = self.session
        if session is None:
            if event == 'started':
                self._clear_switching()
            return
        if event == 'started':           # next video (playlist, next episode)
            self._clear_switching()
            session.ended_at = None
            session.stall_since = session.buffering_since = None
            session.last_time = None
            session.dialog_reopened = False
            session.aspect_check_at = now + 0.8
            execute('Dialog.Close(videoosd,true)')
            execute('Dialog.Close(fullscreeninfo,true)')
            if not cond('Window.IsActive(fullscreenvideo)'):
                execute('ActivateWindow(fullscreenvideo)')
            if not HOME.getProperty(PROP_DIALOG):
                session.last_dialog_reopen = now
                self.open_dialog()
            self._sync_has_next(now)
        elif event == 'stopped':
            if self._switching_active(now):
                session.switch_stopped = True
                session.ended_at = None
                session.stall_since = session.buffering_since = None
                session.last_time = None
                session.dialog_reopened = False
                log('video stopped while switching episodes, keeping PiP open')
            else:
                self.leave('auto')
        elif event == 'ended':
            if self._switching_active(now):
                session.switch_stopped = True
                session.ended_at = None
            else:
                has_next = False
                try:
                    pl = xbmc.PlayList(xbmc.PLAYLIST_VIDEO)
                    pos = pl.getposition()
                    has_next = pl.size() > 1 and 0 <= pos < pl.size() - 1
                except Exception:
                    has_next = False
                if has_next:
                    HOME.setProperty(PROP_SWITCHING, '%d' % int(now + 150))
                    if not HOME.getProperty(PROP_LOADING):
                        HOME.setProperty(PROP_LOADING, 'Next episode')
                    HOME.setProperty(PROP_LOADING_SUB, 'Loading next episode…')
                    session.switch_stopped = True
                    session.ended_at = None
                    session.stall_since = session.buffering_since = None
                    session.last_time = None
                    session.dialog_reopened = False
                    log('episode ended with next playlist item, keeping PiP open')
                else:
                    session.ended_at = now       # wait a moment: the next item may follow

    def handle_command(self, command):
        if self.busy:
            return
        if command == 'toggle':
            if self.session is not None:
                self._clear_switching()
                self.leave('front')
            else:
                self.enter()
        elif command == 'enter':
            if self.session is None:
                self.enter()
        elif command == 'auto':
            if self.session is None:
                self.enter(auto=True)
        elif command == 'restore':
            if self.session is not None:
                self._clear_switching()
                self.leave('front')
        elif command == 'close':
            if self.session is not None:
                self._clear_switching()
                if cond('Player.HasVideo') and not cond('Player.Paused'):
                    execute('PlayerControl(Play)')   # pause, like closing PiP in Chrome
                self.leave('minimize')

    # ---- turning PiP on --------------------------------------------------------------
    def enter(self, auto=False):
        backend = self.backend
        if backend is None:
            if not auto:
                notify(S_WINDOWS_ONLY)
            return
        if not cond('Player.HasVideo'):
            if not auto:
                notify(S_NO_VIDEO)
            return
        hwnd = backend.find_kodi_window()
        if not hwnd:
            log('Kodi window not found', xbmc.LOGWARNING)
            return
        self.busy = True
        try:
            self._enter(hwnd, auto)
        except Exception as error:  # never leave Kodi half-changed
            log('could not turn PiP on: %r' % error, xbmc.LOGERROR)
            if self.session is not None:
                self.busy = False
                self.leave('front')
        finally:
            self.busy = False

    def _windowed_kodi(self):
        hwnd = self.backend.find_kodi_window()
        return hwnd if hwnd and self.backend.has_caption(hwnd) else None

    def _enter(self, hwnd, auto):
        backend = self.backend
        minimized = backend.is_minimized(hwnd)
        actually_fullscreen = (not minimized) and (not backend.has_caption(hwnd))
        was_fullscreen = actually_fullscreen or (self.pending_fullscreen == hwnd)
        if self.pending_fullscreen == hwnd:
            self.pending_fullscreen = None
        was_maximized = False
        if actually_fullscreen:
            execute('Action(ToggleFullScreen)')
            if not self.wait_until(lambda: self._windowed_kodi() is not None, 5.0):
                log('Kodi did not switch to a window', xbmc.LOGWARNING)
                notify(S_SHRINK_FAILED)
                return
            hwnd = self._windowed_kodi() or hwnd
            self.sleep(0.4)   # let Kodi finish placing its window first
        elif not minimized and backend.is_maximized(hwnd):
            was_maximized = True
            backend.show_noactivate(hwnd)
            self.sleep(0.3)
        windowed = backend.snapshot(hwnd)
        if minimized and windowed.get('maximized'):
            was_maximized = True

        # Kodi itself shows the video (the PiP window covers the rest)
        execute('Dialog.Close(videoosd,true)')
        execute('Dialog.Close(fullscreeninfo,true)')
        if not cond('Window.IsActive(fullscreenvideo)'):
            execute('ActivateWindow(fullscreenvideo)')
            self.wait_until(lambda: cond('Window.IsActive(fullscreenvideo)'), 2.0)

        aspect = self.video_aspect()
        ref_rect = windowed['normal'] if minimized else None
        rect = self.start_rect(hwnd, aspect, ref_rect=ref_rect)
        mouse_was_on = kodi_mouse_enabled() is True
        self._save(REPAIR_FILE, {'windowed': windowed, 'was_fullscreen': was_fullscreen,
                                 'was_maximized': was_maximized, 'mouse': mouse_was_on})
        self.repair = None   # this session restores the window itself
        if minimized:
            backend.restore_to_rect_noactivate(hwnd, rect)
            self.wait_until(lambda: not backend.is_minimized(hwnd), 2.0)
        backend.make_pip(hwnd, windowed['style'], windowed['exstyle'], rect,
                         self.settings.rounded)
        session = Session(hwnd, windowed, was_fullscreen, was_maximized, aspect, rect)
        session.mouse_was_on = mouse_was_on
        session.reveal_until = time.time() + REVEAL_ON_START
        self.session = session
        if mouse_was_on:
            set_kodi_mouse(False)   # normal Windows cursor instead of Kodi's pointer
        HOME.setProperty(PROP_ACTIVE, '1')
        self._sync_has_next()
        self.open_dialog()
        log('PiP on (%s, %dx%d)' % ('automatic' if auto else 'shortcut',
                                   geometry.width(rect), geometry.height(rect)))

    def video_aspect(self, wait=True):
        aspect = 0.0
        for _attempt in range(15 if wait else 1):
            aspect = _number(xbmc.getInfoLabel('Player.Process(videodar)'))
            if 0.3 < aspect < 4.0:
                break
            w = _digits(xbmc.getInfoLabel('Player.Process(videowidth)'))
            h = _digits(xbmc.getInfoLabel('Player.Process(videoheight)'))
            if w > 0 and h > 0:
                aspect = float(w) / h
                break
            if not wait or self.monitor.waitForAbort(0.1):
                break
        if not 0.3 < aspect < 4.0:
            aspect = 16 / 9.0
        return min(max(aspect, 0.5), 2.5)

    def start_rect(self, hwnd, aspect, ref_rect=None):
        backend = self.backend
        work, _monitor = backend.work_area(rect=ref_rect) if ref_rect is not None else backend.work_area(hwnd)
        scale = backend.dpi_scale(hwnd)
        min_w, max_w, max_h = geometry.limits(work, scale)
        max_h = min(max_h, 0.6 * geometry.height(work))
        if self.settings.remember and self.memo:
            w, h = geometry.fit(self.memo.get('wfrac', 0.25) * geometry.width(work), aspect,
                                min_w, max_w, max_h)
            return geometry.rect_from_anchor(work, self.memo, w, h)
        w, h = geometry.initial_size(work, aspect, SIZE_FRACTIONS[self.settings.size], scale)
        margin = int(round(self.settings.margin * scale))
        corner = geometry.corner_rect(work, CORNERS[self.settings.corner], w, h, margin)
        return geometry.clamp_into(corner, work)

    # ---- turning PiP off -------------------------------------------------------------
    def leave(self, mode):
        """mode: 'front' (Kodi back to normal and in front), 'minimize' (normal size,
        but on the taskbar), 'auto' (front if Kodi is the active window, else
        minimize) or 'abandon' (Kodi already went full screen by itself)."""
        session = self.session
        if session is None:
            return
        if self.monitor.abortRequested():
            return   # Kodi is stopping this script, see shutdown()
        backend = self.backend
        self.busy = True
        try:
            self.close_dialog()
            self.wait_until(lambda: not HOME.getProperty(PROP_DIALOG), 0.6)
            if session.mouse_was_on:
                set_kodi_mouse(True)
            hwnd = session.hwnd
            if session.drag is not None and session.drag.sizemove:
                backend.end_sizemove(hwnd)
            session.drag = None
            if not backend.is_window(hwnd):
                return
            if mode == 'abandon':
                backend.release_noactivate(hwnd)
                backend.drop_topmost(hwnd)
                # Kodi now remembers the small size for windowed mode; fix it later
                self.repair = self._load(REPAIR_FILE)
                if self.repair:
                    self.repair['mouse'] = False   # already switched back on
                return
            front = mode == 'front' or (mode == 'auto' and backend.foreground() == hwnd)
            if front:
                backend.restore(hwnd, session.windowed, keep_topmost=session.windowed.get('topmost'))
                self.sleep(0.2)
                if not cond('Player.HasVideo') and cond('Window.IsActive(fullscreenvideo)'):
                    execute('Action(FullScreen)')   # nothing plays any more: back to the menus
                if backend.is_minimized(hwnd):
                    backend.unminimize(hwnd)
                    self.sleep(0.2)
                if session.was_fullscreen:
                    execute('Action(ToggleFullScreen)')
                    self.wait_until(lambda: not backend.has_caption(hwnd), 4.0)
                elif session.was_maximized:
                    backend.maximize(hwnd)
                backend.activate(hwnd)
            else:
                # Minimize first while still at PiP size so restoring the normal rect never flashes fullscreen.
                backend.minimize(hwnd)
                self.wait_until(lambda: backend.is_minimized(hwnd), 0.5)
                backend.restore(hwnd, session.windowed, keep_topmost=session.windowed.get('topmost'))
                if not cond('Player.HasVideo') and cond('Window.IsActive(fullscreenvideo)'):
                    execute('Action(FullScreen)')   # nothing plays any more: back to the menus
                if session.was_fullscreen:
                    self.pending_fullscreen = hwnd   # full screen again when reopened
            self._remove(REPAIR_FILE)
        except Exception as error:
            log('could not turn PiP off cleanly: %r' % error, xbmc.LOGERROR)
        finally:
            self._clear_switching()
            self.session = None
            self.set_controls(False)
            self.set_hover(None)
            self.has_next = False
            HOME.clearProperty(PROP_HAS_NEXT)
            HOME.clearProperty(PROP_VOLUME)
            HOME.clearProperty(PROP_ACTIVE)
            self.busy = False
            log('PiP off (%s)' % mode)

    # ---- while PiP is on -------------------------------------------------------------
    def tick_session(self, now):
        session = self.session
        backend = self.backend
        if not backend.is_window(session.hwnd):
            self.session = None
            self.close_dialog()
            HOME.clearProperty(PROP_ACTIVE)
            return 0.1
        if session.ended_at is not None and now - session.ended_at > 1.5:
            if self._switching_active(now):
                session.ended_at = None
            else:
                session.ended_at = None
                if not cond('Player.HasVideo'):
                    self.leave('auto')
                    return 0.1
        if session.aspect_check_at is not None and now >= session.aspect_check_at:
            session.aspect_check_at = None
            self.update_aspect()
        if session.volume_until and now >= session.volume_until:
            session.volume_until = 0.0
            HOME.clearProperty(PROP_VOLUME)
        if session.drag is None and now >= session.next_check:
            session.next_check = now + 0.3
            if not self.check_session():
                return 0.1
        if session.drag is None and now >= session.next_watch:
            session.next_watch = now + 1.0
            if not self.watch_playback(now):
                return 0.1
        delay = self.handle_mouse(now)
        if now >= session.next_topmost:
            session.next_topmost = now + 1.0
            if session.drag is None and not backend.is_minimized(session.hwnd) \
                    and not backend.is_topmost(session.hwnd):
                backend.set_topmost(session.hwnd)
        return delay

    def check_session(self):
        """Notices changes made outside the add-on. Returns False if PiP ended."""
        session = self.session
        backend = self.backend
        hwnd = session.hwnd
        if backend.is_minimized(hwnd):
            return True   # e.g. Win+D; it comes back as it was
        if backend.has_caption(hwnd):
            self.leave('abandon')
            return False
        rect = backend.get_rect(hwnd)
        _work, monitor = backend.work_area(hwnd)
        if geometry.width(rect) >= geometry.width(monitor) and \
                geometry.height(rect) >= geometry.height(monitor):
            self.leave('abandon')   # back to full screen, e.g. with the \ key
            return False
        switching = self._switching_active()
        self._sync_has_next()
        if not cond('Window.IsActive(fullscreenvideo)'):
            if switching:
                now = time.time()
                if cond('Player.HasVideo'):
                    execute('ActivateWindow(fullscreenvideo)')
                if not HOME.getProperty(PROP_DIALOG) and now - session.last_dialog_reopen >= 0.5:
                    session.last_dialog_reopen = now
                    self.open_dialog()
                return True
            self.leave('auto')      # the video finished or Kodi went to its menus
            return False
        if self.dialog is not None:
            if HOME.getProperty(PROP_DIALOG):
                session.dialog_seen = True
            elif session.dialog_seen or switching:
                session.dialog_seen = False
                if gpu_was_reset():
                    return self.stop_after_gpu_reset()
                now = time.time()
                if switching and now - session.last_dialog_reopen >= 0.5:
                    session.last_dialog_reopen = now
                    self.open_dialog()
                elif not session.dialog_reopened:
                    log('the PiP window contents were closed by Kodi, opening them again')
                    session.dialog_reopened = True
                    session.last_dialog_reopen = now
                    self.open_dialog()
        return True

    def stop_after_gpu_reset(self):
        """After a graphics driver reset Kodi's video renderer is broken, and Kodi
        crashes when its window changes size while the video is still open. So the
        video is stopped first and only then the window goes back to normal.
        Returns False if PiP ended."""
        log('the graphics driver was reset, stopping the video before leaving PiP',
            xbmc.LOGWARNING)
        self.player.stop()
        if not self.wait_until(lambda: not cond('Player.HasVideo'), 10.0):
            log('the video did not stop, the window is left as it is', xbmc.LOGWARNING)
            return True   # onPlayBackStopped ends PiP when it does stop
        self.sleep(0.3)   # let Kodi drop the old renderer
        self.leave('front')
        notify(S_GPU_RESET, 10000)
        return False

    def watch_playback(self, now):
        """The PiP window covers Kodi's own messages, so Kodi comes back when it
        needs you or when the video stops playing by itself (for example the
        stream from the internet broke off). Returns False if PiP ended."""
        session = self.session
        if self._switching_active(now):
            self._sync_loading_status(now)
            session.stall_since = session.buffering_since = None
            session.last_time = None
            if not cond('Player.HasVideo'):
                session.switch_stopped = True
            elif session.switch_stopped:
                self._clear_switching()
                execute('Dialog.Close(videoosd,true)')
                execute('Dialog.Close(fullscreeninfo,true)')
                if not cond('Window.IsActive(fullscreenvideo)'):
                    execute('ActivateWindow(fullscreenvideo)')
                if not HOME.getProperty(PROP_DIALOG):
                    session.last_dialog_reopen = now
                    self.open_dialog()
                session.aspect_check_at = now + 0.8
            return True
        if session.attention and cond(session.attention):
            log('Kodi opened a window that needs an answer, coming back')
            self.leave('front')
            notify(S_ATTENTION, 5000)
            return False
        try:
            position = self.player.getTime()
        except Exception:   # nothing is playing at this moment
            position = None
        if position is None or cond('Player.Paused'):
            session.stall_since = session.buffering_since = None
            session.last_time = position
            return True
        stalled = False
        if cond('Player.Caching'):
            session.stall_since = None
            if session.buffering_since is None:
                session.buffering_since = now
            stalled = now - session.buffering_since >= BUFFERING_LIMIT
        else:
            session.buffering_since = None
            if session.last_time is not None and abs(position - session.last_time) < 0.01:
                if session.stall_since is None:
                    session.stall_since = now
                stalled = now - session.stall_since >= STALL_AFTER
            else:
                session.stall_since = None
        session.last_time = position
        if stalled:
            log('the video stopped playing at %.1f s, coming back to Kodi' % position,
                xbmc.LOGWARNING)
            self.leave('front')
            notify(S_STALLED, 7000)
            return False
        return True

    def update_aspect(self):
        """A new video started inside the PiP window: fit the window to it."""
        session = self.session
        backend = self.backend
        aspect = self.video_aspect(wait=False)
        if abs(aspect - session.aspect) < 0.02 or backend.is_minimized(session.hwnd):
            return
        session.aspect = aspect
        rect = backend.get_rect(session.hwnd)
        work, _monitor = backend.work_area(session.hwnd)
        min_w, max_w, max_h = geometry.limits(work, backend.dpi_scale(session.hwnd))
        w, h = geometry.fit(geometry.width(rect), aspect, min_w, max_w,
                            min(max_h, 0.6 * geometry.height(work)))
        new = geometry.rect_from_anchor(work, geometry.anchor_info(rect, work), w, h)
        backend.move(session.hwnd, new)
        session.rect = new

    def edge_size(self, rect):
        """Width of the band along the edges that resizes the window."""
        return max(10, int(round(min(geometry.width(rect), geometry.height(rect)) * 0.06)))

    def handle_mouse(self, now):
        session = self.session
        backend = self.backend
        hwnd = session.hwnd
        point = backend.cursor_pos()
        rect = backend.get_rect(hwnd)
        down = backend.primary_button_down()
        inside = geometry.contains(rect, point) and backend.root_window_at(point) == hwnd
        if point != session.last_point:
            session.last_point = point
            session.last_motion = now
        zone = None
        if inside:
            active_zones = ZONES if self.has_next else ZONES_NO_NEXT
            zone = geometry.hit_zone(rect, point, self.edge_size(rect),
                                     active_zones if self.controls_on else None)
        drag = session.drag
        if drag is None:
            if down and not session.button_was_down and inside and zone:
                if isinstance(zone, int):            # a button or the seek bar
                    session.drag = Drag('press', zone, point, rect)
                elif zone == 'body':                 # the picture: click or move
                    session.drag = Drag('pending', zone, point, rect)
                else:                                # an edge or a corner: resize
                    session.drag = Drag('resize', zone, point, rect)
                    backend.begin_sizemove(hwnd)
                    session.drag.sizemove = True
        elif down:
            dx, dy = point[0] - drag.start_point[0], point[1] - drag.start_point[1]
            if drag.kind == 'pending' and max(abs(dx), abs(dy)) >= DRAG_THRESHOLD:
                drag.kind = 'move'
                backend.begin_sizemove(hwnd)
                drag.sizemove = True
            if drag.kind == 'move':
                new = geometry.offset(drag.start_rect, dx, dy)
                if new != drag.last_rect:
                    backend.move(hwnd, new)
                    drag.last_rect = new
            elif drag.kind == 'resize' and now - drag.last_apply >= RESIZE_INTERVAL:
                work, _monitor = backend.work_area(rect=drag.start_rect)
                min_w, max_w, max_h = geometry.limits(work, backend.dpi_scale(hwnd))
                new = geometry.resize(drag.start_rect, drag.zone, dx, dy, session.aspect,
                                      min_w, max_w, max_h, bounds=work)
                if new != drag.last_rect:
                    backend.move(hwnd, new)
                    drag.last_rect = new
                drag.last_apply = now
        else:
            self.finish_drag(now, point, rect, zone)
        session.button_was_down = down

        moving = session.drag is not None and session.drag.kind in ('move', 'resize')
        show = moving or now < session.reveal_until or \
            (inside and (down or now - session.last_motion < SHOW_BUTTONS_FOR))
        self.set_controls(show)
        pressed = session.drag.zone if session.drag is not None and \
            session.drag.kind == 'press' else None
        self.set_hover(zone if isinstance(zone, int) and show and pressed in (None, zone)
                       else None)
        if session.drag is not None or down:
            return 0.015
        return 0.04 if inside else 0.08

    def finish_drag(self, now, point, rect, zone):
        session = self.session
        backend = self.backend
        drag, session.drag = session.drag, None
        if drag.kind == 'press':
            if drag.zone == SEEK_BAR:
                if geometry.contains(rect, point):
                    x0, _y0, x1, _y1 = ZONES[SEEK_BAR]
                    fx, _fy = geometry.fraction(rect, point)
                    self.seek_to((fx - x0) / (x1 - x0) * 100.0)
            elif zone == drag.zone:                  # released on the same button
                self.press_button(drag.zone)
            return
        if drag.kind == 'pending':                   # a click on the picture
            limit = backend.double_click_seconds()
            near = max(abs(point[0] - session.last_click_point[0]),
                       abs(point[1] - session.last_click_point[1])) <= 8
            if now - session.last_click <= limit and near:
                session.last_click = 0.0
                self.queue('restore')                # double click: back to Kodi
            else:
                session.last_click = now
                session.last_click_point = point
            return
        final = drag.last_rect
        work, _monitor = backend.work_area(rect=final)
        scale = backend.dpi_scale(session.hwnd)
        if drag.kind == 'move':
            final = geometry.snap(final, work, int(round(self.settings.margin * scale)),
                                  int(round(24 * scale)))
        else:
            final = geometry.clamp_into(final, work)
        if final != drag.last_rect:
            backend.move(session.hwnd, final)
        if drag.sizemove:
            backend.end_sizemove(session.hwnd)
        session.rect = final
        session.last_click = 0.0
        if self.settings.remember:
            self.memo = geometry.anchor_info(final, work)
            self._save(STATE_FILE, self.memo)

    def set_controls(self, show):
        if show != self.controls_on:
            self.controls_on = show
            if show:
                HOME.setProperty(PROP_CONTROLS, '1')
            else:
                HOME.clearProperty(PROP_CONTROLS)

    def set_hover(self, button):
        if button != self.hover:
            self.hover = button
            if button is None:
                HOME.clearProperty(PROP_HOVER)
            else:
                HOME.setProperty(PROP_HOVER, str(button))

    def open_dialog(self):
        self.close_dialog()
        if self.monitor.abortRequested():
            return   # show() would freeze Kodi now, see abandon_dialog()
        try:
            dialog = controls.create(self)
            dialog.show()
            self.dialog = dialog
        except Exception as error:
            log('could not open the PiP window contents: %r' % error, xbmc.LOGERROR)
            self.dialog = None
            return
        own_id = xbmcgui.getCurrentWindowDialogId()
        self.dialog_id = own_id if own_id in PYTHON_WINDOWS else None
        if self.session is not None:
            self.session.attention = self._attention_condition(own_id)

    @staticmethod
    def _attention_condition(own_id):
        ids = list(ATTENTION_DIALOGS)
        if own_id in PYTHON_WINDOWS:   # other add-ons' dialogs too, but not ours
            ids += [i for i in PYTHON_WINDOWS if i != own_id]
        return ' | '.join('Window.IsVisible(%d)' % i for i in ids)

    def abandon_dialog(self):
        """Gets rid of the dialog while Kodi is stopping this script (the add-on
        is being disabled, updated or reloaded, or Kodi is closing).

        Kodi's main thread then waits until the script has ended. Both
        dialog.close() and deleting the dialog object wait for the main thread,
        and they keep Python locked meanwhile, so either of them freezes Kodi for
        good. Do not use them here. Instead Kodi is asked to close the dialog,
        which it does as soon as the script has ended, and the object is kept
        alive on purpose so that Python never deletes it."""
        dialog, self.dialog = self.dialog, None
        if dialog is None:
            return
        dialog.controller = None
        import ctypes   # the PiP window exists on Windows only, so this is there
        ctypes.pythonapi.Py_IncRef(ctypes.py_object(dialog))
        execute('Dialog.Close(%s,true)' % (self.dialog_id or 'all'))

    def close_dialog(self):
        if self.monitor.abortRequested():
            self.abandon_dialog()
            self.set_controls(False)
            return
        dialog, self.dialog = self.dialog, None
        if dialog is not None:
            dialog.controller = None
            try:
                dialog.close()
            except Exception:
                pass
            del dialog
        self.set_controls(False)

    # ---- while PiP is off ------------------------------------------------------------
    def tick_idle(self, now):
        backend = self.backend
        if backend is None or self.busy:
            return
        if now >= self.next_hwnd_refresh or not backend.is_window(self.kodi_hwnd):
            self.kodi_hwnd = backend.find_kodi_window()
            self.next_hwnd_refresh = now + 3.0
        hwnd = self.kodi_hwnd
        if not hwnd:
            return
        if self.pending_fullscreen:
            if self.pending_fullscreen != hwnd or not backend.has_caption(hwnd):
                self.pending_fullscreen = None
            elif backend.foreground() == hwnd and not backend.is_minimized(hwnd):
                self.pending_fullscreen = None
                execute('Action(ToggleFullScreen)')
        if self.repair and now >= self.next_repair_check:
            self.next_repair_check = now + 1.0
            self.recover()
        if self.settings.auto_pip:
            self.watch_focus(now, hwnd)

    def watch_focus(self, now, hwnd):
        """Automatic PiP: video playing in Kodi and you switch to another program."""
        backend = self.backend
        foreground = backend.foreground()
        if foreground == hwnd:
            self.kodi_was_foreground = True
            self.left_kodi_at = None
        elif self.kodi_was_foreground and foreground and not backend.owns(foreground):
            if self.left_kodi_at is None:
                self.left_kodi_at = now
            elif now - self.left_kodi_at >= 0.4:
                self.kodi_was_foreground = False
                self.left_kodi_at = None
                if cond('Player.HasVideo') and not cond('Player.Paused') and \
                        cond('Window.IsActive(fullscreenvideo)') and \
                        not backend.is_minimized(hwnd):
                    self.queue('auto')

    def recover(self):
        """Puts Kodi back after Kodi closed (or the add-on was updated) while the
        PiP window was on."""
        repair = self.repair
        backend = self.backend
        if not repair or self.session is not None:
            return
        mouse_was_on = bool(repair.get('mouse'))
        if mouse_was_on:
            set_kodi_mouse(True)          # Kodi's pointer back on
            repair['mouse'] = False
            self._save(REPAIR_FILE, repair)
        if backend is None:
            return
        hwnd = backend.find_kodi_window()
        if not hwnd or backend.is_minimized(hwnd):
            return
        windowed = repair.get('windowed') or {}
        if 'rect' not in windowed:
            self._remove(REPAIR_FILE)
            self.repair = None
            return
        rect = backend.get_rect(hwnd)
        _work, monitor = backend.work_area(hwnd)
        full = geometry.width(rect) >= geometry.width(monitor) and \
            geometry.height(rect) >= geometry.height(monitor)
        hot = HOME.getProperty(PROP_HOTRELOAD) == '1'
        if hot:
            HOME.clearProperty(PROP_HOTRELOAD)
        if backend.has_caption(hwnd):
            # Kodi opened its normal window with the small PiP size: make it normal
            if not backend.is_maximized(hwnd) and rect != tuple(windowed['rect']):
                backend.move(hwnd, tuple(windowed['rect']))
            backend.drop_topmost(hwnd)
        elif hot and cond('Player.HasVideo') and not full and 'style' in windowed:
            # Seamless hot-reload while PiP is active: adopt the existing PiP window without moving it.
            aspect = self.video_aspect(wait=False)
            session = Session(hwnd, windowed, bool(repair.get('was_fullscreen')),
                              bool(repair.get('was_maximized')), aspect, rect)
            session.mouse_was_on = mouse_was_on
            if mouse_was_on:              # PiP goes on, so off again as in _enter()
                set_kodi_mouse(False)
                repair['mouse'] = True
                self._save(REPAIR_FILE, repair)
            self.session = session
            self.repair = None
            HOME.setProperty(PROP_ACTIVE, '1')
            self._sync_has_next()
            self.open_dialog()
            log('PiP resumed seamlessly after add-on reload (%dx%d)' % (
                geometry.width(rect), geometry.height(rect)))
            return
        elif not full and 'style' in windowed:
            # the PiP window itself is still there (add-on updated while it was on)
            backend.restore(hwnd, windowed)
            if repair.get('was_fullscreen'):
                execute('Action(ToggleFullScreen)')
        else:
            return   # full screen now; check again when Kodi gets a window
        log('Kodi window put back after an interrupted PiP')
        self._remove(REPAIR_FILE)
        self.repair = None

    # ---- helpers ---------------------------------------------------------------------
    def sleep(self, seconds):
        return self.monitor.waitForAbort(seconds)

    def wait_until(self, check, timeout, step=0.05):
        end = time.time() + timeout
        while True:
            try:
                if check():
                    return True
            except Exception:
                pass
            if time.time() >= end or self.monitor.waitForAbort(step):
                return False

    def _path(self, name):
        return os.path.join(PROFILE_DIR, name)

    def _load(self, name):
        try:
            with io.open(self._path(name), 'r', encoding='utf-8') as handle:
                data = json.load(handle)
            return data if isinstance(data, dict) else None
        except (IOError, OSError, ValueError):
            return None

    def _save(self, name, data):
        try:
            if not os.path.isdir(PROFILE_DIR):
                os.makedirs(PROFILE_DIR)
            with io.open(self._path(name), 'w', encoding='utf-8') as handle:
                handle.write(json.dumps(data))
        except (IOError, OSError) as error:
            log('could not save %s: %r' % (name, error), xbmc.LOGWARNING)

    def _remove(self, name):
        try:
            os.remove(self._path(name))
        except OSError:
            pass


def run():
    backend = None
    if IS_WINDOWS:
        try:
            from resources.lib.win32 import Win32Backend
            backend = Win32Backend()
        except Exception as error:
            log('window control unavailable: %r' % error, xbmc.LOGERROR)
    PipController(backend).run()
