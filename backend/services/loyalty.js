const mongoose = require('mongoose');
const { LoyaltyAccount, Transaction, Reward, Redemption } = require('../models');
const { AppError } = require('../middleware/errors');
const { toCents, calculatePoints } = require('./points');
const { generateCode } = require('./codes');
const { payReferralOnPurchase } = require('./referrals');

// Only accept a real ObjectId string. Blocks NoSQL injection such as {"$gt": ""}
// and missing ids (an undefined filter key would otherwise match ANY account).
function requireObjectId(value, label) {
  if (typeof value !== 'string' || !mongoose.isValidObjectId(value)) throw new AppError(400, `A valid ${label} is required`);
  return new mongoose.Types.ObjectId(value);
}

function requireRequestId(requestId) {
  if (typeof requestId !== 'string' || requestId.length < 8 || requestId.length > 100) {
    throw new AppError(400, 'requestId (8-100 characters, e.g. a UUID) is required');
  }
}

// PURCHASE: insert transaction + add points in ONE MongoDB transaction.
// Same requestId again -> returns the first result, no extra points.
async function recordPurchase({ business, customerId, amount, requestId, userId, branchId = null }) {
  requireRequestId(requestId);
  customerId = requireObjectId(customerId, 'customerId');
  const amountCents = toCents(amount);
  const pointsEarned = calculatePoints(amountCents, business.loyaltyRules);
  const businessId = business._id;

  const existing = await Transaction.findOne({ businessId, requestId });
  if (existing) return { transaction: existing, duplicate: true };

  try {
    let result;
    await mongoose.connection.transaction(async (session) => {
      const account = await LoyaltyAccount.findOneAndUpdate(
        { businessId, customerId }, // tenant-scoped: customer must belong to THIS business
        { $inc: { availablePoints: pointsEarned, totalEarned: pointsEarned } },
        { returnDocument: 'after', session }
      );
      if (!account) throw new AppError(404, 'Customer is not a member of this business');

      const [transaction] = await Transaction.create(
        [{ businessId, customerId, purchaseAmountCents: amountCents, pointsEarned, requestId, createdBy: userId, branchId }],
        { session }
      );
      // Referral: the friend's first purchase pays the member who invited them, in this same transaction
      const referral = await payReferralOnPurchase({ friend: account, session });
      result = { transaction, account, referral };
    });
    return { ...result, duplicate: false };
  } catch (err) {
    // Two identical requests at the same moment: the unique index stops the second one
    if (err.code === 11000) {
      const transaction = await Transaction.findOne({ businessId, requestId });
      return { transaction, duplicate: true };
    }
    throw err;
  }
}

// REDEMPTION: conditional atomic deduction ($gte) + redemption record in one transaction.
// source 'counter': staff redeemed it, so it is handed over (collected) at once.
// source 'portal': the customer redeemed it on their phone; staff confirm the code when they hand it over.
async function redeemReward({ businessId, customerId, rewardId, requestId, source = 'counter', userId = null, branchId = null }) {
  requireRequestId(requestId);
  customerId = requireObjectId(customerId, 'customerId');
  rewardId = requireObjectId(rewardId, 'rewardId');

  const existing = await Redemption.findOne({ businessId, requestId });
  if (existing) return { redemption: existing, duplicate: true };

  // A fresh code is drawn if the (very unlikely) code collision hits the unique index
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = generateCode();
    try {
      let result;
      await mongoose.connection.transaction(async (session) => {
        const reward = await Reward.findOne({ _id: rewardId, businessId }).session(session);
        if (!reward) throw new AppError(404, 'Reward not found');
        if (reward.status !== 'active') throw new AppError(400, 'This reward is inactive', 'REWARD_INACTIVE');

        // Only deducts if the balance is big enough -> balance can never go negative
        const account = await LoyaltyAccount.findOneAndUpdate(
          { businessId, customerId, availablePoints: { $gte: reward.requiredPoints } },
          { $inc: { availablePoints: -reward.requiredPoints, totalRedeemed: reward.requiredPoints } },
          { returnDocument: 'after', session }
        );
        if (!account) {
          const current = await LoyaltyAccount.findOne({ businessId, customerId }).session(session);
          if (!current) throw new AppError(404, 'Customer is not a member of this business');
          const short = reward.requiredPoints - current.availablePoints;
          throw new AppError(
            400,
            `${reward.name} needs ${reward.requiredPoints} points. The balance is ${current.availablePoints}, so ${short} more are needed.`,
            'INSUFFICIENT_POINTS'
          );
        }

        const collected = source === 'counter';
        const [redemption] = await Redemption.create(
          [
            {
              businessId,
              customerId,
              rewardId: reward._id,
              rewardName: reward.name,
              pointsUsed: reward.requiredPoints,
              requestId,
              code,
              source,
              collectedAt: collected ? new Date() : null,
              collectedBy: collected ? userId : null,
              branchId: collected ? branchId : null, // a phone redemption gets its branch when it is handed over
            },
          ],
          { session }
        );
        result = { redemption, account, reward };
      });
      return { ...result, duplicate: false };
    } catch (err) {
      if (err.code === 11000 && err.keyPattern?.code) continue; // code collision: draw again
      if (err.code === 11000) {
        const redemption = await Redemption.findOne({ businessId, requestId });
        return { redemption, duplicate: true };
      }
      throw err;
    }
  }
  throw new AppError(503, 'Could not create a redemption code. Please try again.');
}

module.exports = { recordPurchase, redeemReward, requireObjectId };
