const express = require('express');
const { Business, Customer, LoyaltyAccount, PointBonus, Reward, Subscription, Transaction, Redemption, User } = require('../models');
const { AppError } = require('../middleware/errors');
const { redeemReward, requireObjectId } = require('../services/loyalty');
const { notify } = require('../services/messaging');
const { anonymiseCustomer, requireTypedName } = require('../services/accounts');
const { formatCode } = require('../services/codes');
const { generateCardCode } = require('../services/cards');
const { thresholdsOf, tierFor } = require('../services/tiers');
const { isPremium } = require('../services/entitlement');
const { validateBirthday } = require('../services/birthdays');
const { referralInfo } = require('../services/referrals');

const router = express.Router();

const withCode = (r) => ({ ...r.toObject(), code: formatCode(r.code) });

// Customer sees ONLY their own memberships (customerId comes from their login)
router.get('/me', async (req, res) => {
  const customerId = req.user.customerId;
  const [customer, accounts] = await Promise.all([
    Customer.findById(customerId).select('name phone email birthday createdAt'),
    LoyaltyAccount.find({ customerId }).populate('businessId', 'name category status loyaltyRules tiers birthdayCampaign referralProgramme'),
  ]);
  // Which shops give a birthday bonus: campaign on AND Premium (checked here, not trusted from the shop's settings alone)
  const subs = await Subscription.find({ businessId: { $in: accounts.map((a) => a.businessId?._id).filter(Boolean) } });
  const premium = new Set(subs.filter(isPremium).map((s) => String(s.businessId)));

  const memberships = await Promise.all(
    accounts
      .filter((a) => a.businessId && a.businessId.status === 'active')
      .map(async (a) => {
        const businessId = a.businessId._id;
        const [rewards, transactions, redemptions, visits, bonuses] = await Promise.all([
          Reward.find({ businessId, status: 'active' }).sort({ requiredPoints: 1 }),
          Transaction.find({ businessId, customerId }).sort({ createdAt: -1 }).limit(50).populate('branchId', 'name'),
          Redemption.find({ businessId, customerId }).sort({ createdAt: -1 }).limit(50).populate('branchId', 'name'),
          Transaction.countDocuments({ businessId, customerId }),
          PointBonus.find({ businessId, customerId }).sort({ createdAt: -1 }).limit(20).populate('relatedCustomerId', 'name'),
        ]);
        const thresholds = thresholdsOf(a.businessId);
        const camp = a.businessId.birthdayCampaign;
        const birthdayBonus = camp?.enabled && premium.has(String(businessId)) ? camp.bonusPoints : null;
        // Referral programme: this member's code and friends, when the shop runs it (switched on AND Premium)
        const prog = a.businessId.referralProgramme;
        const live = prog?.enabled && premium.has(String(businessId));
        const info = await referralInfo(a);
        const referral = live || info.invitedBy || info.friends.joined
          ? { ...info, live: Boolean(live), referrerPoints: prog?.referrerPoints || 0, friendPoints: prog?.friendPoints || 0, maxPerMember: prog?.maxPerMember || 0 }
          : null;
        // The shop's private settings and reports are not sent to customers
        const business = { ...a.businessId.toObject(), birthdayCampaign: undefined, referralProgramme: undefined };
        // Other members are named by first name only
        const shown = bonuses.map((b) => ({ ...b.toObject(), relatedCustomerId: undefined, relatedName: b.relatedCustomerId ? String(b.relatedCustomerId.name || '').split(' ')[0] : null }));
        if (referral?.invitedBy) referral.invitedBy = { ...referral.invitedBy, name: String(referral.invitedBy.name).split(' ')[0] };
        return { business, account: a, tier: tierFor(a.totalEarned, thresholds), tiers: thresholds, rewards, transactions, redemptions: redemptions.map(withCode), visits, bonuses: shown, birthdayBonus, referral };
      })
  );
  res.json({ profile: customer && { ...customer.toObject(), loginEmail: req.user.email }, memberships });
});

// Customer adds or changes their birthday (day and month only). Body: { day, month } - or { day: null, month: null } to remove it.
// Shops with a birthday campaign give bonus points once a year on that day.
router.patch('/birthday', async (req, res) => {
  const birthday = validateBirthday(req.body);
  const customer = await Customer.findById(req.user.customerId);
  if (!customer || customer.deletedAt) throw new AppError(404, 'Profile not found');
  customer.birthday = birthday;
  await customer.save();
  res.json({ birthday: customer.birthday });
});

