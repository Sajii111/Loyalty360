const mongoose = require('mongoose');
const { Customer, LoyaltyAccount, PointBonus } = require('../models');
const { AppError } = require('../middleware/errors');
const { generateCode, normaliseCode, formatCode } = require('./codes');

/**
 * Referral programme
 *  - Every membership has its own 6-character referral code, valid only at the shop that issued it.
 *  - The cashier types a member's code when signing up a NEW member. The friend gets welcome points at once
 *    (a 'referral_welcome' bonus record, in the same transaction as the new membership).
 *  - The member who invited them is paid when the friend makes their FIRST purchase, inside that purchase's
 *    transaction. Paying on a purchase, not on sign-up, stops anyone inventing members to farm points.
 *  - Paid once: referralPaidAt is checked and set inside the transaction, and the bonus has a one-time key
 *    (the friend's membership id).
 */

const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'A member';

function validateReferralSettings(body) {
  const out = {};
  if (body.enabled !== undefined) {
    if (typeof body.enabled !== 'boolean') throw new AppError(400, 'enabled must be true or false');
    out.enabled = body.enabled;
  }
  const whole = (key, min, max, label) => {
    if (body[key] === undefined) return;
    const n = Number(body[key]);
    if (!Number.isInteger(n) || n < min || n > max) throw new AppError(400, `${label} must be a whole number from ${min} to ${max.toLocaleString('en-LK')}.`, 'BAD_REFERRAL_SETTING');
    out[key] = n;
  };
  whole('referrerPoints', 1, 10000, 'Points for the member who invites');
  whole('friendPoints', 0, 10000, 'Welcome points for the friend');
  whole('maxPerMember', 1, 100, 'Friends per member');
  return out;
}

// The programme is live only when the owner switched it on AND the shop is on a plan that includes it
const programmeOn = (business, limits) => Boolean(limits?.referrals && business?.referralProgramme?.enabled);

/**
 * Checks a referral code typed at sign-up and returns { account, customer } of the member who owns it.
 * Only THIS shop's codes are searched. Refuses the new member's own code and members at their limit.
 */
async function findReferrerForSignup({ business, limits, code, phone }) {
  if (!limits?.referrals) throw new AppError(403, 'Referral codes are part of Premium.', 'PREMIUM_REQUIRED');
  if (!business.referralProgramme?.enabled) {
    throw new AppError(409, 'Your referral programme is switched off. Sign them up without the code, or switch it on in Settings.', 'REFERRALS_OFF');
  }
  const clean = typeof code === 'string' ? normaliseCode(code) : null;
  if (!clean) throw new AppError(400, 'A referral code has 6 letters and numbers, like K7Q-2MX.', 'BAD_REFERRAL_CODE');
  const account = await LoyaltyAccount.findOne({ businessId: business._id, referralCode: clean });
  if (!account) throw new AppError(404, `No member of ${business.name} has the code ${formatCode(clean)}. Check it with the customer.`, 'REFERRAL_NOT_FOUND');
  const customer = await Customer.findById(account.customerId);
  if (!customer || customer.deletedAt) throw new AppError(404, 'That referral code is no longer in use.', 'REFERRAL_NOT_FOUND');
  if (phone && customer.phone === phone) throw new AppError(400, 'A member cannot use their own referral code.', 'SELF_REFERRAL');
  const max = business.referralProgramme.maxPerMember;
  const brought = await LoyaltyAccount.countDocuments({ businessId: business._id, referredBy: account._id });
  if (brought >= max) {
    throw new AppError(409, `${firstName(customer.name)} has already invited ${max} friends, the most this shop rewards. Sign them up without the code.`, 'REFERRAL_LIMIT');
  }
  return { account, customer };
}

/**
 * Creates a membership. With a referrer, the membership, its link and the friend's welcome points are
 * written together (one transaction). A clash of the random card or referral code draws new codes.
 */
async function createMembership({ businessId, customerId, consent, joinedBranchId, referrer = null, programme = null }) {
  const friendPoints = referrer ? programme.friendPoints : 0;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      if (!referrer) {
        const account = await LoyaltyAccount.create({ businessId, customerId, consent, joinedBranchId });
        return { account, welcome: null };
      }
      let account;
      let welcome = null;
      await mongoose.connection.transaction(async (session) => {
        [account] = await LoyaltyAccount.create(
          [
            {
              businessId,
              customerId,
              consent,
              joinedBranchId,
              referredBy: referrer.account._id,
              referralReward: programme.referrerPoints,
              availablePoints: friendPoints,
              totalEarned: friendPoints,
            },
          ],
          { session }
        );
        if (friendPoints > 0) {
          [welcome] = await PointBonus.create(
            [{ businessId, customerId, kind: 'referral_welcome', key: 'joined', points: friendPoints, relatedCustomerId: referrer.customer._id }],
            { session }
          );
        }
      });
      return { account, welcome };
    } catch (err) {
      if (err.code === 11000 && (err.keyPattern?.cardCode || err.keyPattern?.referralCode)) continue; // random code clash: try again
      if (err.code === 11000) throw new AppError(409, 'This customer is already a member of your business');
      throw err;
    }
  }
  throw new AppError(503, 'Could not create the membership. Please try again.');
}

