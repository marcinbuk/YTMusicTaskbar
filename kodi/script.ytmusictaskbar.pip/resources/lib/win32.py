# -*- coding: utf-8 -*-
"""Windows API calls (ctypes) that turn Kodi's own window into a floating
PiP window and back. Everything runs inside Kodi's process, so only Kodi's
window is touched. Imported on Windows only."""
import ctypes
from ctypes import wintypes

user32 = ctypes.WinDLL('user32', use_last_error=True)
kernel32 = ctypes.WinDLL('kernel32', use_last_error=True)
try:
    dwmapi = ctypes.WinDLL('dwmapi')
except OSError:
    dwmapi = None

LONG_PTR = ctypes.c_ssize_t
ULONG_PTR = ctypes.c_size_t
WNDENUMPROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

GWL_STYLE, GWL_EXSTYLE = -16, -20
WS_POPUP = 0x80000000
WS_CAPTION = 0x00C00000
WS_THICKFRAME = 0x00040000
WS_MAXIMIZEBOX = 0x00010000
WS_MINIMIZEBOX = 0x00020000
WS_EX_TOPMOST = 0x00000008
WS_EX_DLGMODALFRAME = 0x00000001
WS_EX_WINDOWEDGE = 0x00000100
WS_EX_CLIENTEDGE = 0x00000200
WS_EX_STATICEDGE = 0x00020000
WS_EX_APPWINDOW = 0x00040000
WS_EX_NOACTIVATE = 0x08000000

HWND_TOPMOST, HWND_NOTOPMOST = -1, -2
SWP_NOSIZE, SWP_NOMOVE, SWP_NOZORDER = 0x0001, 0x0002, 0x0004
SWP_NOACTIVATE, SWP_FRAMECHANGED = 0x0010, 0x0020
SWP_NOOWNERZORDER, SWP_ASYNCWINDOWPOS = 0x0200, 0x4000

SW_SHOWNORMAL, SW_SHOWMAXIMIZED, SW_SHOWNOACTIVATE = 1, 3, 4
SW_MINIMIZE, SW_SHOWMINNOACTIVE, SW_RESTORE = 6, 7, 9

MONITOR_DEFAULTTONEAREST = 2
GA_ROOT = 2
VK_LBUTTON, VK_RBUTTON, VK_MENU = 0x01, 0x02, 0x12
SM_SWAPBUTTON = 23
KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP = 0x0001, 0x0002

WM_HOTKEY = 0x0312
WM_ENTERSIZEMOVE, WM_EXITSIZEMOVE = 0x0231, 0x0232
PM_REMOVE = 0x0001
MOD_NOREPEAT = 0x4000
SMTO_ABORTIFHUNG = 0x0002

DWMWA_WINDOW_CORNER_PREFERENCE = 33
DWMWCP_DEFAULT, DWMWCP_ROUND = 0, 2

HOTKEY_ID = 0x0B0B


class MONITORINFO(ctypes.Structure):
    _fields_ = [('cbSize', wintypes.DWORD),
                ('rcMonitor', wintypes.RECT),
                ('rcWork', wintypes.RECT),
                ('dwFlags', wintypes.DWORD)]


class WINDOWPLACEMENT(ctypes.Structure):
    _fields_ = [('length', wintypes.UINT),
                ('flags', wintypes.UINT),
                ('showCmd', wintypes.UINT),
                ('ptMinPosition', wintypes.POINT),
                ('ptMaxPosition', wintypes.POINT),
                ('rcNormalPosition', wintypes.RECT)]


def _proto(func, argtypes, restype):
    func.argtypes = argtypes
    func.restype = restype
    return func


def _optional(dll, name):
    try:
        return getattr(dll, name)
    except AttributeError:
        return None


