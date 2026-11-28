// Slowly turning pixel sphere: meridians and parallels as points, rotated, projected, snapped to a
// pixel grid. Back pixels dark violet, front violet, front centre Solana green. Blurred by CSS once.
import gsap from 'gsap';

const CELL = 6;            // grid in CSS px (canvas is drawn at this size, then scaled)
const STEP = Math.PI / 12; // 15 degrees between lines
const SPIN = 0.00006;      // rad per ms
const TILT = 0.38;

export function startSphere(canvas) {
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // sample points once
  const pts = [];
  for (let lat = -Math.PI / 2 + STEP; lat < Math.PI / 2 - 1e-6; lat += STEP)
    for (let lon = 0; lon < Math.PI * 2; lon += 0.035) pts.push(lat, lon);
  for (let lon = 0; lon < Math.PI * 2 - 1e-6; lon += STEP)
    for (let lat = -Math.PI / 2; lat <= Math.PI / 2; lat += 0.035) pts.push(lat, lon);
  const P = new Float32Array(pts);
  let G = 0, depth = new Float32Array(0), visible = true, last = 0;
  const COLORS = ['#2A0F5E', '#3C1785', '#5B23B8', '#7A35E8', '#9945FF', '#6FA8FF', '#19D3C5', '#14F195'];

  function layout() {
    const r = canvas.getBoundingClientRect();
    G = Math.max(40, Math.round(r.width / CELL));
    canvas.width = G; canvas.height = G;           // one canvas pixel per grid cell: sharp pixels
    canvas.style.imageRendering = 'pixelated';
    depth = new Float32Array(G * G);
  }

  function draw(a) {
    depth.fill(-2);
    const R = G * 0.46, c = G / 2, ct = Math.cos(TILT), st = Math.sin(TILT);
    for (let i = 0; i < P.length; i += 2) {
      const lat = P[i], lon = P[i + 1] + a;
      let x = Math.cos(lat) * Math.sin(lon), y = Math.sin(lat), z = Math.cos(lat) * Math.cos(lon);
      const y2 = y * ct - z * st, z2 = y * st + z * ct;
      const px = Math.round(c + x * R), py = Math.round(c - y2 * R);
      const k = py * G + px;
      if (z2 > depth[k]) depth[k] = z2;
    }
    ctx.clearRect(0, 0, G, G);
    for (let k = 0; k < depth.length; k++) {
      const z = depth[k];
      if (z < -1.5) continue;
      const x = k % G, y = (k / G) | 0;
      const centre = 1 - Math.hypot(x - c, y - c) / (G * 0.46);
      let idx = Math.round(((z + 1) / 2) * 5);                      // back to front
      if (z > 0.55 && centre > 0.55) idx = 6 + (centre > 0.8 ? 1 : 0); // light front centre
      ctx.fillStyle = COLORS[Math.max(0, Math.min(7, idx))];
      ctx.globalAlpha = z < 0 ? 0.45 : 0.95;
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  layout(); addEventListener('resize', layout);
  if (reduce) { draw(0.6); return; }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  gsap.ticker.add(() => {
    if (!visible || document.hidden) return;
    const now = performance.now();
    if (now - last < 40) return; // 25 redraws per second is enough for a slow spin
    last = now; draw(now * SPIN);
  });
}
