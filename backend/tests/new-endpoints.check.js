/*
 * End-to-end checks for the endpoints added with the portal, admin and counter redesign.
 * Runs against a REAL MongoDB replica set (transactions), in a separate test database.
 *
 *   MONGODB_URI_TEST="mongodb://127.0.0.1:27017/loyalty360_test?replicaSet=rs0" npm run test:endpoints
 *
 * Uses Node's built-in test runner (node --test), so it runs alongside the Jest suite without changing it.
 */
require('./setup-env');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const uri = process.env.MONGODB_URI_TEST;
const rid = () => `req-${Math.random().toString(36).slice(2)}-${Date.now()}`;
const ctx = {};
let app;

const as = (token) => ({ Authorization: `Bearer ${token}` });
async function login(email, password = 'Password123!') {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  return res.body.token;
}

before(async () => {
  if (!uri) throw new Error('Set MONGODB_URI_TEST to a replica-set database, e.g. mongodb://127.0.0.1:27017/loyalty360_test?replicaSet=rs0');
  const { connectDB } = require('../db');
  await connectDB(uri);
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  app = require('../app');
  const { User } = require('../models');

  await User.create({ name: 'Platform Admin', email: 'admin@test.lk', role: 'admin', passwordHash: await bcrypt.hash('Password123!', 10) });
  ctx.admin = await login('admin@test.lk');

  for (const [key, name, email] of [['a', 'ABC Supermarket', 'owner@a.lk'], ['b', 'Royal Restaurant', 'owner@b.lk']]) {
    const res = await request(app).post('/api/auth/register-business').send({ businessName: name, name: `${name} Owner`, email, password: 'Password123!', purchaseAmount: 100, points: 1 });
    ctx[key] = { token: res.body.token };
  }
  await request(app).post('/api/auth/staff').set(as(ctx.a.token)).send({ name: 'Kasun Cashier', email: 'cashier@a.lk', password: 'Password123!' });
  ctx.a.cashier = await login('cashier@a.lk');

  const c = await request(app).post('/api/customers').set(as(ctx.a.token)).send({ name: 'Nimali Perera', phone: '+94770000001', email: 'nimali@test.lk' });
  ctx.customerId = c.body.customer._id;
  await request(app).post('/api/customers').set(as(ctx.a.token)).send({ name: 'Kasun Fernando', phone: '+94770000002', email: 'kasun@test.lk' });
  const r1 = await request(app).post('/api/rewards').set(as(ctx.a.token)).send({ name: 'Free coffee', requiredPoints: 100 });
  const r2 = await request(app).post('/api/rewards').set(as(ctx.a.token)).send({ name: 'Free lunch', requiredPoints: 500 });
  ctx.coffee = r1.body.reward._id;
  ctx.lunch = r2.body.reward._id;
  const rb = await request(app).post('/api/rewards').set(as(ctx.b.token)).send({ name: 'Dessert', requiredPoints: 10 });
  ctx.otherReward = rb.body.reward._id;

  // Rs. 30,000 -> 300 points
  await request(app).post('/api/purchases').set(as(ctx.a.cashier)).send({ customerId: ctx.customerId, amount: 30000, requestId: rid() });
  await request(app).post('/api/auth/register-customer').send({ email: 'nimali@test.lk', password: 'Password123!' });
  ctx.customer = await login('nimali@test.lk');
  const me = await request(app).get('/api/portal/me').set(as(ctx.customer));
  ctx.businessA = me.body.memberships[0].business._id;
});

after(async () => {
  await mongoose.disconnect();
});

test('portal: profile and visits come with the memberships', async () => {
  const res = await request(app).get('/api/portal/me').set(as(ctx.customer));
  assert.equal(res.status, 200);
  assert.equal(res.body.profile.name, 'Nimali Perera');
  assert.equal(res.body.profile.loginEmail, 'nimali@test.lk');
  assert.equal(res.body.memberships[0].visits, 1);
  assert.equal(res.body.memberships[0].account.availablePoints, 300);
  assert.equal(res.body.memberships[0].business.loyaltyRules.purchaseAmount, 100);
});

