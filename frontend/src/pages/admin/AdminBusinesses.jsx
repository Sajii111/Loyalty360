import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, Pencil, Search, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { date, num, rupees } from '../../lib/format';
import { Badge, Button, ConfirmDelete, Empty, ErrorNote, Field, Input, Modal, PageHeader, RowMenu, Segmented, Skeleton, Switch, Table, cx, inputClass, useToast } from '../../components/ui';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Switched off' },
  { value: 'premium', label: 'Premium' },
  { value: 'cancelling', label: 'Cancelling' },
];
const isPremium = (b) => b.plan === 'premium' && ['active', 'trialing'].includes(b.subscriptionStatus);

export default function AdminBusinesses() {
  const toast = useToast();
  const { data, error, reload } = useApi('/admin/businesses');
  const [params, setParams] = useSearchParams();
  const filter = FILTERS.some((f) => f.value === params.get('show')) ? params.get('show') : 'all';
  const [q, setQ] = useState(params.get('q') || '');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [switching, setSwitching] = useState(null);

  // Keep the search in the address, so a filtered list can be shared or reloaded
  useEffect(() => {
    const t = setTimeout(() => {
      const next = new URLSearchParams(params);
      if (q.trim()) next.set('q', q.trim());
      else next.delete('q');
      if (next.toString() !== params.toString()) setParams(next, { replace: true });
    }, 250);
    return () => clearTimeout(t);
  }, [q, params, setParams]);

  const all = data?.businesses || [];
  const counts = useMemo(
    () => ({
      all: all.length,
      active: all.filter((b) => b.status === 'active').length,
      inactive: all.filter((b) => b.status === 'inactive').length,
      premium: all.filter(isPremium).length,
      cancelling: all.filter((b) => isPremium(b) && b.cancelAtPeriodEnd).length,
    }),
    [all]
  );
  const term = (params.get('q') || '').toLowerCase();
  const rows = all.filter((b) => {
    if (filter === 'active' && b.status !== 'active') return false;
    if (filter === 'inactive' && b.status !== 'inactive') return false;
    if (filter === 'premium' && !isPremium(b)) return false;
    if (filter === 'cancelling' && !(isPremium(b) && b.cancelAtPeriodEnd)) return false;
    if (term && ![b.name, b.category, b.ownerName, b.ownerEmail].some((v) => String(v || '').toLowerCase().includes(term))) return false;
    return true;
  });

  const setStatus = async (b, on) => {
    setSwitching(b._id);
    try {
      await api(`/admin/businesses/${b._id}/status`, { method: 'PATCH', body: { status: on ? 'active' : 'inactive' } });
      toast(on ? `${b.name} can use Loyalty360 again` : `${b.name} is switched off. Its staff are locked out and customers no longer see its card.`);
      reload();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSwitching(null);
    }
  };

  return (
    <>
      <PageHeader title="Businesses" text={data ? `${num(counts.all)} businesses on Loyalty360, ${num(counts.premium)} on Premium. The switch turns a business off without deleting anything.` : 'Loading…'} />
      <ErrorNote error={error} onRetry={reload} />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Show"
          value={filter}
          onChange={(v) => {
            const next = new URLSearchParams(params);
            if (v === 'all') next.delete('show');
            else next.set('show', v);
            setParams(next, { replace: true });
          }}
          options={FILTERS.map((f) => ({ ...f, count: data ? counts[f.value] : undefined }))}
          className="max-w-full overflow-x-auto"
        />
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate" aria-hidden="true" />
          <input type="search" name="business-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Business, owner or email…" aria-label="Search businesses" autoComplete="off" className={cx(inputClass, 'pl-10')} />
        </div>
      </div>

      <div>
        {!data ? (
          <div className="space-y-3">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : (
          <Table
            caption="Businesses"
            rows={rows}
            empty={
              <Empty
                icon={Building2}
                title={all.length ? 'No business matches' : 'No businesses yet'}
                text={all.length ? 'Clear the search or pick another filter.' : 'Businesses appear here when an owner registers.'}
                action={all.length ? <Button variant="outline" onClick={() => { setQ(''); setParams({}, { replace: true }); }}>Show all businesses</Button> : null}
              />
            }
            columns={[
              {
                key: 'name',
                label: 'Business',
                render: (b) => (
                  <span className="block min-w-[160px]">
                    <span className="block font-semibold">{b.name}</span>
                    <span className="text-xs text-slate">
                      {b.category} · since {date(b.createdAt)}
                    </span>
                  </span>
                ),
              },
              {
                key: 'owner',
                label: 'Owner',
                className: 'max-md:hidden',
                render: (b) =>
                  b.ownerName ? (
                    <span className="block max-w-[220px]">
                      <span className="block truncate">{b.ownerName}</span>
                      <span className="block truncate text-xs text-slate">{b.ownerEmail}</span>
                    </span>
                  ) : (
                    <span className="text-xs text-rose">No owner</span>
                  ),
              },
              {
                key: 'plan',
                label: 'Plan',
                render: (b) =>
                  isPremium(b) ? (
                    <span className="flex flex-col items-start gap-0.5">
                      <Badge tone="gold">Premium</Badge>
                      {b.cancelAtPeriodEnd && b.periodEnd && <span className="text-xs text-slate">Ends {date(b.periodEnd)}</span>}
                    </span>
                  ) : (
                    <Badge tone="gray">Free</Badge>
                  ),
              },
              { key: 'members', label: 'Members', align: 'right', render: (b) => <span className="tabular">{num(b.customerCount)}</span> },
              { key: 'sales', label: 'Sales', align: 'right', className: 'max-lg:hidden', render: (b) => <span className="tabular">{rupees(b.salesCents)}</span> },
              {
                key: 'access',
                label: 'Access',
                render: (b) => <Switch checked={b.status === 'active'} disabled={switching === b._id} onChange={(on) => setStatus(b, on)} label={`${b.name} can use Loyalty360`} />,
              },
              {
                key: 'actions',
                label: <span className="sr-only">Actions</span>,
                align: 'right',
                render: (b) => (
                  <RowMenu
                    label={`Actions for ${b.name}`}
                    items={[
                      { label: 'Rename', icon: Pencil, onClick: () => setEditing(b) },
                      { label: 'Delete business', icon: Trash2, tone: 'danger', onClick: () => setDeleting(b) },
                    ]}
                  />
                ),
              },
            ]}
          />
        )}
      </div>

      <RenameBusiness business={editing} onClose={() => setEditing(null)} onSaved={reload} />
      <ConfirmDelete
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete ${deleting?.name ?? ''}?`}
        name={deleting?.name}
        what="business name"
        confirmLabel="Delete business"
        consequences={
          deleting
            ? [
                `${num(deleting.customerCount)} member ${deleting.customerCount === 1 ? 'card' : 'cards'}, ${num(deleting.purchases)} purchases, its rewards and messages are deleted.`,
                'Its owner and cashier logins are deleted.',
                isPremium(deleting) ? 'Its Premium subscription is revoked in Polar first, so billing stops.' : null,
                'Customers keep their own profiles and cards at other shops.',
              ].filter(Boolean)
            : []
        }
        onConfirm={async (confirmName) => {
          const res = await api(`/admin/businesses/${deleting._id}`, { method: 'DELETE', body: { confirmName } });
          setDeleting(null);
          toast(res.billing && res.billing.startsWith('not revoked') ? `${res.name} is deleted. Billing was ${res.billing}` : `${res.name} and all its data are deleted`, res.billing?.startsWith('not revoked') ? 'error' : 'success');
          reload();
        }}
      />
    </>
  );
}

function RenameBusiness({ business, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', category: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (business) {
      setForm({ name: business.name, category: business.category });
      setError(null);
    }
  }, [business]);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/businesses/${business._id}`, { method: 'PATCH', body: form });
      toast('Business details saved');
      onSaved();
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={Boolean(business)} onClose={onClose} title="Rename business" description="Customers see the new name on their card at once.">
      <form onSubmit={save} className="space-y-4">
        <Field label="Business name">
          <Input name="business-name" autoComplete="off" required maxLength={100} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} data-autofocus />
        </Field>
        <Field label="Category" hint="Shown under the name, like Supermarket or Café.">
          <Input name="category" autoComplete="off" required maxLength={60} value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
        </Field>
        <ErrorNote error={error} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Save name
          </Button>
        </div>
      </form>
    </Modal>
  );
}
