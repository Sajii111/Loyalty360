import { startTransition, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useAuth } from '../../lib/auth';
import { date, num } from '../../lib/format';
import { Button, ConfirmDelete, ErrorNote, Field, Input, Skeleton, useToast } from '../../components/ui';
import { PasswordForm, SettingsRow } from '../../components/settings';
import { PortalSheet } from './PortalShell';
import BirthdayEditor from '../../components/BirthdayEditor';

// The customer's own details: edit them, change the password, or delete the account
export default function Account() {
  const { data, error, reload } = useApi('/portal/me');
  const profile = data?.profile;

  return (
    <>
      <section className="relative text-white">
        <div className="relative mx-auto max-w-[1200px] px-5 pb-20 pt-6 sm:px-8 lg:px-12 lg:pb-24 lg:pt-12">
          <h1 className="font-display text-[44px] font-bold leading-none tracking-[-0.03em] sm:text-[60px]">Your account</h1>
          <p className="mt-4 text-white/65">
            {profile ? `Member since ${date(profile.createdAt)} · ${data.memberships.length} ${data.memberships.length === 1 ? 'shop card' : 'shop cards'}` : ' '}
          </p>
        </div>
      </section>
      <PortalSheet className="-mt-8 sm:-mt-10">
        <div className="mx-auto max-w-[980px]">
          <ErrorNote error={error} onRetry={reload} />
          {!profile ? (
            <Skeleton className="h-72 w-full rounded-2xl" />
          ) : (
            <div className="divide-y divide-line">
              <Profile profile={profile} onSaved={reload} />
              <SettingsRow id="birthday" title="Birthday" text="Shops with birthday points give you bonus points on the day, once a year. Day and month only.">
                <BirthdayEditor key={JSON.stringify(profile.birthday || null)} initial={profile.birthday} onSaved={reload} />
              </SettingsRow>
              <SettingsRow id="password" title="Password" text="The password you sign in with. At least 8 characters.">
                <PasswordForm bare />
              </SettingsRow>
              <DeleteAccount profile={profile} memberships={data.memberships} />
            </div>
          )}
        </div>
      </PortalSheet>
    </>
  );
}

function Profile({ profile, onSaved }) {
  const { refresh } = useAuth();
  const toast = useToast();
  const initial = { name: profile.name, phone: profile.phone, email: profile.email || profile.loginEmail || '' };
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => setForm({ name: profile.name, phone: profile.phone, email: profile.email || profile.loginEmail || '' }), [profile]);
  const changed = form.name !== initial.name || form.phone !== initial.phone || form.email !== initial.email;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/portal/profile', { method: 'PATCH', body: form });
      await refresh();
      onSaved();
      toast('Your details are saved');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsRow id="details" title="Your details" text="Shops see your name. The phone number is how they find you at the counter.">
      <form onSubmit={save} className="space-y-4">
        <Field label="Full name">
          <Input name="name" autoComplete="name" required maxLength={80} value={form.name} onChange={set('name')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" hint="With the country code, like +94 77 123 4567.">
            <Input name="phone" type="tel" inputMode="tel" autoComplete="tel" required value={form.phone} onChange={set('phone')} />
          </Field>
          <Field label="Email" hint="You sign in with this email.">
            <Input name="email" type="email" autoComplete="email" spellCheck={false} required value={form.email} onChange={set('email')} />
          </Field>
        </div>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          {changed && (
            <Button variant="ghost" onClick={() => setForm(initial)} disabled={busy}>
              Undo changes
            </Button>
          )}
          <Button type="submit" variant={changed ? 'primary' : 'outline'} loading={busy} disabled={!changed}>
            Save details
          </Button>
        </div>
      </form>
    </SettingsRow>
  );
}

function DeleteAccount({ profile, memberships }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const points = memberships.reduce((a, m) => a + m.account.availablePoints, 0);
  const waiting = memberships.reduce((a, m) => a + m.redemptions.filter((r) => r.source === 'portal' && !r.collectedAt).length, 0);

  const consequences = [
    points > 0
      ? `Your ${num(points)} unspent points at ${memberships.length} ${memberships.length === 1 ? 'shop' : 'shops'} are lost.`
      : 'Your cards at every shop are removed.',
    waiting > 0 ? `${waiting} reward ${waiting === 1 ? 'code' : 'codes'} waiting at the counter stop working.` : null,
    'You are signed out and cannot sign in again with this email.',
    'Shops keep their sales records, shown as "Deleted customer", without your name, phone or email.',
  ].filter(Boolean);

  return (
    <SettingsRow id="delete" title="Delete your account" text="This cannot be undone." tone="danger">
      <div className="flex flex-col gap-4 rounded-2xl border border-rose/25 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[52ch] text-sm text-slate">
          Removes your name, phone, email, points and cards from Loyalty360. You can join a shop again later as a new member.
        </p>
        <Button variant="danger-outline" icon={Trash2} onClick={() => setOpen(true)} className="shrink-0">
          Delete account
        </Button>
      </div>
      <ConfirmDelete
        open={open}
        onClose={() => setOpen(false)}
        title="Delete your Loyalty360 account?"
        name={profile.name}
        what="your full name"
        consequences={consequences}
        confirmLabel="Delete my account"
        onConfirm={async (confirmName) => {
          await api('/portal/account', { method: 'DELETE', body: { confirmName } });
          startTransition(() => {
            signOut();
            navigate('/', { replace: true });
          });
          toast('Your account is deleted');
        }}
      />
    </SettingsRow>
  );
}
