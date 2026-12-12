const crypto = require('crypto');

// Redemption codes: 6 characters from an alphabet without look-alikes (no 0/O, 1/I/L),
// shown as "K7Q-2MX" so a cashier can read it off a phone at a glance.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function generateCode() {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

// Accepts "k7q-2mx", "K7Q 2MX" or "K7Q2MX" and returns "K7Q2MX" (or null if it cannot be a code)
function normaliseCode(input) {
  const s = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{6}$/.test(s) ? s : null;
}

const formatCode = (code) => (code ? `${code.slice(0, 3)}-${code.slice(3)}` : null);

module.exports = { generateCode, normaliseCode, formatCode };
