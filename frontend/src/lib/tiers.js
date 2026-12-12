// Tiers: how much a customer has earned at one shop over time (lifetime points earned).
// Mirrors backend/services/tiers.js so screens can show a tier from figures they already have.
export const TIER_KEYS = ['bronze', 'silver', 'gold', 'platinum'];
export const TIER_NAMES = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', platinum: 'Platinum' };
export const DEFAULT_TIERS = { silver: 250, gold: 1000, platinum: 2500 };

export function tierFor(totalEarned = 0, thresholds) {
  const t = { ...DEFAULT_TIERS, ...(thresholds || {}) };
  const earned = Number(totalEarned) || 0;
  const key = earned >= t.platinum ? 'platinum' : earned >= t.gold ? 'gold' : earned >= t.silver ? 'silver' : 'bronze';
  const next = { bronze: 'silver', silver: 'gold', gold: 'platinum' }[key] || null;
  const floor = key === 'bronze' ? 0 : t[key];
  return { key, next, nextAt: next ? t[next] : null, toNext: next ? Math.max(0, t[next] - earned) : 0, progress: next ? (earned - floor) / (t[next] - floor) : 1 };
}