_GetWindowLong = _optional(user32, 'GetWindowLongPtrW') or user32.GetWindowLongW
_SetWindowLong = _optional(user32, 'SetWindowLongPtrW') or user32.SetWindowLongW
_proto(_GetWindowLong, [wintypes.HWND, ctypes.c_int], LONG_PTR)
_proto(_SetWindowLong, [wintypes.HWND, ctypes.c_int, LONG_PTR], LONG_PTR)
_proto(user32.EnumWindows, [WNDENUMPROC, wintypes.LPARAM], wintypes.BOOL)
_proto(user32.GetWindowThreadProcessId, [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)], wintypes.DWORD)
_proto(user32.IsWindow, [wintypes.HWND], wintypes.BOOL)
_proto(user32.IsWindowVisible, [wintypes.HWND], wintypes.BOOL)
_proto(user32.IsIconic, [wintypes.HWND], wintypes.BOOL)
_proto(user32.IsZoomed, [wintypes.HWND], wintypes.BOOL)
_proto(user32.GetWindow, [wintypes.HWND, wintypes.UINT], wintypes.HWND)
_proto(user32.GetClassNameW, [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int], ctypes.c_int)
_proto(user32.GetWindowRect, [wintypes.HWND, ctypes.POINTER(wintypes.RECT)], wintypes.BOOL)
_proto(user32.SetWindowPos, [wintypes.HWND, wintypes.HWND, ctypes.c_int, ctypes.c_int,
                             ctypes.c_int, ctypes.c_int, wintypes.UINT], wintypes.BOOL)
_proto(user32.ShowWindow, [wintypes.HWND, ctypes.c_int], wintypes.BOOL)
_proto(user32.SetForegroundWindow, [wintypes.HWND], wintypes.BOOL)
_proto(user32.GetForegroundWindow, [], wintypes.HWND)
_proto(user32.GetWindowPlacement, [wintypes.HWND, ctypes.POINTER(WINDOWPLACEMENT)], wintypes.BOOL)
_proto(user32.SetWindowPlacement, [wintypes.HWND, ctypes.POINTER(WINDOWPLACEMENT)], wintypes.BOOL)
_proto(user32.MonitorFromWindow, [wintypes.HWND, wintypes.DWORD], wintypes.HMONITOR)
_proto(user32.MonitorFromRect, [ctypes.POINTER(wintypes.RECT), wintypes.DWORD], wintypes.HMONITOR)
_proto(user32.GetMonitorInfoW, [wintypes.HMONITOR, ctypes.POINTER(MONITORINFO)], wintypes.BOOL)
_proto(user32.GetCursorPos, [ctypes.POINTER(wintypes.POINT)], wintypes.BOOL)
_proto(user32.GetAsyncKeyState, [ctypes.c_int], wintypes.SHORT)
_proto(user32.GetSystemMetrics, [ctypes.c_int], ctypes.c_int)
_proto(user32.GetDoubleClickTime, [], wintypes.UINT)
_proto(user32.WindowFromPoint, [wintypes.POINT], wintypes.HWND)
_proto(user32.GetAncestor, [wintypes.HWND, wintypes.UINT], wintypes.HWND)
_proto(user32.RegisterHotKey, [wintypes.HWND, ctypes.c_int, wintypes.UINT, wintypes.UINT], wintypes.BOOL)
_proto(user32.UnregisterHotKey, [wintypes.HWND, ctypes.c_int], wintypes.BOOL)
_proto(user32.PeekMessageW, [ctypes.POINTER(wintypes.MSG), wintypes.HWND, wintypes.UINT,
                             wintypes.UINT, wintypes.UINT], wintypes.BOOL)
_proto(user32.SendMessageTimeoutW, [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM,
                                    wintypes.UINT, wintypes.UINT, ctypes.POINTER(ULONG_PTR)], LONG_PTR)
_proto(user32.keybd_event, [wintypes.BYTE, wintypes.BYTE, wintypes.DWORD, ULONG_PTR], None)
_proto(kernel32.GetCurrentProcessId, [], wintypes.DWORD)
_GetDpiForWindow = _optional(user32, 'GetDpiForWindow')
if _GetDpiForWindow is not None:
    _proto(_GetDpiForWindow, [wintypes.HWND], wintypes.UINT)
if dwmapi is not None:
    _proto(dwmapi.DwmSetWindowAttribute, [wintypes.HWND, wintypes.DWORD, ctypes.c_void_p,
                                          wintypes.DWORD], ctypes.c_long)


def _hwnd(handle):
    return wintypes.HWND(handle) if handle else None


def _rect_tuple(rect):
    return (rect.left, rect.top, rect.right, rect.bottom)


