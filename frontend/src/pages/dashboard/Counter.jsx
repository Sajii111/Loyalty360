import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, ArrowRight, CheckCircle2, Gift, PackageCheck, RefreshCw, ScanLine, Search, ShoppingBag, Ticket, UserRound } from 'lucide-react';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useAuth } from '../../lib/auth';
import { longDay, num, rupees } from '../../lib/format';
import { TrendChart, bucketLabel, bucketTitle } from '../../components/charts';
import { Avatar, Badge, Button, Delta, Empty, ErrorNote, PageHeader, Points, Section, Skeleton, StatRow, cx, inputClass, useToast } from '../../components/ui';
import BranchPicker from '../../components/BranchPicker';
import { getWorkingBranch } from '../../lib/branch';

const time = (d) => new Date(d).toLocaleTimeString('en-LK', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Colombo' });
const ago = (d) => {
  const m = Math.round((Date.now() - new Date(d)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : new Date(d).toLocaleDateString('en-LK', { day: 'numeric', month: 'short', timeZone: 'Asia/Colombo' });
};
const formatInput = (v) => {
  const raw = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return raw.length > 3 ? `${raw.slice(0, 3)}-${raw.slice(3)}` : raw;
};

// The counter: what a cashier needs during a shift. The two jobs first (a purchase, a reward code),
// then what is waiting, then how today is going.
export default function Counter() {
  const { user, business } = useAuth();
  const { data, error, loading, reload } = useApi('/analytics/counter');

  // Keep the counter current: portal rewards appear here as customers redeem them
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') reload();
    }, 30000);
    return () => clearInterval(id);
  }, [reload]);

  const t = data?.today;
  const y = data?.yesterday;
  const delta = (now, before, extra) =>
    data && (
      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <Delta now={now || 0} before={before || 0} label="vs this time yesterday" none="None by this time yesterday" />
        {extra && <span>· {extra}</span>}
      </span>
    );
  const value = (v) => (data ? v : <Skeleton className="h-8 w-24" />);

  return (
    <>
      <PageHeader
        title="Counter"
        text={`${longDay()} · ${business.name}`}
        action={
          <>
            <BranchPicker />
            <Button variant="outline" icon={RefreshCw} onClick={reload} loading={loading && Boolean(data)} aria-label="Refresh the counter">
              <span className="max-sm:hidden">Refresh</span>
            </Button>
            <Button as={Link} to="/dashboard/checkout" icon={ScanLine}>New purchase</Button>
          </>
        }
      />
      <ErrorNote error={error} onRetry={reload} />

      {/* The two jobs at the counter, side by side in one well */}
      <div className="grid rounded-3xl bg-well lg:grid-cols-2">
        <FindCustomer />
        <div className="border-t border-line/80 lg:border-l lg:border-t-0">
          <CollectReward onCollected={reload} />
        </div>
      </div>

      <Waiting items={data?.waiting} onCollected={reload} />

      <Section className="mt-14" title="Today so far" text={data ? `Your shift, ${user.name.split(' ')[0]}: ${rupees(data.mine.salesCents)} from ${num(data.mine.purchases)} ${data.mine.purchases === 1 ? 'purchase' : 'purchases'}, ${num(data.mine.pointsIssued)} points given.` : ' '}>
        <StatRow
          label="Today so far"
          items={[
            { label: 'Sales', value: value(rupees(t?.salesCents || 0)), meta: delta(t?.salesCents, y?.salesCents) },
            { label: 'Purchases', value: value(num(t?.purchases || 0)), meta: delta(t?.purchases, y?.purchases) },
            { label: 'Points given', tone: 'gold', value: value(num(t?.pointsIssued || 0)), meta: delta(t?.pointsIssued, y?.pointsIssued) },
            { label: 'Rewards redeemed', value: value(num(t?.redemptions || 0)), meta: delta(t?.redemptions, y?.redemptions, t && `${num(t.pointsRedeemed)} points`) },
          ]}
        />
      </Section>

      <div className="mt-14 grid gap-x-14 gap-y-14 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Section title="Today by the hour" text="Sales in rupees, from opening until now">
          {!data ? (
            <Skeleton className="h-[220px] w-full" />
          ) : data.hourly.some((h) => h.salesCents) ? (
            <TrendChart
              height={220}
              gradientId="hourly"
              x="bucket"
              data={data.hourly.map((h) => ({ ...h, sales: h.salesCents / 100 }))}
              tickFormat={(v) => bucketLabel(v, 'hour')}
              labelFormat={(v) => bucketTitle(v, 'hour')}
              rows={[
                { key: 'sales', label: 'Sales', format: (v) => `Rs. ${num(v)}` },
                { key: 'pointsIssued', label: 'Points', format: num },
              ]}
            />
          ) : (
            <Empty icon={ShoppingBag} title="No sales yet today" text="The first purchase you record starts today's line." action={<Button as={Link} to="/dashboard/checkout" size="sm" icon={ScanLine}>Record a purchase</Button>} />
          )}
        </Section>
        <Activity items={data?.activity} loading={!data} />
      </div>
    </>
  );
}

