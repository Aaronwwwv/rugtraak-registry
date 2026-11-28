// The RUGTRAAK logo as a thick coin turning on itself, fixed in the background. It spins faster while
// the page scrolls, rises a little slower than the scroll and fades out as the wallets section arrives.
// CSS 3D only: one transform on the coin and one on its wrapper per frame.
import gsap from 'gsap';
import { scroll, decay, fadeBefore } from './scrollfx.js';

const BASE = 0.022;      // deg per ms at rest (one turn in about 16 s)
const BOOST = 0.45;      // extra deg per ms per px/ms of scroll speed
const RISE = 0.32;       // share of the scroll distance the coin travels up
const LAYERS = 18;       // extrusion slices: only the hexagon bars, the R and the crosshair have matter
const DEPTH = 22;        // px
const WOBBLE = 7;        // deg, tilt of the spin axis: it traces a cone like a spinning top
const WOBBLE_MS = 6500;  // one turn of the cone

export function startCoin(wrap, fadeAt) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coin = document.createElement('div'); coin.className = 'coin';
  for (let i = 0; i < LAYERS; i++) {
    const e = document.createElement('img'); e.className = 'edge'; e.src = '/logo-cut.png'; e.alt = '';
    e.style.transform = `translateZ(${(-DEPTH / 2 + (DEPTH * i) / (LAYERS - 1)).toFixed(2)}px)`;
    coin.appendChild(e);
  }
  for (const side of ['front', 'back']) {
    const f = document.createElement('img'); f.className = `face ${side}`; f.src = '/logo-cut.png'; f.alt = '';
    // One solid logo: the back face is the same image at the back, not turned, so after a half turn the R reads mirrored.
    f.style.transform = `translateZ(${side === 'front' ? DEPTH / 2 + 0.5 : -(DEPTH / 2 + 0.5)}px)`;
    coin.appendChild(f);
  }
  wrap.appendChild(coin);
  let angle = 20, opacity = 1;
  const apply = () => {
    opacity = fadeBefore(fadeAt);
    wrap.style.opacity = (opacity * (innerWidth < 860 ? 0.4 : 0.8)).toFixed(3);
    wrap.style.visibility = opacity === 0 ? 'hidden' : 'visible';
    wrap.style.transform = `translate3d(0, ${(-scroll.y * RISE).toFixed(1)}px, 0)`;
  };
  apply();
  addEventListener('scroll', apply, { passive: true });
  addEventListener('resize', apply);
  if (reduce) { coin.style.transform = `rotateY(${angle}deg)`; return; }
  gsap.ticker.add(() => {
    if (document.hidden) return;
    const dt = Math.min(gsap.ticker.deltaRatio() * 16.7, 64);
    decay(dt);
    angle = (angle + (BASE + scroll.speed * BOOST) * dt) % 360;
    if (opacity > 0) {
      const w = (performance.now() / WOBBLE_MS) * Math.PI * 2;
      coin.style.transform = `rotateX(${(WOBBLE * Math.sin(w)).toFixed(2)}deg) rotateZ(${(WOBBLE * Math.cos(w)).toFixed(2)}deg) rotateY(${angle.toFixed(2)}deg)`;
    }
  });
}
