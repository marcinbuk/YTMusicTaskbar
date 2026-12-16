# -*- coding: utf-8 -*-
"""Started by the keyboard shortcut inside Kodi (RunScript) or from
Add-ons > Program add-ons. Asks the background service to switch the PiP
window on or off."""
import time

import xbmcaddon

from resources.lib.common import (ADDON_ID, HOME, PROP_HOTRELOAD, PROP_LOADING,
                                  PROP_LOADING_SUB, PROP_REQUEST, PROP_SERVICE,
                                  PROP_SWITCHING, notify)

S_SERVICE_DOWN = 30304


def run(args):
    if args and args[0] == 'settings':
        xbmcaddon.Addon(ADDON_ID).openSettings()
        return
    if args and args[0] == 'switching':
        label = args[1] if len(args) > 1 else ''
        sub = args[2] if len(args) > 2 else ''
        HOME.setProperty(PROP_SWITCHING, '%d' % int(time.time() + 150))
        HOME.setProperty(PROP_LOADING, label or 'Loading…')
        HOME.setProperty(PROP_LOADING_SUB, sub or 'Finding sources in Elementum…')
        return
    if args and args[0] == 'clear_switching':
        HOME.clearProperty(PROP_SWITCHING)
        HOME.clearProperty(PROP_LOADING)
        HOME.clearProperty(PROP_LOADING_SUB)
        return
    if args and args[0] == 'hotreload':
        HOME.setProperty(PROP_HOTRELOAD, '1')
        return
    try:
        alive = time.time() - int(HOME.getProperty(PROP_SERVICE) or 0) < 15
    except ValueError:
        alive = False
    if not alive:
        notify(S_SERVICE_DOWN, 6000)
        return
    if args and args[0] == 'enter':
        HOME.setProperty(PROP_REQUEST, 'enter')
        return
    HOME.setProperty(PROP_REQUEST, 'toggle')
