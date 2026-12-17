import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import NumberFlow from '@number-flow/react';
import { Toaster, toast as sonner } from 'sonner';
import { AlertCircle, AlertTriangle, ArrowDownRight, ArrowUpRight, Loader2, MoreHorizontal, Star, X } from 'lucide-react';
import { useTheme } from '../lib/theme';

export const cx = (...c) => c.filter(Boolean).join(' ');

/* ---------- Button ---------- */
const variants = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover shadow-[0_1px_0_rgba(255,255,255,.12)_inset]',
  gold: 'bg-saffron-500 text-forest-950 hover:bg-[#f7c05f]',
  ghost: 'text-ink hover:bg-forest-50',
  outline: 'border border-line bg-surface text-ink hover:border-forest-500/50 hover:bg-forest-50',
  danger: 'bg-rose text-white hover:bg-[#bf3550]',
  'danger-outline': 'border border-rose/30 bg-surface text-rose hover:border-rose/60 hover:bg-rose/5',
  inverse: 'bg-white text-forest-950 hover:bg-white/90',
  glass: 'border border-white/15 bg-white/5 text-white hover:bg-white/10',
};
// as={Link} to="/path" renders a link that looks like a button (never a button inside a link)
export function Button({ as: Comp = 'button', variant = 'primary', size = 'md', loading, icon: Icon, className, children, type = 'button', ...props }) {
  const sizes = { sm: 'h-8 px-3 text-sm gap-1.5 pointer-coarse:h-10', md: 'h-10 px-4 text-sm gap-2 pointer-coarse:h-11', lg: 'h-12 px-5 text-base gap-2' };
  const isButton = Comp === 'button';
  return (
    <Comp
      type={isButton ? type : undefined}
      className={cx(
        'inline-flex select-none items-center justify-center rounded-[10px] font-semibold transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[.97] disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className
      )}
      disabled={isButton ? loading || props.disabled : undefined}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : Icon && <Icon className="size-4" aria-hidden="true" />}
      {children}
    </Comp>
  );
}

/* ---------- Form fields (always a visible label) ---------- */
// Field hands its label and hint ids to inputs that need them (PasswordInput), so a button
// inside the label doesn't end up in the input's spoken name.
const FieldContext = createContext(null);
export function Field({ label, hint, error, children }) {
  const id = useId();
  const noteId = error || hint ? `${id}-note` : undefined;
  return (
    <label className="block">
      <span id={`${id}-label`} className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      <FieldContext.Provider value={{ labelId: `${id}-label`, noteId }}>{children}</FieldContext.Provider>
      {error ? (
        <span id={noteId} className="mt-1 block text-xs text-rose">{error}</span>
      ) : (
        hint && <span id={noteId} className="mt-1 block text-xs text-slate">{hint}</span>
      )}
    </label>
  );
}
export const inputClass =
  'h-11 w-full rounded-[10px] border border-line bg-surface px-3.5 text-base text-ink placeholder:text-slate/60 outline-none transition-[border-color,box-shadow] focus:border-forest-500 focus:ring-4 focus:ring-forest-500/10 aria-invalid:border-rose sm:text-[15px]';
export const Input = (props) => <input {...props} className={cx(inputClass, props.className)} />;

/* ---------- Password input with a show/hide eye ----------
   The eye appears once something is typed and blinks shut while the password is hidden.
   Clicking it keeps focus and the caret in the field; emptying the field hides the password again.
   Motion lives in index.css (.pw-toggle, .pw-eye). */
