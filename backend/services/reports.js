const { Business, Customer, LoyaltyAccount, Redemption, Subscription, Transaction, User } = require('../models');
const { isPremium } = require('./entitlement');
const { bucketKey, bucketStarts, createdIn, periodRange } = require('./periods');
const { formatCode } = require('./codes');

// Totals for one period. `scope` narrows to one business ({ businessId }) or is {} for the whole platform.
async function totals(scope, range) {
  const when = createdIn(range);
  const [[tx], [rd], newMembers] = await Promise.all([
    Transaction.aggregate([
      { $match: { ...scope, status: 'Completed', ...when } },
      { $group: { _id: null, salesCents: { $sum: '$purchaseAmountCents' }, purchases: { $sum: 1 }, pointsIssued: { $sum: '$pointsEarned' } } },
    ]),
    Redemption.aggregate([
      { $match: { ...scope, ...when } },
      { $group: { _id: null, pointsRedeemed: { $sum: '$pointsUsed' }, redemptions: { $sum: 1 } } },
    ]),
    LoyaltyAccount.countDocuments({ ...scope, ...when }),
  ]);
  return {
    salesCents: tx?.salesCents || 0,
    purchases: tx?.purchases || 0,
    pointsIssued: tx?.pointsIssued || 0,
    pointsRedeemed: rd?.pointsRedeemed || 0,
    redemptions: rd?.redemptions || 0,
    newMembers,
  };
}

// Sales, points issued and points redeemed per hour, day or month ($dateTrunc in Sri Lanka time)
async function series(scope, range) {
  const key = bucketKey(range.unit);
  const when = createdIn(range);
  const [tx, rd, first] = await Promise.all([
    Transaction.aggregate([
      { $match: { ...scope, status: 'Completed', ...when } },
      { $group: { _id: key, salesCents: { $sum: '$purchaseAmountCents' }, purchases: { $sum: 1 }, pointsIssued: { $sum: '$pointsEarned' } } },
    ]),
    Redemption.aggregate([
      { $match: { ...scope, ...when } },
      { $group: { _id: key, pointsRedeemed: { $sum: '$pointsUsed' }, redemptions: { $sum: 1 } } },
    ]),
    range.unit === 'month' ? Transaction.findOne(scope).sort({ createdAt: 1 }).select('createdAt') : null,
  ]);
  const rows = new Map(
    bucketStarts(range, first?.createdAt).map((d) => [
      d.getTime(),
      { bucket: d.toISOString(), salesCents: 0, purchases: 0, pointsIssued: 0, pointsRedeemed: 0, redemptions: 0 },
    ])
  );
  for (const r of tx) {
    const row = rows.get(new Date(r._id).getTime());
    if (row) Object.assign(row, { salesCents: r.salesCents, purchases: r.purchases, pointsIssued: r.pointsIssued });
  }
  for (const r of rd) {
    const row = rows.get(new Date(r._id).getTime());
    if (row) Object.assign(row, { pointsRedeemed: r.pointsRedeemed, redemptions: r.redemptions });
  }
  return [...rows.values()];
}

// Businesses ranked by sales in the period, with points issued and redeemed
async function topBusinesses(range, limit = 6) {
  const when = createdIn(range);
  const [sales, redeemed] = await Promise.all([
    Transaction.aggregate([
      { $match: { status: 'Completed', ...when } },
      { $group: { _id: '$businessId', salesCents: { $sum: '$purchaseAmountCents' }, purchases: { $sum: 1 }, pointsIssued: { $sum: '$pointsEarned' } } },
      { $sort: { salesCents: -1 } },
      { $limit: limit },
      { $lookup: { from: 'businesses', localField: '_id', foreignField: '_id', as: 'business' } },
      { $unwind: '$business' },
      { $project: { _id: 0, businessId: '$_id', name: '$business.name', category: '$business.category', status: '$business.status', salesCents: 1, purchases: 1, pointsIssued: 1 } },
    ]),
    Redemption.aggregate([{ $match: when }, { $group: { _id: '$businessId', pointsRedeemed: { $sum: '$pointsUsed' } } }]),
  ]);
  const byId = new Map(redeemed.map((r) => [String(r._id), r.pointsRedeemed]));
  return sales.map((s) => ({ ...s, pointsRedeemed: byId.get(String(s.businessId)) || 0 }));
}

