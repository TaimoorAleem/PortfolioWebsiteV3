"""Builds the background visualizer's map of the music: public/visualizer.bin.

The site's background (src/shared/SphereViz.tsx, the sphere, and src/shared/VortexBackdrop.tsx,
the current behind it) is a visualizer for the background track,
public/audio/slowed-and-muffled.mp3. Nothing is listened for while it plays: everything the
picture reacts to is worked out here, once, and the site looks up where the track is
(src/shared/beatMap.ts reads the file this writes).

The site track is an instrumental, slowed to 0.85 of its speed (pitch drops with it) and
low-passed, so its drums, its high "laser" synth and its layers can't be told apart in it.
They are found in the instrumental it was made from, at full quality, and their times moved
onto the site track's timeline:

    site_time = original_time / 0.85        (no offset; checked by cross-correlation)

That original is only ever read here. It is not part of the site and is never committed.

    python -I scripts/visualizer-decode.py Original.mp3 orig.wav 44100
    python -I scripts/visualizer-map.py orig.wav [--plots <dir>]

(mono WAV at 44.1 kHz, or a .npy of the same samples; needs numpy and scipy, matplotlib for
--plots; about two minutes.) scripts/visualizer-listen.py then checks the result against what
the page really plays. All times below are site-track seconds; frequencies are the original's.

What is found, and how
  kicks    Every drum hit shows as a sharp rise of the 150-900 Hz band. A kick drum is one whose
           pitch sweep ends in a thump at 28-52 Hz (under the bass guitar): a burst there, at
           least half the size of the strong ones nearby. Snares (no thump, a noise tail) and
           bass notes (no sharp attack) are left out. Timed where the 35-800 Hz band (what the
           site track still plays of it) starts its rise: 10% of the way up. Strength: the
           size of the thump.
  lasers   The high gated synth: a comb of partials 555 Hz apart from 4 to 14 kHz. It is found
           by the spectrum's autocorrelation at that spacing (two bands, 3.8-8 and 9-13.8 kHz),
           at the level that synth always has, and each pulse is timed where the comb's level
           crosses half of the pulse's own. Pulses with no other within two bars are dropped.
  hum      The sustained chords and drones: the 150-1100 Hz spectrum with the drums filtered
           out (median over time). A change of note or chord is a peak in how different the
           spectrum just after a moment is from the one just before; it is timed where the
           partials that change are half way across. Between changes the hum has one height:
           where the weight of its partials sits (log frequency), stretched to the range it
           covers over the surrounding minute. From the deep humming layer's entry to the end
           of its tune the band is 90-1100 Hz, so that layer leads. Its strength, 50 times a
           second: the level of that sustained part, on a 50 dB scale (the faint held note that
           fades in before the beat drops is some 35 dB down).
  fullness How many of the layers are playing: the level of five bands (35-120, 120-400,
           400-2000, 2000-6000, 6000-14000 Hz), each against its usual level over a 26-30 dB
           range, weighted toward what the site track still plays. Loudness itself hardly moves
           (the track is heavily compressed); this drops when layers drop out.
  loop     The stuck record: from its start the waveform repeats itself exactly, a beat at a
           time (found from the waveform's own repetition), and goes on under the new layers
           until the near-silence before the drop (found from the fullness).
  wave     The twisting toward the end of the loop: the 600-6000 Hz level, averaged over a
           beat (the loop itself then cancels out), against its level in the plain loop. It
           dips once a bar, deeper and deeper. Kept 50 times a second, with how deep the dips
           have got (`twist`, 0..1) as a curve.
  heat     The sphere's colour, one curve: 0 cool silver, to about 0.2 a gentle warmth that
           follows the weight of the kick drum over the last several seconds, 0.45 warm amber,
           1 molten gold. Gold is only reached at the drops, whose edges are measured: the
           return of the sound after each near-silence, and the distorted riff's own band
           (400-2000 Hz) standing above its level elsewhere.

File layout (little-endian), see src/shared/beatMap.ts:
  u32 'VIZ3', u32 kicks, u32 lasers, u32 notes, u32 heat points, u32 twist points, u32 frames,
  f32 first beat, f32 beat period, f32 track seconds, f32 loop start, f32 loop end,
  f32 loop period, f32 frames a second,
  f32 times of: kicks, lasers, notes, heat points, twist points,
  u8: kick strengths, laser strengths, laser lengths (units of 4 ms), note heights (0 low ..
  255 high), heat values, twist values,
  u8 per frame: fullness, hum strength, wave (128 = level, lower = a dip).
"""
import struct
import sys
from pathlib import Path

import numpy as np
import scipy.ndimage as ndi
import scipy.signal as sg

SPEED = 0.85          # the site track is the original at this speed
RATE = 50             # per-frame channels, a second of site time
LASER_F0 = 555.5      # Hz between the laser synth's partials
DEEP = (287.0, 318.0)  # s: the deep humming layer's tune (its entry is measured, see below)

