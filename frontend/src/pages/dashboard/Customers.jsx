import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Drawer } from '@base-ui/react/drawer';
import { Cake, Lock, MapPin, Pencil, Search, Trash2, UserMinus, UserPlus, Users, UsersRound, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useAuth } from '../../lib/auth';
import { date, dateTime, rupees, num } from '../../lib/format';
import LoyaltyCard from '../../components/LoyaltyCard';
import { Avatar, Badge, Button, ConfirmDelete, Empty, ErrorNote, Field, Input, Modal, PageHeader, Points, RowMenu, Segmented, Skeleton, Table, cx, inputClass, useToast, Switch } from '../../components/ui';
import { TierBadge, TierProgress } from '../../components/tiers';
import { TIER_KEYS, TIER_NAMES } from '../../lib/tiers';
import BirthdayInput from '../../components/BirthdayInput';
import BranchPicker from '../../components/BranchPicker';
import { birthdayBody, birthdayComplete, birthdayForm, formatBirthday } from '../../lib/birthday';
import { getWorkingBranch } from '../../lib/branch';

export default function Customers() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const { user } = useAuth();
  const owner = user.role === 'owner';
  const toast = useToast();
  const { data, loading, error, reload } = useApi(`/customers?search=${encodeURIComponent(search)}`);
  const openId = params.get('open');
  const all = data?.customers;
  const rows = useMemo(() => (all || []).filter((c) => filter === 'all' || c.tier?.key === filter), [all, filter]);
  const on = (all || []).filter((c) => c.consent?.whatsapp).length;
  const inTier = (k) => (all || []).filter((c) => c.tier?.key === k).length;

  return (
    <>
      <PageHeader
        title="Customers"
        text="Everyone who is a member of your rewards programme. Open a member to see their card and history."
        action={<Button icon={UserPlus} onClick={() => setParams({ new: '1' })}>Add customer</Button>}
      />
      <ErrorNote error={error} />

      {/* The programme at a glance: one quiet line, not four boxes */}
      {all?.length > 0 && !search && (
        <dl className="mb-10 flex flex-wrap gap-x-10 gap-y-4 border-y border-line py-5" aria-label="Members at a glance">
          {[
            { label: 'members', value: num(all.length) },
            { label: 'get WhatsApp updates', value: num(on) },
            { label: 'unspent points', value: num(all.reduce((a, c) => a + (c.availablePoints || 0), 0)), gold: true },
            { label: 'joined in the last 30 days', value: num(all.filter((c) => Date.now() - new Date(c.joinedAt) < 30 * 864e5).length) },
          ].map((f) => (
            <div key={f.label} className="flex items-baseline gap-2">
              <dd className={cx('order-first text-[22px] font-semibold leading-none tabular', f.gold && 'text-saffron-600')}>{f.value}</dd>
              <dt className="text-sm text-slate">{f.label}</dt>
            </div>
          ))}
        </dl>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <label className="relative block w-full max-w-sm">
          <span className="sr-only">Search customers</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate" aria-hidden="true" />
          <input type="search" name="customer-search" autoComplete="off" className={cx(inputClass, 'pl-10')} placeholder="Search name, phone or email…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <Segmented
          label="Tier"
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[{ value: 'all', label: 'Everyone', count: all?.length }, ...TIER_KEYS.map((k) => ({ value: k, label: TIER_NAMES[k], count: all ? inTier(k) : undefined }))]}
        />
      </div>

      {loading && !data ? (
        <div className="space-y-3">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : (
        <Table
          caption="Customers"
          rows={rows}
          onRowClick={(c) => setParams({ open: c._id })}
          empty={<Empty icon={Users} title={search || filter !== 'all' ? 'No customers match' : 'No customers yet'} text={search ? 'Try a different search.' : filter !== 'all' ? `Nobody is ${TIER_NAMES[filter]} yet.` : 'Add your first member to start giving points.'} />}
          columns={[
            { key: 'name', label: 'Customer', render: (c) => (
              <span className="flex min-w-0 items-center gap-3">
                <Avatar name={c.name} />
                <span className="min-w-0">
                  <button type="button" onClick={(e) => { e.stopPropagation(); setParams({ open: c._id }); }} className="block max-w-[11rem] truncate rounded text-left font-semibold hover:underline sm:max-w-[34ch]">
                    {c.name}
                  </button>
                  <span className="block max-w-[11rem] truncate text-xs text-slate sm:max-w-[38ch]">{c.email || 'No email'}</span>
                </span>
              </span>
            ) },
            { key: 'phone', label: 'Phone', className: 'max-md:hidden', render: (c) => <span className="tabular text-slate">{c.phone}</span> },
            { key: 'tier', label: 'Tier', className: 'max-sm:hidden', render: (c) => <TierBadge tier={c.tier} size="sm" /> },
            { key: 'consent', label: 'WhatsApp', className: 'max-md:hidden', render: (c) => (c.consent?.whatsapp ? <Badge tone="green">Opted in</Badge> : <Badge tone="gray">Off</Badge>) },
            { key: 'joined', label: 'Joined', className: 'max-xl:hidden', render: (c) => <span className="text-slate">{date(c.joinedAt)}</span> },
            { key: 'points', label: 'Balance', align: 'right', render: (c) => <Points value={c.availablePoints} /> },
            {
              key: 'actions',
              label: <span className="sr-only">Actions</span>,
              className: 'w-12',
              render: (c) => (
                <span onClick={(e) => e.stopPropagation()} className="flex justify-end">
                  <RowMenu
                    label={`Actions for ${c.name}`}
                    items={[
                      { label: 'Open card and history', icon: Users, onClick: () => setParams({ open: c._id }) },
                      { label: c.email ? 'Edit details' : 'Edit details or add email', icon: Pencil, onClick: () => setEditing(c._id) },
                      owner ? { label: 'Remove from programme', icon: UserMinus, tone: 'danger', onClick: () => setRemoving(c) } : null,
                    ]}
                  />
                </span>
              ),
            },
          ]}
        />
      )}

      <AddCustomer open={params.get('new') === '1'} onClose={() => setParams({})} onAdded={(c) => { reload(); setParams({ open: c._id }); }} />
      <CustomerDrawer id={openId} onClose={() => { setParams({}); reload(); }} onEdit={setEditing} onRemove={owner ? setRemoving : null} />
      <EditCustomer id={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
      <ConfirmDelete
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title={removing ? `Remove ${removing.name} from your programme?` : ''}
        name={removing?.name}
        what="customer's name"
        confirmLabel="Remove customer"
        consequences={[
          `Their ${removing?.availablePoints?.toLocaleString('en-LK') ?? 0} unspent points at your shop are cancelled.`,
          'Their purchases and rewards stay in your history and totals.',
          'If they shop with you again, add them as a new member.',
        ]}
        onConfirm={async (confirmName) => {
          const res = await api(`/customers/${removing._id}`, { method: 'DELETE', body: { confirmName } });
          toast(`${res.name} was removed from your programme`);
          setRemoving(null);
          if (openId === removing._id) setParams({});
          reload();
        }}
      />
    </>
  );
}

// Edit a member's details in a window over the list. Adding a missing email is the usual reason:
// with an email the customer can open their wallet. Members with a wallet change their own details.
function EditCustomer({ id, onClose, onSaved }) {
  const toast = useToast();
  const { data, error: loadError } = useApi(id ? `/customers/${id}` : null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const loaded = data && data.customer._id === id ? data : null;
  if (loaded && (!form || form._id !== id)) setForm({ _id: id, name: loaded.customer.name, phone: loaded.customer.phone, email: loaded.customer.email || '', birthday: birthdayForm(loaded.customer.birthday) });
  const access = loaded?.access;
  const locked = access?.managedByCustomer;
  const emailOnly = !locked && access?.sharedWithOtherShops;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const close = () => {
    setForm(null);
    setError(null);
    onClose();
  };
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api(`/customers/${id}`, { method: 'PATCH', body: { name: form.name, phone: form.phone, email: form.email, birthday: birthdayBody(form.birthday) } });
      toast(!loaded.customer.email && res.customer.email ? `${res.customer.name} can now open their wallet with ${res.customer.email}` : `${res.customer.name}'s details are saved`);
      setForm(null);
      onSaved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={Boolean(id)} onClose={close} title={loaded ? `Edit ${loaded.customer.name}` : 'Edit customer'}>
      <ErrorNote error={loadError} />
      {!form || !loaded ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-11" />)}</div>
      ) : locked ? (
        <div className="space-y-4">
          <div className="flex gap-3 rounded-2xl bg-well p-4 text-sm">
            <Lock className="mt-0.5 size-4 shrink-0 text-slate" aria-hidden="true" />
            <p>
              <span className="font-semibold">{loaded.customer.name} has a Loyalty360 wallet</span>, so they change their name, phone and email themselves, from the account page of their wallet.
            </p>
          </div>
          <dl className="divide-y divide-line/70 border-y border-line text-sm">
            {[['Phone', loaded.customer.phone], ['Email', loaded.customer.email || '—'], ['Birthday', formatBirthday(loaded.customer.birthday) || '—']].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-slate">{k}</dt><dd className="font-medium tabular">{v}</dd></div>
            ))}
          </dl>
          <div className="flex justify-end"><Button variant="outline" onClick={close}>Close</Button></div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {emailOnly && (
            <p className="rounded-2xl bg-well p-4 text-sm text-slate">
              {loaded.customer.name} is also a member at another shop, so only a missing email or birthday can be added here.
            </p>
          )}
          <Field label="Full name">
            <Input name="customer-name" autoComplete="off" required maxLength={80} value={form.name} onChange={set('name')} disabled={emailOnly} />
          </Field>
          <Field label="Mobile number" hint="International format, for example +94771234567">
            <Input name="customer-phone" autoComplete="off" required inputMode="tel" value={form.phone} onChange={set('phone')} disabled={emailOnly} />
          </Field>
          <Field label="Email" hint={loaded.customer.email ? 'They sign in to their wallet with this email.' : 'Add it and they can open their wallet: they sign up as a customer with this email.'}>
            <Input name="customer-email" type="email" autoComplete="off" spellCheck={false} value={form.email} onChange={set('email')} disabled={emailOnly && Boolean(loaded.customer.email)} placeholder="name@example.com" data-autofocus={!loaded.customer.email || undefined} />
          </Field>
          {!(emailOnly && loaded.customer.birthday?.month) && (
            <BirthdayInput value={form.birthday} onChange={(birthday) => setForm((f) => ({ ...f, birthday }))} label="Birthday (optional)" hint="Day and month only. Used for birthday points." />
          )}
          <ErrorNote error={error} />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" loading={busy} disabled={!birthdayComplete(form.birthday)}>Save details</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function AddCustomer({ open, onClose, onAdded }) {
  const toast = useToast();
  const { business, entitlement } = useAuth();
  const referrals = Boolean(business?.referralProgramme?.enabled && entitlement?.limits?.referrals);
  const blank = () => ({ phone: '+94', consentWhatsapp: true, birthday: birthdayForm(null), referralCode: '' });
  const [form, setForm] = useState(blank);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // The branch they join at: the cashier's own (server side), or the branch the owner is working at
      const res = await api('/customers', {
        method: 'POST',
        body: { ...form, birthday: birthdayBody(form.birthday), branchId: getWorkingBranch(), referralCode: referrals && form.referralCode.trim() ? form.referralCode : undefined },
      });
      toast(
        res.referral
          ? `${res.customer.name} joined with ${res.referral.referrerName}’s code${res.referral.welcomePoints ? ` and got ${res.referral.welcomePoints} welcome points` : ''}`
          : `${res.customer.name} joined your rewards programme`
      );
      setForm(blank());
      onAdded(res.customer);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Add customer">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name"><Input required value={form.name || ''} onChange={set('name')} /></Field>
        <Field label="Mobile number" hint="International format, for example +94771234567">
          <Input required value={form.phone} onChange={set('phone')} inputMode="tel" />
        </Field>
        <Field label="Email (optional)" hint="Needed if they want to sign in to the customer portal.">
          <Input type="email" value={form.email || ''} onChange={set('email')} />
        </Field>
        <BirthdayInput value={form.birthday} onChange={(birthday) => setForm((f) => ({ ...f, birthday }))} label="Birthday (optional)" hint="Day and month only. Shops with birthday points give a gift on the day." />
        {referrals && <ReferralCodeField value={form.referralCode} onChange={(referralCode) => setForm((f) => ({ ...f, referralCode }))} />}
        <label className="flex items-start gap-3 rounded-xl bg-canvas p-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-forest-700" checked={form.consentWhatsapp} onChange={set('consentWhatsapp')} />
          <span>Customer agreed to receive points updates on WhatsApp. They can opt out any time.</span>
        </label>
        <BranchPicker />
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!birthdayComplete(form.birthday)}>Add customer</Button>
        </div>
      </form>
    </Modal>
  );
}

