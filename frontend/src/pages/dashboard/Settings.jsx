import { startTransition, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRightLeft, MapPin, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useApi } from '../../lib/useApi';
import { ago, num, previewPoints } from '../../lib/format';
import { PasswordForm, SettingsRow } from '../../components/settings';
import { TIER_METAL } from '../../components/tiers';
import { DEFAULT_TIERS } from '../../lib/tiers';
import { Avatar, Badge, Button, ConfirmDelete, ErrorNote, Field, Input, Modal, PageHeader, PasswordInput, RowMenu, Select, Skeleton, inputClass, cx, useToast } from '../../components/ui';
import BranchSettings from '../../components/BranchSettings';
import BirthdaySettings from '../../components/BirthdaySettings';
import ReferralSettings from '../../components/ReferralSettings';

// Owners: the business, its points rule, the team, their own sign-in, and closing the business.
// Cashiers: only their own sign-in.
export default function Settings() {
  const { user, business } = useAuth();
  const owner = user.role === 'owner';
  // Branches and Team share one list, so adding a branch shows up in the cashier form at once
  const branches = useApi(owner ? '/branches' : null);
  const staff = useApi(owner ? '/business' : null);
  const reloadTeam = () => {
    branches.reload();
    staff.reload();
  };
  return (
    <div className="max-w-[1040px]">
      <PageHeader
        title={owner ? 'Settings' : 'Your account'}
        text={owner ? `How ${business.name} appears to customers, how points and tiers are earned, your branches, who works the counter, and your own sign-in.` : 'Your name, the email you sign in with, and your password.'}
      />
      <div className="divide-y divide-line border-t border-line">
        {owner && <BusinessDetails />}
        {owner && <PointsRule />}
        {owner && <Tiers />}
        {owner && <BirthdaySettings />}
        {owner && <ReferralSettings />}
        {owner && <BranchSettings branches={branches} onChanged={reloadTeam} />}
        {owner && <Team staff={staff} branches={branches} onChanged={reloadTeam} />}
        <YourAccount />
        {owner && <DeleteBusiness />}
      </div>
    </div>
  );
}

function SaveBar({ changed, busy, onUndo, label, disabled }) {
  return (
    <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
      {changed && (
        <Button variant="ghost" onClick={onUndo} disabled={busy}>
          Undo changes
        </Button>
      )}
      <Button type="submit" variant={changed ? 'primary' : 'outline'} loading={busy} disabled={!changed || disabled}>
        {label}
      </Button>
    </div>
  );
}

function BusinessDetails() {
  const { business, refresh } = useAuth();
  const toast = useToast();
  const initial = { name: business.name, category: business.category || '' };
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => setForm({ name: business.name, category: business.category || '' }), [business.name, business.category]);
  const changed = form.name.trim() !== initial.name || form.category.trim() !== initial.category;

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { business: next } = await api('/business', { method: 'PATCH', body: { name: form.name, category: form.category } });
      await refresh();
      toast(next.name === initial.name ? 'Business details saved' : `Renamed to ${next.name}`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsRow id="business" title="Business" text="Customers see this name on their card, in their wallet and in text messages.">
      <form onSubmit={save}>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Field label="Business name">
            <Input name="organization" autoComplete="organization" required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Category" hint="Shown under the name, like “Café rewards”.">
            <Input name="category" autoComplete="off" required maxLength={60} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          </Field>
        </div>
        <div className="mt-4">
          <ErrorNote error={error} />
        </div>
        <SaveBar changed={changed} busy={busy} onUndo={() => setForm(initial)} label="Save business details" disabled={!form.name.trim() || !form.category.trim()} />
      </form>
    </SettingsRow>
  );
}

