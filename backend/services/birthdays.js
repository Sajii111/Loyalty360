const crypto = require('crypto');
const mongoose = require('mongoose');
const config = require('../config');
const { Business, Customer, LoyaltyAccount, PointBonus, Subscription } = require('../models');
const { AppError } = require('../middleware/errors');
const { isPremium } = require('./entitlement');
const { notify } = require('./messaging');

// Sri Lanka is always UTC+05:30 (no daylight saving)
const OFFSET_MS = 330 * 60 * 1000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
// February allows 29: a birthday has no year, and 29 February is a real birthday
const daysInMonth = (month) => [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];

/**
 * Checks a birthday from a form. Accepts { day, month } (numbers or numeric strings).
 * null, '' or { day: null, month: null } clears it. Returns { day, month } or null.
 */
function validateBirthday(input) {
  if (input === null || input === '' || input === undefined) return null;
  if (typeof input !== 'object' || Array.isArray(input)) throw new AppError(400, 'Birthday must be a day and a month.');
  const blank = (v) => v === null || v === undefined || v === '';
  if (blank(input.day) && blank(input.month)) return null;
  const day = Number(input.day);
  const month = Number(input.month);
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new AppError(400, 'Pick the birthday month.', 'BAD_BIRTHDAY');
  if (!Number.isInteger(day) || day < 1 || day > daysInMonth(month)) {
    throw new AppError(400, `${MONTHS[month - 1]} has ${daysInMonth(month)} days. Pick a day from 1 to ${daysInMonth(month)}.`, 'BAD_BIRTHDAY');
  }
  return { day, month };
}

const formatBirthday = (b) => (b && b.day && b.month ? `${b.day} ${MONTHS[b.month - 1]}` : null);

