import { useState } from 'react';
import { api } from '../lib/api';
import { Button, ErrorNote, Field, Input, cx, useToast } from './ui';

/* A settings group: what it is on the left, the controls on the right, a hairline between groups.
   On a phone the two stack. */
export function SettingsRow({ id, title, text, tone, children }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className="grid scroll-mt-24 gap-x-12 gap-y-5 py-9 first:pt-2 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
      <div className="min-w-0">
        <h2 id={id ? `${id}-title` : undefined} className={cx('text-[17px] font-semibold leading-snug', tone === 'danger' && 'text-rose dark:text-[#F08A9B]')}>
          {title}
        </h2>
        {text && <p className="mt-1.5 text-sm leading-relaxed text-slate text-pretty">{text}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/* Change password: closed by default so the page stays short; opens in place.
   bare: only the button while closed (when the row around it already says "Password") */
export function PasswordForm({ bare = false }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const empty = { currentPassword: '', newPassword: '', confirm: '' };
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const mismatch = form.confirm && form.confirm !== form.newPassword;

  const close = () => {
    setOpen(false);
    setForm(empty);
    setError(null);
  };

  const save = async (e) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) return setError(new Error('The two new passwords are different. Type the same one twice.'));
    setBusy(true);
    setError(null);
    try {
      await api('/auth/password', { method: 'PATCH', body: { currentPassword: form.currentPassword, newPassword: form.newPassword } });
      toast('Password changed. Use the new one next time you sign in.');
      close();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  if (!open && bare) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        Change password
      </Button>
    );
  }
  if (!open) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-well px-5 py-4">
        <div>
          <p className="text-sm font-semibold">Password</p>
          <p className="text-sm text-slate">At least 8 characters.</p>
        </div>
        <Button variant="outline" onClick={() => setOpen(true)}>
          Change password
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="space-y-4 rounded-2xl bg-well p-5">
      <p className="text-sm font-semibold">Change password</p>
      <input type="text" name="username" autoComplete="username" className="hidden" readOnly aria-hidden="true" tabIndex={-1} />
      <Field label="Current password">
        <Input name="current-password" type="password" autoComplete="current-password" required value={form.currentPassword} onChange={set("currentPassword")} autoFocus />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New password" hint="At least 8 characters.">
          <Input name="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={form.newPassword} onChange={set('newPassword')} />
        </Field>
        <Field label="New password again" error={mismatch ? 'Does not match the new password.' : null}>
          <Input name="confirm-password" type="password" autoComplete="new-password" required value={form.confirm} onChange={set('confirm')} aria-invalid={mismatch || undefined} />
        </Field>
      </div>
      <ErrorNote error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={close} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" loading={busy} disabled={!form.currentPassword || form.newPassword.length < 8}>
          Change password
        </Button>
      </div>
    </form>
  );
}
