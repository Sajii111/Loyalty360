import { useSyncExternalStore } from 'react';

// The branch an OWNER is working at (an owner belongs to every branch, so they pick one at the counter).
// Kept in this browser only. Cashiers never use it: the server always records their own branch.
const KEY = 'l360_branch';
const EVENT = 'l360-branch';

export function getWorkingBranch() {
  try {
    return localStorage.getItem(KEY) || undefined;
  } catch {
    return undefined;
  }
}

export function setWorkingBranch(id) {
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: the server then uses the first open branch */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb) {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}

export const useWorkingBranchId = () => useSyncExternalStore(subscribe, getWorkingBranch, () => undefined);
