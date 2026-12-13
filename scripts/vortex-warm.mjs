// Pre-develops the background's flow so the eddies are already turning the moment the music starts to dye them,
// instead of after a warm-up whose length depends on the visitor's CPU.
//   node --experimental-strip-types scripts/vortex-warm.mjs
// Writes public/vortex-warm.bin. Re-run after changing the solver in src/shared/vortexFlow.ts.
import { writeFileSync } from 'node:fs';
import { createFlow } from '../src/shared/vortexFlow.ts';

const STEPS = 4800;            // long enough for the eddies to reach the far end of the strip and for the current's lines to settle round them (the dye itself is shed by the music, on the site)
const W = 1440, H = 900;       // desktop layout; the sphere is 56 px across there
const diag = Math.hypot(W, H);
const flow = createFlow();
flow.setBody(28, 28, -W / diag, H / diag, true);
for (let done = 0; done < STEPS; done += 100) flow.step(100);
const buf = flow.save();
writeFileSync(new URL('../public/vortex-warm.bin', import.meta.url), Buffer.from(buf));
console.log(`vortex-warm.bin: ${flow.steps} steps, ${buf.byteLength} bytes`);
