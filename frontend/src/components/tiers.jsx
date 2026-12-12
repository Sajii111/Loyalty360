import { TIER_NAMES } from '../lib/tiers';
import { cx } from './ui';

// The metal of each tier, used for the badge dot, and (in LoyaltyCard) for the whole card
export const TIER_METAL = {
  bronze: 'linear-gradient(135deg,#F0BE93 0%,#C27F4C 45%,#8A4E27 100%)',
  silver: 'linear-gradient(135deg,#FFFFFF 0%,#CBD3DA 45%,#8F9AA4 100%)',
  gold: 'linear-gradient(135deg,#FFEDB3 0%,#F4B23E 50%,#B97A14 100%)',
  platinum: 'linear-gradient(135deg,#7C8790 0%,#2E3438 50%,#0B0D0F 100%)',
};

const TONE = {
  bronze: 'bg-[#F7E7DA] text-[#87481F] dark:bg-[#3A2617] dark:text-[#F0BE93]',
  silver: 'bg-[#EDF0F3] text-[#4A5761] dark:bg-[#26303A] dark:text-[#D3DAE0]',
  gold: 'bg-[#FDF0D5] text-[#8A5A07] dark:bg-[#3B2C0B] dark:text-[#F6C35F]',
  platinum: 'bg-[#E3E7EA] text-[#22292E] dark:bg-[#2B3238] dark:text-[#E6ECF1]',
};

export function TierBadge({ tier, className, size = 'md' }) {
  const key = typeof tier === 'string' ? tier : tier?.key;
  if (!key) return null;
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold', size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs', TONE[key], className)}>
      <span className={cx('rounded-full ring-1 ring-black/10', size === 'sm' ? 'size-2' : 'size-2.5')} style={{ background: TIER_METAL[key] }} aria-hidden="true" />
      {TIER_NAMES[key]}
    </span>
  );
}

// "589 points to Gold" with a thin bar; nothing when the member is already Platinum
export function TierProgress({ tier, className, dark = false }) {
  if (!tier?.next) {
    return <p className={cx('text-sm', dark ? 'text-white/70' : 'text-slate', className)}>The top tier. Every point from here is a bonus.</p>;
  }
  return (
    <div className={className}>
      <div className={cx('flex items-baseline justify-between gap-3 text-sm', dark ? 'text-white/70' : 'text-slate')}>
        <span>
          <span className={cx('font-semibold tabular', dark ? 'text-white' : 'text-ink')}>{tier.toNext.toLocaleString('en-LK')}</span> points to {TIER_NAMES[tier.next]}
        </span>
        <span className="tabular">{Math.round((tier.progress ?? 0) * 100)}%</span>
      </div>
      <div className={cx('mt-2 h-1.5 overflow-hidden rounded-full', dark ? 'bg-white/10' : 'bg-well')} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((tier.progress ?? 0) * 100)} aria-label={`Progress to ${TIER_NAMES[tier.next]}`}>
        <div className="h-full origin-left rounded-full transition-transform duration-700 ease-[cubic-bezier(0.23,1,0.32,1)]" style={{ background: TIER_METAL[tier.next], transform: `scaleX(${Math.max(0.03, tier.progress ?? 0)})` }} />
      </div>
    </div>
  );
}
