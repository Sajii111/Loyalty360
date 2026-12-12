const { AppError } = require('../middleware/errors');

// Sri Lanka has no daylight saving time: local time is always UTC+05:30.
const TIMEZONE = 'Asia/Colombo';
const OFFSET_MS = 330 * 60 * 1000;
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const PERIODS = ['today', '7d', '30d', 'all'];

const startOfLocalDay = (date) => new Date(Math.floor((date.getTime() + OFFSET_MS) / DAY) * DAY - OFFSET_MS);

function startOfLocalMonth(date) {
  const local = new Date(date.getTime() + OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - OFFSET_MS);
}

function addLocalMonths(monthStart, n) {
  const local = new Date(monthStart.getTime() + OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + n, 1) - OFFSET_MS);
}

/**
 * A reporting period, in Sri Lanka time.
 *   today -> since local midnight, by hour, compared with yesterday up to the same time
 *   7d    -> the last 7 days including today, by day, compared with the 7 days before
 *   30d   -> the last 30 days including today, by day, compared with the 30 days before
 *   all   -> everything, by month, no comparison
 */
function periodRange(period = '30d', now = new Date()) {
  if (!PERIODS.includes(period)) throw new AppError(400, 'period must be one of: today, 7d, 30d, all');
  const today = startOfLocalDay(now);
  if (period === 'today') {
    return { period, from: today, to: now, unit: 'hour', prev: { from: new Date(today - DAY), to: new Date(now - DAY) } };
  }
  if (period === '7d' || period === '30d') {
    const days = period === '7d' ? 7 : 30;
    const from = new Date(today - (days - 1) * DAY);
    return { period, from, to: now, unit: 'day', prev: { from: new Date(from - days * DAY), to: from } };
  }
  return { period, from: null, to: now, unit: 'month', prev: null };
}

// Every bucket start in the range, so charts get a zero for quiet hours, days and months
function bucketStarts(range, firstActivity) {
  const out = [];
  if (range.unit === 'hour') {
    for (let t = range.from.getTime(); t <= range.to.getTime(); t += HOUR) out.push(new Date(t));
  } else if (range.unit === 'day') {
    for (let t = range.from.getTime(); t <= range.to.getTime(); t += DAY) out.push(new Date(t));
  } else {
    const last = startOfLocalMonth(range.to);
    let m = startOfLocalMonth(firstActivity || range.to);
    // At most 24 months on the chart; earlier activity still counts in the totals
    if ((last - m) / DAY > 24 * 31) m = addLocalMonths(last, -23);
    for (; m <= last; m = addLocalMonths(m, 1)) out.push(m);
  }
  return out;
}

// Bucket start for $group. $dateTrunc applies a time zone to days and months but truncates hours in UTC,
// and Sri Lanka is UTC+05:30, so shift into local time, truncate, and shift back: right for every unit.
const bucketKey = (unit, field = '$createdAt') => ({
  $subtract: [{ $dateTrunc: { date: { $add: [field, OFFSET_MS] }, unit } }, OFFSET_MS],
});

// Mongo $match fragment for a range ({} for all time)
const createdIn = (r) => (r && r.from ? { createdAt: { $gte: r.from, $lt: r.to } } : {});

module.exports = { TIMEZONE, PERIODS, periodRange, bucketStarts, bucketKey, createdIn, startOfLocalDay };
