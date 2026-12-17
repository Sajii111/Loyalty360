import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth, homeFor } from '../lib/auth';
import Logo from '../components/Logo';
import LoyaltyCard from '../components/LoyaltyCard';
import { Button, ErrorNote, Field, Input, PasswordInput, cx } from '../components/ui';

const tabs = [
  { id: 'login', label: 'Sign in' },
  { id: 'business', label: 'Register business' },
  { id: 'customer', label: 'Customer account' },
];

export default function AuthPage() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [tab, setTab] = useState(() => (['login', 'business', 'customer'].includes(params.get('tab')) ? params.get('tab') : 'login'));
  const [form, setForm] = useState({ purchaseAmount: 100, points: 1, category: 'Supermarket' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homeFor(user.role)} replace />;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const path = { login: '/auth/login', business: '/auth/register-business', customer: '/auth/register-customer' }[tab];
      const me = await signIn(path, form);
      navigate(homeFor(me?.user?.role), { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-enter grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Brand side */}
      <section className="grain relative isolate hidden overflow-hidden bg-forest-950 px-14 py-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(80%_70%_at_70%_70%,#0F4A41_0%,#082C27_45%,#06231F_80%)]" aria-hidden="true" />
        <div className="pointer-events-none absolute bottom-[8%] right-[6%] -z-10 size-[520px] rounded-full bg-[radial-gradient(closest-side,rgba(244,178,62,.22),transparent)]" aria-hidden="true" />
        <Link to="/" className="self-start rounded-lg" aria-label="Loyalty360 home">
          <Logo light />
        </Link>
        <div className="my-auto">
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-[12ch] font-display text-[clamp(56px,5.2vw,88px)] font-extrabold leading-[0.92] tracking-[-0.03em]"
          >
            Every purchase, <span className="text-saffron-500">remembered.</span>
          </motion.h1>
          <p className="mt-5 max-w-[42ch] text-lg text-white/70">
            Replace paper stamp cards with points your customers can see on their phone, and rewards they can redeem at the counter.
          </p>

          <div className="relative mt-12 w-[380px]">
            <motion.div
              initial={{ opacity: 0, y: 30, rotate: -4 }}
              animate={{ opacity: 1, y: 0, rotate: -4 }}
              transition={{ delay: 0.25, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            >
              <LoyaltyCard businessName="Royal Restaurant" category="Restaurant" memberName="Nimali Perera" points={750} />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.65, type: 'spring', duration: 0.6, bounce: 0.15 }}
              className="absolute -right-24 bottom-6 rounded-2xl bg-white px-4 py-3 text-[#17211F] shadow-2xl"
            >
              <p className="text-xs text-[#5B6B68]">Lunch for two · Rs. 7,500</p>
              <p className="font-display text-2xl font-bold text-[#B5740A]">+150 points</p>
            </motion.div>
          </div>
        </div>
        <ol className="grid max-w-md grid-cols-2 gap-x-8 border-t border-white/10 pt-5 text-sm text-white/65">
          {['Points at the till', 'Rewards on the phone', 'A text message after each visit', 'Sales by day, week and month'].map((f, i) => (
            <li key={f} className="flex items-center justify-between py-1.5">
              {f}
              <span className="text-xs text-white/35 tabular">0{i + 1}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Form side */}
      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[420px]">
          <Link to="/" className="mb-10 inline-block rounded-lg lg:hidden" aria-label="Loyalty360 home">
            <Logo />
          </Link>
          <div role="tablist" className="mb-8 grid grid-cols-3 rounded-xl bg-line/60 p-1 text-sm">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => {
                  setTab(t.id);
                  setError(null);
                }}
                className={cx('rounded-lg px-2 py-2 font-semibold transition-[background-color,color,box-shadow]', tab === t.id ? 'bg-surface text-ink shadow-sm' : 'text-slate hover:text-ink')}
              >
                {t.label}
              </button>
            ))}
          </div>

          <h2 className="text-3xl font-bold">
            {tab === 'login' && 'Welcome back'}
            {tab === 'business' && 'Start your rewards programme'}
            {tab === 'customer' && 'See your points'}
          </h2>
          <p className="mb-7 mt-1.5 text-slate">
            {tab === 'login' && 'Sign in as an owner, cashier, customer or admin.'}
            {tab === 'business' && 'Free for up to 50 customers. Upgrade any time.'}
            {tab === 'customer' && 'Use the email you gave the shop when you joined.'}
          </p>

          <form onSubmit={submit} className="space-y-4">
            {tab === 'business' && (
              <>
                <Field label="Business name" hint="Customers see this on their card.">
                  <Input required name="organization" autoComplete="organization" maxLength={100} value={form.businessName || ''} onChange={set('businessName')} placeholder="ABC Supermarket" />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Category">
                    <Input name="category" autoComplete="off" maxLength={60} value={form.category} onChange={set('category')} />
                  </Field>
                  <Field label="Your name">
                    <Input required name="name" autoComplete="name" maxLength={80} value={form.name || ''} onChange={set('name')} />
                  </Field>
                </div>
                <Field label="Points rule" hint="Customers earn this many points for every unit spent.">
                  <div className="flex items-center gap-2 text-sm text-slate">
                    <Input type="number" min="1" className="w-20 text-center" value={form.points} onChange={set('points')} aria-label="Points" />
                    point(s) per Rs.
                    <Input type="number" min="1" className="w-24 text-center" value={form.purchaseAmount} onChange={set('purchaseAmount')} aria-label="Rupees" />
                  </div>
                </Field>
              </>
            )}
            <Field label="Email">
              <Input type="email" name="email" required autoComplete="username" spellCheck={false} value={form.email || ''} onChange={set('email')} />
            </Field>
            <Field label="Password" hint={tab !== 'login' ? 'At least 8 characters.' : undefined}>
              <PasswordInput required autoComplete={tab === 'login' ? 'current-password' : 'new-password'} value={form.password || ''} onChange={set('password')} />
            </Field>
            <ErrorNote error={error} />
            <Button type="submit" size="lg" loading={busy} className="w-full">
              {tab === 'login' ? 'Sign in' : tab === 'business' ? 'Create business' : 'Create account'}
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}
