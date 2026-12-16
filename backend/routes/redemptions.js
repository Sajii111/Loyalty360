const express = require('express');
const { Redemption, Customer } = require('../models');
const { AppError } = require('../middleware/errors');
const { redeemReward, requireObjectId } = require('../services/loyalty');
const { notify } = require('../services/messaging');
const { formatCode, normaliseCode } = require('../services/codes');
const { workingBranch, reportBranch } = require('../services/branches');

const router = express.Router();

const present = (r) => {
  const o = r.toObject ? r.toObject() : r;
  return { ...o, code: formatCode(o.code) };
};

// Staff redeem at the counter: the reward is handed over at once (collected)
// Body: { customerId, rewardId, requestId, branchId? } - branchId only counts for owners (see workingBranch)
router.post('/', async (req, res) => {
  const { customerId, rewardId, requestId } = req.body;
  const branch = await workingBranch(req, req.body.branchId);
  const result = await redeemReward({ businessId: req.businessId, customerId, rewardId, requestId, source: 'counter', userId: req.user._id, branchId: branch._id });

  if (result.duplicate) {
    return res.status(200).json({ duplicate: true, redemption: present(result.redemption), message: 'Duplicate request ignored' });
  }

  const customer = await Customer.findById(result.redemption.customerId);
  const notification = await notify({
    business: req.business,
    account: result.account,
    customer,
    eventType: 'redemption',
    relatedId: result.redemption._id,
    data: { rewardName: result.reward.name, balance: result.account.availablePoints },
  });

  res.status(201).json({ redemption: present(result.redemption), balance: result.account.availablePoints, notification });
});

router.get('/', async (req, res) => {
  const filter = { businessId: req.businessId };
  if (req.query.customerId) filter.customerId = requireObjectId(String(req.query.customerId), 'customerId');
  if (req.query.waiting === '1') Object.assign(filter, { source: 'portal', collectedAt: null });
  else {
    const branchId = await reportBranch(req, req.query.branch);
    if (branchId) filter.branchId = branchId;
  }
  const redemptions = await Redemption.find(filter)
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('customerId', 'name phone')
    .populate('collectedBy', 'name')
    .populate('branchId', 'name');
  res.json({ redemptions: redemptions.map(present) });
});

// Look up a code a customer shows at the counter (only codes of THIS business are found)
router.get('/code/:code', async (req, res) => {
  const code = normaliseCode(req.params.code);
  if (!code) throw new AppError(400, 'A code has 6 letters and numbers, like K7Q-2MX.');
  const redemption = await Redemption.findOne({ businessId: req.businessId, code })
    .populate('customerId', 'name phone')
    .populate('collectedBy', 'name');
  if (!redemption) throw new AppError(404, `No reward with code ${formatCode(code)} at this shop. Check the code with the customer.`);
  res.json({ redemption: present(redemption) });
});

// Hand over a reward redeemed on the phone. Works once: a second scan says when it was collected.
// The branch that hands it over is recorded (the cashier's own; an owner may pick one with { branchId }).
router.post('/:id/collect', async (req, res) => {
  const id = requireObjectId(req.params.id, 'redemption id');
  const branch = await workingBranch(req, req.body?.branchId);
  const redemption = await Redemption.findOneAndUpdate(
    { _id: id, businessId: req.businessId, collectedAt: null },
    { $set: { collectedAt: new Date(), collectedBy: req.user._id, branchId: branch._id } },
    { returnDocument: 'after' }
  )
    .populate('customerId', 'name phone')
    .populate('collectedBy', 'name');
  if (!redemption) {
    const existing = await Redemption.findOne({ _id: id, businessId: req.businessId }).populate('collectedBy', 'name');
    if (!existing) throw new AppError(404, 'Redemption not found');
    const when = existing.collectedAt.toLocaleString('en-LK', { timeZone: 'Asia/Colombo', dateStyle: 'medium', timeStyle: 'short' });
    throw new AppError(409, `Already collected on ${when}${existing.collectedBy ? ` by ${existing.collectedBy.name}` : ''}. Do not hand it over again.`, 'ALREADY_COLLECTED');
  }
  res.json({ redemption: present(redemption) });
});

module.exports = router;
