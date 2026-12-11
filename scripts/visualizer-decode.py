"""Decodes an audio file (mp3, ...) to a mono 16-bit WAV, using headless Chrome as the decoder.

There is no ffmpeg on the machine this was written on; any other decoder does the same job:

    ffmpeg -i in.mp3 -ac 1 -ar 32000 out.wav

Usage (python needs `requests` and `websocket-client`):

    python -I scripts/visualizer-decode.py <in.mp3> <out.wav> [sample rate, default 32000]

It serves the file to a headless Chrome from a throwaway local web server, has Chrome decode
and resample it (decodeAudioData + OfflineAudioContext) and post the samples back. Chrome
skips the MP3 encoder's delay and padding, so sample 0 of the WAV is what an <audio> element
plays at currentTime 0. Step 1 of the visualizer pipeline: see scripts/visualizer-map.py.
"""
import http.server
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import wave

import requests
import websocket

CHROME = os.environ.get('CHROME', r'C:\Program Files\Google\Chrome\Application\chrome.exe')
PORT, CDP = 4795, 9339

src, dst = sys.argv[1], sys.argv[2]
rate = int(sys.argv[3]) if len(sys.argv) > 3 else 32000
got = {}


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path == '/in':
            data = open(src, 'rb').read()
            self.send_response(200)
            self.send_header('Content-Type', 'audio/mpeg')
        else:
            data = b'<!doctype html><title>decode</title>'
            self.send_response(200)
            self.send_header('Content-Type', 'text/html')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        got['pcm'] = self.rfile.read(int(self.headers['Content-Length']))
        self.send_response(200)
        self.send_header('Content-Length', '0')
        self.end_headers()


server = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
profile = tempfile.mkdtemp(prefix='viz-decode-')
chrome = subprocess.Popen([CHROME, '--headless=new', '--remote-debugging-port=%d' % CDP, '--user-data-dir=' + profile,
                           '--no-first-run', 'http://127.0.0.1:%d/' % PORT],
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    tab = None
    for _ in range(50):
        try:
            tabs = [t for t in requests.get('http://127.0.0.1:%d/json' % CDP, timeout=2).json() if t['type'] == 'page']
            if tabs:
                tab = tabs[0]
                break
        except Exception:
            pass
        time.sleep(0.2)
    ws = websocket.create_connection(tab['webSocketDebuggerUrl'], suppress_origin=True, timeout=300)
    js = '''(async () => {
      const buf = await (await fetch('/in')).arrayBuffer();
      const ac = new OfflineAudioContext(1, 8, %d);
      const d = await ac.decodeAudioData(buf);
      const off = new OfflineAudioContext(1, Math.ceil(d.duration * %d), %d);
      const s = off.createBufferSource(); s.buffer = d; s.connect(off.destination); s.start();
      const f = (await off.startRendering()).getChannelData(0);
      const out = new Int16Array(f.length);
      for (let i = 0; i < f.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 32767)));
      await fetch('/out', { method: 'POST', body: out.buffer });
      return { duration: d.duration, channels: d.numberOfChannels, samples: f.length };
    })()''' % (rate, rate, rate)
    ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate',
                        'params': {'expression': js, 'awaitPromise': True, 'returnByValue': True}}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == 1:
            break
    print(m['result']['result'].get('value', m['result']))
    with wave.open(dst, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(got['pcm'])
    print('wrote', dst)
finally:
    chrome.terminate()
    server.shutdown()