// Platform admin overview: everything the admin dashboard needs in one request
async function platformOverview(period) {
  const range = periodRange(period);
  const [current, previous, chart, top, businesses, subscriptions, roleCounts, customers, recent] = await Promise.all([
    totals({}, range),
    range.prev ? totals({}, range.prev) : null,
    series({}, range),
    topBusinesses(range),
    Business.find().select('status'),
    Subscription.find().select('plan status periodEnd cancelAtPeriodEnd'),
    User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
    Customer.countDocuments({ deletedAt: null }),
    Business.aggregate([
      { $sort: { createdAt: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'users', let: { bid: '$_id' }, pipeline: [{ $match: { $expr: { $and: [{ $eq: ['$businessId', '$$bid'] }, { $eq: ['$role', 'owner'] }] } } }, { $limit: 1 }], as: 'owner' } },
      { $project: { name: 1, category: 1, status: 1, createdAt: 1, ownerEmail: { $first: '$owner.email' } } },
    ]),
  ]);
  const premium = subscriptions.filter(isPremium);
  const users = Object.fromEntries(roleCounts.map((r) => [r._id, r.n]));
  return {
    period: range.period,
    unit: range.unit,
    from: range.from,
    to: range.to,
    totals: current,
    previous,
    series: chart,
    topBusinesses: top,
    recentBusinesses: recent,
    counts: {
      businesses: businesses.length,
      activeBusinesses: businesses.filter((b) => b.status === 'active').length,
      premium: premium.length,
      canceling: premium.filter((s) => s.cancelAtPeriodEnd).length,
      customers,
      users,
    },
    generatedAt: new Date(),
  };
}

// The cashier's counter: today's figures, their own shift, recent activity and rewards waiting to be collected
async function counterSummary(business, user) {
  const businessId = business._id;
  const today = periodRange('today');
  const [now, yesterday, chart, mine, recentTx, recentRd, waiting] = await Promise.all([
    totals({ businessId }, today),
    totals({ businessId }, today.prev),
    series({ businessId }, today),
    Transaction.aggregate([
      { $match: { businessId, createdBy: user._id, ...createdIn(today) } },
      { $group: { _id: null, salesCents: { $sum: '$purchaseAmountCents' }, purchases: { $sum: 1 }, pointsIssued: { $sum: '$pointsEarned' } } },
    ]),
    Transaction.find({ businessId }).sort({ createdAt: -1 }).limit(8).populate('customerId', 'name').populate('createdBy', 'name'),
    Redemption.find({ businessId }).sort({ createdAt: -1 }).limit(8).populate('customerId', 'name'),
    Redemption.find({ businessId, source: 'portal', collectedAt: null }).sort({ createdAt: -1 }).limit(10).populate('customerId', 'name phone'),
  ]);
  const activity = [
    ...recentTx.map((t) => ({
      type: 'purchase',
      id: t._id,
      at: t.createdAt,
      customerName: t.customerId?.name || 'Deleted customer',
      customerId: t.customerId?._id || null,
      amountCents: t.purchaseAmountCents,
      points: t.pointsEarned,
      by: t.createdBy?.name || null,
    })),
    ...recentRd.map((r) => ({
      type: 'redemption',
      id: r._id,
      at: r.createdAt,
      customerName: r.customerId?.name || 'Deleted customer',
      customerId: r.customerId?._id || null,
      rewardName: r.rewardName,
      points: r.pointsUsed,
      code: formatCode(r.code),
      source: r.source,
      collectedAt: r.collectedAt,
    })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 10);
  return {
    today: now,
    yesterday,
    hourly: chart,
    mine: mine[0] ? { salesCents: mine[0].salesCents, purchases: mine[0].purchases, pointsIssued: mine[0].pointsIssued } : { salesCents: 0, purchases: 0, pointsIssued: 0 },
    activity,
    waiting: waiting.map((r) => ({
      id: r._id,
      code: formatCode(r.code),
      rewardName: r.rewardName,
      points: r.pointsUsed,
      customerName: r.customerId?.name || 'Deleted customer',
      at: r.createdAt,
    })),
    generatedAt: new Date(),
  };
}

module.exports = { totals, series, topBusinesses, platformOverview, counterSummary };
