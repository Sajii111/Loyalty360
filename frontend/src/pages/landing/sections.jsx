import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BarChart3, Check, ChevronDown, Crown, Minus, Smartphone, Sparkles, Store, Trophy, Zap } from 'lucide-react';
import { Mark } from '../../components/Logo';
import { cx } from '../../components/ui';
import { CardFace, DonePiece, GaugePiece, MembersPiece, PurchasePiece, RewardPiece, SalesPiece, WhatsAppPiece } from './objects';

/* The sections after the film, alternating white and green. Headings with data-split rise out of
   their lines; anything with data-pop rises in as it reaches the screen and sinks back if you scroll
   up again (see useLandingMotion in Landing.jsx). */

const WHITE = 'bg-white text-ink dark:bg-[#07120F] dark:text-white';
const GREEN = 'bg-[radial-gradient(110%_80%_at_50%_0%,#0E3A33_0%,#06231F_55%,#041714_100%)] text-white';
// Each section slides over the one before it like a sheet
const SHEET = 'relative -mt-9 rounded-t-[36px] lg:-mt-11 lg:rounded-t-[44px]';

function Pill({ icon: Icon, children, dark }) {
  return (
    <p data-pop className={cx('inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-semibold', dark ? 'bg-white/[.07] text-white/80 ring-1 ring-inset ring-white/10' : 'bg-forest-50 text-forest-900 ring-1 ring-inset ring-forest-900/[.06] dark:bg-white/[.06] dark:text-white/80 dark:ring-white/10')}>
      <Icon className="size-3.5" aria-hidden="true" /> {children}
    </p>
  );
}

function Heading({ id, children, className }) {
  return (
    <h2 id={id} data-split className={cx('text-balance text-[clamp(38px,5.2vw,76px)] font-medium leading-[1.02] tracking-[-0.04em]', className)}>
      {children}
    </h2>
  );
}

/* ---------- 1. How it works: pieces of the product spread out from one point as you scroll ---------- */
const PIECES = [
  { el: <PurchasePiece />, pos: 'left-[2%] top-[8%]', rot: -5, depth: 1.1 },
  { el: <CardFace tier="gold" business="ABC Supermarket" member="Nimali Perera" points={1240} className="w-[300px] text-[13px]" />, pos: 'left-[33%] top-[0%]', rot: 3, depth: 0.7 },
  { el: <GaugePiece />, pos: 'right-[3%] top-[4%]', rot: 6, depth: 1.25 },
  { el: <RewardPiece />, pos: 'left-[9%] top-[56%]', rot: 4, depth: 0.9 },
  { el: <WhatsAppPiece />, pos: 'left-[40%] top-[60%]', rot: -3, depth: 1.15 },
  { el: <DonePiece />, pos: 'right-[6%] top-[62%]', rot: -6, depth: 0.8 },
];

