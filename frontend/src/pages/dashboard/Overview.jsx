import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Crown, Gift, ScanLine, Trophy } from 'lucide-react';
import { useApi } from '../../lib/useApi';
import { useAuth } from '../../lib/auth';
import { longDay, num, rupees } from '../../lib/format';
import { PERIODS, periodFrom } from '../../lib/periods';
import { PointsBars, TrendChart, bucketLabel, bucketTitle } from '../../components/charts';
import { TierBadge } from '../../components/tiers';
import { tierFor } from '../../lib/tiers';
import { AnimatedNumber, Avatar, Button, Delta, Empty, ErrorNote, PageHeader, Points, Section, Segmented, Skeleton, StatRow, cx } from '../../components/ui';

const greeting = () => {
  const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Colombo' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

// The owner's home: how the shop is doing over a period, who comes back, what they redeem
export default function Overview() {
  const { user, business } = useAuth();
  const [params, setParams] = useSearchParams();
  const period = periodFrom(params.get('period'));
  const overview = useApi(`/analytics/overview?period=${period.value}`);
  const summary = useApi('/analytics/summary');
  const o = overview.data;
  const s = summary.data;
  const unit = o?.unit || 'day';
  const chart = (o?.series || []).map((r) => ({ ...r, sales: r.salesCents / 100 }));

  const meta = (now, before, extra) =>
    o && (
      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {period.vs && <Delta now={now || 0} before={before || 0} label={period.vs} none={period.none} />}
        {extra && <span>{period.vs ? '· ' : ''}{extra}</span>}
      </span>
    );
  const value = (v, opts) => (o ? <AnimatedNumber value={v || 0} {...opts} /> : <Skeleton className="h-8 w-28" />);

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.name.split(' ')[0]}`}
        text={`${longDay()}. How ${business.name} is doing ${period.long}.`}
        action={
          <>
            <Segmented label="Period" value={period.value} onChange={(v) => setParams(v === '30d' ? {} : { period: v }, { replace: true })} options={PERIODS.map(({ value: v, label }) => ({ value: v, label }))} />
            <Button as={Link} to="/dashboard/checkout" icon={ScanLine}>New purchase</Button>
          </>
        }
      />
      <ErrorNote error={overview.error || summary.error} onRetry={() => { overview.reload(); summary.reload(); }} />

      <StatRow
        label={`Figures ${period.long}`}
        items={[
          { label: 'Sales', value: value((o?.totals.salesCents || 0) / 100, { prefix: 'Rs. ' }), meta: meta(o?.totals.salesCents, o?.previous?.salesCents, o && `${num(o.totals.purchases)} purchases`) },
          { label: 'Points issued', tone: 'gold', value: value(o?.totals.pointsIssued), meta: meta(o?.totals.pointsIssued, o?.previous?.pointsIssued) },
          { label: 'Points redeemed', value: value(o?.totals.pointsRedeemed), meta: meta(o?.totals.pointsRedeemed, o?.previous?.pointsRedeemed, o && `${num(o.totals.redemptions)} rewards`) },
          { label: 'New members', value: value(o?.totals.newMembers), meta: meta(o?.totals.newMembers, o?.previous?.newMembers, s && `${num(s.customerCount)} in all`) },
        ]}
      />

      <div className="mt-14 grid gap-x-14 gap-y-14 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-14">
          {o && !o.premium ? (
            <Upsell canUpgrade={user.role === 'owner'} />
          ) : (
            <>
              <Section title="Sales" text={unit === 'hour' ? 'Each hour today' : unit === 'month' ? 'Each month' : 'Each day'}>
                {!o ? (
                  <Skeleton className="h-[260px] w-full" />
                ) : chart.some((r) => r.salesCents) ? (
                  <TrendChart
                    data={chart}
                    x="bucket"
                    gradientId="owner-sales"
                    tickFormat={(v) => bucketLabel(v, unit)}
                    labelFormat={(v) => bucketTitle(v, unit)}
                    rows={[
                      { key: 'sales', label: 'Sales', format: (v) => `Rs. ${num(Math.round(v))}` },
                      { key: 'purchases', label: 'Purchases', format: num },
                    ]}
                  />
                ) : (
                  <Empty title={`No sales ${period.long}`} text="Record a purchase at the counter and it shows up here." action={<Button as={Link} to="/dashboard/checkout" size="sm" icon={ScanLine}>Record a purchase</Button>} />
                )}
              </Section>
              <Section title="Points issued and redeemed" text="Gold is earned, green is spent on rewards">
                {!o ? (
                  <Skeleton className="h-[220px] w-full" />
                ) : chart.some((r) => r.pointsIssued || r.pointsRedeemed) ? (
                  <PointsBars data={chart} x="bucket" tickFormat={(v) => bucketLabel(v, unit)} labelFormat={(v) => bucketTitle(v, unit)} />
                ) : (
                  <Empty title={`No points moved ${period.long}`} />
                )}
              </Section>
            </>
          )}
        </div>

        <div className="min-w-0 space-y-14">
          <Section
            title="Best customers"
            text="By spend, all time"
            action={
              <Link to="/dashboard/customers" className="inline-flex items-center gap-1 rounded-md text-sm font-semibold text-brand hover:underline">
                All customers <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            }
          >
            {!s ? (
              <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-11" />)}</div>
            ) : s.topCustomers.length ? (
              <ol className="-mx-3">
                {s.topCustomers.map((c, i) => (
                  <li key={c.customerId}>
                    <Link to={`/dashboard/customers?open=${c.customerId}`} className="row-hover flex items-center gap-3 rounded-xl px-3 py-2.5">
                      <span className={cx('w-4 text-center text-sm font-semibold tabular', i === 0 ? 'text-saffron-600' : 'text-slate')}>{i + 1}</span>
                      <Avatar name={c.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{c.name}</span>
                        <span className="block text-xs text-slate">
                          {num(c.visits)} {c.visits === 1 ? 'visit' : 'visits'} · <Points value={c.totalPoints} size="size-3" />
                        </span>
                      </span>
                      <TierBadge tier={tierFor(c.totalEarned ?? c.totalPoints, business.tiers)} size="sm" className="max-sm:hidden" />
                      <span className="w-[92px] text-right text-sm font-semibold tabular">{rupees(c.totalSalesCents)}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty icon={Trophy} title="No customers ranked yet" text="Your best customers appear here after their first purchases." />
            )}
          </Section>

          {s?.advanced?.popularRewards?.length > 0 && (
            <Section title="Most redeemed rewards">
              <ul className="space-y-4">
                {s.advanced.popularRewards.map((r) => {
                  const max = s.advanced.popularRewards[0].times;
                  return (
                    <li key={r.rewardId} className="text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex min-w-0 items-center gap-2 font-medium">
                          <Gift className="size-4 shrink-0 text-saffron-600" aria-hidden="true" />
                          <span className="truncate">{r.name}</span>
                        </span>
                        <span className="shrink-0 text-slate tabular">{num(r.times)}×</span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-well">
                        <div className="h-full origin-left rounded-full bg-saffron-500" style={{ transform: `scaleX(${r.times / max})` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}

          {s && (
            <section aria-labelledby="unspent-title" className="rounded-2xl bg-saffron-100 p-6">
              <h2 id="unspent-title" className="text-sm font-semibold text-saffron-600">
                Points still out there
              </h2>
              <p className="mt-2 text-[34px] font-semibold leading-none tracking-[-0.02em] text-saffron-600 tabular">{num(s.points.outstandingPoints)}</p>
              <p className="mt-3 text-sm text-ink/75 dark:text-ink/70">Unspent across {num(s.customerCount)} members. A reward they can almost afford brings them back.</p>
              <Link to="/dashboard/rewards" className="mt-4 inline-flex items-center gap-1 rounded-md text-sm font-semibold text-ink hover:underline">
                Review your rewards <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

// Free plan: the charts are a Premium feature, offered once in a dark brand panel
function Upsell({ canUpgrade }) {
  return (
    <section aria-labelledby="premium-title" className="grain relative overflow-hidden rounded-3xl bg-forest-950 p-7 text-white sm:p-9">
      <div className="pointer-events-none absolute -right-40 -top-40 size-96 rounded-full bg-[radial-gradient(closest-side,rgba(244,178,62,.12),transparent)]" aria-hidden="true" />
      <Crown className="relative size-6 text-saffron-500" aria-hidden="true" />
      <h2 id="premium-title" className="relative mt-5 max-w-[22ch] font-display text-[26px] font-bold leading-tight">
        See your sales and points day by day
      </h2>
      <ul className="relative mt-5 space-y-2.5 text-[15px] text-white/80">
        {['Daily, monthly and hourly charts', 'The rewards your customers redeem most', 'A WhatsApp message after every visit', 'Up to 1,000 members'].map((t) => (
          <li key={t} className="flex items-center gap-2.5">
            <Check className="size-4 shrink-0 text-saffron-500" aria-hidden="true" />
            {t}
          </li>
        ))}
      </ul>
      {canUpgrade && (
        <Button as={Link} to="/dashboard/billing" variant="gold" size="lg" className="relative mt-7">
            Upgrade to Premium
          </Button>
      )}
    </section>
  );
}
