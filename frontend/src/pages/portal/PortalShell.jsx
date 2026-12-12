import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut, UserRound, WalletCards } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { ThemeToggle } from '../../lib/theme';
import Logo from '../../components/Logo';
import PageTransition from '../../components/PageTransition';
import { SkipLink, useFrame } from '../../components/AppShell';
import { cx } from '../../components/ui';

// The customer's area: each page opens on the dark brand frame (the card, the greeting),
// then a light sheet slides up over it with the details
export default function PortalShell() {
  useFrame();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const link = ({ isActive }) =>
    cx(
      'inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-[background-color,color] duration-150 pointer-coarse:h-11',
      isActive ? 'bg-white text-forest-950 dark:bg-white/[.12] dark:text-white' : 'text-white/65 hover:bg-white/[.07] hover:text-white'
    );
  return (
    <div className="relative min-h-dvh overflow-x-clip bg-frame">
      <SkipLink />
      {/* The light on the dark frame: warm gold top right, the brand teal lower left. It sits behind
          the header and the page's opening, and fades out before the sheet's end. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[1100px]" aria-hidden="true">
        <div className="absolute -right-[14%] -top-[260px] size-[780px] rounded-full bg-[radial-gradient(closest-side,rgba(244,178,62,.15),transparent)]" />
        <div className="absolute -left-[18%] top-[220px] size-[720px] rounded-full bg-[radial-gradient(closest-side,rgba(31,138,126,.22),transparent)]" />
      </div>
      <header className="relative z-20 pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <NavLink to="/portal" aria-label="Loyalty360 wallet" className="rounded-lg">
            <Logo light className="max-sm:[&>span:last-child]:hidden" />
          </NavLink>
          <nav className="flex items-center gap-1" aria-label="Your account">
            <NavLink to="/portal" end className={link}>
              <WalletCards className="size-4" aria-hidden="true" /> Wallet
            </NavLink>
            <NavLink to="/portal/account" className={link}>
              <UserRound className="size-4" aria-hidden="true" /> Account
            </NavLink>
            <span className="mx-1 h-6 w-px bg-white/10" aria-hidden="true" />
            <ThemeToggle onDark className="size-10 pointer-coarse:size-11" />
            <button
              onClick={() => {
                signOut();
                navigate('/login');
              }}
              className="grid size-10 place-items-center rounded-[10px] text-white/65 transition-colors hover:bg-white/10 hover:text-white pointer-coarse:size-11"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="size-[18px]" />
            </button>
          </nav>
        </div>
      </header>
      <PageTransition>
        <Outlet />
      </PageTransition>
    </div>
  );
}

// The light sheet each portal page puts its details on
export function PortalSheet({ children, className }) {
  return (
    <main id="main" tabIndex={-1} className={cx('relative z-10 mx-auto min-h-[50dvh] max-w-[1200px] rounded-t-[28px] bg-surface px-5 pb-20 pt-9 outline-none sm:px-8 lg:mb-3 lg:rounded-b-[28px] lg:px-12 lg:pt-12 dark:ring-1 dark:ring-inset dark:ring-white/[.04]', className)}>
      {children}
    </main>
  );
}
