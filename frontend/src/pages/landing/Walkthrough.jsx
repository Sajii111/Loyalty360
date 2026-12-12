import { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { Check, CheckCheck, Gift, PackageCheck, Search, Star, Ticket } from 'lucide-react';
import { cx } from '../../components/ui';
import { scrollToY } from '../../lib/smoothScroll';

gsap.registerPlugin(ScrollTrigger, useGSAP);

// The film's colour. Centred vertically, so the frame's top and bottom edges are the same shade.
const FILM_BG = 'bg-[radial-gradient(120%_90%_at_70%_50%,#0E3A33_0%,#06231F_48%,#041714_100%)]';
// On wide screens the film is pinned under the hero from the first frame. The hero takes this many
// timeline units (half a screen of scrolling each) to send its cards into the green card and open it.
const LEAD = 3;

// One purchase, start to finish. The numbers follow the app's own rule: floor(5,000 / 100) x 1 = 50.
const SCENES = [
  { label: 'At the till', title: 'Ring up the bill', text: 'The cashier finds Nimali by her phone number and types the amount. No card to stamp, nothing to lose.' },
  { label: 'Points land', title: 'Points land at once', text: 'Rs. 5,000 at 1 point per Rs. 100 is 50 points. Her balance moves before the receipt prints.' },
  { label: 'Reward ready', title: 'A free coffee is ready', text: 'With 110 points she can have it. Her wallet shows the reward the moment she can afford it.' },
  { label: 'WhatsApp', title: 'WhatsApp tells her', text: 'She said yes to updates, so a message arrives with the points and her new balance.' },
  { label: 'Redeemed', title: 'She redeems on her phone', text: 'One tap gives her a six-character code. The cashier types it in and hands the coffee over.' },
];
const START = 60;
const EARN = 50;
const COFFEE = 100;

/* ---------- The two screens. `step` sets what they show when drawn still (phones, reduced motion). ---------- */

function Pos({ step = 1 }) {
  const done = step >= 2;
  const collect = step >= 5;
  return (
    <div className="pos relative w-full overflow-hidden rounded-[20px] border border-line bg-surface text-ink shadow-[0_40px_80px_-30px_rgba(0,0,0,.55)] ring-1 ring-white/5">
      <div className="flex items-center gap-1.5 border-b border-line px-4 py-3">
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-2.5 rounded-full bg-line" />
        ))}
        <span className="ml-3 text-xs font-semibold text-slate">ABC Supermarket · Counter</span>
      </div>

      <div className="relative">
        {/* A purchase */}
        <div className="pos-purchase space-y-4 p-5" style={{ opacity: collect ? 0 : 1 }}>
          <div className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
            <span className="grid size-9 place-items-center rounded-full bg-forest-100 text-xs font-bold text-brand-strong">NP</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Nimali Perera</p>
              <p className="text-xs text-slate">Member · 60 points</p>
            </div>
            <Search className="size-4 text-slate" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs text-slate">Bill amount</p>
            <p className="mt-1 font-display text-[40px] font-bold leading-none tabular">
              <span className="text-lg font-semibold text-slate">Rs. </span>
              <span className="pos-amount">5,000</span>
            </p>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-saffron-100 px-3.5 py-2.5 text-sm">
            <span className="text-slate">5,000 ÷ 100 × 1</span>
            <span className="inline-flex items-center gap-1 font-bold text-saffron-600">
              <Star className="size-3.5 fill-saffron-500 text-saffron-500" aria-hidden="true" />+<span className="pos-points">{EARN}</span>
            </span>
          </div>
          <div className="relative h-11">
            <div className="pos-button absolute inset-0 grid place-items-center rounded-[10px] bg-primary text-sm font-semibold text-on-primary" style={{ opacity: done ? 0 : 1 }}>
              Add 50 points
            </div>
            <div className="pos-done absolute inset-0 flex items-center justify-center gap-2 rounded-[10px] bg-leaf/10 text-sm font-semibold text-leaf" style={{ opacity: done ? 1 : 0 }}>
              <Check className="size-4" aria-hidden="true" /> 50 points added for Nimali
            </div>
          </div>
        </div>

        {/* Collecting a reward */}
        <div className="pos-collect absolute inset-0 space-y-4 p-5" style={{ opacity: collect ? 1 : 0 }}>
          <p className="text-sm font-semibold">Collect a reward</p>
          <p className="code rounded-xl border border-line py-3 text-center text-2xl font-bold">K7Q-2MX</p>
          <div className="flex items-start gap-3 rounded-xl border border-saffron-500/40 bg-saffron-100/60 p-3">
            <span className="grid size-9 place-items-center rounded-full bg-saffron-100 text-saffron-600">
              <Gift className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold">Free coffee</p>
              <p className="text-xs text-slate">Nimali Perera · redeemed just now</p>
            </div>
          </div>
          <div className="relative h-11">
            <div className="pos-hand absolute inset-0 grid place-items-center rounded-[10px] bg-primary text-sm font-semibold text-on-primary" style={{ opacity: collect ? 0 : 1 }}>
              Hand over Free coffee
            </div>
            <div className="pos-handed absolute inset-0 flex items-center justify-center gap-2 rounded-[10px] bg-leaf/10 text-sm font-semibold text-leaf" style={{ opacity: collect ? 1 : 0 }}>
              <PackageCheck className="size-4" aria-hidden="true" /> Handed over
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Phone({ step = 1 }) {
  const balance = step >= 5 ? START + EARN - COFFEE : step >= 2 ? START + EARN : START;
  const full = step >= 2;
  const ready = step >= 3 && step < 5;
  return (
    <div className="phone relative mx-auto aspect-[9/19] w-full max-w-[290px] rounded-[44px] bg-[#0A1311] p-[10px] text-ink shadow-[0_50px_90px_-30px_rgba(0,0,0,.7)] ring-1 ring-white/10">
      <div className="relative h-full overflow-hidden rounded-[35px] bg-canvas">
        <div className="absolute left-1/2 top-2 z-20 h-6 w-24 -translate-x-1/2 rounded-full bg-[#0A1311]" />

        {/* WhatsApp banner */}
        <div className="phone-wa absolute inset-x-2.5 top-10 z-10 rounded-2xl bg-surface p-3 shadow-xl ring-1 ring-line" style={{ opacity: step === 4 ? 1 : 0, transform: step === 4 ? 'none' : 'translateY(-130%)' }}>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1DAA61]">
            <span className="grid size-4 place-items-center rounded-full bg-[#1DAA61] text-[8px] text-white">W</span> WhatsApp · ABC Supermarket
          </p>
          <p className="mt-1 text-[13px] leading-snug">You earned 50 points. Your balance is 110. A free coffee is waiting for you.</p>
          <p className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate">
            7:42 PM <CheckCheck className="size-3 text-sky" aria-hidden="true" />
          </p>
        </div>

        {/* Wallet */}
        <div className="phone-wallet absolute inset-0 px-3.5 pb-4 pt-12" style={{ opacity: step >= 5 ? 0 : 1 }}>
          <p className="text-[11px] text-slate">Good evening</p>
          <p className="font-display text-xl font-bold">Nimali</p>
          <div className="phone-card mt-3 rounded-2xl bg-[linear-gradient(135deg,#F6F0E4,#DCCBAE)] p-3.5 text-[#17211F]">
            <p className="text-xs font-bold">ABC Supermarket</p>
            <p className="mt-3 text-[10px] opacity-70">Points balance</p>
            <p className="font-display text-[34px] font-extrabold leading-none text-[#A86B08] tabular">
              <span className="phone-balance">{balance}</span>
            </p>
          </div>
          <div className="mt-3 rounded-xl bg-surface p-3 ring-1 ring-line">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate">Next: Free coffee</span>
              <span className="phone-ready font-semibold text-leaf" style={{ opacity: ready || step >= 5 ? 1 : 0 }}>
                Ready
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
              <div className="phone-bar h-full origin-left rounded-full bg-saffron-500" style={{ transform: `scaleX(${full ? 1 : START / COFFEE})` }} />
            </div>
          </div>
          <div className="phone-reward relative mt-3 flex items-center gap-2.5 rounded-xl bg-surface p-2.5 ring-1 ring-line">
            <span className="phone-ring pointer-events-none absolute -inset-[3px] rounded-[14px] ring-2 ring-saffron-500/70" style={{ opacity: ready ? 1 : 0 }} />
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-saffron-100 text-[13px] font-bold text-saffron-600">100</span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold">Free coffee</p>
              <p className="text-[10px] text-slate">100 points</p>
            </div>
            <span className="phone-redeem inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-on-primary" style={{ opacity: ready ? 1 : 0 }}>
              <Ticket className="size-3" aria-hidden="true" /> Redeem
            </span>
          </div>
          <div className="mt-3 space-y-1.5">
            {[
              ['Spent Rs. 5,000', '+50'],
              ['Spent Rs. 1,500', '+15'],
            ].map(([t, p]) => (
              <div key={t} className="flex justify-between rounded-lg px-1 text-[11px]">
                <span className="text-slate">{t}</span>
                <span className="font-semibold text-saffron-600">{p}</span>
              </div>
            ))}
          </div>
        </div>

        {/* The code to show */}
        <div className="phone-code absolute inset-0 flex flex-col justify-center px-4" style={{ opacity: step >= 5 ? 1 : 0 }}>
          <p className="text-center text-xs text-slate">Show this at the counter</p>
          <p className="code mt-2 text-center text-[30px] font-bold">K7Q-2MX</p>
          <p className="mt-1 text-center text-[13px] font-semibold">Free coffee</p>
          <p className="mt-6 text-center text-[11px] text-slate">
            New balance <span className="font-semibold text-saffron-600">{START + EARN - COFFEE}</span>
          </p>
        </div>
      </div>
    </div>
  );
}

