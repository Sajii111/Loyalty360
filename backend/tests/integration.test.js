/*
 * Full flow tests against a REAL MongoDB (transactions need a replica set, e.g. Atlas).
 * Uses a separate test database. Run:  MONGODB_URI_TEST="mongodb+srv://.../loyalty360_test" npm test
 * Skipped automatically when MONGODB_URI_TEST is not set.
 */
const request = require('supertest');
const mongoose = require('mongoose');

const uri = process.env.MONGODB_URI_TEST;
const maybe = uri ? describe : describe.skip;

maybe('Loyalty360 API (integration)', () => {
  let app;
  const a = {}; // business A context
  const b = {}; // business B context
  const rid = () => `req-${Math.random().toString(36).slice(2)}-${Date.now()}`;

  beforeAll(async () => {
    const { connectDB } = require('../db');
    await connectDB(uri);
    await mongoose.connection.db.dropDatabase();
    await connectDB(uri); // rebuild indexes
    app = require('../app');

    for (const [ctx, name, email] of [[a, 'ABC Supermarket', 'a@test.lk'], [b, 'Royal Restaurant', 'b@test.lk']]) {
      const res = await request(app).post('/api/auth/register-business')
        .send({ businessName: name, name: 'Owner', email, password: 'Password123!', purchaseAmount: 100, points: 1 });
      ctx.token = `Bearer ${res.body.token}`;
    }
    const c = await request(app).post('/api/customers').set('Authorization', a.token).send({ name: 'Nimali', phone: '+94770000001' });
    a.customerId = c.body.customer._id;
    const r = await request(app).post('/api/rewards').set('Authorization', a.token).send({ name: 'Free coffee', requiredPoints: 100 });
    a.rewardId = r.body.reward._id;
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
  });

  test('two businesses are independent tenants', async () => {
    const res = await request(app).get('/api/customers').set('Authorization', b.token);
    expect(res.body.customers).toHaveLength(0);
  });

  test('business B cannot read business A customer by changing the id in the URL', async () => {
    const res = await request(app).get(`/api/customers/${a.customerId}`).set('Authorization', b.token);
    expect(res.status).toBe(404);
  });

  test('business B cannot record a purchase for business A customer', async () => {
    const res = await request(app).post('/api/purchases').set('Authorization', b.token).send({ customerId: a.customerId, amount: 5000, requestId: rid() });
    expect(res.status).toBe(404);
  });

  test('Rs. 5,000 at 1 point per Rs. 100 awards 50 points', async () => {
    const res = await request(app).post('/api/purchases').set('Authorization', a.token).send({ customerId: a.customerId, amount: 5000, requestId: rid() });
    expect(res.status).toBe(201);
    expect(res.body.transaction.pointsEarned).toBe(50);
    expect(res.body.balance).toBe(50);
  });

  test('duplicate purchase request gives no duplicate points', async () => {
    const requestId = rid();
    await request(app).post('/api/purchases').set('Authorization', a.token).send({ customerId: a.customerId, amount: 5000, requestId });
    const again = await request(app).post('/api/purchases').set('Authorization', a.token).send({ customerId: a.customerId, amount: 5000, requestId });
    expect(again.body.duplicate).toBe(true);
    const detail = await request(app).get(`/api/customers/${a.customerId}`).set('Authorization', a.token);
    expect(detail.body.account.availablePoints).toBe(100);
  });

  test('negative purchase amount is rejected', async () => {
    const res = await request(app).post('/api/purchases').set('Authorization', a.token).send({ customerId: a.customerId, amount: -100, requestId: rid() });
    expect(res.status).toBe(400);
  });

  test('valid redemption updates balance and history', async () => {
    const res = await request(app).post('/api/redemptions').set('Authorization', a.token).send({ customerId: a.customerId, rewardId: a.rewardId, requestId: rid() });
    expect(res.status).toBe(201);
    expect(res.body.balance).toBe(0);
  });

  test('insufficient points is rejected without changing the balance', async () => {
    const res = await request(app).post('/api/redemptions').set('Authorization', a.token).send({ customerId: a.customerId, rewardId: a.rewardId, requestId: rid() });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INSUFFICIENT_POINTS');
    const detail = await request(app).get(`/api/customers/${a.customerId}`).set('Authorization', a.token);
    expect(detail.body.account.availablePoints).toBe(0);
  });

  test('inactive reward is rejected', async () => {
    await request(app).post('/api/purchases').set('Authorization', a.token).send({ customerId: a.customerId, amount: 20000, requestId: rid() });
    await request(app).patch(`/api/rewards/${a.rewardId}/status`).set('Authorization', a.token).send({ status: 'inactive' });
    const res = await request(app).post('/api/redemptions').set('Authorization', a.token).send({ customerId: a.customerId, rewardId: a.rewardId, requestId: rid() });
    expect(res.body.code).toBe('REWARD_INACTIVE');
  });

  test('duplicate loyalty account is prevented by the unique index', async () => {
    const res = await request(app).post('/api/customers').set('Authorization', a.token).send({ name: 'Nimali', phone: '+94770000001' });
    expect(res.status).toBe(409);
  });

  test('analytics come from live aggregation', async () => {
    const res = await request(app).get('/api/analytics/summary').set('Authorization', a.token);
    expect(res.body.sales.totalSalesCents).toBe(5000 * 100 * 2 + 20000 * 100);
    expect(res.body.topCustomers[0].name).toBe('Nimali');
  });

  test('free plan does not send messages (premium required)', async () => {
    const res = await request(app).get('/api/notifications').set('Authorization', a.token);
    expect(res.body.notifications.every((n) => n.status === 'skipped')).toBe(true);
  });

  test('QR card: the shop finds its own member by card code', async () => {
    const detail = await request(app).get(`/api/customers/${a.customerId}`).set('Authorization', a.token);
    const code = detail.body.account.cardCode;
    expect(code).toMatch(/^[A-Z2-9]{8}$/);
    const res = await request(app).get(`/api/customers/card/L360:${code}`).set('Authorization', a.token);
    expect(res.status).toBe(200);
    expect(res.body.customer._id).toBe(a.customerId);
  });

  test('QR card: another shop cannot use the card (tenant isolation)', async () => {
    const detail = await request(app).get(`/api/customers/${a.customerId}`).set('Authorization', a.token);
    const res = await request(app).get(`/api/customers/card/${detail.body.account.cardCode}`).set('Authorization', b.token);
    expect(res.status).toBe(404);
  });

  test('QR card: malformed codes are rejected before searching', async () => {
    const res = await request(app).get('/api/customers/card/not-a-code').set('Authorization', a.token);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('BAD_CARD_CODE');
  });
});
