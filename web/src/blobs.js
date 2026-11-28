// Background colour fields that drift very slowly and move away from the cursor as if through a thick
// liquid: the offset eases toward its target with a time constant of several seconds. Transform only.
import gsap from 'gsap';

const BLOBS = [
  // x, y (viewport fractions), size (vmax), colour, opacity, drift period (s)
  [0.78, 0.22, 46, '#5B1FC9', 0.55, 90],
  [0.66, 0.82, 40, '#0E8F74', 0.42, 110],
  [0.12, 0.70, 32, '#127A86', 0.30, 130],
  [0.42, 0.40, 26, '#7E2FE0', 0.22, 75],
];
const REPEL = 0.55;      // share of the blob radius it gives way
const VISCOSITY = 4200;  // ms, time constant of the move away (higher = slower)

export function startBlobs(root) {
  const els = [...root.children];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const n = els.length;
  const ox = new Float32Array(n), oy = new Float32Array(n), size = new Float32Array(n);
  let W = innerWidth, H = innerHeight, mx = -1e5, my = -1e5;

  function layout() {
    W = innerWidth; H = innerHeight;
    const vmax = Math.max(W, H) / 100;
    els.forEach((el, i) => {
      const [, , s, c, o] = BLOBS[i];
      size[i] = s * vmax;
      el.style.width = el.style.height = `${size[i]}px`;
      el.style.background = c; el.style.opacity = o;
    });
  }
  function place(i, t) {
    const [bx, by, , , , period] = BLOBS[i];
    const a = (t / period) * Math.PI * 2;
    const x = bx * W + Math.sin(a + i) * W * 0.06 + ox[i] - size[i] / 2;
    const y = by * H + Math.cos(a * 0.8 + i * 2) * H * 0.05 + oy[i] - size[i] / 2;
    els[i].style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  }

  layout(); addEventListener('resize', layout);
  if (reduce) { for (let i = 0; i < n; i++) place(i, 0); return; }
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; } }, { passive: true });
  document.addEventListener('pointerleave', () => { mx = my = -1e5; });

  gsap.ticker.add((time, dt) => {
    if (document.hidden) return;
    const k = 1 - Math.exp(-Math.min(dt, 64) / VISCOSITY);
    for (let i = 0; i < n; i++) {
      const [bx, by] = BLOBS[i];
      const cx = bx * W + ox[i], cy = by * H + oy[i];
      const dx = cx - mx, dy = cy - my, d = Math.hypot(dx, dy) || 1, r = size[i] * 0.6;
      let tx = 0, ty = 0;
      if (d < r) { const push = (1 - d / r) * r * REPEL; tx = ox[i] + (dx / d) * push; ty = oy[i] + (dy / d) * push; }
      // with no cursor nearby the blob slowly returns home
      ox[i] += (tx - ox[i]) * k; oy[i] += (ty - oy[i]) * k;
      place(i, time);
    }
  });
}
