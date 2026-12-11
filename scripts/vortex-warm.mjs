// Pre-develops the background's flow so the swirls are ready the moment the music wants them,
// instead of after a warm-up whose length depends on the visitor's CPU.
//   node --experimental-strip-types scripts/vortex-warm.mjs
// Writes public/vortex-warm.bin. Re-run after changing the solver in src/shared/vortexFlow.ts.
import { writeFileSync } from 'node:fs';
import { createFlow } from '../src/shared/vortexFlow.ts';

const STEPS = 2400;            // long enough for the shed dye to reach the far end of the strip
const W = 1440, H = 900;       // desktop layout; the logo is about 47 x 24 px there
const diag = Math.hypot(W, H);
const flow = createFlow();
flow.setBody(23.4, 12, -W / diag, H / diag);
for (let done = 0; done < STEPS; done += 100) flow.step(100);
const buf = flow.save();
writeFileSync(new URL('../public/vortex-warm.bin', import.meta.url), Buffer.from(buf));
console.log(`vortex-warm.bin: ${flow.steps} steps, ${buf.byteLength} bytes`);
