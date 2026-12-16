import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { num } from '../lib/format';
import { getWorkingBranch, setWorkingBranch } from '../lib/branch';
import { SettingsRow } from './settings';
import { Badge, Button, ConfirmDelete, ErrorNote, Field, Input, Modal, RowMenu, Skeleton, plural, useToast } from './ui';

/**
 * Settings → Branches (owner). One business, several outlets. Points are one balance per member,
 * shared by every branch; each cashier works at one branch; every sale and reward records its branch.
 * A branch with history can be switched off but not deleted.
 */
export default function BranchSettings({ branches, onChanged }) {
  const toast = useToast();
  const [editing, setEditing] = useState(null); // {} = new branch, a branch = edit it
  const [deleting, setDeleting] = useState(null);
  const data = branches.data;
  const list = data?.branches;
  const full = data && data.open >= data.limit;

  const setStatus = async (b, status) => {
    try {
      await api(`/branches/${b._id}`, { method: 'PATCH', body: { status } });
      if (status === 'inactive' && getWorkingBranch() === b._id) setWorkingBranch(null);
      toast(status === 'active' ? `${b.name} is open again` : `${b.name} is switched off. Its history stays in your reports.`);
      onChanged();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return (
    <SettingsRow
      id="branches"
      title="Branches"
      text="Your outlets. A member’s points work at every branch: earn in one, redeem in another. Each cashier works at one branch, and every sale records where it happened."
    >
      {!list ? (
        <div className="space-y-3">{[1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
      ) : (
        <ul className="-mx-3">
          {list.map((b) => {
            const off = b.status !== 'active';
            const items = [
              { label: 'Rename or change address', icon: Pencil, onClick: () => setEditing(b) },
              off
                ? { label: 'Switch on', icon: Power, onClick: () => setStatus(b, 'active') }
                : { label: 'Switch off', icon: Power, onClick: () => setStatus(b, 'inactive') },
            ];
            if (!b.hasHistory && !b.cashiers.length) items.push({ label: 'Delete branch', icon: Trash2, tone: 'danger', onClick: () => setDeleting(b) });
            return (
              <li key={b._id} className="row-hover flex items-center gap-3 rounded-xl px-3 py-3">
                <span className={off ? 'grid size-9 shrink-0 place-items-center rounded-full bg-well text-slate' : 'grid size-9 shrink-0 place-items-center rounded-full bg-forest-50 text-brand'}>
                  <MapPin className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-semibold">{b.name}</span>
                    {off && <Badge tone="gray">Switched off</Badge>}
                  </p>
                  <p className="truncate text-sm text-slate">
                    {b.address ? `${b.address} · ` : ''}
                    {b.cashiers.length ? b.cashiers.join(', ') : 'No cashiers yet'}
                    <span className="max-sm:hidden"> · {plural(b.purchases, 'purchase')}</span>
                  </p>
                </div>
                <RowMenu label={`Actions for ${b.name}`} items={items} />
              </li>
            );
          })}
        </ul>
      )}
      <ErrorNote error={branches.error} onRetry={branches.reload} />

      {data && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate">
            {num(data.open)} of {num(data.limit)} open {data.limit === 1 ? 'branch' : 'branches'} on your plan.
            {full && data.limit < 3 && (
              <>
                {' '}
                <Link to="/dashboard/billing" className="font-semibold text-brand hover:underline">
                  Premium allows 3
                </Link>
                .
              </>
            )}
          </p>
          <Button variant="outline" icon={Plus} onClick={() => setEditing({})} disabled={full}>
            Add a branch
          </Button>
        </div>
      )}

      <BranchForm branch={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChanged(); }} />

      <ConfirmDelete
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={deleting ? `Delete ${deleting.name}?` : ''}
        name={deleting?.name}
        what="branch name"
        confirmLabel="Delete branch"
        consequences={['It has no sales, rewards or cashiers, so nothing else changes.', 'Members who signed up there count under your first branch.']}
        onConfirm={async () => {
          await api(`/branches/${deleting._id}`, { method: 'DELETE' });
          if (getWorkingBranch() === deleting._id) setWorkingBranch(null);
          toast(`${deleting.name} was deleted`);
          setDeleting(null);
          onChanged();
        }}
      />
    </SettingsRow>
  );
}

function BranchForm({ branch, onClose, onSaved }) {
  const toast = useToast();
  const isNew = branch && !branch._id;
  const [form, setForm] = useState({ name: '', address: '' });
  const [shownFor, setShownFor] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // Reset the fields each time the dialog opens for a (different) branch
  if (branch && shownFor !== branch) {
    setShownFor(branch);
    setForm({ name: branch.name || '', address: branch.address || '' });
    setError(null);
  }

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { name: form.name, address: form.address };
      const res = await api(isNew ? '/branches' : `/branches/${branch._id}`, { method: isNew ? 'POST' : 'PATCH', body });
      toast(isNew ? `${res.branch.name} is open. Add a cashier to it in Team.` : `${res.branch.name} saved`);
      onSaved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={Boolean(branch)} onClose={onClose} title={isNew ? 'Add a branch' : `Edit ${branch?.name || 'branch'}`}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Branch name" hint="What your team and reports call it, such as Kandy or Colombo 03.">
          <Input name="branch-name" autoComplete="off" required maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
        </Field>
        <Field label="Address (optional)">
          <Input name="branch-address" autoComplete="off" maxLength={160} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </Field>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" icon={isNew ? Plus : undefined} loading={busy} disabled={!form.name.trim()}>
            {isNew ? 'Add branch' : 'Save branch'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
