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

  // ---------- Multi-branch ----------
  const makePremium = async (token) => {
    const me = await request(app).get('/api/auth/me').set('Authorization', token);
    const { Subscription } = require('../models');
    await Subscription.updateOne({ businessId: me.body.business._id }, { $set: { plan: 'premium', status: 'active', periodEnd: null } });
  };

  test('Branches: a new business starts with one Main branch; Free allows one open branch', async () => {
    const list = await request(app).get('/api/branches').set('Authorization', a.token);
    expect(list.body.branches.map((x) => x.name)).toEqual(['Main branch']);
    a.mainBranch = list.body.branches[0]._id;
    const more = await request(app).post('/api/branches').set('Authorization', a.token).send({ name: 'Kandy' });
    expect(more.status).toBe(403);
    expect(more.body.code).toBe('PLAN_LIMIT');
  });

  test('Branches: Premium opens up to 3', async () => {
    await makePremium(a.token);
    const kandy = await request(app).post('/api/branches').set('Authorization', a.token).send({ name: 'Kandy', address: 'Dalada Veediya' });
    const galle = await request(app).post('/api/branches').set('Authorization', a.token).send({ name: 'Galle' });
    expect([kandy.status, galle.status]).toEqual([201, 201]);
    a.kandy = kandy.body.branch._id;
    a.galle = galle.body.branch._id;
    const fourth = await request(app).post('/api/branches').set('Authorization', a.token).send({ name: 'Jaffna' });
    expect(fourth.body.code).toBe('PLAN_LIMIT');
  });

  test("Branches: a cashier's sales go to THEIR branch, whatever the request says", async () => {
    const staff = await request(app).post('/api/auth/staff').set('Authorization', a.token).send({ name: 'Kandy Cashier', email: 'kandy@test.lk', password: 'Password123!', branchId: a.kandy });
    expect(staff.status).toBe(201);
    const login = await request(app).post('/api/auth/login').send({ email: 'kandy@test.lk', password: 'Password123!' });
    a.cashier = `Bearer ${login.body.token}`;
    const res = await request(app).post('/api/purchases').set('Authorization', a.cashier).send({ customerId: a.customerId, amount: 1000, requestId: rid(), branchId: a.mainBranch });
    expect(res.status).toBe(201);
    expect(res.body.branch.name).toBe('Kandy');
  });

  test("Branches: another business cannot record at, or report on, this shop's branch", async () => {
    const sale = await request(app).post('/api/purchases').set('Authorization', b.token).send({ customerId: a.customerId, amount: 1000, requestId: rid(), branchId: a.kandy });
    expect(sale.status).toBe(404);
    const report = await request(app).get(`/api/analytics/overview?branch=${a.kandy}`).set('Authorization', b.token);
    expect(report.status).toBe(404);
  });

  test('Branches: reports filter to one branch and compare branches', async () => {
    const one = await request(app).get(`/api/analytics/overview?period=today&branch=${a.kandy}`).set('Authorization', a.token);
    expect(one.body.totals.purchases).toBe(1);
    expect(one.body.totals.salesCents).toBe(1000 * 100);
    const all = await request(app).get('/api/analytics/branches?period=today').set('Authorization', a.token);
    const kandy = all.body.branches.find((x) => x.name === 'Kandy');
    expect(kandy.salesCents).toBe(1000 * 100);
    expect(kandy.cashiers).toBe(1);
  });

  test('Branches: a branch with history cannot be deleted, a branch with cashiers cannot be switched off, an unused one can go', async () => {
    const del = await request(app).delete(`/api/branches/${a.kandy}`).set('Authorization', a.token);
    expect(del.body.code).toBe('BRANCH_HAS_HISTORY');
    const off = await request(app).patch(`/api/branches/${a.kandy}`).set('Authorization', a.token).send({ status: 'inactive' });
    expect(off.body.code).toBe('BRANCH_HAS_CASHIERS');
    const unused = await request(app).delete(`/api/branches/${a.galle}`).set('Authorization', a.token);
    expect(unused.status).toBe(200);
  });

  // ---------- Birthday campaign ----------
  test('Birthday: a Free shop cannot switch the campaign on', async () => {
    const res = await request(app).put('/api/business/birthday-campaign').set('Authorization', b.token).send({ enabled: true });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PREMIUM_REQUIRED');
  });

  test('Birthday: bonus is paid once per year, counts as points issued but never as sales', async () => {
    const { colomboToday } = require('../services/birthdays');
    const t = colomboToday();
    await request(app).patch(`/api/customers/${a.customerId}`).set('Authorization', a.token).send({ birthday: { day: t.day, month: t.month } });
    await request(app).put('/api/business/birthday-campaign').set('Authorization', a.token).send({ enabled: true, bonusPoints: 50 });
    const before = await request(app).get(`/api/customers/${a.customerId}`).set('Authorization', a.token);
    const salesBefore = (await request(app).get('/api/analytics/summary').set('Authorization', a.token)).body.sales.totalSalesCents;

    const first = await request(app).post('/api/business/birthday-campaign/run').set('Authorization', a.token);
    expect(first.body.report).toMatchObject({ date: t.iso, checked: 1, rewarded: 1, skipped: 0 });
    const again = await request(app).post('/api/business/birthday-campaign/run').set('Authorization', a.token);
    expect(again.body.report).toMatchObject({ checked: 1, rewarded: 0, skipped: 1 });

    const after = await request(app).get(`/api/customers/${a.customerId}`).set('Authorization', a.token);
    expect(after.body.account.availablePoints).toBe(before.body.account.availablePoints + 50);
    expect(after.body.bonuses).toHaveLength(1);
    const summary = (await request(app).get('/api/analytics/summary').set('Authorization', a.token)).body;
    expect(summary.sales.totalSalesCents).toBe(salesBefore);
    const today = (await request(app).get('/api/analytics/overview?period=today').set('Authorization', a.token)).body;
    expect(today.totals.bonusPoints).toBe(50);
  });

  test('Birthday: the scheduled route needs the secret', async () => {
    const res = await request(app).get('/api/cron/birthdays');
    expect(res.status).toBe(401);
  });

  // ---------- Referral programme ----------
  test('Referral: a friend joins with a code, gets welcome points; codes work only at their own shop', async () => {
    const on = await request(app).put('/api/business/referral-programme').set('Authorization', a.token).send({ enabled: true, referrerPoints: 50, friendPoints: 25, maxPerMember: 1 });
    expect(on.status).toBe(200);
    const nimali = await request(app).get(`/api/customers/${a.customerId}`).set('Authorization', a.token);
    a.referralCode = nimali.body.referral.code;
    expect(a.referralCode).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);

    // another shop, even one running its own programme, does not know this code
    await makePremium(b.token);
    await request(app).put('/api/business/referral-programme').set('Authorization', b.token).send({ enabled: true });
    const elsewhere = await request(app).post('/api/customers').set('Authorization', b.token).send({ name: 'Kasun', phone: '+94770000002', referralCode: a.referralCode });
    expect(elsewhere.body.code).toBe('REFERRAL_NOT_FOUND');

    const self = await request(app).post('/api/customers').set('Authorization', a.token).send({ name: 'Nimali', phone: '+94770000001', referralCode: a.referralCode });
    expect(self.body.code).toBe('SELF_REFERRAL');

    const kasun = await request(app).post('/api/customers').set('Authorization', a.token).send({ name: 'Kasun', phone: '+94770000002', referralCode: a.referralCode });
    expect(kasun.status).toBe(201);
    expect(kasun.body.account.availablePoints).toBe(25);
    expect(kasun.body.referral).toMatchObject({ welcomePoints: 25, referrerPoints: 50 });
    a.friendId = kasun.body.customer._id;

    const third = await request(app).post('/api/customers').set('Authorization', a.token).send({ name: 'Tharushi', phone: '+94770000003', referralCode: a.referralCode });
    expect(third.body.code).toBe('REFERRAL_LIMIT');
  });

  test("Referral: the inviter is paid on the friend's FIRST purchase, once", async () => {
    const balance = async () => (await request(app).get(`/api/customers/${a.customerId}`).set('Authorization', a.token)).body.account.availablePoints;
    const before = await balance();
    const first = await request(app).post('/api/purchases').set('Authorization', a.token).send({ customerId: a.friendId, amount: 1000, requestId: rid() });
    expect(first.body.referral).toMatchObject({ points: 50 });
    expect(await balance()).toBe(before + 50);
    const second = await request(app).post('/api/purchases').set('Authorization', a.token).send({ customerId: a.friendId, amount: 1000, requestId: rid() });
    expect(second.body.referral).toBeNull();
    expect(await balance()).toBe(before + 50);
    const detail = await request(app).get(`/api/customers/${a.customerId}`).set('Authorization', a.token);
    expect(detail.body.referral.friends).toMatchObject({ joined: 1, paid: 1, waiting: 0, earned: 50 });
  });
});