// "Today" in Colombo. A server on UTC is still on yesterday's date until 5:30 a.m. in Sri Lanka.
function colomboToday(now = new Date()) {
  const local = new Date(now.getTime() + OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth() + 1;
  const day = local.getUTCDate();
  return { year, month, day, iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` };
}

// Whose birthday is celebrated today. In a year without 29 February, those birthdays are celebrated on 28 February.
function birthdaysCelebratedOn({ year, month, day }) {
  const dates = [{ month, day }];
  if (month === 2 && day === 28 && !isLeapYear(year)) dates.push({ month: 2, day: 29 });
  return dates;
}

// Days from today until the next birthday (0 = today), in Colombo time
function daysUntil(birthday, now = new Date()) {
  const t = colomboToday(now);
  const today = Date.UTC(t.year, t.month - 1, t.day);
  const on = (y) => {
    const leapDay = birthday.month === 2 && birthday.day === 29 && !isLeapYear(y);
    return Date.UTC(y, birthday.month - 1, leapDay ? 28 : birthday.day);
  };
  let next = on(t.year);
  if (next < today) next = on(t.year + 1);
  return Math.round((next - today) / 86400000);
}

function validateCampaign(body) {
  const out = {};
  if (body.enabled !== undefined) {
    if (typeof body.enabled !== 'boolean') throw new AppError(400, 'enabled must be true or false');
    out.enabled = body.enabled;
  }
  if (body.bonusPoints !== undefined) {
    const n = Number(body.bonusPoints);
    if (!Number.isInteger(n) || n < 1 || n > 10000) throw new AppError(400, 'Birthday bonus must be a whole number of points from 1 to 10,000.', 'BAD_BONUS');
    out.bonusPoints = n;
  }
  return out;
}

/**
 * Pays ONE birthday bonus: the bonus record and the points go in together (one transaction),
 * then the greeting is sent through the normal messaging path (consent and plan rules apply there).
 * Returns 'rewarded' or 'already' (this member already had this year's bonus at this shop).
 */
async function payBirthdayBonus({ business, account, customer, year }) {
  const points = business.birthdayCampaign.bonusPoints;
  let bonus;
  let updated;
  try {
    await mongoose.connection.transaction(async (session) => {
      [bonus] = await PointBonus.create(
        [{ businessId: business._id, customerId: account.customerId, kind: 'birthday', key: String(year), points }],
        { session }
      );
      updated = await LoyaltyAccount.findOneAndUpdate(
        { _id: account._id, businessId: business._id },
        // Bonus points count towards tiers, like purchase points
        { $inc: { availablePoints: points, totalEarned: points } },
        { returnDocument: 'after', session }
      );
      if (!updated) throw new AppError(404, 'Membership not found');
    });
  } catch (err) {
    if (err.code === 11000) return { result: 'already' }; // the one-time key: paid earlier this year
    if (err.status === 404) return { result: 'gone' }; // member left the shop while the job ran
    throw err;
  }
  // Saved. A message failure never takes the points back.
  const notification = await notify({
    business,
    account: updated,
    customer,
    eventType: 'birthday',
    relatedId: bonus._id,
    data: { name: customer.name, points, balance: updated.availablePoints },
  });
  return { result: 'rewarded', points, balance: updated.availablePoints, message: notification?.status || 'failed', bonus };
}

/**
 * The daily birthday check.
 *  1. Work out today's date in Sri Lanka.
 *  2. Find every customer whose birthday is today (29 February birthdays on 28 February in other years).
 *  3. Find their memberships at shops that switched the campaign on AND are Premium (checked on the server).
 *  4. Pay each one (see payBirthdayBonus). Running twice, or again after a crash, pays nobody twice.
 * Pass businessId to check one shop only (the owner's "Run birthday check now" button).
 * Returns { date, shops, checked, rewarded, skipped, messages: { sent, skipped, failed }, members? }.
 */
async function runBirthdayCampaign({ now = new Date(), businessId = null } = {}) {
  const today = colomboToday(now);
  const report = { date: today.iso, shops: 0, checked: 0, rewarded: 0, skipped: 0, messages: { sent: 0, skipped: 0, failed: 0 } };

  const shopFilter = { status: 'active', 'birthdayCampaign.enabled': true };
  if (businessId) shopFilter._id = businessId;
  const candidates = await Business.find(shopFilter);
  if (!candidates.length) return report;
  const subs = await Subscription.find({ businessId: { $in: candidates.map((b) => b._id) } });
  const premiumIds = new Set(subs.filter(isPremium).map((s) => String(s.businessId)));
  const shops = candidates.filter((b) => premiumIds.has(String(b._id)));
  report.shops = shops.length;
  if (!shops.length) return report;

  const dates = birthdaysCelebratedOn(today);
  const customers = await Customer.find({
    deletedAt: null,
    $or: dates.map((d) => ({ 'birthday.month': d.month, 'birthday.day': d.day })),
  });
  const byShop = new Map(shops.map((b) => [String(b._id), { business: b, checked: 0, rewarded: 0, skipped: 0 }]));
  if (customers.length) {
    const byCustomer = new Map(customers.map((c) => [String(c._id), c]));
    const accounts = await LoyaltyAccount.find({ businessId: { $in: shops.map((b) => b._id) }, customerId: { $in: customers.map((c) => c._id) } });
    if (businessId) report.members = [];

    for (const account of accounts) {
      const shop = byShop.get(String(account.businessId));
      const customer = byCustomer.get(String(account.customerId));
      shop.checked += 1;
      report.checked += 1;
      const paid = await payBirthdayBonus({ business: shop.business, account, customer, year: today.year });
      if (paid.result === 'rewarded') {
        shop.rewarded += 1;
        report.rewarded += 1;
        if (['sent', 'queued', 'delivered', 'read', 'accepted', 'sending'].includes(paid.message)) report.messages.sent += 1;
        else if (paid.message === 'skipped') report.messages.skipped += 1;
        else report.messages.failed += 1;
      } else {
        shop.skipped += 1;
        report.skipped += 1;
      }
      if (report.members) report.members.push({ name: customer.name, result: paid.result, points: paid.points || 0, message: paid.message || null });
    }
  }

  // Each shop keeps its own short report, shown under the campaign in Settings
  const at = new Date();
  await Promise.all(
    [...byShop.values()].map((s) =>
      Business.updateOne(
        { _id: s.business._id },
        { $set: { 'birthdayCampaign.lastRun': { at, date: today.iso, checked: s.checked, rewarded: s.rewarded, skipped: s.skipped } } }
      )
    )
  );
  return report;
}

// Members of one shop with a birthday in the next `days` days, soonest first (for Settings)
async function upcomingBirthdays(businessId, { days = 30, limit = 8, now = new Date() } = {}) {
  const rows = await LoyaltyAccount.aggregate([
    { $match: { businessId } },
    { $lookup: { from: 'customers', localField: 'customerId', foreignField: '_id', as: 'customer' } },
    { $unwind: '$customer' },
    { $match: { 'customer.deletedAt': null, 'customer.birthday.month': { $exists: true } } },
    { $project: { _id: 0, customerId: '$customer._id', name: '$customer.name', birthday: '$customer.birthday' } },
  ]);
  return rows
    .map((r) => ({ ...r, inDays: daysUntil(r.birthday, now), label: formatBirthday(r.birthday) }))
    .filter((r) => r.inDays <= days)
    .sort((a, b) => a.inDays - b.inDays || a.name.localeCompare(b.name))
    .slice(0, limit);
}

// The scheduler's secret, compared in constant time
function cronAuthorised(header, secret = config.birthdays.cronSecret) {
  if (!secret) return false;
  const given = String(header || '').replace(/^Bearer\s+/i, '');
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(secret).digest();
  return given.length > 0 && crypto.timingSafeEqual(a, b);
}

// Milliseconds until the next run at `hour`:00 Sri Lanka time
function msUntilNextRun(hour, now = new Date()) {
  const t = colomboToday(now);
  let next = Date.UTC(t.year, t.month - 1, t.day, hour) - OFFSET_MS;
  if (next <= now.getTime()) next += 86400000;
  return next - now.getTime();
}

/**
 * Runs the birthday check every morning on an always-on server (npm run dev / npm start).
 * If the server starts after that hour, it checks once straight away: the one-time keys make that safe.
 */
function startBirthdaySchedule({ hour = config.birthdays.hour, log = console.log } = {}) {
  let timer;
  const run = async () => {
    try {
      const r = await runBirthdayCampaign();
      if (r.shops) log(`Birthday check ${r.date}: ${r.checked} checked, ${r.rewarded} rewarded, ${r.skipped} already rewarded`);
    } catch (err) {
      log(`Birthday check failed: ${err.message}`);
    }
  };
  const schedule = () => {
    timer = setTimeout(async () => {
      await run();
      schedule();
    }, msUntilNextRun(hour));
    timer.unref?.();
  };
  const localHour = new Date(Date.now() + OFFSET_MS).getUTCHours();
  if (localHour >= hour) run();
  schedule();
  return () => clearTimeout(timer);
}

module.exports = {
  MONTHS,
  isLeapYear,
  daysInMonth,
  validateBirthday,
  formatBirthday,
  colomboToday,
  birthdaysCelebratedOn,
  daysUntil,
  validateCampaign,
  payBirthdayBonus,
  runBirthdayCampaign,
  upcomingBirthdays,
  cronAuthorised,
  msUntilNextRun,
  startBirthdaySchedule,
};
