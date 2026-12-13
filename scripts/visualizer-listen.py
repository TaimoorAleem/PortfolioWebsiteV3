"""Listens to the site as it plays, and checks the sphere against what is heard.

The sphere (src/shared/SphereViz.tsx) follows a map of the track made ahead of time
(scripts/visualizer-map.py). Whether it lands on the beat in a real browser is measured here,
with nothing added to the site's own code:

  1. A headless Chrome opens the built site, starts the music and jumps to each window.
  2. In the page, for a few seconds per window, two things are recorded against the page's
     clock (performance.now):
       - the sound itself: the <audio> element's captureStream() into an AudioWorklet, which
         keeps the samples (decimated to about 12 kHz) with the audio clock's time of each
         block, turned into page time with AudioContext.getOutputTimestamp();
       - the picture: after every animation frame the site draws, the sphere's canvas is
         read back and summed (how bright it is in all, where its band sits, how much ink
         its laser rings have put beyond it, how warm its colour is), with the brightness
         set on the current behind it, the frame's time and the element's currentTime.
  3. Here, the kicks are found in the recorded sound by ear, so to speak: the start of each
     sudden large rise of its low band (38-150 Hz), timed on the 38-680 Hz band: where that
     rise starts (10% of the way up) and its steepest point.
     Nothing from the map is used for that.
  4. Compared: how the recorded sound sits against currentTime (the browser's own lag between
     the clock the site reads and the samples it puts out); when the sphere's swell starts,
     is half up and peaks relative to each heard kick; the lag at which the picture's rises
     best match the sound's rises (cross-correlation); how far the map's kicks are from the
     heard ones; where there are no drums, each laser ring's first frame against the burst
     of the laser's lowest partial (472 Hz) in the sound; and where the sound drops out and
     returns, when the current behind the sphere dims and comes back.
  5. --plots writes a "listening" strip per window: the recorded sound's spectrogram and
     onset envelope with the sphere's brightness drawn over it, the heard / mapped kicks, and
     the band, the rings and the current's brightness against the map and the sound.

    npm run build && npx vite preview --port 4795 --strictPort
    chrome --headless=new --autoplay-policy=no-user-gesture-required --remote-debugging-port=9339 \
           --user-data-dir=<a scratch folder> --no-first-run about:blank
    python -I scripts/visualizer-listen.py [--plots <dir>] [--windows 8,60,274,443] [--seconds 10]
                                           [--phone] [--pause] [--natural] [--wrap] [--url http://localhost:4795/] [--cdp 9339]

--pause also pauses and resumes in the middle of each window (the fades take two seconds).
--natural never jumps: it plays from the start and waits for each window (in order). Jumping
is quick but not exact: after setting currentTime on an MP3, Chrome's clock and its sound can
be tens of ms apart (by a different amount at each place in the file), which a visitor, who
only ever plays, pauses and loops, never meets. Use --natural for the numbers that count.
--wrap first jumps to three seconds before the end and lets the track loop round to its
start (use with --natural and early windows): the numbers after a loop.
Python needs requests, websocket-client, numpy and scipy (matplotlib for --plots). A frame is
on the screen one refresh after it is drawn (about 17 ms at 60 Hz, plus the screen's own lag),
and the sound leaves the speakers the output device's latency after it is produced; neither
can be seen from inside the page, so "picture minus sound" below is drawn-time against
produced-time.
"""
import base64
import json
import struct
import sys
import time
from pathlib import Path

import numpy as np
import requests
import scipy.signal as sg
import websocket

argv = sys.argv[1:]


def opt(name, default=None, flag=False):
    if name not in argv:
        return False if flag else default
    i = argv.index(name)
    if flag:
        del argv[i]
        return True
    v = argv[i + 1]
    del argv[i: i + 2]
    return v


plots = opt('--plots')
windows = [float(v) for v in opt('--windows', '8,60,274,443').split(',')]
SECONDS = float(opt('--seconds', '10'))
PHONE = opt('--phone', flag=True)
PAUSE = opt('--pause', flag=True)
NATURAL = opt('--natural', flag=True)
WRAP = opt('--wrap', flag=True)
URL = opt('--url', 'http://localhost:4795/')
CDP = int(opt('--cdp', '9339'))
ROOT = Path(__file__).resolve().parent.parent

