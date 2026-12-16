const { Branch, Business, Customer, LoyaltyAccount, PointBonus, Redemption, Subscription, Transaction, User } = require('../models');
const { isPremium } = require('./entitlement');
const { bucketKey, bucketStarts, createdIn, periodRange } = require('./periods');
const { formatCode } = require('./codes');

// A report scope: {} (whole platform), { businessId } (one shop) or { businessId, branchId } (one branch).
// Members record the branch they joined at (joinedBranchId). Bonus points (birthdays) belong to the
// whole shop, not to a branch, so a one-branch report leaves them out.
function scopes(scope) {
  const { branchId, ...base } = scope;
  return {
    sales: branchId ? { ...base, branchId } : base,
    members: branchId ? { ...base, joinedBranchId: branchId } : base,
    bonuses: branchId ? null : base,
  };
}

// Totals for one period. Points issued = purchase points + bonus points (bonusPoints shows the bonus part);
// sales count purchases only, so a birthday bonus never shows up as money taken.
async function totals(scope, range) {
  const when = createdIn(range);
  const s = scopes(scope);
  const [[tx], [rd], newMembers, [bonus]] = await Promise.all([
    Transaction.aggregate([
      { $match: { ...s.sales, status: 'Completed', ...when } },
      { $group: { _id: null, salesCents: { $sum: '$purchaseAmountCents' }, purchases: { $sum: 1 }, pointsIssued: { $sum: '$pointsEarned' } } },
    ]),
    Redemption.aggregate([
      { $match: { ...s.sales, ...when } },
      { $group: { _id: null, pointsRedeemed: { $sum: '$pointsUsed' }, redemptions: { $sum: 1 } } },
    ]),
    LoyaltyAccount.countDocuments({ ...s.members, ...when }),
    s.bonuses ? PointBonus.aggregate([{ $match: { ...s.bonuses, ...when } }, { $group: { _id: null, points: { $sum: '$points' }, count: { $sum: 1 } } }]) : [],
  ]);
  return {
    salesCents: tx?.salesCents || 0,
    purchases: tx?.purchases || 0,
    pointsIssued: (tx?.pointsIssued || 0) + (bonus?.points || 0),
    bonusPoints: bonus?.points || 0,
    bonuses: bonus?.count || 0,
    pointsRedeemed: rd?.pointsRedeemed || 0,
    redemptions: rd?.redemptions || 0,
    newMembers,
  };
}

