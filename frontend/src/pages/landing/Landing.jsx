import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { useGSAP } from '@gsap/react';
import { Link } from 'react-router-dom';
import { useAuth, homeFor } from '../../lib/auth';
import { ThemeToggle, useTopColor } from '../../lib/theme';
import { attachToTicker, scrollToElement, scrollToY } from '../../lib/smoothScroll';
import Logo from '../../components/Logo';
import { cx } from '../../components/ui';
import Hero from './Hero';
import Walkthrough from './Walkthrough';
import { Closing, Faq, Footer, HowItWorks, Pricing, Tiers, WhyShops } from './sections';

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);

/* The motion after the film. Headings rise out of their lines and sink back if you scroll up past
   them; anything marked data-pop rises in as it reaches the screen and drops away again on the way
   back up. Pieces of the product move with the scroll. Under reduced motion nothing moves and
   everything is simply there. */
function useLandingMotion(scope) {
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      const q = gsap.utils.selector(scope);

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        q('[data-split]').forEach((el) => {
          SplitText.create(el, {
            type: 'lines',
            mask: 'lines',
            autoSplit: true,
            onSplit: (self) =>
              gsap.from(self.lines, {
                yPercent: 112,
                duration: 1,
                ease: 'expo.out',
                stagger: 0.08,
                scrollTrigger: {
                  trigger: el,
                  start: 'top 88%',
                  toggleActions: 'play none none reverse',
                },
              }),
          });
        });

        const pops = q('[data-pop]');
        gsap.set(pops, { y: 44, autoAlpha: 0 });
        ScrollTrigger.batch(pops, {
          start: 'top 93%',
          onEnter: (els) =>
            gsap.to(els, {
              y: 0,
              autoAlpha: 1,
              duration: 0.9,
              ease: 'expo.out',
              stagger: { each: 0.07, ease: 'power1.in' },
              overwrite: true,
            }),
          onLeaveBack: (els) =>
            gsap.to(els, {
              y: 44,
              autoAlpha: 0,
              duration: 0.45,
              ease: 'power2.in',
              stagger: 0.03,
              overwrite: true,
            }),
        });

        // Each reason's piece of the app rises into its frame, tilting level as it comes
        q('.why-frame').forEach((frame) => {
          gsap.fromTo(
            frame.querySelector('.why-art'),
            { yPercent: 62, rotation: -5 },
            {
              yPercent: 0,
              rotation: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: frame,
                start: 'top bottom',
                end: 'center 78%',
                scrub: 0.6,
              },
            },
          );
        });

        // The name in the footer comes up out of the ground
        const word = q('.footer-word')[0];
        if (word)
          gsap.fromTo(
            word,
            { yPercent: 38 },
            {
              yPercent: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: word.parentElement,
                start: 'top bottom',
                end: 'bottom bottom',
                scrub: 0.6,
              },
            },
          );
      });

      // Wide screens: the product pieces in "How it works" start gathered at the centre and spread
      // to their places; the pieces around the closing call drift in from the corners.
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const hiw = q('.hiw')[0];
        if (hiw) {
          const toCentre = (el, axis) => {
            const depth = Number(el.dataset.depth) || 1;
            const own = axis === 'x' ? el.offsetLeft + el.offsetWidth / 2 : el.offsetTop + el.offsetHeight / 2;
            const mid = axis === 'x' ? hiw.offsetWidth / 2 : hiw.offsetHeight / 2;
            return (mid - own) * 0.62 * depth;
          };
          gsap.fromTo(
            q('.hiw-piece'),
            {
              x: (i, el) => toCentre(el, 'x'),
              y: (i, el) => toCentre(el, 'y'),
              scale: 0.84,
              rotation: (i) => (i % 2 ? 7 : -7),
            },
            {
              x: 0,
              y: 0,
              scale: 1,
              rotation: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: hiw,
                start: 'top 92%',
                end: 'center 52%',
                scrub: 0.6,
                invalidateOnRefresh: true,
              },
            },
          );
        }
        const close = q('.close')[0];
        if (close) {
          gsap.fromTo(
            q('.close-piece'),
            {
              x: (i, el) => Number(el.dataset.from.split(',')[0]) * 180,
              y: (i, el) => Number(el.dataset.from.split(',')[1]) * 120,
              autoAlpha: 0,
              rotation: (i) => (i % 2 ? 10 : -10),
            },
            {
              x: 0,
              y: 0,
              autoAlpha: 1,
              rotation: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: close,
                start: 'top 85%',
                end: 'center 55%',
                scrub: 0.6,
              },
            },
          );
        }
      });

      // Web fonts change line lengths and heights, so measure again once they are in
      document.fonts?.ready.then(() => ScrollTrigger.refresh());
      return () => mm.revert();
    },
    { scope },
  );
}

