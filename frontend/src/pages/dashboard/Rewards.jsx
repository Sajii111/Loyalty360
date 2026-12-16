import { useRef, useState } from 'react';
import { BadgePercent, CakeSlice, Coffee, CupSoda, EyeOff, Gift, Pencil, Plus, RotateCcw, ShoppingBag, Ticket, Trash2, UtensilsCrossed } from 'lucide-react';
import { api, newRequestId } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useAuth } from '../../lib/auth';
import { dateTime } from '../../lib/format';
import { Avatar, Button, ConfirmDelete, Empty, ErrorNote, Field, Input, Modal, PageHeader, Points, RowMenu, Section, Skeleton, Table, cx, useToast } from '../../components/ui';
import BranchPicker from '../../components/BranchPicker';
import { getWorkingBranch } from '../../lib/branch';

export default function Rewards() {
  const { user } = useAuth();
  const isOwner = user.role === 'owner';
  const toast = useToast();
  const { data, error, reload } = useApi('/rewards');
  const history = useApi('/redemptions');
  const [editing, setEditing] = useState(null); // {} = new, reward = edit
  const [redeeming, setRedeeming] = useState(null);

  const toggle = async (r) => {
    try {
      await api(`/rewards/${r._id}/status`, { method: 'PATCH', body: { status: r.status === 'active' ? 'inactive' : 'active' } });
      toast(r.status === 'active' ? `${r.name} is now hidden from customers` : `${r.name} is available again`);
      reload();
    } catch (e) { toast(e.message, 'error'); }
  };
  const [deleting, setDeleting] = useState(null);
  const remove = (r) => setDeleting(r);
  const confirmRemove = async () => {
    await api(`/rewards/${deleting._id}`, { method: 'DELETE' });
    toast(`${deleting.name} is deleted`);
    setDeleting(null);
    reload();
  };

  const active = data?.rewards.filter((r) => r.status === 'active') || [];
  const off = data?.rewards.filter((r) => r.status !== 'active') || [];
  const most = Math.max(1, ...(data?.rewards || []).map((r) => r.redeemedCount || 0));
  const card = (r) => (
    <li key={r._id}>
      <RewardCard
        reward={r}
        most={most}
        onRedeem={r.status === 'active' ? () => setRedeeming(r) : null}
        menu={
          isOwner && (
            <RowMenu
              label={`Actions for ${r.name}`}
              items={[
                { label: 'Edit', icon: Pencil, onClick: () => setEditing(r) },
                { label: r.status === 'active' ? 'Switch off for now' : 'Offer it again', icon: r.status === 'active' ? EyeOff : RotateCcw, onClick: () => toggle(r) },
                { label: 'Delete', icon: Trash2, tone: 'danger', onClick: () => remove(r) },
              ]}
            />
          )
        }
      />
    </li>
  );

  return (
    <>
      <PageHeader
        title="Rewards"
        text="What customers can spend their points on. Every reward on offer shows in their wallet, and they can redeem it themselves or at your counter."
        action={isOwner && <Button icon={Plus} onClick={() => setEditing({})}>New reward</Button>}
      />
      <ErrorNote error={error} />

      {!data ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
      ) : !data.rewards.length ? (
        <Empty icon={Gift} title="No rewards yet" text="Create something customers will want, like a free coffee for 100 points." action={isOwner && <Button onClick={() => setEditing({})}>Create a reward</Button>} />
      ) : (
        <>
          <Section title="On offer" text={`${active.length} ${active.length === 1 ? 'reward' : 'rewards'}, cheapest first`}>
            {active.length ? (
              <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{active.map(card)}</ul>
            ) : (
              <p className="text-sm text-slate">Every reward is switched off, so customers have nothing to redeem.</p>
            )}
          </Section>
          {off.length > 0 && (
            <Section className="mt-14" title="Switched off" text="Hidden from customers until you offer them again.">
              <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{off.map(card)}</ul>
            </Section>
          )}
        </>
      )}

      <Section className="mt-16" title="Redemption history" text="Every reward handed over, at the counter or from a customer's phone">
        <Table
          caption="Redemption history"
          rows={history.data?.redemptions}
          empty={<p className="py-6 text-sm text-slate">No rewards redeemed yet.</p>}
          columns={[
            { key: 'c', label: 'Customer', render: (r) => <span className="flex items-center gap-2.5"><Avatar name={r.customerId?.name} className="size-8 text-[11px]" /><span className="font-medium">{r.customerId?.name || 'Deleted customer'}</span></span> },
            { key: 'rewardName', label: 'Reward' },
            { key: 'd', label: 'When', className: 'max-sm:hidden', render: (r) => <span className="text-slate">{dateTime(r.createdAt)}</span> },
            { key: 'p', label: 'Points', align: 'right', render: (r) => <span className="font-semibold text-slate tabular">−{r.pointsUsed.toLocaleString('en-LK')}</span> },
          ]}
        />
      </Section>

      <RewardForm reward={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
      <RedeemModal reward={redeeming} onClose={() => setRedeeming(null)} onDone={() => { setRedeeming(null); history.reload(); }} />
      <ConfirmDelete
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete ${deleting?.name ?? ''}?`}
        name={deleting?.name}
        what="reward name"
        confirmLabel="Delete reward"
        consequences={['Customers stop seeing it in their wallet.', 'Past redemptions keep their record, with the reward name as it was.', 'To hide it for a while instead, switch it off.']}
        onConfirm={confirmRemove}
      />
    </>
  );
}

// A picture for the reward, from words in its name
function iconFor(r) {
  const t = `${r.name} ${r.description || ''}`.toLowerCase();
  if (/coffee|tea|latte|cappuccino|espresso/.test(t)) return Coffee;
  if (/cake|dessert|sweet|ice cream|cookie|brownie|pastry/.test(t)) return CakeSlice;
  if (/juice|smoothie|soda|drink|milkshake/.test(t)) return CupSoda;
  if (/lunch|dinner|meal|buffet|rice|kottu|pizza|burger|food|breakfast/.test(t)) return UtensilsCrossed;
  if (/bag|tote/.test(t)) return ShoppingBag;
  if (/discount|% off|off your|rs\.? ?\d|voucher/.test(t)) return BadgePercent;
  return Gift;
}

// A voucher: what it is on top, a perforated tear line, and the price in points below it
function RewardCard({ reward: r, most, onRedeem, menu }) {
  const on = r.status === 'active';
  const Icon = iconFor(r);
  const share = (r.redeemedCount || 0) / most;
  return (
    <article
      className={cx(
        'group relative flex h-full flex-col overflow-hidden rounded-[22px] transition-[transform,box-shadow] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]',
        on
          ? 'bg-[linear-gradient(160deg,#FFF8E8_0%,#FDEFD2_100%)] shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_10px_30px_-18px_rgba(138,90,7,.45)] hover:-translate-y-0.5 hover:shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_18px_40px_-18px_rgba(138,90,7,.5)] dark:bg-[linear-gradient(160deg,#2A2312_0%,#211B0D_100%)] dark:shadow-none'
          : 'bg-well'
      )}
    >
      {/* the same rings as the member card, faint, in the corner */}
      <svg className="pointer-events-none absolute -right-14 -top-14 size-48 opacity-[.35]" viewBox="0 0 200 200" aria-hidden="true">
        {[90, 70, 50].map((rad, i) => (
          <circle key={rad} cx="100" cy="100" r={rad} fill="none" stroke={on ? '#E3A32D' : 'currentColor'} strokeOpacity={on ? 0.55 : 0.12} strokeWidth={i === 0 ? 2.5 : 1.2} strokeDasharray={i === 1 ? '4 6' : '0'} />
        ))}
      </svg>
      <div className="relative flex-1 p-5 pb-4">
        <div className="flex items-start justify-between gap-3">
          <span className={cx('grid size-11 place-items-center rounded-2xl', on ? 'bg-white/80 text-saffron-600 shadow-[0_1px_2px_rgba(138,90,7,.18)] dark:bg-white/10' : 'bg-surface text-slate')}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <span className="-mr-2 -mt-1">{menu}</span>
        </div>
        <h3 className={cx('mt-4 text-[18px] font-semibold leading-snug tracking-[-0.02em]', !on && 'text-slate')}>{r.name}</h3>
        {r.description && <p className="mt-1 line-clamp-2 text-sm text-ink/65 dark:text-ink/60">{r.description}</p>}
      </div>
      {/* tear line, with two notches cut out in the page colour */}
      <div className="relative mx-5 border-t-2 border-dashed border-ink/[.12]" aria-hidden="true">
        <span className="absolute -left-[31px] -top-[11px] size-5 rounded-full bg-surface" />
        <span className="absolute -right-[31px] -top-[11px] size-5 rounded-full bg-surface" />
      </div>
      <div className="relative flex items-end justify-between gap-3 p-5 pt-4">
        <div className="min-w-0">
          <p className={cx('text-[30px] font-bold leading-none tracking-[-0.04em] tabular', on ? 'text-saffron-600' : 'text-slate')}>
            {r.requiredPoints.toLocaleString('en-LK')}
            <span className="ml-1.5 text-sm font-semibold tracking-normal">points</span>
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <span className="h-1 w-16 overflow-hidden rounded-full bg-ink/[.08]" aria-hidden="true">
              <span className="block h-full origin-left rounded-full bg-saffron-500" style={{ transform: `scaleX(${Math.max(share, r.redeemedCount ? 0.06 : 0)})` }} />
            </span>
            <span className="text-xs text-ink/60 dark:text-ink/55">
              {r.redeemedCount ? `Redeemed ${r.redeemedCount.toLocaleString('en-LK')} ${r.redeemedCount === 1 ? 'time' : 'times'}` : 'Not redeemed yet'}
            </span>
          </div>
        </div>
        {onRedeem ? (
          <Button size="sm" icon={Ticket} onClick={onRedeem} className="shrink-0">
            Redeem
          </Button>
        ) : (
          <span className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-slate">Switched off</span>
        )}
      </div>
    </article>
  );
}

function RewardForm({ reward, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const isEdit = Boolean(reward?._id);
  const values = { name: '', description: '', requiredPoints: '', ...reward, ...form };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { name: values.name, description: values.description, requiredPoints: Number(values.requiredPoints) };
      await api(isEdit ? `/rewards/${reward._id}` : '/rewards', { method: isEdit ? 'PUT' : 'POST', body });
      toast(isEdit ? 'Reward saved' : 'Reward created');
      setForm({});
      onSaved();
    } catch (err) { setError(err); } finally { setBusy(false); }
  };

  return (
    <Modal open={Boolean(reward)} onClose={() => { setForm({}); onClose(); }} title={isEdit ? 'Edit reward' : 'New reward'}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Reward name"><Input required value={values.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Free coffee" /></Field>
        <Field label="Description (optional)"><Input value={values.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Any regular hot coffee" /></Field>
        <Field label="Points needed"><Input required type="number" min="1" value={values.requiredPoints} onChange={(e) => setForm({ ...form, requiredPoints: e.target.value })} /></Field>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{isEdit ? 'Save reward' : 'Create reward'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function RedeemModal({ reward, onClose, onDone }) {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const { data } = useApi(`/customers?search=${encodeURIComponent(search)}`);
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const requestId = useRef(newRequestId());

  const close = () => { setPicked(null); setError(null); setSearch(''); onClose(); };
  const redeem = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api('/redemptions', { method: 'POST', body: { customerId: picked._id, rewardId: reward._id, requestId: requestId.current, branchId: getWorkingBranch() } });
      requestId.current = newRequestId();
      toast(res.duplicate ? 'Already redeemed, no extra points taken' : `${reward.name} redeemed. ${picked.name} has ${res.balance} points left.`);
      close();
      onDone();
    } catch (err) { setError(err); } finally { setBusy(false); }
  };

  const short = picked && picked.availablePoints < reward?.requiredPoints;
  return (
    <Modal open={Boolean(reward)} onClose={close} title={`Redeem ${reward?.name || ''}`}>
      <BranchPicker className="mb-4" />
      <Field label="Customer">
        <Input type="search" name="redeem-customer" autoComplete="off" placeholder="Search name or phone…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </Field>
      <ul className="mt-2 max-h-56 overflow-y-auto overscroll-contain rounded-2xl bg-well p-1.5" data-lenis-prevent>
        {data?.customers.map((c) => (
          <li key={c._id}>
            <button onClick={() => setPicked(c)} aria-pressed={picked?._id === c._id} className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors', picked?._id === c._id ? 'bg-surface shadow-sm ring-1 ring-forest-500/40' : 'hover:bg-surface')}>
              <Avatar name={c.name} className="size-7 text-[10px]" />
              <span className="flex-1 font-medium">{c.name}</span>
              <Points value={c.availablePoints} />
            </button>
          </li>
        ))}
      </ul>
      {picked && (
        <p className={cx('mt-4 rounded-xl px-4 py-3 text-sm', short ? 'bg-rose/5 text-rose' : 'bg-forest-50 text-brand-strong')}>
          {short
            ? `${picked.name} has ${picked.availablePoints} points and needs ${reward.requiredPoints - picked.availablePoints} more.`
            : `${reward.requiredPoints} points will be taken. ${picked.availablePoints - reward.requiredPoints} will remain.`}
        </p>
      )}
      <div className="mt-3"><ErrorNote error={error} /></div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={close}>Cancel</Button>
        {/* Not disabled when short on purpose: the demo shows the server rejecting it */}
        <Button variant="gold" disabled={!picked} loading={busy} onClick={redeem}>Redeem reward</Button>
      </div>
    </Modal>
  );
}
