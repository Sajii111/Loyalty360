import { useMemo, useState } from 'react';
import { MessageCircle, RefreshCw, RotateCcw } from 'lucide-react';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { dateTime } from '../../lib/format';
import { Badge, Button, Empty, ErrorNote, PageHeader, Segmented, Skeleton, Table, useToast } from '../../components/ui';

export default function Messages() {
  const toast = useToast();
  const { data, error, reload, loading } = useApi('/notifications');
  const [busyId, setBusyId] = useState(null);
  const [show, setShow] = useState('all');
  const list = data?.notifications;
  const groups = { delivered: ['delivered', 'read'], sent: ['sent', 'queued', 'accepted', 'sending'], failed: ['failed', 'undelivered'], skipped: ['skipped'] };
  const count = (g) => (list || []).filter((n) => groups[g].includes(n.status)).length;
  const rows = useMemo(() => (list || []).filter((n) => show === 'all' || groups[show].includes(n.status)), [list, show]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (n, action) => {
    setBusyId(n._id + action);
    try {
      const res = await api(`/notifications/${n._id}/${action}`, { method: 'POST' });
      toast(`Status: ${res.notification.status}`);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Messages"
        text="WhatsApp updates sent to customers, with the delivery status the provider reports."
        action={<Button variant="outline" icon={RefreshCw} onClick={reload} loading={loading}>Refresh</Button>}
      />
      <ErrorNote error={error} />
      {list?.length > 0 && (
        <div className="mb-6">
          <Segmented
            label="Show messages"
            size="sm"
            value={show}
            onChange={setShow}
            options={[
              { value: 'all', label: 'All', count: list.length },
              { value: 'delivered', label: 'Delivered', count: count('delivered') },
              { value: 'sent', label: 'On the way', count: count('sent') },
              { value: 'failed', label: 'Failed', count: count('failed') },
              { value: 'skipped', label: 'Not sent', count: count('skipped') },
            ]}
          />
        </div>
      )}
      {!data && !error ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : (
        <Table
          caption="WhatsApp messages"
          rows={rows}
          empty={<Empty icon={MessageCircle} title={list?.length ? 'No messages with this status' : 'No messages yet'} text={list?.length ? 'Pick another status above.' : 'Messages are sent when a customer joins, earns points or redeems a reward (Premium plan, with consent).'} />}
          columns={[
            { key: 'c', label: 'Customer', render: (n) => (
              <span className="block min-w-[10rem]">
                <span className="block font-medium">{n.customerId?.name || 'Deleted customer'}</span>
                <span className="text-xs capitalize text-slate">{n.eventType}</span>
              </span>
            ) },
            { key: 'b', label: 'Message', className: 'max-md:hidden', render: (n) => <span className="line-clamp-2 max-w-sm text-slate">{n.body}</span> },
            { key: 's', label: 'Status', render: (n) => (
              <span>
                <Badge status={n.status} />
                {n.error && <span className="mt-1 block max-w-[220px] text-xs text-slate">{n.error}</span>}
              </span>
            ) },
            { key: 'id', label: 'Provider ID', className: 'max-xl:hidden', render: (n) => <span className="text-xs text-slate">{n.providerMessageId ? `${n.providerMessageId.slice(0, 12)}…` : '-'}</span> },
            { key: 'd', label: 'Sent', className: 'max-sm:hidden', render: (n) => <span className="whitespace-nowrap text-slate">{dateTime(n.createdAt)}</span> },
            { key: 'a', label: '', align: 'right', render: (n) => (
              <span className="flex justify-end gap-1">
                {n.status === 'failed' && <Button size="sm" variant="outline" icon={RotateCcw} loading={busyId === n._id + 'retry'} onClick={() => act(n, 'retry')}>Retry</Button>}
                {n.provider === 'twilio' && n.providerMessageId && <Button size="sm" variant="ghost" loading={busyId === n._id + 'refresh'} onClick={() => act(n, 'refresh')}>Check status</Button>}
              </span>
            ) },
          ]}
        />
      )}
    </>
  );
}
