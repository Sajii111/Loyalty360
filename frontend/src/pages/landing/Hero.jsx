import { useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ArrowRight, MessageCircle, Play, Ticket } from 'lucide-react';
import { scrollToElement, scrollToY } from '../../lib/smoothScroll';
import { CardFace, GlossCoin, GlossCursor, GlossTile, GlossToggle } from './objects';

gsap.registerPlugin(ScrollTrigger, useGSAP);

// The four tiers as a hand of cards in front of the green card, Bronze at the back. left is in % of the
// green card's width; each card is 62% of it wide and leans from the middle of its bottom edge.
const CARD_W = 62;
const FAN = [
  { tier: 'bronze', business: 'Lotus Bakery', member: 'Tharushi Silva', points: 180, left: -10, rot: -20 },
  { tier: 'silver', business: 'Spice Kitchen', member: 'Dinesh Jayawardena', points: 640, left: 8, rot: -7 },
  { tier: 'gold', business: 'ABC Supermarket', member: 'Malith Rajapaksha', points: 1240, left: 27, rot: 4 },
  { tier: 'platinum', business: 'Hill Café', member: 'Ishara Bandara', points: 3120, left: 44, rot: 14 },
];

// The green card is 2.3 by 0.86 (in em of the headline) with corners of 0.17, and the same shape on phones.
const ROUND = 'rounded-[7.39%/19.77%]';
const RX = 0.17 / 2.3; // corner radius as a share of its width
const RY = 0.17 / 0.86; // ... and of its height

// Each card has its own box, 2.2 green cards wide and 4.2 tall with the green card at its bottom centre.
// Once a card goes in, it shows only above the green card's top edge or inside the green card itself,
// corners and all, so it is seen sliding down inside it and is gone past its bottom edge. No fading.
const INSIDE = (() => {
  const n3 = (v) => Math.round(v * 1000) / 1000;
  const L = 60 / 2.2;
  const R = 160 / 2.2;
  const T = 320 / 4.2;
  const B = 100;
  const rx = (RX * 100) / 2.2;
  const ry = (RY * 100) / 4.2;
  const arc = (cx, cy, from) =>
    Array.from({ length: 7 }, (_, k) => {
      const a = ((from + k * 15) * Math.PI) / 180;
      return `${n3(cx + rx * Math.cos(a))}% ${n3(cy + ry * Math.sin(a))}%`;
    });
  return `polygon(0 0, 100% 0, 100% ${n3(T)}%, ${[...arc(R - rx, T + ry, -90), ...arc(R - rx, B - ry, 0), ...arc(L + rx, B - ry, 90), ...arc(L + rx, T + ry, 180)].join(', ')}, 0 ${n3(T)}%)`;
})();

// The green card with the loyalty cards in front of it. When the page scrolls, the cards go into it one
// by one (see the hero's timeline).
// Sized by the caller: in em inside the headline, in vw under it on phones.
function Slot({ className }) {
  return (
    <span className={`slot-anchor relative block shrink-0 ${className}`} aria-hidden="true">
      {/* The green card, behind the loyalty cards, with a thin light outline like the cut edge of a hole */}
      <span
        className={`absolute inset-0 ${ROUND} bg-[radial-gradient(120%_120%_at_30%_0%,#164A43_0%,#06231F_60%,#041714_100%)] shadow-[0_0_0_3px_rgba(255,255,255,.96),0_0_0_4px_rgba(6,35,31,.13),0_2px_10px_3px_rgba(6,35,31,.08),0_30px_60px_-28px_rgba(6,35,31,.7)] dark:bg-[radial-gradient(120%_120%_at_30%_0%,#2A6B61_0%,#0F4740_60%,#0A332E_100%)] dark:shadow-[0_0_0_2.5px_rgba(255,255,255,.16),0_0_0_3.5px_rgba(0,0,0,.6),0_30px_60px_-24px_rgba(0,0,0,.9)]`}
      />
      <span
        className={`pointer-events-none absolute inset-0 ${ROUND} shadow-[inset_0_2px_0_rgba(255,255,255,.18),inset_0_-10px_24px_rgba(0,0,0,.45)] ring-1 ring-inset ring-white/10 dark:shadow-[inset_0_2px_0_rgba(255,255,255,.22),inset_0_-10px_24px_rgba(0,0,0,.5)] dark:ring-white/20`}
      >
        <span className="absolute inset-x-[6%] top-0 h-[2px] rounded-full bg-[linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent)]" />
      </span>
      {/* The loyalty cards, in front of it, each in its own box so each can go in on its own */}
      {FAN.map((c, i) => (
        <span key={i} className="slot-cards absolute inset-x-[-60%] bottom-0 top-[-320%] font-sans font-normal not-italic leading-normal tracking-normal [font-stretch:100%]" style={{ zIndex: 2 + i }}>
          <span className="absolute bottom-[calc(62%/4.2)]" style={{ left: `${(60 + c.left) / 2.2}%`, width: `${CARD_W / 2.2}%` }}>
            <span className="card-dive block origin-bottom will-change-transform" data-x={((50 - CARD_W / 2 - c.left) / CARD_W) * 100} data-r={-c.rot}>
              <span className="card-in block">
                <span className="card-tilt block origin-bottom [container-type:inline-size]" style={{ transform: `rotate(${c.rot}deg)` }}>
                  <CardFace tier={c.tier} business={c.business} member={c.member} points={c.points} className="text-[6.4cqw]" />
                </span>
              </span>
            </span>
          </span>
        </span>
      ))}
    </span>
  );
}