/* ---------- The film: one pinned frame, the scroll is the playhead ---------- */

// Camera framings in the 1600 x 900 world. x/y/scale move the whole set; rx/ry turn it a little in 3D.
// Subjects are framed right of centre, so the copy on the left never sits on them.
const SHOTS = {
  wide: { x: 16, y: 0, scale: 0.96, rotationY: -6, rotationX: 4 },
  till: { x: 150, y: 0, scale: 1.3, rotationY: 5, rotationX: 2 },
  phone: { x: -620, y: 75, scale: 1.5, rotationY: -7, rotationX: 3 },
  message: { x: -680, y: 192, scale: 1.6, rotationY: -4, rotationX: 2 },
  end: { x: 16, y: 0, scale: 0.96, rotationY: -3, rotationX: 2 },
};

// Position of an element inside the world, in world pixels (layout offsets ignore transforms)
function offsetIn(el, stop) {
  let x = 0;
  let y = 0;
  while (el && el !== stop) {
    x += el.offsetLeft;
    y += el.offsetTop;
    el = el.offsetParent;
  }
  return { x, y };
}

export default function Walkthrough() {
  const root = useRef(null);
  const film = useRef(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const pin = root.current.querySelector('.wt-pin');
        const frame = pin.querySelector('.wt-frame');
        const world = pin.querySelector('.wt-world');
        const camera = pin.querySelector('.wt-camera');
        const q = gsap.utils.selector(pin); // only the film: the still version keeps its own text
        const set = (sel, text) => q(sel).forEach((n) => (n.textContent = text));

        // The world is drawn at 1600 x 900 and scaled to fit the frame
        const fit = () => world.style.setProperty('--fit', String(Math.min(frame.clientWidth / 1600, frame.clientHeight / 900)));
        fit();
        const ro = new ResizeObserver(fit);
        ro.observe(frame);

        // Opening frame: the bill not typed yet
        const amount = { v: 0 };
        const balance = { v: START };
        gsap.set(camera, SHOTS.wide);
        gsap.set(q('.pos-done, .pos-collect, .pos-handed, .phone-code, .phone-ready, .phone-redeem, .phone-ring, .wt-copy:not(:first-child), .wt-warm, .fly'), { autoAlpha: 0 });
        gsap.set(q('.phone-wa'), { y: 0, yPercent: -130, autoAlpha: 0 });
        gsap.set(q('.phone-bar'), { scaleX: START / COFFEE });
        gsap.set(q('.phone-redeem'), { scale: 0.96 });
        gsap.set(q('.wt-chapter'), { opacity: 0.45 });
        gsap.set(q('.wt-chapter')[0], { opacity: 1 });
        set('.pos-amount', '0');
        set('.pos-points', '0');
        set('.phone-balance', String(START));

        const tl = gsap.timeline({
          defaults: { ease: 'power2.inOut' },
          scrollTrigger: {
            id: 'film',
            trigger: pin,
            start: 'top top',
            end: () => `+=${(window.innerHeight * (10 + LEAD)) / 2}`,
            pin: true,
            scrub: 0.6, // a short catch-up: the film eases after the wheel instead of stepping with it
            invalidateOnRefresh: true,
          },
        });
        film.current = tl;

        // Five scenes, two units each. Each change takes about half of its scene, then holds.
        const at = (i) => i * 2;
        const chapter = (i) => {
          tl.addLabel(`s${i}`, at(i));
          if (i > 0) {
            tl.to(q('.wt-copy')[i - 1], { autoAlpha: 0, y: -12, duration: 0.3, ease: 'power2.out' }, at(i))
              .fromTo(q('.wt-copy')[i], { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power3.out' }, at(i) + 0.2)
              .to(q('.wt-chapter')[i - 1], { opacity: 0.45, duration: 0.3 }, at(i))
              .to(q('.wt-chapter')[i], { opacity: 1, duration: 0.3 }, at(i))
              .to(q('.wt-marker'), { y: i * 40, duration: 0.5, ease: 'power3.inOut' }, at(i));
          }
        };

        // The playhead runs the whole length, evenly
        tl.fromTo(q('.wt-playhead'), { scaleX: 0 }, { scaleX: 1, duration: 10, ease: 'none' }, 0);

        // 1. At the till: push in on the counter screen, the bill is typed
        chapter(0);
        tl.to(camera, { ...SHOTS.till, duration: 0.9 }, 0.1).to(
          amount,
          {
            v: 5000,
            duration: 0.9,
            ease: 'power1.out',
            onUpdate: () => {
              const v = Math.round(amount.v / 50) * 50;
              set('.pos-amount', v.toLocaleString('en-LK'));
              set('.pos-points', String(Math.floor(v / 100)));
            },
          },
          0.45
        );

        // 2. Points land: the button is pressed, the camera pulls back and carries the +50 across to her phone
        chapter(1);
        const s1 = at(1);
        const chip = q('.fly')[0];
        const target = q('.phone-balance')[0];
        tl.to(q('.pos-button'), { scale: 0.97, duration: 0.1, ease: 'power1.out' }, s1)
          .to(q('.pos-button'), { scale: 1, autoAlpha: 0, duration: 0.2, ease: 'power2.out' }, s1 + 0.1)
          .to(q('.pos-done'), { autoAlpha: 1, duration: 0.25, ease: 'power2.out' }, s1 + 0.2)
          .to(camera, { ...SHOTS.wide, duration: 0.9 }, s1 + 0.05)
          .fromTo(chip, { autoAlpha: 0, x: 0, y: 0 }, { autoAlpha: 1, duration: 0.15, ease: 'power2.out' }, s1 + 0.15)
          .to(
            chip,
            {
              x: () => offsetIn(target, camera).x - offsetIn(chip, camera).x - 6,
              y: () => offsetIn(target, camera).y - offsetIn(chip, camera).y + 4,
              duration: 0.75,
              ease: 'power2.inOut',
            },
            s1 + 0.25
          )
          .to(chip, { autoAlpha: 0, duration: 0.12, ease: 'power2.out' }, s1 + 0.95)
          .to(balance, { v: START + EARN, duration: 0.45, ease: 'power1.out', onUpdate: () => set('.phone-balance', String(Math.round(balance.v))) }, s1 + 0.95)
          .to(q('.phone-bar'), { scaleX: 1, duration: 0.45, ease: 'power2.out' }, s1 + 0.95);

        // 3. Reward ready: push in on the phone, the counter falls out of focus, warm light comes up behind it
        chapter(2);
        const s2 = at(2);
        tl.to(camera, { ...SHOTS.phone, duration: 0.9 }, s2)
          .to(q('.wt-pos-wrap'), { autoAlpha: 0, duration: 0.5, ease: 'power2.out' }, s2)
          .to(q('.wt-warm'), { autoAlpha: 1, duration: 0.8, ease: 'power2.out' }, s2 + 0.2)
          .to(q('.phone-ready'), { autoAlpha: 1, duration: 0.25, ease: 'power2.out' }, s2 + 0.75)
          .to(q('.phone-ring'), { autoAlpha: 1, duration: 0.3, ease: 'power2.out' }, s2 + 0.8)
          .to(q('.phone-redeem'), { autoAlpha: 1, scale: 1, duration: 0.3, ease: 'power3.out' }, s2 + 0.85);

        // 4. WhatsApp: a little closer to the top of the phone, the message slides down
        chapter(3);
        const s3 = at(3);
        tl.to(camera, { ...SHOTS.message, duration: 0.8 }, s3).to(q('.phone-wa'), { yPercent: 0, autoAlpha: 1, duration: 0.55, ease: 'power3.out' }, s3 + 0.35);

        // 5. Redeemed: the message goes, she taps Redeem, the code comes up, the camera pulls back to both screens
        chapter(4);
        const s4 = at(4);
        tl.to(q('.phone-wa'), { yPercent: -130, autoAlpha: 0, duration: 0.35, ease: 'power2.out' }, s4)
          .to(q('.phone-ring'), { autoAlpha: 0, duration: 0.2 }, s4)
          .to(q('.phone-redeem'), { scale: 0.96, duration: 0.1, ease: 'power1.out' }, s4 + 0.3)
          .to(q('.phone-wallet'), { autoAlpha: 0, duration: 0.3, ease: 'power2.out' }, s4 + 0.4)
          .fromTo(q('.phone-code'), { autoAlpha: 0, scale: 1.03 }, { autoAlpha: 1, scale: 1, duration: 0.4, ease: 'power3.out' }, s4 + 0.55)
          .to(camera, { ...SHOTS.end, duration: 0.95 }, s4 + 0.4)
          .to(q('.wt-pos-wrap'), { autoAlpha: 1, duration: 0.5, ease: 'power2.out' }, s4 + 0.55)
          .to(q('.pos-purchase'), { autoAlpha: 0, duration: 0.25 }, s4 + 0.6)
          .to(q('.pos-collect'), { autoAlpha: 1, duration: 0.3, ease: 'power2.out' }, s4 + 0.7)
          .to(q('.pos-hand'), { scale: 0.97, duration: 0.1, ease: 'power1.out' }, s4 + 1.05)
          .to(q('.pos-hand'), { autoAlpha: 0, scale: 1, duration: 0.2 }, s4 + 1.15)
          .to(q('.pos-handed'), { autoAlpha: 1, duration: 0.25, ease: 'power2.out' }, s4 + 1.2);
        tl.addLabel('end', 10);
        tl.set({}, {}, 10); // the last scene holds to the end of the pin
        // The opening frame holds while the hero opens over it
        tl.shiftChildren(LEAD, true);

        // Web fonts change line heights, so measure again once they are in
        document.fonts?.ready.then(() => ScrollTrigger.refresh());
        return () => {
          ro.disconnect();
          film.current = null;
        };
      });
      return () => mm.revert();
    },
    { scope: root }
  );

  // A chapter button scrolls to the start of its scene
  const go = (i) => {
    const st = film.current?.scrollTrigger;
    if (!st) return;
    scrollToY(st.labelToScroll(`s${i}`) + (i ? 1 : 0));
  };

  return (
    <section id="walkthrough" ref={root} data-nav="dark" className="relative z-10 bg-[#06231F] text-white lg:motion-safe:-mt-[100svh]" aria-labelledby="wt-title">
      {/* Wide screens with motion allowed: the pinned film, full screen, waiting under the hero's slot */}
      <div className="wt-pin hidden h-svh lg:motion-safe:block">
        <div className={`wt-frame relative h-full overflow-hidden text-white ${FILM_BG}`}>
          {/* The set */}
          <div className="wt-world absolute left-1/2 top-1/2 h-[900px] w-[1600px]" style={{ transform: 'translate(-50%, -50%) scale(var(--fit, 0.8))', perspective: 2200 }} aria-hidden="true">
            <div className="wt-camera absolute inset-0 [transform-style:preserve-3d]" style={{ transformOrigin: '800px 450px' }}>
              <div className="pointer-events-none absolute left-[560px] top-[-140px] size-[1180px] rounded-full bg-[radial-gradient(closest-side,rgba(31,138,126,.42),transparent)]" style={{ transform: 'translateZ(-260px)' }} />
              <div className="wt-warm pointer-events-none absolute left-[960px] top-[-20px] size-[900px] rounded-full bg-[radial-gradient(closest-side,rgba(244,178,62,.26),transparent)]" style={{ transform: 'translateZ(-260px)' }} />
              <div className="wt-pos-wrap absolute left-[600px] top-[215px] w-[600px]" style={{ transform: 'translateZ(-70px)' }}>
                <Pos step={1} />
              </div>
              <div className="wt-phone-wrap absolute left-[1250px] top-[133px] w-[300px]" style={{ transform: 'translateZ(50px)' }}>
                <Phone step={1} />
              </div>
              <span className="fly pointer-events-none absolute left-[856px] top-[598px] z-30 inline-flex items-center gap-1 rounded-full bg-saffron-500 px-3 py-1.5 text-sm font-bold text-forest-950 shadow-[0_10px_30px_-6px_rgba(244,178,62,.6)]">
                <Star className="size-3.5 fill-forest-950" /> +50
              </span>
            </div>
          </div>

          {/* The copy, on the left of the frame */}
          <div className="pointer-events-none absolute inset-y-0 left-0 w-[46%] bg-[linear-gradient(90deg,rgba(5,26,23,.95)_0%,rgba(6,35,31,.8)_55%,rgba(6,35,31,0)_100%)]" aria-hidden="true" />
          <div className="absolute inset-y-0 left-0 flex w-[36%] min-w-[340px] flex-col justify-between px-10 pb-12 pt-28 xl:px-14">
            <div>
              <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/[.07] px-3 py-1.5 text-xs font-semibold text-white/75 ring-1 ring-inset ring-white/10">
                <span className="size-1.5 rounded-full bg-saffron-500" aria-hidden="true" /> How it works
              </p>
              <h2 id="wt-title" className="text-balance font-hero text-[clamp(40px,3.6vw,58px)] leading-[0.92]">
                One purchase, from the till to her phone.
              </h2>
            </div>
            <div className="relative min-h-[170px]">
              {SCENES.map((s) => (
                <div key={s.title} className="wt-copy absolute inset-x-0 top-0">
                  <h3 className="text-[26px] font-semibold leading-tight">{s.title}</h3>
                  <p className="mt-2 max-w-[40ch] text-[17px] leading-relaxed text-white/70">{s.text}</p>
                </div>
              ))}
            </div>
            <ol className="relative pl-4" aria-label="Chapters">
              <span className="wt-marker absolute left-0 top-0 h-10 w-[2px] rounded-full bg-saffron-500" aria-hidden="true" />
              <span className="absolute inset-y-0 left-0 w-[2px] rounded-full bg-white/10" aria-hidden="true" />
              {SCENES.map((s, i) => (
                <li key={s.label}>
                  <button type="button" onClick={() => go(i)} className="wt-chapter flex h-10 w-full items-center gap-3 rounded-lg px-2 text-left text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-white/5 active:scale-[.98]">
                    <span className="w-5 text-xs text-white/60 tabular">0{i + 1}</span>
                    {s.label}
                  </button>
                </li>
              ))}
            </ol>
          </div>

          {/* The playhead */}
          <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/10" aria-hidden="true">
            <div className="wt-playhead h-full origin-left bg-saffron-500" />
          </div>
        </div>
      </div>

      {/* Phones, tablets and reduced motion: the same five scenes, drawn still */}
      <div className="bg-[radial-gradient(110%_50%_at_50%_0%,#0E3A33_0%,#06231F_70%)] lg:motion-safe:hidden">
      <div className="mx-auto max-w-3xl px-5 pb-24 pt-20 sm:px-8">
        <h2 className="font-hero text-[clamp(44px,10vw,72px)] leading-[0.92]">One purchase, from the till to her phone.</h2>
        <ol className="mt-10 space-y-6">
          {SCENES.map((s, i) => (
            <li key={s.title} data-pop className="grid items-center gap-6 overflow-hidden rounded-3xl bg-white/[.05] p-6 text-white ring-1 ring-inset ring-white/10 sm:grid-cols-[1fr_210px] sm:p-8">
              <div>
                <p className="text-sm font-semibold text-saffron-500">
                  0{i + 1} · {s.label}
                </p>
                <h3 className="mt-1 text-xl font-semibold">{s.title}</h3>
                <p className="mt-2 text-white/70">{s.text}</p>
              </div>
              <div className={cx('mx-auto w-full', i === 0 ? 'max-w-[320px]' : 'max-w-[200px]')} aria-hidden="true">
                {i === 0 ? <Pos step={1} /> : <Phone step={i + 1} />}
              </div>
            </li>
          ))}
        </ol>
      </div>
      </div>
    </section>
  );
}
