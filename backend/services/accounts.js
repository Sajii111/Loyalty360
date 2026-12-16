const mongoose = require('mongoose');
const { Branch, Business, Customer, LoyaltyAccount, Notification, Payment, PointBonus, Redemption, Reward, Subscription, Transaction, User } = require('../models');
const { AppError } = require('../middleware/errors');
const { revokeSubscription } = require('./polar');

const looksLikeEmail = (s) => /^\S+@\S+\.\S+$/.test(s);

// A business name is what customers see on their card and in messages, so an email address is refused
// (browsers sometimes autofill one into the first field of a sign-up form).
function checkBusinessName(value) {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 100) throw new AppError(400, 'Enter a business name (up to 100 characters).');
  if (looksLikeEmail(name)) {
    throw new AppError(400, 'That looks like an email address. Enter the name customers know your business by.', 'NAME_IS_EMAIL');
  }
  return name;
}

function checkCategory(value) {
  const category = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!category || category.length > 60) throw new AppError(400, 'Enter a category (up to 60 characters), such as Café or Supermarket.');
  if (looksLikeEmail(category)) throw new AppError(400, 'Enter a category, such as Café or Supermarket, not an email address.');
  return category;
}

// The typed confirmation the UI asks for, checked again on the server
function requireTypedName(typed, expected) {
  const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!typed || norm(typed) !== norm(expected)) {
    throw new AppError(400, `Type "${expected}" exactly to confirm.`, 'CONFIRMATION_MISMATCH');
  }
}

/**
 * Removes a person but keeps the shops' records:
 *  - their memberships (balances) and login are deleted
 *  - the profile is anonymised to "Deleted customer" (no phone, no email)
 *  - purchases and redemptions stay, so each shop's sales totals do not change
 *  - the phone number is removed from past message records
 */
async function anonymiseCustomer(customerId) {
  let summary;
  await mongoose.connection.transaction(async (session) => {
    const customer = await Customer.findById(customerId).session(session);
    if (!customer || customer.deletedAt) throw new AppError(404, 'Customer not found');
    const memberships = await LoyaltyAccount.deleteMany({ customerId }, { session });
    const logins = await User.deleteMany({ customerId }, { session });
    await Notification.updateMany({ customerId }, { $set: { to: 'deleted' } }, { session });
    customer.name = 'Deleted customer';
    customer.phone = `deleted:${customer._id}`;
    customer.email = null;
    customer.birthday = null;
    customer.deletedAt = new Date();
    await customer.save({ session });
    summary = { memberships: memberships.deletedCount, logins: logins.deletedCount };
  });
  return summary;
}

/**
 * Deletes a business and everything that belongs to it (its staff logins, memberships, rewards,
 * purchases, redemptions, messages, payments and subscription). Customer profiles stay, because
 * the same person can be a member of other businesses.
 * A live Polar subscription is revoked first so the business stops being billed.
 */
async function deleteBusiness(businessId) {
  const business = await Business.findById(businessId);
  if (!business) throw new AppError(404, 'Business not found');

  let billing = 'none';
  const sub = await Subscription.findOne({ businessId });
  if (sub?.polarSubscriptionId && ['active', 'trialing', 'past_due', 'incomplete'].includes(sub.status)) {
    try {
      await revokeSubscription(sub.polarSubscriptionId);
      billing = 'revoked';
    } catch (err) {
      billing = `not revoked (${err.message}). Revoke it in the Polar dashboard.`;
    }
  }

  const deleted = {};
  await mongoose.connection.transaction(async (session) => {
    const models = { logins: User, memberships: LoyaltyAccount, rewards: Reward, purchases: Transaction, redemptions: Redemption, bonuses: PointBonus, branches: Branch, messages: Notification, payments: Payment, subscriptions: Subscription };
    for (const [label, Model] of Object.entries(models)) {
      const r = await Model.deleteMany({ businessId }, { session });
      deleted[label] = r.deletedCount;
    }
    await Business.deleteOne({ _id: businessId }, { session });
  });
  return { name: business.name, deleted, billing };
}

// A shop removes a member from its programme. Their balance at this shop goes; the shop keeps its
// purchase and redemption history. If the person has no other shop and no wallet login, nothing else
// needs the profile, so it is anonymised too and the shop's history shows "Deleted customer".
async function removeMember(businessId, customerId) {
  let summary;
  await mongoose.connection.transaction(async (session) => {
    const membership = await LoyaltyAccount.findOneAndDelete({ businessId, customerId }, { session });
    if (!membership) throw new AppError(404, 'Customer not found');
    await Notification.updateMany({ businessId, customerId }, { $set: { to: 'deleted' } }, { session });
    const [otherShops, login] = await Promise.all([
      LoyaltyAccount.countDocuments({ customerId }).session(session),
      User.exists({ customerId }).session(session),
    ]);
    let anonymised = false;
    if (!otherShops && !login) {
      const customer = await Customer.findById(customerId).session(session);
      if (customer && !customer.deletedAt) {
        customer.set({ name: 'Deleted customer', phone: `deleted:${customer._id}`, email: null, birthday: null, deletedAt: new Date() });
        await customer.save({ session });
        anonymised = true;
      }
    }
    summary = { pointsRemoved: membership.availablePoints, anonymised };
  });
  return summary;
}

module.exports = { requireTypedName, anonymiseCustomer, deleteBusiness, removeMember, checkBusinessName, checkCategory, looksLikeEmail };
