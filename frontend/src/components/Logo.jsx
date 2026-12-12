// The mark: a path that turns back on itself (customers coming back) and the point they earn.
// `light` is for dark grounds (the frame, the landing page's green bands); otherwise it follows the theme.
// `compact` shows the mark alone.
export function Mark({ light = false, className = 'size-8' }) {
  const tile = light ? '#F4B23E' : 'var(--c-logo-tile)';
  const stroke = light ? '#06231F' : 'var(--c-logo-mark)';
  const dot = light ? '#06231F' : 'var(--c-logo-dot)';
  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="64" height="64" rx="18" style={{ fill: tile }} />
      <path d="M22 18v18a10 10 0 0 0 20 0" fill="none" style={{ stroke }} strokeWidth="7.5" strokeLinecap="round" />
      <circle cx="42" cy="22" r="6" style={{ fill: dot }} />
    </svg>
  );
}

export default function Logo({ light = false, className = '', compact = false, markClassName = 'size-8' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`} translate="no">
      <Mark light={light} className={markClassName} />
      {!compact && (
        <span className="text-[21px] font-bold leading-none tracking-[-0.04em]" style={{ color: light ? '#fff' : 'var(--c-wordmark)' }}>
          Loyalty<span className="font-medium opacity-55">360</span>
        </span>
      )}
    </span>
  );
}
