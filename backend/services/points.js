const { AppError } = require('../middleware/errors');

// Convert a rupee amount from the user ("5000" or 5000.50) to integer cents.
function toCents(amount) {
  const n = typeof amount === 'string' ? Number(amount.trim()) : amount;
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new AppError(400, 'Purchase amount must be a number');
  const cents = Math.round(n * 100);
  if (cents <= 0) throw new AppError(400, 'Purchase amount must be greater than zero');
  if (cents > 100_000_000_00) throw new AppError(400, 'Purchase amount is too large');
  return cents;
}

function validateRules(rules) {
  const ok =
    rules &&
    Number.isInteger(rules.purchaseAmount) &&
    Number.isInteger(rules.points) &&
    rules.purchaseAmount >= 1 &&
    rules.points >= 1;
  if (!ok) throw new AppError(400, 'Invalid loyalty rule: purchaseAmount and points must be whole numbers of at least 1');
  return { purchaseAmount: rules.purchaseAmount, points: rules.points };
}

// Formula from the brief: floor(purchase amount / purchase unit) x points per unit
// e.g. Rs. 5,000 with 1 point per Rs. 100 -> floor(5000 / 100) x 1 = 50
function calculatePoints(amountCents, rules) {
  const { purchaseAmount, points } = validateRules(rules);
  const unitCents = purchaseAmount * 100;
  return Math.floor(amountCents / unitCents) * points;
}

module.exports = { toCents, calculatePoints, validateRules };
