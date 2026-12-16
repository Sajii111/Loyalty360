const { generateCardCode, normaliseCardCode, formatCardCode, qrValue, ALPHABET } = require('../services/cards');

describe('QR member card codes', () => {
  test('codes are 8 characters from the look-alike-free alphabet', () => {
    for (let i = 0; i < 500; i++) {
      const code = generateCardCode();
      expect(code).toHaveLength(8);
      for (const ch of code) expect(ALPHABET).toContain(ch);
    }
  });

  test('codes are random (no repeats in 2,000 draws)', () => {
    const seen = new Set(Array.from({ length: 2000 }, generateCardCode));
    expect(seen.size).toBe(2000);
  });

  test('accepts what a scanner, a QR or a cashier sends', () => {
    expect(normaliseCardCode('L360:K7QM2XRP')).toBe('K7QM2XRP');
    expect(normaliseCardCode('l360:k7qm2xrp')).toBe('K7QM2XRP');
    expect(normaliseCardCode('K7QM-2XRP')).toBe('K7QM2XRP');
    expect(normaliseCardCode(' k7qm 2xrp ')).toBe('K7QM2XRP');
  });

  test('rejects anything that cannot be a card code, before any database search', () => {
    expect(normaliseCardCode('K7QM2XR')).toBeNull(); // too short
    expect(normaliseCardCode('K7QM2XRPA')).toBeNull(); // too long
    expect(normaliseCardCode('K7QM0XRP')).toBeNull(); // 0 is not in the alphabet
    expect(normaliseCardCode('+94771234567')).toBeNull(); // a phone number
    expect(normaliseCardCode({ $ne: null })).toBeNull(); // NoSQL operator object
    expect(normaliseCardCode(undefined)).toBeNull();
    expect(normaliseCardCode('x'.repeat(100))).toBeNull();
  });

  test('display and QR formats', () => {
    expect(formatCardCode('K7QM2XRP')).toBe('K7QM-2XRP');
    expect(qrValue('K7QM2XRP')).toBe('L360:K7QM2XRP');
  });
});