argv = sys.argv[1:]
plots = None
if '--plots' in argv:
    i = argv.index('--plots')
    plots = Path(argv[i + 1])
    plots.mkdir(parents=True, exist_ok=True)
    del argv[i: i + 2]
src = argv[0]
if src.endswith('.npy'):
    x = np.load(src).astype(np.float32)
    sr = 44100
else:
    from scipy.io import wavfile
    sr, x = wavfile.read(src)
    assert x.ndim == 1
    x = x.astype(np.float32) / 32768
assert sr == 44100, 'decode the original at 44100 Hz'
DUR = len(x) / sr / SPEED
ROOT = Path(__file__).resolve().parent.parent
mmss = lambda v: '%d:%05.2f' % (v // 60, v % 60)
print('original: %.2f s -> site track %.2f s' % (len(x) / sr, DUR))


def band(y, lo, hi, fs=sr):
    if hi >= fs / 2:
        return sg.sosfiltfilt(sg.butter(4, lo, btype='high', fs=fs, output='sos'), y)
    return sg.sosfiltfilt(sg.butter(4, (lo, hi), btype='band', fs=fs, output='sos'), y)


ER = 2205             # envelopes are kept at this rate (original time)


def envelope(lo, hi, smooth=60):
    e = np.abs(band(x, lo, hi))
    e = sg.sosfiltfilt(sg.butter(2, smooth, fs=sr, output='sos'), e)
    return np.maximum(e[:: sr // ER], 0).astype(np.float64)


et = np.arange(len(x[:: sr // ER])) / ER / SPEED      # site time of each envelope sample

# ---- kicks ------------------------------------------------------------------------------
e_mid, e_sub, e_wide = envelope(150, 900), envelope(28, 52), envelope(35, 800)
d_mid = np.maximum(np.gradient(e_mid) * ER, 0)
d_ref = np.percentile(d_mid, 99)
cand, _ = sg.find_peaks(d_mid, height=0.2 * d_ref, distance=int(0.09 * ER))
cand = cand[(cand > 400) & (cand < len(e_mid) - 600)]
thump = np.array([e_sub[i: i + int(0.085 * ER)].max() - e_sub[i - int(0.05 * ER): i + 1].min() for i in cand])
thump /= np.percentile(thump, 95)
ct = et[cand]
nearby = np.array([np.percentile(thump[(ct > T - 10) & (ct < T + 10)], 90) for T in ct])
held = np.array([e_sub[i + int(0.17 * ER): i + int(0.21 * ER)].mean() / (e_sub[i: i + int(0.085 * ER)].max() + 1e-12) for i in cand])
is_kick = (thump > 0.5 * nearby) & (thump > 0.06) & (d_mid[cand] > 0.45 * d_ref) & (held < 0.6)
d_wide = np.maximum(np.gradient(e_wide) * ER, 0)
kicks = []
for i, s in zip(cand[is_kick], thump[is_kick]):
    st = i - int(0.02 * ER) + int(np.argmax(d_wide[i - int(0.02 * ER): i + int(0.015 * ER)]))
    pk = st + int(np.argmax(e_wide[st: st + int(0.035 * ER)]))
    base = e_wide[st - int(0.03 * ER): st + 1].min()
    on = st
    while on > st - int(0.03 * ER) and e_wide[on] - base > 0.1 * (e_wide[pk] - base):
        on -= 1
    kicks.append((et[on], min(1.0, (s / 1.1) ** 0.5)))
kicks = np.array(kicks)
keep = np.r_[True, np.diff(kicks[:, 0]) > 0.12]
kicks = kicks[keep]
# The beat grid, fitted to the kicks (most are on a beat or half a beat).
PERIOD = 0.5647351
for _ in range(3):
    best = (1e9, 0, 0)
    for p in PERIOD + np.arange(-40, 41) * 2e-6:
        ph = np.angle(np.exp(2j * np.pi * kicks[:, 0] / (p / 2)).mean()) / (2 * np.pi) * (p / 2)
        err = np.abs((kicks[:, 0] - ph + p / 4) % (p / 2) - p / 4)
        cost = np.median(err)
        if cost < best[0]:
            best = (cost, p, ph)
    PERIOD = best[1]
on_beat = lambda ph: np.mean(np.abs((kicks[:, 0] - ph + PERIOD / 2) % PERIOD - PERIOD / 2) < 0.04)
FIRST = best[2] % PERIOD
if on_beat(FIRST) < on_beat(FIRST + PERIOD / 2):
    FIRST = (FIRST + PERIOD / 2) % PERIOD
print('kicks: %d; beat grid: first %.4f s, period %.6f s (%.2f bpm); %.0f%% of kicks within 40 ms of a beat'
      % (len(kicks), FIRST, PERIOD, 60 / PERIOD, 100 * on_beat(FIRST)))
BAR = 4 * PERIOD

# ---- lasers -----------------------------------------------------------------------------
NPS, HOP = 2048, 128
df = sr / NPS
lag = LASER_F0 / df
ph_idx = np.round(int(3800 / df) + np.arange(int(np.ceil(lag)))[:, None] + np.arange(8)[None, :] * lag).astype(int)


def comb_acf(S, lo, hi):
    X = S[int(lo / df): int(hi / df)]
    X = X - sg.savgol_filter(X, 41, 2, axis=0)
    n = X.shape[0]
    i0 = int(np.floor(lag))
    fr = lag - i0
    A, B = X[: n - i0 - 1], X[i0: n - 1] * (1 - fr) + X[i0 + 1: n] * fr
    return (A * B).sum(0) / np.sqrt((A * A).sum(0) * (B * B).sum(0) + 1e-9)


acf, level, floor = [], [], []
CH = sr * 20
for s0 in range(0, len(x), CH):
    seg = x[max(0, s0 - NPS // 2): s0 + CH + NPS // 2]
    if s0 == 0:
        seg = np.r_[np.zeros(NPS // 2, np.float32), seg]
    Z = np.abs(sg.stft(seg, fs=sr, nperseg=NPS, noverlap=NPS - HOP, boundary=None, padded=False)[2])
    S = np.log(Z + 1e-6)
    a, b = comb_acf(S, 3800, 8000), comb_acf(S, 9000, 13800)
    acf.append(0.5 * (a + b))
    c = Z[ph_idx].mean(1)
    level.append(c.max(0))
    floor.append(np.median(c, 0))
acf, level, floor = sg.medfilt(np.concatenate(acf), 5), np.concatenate(level), np.concatenate(floor)
lt = np.arange(len(acf)) * HOP / sr / SPEED
state, runs, start = False, [], 0
for i, v in enumerate(acf):
    if not state and v > 0.42:
        state, start = True, i
    elif state and v < 0.25:
        state = False
        runs.append((start, i))
runs = [(a, b) for a, b in runs if lt[b - 1] - lt[a] > 0.035]
usual = np.median([level[a:b].max() for a, b in runs])       # the synth's own level never changes
lasers = []
for a, b in runs:
    lv = 20 * np.log10(level[a:b].max() / usual)
    contrast = 20 * np.log10((level[a:b] / floor[a:b]).max())
    if lv < -3.3 or contrast < 15:
        continue
    half = 0.5 * level[a:b].max()
    on = a + int(np.argmax(level[a:b] >= half))
    while on > a - 12 and level[on - 1] >= half:
        on -= 1
    f = (half - level[on - 1]) / (level[on] - level[on - 1] + 1e-12) if on > 0 else 0
    off = b
    while off < len(level) - 1 and level[off] >= half:
        off += 1
    lasers.append((lt[on - 1] + f * (lt[1] - lt[0]), min(1.0, max(0.0, (contrast - 12) / 14)), lt[off] - lt[on]))
lasers = np.array(lasers)
alone = np.array([np.sum(np.abs(lasers[:, 0] - t0) < 2 * BAR) < 2 for t0 in lasers[:, 0]])
lasers = lasers[~alone]
print('laser pulses: %d (%d dropped as stray)' % (len(lasers), alone.sum()))

# ---- the spectrum, for the hum ----------------------------------------------------------
NH, HH = 4096, 441
fz, tz, Zh = sg.stft(x, fs=sr, nperseg=NH, noverlap=NH - HH, boundary='zeros', padded=True)
top = int(5000 / (sr / NH))
Ah = np.abs(Zh[:top]).astype(np.float32)
del Zh
ht = tz / SPEED
BPS = 4                                                   # bins to the semitone
fl = 82.4 * 2 ** (np.arange(BPS * 12 * 4 + 1) / (BPS * 12))  # 82 Hz .. 1319 Hz
pos = np.interp(fl, fz[:top], np.arange(top))
i0 = np.floor(pos).astype(int)
fr = (pos - i0)[:, None]
Lg = Ah[i0] * (1 - fr) + Ah[i0 + 1] * fr
Hm = ndi.median_filter(Lg, size=(1, 15))                  # what is sustained: the drums drop out
Hd = 20 * np.log10(Hm + 1e-5)
r150, r90 = int(np.searchsorted(fl, 150)), int(np.searchsorted(fl, 90))

# Changes: how different the spectrum after a moment is from the one before it.
W1, W2 = 5, 24                                            # frames (of 11.8 ms, site time): 60 .. 280 ms either side
V = np.maximum(Hd[r150:] - (Hd[r150:].max(0, keepdims=True) - 30), 0)
cs = np.cumsum(np.pad(V, ((0, 0), (1, 0))), axis=1)
n = V.shape[1]
idx = np.arange(n)
before = (cs[:, np.clip(idx - W1 + 1, 0, n)] - cs[:, np.clip(idx - W2, 0, n)]) / (W2 - W1 + 1)
after = (cs[:, np.clip(idx + W2 + 1, 0, n)] - cs[:, np.clip(idx + W1, 0, n)]) / (W2 - W1 + 1)
novelty = 1 - (before * after).sum(0) / (np.sqrt((before ** 2).sum(0) * (after ** 2).sum(0)) + 1e-6)
novelty[: W2] = 0
novelty[-W2:] = 0
novelty = ndi.gaussian_filter1d(novelty, 2)
hum_level = 10 * np.log10(ndi.gaussian_filter1d((Hm[r150:] ** 2).mean(0), 4) + 1e-10)
hum_ref = np.percentile(hum_level[(ht > 10) & (ht < 530)], 90)
peaks, _ = sg.find_peaks(novelty, height=0.065, prominence=0.03, distance=int(0.26 / (ht[1] - ht[0])))
peaks = peaks[hum_level[peaks] > hum_ref - 45]
changes = []
for p in peaks:
    a, b = before[:, p], after[:, p]
    w = b - a
    if np.abs(w).sum() < 1e-6:
        continue
    lo, hi = max(0, p - W2), min(n, p + W2 + 1)
    prog = (w[:, None] * (V[:, lo:hi] - a[:, None])).sum(0) / (w * w).sum()
    prog = ndi.gaussian_filter1d(prog, 1.5)
    k = int(np.argmin(np.abs(prog[W2 - 10: W2 + 11] - 0.5))) + W2 - 10 if hi - lo == 2 * W2 + 1 else W2
    f = 0.0
    if 0 < k < len(prog) - 1 and prog[k + 1] != prog[k - 1]:
        f = np.clip((0.5 - prog[k]) / ((prog[k + 1] - prog[k - 1]) / 2), -1, 1)
    changes.append((ht[lo] + (k + f) * (ht[1] - ht[0]), novelty[p]))
changes = np.array(changes)
changes = changes[np.r_[True, np.diff(changes[:, 0]) > 0.2]]
how_new = np.r_[1.0, changes[:, 1]]
changes = changes[:, 0]
# Each stretch between changes has one note: the root its partials agree on. Every candidate
# root (a semitone apart, over one octave) is scored by the sustained level at its first six
# harmonics; the octave it is heard in doesn't matter, only which of the twelve notes it is.
edges = np.r_[0.0, changes, DUR]
HARM = [(1, 0.6), (2, 1.0), (3, 1.0), (4, 0.8), (5, 0.6), (6, 0.6)]
score = np.zeros((len(edges) - 1, 12))
centre = np.zeros(len(edges) - 1)
logf = np.log2(fl)
for i in range(len(edges) - 1):
    a, b = edges[i], edges[i + 1]
    m = (ht >= a + 0.06) & (ht < max(a + 0.12, b - 0.06))
    s = Hm[:, m].mean(1) if m.any() else Hm[:, int(np.searchsorted(ht, a))]
    r0 = r90 if DEEP[0] <= 0.5 * (a + b) < DEEP[1] else r150
    s = np.sqrt(s / (s[r0:].max() + 1e-9))
    s[:r0] = 0
    centre[i] = (logf * s ** 3).sum() / ((s ** 3).sum() + 1e-12)
    pc = np.array([max(s[max(0, k - 1): k + 2].max() for k in range(BPS * c, len(s), BPS * 12)) for c in range(12)])
    for c in range(12):
        for h, w in HARM:
            k = int(round(BPS * (c + 12 * np.log2(h))))
            if k + 1 < len(s):
                score[i, c] += w * s[max(0, k - 1): k + 2].max()
        # A note that is the third of a fuller chord is not its root (A over F sharp is F sharp minor).
        score[i, c] -= max(pc[(c - 3) % 12], pc[(c - 4) % 12])
root = score.argmax(1)
# A stretch too short to tell (under most of a beat) takes its neighbour's note.
for i in range(1, len(root)):
    if edges[i + 1] - edges[i] < 0.45:
        root[i] = root[i - 1]
# The octave is cut at the note the song uses least, so the band never wraps where it matters.
length = np.diff(edges)
used = np.array([length[root == c].sum() for c in range(12)])
cut = int(np.argmin(used + np.roll(used, 1)))                # between `cut - 1` and `cut`
height = 0.06 + 0.88 * ((root - cut) % 12) / 11.0
# A clear change of the chord over the same root (a suspension resolving, a layer joining)
# still shows: the band shifts a little, up or down as the weight of the partials moves.
NUDGE = 0.07
lean = 0.0
notes = [(0.0, height[0])]
for i in range(1, len(height)):
    if root[i] != root[i - 1]:
        lean = 0.0
    elif how_new[i] >= 0.13 and edges[i + 1] - edges[i] >= 0.4:
        lean = NUDGE * np.sign(centre[i] - centre[i - 1])
    h = float(np.clip(height[i] + lean, 0, 1))
    if abs(h - notes[-1][1]) > 1e-6:
        notes.append((edges[i], h))
notes = np.array(notes)
NAMES = ['E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B', 'C', 'C#', 'D', 'D#']
print('hum: %d changes, %d that change its note; notes used (s): %s; octave cut below %s'
      % (len(changes), len(notes) - 1, ' '.join('%s:%.0f' % (NAMES[c], used[c]) for c in np.argsort(-used) if used[c] > 1), NAMES[cut]))

frames = int(np.ceil(DUR * RATE))
ft = np.arange(frames) / RATE
hum = np.interp(ft, ht, np.clip((hum_level - hum_ref + 50) / 50, 0, 1) ** 1.5)

# ---- fullness ---------------------------------------------------------------------------
BANDS = [(35, 120, 0.34, 26), (120, 400, 0.26, 26), (400, 2000, 0.25, 26), (2000, 6000, 0.10, 30), (6000, 14000, 0.05, 30)]
FR = 100
gt = np.arange(0, DUR, 1 / FR)
lev = []
for lo, hi, _, _ in BANDS:
    p = band(x, lo, hi) ** 2
    q = np.add.reduceat(p, np.arange(0, len(p), 49)) / 49           # 900 Hz
    q = ndi.gaussian_filter1d(q, 0.012 * 900)
    lev.append(10 * np.log10(np.interp(gt * SPEED * 900, np.arange(len(q)), q) + 1e-12))
lev = np.array(lev)
steady = (gt > 10) & (gt < 530)
full = sum(w * np.clip((lev[i] - np.percentile(lev[i, steady], 75) + r) / r, 0, 1) for i, (_, _, w, r) in enumerate(BANDS))
# Between the hits of a full passage the level sags a little: that is not a layer leaving, so
# it is bridged (the most over half a second) unless the fall is a real one.
bridged = ndi.maximum_filter1d(full, 45)
held = ndi.maximum_filter1d(full, 11, origin=5)             # the most of the last tenth of a second: a return is never early
full = ndi.gaussian_filter1d(np.where(bridged - held < 0.2, bridged, held), 1.5)
riff_band = 10 * np.log10(ndi.uniform_filter1d(10 ** (lev[2] / 10), int(8 * PERIOD * FR)))


def gap(a, b):
    """The near-silence between a and b: (where it starts, where the sound is back)."""
    m = (gt >= a) & (gt < b)
    low = np.where(m & (full < 0.5))[0]
    if not len(low):
        return None
    k = low[np.argmin(full[low])]
    i = j = k
    while full[i] < 0.62 and gt[i] > a:
        i -= 1
    while full[j] < 0.62 and gt[j] < b:
        j += 1
    return gt[i], gt[j]


# ---- the stuck record -------------------------------------------------------------------
xs = x.astype(np.float64)
lp = int(round(PERIOD * SPEED * sr))
a0, a1 = int(255 * SPEED * sr), int(300 * SPEED * sr)
seg = xs[a0: a1 + 2 * lp]
ref = seg[int(17 * SPEED * sr): int(25 * SPEED * sr)]
scores = []
for dlag in range(lp - 40, lp + 41):
    y = seg[int(17 * SPEED * sr) + dlag: int(25 * SPEED * sr) + dlag]
    scores.append((np.dot(ref, y) / np.sqrt(np.dot(ref, ref) * np.dot(y, y) + 1e-12), dlag))
loop_r, loop_lag = max(scores)
LOOP_PERIOD = loop_lag / sr / SPEED
d = seg[:-loop_lag] - seg[loop_lag:]
err = ndi.uniform_filter1d(d * d, 1024) / (ndi.uniform_filter1d(seg[:-loop_lag] ** 2, 1024) + 1e-9)
same = (err < 0.4).astype(float)
w2 = int(2 * sr * SPEED)
ahead = (np.cumsum(np.r_[0.0, same])[w2:] - np.cumsum(np.r_[0.0, same])[:-w2]) / w2      # share of the next two seconds
LOOP_START = 255 + int(np.argmax(ahead > 0.95)) / sr / SPEED
# The loop is cut on a kick: the jump back is heard there.
LOOP_START = kicks[np.argmin(np.abs(kicks[:, 0] - LOOP_START)), 0]
drop_gap = gap(350, 366)
LOOP_END = drop_gap[0]
# In the loop the kick comes round with every repetition, to the end (under the louder drums
# of its last half minute too): one on each, at the strength the plain loop's has unless a
# stronger one was found there.
turns = LOOP_START + np.arange(int((LOOP_END - LOOP_START) / LOOP_PERIOD) + 1) * LOOP_PERIOD
turns = turns[turns < LOOP_END - 0.1]
plain_loop = (kicks[:, 0] > LOOP_START + 1) & (kicks[:, 0] < LOOP_START + 15)
own = float(np.median(kicks[plain_loop, 1]))
looped = []
for g in turns:
    j = int(np.argmin(np.abs(kicks[:, 0] - g)))
    looped.append((g, max(own, kicks[j, 1]) if abs(kicks[j, 0] - g) < 0.04 else own))
outside = (kicks[:, 0] < LOOP_START - 0.1) | (kicks[:, 0] >= LOOP_END) | (np.abs((kicks[:, 0] - LOOP_START + LOOP_PERIOD / 2) % LOOP_PERIOD - LOOP_PERIOD / 2) > 0.12)
outside &= ~((kicks[:, 0] > LOOP_START - 0.1) & (kicks[:, 0] < LOOP_END) & (kicks[:, 0] < LOOP_START + 0.02))
kicks = np.array(sorted([tuple(k) for k in kicks[outside]] + looped))
# The drums are a layer too: full where a kick is never more than a beat and a half away.
nearest = np.abs(gt[:, None] - kicks[np.clip(np.searchsorted(kicks[:, 0], gt)[:, None] + np.array([-1, 0])[None, :], 0, len(kicks) - 1), 0]).min(1)
drums = ndi.gaussian_filter1d(np.clip(2 - nearest / (1.5 * PERIOD), 0, 1), 4)
layers = full
full = 0.85 * layers + 0.15 * drums
print('loop: from %s, every %.5f s (waveform repeats, r %.3f), to %s' % (mmss(LOOP_START), LOOP_PERIOD, loop_r, mmss(LOOP_END)))

# ---- the twisting -----------------------------------------------------------------------
m = (ht >= LOOP_START - 2) & (ht < LOOP_END + 2)
tw_t = ht[m]
P2 = (Ah[int(600 / (sr / NH)): int(5000 / (sr / NH)), m] ** 2)
eg = np.geomspace(600, 5000, 41)
fsel = fz[int(600 / (sr / NH)): int(5000 / (sr / NH))]
bands_tw = np.array([P2[(fsel >= lo) & (fsel < hi)].mean(0) for lo, hi in zip(eg[:-1], eg[1:])])
per = int(round(LOOP_PERIOD / (ht[1] - ht[0])))
sm = 10 * np.log10(ndi.uniform_filter1d(bands_tw, per, axis=1) + 1e-12)
plain = (tw_t > LOOP_START + 2) & (tw_t < LOOP_START + 14)
dev = (sm - np.median(sm[:, plain], axis=1, keepdims=True)).mean(0)
deep_on = tw_t[np.argmax((np.abs(dev) > 1.0) & (tw_t > LOOP_START + 5))]
swell = ndi.median_filter(dev, int(1.5 * BAR / (ht[1] - ht[0])) | 1)
wave_raw = dev - swell
tw_start = DEEP[1]
wave_raw[(tw_t < tw_start) | (tw_t > LOOP_END)] = 0
depth = np.sqrt(ndi.uniform_filter1d(wave_raw ** 2, int(BAR / (ht[1] - ht[0]))))
depth[(tw_t < tw_start) | (tw_t > LOOP_END)] = 0
depth = np.maximum.accumulate(depth)
depth[tw_t > LOOP_END] = 0
depth /= depth.max()
WAVE_SCALE = 2.0 * np.sqrt(np.mean(wave_raw[(tw_t > LOOP_END - 20) & (tw_t < LOOP_END)] ** 2))
wave = np.interp(ft, tw_t, np.clip(wave_raw / WAVE_SCALE, -1, 1), left=0, right=0)
tk = np.arange(tw_start, LOOP_END, 1.0)
twist_pts = [(tw_start - 0.5, 0.0)] + [(t0, float(np.interp(t0, tw_t, depth))) for t0 in tk] + [(LOOP_END, float(depth[tw_t <= LOOP_END][-1])), (LOOP_END + 0.15, 0.0)]
print('deep humming layer enters at %s; twisting: depth %.2f at 5:17, %.2f at 5:30, %.2f at 5:45, 1 at the end'
      % (mmss(deep_on), np.interp(317, tw_t, depth), np.interp(330, tw_t, depth), np.interp(345, tw_t, depth)))

# ---- heat -------------------------------------------------------------------------------
# Warmth before the drops: the weight of the kick drum over the last several seconds.
kw = np.zeros(len(gt))
np.add.at(kw, np.clip((kicks[:, 0] * FR).astype(int), 0, len(gt) - 1), kicks[:, 1] ** 2)
kw = ndi.gaussian_filter1d(kw, 5 * FR) * FR * PERIOD        # about 1 for a strong kick on every beat
warm = 0.22 * np.clip(kw / 0.75, 0, 1)
gap2, gap3 = gap(380, 392), gap(436, 446)
# The sound comes back on a kick: that is the drop, to the millisecond.
DROP1, DROP2 = kicks[kicks[:, 0] > drop_gap[0] + 0.15, 0][0], kicks[kicks[:, 0] > gap3[0] + 0.15, 0][0]
rb = riff_band - np.median(riff_band[(gt > DROP2 + 3) & (gt < DROP2 + 22)])
quiet_between = np.median(rb[(gt > 475) & (gt < 500)])
thr = 0.5 * quiet_between
i = int((DROP2 + 10) * FR)
while rb[i] > thr:
    i += 1
RIFF_END = gt[i]
i = int(495 * FR)
while rb[i] < thr:
    i += 1
RIFF_BACK = gt[i]
RIFF_BACK = FIRST + round((RIFF_BACK - FIRST) / PERIOD) * PERIOD
i = int((RIFF_BACK + 10) * FR)
while rb[i] > thr:
    i += 1
RIFF_OUT = gt[i]
fade = gt[np.argmax((gt > 520) & (ndi.gaussian_filter1d(layers, FR) < 0.75))]
gone = gt[np.argmax((gt > 520) & (ndi.gaussian_filter1d(layers, FR // 2) < 0.04))]
print('drops: %s and %s (near-silence from %s and %s); short gap %s-%s; riff to %s, back at %s, out at %s; fade from %s, gone by %s'
      % (mmss(DROP1), mmss(DROP2), mmss(drop_gap[0]), mmss(gap3[0]), mmss(gap2[0]), mmss(gap2[1]), mmss(RIFF_END), mmss(RIFF_BACK), mmss(RIFF_OUT), mmss(fade), mmss(gone)))
AMBER = 0.45
pts = [(t0, float(np.interp(t0, gt, warm))) for t0 in np.arange(0, DROP1 - 1, 2.0)]
pts += [(DROP1, float(np.interp(DROP1, gt, warm))), (DROP1 + BAR, 1.0), (DROP1 + 3 * BAR, 1.0), (gap2[0], 0.8),
        (gap2[1], 0.75), (gap2[1] + 6 * BAR, AMBER), (DROP2, AMBER), (DROP2 + BAR, 1.0), (RIFF_END, 1.0), (RIFF_END + 2 * BAR, AMBER),
        (RIFF_BACK, AMBER), (RIFF_BACK + BAR, 1.0), (RIFF_OUT, 1.0), (RIFF_OUT + 2 * BAR, AMBER), (max(fade, RIFF_OUT + 2 * BAR + 0.1), AMBER),
        (gone, 0.0), (DUR, 0.0)]
heat_pts = np.array(pts)
assert np.all(np.diff(heat_pts[:, 0]) > 0), heat_pts
twist_pts = np.array(twist_pts)
# From the end of the deep layer's tune to the end of the loop the hum is the loop itself, and
# does not change (what moves there is the twisting, which has its own picture).
last = notes[notes[:, 0] < DEEP[1]][-1]
notes = notes[(notes[:, 0] < DEEP[1]) | (notes[:, 0] >= LOOP_END)]
after_loop = int(np.searchsorted(notes[:, 0], LOOP_END))
if after_loop < len(notes) and notes[after_loop, 1] == last[1]:
    notes = np.delete(notes, after_loop, axis=0)

# ---- write ------------------------------------------------------------------------------
fullness = np.interp(ft, gt, full)
u8 = lambda v: np.clip(np.round(np.asarray(v) * 255), 0, 255).astype(np.uint8)
out = struct.pack('<4s6I7f', b'VIZ3', len(kicks), len(lasers), len(notes), len(heat_pts), len(twist_pts), frames,
                  FIRST, PERIOD, DUR, LOOP_START, LOOP_END, LOOP_PERIOD, RATE)
for arr in (kicks[:, 0], lasers[:, 0], notes[:, 0], heat_pts[:, 0], twist_pts[:, 0]):
    out += arr.astype('<f4').tobytes()
out += u8(kicks[:, 1]).tobytes() + u8(lasers[:, 1]).tobytes()
out += np.clip(np.round(lasers[:, 2] / 0.004), 1, 255).astype(np.uint8).tobytes()
out += u8(notes[:, 1]).tobytes() + u8(heat_pts[:, 1]).tobytes() + u8(twist_pts[:, 1]).tobytes()
out += u8(fullness).tobytes() + u8(hum).tobytes()
out += np.clip(np.round(128 + 127 * wave), 0, 255).astype(np.uint8).tobytes()
dst = ROOT / 'public' / 'visualizer.bin'
dst.write_bytes(out)
print('wrote %s: %d bytes' % (dst, len(out)))

# ---- a look at it -----------------------------------------------------------------------
bar_of = lambda t0: (t0 - FIRST) / PERIOD
print('kicks per bar-beat, by part (beats 1 1+ 2 2+ 3 3+ 4 4+):')
for a, b in [(5, 30), (30, 61), (66, 122), (123, 143), (143.2, 186), (188, 270), (270, 332), (332, 359.4), (360, 386), (387, 440), (441, 468), (468, 509), (509, 534)]:
    m = (kicks[:, 0] >= a) & (kicks[:, 0] < b)
    slot = np.round(((kicks[m, 0] - 5.291) / PERIOD % 4) * 2).astype(int) % 8
    print('   %s-%s: %3d  %s  mean strength %.2f' % (mmss(a), mmss(b), m.sum(), ' '.join('%3d' % (slot == k).sum() for k in range(8)), kicks[m, 1].mean() if m.any() else 0))
print('laser pulses by bar:')
for b0 in np.arange(5.291 - 2 * BAR, DUR, BAR):
    pp = lasers[(lasers[:, 0] >= b0) & (lasers[:, 0] < b0 + BAR)]
    if len(pp):
        print('   %s  %s' % (mmss(b0), ' '.join('%s(%.0f ms, %.2f)' % (mmss(p[0]), p[2] * 1e3, p[1]) for p in pp)))
print('hum changes 2:03-2:24:', ' '.join(mmss(c) for c in changes[(changes > 123) & (changes < 144)]))
print('band moves    2:03-2:24:', ' '.join('%s>%.2f' % (mmss(c), h) for c, h in notes[(notes[:, 0] > 123) & (notes[:, 0] < 144)]))
print('band moves    4:45-5:20:', ' '.join('%s>%.2f' % (mmss(c), h) for c, h in notes[(notes[:, 0] > 285) & (notes[:, 0] < 320)]))

if plots:
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(5, 1, figsize=(26, 15), sharex=True)
    ax[0].plot(ft, fullness, 'k', lw=0.6)
    ax[0].set_ylabel('fullness')
    ax[1].plot(ft, hum, 'tab:blue', lw=0.6)
    ax[1].step(notes[:, 0], notes[:, 1], where='post', color='tab:red', lw=0.8)
    ax[1].set_ylabel('hum strength; band height')
    ax[2].vlines(kicks[:, 0], 0, kicks[:, 1], color='k', lw=0.4)
    ax[2].vlines(lasers[:, 0], 1.05, 1.05 + 0.5 * lasers[:, 1], color='tab:purple', lw=0.5)
    ax[2].set_ylabel('kicks; lasers (above)')
    ax[3].plot(heat_pts[:, 0], heat_pts[:, 1], 'tab:orange')
    ax[3].plot(twist_pts[:, 0], twist_pts[:, 1], 'tab:purple')
    ax[3].axvspan(LOOP_START, LOOP_END, color='0.9')
    ax[3].set_ylabel('heat; twist; loop (grey)')
    ax[4].plot(ft, wave, 'k', lw=0.5)
    ax[4].set_ylabel('wave')
    ax[4].set_xticks(np.arange(0, DUR, 15))
    ax[4].set_xticklabels(['%d:%02d' % (v // 60, v % 60) for v in np.arange(0, DUR, 15)], fontsize=7)
    plt.tight_layout()
    plt.savefig(plots / 'map.png', dpi=60)
    plt.close()
    for a, b, name in [(0, 30, 'intro'), (118, 148, 'break'), (268, 362, 'loop'), (355, 392, 'drop'), (436, 446, 'riff')]:
        fig, ax = plt.subplots(2, 1, figsize=(26, 11), sharex=True, gridspec_kw={'height_ratios': [3, 1.3]})
        m = (ht >= a) & (ht < b)
        ax[0].pcolormesh(ht[m], np.arange(len(fl)), Hd[:, m], cmap='magma', vmin=Hd[:, m].max() - 50, vmax=Hd[:, m].max(), shading='auto')
        for c in changes[(changes >= a) & (changes < b)]:
            ax[0].axvline(c, color='c', lw=0.6)
        sel = (notes[:, 0] < b) & (np.r_[notes[1:, 0], DUR] > a)
        ax[0].step(np.r_[notes[sel, 0], b], np.r_[notes[sel, 1], notes[sel, 1][-1]] * len(fl), where='post', color='w', lw=1.6)
        tks = [82, 110, 165, 220, 330, 440, 660, 880, 1320]
        ax[0].set_yticks([np.searchsorted(fl, v) for v in tks])
        ax[0].set_yticklabels(tks)
        m2 = (ft >= a) & (ft < b)
        ax[1].plot(ft[m2], fullness[m2], 'k', label='fullness')
        ax[1].plot(ft[m2], hum[m2], 'tab:blue', label='hum')
        ax[1].plot(ft[m2], 0.5 + 0.5 * wave[m2], 'tab:purple', lw=0.7, label='wave')
        kk = kicks[(kicks[:, 0] >= a) & (kicks[:, 0] < b)]
        ax[1].vlines(kk[:, 0], 0, 0.3 * kk[:, 1], color='r', lw=0.8)
        ll = lasers[(lasers[:, 0] >= a) & (lasers[:, 0] < b)]
        ax[1].vlines(ll[:, 0], 1.0, 1.0 + 0.2 * ll[:, 1], color='tab:purple', lw=1)
        ax[1].legend(loc='lower right', ncol=3)
        ax[1].set_xlim(a, b)
        ax[1].set_xticks(np.arange(a, b, (b - a) / 60))
        ax[1].tick_params(axis='x', labelrotation=90, labelsize=7)
        plt.tight_layout()
        plt.savefig(plots / ('map-%s.png' % name), dpi=55)
        plt.close()
