import { MONTHS, daysIn } from '../lib/birthday';
import { Select, cx } from './ui';

// Day and month only, no year. value: { day: '12', month: '3' } (empty strings = not set)
export default function BirthdayInput({ value, onChange, label = 'Birthday', hint, className }) {
  const days = daysIn(value.month || 1);
  const tooLate = value.day && value.month && Number(value.day) > days;
  return (
    <fieldset className={cx('min-w-0', className)}>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2">
        <Select aria-label={`${label}: day`} value={value.day} onChange={(e) => onChange({ ...value, day: e.target.value })}>
          <option value="">Day</option>
          {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
        <Select aria-label={`${label}: month`} value={value.month} onChange={(e) => onChange({ ...value, month: e.target.value })}>
          <option value="">Month</option>
          {MONTHS.map((m, i) => (
            <option key={m} value={String(i + 1)}>
              {m}
            </option>
          ))}
        </Select>
      </div>
      {tooLate ? (
        <p className="mt-1.5 text-xs text-rose">{MONTHS[value.month - 1]} has {days} days.</p>
      ) : (value.day && !value.month) || (!value.day && value.month) ? (
        <p className="mt-1.5 text-xs text-slate">Pick both the day and the month.</p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-slate">{hint}</p>
      )}
    </fieldset>
  );
}
