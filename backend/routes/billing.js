const express = require('express');
const { Payment } = require('../models');
const { requireRole } = require('../middleware/auth');
const { getEntitlement } = require('../services/entitlement');
const { createCheckout, setCancelAtPeriodEnd } = require('../services/polar');
const { AppError } = require('../middleware/errors');

const REASONS = ['too_expensive', 'missing_features', 'switched_service', 'unused', 'customer_service', 'low_quality', 'too_complex', 'other'];

const router = express.Router();

router.get('/', async (req, res) => {
  const ent = await getEntitlement(req.businessId);
  const payments = await Payment.find({ businessId: req.businessId }).sort({ createdAt: -1 });
  res.json({ ...ent, payments });
});

// Returns a Polar sandbox hosted-checkout URL. Premium is NOT activated here -
// only the verified webhook can do that.
router.post('/checkout', requireRole('owner'), async (req, res) => {
  const checkout = await createCheckout({ business: req.business, user: req.user, plan: 'premium' });
  res.status(201).json(checkout);
});

async function premiumSubscription(req) {
  const { premium, subscription } = await getEntitlement(req.businessId);
  if (!premium || !subscription?.polarSubscriptionId) throw new AppError(400, 'There is no active Premium subscription to change.', 'NO_SUBSCRIPTION');
  return subscription;
}

// Owner cancels Premium. Polar keeps it active until the end of the paid period.
// Body: { reason?: 'too_expensive' | ..., comment?: string }. The plan changes only when Polar's signed webhook arrives.
router.post('/cancel', requireRole('owner'), async (req, res) => {
  const sub = await premiumSubscription(req);
  if (sub.cancelAtPeriodEnd) throw new AppError(409, 'Premium is already set to end at the close of this period.');
  const reason = {
    code: REASONS.includes(req.body.reason) ? req.body.reason : undefined,
    comment: typeof req.body.comment === 'string' ? req.body.comment.trim().slice(0, 500) : undefined,
  };
  await setCancelAtPeriodEnd(sub.polarSubscriptionId, true, reason);
  res.status(202).json({ requested: 'cancel', periodEnd: sub.periodEnd, message: 'Polar will confirm the cancellation by webhook.' });
});

// Owner changes their mind before the period ends
router.post('/resume', requireRole('owner'), async (req, res) => {
  const sub = await premiumSubscription(req);
  if (!sub.cancelAtPeriodEnd) throw new AppError(409, 'Premium is not set to end.');
  await setCancelAtPeriodEnd(sub.polarSubscriptionId, false);
  res.status(202).json({ requested: 'resume', message: 'Polar will confirm by webhook.' });
});

module.exports = router;