// Sales, points issued and points redeemed per hour, day or month ($dateTrunc in Sri Lanka time)
async function series(scope, range) {
  const key = bucketKey(range.unit);
  const when = createdIn(range);
  const s = scopes(scope);
  const [tx, rd, first, bonus] = await Promise.all([
    Transaction.aggregate([
      { $match: { ...s.sales, status: 'Completed', ...when } },
      { $group: { _id: key, salesCents: { $sum: '$purchaseAmountCents' }, purchases: { $sum: 1 }, pointsIssued: { $sum: '$pointsEarned' } } },
    ]),
    Redemption.aggregate([
      { $match: { ...s.sales, ...when } },
      { $group: { _id: key, pointsRedeemed: { $sum: '$pointsUsed' }, redemptions: { $sum: 1 } } },
    ]),
    range.unit === 'month' ? Transaction.findOne(s.sales).sort({ createdAt: 1 }).select('createdAt') : null,
    s.bonuses ? PointBonus.aggregate([{ $match: { ...s.bonuses, ...when } }, { $group: { _id: key, points: { $sum: '$points' } } }]) : [],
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
  for (const r of bonus) {
    const row = rows.get(new Date(r._id).getTime());
    if (row) row.pointsIssued += r.points;
  }
  return [...rows.values()];
}

/**
 * Every branch of one business side by side for a period: sales, purchases, average sale, points,
 * rewards handed over, new members, cashiers, and the change in sales against the period before.
 * Branches with no activity get zeros, so a quiet branch still shows up.
 */
async function branchComparison(businessId, range) {
  const when = createdIn(range);
  const prevWhen = range.prev ? createdIn(range.prev) : null;
  const byBranch = (Model, match, group) => Model.aggregate([{ $match: { businessId, ...match } }, { $group: { _id: '$branchId', ...group } }]);
  const [branches, tx, before, rd, joined, team] = await Promise.all([
    Branch.find({ businessId }).sort({ createdAt: 1 }).lean(),
    byBranch(Transaction, { status: 'Completed', ...when }, { salesCents: { $sum: '$purchaseAmountCents' }, purchases: { $sum: 1 }, pointsIssued: { $sum: '$pointsEarned' } }),
    prevWhen ? byBranch(Transaction, { status: 'Completed', ...prevWhen }, { salesCents: { $sum: '$purchaseAmountCents' } }) : [],
    byBranch(Redemption, { branchId: { $ne: null }, ...when }, { pointsRedeemed: { $sum: '$pointsUsed' }, redemptions: { $sum: 1 } }),
    LoyaltyAccount.aggregate([{ $match: { businessId, ...when } }, { $group: { _id: '$joinedBranchId', n: { $sum: 1 } } }]),
    User.aggregate([{ $match: { businessId, role: 'cashier' } }, { $group: { _id: '$branchId', n: { $sum: 1 } } }]),
  ]);
  const map = (rows) => new Map(rows.map((r) => [String(r._id), r]));
  const [t, b, r, j, c] = [map(tx), map(before), map(rd), map(joined), map(team)];
  const total = tx.reduce((sum, row) => sum + row.salesCents, 0);
  return branches
    .map((br) => {
      const id = String(br._id);
      const sales = t.get(id)?.salesCents || 0;
      const purchases = t.get(id)?.purchases || 0;
      return {
        branchId: br._id,
        name: br.name,
        status: br.status,
        salesCents: sales,
        previousSalesCents: range.prev ? b.get(id)?.salesCents || 0 : null,
        purchases,
        averageSaleCents: purchases ? Math.round(sales / purchases) : 0,
        pointsIssued: t.get(id)?.pointsIssued || 0,
        pointsRedeemed: r.get(id)?.pointsRedeemed || 0,
        redemptions: r.get(id)?.redemptions || 0,
        newMembers: j.get(id)?.n || 0,
        cashiers: c.get(id)?.n || 0,
        share: total ? Math.round((sales / total) * 1000) / 1000 : 0,
      };
    })
    .sort((x, y) => y.salesCents - x.salesCents || (x.status === 'active' ? -1 : 1));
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

// The cashier's counter: today's figures, their own shift, recent activity and rewards waiting to be collected.
// branchId narrows the figures and activity to one branch (a cashier's own branch). Rewards redeemed on a phone
// and not yet handed over are listed for every branch: the customer may collect at any of them.
async function counterSummary(business, user, branchId = null) {
  const businessId = business._id;
  const scope = branchId ? { businessId, branchId } : { businessId };
  const today = periodRange('today');
  const [now, yesterday, chart, mine, recentTx, recentRd, waiting] = await Promise.all([
    totals(scope, today),
    totals(scope, today.prev),
    series(scope, today),
    Transaction.aggregate([
      { $match: { businessId, createdBy: user._id, ...createdIn(today) } },
      { $group: { _id: null, salesCents: { $sum: '$purchaseAmountCents' }, purchases: { $sum: 1 }, pointsIssued: { $sum: '$pointsEarned' } } },
    ]),
    Transaction.find(scope).sort({ createdAt: -1 }).limit(8).populate('customerId', 'name').populate('createdBy', 'name').populate('branchId', 'name'),
    Redemption.find(branchId ? { businessId, $or: [{ branchId }, { branchId: null }] } : scope).sort({ createdAt: -1 }).limit(8).populate('customerId', 'name').populate('branchId', 'name'),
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
      branch: t.branchId?.name || null,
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
      branch: r.branchId?.name || null,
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

module.exports = { totals, series, branchComparison, topBusinesses, platformOverview, counterSummary };