function PointsRule() {
  const { business, refresh } = useAuth();
  const toast = useToast();
  const initial = { points: String(business.loyaltyRules.points), purchaseAmount: String(business.loyaltyRules.purchaseAmount) };
  const [rules, setRules] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const valid = Number(rules.purchaseAmount) >= 1 && Number(rules.points) >= 1;
  const changed = rules.points !== initial.points || rules.purchaseAmount !== initial.purchaseAmount;
  const earns = valid ? previewPoints(5000, { purchaseAmount: Number(rules.purchaseAmount), points: Number(rules.points) }) : null;

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/business/rules', { method: 'PUT', body: { purchaseAmount: Number(rules.purchaseAmount), points: Number(rules.points) } });
      await refresh();
      toast('Points rule saved. New purchases use it from now on.');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const small = cx(inputClass.replace('w-full ', ''), 'inline-block h-11 w-[4.5rem] px-2 text-center font-semibold tabular');
  return (
    <SettingsRow id="points" title="Points rule" text="How many points a purchase earns. Points already earned do not change.">
      <form onSubmit={save}>
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-3 text-[15px]">
          <span>Customers earn</span>
          <input type="number" min="1" inputMode="numeric" aria-label="Points" className={small} value={rules.points} onChange={(e) => setRules({ ...rules, points: e.target.value })} />
          <span>{Number(rules.points) === 1 ? 'point' : 'points'} for every Rs.</span>
          <input type="number" min="1" inputMode="numeric" aria-label="Rupees" className={cx(small, 'w-24')} value={rules.purchaseAmount} onChange={(e) => setRules({ ...rules, purchaseAmount: e.target.value })} />
          <span>they spend.</span>
        </p>
        <p className="mt-4 text-sm text-slate" aria-live="polite">
          {earns === null ? 'Enter whole numbers of 1 or more.' : <>A Rs. 5,000 bill earns <span className="points">{num(earns)} {earns === 1 ? 'point' : 'points'}</span>.</>}
        </p>
        <div className="mt-4">
          <ErrorNote error={error} />
        </div>
        <SaveBar changed={changed} busy={busy} onUndo={() => setRules(initial)} label="Save points rule" disabled={!valid} />
      </form>
    </SettingsRow>
  );
}

