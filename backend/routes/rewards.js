const express = require('express');
const { Reward, Redemption } = require('../models');
const { requireRole } = require('../middleware/auth');
const { AppError } = require('../middleware/errors');
const { requireObjectId } = require('../services/loyalty');

const router = express.Router();

function parseReward(body) {
  const requiredPoints = Number(body.requiredPoints);
  if (!body.name) throw new AppError(400, 'Reward name is required');
  if (!Number.isInteger(requiredPoints) || requiredPoints < 1) throw new AppError(400, 'requiredPoints must be a whole number >= 1');
  return { name: body.name, description: body.description || '', requiredPoints };
}

async function findOwn(req) {
  const reward = await Reward.findOne({ _id: requireObjectId(req.params.id, 'reward id'), businessId: req.businessId });
  if (!reward) throw new AppError(404, 'Reward not found');
  return reward;
}

// Each reward comes with how many times it has been redeemed at this shop (redeemedCount)
router.get('/', async (req, res) => {
  const filter = { businessId: req.businessId };
  if (req.query.status) filter.status = req.query.status;
  const [rewards, counts] = await Promise.all([
    Reward.find(filter).sort({ requiredPoints: 1 }),
    Redemption.aggregate([{ $match: { businessId: req.businessId } }, { $group: { _id: '$rewardId', count: { $sum: 1 } } }]),
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.count]));
  res.json({ rewards: rewards.map((r) => ({ ...r.toObject(), redeemedCount: byId.get(String(r._id)) || 0 })) });
});

router.post('/', requireRole('owner'), async (req, res) => {
  const reward = await Reward.create({ ...parseReward(req.body), businessId: req.businessId });
  res.status(201).json({ reward });
});

router.put('/:id', requireRole('owner'), async (req, res) => {
  const reward = await findOwn(req);
  Object.assign(reward, parseReward(req.body));
  await reward.save();
  res.json({ reward });
});

router.patch('/:id/status', requireRole('owner'), async (req, res) => {
  const { status } = req.body;
  if (!['active', 'inactive'].includes(status)) throw new AppError(400, 'status must be active or inactive');
  const reward = await findOwn(req);
  reward.status = status;
  await reward.save();
  res.json({ reward });
});

// Delete is only allowed for rewards that were never redeemed (keeps history consistent)
router.delete('/:id', requireRole('owner'), async (req, res) => {
  const reward = await findOwn(req);
  if (await Redemption.exists({ businessId: req.businessId, rewardId: reward._id })) {
    throw new AppError(409, 'This reward has been redeemed before. Deactivate it instead of deleting.');
  }
  await reward.deleteOne();
  res.json({ deleted: true });
});

module.exports = router;
