const config = require('../config');
const { Subscription } = require('../models');

const PREMIUM_STATUSES = ['active', 'trialing'];

// Premium is granted ONLY from a subscription that a VERIFIED Polar webhook wrote.
function isPremium(sub) {
  if (!sub || sub.plan !== 'premium') return false;
  if (!PREMIUM_STATUSES.includes(sub.status)) return false;
  if (sub.periodEnd && sub.periodEnd < new Date()) return false;
  return true;
}

async function getEntitlement(businessId) {
  const sub = await Subscription.findOne({ businessId });
  const premium = isPremium(sub);
  const plan = premium ? 'premium' : 'free';
  return { plan, premium, limits: config.plans[plan], subscription: sub };
}

module.exports = { getEntitlement, isPremium };