test('portal redeem: not enough points explains the shortfall and takes nothing', async () => {
  const res = await request(app).post('/api/portal/redemptions').set(as(ctx.customer)).send({ businessId: ctx.businessA, rewardId: ctx.lunch, requestId: rid() });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'INSUFFICIENT_POINTS');
  assert.match(res.body.error, /needs 500 points\. The balance is 300, so 200 more/);
});

test('portal redeem: points come off at once and a counter code is returned', async () => {
  const requestId = rid();
  const res = await request(app).post('/api/portal/redemptions').set(as(ctx.customer)).send({ businessId: ctx.businessA, rewardId: ctx.coffee, requestId });
  assert.equal(res.status, 201);
  assert.equal(res.body.balance, 200);
  assert.match(res.body.redemption.code, /^[A-Z0-9]{3}-[A-Z0-9]{3}$/);
  assert.equal(res.body.redemption.source, 'portal');
  assert.equal(res.body.redemption.collectedAt, null);
  ctx.code = res.body.redemption.code;
  ctx.redemptionId = res.body.redemption._id;

  const again = await request(app).post('/api/portal/redemptions').set(as(ctx.customer)).send({ businessId: ctx.businessA, rewardId: ctx.coffee, requestId });
  assert.equal(again.status, 200);
  assert.equal(again.body.duplicate, true);
  assert.equal(again.body.redemption.code, ctx.code);
});

test('portal redeem: a reward from a shop the customer does not belong to is refused', async () => {
  const me = await request(app).get('/api/auth/me').set(as(ctx.b.token));
  const res = await request(app).post('/api/portal/redemptions').set(as(ctx.customer)).send({ businessId: me.body.business._id, rewardId: ctx.otherReward, requestId: rid() });
  assert.equal(res.status, 404);
});

test('counter: the phone redemption waits, the code is found, collected once only', async () => {
  const counter = await request(app).get('/api/analytics/counter').set(as(ctx.a.cashier));
  assert.equal(counter.status, 200);
  assert.equal(counter.body.waiting.length, 1);
  assert.equal(counter.body.waiting[0].code, ctx.code);
  assert.equal(counter.body.today.purchases, 1);
  assert.equal(counter.body.mine.purchases, 1);
  assert.equal(counter.body.today.salesCents, 3000000);

  const elsewhere = await request(app).get(`/api/redemptions/code/${ctx.code}`).set(as(ctx.b.token));
  assert.equal(elsewhere.status, 404);

  const found = await request(app).get(`/api/redemptions/code/${ctx.code.toLowerCase().replace('-', ' ')}`).set(as(ctx.a.cashier));
  assert.equal(found.status, 200);
  assert.equal(found.body.redemption.rewardName, 'Free coffee');

  const collect = await request(app).post(`/api/redemptions/${ctx.redemptionId}/collect`).set(as(ctx.a.cashier));
  assert.equal(collect.status, 200);
  assert.equal(collect.body.redemption.collectedBy.name, 'Kasun Cashier');
  const twice = await request(app).post(`/api/redemptions/${ctx.redemptionId}/collect`).set(as(ctx.a.cashier));
  assert.equal(twice.status, 409);
  assert.equal(twice.body.code, 'ALREADY_COLLECTED');

  const after = await request(app).get('/api/analytics/counter').set(as(ctx.a.cashier));
  assert.equal(after.body.waiting.length, 0);
});

test('counter redemptions are handed over at once and get a code too', async () => {
  const res = await request(app).post('/api/redemptions').set(as(ctx.a.cashier)).send({ customerId: ctx.customerId, rewardId: ctx.coffee, requestId: rid() });
  assert.equal(res.status, 201);
  assert.equal(res.body.redemption.source, 'counter');
  assert.ok(res.body.redemption.collectedAt);
  assert.match(res.body.redemption.code, /^[A-Z0-9]{3}-[A-Z0-9]{3}$/);
});

