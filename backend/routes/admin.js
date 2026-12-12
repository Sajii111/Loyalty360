const express = require('express');
const bcrypt = require('bcryptjs');
const { Business, User, Customer } = require('../models');
const { AppError } = require('../middleware/errors');
const { requireObjectId } = require('../services/loyalty');
const { platformOverview } = require('../services/reports');
const { anonymiseCustomer, deleteBusiness, requireTypedName, checkBusinessName, checkCategory } = require('../services/accounts');

const router = express.Router();
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ROLES = ['admin', 'owner', 'cashier', 'customer'];

// ---------- Overview: sales, points issued and redeemed for today, 7 days, 30 days or all time ----------
router.get('/overview', async (req, res) => {
  res.json(await platformOverview(String(req.query.period || '30d')));
});

// ---------- Businesses ----------
// All tenants + their subscription, customer count, all-time sales and owner
router.get('/businesses', async (req, res) => {
  const businesses = await Business.aggregate([
    { $lookup: { from: 'subscriptions', localField: '_id', foreignField: 'businessId', as: 'subscription' } },
    { $unwind: { path: '$subscription', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: 'loyalty_accounts',
        let: { bid: '$_id' },
        pipeline: [{ $match: { $expr: { $eq: ['$businessId', '$$bid'] } } }, { $count: 'n' }],
        as: 'customerCount',
      },
    },
    {
      $lookup: {
        from: 'transactions',
        let: { bid: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$businessId', '$$bid'] } } },
          { $group: { _id: null, salesCents: { $sum: '$purchaseAmountCents' }, purchases: { $sum: 1 } } },
        ],
        as: 'sales',
      },
    },
    {
      $lookup: {
        from: 'users',
        let: { bid: '$_id' },
        pipeline: [{ $match: { $expr: { $and: [{ $eq: ['$businessId', '$$bid'] }, { $eq: ['$role', 'owner'] }] } } }, { $sort: { createdAt: 1 } }, { $limit: 1 }],
        as: 'owner',
      },
    },
    {
      $project: {
        name: 1,
        category: 1,
        status: 1,
        createdAt: 1,
        loyaltyRules: 1,
        plan: { $ifNull: ['$subscription.plan', 'free'] },
        subscriptionStatus: { $ifNull: ['$subscription.status', 'none'] },
        periodEnd: '$subscription.periodEnd',
        cancelAtPeriodEnd: { $ifNull: ['$subscription.cancelAtPeriodEnd', false] },
        customerCount: { $ifNull: [{ $first: '$customerCount.n' }, 0] },
        salesCents: { $ifNull: [{ $first: '$sales.salesCents' }, 0] },
        purchases: { $ifNull: [{ $first: '$sales.purchases' }, 0] },
        ownerName: { $first: '$owner.name' },
        ownerEmail: { $first: '$owner.email' },
      },
    },
    { $sort: { createdAt: -1 } },
  ]);
  res.json({ businesses });
});

router.patch('/businesses/:id/status', async (req, res) => {
  const { status } = req.body;
  if (!['active', 'inactive'].includes(status)) throw new AppError(400, 'status must be active or inactive');
  const business = await Business.findByIdAndUpdate(requireObjectId(req.params.id, 'business id'), { status }, { returnDocument: 'after' });
  if (!business) throw new AppError(404, 'Business not found');
  res.json({ business });
});

// Rename a business or change its category. Body: { name?, category? }
router.patch('/businesses/:id', async (req, res) => {
  const business = await Business.findById(requireObjectId(req.params.id, 'business id'));
  if (!business) throw new AppError(404, 'Business not found');
  if (req.body.name !== undefined) business.name = checkBusinessName(req.body.name);
  if (req.body.category !== undefined) business.category = checkCategory(req.body.category);
  await business.save();
  res.json({ business });
});

// Delete a business and all of its data. Body: { confirmName } - the business name, typed in the UI.
router.delete('/businesses/:id', async (req, res) => {
  const business = await Business.findById(requireObjectId(req.params.id, 'business id'));
  if (!business) throw new AppError(404, 'Business not found');
  requireTypedName(req.body?.confirmName, business.name);
  res.json({ deleted: true, ...(await deleteBusiness(business._id)) });
});

