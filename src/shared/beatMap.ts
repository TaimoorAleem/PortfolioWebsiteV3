/**
 * The map of the background track that the sphere (SphereViz.tsx) and the current behind it
 * (VortexBackdrop.tsx) play along to: where its kick drum and the pulses of its high "laser"
 * synth fall, the notes of its tune and how strong its hum (the sustained chords and drones)
 * is, how many of its layers are playing, where its stuck-record loop runs and how that
 * twists toward its end, how hot the sphere's colour should be, where the current behind the
 * sphere goes black, and how the music fades out at its end.
 *
 * Nothing is listened for while the music plays (that always runs late). The map was worked
 * out once, from the instrumental the track was made from, by scripts/visualizer-map.py, and
 * written to public/visualizer.bin; here it is fetched (once, when the music first plays) and
 * looked up by the track's own position.
 */

const SRC = '/visualizer.bin';
const MAGIC = 0x365a4956;            // "VIZ6"
/** The background draws this many frames to the beat, in step with the music. */
export const FRAMES_PER_BEAT = 8;
/** Frames a second before the map has loaded (the music's own rate is all but the same). */
export const IDLE_FPS = 14.17;

/** A value that changes now and then: straight lines between the points, 0..255. */
export interface Curve {
  readonly t: Float32Array;
  readonly v: Uint8Array;
}

export interface MusicMap {
  /** Seconds into the track of the first beat, and from one beat to the next. */
  readonly first: number;
  readonly period: number;
  /**
   * When each frame of the background is due, in seconds into the track: FRAMES_PER_BEAT to
   * the beat, except that a frame with a kick within half a frame of it is moved onto the
   * kick, so its burst is drawn the moment it sounds and not up to half a frame off.
   */
  readonly frameAt: Float32Array;
  /** Kick drum hits: seconds into the track (ascending) and strength, 0..255. */
  readonly kick: { readonly t: Float32Array; readonly s: Uint8Array };
  /** Pulses of the laser synth: start, how far it stands out of the mix (0..255), length in units of 4 ms. */
  readonly laser: { readonly t: Float32Array; readonly s: Uint8Array; readonly len: Uint8Array };
  /**
   * The tune's notes: when each starts, where the band sits for it (0 low on the sphere .. 255
   * high; higher pitch, higher), and how long the band takes to get there, in units of 4 ms.
   */
  readonly note: { readonly t: Float32Array; readonly h: Uint8Array; readonly glide: Uint8Array };
  /** The sphere's colour: 0 cool silver .. about 50 a gentle warmth .. 115 warm amber .. 255 molten gold. */
  readonly heat: Curve;
  /** How deep the loop's twisting has got, 0..255. */
  readonly twist: Curve;
  /** The stuck record: where it starts and ends, and the length of the piece that repeats. */
  readonly loopStart: number;
  readonly loopEnd: number;
  readonly loopPeriod: number;
  /**
   * Where the current behind the sphere is black: the near-silence before each drop and the
   * break. Each span runs from where the sound stops to the kick that brings it back.
   */
  readonly dark: { readonly from: Float32Array; readonly to: Float32Array };
  /**
   * Per-frame channels, `rate` a second, 0..255: how many layers play; the hum's strength; the
   * twisting's wave (128 = level); how strongly the band shows (the hum's strength; through the
   * stuck record, only over the deep layer's tune); how loud the music still is through the fade-out at its end
   * (255 everywhere else).
   */
  readonly rate: number;
  readonly full: Uint8Array;
  readonly hum: Uint8Array;
  readonly wave: Uint8Array;
  readonly band: Uint8Array;
  readonly level: Uint8Array;
}

/** Index of the last entry of an ascending list at or before `t` (-1 if there is none). */
export const lastAtOrBefore = (list: Float32Array, t: number) => {
  let lo = 0, hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid] <= t) lo = mid + 1; else hi = mid;
  }
  return lo - 1;
};

