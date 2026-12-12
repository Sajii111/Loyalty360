import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { jumpToTop } from './lib/smoothScroll';
import { AuthProvider, homeFor, useAuth } from './lib/auth';
import { ToastProvider } from './components/ui';
import AppShell from './components/AppShell';
import AuthPage from './pages/AuthPage';

// Each area loads on its own, so a customer never downloads the admin console or the landing page's animation library
const Landing = lazy(() => import('./pages/landing/Landing'));
const Overview = lazy(() => import('./pages/dashboard/Overview'));
const Counter = lazy(() => import('./pages/dashboard/Counter'));
const Checkout = lazy(() => import('./pages/dashboard/Checkout'));
const Customers = lazy(() => import('./pages/dashboard/Customers'));
const Rewards = lazy(() => import('./pages/dashboard/Rewards'));
const Messages = lazy(() => import('./pages/dashboard/Messages'));
const Billing = lazy(() => import('./pages/dashboard/Billing'));
const Settings = lazy(() => import('./pages/dashboard/Settings'));
const PortalShell = lazy(() => import('./pages/portal/PortalShell'));
const Wallet = lazy(() => import('./pages/portal/Wallet'));
const Account = lazy(() => import('./pages/portal/Account'));
const AdminShell = lazy(() => import('./pages/admin/AdminShell'));
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'));
const AdminBusinesses = lazy(() => import('./pages/admin/AdminBusinesses'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));

const Loading = () => (
  <div className="grid min-h-dvh place-items-center text-sm text-slate" role="status">
    Loading…
  </div>
);

// A new page starts at its top (links to a #section on the same page keep their place)
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) jumpToTop();
  }, [pathname, hash]);
  return null;
}

// Only lets users with one of the given roles in; others go to their own home page
function Guard({ roles, children }) {
  const { loading, user } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return children;
}

// The dashboard's first page: the counter for cashiers, the overview for owners
function DashboardHome() {
  const { user } = useAuth();
  return user.role === 'cashier' ? <Counter /> : <Overview />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <ScrollToTop />
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<AuthPage />} />
              <Route path="/dashboard" element={<Guard roles={['owner', 'cashier']}><AppShell /></Guard>}>
                <Route index element={<DashboardHome />} />
                <Route path="counter" element={<Counter />} />
                <Route path="checkout" element={<Checkout />} />
                <Route path="customers" element={<Customers />} />
                <Route path="rewards" element={<Rewards />} />
                <Route path="messages" element={<Messages />} />
                <Route path="billing" element={<Guard roles={['owner']}><Billing /></Guard>} />
                <Route path="settings" element={<Settings />} />
              </Route>
              <Route path="/portal" element={<Guard roles={['customer']}><PortalShell /></Guard>}>
                <Route index element={<Wallet />} />
                <Route path="account" element={<Account />} />
              </Route>
              <Route path="/admin" element={<Guard roles={['admin']}><AdminShell /></Guard>}>
                <Route index element={<AdminOverview />} />
                <Route path="businesses" element={<AdminBusinesses />} />
                <Route path="users" element={<AdminUsers />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
