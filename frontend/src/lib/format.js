const lkr = new Intl.NumberFormat('en-LK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const rupees = (cents = 0) => `Rs. ${lkr.format(cents / 100)}`;
export const num = (n = 0) => new Intl.NumberFormat('en-LK').format(n);
export const dateTime = (d) =>
  new Date(d).toLocaleString('en-LK', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const date = (d) => new Date(d).toLocaleDateString('en-LK', { day: 'numeric', month: 'short', year: 'numeric' });
export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

// Same formula as the backend: floor(amount / unit) x points
export function previewPoints(amountRupees, rules) {
  const a = Number(amountRupees);
  if (!rules || !Number.isFinite(a) || a <= 0) return 0;
  return Math.floor(Math.round(a * 100) / (rules.purchaseAmount * 100)) * rules.points;
}

// "just now", "12 min ago", "3 h ago", then the date
export function ago(d) {
  if (!d) return null;
  const m = Math.round((Date.now() - new Date(d)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  if (days < 7) return days === 1 ? 'yesterday' : `${days} days ago`;
  return new Date(d).toLocaleDateString('en-LK', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Colombo' });
}

// "Saturday 12 December"
export const longDay = (d = new Date()) => new Date(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Colombo' });
