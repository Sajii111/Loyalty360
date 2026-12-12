const { AppError } = require('../middleware/errors');

// Tiers reward how much a customer has earned at one shop over time (lifetime points earned),
// so spending points on a reward never drops anyone a tier.
const TIER_KEYS = ['bronze', 'silver', 'gold', 'platinum'];
const DEFAULT_TIERS = Object.freeze({ silver: 250, gold: 1000, platinum: 2500 });

// The shop's thresholds, with defaults for businesses created before tiers existed
function thresholdsOf(business) {
  const raw = business?.tiers?.toObject ? business.tiers.toObject() : business?.tiers;
  return { ...DEFAULT_TIERS, ...(raw || {}) };
}

// { key: 'silver', next: 'gold', nextAt: 1000, toNext: 589 }
function tierFor(totalEarned = 0, thresholds = DEFAULT_TIERS) {
  const t = { ...DEFAULT_TIERS, ...thresholds };
  const earned = Number(totalEarned) || 0;
  const key = earned >= t.platinum ? 'platinum' : earned >= t.gold ? 'gold' : earned >= t.silver ? 'silver' : 'bronze';
  const next = { bronze: 'silver', silver: 'gold', gold: 'platinum' }[key] || null;
  const floor = key === 'bronze' ? 0 : t[key];
  const progress = next ? Math.min(1, Math.max(0, (earned - floor) / (t[next] - floor))) : 1;
  return { key, next, nextAt: next ? t[next] : null, toNext: next ? Math.max(0, t[next] - earned) : 0, progress: Math.round(progress * 1000) / 1000 };
}

// Owner input: whole numbers that climb, Silver < Gold < Platinum
function validateTiers(body) {
  const out = {};
  for (const k of ['silver', 'gold', 'platinum']) {
    const n = Number(body?.[k]);
    if (!Number.isInteger(n) || n < 1 || n > 10000000) throw new AppError(400, `Enter ${k[0].toUpperCase() + k.slice(1)} as a whole number of points, 1 or more.`);
    out[k] = n;
  }
  if (!(out.silver < out.gold && out.gold < out.platinum)) {
    throw new AppError(400, 'Each tier needs more points than the one before: Silver, then Gold, then Platinum.', 'TIERS_ORDER');
  }
  return out;
}

module.exports = { TIER_KEYS, DEFAULT_TIERS, thresholdsOf, tierFor, validateTiers };
