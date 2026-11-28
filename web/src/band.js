// Black separator band with a thin, irregular zigzag drifting across the full width. The zigzag is
// rebuilt slowly from noise-like random walks; drawn only while the band is on screen.
import gsap from 'gsap';

const H_MAX = 90;        // px, under one inch
const POINTS = 46;

export function startBands(canvases) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  canvases.forEach((canvas, b) => {
    const ctx = canvas.getContext('2d');
    const amp = new Float32Array(POINTS), target = new Float32Array(POINTS), gap = new Float32Array(POINTS);
    let W = 0, H = 0, visible = false, shift = 0, grad = null, lastW = -1, retarget = 0;
    const seed = () => { for (let i = 0; i < POINTS; i++) target[i] = (Math.random() * 2 - 1) * (0.25 + Math.random() * 0.75); };
    seed(); amp.set(target);
    for (let i = 0; i < POINTS; i++) gap[i] = 0.5 + Math.random();
    function layout() {
      const r = canvas.getBoundingClientRect(); if (r.width === lastW) return; lastW = r.width;
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      W = r.width; H = Math.min(H_MAX, r.height); canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      grad = ctx.createLinearGradient(0, 0, W, 0);
      grad.addColorStop(0, 'rgba(153,69,255,0)'); grad.addColorStop(0.2, 'rgba(153,69,255,0.55)');
      grad.addColorStop(0.6, 'rgba(25,211,197,0.5)'); grad.addColorStop(0.85, 'rgba(20,241,149,0.45)'); grad.addColorStop(1, 'rgba(20,241,149,0)');
    }
    function draw(dt) {
      ctx.clearRect(0, 0, W, H);
      const total = gap.reduce((s, g) => s + g, 0), unit = (W * 1.1) / total, mid = H / 2, a = H * 0.42;
      shift = (shift + dt * 0.006) % (unit * 2);
      ctx.beginPath();
      let xx = -unit * 2 + shift;
      for (let i = 0; i < POINTS; i++) {
        amp[i] += (target[i] - amp[i]) * Math.min(1, dt / 2600);
        const yy = mid + amp[i] * a;
        if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        xx += gap[i] * unit;
      }
      ctx.strokeStyle = grad; ctx.lineWidth = 1; ctx.stroke();
    }
    layout(); addEventListener('resize', layout);
    if (reduce) { draw(0); return; }
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
    gsap.ticker.add(() => {
      if (!visible || document.hidden) return;
      const dt = Math.min(gsap.ticker.deltaRatio() * 16.7, 64);
      retarget += dt; if (retarget > 3200 + b * 400) { retarget = 0; seed(); }
      draw(dt);
    });
  });
}
