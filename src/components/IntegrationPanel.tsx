import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, Check, Clipboard, ExternalLink, Link2, LoaderCircle, RefreshCw, ShieldCheck, Unlink } from 'lucide-react';
import { invokeIntegration, type IntegrationPermissions } from '../lib/integration';
import ConnectedHousingHub from './ConnectedHousingHub';

type IntegrationRequest = {
  id: string;
  direction: 'incoming' | 'outgoing';
  request_type: string;
  amount: number;
  currency: string;
  note: string | null;
  status: string;
  created_at: string;
};

type StatusPayload = {
  link: any | null;
  requests: IntegrationRequest[];
  audit: Array<{ id: string; action: string; created_at: string }>;
};

const defaultPermissions: IntegrationPermissions = { share_summary: true, allow_requests: true, share_hub: true, allow_hub_actions: true };
const fmtMoney = (value: unknown, currency = 'ETB') => `${currency} ${new Intl.NumberFormat('en-ET', { maximumFractionDigits: 0 }).format(Number(value || 0))}`;
const fmtDate = (value?: string | null) => value ? new Date(value).toLocaleDateString() : '—';

export default function IntegrationPanel() {
  const [status, setStatus] = useState<StatusPayload>({ link: null, requests: [], audit: [] });
  const [summary, setSummary] = useState<any | null>(null);
  const [code, setCode] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');
  const [permissions, setPermissions] = useState<IntegrationPermissions>(defaultPermissions);
  const [requestForm, setRequestForm] = useState({ request_type: 'deposit', amount: '', note: '' });
  const [busy, setBusy] = useState<string | null>('load');
  const [message, setMessage] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);

  const run = useCallback(async (key: string, task: () => Promise<void>) => {
    setBusy(key);
    setMessage(null);
    try {
      await task();
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Integration request failed.' });
    } finally {
      setBusy(null);
    }
  }, []);

  const loadStatus = useCallback(async () => {
    const data = await invokeIntegration('get_status');
    setStatus({ link: data.link || null, requests: data.requests || [], audit: data.audit || [] });
    if (data.link?.permissions) setPermissions({ ...defaultPermissions, ...data.link.permissions });
  }, []);

  useEffect(() => {
    void run('load', loadStatus);
  }, [loadStatus, run]);

  const connected = Boolean(status.link);
  const pendingRequests = useMemo(() => status.requests.filter((item) => item.status === 'pending'), [status.requests]);

  const generateCode = () => run('generate', async () => {
    const data = await invokeIntegration('create_link_code', { permissions });
    setGeneratedCode(data.code);
    setMessage({ tone: 'success', text: 'Connection code created. Enter it in Vaultline within 10 minutes.' });
  });

  const redeemCode = () => run('redeem', async () => {
    await invokeIntegration('redeem_link_code', { code, permissions });
    setCode('');
    setGeneratedCode('');
    await loadStatus();
    setMessage({ tone: 'success', text: 'Vaultline account connected successfully.' });
  });

  const loadSummary = () => run('summary', async () => {
    const data = await invokeIntegration('get_remote_summary');
    setSummary(data.summary);
    setMessage({ tone: 'success', text: 'Vaultline shared summary refreshed.' });
  });

  const disconnect = () => run('disconnect', async () => {
    await invokeIntegration('disconnect');
    setSummary(null);
    await loadStatus();
    setMessage({ tone: 'info', text: 'The accounts are disconnected. Both systems still work independently.' });
  });

  const createRequest = () => run('request', async () => {
    const amount = Number(requestForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter a valid amount.');
    await invokeIntegration('create_request', { ...requestForm, amount, currency: summary?.currency || 'ETB' });
    setRequestForm((previous) => ({ ...previous, amount: '', note: '' }));
    await loadStatus();
    setMessage({ tone: 'success', text: 'Housing payment request sent to Vaultline.' });
  });

  const updateRequest = (requestId: string, nextStatus: string) => run(`update-${requestId}`, async () => {
    await invokeIntegration('update_request', { request_id: requestId, status: nextStatus });
    await loadStatus();
    setMessage({ tone: 'success', text: `Request ${nextStatus}.` });
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <span className="icon-wrap"><Link2 size={20} /></span>
            <div>
              <h2 className="text-2xl font-semibold">Vaultline connection</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">Optional account bridge. Bean Ekub remains fully usable without Vaultline.</p>
            </div>
          </div>
        </div>
        <a className="action-btn-secondary" href="https://rent.tomocacoffee.et/login" target="_blank" rel="noreferrer">
          Open Vaultline <ExternalLink size={15} />
        </a>
      </div>

      {message && (
        <div className={`rounded-2xl border p-4 text-sm ${message.tone === 'error' ? 'border-red-500/30 bg-red-500/10 text-red-200' : message.tone === 'success' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100' : 'border-white/10 bg-white/5 text-[var(--muted)]'}`}>
          {message.text}
        </div>
      )}

      {busy === 'load' ? (
        <div className="flex items-center gap-3 rounded-3xl border border-white/8 bg-[var(--card-2)] p-6 text-[var(--muted)]"><LoaderCircle className="animate-spin" size={18} /> Loading connection status...</div>
      ) : !connected ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-[28px] border border-white/8 bg-[var(--card-2)] p-6">
            <h3 className="font-semibold">Create a code in Bean Ekub</h3>
            <p className="mt-2 text-sm text-[var(--muted)]">Use this when you want to approve the connection from this account, then enter the code in Vaultline.</p>
            <PermissionControls permissions={permissions} setPermissions={setPermissions} />
            <button className="action-btn-primary mt-5 w-full" onClick={generateCode} disabled={busy === 'generate'}>
              {busy === 'generate' ? <LoaderCircle className="animate-spin" size={17} /> : <ShieldCheck size={17} />} Generate secure code
            </button>
            {generatedCode && (
              <div className="mt-5 rounded-2xl border border-[var(--accent-1)]/30 bg-[var(--accent-soft)] p-5 text-center">
                <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">Expires in 10 minutes</div>
                <div className="mt-2 font-mono text-3xl font-bold tracking-[0.22em]">{generatedCode}</div>
                <button className="action-btn-secondary mt-4" onClick={() => void navigator.clipboard.writeText(generatedCode)}><Clipboard size={15} /> Copy code</button>
              </div>
            )}
          </section>

          <section className="rounded-[28px] border border-white/8 bg-[var(--card-2)] p-6">
            <h3 className="font-semibold">Enter a code from Vaultline</h3>
            <p className="mt-2 text-sm text-[var(--muted)]">Generate a code in Vaultline, then enter it here to connect this Ekub account.</p>
            <PermissionControls permissions={permissions} setPermissions={setPermissions} />
            <input className="input mt-5 font-mono uppercase tracking-[0.18em]" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="CONNECTION CODE" maxLength={10} />
            <button className="action-btn-primary mt-4 w-full" onClick={redeemCode} disabled={busy === 'redeem' || code.trim().length < 8}>
              {busy === 'redeem' ? <LoaderCircle className="animate-spin" size={17} /> : <Link2 size={17} />} Connect Vaultline
            </button>
          </section>
        </div>
      ) : (
        <>
          <section className="rounded-[28px] border border-emerald-500/20 bg-emerald-500/5 p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300"><Check size={20} /></span>
                <div>
                  <div className="font-semibold">Connected to Vaultline</div>
                  <div className="text-sm text-[var(--muted)]">Connected {fmtDate(status.link.connected_at)} · Connection {String(status.link.connection_id).slice(0, 8)}</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <button className="action-btn-secondary" onClick={loadSummary} disabled={busy === 'summary'}>{busy === 'summary' ? <LoaderCircle className="animate-spin" size={16} /> : <RefreshCw size={16} />} Refresh summary</button>
                <button className="action-btn-secondary" onClick={disconnect} disabled={busy === 'disconnect'}><Unlink size={16} /> Disconnect</button>
              </div>
            </div>
          </section>

          <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
            <section className="rounded-[28px] border border-white/8 bg-[var(--card-2)] p-6">
              <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Vaultline shared summary</h3><span className="text-xs uppercase tracking-[0.25em] text-[var(--muted)]">Read-only</span></div>
              {summary ? (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <SummaryMetric label="Outstanding rent" value={fmtMoney(summary.outstanding_rent, summary.currency)} />
                  <SummaryMetric label="Rental deposit" value={fmtMoney(summary.deposit_required, summary.currency)} />
                  <SummaryMetric label="Monthly rent" value={fmtMoney(summary.monthly_rent, summary.currency)} />
                  <SummaryMetric label="Next due date" value={fmtDate(summary.next_due_date)} />
                  <SummaryMetric label="Active leases" value={String(summary.active_leases ?? 0)} />
                  <SummaryMetric label="Overdue payments" value={String(summary.overdue_payments ?? 0)} />
                </div>
              ) : (
                <div className="mt-5 rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-[var(--muted)]">Select “Refresh summary” to request the approved Vaultline summary.</div>
              )}
            </section>

            <section className="rounded-[28px] border border-white/8 bg-[var(--card-2)] p-6">
              <h3 className="font-semibold">Create housing request</h3>
              <p className="mt-2 text-sm text-[var(--muted)]">This creates an approval request only. It does not move money or mark rent as paid.</p>
              <select className="input mt-5" value={requestForm.request_type} onChange={(event) => setRequestForm((previous) => ({ ...previous, request_type: event.target.value }))}>
                <option value="deposit">Rental deposit</option>
                <option value="rent">Rent payment</option>
                <option value="housing_goal">Housing goal</option>
                <option value="maintenance">Maintenance funding</option>
              </select>
              <input className="input mt-3" type="number" min="1" placeholder="Amount" value={requestForm.amount} onChange={(event) => setRequestForm((previous) => ({ ...previous, amount: event.target.value }))} />
              <textarea className="input mt-3 min-h-[90px]" placeholder="Optional note" value={requestForm.note} onChange={(event) => setRequestForm((previous) => ({ ...previous, note: event.target.value }))} />
              <button className="action-btn-primary mt-4 w-full" onClick={createRequest} disabled={busy === 'request'}>{busy === 'request' ? <LoaderCircle className="animate-spin" size={16} /> : <ArrowRightLeft size={16} />} Send request</button>
            </section>
          </div>

          <RequestList requests={status.requests} pendingCount={pendingRequests.length} busy={busy} onUpdate={updateRequest} />
          <ConnectedHousingHub />
          <AuditList rows={status.audit} />
        </>
      )}
    </div>
  );
}

