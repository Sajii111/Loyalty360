const express = require('express');
const { Customer, LoyaltyAccount, Transaction, Redemption, Notification, User } = require('../models');
const { AppError } = require('../middleware/errors');
const { requireRole } = require('../middleware/auth');
const { removeMember, requireTypedName } = require('../services/accounts');
const { thresholdsOf, tierFor } = require('../services/tiers');
const { getEntitlement } = require('../services/entitlement');
const { requireObjectId } = require('../services/loyalty');
const { notify } = require('../services/messaging');
const { normaliseCardCode } = require('../services/cards');

const router = express.Router();
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// List / search THIS business's customers (joins loyalty_accounts -> customers)
router.get('/', async (req, res) => {
  const search = String(req.query.search || '').trim();
  const pipeline = [
    { $match: { businessId: req.businessId } },
    { $lookup: { from: 'customers', localField: 'customerId', foreignField: '_id', as: 'customer' } },
    { $unwind: '$customer' },
  ];
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    pipeline.push({ $match: { $or: [{ 'customer.name': rx }, { 'customer.phone': rx }, { 'customer.email': rx }] } });
  }
  pipeline.push(
    { $sort: { availablePoints: -1, createdAt: -1 } },
    { $limit: 200 },
    {
      $project: {
        _id: '$customer._id',
        name: '$customer.name',
        phone: '$customer.phone',
        email: '$customer.email',
        availablePoints: 1,
        totalEarned: 1,
        totalRedeemed: 1,
        consent: 1,
        joinedAt: '$createdAt',
      },
    }
  );
  const thresholds = thresholdsOf(req.business);
  const customers = (await LoyaltyAccount.aggregate(pipeline)).map((c) => ({ ...c, tier: tierFor(c.totalEarned, thresholds) }));
  res.json({ customers, tiers: thresholds });
});

// Find a member by the QR code on their wallet card (camera scan, USB scanner or typed).
// Tenant-scoped: only THIS shop's memberships are searched, so another shop's card is simply "not found".
router.get('/card/:code', async (req, res) => {
  const cardCode = normaliseCardCode(req.params.code);
  if (!cardCode) throw new AppError(400, 'That is not a Loyalty360 card code. A card code looks like K7QM-2XRP.', 'BAD_CARD_CODE');
  const account = await LoyaltyAccount.findOne({ businessId: req.businessId, cardCode });
  if (!account) throw new AppError(404, 'No member of this shop has that card. Ask for their phone number instead.', 'CARD_NOT_FOUND');
  const customer = await Customer.findById(account.customerId);
  if (!customer || customer.deletedAt) throw new AppError(404, 'No member of this shop has that card.', 'CARD_NOT_FOUND');
  const thresholds = thresholdsOf(req.business);
  res.json({
    customer: {
      _id: customer._id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      availablePoints: account.availablePoints,
      totalEarned: account.totalEarned,
      totalRedeemed: account.totalRedeemed,
      consent: account.consent,
      joinedAt: account.createdAt,
      tier: tierFor(account.totalEarned, thresholds),
    },
  });
});

// Register a customer to this business (re-uses the profile if the phone already exists)
router.post('/', async (req, res) => {
  const { name, phone, email, consentWhatsapp = false } = req.body;
  if (!name || !phone) throw new AppError(400, 'Name and phone are required');
  if (!/^\+\d{9,15}$/.test(phone)) throw new AppError(400, 'Phone must be in international format, e.g. +94771234567');

  const { limits } = await getEntitlement(req.businessId);
  const count = await LoyaltyAccount.countDocuments({ businessId: req.businessId });
  if (count >= limits.customerLimit) {
    throw new AppError(403, `Your plan allows ${limits.customerLimit} customers. Upgrade to Premium for more.`, 'PLAN_LIMIT');
  }

  let customer = await Customer.findOne({ phone });
  if (!customer) customer = await Customer.create({ name, phone, email: email || null });

  let account;
  try {
    account = await LoyaltyAccount.create({
      businessId: req.businessId,
      customerId: customer._id,
      consent: { whatsapp: Boolean(consentWhatsapp) },
    });
  } catch (err) {
    if (err.code === 11000) throw new AppError(409, 'This customer is already a member of your business');
    throw err;
  }

  const notification = await notify({
    business: req.business,
    account,
    customer,
    eventType: 'welcome',
    relatedId: account._id,
    data: {},
  });

  res.status(201).json({ customer, account, notification });
});

// Helper: 404 unless this customer belongs to the logged-in business (tenant isolation)
async function loadMembership(req) {
  const customerId = requireObjectId(req.params.id, 'customer id');
  const account = await LoyaltyAccount.findOne({ businessId: req.businessId, customerId });
  if (!account) throw new AppError(404, 'Customer not found');
  return account;
}

