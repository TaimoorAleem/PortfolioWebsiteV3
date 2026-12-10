/**
 * The fluid solver behind VortexBackdrop. No DOM in here.
 */

// ---- simulation -----------------------------------------------------------------------
export const NX = 280;             // lattice cells downstream
export const NY = 80;              // lattice cells across
export const N = NX * NY;
export const BODY_X = 24;          // body centre, in cells
export const BODY_Y = NY / 2;
export const BODY_D = 10;          // body's cross-stream extent, in cells
export const U0 = 0.1;             // free-stream speed, cells per step (lattice units)
export const VISCOSITY = 0.004;    // Re = U0 * BODY_D / VISCOSITY = 250
export const OMEGA = 1 / (3 * VISCOSITY + 0.5);
export const STEPS_PER_FRAME = 5;  // lattice steps per drawn frame
export const WARM_STEPS = 4800;    // steps before the street counts as developed
export const DYE_FADE = 0.9998;    // per step: flank dye slowly spends itself downstream
export const RAKE = 10;            // cells between the upstream dye lines

/** 1 on an upstream dye line, 0 between them. Lines are two cells wide. */
export const rake = (y: number) => {
  const f = y - BODY_Y + RAKE / 2;
  const m = f - Math.floor(f / RAKE) * RAKE;       // 0..RAKE, the body's axis sits at RAKE/2
  return m < 2 ? 1 : 0;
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
  const hat = new Float32Array(N), out = new Float32Array(N);
  let solidCells: number[] = [];
  let bleedA: number[] = [], bleedB: number[] = [];
  let steps = 0, sinceDye = 0, wander = 0;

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
      dyes[0][i] = 0; dyes[1][i] = 0; dyes[2][i] = rake(y);
    }
    steps = 0; sinceDye = 0;
  };

  /**
   * Shapes the body: a box of half-size (hw, hh) in screen proportions, seen in the flow's
   * frame where (dx, dy) is the downstream direction on screen. Scaled so that it always
   * blocks BODY_D cells of the stream.
   */
  const setBody = (hw: number, hh: number, dx: number, dy: number) => {
    const px = -dy, py = dx;
    const k = BODY_D / 2 / (Math.abs(hw * px) + Math.abs(hh * py));
    const bw = hw * k, bh = hh * k;
    const was = solid.slice();
    solid.fill(0);
    solidCells = []; bleedA = []; bleedB = [];
    const R = Math.ceil(Math.hypot(bw, bh)) + 2;
    for (let oy = -R; oy <= R; oy++) for (let ox = -R; ox <= R; ox++) {
      const X = ox * dx + oy * px, Y = ox * dy + oy * py;
      if (Math.abs(X) <= bw && Math.abs(Y) <= bh) {
        const i = BODY_X + ox + (BODY_Y + oy) * NX;
        solid[i] = 1; solidCells.push(i);
      }
    }
    for (let oy = -R; oy <= R; oy++) for (let ox = -R; ox <= R; ox++) {
      const i = BODY_X + ox + (BODY_Y + oy) * NX;
      if (solid[i]) continue;
      // Fluid cells touching the body are where the dye bleeds from.
      let near = false;
      for (let qy = -2; qy <= 2 && !near; qy++) for (let qx = -2; qx <= 2; qx++) if (solid[i + qx + qy * NX]) { near = true; break; }
      if (near) (oy < 0 ? bleedA : bleedB).push(i);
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

  /** Carries one dye field along the flow for dt steps (MacCormack, clamped: keeps bands thin). */
  const sampleInto = (src: Float32Array, dst: Float32Array, dt: number) => {
    for (let y = 1; y < NY - 1; y++) {
      for (let x = 1; x < NX - 1; x++) {
        const i = x + y * NX;
        if (solid[i]) { dst[i] = 0; continue; }
        let fx = x - ux[i] * dt, fy = y - uy[i] * dt;
        fx = fx < 0 ? 0 : fx > NX - 1.001 ? NX - 1.001 : fx;
        fy = fy < 0 ? 0 : fy > NY - 1.001 ? NY - 1.001 : fy;
        const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, j = x0 + y0 * NX;
        dst[i] = (src[j] * (1 - tx) + src[j + 1] * tx) * (1 - ty) + (src[j + NX] * (1 - tx) + src[j + NX + 1] * tx) * ty;
      }
    }
  };
  const advect = (f: Float32Array, dt: number, fade: number) => {
    hat.set(f); out.set(f);
    sampleInto(f, hat, dt);          // forward
    sampleInto(hat, out, -dt);       // and back again: the difference is the error
    for (let y = 1; y < NY - 1; y++) {
      for (let x = 1; x < NX - 1; x++) {
        const i = x + y * NX;
        if (solid[i]) { out[i] = 0; continue; }
        let v = hat[i] + 0.5 * (f[i] - out[i]);
        // Clamp to the values the forward step drew from, so no new extremes appear.
        let fx = x - ux[i] * dt, fy = y - uy[i] * dt;
        fx = fx < 0 ? 0 : fx > NX - 1.001 ? NX - 1.001 : fx;
        fy = fy < 0 ? 0 : fy > NY - 1.001 ? NY - 1.001 : fy;
        const j = (fx | 0) + (fy | 0) * NX;
        const a = f[j], b = f[j + 1], c = f[j + NX], d = f[j + NX + 1];
        const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
        v = v < lo ? lo : v > hi ? hi : v;
        out[i] = v * fade;
      }
    }
    for (let y = 1; y < NY - 1; y++) {
      const r = y * NX;
      f.set(out.subarray(r + 1, r + NX - 1), r + 1);
    }
  };

  const moveDye = () => {
    const dt = sinceDye;
    sinceDye = 0;
    const fade = Math.pow(DYE_FADE, dt);
    advect(dyes[0], dt, fade);
    advect(dyes[1], dt, fade);
    advect(dyes[2], dt, 1);
    // Uneven bleeding, like real dye: it is what gives the bands their texture.
    for (const i of bleedA) dyes[0][i] = 0.55 + 0.45 * Math.random();
    for (const i of bleedB) dyes[1][i] = 0.55 + 0.45 * Math.random();
    // Keep the rake fed at the inlet.
    for (let y = 1; y < NY - 1; y++) { const v = rake(y); dyes[2][1 + y * NX] = v; dyes[2][2 + y * NX] = v; }
  };

  /** Advances the flow. The inflow direction wanders a little so shedding stays irregular. */
  const step = (count: number) => {
    for (let k = 0; k < count; k++) {
      if (steps % 16 === 0) {
        wander += (Math.random() - 0.5) * 0.003 - wander * 0.02;
        const tilt = wander + 0.006 * Math.sin(steps * 0.0031) + 0.004 * Math.sin(steps * 0.0113 + 1.3);
        for (let y = 1; y < NY - 1; y++) setEq(y * NX, 1, U0, tilt);
      }
      collide();
      stream();
      steps++; sinceDye++;
      if (sinceDye >= STEPS_PER_FRAME) moveDye();
    }
    // A coarse solver can blow up; if it ever does, start over rather than draw garbage.
    const probe = ux[BODY_X + 30 + BODY_Y * NX] + ux[NX - 20 + (BODY_Y + 9) * NX];
    if (!Number.isFinite(probe) || Math.abs(probe) > 2) reset();
  };

  reset();
  return {
    step, setBody, ux, uy, solid,
    a: dyes[0], b: dyes[1], c: dyes[2],
    get steps() { return steps; },
  };
}