function PermissionControls({ permissions, setPermissions }: { permissions: IntegrationPermissions; setPermissions: React.Dispatch<React.SetStateAction<IntegrationPermissions>> }) {
  return (
    <div className="mt-5 space-y-3 rounded-2xl border border-white/8 bg-black/10 p-4">
      <label className="flex items-center justify-between gap-4 text-sm"><span>Share my Ekub financial summary</span><input type="checkbox" checked={permissions.share_summary} onChange={(event) => setPermissions((previous) => ({ ...previous, share_summary: event.target.checked }))} /></label>
      <label className="flex items-center justify-between gap-4 text-sm"><span>Allow Vaultline requests</span><input type="checkbox" checked={permissions.allow_requests} onChange={(event) => setPermissions((previous) => ({ ...previous, allow_requests: event.target.checked }))} /></label>
      <label className="flex items-center justify-between gap-4 text-sm"><span>Share Connected Housing Hub records</span><input type="checkbox" checked={permissions.share_hub} onChange={(event) => setPermissions((previous) => ({ ...previous, share_hub: event.target.checked }))} /></label>
      <label className="flex items-center justify-between gap-4 text-sm"><span>Allow connected-housing actions</span><input type="checkbox" checked={permissions.allow_hub_actions} onChange={(event) => setPermissions((previous) => ({ ...previous, allow_hub_actions: event.target.checked }))} /></label>
    </div>
  );
}