test('portal profile: edits name, phone and email; refuses a phone another member uses', async () => {
  const taken = await request(app).patch('/api/portal/profile').set(as(ctx.customer)).send({ phone: '+94770000002' });
  assert.equal(taken.status, 409);
  const res = await request(app).patch('/api/portal/profile').set(as(ctx.customer)).send({ name: 'Nimali Perera-Silva', phone: '+94 77 000 0009', email: 'nimali.ps@test.lk' });
  assert.equal(res.status, 200);
  assert.equal(res.body.profile.phone, '+94770000009');
  assert.equal(res.body.user.email, 'nimali.ps@test.lk');
  ctx.customer = await login('nimali.ps@test.lk');
  assert.ok(ctx.customer);
});

test('password: the current one must match, then the new one signs in', async () => {
  const wrong = await request(app).patch('/api/auth/password').set(as(ctx.customer)).send({ currentPassword: 'nope', newPassword: 'NewPassword123!' });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.body.code, 'WRONG_PASSWORD');
  const ok = await request(app).patch('/api/auth/password').set(as(ctx.customer)).send({ currentPassword: 'Password123!', newPassword: 'NewPassword123!' });
  assert.equal(ok.status, 200);
  assert.ok(await login('nimali.ps@test.lk', 'NewPassword123!'));
});

test('admin overview: totals for each period add up', async () => {
  for (const period of ['today', '7d', '30d', 'all']) {
    const res = await request(app).get(`/api/admin/overview?period=${period}`).set(as(ctx.admin));
    assert.equal(res.status, 200, period);
    assert.equal(res.body.totals.salesCents, 3000000, period);
    assert.equal(res.body.totals.pointsIssued, 300, period);
    assert.equal(res.body.totals.pointsRedeemed, 200, period);
    assert.equal(res.body.series.reduce((a, r) => a + r.salesCents, 0), 3000000, period);
    assert.equal(res.body.topBusinesses[0].name, 'ABC Supermarket');
  }
  const bad = await request(app).get('/api/admin/overview?period=year').set(as(ctx.admin));
  assert.equal(bad.status, 400);
  const notAdmin = await request(app).get('/api/admin/overview').set(as(ctx.a.token));
  assert.equal(notAdmin.status, 403);
});

test('admin users: list, create, edit and delete with the typed name', async () => {
  const list = await request(app).get('/api/admin/users?role=owner').set(as(ctx.admin));
  assert.equal(list.status, 200);
  assert.equal(list.body.counts.owner, 2);
  assert.equal(list.body.users.length, 2);
  assert.ok(list.body.users[0].business.name);
  assert.equal(list.body.users[0].passwordHash, undefined);

  const created = await request(app).post('/api/admin/users').set(as(ctx.admin)).send({ name: 'Second Owner', email: 'owner2@a.lk', password: 'Password123!', role: 'owner', businessId: ctx.businessA });
  assert.equal(created.status, 201);
  const id = created.body.user._id;
  const edited = await request(app).patch(`/api/admin/users/${id}`).set(as(ctx.admin)).send({ name: 'Dilani Owner' });
  assert.equal(edited.body.user.name, 'Dilani Owner');

  const mismatch = await request(app).delete(`/api/admin/users/${id}`).set(as(ctx.admin)).send({ confirmName: 'Second Owner' });
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.body.code, 'CONFIRMATION_MISMATCH');
  const gone = await request(app).delete(`/api/admin/users/${id}`).set(as(ctx.admin)).send({ confirmName: ' dilani owner ' });
  assert.equal(gone.status, 200);

  const me = await request(app).get('/api/auth/me').set(as(ctx.admin));
  const self = await request(app).delete(`/api/admin/users/${me.body.user._id}`).set(as(ctx.admin)).send({ confirmName: 'Platform Admin' });
  assert.equal(self.status, 400);

  const owners = await request(app).get('/api/admin/users?role=owner&search=royal').set(as(ctx.admin));
  const lastOwner = owners.body.users[0];
  const blocked = await request(app).delete(`/api/admin/users/${lastOwner._id}`).set(as(ctx.admin)).send({ confirmName: lastOwner.name });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, 'LAST_OWNER');
});

