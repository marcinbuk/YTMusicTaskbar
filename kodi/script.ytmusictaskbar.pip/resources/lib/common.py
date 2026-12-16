# -*- coding: utf-8 -*-
"""Shared helpers: add-on info, logging, settings, window properties."""
import os
import shutil

import xbmc
import xbmcaddon
import xbmcgui
import xbmcvfs

ADDON_ID = 'script.ytmusictaskbar.pip'
LEGACY_ADDON_ID = 'script.obrazwobrazie'


def _migrate_legacy_profile():
    """Copy old add-on data once, preserving any files already created here."""
    old_dir = xbmcvfs.translatePath('special://profile/addon_data/' + LEGACY_ADDON_ID)
    new_dir = xbmcvfs.translatePath('special://profile/addon_data/' + ADDON_ID)
    if not os.path.isdir(old_dir):
        return
    copied = False
    try:
        for root, dirs, files in os.walk(old_dir):
            relative = os.path.relpath(root, old_dir)
            target_root = new_dir if relative == '.' else os.path.join(new_dir, relative)
            if not os.path.isdir(target_root):
                os.makedirs(target_root)
            for name in files:
                source = os.path.join(root, name)
                target = os.path.join(target_root, name)
                if not os.path.exists(target):
                    shutil.copy2(source, target)
                    copied = True
        if copied:
            xbmc.log('[%s] Migrated settings and profile data from %s' % (ADDON_ID, LEGACY_ADDON_ID), xbmc.LOGINFO)
    except Exception as error:
        xbmc.log('[%s] Could not fully migrate old profile: %s' % (ADDON_ID, error), xbmc.LOGWARNING)


def _disable_legacy_addon():
    """Prevent the old service and its global shortcut from running beside this add-on."""
    try:
        import json
        request = json.dumps({
            'jsonrpc': '2.0', 'id': 1, 'method': 'Addons.SetAddonEnabled',
            'params': {'addonid': LEGACY_ADDON_ID, 'enabled': False},
        })
        response = xbmc.executeJSONRPC(request)
        if '"error"' not in response:
            xbmc.log('[%s] Disabled legacy add-on %s' % (ADDON_ID, LEGACY_ADDON_ID), xbmc.LOGINFO)
    except Exception as error:
        xbmc.log('[%s] Could not disable legacy add-on: %s' % (ADDON_ID, error), xbmc.LOGWARNING)


_migrate_legacy_profile()
_disable_legacy_addon()
_ADDON = xbmcaddon.Addon(ADDON_ID)
ADDON_PATH = _ADDON.getAddonInfo('path')
ADDON_NAME = _ADDON.getAddonInfo('name')
PROFILE_DIR = xbmcvfs.translatePath(_ADDON.getAddonInfo('profile'))
ICON = os.path.join(ADDON_PATH, 'resources', 'icon.png')

HOME = xbmcgui.Window(10000)

# Window properties on the Home window (shared with default.py and the skin XML)
PROP_REQUEST = ADDON_ID + '.request'      # default.py -> service: "toggle" or "enter"
PROP_SERVICE = ADDON_ID + '.service'      # heartbeat written by the service
PROP_ACTIVE = ADDON_ID + '.active'        # '1' while the PiP window is on
PROP_CONTROLS = ADDON_ID + '.controls'    # '1' shows the buttons over the video
PROP_SWITCHING = ADDON_ID + '.switching'  # unix timestamp deadline while switching videos in PiP
PROP_LOADING = ADDON_ID + '.loading'      # title shown inside PiP while loading next video
PROP_LOADING_SUB = ADDON_ID + '.loadsub'  # status line shown inside PiP while loading
PROP_HOTRELOAD = ADDON_ID + '.hotreload'  # '1' to adopt existing PiP window on addon reload
PROP_HAS_NEXT = ADDON_ID + '.hasnext'     # '1' when a next episode / playlist item is available

# Size of the PiP window as a fraction of the screen's work-area width
SIZE_FRACTIONS = (0.20, 0.25, 0.33)
# Corners: 0 bottom-right, 1 bottom-left, 2 top-right, 3 top-left
CORNERS = ('br', 'bl', 'tr', 'tl')
# Shortcut choices: (keymap tag, keymap modifiers, Win32 modifiers, Win32 virtual key)
MOD_ALT, MOD_CONTROL = 0x0001, 0x0002
HOTKEYS = (
    ('p', 'ctrl,alt', MOD_CONTROL | MOD_ALT, 0x50),   # Ctrl+Alt+P (also right Alt+P)
    ('p', 'alt', MOD_ALT, 0x50),                      # Alt+P, like Chrome's PiP extension
    ('f12', '', 0, 0x7B),                             # F12
    None,                                             # no shortcut
)


def log(message, level=xbmc.LOGINFO):
    xbmc.log('[%s] %s' % (ADDON_ID, message), level)


def tr(string_id):
    return _ADDON.getLocalizedString(string_id)


def notify(string_id, ms=3500):
    xbmcgui.Dialog().notification(ADDON_NAME, tr(string_id), ICON, ms)


def cond(expression):
    return xbmc.getCondVisibility(expression)


def execute(builtin):
    xbmc.executebuiltin(builtin)


class Settings(object):
    """Reads the add-on settings. A fresh Addon object is used on every load
    because an old one can keep returning stale values after a change."""

    def __init__(self):
        self.corner = 0
        self.size = 1
        self.margin = 24
        self.remember = True
        self.rounded = True
        self.hotkey = 0
        self.hotkey_global = True
        self.auto_pip = False
        self.load()

    def load(self):
        addon = xbmcaddon.Addon(ADDON_ID)

        def get_int(key, default, low, high):
            try:
                value = addon.getSettingInt(key)
            except Exception:  # missing or malformed value
                return default
            return value if low <= value <= high else default

        def get_bool(key, default):
            try:
                return addon.getSettingBool(key)
            except Exception:
                return default

        self.corner = get_int('pip_corner', 0, 0, len(CORNERS) - 1)
        self.size = get_int('pip_size', 1, 0, len(SIZE_FRACTIONS) - 1)
        self.margin = get_int('pip_margin', 24, 0, 200)
        self.remember = get_bool('pip_remember', True)
        self.rounded = get_bool('pip_rounded', True)
        self.hotkey = get_int('pip_hotkey', 0, 0, len(HOTKEYS) - 1)
        self.hotkey_global = get_bool('pip_hotkey_global', True)
        self.auto_pip = get_bool('pip_auto', False)
        return self
