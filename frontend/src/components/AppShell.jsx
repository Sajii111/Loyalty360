import { Outlet, useNavigate } from 'react-router-dom';
import { Suspense, useEffect, useState } from 'react';
import { Drawer } from '@base-ui/react/drawer';
import { BarChart3, Bell, CreditCard, Crown, Gift, LogOut, Menu, ScanLine, Settings, Store, UserRound, Users } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { ThemeToggle, useTopColor } from '../lib/theme';
import Logo, { Mark } from './Logo';
import PageTransition from './PageTransition';
import { Rail, RailGroup, RailLink, useRailPin } from './Rail';
import { Avatar, Skeleton, cx } from './ui';

export const FRAME = { light: '#06231F', dark: '#020907' };

// Grouped by what the person is doing: today's work, the people, the shop itself
const groups = [
  {
    label: 'Today',
    items: [
      { to: '/dashboard', end: true, label: 'Overview', icon: BarChart3, owner: true },
      { to: '/dashboard/counter', label: 'Counter', icon: Store, owner: true },
      { to: '/dashboard', end: true, label: 'Counter', icon: Store, cashier: true },
      { to: '/dashboard/checkout', label: 'New purchase', icon: ScanLine },
    ],
  },
  {
    label: 'People',
    items: [
      { to: '/dashboard/customers', label: 'Customers', icon: Users },
      { to: '/dashboard/messages', label: 'Messages', icon: Bell },
    ],
  },
  {
    label: 'Shop',
    items: [
      { to: '/dashboard/rewards', label: 'Rewards', icon: Gift },
      { to: '/dashboard/billing', label: 'Plan & billing', icon: CreditCard, owner: true },
      { to: '/dashboard/settings', label: 'Settings', icon: Settings, owner: true },
      { to: '/dashboard/settings', label: 'Your account', icon: UserRound, cashier: true },
    ],
  },
];

// While the app is open, the space around the page (and the phone's overscroll) is the frame colour
export function useFrame() {
  useTopColor(FRAME);
  useEffect(() => {
    document.documentElement.classList.add('framed');
    return () => document.documentElement.classList.remove('framed');
  }, []);
}

// The rail's first two rows: the logo, then whose dashboard this is
export function RailBrand({ tile, title, subtitle }) {
  return (
    <>
      <div className="rail-item mb-5 cursor-default">
        <span className="rail-icon">
          <Mark light className="size-8" />
        </span>
        <span className="rail-label text-[19px] font-bold leading-none tracking-[-0.04em]" translate="no">
          Loyalty<span className="font-medium opacity-55">360</span>
        </span>
      </div>
      <div className="rail-item mb-4 cursor-default" title={title}>
        <span className="rail-icon">
          <span className="grid size-9 place-items-center rounded-[11px] bg-white/[.1] text-[15px] font-bold ring-1 ring-inset ring-white/15" aria-hidden="true">
            {tile}
          </span>
        </span>
        <span className="rail-label min-w-0 flex-1 pl-1">
          <span className="block truncate text-sm font-semibold leading-tight">{title}</span>
          <span className="mt-0.5 block truncate text-xs text-white/55">{subtitle}</span>
        </span>
      </div>
    </>
  );
}

// The signed-in person, the theme switch and signing out
export function RailUser() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="rail-item cursor-default">
      <span className="rail-icon">
        <Avatar name={user.name} className="size-9 bg-white/[.12] text-white" />
      </span>
      <span className="rail-label min-w-0 flex-1 pl-1">
        <span className="block truncate text-sm font-semibold leading-tight">{user.name}</span>
        <span className="block text-xs capitalize text-white/55">{user.role}</span>
      </span>
      <span className="rail-label flex shrink-0 items-center">
        <ThemeToggle onDark />
        <button
          onClick={() => {
            signOut();
            navigate('/login');
          }}
          className="grid size-9 place-items-center rounded-[10px] text-white/65 transition-colors hover:bg-white/10 hover:text-white"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut className="size-4" />
        </button>
      </span>
    </div>
  );
}

function ShopRail({ drawer = false, pinned, onTogglePin }) {
  const { user, business, entitlement } = useAuth();
  const allowed = (n) => (!n.owner || user.role === 'owner') && (!n.cashier || user.role === 'cashier');
  const plan = (
    <>
      {entitlement?.premium ? (
        <span className="inline-flex items-center gap-1 text-white/85">
          <Crown className="size-3" aria-hidden="true" /> Premium
        </span>
      ) : (
        'Free plan'
      )}{' '}
      · {business?.loyaltyRules?.points} pt per Rs. {business?.loyaltyRules?.purchaseAmount}
    </>
  );
  return (
    <Rail drawer={drawer} pinned={pinned} onTogglePin={onTogglePin} label="Dashboard menu" footer={<RailUser />}>
      <RailBrand tile={(business?.name || '?').trim()[0]?.toUpperCase()} title={business?.name} subtitle={plan} />
      <nav aria-label="Dashboard" className="-mx-3 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3">
        {groups.map((g) => {
          const items = g.items.filter(allowed);
          if (!items.length) return null;
          return (
            <RailGroup key={g.label} label={g.label}>
              {items.map(({ to, end, label, icon }) => (
                <li key={to + label}>
                  <RailLink to={to} end={end} icon={icon}>
                    {label}
                  </RailLink>
                </li>
              ))}
            </RailGroup>
          );
        })}
      </nav>
    </Rail>
  );
}

