/**
 * The map of the background track that the sphere (SphereViz.tsx) and the current behind it
 * (VortexBackdrop.tsx) play along to: where its kicks, snares, hats and the notes of its tune
 * fall, and, frame by frame, how high the tune is, how strong the bass and the voice are,
 * which way the chords lean, how loud it is and which part of the song it is in.
 *
 * Nothing is listened for while the music plays (that always runs late). The map was worked
 * out once, from the original recording, by scripts/visualizer-map.py, and written to
 * public/visualizer.bin; here it is fetched (once, when the music first plays) and looked up
 * by the track's own position.
 */

const SRC = '/visualizer.bin';
const MAGIC = 0x325a4956;            // "VIZ2"
/** The background draws this many frames to the beat, in step with the music. */
export const FRAMES_PER_BEAT = 8;
/** Frames a second before the map has loaded (the music's own rate is all but the same). */
export const IDLE_FPS = 14.17;

export const MODE_PLAIN = 0, MODE_INTRO = 1, MODE_BREAK = 2, MODE_LOOP = 3, MODE_HARD = 4, MODE_OUT = 5;

export interface Hits {
  /** Seconds into the track, ascending. */
  readonly t: Float32Array;
  /** Strength, 0..255. */
  readonly s: Uint8Array;
}

export interface MusicMap {
  /** Seconds into the track of the first beat, and from one beat to the next. */
  readonly first: number;
  readonly period: number;
  readonly frames: number;
  /**
   * When each frame is due, in seconds into the track: FRAMES_PER_BEAT to the beat, except
   * that a frame with a kick or a snare within half a frame of it is moved onto that hit, so
   * the drums are drawn the moment they sound and not up to half a frame off.
   */
  readonly frameAt: Float32Array;
  readonly kick: Hits;
  readonly snare: Hits;
  readonly hat: Hits;
  /** The notes of the main tune (voice or lead line): where each one starts. */
  readonly note: Hits;
  /**
   * Per frame, 0..255. `chord` is centred on 128. `mode` is one of the MODE_ values. `pitch`
   * is the tune's height: 0 while there is no tune, else 1 (its lowest note) to 255 (its highest).
   */
  readonly bass: Uint8Array;
  readonly lead: Uint8Array;
  readonly chord: Uint8Array;
  readonly energy: Uint8Array;
  readonly mode: Uint8Array;
  readonly pitch: Uint8Array;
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

const parse = (buf: ArrayBuffer): MusicMap | null => {
  const HEAD = 36;
  if (buf.byteLength < HEAD) return null;
  const head = new DataView(buf);
  if (head.getUint32(0, true) !== MAGIC) return null;
  const frames = head.getUint32(4, true);
  const counts = [head.getUint32(8, true), head.getUint32(12, true), head.getUint32(16, true), head.getUint32(20, true)];
  const first = head.getFloat32(24, true), period = head.getFloat32(28, true);
  const hits = counts[0] + counts[1] + counts[2] + counts[3];
  if (buf.byteLength !== HEAD + hits * 5 + frames * 6 || !(period > 0.1)) return null;
  let at = HEAD;
  const times = counts.map((n) => {
    const t = new Float32Array(n);
    for (let i = 0; i < n; i++, at += 4) t[i] = head.getFloat32(at, true);
    return t;
  });
  const bytes = (n: number) => { const b = new Uint8Array(buf, at, n); at += n; return b; };
  const [kick, snare, hat, note] = times.map((t) => ({ t, s: bytes(t.length) }));
  const bass = bytes(frames), lead = bytes(frames), chord = bytes(frames), energy = bytes(frames), mode = bytes(frames), pitch = bytes(frames);

  const step = period / FRAMES_PER_BEAT;
  const moved = new Float32Array(frames);      // s: how far each frame is moved off the even grid
  // Snares first, then kicks, so a kick wins a frame both could claim.
  for (const list of [snare.t, kick.t]) {
    for (let i = 0; i < list.length; i++) {
      const n = Math.round((list[i] - first) / step);
      if (n >= 0 && n < frames) moved[n] = list[i] - (first + n * step);
    }
  }
  // The frames either side of a moved one go half of the way with it, so the pace stays even.
  const frameAt = new Float32Array(frames);
  for (let n = 0; n < frames; n++) {
    const by = moved[n] !== 0 ? moved[n] : ((n > 0 ? moved[n - 1] : 0) + (n < frames - 1 ? moved[n + 1] : 0)) / 2;
    frameAt[n] = first + n * step + by;
  }
  return { first, period, frames, frameAt, kick, snare, hat, note, bass, lead, chord, energy, mode, pitch };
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