INIT = r'''
try { sessionStorage.setItem('ta_booted', '1'); localStorage.removeItem('bg-audio'); } catch (e) {}
(() => {
  const A = window.Audio;
  window.Audio = function (...a) { const el = new A(...a); window.__audio = el; return el; };
  window.Audio.prototype = A.prototype;
  // After every frame the site draws: read the sphere back.
  const L = window.__listen = { on: false, frames: [], pcm: [], stamps: [] };
  const raf = window.requestAnimationFrame.bind(window);
  let probed = -1;
  const probe = (ts) => {
    if (!L.on || ts === probed) return;
    probed = ts;
    const c = document.querySelector('.vortex-sphere canvas');
    const el = window.__audio;
    if (!c || !el) return;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    // In all: how bright it is. The band: glyphs tinted away from silver (blue or red), and
    // where they sit. The rings: ink well outside the sphere (beyond 1.42 of its radius; the
    // canvas is 2.5 spheres across). Warmth: red less blue over the sphere itself.
    let sum = 0, band = 0, bandY = 0, ring = 0, warm = 0, ink = 0;
    const mid = c.width / 2, R = c.width / 5, far = (1.42 * R) ** 2, body = (0.9 * R) ** 2;
    for (let i = 0, y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) {
      const a = d[i + 3];
      if (!a) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      sum += a * (r + g + b);
      const rr = (x - mid) * (x - mid) + (y - mid) * (y - mid);
      if (a > 200 && rr < body) { warm += r - b; ink++; if (Math.abs(r - b) > 34) { band += Math.abs(r - b); bandY += Math.abs(r - b) * y; } }
      if (a > 120 && rr > far) ring += a;
    }
    const bg = document.querySelector('.fluid-bg');
    const m = bg && /opacity\(([\d.]+)\)/.exec(bg.style.filter);
    L.frames.push([ts, performance.now(), el.currentTime, sum / (c.width * c.height * 255 * 3), band / (c.width * c.height), band ? bandY / band / c.height : -1, el.paused ? 1 : 0,
      ring / (c.width * c.height * 255), m ? +m[1] : 1, ink ? warm / ink / 255 : 0]);
  };
  window.requestAnimationFrame = (cb) => raf((ts) => { cb(ts); probe(ts); });
  window.__listenStart = async () => {
    if (!L.ctx) {
      const el = window.__audio;
      L.ctx = new AudioContext();
      const code = `registerProcessor('tap', class extends AudioWorkletProcessor {
        process(inputs) {
          const ch = inputs[0];
          if (ch && ch[0]) {
            const n = ch[0].length, out = new Float32Array(n / 4);
            for (let i = 0; i < out.length; i++) {
              let v = 0;
              for (let k = 0; k < 4; k++) for (let c = 0; c < ch.length; c++) v += ch[c][i * 4 + k];
              out[i] = v / (4 * ch.length);
            }
            this.port.postMessage([currentTime, out], [out.buffer]);
          }
          return true;
        }
      });`;
      await L.ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      L.node = new AudioWorkletNode(L.ctx, 'tap', { numberOfOutputs: 0 });
      L.node.port.onmessage = (e) => { if (L.on) L.pcm.push(e.data); };
      L.ctx.createMediaStreamSource(el.captureStream()).connect(L.node);
      setInterval(() => { if (L.on) { const s = L.ctx.getOutputTimestamp(); L.stamps.push([s.contextTime, s.performanceTime, L.ctx.currentTime, performance.now()]); } }, 50);
    }
    await L.ctx.resume();
    L.frames = []; L.pcm = []; L.stamps = []; L.on = true;
  };
  window.__listenStop = () => {
    L.on = false;
    const n = L.pcm.reduce((a, p) => a + p[1].length, 0);
    const all = new Float32Array(n), times = [];
    let at = 0;
    for (const [t, b] of L.pcm) { times.push([t, at]); all.set(b, at); at += b.length; }
    const bytes = new Uint8Array(all.buffer);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    return JSON.stringify({ rate: L.ctx.sampleRate / 4, base: L.ctx.baseLatency, out: L.ctx.outputLatency, pcm: btoa(bin), times, stamps: L.stamps, frames: L.frames });
  };
})();
'''


