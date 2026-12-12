const express = require('express');
const { User } = require('../models');
const { requireRole } = require('../middleware/auth');
const { AppError } = require('../middleware/errors');
const { validateRules } = require('../services/points');
const { requireObjectId } = require('../services/loyalty');
const { checkBusinessName, checkCategory, deleteBusiness, requireTypedName } = require('../services/accounts');
const { validateTiers } = require('../services/tiers');

const router = express.Router();

router.get('/', async (req, res) => {
  const staff = await User.find({ businessId: req.businessId }).select('name email role createdAt lastLoginAt').sort({ role: -1, createdAt: 1 });
  res.json({ business: req.business, staff });
});

// Owner renames the business or changes its category. Body: { name?, category? }
// The name is what customers see on their card, in the wallet and in WhatsApp messages.
router.patch('/', requireRole('owner'), async (req, res) => {
  if (req.body.name !== undefined) req.business.name = checkBusinessName(req.body.name);
  if (req.body.category !== undefined) req.business.category = checkCategory(req.body.category);
  await req.business.save();
  res.json({ business: req.business });
});

router.put('/rules', requireRole('owner'), async (req, res) => {
  const rules = validateRules({ purchaseAmount: Number(req.body.purchaseAmount), points: Number(req.body.points) });
  req.business.loyaltyRules = rules;
  await req.business.save();
  res.json({ business: req.business });
});

// Owner sets the tier thresholds (lifetime points earned at this shop). Body: { silver, gold, platinum }
router.put('/tiers', requireRole('owner'), async (req, res) => {
  req.business.tiers = validateTiers(req.body);
  await req.business.save();
  res.json({ business: req.business });
});

// Owner removes a cashier's login. Body: { confirmName } - the cashier's name, typed in the UI.
// Purchases they recorded stay in the shop's history.
router.delete('/staff/:id', requireRole('owner'), async (req, res) => {
  const member = await User.findOne({ _id: requireObjectId(req.params.id, 'team member id'), businessId: req.businessId });
  if (!member) throw new AppError(404, 'Team member not found');
  if (member.role !== 'cashier') {
    throw new AppError(409, 'Only cashiers can be removed here. To close the business, delete it at the bottom of Settings.', 'NOT_A_CASHIER');
  }
  requireTypedName(req.body?.confirmName, member.name);
  await member.deleteOne();
  res.json({ deleted: true });
});

// Owner deletes the business and everything it owns. Body: { confirmName } - the business name, typed in the UI.
// Premium is revoked at Polar first, so billing stops. Customer profiles stay for their other shops.
router.delete('/', requireRole('owner'), async (req, res) => {
  requireTypedName(req.body?.confirmName, req.business.name);
  res.json({ deleted: true, ...(await deleteBusiness(req.businessId)) });
});

module.exports = router;
