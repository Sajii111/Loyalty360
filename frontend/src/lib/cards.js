// Member card codes (same rules as backend/services/cards.js).
// The QR holds "L360:K7QM2XRP": a random code, never a phone number, name or database id.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PREFIX = 'L360:';

// "L360:K7QM2XRP", "k7qm-2xrp", "K7QM 2XRP" -> "K7QM2XRP"; anything else -> null
export function normaliseCardCode(input) {
  if (typeof input !== 'string' || input.length > 40) return null;
  let s = input.trim().toUpperCase();
  if (s.startsWith(PREFIX)) s = s.slice(PREFIX.length);
  s = s.replace(/[\s-]/g, '');
  if (s.length !== 8) return null;
  for (const ch of s) if (!ALPHABET.includes(ch)) return null;
  return s;
}

export const formatCardCode = (code) => (code ? `${code.slice(0, 4)}-${code.slice(4)}` : '');
export const qrValue = (code) => `${PREFIX}${code}`;
// A scanner "typing" into a box sends the prefix first, so this tells a scan apart from a typed name
export const looksScanned = (text) => typeof text === 'string' && text.trim().toUpperCase().startsWith(PREFIX);
