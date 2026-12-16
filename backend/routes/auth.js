const express = require('express');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');
const { User, Business, Branch, Customer, Subscription } = require('../models');
const { authenticate, requireRole, tenantScope, signToken } = require('../middleware/auth');
const { AppError } = require('../middleware/errors');
const { validateRules } = require('../services/points');
const { getEntitlement } = require('../services/entitlement');
const { checkBusinessName, checkCategory } = require('../services/accounts');
const { MAIN_BRANCH, nameKey, branchObjectId, defaultBranch } = require('../services/branches');

const router = express.Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50 });

function checkCredentials(email, password) {
  if (typeof email !== 'string' || typeof password !== 'string') throw new AppError(400, 'Email and password must be text');
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new AppError(400, 'A valid email is required');
  if (!password || password.length < 8) throw new AppError(400, 'Password must be at least 8 characters');
}

// Business owner sign-up: creates business + its first branch + owner + free subscription together
router.post('/register-business', async (req, res) => {
  const { name, email, password, purchaseAmount = 100, points = 1 } = req.body;
  checkCredentials(email, password);
  if (!req.body.businessName || !name) throw new AppError(400, 'Business name and your name are required');
  const businessName = checkBusinessName(req.body.businessName);
  const category = checkCategory(req.body.category || 'Retail');
  const loyaltyRules = validateRules({ purchaseAmount: Number(purchaseAmount), points: Number(points) });

  if (await User.exists({ email: email.toLowerCase() })) throw new AppError(409, 'Email already registered');
  const passwordHash = await bcrypt.hash(password, 10);

  let user;
  await mongoose.connection.transaction(async (session) => {
    const [business] = await Business.create([{ name: businessName, category, loyaltyRules }], { session });
    await Branch.create([{ businessId: business._id, name: MAIN_BRANCH, nameKey: nameKey(MAIN_BRANCH) }], { session });
    [user] = await User.create([{ name, email, passwordHash, role: 'owner', businessId: business._id }], { session });
    await Subscription.create([{ businessId: business._id, plan: 'free', status: 'none' }], { session });
  });

  res.status(201).json({ token: signToken(user), user: user.toSafeJSON() });
});

// Customer portal sign-up: only for an email a business has already registered
router.post('/register-customer', async (req, res) => {
  const { email, password } = req.body;
  checkCredentials(email, password);
  const customer = await Customer.findOne({ email: email.toLowerCase().trim() });
  if (!customer) throw new AppError(404, 'No membership found for this email. Ask the shop to register you first.');
  if (await User.exists({ $or: [{ email: email.toLowerCase() }, { customerId: customer._id }] })) {
    throw new AppError(409, 'Account already exists. Please log in.');
  }
  const user = await User.create({
    name: customer.name,
    email,
    passwordHash: await bcrypt.hash(password, 10),
    role: 'customer',
    customerId: customer._id,
  });
  res.status(201).json({ token: signToken(user), user: user.toSafeJSON() });
});

router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: String(email || '').toLowerCase() });
  const ok = user && (await bcrypt.compare(String(password || ''), user.passwordHash));
  if (!ok) throw new AppError(401, 'Incorrect email or password');
  user.lastLoginAt = new Date();
  await user.save();
  res.json({ token: signToken(user), user: user.toSafeJSON() });
});

router.get('/me', authenticate, async (req, res) => {
  const out = { user: req.user.toSafeJSON() };
  if (req.user.businessId) {
    out.business = await Business.findById(req.user.businessId);
    const ent = await getEntitlement(req.user.businessId);
    out.entitlement = { plan: ent.plan, premium: ent.premium, limits: ent.limits };
    // A cashier works at one branch: the app shows it and records every sale there
    if (req.user.role === 'cashier' && req.user.branchId) {
      out.branch = await Branch.findOne({ _id: req.user.branchId, businessId: req.user.businessId }).select('name address status');
    }
  }
  res.json(out);
});

// Owners, cashiers and admins change their own name or sign-in email. Body: { name?, email? }
// (Customers do this on their account page, which keeps the shop-facing profile in step.)
router.patch('/me', authenticate, async (req, res) => {
  if (req.user.role === 'customer') throw new AppError(403, 'Change your details on your account page.');
  const name = req.body.name !== undefined ? String(req.body.name).trim().replace(/\s+/g, ' ') : req.user.name;
  const email = req.body.email !== undefined ? String(req.body.email).trim().toLowerCase() : req.user.email;
  if (!name || name.length > 80) throw new AppError(400, 'Enter your name (up to 80 characters).');
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) throw new AppError(400, 'Enter a valid email address.');
  if (email !== req.user.email && (await User.exists({ email, _id: { $ne: req.user._id } }))) {
    throw new AppError(409, 'This email already belongs to another account.');
  }
  req.user.set({ name, email });
  await req.user.save();
  res.json({ user: req.user.toSafeJSON() });
});

// Any signed-in user changes their own password. Body: { currentPassword, newPassword }
router.patch('/password', authenticate, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof newPassword !== 'string' || newPassword.length < 8) throw new AppError(400, 'The new password needs at least 8 characters.');
  if (newPassword.length > 128) throw new AppError(400, 'Keep the new password to 128 characters.');
  const ok = await bcrypt.compare(String(currentPassword || ''), req.user.passwordHash);
  if (!ok) throw new AppError(400, 'Your current password is not correct.', 'WRONG_PASSWORD');
  req.user.passwordHash = await bcrypt.hash(newPassword, 10);
  await req.user.save();
  res.json({ changed: true });
});

// Owner adds a cashier to their own business, at one of its branches.
// Body: { name, email, password, branchId? } - without branchId the first open branch is used.
router.post('/staff', authenticate, requireRole('owner'), tenantScope, async (req, res) => {
  const { name, email, password } = req.body;
  checkCredentials(email, password);
  if (!name) throw new AppError(400, 'Name is required');
  let branch;
  if (req.body.branchId) {
    branch = await Branch.findOne({ _id: branchObjectId(req.body.branchId), businessId: req.businessId, status: 'active' });
    if (!branch) throw new AppError(404, 'Pick one of your open branches.');
  } else {
    branch = await defaultBranch(req.businessId);
    if (!branch) throw new AppError(409, 'Switch a branch on first, then add the cashier to it.', 'NO_BRANCH');
  }
  if (await User.exists({ email: String(email).toLowerCase() })) throw new AppError(409, 'This email already belongs to another account.');
  const user = await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 10),
    role: 'cashier',
    businessId: req.businessId,
    branchId: branch._id,
  });
  res.status(201).json({ user: user.toSafeJSON() });
});

module.exports = router;
