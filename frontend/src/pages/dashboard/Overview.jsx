import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Crown, Gift, MapPin, ScanLine, Trophy } from 'lucide-react';
import { useApi } from '../../lib/useApi';
import { useAuth } from '../../lib/auth';
import { longDay, num, rupees } from '../../lib/format';
import { PERIODS, periodFrom } from '../../lib/periods';
import { PointsBars, TrendChart, bucketLabel, bucketTitle } from '../../components/charts';
import { TierBadge } from '../../components/tiers';
import { tierFor } from '../../lib/tiers';
import { AnimatedNumber, Avatar, Badge, Button, Delta, Empty, ErrorNote, PageHeader, Points, Section, Segmented, Select, Skeleton, StatRow, Table, cx } from '../../components/ui';

const greeting = () => {
  const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Colombo' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

// The owner's home: how the shop is doing over a period, who comes back, what they redeem
export default function Overview() {
  const { user, business } = useAuth();
  const [params, setParams] = useSearchParams();
  const period = periodFrom(params.get('period'));
  const branchList = useApi('/branches');
  const branches = branchList.data?.branches || [];
  const multi = branches.length > 1;
  const branchParam = params.get('branch');
  const branch = multi ? branches.find((b) => b._id === branchParam) || null : null;
  const overview = useApi(`/analytics/overview?period=${period.value}${branch ? `&branch=${branch._id}` : ''}`);
  const compare = useApi(multi ? `/analytics/branches?period=${period.value}` : null);
  const summary = useApi('/analytics/summary');
  const setParam = (key, value, fallback) => {
    const next = new URLSearchParams(params);
    if (value === fallback) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };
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
        text={`${longDay()}. How ${branch ? `${business.name}, ${branch.name},` : business.name} is doing ${period.long}.`}
        action={
          <>
            {multi && (
              <span className="block w-48">
                <Select className="h-10 font-semibold" value={branch?._id || 'all'} onChange={(e) => setParam('branch', e.target.value, 'all')} aria-label="Branch">
                  <option value="all">All branches</option>
                  {branches.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name}
                      {b.status !== 'active' ? ' (switched off)' : ''}
                    </option>
                  ))}
                </Select>
              </span>
            )}
            <Segmented label="Period" value={period.value} onChange={(v) => setParam('period', v, '30d')} options={PERIODS.map(({ value: v, label }) => ({ value: v, label }))} />
            <Button as={Link} to="/dashboard/checkout" icon={ScanLine}>New purchase</Button>
          </>
        }
      />
      <ErrorNote error={overview.error || summary.error} onRetry={() => { overview.reload(); summary.reload(); }} />

      <StatRow
        label={`Figures ${period.long}`}
        items={[
          { label: 'Sales', value: value((o?.totals.salesCents || 0) / 100, { prefix: 'Rs. ' }), meta: meta(o?.totals.salesCents, o?.previous?.salesCents, o && `${num(o.totals.purchases)} purchases`) },
          {
            label: 'Points issued',
            tone: 'gold',
            value: value(o?.totals.pointsIssued),
            meta: meta(o?.totals.pointsIssued, o?.previous?.pointsIssued, o?.totals.bonusPoints ? `${num(o.totals.bonusPoints)} bonus points (birthdays, referrals)` : null),
          },
          { label: 'Points redeemed', value: value(o?.totals.pointsRedeemed), meta: meta(o?.totals.pointsRedeemed, o?.previous?.pointsRedeemed, o && `${num(o.totals.redemptions)} rewards`) },
          { label: 'New members', value: value(o?.totals.newMembers), meta: meta(o?.totals.newMembers, o?.previous?.newMembers, s && `${num(s.customerCount)} in all`) },
        ]}
      />

      {multi && !branch && <BranchCompare data={compare.data} error={compare.error} reload={compare.reload} period={period} onPick={(id) => setParam('branch', id, 'all')} />}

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

// Every branch side by side for the period. Click a branch to see only its figures.
function BranchCompare({ data, error, reload, period, onPick }) {
  const rows = data?.branches || [];
  const top = Math.max(1, ...rows.map((r) => r.salesCents));
  return (
    <Section className="mt-14" title="Branches" text={`Sales and points at each branch ${period.long}. Points are shared: members earn and redeem at any branch.`}>
      <ErrorNote error={error} onRetry={reload} />
      {!data ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <Table
          caption={`Branches compared ${period.long}`}
          rows={rows}
          rowKey={(r) => r.branchId}
          onRowClick={(r) => onPick(r.branchId)}
          columns={[
            {
              key: 'name',
              label: 'Branch',
              render: (r) => (
                <span className="flex min-w-[9rem] items-center gap-2 font-semibold">
                  <MapPin className="size-4 shrink-0 text-brand" aria-hidden="true" />
                  {r.name}
                  {r.status !== 'active' && <Badge tone="gray">off</Badge>}
                </span>
              ),
            },
            {
              key: 'sales',
              label: 'Sales',
              render: (r) => (
                <span className="block min-w-[10rem]">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold tabular">{rupees(r.salesCents)}</span>
                    <span className="text-xs text-slate tabular">{Math.round(r.share * 100)}%</span>
                  </span>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-well">
                    <span className="block h-full origin-left rounded-full bg-forest-500" style={{ transform: `scaleX(${r.salesCents / top})` }} />
                  </span>
                  {period.vs && r.previousSalesCents !== null && (r.salesCents > 0 || r.previousSalesCents > 0) && (
                    <Delta now={r.salesCents} before={r.previousSalesCents} label="" none="First sales" className="mt-1" />
                  )}
                </span>
              ),
            },
            { key: 'purchases', label: 'Purchases', align: 'right', render: (r) => <span className="tabular">{num(r.purchases)}</span> },
            { key: 'avg', label: 'Average bill', align: 'right', className: 'max-md:hidden', render: (r) => <span className="tabular">{r.purchases ? rupees(Math.round(r.averageSaleCents / 100) * 100) : '–'}</span> },
            { key: 'issued', label: 'Points given', align: 'right', className: 'max-sm:hidden', render: (r) => <span className="font-semibold text-saffron-600 tabular">{num(r.pointsIssued)}</span> },
            { key: 'redeemed', label: 'Redeemed', align: 'right', className: 'max-lg:hidden', render: (r) => <span className="tabular">{num(r.pointsRedeemed)}</span> },
            { key: 'members', label: 'New members', align: 'right', className: 'max-lg:hidden', render: (r) => <span className="tabular">{num(r.newMembers)}</span> },
          ]}
        />
      )}
    </Section>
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
        {['Daily, monthly and hourly charts', 'The rewards your customers redeem most', 'A WhatsApp message after every visit', 'Birthday points and a referral programme', 'Up to 3 branches and 1,000 members'].map((t) => (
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