export function PasswordInput({ className, type: _type, value, defaultValue, onChange, disabled, ...props }) {
  const field = useContext(FieldContext);
  const ownId = useId();
  const id = props.id || ownId;
  const ref = useRef(null);
  const caret = useRef(null);
  const [shown, setShown] = useState(false);
  const [typed, setTyped] = useState(Boolean(defaultValue));
  const filled = value != null ? String(value).length > 0 : typed;
  if (!filled && shown) setShown(false);

  // Switching the input type can move the caret to the end; put it back where it was
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && caret.current) el.setSelectionRange(...caret.current);
    caret.current = null;
  }, [shown]);

  const toggle = () => {
    const el = ref.current;
    if (el && document.activeElement === el) caret.current = [el.selectionStart, el.selectionEnd];
    setShown((s) => !s);
  };

  return (
    <span className="relative block">
      <input
        aria-labelledby={props['aria-label'] ? undefined : field?.labelId}
        aria-describedby={field?.noteId}
        {...props}
        id={id}
        ref={ref}
        type={shown ? 'text' : 'password'}
        value={value}
        defaultValue={defaultValue}
        disabled={disabled}
        onChange={(e) => {
          setTyped(e.target.value.length > 0);
          onChange?.(e);
        }}
        // Never spellcheck, autocorrect or capitalise a password, even while it shows as text
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        className={cx(inputClass, 'pr-11', className)}
      />
      <button
        type="button"
        className="pw-toggle absolute inset-y-1 right-1 grid w-9 place-items-center rounded-[8px] text-slate hover:text-ink"
        data-empty={filled ? undefined : ''}
        aria-label="Show password"
        aria-pressed={shown}
        aria-controls={id}
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()} // keep focus (and the phone keyboard) in the field
        onClick={toggle}
      >
        <EyeGlyph closed={!shown} />
      </button>
    </span>
  );
}

