import { useEffect, useRef } from 'react';

/** Render scale: the fluid is drawn small and scaled up, which keeps it cheap and gives the
    soft pixel look; the theme's scanlines sit on top. */
const SCALE = 0.35;
const FPS = 30;
/** 0..1: how strongly the fluid shows through. Kept low so text always wins. */
const INTENSITY = 0.34;

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

// Domain-warped noise, twisted around an off-centre eye: marbled bands that slowly swirl.
const FRAG = `
precision mediump float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uEye;
uniform vec3 uWarm;
uniform vec3 uCool;
uniform float uIntensity;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - uEye * uRes) / uRes.y;
  float r = length(uv);
  float ang = atan(uv.y, uv.x);
  // The twist is strongest at the eye and relaxes outward; the whole field turns slowly.
  ang += 4.2 * exp(-r * 1.2) + uTime * 0.03;
  vec2 p = vec2(cos(ang), sin(ang)) * r * 2.0;

  float t = uTime * 0.035;
  vec2 q = vec2(fbm(p + t), fbm(p + vec2(5.2, 1.3) - t));
  vec2 w = vec2(fbm(p + 3.0 * q + vec2(1.7, 9.2) + t * 1.3), fbm(p + 3.0 * q + vec2(8.3, 2.8) - t));
  float f = fbm(p + 3.5 * w);

  // Warm bands where the warped field is high, cool pools where the first warp is strong.
  float band = smoothstep(0.52, 0.78, f);
  float pool = smoothstep(0.35, 0.75, length(q)) * (1.0 - band);
  // Fine contour lines inside the warm bands: the marbled texture.
  float lines = 1.0 - smoothstep(0.0, 0.07, abs(fract(f * 7.0) - 0.5) - 0.36);

  vec3 col = uCool * pool * 0.55 + uWarm * band * (0.7 + 0.3 * lines);
  float a = clamp(pool * 0.55 + band * 0.85, 0.0, 1.0);

  // Fade out toward the edges of the screen so it reads as depth, not wallpaper.
  vec2 s = gl_FragCoord.xy / uRes;
  float edge = smoothstep(0.0, 0.25, s.x) * smoothstep(0.0, 0.25, 1.0 - s.x) * smoothstep(0.0, 0.2, s.y) * smoothstep(0.0, 0.2, 1.0 - s.y);
  a *= uIntensity * mix(0.55, 1.0, edge);

  gl_FragColor = vec4(col * a, a);   // premultiplied: the page colour shows through
}
`;

const css = (el: Element, name: string, fallback: string) =>
  getComputedStyle(el).getPropertyValue(name).trim() || fallback;
const rgb01 = (hex: string, fallback: [number, number, number]): [number, number, number] => {
  const m = hex.replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : fallback;
};

/**
 * Slow, dim liquid swirl behind the page (WebGL). Amber bands and cyan pools, twisted around
 * an off-centre eye. Does nothing without WebGL; holds one frame for reduced-motion users;
 * pauses when the tab is hidden.
 */
export function FluidBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const u = (n: string) => gl.getUniformLocation(prog, n);
    const uRes = u('uRes'), uTime = u('uTime'), uEye = u('uEye');
    gl.uniform3fv(u('uWarm'), rgb01(css(canvas, '--a-amber', '#ffb000'), [1, 0.69, 0]));
    gl.uniform3fv(u('uCool'), rgb01(css(canvas, '--a-cyan', '#5fd7e8'), [0.37, 0.84, 0.91]));
    gl.uniform1f(u('uIntensity'), INTENSITY);

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(r.width * SCALE));
      canvas.height = Math.max(1, Math.round(r.height * SCALE));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      // Eye right of centre on wide screens, centred on phones (y counts up from the bottom).
      const wide = r.width > r.height;
      gl.uniform2f(uEye, wide ? 0.62 : 0.5, wide ? 0.5 : 0.56);
    };
    const t0 = performance.now() - Math.random() * 60000;
    const draw = (now: number) => {
      gl.uniform1f(uTime, (now - t0) / 1000);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    resize();
    draw(performance.now());
    const ro = new ResizeObserver(() => { resize(); draw(performance.now()); });
    ro.observe(canvas);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduce) return () => ro.disconnect();

    let raf = 0, last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || now - last < 1000 / FPS) return;
      last = now;
      draw(now);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  return <canvas ref={ref} className="fluid-bg" aria-hidden />;
}
