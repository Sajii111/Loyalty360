import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

// Smooth scrolling for the whole app (Lenis). Mouse wheels and trackpads glide; touch screens keep the
// phone's own scrolling, and anyone who asks for reduced motion keeps the browser's native scroll.
let lenis = null;
let frame = 0;
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Lenis runs on its own animation frame loop, unless a page hands it to GSAP's ticker (below)
const loop = (time) => {
  lenis?.raf(time);
  frame = requestAnimationFrame(loop);
};

export function startSmoothScroll() {
  if (lenis || typeof window === 'undefined') return lenis;
  if (!window.matchMedia('(pointer: fine)').matches || reduced()) return null;

  lenis = new Lenis({
    autoRaf: false,
    // The page follows the wheel and settles smoothly: each frame it closes about 9% of the gap.
    // A follow (lerp) stays attached to the hand; a fixed duration felt floaty and late.
    lerp: 0.09,
    smoothWheel: true,
    wheelMultiplier: 1,
    syncTouch: false,
    allowNestedScroll: true, // a scrolling table, menu or dialog scrolls natively
    anchors: { offset: -72 }, // in-page links land below the fixed header
    stopInertiaOnNavigate: true,
    prevent: (node) => Boolean(node.closest?.('[role="dialog"], [data-sonner-toaster], [data-lenis-prevent]')),
  });
  frame = requestAnimationFrame(loop);

  // When a dialog locks the page, the page must not glide underneath it
  const locked = () => [document.documentElement, document.body].some((el) => getComputedStyle(el).overflowY === 'hidden');
  const sync = () => (locked() ? lenis.stop() : lenis.start());
  const watch = new MutationObserver(sync);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
  watch.observe(document.body, { attributes: true, attributeFilter: ['style'] });
  return lenis;
}

export const getLenis = () => lenis;

// Pages that scrub animations with GSAP call this while they are open. Lenis then moves on GSAP's
// own frame and tells ScrollTrigger the moment the scroll changes, so pinned scenes and the page
// move in the same frame instead of one frame apart (that lag is what reads as jitter).
export function attachToTicker(gsap, ScrollTrigger) {
  if (!lenis) return () => {};
  cancelAnimationFrame(frame);
  frame = 0;
  const tick = (time) => lenis?.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0); // a slow frame must not make the scroll jump to catch up
  const off = lenis.on('scroll', ScrollTrigger.update);
  return () => {
    gsap.ticker.remove(tick);
    gsap.ticker.lagSmoothing(500, 33);
    if (typeof off === 'function') off();
    if (lenis && !frame) frame = requestAnimationFrame(loop);
  };
}

// Scroll helpers that glide with Lenis and fall back to the browser
export function scrollToY(y) {
  if (lenis) lenis.scrollTo(y, { duration: 1.4, easing: (t) => 1 - Math.pow(1 - t, 4) });
  else window.scrollTo({ top: y, behavior: reduced() ? 'auto' : 'smooth' });
}
export function scrollToElement(el, offset = -24) {
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { offset, duration: 1.2, easing: (t) => 1 - Math.pow(1 - t, 4) });
  else el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
}
export function jumpToTop() {
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo(0, 0);
}
