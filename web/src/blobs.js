// Lava-lamp bubbles: blurred violet and green discs rising slowly, swaying, shimmering faintly, and
// moving away from the cursor as if through a thick liquid (offset eased over several seconds).
// Transform and opacity only; one gsap ticker; positions in typed arrays.
import gsap from 'gsap';

const COUNT = 15;
const COLORS = ['#7A35E8', '#5B1FC9', '#14F195', '#19D3C5', '#9945FF', '#0E8F74'];
const VISCOSITY = 3800; // ms time constant of the move away from the cursor
const REPEL = 0.7;      // share of the radius a bubble gives way

export function startBlobs(root) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.textContent = '';
  const els = [];
  const x = new Float32Array(COUNT), y = new Float32Array(COUNT), r = new Float32Array(COUNT), v = new Float32Array(COUNT);
  const ph = new Float32Array(COUNT), base = new Float32Array(COUNT), ox = new Float32Array(COUNT), oy = new Float32Array(COUNT);
  let W = innerWidth, H = innerHeight, mx = -1e5, my = -1e5, lastW = -1;

  for (let i = 0; i < COUNT; i++) {
    const el = document.createElement('i');
    el.style.background = COLORS[i % COLORS.length];
    root.appendChild(el); els.push(el);
  }
  function layout() {
    if (innerWidth === lastW) return; lastW = innerWidth;
    W = innerWidth; H = innerHeight;
    const vmax = Math.max(W, H) / 100;
    for (let i = 0; i < COUNT; i++) {
      const big = i < 4;
      r[i] = (big ? 14 + Math.random() * 10 : 4 + Math.random() * 7) * vmax / 2;
      x[i] = Math.random() * W; y[i] = Math.random() * (H + 2 * r[i]) - r[i];
      v[i] = (big ? 0.006 : 0.012 + Math.random() * 0.014) * (H / 900) * 1.2; // px per ms
      ph[i] = Math.random() * Math.PI * 2;
      base[i] = big ? 0.16 + Math.random() * 0.08 : 0.16 + Math.random() * 0.12;
      const el = els[i];
      el.style.width = el.style.height = `${r[i] * 2}px`;
      el.style.filter = `blur(${big ? 80 : 34}px)`; // set once, never per frame
    }
  }
  function place(i, t) {
    const sway = Math.sin(t * 0.00018 + ph[i]) * 40;
    els[i].style.transform = `translate3d(${(x[i] + sway + ox[i] - r[i]).toFixed(1)}px, ${(y[i] + oy[i] - r[i]).toFixed(1)}px, 0)`;
    els[i].style.opacity = (base[i] * (1 + 0.12 * Math.sin(t * 0.0006 + ph[i] * 3))).toFixed(3); // faint shimmer
  }

  layout(); addEventListener('resize', layout);
  if (reduce) { for (let i = 0; i < COUNT; i++) place(i, 0); return; }
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; } }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mx = my = -1e5; });

  gsap.ticker.add(() => {
    if (document.hidden) return;
    const t = performance.now();
    const dt = Math.min(gsap.ticker.deltaRatio() * 16.7, 64);
    const k = 1 - Math.exp(-dt / VISCOSITY);
    for (let i = 0; i < COUNT; i++) {
      y[i] -= v[i] * dt;                                    // rise
      if (y[i] < -r[i] * 1.2) { y[i] = H + r[i]; x[i] = Math.random() * W; }
      const dx = x[i] + ox[i] - mx, dy = y[i] + oy[i] - my, d = Math.hypot(dx, dy) || 1, reach = r[i] * 1.6 + 80;
      let tx = 0, ty = 0;
      if (d < reach) { const push = (1 - d / reach) * reach * REPEL; tx = ox[i] + (dx / d) * push; ty = oy[i] + (dy / d) * push; }
      ox[i] += (tx - ox[i]) * k; oy[i] += (ty - oy[i]) * k;
      place(i, t);
    }
  });
}