// The props around the headline, and where each one drifts when the page moves on (px)
const PROPS = [
  { pos: 'right-[9%] top-[55%]', tilt: -9, dx: 210, dy: 170, el: <GlossTile kind="forest" icon={Ticket} /> },
  {
    pos: 'right-[2%] top-[70%]',
    tilt: 8,
    dx: 260,
    dy: 90,
    el: (
      <GlossTile kind="glass" className="size-[104px]">
        <span className="code relative text-[15px] font-bold tracking-[0.12em] text-forest-900">K7Q</span>
      </GlossTile>
    ),
  },
  { pos: 'right-[15%] top-[74%]', tilt: 0, dx: 120, dy: 250, el: <GlossCoin className="size-[92px]" /> },
  { pos: 'left-[5%] top-[71%]', tilt: 10, dx: -210, dy: 210, el: <GlossTile kind="whatsapp" icon={MessageCircle} className="size-[96px] rounded-[26px]" /> },
];

// The hero minus a rounded hole, in the hero's own pixels; rx and ry round its corners. Even-odd
// filling turns the inner shape into a hole.
function holePath(W, H, x, y, w, h, rx, ry) {
  const f = (n) => Math.round(n * 10) / 10;
  const X = Math.max(0, Math.min(rx, w / 2));
  const Y = Math.max(0, Math.min(ry, h / 2));
  const a = `A${f(X)} ${f(Y)} 0 0 1`;
  return (
    `path(evenodd, "M0 0H${f(W)}V${f(H)}H0Z ` +
    `M${f(x + X)} ${f(y)}H${f(x + w - X)}${a} ${f(x + w)} ${f(y + Y)}` +
    `V${f(y + h - Y)}${a} ${f(x + w - X)} ${f(y + h)}` +
    `H${f(x + X)}${a} ${f(x)} ${f(y + h - Y)}` +
    `V${f(y + Y)}${a} ${f(x + X)} ${f(y)}Z")`
  );
}

// "Watch one purchase": the start of the film on wide screens, the still version elsewhere
function watchFilm() {
  const st = ScrollTrigger.getById('film');
  if (st) scrollToY(st.labelToScroll('s0') + 2);
  else scrollToElement(document.getElementById('walkthrough'), 0);
}

