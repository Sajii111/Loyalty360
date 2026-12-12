import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useChartColours } from './spark';
export { Spark, useChartColours } from './spark';

const compact = new Intl.NumberFormat('en-LK', { notation: 'compact', maximumFractionDigits: 1 });
export const short = (v) => compact.format(v);

// Tooltip card in the app's own style
function Tip({ active, payload, label, labelFormat, rows }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[150px] rounded-xl border border-line bg-raised px-3 py-2.5 text-xs shadow-lg">
      <p className="mb-1.5 font-semibold text-ink">{labelFormat ? labelFormat(label) : label}</p>
      {payload.map((p) => {
        const row = rows.find((r) => r.key === p.dataKey);
        return (
          <p key={p.dataKey} className="flex items-center justify-between gap-4 text-slate">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: p.color }} aria-hidden="true" />
              {row?.label}
            </span>
            <span className="font-semibold text-ink tabular">{row?.format ? row.format(p.value) : p.value}</span>
          </p>
        );
      })}
    </div>
  );
}

/**
 * Area chart for a series of { key: value } rows.
 * rows: [{ key, label, format, colour? }] (the first is filled, the rest are lines)
 */
export function TrendChart({ data, x = 'label', rows, height = 260, tickFormat, labelFormat, gradientId = 'trend' }) {
  const c = useChartColours();
  const colours = [c.stroke, c.gold, c.slate];
  return (
    <div style={{ height }} className="-ml-2">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ left: 0, right: 8, top: 6, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.fill} stopOpacity={0.32} />
              <stop offset="100%" stopColor={c.fill} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={c.line} vertical={false} />
          <XAxis dataKey={x} tickFormatter={tickFormat} tick={{ fontSize: 12, fill: c.slate }} axisLine={false} tickLine={false} minTickGap={18} />
          <YAxis tick={{ fontSize: 12, fill: c.slate }} axisLine={false} tickLine={false} tickFormatter={short} width={44} />
          <Tooltip cursor={{ stroke: c.line, strokeWidth: 1 }} content={<Tip rows={rows} labelFormat={labelFormat} />} />
          {rows.map((r, i) => (
            <Area
              key={r.key}
              type="monotone"
              dataKey={r.key}
              stroke={r.colour || colours[i]}
              strokeWidth={i === 0 ? 2.5 : 2}
              fill={i === 0 ? `url(#${gradientId})` : 'transparent'}
              strokeDasharray={i > 1 ? '4 4' : undefined}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0 }}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// Paired bars: points issued against points redeemed
export function PointsBars({ data, x = 'label', height = 220, tickFormat, labelFormat }) {
  const c = useChartColours();
  const rows = [
    { key: 'pointsIssued', label: 'Issued', format: (v) => v.toLocaleString('en-LK') },
    { key: 'pointsRedeemed', label: 'Redeemed', format: (v) => v.toLocaleString('en-LK') },
  ];
  return (
    <div style={{ height }} className="-ml-2">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ left: 0, right: 8, top: 6, bottom: 0 }} barGap={2} barCategoryGap="28%">
          <CartesianGrid stroke={c.line} vertical={false} />
          <XAxis dataKey={x} tickFormatter={tickFormat} tick={{ fontSize: 12, fill: c.slate }} axisLine={false} tickLine={false} minTickGap={18} />
          <YAxis tick={{ fontSize: 12, fill: c.slate }} axisLine={false} tickLine={false} tickFormatter={short} width={44} />
          <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} content={<Tip rows={rows} labelFormat={labelFormat} />} />
          <Bar dataKey="pointsIssued" fill={c.gold} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="pointsRedeemed" fill={c.stroke} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Labels for the period buckets the API returns
export function bucketLabel(iso, unit) {
  const d = new Date(iso);
  if (unit === 'hour') return d.toLocaleTimeString('en-LK', { hour: 'numeric', timeZone: 'Asia/Colombo' });
  if (unit === 'month') return d.toLocaleDateString('en-LK', { month: 'short', year: '2-digit', timeZone: 'Asia/Colombo' });
  return d.toLocaleDateString('en-LK', { day: 'numeric', month: 'short', timeZone: 'Asia/Colombo' });
}
export function bucketTitle(iso, unit) {
  const d = new Date(iso);
  if (unit === 'hour') {
    const end = new Date(d.getTime() + 3600_000);
    const t = (x) => x.toLocaleTimeString('en-LK', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Colombo' });
    return `${t(d)} to ${t(end)}`;
  }
  if (unit === 'month') return d.toLocaleDateString('en-LK', { month: 'long', year: 'numeric', timeZone: 'Asia/Colombo' });
  return d.toLocaleDateString('en-LK', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'Asia/Colombo' });
}
