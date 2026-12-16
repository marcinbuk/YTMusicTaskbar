# -*- coding: utf-8 -*-
"""Kodi keymap with the PiP shortcut. It is a fallback for when the
system-wide shortcut cannot be registered (and works on any platform)."""
import io
import os

import xbmcvfs

from resources.lib.common import ADDON_ID, HOTKEYS, log

KEYMAP_FILE = 'ytmusictaskbar_pip.xml'
LEGACY_KEYMAP_FILES = ('obrazwobrazie.xml',)


def keymap_path():
    return os.path.join(xbmcvfs.translatePath('special://profile/keymaps'), KEYMAP_FILE)


def keymap_content(choice):
    hotkey = HOTKEYS[choice] if 0 <= choice < len(HOTKEYS) else HOTKEYS[0]
    if hotkey is None:
        return None
    tag, mods = hotkey[0], hotkey[1]
    mod_attr = ' mod="%s"' % mods if mods else ''
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<!-- Created by %s. Change the shortcut in the add-on settings. -->\n'
            '<keymap>\n'
            '  <global>\n'
            '    <keyboard>\n'
            '      <%s%s>RunScript(%s)</%s>\n'
            '    </keyboard>\n'
            '  </global>\n'
            '</keymap>\n') % (ADDON_ID, tag, mod_attr, ADDON_ID, tag)


def write_keymap(choice):
    """Writes (or removes) the keymap. Returns True if the file changed."""
    path = keymap_path()
    folder = os.path.dirname(path)
    changed = False
    for name in LEGACY_KEYMAP_FILES:
        legacy_path = os.path.join(folder, name)
        try:
            if os.path.exists(legacy_path):
                os.remove(legacy_path)
                changed = True
                log('Removed legacy keymap: %s' % legacy_path)
        except OSError as error:
            log('Could not remove legacy keymap %s: %s' % (legacy_path, error))
    content = keymap_content(choice)
    if content is None:
        if os.path.exists(path):
            os.remove(path)
            changed = True
        return changed
    try:
        with io.open(path, 'r', encoding='utf-8') as handle:
            if handle.read() == content:
                return changed
    except (IOError, OSError):
        pass
    if not os.path.isdir(folder):
        os.makedirs(folder)
    with io.open(path, 'w', encoding='utf-8') as handle:
        handle.write(content)
    log('Keymap written: %s' % path)
    return True