// Who may change a member's details: the member themselves once they have a wallet login;
// otherwise the shop, and only the email when another shop shares the profile.
async function profileAccess(req, customerId) {
  const [login, otherShops] = await Promise.all([
    User.exists({ customerId }),
    LoyaltyAccount.countDocuments({ customerId, businessId: { $ne: req.businessId } }),
  ]);
  return { managedByCustomer: Boolean(login), sharedWithOtherShops: otherShops > 0 };
}

router.get('/:id', async (req, res) => {
  const account = await loadMembership(req);
  const [customer, transactions, redemptions, notifications, access] = await Promise.all([
    Customer.findById(account.customerId),
    Transaction.find({ businessId: req.businessId, customerId: account.customerId }).sort({ createdAt: -1 }).limit(50),
    Redemption.find({ businessId: req.businessId, customerId: account.customerId }).sort({ createdAt: -1 }).limit(50),
    Notification.find({ businessId: req.businessId, customerId: account.customerId }).sort({ createdAt: -1 }).limit(20),
    profileAccess(req, account.customerId),
  ]);
  const thresholds = thresholdsOf(req.business);
  res.json({ customer, account, tier: tierFor(account.totalEarned, thresholds), tiers: thresholds, access, transactions, redemptions, notifications });
});

// Edit a member's details. Body: { name?, phone?, email? }. The main use: adding the email of a customer
// added without one, so they can open their wallet. A member with a wallet login edits their own details.
router.patch('/:id', async (req, res) => {
  const account = await loadMembership(req);
  const customer = await Customer.findById(account.customerId);
  if (!customer || customer.deletedAt) throw new AppError(404, 'Customer not found');
  const access = await profileAccess(req, customer._id);
  if (access.managedByCustomer) {
    throw new AppError(409, `${customer.name} has a Loyalty360 wallet and changes these details there.`, 'MANAGED_BY_CUSTOMER');
  }

  const name = req.body.name !== undefined ? String(req.body.name).trim().replace(/\s+/g, ' ') : customer.name;
  const phone = req.body.phone !== undefined ? String(req.body.phone).replace(/[\s-]/g, '') : customer.phone;
  const rawEmail = req.body.email !== undefined ? String(req.body.email || '').trim().toLowerCase() : customer.email || '';
  const email = rawEmail || null;

  const same = (a, b) => String(a || '').trim().replace(/\s+/g, ' ').toLowerCase() === String(b || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (access.sharedWithOtherShops && (!same(name, customer.name) || phone !== customer.phone || (customer.email && !same(email, customer.email)))) {
    throw new AppError(409, `${customer.name} is also a member at another shop, so only a missing email can be added here.`, 'SHARED_PROFILE');
  }
  if (!name || name.length > 80) throw new AppError(400, 'Enter the customer\'s name (up to 80 characters).');
  if (!/^\+\d{9,15}$/.test(phone)) throw new AppError(400, 'Phone must be in international format, e.g. +94771234567');
  if (email && (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254)) throw new AppError(400, 'Enter a valid email address, or leave it empty.');
  if (phone !== customer.phone && (await Customer.exists({ phone, _id: { $ne: customer._id } }))) {
    throw new AppError(409, 'Another customer already uses this phone number.');
  }
  if (email && email !== customer.email) {
    const [otherProfile, otherLogin] = await Promise.all([
      Customer.exists({ email, _id: { $ne: customer._id }, deletedAt: null }),
      User.exists({ email, customerId: { $ne: customer._id } }),
    ]);
    if (otherProfile || otherLogin) throw new AppError(409, 'This email already belongs to another account.');
  }

  customer.set({ name, phone, email });
  await customer.save();
  res.json({ customer });
});

// Remove a member from this shop's programme (owner). Body: { confirmName } - the customer's name, typed.
// Their points at this shop go; the shop's purchase history stays.
router.delete('/:id', requireRole('owner'), async (req, res) => {
  const account = await loadMembership(req);
  const customer = await Customer.findById(account.customerId);
  requireTypedName(req.body?.confirmName, customer?.name);
  const result = await removeMember(req.businessId, account.customerId);
  res.json({ deleted: true, name: customer.name, ...result });
});

router.patch('/:id/consent', async (req, res) => {
  const account = await loadMembership(req);
  const whatsapp = Boolean(req.body.whatsapp);
  account.consent.whatsapp = whatsapp;
  account.consent.optedOutAt = whatsapp ? null : new Date();
  await account.save();
  res.json({ account });
});

module.exports = router;
