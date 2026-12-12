// Verifies Polar webhook signature handling WITHOUT a database (models are mocked).
const crypto = require('crypto');

jest.mock('../models', () => {
  const store = { events: new Set(), subs: [], payments: [] };
  return {
    __store: store,
    WebhookEvent: {
      exists: jest.fn(async (q) => store.events.has(q.providerEventId)),
      create: jest.fn(async (doc) => store.events.add(doc.providerEventId)),
    },
    Subscription: {
      findOne: jest.fn(async () => null),
      findOneAndUpdate: jest.fn(async (q, u) => store.subs.push(u.$set)),
    },
    Payment: { updateOne: jest.fn(async (q) => store.payments.push(q.polarOrderId)) },
    Business: { exists: jest.fn(async () => true) },
    Notification: {},
    User: {},
  };
});

const request = require('supertest');
const app = require('../app');
const models = require('../models');

const key = Buffer.from(process.env.POLAR_WEBHOOK_SECRET.replace('whsec_', ''), 'base64');
const BUSINESS_ID = '665f1c2b9a1e4b0012345678';

function signed(event, id = `msg_${crypto.randomUUID()}`) {
  const body = JSON.stringify(event);
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64');
  return { body, headers: { 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': `v1,${sig}`, 'content-type': 'application/json' } };
}

const subscriptionActive = {
  type: 'subscription.active',
  timestamp: new Date().toISOString(),
  data: {
    id: 'sub_123', status: 'active', customer_id: 'cus_1', cancel_at_period_end: false,
    current_period_end: new Date(Date.now() + 30 * 864e5).toISOString(),
    metadata: { businessId: BUSINESS_ID }, customer: { external_id: BUSINESS_ID },
  },
};

describe('POST /api/webhooks/polar', () => {
  test('rejects an invalid signature and grants nothing', async () => {
    const { body, headers } = signed(subscriptionActive);
    const res = await request(app).post('/api/webhooks/polar').set({ ...headers, 'webhook-signature': 'v1,forged' }).send(body);
    expect(res.status).toBe(403);
    expect(models.Subscription.findOneAndUpdate).not.toHaveBeenCalled();
  });

  test('rejects a tampered body', async () => {
    const { headers } = signed(subscriptionActive);
    const tampered = JSON.stringify({ ...subscriptionActive, data: { ...subscriptionActive.data, status: 'active', id: 'sub_hacker' } });
    const res = await request(app).post('/api/webhooks/polar').set(headers).send(tampered);
    expect(res.status).toBe(403);
  });

  test('a verified subscription.active updates the subscription', async () => {
    const { body, headers } = signed(subscriptionActive);
    const res = await request(app).post('/api/webhooks/polar').set(headers).send(body);
    expect(res.status).toBe(200);
    expect(models.__store.subs.at(-1)).toMatchObject({ plan: 'premium', status: 'active', polarSubscriptionId: 'sub_123' });
  });

  test('the same webhook delivered twice is processed once', async () => {
    const order = { type: 'order.paid', timestamp: new Date().toISOString(), data: { id: 'ord_1', total_amount: 999, currency: 'usd', subscription_id: 'sub_123', metadata: { businessId: BUSINESS_ID } } };
    const first = signed(order, 'msg_duplicate');
    await request(app).post('/api/webhooks/polar').set(first.headers).send(first.body);
    const again = signed(order, 'msg_duplicate');
    const res = await request(app).post('/api/webhooks/polar').set(again.headers).send(again.body);
    expect(res.body.duplicate).toBe(true);
    expect(models.__store.payments.filter((id) => id === 'ord_1')).toHaveLength(1);
  });
});

describe('Protected routes', () => {
  test('business API without a token returns 401', async () => {
    const res = await request(app).get('/api/customers');
    expect(res.status).toBe(401);
  });
});