export default function Hero() {
  const root = useRef(null);

  useGSAP(
    () => {
      const q = gsap.utils.selector(root);
      const mm = gsap.matchMedia();

      // On load: the headline rises, the cards rise in front of the green card and fan open, the props pop in
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // Only the slot on screen: the headline's on wide screens, the one under it on phones
        const slot = q('.slot-anchor').find((el) => el.offsetParent !== null) || q('.slot-anchor')[0];
        const tl = gsap.timeline({ defaults: { ease: 'expo.out' }, delay: 0.1 });
        tl.from(q('.line-in'), { yPercent: 110, duration: 1.2, stagger: 0.1 }, 0)
          .from(slot.querySelectorAll('.card-in'), { yPercent: 34, autoAlpha: 0, duration: 1.1, stagger: 0.07 }, 0.3)
          .from(slot.querySelectorAll('.card-tilt'), { rotation: 0, duration: 1.6, stagger: 0.07, ease: 'expo.inOut' }, 0.3)
          .from(q('.obj-in'), { scale: 0.4, autoAlpha: 0, rotation: (i) => (i % 2 ? 24 : -24), duration: 1.1, ease: 'back.out(1.6)', stagger: 0.07 }, 0.6)
          .from(q('.hero-sub > *'), { y: 22, autoAlpha: 0, duration: 0.9, stagger: 0.08, ease: 'power3.out' }, 0.75);
      });

      // Wide screens: the hero holds while the cards go into the green card, then the green card opens
      // into a hole and the film underneath fills the screen. Scrolling up plays it backwards.
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const hero = root.current;
        const skin = q('.hero-skin')[0];
        const anchor = q('.slot-anchor')[0]; // the one in the headline
        const boxes = gsap.utils.toArray(anchor.querySelectorAll('.slot-cards'));
        let box = { W: 0, H: 0, x: 0, y: 0, w: 0, h: 0 };
        const measure = () => {
          const h = hero.getBoundingClientRect();
          const a = anchor.getBoundingClientRect();
          box = { W: h.width, H: h.height, x: a.left - h.left, y: a.top - h.top, w: a.width, h: a.height };
        };
        const open = { p: 0 };
        const draw = () => {
          const { p } = open;
          if (p < 0.0005) {
            skin.style.clipPath = '';
            return;
          }
          const { W, H, x, y, w, h } = box;
          const pad = 6;
          // It starts as the green card itself, corners and all, and grows to the whole screen
          skin.style.clipPath = holePath(W, H, x + (-pad - x) * p, y + (-pad - y) * p, w + (W + 2 * pad - w) * p, h + (H + 2 * pad - h) * p, w * RX * (1 - p), h * RY * (1 - p));
        };
        measure();
        hero.dataset.cover = '1';

        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          onUpdate: () => {
            // Tell the header what is under it: the light hero, or the film once the hole has passed it
            hero.dataset.cover = tl.progress() < 0.99 ? '1' : '0';
            hero.dataset.nav = open.p > 0.9 ? 'dark' : 'light';
          },
          scrollTrigger: {
            id: 'hero',
            trigger: hero,
            start: 'top top',
            end: () => `+=${window.innerHeight * 1.5}`,
            pin: true,
            pinSpacing: false, // the film is already pinned underneath; the hero only has to hold
            scrub: 0.5,
            invalidateOnRefresh: true,
            onRefresh: () => {
              measure();
              draw();
            },
          },
        });
        // The cards go into the green card one after another, the front card first; each starts soon after
        // the one ahead, and the last is in before the headline and the props have gone, so the green card
        // is never left alone with a card on an empty screen. Each straightens over the middle of the green card, then slides
        // down inside it, keeping its place in front, and is gone past its bottom edge. No fading.
        tl.to(q('.hero-sub'), { y: 36, autoAlpha: 0, duration: 0.12, ease: 'power2.in' }, 0);
        boxes
          .slice()
          .reverse()
          .forEach((box, k) => {
            const card = box.querySelector('.card-dive');
            const at = 0.02 + k * 0.07;
            const gate = { v: 0 };
            tl.to(card, { xPercent: Number(card.dataset.x), rotation: Number(card.dataset.r), duration: 0.05, ease: 'power2.inOut' }, at)
              .to(gate, { v: 1, duration: 0.002, onUpdate: () => (box.style.clipPath = gate.v > 0.5 ? INSIDE : '') }, at + 0.05)
              .to(card, { yPercent: 162, duration: 0.15, ease: 'power1.in' }, at + 0.052);
          });
        tl.to(
          q('.obj-drift'),
          { x: (i, el) => Number(el.dataset.dx), y: (i, el) => Number(el.dataset.dy), rotation: (i) => (i % 2 ? -28 : 28), autoAlpha: 0, duration: 0.3, ease: 'power2.in', stagger: 0.015 },
          0.12,
        )
          .to(q('.line-part'), { xPercent: (i) => [-8, 10, 7][i], opacity: 0, duration: 0.2, ease: 'power2.in', stagger: 0.02 }, 0.24)
          .to(open, { p: 1, duration: 0.52, ease: 'power3.inOut', onUpdate: draw }, 0.48);

        return () => {
          skin.style.clipPath = '';
          boxes.forEach((box) => (box.style.clipPath = ''));
          delete hero.dataset.cover;
          hero.dataset.nav = 'light';
        };
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} data-nav="light" className="hero relative z-20 lg:motion-safe:h-svh" aria-labelledby="hero-title">
      <div className="hero-skin relative isolate flex min-h-svh flex-col overflow-hidden bg-[radial-gradient(90%_70%_at_50%_10%,#FFFFFF_0%,#F3F6F5_60%,#E7EEEC_100%)] dark:bg-[radial-gradient(90%_70%_at_50%_10%,#0E2723_0%,#07120F_60%,#050C0A_100%)] lg:motion-safe:h-full lg:motion-safe:min-h-0">
        <div className="relative mx-auto flex w-full max-w-[1480px] flex-1 flex-col justify-center px-5 pb-14 pt-28 sm:px-10 lg:pb-14 lg:pt-20">
          <h1
            id="hero-title"
            className="hero-title relative font-hero max-lg:text-center text-[clamp(56px,min(17vw,10.6svh),176px)] lg:text-[clamp(60px,min(10.6vw,17svh),164px)] leading-[0.86] text-ink dark:text-white"
          >
            {/* Line 1 starts exactly where "that bring" does (past the slot), with the WhatsApp switch after it */}
            <span className="block whitespace-nowrap lg:pl-[calc(6%+2.85em)]">
              <span className="line-part -mb-[0.1em] inline-block overflow-hidden pb-[0.14em] align-top">
                <span className="line-in inline-block">Rewards</span>
              </span>
              <span className="obj-drift relative ml-[0.1em] mt-[0.2em] hidden align-top xl:inline-block" data-dx="230" data-dy="-150" aria-hidden="true">
                <span className="obj-in block" style={{ transform: 'rotate(-8deg)' }}>
                  <GlossToggle />
                </span>
                <span className="obj-in absolute left-[74%] top-[58%] block" style={{ transform: 'rotate(-6deg)' }}>
                  <GlossCursor className="w-[70px]" />
                </span>
              </span>
            </span>
            {/* Line 2: the slot the cards live in, then the words */}
            <span className="mt-[0.04em] block whitespace-nowrap lg:flex lg:items-center lg:gap-[0.55em] lg:pl-[6%]">
              <Slot className="hidden h-[0.86em] w-[2.3em] lg:block" />
              <span className="line-part -mb-[0.1em] inline-block overflow-hidden pb-[0.14em]">
                <span className="line-in inline-block">that bring</span>
              </span>
            </span>
            {/* Line 3 */}
            <span className="mt-[0.04em] block whitespace-nowrap lg:pl-[15%]">
              <span className="line-part -mb-[0.1em] inline-block overflow-hidden pb-[0.14em] align-top">
                <span className="line-in inline-block text-forest-700 dark:text-saffron-500">them back</span>
              </span>
            </span>
          </h1>

          {/* The props: the WhatsApp switch, the pointer, a reward, a code, a point, a message */}
          <div className="pointer-events-none absolute inset-0 z-[35] hidden xl:block" aria-hidden="true">
            {PROPS.map((p, i) => (
              <div key={i} className={`obj-drift absolute ${p.pos}`} data-dx={p.dx} data-dy={p.dy}>
                <div className="obj-in" style={p.tilt ? { transform: `rotate(${p.tilt}deg)` } : undefined}>
                  {p.el}
                </div>
              </div>
            ))}
          </div>

          {/* Phones and tablets: the slot under the headline, wide enough to read the cards */}
          <div className="mt-[clamp(96px,26vw,190px)] flex justify-center lg:hidden">
            <Slot className="aspect-[2.674] w-[min(64vw,400px)] translate-x-[3%]" />
          </div>

          <div className="hero-sub relative z-10 mx-auto mt-10 flex max-w-[620px] flex-col items-center text-center lg:mt-[min(48px,4svh)]">
            <p className="text-pretty text-[17px] leading-relaxed text-slate sm:text-lg dark:text-white/65">
              Customers earn points at your counter, see them on their phone, climb from Bronze to Platinum and redeem rewards with a code. Free for your first 50 customers.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/login?tab=business"
                className="group inline-flex h-14 items-center gap-3 rounded-full bg-forest-950 pl-7 pr-2 text-[16px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.18),0_18px_30px_-14px_rgba(6,35,31,.6)] transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[.97] dark:bg-white dark:text-forest-950"
              >
                Start free
                <span className="grid size-10 place-items-center rounded-full bg-saffron-500 text-forest-950 transition-transform duration-200 group-hover:translate-x-0.5">
                  <ArrowRight className="size-[18px]" aria-hidden="true" />
                </span>
              </Link>
              <button
                type="button"
                onClick={watchFilm}
                className="inline-flex h-14 items-center gap-2.5 rounded-full px-5 text-[16px] font-semibold text-ink transition-colors hover:bg-black/[.04] dark:text-white dark:hover:bg-white/10"
              >
                <span className="grid size-8 place-items-center rounded-full bg-white shadow-sm ring-1 ring-black/5 dark:bg-white/10 dark:ring-white/10">
                  <Play className="size-3.5 fill-current" aria-hidden="true" />
                </span>
                Watch one purchase
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