export function HowItWorks() {
  return (
    <section id="how" data-nav="light" className={cx(SHEET, WHITE, 'z-10 overflow-hidden')} aria-labelledby="how-title">
      <div className="mx-auto max-w-[1280px] px-5 pb-28 pt-28 sm:px-10 lg:pb-36 lg:pt-36">
        <div className="mx-auto flex max-w-[760px] flex-col items-center text-center">
          <Pill icon={Sparkles}>The whole loop</Pill>
          <Heading id="how-title" className="mt-6">
            Earned at the till, kept on their phone
          </Heading>
          <p data-pop className="mt-6 max-w-[52ch] text-pretty text-lg text-slate dark:text-white/65">
            A purchase gives points. Points unlock a reward. A text message says so. The customer redeems with a code, and the counter hands it over once.
          </p>
        </div>

        {/* The cluster: each piece starts at the centre and moves out to its place with the scroll */}
        <div className="hiw relative mx-auto mt-16 hidden h-[560px] max-w-[1120px] lg:block" aria-hidden="true">
          {PIECES.map((p, i) => (
            <div key={i} className={cx('hiw-piece absolute', p.pos)} data-depth={p.depth}>
              <div style={{ transform: `rotate(${p.rot}deg)` }}>{p.el}</div>
            </div>
          ))}
        </div>
        {/* Phones and tablets: the same pieces in a simple column */}
        <div className="mt-14 grid justify-items-center gap-5 sm:grid-cols-2 lg:hidden" aria-hidden="true">
          <div data-pop><PurchasePiece /></div>
          <div data-pop><RewardPiece /></div>
          <div data-pop><WhatsAppPiece /></div>
          <div data-pop><DonePiece /></div>
        </div>

        <ol className="mx-auto mt-16 grid max-w-[1120px] gap-x-10 gap-y-8 border-t border-line pt-10 sm:grid-cols-2 lg:mt-10 lg:grid-cols-4 dark:border-white/10">
          {[
            ['Ring it up', 'Find the customer by name or phone and type the bill. Points land at once.'],
            ['They see it', 'Their wallet shows the points, their tier and the next reward.'],
            ['They redeem', 'One tap gives a six-character code to show at the counter.'],
            ['Hand it over', 'The counter checks the code. Each one works only once.'],
          ].map(([t, d], i) => (
            <li key={t} data-pop>
              <span className="text-sm font-semibold text-saffron-600 tabular">0{i + 1}</span>
              <h3 className="mt-2 text-lg font-semibold tracking-[-0.02em]">{t}</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-slate dark:text-white/60">{d}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------- 2. Why shops choose it: three reasons, each with a piece of the app rising into its frame ---------- */
export function WhyShops() {
  const reasons = [
    { icon: Zap, title: 'Quick at the counter', text: 'Find a customer and record the bill in a few seconds, on a phone or a till.', art: <PurchasePiece className="w-[86%] max-w-[300px]" /> },
    { icon: Smartphone, title: 'Points they can see', text: 'No stamp cards to lose. The wallet opens in any phone browser, no app to download.', art: <CardFace tier="silver" business="Hill Café" member="Dinesh Jayawardena" points={640} className="w-[86%] max-w-[300px] text-[12px]" /> },
    { icon: BarChart3, title: 'Know what works', text: 'Sales, points issued and redeemed, and who your best customers are, by day, week or month.', art: <SalesPiece className="w-[86%] max-w-[300px]" /> },
  ];
  return (
    <section id="why" data-nav="dark" className={cx(SHEET, GREEN, 'z-20')} aria-labelledby="why-title">
      <div className="mx-auto max-w-[1280px] px-5 pb-28 pt-28 sm:px-10 lg:pb-36 lg:pt-36">
        <div className="mx-auto flex max-w-[760px] flex-col items-center text-center">
          <Pill icon={Store} dark>
            For the shop
          </Pill>
          <Heading id="why-title" className="mt-6">
            Why shops choose Loyalty360
          </Heading>
        </div>
        <ul className="mt-16 grid gap-6 md:grid-cols-3 lg:mt-20">
          {reasons.map(({ icon: Icon, title, text, art }) => (
            <li key={title} className="why-col">
              <div data-pop>
                <span className="grid size-11 place-items-center rounded-xl bg-white/[.08] ring-1 ring-inset ring-white/10">
                  <Icon className="size-5 text-saffron-500" aria-hidden="true" />
                </span>
                <h3 className="mt-5 text-[22px] font-semibold tracking-[-0.03em]">{title}</h3>
                <p className="mt-2 max-w-[36ch] text-[15px] leading-relaxed text-white/65">{text}</p>
              </div>
              <div className="why-frame relative mt-7 h-[250px] overflow-hidden rounded-[26px] bg-white/[.05] ring-1 ring-inset ring-white/10" aria-hidden="true">
                <div className="absolute inset-0 bg-[radial-gradient(80%_70%_at_50%_100%,rgba(244,178,62,.14),transparent)]" />
                <div className="why-art absolute inset-x-0 bottom-[-24px] flex justify-center">{art}</div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- 3. Tiers: the four cards in a fan you can turn through ---------- */
const TIERS = [
  { key: 'bronze', name: 'Bronze', from: 'Every new member', text: 'Everyone starts here with their first purchase.', member: 'Tharushi Silva', points: 180 },
  { key: 'silver', name: 'Silver', from: 'From 250 points earned', text: 'A regular. The card turns silver in their wallet.', member: 'Dinesh Jayawardena', points: 640 },
  { key: 'gold', name: 'Gold', from: 'From 1,000 points earned', text: 'Your best customers, easy to spot at the counter.', member: 'Malith Rajapaksha', points: 1240 },
  { key: 'platinum', name: 'Platinum', from: 'From 2,500 points earned', text: 'The few who come back every week.', member: 'Ishara Bandara', points: 3120 },
];

export function Tiers() {
  const [active, setActive] = useState(2);
  const go = (d) => setActive((a) => (a + d + TIERS.length) % TIERS.length);
  const t = TIERS[active];
  return (
    <section id="tiers" data-nav="light" className={cx(SHEET, WHITE, 'z-30 overflow-hidden')} aria-labelledby="tiers-title">
      <div className="mx-auto max-w-[1280px] px-5 pb-28 pt-28 sm:px-10 lg:pb-36 lg:pt-36">
        <div className="mx-auto flex max-w-[760px] flex-col items-center text-center">
          <Pill icon={Trophy}>Tiers</Pill>
          <Heading id="tiers-title" className="mt-6">
            Four tiers worth coming back for
          </Heading>
          <p data-pop className="mt-6 max-w-[50ch] text-pretty text-lg text-slate dark:text-white/65">
            Members climb from Bronze to Platinum on the points they earn with you. Their card changes metal as they go. You choose where each tier starts.
          </p>
        </div>

        <div data-pop className="relative mx-auto mt-14 h-[300px] max-w-[900px] sm:h-[340px]" style={{ perspective: 1400 }}>
          {TIERS.map((tier, i) => {
            const off = i - active;
            const abs = Math.abs(off);
            return (
              <button
                key={tier.key}
                type="button"
                onClick={() => setActive(i)}
                aria-label={`${tier.name} card`}
                aria-pressed={off === 0}
                tabIndex={off === 0 ? -1 : 0}
                className="absolute left-1/2 top-1/2 w-[min(78vw,400px)] rounded-[18px] transition-[transform,opacity] duration-[650ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
                style={{
                  transform: `translate(-50%,-50%) translateX(${off * 46}%) translateZ(${-abs * 140}px) rotateY(${off * -24}deg) scale(${1 - abs * 0.06})`,
                  zIndex: 10 - abs,
                  opacity: abs > 2 ? 0 : 1 - abs * 0.18,
                }}
              >
                <CardFace tier={tier.key} business="ABC Supermarket" member={tier.member} points={tier.points} className="text-[clamp(11px,3.4vw,15px)]" />
              </button>
            );
          })}
        </div>

        <div className="mx-auto mt-10 flex max-w-[520px] flex-col items-center text-center" aria-live="polite">
          <p className="text-sm font-semibold text-saffron-600">{t.from}</p>
          <h3 className="mt-1 text-[28px] font-semibold tracking-[-0.03em]">{t.name}</h3>
          <p className="mt-1.5 text-slate dark:text-white/60">{t.text}</p>
          <div className="mt-6 flex items-center gap-3">
            <button type="button" onClick={() => go(-1)} className="grid size-11 place-items-center rounded-full bg-forest-50 text-forest-900 transition-[background-color,transform] duration-150 hover:bg-forest-100 active:scale-95 dark:bg-white/10 dark:text-white" aria-label="Previous tier">
              <ArrowLeft className="size-5" />
            </button>
            <div className="flex items-center gap-2" role="group" aria-label="Choose a tier">
              {TIERS.map((tier, i) => (
                <button
                  key={tier.key}
                  type="button"
                  onClick={() => setActive(i)}
                  aria-label={tier.name}
                  aria-pressed={i === active}
                  className={cx('h-2 rounded-full transition-[width,background-color] duration-300', i === active ? 'w-7 bg-forest-900 dark:bg-white' : 'w-2 bg-forest-900/20 hover:bg-forest-900/40 dark:bg-white/25')}
                />
              ))}
            </div>
            <button type="button" onClick={() => go(1)} className="grid size-11 place-items-center rounded-full bg-forest-50 text-forest-900 transition-[background-color,transform] duration-150 hover:bg-forest-100 active:scale-95 dark:bg-white/10 dark:text-white" aria-label="Next tier">
              <ArrowRight className="size-5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- 4. Pricing, on green ---------- */
const PLAN_ROWS = [
  ['Customers', 'Up to 50', 'Up to 1,000'],
  ['Points, tiers, rewards and redeem codes', true, true],
  ['Customer wallet on any phone', true, true],
  ['Sales and points overview', true, true],
  ['Text message after each visit', false, true],
  ['Branches, with sales compared side by side', '1', 'Up to 3'],
  ['Birthday points, given automatically', false, true],
  ['Referral programme: friends join with a member’s code', false, true],
  ['Daily charts and most redeemed rewards', false, true],
];

export function Pricing() {
  return (
    <section id="pricing" data-nav="dark" className={cx(SHEET, GREEN, 'z-40 scroll-mt-0')} aria-labelledby="pricing-title">
      <div className="mx-auto max-w-[1180px] px-5 pb-28 pt-28 sm:px-10 lg:pb-36 lg:pt-36">
        <div className="mx-auto flex max-w-[760px] flex-col items-center text-center">
          <Pill icon={Crown} dark>
            Pricing
          </Pill>
          <Heading id="pricing-title" className="mt-6">
            Start free. Upgrade when it pays.
          </Heading>
          <p data-pop className="mt-6 max-w-[48ch] text-lg text-white/65">
            Your first 50 customers cost nothing. Premium adds SMS updates and the daily numbers; cancel any time and it stays until the paid month ends.
          </p>
        </div>
        <div className="mt-14 grid gap-5 md:grid-cols-2">
          {[
            { name: 'Free', price: '$0', note: 'for your first 50 customers', col: 1 },
            { name: 'Premium', price: '$9.99', note: 'per month, up to 1,000 customers', col: 2 },
          ].map((p) => (
            <div key={p.name} data-pop className={cx('rounded-[28px] p-7 sm:p-9', p.col === 2 ? 'bg-white text-ink shadow-[0_30px_80px_-30px_rgba(0,0,0,.6)] dark:bg-[#0F1F1C] dark:text-white' : 'bg-white/[.06] ring-1 ring-inset ring-white/10')}>
              <p className={cx('flex items-center gap-2 text-sm font-semibold', p.col === 2 ? 'text-forest-700 dark:text-saffron-500' : 'text-white/70')}>
                {p.col === 2 && <Crown className="size-4 text-saffron-600" aria-hidden="true" />} {p.name}
              </p>
              <p className="mt-3 text-[52px] font-semibold leading-none tracking-[-0.05em] tabular">{p.price}</p>
              <p className={cx('mt-2 text-sm', p.col === 2 ? 'text-slate dark:text-white/60' : 'text-white/60')}>{p.note}</p>
              <ul className={cx('mt-7 space-y-3 border-t pt-7 text-[15px]', p.col === 2 ? 'border-line dark:border-white/10' : 'border-white/10')}>
                {PLAN_ROWS.map(([label, free, premium]) => {
                  const v = p.col === 1 ? free : premium;
                  return (
                    <li key={label} className={cx('flex items-center gap-3', v === false && 'opacity-45')}>
                      {v === false ? <Minus className="size-4 shrink-0" aria-label="Not included" /> : <Check className={cx('size-4 shrink-0', p.col === 2 ? 'text-leaf' : 'text-saffron-500')} aria-label="Included" />}
                      <span>
                        {label}
                        {typeof v === 'string' && <span className="font-semibold">: {v}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <Link
                to="/login?tab=business"
                className={cx(
                  'mt-8 inline-flex h-12 w-full items-center justify-center rounded-full text-[15px] font-semibold transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[.98]',
                  p.col === 2 ? 'bg-forest-950 text-white dark:bg-saffron-500 dark:text-forest-950' : 'bg-white/10 text-white ring-1 ring-inset ring-white/15 hover:bg-white/15'
                )}
              >
                {p.col === 2 ? 'Start free, upgrade later' : 'Register your shop'}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- 5. Questions ---------- */
const FAQ = [
  ['Do my customers need to download an app?', 'No. The wallet opens in any phone browser. Customers sign in with the email they gave you, and their card is there with their points, tier and rewards.'],
  ['What does a point cost me?', 'You decide. The usual rule is 1 point for every Rs. 100, and you set what each reward costs, so you know what it gives away before anyone redeems it.'],
  ['How do tiers work?', 'Members move up on the points they have earned with you over time, so spending points never moves anyone down. You set where Silver, Gold and Platinum start.'],
  ['Can a customer redeem a reward twice?', 'No. Points come off the moment they redeem, and each code works once. If someone shows a code again, the counter says when it was handed over and by whom.'],
  ['Can I cancel Premium?', 'Yes, from Plan & billing. Premium stays until the end of the month you paid for, then your shop moves to Free. Nothing is deleted.'],
];

export function Faq() {
  return (
    <section id="faq" data-nav="light" className={cx(SHEET, WHITE, 'z-50')} aria-labelledby="faq-title">
      <div className="mx-auto grid max-w-[1180px] gap-12 px-5 pb-28 pt-28 sm:px-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20 lg:pb-36 lg:pt-36">
        <div>
          <Pill icon={Sparkles}>Questions</Pill>
          <Heading id="faq-title" className="mt-6">
            What shop owners ask first
          </Heading>
        </div>
        <div className="divide-y divide-line border-y border-line dark:divide-white/10 dark:border-white/10">
          {FAQ.map(([q, a]) => (
            <details key={q} data-pop className="group">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-5 text-[18px] font-semibold tracking-[-0.02em] transition-colors hover:text-forest-700 dark:hover:text-saffron-500 [&::-webkit-details-marker]:hidden">
                {q}
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-forest-50 transition-transform duration-200 group-open:rotate-180 dark:bg-white/10">
                  <ChevronDown className="size-4" aria-hidden="true" />
                </span>
              </summary>
              <p className="max-w-[62ch] pb-6 text-[16px] leading-relaxed text-slate dark:text-white/60">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- 6. The close, and the footer with the name set huge ---------- */
export function Closing() {
  return (
    <section id="start" data-nav="dark" className={cx(SHEET, GREEN, 'z-[60] overflow-hidden')} aria-labelledby="close-title">
      <div className="close relative mx-auto flex min-h-[86svh] max-w-[1280px] flex-col items-center justify-center px-5 py-28 text-center sm:px-10">
        {/* pieces drifting in at the corners */}
        <div className="pointer-events-none absolute inset-0 hidden lg:block" aria-hidden="true">
          <div className="close-piece absolute left-[1%] top-[5%]" data-from="-1,-1"><div style={{ transform: 'rotate(-8deg)' }}><CardFace tier="platinum" business="Royal Restaurant" member="Ishara Bandara" points={3120} className="w-[280px] text-[12px]" /></div></div>
          <div className="close-piece absolute right-[1%] top-[6%]" data-from="1,-1"><div style={{ transform: 'rotate(7deg)' }}><GaugePiece value={0.86} label="Points to Platinum" sub="350 to go" /></div></div>
          <div className="close-piece absolute bottom-[12%] left-[5%]" data-from="-1,1"><div style={{ transform: 'rotate(5deg)' }}><WhatsAppPiece /></div></div>
          <div className="close-piece absolute bottom-[14%] right-[4%]" data-from="1,1"><div style={{ transform: 'rotate(-6deg)' }}><MembersPiece /></div></div>
        </div>
        <span data-pop className="relative">
          <Mark light className="size-16" />
        </span>
        <h2 id="close-title" data-split className="relative mt-8 max-w-[14ch] text-balance font-hero text-[clamp(48px,6vw,104px)] leading-[0.88]">
          Give them a reason to <span className="text-saffron-500">come back</span>
        </h2>
        <p data-pop className="relative mt-7 max-w-[44ch] text-lg text-white/65">
          Register your shop, set your points rule and tiers, add a reward, and ring up your first purchase today.
        </p>
        <div data-pop className="relative mt-9 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/login?tab=business"
            className="group inline-flex h-14 items-center gap-3 rounded-full bg-saffron-500 pl-7 pr-2 text-[16px] font-semibold text-forest-950 shadow-[inset_0_1px_0_rgba(255,255,255,.4),0_18px_34px_-14px_rgba(244,178,62,.6)] transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[.97]"
          >
            Start free
            <span className="grid size-10 place-items-center rounded-full bg-forest-950 text-white transition-transform duration-200 group-hover:translate-x-0.5">
              <ArrowRight className="size-[18px]" />
            </span>
          </Link>
          <Link to="/login?tab=customer" className="inline-flex h-14 items-center rounded-full px-6 text-[16px] font-semibold text-white ring-1 ring-inset ring-white/20 transition-colors hover:bg-white/10">
            Open my wallet
          </Link>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer data-nav="dark" className="relative overflow-hidden bg-[#041714] pb-[env(safe-area-inset-bottom)] text-white/60">
      <div className="mx-auto flex max-w-[1280px] flex-col items-center gap-6 px-5 pt-16 text-sm sm:px-10">
        <nav className="flex flex-wrap justify-center gap-x-8 gap-y-3" aria-label="Footer">
          <a href="#how" className="hover:text-white">How it works</a>
          <a href="#tiers" className="hover:text-white">Tiers</a>
          <a href="#pricing" className="hover:text-white">Pricing</a>
          <a href="#faq" className="hover:text-white">Questions</a>
          <Link to="/login" className="hover:text-white">Sign in</Link>
          <Link to="/login?tab=customer" className="hover:text-white">Customer wallet</Link>
        </nav>
        <p className="text-xs text-white/60">© 2026 Loyalty360 · Points and rewards for shops, cafés and restaurants in Sri Lanka.</p>
      </div>
      {/* The name, set wider than the screen and cut off by the bottom edge */}
      <div className="mt-8 h-[clamp(84px,17vw,320px)] overflow-hidden">
        <p className="footer-word pointer-events-none select-none whitespace-nowrap text-center font-hero text-[clamp(110px,23vw,420px)] leading-[0.8] text-white/[.08]" aria-hidden="true" translate="no">
          Loyalty360
        </p>
      </div>
    </footer>
  );
}