/** A curve's value at `t`, 0..1. */
export const curveAt = (c: Curve, t: number) => {
  const i = lastAtOrBefore(c.t, t);
  if (i < 0) return c.v.length ? c.v[0] / 255 : 0;
  if (i >= c.t.length - 1) return c.v[c.t.length - 1] / 255;
  const k = (t - c.t[i]) / (c.t[i + 1] - c.t[i]);
  return (c.v[i] + (c.v[i + 1] - c.v[i]) * k) / 255;
};

/** A per-frame channel's value at `t`, 0..1 (between frames: a straight line). */
export const channelAt = (ch: Uint8Array, rate: number, t: number) => {
  const x = t * rate;
  if (!(x > 0)) return ch.length ? ch[0] / 255 : 0;
  const i = Math.floor(x);
  if (i >= ch.length - 1) return ch.length ? ch[ch.length - 1] / 255 : 0;
  return (ch[i] + (ch[i + 1] - ch[i]) * (x - i)) / 255;
};

const parse = (buf: ArrayBuffer): MusicMap | null => {
  const HEAD = 60;
  if (buf.byteLength < HEAD) return null;
  const head = new DataView(buf);
  if (head.getUint32(0, true) !== MAGIC) return null;
  const n = [1, 2, 3, 4, 5, 6, 7].map((i) => head.getUint32(i * 4, true));
  const [kicks, lasers, notes, heats, twists, frames, darks] = n;
  const f = [0, 1, 2, 3, 4, 5, 6].map((i) => head.getFloat32(32 + i * 4, true));
  const [first, period, duration, loopStart, loopEnd, loopPeriod, rate] = f;
  const events = kicks + lasers + notes + heats + twists;
  if (buf.byteLength !== HEAD + events * 5 + lasers + notes + darks * 8 + frames * 5 || !(period > 0.1) || !(rate > 1)) return null;
  let at = HEAD;
  const times = (count: number) => {
    const t = new Float32Array(count);
    for (let i = 0; i < count; i++, at += 4) t[i] = head.getFloat32(at, true);
    return t;
  };
  const kickT = times(kicks), laserT = times(lasers), noteT = times(notes), heatT = times(heats), twistT = times(twists);
  const dark = { from: times(darks), to: times(darks) };
  const bytes = (count: number) => { const b = new Uint8Array(buf, at, count); at += count; return b; };
  const kick = { t: kickT, s: bytes(kicks) };
  const laser = { t: laserT, s: bytes(lasers), len: bytes(lasers) };
  const note = { t: noteT, h: bytes(notes), glide: bytes(notes) };
  const heat = { t: heatT, v: bytes(heats) }, twist = { t: twistT, v: bytes(twists) };
  const full = bytes(frames), hum = bytes(frames), wave = bytes(frames), band = bytes(frames), level = bytes(frames);

  // The background's frames: an even grid, pulled onto the kicks.
  const step = period / FRAMES_PER_BEAT;
  const count = Math.max(1, Math.ceil((duration - first) / step));
  const moved = new Float32Array(count);       // s: how far each frame is moved off the even grid
  for (let i = 0; i < kickT.length; i++) {
    const k = Math.round((kickT[i] - first) / step);
    if (k >= 0 && k < count) moved[k] = kickT[i] - (first + k * step);
  }
  // The frames either side of a moved one go half of the way with it, so the pace stays even.
  const frameAt = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    const by = moved[k] !== 0 ? moved[k] : ((k > 0 ? moved[k - 1] : 0) + (k < count - 1 ? moved[k + 1] : 0)) / 2;
    frameAt[k] = first + k * step + by;
  }
  return { first, period, frameAt, kick, laser, note, heat, twist, loopStart, loopEnd, loopPeriod, dark, rate, full, hum, wave, band, level };
};

let map: MusicMap | null = null;
let asked = false;
/** Fetches the map, once. It is small, and nothing needs it until the music plays. */
export const loadMusicMap = () => {
  if (asked || typeof fetch === 'undefined') return;
  asked = true;
  fetch(SRC)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((buf) => { map = parse(buf); })
    .catch(() => { asked = false; });            // offline or blocked: try again on the next play
};
/** The map, or null until it has loaded (the background then just flows, as it does without music). */
export const musicMap = () => map;
