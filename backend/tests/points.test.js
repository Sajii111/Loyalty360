const { calculatePoints, toCents } = require('../services/points');

describe('Points formula: floor(amount / unit) x points', () => {
  test.each([
    ['ABC Supermarket 1 per Rs.100', 5000, { purchaseAmount: 100, points: 1 }, 50],
    ['Royal Restaurant 2 per Rs.100', 5000, { purchaseAmount: 100, points: 2 }, 100],
    ['Fashion Lanka 5 per Rs.100', 5000, { purchaseAmount: 100, points: 5 }, 250],
    ['rounds down partial units', 199.99, { purchaseAmount: 100, points: 1 }, 1],
    ['below one unit earns 0', 99, { purchaseAmount: 100, points: 1 }, 0],
  ])('%s', (_, amount, rules, expected) => {
    expect(calculatePoints(toCents(amount), rules)).toBe(expected);
  });

  test('rejects zero, negative and non-numeric amounts', () => {
    expect(() => toCents(0)).toThrow('greater than zero');
    expect(() => toCents(-500)).toThrow('greater than zero');
    expect(() => toCents('abc')).toThrow('must be a number');
  });

  test('rejects invalid rules', () => {
    expect(() => calculatePoints(10000, { purchaseAmount: 0, points: 1 })).toThrow('Invalid loyalty rule');
    expect(() => calculatePoints(10000, { purchaseAmount: 100, points: -2 })).toThrow('Invalid loyalty rule');
    expect(() => calculatePoints(10000, { purchaseAmount: 100.5, points: 1 })).toThrow('Invalid loyalty rule');
  });

  test('uses integer cents (no floating point drift)', () => {
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents('5000.50')).toBe(500050);
  });
});

describe('Input hardening', () => {
  const { requireObjectId } = require('../services/loyalty');
  test('rejects NoSQL operator objects and missing ids', () => {
    expect(() => requireObjectId({ $gt: '' }, 'customerId')).toThrow('valid customerId');
    expect(() => requireObjectId(undefined, 'customerId')).toThrow('valid customerId');
    expect(() => requireObjectId('not-an-id', 'customerId')).toThrow('valid customerId');
    expect(String(requireObjectId('665f1c2b9a1e4b0012345678', 'customerId'))).toBe('665f1c2b9a1e4b0012345678');
  });
});
