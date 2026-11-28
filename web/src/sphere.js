// Wireframe sphere fixed on screen: meridians and parallels as thin segments, back half dim, front half
// in Solana colours. Fades out as the wallets section comes up. Rect read on scroll only.
import gsap from 'gsap';

const STEP = Math.PI / 12;   // 15 degrees between lines
const SEG = 0.06;            // sampling step along a line (rad)
const SPIN = 0.00005;        // rad per ms
const TILT = 0.4;

export function startSphere(canvas, fadeAt) {
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lines = [];
  for (let lat = -Math.PI / 2 + STEP; lat < Math.PI / 2 - 1e-6; lat += STEP) {
    const l = []; for (let lon = 0; lon <= Math.PI * 2 + 1e-6; lon += SEG) l.push(lat, lon); lines.push(new Float32Array(l));
  }
  for (let lon = 0; lon < Math.PI * 2 - 1e-6; lon += STEP) {
    const l = []; for (let lat = -Math.PI / 2; lat <= Math.PI / 2 + 1e-6; lat += SEG) l.push(lat, lon); lines.push(new Float32Array(l));
  }
  const maxPts = Math.max(...lines.map((l) => l.length / 2));
  const px = new Float32Array(maxPts), py = new Float32Array(maxPts), pz = new Float32Array(maxPts);
  let S = 0, dpr = 1, last = 0, grad = null;

  function layout() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 1.5); S = rect.width;
    canvas.width = canvas.height = Math.round(S * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    grad = ctx.createLinearGradient(S * 0.15, S * 0.1, S * 0.85, S * 0.9);
    grad.addColorStop(0, 'rgba(178, 120, 255, 1)'); grad.addColorStop(0.55, 'rgba(60, 225, 210, 0.95)'); grad.addColorStop(1, 'rgba(20, 241, 149, 1)');
  }

  function draw(a) {
    const R = S * 0.44, c = S / 2, ct = Math.cos(TILT), st = Math.sin(TILT);
    ctx.clearRect(0, 0, S, S);
    ctx.lineWidth = 1; ctx.lineJoin = 'round';
    for (let pass = 0; pass < 2; pass++) {            // 0 = back, 1 = front
      ctx.strokeStyle = pass ? grad : 'rgba(122, 53, 232, 0.28)';
      ctx.beginPath();
      for (const L of lines) {
        const n = L.length / 2;
        for (let i = 0; i < n; i++) {
          const lat = L[i * 2], lon = L[i * 2 + 1] + a;
          const x = Math.cos(lat) * Math.sin(lon), y = Math.sin(lat), z = Math.cos(lat) * Math.cos(lon);
          px[i] = c + x * R; py[i] = c - (y * ct - z * st) * R; pz[i] = y * st + z * ct;
        }
        for (let i = 1; i < n; i++) {
          const front = pz[i - 1] + pz[i] > 0;
          if (front !== (pass === 1)) continue;
          ctx.moveTo(px[i - 1], py[i - 1]); ctx.lineTo(px[i], py[i]);
        }
      }
      ctx.stroke();
    }
  }

  function fade() {
    const H = innerHeight, top = fadeAt.getBoundingClientRect().top;
    const o = Math.max(0, Math.min(1, (top - H * 0.15) / (H * 0.55)));
    canvas.style.opacity = ((innerWidth < 860 ? 0.35 : 0.7) * o).toFixed(3);
    canvas.style.visibility = o === 0 ? 'hidden' : 'visible';
  }

  layout(); fade();
  addEventListener('resize', () => { layout(); fade(); });
  addEventListener('scroll', fade, { passive: true });
  if (reduce) { draw(0.6); return; }
  gsap.ticker.add(() => {
    if (document.hidden || canvas.style.visibility === 'hidden') return;
    const now = performance.now();
    if (now - last < 33) return;
    last = now; draw(now * SPIN);
  });
}
