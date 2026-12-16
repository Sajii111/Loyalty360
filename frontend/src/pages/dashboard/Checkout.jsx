import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, MessageCircle, QrCode, Search, UserPlus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, newRequestId } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useApi } from '../../lib/useApi';
import { num, previewPoints, rupees } from '../../lib/format';
import { Avatar, Badge, Button, Empty, ErrorNote, PageHeader, Points, cx, inputClass, useToast } from '../../components/ui';
import { TierBadge } from '../../components/tiers';
import { TIER_NAMES } from '../../lib/tiers';
import { looksScanned, normaliseCardCode } from '../../lib/cards';
import ScanCardDialog from '../../components/ScanCard';
import BranchPicker from '../../components/BranchPicker';
import { getWorkingBranch } from '../../lib/branch';

const quick = [500, 1000, 2500, 5000];

export default function Checkout() {
  const { business, user } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const { data, reload } = useApi(`/customers?search=${encodeURIComponent(search)}`);
  const [selected, setSelected] = useState(null);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const requestId = useRef(newRequestId()); // stays the same if the cashier clicks twice
  const amountRef = useRef(null);
  const calcRef = useRef(null);
  const [params, setParams] = useSearchParams();
  const [scanning, setScanning] = useState(false);

  // Opened from the counter's search with ?customer=<id>: start with that customer picked
  useEffect(() => {
    const id = params.get('customer');
    if (!id) return;
    let live = true;
    api(`/customers/${id}`)
      .then(({ customer, account }) => {
        if (!live) return;
        setSelected({ _id: customer._id, name: customer.name, phone: customer.phone, email: customer.email, availablePoints: account.availablePoints, consent: account.consent });
        setParams({}, { replace: true });
      })
      .catch(() => setParams({}, { replace: true }));
    return () => {
      live = false;
    };
  }, [params, setParams]);

  // QR member card -> the member at THIS shop (the server never looks outside the cashier's shop)
  const findByCard = async (code) => {
    const { customer } = await api(`/customers/card/${encodeURIComponent(code)}`);
    setSelected(customer);
    setReceipt(null);
    setSearch('');
    toast(`Card scanned: ${customer.name}`);
  };
  // A USB scanner "types" the QR text into the search box, often followed by Enter
  const tryCardFromSearch = (text) => {
    const code = normaliseCardCode(text);
    if (!code) return false;
    findByCard(code).catch((err) => toast(err.message, 'error'));
    return true;
  };

  const rules = business.loyaltyRules;
  const points = useMemo(() => previewPoints(amount, rules), [amount, rules]);
  const units = Math.floor(Number(amount || 0) / rules.purchaseAmount);
  const invalid = amount !== '' && !(Number(amount) > 0);

  useEffect(() => {
    if (!selected) return;
    amountRef.current?.focus({ preventScroll: true });
    if (window.innerWidth < 1024) calcRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [selected]);

  const confirm = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await api('/purchases', {
        method: 'POST',
        // Owners pick the branch; a cashier's branch always comes from their login on the server
        body: { customerId: selected._id, amount: Number(amount), requestId: requestId.current, branchId: user.role === 'owner' ? getWorkingBranch() : undefined },
      });
      if (res.duplicate) toast('That purchase was already recorded, so no extra points were added.');
      setReceipt({ ...res, customer: selected, amount: Number(amount) });
      requestId.current = newRequestId();
      setAmount('');
      reload();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="New purchase" text="Pick the customer, enter the bill, and their points are added at once." action={<BranchPicker />} />

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(280px,360px)_1fr]">
        {/* Customer picker */}
        <section aria-labelledby="pick-title" className="min-w-0">
          <h2 id="pick-title" className="text-[17px] font-semibold">Customer</h2>
          <div className="mt-3 flex gap-2">
            <label className="relative block min-w-0 flex-1">
              <span className="sr-only">Search customers, or scan a member card</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate" aria-hidden="true" />
              <input
                type="search"
                name="customer-search"
                autoComplete="off"
                className={cx(inputClass, 'pl-10')}
                placeholder="Name, phone or card code…"
                value={search}
                onChange={(e) => {
                  const v = e.target.value;
                  // a scanned QR arrives as "L360:XXXXXXXX": look it up as soon as the code is complete
                  if (looksScanned(v) && tryCardFromSearch(v)) return;
                  setSearch(v);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && tryCardFromSearch(search)) e.preventDefault();
                }}
              />
            </label>
            <Button variant="outline" icon={QrCode} onClick={() => setScanning(true)} aria-label="Scan a member card with the camera">
              <span className="max-sm:hidden">Scan card</span>
            </Button>
          </div>
          <ul className="-mx-3 mt-3 max-h-[min(520px,60vh)] overflow-y-auto overscroll-contain px-0.5 py-1" data-lenis-prevent>
            {data?.customers.map((c) => (
              <li key={c._id}>
                <button
                  aria-pressed={selected?._id === c._id}
                  onClick={() => {
                    setSelected(c);
                    setReceipt(null);
                  }}
                  className={cx(
                    'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                    selected?._id === c._id ? 'bg-primary text-on-primary' : 'hover:bg-well'
                  )}
                >
                  <Avatar name={c.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{c.name}</span>
                    <span className={cx('block text-xs', selected?._id === c._id ? 'text-white/60' : 'text-slate')}>{c.phone}</span>
                  </span>
                  <Points value={c.availablePoints} className={selected?._id === c._id ? '!text-saffron-500' : ''} />
                </button>
              </li>
            ))}
            {data && !data.customers.length && (
              <Empty
                icon={UserPlus}
                title={search ? 'No match' : 'No customers yet'}
                text={search ? 'Try another name or number.' : 'Add your first member to start giving points.'}
                action={<Button as={Link} to="/dashboard/customers?new=1" size="sm" variant="outline">Add customer</Button>}
              />
            )}
          </ul>
        </section>

        {/* Calculator */}
        <section ref={calcRef} aria-label="Purchase" className="relative min-h-[420px] scroll-mt-20 overflow-hidden rounded-3xl bg-well p-6 sm:p-9">
          {!selected ? (
            <div className="grid h-full min-h-[360px] place-items-center">
              <Empty icon={Search} title="Choose a customer" text="Pick a customer from the list, then enter the bill amount. Points are added the moment you record it." />
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <Avatar name={selected.name} className="size-11" />
                <div>
                  <p className="font-display text-xl font-bold">{selected.name}</p>
                  <p className="text-sm text-slate">Current balance <Points value={selected.availablePoints} /></p>
                </div>
              </div>

              <label className="mt-8 block">
                <span className="text-sm font-medium">Bill amount</span>
                <div className="mt-2 flex items-baseline gap-3 border-b-2 border-line pb-2 focus-within:border-forest-500">
                  <span className="font-display text-3xl font-semibold text-slate">Rs.</span>
                  <input
                    ref={amountRef}
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
                    onKeyDown={(e) => e.key === 'Enter' && points >= 0 && Number(amount) > 0 && confirm()}
                    placeholder="0"
                    className="w-full bg-transparent font-display text-6xl font-bold tabular outline-none focus-visible:outline-none placeholder:text-line"
                    aria-invalid={invalid}
                  />
                </div>
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                {quick.map((q) => (
                  <button key={q} onClick={() => setAmount(String(q))} className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-medium transition-colors hover:border-forest-500/60 pointer-coarse:py-2.5">
                    Rs. {num(q)}
                  </button>
                ))}
              </div>

              {/* Live points preview: the formula is shown so customers trust the number */}
              <div className="mt-8 flex flex-wrap items-end justify-between gap-6 rounded-2xl bg-forest-950 p-6 text-white">
                <div>
                  <p className="text-sm text-white/60">Points to add</p>
                  <p className="font-display text-6xl font-extrabold text-saffron-500 tabular">+{num(points)}</p>
                </div>
                <p className="text-right text-sm text-white/60 tabular">
                  floor(Rs. {num(Number(amount) || 0)} ÷ {rules.purchaseAmount}) × {rules.points}
                  <br />= {num(units > 0 ? units : 0)} × {rules.points} = <span className="font-semibold text-white">{num(points)}</span>
                  <br />New balance: <span className="font-semibold text-white">{num(selected.availablePoints + points)}</span>
                </p>
              </div>

              {invalid && <p className="mt-3 text-sm text-rose">Enter an amount greater than zero.</p>}
              <div className="mt-4"><ErrorNote error={error} /></div>

              <Button size="lg" className="mt-6 w-full" onClick={confirm} loading={busy} disabled={!(Number(amount) > 0)}>
                Record purchase and add {num(points)} points
              </Button>
            </>
          )}

          {/* Success receipt */}
          <AnimatePresence>
            {receipt && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 flex flex-col items-center justify-center bg-well/95 p-8 text-center backdrop-blur"
              >
                <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', duration: 0.5, bounce: 0.2 }} className="grid size-16 place-items-center rounded-full bg-leaf text-white">
                  <Check className="size-8" strokeWidth={3} />
                </motion.div>
                <p className="mt-5 text-2xl font-bold tracking-[-0.03em]">
                  {receipt.duplicate ? 'Already recorded' : `${receipt.customer.name} earned ${num(receipt.transaction.pointsEarned)} points`}
                </p>
                <p className="mt-1 text-slate">
                  {rupees(receipt.transaction.purchaseAmountCents)}
                  {receipt.balance !== undefined && <> · new balance <Points value={receipt.balance} /></>}
                  {receipt.branch && <> · at {receipt.branch.name}</>}
                </p>
                {receipt.tierUp && (
                  <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-surface px-3.5 py-1.5 text-sm font-semibold shadow-sm">
                    <TierBadge tier={receipt.tierUp} size="sm" /> {receipt.customer.name.split(' ')[0]} just reached {TIER_NAMES[receipt.tierUp]}
                  </p>
                )}
                {receipt.referral && (
                  <p className="mt-2 text-sm font-medium text-brand">
                    First purchase: {receipt.referral.referrerName} earned {num(receipt.referral.points)} points for inviting {receipt.customer.name.split(' ')[0]}
                  </p>
                )}
                {receipt.notification && (
                  <p className="mt-4 inline-flex items-center gap-2 text-sm text-slate">
                    <MessageCircle className="size-4" /> WhatsApp <Badge status={receipt.notification.status} />
                  </p>
                )}
                <div className="mt-7 flex gap-2">
                  <Button variant="outline" onClick={() => { setReceipt(null); setSelected(null); }}>Next customer</Button>
                  <Button onClick={() => { setSelected({ ...receipt.customer, availablePoints: receipt.balance ?? receipt.customer.availablePoints }); setReceipt(null); }}>
                    Same customer
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>
      <ScanCardDialog open={scanning} onClose={() => setScanning(false)} onCode={findByCard} />
    </>
  );
}
