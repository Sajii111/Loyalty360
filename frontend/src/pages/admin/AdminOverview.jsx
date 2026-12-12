import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Building2, Crown, RefreshCw, Users } from 'lucide-react';
import { useApi } from '../../lib/useApi';
import { PERIODS } from '../../lib/periods';
import { date, num, rupees } from '../../lib/format';
import { PointsBars, TrendChart, bucketLabel, bucketTitle } from '../../components/charts';
import { AnimatedNumber, Badge, Button, Delta, Empty, ErrorNote, PageHeader, Panel, Segmented, Skeleton, StatRow, Table, cx, plural } from '../../components/ui';

export { PERIODS };

// Platform-wide figures by day, week, month and all time
export default function AdminOverview() {
  const [params, setParams] = useSearchParams();
  const period = PERIODS.find((p) => p.value === params.get('period')) || PERIODS[2];
  const { data, error, loading, reload } = useApi(`/admin/overview?period=${period.value}`);
  const t = data?.totals;
  const p = data?.previous;

  const figures = [
    { label: 'Total sales', now: t?.salesCents, before: p?.salesCents, show: (v) => v / 100, prefix: 'Rs. ', sub: t && `${num(t.purchases)} purchases` },
    { label: 'Points issued', now: t?.pointsIssued, before: p?.pointsIssued, gold: true, sub: 'Earned by customers' },
    { label: 'Points redeemed', now: t?.pointsRedeemed, before: p?.pointsRedeemed, sub: t && `${num(t.redemptions)} rewards` },
    { label: 'New members', now: t?.newMembers, before: p?.newMembers, sub: 'Joined a shop' },
  ];

  const chart = (data?.series || []).map((r) => ({ ...r, sales: r.salesCents / 100 }));
  const unit = data?.unit || 'day';
  const c = data?.counts;

  return (
    <>
      <PageHeader
        title="Platform overview"
        text={`Every shop on Loyalty360, ${period.long}.`}
        action={
          <>
            <Segmented
              label="Period"
              value={period.value}
              onChange={(v) => setParams(v === '30d' ? {} : { period: v }, { replace: true })}
              options={PERIODS.map(({ value, label }) => ({ value, label }))}
            />
            <Button variant="outline" icon={RefreshCw} onClick={reload} loading={loading && Boolean(data)} aria-label="Refresh figures" />
          </>
        }
      />
      <ErrorNote error={error} onRetry={reload} />

      <StatRow
        label={`Figures ${period.long}`}
        items={figures.map((f) => ({
          label: f.label,
          tone: f.gold ? 'gold' : undefined,
          value: data ? <AnimatedNumber value={f.show ? f.show(f.now || 0) : f.now || 0} prefix={f.prefix} /> : <Skeleton className="h-8 w-28" />,
          meta: data && (
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              {period.vs && <Delta now={f.now || 0} before={f.before || 0} label={period.vs} none={period.none} />}
              {f.sub && <span>{period.vs ? '· ' : ''}{f.sub}</span>}
            </span>
          ),
        }))}
      />

      <div className="mt-14 grid gap-x-14 gap-y-14 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-14">
          <Panel title="Sales" text={unit === 'hour' ? 'Each hour today' : unit === 'month' ? 'Each month' : 'Each day'}>
            {!data ? (
              <Skeleton className="h-[260px] w-full" />
            ) : chart.some((r) => r.salesCents) ? (
              <TrendChart
                data={chart}
                x="bucket"
                gradientId="admin-sales"
                tickFormat={(v) => bucketLabel(v, unit)}
                labelFormat={(v) => bucketTitle(v, unit)}
                rows={[
                  { key: 'sales', label: 'Sales', format: (v) => `Rs. ${num(Math.round(v))}` },
                  { key: 'purchases', label: 'Purchases', format: num },
                ]}
              />
            ) : (
              <Empty title={`No sales ${period.long}`} text="Sales recorded at any shop show up here." />
            )}
          </Panel>
          <Panel title="Points issued and redeemed" text="Gold is earned, green is spent on rewards">
            {!data ? (
              <Skeleton className="h-[220px] w-full" />
            ) : chart.some((r) => r.pointsIssued || r.pointsRedeemed) ? (
              <PointsBars data={chart} x="bucket" tickFormat={(v) => bucketLabel(v, unit)} labelFormat={(v) => bucketTitle(v, unit)} />
            ) : (
              <Empty title={`No points moved ${period.long}`} />
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-14">
          <Panel title="The platform now">
            {!c ? (
              <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>
            ) : (
              <ul className="divide-y divide-line/70 border-y border-line">
                <Row icon={Building2} label="Businesses" value={num(c.businesses)} note={`${num(c.activeBusinesses)} active${c.businesses - c.activeBusinesses ? `, ${num(c.businesses - c.activeBusinesses)} switched off` : ''}`} />
                <Row icon={Crown} gold label="On Premium" value={num(c.premium)} note={c.canceling ? `${num(c.canceling)} cancelling at period end` : 'None cancelling'} />
                <Row icon={Users} label="Customers" value={num(c.customers)} note={`${plural(c.users?.customer || 0, 'member signs', 'members sign')} in to the wallet`} />
                <Row icon={Users} label="Staff" value={num((c.users?.owner || 0) + (c.users?.cashier || 0))} note={`${plural(c.users?.owner || 0, 'owner')}, ${plural(c.users?.cashier || 0, 'cashier')}, ${plural(c.users?.admin || 0, 'admin')}`} />
              </ul>
            )}
          </Panel>

          <Panel title="Newest businesses" action={<Link to="/admin/businesses" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">All <ArrowRight className="size-3.5" aria-hidden="true" /></Link>}>
            {!data ? (
              <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>
            ) : data.recentBusinesses?.length ? (
              <ul className="divide-y divide-line/70">
                {data.recentBusinesses.map((b) => (
                  <li key={b._id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{b.name}</p>
                      <p className="truncate text-xs text-slate">{b.ownerEmail || b.category}</p>
                    </div>
                    <span className="shrink-0 text-xs text-slate">{date(b.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="No businesses yet" />
            )}
          </Panel>
        </div>
      </div>

      <Panel title={`Top businesses ${period.long}`} className="mt-16">
        {!data ? (
          <div className="space-y-3">{[1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : (
          <Table
            caption={`Top businesses by sales ${period.long}`}
            rows={data.topBusinesses}
            rowKey={(b) => b.businessId}
            empty={<Empty title={`No sales ${period.long}`} />}
            columns={[
              {
                key: 'name',
                label: 'Business',
                render: (b) => (
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{b.name}</span>
                      <span className="text-xs text-slate">{b.category}</span>
                    </span>
                    {b.status === 'inactive' && <Badge status="inactive">switched off</Badge>}
                  </span>
                ),
              },
              { key: 'sales', label: 'Sales', align: 'right', render: (b) => <span className="font-semibold tabular">{rupees(b.salesCents)}</span> },
              { key: 'purchases', label: 'Purchases', align: 'right', className: 'max-sm:hidden', render: (b) => <span className="tabular">{num(b.purchases)}</span> },
              { key: 'issued', label: 'Points issued', align: 'right', render: (b) => <span className="font-semibold text-saffron-600 tabular">{num(b.pointsIssued)}</span> },
              { key: 'redeemed', label: 'Redeemed', align: 'right', className: 'max-md:hidden', render: (b) => <span className="tabular">{num(b.pointsRedeemed)}</span> },
            ]}
          />
        )}
      </Panel>
    </>
  );
}

function Row({ icon: Icon, label, value, note, gold }) {
  return (
    <li className="flex items-center gap-3 py-3.5">
      <span className={cx('grid size-9 shrink-0 place-items-center rounded-full', gold ? 'bg-saffron-100 text-saffron-600' : 'bg-forest-50 text-brand')}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{label}</p>
        <p className="truncate text-xs text-slate">{note}</p>
      </div>
      <p className="text-xl font-semibold tabular">{value}</p>
    </li>
  );
}
