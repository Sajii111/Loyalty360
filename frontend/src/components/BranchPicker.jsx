import { useEffect } from 'react';
import { MapPin } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useApi } from '../lib/useApi';
import { setWorkingBranch, useWorkingBranchId } from '../lib/branch';
import { Select, cx } from './ui';

// The owner's open branches, and the one they are working at (kept valid: a closed or deleted branch is dropped)
function useOwnerBranches() {
  const { user } = useAuth();
  const owner = user?.role === 'owner';
  const { data } = useApi(owner ? '/branches' : null);
  const stored = useWorkingBranchId();
  const open = (data?.branches || []).filter((b) => b.status === 'active');
  const current = open.find((b) => b._id === stored) || open[0] || null;
  useEffect(() => {
    if (owner && data && current && stored !== current._id) setWorkingBranch(current._id);
  }, [owner, data, current, stored]);
  return { owner, open, current, loaded: Boolean(data) };
}

/**
 * Where a sale or reward is recorded.
 * Cashier: their own branch, shown, not chosen (the server takes it from their login anyway).
 * Owner with more than one open branch: a picker, remembered in this browser.
 */
export default function BranchPicker({ className }) {
  const { user, branch } = useAuth();
  const { owner, open, current } = useOwnerBranches();
  if (!owner) {
    if (!branch) return null;
    return (
      <span className={cx('inline-flex h-11 items-center gap-1.5 rounded-[10px] bg-well px-3.5 text-sm font-semibold', className)} title="Every sale you record is saved at your branch">
        <MapPin className="size-4 text-brand" aria-hidden="true" />
        {branch.name}
      </span>
    );
  }
  if (open.length < 2 || !current || user.role !== 'owner') return null;
  return (
    <label className={cx('flex items-center gap-2 text-sm', className)}>
      <MapPin className="size-4 shrink-0 text-brand" aria-hidden="true" />
      <span className="shrink-0 text-slate max-sm:sr-only">Recording at</span>
      <span className="block w-44">
        <Select className="h-11 font-semibold" value={current._id} onChange={(e) => setWorkingBranch(e.target.value)} aria-label="Branch you are recording at">
          {open.map((b) => (
            <option key={b._id} value={b._id}>
              {b.name}
            </option>
          ))}
        </Select>
      </span>
    </label>
  );
}