class Win32Backend(object):
    """Window operations on Kodi's main window."""

    def __init__(self):
        self.pid = kernel32.GetCurrentProcessId()
        self._hotkey = False

    # ---- finding the window -------------------------------------------------
    def find_kodi_window(self):
        """Kodi's main top-level window in this process (its class is "Kodi")."""
        found = []

        def callback(hwnd, _lparam):
            pid = wintypes.DWORD()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            if pid.value == self.pid and user32.IsWindowVisible(hwnd) \
                    and not user32.GetWindow(hwnd, 4):  # GW_OWNER: skip owned popups
                name = ctypes.create_unicode_buffer(64)
                user32.GetClassNameW(hwnd, name, 64)
                rect = wintypes.RECT()
                user32.GetWindowRect(hwnd, ctypes.byref(rect))
                area = (rect.right - rect.left) * (rect.bottom - rect.top)
                found.append((name.value == 'Kodi', area, hwnd))
            return True

        user32.EnumWindows(WNDENUMPROC(callback), 0)
        if not found:
            return None
        found.sort(key=lambda item: (item[0], item[1]), reverse=True)
        return found[0][2]

    def is_window(self, hwnd):
        return bool(hwnd) and bool(user32.IsWindow(_hwnd(hwnd)))

    def owns(self, hwnd):
        if not hwnd:
            return False
        pid = wintypes.DWORD()
        user32.GetWindowThreadProcessId(_hwnd(hwnd), ctypes.byref(pid))
        return pid.value == self.pid

    # ---- state ------------------------------------------------------------------
    def style(self, hwnd):
        return _GetWindowLong(_hwnd(hwnd), GWL_STYLE) & 0xFFFFFFFF

    def exstyle(self, hwnd):
        return _GetWindowLong(_hwnd(hwnd), GWL_EXSTYLE) & 0xFFFFFFFF

    def has_caption(self, hwnd):
        """Kodi in windowed mode has a title bar; in full screen it has none."""
        return (self.style(hwnd) & WS_CAPTION) == WS_CAPTION

    def is_minimized(self, hwnd):
        return bool(user32.IsIconic(_hwnd(hwnd)))

    def is_maximized(self, hwnd):
        return bool(user32.IsZoomed(_hwnd(hwnd)))

    def is_topmost(self, hwnd):
        return bool(self.exstyle(hwnd) & WS_EX_TOPMOST)

    def get_rect(self, hwnd):
        rect = wintypes.RECT()
        user32.GetWindowRect(_hwnd(hwnd), ctypes.byref(rect))
        return _rect_tuple(rect)

    def snapshot(self, hwnd):
        placement = WINDOWPLACEMENT()
        placement.length = ctypes.sizeof(WINDOWPLACEMENT)
        user32.GetWindowPlacement(_hwnd(hwnd), ctypes.byref(placement))
        normal = _rect_tuple(placement.rcNormalPosition)
        minimized = self.is_minimized(hwnd)
        return {'style': self.style(hwnd), 'exstyle': self.exstyle(hwnd),
                'rect': normal if minimized else self.get_rect(hwnd),
                'normal': normal,
                'maximized': self.is_maximized(hwnd) or (minimized and placement.showCmd == SW_SHOWMAXIMIZED),
                'topmost': self.is_topmost(hwnd)}

    def work_area(self, hwnd=None, rect=None):
        if rect is not None:
            r = wintypes.RECT(*rect)
            monitor = user32.MonitorFromRect(ctypes.byref(r), MONITOR_DEFAULTTONEAREST)
        else:
            monitor = user32.MonitorFromWindow(_hwnd(hwnd), MONITOR_DEFAULTTONEAREST)
        info = MONITORINFO()
        info.cbSize = ctypes.sizeof(MONITORINFO)
        user32.GetMonitorInfoW(monitor, ctypes.byref(info))
        return _rect_tuple(info.rcWork), _rect_tuple(info.rcMonitor)

    def dpi_scale(self, hwnd):
        if _GetDpiForWindow is not None:
            dpi = _GetDpiForWindow(_hwnd(hwnd))
            if dpi:
                return dpi / 96.0
        return 1.0

    # ---- changing the window ----------------------------------------------------
    def make_pip(self, hwnd, windowed_style, windowed_exstyle, rect, rounded):
        """Borderless, always-on-top window of the given size and position.
        Clicking it does not take the focus from the program you work in
        (WS_EX_NOACTIVATE); it keeps its taskbar button (WS_EX_APPWINDOW)."""
        style = (windowed_style & ~(WS_CAPTION | WS_THICKFRAME | WS_MAXIMIZEBOX |
                                    WS_MINIMIZEBOX)) | WS_POPUP
        exstyle = (windowed_exstyle & ~(WS_EX_DLGMODALFRAME | WS_EX_WINDOWEDGE |
                                        WS_EX_CLIENTEDGE | WS_EX_STATICEDGE)) | \
            WS_EX_NOACTIVATE | WS_EX_APPWINDOW
        _SetWindowLong(_hwnd(hwnd), GWL_STYLE, style)
        _SetWindowLong(_hwnd(hwnd), GWL_EXSTYLE, exstyle)
        self.set_rounded(hwnd, rounded)
        l, t, r, b = rect
        user32.SetWindowPos(_hwnd(hwnd), _hwnd(HWND_TOPMOST), l, t, r - l, b - t,
                            SWP_FRAMECHANGED | SWP_NOACTIVATE | SWP_NOOWNERZORDER)

    def restore(self, hwnd, snapshot, keep_topmost=False):
        """Puts back the title bar, borders, size and position from the snapshot."""
        self.set_rounded(hwnd, False)
        _SetWindowLong(_hwnd(hwnd), GWL_STYLE, snapshot['style'])
        _SetWindowLong(_hwnd(hwnd), GWL_EXSTYLE, snapshot['exstyle'])
        after = HWND_TOPMOST if keep_topmost else HWND_NOTOPMOST
        if user32.IsIconic(_hwnd(hwnd)) and snapshot.get('normal'):
            # minimized (e.g. Win+D): set the size it gets when it is opened again
            placement = WINDOWPLACEMENT()
            placement.length = ctypes.sizeof(WINDOWPLACEMENT)
            user32.GetWindowPlacement(_hwnd(hwnd), ctypes.byref(placement))
            placement.rcNormalPosition = wintypes.RECT(*snapshot['normal'])
            placement.showCmd = SW_SHOWMINNOACTIVE
            user32.SetWindowPlacement(_hwnd(hwnd), ctypes.byref(placement))
            user32.SetWindowPos(_hwnd(hwnd), _hwnd(after), 0, 0, 0, 0,
                                SWP_NOMOVE | SWP_NOSIZE | SWP_FRAMECHANGED | SWP_NOACTIVATE)
            return
        l, t, r, b = snapshot['rect']
        user32.SetWindowPos(_hwnd(hwnd), _hwnd(after), l, t, r - l, b - t,
                            SWP_FRAMECHANGED | SWP_NOACTIVATE | SWP_NOOWNERZORDER)

    def unminimize(self, hwnd):
        user32.ShowWindow(_hwnd(hwnd), SW_RESTORE)

    def release_noactivate(self, hwnd):
        """Kodi took its window back (full screen): make sure clicks activate it."""
        exstyle = self.exstyle(hwnd)
        if exstyle & WS_EX_NOACTIVATE:
            _SetWindowLong(_hwnd(hwnd), GWL_EXSTYLE, exstyle & ~WS_EX_NOACTIVATE)

    def drop_topmost(self, hwnd):
        self.set_rounded(hwnd, False)
        user32.SetWindowPos(_hwnd(hwnd), _hwnd(HWND_NOTOPMOST), 0, 0, 0, 0,
                            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS)

    def set_topmost(self, hwnd):
        user32.SetWindowPos(_hwnd(hwnd), _hwnd(HWND_TOPMOST), 0, 0, 0, 0,
                            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)

    def move(self, hwnd, rect, async_=False):
        l, t, r, b = rect
        flags = SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER
        if async_:
            flags |= SWP_ASYNCWINDOWPOS
        user32.SetWindowPos(_hwnd(hwnd), None, l, t, r - l, b - t, flags)

    def set_rounded(self, hwnd, rounded):
        """Rounded corners on Windows 11 (ignored on Windows 10)."""
        if dwmapi is None:
            return
        value = ctypes.c_int(DWMWCP_ROUND if rounded else DWMWCP_DEFAULT)
        try:
            dwmapi.DwmSetWindowAttribute(_hwnd(hwnd), DWMWA_WINDOW_CORNER_PREFERENCE,
                                         ctypes.byref(value), ctypes.sizeof(value))
        except OSError:
            pass

    def begin_sizemove(self, hwnd):
        """Tells Kodi a move/resize started, so it resizes its buffers and saves
        its settings once at the end instead of on every mouse step."""
        self._send(hwnd, WM_ENTERSIZEMOVE)

    def end_sizemove(self, hwnd):
        self._send(hwnd, WM_EXITSIZEMOVE)

    def _send(self, hwnd, message):
        result = ULONG_PTR()
        user32.SendMessageTimeoutW(_hwnd(hwnd), message, 0, 0, SMTO_ABORTIFHUNG, 500,
                                   ctypes.byref(result))

    def show_noactivate(self, hwnd):
        user32.ShowWindow(_hwnd(hwnd), SW_SHOWNOACTIVATE)

    def restore_to_rect_noactivate(self, hwnd, rect):
        """Unminimizes directly to the target rect without flashing the old full size."""
        placement = WINDOWPLACEMENT()
        placement.length = ctypes.sizeof(WINDOWPLACEMENT)
        if user32.GetWindowPlacement(_hwnd(hwnd), ctypes.byref(placement)):
            placement.flags = 0
            placement.showCmd = SW_SHOWNOACTIVATE
            placement.rcNormalPosition = wintypes.RECT(*rect)
            user32.SetWindowPlacement(_hwnd(hwnd), ctypes.byref(placement))
        else:
            self.show_noactivate(hwnd)

    def maximize(self, hwnd):
        user32.ShowWindow(_hwnd(hwnd), SW_SHOWMAXIMIZED)

    def minimize(self, hwnd):
        user32.ShowWindow(_hwnd(hwnd), SW_MINIMIZE)

    def activate(self, hwnd):
        if user32.SetForegroundWindow(_hwnd(hwnd)):
            return True
        # Windows blocks focus stealing; pressing Alt unlocks it (Kodi does the same)
        alt_down = user32.GetAsyncKeyState(VK_MENU) & 0x8000
        if not alt_down:
            user32.keybd_event(VK_MENU, 0, KEYEVENTF_EXTENDEDKEY, 0)
        result = user32.SetForegroundWindow(_hwnd(hwnd))
        if not alt_down:
            user32.keybd_event(VK_MENU, 0, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, 0)
        return bool(result)

    def foreground(self):
        return user32.GetForegroundWindow() or None

    # ---- mouse -----------------------------------------------------------------
    def cursor_pos(self):
        point = wintypes.POINT()
        user32.GetCursorPos(ctypes.byref(point))
        return (point.x, point.y)

    def double_click_seconds(self):
        return (user32.GetDoubleClickTime() or 500) / 1000.0

    def primary_button_down(self):
        swapped = user32.GetSystemMetrics(SM_SWAPBUTTON)
        return bool(user32.GetAsyncKeyState(VK_RBUTTON if swapped else VK_LBUTTON) & 0x8000)

    def root_window_at(self, point):
        hwnd = user32.WindowFromPoint(wintypes.POINT(point[0], point[1]))
        if not hwnd:
            return None
        return user32.GetAncestor(hwnd, GA_ROOT) or hwnd

    # ---- global shortcut ---------------------------------------------------------
    def register_hotkey(self, modifiers, vk):
        """Shortcut that works in every program. Must be called from the thread
        that later calls poll_hotkey()."""
        self.unregister_hotkey()
        if user32.RegisterHotKey(None, HOTKEY_ID, modifiers | MOD_NOREPEAT, vk):
            self._hotkey = True
            return True
        return False

    def unregister_hotkey(self):
        if self._hotkey:
            user32.UnregisterHotKey(None, HOTKEY_ID)
            self._hotkey = False

    def poll_hotkey(self):
        pressed = False
        msg = wintypes.MSG()
        while user32.PeekMessageW(ctypes.byref(msg), None, WM_HOTKEY, WM_HOTKEY, PM_REMOVE):
            if msg.wParam == HOTKEY_ID:
                pressed = True
        return pressed
