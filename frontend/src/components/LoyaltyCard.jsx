import { motion, useMotionValue, useSpring, useTransform, useReducedMotion } from 'framer-motion';
import { AnimatedNumber, cx } from './ui';

// Each business gets its own card colourway, picked from its name
const skins = [
  { bg: 'linear-gradient(135deg,#0B3B36 0%,#13625A 55%,#1F8A7E 100%)', ring: '#F4B23E', text: '#fff' },
  { bg: 'linear-gradient(135deg,#F6F0E4 0%,#EADFCB 55%,#DCCBAE 100%)', ring: '#A86B08', text: '#17211F' },
  { bg: 'linear-gradient(135deg,#6E2A12 0%,#A8441C 55%,#D77541 100%)', ring: '#FDF0D5', text: '#fff' },
  { bg: 'linear-gradient(135deg,#102C46 0%,#1D5687 60%,#3583C6 100%)', ring: '#F4B23E', text: '#fff' },
];
export const skinFor = (name = '') => skins[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % skins.length];

// A member's tier changes the card's metal, like airline and coffee-shop cards do
export const tierSkins = {
  bronze: { bg: 'linear-gradient(135deg,#D9A274 0%,#B5733F 36%,#8E5129 70%,#6B391B 100%)', ring: '#FFE3CC', text: '#fff', label: 'Bronze' },
  silver: { bg: 'linear-gradient(135deg,#F6F8FA 0%,#D9DFE4 38%,#B3BDC6 72%,#8E99A3 100%)', ring: '#25313A', text: '#18232A', label: 'Silver' },
  gold: { bg: 'linear-gradient(135deg,#FFE9A8 0%,#F7C557 34%,#E6A52F 68%,#B97A14 100%)', ring: '#3A2604', text: '#2A1B02', label: 'Gold' },
  platinum: { bg: 'linear-gradient(135deg,#4C565D 0%,#2B3136 38%,#171B1E 72%,#0A0C0E 100%)', ring: '#E8EEF2', text: '#F4F7F9', label: 'Platinum' },
};

function Rings({ colour }) {
  return (
    <svg className="pointer-events-none absolute -right-16 -top-16 size-64 opacity-30" viewBox="0 0 200 200" aria-hidden="true">
      {[90, 70, 50, 30].map((r, i) => (
        <circle key={r} cx="100" cy="100" r={r} fill="none" stroke={colour} strokeWidth={i === 0 ? 3 : 1.5} strokeDasharray={i % 2 ? '4 6' : '0'} />
      ))}
    </svg>
  );
}

// The Loyalty360 mark without its tile, in the card's ink
function Mark({ colour, className = 'size-9' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M22 18v18a10 10 0 0 0 20 0" fill="none" stroke={colour} strokeWidth="6.5" strokeLinecap="round" />
      <circle cx="42" cy="22" r="5.5" fill={colour} />
    </svg>
  );
}

/**
 * The member card. Tilts towards the pointer (mouse only, so a finger can still scroll the page)
 * and, when `back` is given, flips to show it.
 */
export default function LoyaltyCard({ businessName, category, memberName, points, memberSince, interactive = true, flipped = false, back, className, size = 'max-w-[400px]', skin: skinIndex, tier }) {
  const skin = tier && tierSkins[tier] ? tierSkins[tier] : skinIndex === undefined ? skinFor(businessName) : skins[skinIndex % skins.length];
  const reduce = useReducedMotion();
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rotX = useSpring(useTransform(my, [0, 1], [10, -10]), { stiffness: 200, damping: 20 });
  const rotY = useSpring(useTransform(mx, [0, 1], [-14, 14]), { stiffness: 200, damping: 20 });
  const glareX = useTransform(mx, [0, 1], ['0%', '100%']);
  const glare = useTransform(glareX, (x) => `radial-gradient(circle at ${x} 30%, rgba(255,255,255,.28), transparent 55%)`);

  const onMove = (e) => {
    if (!interactive || reduce || e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width);
    my.set((e.clientY - r.top) / r.height);
  };
  const onLeave = () => {
    mx.set(0.5);
    my.set(0.5);
  };

  const face = 'grain absolute inset-0 overflow-hidden rounded-[22px] p-6 [backface-visibility:hidden] [-webkit-backface-visibility:hidden]';

  return (
    <div style={{ perspective: 1100 }} className={cx('w-full', size, className)}>
      <motion.div
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        style={{ rotateX: rotX, rotateY: rotY, transformStyle: 'preserve-3d' }}
        className="relative aspect-[1.586] w-full"
      >
        <div
          className="absolute inset-0 rounded-[22px] shadow-[0_30px_60px_-20px_rgba(6,35,31,.55)] transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:duration-0"
          style={{ transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)', transitionTimingFunction: 'cubic-bezier(0.77, 0, 0.175, 1)' }}
        >
          {/* Front */}
          <div className={face} style={{ background: skin.bg, color: skin.text }} aria-hidden={flipped || undefined}>
            <Rings colour={skin.ring} />
            {/* metal cards catch a band of light across the face */}
            {skin.label && <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_28%,rgba(255,255,255,.28)_44%,transparent_58%)] mix-blend-soft-light" />}
            <motion.div className="pointer-events-none absolute inset-0" style={{ background: glare }} />
            <div className="relative flex h-full flex-col justify-between" style={{ transform: 'translateZ(40px)' }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-xl font-bold leading-tight tracking-[-0.03em]">{businessName}</p>
                  {category && <p className="truncate text-sm opacity-75">{category} rewards</p>}
                </div>
                {skin.label ? (
                  <span className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: skin.ring, background: 'rgb(255 255 255 / .14)', boxShadow: `inset 0 0 0 1px ${skin.ring}59` }}>
                    {skin.label}
                  </span>
                ) : (
                  <Mark colour={skin.ring} />
                )}
              </div>

              <div>
                <p className="text-sm opacity-75">Points balance</p>
                <p className="text-5xl font-bold leading-none tracking-[-0.04em] tabular" style={{ color: skin.ring }}>
                  <AnimatedNumber value={points} />
                </p>
              </div>

              <div className="flex items-end justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{memberName}</span>
                  {memberSince && <span className="block truncate text-xs opacity-75">Member since {memberSince}</span>}
                </span>
                {skin.label && <Mark colour={skin.ring} className="size-8 shrink-0 opacity-90" />}
              </div>
            </div>
          </div>

          {/* Back */}
          {back && (
            <div className={face} style={{ background: skin.bg, color: skin.text, transform: 'rotateY(180deg)' }} aria-hidden={!flipped || undefined}>
              <Rings colour={skin.ring} />
              <div className="relative h-full">{back({ ring: skin.ring })}</div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
