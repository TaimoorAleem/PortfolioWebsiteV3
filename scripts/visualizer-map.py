"""Builds the background visualizer's map of the music: public/visualizer.bin.

The site's background (src/shared/VortexBackdrop.tsx) is a visualizer for the background
track, public/audio/slowed-and-muffled.mp3: a slowed, low-passed copy of a song. Nothing is
listened for while it plays. Everything the picture reacts to is worked out here, once, and
the site looks up where the track is (src/shared/beatMap.ts reads the file this writes).

The site track has nothing above about 700 Hz, so its drums, hats and voice can't be told
apart in it. They are found in the ORIGINAL recording instead, and their times moved onto the
site track's timeline. The original is only ever read here: it is not part of the site.

    python -I scripts/visualizer-decode.py public/audio/slowed-and-muffled.mp3 site.wav
    python -I scripts/visualizer-decode.py "<the original>.mp3" orig.wav
    python -I scripts/visualizer-map.py orig.wav site.wav [--plots <dir>]

(both WAVs mono, same sample rate, 32 kHz; needs numpy and scipy, matplotlib for --plots).

What it does
  1. Alignment. The site track is the original played slower (a plain resample: pitch drops
     with speed) from a little way in. The speed is found by sliding the original's low-band
     onset envelope, stretched by each candidate factor, over the site track's; the offset is
     then checked in 20 s windows along the whole song and in a second band.
         site_time = original_time / FACTOR + OFFSET
  2. Parts, from the original (frequencies below are the original's):
       kick    sudden rises of the 45-130 Hz band, well above what a bass note makes, that
               are not a snare; timed on the 45-800 Hz band (what is still heard on the site)
       snare   a sharp rise in 1.8-5 kHz that rings on there and in 7.5-14 kHz for a tenth of a
               second, with a rise in 160-300 Hz and none in the kick's band
       hats    the remaining sharp rises of the 7.5-14 kHz band
       bass    the 45-130 Hz band's sustained level (a running low percentile, which the
               short kicks don't lift)
       lead    voice / lead line: the harmonic part (median-filter separation) of 600-3500 Hz,
               less its own slow floor (the pads hold; a voice comes and goes)
       chords  12-bin chroma of 250-2000 Hz averaged per beat; its centre on the circle of
               fifths is one number that steps when the chord changes
       energy  loudness over a few beats
       loop    the "stuck record" stretch: the waveform repeats itself exactly every beat
       hard    the distorted riff (marked by hand, see HARD) and the other sections from the
               drums: intro (before the first kick), breaks (no kick for a while), the fade
  3. The beat grid (first beat, period) is fitted to the kicks. The site draws 8 frames to the
     beat, in step with this grid, and the per-frame channels below are sampled on it.

File layout (little-endian), see src/shared/beatMap.ts:
  u32 'VIZ1', u32 frames, u32 kicks, u32 snares, u32 hats, f32 first beat (s), f32 beat period (s),
  f32 seconds of the track, then f32 times of kicks, snares, hats (s, site track), then u8
  strengths of kicks, snares, hats, then u8 per frame: bass, lead, chord, energy, mode.
"""
import struct
import sys
from pathlib import Path

import numpy as np
import scipy.ndimage as ndi
import scipy.signal as sg
from scipy.io import wavfile

FRAMES_PER_BEAT = 8
# Where the track hits hardest, in site-track seconds: everything stops for a beat at 7:21 and
# the distorted riff comes in on the next one, twelve bars long; it returns before the fade.
HARD = [(441.2, 468.3), (509.0, 533.8)]
KICK_MIN = 0.4       # of a typical strong hit's rise in its band
SNARE_MIN = 0.8      # ring in the two top bands less the thump under it
HAT_MIN = 0.16
MODE_PLAIN, MODE_INTRO, MODE_BREAK, MODE_LOOP, MODE_HARD, MODE_OUT = 0, 1, 2, 3, 4, 5