export default function Landing() {
  useTopColor({ light: '#FFFFFF', dark: '#0E2723' });
  const root = useRef(null);
  useLandingMotion(root);
  // Smooth scrolling and the scrubbed scenes run on the same frame while this page is open
  useEffect(() => attachToTicker(gsap, ScrollTrigger), []);

  return (
    <div ref={root} className="bg-white dark:bg-[#07120F]">
      <a href="#main" className="sr-only z-[60] rounded-lg bg-surface px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <Hero />
        <Walkthrough />
        <HowItWorks />
        <WhyShops />
        <Tiers />
        <Pricing />
        <Faq />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}

/* ---------- Navigation: tucks away while you read down, comes back when you scroll up, and takes the
   colour of whatever is under it (the light hero and white sections, or the green ones) ---------- */
const LINKS = [
  {
    label: 'How it works',
    go: () => (ScrollTrigger.getById('film') ? scrollToY(ScrollTrigger.getById('film').labelToScroll('s0') + 2) : scrollToElement(document.getElementById('walkthrough'), 0)),
  },
  {
    label: 'Tiers',
    go: () => scrollToElement(document.getElementById('tiers'), 0),
  },
  {
    label: 'Pricing',
    go: () => scrollToElement(document.getElementById('pricing'), 0),
  },
  {
    label: 'Questions',
    go: () => scrollToElement(document.getElementById('faq'), 0),
  },
];

function Nav() {
  const { user } = useAuth();
  const [tone, setTone] = useState('light');
  const [tucked, setTucked] = useState(false);

  useEffect(() => {
    let frame = 0;
    let lastY = window.scrollY;
    const probe = () => {
      frame = 0;
      const y = window.scrollY;
      const d = y - lastY;
      lastY = y;
      if (Math.abs(d) > 3) setTucked(d > 0 && y > 140);
      if (y < 40) setTucked(false);
      // The hero sits on top of the pinned film until its hole has opened, so it speaks first
      const cover = document.querySelector('[data-nav][data-cover="1"]');
      if (cover) return setTone(cover.dataset.nav);
      const all = document.querySelectorAll('[data-nav]');
      for (let i = all.length - 1; i >= 0; i--) {
        const r = all[i].getBoundingClientRect();
        if (r.top <= 36 && r.bottom > 36) return setTone(all[i].dataset.nav);
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(probe);
    };
    probe();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  const dark = tone === 'dark';
  // Both groups sit on a solid backing, so a heading scrolling underneath never shows through the links
  const group = cx(
    'items-center gap-0.5 rounded-full p-1 transition-[background-color,box-shadow] duration-300',
    dark
      ? 'bg-[#0A2A25]/90 ring-1 ring-inset ring-white/10 backdrop-blur-md'
      : 'bg-white/90 shadow-[0_10px_30px_-14px_rgba(6,35,31,.28)] ring-1 ring-inset ring-black/[.05] backdrop-blur-md dark:bg-[#0E1E1B]/90 dark:shadow-none dark:ring-white/10',
  );
  const link = cx(
    'inline-flex h-9 items-center rounded-full px-4 text-[14px] font-medium transition-colors duration-200',
    dark ? 'text-white/70 hover:bg-white/10 hover:text-white' : 'text-ink/70 hover:bg-black/[.05] hover:text-ink dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white',
  );
  return (
    <header
      className={cx(
        'fixed inset-x-0 top-0 z-50 pt-[env(safe-area-inset-top)] transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] focus-within:translate-y-0 motion-reduce:transition-none',
        tucked && '-translate-y-[130%]',
      )}
    >
      <nav className="relative mx-auto flex h-[76px] max-w-[1480px] items-center gap-2 px-5 sm:px-10" aria-label="Main">
        <Link to="/" className="mr-auto rounded-lg" aria-label="Loyalty360 home">
          <Logo light={dark} />
        </Link>

        <div className={cx('absolute left-1/2 hidden -translate-x-1/2 lg:flex', group)}>
          {LINKS.map((l) => (
            <button key={l.label} type="button" onClick={l.go} className={link}>
              {l.label}
            </button>
          ))}
        </div>

        <div className={cx('flex', group)}>
          <ThemeToggle onDark={dark} className="size-9 !rounded-full" />
          {user ? (
            <Link
              to={homeFor(user.role)}
              className={cx(
                'inline-flex h-9 items-center rounded-full px-4 text-[14px] font-semibold transition-transform duration-150 active:scale-[.97]',
                dark ? 'bg-white text-forest-950' : 'bg-forest-950 text-white dark:bg-white dark:text-forest-950',
              )}
            >
              Open {user.role === 'customer' ? 'my wallet' : user.role === 'admin' ? 'the console' : 'my dashboard'}
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className={cx(
                  'inline-flex h-9 items-center rounded-full px-3.5 text-[14px] font-semibold transition-colors',
                  dark ? 'text-white hover:bg-white/10' : 'text-ink hover:bg-black/[.05] dark:text-white dark:hover:bg-white/10',
                )}
              >
                Sign in
              </Link>
              <Link
                to="/login?tab=business"
                className={cx(
                  'inline-flex h-9 items-center rounded-full px-4 text-[14px] font-semibold transition-[transform,background-color,color] duration-150 active:scale-[.97] max-sm:hidden',
                  dark ? 'bg-white text-forest-950' : 'bg-forest-950 text-white dark:bg-white dark:text-forest-950',
                )}
              >
                Start free
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
