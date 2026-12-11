/**
 * The fluid solver behind VortexBackdrop. No DOM in here.
 */

// ---- simulation -----------------------------------------------------------------------
export const NX = 270;             // lattice cells downstream
export const NY = 88;              // lattice cells across
export const N = NX * NY;
export const BODY_X = 24;          // body centre, in cells
export const BODY_Y = NY / 2;
export const BODY_D = 6;           // body's cross-stream extent, in cells
export const U0 = 0.12;            // free-stream speed, cells per step (lattice units)
export const VISCOSITY = 0.0034;   // Re = U0 * BODY_D / VISCOSITY = 212
export const OMEGA = 1 / (3 * VISCOSITY + 0.5);
export const STEPS_PER_FRAME = 3;  // lattice steps per drawn frame
export const WARM_STEPS = 1300;    // steps before the street counts as developed (kept short: it is the wait before the current appears)
export const DYE_PULSE = 18;       // steps per dye pulse (on, then off) at each flank
export const DYE_FADE = 1;         // per step: the shed dye keeps its strength all the way downstream
export const RAKE = 9;             // cells between the streak lines of the open current
export const SPREAD = 0.04;        // sideways drift of the wake, cells/step at full strength (~18 deg at U0)
export const PUSH_R = 7;           // cells: reach of a push from the pointer (see push)
export const PUSH_MAX = 0.02;      // the most speed one push adds at its centre, cells/step (a sixth of U0)
export const PUSH_LIMIT = 0.07;    // a push never takes the flow further than this from the plain current, however often it is repeated
/** Cheap stable hash of an integer to [0, 1). */
const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Dye strength of the undisturbed current at grid position (x, y) after `steps` steps.
 * The current is marked by thin lines RAKE cells apart, each a train of streaks that
 * travel downstream at the free-stream speed: each line is continuous, with a brighter
 * band moving along it. Every line has its own band spacing, sharpness and phase. The solver
 * releases exactly this at its inlet, so the same function describes the open current
 * outside the simulated strip.
 */
export const streak = (x: number, y: number, steps: number) => {
  const f = y - BODY_Y + RAKE / 2;
  const k = Math.floor(f / RAKE);
  if (f - k * RAKE >= 2) return 0;                  // lines are two cells wide
  const period = (28 + 28 * hash(k)) / U0;          // steps between streak heads
  const t = (steps - x / U0) / period + hash(k + 71) * 9;
  const u = t - Math.floor(t);                      // 0 at the head, growing back along the tail
  // No gaps: the line is always there, and a brighter band travels along it. The band's
  // sharpness varies per line so the lines don't pulse in step.
  const sharp = 1.2 + 2.2 * hash(k + 137);
  const band = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * u), sharp);
  return 0.3 + 0.7 * band;
};

