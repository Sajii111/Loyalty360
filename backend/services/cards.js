const crypto = require('crypto');

// Member card codes for the QR on each wallet card.
// 8 characters from an alphabet without look-alikes (no 0/O, 1/I/L), shown as "K7QM-2XRP".
// The code is random: it holds no phone number, name or database id, so a photo of the card reveals nothing.
// 31^8 ≈ 850 billion possible codes, and each code is only looked up inside one shop.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LENGTH = 8;
const QR_PREFIX = 'L360:'; // what the QR holds: "L360:K7QM2XRP"

function generateCardCode() {
  // rejection sampling keeps every character equally likely
  let out = '';
  while (out.length < LENGTH) {
    const b = crypto.randomBytes(1)[0];
    if (b < 248) out += ALPHABET[b % ALPHABET.length]; // 248 = 8 * 31
  }
  return out;
}

// Accepts what a scanner or a cashier sends: "L360:K7QM2XRP", "k7qm-2xrp", "K7QM 2XRP".
// Returns "K7QM2XRP", or null if it cannot be a card code. Checked BEFORE any database search
// (same protection against injection as everywhere else: only a plain 8-letter string reaches MongoDB).
function normaliseCardCode(input) {
  if (typeof input !== 'string' || input.length > 40) return null;
  let s = input.trim().toUpperCase();
  if (s.startsWith(QR_PREFIX)) s = s.slice(QR_PREFIX.length);
  s = s.replace(/[\s-]/g, '');
  if (s.length !== LENGTH) return null;
  for (const ch of s) if (!ALPHABET.includes(ch)) return null;
  return s;
}

const formatCardCode = (code) => (code ? `${code.slice(0, 4)}-${code.slice(4)}` : null);
const qrValue = (code) => (code ? `${QR_PREFIX}${code}` : null);

// One-off update: memberships created before QR cards existed get a code. Safe to run on every start.
async function backfillCardCodes(LoyaltyAccount) {
  const missing = await LoyaltyAccount.find({ cardCode: { $in: [null, ''] } }, { _id: 1 }).lean();
  for (const { _id } of missing) {
    // a retry loop covers the (astronomically unlikely) case of a duplicate code in the same shop
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await LoyaltyAccount.updateOne({ _id, cardCode: { $in: [null, ''] } }, { $set: { cardCode: generateCardCode() } });
        break;
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
    }
  }
  return missing.length;
}

module.exports = { generateCardCode, normaliseCardCode, formatCardCode, qrValue, backfillCardCodes, ALPHABET, LENGTH, QR_PREFIX };
