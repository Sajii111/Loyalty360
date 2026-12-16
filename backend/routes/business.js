const express = require('express');
const { Branch, User } = require('../models');
const { requireRole } = require('../middleware/auth');
const { AppError } = require('../middleware/errors');
const { validateRules } = require('../services/points');
const { requireObjectId } = require('../services/loyalty');
const { checkBusinessName, checkCategory, deleteBusiness, requireTypedName } = require('../services/accounts');
const { validateTiers } = require('../services/tiers');
const { branchObjectId } = require('../services/branches');
const { getEntitlement } = require('../services/entitlement');
const { runBirthdayCampaign, upcomingBirthdays, validateCampaign } = require('../services/birthdays');
const { referralStats, validateReferralSettings } = require('../services/referrals');

const router = express.Router();

router.get('/', async (req, res) => {
  const staff = await User.find({ businessId: req.businessId })
    .select('name email role branchId createdAt lastLoginAt')
    .populate('branchId', 'name status')
    .sort({ role: -1, createdAt: 1 });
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

// Owner moves a cashier to another branch. Body: { branchId } - one of THIS business's open branches.
router.patch('/staff/:id/branch', requireRole('owner'), async (req, res) => {
  const member = await User.findOne({ _id: requireObjectId(req.params.id, 'team member id'), businessId: req.businessId });
  if (!member) throw new AppError(404, 'Team member not found');
  if (member.role !== 'cashier') throw new AppError(409, 'Only cashiers work at one branch. The owner sees every branch.', 'NOT_A_CASHIER');
  const branch = await Branch.findOne({ _id: branchObjectId(req.body?.branchId), businessId: req.businessId });
  if (!branch) throw new AppError(404, 'Branch not found');
  if (branch.status !== 'active') throw new AppError(400, `${branch.name} is switched off. Pick an open branch.`, 'BRANCH_INACTIVE');
  member.branchId = branch._id;
  await member.save();
  res.json({ user: member.toSafeJSON(), branch: { _id: branch._id, name: branch.name } });
});

// Birthday campaign (Premium). GET: the settings, the last check and members with a birthday soon.
router.get('/birthday-campaign', requireRole('owner'), async (req, res) => {
  const { premium } = await getEntitlement(req.businessId);
  const upcoming = await upcomingBirthdays(req.businessId);
  res.json({ campaign: req.business.birthdayCampaign, premium, upcoming });
});

// Body: { enabled?, bonusPoints? }. Switching it on needs Premium: checked here, not just hidden in the app.
router.put('/birthday-campaign', requireRole('owner'), async (req, res) => {
  const changes = validateCampaign(req.body || {});
  if (changes.enabled) {
    const { limits } = await getEntitlement(req.businessId);
    if (!limits.birthdayCampaign) throw new AppError(403, 'Birthday campaigns are part of Premium.', 'PREMIUM_REQUIRED');
  }
  for (const [k, v] of Object.entries(changes)) req.business.birthdayCampaign[k] = v;
  await req.business.save();
  res.json({ campaign: req.business.birthdayCampaign });
});

// "Run birthday check now": the daily check for THIS shop only, so it can be shown without waiting a day.
// Safe to press twice: each member gets one birthday bonus per year.
router.post('/birthday-campaign/run', requireRole('owner'), async (req, res) => {
  const { limits } = await getEntitlement(req.businessId);
  if (!limits.birthdayCampaign) throw new AppError(403, 'Birthday campaigns are part of Premium.', 'PREMIUM_REQUIRED');
  if (!req.business.birthdayCampaign?.enabled) throw new AppError(409, 'Switch the birthday campaign on first.', 'CAMPAIGN_OFF');
  const report = await runBirthdayCampaign({ businessId: req.businessId });
  res.json({ report });
});

// Referral programme (Premium). GET: the settings and how it is going (friends joined, paid, waiting, top members).
router.get('/referral-programme', requireRole('owner'), async (req, res) => {
  const { premium } = await getEntitlement(req.businessId);
  res.json({ programme: req.business.referralProgramme, premium, stats: await referralStats(req.businessId) });
});

// Body: { enabled?, referrerPoints?, friendPoints?, maxPerMember? }. Switching it on needs Premium (checked here).
// New amounts apply to friends who join from now on; friends already waiting keep the amount promised when they joined.
router.put('/referral-programme', requireRole('owner'), async (req, res) => {
  const changes = validateReferralSettings(req.body || {});
  if (changes.enabled) {
    const { limits } = await getEntitlement(req.businessId);
    if (!limits.referrals) throw new AppError(403, 'The referral programme is part of Premium.', 'PREMIUM_REQUIRED');
  }
  for (const [k, v] of Object.entries(changes)) req.business.referralProgramme[k] = v;
  await req.business.save();
  res.json({ programme: req.business.referralProgramme });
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