test('customer deletes their account: login and balances go, the shop keeps its sales', async () => {
  const before = await request(app).get('/api/analytics/summary').set(as(ctx.a.token));
  const mismatch = await request(app).delete('/api/portal/account').set(as(ctx.customer)).send({ confirmName: 'Nimali' });
  assert.equal(mismatch.status, 400);
  const res = await request(app).delete('/api/portal/account').set(as(ctx.customer)).send({ confirmName: 'nimali perera-silva' });
  assert.equal(res.status, 200);
  assert.equal(res.body.memberships, 1);

  const relogin = await request(app).post('/api/auth/login').send({ email: 'nimali.ps@test.lk', password: 'NewPassword123!' });
  assert.equal(relogin.status, 401);
  const members = await request(app).get('/api/customers').set(as(ctx.a.token));
  assert.equal(members.body.customers.some((c) => c._id === ctx.customerId), false);
  const afterSummary = await request(app).get('/api/analytics/summary').set(as(ctx.a.token));
  assert.equal(afterSummary.body.sales.totalSalesCents, before.body.sales.totalSalesCents);
  // Best customers lists current members only; the sales stay in the totals above
  assert.equal(afterSummary.body.topCustomers.some((c) => String(c.customerId) === String(ctx.customerId)), false);
});

test('billing: cancelling without Premium is refused clearly', async () => {
  const res = await request(app).post('/api/billing/cancel').set(as(ctx.a.token)).send({ reason: 'too_expensive' });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'NO_SUBSCRIPTION');
  const cashier = await request(app).post('/api/billing/cancel').set(as(ctx.a.cashier));
  assert.equal(cashier.status, 403);
});

test('admin: rename a business, then delete it and everything it owns', async () => {
  const renamed = await request(app).patch(`/api/admin/businesses/${ctx.businessA}`).set(as(ctx.admin)).send({ name: 'ABC Super Centre' });
  assert.equal(renamed.body.business.name, 'ABC Super Centre');
  const list = await request(app).get('/api/admin/businesses').set(as(ctx.admin));
  const abc = list.body.businesses.find((b) => b._id === ctx.businessA);
  assert.equal(abc.salesCents, 3000000);
  assert.equal(abc.ownerEmail, 'owner@a.lk');

  const mismatch = await request(app).delete(`/api/admin/businesses/${ctx.businessA}`).set(as(ctx.admin)).send({ confirmName: 'ABC Supermarket' });
  assert.equal(mismatch.status, 400);
  const res = await request(app).delete(`/api/admin/businesses/${ctx.businessA}`).set(as(ctx.admin)).send({ confirmName: 'ABC Super Centre' });
  assert.equal(res.status, 200);
  assert.equal(res.body.deleted.logins, 2);
  assert.equal(res.body.deleted.purchases, 1);
  assert.equal(res.body.billing, 'none');

  const staffAfter = await request(app).get('/api/customers').set(as(ctx.a.cashier));
  assert.equal(staffAfter.status, 401);
  const overview = await request(app).get('/api/admin/overview?period=all').set(as(ctx.admin));
  assert.equal(overview.body.totals.salesCents, 0);
  assert.equal(overview.body.counts.businesses, 1);
});

test('sign-up refuses an email address as the business name', async () => {
  const res = await request(app).post('/api/auth/register-business').send({ businessName: 'someone@shop.lk', name: 'Someone', email: 'someone@shop.lk', password: 'Password123!' });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'NAME_IS_EMAIL');
});