// The menu on phones: the same sidebar in a drawer (Base UI: focus stays inside, Escape and a swipe close it)
export function PhoneMenu({ children, label = 'Menu' }) {
  const [open, setOpen] = useState(false);
  return (
    <Drawer.Root open={open} onOpenChange={setOpen} swipeDirection="left">
      <Drawer.Trigger className="grid size-11 place-items-center rounded-[10px] text-white/80 transition-colors hover:bg-white/10 hover:text-white" aria-label="Open menu">
        <Menu className="size-5" />
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className="drawer-backdrop fixed inset-0 z-40 bg-black/55 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Drawer.Viewport className="fixed inset-0 z-50 flex justify-start">
          <Drawer.Popup
            className="drawer-panel h-full w-[min(300px,86vw)] overflow-hidden pt-[env(safe-area-inset-top)] outline-none [transform:translateX(var(--drawer-swipe-movement-x,0px))] data-[swiping]:duration-0 data-[ending-style]:[transform:translateX(-100%)] data-[starting-style]:[transform:translateX(-100%)]"
            onClick={(e) => {
              // A tap on a link closes the menu after the page changes
              if (e.target.closest('a')) setOpen(false);
            }}
          >
            <Drawer.Title className="sr-only">{label}</Drawer.Title>
            {children}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

// The page sheet: a white page inside the dark frame, with the page settling in on each change
export function Sheet({ children, width = 'max-w-[1240px]' }) {
  return (
    <div className="min-w-0 lg:py-2.5 lg:pr-2.5">
      <main id="main" tabIndex={-1} className="min-h-[calc(100dvh-60px)] rounded-t-[22px] bg-surface outline-none lg:min-h-[calc(100dvh-20px)] lg:rounded-[22px] dark:ring-1 dark:ring-inset dark:ring-white/[.04]">
        <div className={cx('mx-auto px-5 pb-20 pt-8 sm:px-8 lg:px-12 lg:pt-12 xl:px-14', width)}>
          {/* A page that is still downloading shows its outline here, inside the sheet, not a blank screen */}
          <Suspense fallback={<PageLoading />}>
            <PageTransition>{children}</PageTransition>
          </Suspense>
        </div>
      </main>
    </div>
  );
}

function PageLoading() {
  return (
    <div role="status" aria-label="Loading…">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="mt-4 h-4 w-96 max-w-full" />
      <Skeleton className="mt-12 h-28 w-full" />
      <Skeleton className="mt-10 h-64 w-full" />
    </div>
  );
}

export function PhoneBar({ menu }) {
  return (
    <div className="sticky top-0 z-30 flex items-center justify-between bg-frame/80 px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-white backdrop-blur-xl backdrop-saturate-150 lg:hidden">
      {menu}
      <Logo light />
      <ThemeToggle onDark className="size-11" />
    </div>
  );
}

export const SkipLink = () => (
  <a href="#main" className="sr-only z-50 rounded-lg bg-surface px-4 py-2 font-semibold text-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
    Skip to content
  </a>
);

// The rail column: slim while the rail tucks away (it opens over the page), wide when pinned open
export function RailColumn({ children }) {
  return (
    <aside className="sticky top-0 z-40 hidden h-dvh lg:block">
      <div className="absolute inset-y-2.5 left-2.5">{children}</div>
    </aside>
  );
}
export const shellGrid = (pinned) => cx('min-h-dvh bg-frame lg:grid lg:transition-[grid-template-columns] lg:duration-300', pinned ? 'lg:grid-cols-[274px_minmax(0,1fr)]' : 'lg:grid-cols-[90px_minmax(0,1fr)]');

export default function AppShell() {
  useFrame();
  const [pinned, togglePin] = useRailPin();
  return (
    <div className={shellGrid(pinned)}>
      <SkipLink />
      <RailColumn>
        <ShopRail pinned={pinned} onTogglePin={togglePin} />
      </RailColumn>
      <PhoneBar
        menu={
          <PhoneMenu label="Dashboard menu">
            <ShopRail drawer />
          </PhoneMenu>
        }
      />
      <Sheet>
        <Outlet />
      </Sheet>
    </div>
  );
}
