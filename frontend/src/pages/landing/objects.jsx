import { useId } from 'react';
import { Check, Gift, MessageCircle, Star, Ticket } from 'lucide-react';
import { tierSkins } from '../../components/LoyaltyCard';
import { cx } from '../../components/ui';

/* The landing page's props, drawn in CSS: glossy objects with light from the top left, and small
   pieces of the real product (a purchase, a reward, a WhatsApp, a member card) to float around. */

// A member card face without the 3D tilt machinery, light enough to animate several at once
export function CardFace({ tier = 'gold', business = 'ABC Supermarket', member = 'Nimali Perera', points = 1240, className, style }) {
  const s = tierSkins[tier];
  return (
    <div className={cx('card-face relative aspect-[1.586] overflow-hidden rounded-[18px] p-[7%] shadow-[0_24px_50px_-20px_rgba(6,35,31,.55),inset_0_1px_0_rgba(255,255,255,.35)]', className)} style={{ background: s.bg, color: s.text, ...style }}>
      <svg className="pointer-events-none absolute -right-[22%] -top-[30%] w-[70%] opacity-30" viewBox="0 0 200 200" aria-hidden="true">
        {[90, 70, 50].map((r, i) => (
          <circle key={r} cx="100" cy="100" r={r} fill="none" stroke={s.ring} strokeWidth={i === 0 ? 3 : 1.5} strokeDasharray={i === 1 ? '4 6' : '0'} />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_28%,rgba(255,255,255,.3)_44%,transparent_58%)] mix-blend-soft-light" />
      <div className="relative flex h-full flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-[clamp(11px,1.15em,18px)] font-bold leading-tight tracking-[-0.03em]">{business}</p>
          <span className="shrink-0 rounded-full px-[0.7em] py-[0.25em] text-[0.62em] font-bold uppercase tracking-[0.14em]" style={{ color: s.ring, boxShadow: `inset 0 0 0 1px ${s.ring}59`, background: 'rgb(255 255 255 / .14)' }}>
            {s.label}
          </span>
        </div>
        <p className="text-[2.6em] font-bold leading-none tracking-[-0.04em] tabular" style={{ color: s.ring }}>
          {points.toLocaleString('en-LK')}
        </p>
        <p className="truncate text-[0.8em] font-semibold">{member}</p>
      </div>
    </div>
  );
}

// The green switch from the app ("WhatsApp updates: on"), as a glossy object
export function GlossToggle({ className }) {
  return (
    <div className={cx('gloss-toggle relative h-[78px] w-[150px] rounded-full', className)} aria-hidden="true">
      <span className="absolute inset-0 rounded-full bg-[linear-gradient(180deg,#5BE08F_0%,#23A26D_55%,#17824F_100%)] shadow-[inset_0_3px_2px_rgba(255,255,255,.55),inset_0_-8px_14px_rgba(0,60,30,.45),0_26px_40px_-16px_rgba(23,130,79,.65),0_6px_10px_-4px_rgba(6,35,31,.3)]" />
      <span className="absolute inset-x-[10%] top-[8%] h-[30%] rounded-full bg-[linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,0))]" />
      <span className="absolute right-[7px] top-[7px] size-[64px] rounded-full bg-[radial-gradient(circle_at_35%_30%,#FFFFFF_0%,#F1F4F3_45%,#C9D3D0_100%)] shadow-[0_10px_16px_-6px_rgba(6,35,31,.45),inset_0_-3px_6px_rgba(6,35,31,.12)]" />
    </div>
  );
}

// A gold point: a coin with an embossed star and a visible edge
export function GlossCoin({ className }) {
  return (
    <div className={cx('relative size-[104px]', className)} aria-hidden="true">
      <span className="absolute inset-0 translate-y-[7px] rounded-full bg-[#9A6510]" />
      <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_32%_28%,#FFF1C4_0%,#F8C95A_38%,#E6A52F_70%,#B97A14_100%)] shadow-[inset_0_3px_2px_rgba(255,255,255,.7),inset_0_-6px_10px_rgba(130,80,8,.45),0_26px_36px_-14px_rgba(185,122,20,.6)]" />
      <span className="absolute inset-[16%] rounded-full shadow-[inset_0_2px_3px_rgba(130,80,8,.45),0_1px_0_rgba(255,255,255,.6)]" />
      <Star className="absolute left-1/2 top-1/2 size-[42%] -translate-x-1/2 -translate-y-1/2 fill-[#C98A1C] text-[#A86F10] drop-shadow-[0_1px_0_rgba(255,255,255,.55)]" strokeWidth={1.5} />
    </div>
  );
}

// A glossy app tile with an icon: dark forest, WhatsApp green, or frosted glass
export function GlossTile({ kind = 'forest', icon: Icon = Gift, className, children }) {
  const skins = {
    forest: 'bg-[linear-gradient(145deg,#1F6A5F_0%,#0B3B36_50%,#06231F_100%)] text-saffron-500 shadow-[inset_0_2px_1px_rgba(255,255,255,.35),inset_0_-8px_16px_rgba(0,0,0,.4),0_30px_44px_-18px_rgba(6,35,31,.6),0_8px_14px_-6px_rgba(6,35,31,.35)]',
    whatsapp: 'bg-[linear-gradient(145deg,#5EE08F_0%,#25D366_45%,#128C4A_100%)] text-white shadow-[inset_0_2px_1px_rgba(255,255,255,.5),inset_0_-8px_16px_rgba(0,70,30,.35),0_30px_44px_-18px_rgba(18,140,74,.6),0_8px_14px_-6px_rgba(6,35,31,.3)]',
    glass: 'bg-[linear-gradient(145deg,rgba(255,255,255,.95)_0%,rgba(255,255,255,.62)_100%)] text-forest-900 shadow-[inset_0_1px_1px_rgba(255,255,255,.9),inset_0_-6px_14px_rgba(6,35,31,.08),0_30px_44px_-20px_rgba(6,35,31,.35)] ring-1 ring-white/70',
    gold: 'bg-[linear-gradient(145deg,#FFE6A0_0%,#F4B23E_50%,#C9861A_100%)] text-forest-950 shadow-[inset_0_2px_1px_rgba(255,255,255,.6),inset_0_-8px_16px_rgba(130,80,8,.35),0_30px_44px_-18px_rgba(185,122,20,.55)]',
  };
  return (
    <div className={cx('relative grid size-[112px] place-items-center rounded-[30px]', skins[kind], className)} aria-hidden="true">
      <span className="pointer-events-none absolute inset-x-[12%] top-[6%] h-[34%] rounded-[24px] bg-[linear-gradient(180deg,rgba(255,255,255,.4),rgba(255,255,255,0))]" />
      {children || <Icon className="relative size-[46%] drop-shadow-[0_2px_2px_rgba(0,0,0,.25)]" strokeWidth={2.2} />}
    </div>
  );
}

// The pointer, about to press something
export function GlossCursor({ className }) {
  const id = useId();
  return (
    <svg className={cx('w-[64px] drop-shadow-[0_14px_14px_rgba(6,35,31,.35)]', className)} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3B4A47" />
          <stop offset="1" stopColor="#0D1715" />
        </linearGradient>
      </defs>
      <path d="M10 6l40 24-17 4.5L24 52z" fill={`url(#${id})`} stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
    </svg>
  );
}

/* ---------- Pieces of the product ---------- */

const sheet = 'rounded-[20px] bg-white text-ink shadow-[0_1px_0_rgba(255,255,255,.9)_inset,0_24px_50px_-24px_rgba(6,35,31,.4),0_2px_6px_-2px_rgba(6,35,31,.12)] ring-1 ring-black/[.04] dark:bg-[#10201D] dark:text-white dark:ring-white/[.06]';

export function PurchasePiece({ className }) {
  return (
    <div className={cx(sheet, 'w-[250px] p-4', className)}>
      <p className="text-xs font-medium text-slate">New purchase · Kasun F.</p>
      <p className="mt-1 text-[28px] font-bold tracking-[-0.03em] tabular">Rs. 5,000</p>
      <div className="mt-3 flex items-center justify-between rounded-xl bg-saffron-100 px-3 py-2 dark:bg-[#3B2C0B]">
        <span className="text-sm font-medium text-saffron-600">Points earned</span>
        <span className="inline-flex items-center gap-1 font-bold text-saffron-600 tabular">
          <Star className="size-3.5 fill-current" /> +50
        </span>
      </div>
    </div>
  );
}

export function RewardPiece({ className }) {
  return (
    <div className={cx(sheet, 'flex w-[270px] overflow-hidden', className)}>
      <div className="flex w-[84px] flex-col items-center justify-center bg-saffron-100 py-4 dark:bg-[#3B2C0B]">
        <span className="text-[26px] font-bold leading-none text-saffron-600 tabular">100</span>
        <span className="mt-1 text-[11px] font-medium text-saffron-600">points</span>
      </div>
      <div className="flex-1 border-l-2 border-dashed border-ink/10 p-3.5">
        <p className="text-sm font-semibold">Free coffee</p>
        <p className="text-xs text-slate">Ready to redeem</p>
        <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-forest-900 px-2.5 py-1.5 text-xs font-semibold text-white">
          <Ticket className="size-3.5" /> Redeem
        </span>
      </div>
    </div>
  );
}

export function WhatsAppPiece({ className }) {
  return (
    <div className={cx(sheet, 'w-[270px] p-3.5', className)}>
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-full bg-[#25D366] text-white">
          <MessageCircle className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold">ABC Supermarket</p>
          <p className="text-[11px] text-slate">WhatsApp · now</p>
        </div>
      </div>
      <p className="mt-2.5 rounded-xl rounded-tl-sm bg-[#E7F8EC] px-3 py-2 text-[13px] leading-snug text-[#0F3D22] dark:bg-[#123A24] dark:text-[#CFF2DA]">You earned 50 points. A free coffee is ready for you 🎉</p>
    </div>
  );
}

export function GaugePiece({ className, value = 0.72, label = 'Points to Gold', sub = '280 to go' }) {
  const c = 2 * Math.PI * 42;
  const id = useId();
  return (
    <div className={cx(sheet, 'w-[200px] p-4', className)}>
      <svg viewBox="0 0 100 100" className="mx-auto w-[118px]" aria-hidden="true">
        <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeOpacity=".08" strokeWidth="9" />
        <circle cx="50" cy="50" r="42" fill="none" stroke={`url(#${id})`} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * value} ${c}`} transform="rotate(-90 50 50)" />
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FFE6A0" />
            <stop offset="1" stopColor="#C9861A" />
          </linearGradient>
        </defs>
        <text x="50" y="56" textAnchor="middle" className="fill-current text-[20px] font-bold" style={{ fontFamily: 'var(--font-sans)' }}>
          {Math.round(value * 100)}%
        </text>
      </svg>
      <p className="mt-2 text-center text-sm font-semibold">{label}</p>
      <p className="text-center text-xs text-slate">{sub}</p>
    </div>
  );
}

export function SalesPiece({ className }) {
  const bars = [38, 52, 44, 70, 58, 86, 74];
  return (
    <div className={cx(sheet, 'w-[260px] p-4', className)}>
      <div className="flex items-baseline justify-between">
        <p className="text-xs font-medium text-slate">Sales this week</p>
        <span className="text-xs font-semibold text-leaf">+18%</span>
      </div>
      <p className="mt-1 text-[24px] font-bold tracking-[-0.03em] tabular">Rs. 247,750</p>
      <div className="mt-3 flex h-[64px] items-end gap-1.5">
        {bars.map((h, i) => (
          <span key={i} className={cx('flex-1 rounded-t-md', i === bars.length - 2 ? 'bg-forest-700' : 'bg-forest-700/25 dark:bg-white/15')} style={{ height: `${h}%` }} />
        ))}
      </div>
    </div>
  );
}

export function MembersPiece({ className }) {
  const rows = [
    ['Malith R.', 'Gold', '#F4B23E'],
    ['Dinesh J.', 'Silver', '#AEB8C1'],
    ['Tharushi S.', 'Bronze', '#B5733F'],
  ];
  return (
    <div className={cx(sheet, 'w-[240px] p-3.5', className)}>
      <p className="px-1 text-xs font-medium text-slate">Best customers</p>
      <ul className="mt-2 space-y-1">
        {rows.map(([n, t, c], i) => (
          <li key={n} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5">
            <span className="w-3 text-xs font-semibold text-slate tabular">{i + 1}</span>
            <span className="grid size-7 place-items-center rounded-full bg-forest-50 text-[10px] font-bold text-forest-900 dark:bg-white/10 dark:text-white">{n.slice(0, 1)}</span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{n}</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate">
              <span className="size-2 rounded-full" style={{ background: c }} /> {t}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DonePiece({ className }) {
  return (
    <div className={cx(sheet, 'flex w-[230px] items-center gap-3 p-3.5', className)}>
      <span className="grid size-9 place-items-center rounded-full bg-leaf text-white">
        <Check className="size-5" strokeWidth={3} />
      </span>
      <div>
        <p className="text-sm font-semibold">Handed over</p>
        <p className="text-xs text-slate">
          Code <span className="code font-semibold text-ink dark:text-white">K7Q-2MX</span>
        </p>
      </div>
    </div>
  );
}