function SummaryMetric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-white/8 bg-black/10 p-4"><div className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">{label}</div><div className="mt-2 text-xl font-semibold">{value}</div></div>;
}

function RequestList({ requests, pendingCount, busy, onUpdate }: { requests: IntegrationRequest[]; pendingCount: number; busy: string | null; onUpdate: (id: string, status: string) => void }) {
  return (
    <section className="rounded-[28px] border border-white/8 bg-[var(--card-2)] p-6">
      <div className="flex items-center justify-between"><h3 className="font-semibold">Connection requests</h3><span className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">{pendingCount} pending</span></div>
      <div className="mt-5 space-y-3">
        {requests.length ? requests.map((item) => (
          <div key={item.id} className="flex flex-col gap-4 rounded-2xl border border-white/8 bg-black/10 p-4 md:flex-row md:items-center md:justify-between">
            <div><div className="font-medium capitalize">{item.request_type.replaceAll('_', ' ')} · {fmtMoney(item.amount, item.currency)}</div><div className="mt-1 text-sm text-[var(--muted)]">{item.direction} · {item.status} · {fmtDate(item.created_at)}{item.note ? ` · ${item.note}` : ''}</div></div>
            {item.status === 'pending' && <div className="flex gap-2">{item.direction === 'incoming' ? <><button className="action-btn-secondary" disabled={busy === `update-${item.id}`} onClick={() => onUpdate(item.id, 'approved')}>Approve</button><button className="action-btn-secondary" disabled={busy === `update-${item.id}`} onClick={() => onUpdate(item.id, 'rejected')}>Reject</button></> : <button className="action-btn-secondary" disabled={busy === `update-${item.id}`} onClick={() => onUpdate(item.id, 'cancelled')}>Cancel</button>}</div>}
          </div>
        )) : <div className="rounded-2xl border border-dashed border-white/10 p-7 text-center text-sm text-[var(--muted)]">No cross-system requests yet.</div>}
      </div>
    </section>
  );
}

function AuditList({ rows }: { rows: StatusPayload['audit'] }) {
  return <section className="rounded-[28px] border border-white/8 bg-[var(--card-2)] p-6"><h3 className="font-semibold">Connection activity</h3><div className="mt-4 space-y-2">{rows.length ? rows.map((row) => <div key={row.id} className="flex items-center justify-between gap-4 border-b border-white/5 py-3 text-sm"><span className="capitalize">{row.action.replaceAll('_', ' ')}</span><span className="text-[var(--muted)]">{new Date(row.created_at).toLocaleString()}</span></div>) : <div className="text-sm text-[var(--muted)]">No activity recorded yet.</div>}</div></section>;
}
