# -*- coding: utf-8 -*-
"""The PiP window's contents inside Kodi: black background, Kodi's video on
top (so no logo, OSD or seek bar of the skin can show through) and the
buttons, which appear while the mouse is over the window.

The mouse is handled by the service (it reads the mouse position and
buttons from Windows), so a click never needs Kodi to be the active window.
This dialog only handles the keyboard, for when Kodi is the active window.
Kodi treats every add-on dialog as modal, which is fine: while the PiP window
is on, Kodi shows only the video."""
import xbmcgui

from resources.lib.common import ADDON_PATH, HOME, PROP_HAS_NEXT

XML_FILE = 'script-obrazwobrazie-pip.xml'

BTN_RESTORE, BTN_CLOSE = 101, 102
BTN_PLAY, BTN_BACK10, BTN_FWD10, BTN_MUTE, BTN_NEXT = 110, 111, 112, 113, 114
SEEK_BAR = 120
KEY_FOCUS = 90

# Same rectangles as the XML (1920x1080): left, top, width, height
LAYOUT = {
    BTN_RESTORE: (120, 70, 150, 150),
    BTN_CLOSE: (1650, 70, 150, 150),
    BTN_MUTE: (120, 790, 150, 150),
    BTN_BACK10: (500, 440, 200, 200),
    BTN_PLAY: (810, 390, 300, 300),
    BTN_FWD10: (1220, 440, 200, 200),
    BTN_NEXT: (1510, 440, 200, 200),
    SEEK_BAR: (120, 950, 1680, 70),
}
# ...as fractions of the window: id -> (x0, y0, x1, y1)
ZONES = dict((cid, (l / 1920.0, t / 1080.0, (l + w) / 1920.0, (t + h) / 1080.0))
             for cid, (l, t, w, h) in LAYOUT.items())
ZONES_NO_NEXT = dict((cid, z) for cid, z in ZONES.items() if cid != BTN_NEXT)

# Kodi action ids (xbmc/input/actions/ActionIDs.h)
ACTION_MOVE_LEFT, ACTION_MOVE_RIGHT, ACTION_MOVE_UP, ACTION_MOVE_DOWN = 1, 2, 3, 4
ACTION_PREVIOUS_MENU = 10
ACTION_NEXT_ITEM = 14
ACTION_SHOW_GUI = 18
ACTION_NAV_BACK = 92


class PipControls(xbmcgui.WindowXMLDialog):
    """Create with create(controller). Callbacks only queue work for the
    service loop or send quick player commands."""

    controller = None

    def onInit(self):
        try:
            self.setFocusId(KEY_FOCUS)
        except RuntimeError:
            pass

    def onClick(self, control_id):
        if self.controller is not None and control_id == KEY_FOCUS:
            self.controller.press_button(BTN_PLAY)   # Enter = pause / play

    def onAction(self, action):
        ctrl = self.controller
        if ctrl is None:
            return
        action_id = action.getId()
        if action_id in (ACTION_PREVIOUS_MENU, ACTION_NAV_BACK, ACTION_SHOW_GUI):
            ctrl.queue('restore')                    # Esc, Backspace, Tab
        elif action_id == ACTION_MOVE_LEFT:
            ctrl.press_button(BTN_BACK10)
        elif action_id == ACTION_MOVE_RIGHT:
            ctrl.press_button(BTN_FWD10)
        elif action_id == ACTION_NEXT_ITEM and HOME.getProperty(PROP_HAS_NEXT) == '1':
            ctrl.press_button(BTN_NEXT)
        elif action_id in (ACTION_MOVE_UP, ACTION_MOVE_DOWN):
            ctrl.change_volume(action_id == ACTION_MOVE_UP)


def create(controller):
    dialog = PipControls(XML_FILE, ADDON_PATH, 'Default', '1080i')
    dialog.controller = controller
    return dialog
