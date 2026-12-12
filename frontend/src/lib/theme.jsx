import { useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Moon, Sun } from 'lucide-react';

const KEY = 'l360_theme';
const META = { light: '#F3F6F5', dark: '#050E0C' };

const current = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

// A page whose top is a dark band asks the browser bar to match it (see useTopColor).
// The colour can differ by theme: { light: '#06231F', dark: '#020907' }.
let topColour = null;
const paintBar = () => {
  const meta = document.querySelector('meta[name="theme-color"]');
  const top = topColour && (typeof topColour === 'string' ? topColour : topColour[current()]);
  if (meta) meta.content = top || META[current()];
};

function apply(theme) {
  document.documentElement.dataset.theme = theme;
  paintBar();
}

// The browser's top bar takes this colour while the page is open (the landing hero, the wallet's header)
export function useTopColor(colour) {
  const key = typeof colour === 'string' ? colour : `${colour?.light}|${colour?.dark}`;
  useEffect(() => {
    topColour = colour;
    paintBar();
    return () => {
      topColour = null;
      paintBar();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

// Light or dark. The choice is saved; until then the system setting decides (see the script in index.html).
export function useTheme() {
  const [theme, setTheme] = useState(current);

  useEffect(() => {
    // Follow the system while the person has not chosen
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => {
      if (localStorage.getItem(KEY)) return;
      const next = e.matches ? 'dark' : 'light';
      apply(next);
      setTheme(next);
    };
    mq.addEventListener('change', onChange);
    // Keep several toggles on one page in step
    const onSync = () => setTheme(current());
    window.addEventListener('l360-theme', onSync);
    return () => {
      mq.removeEventListener('change', onChange);
      window.removeEventListener('l360-theme', onSync);
    };
  }, []);

  const toggle = useCallback(() => {
    const next = current() === 'dark' ? 'light' : 'dark';
    const commit = () => {
      apply(next);
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* private mode: the choice lasts for this page only */
      }
      // Every toggle on the page (and the toasts) re-render before the new look is captured
      flushSync(() => {
        setTheme(next);
        window.dispatchEvent(new Event('l360-theme'));
      });
    };
    // The old look dissolves into the new one where the browser can (Chrome, Edge, Safari 18);
    // elsewhere the switch is instant
    if (typeof document.startViewTransition === 'function') document.startViewTransition(commit);
    else commit();
  }, []);

  return { theme, toggle };
}

export function ThemeToggle({ className = '', onDark = false }) {
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
      className={`grid size-9 shrink-0 place-items-center rounded-[10px] transition-colors ${
        onDark ? 'text-white/70 hover:bg-white/10 hover:text-white' : 'text-slate hover:bg-forest-50 hover:text-ink'
      } ${className}`}
    >
      {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
    </button>
  );
}
