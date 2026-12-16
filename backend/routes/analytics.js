const express = require('express');
const { LoyaltyAccount } = require('../models');
const analytics = require('../services/analytics');
const { getEntitlement } = require('../services/entitlement');
const { branchComparison, counterSummary, series, totals } = require('../services/reports');
const { PERIODS, periodRange } = require('../services/periods');
const { reportBranch } = require('../services/branches');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// Always computed live from MongoDB aggregation pipelines (no hardcoded numbers)
router.get('/summary', async (req, res) => {
  const { premium } = await getEntitlement(req.businessId);
  const [sales, points, topCustomers, customerCount] = await Promise.all([
    analytics.salesTotals(req.businessId),
    analytics.pointsTotals(req.businessId),
    analytics.topCustomers(req.businessId),
    LoyaltyAccount.countDocuments({ businessId: req.businessId }),
  ]);

  const out = { sales, points, topCustomers, customerCount, advanced: null, generatedAt: new Date() };
  if (premium) {
    const [salesByDay, popularRewards] = await Promise.all([
      analytics.salesByDay(req.businessId),
      analytics.popularRewards(req.businessId),
    ]);
    out.advanced = { salesByDay, popularRewards };
  }
  res.json(out);
});

// The counter view for cashiers (and owners): today's figures, their own shift, recent activity
// and rewards customers redeemed on their phones that are waiting to be handed over
// The shop's own figures for a period (today, 7d, 30d, all), with the period before for comparison
// and a zero-filled series. Free plans get the figures; the series is Premium, like the daily charts.
// ?branch=<id> narrows to one branch: owners may pick any branch of THEIR business (checked on the server);
// a cashier always sees their own branch.
router.get('/overview', async (req, res) => {
  const period = PERIODS.includes(req.query.period) ? req.query.period : '30d';
  const range = periodRange(period);
  const branchId = await reportBranch(req, req.query.branch);
  const scope = branchId ? { businessId: req.businessId, branchId } : { businessId: req.businessId };
  const { premium } = await getEntitlement(req.businessId);
  const [now, before, chart] = await Promise.all([totals(scope, range), range.prev ? totals(scope, range.prev) : null, premium ? series(scope, range) : null]);
  res.json({ period: range.period, unit: range.unit, branchId, totals: now, previous: before, series: chart, premium });
});

// Owner: every branch side by side for the period (sales, purchases, average sale, points, members, team)
router.get('/branches', requireRole('owner'), async (req, res) => {
  const period = PERIODS.includes(req.query.period) ? req.query.period : '30d';
  const range = periodRange(period);
  res.json({ period: range.period, branches: await branchComparison(req.businessId, range) });
});

router.get('/counter', async (req, res) => {
  const branchId = await reportBranch(req, req.query.branch);
  res.json(await counterSummary(req.business, req.user, branchId));
});

module.exports = router;