// Optional referral code at sign-up. Once 6 characters are typed, the shop checks whose code it is.
function ReferralCodeField({ value, onChange }) {
  const raw = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const complete = raw.length === 6;
  const { data, error } = useApi(complete ? `/customers/referral/${raw}` : null);
  const format = (v) => {
    const s = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    return s.length > 3 ? `${s.slice(0, 3)}-${s.slice(3)}` : s;
  };
  return (
    <Field
      label="Referral code (optional)"
      hint={
        !complete ? (
          'If a member invited them, type the code from that member’s wallet.'
        ) : error ? (
          <span className="text-rose">{error.message}</span>
        ) : data ? (
          <span className="text-leaf">
            {data.referrer.firstName}’s code. They get {data.friendPoints} welcome points now; {data.referrer.firstName} gets {data.referrerPoints} after their first purchase.
          </span>
        ) : (
          'Checking the code…'
        )
      }
    >
      <Input name="referral-code" className="code uppercase tracking-[0.12em]" autoComplete="off" spellCheck={false} placeholder="K7Q-2MX" value={value} onChange={(e) => onChange(format(e.target.value))} />
    </Field>
  );
}

function CustomerDrawer({ id, onClose, onEdit, onRemove }) {
  // Keep the last member while the drawer slides out
  const [shown, setShown] = useState(id);
  if (id && id !== shown) setShown(id);
  return (
    <Drawer.Root open={Boolean(id)} onOpenChange={(open) => !open && onClose()} swipeDirection="right">
      <Drawer.Portal>
        <Drawer.Backdrop className="drawer-backdrop fixed inset-0 z-40 bg-forest-950/35 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Drawer.Viewport className="fixed inset-0 z-50 flex justify-end">
          <Drawer.Popup className="drawer-panel flex h-full w-full max-w-[520px] flex-col bg-surface shadow-2xl outline-none [transform:translateX(var(--drawer-swipe-movement-x,0px))] data-[swiping]:duration-0 data-[ending-style]:[transform:translateX(100%)] data-[starting-style]:[transform:translateX(100%)]">
            {shown && <MemberDetails key={shown} id={shown} onClose={onClose} onEdit={onEdit} onRemove={onRemove} />}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function MemberDetails({ id, onClose, onEdit, onRemove }) {
  const { business } = useAuth();
  const toast = useToast();
  const { data, error, reload } = useApi(`/customers/${id}`);
  const [tab, setTab] = useState('purchases');
  // Purchases and bonus points (birthdays) together, newest first
  const history = useMemo(
    () => (data ? [...data.transactions, ...(data.bonuses || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)) : []),
    [data]
  );

  const toggleConsent = async () => {
    const next = !data.account.consent.whatsapp;
    await api(`/customers/${id}/consent`, { method: 'PATCH', body: { whatsapp: next } });
    toast(next ? 'WhatsApp updates turned on' : 'Customer opted out of WhatsApp');
    reload();
  };

  return (
    <>
      <header className="flex items-center justify-between gap-3 border-b border-line px-6 py-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <Drawer.Title className="min-w-0 truncate text-lg font-semibold">{data ? data.customer.name : 'Member details'}</Drawer.Title>
        <div className="flex shrink-0 items-center gap-1">
          {data && (
            <Button size="sm" variant="outline" icon={Pencil} onClick={() => onEdit(id)}>
              {data.customer.email || data.access?.managedByCustomer ? 'Edit' : 'Add email'}
            </Button>
          )}
          {data && onRemove && (
            <button
              onClick={() => onRemove({ _id: id, name: data.customer.name, availablePoints: data.account.availablePoints })}
              className="grid size-10 place-items-center rounded-[10px] text-slate transition-colors hover:bg-rose/10 hover:text-rose"
              aria-label={`Remove ${data.customer.name} from your programme`}
              title="Remove from programme"
            >
              <Trash2 className="size-[18px]" />
            </button>
          )}
          <button onClick={onClose} className="grid size-10 place-items-center rounded-[10px] text-slate transition-colors hover:bg-well hover:text-ink" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
      </header>
      <div className="flex-1 overflow-y-auto overscroll-contain p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]" data-lenis-prevent>
        <ErrorNote error={error} />
        {!data ? (
          <Skeleton className="aspect-[1.586] w-full rounded-[22px]" />
        ) : (
          <>
            <LoyaltyCard businessName={business.name} category={business.category} memberName={data.customer.name} points={data.account.availablePoints} memberSince={date(data.account.createdAt)} tier={data.tier?.key} />
            <div className="mt-5 flex items-center gap-4">
              <TierBadge tier={data.tier} />
              <TierProgress tier={data.tier} className="min-w-0 flex-1" />
            </div>
            <dl className="mt-6 grid grid-cols-3 border-y border-line text-center">
              <div className="py-4"><dt className="text-xs text-slate">Earned</dt><dd className="mt-1 text-lg font-semibold tabular">{num(data.account.totalEarned)}</dd></div>
              <div className="border-x border-line py-4"><dt className="text-xs text-slate">Redeemed</dt><dd className="mt-1 text-lg font-semibold tabular">{num(data.account.totalRedeemed)}</dd></div>
              <div className="py-4"><dt className="text-xs text-slate">Visits</dt><dd className="mt-1 text-lg font-semibold tabular">{num(data.visits ?? data.transactions.length)}</dd></div>
            </dl>

            <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl bg-well px-4 py-3.5 text-sm">
              <span className="min-w-0">
                <span className="block font-semibold">WhatsApp updates</span>
                <span className="block truncate text-slate tabular">{data.customer.phone}{data.customer.email ? ` · ${data.customer.email}` : ''}</span>
                <span className="mt-0.5 flex items-center gap-1 text-xs text-slate">
                  <Cake className="size-3.5" aria-hidden="true" />
                  {formatBirthday(data.customer.birthday) ? `Birthday ${formatBirthday(data.customer.birthday)}` : 'No birthday added'}
                </span>
                {data.referral && (
                  <span className="mt-0.5 flex items-start gap-1 text-xs text-slate">
                    <UsersRound className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Referral code <span className="code font-semibold text-ink">{data.referral.code}</span>
                      {data.referral.friends.joined > 0 && ` · invited ${data.referral.friends.joined} (${data.referral.friends.paid} bought)`}
                      {data.referral.invitedBy && ` · joined with ${data.referral.invitedBy.name}’s code, ${data.referral.invitedBy.paidAt ? 'reward paid' : `${data.referral.invitedBy.reward} points waiting for a first purchase`}`}
                    </span>
                  </span>
                )}
              </span>
              <Switch checked={data.account.consent.whatsapp} onChange={toggleConsent} label={`WhatsApp updates for ${data.customer.name}`} />
            </div>

            <div className="mt-7 flex gap-1 border-b border-line" role="tablist" aria-label="History">
              {['purchases', 'redemptions', 'messages'].map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cx('-mb-px border-b-2 px-3 py-2.5 text-sm font-semibold capitalize transition-colors', tab === t ? 'border-brand text-ink' : 'border-transparent text-slate hover:text-ink')}>
                  {t}
                </button>
              ))}
            </div>
            <ul className="divide-y divide-line/70">
              {tab === 'purchases' && history.map((t) => t.kind ? (
                <li key={t._id} className="flex justify-between py-3 text-sm">
                  <span>
                    <span className="flex items-center gap-1.5 font-medium">
                      {t.kind === 'birthday' ? <Cake className="size-3.5 text-saffron-600" aria-hidden="true" /> : <UsersRound className="size-3.5 text-brand" aria-hidden="true" />}
                      {t.kind === 'birthday' ? 'Birthday points' : t.kind === 'referral' ? `Referral: ${t.relatedCustomerId?.name || 'a friend'} made a first purchase` : `Welcome points from ${t.relatedCustomerId?.name || 'a member'}’s code`}
                    </span>
                    <span className="text-xs text-slate">{dateTime(t.createdAt)}</span>
                  </span>
                  <span className="points">+{num(t.points)}</span>
                </li>
              ) : (
                <li key={t._id} className="flex justify-between py-3 text-sm">
                  <span>
                    <span className="block font-medium tabular">{rupees(t.purchaseAmountCents)}</span>
                    <span className="text-xs text-slate">{dateTime(t.createdAt)}{t.branchId?.name ? <> · <MapPin className="inline size-3 align-[-1px]" aria-hidden="true" /> {t.branchId.name}</> : null}</span>
                  </span>
                  <span className="points">+{num(t.pointsEarned)}</span>
                </li>
              ))}
              {tab === 'redemptions' && data.redemptions.map((r) => (
                <li key={r._id} className="flex justify-between py-3 text-sm">
                  <span><span className="block font-medium">{r.rewardName}</span><span className="text-xs text-slate">{dateTime(r.createdAt)}{r.branchId?.name ? ` · ${r.branchId.name}` : ''}</span></span>
                  <span className="font-semibold text-slate tabular">−{num(r.pointsUsed)}</span>
                </li>
              ))}
              {tab === 'messages' && data.notifications.map((n) => (
                <li key={n._id} className="py-3 text-sm">
                  <span className="flex items-center justify-between gap-3"><span className="font-medium capitalize">{n.eventType}</span><Badge status={n.status} /></span>
                  <span className="mt-1 block text-slate">{n.body}</span>
                </li>
              ))}
            </ul>
            {((tab === 'purchases' && !history.length) || (tab === 'redemptions' && !data.redemptions.length) || (tab === 'messages' && !data.notifications.length)) && (
              <p className="py-8 text-center text-sm text-slate">Nothing here yet.</p>
            )}
          </>
        )}
      </div>
    </>
  );
}
