import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Crown, Loader2, Minus } from 'lucide-react';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useAuth } from '../../lib/auth';
import { date, dateTime } from '../../lib/format';
import { Badge, Button, ErrorNote, Field, Modal, PageHeader, Section, Select, Table, cx, inputClass, useToast } from '../../components/ui';

const features = [
  ['Customers', '50', '1,000'],
  ['Points and rewards', true, true],
  ['WhatsApp messages', false, true],
  ['Branches', '1', '3'],
  ['Birthday points', false, true],
  ['Referral programme', false, true],
  ['Analytics', 'Basic', 'Advanced'],
];

export default function Billing() {
  const { refresh } = useAuth();
  const [params, setParams] = useSearchParams();
  const { data, error, reload } = useApi('/billing');
  const [busy, setBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [pending, setPending] = useState(null); // 'cancel' or 'resume' while Polar confirms by webhook
  const [resumeBusy, setResumeBusy] = useState(false);
  const toast = useToast();
  const returned = params.get('checkout');

  // A cancel or resume is confirmed by Polar's signed webhook, so wait for the record to change
  useEffect(() => {
    if (!pending) return;
    const want = pending === 'cancel';
    if (data?.subscription?.cancelAtPeriodEnd === want) {
      setPending(null);
      toast(want ? 'Polar confirmed: Premium ends at the close of this period' : 'Polar confirmed: Premium renews as normal');
      return;
    }
    const t = setInterval(reload, 2500);
    const stop = setTimeout(() => {
      setPending(null);
      toast('Polar has not confirmed yet. Refresh this page in a minute.', 'error');
    }, 45000);
    return () => {
      clearInterval(t);
      clearTimeout(stop);
    };
  }, [pending, data?.subscription?.cancelAtPeriodEnd, reload, toast]);

  const resume = async () => {
    setResumeBusy(true);
    try {
      await api('/billing/resume', { method: 'POST' });
      setPending('resume');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setResumeBusy(false);
    }
  };

  // After returning from Polar, wait for the VERIFIED webhook to activate Premium
  useEffect(() => {
    if (returned !== 'success' || data?.premium) return;
    const t = setInterval(reload, 2500);
    return () => clearInterval(t);
  }, [returned, data?.premium, reload]);
  useEffect(() => {
    if (data?.premium) refresh();
  }, [data?.premium, refresh]);

  const upgrade = async () => {
    setBusy(true);
    setCheckoutError(null);
    try {
      const { url } = await api('/billing/checkout', { method: 'POST' });
      window.location.href = url; // Polar sandbox hosted checkout
    } catch (e) {
      setCheckoutError(e);
      setBusy(false);
    }
  };

  const sub = data?.subscription;
  return (
    <>
      <PageHeader title="Plan & billing" text="Payments run on Polar's sandbox. No real money is charged." />
      <ErrorNote error={error || checkoutError} />

      {returned === 'success' && !data?.premium && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-sky/20 bg-sky/5 px-5 py-4 text-sm text-sky">
          <Loader2 className="size-4 animate-spin" /> Payment received by Polar. Waiting for the verified webhook to activate Premium…
        </div>
      )}
      {returned === 'canceled' && (
        <div className="mb-6 rounded-2xl bg-well px-5 py-4 text-sm text-slate">
          Checkout was canceled. Your plan has not changed. <button className="font-semibold underline" onClick={() => setParams({})}>Dismiss</button>
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {[
          { id: 'free', name: 'Free', price: '$0', col: 1 },
          { id: 'premium', name: 'Premium', price: '$9.99', col: 2 },
        ].map((p) => {
          const current = data && (p.id === 'premium') === data.premium;
          const premium = p.id === 'premium';
          return (
            <section key={p.id} className={cx('relative overflow-hidden rounded-3xl p-7 sm:p-8', premium ? 'grain bg-forest-950 text-white' : 'bg-well')}>
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-2xl font-bold">{premium && <Crown className="size-5 text-saffron-500" />}{p.name}</h2>
                {current && <Badge tone={premium ? 'gold' : 'gray'}>Current plan</Badge>}
              </div>
              <p className="mt-4 font-display text-5xl font-extrabold">{p.price}<span className={cx('ml-1 text-base font-medium', premium ? 'text-white/60' : 'text-slate')}>/month</span></p>
              <ul className="mt-6 space-y-2.5 text-sm">
                {features.map(([label, ...vals]) => {
                  const v = vals[p.col - 1];
                  return (
                    <li key={label} className="flex items-center gap-2.5">
                      {v === false ? <Minus className="size-4 opacity-40" /> : <Check className={cx('size-4', premium ? 'text-saffron-500' : 'text-leaf')} />}
                      <span className={v === false ? 'opacity-50' : ''}>{label}{typeof v === 'string' && <span className="opacity-70">: {v}</span>}</span>
                    </li>
                  );
                })}
              </ul>
              {premium && !data?.premium && (
                <Button variant="gold" size="lg" className="mt-8 w-full" loading={busy} onClick={upgrade}>Upgrade with Polar</Button>
              )}
              {premium && data?.premium && (
                <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
                  <p className="text-sm text-white/70">
                    {pending ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Waiting for Polar to confirm…
                      </span>
                    ) : sub?.periodEnd ? (
                      <>
                        {sub.cancelAtPeriodEnd ? 'Ends' : 'Renews'} on <span className="font-semibold text-white">{date(sub.periodEnd)}</span>
                      </>
                    ) : (
                      'Active'
                    )}
                  </p>
                  {!pending &&
                    (sub?.cancelAtPeriodEnd ? (
                      <Button variant="gold" size="sm" loading={resumeBusy} onClick={resume}>
                        Keep Premium
                      </Button>
                    ) : (
                      <Button variant="glass" size="sm" onClick={() => setCancelOpen(true)}>
                        Cancel Premium
                      </Button>
                    ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <CancelPremium open={cancelOpen} onClose={() => setCancelOpen(false)} periodEnd={sub?.periodEnd} onSent={() => setPending('cancel')} />

      <div className="mt-16 grid gap-x-14 gap-y-14 lg:grid-cols-[1fr_1.4fr]">
        <Section title="Subscription record" text="Only signed webhooks from Polar can change this record.">
          <dl className="divide-y divide-line/70 border-y border-line text-sm">
            {[
              ['Status', <Badge key="s" status={sub?.status || 'none'} />],
              ['Polar subscription', <span key="p" className="block max-w-[180px] truncate text-slate" title={sub?.polarSubscriptionId}>{sub?.polarSubscriptionId || '-'}</span>],
              ['Period ends', sub?.periodEnd ? date(sub.periodEnd) : '-'],
              ['Last update', sub?.updatedAt ? dateTime(sub.updatedAt) : '-'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 py-3"><dt className="text-slate">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
            ))}
          </dl>
        </Section>
        <Section title="Payments" text="Receipts from Polar's sandbox">
          <Table
            caption="Payments"
            rows={data?.payments}
            empty={<p className="border-y border-line py-6 text-sm text-slate">No payments yet. They appear here after Polar confirms each one.</p>}
            columns={[
              { key: 'd', label: 'Date', render: (p) => dateTime(p.createdAt) },
              { key: 'o', label: 'Polar order', render: (p) => <span className="text-xs text-slate">{p.polarOrderId.slice(0, 13)}…</span> },
              { key: 's', label: 'Status', render: (p) => <Badge status={p.status} /> },
              { key: 'a', label: 'Amount', align: 'right', render: (p) => <span className="font-semibold tabular">{(p.amount / 100).toFixed(2)} {p.currency.toUpperCase()}</span> },
            ]}
          />
        </Section>
      </div>
    </>
  );
}

const REASONS = [
  ['', 'Choose a reason (optional)'],
  ['too_expensive', 'It costs too much'],
  ['missing_features', 'A feature I need is missing'],
  ['unused', 'We do not use it enough'],
  ['too_complex', 'It is hard to use'],
  ['switched_service', 'We moved to another service'],
  ['customer_service', 'Support did not help'],
  ['low_quality', 'It does not work well'],
  ['other', 'Something else'],
];

// Cancel at the end of the paid period: nothing changes until then, and it can be undone until then
function CancelPremium({ open, onClose, periodEnd, onSent }) {
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (open) {
      setReason('');
      setComment('');
      setError(null);
    }
  }, [open]);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/billing/cancel', { method: 'POST', body: { reason: reason || undefined, comment: comment.trim() || undefined } });
      onSent();
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  const until = periodEnd ? date(periodEnd) : 'the end of this period';
  return (
    <Modal open={open} onClose={busy ? () => {} : onClose} title="Cancel Premium?" description={`Premium stays on until ${until}. You can keep it any time before then.`} tone="danger">
      <form onSubmit={submit} className="space-y-4">
        <ul className="space-y-1.5 text-sm text-slate">
          {[`After ${until}, your shop moves to the Free plan.`, 'WhatsApp messages to customers stop, and analytics go back to the basic view.', 'Customers keep their points and rewards. Nothing is deleted.'].map((t) => (
            <li key={t} className="flex gap-2">
              <span className="mt-2 size-1 shrink-0 rounded-full bg-slate/60" aria-hidden="true" />
              {t}
            </li>
          ))}
        </ul>
        <Field label="Why are you cancelling?">
          <Select name="reason" value={reason} onChange={(e) => setReason(e.target.value)}>
            {REASONS.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Anything else? (optional)" hint={`${comment.length}/500`}>
          <textarea name="comment" rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} className={cx(inputClass, 'h-auto py-2.5')} />
        </Field>
        <ErrorNote error={error} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Keep Premium
          </Button>
          <Button type="submit" variant="danger" loading={busy}>
            Cancel at period end
          </Button>
        </div>
      </form>
    </Modal>
  );
}