function Tiers() {
  const { business, refresh } = useAuth();
  const toast = useToast();
  const current = { ...DEFAULT_TIERS, ...(business.tiers || {}) };
  const initial = { silver: String(current.silver), gold: String(current.gold), platinum: String(current.platinum) };
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const n = { silver: Number(form.silver), gold: Number(form.gold), platinum: Number(form.platinum) };
  const valid = Object.values(n).every((v) => Number.isInteger(v) && v >= 1) && n.silver < n.gold && n.gold < n.platinum;
  const changed = form.silver !== initial.silver || form.gold !== initial.gold || form.platinum !== initial.platinum;
  const rules = business.loyaltyRules;
  const spend = (pts) => `Rs. ${num(Math.ceil(pts / rules.points) * rules.purchaseAmount)}`;

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/business/tiers', { method: 'PUT', body: n });
      await refresh();
      toast('Tiers saved. Every member moves to the tier their points have earned.');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const tiers = [
    { key: 'bronze', name: 'Bronze', field: null },
    { key: 'silver', name: 'Silver', field: 'silver' },
    { key: 'gold', name: 'Gold', field: 'gold' },
    { key: 'platinum', name: 'Platinum', field: 'platinum' },
  ];
  return (
    <SettingsRow id="tiers" title="Tiers" text="Members climb from Bronze to Platinum on the points they have earned with you over time. Spending points on rewards never moves anyone down.">
      <form onSubmit={save}>
        <ol className="grid gap-3 sm:grid-cols-4">
          {tiers.map((t) => (
            <li key={t.key} className="rounded-2xl bg-well p-4">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <span className="size-3.5 rounded-full ring-1 ring-black/10" style={{ background: TIER_METAL[t.key] }} aria-hidden="true" />
                {t.name}
              </span>
              {t.field ? (
                <label className="mt-3 block">
                  <span className="text-xs text-slate">From</span>
                  <span className="mt-1 flex items-center gap-1.5">
                    <input
                      type="number"
                      min="1"
                      inputMode="numeric"
                      aria-label={`${t.name} starts at this many points`}
                      className={cx(inputClass.replace('w-full ', ''), 'h-10 w-full min-w-0 px-2.5 font-semibold tabular')}
                      value={form[t.field]}
                      onChange={(e) => setForm({ ...form, [t.field]: e.target.value })}
                    />
                    <span className="text-xs text-slate">pts</span>
                  </span>
                </label>
              ) : (
                <p className="mt-3 text-sm text-slate">Every new member starts here.</p>
              )}
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-slate" aria-live="polite">
          {valid ? (
            <>
              At {rules.points} {rules.points === 1 ? 'point' : 'points'} per Rs. {num(rules.purchaseAmount)}: Silver after {spend(n.silver)} of shopping, Gold after {spend(n.gold)}, Platinum after {spend(n.platinum)}.
            </>
          ) : (
            'Each tier needs more points than the one before: Silver, then Gold, then Platinum.'
          )}
        </p>
        <div className="mt-4">
          <ErrorNote error={error} />
        </div>
        <SaveBar changed={changed} busy={busy} onUndo={() => setForm(initial)} label="Save tiers" disabled={!valid} />
      </form>
    </SettingsRow>
  );
}

function Team({ staff, branches, onChanged }) {
  const { user } = useAuth();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [cashier, setCashier] = useState({ name: '', email: '', password: '', branchId: '' });
  const [moving, setMoving] = useState(null);
  const open = (branches.data?.branches || []).filter((b) => b.status === 'active');
  const several = (branches.data?.branches || []).length > 1;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [removing, setRemoving] = useState(null);
  const set = (k) => (e) => setCashier((c) => ({ ...c, [k]: e.target.value }));

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const branchId = cashier.branchId || open[0]?._id;
      await api('/auth/staff', { method: 'POST', body: { ...cashier, branchId } });
      const at = open.find((b) => b._id === branchId);
      toast(`${cashier.name} can now sign in as a cashier${at && open.length > 1 ? ` at ${at.name}` : ''}`);
      setCashier({ name: '', email: '', password: '', branchId: '' });
      setAdding(false);
      onChanged();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const members = staff.data?.staff;
  return (
    <SettingsRow id="team" title="Team" text="Cashiers record purchases and hand over rewards at their branch. They cannot see billing or change settings. You see every branch.">
      {!members ? (
        <div className="space-y-3">
          {[1, 2].map((i) => <Skeleton key={i} className="h-12" />)}
        </div>
      ) : (
        <ul className="-mx-3">
          {members.map((m) => (
            <li key={m._id} className="row-hover flex items-center gap-3 rounded-xl px-3 py-3">
              <Avatar name={m.name} />
              <div className="min-w-0 flex-1">
                <p className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-semibold">{m.name}</span>
                  {String(m._id) === String(user._id) && <span className="shrink-0 text-xs text-slate">You</span>}
                </p>
                <p className="truncate text-sm text-slate">
                  {m.email}
                  <span className="max-sm:hidden"> · {m.lastLoginAt ? `signed in ${ago(m.lastLoginAt)}` : 'has not signed in yet'}</span>
                </p>
                {several && m.role === 'cashier' && m.branchId && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-brand">
                    <MapPin className="size-3" aria-hidden="true" />
                    {m.branchId.name}
                    {m.branchId.status !== 'active' && <span className="text-rose"> (switched off: move them)</span>}
                  </p>
                )}
              </div>
              <Badge tone={m.role === 'owner' ? 'dark' : 'blue'} className="capitalize">
                {m.role}
              </Badge>
              {m.role === 'cashier' ? (
                <RowMenu
                  label={`Actions for ${m.name}`}
                  items={[
                    open.length > 1 || (m.branchId && m.branchId.status !== 'active') ? { label: 'Move to another branch', icon: ArrowRightLeft, onClick: () => setMoving(m) } : null,
                    { label: 'Remove from team', icon: UserMinus, tone: 'danger', onClick: () => setRemoving(m) },
                  ]}
                />
              ) : (
                <span className="size-9 shrink-0 pointer-coarse:size-11" aria-hidden="true" />
              )}
            </li>
          ))}
        </ul>
      )}
      <ErrorNote error={staff.error} onRetry={staff.reload} />

      {adding ? (
        <form onSubmit={add} className="mt-4 space-y-4 rounded-2xl bg-well p-5">
          <p className="text-sm font-semibold">Add a cashier</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name">
              <Input name="cashier-name" autoComplete="off" required maxLength={80} value={cashier.name} onChange={set('name')} autoFocus />
            </Field>
            <Field label="Email" hint="They sign in with this.">
              <Input name="cashier-email" type="email" autoComplete="off" spellCheck={false} required value={cashier.email} onChange={set('email')} />
            </Field>
          </div>
          <div className={cx('grid gap-4', open.length > 1 && 'sm:grid-cols-2')}>
            <Field label="Temporary password" hint="At least 8 characters. They can change it under Your account.">
              <PasswordInput name="cashier-password" autoComplete="new-password" minLength={8} required value={cashier.password} onChange={set('password')} />
            </Field>
            {open.length > 1 && (
              <Field label="Branch" hint="Their sales are recorded here.">
                <Select name="cashier-branch" value={cashier.branchId || open[0]._id} onChange={set('branchId')}>
                  {open.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
          <ErrorNote error={error} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => { setAdding(false); setError(null); }} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" icon={UserPlus} loading={busy}>
              Add cashier
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="outline" icon={UserPlus} className="mt-4" onClick={() => setAdding(true)}>
          Add a cashier
        </Button>
      )}

      <ConfirmDelete
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title={removing ? `Remove ${removing.name}?` : ''}
        name={removing?.name}
        what="cashier's name"
        confirmLabel="Remove cashier"
        consequences={['Their login stops working straight away.', 'Purchases they recorded stay in your history.']}
        onConfirm={async (confirmName) => {
          await api(`/business/staff/${removing._id}`, { method: 'DELETE', body: { confirmName } });
          toast(`${removing.name} was removed from the team`);
          setRemoving(null);
          onChanged();
        }}
      />
      <MoveCashier member={moving} branches={open} onClose={() => setMoving(null)} onMoved={() => { setMoving(null); onChanged(); }} />
    </SettingsRow>
  );
}

function MoveCashier({ member, branches, onClose, onMoved }) {
  const toast = useToast();
  const [branchId, setBranchId] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [shownFor, setShownFor] = useState(null);
  if (member && shownFor !== member) {
    setShownFor(member);
    setBranchId((branches.find((b) => b._id !== member.branchId?._id) || branches[0])?._id || '');
    setError(null);
  }
  const move = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api(`/business/staff/${member._id}/branch`, { method: 'PATCH', body: { branchId } });
      toast(`${member.name} now works at ${res.branch.name}`);
      onMoved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={Boolean(member)} onClose={onClose} title={member ? `Move ${member.name}` : ''} description="Their next sale is recorded at the new branch. Sales they already recorded stay where they happened.">
      <form onSubmit={move} className="space-y-4">
        <Field label="Branch">
          <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            {branches.map((b) => (
              <option key={b._id} value={b._id}>
                {b.name}
                {b._id === member?.branchId?._id ? ' (now)' : ''}
              </option>
            ))}
          </Select>
        </Field>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" icon={ArrowRightLeft} loading={busy} disabled={!branchId || branchId === member?.branchId?._id}>
            Move cashier
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function YourAccount() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const initial = { name: user.name, email: user.email };
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => setForm({ name: user.name, email: user.email }), [user.name, user.email]);
  const changed = form.name.trim() !== initial.name || form.email.trim().toLowerCase() !== initial.email;

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { user: next } = await api('/auth/me', { method: 'PATCH', body: { name: form.name, email: form.email } });
      await refresh();
      toast(next.email !== initial.email ? `You now sign in with ${next.email}` : 'Your details are saved');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsRow id="account" title="Your account" text={user.role === 'owner' ? 'The owner’s name and the email you sign in with. Customers never see this email.' : 'Your name and the email you sign in with.'}>
      <form onSubmit={save}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Your name">
            <Input name="name" autoComplete="name" required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Sign-in email">
            <Input name="email" type="email" autoComplete="email" spellCheck={false} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
        </div>
        <div className="mt-4">
          <ErrorNote error={error} />
        </div>
        <SaveBar changed={changed} busy={busy} onUndo={() => setForm(initial)} label="Save your details" />
      </form>
      <div className="mt-6">
        <PasswordForm />
      </div>
    </SettingsRow>
  );
}

function DeleteBusiness() {
  const { business, entitlement, signOut } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const consequences = [
    `Every reward, purchase, redemption and message of ${business.name} is deleted.`,
    'Your login and your cashiers’ logins stop working.',
    entitlement?.premium ? 'Premium is cancelled at Polar first, so billing stops.' : null,
    'Customers keep their Loyalty360 wallet for other shops, without this card.',
  ].filter(Boolean);

  return (
    <SettingsRow id="delete" title="Delete business" tone="danger" text="Closes the rewards programme for good. This cannot be undone.">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose/25 px-5 py-4">
        <p className="max-w-[46ch] text-sm text-slate">
          Removes <span className="font-semibold text-ink">{business.name}</span>, its members’ balances and its history from Loyalty360.
        </p>
        <Button variant="danger-outline" icon={Trash2} onClick={() => setOpen(true)}>
          Delete business
        </Button>
      </div>
      <ConfirmDelete
        open={open}
        onClose={() => setOpen(false)}
        title={`Delete ${business.name}?`}
        name={business.name}
        what="business name"
        confirmLabel="Delete business"
        consequences={consequences}
        onConfirm={async (confirmName) => {
          const res = await api('/business', { method: 'DELETE', body: { confirmName } });
          // One update, so the sign-in guard never sees "signed out on a dashboard page" first
          startTransition(() => {
            signOut();
            navigate('/', { replace: true });
          });
          toast(res.billing && res.billing.startsWith('not revoked') ? `${res.name} was deleted. Billing: ${res.billing}` : `${res.name} was deleted`);
        }}
      />
    </SettingsRow>
  );
}