/**
 * Inside a purchase transaction: if this member joined with a code and the referral is unpaid, pay it now.
 * The update only matches while referralPaidAt is null, so two purchases at the same moment cannot both pay.
 * Returns { bonus, referrer, points } or null (nothing to pay, or the member who invited them left the shop).
 */
async function payReferralOnPurchase({ friend, session }) {
  if (!friend?.referredBy || friend.referralPaidAt) return null;
  const marked = await LoyaltyAccount.findOneAndUpdate(
    { _id: friend._id, businessId: friend.businessId, referredBy: { $ne: null }, referralPaidAt: null },
    { $set: { referralPaidAt: new Date() } },
    { returnDocument: 'after', session }
  );
  if (!marked) return null; // already paid
  const points = marked.referralReward || 0;
  if (points < 1) return null;
  const key = String(marked._id);
  // The one-time key: a bonus for this friend can exist only once
  if (await PointBonus.exists({ businessId: marked.businessId, kind: 'referral', key }).session(session)) return null;
  const referrer = await LoyaltyAccount.findOneAndUpdate(
    { _id: marked.referredBy, businessId: marked.businessId },
    { $inc: { availablePoints: points, totalEarned: points } },
    { returnDocument: 'after', session }
  );
  if (!referrer) return null; // they left the shop: the link is closed, nothing to pay
  const [bonus] = await PointBonus.create(
    [{ businessId: marked.businessId, customerId: referrer.customerId, kind: 'referral', key, points, relatedCustomerId: marked.customerId }],
    { session }
  );
  return { bonus, referrer, points };
}

// One membership's referral picture: its code, who invited it, and the friends it brought
async function referralInfo(account) {
  // works with a plain membership or one whose businessId was populated (the wallet)
  const businessId = account.businessId?._id || account.businessId;
  const [invitedBy, friends] = await Promise.all([
    account.referredBy ? LoyaltyAccount.findOne({ _id: account.referredBy, businessId }).populate('customerId', 'name') : null,
    LoyaltyAccount.aggregate([
      { $match: { businessId, referredBy: account._id } },
      { $group: { _id: null, joined: { $sum: 1 }, paid: { $sum: { $cond: [{ $ifNull: ['$referralPaidAt', false] }, 1, 0] } }, earned: { $sum: { $cond: [{ $ifNull: ['$referralPaidAt', false] }, '$referralReward', 0] } } } },
    ]),
  ]);
  const f = friends[0] || { joined: 0, paid: 0, earned: 0 };
  return {
    code: formatCode(account.referralCode),
    invitedBy: account.referredBy ? { name: invitedBy?.customerId?.name || 'A former member', paidAt: account.referralPaidAt, reward: account.referralReward } : null,
    friends: { joined: f.joined, paid: f.paid, waiting: f.joined - f.paid, earned: f.earned },
  };
}

// The owner's numbers: friends who joined, paid and waiting, points given, and the members who invite most
async function referralStats(businessId) {
  const [[totals], top, [given]] = await Promise.all([
    LoyaltyAccount.aggregate([
      { $match: { businessId, referredBy: { $ne: null } } },
      { $group: { _id: null, joined: { $sum: 1 }, paid: { $sum: { $cond: [{ $ifNull: ['$referralPaidAt', false] }, 1, 0] } } } },
    ]),
    LoyaltyAccount.aggregate([
      { $match: { businessId, referredBy: { $ne: null } } },
      { $group: { _id: '$referredBy', joined: { $sum: 1 }, paid: { $sum: { $cond: [{ $ifNull: ['$referralPaidAt', false] }, 1, 0] } } } },
      { $sort: { paid: -1, joined: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'loyalty_accounts', localField: '_id', foreignField: '_id', as: 'member' } },
      { $unwind: '$member' },
      { $lookup: { from: 'customers', localField: 'member.customerId', foreignField: '_id', as: 'customer' } },
      { $unwind: '$customer' },
      { $project: { _id: 0, customerId: '$customer._id', name: '$customer.name', joined: 1, paid: 1 } },
    ]),
    PointBonus.aggregate([
      { $match: { businessId, kind: { $in: ['referral', 'referral_welcome'] } } },
      { $group: { _id: null, points: { $sum: '$points' } } },
    ]),
  ]);
  return {
    joined: totals?.joined || 0,
    paid: totals?.paid || 0,
    waiting: (totals?.joined || 0) - (totals?.paid || 0),
    pointsGiven: given?.points || 0,
    top,
  };
}

// Memberships created before referrals existed get a code (no-op once every membership has one)
async function backfillReferralCodes() {
  const missing = await LoyaltyAccount.find({ referralCode: { $in: [null, ''] } }, { _id: 1 }).lean();
  for (const { _id } of missing) {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await LoyaltyAccount.updateOne({ _id, referralCode: { $in: [null, ''] } }, { $set: { referralCode: generateCode() } });
        break;
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
    }
  }
  return missing.length;
}

module.exports = {
  firstName,
  validateReferralSettings,
  programmeOn,
  findReferrerForSignup,
  createMembership,
  payReferralOnPurchase,
  referralInfo,
  referralStats,
  backfillReferralCodes,
};