// ---------- Users ----------
// List and search every login. Query: role, search, page (1-based), limit (max 100)
router.get('/users', async (req, res) => {
  const role = ROLES.includes(req.query.role) ? req.query.role : null;
  const search = String(req.query.search || '').trim().slice(0, 100);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const page = Math.max(1, Number(req.query.page) || 1);

  const filter = {};
  if (role) filter.role = role;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    const businesses = await Business.find({ name: rx }).select('_id');
    filter.$or = [{ name: rx }, { email: rx }, { businessId: { $in: businesses.map((b) => b._id) } }];
  }

  const [users, total, counts] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('-passwordHash')
      .populate('businessId', 'name status'),
    User.countDocuments(filter),
    User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
  ]);
  const byRole = Object.fromEntries(counts.map((c) => [c._id, c.n]));
  res.json({
    users: users.map((u) => {
      const { businessId, ...rest } = u.toObject();
      return { ...rest, business: businessId ? { _id: businessId._id, name: businessId.name, status: businessId.status } : null };
    }),
    total,
    page,
    limit,
    counts: { all: counts.reduce((a, c) => a + c.n, 0), ...Object.fromEntries(ROLES.map((r) => [r, byRole[r] || 0])) },
  });
});

function checkEmail(email) {
  if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email.trim()) || email.length > 254) throw new AppError(400, 'Enter a valid email address.');
  return email.trim().toLowerCase();
}
function checkName(name) {
  const n = typeof name === 'string' ? name.trim() : '';
  if (!n || n.length > 80) throw new AppError(400, 'Enter a name (up to 80 characters).');
  return n;
}
function checkPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw new AppError(400, 'The password needs 8 to 128 characters.');
  return password;
}

// Create an admin, owner or cashier login. Body: { name, email, password, role, businessId? }
// Customer logins are created by the customer from the sign-in page, after a shop registers them.
router.post('/users', async (req, res) => {
  const role = req.body.role;
  if (!['admin', 'owner', 'cashier'].includes(role)) throw new AppError(400, 'role must be admin, owner or cashier');
  const name = checkName(req.body.name);
  const email = checkEmail(req.body.email);
  const password = checkPassword(req.body.password);

  let businessId = null;
  if (role !== 'admin') {
    businessId = requireObjectId(req.body.businessId, 'business id');
    if (!(await Business.exists({ _id: businessId }))) throw new AppError(404, 'Business not found');
  }
  if (await User.exists({ email })) throw new AppError(409, 'This email already belongs to another account.');
  const user = await User.create({ name, email, role, businessId, passwordHash: await bcrypt.hash(password, 10) });
  res.status(201).json({ user: user.toSafeJSON() });
});

// Edit a login: name, email, a new password. Body: { name?, email?, password? }
// For customer logins the shop-facing profile is kept in step (same name and email).
router.patch('/users/:id', async (req, res) => {
  const user = await User.findById(requireObjectId(req.params.id, 'user id'));
  if (!user) throw new AppError(404, 'User not found');
  if (req.body.name !== undefined) user.name = checkName(req.body.name);
  if (req.body.email !== undefined) {
    const email = checkEmail(req.body.email);
    if (email !== user.email && (await User.exists({ email, _id: { $ne: user._id } }))) {
      throw new AppError(409, 'This email already belongs to another account.');
    }
    user.email = email;
  }
  if (req.body.password) user.passwordHash = await bcrypt.hash(checkPassword(req.body.password), 10);
  await user.save();
  if (user.role === 'customer' && user.customerId) {
    await Customer.updateOne({ _id: user.customerId }, { $set: { name: user.name, email: user.email } });
  }
  res.json({ user: user.toSafeJSON() });
});

// Delete a login. Body: { confirmName } - the user's name, typed in the UI.
// A customer is anonymised (history stays with the shops); staff and admins lose their login.
router.delete('/users/:id', async (req, res) => {
  const user = await User.findById(requireObjectId(req.params.id, 'user id'));
  if (!user) throw new AppError(404, 'User not found');
  requireTypedName(req.body?.confirmName, user.name);

  if (String(user._id) === String(req.user._id)) throw new AppError(400, 'You cannot delete the account you are signed in with.');
  if (user.role === 'admin' && (await User.countDocuments({ role: 'admin' })) <= 1) {
    throw new AppError(409, 'This is the only platform admin. Add another admin first.');
  }
  if (user.role === 'owner' && (await User.countDocuments({ role: 'owner', businessId: user.businessId })) <= 1) {
    const business = await Business.findById(user.businessId).select('name');
    throw new AppError(409, `${user.name} is the only owner of ${business?.name || 'their business'}. Add another owner, or delete the business instead.`, 'LAST_OWNER');
  }

  if (user.role === 'customer' && user.customerId) {
    const summary = await anonymiseCustomer(user.customerId);
    return res.json({ deleted: true, anonymised: true, ...summary });
  }
  await user.deleteOne();
  res.json({ deleted: true });
});

module.exports = router;