test('owner settings: rename the business, change the sign-in email, remove a cashier', async () => {
  const renamed = await request(app).patch('/api/business').set(as(ctx.b.token)).send({ name: '  Royal   Kitchen ', category: 'Restaurant' });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.business.name, 'Royal Kitchen');
  const asEmail = await request(app).patch('/api/business').set(as(ctx.b.token)).send({ name: 'owner@b.lk' });
  assert.equal(asEmail.status, 400);
  assert.equal(asEmail.body.code, 'NAME_IS_EMAIL');

  await request(app).post('/api/auth/staff').set(as(ctx.b.token)).send({ name: 'Ruwan Cashier', email: 'cashier@b.lk', password: 'Password123!' });
  const cashier = await login('cashier@b.lk');
  const denied = await request(app).patch('/api/business').set(as(cashier)).send({ name: 'Mine now' });
  assert.equal(denied.status, 403);

  const taken = await request(app).patch('/api/auth/me').set(as(ctx.b.token)).send({ email: 'cashier@b.lk' });
  assert.equal(taken.status, 409);
  const changed = await request(app).patch('/api/auth/me').set(as(ctx.b.token)).send({ email: 'Hello@Royal.lk', name: 'Ruvini Owner' });
  assert.equal(changed.status, 200);
  assert.equal(changed.body.user.email, 'hello@royal.lk');
  assert.ok(await login('hello@royal.lk'));
  // Customers change their details through the portal instead (Kasun's profile outlived ABC's deletion)
  await request(app).post('/api/auth/register-customer').send({ email: 'kasun@test.lk', password: 'Password123!' });
  const kasun = await login('kasun@test.lk');
  const customerDenied = await request(app).patch('/api/auth/me').set(as(kasun)).send({ name: 'Someone else' });
  assert.equal(customerDenied.status, 403);

  const team = await request(app).get('/api/business').set(as(ctx.b.token));
  const member = team.body.staff.find((s) => s.role === 'cashier');
  const owner = team.body.staff.find((s) => s.role === 'owner');
  const notCashier = await request(app).delete(`/api/business/staff/${owner._id}`).set(as(ctx.b.token)).send({ confirmName: owner.name });
  assert.equal(notCashier.status, 409);
  const wrong = await request(app).delete(`/api/business/staff/${member._id}`).set(as(ctx.b.token)).send({ confirmName: 'Ruwan' });
  assert.equal(wrong.status, 400);
  const removed = await request(app).delete(`/api/business/staff/${member._id}`).set(as(ctx.b.token)).send({ confirmName: 'ruwan cashier' });
  assert.equal(removed.status, 200);
  const gone = await request(app).get('/api/customers').set(as(cashier));
  assert.equal(gone.status, 401);
});

test('owner deletes their own business with the typed name', async () => {
  const wrong = await request(app).delete('/api/business').set(as(ctx.b.token)).send({ confirmName: 'Royal Restaurant' });
  assert.equal(wrong.status, 400);
  const res = await request(app).delete('/api/business').set(as(ctx.b.token)).send({ confirmName: 'royal kitchen' });
  assert.equal(res.status, 200);
  assert.equal(res.body.name, 'Royal Kitchen');
  assert.equal(res.body.deleted.logins, 1);
  assert.equal(res.body.deleted.rewards, 1);
  assert.equal(res.body.billing, 'none');
  const after = await request(app).get('/api/auth/me').set(as(ctx.b.token));
  assert.equal(after.status, 401);
  const overview = await request(app).get('/api/admin/overview?period=all').set(as(ctx.admin));
  assert.equal(overview.body.counts.businesses, 0);
});

