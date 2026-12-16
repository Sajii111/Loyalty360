const { Transaction, Redemption } = require('../models');

// Every pipeline starts with $match on businessId -> tenant-scoped analytics.

// Pipeline 1: sales totals
async function salesTotals(businessId) {
  const [row] = await Transaction.aggregate([
    { $match: { businessId, status: 'Completed' } },
    {
      $group: {
        _id: null,
        totalSalesCents: { $sum: '$purchaseAmountCents' },
        purchaseCount: { $sum: 1 },
        averageSaleCents: { $avg: '$purchaseAmountCents' },
      },
    },
    { $project: { _id: 0, totalSalesCents: 1, purchaseCount: 1, averageSaleCents: { $round: ['$averageSaleCents', 0] } } },
  ]);
  return row || { totalSalesCents: 0, purchaseCount: 0, averageSaleCents: 0 };
}

// Pipeline 2: points issued (purchases + bonuses such as birthdays) vs redeemed, using $unionWith
async function pointsTotals(businessId) {
  const [row] = await Transaction.aggregate([
    { $match: { businessId, status: 'Completed' } },
    { $project: { issued: '$pointsEarned', redeemed: { $literal: 0 } } },
    {
      $unionWith: {
        coll: 'point_bonuses',
        pipeline: [{ $match: { businessId } }, { $project: { issued: '$points', redeemed: { $literal: 0 } } }],
      },
    },
    {
      $unionWith: {
        coll: 'redemptions',
        pipeline: [{ $match: { businessId } }, { $project: { issued: { $literal: 0 }, redeemed: '$pointsUsed' } }],
      },
    },
    { $group: { _id: null, pointsIssued: { $sum: '$issued' }, pointsRedeemed: { $sum: '$redeemed' } } },
    {
      $project: {
        _id: 0,
        pointsIssued: 1,
        pointsRedeemed: 1,
        outstandingPoints: { $subtract: ['$pointsIssued', '$pointsRedeemed'] },
      },
    },
  ]);
  return row || { pointsIssued: 0, pointsRedeemed: 0, outstandingPoints: 0 };
}

// Pipeline 3: top customers by total sales, joined with customer names ($lookup)
async function topCustomers(businessId, limit = 5) {
  return Transaction.aggregate([
    { $match: { businessId, status: 'Completed' } },
    {
      $group: {
        _id: '$customerId',
        totalSalesCents: { $sum: '$purchaseAmountCents' },
        totalPoints: { $sum: '$pointsEarned' },
        visits: { $sum: 1 },
      },
    },
    { $sort: { totalSalesCents: -1 } },
    // only people who are still members (a shop can remove a member; its history stays)
    {
      $lookup: {
        from: 'loyalty_accounts',
        let: { c: '$_id' },
        pipeline: [{ $match: { $expr: { $and: [{ $eq: ['$customerId', '$$c'] }, { $eq: ['$businessId', businessId] }] } } }, { $project: { totalEarned: 1 } }],
        as: 'member',
      },
    },
    { $match: { 'member.0': { $exists: true } } },
    { $limit: limit },
    { $lookup: { from: 'customers', localField: '_id', foreignField: '_id', as: 'customer' } },
    { $unwind: '$customer' },
    { $project: { _id: 0, customerId: '$_id', name: '$customer.name', totalSalesCents: 1, totalPoints: 1, visits: 1, totalEarned: { $first: '$member.totalEarned' } } },
  ]);
}

// Advanced (Premium): daily sales for the last 30 days
async function salesByDay(businessId, days = 30) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return Transaction.aggregate([
    { $match: { businessId, status: 'Completed', createdAt: { $gte: since } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Colombo' } },
        salesCents: { $sum: '$purchaseAmountCents' },
        points: { $sum: '$pointsEarned' },
        purchases: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, date: '$_id', salesCents: 1, points: 1, purchases: 1 } },
  ]);
}

// Advanced (Premium): most redeemed rewards
async function popularRewards(businessId) {
  return Redemption.aggregate([
    { $match: { businessId } },
    { $group: { _id: '$rewardId', name: { $first: '$rewardName' }, times: { $sum: 1 }, points: { $sum: '$pointsUsed' } } },
    { $sort: { times: -1 } },
    { $limit: 5 },
    { $project: { _id: 0, rewardId: '$_id', name: 1, times: 1, points: 1 } },
  ]);
}

module.exports = { salesTotals, pointsTotals, topCustomers, salesByDay, popularRewards };