class Page:
    def __init__(self):
        tab = requests.put('http://127.0.0.1:%d/json/new?about:blank' % CDP).json()
        self.id = tab['id']
        self.ws = websocket.create_connection(tab['webSocketDebuggerUrl'], suppress_origin=True, timeout=300)
        self.n = 0
        self.cmd('Page.enable')
        w, h = (412, 915) if PHONE else (1440, 900)
        self.cmd('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=1, mobile=bool(PHONE))
        self.cmd('Page.addScriptToEvaluateOnNewDocument', source=INIT)
        self.cmd('Page.navigate', url=URL)
        time.sleep(2.5)

    def cmd(self, method, **params):
        self.n += 1
        self.ws.send(json.dumps({'id': self.n, 'method': method, 'params': params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get('id') == self.n:
                if 'error' in m:
                    raise RuntimeError(m['error'])
                return m.get('result', {})

    def js(self, expr, wait=False):
        r = self.cmd('Runtime.evaluate', expression=expr, returnByValue=True, awaitPromise=wait)
        if 'exceptionDetails' in r:
            raise RuntimeError(r['exceptionDetails'])
        return r['result'].get('value')

    def until(self, expr, tries=200):
        for _ in range(tries):
            if self.js(expr):
                return
            time.sleep(0.05)

    def close(self):
        requests.get('http://127.0.0.1:%d/json/close/%s' % (CDP, self.id))


def read_map():
    b = (ROOT / 'public' / 'visualizer.bin').read_bytes()
    magic, nk, nl, nn, nh, nt, frames, nd, first, period, dur, l0, l1, lp, rate = struct.unpack('<4s7I7f', b[:60])
    assert magic == b'VIZ6'
    t = np.frombuffer(b, '<f4', nk + nl + nn + nh + nt + 2 * nd, 60)
    kick, laser, note, heat_t, _ = np.split(t, np.cumsum([nk, nl, nn, nh]))
    at = 60 + 4 * len(t) + nk + 2 * nl
    height = np.frombuffer(b, np.uint8, nn, at)
    heat = np.frombuffer(b, np.uint8, nh, at + 2 * nn)
    full = np.frombuffer(b, np.uint8, frames, at + 2 * nn + nh + nt)
    return dict(kick=kick, laser=laser, note=note, height=height / 255, heat_t=heat_t, heat=heat / 255, full=full / 255, rate=rate, first=first, period=period)


def band_env(x, rate, lo, hi, smooth, R=1000):
    """Envelope of a band of x, as a function of time: returns (times, envelope) at R a second."""
    y = sg.sosfiltfilt(sg.butter(4, (lo, hi), btype='band', fs=rate, output='sos'), x)
    e = np.abs(sg.hilbert(np.append(y, np.zeros(len(y) % 2))))[: len(y)]
    e = sg.sosfiltfilt(sg.butter(2, smooth, fs=rate, output='sos'), e)
    t = np.arange(0, len(x) / rate, 1 / R)
    return t, np.interp(t, np.arange(len(x)) / rate, e)


def hear_kicks(t, low, e):
    """Kicks, by level alone: sudden large rises of the low band (`low`, 38-150 Hz), each timed
    on the wider band `e`: (start, steepest, peak) times, the start being 10% of the way up."""
    R = 1000
    r_low = np.maximum(np.gradient(low) * R, 0)
    r = np.maximum(np.gradient(e) * R, 0)
    p, _ = sg.find_peaks(r_low, height=np.percentile(r_low, 99.5) * 0.35, distance=int(0.16 * R))
    hits = []
    for q in p:
        if q < 110 or q > len(e) - 130:
            continue
        st = q - 40 + int(np.argmax(r[q - 40: q + 30]))
        pk = st + int(np.argmax(e[st: st + 70]))
        base = e[st - 60: st].min()
        if low[q: q + 60].max() - low[q - 60: q].min() < 0.35 * np.percentile(low, 99):
            continue
        on = st
        while on > st - 60 and e[on] - base > 0.1 * (e[pk] - base):
            on -= 1
        hits.append((t[on], t[st], t[pk]))
    return np.array(hits).reshape(-1, 3)


def xcorr_lag(ta, a, tb, b, span=0.2, R=1000):
    """Seconds by which b lags a (positive: b later), from the peak of their cross-correlation."""
    t0, t1 = max(ta[0], tb[0]) + span, min(ta[-1], tb[-1]) - span
    grid = np.arange(t0, t1, 1 / R)
    x = np.interp(grid, ta, a)
    x -= x.mean()
    best = (-2, 0)
    for lag in np.arange(-span, span, 0.001):
        y = np.interp(grid + lag, tb, b)
        y -= y.mean()
        c = (x * y).sum() / (np.sqrt((x * x).sum() * (y * y).sum()) + 1e-12)
        if c > best[0]:
            best = (c, lag)
    return best[1], best[0]


def record(page, at, pause):
    if NATURAL:                                          # no jump: wait for the track to get there
        while page.js('window.__audio.currentTime') < at - 0.3:
            time.sleep(0.1)
    else:
        page.js('window.__audio.currentTime = %f' % (at - 2.5))
        page.until('!window.__audio.seeking && window.__audio.readyState >= 3')
        time.sleep(2.5)
    page.js('window.__listenStart()', wait=True)
    if pause:
        time.sleep(SECONDS * 0.3)
        page.js("document.querySelector('.now-playing').click()")
        time.sleep(1.2)
        page.js("document.querySelector('.now-playing').click()")
        time.sleep(SECONDS * 0.7 + 2.5)
    else:
        time.sleep(SECONDS)
    d = json.loads(page.js('window.__listenStop()'))
    d['pcm'] = np.frombuffer(base64.b64decode(d['pcm']), '<f4')
    return d


def analyse(d, at, music, label):
    rate = d['rate']
    pcm = d['pcm'].astype(np.float64)
    frames = np.array(d['frames'])
    stamps = np.array(d['stamps'])
    times = np.array(d['times'])
    if len(frames) < 30 or len(pcm) < rate:
        print('%s: nothing recorded' % label)
        return None
    # Page time (s) of every recorded sample: the audio clock against the page's clock.
    off = np.median(stamps[:, 1] / 1e3 - stamps[:, 0])
    block = np.interp(np.arange(len(pcm)), times[:, 1], times[:, 0], right=np.nan)
    last = int(times[-1, 1])
    block[last:] = times[-1, 0] + (np.arange(last, len(pcm)) - last) / rate
    t_pcm = block + off
    # The picture, in page time; and the element's clock against it.
    ft, fct, fsum, fband, fy, paused = frames[:, 0] / 1e3, frames[:, 2], frames[:, 3], frames[:, 4], frames[:, 5], frames[:, 6]
    fring, fbright, fwarm = frames[:, 7], frames[:, 8], frames[:, 9]
    playing = paused == 0
    # What is heard: the low band's envelope, in page time.
    grid = np.arange(len(pcm)) / rate
    te, e = band_env(pcm, rate, 38, 680, 60)
    low = band_env(pcm, rate, 38, 150, 30)[1]
    page_t = np.interp(te, grid, t_pcm)
    heard = hear_kicks(page_t, low, e)
    r_snd = np.maximum(np.gradient(e) * 1000, 0)
    # The picture's rises.
    vt = np.arange(ft[0], ft[-1], 0.001)
    vis = np.interp(vt, ft, fsum)
    r_vis = np.maximum(np.gradient(vis) * 1000, 0)
    lag, corr = xcorr_lag(page_t, r_snd, vt, r_vis)
    # Each heard kick: when does the sphere start to swell, get half way, peak?
    rows = []
    for on, st, pk in heard:
        m = (ft > on - 0.12) & (ft < on + 0.2)
        if m.sum() < 5 or not playing[m].all():
            continue
        seg, tt = fsum[m], ft[m]
        i_pk = int(np.argmax(seg))
        base = seg[: i_pk + 1].min()
        if seg[i_pk] - base < 0.25 * (np.percentile(fsum, 99) - np.percentile(fsum, 5)):
            continue
        i_on = i_pk
        while i_on > 0 and seg[i_on - 1] - base > 0.15 * (seg[i_pk] - base):
            i_on -= 1
        rows.append((on, st, tt[i_on] - on, tt[i_pk] - on, tt[i_on] - st, tt[i_pk] - st))
    rows = np.array(rows).reshape(-1, 6)
    # The element's clock: the sound recorded at page time T against currentTime at T.
    ct_of = lambda T: np.interp(T, ft[playing], fct[playing])
    kicks_ct = ct_of(heard[:, 1]) if len(heard) else np.array([])
    near = lambda v, ref: ref[np.abs(ref[:, None] - v[None, :]).argmin(axis=0)] if len(ref) else v
    map_err = (near(kicks_ct, music['kick']) - kicks_ct) if len(kicks_ct) else np.array([])
    map_err = map_err[np.abs(map_err) < 0.08]
    med = lambda v: float(np.median(v)) * 1e3 if len(v) else float('nan')
    print('%s (%d frames at %.0f Hz, %d kicks heard, %d matched to a swell)' % (label, len(frames), 1 / np.median(np.diff(ft)), len(heard), len(rows)))
    drift = (fct - ft)[playing]
    print('   currentTime against the page clock: steps of %.1f ms (median), wander %.1f ms (sd)' % (np.median(np.diff(fct[playing])[np.diff(fct[playing]) > 0]) * 1e3, (drift - np.median(drift)).std() * 1e3))
    print('   picture rises lag sound rises by %+.0f ms (cross-correlation %.2f)' % (lag * 1e3, corr))
    if len(rows):
        print('   swell first drawn %+.0f ms from the kick\'s start (sd %.0f), its peak %+.0f ms (sd %.0f); from the steepest rise: %+.0f / %+.0f ms'
              % (med(rows[:, 2]), rows[:, 2].std() * 1e3, med(rows[:, 3]), rows[:, 3].std() * 1e3, med(rows[:, 4]), med(rows[:, 5])))
    print('   map kick - heard steepest rise, by currentTime: %+.0f ms (sd %.0f, n %d): the recorded sound trails currentTime by about that much less the map\'s own offset'
          % (med(map_err), map_err.std() * 1e3 if len(map_err) else 0, len(map_err)))
    # The laser: its pulses are heard in the site track as bursts of its lowest partial (472 Hz).
    # Each ring's first frame against the start of the nearest burst (half way up its rise).
    tone = band_env(pcm, rate, 430, 520, 40)[1]
    rise_t = np.maximum(np.gradient(tone) * 1000, 0)
    pk, _ = sg.find_peaks(rise_t, height=0.3 * np.percentile(rise_t, 99.5), distance=90)
    bursts = []
    for q in pk:
        if q < 80 or q > len(tone) - 80:
            continue
        lo_v, hi_v = tone[q - 60: q].min(), tone[q: q + 60].max()
        j = q - 60 + int(np.argmax(tone[q - 60: q + 60] >= 0.5 * (lo_v + hi_v)))
        bursts.append(page_t[j])
    bursts = np.array(bursts)
    ring_on = ft[1:][(fring[1:] > 0.004) & (np.diff(fring) > 0.003) & (np.r_[0, np.diff(fring)[:-1]] <= 0.003)]
    lasers = music['laser'][(music['laser'] > fct[playing].min()) & (music['laser'] < fct[playing].max())]
    ring_err = np.array([])
    if len(lasers) >= 6 and len(ring_on) and len(bursts) and len(rows) < 4:      # only where no drums get in the way
        ring_err = np.array([ring_on[np.argmin(np.abs(ring_on - b0))] - b0 for b0 in bursts])
        ring_err = ring_err[np.abs(ring_err) < 0.09]
        print('   laser: %d pulses in the map here, %d bursts heard at 472 Hz, %d ring starts drawn; ring first drawn %+.0f ms from the burst (sd %.0f, n %d)'
              % (len(lasers), len(bursts), len(ring_on), med(ring_err), ring_err.std() * 1e3 if len(ring_err) else 0, len(ring_err)))
    # Brightness of the current behind the sphere against the sound's level: the steepest fall
    # and rise of each (a drop-out and the return after it), if there is one in this window.
    lvl_t, lvl = band_env(pcm, rate, 38, 3000, 12)
    lvl_db = 20 * np.log10(np.maximum(lvl, 0) + 1e-6)
    if np.ptp(fbright[playing]) > 0.3 and lvl_db.max() - np.percentile(lvl_db, 2) > 14:
        mid_db = 0.5 * (np.percentile(lvl_db, 90) + lvl_db[200:-200].min())
        quiet = np.where(lvl_db[200:-200] < mid_db)[0] + 200
        mid_b = 0.5 * (fbright.max() + fbright.min())
        dim = np.where(fbright < mid_b)[0]
        if len(quiet) and len(dim):
            runs_q = np.split(quiet, np.where(np.diff(quiet) > 1)[0] + 1)
            longest = max(runs_q, key=len)
            runs_d = np.split(dim, np.where(np.diff(dim) > 1)[0] + 1)
            near_d = min(runs_d, key=lambda r_: abs(ft[r_[0]] - page_t[longest[0]]))
            print('   drop-out: sound falls through half at %.3f s and is back at %.3f s (track time); the current dims through half %+.0f ms from the fall and is back %+.0f ms from the return'
                  % (np.interp(page_t[longest[0]], ft, fct), np.interp(page_t[longest[-1]], ft, fct), (ft[near_d[0]] - page_t[longest[0]]) * 1e3, (ft[near_d[-1] + 1 if near_d[-1] + 1 < len(ft) else -1] - page_t[longest[-1]]) * 1e3))
    return dict(page_t=page_t, e=e, r_snd=r_snd, ft=ft, fct=fct, fsum=fsum, fband=fband, fy=fy, heard=heard, rows=rows, lag=lag,
                pcm=pcm, t_pcm=t_pcm, rate=rate, playing=playing, map_err=map_err, fring=fring, fbright=fbright, fwarm=fwarm, bursts=bursts, tone=tone, ring_err=ring_err)


def plot(a, music, at, label, path):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(3, 1, figsize=(22, 11), sharex=True, gridspec_kw={'height_ratios': [2, 2, 1.3]})
    t0 = a['ft'][0]
    f, tt, S = sg.spectrogram(a['pcm'], a['rate'], nperseg=512, noverlap=512 - 32)
    keep = f < 900
    T = np.interp(tt, np.arange(len(a['pcm'])) / a['rate'], a['t_pcm']) - t0
    ax[0].pcolormesh(T, f[keep], 10 * np.log10(S[keep] + 1e-12), cmap='magma', vmin=-95, vmax=-35, shading='auto')
    ax[0].set_ylabel('recorded sound: Hz')
    v = (a['fsum'] - a['fsum'].min()) / (np.ptp(a['fsum']) + 1e-9)
    ax[0].plot(a['ft'] - t0, 60 + 800 * v, color='w', lw=1.6, label='sphere brightness (drawn frames)')
    ax[0].legend(loc='upper right')
    ax[1].plot(a['page_t'] - t0, a['e'] / a['e'].max(), color='0.35', lw=1, label='sound, 38-680 Hz envelope')
    ax[1].plot(a['page_t'] - t0, a['r_snd'] / a['r_snd'].max(), color='tab:blue', lw=0.8, label='its rises')
    ax[1].step(a['ft'] - t0, v, where='post', color='tab:red', lw=1.6, label='sphere brightness')
    for on, st, pk in a['heard']:
        ax[1].axvline(on - t0, color='g', lw=1)
        ax[1].axvline(st - t0, color='g', lw=0.6, ls=':')
    # The map's kicks and notes, placed by the element's clock.
    pl = a['playing']
    lo, hi = a['fct'][pl].min(), a['fct'][pl].max()
    if hi - lo < SECONDS * 2:
        to_page = lambda c: np.interp(c, a['fct'][pl], a['ft'][pl]) - t0
        for k in music['kick'][(music['kick'] > lo) & (music['kick'] < hi)]:
            ax[1].plot([to_page(k)], [1.04], 'rv', ms=6)
        for k in music['laser'][(music['laser'] > lo) & (music['laser'] < hi)]:
            ax[2].axvline(to_page(k), color='m', lw=0.7)
        n = np.clip(np.searchsorted(music['note'], a['fct'], side='right') - 1, 0, len(music['note']) - 1)
        ax[2].step(a['ft'] - t0, music['height'][n], where='post', color='tab:orange', lw=1.4, label='hum note in the map (0 low .. 1 high)')
        ax[2].plot(a['ft'] - t0, np.interp(a['fct'], np.arange(len(music['full'])) / music['rate'], music['full']), color='0.6', lw=1, label='fullness in the map')
    y = np.where((a['fy'] >= 0) & (a['fband'] > 0.3), 1 - (a['fy'] - 0.3) / 0.4, np.nan)
    ax[2].plot(a['ft'] - t0, y, color='k', lw=1.2, label='height of the sphere\'s band (drawn)')
    ax[2].plot(a['ft'] - t0, a['fbright'], color='tab:green', lw=1.2, label='brightness of the current (drawn)')
    ax[2].plot(a['ft'] - t0, a['fring'] / (a['fring'].max() + 1e-9), color='tab:purple', lw=1, label='laser rings (ink beyond the sphere)')
    ax[2].plot(a['page_t'] - t0, a['tone'] / (a['tone'].max() + 1e-9), color='c', lw=0.7, label='sound at 472 Hz (the laser\'s lowest partial)')
    ax[2].plot(a['ft'] - t0, np.clip(a['fwarm'] * 3, 0, 1.1), color='tab:red', lw=0.8, label='warmth of the sphere (red less blue, x3)')
    ax[2].set_ylim(-0.1, 1.15); ax[2].legend(loc='upper right', ncol=3, fontsize=8)
    ax[1].legend(loc='upper right'); ax[1].set_ylim(0, 1.1)
    ax[1].set_ylabel('green: kicks heard (start, steepest)\nred marks: map kicks')
    ax[2].set_xlabel('page time (s) from the start of the recording; magenta lines: laser pulses in the map')
    ax[0].set_title('%s: picture rises lag sound rises by %+.0f ms' % (label, a['lag'] * 1e3))
    plt.tight_layout(); plt.savefig(path, dpi=70); plt.close()


music = read_map()
page = Page()
page.js("document.querySelector('.now-playing').click()")
page.until('!!window.__audio && !window.__audio.paused && window.__audio.readyState >= 3', 400)
time.sleep(2.5)                                          # the fade in
if WRAP:                                                 # play over the end of the track and round to its start
    page.js('window.__audio.currentTime = window.__audio.duration - 3')
    time.sleep(1)
    page.until('window.__audio.currentTime < 5', 400)
info = None
summary = []
for at in windows:
    label = 'track %.0f s%s%s%s' % (at, ' (phone)' if PHONE else '', ' with a pause' if PAUSE else '', (' after looping' if WRAP else '') if NATURAL else ' after a jump')
    d = record(page, at, PAUSE)
    if info is None:
        info = 'audio context: %.0f Hz, base latency %.1f ms, output latency %.1f ms' % (d['rate'] * 4, d['base'] * 1e3, (d['out'] or 0) * 1e3)
        print(info)
    a = analyse(d, at, music, label)
    if a is None:
        continue
    summary.append((at, a))
    if plots:
        Path(plots).mkdir(parents=True, exist_ok=True)
        plot(a, music, at, label, str(Path(plots) / ('listen-%03d%s%s.png' % (at, '-phone' if PHONE else '', '-pause' if PAUSE else ''))))
page.close()
rows = np.concatenate([a['rows'] for _, a in summary if len(a['rows'])]) if summary else np.zeros((0, 6))
if len(rows):
    print('all windows: swell first drawn %+.0f ms from the heard start of the kick, peak %+.0f ms; from its steepest rise %+.0f / %+.0f ms (n %d)'
          % (tuple(np.median(rows[:, i]) * 1e3 for i in (2, 3, 4, 5)) + (len(rows),)))