function CollectReward({ onCollected }) {
  const toast = useToast();
  const reduce = useReducedMotion();
  const [code, setCode] = useState('');
  const [state, setState] = useState({ busy: false, error: null, found: null, done: false });
  const input = useRef(null);
  const ready = code.replace('-', '').length === 6;

  const find = async (e) => {
    e?.preventDefault();
    if (!ready) {
      setState({ busy: false, error: new Error('A code has 6 letters and numbers, like K7Q-2MX.'), found: null, done: false });
      return;
    }
    setState({ busy: true, error: null, found: null, done: false });
    try {
      const { redemption } = await api(`/redemptions/code/${code.replace('-', '')}`);
      setState({ busy: false, error: null, found: redemption, done: false });
    } catch (err) {
      setState({ busy: false, error: err, found: null, done: false });
    }
  };

  const handOver = async () => {
    setState((s) => ({ ...s, busy: true, error: null }));
    try {
      const { redemption } = await api(`/redemptions/${state.found._id}/collect`, { method: 'POST', body: { branchId: getWorkingBranch() } });
      setState({ busy: false, error: null, found: redemption, done: true });
      toast(`${redemption.rewardName} handed over to ${redemption.customerId?.name || 'the customer'}`);
      onCollected();
    } catch (err) {
      setState((s) => ({ ...s, busy: false, error: err }));
    }
  };

  const reset = () => {
    setCode('');
    setState({ busy: false, error: null, found: null, done: false });
    input.current?.focus();
  };

  const r = state.found;
  return (
    <section aria-labelledby="collect-title" className="p-6 sm:p-7">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-saffron-600 shadow-[0_1px_2px_rgb(var(--c-shadow)/.08)]">
          <Ticket className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="collect-title" className="text-[17px] font-semibold leading-snug">Collect a reward</h2>
          <p className="text-sm text-slate">Customers who redeem on their phone show a 6-character code.</p>
        </div>
      </div>
      <form onSubmit={find} className="flex gap-2">
        <label className="sr-only" htmlFor="reward-code">Reward code</label>
        <input
          ref={input}
          id="reward-code"
          name="reward-code"
          value={code}
          onChange={(e) => {
            setCode(formatInput(e.target.value));
            if (state.found || state.error) setState({ busy: false, error: null, found: null, done: false });
          }}
          placeholder="K7Q-2MX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          inputMode="text"
          maxLength={7}
          className={cx(inputClass, 'code h-12 min-w-0 flex-1 text-center text-xl font-bold uppercase tracking-[0.2em] placeholder:font-normal placeholder:tracking-[0.2em]')}
        />
        <Button type="submit" size="lg" icon={Search} loading={state.busy && !r}>
          Find
        </Button>
      </form>

      <div className="mt-3" aria-live="polite">
        <ErrorNote error={state.error} />
        <AnimatePresence mode="wait" initial={false}>
          {r && (
            <motion.div
              key={r._id}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className={cx('mt-1 rounded-2xl border bg-surface p-4', r.collectedAt && !state.done ? 'border-rose/30' : state.done ? 'border-leaf/30' : 'border-saffron-500/50')}
            >
              <div className="flex items-start gap-3">
                <span className={cx('grid size-10 shrink-0 place-items-center rounded-full', state.done ? 'bg-leaf/15 text-leaf' : r.collectedAt ? 'bg-rose/10 text-rose' : 'bg-saffron-100 text-saffron-600')}>
                  {state.done ? <CheckCircle2 className="size-5" /> : r.collectedAt ? <AlertTriangle className="size-5" /> : <Gift className="size-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{r.rewardName}</p>
                  <p className="text-sm text-slate">
                    {r.customerId?.name || 'Deleted customer'} · <span className="code">{r.code}</span> · {num(r.pointsUsed)} points · redeemed {ago(r.createdAt)}
                  </p>
                  {state.done && <p className="mt-1 text-sm font-medium text-leaf">Handed over at {time(r.collectedAt)}. The code cannot be used again.</p>}
                  {!state.done && r.collectedAt && (
                    <p className="mt-1 text-sm font-medium text-rose dark:text-[#F08A9B]">
                      Already collected at {time(r.collectedAt)}
                      {r.collectedBy?.name ? ` by ${r.collectedBy.name}` : ''}. Do not hand it over again.
                    </p>
                  )}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                {!r.collectedAt && !state.done ? (
                  <>
                    <Button variant="ghost" onClick={reset}>
                      Cancel
                    </Button>
                    <Button icon={PackageCheck} onClick={handOver} loading={state.busy}>
                      Hand over {r.rewardName}
                    </Button>
                  </>
                ) : (
                  <Button variant="outline" onClick={reset}>
                    Next code
                  </Button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

function Waiting({ items, onCollected }) {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const handOver = async (w) => {
    setBusy(w.id);
    try {
      await api(`/redemptions/${w.id}/collect`, { method: 'POST', body: { branchId: getWorkingBranch() } });
      toast(`${w.rewardName} handed over to ${w.customerName}`);
      onCollected();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(null);
    }
  };
  // Nothing waiting is the normal state, so it takes no room; the list appears when a customer redeems
  if (!items?.length) {
    return (
      <p className="mt-4 flex items-center gap-2 px-1 text-sm text-slate" aria-live="polite">
        <Ticket className="size-4" aria-hidden="true" /> No rewards waiting to be handed over.
      </p>
    );
  }
  return (
    <Section
      className="mt-10"
      title={
        <span className="inline-flex items-center gap-2.5">
          Waiting at the counter <Badge tone="gold">{items.length}</Badge>
        </span>
      }
      text="Redeemed on a phone, not handed over yet. Check the code the customer shows."
    >
      <ul className="-mx-3" aria-live="polite">
        {items.map((w) => (
          <li key={w.id} className="row-hover flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-3 py-3">
            <span className="code rounded-lg bg-saffron-100 px-2.5 py-1 text-sm font-bold text-saffron-600" translate="no">
              {w.code}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{w.rewardName}</p>
              <p className="truncate text-xs text-slate">
                {w.customerName} · {ago(w.at)}
              </p>
            </div>
            <Button size="sm" variant="outline" icon={PackageCheck} loading={busy === w.id} onClick={() => handOver(w)}>
              Hand over
            </Button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function FindCustomer() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults(null);
      return;
    }
    let live = true;
    const t = setTimeout(async () => {
      try {
        const { customers } = await api(`/customers?search=${encodeURIComponent(term)}`);
        if (live) setResults(customers.slice(0, 5));
      } catch {
        if (live) setResults([]);
      }
    }, 220);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <section aria-labelledby="start-title" className="p-6 sm:p-7">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-brand shadow-[0_1px_2px_rgb(var(--c-shadow)/.08)]">
          <ScanLine className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="start-title" className="text-[17px] font-semibold leading-snug">Start a purchase</h2>
          <p className="text-sm text-slate">Find the customer by name or phone, then enter the bill.</p>
        </div>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate" aria-hidden="true" />
        <input
          type="search"
          name="customer-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name or phone…"
          autoComplete="off"
          aria-label="Find a customer"
          className={cx(inputClass, 'h-12 pl-10')}
        />
      </div>
      {results && (
        <ul className="mt-2 rounded-2xl bg-surface p-1.5 shadow-[0_1px_2px_rgb(var(--c-shadow)/.06)]">
          {results.length === 0 && (
            <li className="px-2.5 py-3 text-sm text-slate">
              No member matches “{q.trim()}”.{' '}
              <Link to="/dashboard/customers" className="font-semibold text-brand underline underline-offset-2">
                Add a customer
              </Link>
            </li>
          )}
          {results.map((c) => (
            <li key={c._id}>
              <button
                onClick={() => navigate(`/dashboard/checkout?customer=${c._id}`)}
                className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-well"
              >
                <Avatar name={c.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{c.name}</span>
                  <span className="block truncate text-xs text-slate tabular">{c.phone}</span>
                </span>
                <Points value={c.availablePoints} size="size-3" className="text-sm" />
                <ArrowRight className="size-4 text-slate transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Activity({ items, loading }) {
  const { user } = useAuth();
  // The owner's counter covers every branch, so each row says where it happened
  const showBranch = user.role === 'owner' && new Set((items || []).map((a) => a.branch).filter(Boolean)).size > 1;
  const [all, setAll] = useState(false);
  const shown = all ? items : items?.slice(0, 6);
  return (
    <Section title="Recent activity" text="Purchases and rewards, newest first">
      {loading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>
      ) : items?.length ? (
        <>
          <ul className="-mx-3">
            {shown.map((a) => (
              <li key={a.type + a.id} className="row-hover flex items-center gap-3 rounded-xl px-3 py-2.5">
                <span className={cx('grid size-9 shrink-0 place-items-center rounded-full', a.type === 'purchase' ? 'bg-saffron-100 text-saffron-600' : 'bg-forest-50 text-brand')}>
                  {a.type === 'purchase' ? <ShoppingBag className="size-4" aria-hidden="true" /> : <Gift className="size-4" aria-hidden="true" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {a.type === 'purchase' ? `${rupees(a.amountCents)} purchase` : a.rewardName}
                    <span className="font-normal text-slate"> · {a.customerName}</span>
                  </p>
                  <p className="truncate text-xs text-slate">
                    {time(a.at)}
                    {a.type === 'purchase' && a.by ? ` · by ${a.by}` : ''}
                    {a.branch && showBranch ? ` · ${a.branch}` : ''}
                    {a.type === 'redemption' && (a.source === 'portal' ? (a.collectedAt ? ' · collected' : ' · waiting') : ' · at the counter')}
                  </p>
                </div>
                <span className={cx('shrink-0 text-sm font-semibold tabular', a.type === 'purchase' ? 'text-saffron-600' : 'text-slate')}>
                  {a.type === 'purchase' ? '+' : '−'}
                  {num(a.points)}
                </span>
              </li>
            ))}
          </ul>
          {items.length > 6 && (
            <button type="button" onClick={() => setAll((v) => !v)} className="mt-3 rounded-md text-sm font-semibold text-brand hover:underline" aria-expanded={all}>
              {all ? 'Show fewer' : `Show all ${items.length}`}
            </button>
          )}
        </>
      ) : (
        <Empty icon={UserRound} title="No activity yet" text="Purchases and rewards from today and earlier appear here." />
      )}
    </Section>
  );
}
