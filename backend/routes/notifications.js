const express = require('express');
const { Notification } = require('../models');
const { AppError } = require('../middleware/errors');
const { requireObjectId } = require('../services/loyalty');
const messaging = require('../services/messaging');

const router = express.Router();

async function findOwn(req) {
  const n = await Notification.findOne({ _id: requireObjectId(req.params.id, 'notification id'), businessId: req.businessId });
  if (!n) throw new AppError(404, 'Notification not found');
  return n;
}

router.get('/', async (req, res) => {
  const notifications = await Notification.find({ businessId: req.businessId })
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('customerId', 'name');
  res.json({ notifications });
});

router.post('/:id/retry', async (req, res) => {
  const n = await findOwn(req);
  if (n.status !== 'failed') throw new AppError(400, 'Only failed notifications can be retried');
  res.json({ notification: await messaging.retry(n) });
});

router.post('/:id/refresh', async (req, res) => {
  const n = await findOwn(req);
  res.json({ notification: await messaging.refreshStatus(n) });
});

module.exports = router;
