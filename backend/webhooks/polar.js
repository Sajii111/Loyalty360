const mongoose = require('mongoose');
const { webhooks } = require('@polar-sh/sdk/2026-10');
const config = require('../config');
const { Business, Subscription, Payment, WebhookEvent } = require('../models');

// Find which business a Polar object belongs to.
// Order of trust: our own existing mapping -> checkout metadata -> external customer id
async function resolveBusinessId({ subscriptionId, metadata, customer }) {
  if (subscriptionId) {
    const existing = await Subscription.findOne({ polarSubscriptionId: subscriptionId });
    if (existing) return existing.businessId;
  }
  const candidate = metadata?.businessId || customer?.external_id;
  if (candidate && mongoose.isValidObjectId(candidate) && (await Business.exists({ _id: candidate }))) {
    return new mongoose.Types.ObjectId(String(candidate));
  }
  return null;
}

async function syncSubscription(data, eventType) {
  const businessId = await resolveBusinessId({ subscriptionId: data.id, metadata: data.metadata, customer: data.customer });
  if (!businessId) return { ignored: 'business not found' };

  // revoked = access removed immediately. Otherwise copy Polar's status as-is.
  // "subscription.created" may still be "incomplete" -> no premium until status is active.
  const status = eventType === 'subscription.revoked' ? 'revoked' : data.status;

  await Subscription.findOneAndUpdate(
    { businessId },
    {
      $set: {
        plan: 'premium',
        status,
        polarSubscriptionId: data.id,
        polarCustomerId: data.customer_id,
        periodEnd: data.current_period_end ? new Date(data.current_period_end) : null,
        cancelAtPeriodEnd: Boolean(data.cancel_at_period_end),
      },
    },
    { upsert: true, returnDocument: 'after' }
  );
  return { businessId };
}

async function recordPayment(data) {
  const businessId = await resolveBusinessId({
    subscriptionId: data.subscription_id,
    metadata: data.metadata,
    customer: data.customer,
  });
  if (!businessId) return { ignored: 'business not found' };

  // $setOnInsert + unique polarOrderId -> the same order is stored only once
  await Payment.updateOne(
    { polarOrderId: data.id },
    {
      $setOnInsert: {
        businessId,
        polarOrderId: data.id,
        polarSubscriptionId: data.subscription_id,
        amount: data.total_amount,
        currency: data.currency,
        status: 'paid',
      },
    },
    { upsert: true }
  );
  return { businessId };
}

const handlers = {
  'subscription.created': syncSubscription,
  'subscription.active': syncSubscription,
  'subscription.updated': syncSubscription,
  'subscription.uncanceled': syncSubscription,
  'subscription.canceled': syncSubscription, // usually still active until period end
  'subscription.revoked': syncSubscription,
  'order.paid': (data) => recordPayment(data),
};

// Express handler. MUST be mounted with express.raw() so the signature can be checked on the raw body.
async function polarWebhook(req, res) {
  const headers = {
    'webhook-id': req.header('webhook-id') ?? '',
    'webhook-timestamp': req.header('webhook-timestamp') ?? '',
    'webhook-signature': req.header('webhook-signature') ?? '',
  };

  let event;
  try {
    event = await webhooks.validateEvent(req.body, headers, config.polar.webhookSecret);
  } catch (err) {
    if (err instanceof webhooks.PolarWebhookVerificationError) {
      return res.status(403).json({ error: 'Invalid webhook signature' });
    }
    if (err instanceof webhooks.PolarWebhookUnknownTypeError) {
      return res.status(202).json({ ignored: 'unsupported event type' });
    }
    return res.status(400).json({ error: 'Invalid webhook payload' });
  }

  const providerEventId = headers['webhook-id'];
  if (await WebhookEvent.exists({ provider: 'polar', providerEventId })) {
    return res.status(200).json({ duplicate: true }); // already processed: do nothing
  }

  const handler = handlers[event.type];
  if (!handler) return res.status(202).json({ ignored: event.type });

  const result = await handler(event.data, event.type);
  try {
    await WebhookEvent.create({
      provider: 'polar',
      providerEventId,
      eventType: event.type,
      businessId: result?.businessId || null,
    });
  } catch (err) {
    if (err.code !== 11000) throw err; // parallel duplicate delivery, already recorded
  }
  res.status(200).json({ received: true, ...result });
}

module.exports = { polarWebhook, handlers };
