// Shared scroll state for background effects: position and a smoothed speed (px per ms) that decays
// back to zero when scrolling stops. Updated on scroll only.
export const scroll = { y: 0, speed: 0 };
let lastY = scrollY, lastT = performance.now();
addEventListener('scroll', () => {
  const now = performance.now(), dy = scrollY - lastY, dt = Math.max(8, now - lastT);
  scroll.speed = scroll.speed * 0.6 + (Math.abs(dy) / dt) * 0.4;
  scroll.y = scrollY; lastY = scrollY; lastT = now;
}, { passive: true });
/** Call once per frame with the frame time in ms: lets the speed fall back when no scroll event comes. */
export function decay(dt) { scroll.speed *= Math.exp(-dt / 350); }

/** Opacity 1 while `el` is low on screen, fading to 0 as its top rises to 15 % of the viewport. */
export function fadeBefore(el) {
  const H = innerHeight, top = el.getBoundingClientRect().top;
  return Math.max(0, Math.min(1, (top - H * 0.15) / (H * 0.55)));
}
