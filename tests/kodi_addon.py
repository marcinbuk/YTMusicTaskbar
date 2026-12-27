"""Runs parts of the Kodi add-on outside Kodi for tests/kodi_addon.test.mjs. Prints the results as JSON.

    python -I -B kodi_addon.py <add-on folder> post <port> <target>
    python -I -B kodi_addon.py <add-on folder> files
    python -I -B kodi_addon.py <add-on folder> log
"""
import json
import os
import sys
import time
import types
from datetime import datetime

sys.path.insert(0, sys.argv[1])
command = sys.argv[2]


def stub_kodi():
    """Just enough of Kodi's modules to import the service"""
    class Anything(object):
        def __init__(self, *args, **kwargs):
            pass

        def __getattr__(self, name):
            return lambda *args, **kwargs: ''

    for name in ('xbmc', 'xbmcaddon', 'xbmcgui', 'xbmcvfs'):
        module = types.ModuleType(name)
        for attribute in ('Monitor', 'Player', 'Addon', 'Window', 'WindowXMLDialog', 'Dialog', 'PlayList'):
            setattr(module, attribute, Anything)
        for number, attribute in enumerate(('LOGINFO', 'LOGWARNING', 'LOGERROR', 'PLAYLIST_VIDEO')):
            setattr(module, attribute, number)
        for attribute in ('log', 'executebuiltin', 'executeJSONRPC', 'getCondVisibility', 'getInfoLabel'):
            setattr(module, attribute, lambda *args: '')
        module.translatePath = lambda path: os.path.join(os.environ['APPDATA'], 'no-such-folder', os.path.basename(path))
        sys.modules[name] = module


if command == 'post':
    from resources.lib import bridge
    began = time.time()
    port = int(sys.argv[3])
    result = {'answer': bridge.post(sys.argv[4], port), 'seconds': time.time() - began, 'next': bridge.request_next_episode(port)}

elif command == 'files':
    from resources.lib import bridge
    now = time.time()
    data = os.path.join(os.environ['APPDATA'], 'Rainmeter')

    def write(name, content, age=0):
        path = os.path.join(data, name)
        with open(path, 'wb') as handle:
            handle.write(content if isinstance(content, bytes) else content.encode('utf-8'))
        os.utime(path, (now - age, now - age))

    def status(text, age=0):
        write(bridge.STATUS_FILE, text, age)
        return bridge.loading_status(now)

    def following(text, age=0):
        write(bridge.NEXT_FILE, text, age)
        return bridge.next_episode(now)

    good = int(now) + 100
    result = {
        'good': status('Ą title\nBuffering 5%%\n%d\n' % good)[:2],
        'nothing': [status(text) for text in (
            'T\nS\ninf\n', 'T\nS\n1e309\n', 'T\nS\nnan\n', 'T\nS\n-inf\n', 'T\nS\n%d\n' % (good + 10 ** 6), 'T\nS\n%d\n' % (good - 200),
            'T\ninf\ninf\n%d\n' % good, 'T\n', '', b'\xff\xfe\xff\n\n\n', 'T' * 5000 + '\nS\n%d\n' % good)],
        'old': status('T\nS\n%d\n' % good, age=200),
        'separators': status('one\u2028two\x0bthree\x85four\nS\n%d\n' % good)[:2],
        'next': following('1\nEpisode 2\n'),
        'no next': [following(text) for text in ('', '0\nX\n', b'1\n\xff\xff\n', '1\n' + 'x' * 5000)] + [following('1\nX\n', age=8000)],
    }
    status('T\nS\n%d\n' % good)
    bridge.forget_loading_status()
    result['forgotten'] = os.path.exists(os.path.join(data, bridge.STATUS_FILE))
    bridge.forget_loading_status()
    os.remove(os.path.join(data, bridge.NEXT_FILE))
    os.mkdir(os.path.join(data, bridge.NEXT_FILE))
    result['folder'] = bridge.next_episode(now)
    del os.environ['APPDATA']
    result['no profile'] = [bridge.next_episode(now), bridge.loading_status(now), bridge.request_next_episode()]

elif command == 'log':
    stub_kodi()
    from resources.lib import pip_service
    path = os.path.join(os.environ['APPDATA'], 'kodi.log')
    now = datetime(2026, 12, 27, 18, 0, 20)
    prefix = '2026-12-27 18:00:%s.896 T:14016    info <general>: '
    message = "DX::DeviceResources::CreateDeviceResources: device is created on adapter 'NVIDIA GeForce RTX 5050 Laptop GPU' with D3D_FEATURE_LEVEL_12_1"

    def reset(*lines):
        with open(path, 'wb') as handle:
            handle.write('\r\n'.join(lines + ('',)).encode('utf-8'))
        return pip_service.gpu_was_reset(path, now)

    result = {
        'real': [reset(prefix % '10' + message), reset('x', prefix % '20' + message, prefix % '20' + 'something else')],
        'not one': [reset(line) for line in (
            prefix % '02' + message,                                              # too long ago
            prefix % '25' + message,                                              # not yet
            prefix % '10' + 'VideoPlayer::OpenFile: http://x/' + message,         # the address of a film
            prefix % '10' + "Creating InputStream\r\n" + message,                 # a name with a line break
            message, 'D' + message, '9999-99-99 99:99:99 ' + message)],
    }

print(json.dumps(result))
