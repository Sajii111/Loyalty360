import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, UsersRound } from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { num } from '../lib/format';
import { SettingsRow } from './settings';
import { Avatar, Button, ErrorNote, Skeleton, Switch, cx, inputClass, plural, useToast } from './ui';

const FIELDS = ['referrerPoints', 'friendPoints', 'maxPerMember'];
const toForm = (p) => ({ enabled: p.enabled, referrerPoints: String(p.referrerPoints), friendPoints: String(p.friendPoints), maxPerMember: String(p.maxPerMember) });

/**
 * Settings → Referral programme (owner, Premium). Each member has a code for this shop. A friend who joins
 * with it gets welcome points at once; the member who invited them is paid when the friend first buys something.
 */
export default function ReferralSettings() {
  const toast = useToast();
  const { data, error, reload } = useApi('/business/referral-programme');
  const [form, setForm] = useState(null);
  const [loadedFrom, setLoadedFrom] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const saved = data && toForm(data.programme);
  if (data && loadedFrom !== data) {
    setLoadedFrom(data);
    setForm(saved);
  }

  const n = form && Object.fromEntries(FIELDS.map((k) => [k, Number(form[k])]));
  const valid = n && Number.isInteger(n.referrerPoints) && n.referrerPoints >= 1 && n.referrerPoints <= 10000 && Number.isInteger(n.friendPoints) && n.friendPoints >= 0 && n.friendPoints <= 10000 && Number.isInteger(n.maxPerMember) && n.maxPerMember >= 1 && n.maxPerMember <= 100;
  const changed = form && saved && (form.enabled !== saved.enabled || FIELDS.some((k) => form[k] !== saved[k]));
  const locked = data && !data.premium;

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setSaveError(null);
    try {
      const { programme } = await api('/business/referral-programme', { method: 'PUT', body: { enabled: form.enabled, ...n } });
      toast(programme.enabled ? 'Referral programme on. Members see their code in their wallet.' : 'Referral programme switched off');
      reload();
    } catch (err) {
      setSaveError(err);
    } finally {
      setBusy(false);
    }
  };

  const small = (key, label, width = 'w-20') => (
    <input
      type="number"
      inputMode="numeric"
      aria-label={label}
      className={cx(inputClass.replace('w-full ', ''), 'inline-block h-11 px-2 text-center font-semibold tabular', width)}
      value={form[key]}
      disabled={locked}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
    />
  );

  const s = data?.stats;
  return (
    <SettingsRow
      id="referrals"
      title="Referral programme"
      text="Members bring friends. Each member has a code for your shop. A friend who joins with it gets welcome points, and the member who invited them is rewarded when the friend first buys something."
    >
      {!data || !form ? (
        error ? <ErrorNote error={error} onRetry={reload} /> : <Skeleton className="h-28" />
      ) : (
        <>
          {locked && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-saffron-100 px-5 py-4 text-sm">
              <span className="flex items-center gap-2.5 font-medium text-ink">
                <Crown className="size-4 shrink-0 text-saffron-600" aria-hidden="true" />
                The referral programme is part of Premium.
              </span>
              <Button as={Link} to="/dashboard/billing" size="sm" variant="gold">
                See Premium
              </Button>
            </div>
          )}
          <form onSubmit={save}>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-well px-5 py-4">
              <span className="flex min-w-0 items-center gap-3">
                <UsersRound className="size-5 shrink-0 text-brand" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block font-semibold">Run a referral programme</span>
                  <span className="block text-sm text-slate">Codes are typed at the counter when you sign up a new member.</span>
                </span>
              </span>
              <Switch checked={form.enabled} onChange={() => setForm({ ...form, enabled: !form.enabled })} label="Run a referral programme" disabled={locked} />
            </div>
            <div className="mt-5 space-y-3 text-[15px]">
              <p className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
                <span>The friend gets</span>
                {small('friendPoints', 'Welcome points for the friend')}
                <span>welcome points when they join.</span>
              </p>
              <p className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
                <span>The member who invited them gets</span>
                {small('referrerPoints', 'Points for the member who invites')}
                <span>points after the friend’s first purchase,</span>
              </p>
              <p className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
                <span>for up to</span>
                {small('maxPerMember', 'Friends per member', 'w-16')}
                <span>friends each.</span>
              </p>
            </div>
            <p className="mt-3 text-sm text-slate">
              {valid ? 'New amounts apply to friends who join from now on. Friends already waiting keep what they were promised.' : 'Enter whole numbers: points 1 to 10,000 (welcome points may be 0), friends 1 to 100.'}
            </p>
            <div className="mt-4">
              <ErrorNote error={saveError} />
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {changed && (
                <Button variant="ghost" onClick={() => setForm(saved)} disabled={busy}>
                  Undo changes
                </Button>
              )}
              <Button type="submit" variant={changed ? 'primary' : 'outline'} loading={busy} disabled={!changed || !valid || locked}>
                Save referral programme
              </Button>
            </div>
          </form>

          <dl className="mt-6 grid grid-cols-2 border-y border-line text-center sm:grid-cols-4">
            {[
              ['Friends joined', num(s.joined)],
              ['First purchase made', num(s.paid)],
              ['Waiting', num(s.waiting)],
              ['Points given', num(s.pointsGiven)],
            ].map(([k, v], i) => (
              <div key={k} className={cx('py-4', i > 0 && 'sm:border-l sm:border-line', i % 2 === 1 && 'max-sm:border-l max-sm:border-line')}>
                <dt className="text-xs text-slate">{k}</dt>
                <dd className="mt-1 text-lg font-semibold tabular">{v}</dd>
              </div>
            ))}
          </dl>

          {s.top.length > 0 && (
            <div className="mt-6">
              <h3 className="text-sm font-semibold">Members who invite the most</h3>
              <ul className="-mx-3 mt-2">
                {s.top.map((t) => (
                  <li key={t.customerId} className="flex items-center gap-3 rounded-xl px-3 py-2">
                    <Avatar name={t.name} className="size-8 text-[11px]" />
                    <Link to={`/dashboard/customers?open=${t.customerId}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">
                      {t.name}
                    </Link>
                    <span className="shrink-0 text-sm text-slate tabular">
                      {plural(t.joined, 'friend')} · {num(t.paid)} bought
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </SettingsRow>
  );
}
