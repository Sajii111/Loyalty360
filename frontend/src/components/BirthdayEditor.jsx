import { useState } from 'react';
import { api } from '../lib/api';
import { birthdayBody, birthdayComplete, birthdayForm, formatBirthday } from '../lib/birthday';
import BirthdayInput from './BirthdayInput';
import { Button, ErrorNote, useToast } from './ui';

// A customer adds or changes their own birthday (day and month). Used in the wallet and on the account page.
export default function BirthdayEditor({ initial, onSaved, onCancel }) {
  const toast = useToast();
  const [form, setForm] = useState(() => birthdayForm(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const before = birthdayForm(initial);
  const changed = form.day !== before.day || form.month !== before.month;

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api('/portal/birthday', { method: 'PATCH', body: birthdayBody(form) || { day: null, month: null } });
      toast(res.birthday ? `Birthday saved: ${formatBirthday(res.birthday)}` : 'Birthday removed');
      onSaved?.(res.birthday);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <BirthdayInput value={form} onChange={setForm} label="Your birthday" hint="Day and month only. We never ask for the year." />
      <ErrorNote error={error} />
      <div className="flex flex-wrap justify-end gap-2">
        {initial?.month && (
          <Button variant="ghost" className="mr-auto" onClick={() => setForm({ day: '', month: '' })} disabled={busy}>
            Remove birthday
          </Button>
        )}
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={busy} disabled={!changed || !birthdayComplete(form)}>
          Save birthday
        </Button>
      </div>
    </form>
  );
}
