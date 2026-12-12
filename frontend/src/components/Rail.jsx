import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Pin, PinOff } from 'lucide-react';
import { cx } from './ui';

/* The side rail: a slim strip of icons that opens into a glass panel with labels while the pointer is
   on it (or keyboard focus is in it), and closes again when you move away. Owners who want it open
   all the time pin it; the choice is remembered on this device. On phones the same content sits in the
   menu drawer, always open. */

const PIN_KEY = 'l360_rail';

export function useRailPin() {
  const [pinned, setPinned] = useState(() => {
    try {
      return localStorage.getItem(PIN_KEY) === 'pinned';
    } catch {
      return false;
    }
  });
  const toggle = useCallback(() => {
    setPinned((p) => {
      try {
        localStorage.setItem(PIN_KEY, p ? 'auto' : 'pinned');
      } catch {
        /* private mode: lasts for this page only */
      }
      return !p;
    });
  }, []);
  return [pinned, toggle];
}

export function Rail({ pinned, onTogglePin, label, children, footer, drawer = false }) {
  const [hover, setHover] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const timer = useRef();
  const panel = useRef(null);
  const open = drawer || pinned || hover || keyboard;
  useEffect(() => () => clearTimeout(timer.current), []);

  // A short wait before opening (passing over it on the way somewhere else) and before closing
  const enter = (e) => {
    if (e.pointerType !== 'mouse' || drawer) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setHover(true), 80);
  };
  const leave = (e) => {
    if (e.pointerType !== 'mouse' || drawer) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setHover(false), 260);
  };
  // The light on the glass follows the pointer (no re-render: a CSS variable on the panel)
  const move = (e) => {
    const r = panel.current?.getBoundingClientRect();
    if (!r) return;
    panel.current.style.setProperty('--mx', `${e.clientX - r.left}px`);
    panel.current.style.setProperty('--my', `${e.clientY - r.top}px`);
  };

  return (
    <div
      ref={panel}
      data-open={open || undefined}
      data-drawer={drawer || undefined}
      onPointerEnter={enter}
      onPointerLeave={leave}
      onPointerMove={drawer ? undefined : move}
      onFocus={(e) => {
        // Opens for keyboard users; a mouse click on a link does not keep it open
        if (e.target.matches?.(':focus-visible')) setKeyboard(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setKeyboard(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && keyboard && !pinned) {
          setKeyboard(false);
          setHover(false);
          document.activeElement?.blur?.();
        }
      }}
      className={cx('rail glass-dark flex h-full flex-col text-white', drawer ? 'w-full rounded-none' : 'rounded-[22px]')}
    >
      <div className="relative z-[1] flex min-h-0 flex-1 flex-col px-3 pb-3 pt-4">
        {children}
        <div className="mt-3 border-t border-white/10 pt-3">
          {footer}
          {!drawer && onTogglePin && (
            <button
              type="button"
              onClick={onTogglePin}
              aria-pressed={pinned}
              className="rail-item mt-1 text-white/55 hover:bg-white/[.07] hover:text-white"
              title={pinned ? 'Let the menu tuck away' : 'Keep the menu open'}
            >
              <span className="rail-icon">{pinned ? <PinOff className="size-[18px]" aria-hidden="true" /> : <Pin className="size-[18px]" aria-hidden="true" />}</span>
              <span className="rail-label text-sm font-medium">{pinned ? 'Let it tuck away' : 'Keep it open'}</span>
            </button>
          )}
        </div>
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

// One row: the icon sits in a fixed square on the left, the label appears beside it when the rail opens
export function RailLink({ to, end, icon: Icon, children, onClick }) {
  return (
    <NavLink to={to} end={end} onClick={onClick} className={({ isActive }) => cx('rail-item', isActive ? 'rail-item-active' : 'text-white/70 hover:bg-white/[.08] hover:text-white')}>
      <span className="rail-icon">
        <Icon className="size-[19px]" aria-hidden="true" />
      </span>
      <span className="rail-label text-[15px] font-medium">{children}</span>
    </NavLink>
  );
}

// A group heading: a word when open, a short line when tucked away
export function RailGroup({ label, children }) {
  return (
    <div className="mt-5 first:mt-0">
      <p className="relative mb-1.5 h-4 px-3 text-xs font-medium text-white/45">
        <span className="rail-label">{label}</span>
        <span className="rail-divider absolute left-[18px] top-1/2 h-px w-5 bg-white/15" aria-hidden="true" />
      </p>
      <ul className="flex flex-col gap-1">{children}</ul>
    </div>
  );
}