test('a shop edits and removes its customers; tiers follow lifetime points', async () => {
  const reg = await request(app).post('/api/auth/register-business').send({ businessName: 'Tier Café', category: 'Café', name: 'Tia Owner', email: 'tia@cafe.lk', password: 'Password123!' });
  assert.equal(reg.status, 201);
  const owner = reg.body.token;

  // A customer added without an email gets one later, so they can open a wallet
  const added = await request(app).post('/api/customers').set(as(owner)).send({ name: 'No Email Person', phone: '+94770001111' });
  const id = added.body.customer._id;
  const edited = await request(app).patch(`/api/customers/${id}`).set(as(owner)).send({ name: 'No Email Person', phone: '+94 77 000 1111', email: 'NoEmail@Example.com' });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.customer.email, 'noemail@example.com');
  assert.equal(edited.body.customer.phone, '+94770001111');
  const badEmail = await request(app).patch(`/api/customers/${id}`).set(as(owner)).send({ email: 'not-an-email' });
  assert.equal(badEmail.status, 400);

  // Default thresholds 250 / 1,000 / 2,500: Rs. 30,000 earns 300 points, Silver
  const bought = await request(app).post('/api/purchases').set(as(owner)).send({ customerId: id, amount: 30000, requestId: rid() });
  assert.equal(bought.status, 201);
  assert.equal(bought.body.tier.key, 'silver');
  assert.equal(bought.body.tierUp, 'silver');
  assert.equal(bought.body.tier.toNext, 700);

  const order = await request(app).put('/api/business/tiers').set(as(owner)).send({ silver: 300, gold: 200, platinum: 400 });
  assert.equal(order.status, 400);
  assert.equal(order.body.code, 'TIERS_ORDER');
  const lowered = await request(app).put('/api/business/tiers').set(as(owner)).send({ silver: 100, gold: 200, platinum: 400 });
  assert.equal(lowered.status, 200);
  assert.deepEqual(lowered.body.business.tiers, { silver: 100, gold: 200, platinum: 400 });
  const list = await request(app).get('/api/customers').set(as(owner));
  assert.equal(list.body.customers[0].tier.key, 'gold');
  const detail = await request(app).get(`/api/customers/${id}`).set(as(owner));
  assert.equal(detail.body.tier.next, 'platinum');
  assert.equal(detail.body.access.managedByCustomer, false);

  // Once the member opens a wallet, they manage their own details
  const signup = await request(app).post('/api/auth/register-customer').send({ email: 'noemail@example.com', password: 'Password123!' });
  assert.equal(signup.status, 201);
  const locked = await request(app).patch(`/api/customers/${id}`).set(as(owner)).send({ name: 'Someone Else' });
  assert.equal(locked.status, 409);
  assert.equal(locked.body.code, 'MANAGED_BY_CUSTOMER');
  const wallet = await request(app).get('/api/portal/me').set(as(await login('noemail@example.com')));
  assert.equal(wallet.body.memberships[0].tier.key, 'gold');

  // Only owners remove members, with the typed name; a wallet keeps the person's profile
  await request(app).post('/api/auth/staff').set(as(owner)).send({ name: 'Cara Cashier', email: 'cara@cafe.lk', password: 'Password123!' });
  const cashierDelete = await request(app).delete(`/api/customers/${id}`).set(as(await login('cara@cafe.lk'))).send({ confirmName: 'No Email Person' });
  assert.equal(cashierDelete.status, 403);
  const wrongName = await request(app).delete(`/api/customers/${id}`).set(as(owner)).send({ confirmName: 'No Email' });
  assert.equal(wrongName.status, 400);
  const removed = await request(app).delete(`/api/customers/${id}`).set(as(owner)).send({ confirmName: 'no email person' });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.pointsRemoved, 300);
  assert.equal(removed.body.anonymised, false);
  assert.equal((await request(app).get(`/api/customers/${id}`).set(as(owner))).status, 404);
  const history = await request(app).get('/api/analytics/summary').set(as(owner));
  assert.equal(history.body.topCustomers.length, 0);
  assert.equal(history.body.sales.totalSalesCents, 3000000);

  // Someone with no other shop and no wallet is anonymised when removed
  const walkIn = await request(app).post('/api/customers').set(as(owner)).send({ name: 'Walk In', phone: '+94770002222' });
  const gone = await request(app).delete(`/api/customers/${walkIn.body.customer._id}`).set(as(owner)).send({ confirmName: 'Walk In' });
  assert.equal(gone.body.anonymised, true);
});
