// Strips of alternating Solana and RUGTRAAK logos, one logo width apart, sliding left to right with the
// scroll. Built once; per scroll event only one transform per strip.
import gsap from 'gsap';
import { scroll } from './scrollfx.js';

const SIZE = 54;        // logo box, px
const SPEED = 0.45;     // px of slide per px of scroll
const GAP = SIZE * 1.5; // space between two logos
const DRIFT = 0.01296;    // px per ms when the page does not scroll

export function startMarquees(strips) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const period = (SIZE + GAP) * 2; // logo, gap, logo, gap
  const tracks = strips.map((strip, k) => {
    const track = document.createElement('div'); track.className = 'track';
    const n = Math.ceil((innerWidth * 2 + period * 2) / period) + 2;
    for (let i = 0; i < n; i++) {
      for (const src of ['/solana.svg', '/logo-cut.png']) {
        const img = document.createElement('img'); img.src = src; img.alt = ''; img.width = SIZE; img.height = SIZE;
        img.className = 'lg';
        track.appendChild(img);
      }
    }
    strip.appendChild(track);
    return { track, offset: k * (SIZE + GAP) };
  });
  let drift = 0;
  const apply = () => {
    for (const t of tracks) {
      const x = ((scroll.y * SPEED + drift + t.offset) % period) - period * 2;
      t.track.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
    }
  };
  apply();
  if (reduce) return;
  addEventListener('scroll', apply, { passive: true });
  gsap.ticker.add(() => { if (document.hidden) return; drift += DRIFT * Math.min(gsap.ticker.deltaRatio() * 16.7, 64); apply(); });
}
