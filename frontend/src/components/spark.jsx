import { useEffect, useState } from 'react';
import { useTheme } from '../lib/theme';
import { cx } from './ui';

// Recharts draws SVG attributes, so the colours are read from the theme's CSS variables
// and read again whenever the theme changes.
const read = () => {
  const css = getComputedStyle(document.documentElement);
  const v = (n) => css.getPropertyValue(n).trim();
  return {
    line: v('--c-line'),
    slate: v('--c-slate'),
    ink: v('--c-ink'),
    stroke: v('--c-chart-line'),
    fill: v('--c-chart-fill'),
    gold: '#F4B23E',
    surface: v('--c-surface'),
  };
};
export function useChartColours() {
  const { theme } = useTheme();
  const [c, setC] = useState(read);
  useEffect(() => setC(read()), [theme]);
  return c;
}


// A small line with no axes, for a figure's trend
export function Spark({ values, className, colour }) {
  const c = useChartColours();
  if (!values?.length) return null;
  const max = Math.max(...values, 1);
  const w = 120;
  const h = 32;
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => [i * step, h - 2 - (v / max) * (h - 4)]);
  const d = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cx(className || 'h-8 w-[120px]', 'overflow-visible')} preserveAspectRatio="none" aria-hidden="true">
      <path d={`${d} L${w} ${h} L0 ${h} Z`} fill={colour || c.fill} opacity="0.12" />
      <path d={d} fill="none" stroke={colour || c.stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