// Customer opt-out / opt-in for WhatsApp messages from one business
router.patch('/consent/:businessId', async (req, res) => {
  const account = await LoyaltyAccount.findOne({ customerId: req.user.customerId, businessId: requireObjectId(req.params.businessId, 'business id') });
  if (!account) throw new AppError(404, 'Membership not found');
  const whatsapp = Boolean(req.body.whatsapp);
  account.consent.whatsapp = whatsapp;
  account.consent.optedOutAt = whatsapp ? null : new Date();
  await account.save();
  res.json({ account });
});

// Customer replaces their member card code for one shop (card shared or lost).
// The old QR stops working at once: the counter only finds the new code.
router.post('/card/:businessId/reset', async (req, res) => {
  const businessId = requireObjectId(req.params.businessId, 'business id');
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const account = await LoyaltyAccount.findOneAndUpdate(
        { customerId: req.user.customerId, businessId },
        { $set: { cardCode: generateCardCode() } },
        { returnDocument: 'after' }
      );
      if (!account) throw new AppError(404, 'Membership not found');
      return res.json({ account });
    } catch (err) {
      if (err.code !== 11000) throw err; // duplicate code in this shop: try another
    }
  }
  throw new AppError(500, 'Could not create a new card code. Try again.');
});

// Customer redeems a reward on their phone. Points come off at once; the code is shown at the counter,
// where staff confirm it when they hand the reward over.
// Body: { businessId, rewardId, requestId }
router.post('/redemptions', async (req, res) => {
  const businessId = requireObjectId(req.body.businessId, 'business id');
  const business = await Business.findById(businessId);
  if (!business || business.status !== 'active') throw new AppError(404, 'Membership not found');

  const result = await redeemReward({
    businessId,
    customerId: String(req.user.customerId),
    rewardId: req.body.rewardId,
    requestId: req.body.requestId,
    source: 'portal',
  });
  if (result.duplicate) {
    // A redemption can only be replayed by its own customer
    if (String(result.redemption.customerId) !== String(req.user.customerId)) throw new AppError(409, 'Duplicate request');
    return res.status(200).json({ duplicate: true, redemption: withCode(result.redemption) });
  }

  const customer = await Customer.findById(req.user.customerId);
  const notification = await notify({
    business,
    account: result.account,
    customer,
    eventType: 'redemption',
    relatedId: result.redemption._id,
    data: { rewardName: result.reward.name, balance: result.account.availablePoints },
  });
  res.status(201).json({ redemption: withCode(result.redemption), balance: result.account.availablePoints, notification });
});

// Customer edits their own profile: name, phone, email (the login email changes with it)
router.patch('/profile', async (req, res) => {
  const customer = await Customer.findById(req.user.customerId);
  if (!customer) throw new AppError(404, 'Profile not found');
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : customer.name;
  const phone = typeof req.body.phone === 'string' ? req.body.phone.replace(/[\s-]/g, '') : customer.phone;
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : customer.email;

  if (!name || name.length > 80) throw new AppError(400, 'Enter your name (up to 80 characters).');
  if (!/^\+\d{9,15}$/.test(phone)) throw new AppError(400, 'Phone must be in international format, e.g. +94771234567');
  if (!email || !/^\S+@\S+\.\S+$/.test(email) || email.length > 254) throw new AppError(400, 'Enter a valid email address.');

  if (phone !== customer.phone && (await Customer.exists({ phone, _id: { $ne: customer._id } }))) {
    throw new AppError(409, 'Another member already uses this phone number. Ask the shop to help if it is yours.');
  }
  if (email !== req.user.email && (await User.exists({ email, _id: { $ne: req.user._id } }))) {
    throw new AppError(409, 'This email already belongs to another account.');
  }
  if (email !== customer.email && (await Customer.exists({ email, _id: { $ne: customer._id } }))) {
    throw new AppError(409, 'This email already belongs to another member.');
  }

  customer.set({ name, phone, email });
  await customer.save();
  req.user.set({ name, email });
  await req.user.save();
  res.json({ profile: { ...customer.toObject(), loginEmail: req.user.email }, user: req.user.toSafeJSON() });
});

// Customer deletes their account. Body: { confirmName } - must match their name, as typed in the UI.
// Their balances and login go; past purchases stay with each shop as "Deleted customer".
router.delete('/account', async (req, res) => {
  const customer = await Customer.findById(req.user.customerId);
  if (!customer) throw new AppError(404, 'Profile not found');
  requireTypedName(req.body?.confirmName, customer.name);
  const summary = await anonymiseCustomer(customer._id);
  res.json({ deleted: true, ...summary });
});

module.exports = router;