// Open eye = password visible. Closed eye with lashes = hidden. The upper lid flips down onto the lower one.
function EyeGlyph({ closed }) {
  return (
    <svg className="pw-eye size-[18px]" data-closed={closed ? '' : undefined} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g className="pw-eye-body">
        <path d="M2 12C5 19.5 19 19.5 22 12" vectorEffect="non-scaling-stroke" />
        <path className="pw-eye-lid" d="M2 12C5 4.5 19 4.5 22 12" vectorEffect="non-scaling-stroke" />
        <circle className="pw-eye-pupil" cx="12" cy="12" r="3" vectorEffect="non-scaling-stroke" />
        <path className="pw-eye-lashes" d="M12 17.6v2.6M6 16.2l-1.4 2.2M18 16.2l1.4 2.2" vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}
export const Select = ({ className, children, ...props }) => (
  <select {...props} className={cx(inputClass, 'appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9', className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235B6B68' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}>
    {children}
  </select>
);

/* ---------- Section: a heading, an optional line of explanation, an action, then the content ----------
   Sections sit straight on the page sheet. Space and hairlines separate them, not boxes. */
export function Section({ title, text, action, className, children, id, as: Tag = 'section' }) {
  return (
    <Tag id={id} className={cx('min-w-0', className)}>
      {(title || action) && (
        <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            {title && <h2 className="text-[19px] font-semibold leading-snug">{title}</h2>}
            {text && <p className="mt-1 text-sm text-slate text-pretty">{text}</p>}
          </div>
          {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
        </div>
      )}
      {children}
    </Tag>
  );
}
// Older pages call it Panel; it is the same open section now
export function Panel({ padded: _padded, ...props }) {
  return <Section {...props} />;
}

/* ---------- Well: a soft inset area on the sheet, for the few things that should stand apart ---------- */
export function Well({ className, children, as: Tag = 'div', ...props }) {
  return (
    <Tag className={cx('rounded-2xl bg-well p-5 sm:p-6', className)} {...props}>
      {children}
    </Tag>
  );
}

/* ---------- A row of figures between two hairlines ---------- */
// items: [{ label, value, meta, tone: 'gold' }]
export function StatRow({ items, className, label }) {
  return (
    <dl aria-label={label} className={cx('grid grid-cols-2 border-y border-line lg:grid-cols-4', className)}>
      {items.map((s, i) => (
        <div
          key={s.label}
          className={cx(
            'min-w-0 py-5 lg:py-6',
            i % 2 === 1 ? 'border-l border-line pl-5 lg:pl-7' : 'pr-5 lg:pr-7',
            i >= 2 && 'border-t border-line lg:border-t-0',
            i === 2 && 'lg:border-l lg:pl-7',
            i === 3 && 'lg:pl-7'
          )}
        >
          <dt className="text-sm text-slate">{s.label}</dt>
          <dd className={cx('mt-2 text-[26px] font-semibold leading-none tracking-[-0.02em] tabular sm:text-[30px]', s.tone === 'gold' && 'text-saffron-600')}>{s.value}</dd>
          {s.meta && <dd className="mt-2.5 text-xs leading-relaxed text-slate">{s.meta}</dd>}
        </div>
      ))}
    </dl>
  );
}

/* ---------- Row actions: one button that opens a short menu (Base UI Menu: keyboard, focus, Escape) ---------- */
// items: [{ label, icon, onClick, tone: 'danger', disabled }] (null entries are skipped)
export function RowMenu({ label = 'More actions', items }) {
  const list = items.filter(Boolean);
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={label}
        className="grid size-9 shrink-0 place-items-center rounded-[10px] text-slate transition-colors hover:bg-well hover:text-ink data-[popup-open]:bg-well data-[popup-open]:text-ink pointer-coarse:size-11"
      >
        <MoreHorizontal className="size-[18px]" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="end" className="z-50 outline-none">
          <Menu.Popup className="menu-popup min-w-[190px] rounded-xl border border-line bg-raised p-1 shadow-[0_18px_40px_-16px_rgb(var(--c-shadow)/.35)] outline-none">
            {list.map(({ label: text, icon: Icon, onClick, tone, disabled }) => (
              <Menu.Item
                key={text}
                onClick={onClick}
                disabled={disabled}
                className={cx(
                  'flex cursor-default select-none items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-well pointer-coarse:py-2.5',
                  tone === 'danger' ? 'text-rose dark:text-[#F08A9B]' : 'text-ink'
                )}
              >
                {Icon && <Icon className="size-4 shrink-0 opacity-80" aria-hidden="true" />}
                {text}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

/* ---------- Status badge ---------- */
const tones = {
  green: 'bg-leaf/10 text-leaf',
  blue: 'bg-sky/10 text-sky dark:text-[#7FAEF0]',
  red: 'bg-rose/10 text-rose dark:text-[#F08A9B]',
  gray: 'bg-slate/10 text-slate',
  gold: 'bg-saffron-100 text-saffron-600',
  dark: 'bg-forest-900 text-white',
};
const statusTone = {
  delivered: 'green', read: 'green', active: 'green', paid: 'green', trialing: 'green', collected: 'green',
  sent: 'blue', queued: 'blue', accepted: 'blue', sending: 'blue', waiting: 'blue',
  failed: 'red', undelivered: 'red', revoked: 'red', inactive: 'red', past_due: 'red',
  skipped: 'gray', none: 'gray', canceled: 'gray', incomplete: 'gray',
};
export function Badge({ tone, status, children, className }) {
  const t = tone || statusTone[status] || 'gray';
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', tones[t], className)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {children || String(status || '').replace(/_/g, ' ')}
    </span>
  );
}

/* ---------- Points ---------- */
export function Points({ value, className, size = 'size-3.5' }) {
  return (
    <span className={cx('points', className)}>
      <Star className={cx(size, 'fill-saffron-500 text-saffron-500')} aria-hidden="true" />
      {Number(value || 0).toLocaleString('en-LK')}
    </span>
  );
}

// Digits roll to the new value (NumberFlow); on first show they roll up from zero. Reduced motion: no roll.
export function AnimatedNumber({ value, prefix, suffix, fraction = 0, className }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(Number(value) || 0));
    return () => cancelAnimationFrame(id);
  }, [value]);
  return (
    <NumberFlow
      value={shown}
      locales="en-LK"
      format={{ maximumFractionDigits: fraction }}
      prefix={prefix}
      suffix={suffix}
      className={cx('tabular', className)}
      transformTiming={{ duration: 450, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }}
      spinTiming={{ duration: 450, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }}
    />
  );
}

/* ---------- Modal (Base UI Dialog: focus trap, outside content made inert, Escape, focus returns) ---------- */
export function Modal({ open, onClose, title, description, children, width = 'max-w-md', tone }) {
  const popup = useRef(null);
  return (
    <Dialog.Root
      open={Boolean(open)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="modal-backdrop fixed inset-0 z-50 bg-forest-950/55 backdrop-blur-[2px]" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4">
          <Dialog.Popup
            ref={popup}
            initialFocus={() => popup.current?.querySelector('[data-autofocus]') ?? true}
            className={cx('modal-popup relative max-h-[calc(100dvh-24px)] w-full overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface shadow-2xl outline-none', width)}
          >
            <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div className="flex min-w-0 items-start gap-3">
                {tone === 'danger' && (
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-rose/10 text-rose">
                    <AlertTriangle className="size-4" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0">
                  <Dialog.Title className="text-lg font-semibold leading-snug">{title}</Dialog.Title>
                  {description && <Dialog.Description className="mt-0.5 text-sm text-slate">{description}</Dialog.Description>}
                </div>
              </div>
              <Dialog.Close className="-mr-1.5 grid size-9 shrink-0 place-items-center rounded-lg text-slate transition-colors hover:bg-canvas hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </Dialog.Close>
            </header>
            <div className="p-5">{children}</div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ---------- Delete with a typed name: the person types the name before anything is removed ---------- */
export function ConfirmDelete({ open, onClose, title, name, what = 'name', consequences = [], confirmLabel = 'Delete', onConfirm }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const matches = norm(typed) === norm(name) && norm(name) !== '';
  useEffect(() => {
    if (open) {
      setTyped('');
      setError(null);
      setBusy(false);
    }
  }, [open]);
  const submit = async (e) => {
    e.preventDefault();
    if (!matches) {
      setError(`Type ${name} exactly as shown.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(typed.trim());
    } catch (err) {
      setError(err.message || String(err));
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={busy ? () => {} : onClose} title={title} tone="danger">
      <form onSubmit={submit} className="space-y-4">
        {consequences.length > 0 && (
          <ul className="space-y-1.5 text-sm text-slate">
            {consequences.map((c) => (
              <li key={c} className="flex gap-2">
                <span className="mt-2 size-1 shrink-0 rounded-full bg-slate/60" aria-hidden="true" />
                <span>{c}</span>
              </li>
            ))}
          </ul>
        )}
        <Field label={<>To confirm, type the {what} <span className="font-semibold text-ink">{name}</span></>} error={error}>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} data-autofocus aria-invalid={Boolean(error) || undefined} />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={busy}>Keep it</Button>
          <Button type="submit" variant="danger" loading={busy} disabled={!matches}>{confirmLabel}</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Toasts (Sonner), same call as before: toast(message) or toast(message, 'error') ---------- */
export function ToastProvider({ children }) {
  const { theme } = useTheme();
  return (
    <>
      {children}
      <Toaster
        theme={theme}
        position="bottom-right"
        offset={20}
        mobileOffset={{ bottom: 'max(16px, env(safe-area-inset-bottom))', left: 16, right: 16 }}
        duration={4200}
        toastOptions={{ className: 'l360-toast' }}
        style={{ '--normal-bg': 'var(--c-raised)', '--normal-border': 'var(--c-line)', '--normal-text': 'var(--c-ink)', '--border-radius': '14px', '--width': '380px', fontFamily: 'var(--font-sans)' }}
      />
    </>
  );
}
export const useToast = () => useCallback((message, type = 'success') => (type === 'error' ? sonner.error(message) : sonner.success(message)), []);

/* ---------- Empty, loading, error ---------- */
export function Empty({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {Icon && (
        <div className="mb-4 grid size-12 place-items-center rounded-2xl bg-forest-50 text-forest-700 dark:text-[#6FCDBB]">
          <Icon className="size-5" aria-hidden="true" />
        </div>
      )}
      <p className="font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function Skeleton({ className }) {
  return <div className={cx('skeleton', className)} />;
}
export function ErrorNote({ error, onRetry }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose/20 bg-rose/5 px-4 py-3 text-sm text-rose dark:text-[#F08A9B]">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span className="flex-1">{error.message || String(error)}</span>
      {onRetry && <button onClick={onRetry} className="shrink-0 font-semibold underline underline-offset-2">Try again</button>}
    </div>
  );
}

export function Avatar({ name, className }) {
  const hue = [...(name || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % 4;
  const bg = [
    'bg-forest-100 text-forest-900 dark:text-[#9FE0D3]',
    'bg-saffron-100 text-saffron-600',
    'bg-sky/10 text-sky dark:text-[#7FAEF0]',
    'bg-rose/10 text-rose dark:text-[#F08A9B]',
  ][hue];
  const words = (name || '?').split(/\s+/).filter((w) => /\p{L}/u.test(w));
  const ini = [words[0], words.length > 1 ? words[words.length - 1] : null]
    .filter(Boolean)
    .map((w) => Array.from(w)[0].toUpperCase())
    .join('');
  return <span className={cx('grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold', bg, className)} aria-hidden="true">{ini || '?'}</span>;
}

/* ---------- Switch ---------- */
export function Switch({ checked, onChange, label, disabled, className }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx('relative inline-block h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50', checked ? 'bg-leaf' : 'bg-line', className)}
    >
      <span className={cx('absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]', checked && 'translate-x-5')} />
    </button>
  );
}

/* ---------- Segmented control (period, role filters) ---------- */
export function Segmented({ options, value, onChange, label, className, size = 'md' }) {
  return (
    <div role="group" aria-label={label} className={cx('inline-flex rounded-xl border border-line bg-surface p-1', className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cx(
              'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg font-semibold transition-colors',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm',
              active ? 'bg-primary text-on-primary shadow-sm' : 'text-slate hover:bg-forest-50 hover:text-ink'
            )}
          >
            {o.label}
            {o.count !== undefined && <span className={cx('tabular text-xs', active ? 'opacity-70' : 'opacity-60')}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Change against the previous period ---------- */
// label: "vs the 7 days before"; none: what to say when the earlier period had nothing ("none in the 7 days before")
export function Delta({ now, before, label = 'vs the previous period', none, className }) {
  if (before === null || before === undefined) return null;
  if (!before) {
    return <span className={cx('text-xs text-slate', className)}>{none || `${label.replace(/^vs /, 'Nothing in ')}`}</span>;
  }
  const ratio = now / before;
  const pct = (ratio - 1) * 100;
  const up = pct >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  const text = ratio >= 3 ? `${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}×` : `${Math.abs(pct) < 0.5 ? '0' : Math.abs(pct).toFixed(Math.abs(pct) < 10 ? 1 : 0)}%`;
  return (
    <span className={cx('inline-flex items-center gap-1 text-xs', className)}>
      <span className={cx('inline-flex items-center gap-0.5 font-semibold tabular', up ? 'text-leaf' : 'text-rose dark:text-[#F08A9B]')}>
        <Icon className="size-3.5" aria-hidden="true" />
        {text}
      </span>
      <span className="text-slate">{label}</span>
    </span>
  );
}

// "1 admin", "2 admins"
export const plural = (n, one, many = `${one}s`) => `${Number(n || 0).toLocaleString('en-LK')} ${n === 1 ? one : many}`;

/* ---------- Table: open, on the sheet. The text lines up with the page; the row highlight reaches past it ---------- */
export function Table({ columns, rows, rowKey = (r) => r._id, onRowClick, empty, caption }) {
  if (!rows?.length) return empty || null;
  return (
    <div className="-mx-3 overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="text-left text-xs text-slate">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cx('whitespace-nowrap border-b border-line px-3 pb-3 font-medium', c.align === 'right' && 'text-right', c.className)}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cx('group/row', onRowClick && 'cursor-pointer')}>
              {columns.map((c, i) => (
                <td
                  key={c.key}
                  className={cx(
                    'border-b border-line/70 px-3 py-3.5 align-middle transition-colors group-last/row:border-0',
                    onRowClick && 'group-hover/row:bg-well',
                    i === 0 && 'rounded-l-xl',
                    i === columns.length - 1 && 'rounded-r-xl',
                    c.align === 'right' && 'text-right',
                    c.className
                  )}
                >
                  {c.render ? c.render(r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// The page title and what the page is for. No label above the title: the title says it.
export function PageHeader({ title, text, action }) {
  return (
    <header className="mb-10 flex flex-wrap items-end justify-between gap-x-6 gap-y-5 lg:mb-12">
      <div className="min-w-0 max-w-[70ch]">
        <h1 className="font-display text-[30px] font-bold leading-[1.08] tracking-[-0.025em] text-balance sm:text-[34px]">{title}</h1>
        {text && <p className="mt-2.5 text-[15px] leading-relaxed text-slate text-pretty">{text}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </header>
  );
}
