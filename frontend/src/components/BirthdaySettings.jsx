import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Cake, Crown, Play } from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { ago, num } from '../lib/format';
import { SettingsRow } from './settings';
import { Avatar, Badge, Button, ErrorNote, Skeleton, Switch, cx, inputClass, plural, useToast } from './ui';

const when = (d) => (d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// "2026-12-16" -> "16 December"
const dayName = (iso) => {
  const [, m, d] = String(iso || '').split('-').map(Number);
  return m && d ? `${d} ${MONTHS[m - 1]}` : iso;
};

/**
 * Settings → Birthday points (owner, Premium). On a member's birthday (Sri Lanka date) they get bonus
 * points once a year at this shop, and a greeting if they agreed to messages. The server checks every
 * morning; "Run birthday check now" runs the same check for this shop straight away.
 */
export default function BirthdaySettings() {
  const toast = useToast();
  const { data, error, reload } = useApi('/business/birthday-campaign');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState(null);

  const saved = data && { enabled: data.campaign.enabled, bonusPoints: String(data.campaign.bonusPoints) };
  // Fill the form from each fresh load (after saving or running, the server's values win)
  const [loadedFrom, setLoadedFrom] = useState(null);
  if (data && loadedFrom !== data) {
    setLoadedFrom(data);
    setForm(saved);
  }

  const bonus = Number(form?.bonusPoints);
  const validBonus = Number.isInteger(bonus) && bonus >= 1 && bonus <= 10000;
  const changed = form && saved && (form.enabled !== saved.enabled || form.bonusPoints !== saved.bonusPoints);
  const locked = data && !data.premium;

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setSaveError(null);
    try {
      const { campaign } = await api('/business/birthday-campaign', { method: 'PUT', body: { enabled: form.enabled, bonusPoints: bonus } });
      toast(campaign.enabled ? `Birthday points on: ${num(campaign.bonusPoints)} points on each member’s birthday` : 'Birthday points switched off');
      reload();
    } catch (err) {
      setSaveError(err);
    } finally {
      setBusy(false);
    }
  };

  const runNow = async () => {
    setRunning(true);
    setSaveError(null);
    try {
      const res = await api('/business/birthday-campaign/run', { method: 'POST' });
      setReport(res.report);
      toast(res.report.rewarded ? `${plural(res.report.rewarded, 'member')} got birthday points` : 'Birthday check done. Nobody new to reward today.');
      reload();
    } catch (err) {
      setSaveError(err);
    } finally {
      setRunning(false);
    }
  };

  const last = data?.campaign.lastRun;
  return (
    <SettingsRow
      id="birthdays"
      title="Birthday points"
      text="On a member’s birthday they get bonus points from you, once a year, and a greeting if they agreed to messages. Members add their birthday in their wallet, or you add it when you sign them up."
    >
      {!data || !form ? (
        error ? <ErrorNote error={error} onRetry={reload} /> : <Skeleton className="h-28" />
      ) : (
        <>
          {locked && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-saffron-100 px-5 py-4 text-sm">
              <span className="flex items-center gap-2.5 font-medium text-ink">
                <Crown className="size-4 shrink-0 text-saffron-600" aria-hidden="true" />
                Birthday points are part of Premium.
              </span>
              <Button as={Link} to="/dashboard/billing" size="sm" variant="gold">
                See Premium
              </Button>
            </div>
          )}
          <form onSubmit={save}>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-well px-5 py-4">
              <span className="flex min-w-0 items-center gap-3">
                <Cake className="size-5 shrink-0 text-saffron-600" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block font-semibold">Give birthday points</span>
                  <span className="block text-sm text-slate">The check runs every morning at 8, Sri Lanka time.</span>
                </span>
              </span>
              <Switch checked={form.enabled} onChange={() => setForm({ ...form, enabled: !form.enabled })} label="Give birthday points" disabled={locked} />
            </div>
            <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-3 text-[15px]">
              <span>Each member gets</span>
              <input
                type="number"
                min="1"
                max="10000"
                inputMode="numeric"
                aria-label="Birthday bonus points"
                className={cx(inputClass.replace('w-full ', ''), 'inline-block h-11 w-24 px-2 text-center font-semibold tabular')}
                value={form.bonusPoints}
                disabled={locked}
                onChange={(e) => setForm({ ...form, bonusPoints: e.target.value })}
              />
              <span>bonus points on their birthday.</span>
            </p>
            <p className="mt-2 text-sm text-slate">{validBonus ? 'Bonus points count towards tiers, like points from purchases. They are not counted as sales.' : 'Enter a whole number from 1 to 10,000.'}</p>
            <div className="mt-4">
              <ErrorNote error={saveError} />
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              {data.campaign.enabled && !changed && (
                <Button variant="outline" icon={Play} loading={running} onClick={runNow}>
                  Run birthday check now
                </Button>
              )}
              {changed && (
                <Button variant="ghost" onClick={() => setForm(saved)} disabled={busy}>
                  Undo changes
                </Button>
              )}
              <Button type="submit" variant={changed ? 'primary' : 'outline'} loading={busy} disabled={!changed || !validBonus || locked}>
                Save birthday points
              </Button>
            </div>
          </form>

          {(report || last?.at) && (
            <div className="mt-6 rounded-2xl border border-line px-5 py-4 text-sm" aria-live="polite">
              <p className="font-semibold">{report ? `Birthday check for ${dayName(report.date)}` : `Last check, ${ago(last.at)}`}</p>
              <p className="mt-1 text-slate">
                {report
                  ? `${plural(report.checked, 'birthday')} today · ${num(report.rewarded)} rewarded · ${num(report.skipped)} already had this year’s points · ${plural(report.messages.sent, 'greeting')} sent`
                  : `${plural(last.checked, 'birthday')} on ${dayName(last.date)} · ${num(last.rewarded)} rewarded · ${num(last.skipped)} already had this year’s points`}
              </p>
              {report?.members?.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {report.members.map((m, i) => (
                    <li key={m.name + i} className="flex items-center justify-between gap-3">
                      <span className="truncate">{m.name}</span>
                      {m.result === 'rewarded' ? (
                        <span className="shrink-0 font-semibold text-saffron-600">+{num(m.points)}</span>
                      ) : (
                        <Badge tone="gray">already rewarded</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="mt-6">
            <h3 className="text-sm font-semibold">Coming up in the next 30 days</h3>
            {data.upcoming.length ? (
              <ul className="-mx-3 mt-2">
                {data.upcoming.map((u) => (
                  <li key={u.customerId} className="flex items-center gap-3 rounded-xl px-3 py-2">
                    <Avatar name={u.name} className="size-8 text-[11px]" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{u.name}</span>
                    <span className={cx('shrink-0 text-sm tabular', u.inDays === 0 ? 'font-semibold text-saffron-600' : 'text-slate')}>
                      {when(u.inDays)} · {u.label}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate">No member has a birthday in the next 30 days, or they have not added one yet.</p>
            )}
          </div>
        </>
      )}
    </SettingsRow>
  );
}
