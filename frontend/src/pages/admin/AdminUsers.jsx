import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pencil, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useAuth } from '../../lib/auth';
import { date, num } from '../../lib/format';
import { Avatar, Badge, Button, ConfirmDelete, Empty, ErrorNote, Field, Input, Modal, PageHeader, PasswordInput, RowMenu, Segmented, Select, Skeleton, Table, cx, inputClass, useToast } from '../../components/ui';

const ROLES = [
  { value: '', label: 'All', key: 'all' },
  { value: 'owner', label: 'Owners', key: 'owner' },
  { value: 'cashier', label: 'Cashiers', key: 'cashier' },
  { value: 'customer', label: 'Customers', key: 'customer' },
  { value: 'admin', label: 'Admins', key: 'admin' },
];
const roleTone = { admin: 'dark', owner: 'blue', cashier: 'green', customer: 'gold' };
const LIMIT = 20;

const lastSeen = (d) => {
  if (!d) return 'Never';
  const days = Math.floor((Date.now() - new Date(d)) / 864e5);
  if (days < 1) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  return date(d);
};

export default function AdminUsers() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const role = params.get('role') || '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const search = params.get('q') || '';
  const [q, setQ] = useState(search);
  const { data, error, loading, reload } = useApi(`/admin/users?role=${role}&search=${encodeURIComponent(search)}&page=${page}&limit=${LIMIT}`);
  const [modal, setModal] = useState(null); // { mode: 'add' } or { mode: 'edit', user }
  const [deleting, setDeleting] = useState(null);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === '' || v === null || v === 1) next.delete(k);
      else next.set(k, String(v));
    }
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if (q.trim() !== search) update({ q: q.trim(), page: 1 });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const pages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;

  return (
    <>
      <PageHeader
        title="Users"
        text="Everyone who can sign in: staff, customers and admins."
        action={
          <Button icon={UserPlus} onClick={() => setModal({ mode: 'add' })}>
            Add user
          </Button>
        }
      />
      <ErrorNote error={error} onRetry={reload} />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Role"
          value={role}
          onChange={(v) => update({ role: v, page: 1 })}
          options={ROLES.map((r) => ({ value: r.value, label: r.label, count: data?.counts?.[r.key] }))}
          className="max-w-full overflow-x-auto"
        />
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate" aria-hidden="true" />
          <input type="search" name="user-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or business…" aria-label="Search users" autoComplete="off" className={cx(inputClass, 'pl-10')} />
        </div>
      </div>

      <div>
        {!data ? (
          <div className="space-y-3">{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-11" />)}</div>
        ) : (
          <div className={cx('transition-opacity', loading && 'opacity-60')}>
            <Table
              caption="Users"
              rows={data.users}
              empty={<Empty icon={Users} title="No user matches" text="Try another name, or show every role." action={<Button variant="outline" onClick={() => { setQ(''); setParams({}, { replace: true }); }}>Clear filters</Button>} />}
              columns={[
                {
                  key: 'name',
                  label: 'Name',
                  render: (u) => (
                    <span className="flex min-w-[200px] items-center gap-3">
                      <Avatar name={u.name} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">
                          {u.name}
                          {String(u._id) === String(me._id) && <span className="ml-1.5 text-xs font-normal text-slate">(you)</span>}
                        </span>
                        <span className="block max-w-[240px] truncate text-xs text-slate">{u.email}</span>
                      </span>
                    </span>
                  ),
                },
                { key: 'role', label: 'Role', render: (u) => <Badge tone={roleTone[u.role]} className="capitalize">{u.role}</Badge> },
                {
                  key: 'business',
                  label: 'Business',
                  className: 'max-md:hidden',
                  render: (u) =>
                    u.business ? (
                      <span className="inline-flex items-center gap-2">
                        <span className="max-w-[180px] truncate">{u.business.name}</span>
                        {u.business.status === 'inactive' && <Badge status="inactive">off</Badge>}
                      </span>
                    ) : (
                      <span className="text-slate">{u.role === 'customer' ? 'Member of shops' : 'Platform'}</span>
                    ),
                },
                { key: 'seen', label: 'Last sign-in', className: 'max-lg:hidden', render: (u) => <span className="text-slate">{lastSeen(u.lastLoginAt)}</span> },
                {
                  key: 'actions',
                  label: <span className="sr-only">Actions</span>,
                  align: 'right',
                  render: (u) => (
                    <RowMenu
                      label={`Actions for ${u.name}`}
                      items={[
                        { label: 'Edit', icon: Pencil, onClick: () => setModal({ mode: 'edit', user: u }) },
                        String(u._id) === String(me._id) ? null : { label: 'Delete user', icon: Trash2, tone: 'danger', onClick: () => setDeleting(u) },
                      ]}
                    />
                  ),
                },
              ]}
            />
          </div>
        )}
        {data && data.total > LIMIT && (
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-line pt-4 text-sm">
            <span className="text-slate tabular">
              {num((page - 1) * LIMIT + 1)}–{num(Math.min(page * LIMIT, data.total))} of {num(data.total)}
            </span>
            <span className="flex gap-1">
              <Button variant="outline" size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => update({ page: page - 1 })} aria-label="Previous page" />
              <Button variant="outline" size="sm" icon={ChevronRight} disabled={page >= pages} onClick={() => update({ page: page + 1 })} aria-label="Next page" />
            </span>
          </div>
        )}
      </div>

      <UserForm modal={modal} onClose={() => setModal(null)} onSaved={reload} />
      <ConfirmDelete
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete ${deleting?.name ?? ''}?`}
        name={deleting?.name}
        what="name"
        confirmLabel={deleting?.role === 'customer' ? 'Delete customer' : 'Delete user'}
        consequences={
          !deleting
            ? []
            : deleting.role === 'customer'
              ? [
                  'Their login, points and cards at every shop are deleted.',
                  'Shops keep their sales, shown as "Deleted customer", without a name, phone or email.',
                ]
              : deleting.role === 'admin'
                ? ['They can no longer sign in to the admin console.']
                : [`They can no longer sign in to ${deleting.business?.name || 'their business'}.`, 'Purchases they recorded stay in the shop\'s history.']
        }
        onConfirm={async (confirmName) => {
          const res = await api(`/admin/users/${deleting._id}`, { method: 'DELETE', body: { confirmName } });
          toast(res.anonymised ? `${deleting.name} is deleted. Their purchases now show as Deleted customer.` : `${deleting.name} is deleted`);
          setDeleting(null);
          reload();
        }}
      />
    </>
  );
}

function UserForm({ modal, onClose, onSaved }) {
  const toast = useToast();
  const editing = modal?.mode === 'edit' ? modal.user : null;
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [businesses, setBusinesses] = useState(null);

  useEffect(() => {
    if (!modal) return;
    setError(null);
    setForm(editing ? { name: editing.name, email: editing.email, password: '' } : { role: 'cashier', name: '', email: '', password: '', businessId: '' });
    if (!editing && !businesses) {
      api('/admin/businesses')
        .then((d) => setBusinesses(d.businesses))
        .catch(() => setBusinesses([]));
    }
  }, [modal, editing, businesses]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const needsBusiness = !editing && ['owner', 'cashier'].includes(form.role);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (editing) {
        const body = { name: form.name, email: form.email };
        if (form.password) body.password = form.password;
        await api(`/admin/users/${editing._id}`, { method: 'PATCH', body });
        toast(`${form.name}'s details are saved`);
      } else {
        await api('/admin/users', { method: 'POST', body: { ...form, businessId: needsBusiness ? form.businessId : undefined } });
        toast(`${form.name} can now sign in as ${form.role === 'admin' ? 'an admin' : `a ${form.role}`}`);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(modal)}
      onClose={onClose}
      title={editing ? `Edit ${editing.name}` : 'Add a user'}
      description={editing ? `${editing.role[0].toUpperCase()}${editing.role.slice(1)}${editing.business ? ` at ${editing.business.name}` : ''}` : 'Staff for a business, or another platform admin. Customers join through a shop.'}
    >
      <form onSubmit={save} className="space-y-4">
        {!editing && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Role">
              <Select name="role" value={form.role || 'cashier'} onChange={set('role')}>
                <option value="cashier">Cashier</option>
                <option value="owner">Owner</option>
                <option value="admin">Platform admin</option>
              </Select>
            </Field>
            {needsBusiness && (
              <Field label="Business">
                <Select name="business" required value={form.businessId || ''} onChange={set('businessId')}>
                  <option value="" disabled>
                    {businesses ? 'Choose…' : 'Loading…'}
                  </option>
                  {(businesses || []).map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
        )}
        <Field label="Full name">
          <Input name="name" autoComplete="off" required maxLength={80} value={form.name || ''} onChange={set('name')} data-autofocus />
        </Field>
        <Field label="Email" hint="They sign in with this email.">
          <Input name="email" type="email" autoComplete="off" spellCheck={false} required value={form.email || ''} onChange={set('email')} />
        </Field>
        <Field label={editing ? 'New password' : 'Password'} hint={editing ? 'Leave empty to keep their password. 8 to 128 characters.' : '8 to 128 characters. Share it with them privately.'}>
          <PasswordInput name="new-password" autoComplete="new-password" minLength={8} maxLength={128} required={!editing} value={form.password || ''} onChange={set('password')} />
        </Field>
        <ErrorNote error={error} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {editing ? 'Save changes' : 'Add user'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