args = [a for a in sys.argv[1:] if not a.startswith('--')]
plots = Path(sys.argv[sys.argv.index('--plots') + 1]) if '--plots' in sys.argv else None
sr, orig = wavfile.read(args[0])
sr2, site = wavfile.read(args[1])
assert sr == sr2 and orig.ndim == 1 and site.ndim == 1
orig = orig.astype(np.float32) / 32768
site = site.astype(np.float32) / 32768
site_dur = len(site) / sr


def band(x, lo, hi):
    if hi >= sr / 2:
        return sg.sosfiltfilt(sg.butter(4, lo, btype='high', fs=sr, output='sos'), x)
    return sg.sosfiltfilt(sg.butter(4, (lo, hi), btype='band', fs=sr, output='sos'), x)


def envelope(x, lo, hi, smooth, rate):
    """Hilbert envelope of a band, low-passed at `smooth` Hz, at `rate` samples a second."""
    y = band(x, lo, hi)
    n = len(y)
    e = np.abs(sg.hilbert(y, 1 << int(np.ceil(np.log2(n))))[:n])
    e = sg.sosfiltfilt(sg.butter(2, smooth, fs=sr, output='sos'), e)
    return sg.resample_poly(e, 1, sr // rate).astype(np.float32)


def rise(e, rate):
    return np.maximum(np.gradient(e) * rate, 0)


# ---- 1. alignment -----------------------------------------------------------------------
R = 200
rs = rise(envelope(site, 40, 150, 30, R), R)
best = (-1.0, 0.0, 0.0)
for f0 in (0.85, 0.80, 0.90, 0.75, 0.95, 1.0):          # the bands follow the pitch, so try a few
    ro = rise(envelope(orig, 40 / f0, 150 / f0, 30, R), R)
    for f in np.arange(f0 - 0.025, f0 + 0.025, 0.0005):
        stretched = np.interp(np.arange(int(len(ro) / f)) * f, np.arange(len(ro)), ro)
        n = 1 << int(np.ceil(np.log2(len(rs) + len(stretched))))
        cc = np.fft.irfft(np.fft.rfft(rs - rs.mean(), n) * np.conj(np.fft.rfft(stretched - stretched.mean(), n)))
        k = int(np.argmax(cc))
        score = cc[k] / np.sqrt((rs ** 2).sum() * (stretched ** 2).sum())
        if score > best[0]:
            best = (score, f, (k if k < n // 2 else k - n) / R)
    if best[0] > 0.5:
        break
FACTOR = round(best[1], 4)
print('alignment: factor %.4f, coarse offset %.3f s, correlation %.3f' % (FACTOR, best[2], best[0]))

R = 1000
report = []
offsets = {}
for name, lo, hi in (('40-150 Hz', 40, 150), ('250-600 Hz', 250, 600)):
    rs = rise(envelope(site, lo, hi, 60, R), R)
    ro = rise(envelope(orig, lo / FACTOR, hi / FACTOR, 60, R), R)
    rows = []
    for c in np.arange(15, site_dur - 20, 15):
        a = rs[int((c - 10) * R): int((c + 10) * R)]
        ts = c - 10 + np.arange(len(a)) / R
        cands = np.arange(best[2] - 0.15, best[2] + 0.15, 0.001)
        sc = []
        for off in cands:
            b = np.interp((ts - off) * FACTOR * R, np.arange(len(ro)), ro, left=0, right=0)
            sc.append((a * b).sum() / np.sqrt((a * a).sum() * (b * b).sum() + 1e-12))
        k = int(np.argmax(sc))
        rows.append((c, cands[k], sc[k]))
    rows = np.array(rows)
    good = rows[:, 2] > 0.4
    slope = np.polyfit(rows[good, 0], rows[good, 1], 1)[0]
    offsets[name] = rows
    report.append('  %s: offset %.4f s (median of %d windows, spread %.1f ms, drift %.2f ms over the song)'
                  % (name, np.median(rows[good, 1]), good.sum(), rows[good, 1].std() * 1e3, slope * site_dur * 1e3))
OFFSET = float(np.median(offsets['40-150 Hz'][offsets['40-150 Hz'][:, 2] > 0.4, 1]))
print('\n'.join(report))
print('site_time = original_time / %.4f %+.4f' % (FACTOR, OFFSET))

# A plain resample or a time-stretch? Compare the two spectra with the frequency axis scaled.
for c in (60, 250, 445):
    n = 1 << 16
    a = site[int(c * sr): int(c * sr) + n]
    b = orig[int((c - OFFSET) * FACTOR * sr):][: int(n * FACTOR)]
    A, B = np.abs(np.fft.rfft(a * np.hanning(len(a)))), np.abs(np.fft.rfft(b * np.hanning(len(b))))
    fa, fb = np.fft.rfftfreq(len(a), 1 / sr), np.fft.rfftfreq(len(b), 1 / sr)
    grid = np.geomspace(60, 500, 2000)
    la = np.log(np.interp(grid, fa, A) + 1e-6)
    corr = lambda r: np.corrcoef(la, np.log(np.interp(grid / r, fb, B) + 1e-6))[0, 1]
    ratios = np.arange(0.7, 1.1, 0.001)
    r = ratios[int(np.argmax([corr(q) for q in ratios]))]
    print('  pitch at %3d s: site/original frequency ratio %.3f (corr %.2f; at ratio 1: %.2f)' % (c, r, corr(r), corr(1.0)))


def to_site(t):
    return t / FACTOR + OFFSET


def to_orig(t):
    return (t - OFFSET) * FACTOR


# ---- 2. the parts -----------------------------------------------------------------------
R = 1000
e_low = envelope(orig, 45, 130, 60, R)
e_wide = envelope(orig, 45, 800, 120, R)
e_body = envelope(orig, 160, 300, 100, R)
e_snr = envelope(orig, 1800, 5000, 150, R)
e_hat = envelope(orig, 7500, 14000, 150, R)
r_low, r_wide, r_body, r_snr, r_hat = (rise(e, R) for e in (e_low, e_wide, e_body, e_snr, e_hat))


def peaks(r, floor, gap):
    p, _ = sg.find_peaks(r, height=floor, distance=int(gap * R))
    return p


def near_max(r, p, before, after):
    """Largest value of r within [p - before, p + after] ms, for each index in p."""
    return np.array([r[max(0, q - before): q + after + 1].max() for q in p])


def near_arg(r, p, before, after):
    return np.array([max(0, q - before) + int(np.argmax(r[max(0, q - before): q + after + 1])) for q in p])


# Scales: a "typical strong hit" of each band.
s_low, s_body, s_snr, s_hat = (np.percentile(r[peaks(r, np.percentile(r, 99) * 0.2, 0.06)], 90) for r in (r_low, r_body, r_snr, r_hat))

# Snare: a sharp rise in 1.8-5 kHz that stays up (a snare rings for a tenth of a second up
# there and in the hats' band; a kick's click is gone at once), with the body under it and no
# thump: the kick and the snare never share a beat in this song. Levels are in units of each
# band's own loud level (its 98th percentile).
def level(e, p, a, z):
    """Mean of the envelope from a to z ms after each index in p."""
    return np.array([e[q + a: q + z].mean() for q in p]) / np.percentile(e, 98)


def jump(e, p, a, z):
    """How far the envelope climbs: its peak from a to z ms after, less its low just before."""
    return np.array([e[q + a: q + z].max() - e[max(0, q - 50): max(1, q - 5)].min() for q in p]) / np.percentile(e, 98)


p = peaks(r_snr, 0.45 * s_snr, 0.12)
p = p[(p > 60) & (p < len(e_snr) - 100)]
ring = (level(e_snr, p, 10, 80) + level(e_hat, p, 10, 80)) / 2
keep = (2 * ring - jump(e_low, p, -10, 60) > SNARE_MIN) & (jump(e_body, p, -15, 50) > 0.5)
snare_i, snare_s = p[keep], ring[keep]

# Kick: a strong low rise (a bass note's is weaker) that is not under a snare.
p = peaks(r_low, 0.3 * s_low, 0.1)
strength = r_low[p] / s_low
keep = (strength > KICK_MIN) & np.array([np.abs(snare_i - q).min() > 45 for q in p])
kick_i = near_arg(r_wide, p[keep], 30, 10)              # timed where the audible thump rises fastest
kick_s = strength[keep]

# Hats: what is left of the top band's sharp rises.
p = peaks(r_hat, HAT_MIN * s_hat, 0.05)
far = np.array([np.abs(snare_i - q).min() > 30 for q in p])
hat_i, hat_s = p[far], r_hat[p[far]] / s_hat

kick_t, snare_t, hat_t = to_site(kick_i / R), to_site(snare_i / R), to_site(hat_i / R)

# ---- 3. the beat grid, fitted to the kicks ----------------------------------------------
P = 0.48 / FACTOR if abs(FACTOR - 0.85) < 0.01 else None
strong = kick_s > np.median(kick_s)
if P is None:                                            # no prior: take it from the autocorrelation
    z = np.interp(np.arange(0, site_dur, 0.002), to_site(np.arange(len(r_low)) / R), r_low)
    ac = np.fft.irfft(np.abs(np.fft.rfft(z - z.mean(), 1 << 20)) ** 2)
    P = (200 + int(np.argmax(ac[200:400]))) * 0.002
FIRST = (np.angle(np.exp(2j * np.pi * kick_t[strong] / P).mean()) / (2 * np.pi) * P) % P
for _ in range(6):
    k = np.round((kick_t - FIRST) / P)
    on = strong & (np.abs(kick_t - FIRST - k * P) < 0.04)
    P, FIRST = np.polyfit(k[on], kick_t[on], 1)
FIRST %= P
spread = (kick_t[on] - FIRST - k[on] * P).std()
FP = P / FRAMES_PER_BEAT
frames = int((site_dur - FIRST) / FP)
frame_t = FIRST + np.arange(frames) * FP
print('beat grid: first %.4f s, period %.6f s (%.3f bpm), %d kicks on it within %.1f ms (sd)' % (FIRST, P, 60 / P, on.sum(), spread * 1e3))
for name, t in (('kick', kick_t), ('snare', snare_t), ('hat', hat_t)):
    d = (t - FIRST) / FP
    d = (d - np.round(d)) * FP * 1e3
    print('  %-5s %4d events; off the frame grid by %.1f ms (mean), %.1f ms (median abs)' % (name, len(t), d.mean(), np.median(np.abs(d))))


def per_frame(e, rate, how=np.mean):
    """One value per frame from an envelope sampled on the original's timeline."""
    i = np.clip((to_orig(np.append(frame_t, frame_t[-1] + FP)) * rate).astype(int), 0, len(e) - 1)
    return np.array([how(e[a: max(b, a + 1)]) for a, b in zip(i[:-1], i[1:])])


def unit(v, top=95):
    return np.clip(v / (np.percentile(v, top) + 1e-12), 0, 1)


# Bass: the low band's sustained level.
RB = 200
bass_env = ndi.percentile_filter(e_low[:: R // RB], 30, size=int(0.16 * RB))
bass = unit(per_frame(bass_env, RB))

# Energy: loudness over a few beats.
power = sg.resample_poly(sg.sosfiltfilt(sg.butter(2, 1 / (6 * P * FACTOR), fs=sr, output='sos'), orig.astype(np.float64) ** 2), 1, sr // RB)
energy = unit(np.sqrt(np.maximum(per_frame(power, RB), 0)), 90)

# Lead / voice: harmonic part of 600-3500 Hz, less its slow floor.
x16 = sg.resample_poly(orig, 1, 2)
f, _, Z = sg.stft(x16, sr // 2, nperseg=1024, noverlap=1024 - 160, padded=False, boundary=None)
M = np.abs(Z).astype(np.float32)
sel = (f >= 600) & (f <= 3500)
Ms = M[sel]
H = ndi.median_filter(Ms, size=(1, 17))
Pm = ndi.median_filter(Ms, size=(17, 1))
lead_raw = ((H ** 2 / (H ** 2 + Pm ** 2 + 1e-12) * Ms) ** 2).sum(axis=0) ** 0.5
RL = (sr // 2) / 160
lead_raw = np.concatenate([np.full(int(512 / 160), lead_raw[0]), lead_raw])     # frame centres -> time
floor = ndi.percentile_filter(lead_raw, 15, size=int(8 * RL))
lead_env = ndi.uniform_filter1d(np.maximum(lead_raw - 1.15 * floor, 0), int(0.12 * RL))
lead = unit(per_frame(lead_env, RL))

# Chords: per-beat chroma, its centre on the circle of fifths.
f, _, Z = sg.stft(x16, sr // 2, nperseg=4096, noverlap=4096 - 640, padded=False, boundary=None)
sel = (f >= 250) & (f <= 2000)
C = np.zeros((12, Z.shape[1]), np.float32)
pc = np.round(12 * np.log2(f[sel] / 440.0)).astype(int) % 12
np.add.at(C, pc, np.abs(Z[sel]) ** 2)
RC = (sr // 2) / 640
lag = int(2048 / 640)
beats = frames // FRAMES_PER_BEAT + 1
angle = np.zeros(beats)
clarity = np.zeros(beats)
fifths = np.exp(2j * np.pi * ((7 * np.arange(12)) % 12) / 12)
for b in range(beats):
    a = int(to_orig(FIRST + b * P) * RC) - lag
    z = int(to_orig(FIRST + (b + 1) * P) * RC) - lag
    c = C[:, max(0, a): max(1, z)].sum(axis=1)
    c = c / (c.sum() + 1e-12)
    v = (c * fifths).sum()
    angle[b], clarity[b] = np.angle(v), np.abs(v)
home = np.angle(np.exp(1j * angle).mean())
turn = np.angle(np.exp(1j * (angle - home)))            # -pi..pi about the song's own centre
turn = ndi.median_filter(turn, size=3, mode='nearest')  # a lone odd beat is not a chord change
lo, hi = np.percentile(turn, [4, 96])
chord_beat = np.clip((turn - (lo + hi) / 2) / ((hi - lo) / 2), -1, 1)
chord = np.repeat(chord_beat, FRAMES_PER_BEAT)[:frames]

# The stuck-record loop: the waveform repeats itself a beat later.
x8 = sg.resample_poly(orig, 1, 4)
r8 = sr / 4
Bo = int(round(P * FACTOR * r8))
loop = np.zeros(frames, bool)
corr = np.zeros(frames)
for n in range(FRAMES_PER_BEAT, frames):
    a = int(to_orig(frame_t[n]) * r8)
    cur, prev = x8[a: a + Bo], x8[a - Bo: a]
    if a - Bo < 0 or len(cur) < Bo:
        continue
    corr[n] = (cur * prev).sum() / (np.sqrt((cur ** 2).sum() * (prev ** 2).sum()) + 1e-9)
run = ndi.binary_opening(corr > 0.9, np.ones(4 * FRAMES_PER_BEAT))          # at least 4 beats of it
labels, count = ndi.label(run)
loops = []
for i in range(1, count + 1):
    idx = np.flatnonzero(labels == i)
    a = (idx[0] // FRAMES_PER_BEAT) * FRAMES_PER_BEAT + (FRAMES_PER_BEAT if idx[0] % FRAMES_PER_BEAT else 0)
    z = idx[-1] + FRAMES_PER_BEAT                       # the last repeat plays through
    if energy[a:z].mean() > 0.2:
        loop[a:z] = True
        loops.append((frame_t[a], frame_t[min(z, frames - 1)]))

# Sections.
mode = np.full(frames, MODE_PLAIN, np.uint8)
drop = kick_t[0]
gap = np.array([np.abs(kick_t - t).min() for t in frame_t])
mode[gap > 1.6 * P] = MODE_BREAK
mode[frame_t < drop - FP / 2] = MODE_INTRO
for a, z in HARD:
    mode[(frame_t >= a) & (frame_t < z)] = MODE_HARD
mode[loop] = MODE_LOOP
tail = np.flatnonzero(energy > 0.25)[-1]
mode[tail:] = MODE_OUT


def spans(m):
    idx = np.flatnonzero(mode == m)
    if not len(idx):
        return 'none'
    cut = np.flatnonzero(np.diff(idx) > 1)
    return ', '.join('%.1f-%.1f' % (frame_t[a], frame_t[z] + FP) for a, z in zip(np.r_[idx[0], idx[cut + 1]], np.r_[idx[cut], idx[-1]]))


print('sections (site s): intro %s | breaks %s | loop %s | hard %s | out %s'
      % (spans(MODE_INTRO), spans(MODE_BREAK), spans(MODE_LOOP), spans(MODE_HARD), spans(MODE_OUT)))
if plots:
    for a, z in ((14, 60), (190, 260), (360, 440), (441, 468)):
        row = []
        for name, t in (('kick', kick_t), ('snare', snare_t)):
            q = np.round((t[(t >= a) & (t < z)] - FIRST) / (P / 2)).astype(int) % 16
            row.append('%s %s' % (name, ' '.join('%2d' % c for c in np.bincount(q, minlength=16))))
        print('  %3d-%3d s, hits per half beat of an 8-beat bar: %s' % (a, z, ' | '.join(row)))
print('first kick (the drop) at %.3f s' % drop)

# ---- 4. write ---------------------------------------------------------------------------
byte = lambda v: np.clip(np.round(v * 255), 0, 255).astype(np.uint8)
out = Path(__file__).resolve().parent.parent / 'public' / 'visualizer.bin'
blob = struct.pack('<4sIIIIfff', b'VIZ1', frames, len(kick_t), len(snare_t), len(hat_t), FIRST, P, site_dur)
blob += kick_t.astype('<f4').tobytes() + snare_t.astype('<f4').tobytes() + hat_t.astype('<f4').tobytes()
blob += byte(kick_s / np.percentile(kick_s, 95)).tobytes() + byte(snare_s / np.percentile(snare_s, 95)).tobytes() + byte(hat_s / np.percentile(hat_s, 95)).tobytes()
blob += byte(bass).tobytes() + byte(lead).tobytes() + byte(chord * 0.5 + 0.5).tobytes() + byte(energy).tobytes() + mode.tobytes()
out.write_bytes(blob)
print('wrote %s: %d bytes, %d frames (%d a beat), %d kicks, %d snares, %d hats' % (out, len(blob), frames, FRAMES_PER_BEAT, len(kick_t), len(snare_t), len(hat_t)))

# ---- 5. plots ---------------------------------------------------------------------------
if plots:
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    plots.mkdir(parents=True, exist_ok=True)
    np.savez(plots / 'map.npz', kick_t=kick_t, snare_t=snare_t, hat_t=hat_t, kick_s=kick_s, snare_s=snare_s, hat_s=hat_s,
             frame_t=frame_t, bass=bass, lead=lead, chord=chord, energy=energy, mode=mode, first=FIRST, period=P,
             factor=FACTOR, offset=OFFSET)

    fig, ax = plt.subplots(3, 1, figsize=(13, 10))
    for name, rows in offsets.items():
        ax[0].plot(rows[:, 0], rows[:, 1] * 1e3, 'o-', label=name)
        ax[1].plot(rows[:, 0], rows[:, 2], 'o-', label=name)
    ax[0].set_title('site_time = original_time / %.4f %+.4f s: local offset in 20 s windows (onset envelopes)' % (FACTOR, OFFSET))
    ax[0].set_ylabel('offset (ms)'); ax[0].legend(); ax[1].set_ylabel('correlation'); ax[1].set_xlabel('site time (s)')
    rs = rise(envelope(site, 40, 150, 60, R), R)
    ts = 441 + np.arange(6 * R) / R
    ax[2].plot(ts, rs[441 * R: 447 * R] / rs.max(), label='site track, low-band onsets')
    ax[2].plot(ts, -np.interp(to_orig(ts) * R, np.arange(len(r_low)), r_low) / r_low.max(), label='original, mapped (flipped)')
    for t in kick_t[(kick_t > 441) & (kick_t < 447)]:
        ax[2].axvline(t, color='r', lw=0.6)
    ax[2].legend(); ax[2].set_xlabel('site time (s) - the riff at 441 s; red: kicks in the map')
    plt.tight_layout(); plt.savefig(plots / 'alignment.png', dpi=90); plt.close()

    def window(t0, t1, name):
        fig, ax = plt.subplots(7, 1, figsize=(20, 13), sharex=True)
        ts = np.arange(t0, t1, 1 / R)
        io = np.clip((to_orig(ts) * R).astype(int), 0, len(e_low) - 1)
        rows = (('kick: 45-130 Hz', e_low, kick_t, kick_s, 'r'), ('snare: 1.8-5 kHz', e_snr, snare_t, snare_s, 'm'), ('hats: 7.5-14 kHz', e_hat, hat_t, hat_s, 'g'))
        for a, (label, e, t, s, col) in zip(ax, rows):
            a.plot(ts, e[io], lw=0.7, color='0.3')
            m = (t >= t0) & (t < t1)
            a.vlines(t[m], 0, e[io].max() * np.clip(s[m] / np.percentile(s, 95), 0.15, 1), color=col, lw=1.4)
            a.set_ylabel(label)
        fm = (frame_t >= t0) & (frame_t < t1)
        for a, (label, v) in zip(ax[3:], (('bass', bass), ('lead / voice', lead), ('chord (fifths)', chord), ('energy', energy))):
            a.step(frame_t[fm], v[fm], where='post'); a.set_ylabel(label)
        b0 = int(np.ceil((t0 - FIRST) / P))
        for a in ax:
            for b in range(b0, int((t1 - FIRST) / P) + 1):
                a.axvline(FIRST + b * P, color='k', alpha=0.18, lw=0.8)
        ax[-1].set_xlabel('site time (s); grey: beats')
        plt.tight_layout(); plt.savefig(plots / name, dpi=80); plt.close()

    window(18, 44, 'parts-018.png')
    window(262, 292, 'parts-262-loop.png')
    window(436, 462, 'parts-436-riff.png')

    fig, ax = plt.subplots(6, 1, figsize=(20, 12), sharex=True)
    dens = lambda t: np.histogram(t, bins=np.arange(0, site_dur + 2, 2))[0] / 2
    xs = np.arange(0, site_dur, 2)[: len(dens(kick_t))]
    ax[0].plot(xs, dens(kick_t), 'r', label='kicks/s'); ax[0].plot(xs, dens(snare_t), 'm', label='snares/s'); ax[0].plot(xs, dens(hat_t), 'g', label='hats/s'); ax[0].legend(loc='upper right')
    for a, (label, v) in zip(ax[1:], (('bass', bass), ('lead / voice', lead), ('chord', chord), ('energy', energy), ('mode', mode))):
        a.plot(frame_t, v, lw=0.6); a.set_ylabel(label)
    ax[-1].set_yticks(range(6)); ax[-1].set_yticklabels(['plain', 'intro', 'break', 'loop', 'hard', 'out'])
    ax[-1].set_xticks(np.arange(0, site_dur, 20)); ax[-1].set_xlabel('site time (s)')
    plt.tight_layout(); plt.savefig(plots / 'song.png', dpi=80); plt.close()
