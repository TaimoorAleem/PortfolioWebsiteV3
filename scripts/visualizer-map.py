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
  kicks    Every drum hit shows as a sharp rise of the 150-900 Hz band, or of the low band
           (35-200 Hz) alone. A kick drum is one whose pitch sweep ends in a thump at 28-52 Hz
           (under the bass guitar): a burst there, at least half the size of the strong ones
           nearby, with a click or, where the click is buried, a sharp low rise. Snares (no
           thump, a noise tail) and bass notes (no sharp attack, a low end that rings on) are
           left out. Where the drums are filtered (the thinned-out passages and the short
           drop-outs, where they play on without their thump) the short sharp low hits with no
           full kick near them count as kicks too, at about a quarter of the strength. Timed
           where the 35-800 Hz band (what the site track still plays of it) starts its rise:
           10% of the way up. Strength: the size of the thump.
  lasers   The high gated synth: partials 557 Hz apart (on its multiples from 3.3 to 8 kHz, between
           them from 10 to 15 kHz). It is sequenced: in every bar it plays there are six pulses,
           on the same sixteenths (2, 4, 6, 7, 9 and 10 after the bar line, each some 23 ms late),
           then a gap to the next bar. The drums cover some of them every time (the snare on beat
           2 always covers the start of the second), so it is looked for a bar at a time: a bar
           has it when the comb stands out of the mix at four or more of the six places and not
           in the gaps of the pattern. All six pulses of such a bar are kept, each timed where
           the comb's level crosses half of the pulse's own if that rise is clean, and on the
           pattern if a drum is in the way.
  hum      The sustained chords and drones: the 150-1100 Hz spectrum with the drums filtered
           out (median over time). Its strength, 50 times a second: the level of the sustained
           part, on a 50 dB scale (the faint held note that fades in before the beat drops is
           some 35 dB down). That is how strongly the band glows.
  melody   Where the band sits: the tune, note by note, whichever line is on top. The
           instrumental has no lead voice; its tune is the low line (the bass guitar, every
           note of the riff at the drops, the lowest voice of the chords in the break): F
           sharp, G sharp, A climbing a bar at a time, with fills and slides. It is tracked as
           the lowest strong pitch at 75-262 Hz (scored by its harmonics, one smooth path
           through the song), cut into notes a semitone apart, each change timed on the sound's
           own onset. Over it in two places: the chords' quick two-note figure in the second
           part (D sharp / F sharp, the loudest partial at 270-500 Hz), and the deep humming
           layer's tune over the loop (a single low voice, 58-118 Hz). Outside the riffs only
           the line's sustained movement is kept (a note under 0.4 s is an articulation, not
           the line moving) and the band glides from note to note. Higher pitch, higher band:
           in each part of the song a straight line in pitch from its lowest note to its
           highest, over the band's whole travel.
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
           have got (`twist`, 0..1) as a curve: from 5:17, through the near-silence, to the
           drop, where it stops dead (the grey lines of the current wave by it).
  heat     The sphere's colour, one curve: 0 cool silver, to about 0.2 a gentle warmth that
           follows the weight of the kick drum over the last several seconds, 0.45 warm amber,
           1 molten gold. Gold is only reached at the drops, whose edges are measured: the
           return of the sound after each near-silence, and the distorted riff's own band
           (400-2000 Hz) standing above its level elsewhere. At each drop it steps up on the
           drop's own kick and builds to full over the bar after it.
  black    Where the current behind the sphere is black: the near-silence before each drop
           (from where the sound stops to the kick that brings it back) and the break (from
           where the bass and drums leave to the kick's return).

  band     The band glows as strongly as the hum sounds. Through the stuck record there is one
           only over the deep layer's tune: it fades out as the loop starts, is back with the
           deep layer, goes when the twisting starts and returns on the drop.
  fade-out How loud the music still is as it fades out at the end, by ear (half for every
           10 dB down), 1 everywhere else: the current behind the sphere dims to black with it.

File layout (little-endian), see src/shared/beatMap.ts:
  u32 'VIZ6', u32 kicks, u32 lasers, u32 notes, u32 heat points, u32 twist points, u32 frames,
  u32 black spans,
  f32 first beat, f32 beat period, f32 track seconds, f32 loop start, f32 loop end,
  f32 loop period, f32 frames a second,
  f32 times of: kicks, lasers, notes, heat points, twist points, black spans' starts, their ends,
  u8: kick strengths, laser strengths, laser lengths (units of 4 ms), the band's height for
  each note (0 low on the sphere .. 255 high), the time it takes to get there (units of 4 ms),
  heat values, twist values,
  u8 per frame: fullness, hum strength, wave (128 = level, lower = a dip), the band's strength,
  the fade-out's level.
"""
import struct
import sys
from pathlib import Path

import numpy as np
import scipy.ndimage as ndi
import scipy.signal as sg

SPEED = 0.85          # the site track is the original at this speed
RATE = 50             # per-frame channels, a second of site time
LASER_F0 = 557.3      # Hz between the laser synth's partials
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
e_mid, e_sub, e_wide, e_low = envelope(150, 900), envelope(28, 52), envelope(35, 800), envelope(35, 200)
d_mid = np.maximum(np.gradient(e_mid) * ER, 0)
d_low = np.maximum(np.gradient(e_low) * ER, 0)
d_ref = np.percentile(d_mid, 99)
cand, _ = sg.find_peaks(d_mid, height=0.2 * d_ref, distance=int(0.09 * ER))
# Hits whose click is buried or filtered off show as a sharp rise of the low band alone.
cand2, _ = sg.find_peaks(d_low, height=0.3 * np.percentile(d_low, 99), distance=int(0.09 * ER))
cand = np.sort(np.r_[cand, cand2[np.abs(cand[None, :] - cand2[:, None]).min(1) > int(0.05 * ER)]])
cand = cand[(cand > 400) & (cand < len(e_mid) - 600)]
win = lambda v, i, a, b: v[i + int(a * ER): i + int(b * ER)]
thump = np.array([e_sub[i: i + int(0.085 * ER)].max() - e_sub[i - int(0.05 * ER): i + 1].min() for i in cand])
thump /= np.percentile(thump, 95)
ct = et[cand]
nearby = np.array([np.percentile(thump[(ct > T - 10) & (ct < T + 10)], 90) for T in ct])
held = np.array([e_sub[i + int(0.17 * ER): i + int(0.21 * ER)].mean() / (e_sub[i: i + int(0.085 * ER)].max() + 1e-12) for i in cand])
click = np.array([win(d_mid, i, -0.02, 0.02).max() for i in cand]) / d_ref
rise = np.array([win(d_low, i, -0.03, 0.04).max() for i in cand])
jump = np.array([win(e_low, i, -0.01, 0.07).max() - win(e_low, i, -0.05, 0.0).min() for i in cand])
usual = (thump > 0.5 * nearby) & (thump > 0.06) & (click > 0.45) & (held < 0.6)
rise /= np.median(rise[usual])
jump /= np.median(jump[usual])
# Where there are no kicks at all (the break) the nearest thing to one is a bass note, with a laser pulse
# for its click: no sharp low rise, or a low end that rings on. A thump of a fair size against the kicks of
# the surrounding minute is a kick whatever follows it.
rings_on = np.array([win(e_low, i, 0.17, 0.21).mean() / (win(e_low, i, 0, 0.085).max() + 1e-12) for i in cand])
strong = thump > 0.5 * np.array([np.percentile(thump[(ct > T - 30) & (ct < T + 30)], 90) for T in ct])
is_kick = usual & (strong | ((rise > 0.3) & (rings_on < 0.7)))
# A kick whose click is buried (the one on the "and" of three often is): its thump and a sharp low rise are enough.
buried = ~is_kick & (thump > 0.7 * nearby) & (thump > 0.06) & (held < 0.6) & (click > 0.12) & (rise > 0.6) & (rings_on < 0.6)
is_kick |= buried
# Where the drums are filtered (the thinned-out passages, the short drop-outs) the kick goes on without its
# thump: a short, sharp low hit with no full kick near it. Drawn smaller.
apart = np.abs(ct[:, None] - ct[is_kick][None, :]).min(1)
filtered = ~is_kick & (jump > 0.6) & (rise > 0.5) & (rings_on < 0.5) & (apart > 0.75)
print('kick candidates: %d; full kicks %d (of them %d with a buried click); filtered kicks %d: %s'
      % (len(cand), is_kick.sum(), buried.sum(), filtered.sum(), ' '.join(mmss(v) for v in ct[filtered])))
cand_dump = dict(ct=ct, thump=thump, nearby=nearby, held=held, click=click, rise=rise, jump=jump, rings_on=rings_on, full=is_kick.copy(), filtered=filtered, apart=apart)
size = np.where(is_kick, thump, 1.1 * (0.28 * np.clip(jump, 0, 1.2)) ** 2)      # a filtered kick: about a quarter of a full swell
is_kick |= filtered
d_wide = np.maximum(np.gradient(e_wide) * ER, 0)
kicks = []
for i, s, c in zip(cand[is_kick], size[is_kick], click[is_kick]):
    st = i - int(0.02 * ER) + int(np.argmax(d_wide[i - int(0.02 * ER): i + int(0.015 * ER)]))
    pk = st + int(np.argmax(e_wide[st: st + int(0.035 * ER)]))
    base = e_wide[st - int(0.03 * ER): st + 1].min()
    on = st
    while on > st - int(0.03 * ER) and e_wide[on] - base > 0.1 * (e_wide[pk] - base):
        on -= 1
    if kicks and et[on] - kicks[-1][0] <= 0.12:             # two candidates of one hit: the one with the click
        if c > kicks[-1][2]:
            kicks[-1] = (et[on], min(1.0, (s / 1.1) ** 0.5), c)
        continue
    kicks.append((et[on], min(1.0, (s / 1.1) ** 0.5), c))
kicks = np.array(kicks)[:, :2]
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
NPS, HOP = 1024, 64
fb = np.arange(NPS // 2 + 1) * sr / NPS


def comb(ks, shift):
    """Which bins lie on the synth's partials (k + shift) * LASER_F0, and which half way between them."""
    on, off = np.zeros(len(fb), bool), np.zeros(len(fb), bool)
    for k in ks:
        on |= np.abs(fb - (k + shift) * LASER_F0) < 75
        off |= np.abs(fb - (k + shift + 0.5) * LASER_F0) < 75
    return on, off


combs = [comb(range(6, 15), 0.0), comb(range(18, 27), 0.6)]
parts = [[], [], [], []]
CH = sr * 30
for s0 in range(0, len(x), CH):
    seg = x[max(0, s0 - NPS // 2): s0 + CH + NPS // 2]
    if s0 == 0:
        seg = np.r_[np.zeros(NPS // 2, np.float32), seg]
    Pw = np.abs(sg.stft(seg, fs=sr, nperseg=NPS, noverlap=NPS - HOP, boundary=None, padded=False)[2]) ** 2
    for i, (on, off) in enumerate(combs):
        parts[2 * i].append(Pw[on].mean(0))
        parts[2 * i + 1].append(Pw[off].mean(0))
on1, off1, on2, off2 = [np.concatenate(p) for p in parts]
lt = np.arange(len(on1)) * HOP / sr / SPEED
comb_db = 5 * np.log10((on1 + 1e-14) / (off1 + 1e-14)) + 5 * np.log10((on2 + 1e-14) / (off2 + 1e-14))
comb_lv = on2                                              # the upper partials: the cleanest for timing
S16 = PERIOD / 4
LASER_AT = [2, 4, 6, 7, 9, 10]                             # sixteenths after the bar line
LASER_SEEN = [2, 5, 6, 7, 9, 10]                           # where each can be seen (the snare on beat 2 covers the second's start)
LASER_LEN = [0.06, 0.2, 0.07, 0.11, 0.07, 0.24]            # s: each pulse's length (short, long, short, long, short, long)
between = lambda v, a, b: v[np.searchsorted(lt, a): max(np.searchsorted(lt, a) + 1, np.searchsorted(lt, b))]


def laser_onset(T):
    """Where the comb's level crosses half of the pulse's own near T, if it rises cleanly."""
    a, b = np.searchsorted(lt, T - 0.06), np.searchsorted(lt, T + 0.09)
    seg = comb_lv[a:b]
    pk = seg.max()
    i = int(np.argmax(seg >= 0.5 * pk))
    if i == 0 or seg[max(0, i - 12): max(1, i - 4)].mean() > 0.2 * pk:
        return None
    f = (0.5 * pk - seg[i - 1]) / (seg[i] - seg[i - 1] + 1e-20)
    return lt[a + i - 1] + f * (lt[1] - lt[0])


def laser_bars(B0):
    """For every bar from B0: the comb's contrast at each of the six pulses, and in the gaps of the pattern."""
    rows = []
    for b in range(int((DUR - B0) / BAR)):
        B = B0 + b * BAR
        sc = np.array([between(comb_db, B + k * S16 + 0.04, B + k * S16 + 0.10).mean() for k in LASER_SEEN])
        quiet = 0.5 * (between(comb_db, B + 12.7 * S16, B + 15.8 * S16).mean() + between(comb_db, B + 8.3 * S16, B + 9.0 * S16).mean())
        rows.append((B, sc, quiet))
    return rows


plays = lambda sc, quiet: (sc > 3.5).sum() >= 4 and np.median(sc) - quiet > 2.5
# Which beat the bars start on: the one the pattern fits best.
B0 = max((FIRST + ph * PERIOD for ph in range(4)), key=lambda v: sum(plays(sc, q) for _, sc, q in laser_bars(v)))
rows = laser_bars(B0)
on_bar = np.array([plays(sc, q) for _, sc, q in rows])
on_bar[1:-1] |= on_bar[:-2] & on_bar[2:]                    # one bar the drums cover, in the middle of a run
on_bar[1:-1] &= on_bar[:-2] | on_bar[2:]                    # a bar by itself is something else
found = [(b, k, laser_onset(rows[b][0] + LASER_AT[k] * S16 + 0.023)) for b in np.where(on_bar)[0] for k in range(6)]
late = np.array([f - (rows[b][0] + LASER_AT[k] * S16) for b, k, f in found if f])
LATE = float(np.median(late[np.abs(late - 0.023) < 0.012]))   # the half-way point of a pulse's rise, after its sixteenth
level_db = lambda T: 10 * np.log10(between(comb_lv, T, T + 0.1).max() + 1e-14)
usual = np.median([level_db(rows[b][0] + LASER_AT[k] * S16 + LATE) for b, k, _ in found])
lasers = []
for b, k, f in found:
    T = rows[b][0] + LASER_AT[k] * S16 + LATE
    if f and abs(f - T) < 0.012:
        T = f
    lasers.append((T, float(np.clip(1 + (level_db(T) - usual) / 12, 0.4, 1)), LASER_LEN[k]))
# The bar it fades in over, before a run: fainter rings.
for b in np.where(on_bar[1:] & ~on_bar[:-1])[0]:
    B, sc, _ = rows[b]
    lv = np.array([level_db(B + k * S16 + LATE) for k in LASER_AT])
    if (sc > 1.2).sum() >= 4 and np.median(lv) > usual - 11:
        lasers += [(B + k * S16 + LATE, 0.4, LASER_LEN[i]) for i, k in enumerate(LASER_AT)]
lasers = np.array(sorted(lasers))
runs = np.split(np.where(on_bar)[0], np.where(np.diff(np.where(on_bar)[0]) > 1)[0] + 1)
print('laser: %d pulses, six to the bar, in bars from %s; a pulse is %.0f ms after its sixteenth; %d timed on their own rise'
      % (len(lasers), ', '.join('%s to %s' % (mmss(rows[r[0]][0]), mmss(rows[r[-1]][0] + BAR)) for r in runs), LATE * 1e3, sum(1 for _, _, f in found if f)))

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
# The deep humming layer is one voice with a tune of its own, low under the loop: over it the
# band follows its real pitch. The loop's own bass holds one note (A, 110 Hz); the layer's notes lie
# below it (58-100 Hz), where the loop alone has little, and when the tune reaches A it is that
# held note again. So the pitch, through short windows: the strongest partial at 58-100 Hz if it
# stands well above what the loop alone has there (heard just before the layer enters), else A.
# It is cut into notes where it settles a semitone or more away; each note starts at the change
# found above nearest to it.
DEEP_LOW, DEEP_HIGH = 62.0, 110.0                           # Hz: the tune's lowest and highest notes
WN, WH = int(0.22 * sr), int(0.02 * sr)
ff = np.fft.rfftfreq(1 << 16, 1 / sr)
sel = (ff >= 58) & (ff <= 226)
hann = np.hanning(WN)
low_spec = lambda k0, k1: np.array([np.abs(np.fft.rfft(x[k: k + WN] * hann, 1 << 16))[sel] for k in range(k0, k1, WH)])
fs_ = ff[sel]
below, gsharp, held_a = fs_ <= 100, (fs_ >= 203) & (fs_ <= 212), (fs_ >= 215.5) & (fs_ <= 225)
alone = low_spec(int((DEEP[0] - 12) * SPEED * sr), int((DEEP[0] - 1) * SPEED * sr))
alone_low = np.percentile(alone[:, below].max(1), 90)
i0, i1 = int(DEEP[0] * SPEED * sr), int(DEEP[1] * SPEED * sr)
under = low_spec(i0, i1)
f0t = (np.arange(i0, i1, WH) + WN / 2) / sr / SPEED
semi = np.full(len(under), np.nan)
is_low = under[:, below].max(1) > 1.1 * alone_low
semi[is_low] = 12 * np.log2(fs_[below][np.argmax(under[is_low][:, below], axis=1)] / 55.0)
# G sharp, a semitone under the held note, is told from it by its octave (208 against 220 Hz).
semi[~is_low & (under[:, gsharp].max(1) > 1.3 * under[:, held_a].max(1))] = 11.0
# Nothing of its own for a moment: the note before it stands; for longer (0.5 s): the tune is on A.
k = 0
while k < len(semi):
    if np.isnan(semi[k]):
        j = k
        while j < len(semi) and np.isnan(semi[j]):
            j += 1
        semi[k:j] = semi[k - 1] if k > 0 and (j - k) * WH / sr / SPEED < 0.5 else 12.0
        k = j
    else:
        k += 1
semi[: int(np.argmax(is_low))] = 12.0                        # before it enters: the loop's own note
semi = ndi.median_filter(semi, 11)
deep = [(f0t[0], semi[0])]
k = 0
while k < len(semi) - 6:
    if np.all(np.abs(semi[k: k + 6] - deep[-1][1]) > 0.8) and np.ptp(semi[k: k + 6]) < 0.8:
        near = changes[np.argmin(np.abs(changes - f0t[k]))]
        at = near if abs(near - f0t[k]) < 0.25 and near > deep[-1][0] + 0.1 else max(f0t[k], deep[-1][0] + 0.1)
        deep.append((at, float(np.median(semi[k: k + 6]))))
        k += 6
    else:
        k += 1
deep = np.array(deep)
# A moment that jumps away and straight back (under half a second, three semitones or more off
# both its neighbours, on the same side) is the tracker slipping, not a note.
spike = np.zeros(len(deep), bool)
for k in range(1, len(deep) - 1):
    da, db = deep[k, 1] - deep[k - 1, 1], deep[k, 1] - deep[k + 1, 1]
    spike[k] = deep[k + 1, 0] - deep[k, 0] < 0.5 and da * db > 0 and min(abs(da), abs(db)) >= 3 and not spike[k - 1]
deep = deep[~spike]
print('deep hum: %d notes; %s' % (len(deep), ' '.join('%s:%.0fHz' % (mmss(t0), 55 * 2 ** (v / 12)) for t0, v in deep)))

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
full_now = full.copy()                                      # as it is at each instant, nothing held over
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


def silence(a, b):
    """The near-silence between a and b, from the sound of the instant: (where it falls silent, where it is back)."""
    m = np.where((gt >= a) & (gt < b))[0]
    k = m[np.argmin(ndi.uniform_filter1d(full_now, 15)[m])]
    i = j = k
    while full_now[i] < 0.4 and gt[i] > a:
        i -= 1
    while full_now[j] < 0.4 and gt[j] < b:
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
tw_start = DEEP[1] - 1.0                                    # 5:17: it starts under the last note of the deep layer's tune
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
# At a drop the gold is there with the first hit (a step, on the drop itself) and builds from
# that to full over the bar that follows.
STRUCK = 0.7
EDGE = 0.004                                                # s: the step's width
pts += [(DROP1 - EDGE, float(np.interp(DROP1, gt, warm))), (DROP1, STRUCK), (DROP1 + BAR, 1.0), (DROP1 + 3 * BAR, 1.0), (gap2[0], 0.8),
        (gap2[1], 0.75), (gap2[1] + 6 * BAR, AMBER), (DROP2 - EDGE, AMBER), (DROP2, STRUCK), (DROP2 + BAR, 1.0), (RIFF_END, 1.0), (RIFF_END + 2 * BAR, AMBER),
        (RIFF_BACK - EDGE, AMBER), (RIFF_BACK, STRUCK), (RIFF_BACK + BAR, 1.0), (RIFF_OUT, 1.0), (RIFF_OUT + 2 * BAR, AMBER), (max(fade, RIFF_OUT + 2 * BAR + 0.1), AMBER),
        (gone, 0.0), (DUR, 0.0)]
heat_pts = np.array(pts)
assert np.all(np.diff(heat_pts[:, 0]) > 0), heat_pts

# ---- black --------------------------------------------------------------------------------
# Where the current behind the sphere goes black: the near-silence before each drop (and before
# the beat comes back after the two thinned-out passages), from where the sound stops to the
# kick that brings it back; and the whole of the break, from where the bass and the drums leave
# to the kick's return.
dark = []
for a, b in [(65.6, 66.6), (151.5, 152.5), (LOOP_END - 0.5, DROP1 + 0.1), (gap2[0] - 0.5, gap2[1] + 0.2), (gap3[0] - 0.5, DROP2 + 0.1)]:
    s0, s1 = silence(a, b)
    back = kicks[kicks[:, 0] > s0 + 0.15, 0][0]
    assert abs(back - s1) < 0.12, (s0, s1, back)
    dark.append((s0, back))
rest = np.diff(kicks[:, 0])
rest[(kicks[:-1, 0] < 100) | (kicks[:-1, 0] > 160)] = 0
k = int(np.argmax(rest))                                    # the break: the longest stretch with no kick
i = int(kicks[k, 0] * FR)
while layers[i] > 0.75:
    i += 1
BREAK = (gt[i], kicks[k + 1, 0])
dark.append(BREAK)
dark = np.array(sorted(dark))
print('black: %s' % ' '.join('%s-%s' % (mmss(a), mmss(b)) for a, b in dark))
# The twisting goes on through the near-silence and stops dead at the drop.
twist_pts = np.array([p for p in twist_pts if p[0] <= LOOP_END] + [(DROP1, twist_pts[-2][1]), (DROP1 + 0.03, 0.0)])
# ---- the melody ---------------------------------------------------------------------------
# The tune the band follows: whichever line is on top at the time (the user's ear). The
# instrumental has no lead voice. Its tune is the low line: the bass guitar (F sharp, G sharp,
# A climbing a bar at a time, with its fills and slides), every note of the riff at the drops,
# and in the break, where the bass is out, the lowest voice of the chords. Two places have a
# line of their own on top: the chords' quick two-note figure in the second part (D sharp and F
# sharp, back and forth), and the deep humming layer's tune over the loop (found above).
# The low line is tracked as the lowest strong pitch between 75 and 262 Hz.
#   - The sound at an eighth of the rate, through a long window (186 ms: a semitone at 80 Hz is
#     under 5 Hz), on a log-frequency scale of 48 steps to the octave, the drums filtered out.
#   - Every candidate pitch is scored by the level at its first eight harmonics (it must have
#     its fundamental too); all candidates within a fifth of the strongest count as equal, with
#     a small lean to the lower, so a note is not taken for its own overtone.
#   - One path through that (Viterbi: a step costs by its size, an octave leap a little more).
#   - Cut into notes a semitone apart; anything under a tenth of a second is the tracker passing
#     through; a blip an octave up and straight back is an overtone. Each change is then timed
#     on the sound itself: the sharpest rise of the low band (60-900 Hz) near it.
xd = sg.resample_poly(x, 1, 8).astype(np.float32)
fd = sr / 8
MW, MHOP, BPO = 1024, 55, 48
fq, tq, Zq = sg.stft(xd, fs=fd, nperseg=MW, noverlap=MW - MHOP, boundary='zeros', padded=True)
Aq = np.abs(Zq).astype(np.float32)
del Zq
mt = tq / SPEED
lf = 55.0 * 2 ** (np.arange(int(BPO * np.log2(2700 / 55))) / BPO)
pos = np.interp(lf, fq, np.arange(len(fq)))
i0 = np.floor(pos).astype(int)
fr = (pos - i0)[:, None]
Lq = Aq[i0] * (1 - fr) + Aq[i0 + 1] * fr
bass_level = ndi.gaussian_filter1d((Aq[(fq >= 60) & (fq <= 160)] ** 2).mean(0), 0.25 / (mt[1] - mt[0]))
del Aq
sus, perc = ndi.median_filter(Lq, size=(1, 17)), ndi.median_filter(Lq, size=(13, 1))
Xq = (Lq * (sus ** 2 / (sus ** 2 + perc ** 2 + 1e-12))) ** 0.5
del Lq, sus, perc
Xq /= np.percentile(Xq[48:200], 99)
M_LO, M_HI = int(round(BPO * np.log2(75 / 55))), int(round(BPO * np.log2(262 / 55)))
Xq = np.pad(Xq, ((0, max(0, M_HI + 3 * BPO + 2 - Xq.shape[0])), (0, 0)))
sal = np.zeros((M_HI - M_LO, Xq.shape[1]), np.float32)
for h in range(1, 9):
    o = int(round(BPO * np.log2(h)))
    sal += 0.8 ** (h - 1) * Xq[M_LO + o: M_HI + o]
sal *= np.clip(Xq[M_LO:M_HI] / (0.25 * sal + 1e-6), 0, 1) ** 0.5
del Xq
sal = ndi.maximum_filter1d(ndi.gaussian_filter(sal, (0.7, 1.2)), 9, axis=1)
strongest = sal.max(0)
sal_ref = np.percentile(strongest, 90)
voiced = strongest > 0.45 * sal_ref
# Without the bass (the break) the tune is the chords' lowest voice, which pulses under a held
# note: there a candidate counts from a little lower down.
no_bass = bass_level < 0.02 * np.median(bass_level[(mt > 10) & (mt < 120)])
equal = np.where(no_bass, 0.7, 0.8)
MF = M_HI - M_LO
emit = (np.minimum(sal / np.maximum(strongest, 0.45 * sal_ref), equal) - 0.1 * np.arange(MF)[:, None] / BPO) * voiced
apart = np.abs(np.arange(MF)[:, None] - np.arange(MF)[None, :]).astype(np.float32)
cost = np.minimum(0.1 * apart, 0.5)
cost[(apart >= 44) & (apart <= 52)] += 0.3
back = np.zeros((emit.shape[1], MF), np.int16)
cur = emit[:, 0].copy()
rows = np.arange(MF)
for t in range(1, emit.shape[1]):
    m = cur[None, :] - cost
    bk = m.argmax(1)
    back[t] = bk
    cur = m[rows, bk] + emit[:, t]
path = np.zeros(emit.shape[1], int)
path[-1] = cur.argmax()
for t in range(emit.shape[1] - 1, 0, -1):
    path[t - 1] = back[t, path[t]]
del back, emit
for t in range(len(path)):                                   # onto the peak it sits beside
    a = max(0, path[t] - 3)
    path[t] = a + int(np.argmax(sal[a: path[t] + 4, t]))
mel_semi = (ndi.median_filter(path, 9) + M_LO) * 12 / BPO     # semitones above A1 (55 Hz), every 12 ms
q = np.round(mel_semi).astype(int)
for i in range(1, len(q)):                                   # nothing pitched: the note before it stands
    if not voiced[i] or mt[i] > gone - 6:
        q[i] = q[i - 1]
seg = []
i = 0
while i < len(q):
    j = i
    while j < len(q) and q[j] == q[i]:
        j += 1
    seg.append([mt[i], mt[j] if j < len(q) else DUR, int(q[i])])
    i = j
mel = []
for sg_ in seg:
    if mel and (sg_[1] - sg_[0] < 0.10 or sg_[2] == mel[-1][2]):
        mel[-1][1] = sg_[1]
    else:
        mel.append(sg_)
k = 1
while k < len(mel) - 1:
    a, b, c = mel[k - 1], mel[k], mel[k + 1]
    if b[1] - b[0] < 0.45 and b[2] - a[2] >= 9 and b[2] - c[2] >= 9:
        a[1] = b[1]
        del mel[k]
        if mel[k][2] == a[2]:
            a[1] = mel[k][1]
            del mel[k]
    else:
        k += 1
f2, t2, Z2 = sg.stft(xd, fs=fd, nperseg=128, noverlap=112, boundary='zeros', padded=True)
lg = np.log(np.abs(Z2[(f2 >= 60) & (f2 <= 900)]) + 1e-3)
del Z2
flux = ndi.gaussian_filter1d(np.r_[np.zeros(2), np.maximum(lg[:, 3:] - lg[:, :-3], 0).sum(0), 0], 1.0)
pk, _ = sg.find_peaks(flux, height=np.percentile(flux, 90), distance=8)
on_t, on_h = t2[pk] / SPEED, flux[pk]
shifts = []
for n in mel[1:]:
    # (Over the break's pulsing chords the tracker hears a change late: the pulse before it is the one.)
    early, late = (0.24, 0.02) if no_bass[min(len(mt) - 1, int(np.searchsorted(mt, n[0])))] else (0.14, 0.06)
    m = (on_t > n[0] - early) & (on_t < n[0] + late)
    if m.any():
        T = on_t[m][np.argmax(on_h[m])]
        shifts.append(T - n[0])
        n[0] = T
for a, b in zip(mel[:-1], mel[1:]):
    a[1] = b[0]
mel = [n for n in mel if n[1] - n[0] > 0.03]
tune = [mel[0]]
for n in mel[1:]:
    if n[2] != tune[-1][2]:
        tune.append(n)
    else:
        tune[-1][1] = n[1]
tune = np.array(tune, float)
tune[0, 0] = 0.0
print('melody: %d notes; %d changes timed on an onset of the sound (moved by %.0f ms at the median, %.0f..%.0f ms for 10-90%%)'
      % (len(tune), len(shifts), 1e3 * np.median(shifts), 1e3 * np.percentile(shifts, 10), 1e3 * np.percentile(shifts, 90)))

# The two-note figure: in the second part's D sharp minor bars the chords' weight swings between
# D sharp and F sharp (311 and 370 Hz, now and then up to A sharp) twice a second. It is the
# loudest sustained partial at 270-500 Hz (one path, a switch costs), followed where it goes
# back and forth between those notes (four or more in a row, none over a second long), before
# the stuck record; each change is where the one partial's level passes the other's.
f_lo, f_hi = int(np.searchsorted(fl, 270)), int(np.searchsorted(fl, 500))
mid = ndi.gaussian_filter(Hm[f_lo:f_hi], (0.8, 2.0))
mid_semi = np.arange(int(np.ceil(12 * np.log2(fl[f_lo] / 55))), int(12 * np.log2(fl[f_hi - 1] / 55)) + 1)
rows_of = [int(np.argmin(np.abs(fl[f_lo:f_hi] - 55 * 2 ** (v / 12)))) for v in mid_semi]
mid_lv = np.array([mid[max(0, r - 1): r + 2].max(0) for r in rows_of])
me = mid_lv / np.maximum(mid_lv.max(0), 0.3 * np.median(mid_lv.max(0)))
mF = len(mid_semi)
mcost = 0.9 * (1 - np.eye(mF, dtype=np.float32))
mback = np.zeros((me.shape[1], mF), np.int16)
cur = me[:, 0].copy()
for t in range(1, me.shape[1]):
    m = cur[None, :] - mcost
    bk = m.argmax(1)
    mback[t] = bk
    cur = m[np.arange(mF), bk] + me[:, t]
mp = np.zeros(me.shape[1], int)
mp[-1] = cur.argmax()
for t in range(me.shape[1] - 1, 0, -1):
    mp[t - 1] = mback[t, mp[t]]
del mback
FIGURE = (30, 33, 37)                                       # semitones above A1: D#4, F#4, A#4
runs = []
i = 0
while i < len(mp):
    j = i
    while j < len(mp) and mp[j] == mp[i]:
        j += 1
    runs.append([ht[i], ht[min(j, len(mp) - 1)], int(mid_semi[mp[i]])])
    i = j
fig = []                                                    # anything under 0.15 s is the path passing through
for r in runs:
    if r[1] - r[0] < 0.15 and fig:
        fig[-1][1] = r[1]
    elif fig and fig[-1][2] == r[2]:
        fig[-1][1] = r[1]
    else:
        fig.append(r)
figure = []                                                 # (start, end, note) of the figure's notes
spans = []
i = 0
while i < len(fig):
    j = i
    while j < len(fig) and fig[j][2] in FIGURE and (fig[j][1] - fig[j][0] <= 1.0 or j == i):
        j += 1
    if j < len(fig) and fig[j][2] in FIGURE:                # its last note may be held
        j += 1
    if j - i >= 4 and fig[i][0] < LOOP_START - 10:
        spans.append((fig[i][0], fig[j - 1][1]))
        figure += fig[i:j]
        i = j
    else:
        i += 1
figure = np.array(figure, float)
print('two-note figure: %d notes in %s' % (len(figure), ', '.join('%s-%s' % (mmss(a), mmss(b)) for a, b in spans)))

# The deep layer's tune, as notes (start, end, semitones above A1).
deep_tune = np.c_[deep[:, 0], np.r_[deep[1:, 0], DEEP[1]], np.round(deep[:, 1])]
deep_tune = deep_tune[np.r_[True, np.diff(deep_tune[:, 2]) != 0]]
deep_tune[:-1, 1] = deep_tune[1:, 0]

# Which line is on top where: the parts of the song. Each uses the band's whole travel: its
# lowest note at the bottom, its highest at the top, the rest by their pitch on a straight line
# between (a semitone is a small move, a fourth a big one).
bass_back = mt[np.argmax((mt > BREAK[0] + 2) & ~no_bass)]    # the break's chords alone, then the bass again
tw_from = DEEP[1] - 1.0                                      # the deep layer's tune ends; the twisting starts
deep_from = deep[1, 0] if len(deep) > 1 and deep[0, 1] == 12.0 else deep_on   # its first note of its own
EDGES = [0.0, BREAK[0], bass_back, LOOP_START, deep_from, tw_from, DROP1, gap2[1], DROP2, RIFF_END, RIFF_BACK, RIFF_OUT, DUR]
NOTE_NAMES = ['A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#']
note_name = lambda v: '%s%d' % (NOTE_NAMES[int(v) % 12], 1 + (int(v) + 9) // 12)


def cut(notes_, a, b):
    """The notes of a line between a and b (cut at both ends)."""
    m = (notes_[:, 1] > a + 0.02) & (notes_[:, 0] < b - 0.02)
    c = notes_[m].copy()
    c[:, 0] = np.maximum(c[:, 0], a)
    c[:, 1] = np.minimum(c[:, 1], b)
    return c


def sustained(c, least):
    """The line without its quick turns: a note shorter than `least` is not felt as the line
    moving. One that goes back where it came from (a bass pop, an ornament) is given to the
    note it interrupts; one on the way somewhere is given to the note before it."""
    c = [list(r) for r in c]
    while len(c) > 1:
        d = [r[1] - r[0] for r in c]
        i = int(np.argmin(d))
        if d[i] >= least:
            break
        if i == 0:
            c[1][0] = c[0][0]
        else:
            c[i - 1][1] = c[i][1]
        del c[i]
        j = 1
        while j < len(c):                                   # the same note on both sides: one note
            if c[j][2] == c[j - 1][2]:
                c[j - 1][1] = c[j][1]
                del c[j]
            else:
                j += 1
    return np.array(c, float).reshape(-1, 3)


# Outside the riffs the band follows the line as it is felt to move: about a change to the
# chord, sometimes to the beat, gliding from note to note; not every articulation of the bass.
# In the riffs every note counts, and the band is quick.
LEAST, LEAST_OWN = 0.4, 0.3                                 # s: the low line; the figure and the deep layer's tune
GLIDE, GLIDE_RIFF, GLIDE_OVER = 0.16, 0.06, 0.3             # s: from note to note; in the riffs; from one line's scale to another's
RIFFS = (DROP2, RIFF_BACK)                                  # the parts that start here
pieces = []                                                 # (start, end, note, part, glide)


def piece(c, part, least, glide, first=None):
    if not len(c):
        return
    if least:
        c = sustained(c, least)
    g = np.full(len(c), glide)
    if first:
        g[0] = first
    pieces.append(np.c_[c, np.full(len(c), part), g])


for k, (a, b) in enumerate(zip(EDGES[:-1], EDGES[1:])):
    if a == deep_from:
        piece(cut(deep_tune, a, b), k, LEAST_OWN, GLIDE)
        continue
    riff = a in RIFFS
    at = a
    over = None
    for s0, s1 in [sp for sp in spans if a <= sp[0] < b]:   # the figure's spans, the low line between them
        if s0 > at:
            piece(cut(tune, at, s0), k, LEAST, GLIDE, over)
        piece(cut(figure, s0, s1), 100, LEAST_OWN, GLIDE, GLIDE_OVER)
        at, over = s1, GLIDE_OVER
    piece(cut(tune, at, b), k, 0 if riff else LEAST, GLIDE_RIFF if riff else GLIDE, over)
line = np.concatenate(pieces)
line_h = np.zeros(len(line))
print('the band\'s height for each note, by part (a straight line in pitch from the part\'s lowest note to its highest):')
for k in np.unique(line[:, 3]):
    m = line[:, 3] == k
    dur = line[m, 1] - line[m, 0]
    u = np.unique(line[m, 2])
    w = np.array([dur[line[m, 2] == v].sum() for v in u])
    keep = w >= min(w.max(), 0.6)                            # the notes really used (a stray moment does not set the scale)
    lo, hi = u[keep].min(), u[keep].max()
    line_h[m] = np.clip((line[m, 2] - lo) / max(1, hi - lo), 0, 1)
    print('   %s %s-%s, %d notes: %s' % ('the figure' if k == 100 else 'part', mmss(line[m, 0].min()), mmss(line[m, 1].max()), m.sum(),
                                        ' '.join('%s %.0f s > %.2f' % (note_name(v), ww, np.clip((v - lo) / max(1, hi - lo), 0, 1)) for v, ww in zip(u, w))))
# Where there is no band (the loop before the deep layer, and the twisting) it stays where it
# was, and it is in place at once when it shows again.
for i in range(1, len(line)):
    if LOOP_START - 0.01 <= line[i, 0] < deep_from - 0.01 or tw_from - 0.01 <= line[i, 0] < DROP1 - 0.01:
        line_h[i] = line_h[i - 1]
    elif abs(line[i, 0] - deep_from) < 0.01 or abs(line[i, 0] - DROP1) < 0.01:
        line[i, 4] = 0.004
notes = np.c_[line[:, 0], 0.06 + 0.88 * line_h]
notes[0, 0] = 0.0
keep = np.r_[True, np.abs(np.diff(notes[:, 1])) > 1e-6]
notes, line = notes[keep], line[keep]
glides = line[:, 4]
assert np.all(np.diff(notes[:, 0]) > 0)

# The band's strength is the hum's. Through the stuck record there is a band only over the deep
# layer's tune: it fades out as the loop starts, comes in with the deep layer, goes again when
# the tune ends and the twisting starts, and is back on the drop.
BAND_OUT, BAND_IN = 0.6, 0.3                                # s
band_gate = np.ones(len(ft))
in_loop = (ft >= LOOP_START) & (ft < DROP1)
band_gate[in_loop] = np.maximum(np.clip((LOOP_START + BAND_OUT - ft) / BAND_OUT, 0, 1),
                                np.minimum(np.clip((ft - deep_from) / BAND_IN, 0, 1), np.clip((tw_from + BAND_OUT - ft) / BAND_OUT, 0, 1)))[in_loop]
band_strength = hum * band_gate

# ---- the fade-out -------------------------------------------------------------------------
# The track fades out at its end: the current behind the sphere goes down to black with it. The
# level here is how loud the music still is, by ear (half for every 10 dB under its level before
# the fade), 1 everywhere else, never rising, and 0 once the sound is 60 dB down.
pw = ndi.gaussian_filter1d(np.add.reduceat(x.astype(np.float64) ** 2, np.arange(0, len(x), 441)) / 441, 40)   # 0.4 s
pt_ = np.arange(len(pw)) * 441 / sr / SPEED
db = 10 * np.log10(pw + 1e-14)
FADE_FROM = RIFF_OUT - 0.5                                  # the riff's last bar is where it starts down
before = np.median(db[(pt_ > FADE_FROM - 14) & (pt_ < FADE_FROM)])
loud = np.clip((2 ** ((db - before) / 10) - 2 ** -6) / (1 - 2 ** -6), 0, 1)
loud[pt_ < FADE_FROM] = 1
loud = np.minimum.accumulate(loud)
level = np.interp(ft, pt_, loud)
silent = ft[np.argmax(level <= 0)] if (level <= 0).any() else DUR
print('fade-out: the music starts down at %s, silent at %s; level %s'
      % (mmss(ft[np.argmax(level < 0.97)]), mmss(silent), ' '.join('%s:%.2f' % (mmss(v)[:4], np.interp(v, ft, level)) for v in np.arange(530, DUR, 2.0))))
# (How full the track is counts every layer as leaving in the fade: there the level above does the dimming.)
hold_from = int(np.searchsorted(gt, FADE_FROM))
full[hold_from:] = np.maximum(full[hold_from:], full[max(0, hold_from - 3 * FR): hold_from].mean())

# ---- write ------------------------------------------------------------------------------
fullness = np.interp(ft, gt, full)
u8 = lambda v: np.clip(np.round(np.asarray(v) * 255), 0, 255).astype(np.uint8)
out = struct.pack('<4s7I7f', b'VIZ6', len(kicks), len(lasers), len(notes), len(heat_pts), len(twist_pts), frames, len(dark),
                  FIRST, PERIOD, DUR, LOOP_START, LOOP_END, LOOP_PERIOD, RATE)
for arr in (kicks[:, 0], lasers[:, 0], notes[:, 0], heat_pts[:, 0], twist_pts[:, 0], dark[:, 0], dark[:, 1]):
    out += arr.astype('<f4').tobytes()
out += u8(kicks[:, 1]).tobytes() + u8(lasers[:, 1]).tobytes()
out += np.clip(np.round(lasers[:, 2] / 0.004), 1, 255).astype(np.uint8).tobytes()
out += u8(notes[:, 1]).tobytes() + np.clip(np.round(glides / 0.004), 1, 255).astype(np.uint8).tobytes() + u8(heat_pts[:, 1]).tobytes() + u8(twist_pts[:, 1]).tobytes()
out += u8(fullness).tobytes() + u8(hum).tobytes()
out += np.clip(np.round(128 + 127 * wave), 0, 255).astype(np.uint8).tobytes()
out += u8(band_strength).tobytes() + u8(level).tobytes()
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
    np.save(plots / 'melody-line.npy', np.c_[line[:, :4], notes[:, 1], line[:, 4]])     # start, end, semitones above A1, part, band height, glide
    np.savez(plots / 'hum.npz', **cand_dump, changes=changes, how_new=how_new[1:], notes=notes, line=line, kicks=kicks, lasers=lasers)
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(5, 1, figsize=(26, 15), sharex=True)
    ax[0].plot(ft, fullness, 'k', lw=0.6)
    ax[0].set_ylabel('fullness')
    ax[1].plot(ft, hum, 'tab:blue', lw=0.6)
    ax[1].step(notes[:, 0], notes[:, 1], where='post', color='tab:red', lw=0.8)
    ax[1].set_ylabel('hum strength; band height')
    ax[1].plot(ft, level, 'tab:green', lw=0.6)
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
