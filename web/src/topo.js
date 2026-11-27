// Topographic lines behind the page: a noise height field with a hill under the lagging cursor,
// drawn with hand-written marching squares. One gsap ticker, preallocated buffers, ~20 redraws/s.
import gsap from 'gsap';
import { createNoise3D } from 'simplex-noise';

const LEVELS = 12;
const ALPHA_MAX = 0.32;
const REDRAW_MS = 50;

export function startTopo(canvas) {
  const ctx = canvas.getContext('2d');
  const noise = createNoise3D(() => 0.42); // fixed seed-ish: same look on every load
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, cols = 0, rows = 0, cell = 22, field = null, colors = [];
  const cur = { x: -9999, y: -9999, tx: -9999, ty: -9999 };
  let last = 0, t = 0, lastW = 0;

  function resize() {
    const w = innerWidth;
    if (w === lastW && field) return; // ignore height-only resizes (mobile URL bar)
    lastW = w;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = W < 720 ? 30 : 22;
    cols = Math.ceil(W / cell) + 1; rows = Math.ceil(H / cell) + 1;
    field = new Float32Array(cols * rows);
    colors = Array.from({ length: LEVELS }, (_, i) => {
      const k = i / (LEVELS - 1);
      const a = (0.08 + k * (ALPHA_MAX - 0.08)) * (i % 4 === 0 ? 1.4 : 1);
      const r = Math.round(0x99 + (0x00 - 0x99) * k), g = Math.round(0x45 + (0xd1 - 0x45) * k), b = 255;
      return `rgba(${r},${g},${b},${Math.min(a, ALPHA_MAX).toFixed(3)})`;
    });
  }

  function seg(x1, y1, x2, y2) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }

  function compute() {
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = i * cell, y = j * cell;
      let v = noise(i * 0.06, j * 0.06, t) * 0.5 + 0.5;
      const dx = x - cur.x, dy = y - cur.y;
      v += 0.35 * Math.exp(-(dx * dx + dy * dy) / 26000);
      field[j * cols + i] = v;
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    for (let l = 0; l < LEVELS; l++) {
      const iso = 0.1 + (l / LEVELS) * 0.95;
      ctx.strokeStyle = colors[l];
      ctx.lineWidth = l % 4 === 0 ? 1.2 : 0.8;
      ctx.beginPath();
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
        const a = field[j * cols + i], b = field[j * cols + i + 1], c = field[(j + 1) * cols + i + 1], d = field[(j + 1) * cols + i];
        const idx = (a > iso ? 8 : 0) | (b > iso ? 4 : 0) | (c > iso ? 2 : 0) | (d > iso ? 1 : 0);
        if (idx === 0 || idx === 15) continue;
        const x = i * cell, y = j * cell;
        const top = x + cell * (iso - a) / (b - a), right = y + cell * (iso - b) / (c - b);
        const bottom = x + cell * (iso - d) / (c - d), left = y + cell * (iso - a) / (d - a);
        switch (idx) {
          case 1: case 14: seg(x, left, bottom, y + cell); break;
          case 2: case 13: seg(bottom, y + cell, x + cell, right); break;
          case 3: case 12: seg(x, left, x + cell, right); break;
          case 4: case 11: seg(top, y, x + cell, right); break;
          case 5: seg(x, left, top, y); seg(bottom, y + cell, x + cell, right); break;
          case 6: case 9: seg(top, y, bottom, y + cell); break;
          case 7: case 8: seg(x, left, top, y); break;
          case 10: seg(top, y, x + cell, right); seg(x, left, bottom, y + cell); break;
        }
      }
      ctx.stroke();
    }
  }

  resize();
  addEventListener('resize', resize);
  if (reduce) { compute(); draw(); return; }
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { cur.tx = e.clientX; cur.ty = e.clientY; } }, { passive: true });
  gsap.ticker.add((time, dt) => {
    if (document.hidden) return;
    cur.x += (cur.tx - cur.x) * Math.min(1, dt * 0.004);
    cur.y += (cur.ty - cur.y) * Math.min(1, dt * 0.004);
    if (cur.x < -5000) { cur.x = cur.tx; cur.y = cur.ty; }
    if (time * 1000 - last < REDRAW_MS) return;
    last = time * 1000; t += 0.004;
    compute(); draw();
  });
}