/** The flow solver plus its dye. No DOM in here. */
export function createFlow() {
  const n0 = new Float32Array(N), nE = new Float32Array(N), nW = new Float32Array(N);
  const nN = new Float32Array(N), nS = new Float32Array(N);
  const nNE = new Float32Array(N), nSE = new Float32Array(N), nNW = new Float32Array(N), nSW = new Float32Array(N);
  const ux = new Float32Array(N), uy = new Float32Array(N);
  const solid = new Uint8Array(N);
  // Dye: a and b bleed from the two flanks of the body, c is the upstream rake.
  const dyes = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  const hats = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  const outs = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  const from = new Int32Array(N);
  const drift = new Float32Array(N);
  let solidCells: number[] = [];
  let bleedA: number[] = [], bleedB: number[] = [];
  let steps = 0, sinceDye = 0, wander = 0;
  let bleeding = true;
  // The pointer's push (see push): where, how much speed per step, and for how many more steps.
  let pushX = 0, pushY = 0, pushVx = 0, pushVy = 0, pushLeft = 0;

  const setEq = (i: number, rho: number, vx: number, vy: number) => {
    const ux3 = 3 * vx, uy3 = 3 * vy, ux2 = vx * vx, uy2 = vy * vy, uxuy2 = 2 * vx * vy;
    const u2 = ux2 + uy2, u215 = 1.5 * u2, r9 = rho / 9, r36 = rho / 36;
    n0[i] = (4 / 9) * rho * (1 - u215);
    nE[i] = r9 * (1 + ux3 + 4.5 * ux2 - u215);
    nW[i] = r9 * (1 - ux3 + 4.5 * ux2 - u215);
    nN[i] = r9 * (1 + uy3 + 4.5 * uy2 - u215);
    nS[i] = r9 * (1 - uy3 + 4.5 * uy2 - u215);
    nNE[i] = r36 * (1 + ux3 + uy3 + 4.5 * (u2 + uxuy2) - u215);
    nSE[i] = r36 * (1 + ux3 - uy3 + 4.5 * (u2 - uxuy2) - u215);
    nNW[i] = r36 * (1 - ux3 + uy3 + 4.5 * (u2 - uxuy2) - u215);
    nSW[i] = r36 * (1 - ux3 - uy3 + 4.5 * (u2 + uxuy2) - u215);
    ux[i] = vx; uy[i] = vy;
  };

  const reset = () => {
    for (let i = 0; i < N; i++) setEq(i, 1, U0, 0);
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      const i = x + y * NX;
      dyes[0][i] = 0; dyes[1][i] = 0; dyes[2][i] = streak(x, y, 0);
    }
    steps = 0; sinceDye = 0;
  };

  /**
   * Shapes the body: a box (or, if round, an ellipse) of half-size (hw, hh) in screen proportions, seen in the flow's
   * frame where (dx, dy) is the downstream direction on screen. Scaled so that it always
   * blocks BODY_D cells of the stream.
   */
  const setBody = (hw: number, hh: number, dx: number, dy: number, round = false) => {
    const px = -dy, py = dx;
    const k = round ? BODY_D / 2 / Math.max(hw, hh) : BODY_D / 2 / (Math.abs(hw * px) + Math.abs(hh * py));
    const bw = hw * k, bh = hh * k;
    const was = solid.slice();
    solid.fill(0);
    solidCells = []; bleedA = []; bleedB = [];
    const R = Math.ceil(Math.hypot(bw, bh)) + 2;
    for (let oy = -R; oy <= R; oy++) for (let ox = -R; ox <= R; ox++) {
      const X = ox * dx + oy * px, Y = ox * dy + oy * py;
      if (round ? (X / bw) ** 2 + (Y / bh) ** 2 <= 1 : Math.abs(X) <= bw && Math.abs(Y) <= bh) {
        const i = BODY_X + ox + (BODY_Y + oy) * NX;
        solid[i] = 1; solidCells.push(i);
      }
    }
    for (let oy = -R; oy <= R; oy++) for (let ox = -R; ox <= R; ox++) {
      const i = BODY_X + ox + (BODY_Y + oy) * NX;
      if (solid[i]) continue;
        // Only at the two flanks, where the shear layers peel off: none in front or behind.
      const touching = solid[i - 1] || solid[i + 1] || solid[i - NX] || solid[i + NX];
      if (touching && Math.abs(oy) > BODY_D / 2 - 1.3) (oy < 0 ? bleedA : bleedB).push(i);
      if (was[i]) setEq(i, 1, 0, 0);               // newly uncovered: start it at rest
    }
    for (const i of solidCells) { ux[i] = 0; uy[i] = 0; dyes[0][i] = 0; dyes[1][i] = 0; dyes[2][i] = 0; }
  };

  const collide = () => {
    for (let y = 1; y < NY - 1; y++) {
      for (let i = 1 + y * NX, end = NX - 1 + y * NX; i < end; i++) {
        if (solid[i]) continue;
        const rho = n0[i] + nN[i] + nS[i] + nE[i] + nW[i] + nNW[i] + nNE[i] + nSW[i] + nSE[i];
        const vx = (nE[i] + nNE[i] + nSE[i] - nW[i] - nNW[i] - nSW[i]) / rho;
        const vy = (nN[i] + nNE[i] + nNW[i] - nS[i] - nSE[i] - nSW[i]) / rho;
        ux[i] = vx; uy[i] = vy;
        const r9 = rho / 9, r36 = rho / 36;
        const ux3 = 3 * vx, uy3 = 3 * vy, ux2 = vx * vx, uy2 = vy * vy, uxuy2 = 2 * vx * vy;
        const u2 = ux2 + uy2, u215 = 1.5 * u2;
        n0[i] += OMEGA * ((4 / 9) * rho * (1 - u215) - n0[i]);
        nE[i] += OMEGA * (r9 * (1 + ux3 + 4.5 * ux2 - u215) - nE[i]);
        nW[i] += OMEGA * (r9 * (1 - ux3 + 4.5 * ux2 - u215) - nW[i]);
        nN[i] += OMEGA * (r9 * (1 + uy3 + 4.5 * uy2 - u215) - nN[i]);
        nS[i] += OMEGA * (r9 * (1 - uy3 + 4.5 * uy2 - u215) - nS[i]);
        nNE[i] += OMEGA * (r36 * (1 + ux3 + uy3 + 4.5 * (u2 + uxuy2) - u215) - nNE[i]);
        nSE[i] += OMEGA * (r36 * (1 + ux3 - uy3 + 4.5 * (u2 - uxuy2) - u215) - nSE[i]);
        nNW[i] += OMEGA * (r36 * (1 - ux3 + uy3 + 4.5 * (u2 - uxuy2) - u215) - nNW[i]);
        nSW[i] += OMEGA * (r36 * (1 - ux3 - uy3 + 4.5 * (u2 + uxuy2) - u215) - nSW[i]);
      }
    }
  };

  /**
   * The pointer's push: a body force on the fluid around one point, strongest at the centre
   * and gone PUSH_R cells out. Each cell's populations are shifted by the change in their
   * equilibrium for a small change of velocity, which adds momentum and no mass. Where the
   * flow is already far from the plain current the push is cut back, so stirring on one
   * spot can't run it away.
   */
  const applyPush = () => {
    const cx = Math.round(pushX), cy = Math.round(pushY);
    const y0 = Math.max(2, cy - PUSH_R), y1 = Math.min(NY - 3, cy + PUSH_R);
    const x0 = Math.max(2, cx - PUSH_R), x1 = Math.min(NX - 3, cx + PUSH_R);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = x + y * NX;
        if (solid[i]) continue;
        const q = ((x - pushX) * (x - pushX) + (y - pushY) * (y - pushY)) / (PUSH_R * PUSH_R);
        if (q >= 1) continue;
        const wgt = (1 - q) * (1 - q);
        let ax = pushVx * wgt, ay = pushVy * wgt;
        // How far the flow here is from the plain current, now and after the push.
        const ox = ux[i] - U0, oy = uy[i], was = Math.sqrt(ox * ox + oy * oy);
        const to = Math.sqrt((ox + ax) * (ox + ax) + (oy + ay) * (oy + ay));
        if (to > PUSH_LIMIT && to > was) {
          // Only as much of the push as keeps it within the limit (none if already beyond).
          if (was >= PUSH_LIMIT) continue;
          const part = (PUSH_LIMIT - was) / (to - was);
          ax *= part; ay *= part;
        }
        const rho = n0[i] + nN[i] + nS[i] + nE[i] + nW[i] + nNW[i] + nNE[i] + nSW[i] + nSE[i];
        const ex = (rho / 3) * ax, ey = (rho / 3) * ay, dx = (rho / 12) * ax, dy = (rho / 12) * ay;
        nE[i] += ex; nW[i] -= ex; nN[i] += ey; nS[i] -= ey;
        nNE[i] += dx + dy; nSE[i] += dx - dy; nNW[i] += dy - dx; nSW[i] -= dx + dy;
      }
    }
  };

  const stream = () => {
    for (let y = NY - 2; y > 0; y--) {
      for (let x = 1; x < NX - 1; x++) {
        const i = x + y * NX;
        nN[i] = nN[i - NX]; nNW[i] = nNW[i + 1 - NX];
      }
      for (let x = NX - 2; x > 0; x--) {
        const i = x + y * NX;
        nE[i] = nE[i - 1]; nNE[i] = nNE[i - 1 - NX];
      }
    }
    for (let y = 1; y < NY - 1; y++) {
      for (let x = NX - 2; x > 0; x--) {
        const i = x + y * NX;
        nS[i] = nS[i + NX]; nSE[i] = nSE[i - 1 + NX];
      }
      for (let x = 1; x < NX - 1; x++) {
        const i = x + y * NX;
        nW[i] = nW[i + 1]; nSW[i] = nSW[i + 1 + NX];
      }
    }
    // Bounce back off the body.
    for (const i of solidCells) {
      nE[i + 1] = nW[i]; nW[i - 1] = nE[i];
      nN[i + NX] = nS[i]; nS[i - NX] = nN[i];
      nNE[i + 1 + NX] = nSW[i]; nNW[i - 1 + NX] = nSE[i];
      nSE[i + 1 - NX] = nNW[i]; nSW[i - 1 - NX] = nNE[i];
    }
  };

  /**
   * Carries all three dye fields along the flow for dt steps. MacCormack with clamping:
   * step forward, step back, correct by half the round-trip error. Keeps the bands thin
   * where plain semi-Lagrangian advection would smear them out.
   */
  /**
   * The wake fans out: dye behind the body drifts away from the centre line, more the
   * further downstream it is. How strongly varies from lump to lump (a smooth random
   * value carried along with the eddies), so some lumps swing far out and some stay close.
   * The drift fades well before the strip's edges, so the open current there stays straight.
   */
  const updateDrift = () => {
    const carry = 0.85 * U0 * steps;                 // eddies travel a little slower than the stream
    for (let x = 0; x < NX; x++) {
      const ramp = Math.min(1, Math.max(0, (x - BODY_X - 6) / 55));
      if (ramp === 0) { for (let y = 0; y < NY; y++) drift[x + y * NX] = 0; continue; }
      const p = (x - carry) / 14, k = Math.floor(p), f = p - k, sm = f * f * (3 - 2 * f);
      const vary = 0.25 + 1.1 * (hash(k + 911) * (1 - sm) + hash(k + 912) * sm);
      for (let y = 0; y < NY; y++) {
        const off = y - BODY_Y, env = Math.exp(-(off * off) / (2 * 30 * 30));
        drift[x + y * NX] = SPREAD * Math.tanh(off / 5) * ramp * vary * env;
      }
    }
  };

  const advectAll = (dt: number, fadeAB: number) => {
    updateDrift();
    const f0 = dyes[0], f1 = dyes[1], f2 = dyes[2];
    const h0 = hats[0], h1 = hats[1], h2 = hats[2];
    const o0 = outs[0], o1 = outs[1], o2 = outs[2];
    const maxX = NX - 1.001, maxY = NY - 1.001;
    // Forward: where did the fluid now at each cell come from?
    for (let y = 1; y < NY - 1; y++) {
      for (let i = 1 + y * NX, x = 1; x < NX - 1; x++, i++) {
        let fx = x - ux[i] * dt, fy = y - (uy[i] + drift[i]) * dt;
        fx = fx < 0 ? 0 : fx > maxX ? maxX : fx;
        fy = fy < 0 ? 0 : fy > maxY ? maxY : fy;
        const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, j = x0 + y0 * NX;
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        from[i] = j;
        h0[i] = f0[j] * w00 + f0[j + 1] * w10 + f0[j + NX] * w01 + f0[j + NX + 1] * w11;
        h1[i] = f1[j] * w00 + f1[j + 1] * w10 + f1[j + NX] * w01 + f1[j + NX + 1] * w11;
        h2[i] = f2[j] * w00 + f2[j + 1] * w10 + f2[j + NX] * w01 + f2[j + NX + 1] * w11;
      }
    }
    // Back again, correct, and clamp to the values the forward step drew from.
    for (let y = 1; y < NY - 1; y++) {
      for (let i = 1 + y * NX, x = 1; x < NX - 1; x++, i++) {
        if (solid[i]) { o0[i] = 0; o1[i] = 0; o2[i] = 0; continue; }
        let fx = x + ux[i] * dt, fy = y + (uy[i] + drift[i]) * dt;
        fx = fx < 0 ? 0 : fx > maxX ? maxX : fx;
        fy = fy < 0 ? 0 : fy > maxY ? maxY : fy;
        const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, j = x0 + y0 * NX;
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        const s = from[i];
        let v = h0[i] + 0.5 * (f0[i] - (h0[j] * w00 + h0[j + 1] * w10 + h0[j + NX] * w01 + h0[j + NX + 1] * w11));
        let lo = Math.min(f0[s], f0[s + 1], f0[s + NX], f0[s + NX + 1]), hi = Math.max(f0[s], f0[s + 1], f0[s + NX], f0[s + NX + 1]);
        // Spreading thins the dye: scale by the stretch the drift applies here.
        const thin = Math.max(0.2, 1 - dt * (drift[i + NX] - drift[i - NX]) * 0.5);
        o0[i] = (v < lo ? lo : v > hi ? hi : v) * fadeAB * thin;
        v = h1[i] + 0.5 * (f1[i] - (h1[j] * w00 + h1[j + 1] * w10 + h1[j + NX] * w01 + h1[j + NX + 1] * w11));
        lo = Math.min(f1[s], f1[s + 1], f1[s + NX], f1[s + NX + 1]); hi = Math.max(f1[s], f1[s + 1], f1[s + NX], f1[s + NX + 1]);
        o1[i] = (v < lo ? lo : v > hi ? hi : v) * fadeAB * thin;
        v = h2[i] + 0.5 * (f2[i] - (h2[j] * w00 + h2[j + 1] * w10 + h2[j + NX] * w01 + h2[j + NX + 1] * w11));
        lo = Math.min(f2[s], f2[s + 1], f2[s + NX], f2[s + NX + 1]); hi = Math.max(f2[s], f2[s + 1], f2[s + NX], f2[s + NX + 1]);
        o2[i] = v < lo ? lo : v > hi ? hi : v;
      }
    }
    // The corrected fields become the current ones (their rims are refreshed by the caller).
    for (let k = 0; k < 3; k++) { const t = dyes[k]; dyes[k] = outs[k]; outs[k] = t; }
  };

  const moveDye = () => {
    const dt = sinceDye;
    sinceDye = 0;
    const fade = Math.pow(DYE_FADE, dt);
    advectAll(dt, fade);
    // Dye is released in pulses, not a steady sheet: thin stripes that the shear layers wind
    // up, so each eddy shows its spiral arms instead of rolling into one solid blob. The two
    // flanks pulse out of step, and the bleed is uneven, which gives the bands their texture.
    const onA = (steps % DYE_PULSE) < DYE_PULSE * 0.45;
    const onB = ((steps + DYE_PULSE / 2) % DYE_PULSE) < DYE_PULSE * 0.45;
    for (const i of bleedA) dyes[0][i] = bleeding && onA ? 0.6 + 0.4 * Math.random() : 0;
    for (const i of bleedB) dyes[1][i] = bleeding && onB ? 0.6 + 0.4 * Math.random() : 0;
    // Keep the open current's streak lines fed at the inlet and along the strip's two sides.
    const c = dyes[2];
    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < 3; x++) c[x + y * NX] = streak(x, y, steps);
      c[NX - 1 + y * NX] = streak(NX - 1, y, steps);
    }
    for (let x = 3; x < NX; x++) { c[x] = streak(x, 0, steps); c[x + (NY - 1) * NX] = streak(x, NY - 1, steps); }
  };

  /** Advances the flow. The inflow direction wanders a little so shedding stays irregular. */
  const step = (count: number) => {
    for (let k = 0; k < count; k++) {
      if (steps % 16 === 0) {
        wander += (Math.random() - 0.5) * 0.006 - wander * 0.012;
        const tilt = wander + 0.011 * Math.sin(steps * 0.0023) + 0.007 * Math.sin(steps * 0.0061 + 1.3);
        for (let y = 1; y < NY - 1; y++) setEq(y * NX, 1, U0, tilt);
      }
      if (pushLeft > 0) { applyPush(); pushLeft--; }
      collide();
      stream();
      steps++; sinceDye++;
      if (sinceDye >= STEPS_PER_FRAME) moveDye();
    }
    // A coarse solver can blow up; if it ever does, start over rather than draw garbage.
    const probe = ux[BODY_X + 30 + BODY_Y * NX] + ux[NX - 20 + (BODY_Y + 9) * NX];
    if (!Number.isFinite(probe) || Math.abs(probe) > 2) reset();
  };

  /**
   * Snapshot of the developed flow (see scripts/vortex-warm.mjs). Velocity and density are
   * stored as 16-bit, dye as 8-bit; the distributions are rebuilt at equilibrium, which the
   * solver settles from within a few steps.
   */
  const SNAP_MAGIC = 0x56585731;                     // "VXW1"
  const HEAD = 20, SCALE = 1e5;
  const save = () => {
    const buf = new ArrayBuffer(HEAD + N * 2 * 3 + N * 3);
    const head = new DataView(buf);
    head.setUint32(0, SNAP_MAGIC, true); head.setUint32(4, NX, true); head.setUint32(8, NY, true);
    head.setUint32(12, steps, true); head.setFloat32(16, wander, true);
    const q = new Int16Array(buf, HEAD, N * 3), d = new Uint8Array(buf, HEAD + N * 6, N * 3);
    const clamp16 = (v: number) => Math.max(-32767, Math.min(32767, Math.round(v * SCALE)));
    for (let i = 0; i < N; i++) {
      const rho = n0[i] + nN[i] + nS[i] + nE[i] + nW[i] + nNW[i] + nNE[i] + nSW[i] + nSE[i];
      q[i] = clamp16(rho - 1); q[N + i] = clamp16(ux[i]); q[2 * N + i] = clamp16(uy[i]);
      for (let k = 0; k < 3; k++) d[k * N + i] = Math.max(0, Math.min(255, Math.round(dyes[k][i] * 255)));
    }
    return buf;
  };
  /** Restores a snapshot; false (and nothing changed) if it doesn't fit this solver. */
  const load = (buf: ArrayBuffer) => {
    if (buf.byteLength !== HEAD + N * 9) return false;
    const head = new DataView(buf);
    if (head.getUint32(0, true) !== SNAP_MAGIC || head.getUint32(4, true) !== NX || head.getUint32(8, true) !== NY) return false;
    const q = new Int16Array(buf, HEAD, N * 3), d = new Uint8Array(buf, HEAD + N * 6, N * 3);
    for (let i = 0; i < N; i++) {
      if (solid[i]) { setEq(i, 1, 0, 0); for (let k = 0; k < 3; k++) dyes[k][i] = 0; continue; }
      setEq(i, 1 + q[i] / SCALE, q[N + i] / SCALE, q[2 * N + i] / SCALE);
      for (let k = 0; k < 3; k++) dyes[k][i] = d[k * N + i] / 255;
    }
    steps = head.getUint32(12, true); wander = head.getFloat32(16, true); sinceDye = 0;
    return true;
  };

  /**
   * Nudges the flow around grid point (x, y): adds (dvx, dvy) cells/step of speed there,
   * spread over the next frame's steps. Capped at PUSH_MAX; points off the grid do nothing.
   * A new push replaces one still being applied.
   */
  const push = (x: number, y: number, dvx: number, dvy: number) => {
    if (!(x > 2 - PUSH_R && x < NX - 3 + PUSH_R && y > 2 - PUSH_R && y < NY - 3 + PUSH_R)) return;
    const m = Math.hypot(dvx, dvy);
    if (!(m > 1e-5)) return;
    const s = Math.min(1, PUSH_MAX / m) / STEPS_PER_FRAME;
    pushX = x; pushY = y; pushVx = dvx * s; pushVy = dvy * s; pushLeft = STEPS_PER_FRAME;
  };

  /** Turns the bleed at the body's flanks on or off; dye already shed keeps travelling. */
  const setBleed = (on: boolean) => { bleeding = on; };
  /** Throws away the shed dye (not the flow, nor the open current's lines). */
  const clearWake = () => { dyes[0].fill(0); dyes[1].fill(0); };

  reset();
  return {
    step, push, setBody, setBleed, clearWake, save, load, ux, uy, solid,
    get a() { return dyes[0]; }, get b() { return dyes[1]; }, get c() { return dyes[2]; },
    get steps() { return steps; },
  };
}

