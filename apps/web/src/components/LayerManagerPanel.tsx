'use client';
import { useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Power,
  Smartphone,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

export interface SubLayerData {
  myLayer: 'OWNER' | 'ADMIN' | 'SUPER_AGENT' | 'MASTER_AGENT';
  myLayerLabel: string;
  nextChildLayer: 'ADMIN' | 'SUPER_AGENT' | 'MASTER_AGENT' | null;
  nextChildLabel: string | null;
  directChildren: any[];
  allDownline: any[];
}

interface LayerManagerPanelProps {
  data: SubLayerData;
  onRefresh: () => Promise<void> | void;
  onNotice: (msg: string) => void;
}

const LAYER_BADGE: Record<string, string> = {
  OWNER: 'bg-blue-100 text-blue-800 border-blue-200',
  ADMIN: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  SUPER_AGENT: 'bg-purple-100 text-purple-800 border-purple-200',
  MASTER_AGENT: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

export default function LayerManagerPanel({ data, onRefresh, onNotice }: LayerManagerPanelProps) {
  const [viewMode, setViewMode] = useState<'direct' | 'all'>('direct');
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    agentCode: '',
    email: '',
    password: '',
    phone: '',
  });
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [createdCreds, setCreatedCreds] = useState<{
    name: string;
    layerLabel: string;
    agentCode: string;
    email: string;
    password: string;
  } | null>(null);
  const [resetTarget, setResetTarget] = useState<{ id: string; email: string; agentCode: string } | null>(null);
  const [resetPass, setResetPass] = useState('');

  const nextLabel = data.nextChildLabel || 'Sub-Agent';
  const rows = viewMode === 'direct' ? data.directChildren : data.allDownline;

  function copy(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1500);
  }

  function formatBundle(email: string, password: string | null | undefined, agentCode: string, layerLabel: string) {
    const url = typeof window !== 'undefined' ? window.location.origin : 'https://bijliplay.online';
    const lines = [
      `BijliPay — ${layerLabel} Account`,
      `Login Link: ${url}`,
      `Email: ${email}`,
      ...(password ? [`Password: ${password}`] : []),
      `Agent Code: ${agentCode}`,
      `SMS App Download: ${url}/bijlipay-sms.apk`,
    ];
    return lines.join('\n');
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const created = await apiFetch<any>('/merchant/layers', {
        method: 'POST',
        authRole: 'merchant',
        body: JSON.stringify(form),
      });
      setCreatedCreds({
        name: `${created.firstName} ${created.lastName || ''}`.trim(),
        layerLabel: created.layerLabel || nextLabel,
        agentCode: created.agentCode,
        email: created.email,
        password: form.password,
      });
      setForm({ firstName: '', lastName: '', agentCode: '', email: '', password: '', phone: '' });
      onNotice(`${nextLabel} account created (${created.agentCode})!`);
      await onRefresh();
    } catch (err: any) {
      onNotice(`Error: ${err.message}`);
    } finally {
      setCreating(false);
    }
  }

  async function handleToggle(u: any) {
    try {
      await apiFetch(`/merchant/layers/${u.id}/toggle`, { method: 'POST', authRole: 'merchant' });
      onNotice(`${u.agentCode} (${u.email}) is now ${u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'}.`);
      await onRefresh();
    } catch (err: any) {
      onNotice(`Error: ${err.message}`);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      await apiFetch(`/merchant/layers/${resetTarget.id}/reset-password`, {
        method: 'POST',
        authRole: 'merchant',
        body: JSON.stringify({ newPassword: resetPass }),
      });
      setCreatedCreds({
        name: resetTarget.agentCode,
        layerLabel: 'Updated Credentials',
        agentCode: resetTarget.agentCode,
        email: resetTarget.email,
        password: resetPass,
      });
      setResetTarget(null);
      setResetPass('');
      onNotice(`Password updated for ${resetTarget.email}`);
      await onRefresh();
    } catch (err: any) {
      onNotice(`Error: ${err.message}`);
    }
  }

  async function handleDelete(u: any) {
    if (!confirm(`Delete ${u.layerLabel} "${u.firstName}" (${u.agentCode}) and any sub-agents under them?`)) return;
    try {
      await apiFetch(`/merchant/layers/${u.id}`, { method: 'DELETE', authRole: 'merchant' });
      onNotice(`Deleted ${u.agentCode}.`);
      await onRefresh();
    } catch (err: any) {
      onNotice(`Error: ${err.message}`);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Chain Explanation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">
              {nextLabel} Accounts &amp; Chain Layers
            </h1>
            <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${LAYER_BADGE[data.myLayer] || ''}`}>
              Your Layer: {data.myLayerLabel}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Chain flow: <b>Owner → Admin → Super Agent → Master Agent</b>. Each layer sets their own payment numbers &amp; Android SMS app under the same website VPS IP.
          </p>
        </div>

        {data.allDownline.length > data.directChildren.length && (
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('direct')}
              className={`rounded-lg px-3 py-1.5 transition ${viewMode === 'direct' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
            >
              My {nextLabel}s ({data.directChildren.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`rounded-lg px-3 py-1.5 transition ${viewMode === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
            >
              All Downline ({data.allDownline.length})
            </button>
          </div>
        )}
      </div>

      {/* Create Next Chain Layer Form */}
      {data.nextChildLayer && (
        <form onSubmit={handleCreate} className="rounded-2xl border border-blue-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-blue-700">
              <UserPlus className="h-4 w-4" /> Create New {nextLabel} Account
            </h3>
            <span className="text-[11px] font-semibold text-slate-500">
              Agent Code matches your website username for auto-routing
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input
              required
              placeholder="Name (e.g. Kamal)"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
            />
            <input
              required
              placeholder={`Agent Code (e.g. ${data.nextChildLayer === 'ADMIN' ? 'admin_rafiq' : data.nextChildLayer === 'SUPER_AGENT' ? 'super_hasan' : 'ma_kamal'})`}
              value={form.agentCode}
              onChange={(e) => setForm({ ...form, agentCode: e.target.value })}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
            />
            <input
              required
              type="email"
              placeholder="Login Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
            />
            <input
              required
              minLength={6}
              placeholder="Password (min 6 chars)"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
            />
            <input
              placeholder="Phone (optional)"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
            />
            <button
              disabled={creating}
              className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
            >
              {creating ? 'Creating...' : `+ Create ${nextLabel}`}
            </button>
          </div>
        </form>
      )}

      {/* Ready-to-Send Credentials Banner */}
      {createdCreds && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-emerald-900">
                Ready to Send — {createdCreds.layerLabel} Login Info
              </h3>
              <p className="text-xs text-emerald-700">
                Copy login link, email, password, agent code &amp; APK link in 1 click
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  copy(
                    formatBundle(createdCreds.email, createdCreds.password, createdCreds.agentCode, createdCreds.layerLabel),
                    'created-sub',
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                {copiedId === 'created-sub' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedId === 'created-sub' ? 'Copied All!' : 'Copy All Login Info'}
              </button>
              <button onClick={() => setCreatedCreds(null)} className="rounded-xl bg-white p-1.5 text-emerald-800">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-3 text-xs">
            <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2">
              <div className="text-[10px] font-bold uppercase text-slate-400">Agent Code</div>
              <div className="font-mono font-bold text-blue-700">{createdCreds.agentCode}</div>
            </div>
            <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2">
              <div className="text-[10px] font-bold uppercase text-slate-400">Email</div>
              <div className="font-mono font-bold text-slate-900 truncate">{createdCreds.email}</div>
            </div>
            <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2">
              <div className="text-[10px] font-bold uppercase text-slate-400">Password</div>
              <div className="font-mono font-bold text-slate-900 truncate">{createdCreds.password}</div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Account Cards List */}
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <Layers className="mx-auto h-8 w-8 text-slate-300" />
          <p className="text-sm font-bold text-slate-700">No {nextLabel} accounts created yet</p>
          <p className="text-xs text-slate-500">
            Create your first {nextLabel} above so they can add their own bKash/Nagad numbers and connect their Android SMS app.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((u) => (
            <div key={u.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-black text-slate-900 text-base truncate">{u.firstName}</h3>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${LAYER_BADGE[u.layer] || 'bg-slate-100'}`}>
                        {u.layerLabel}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-blue-600 truncate">{u.email}</p>
                    {!u.isDirectChild && u.parent && (
                      <p className="text-[11px] text-slate-400">
                        Under: <b>{u.parent.agentCode || u.parent.email}</b> ({u.parent.layer})
                      </p>
                    )}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${u.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-red-100 text-red-700 border border-red-200'}`}>
                    {u.status}
                  </span>
                </div>

                {/* Agent Code + Credentials Strip */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-800">
                      Code: <span className="text-blue-700">{u.agentCode}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => copy(formatBundle(u.email, u.savedPassword, u.agentCode, u.layerLabel), `sub-${u.id}`)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-slate-800"
                    >
                      {copiedId === `sub-${u.id}` ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      {copiedId === `sub-${u.id}` ? 'Copied!' : 'Copy Login Info'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 font-mono text-slate-600">
                    <span className="truncate">
                      Pass:{' '}
                      <b className="text-slate-900">
                        {u.savedPassword ? (revealed[u.id] ? u.savedPassword : '••••••••') : '(reset to save)'}
                      </b>
                    </span>
                    {u.savedPassword && (
                      <button
                        type="button"
                        onClick={() => setRevealed((p) => ({ ...p, [u.id]: !p[u.id] }))}
                        className="inline-flex items-center gap-1 font-sans text-[10px] font-bold text-blue-600 hover:underline"
                      >
                        {revealed[u.id] ? <><EyeOff className="h-3 w-3" /> Hide</> : <><Eye className="h-3 w-3" /> Show</>}
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Stats Grid */}
                <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                  <div className="rounded-xl bg-emerald-50/70 p-2 border border-emerald-200/70">
                    <div className="font-black text-emerald-700">৳{u.completedVolume.toLocaleString()}</div>
                    <div className="text-[10px] text-emerald-700/80">Volume</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2 border border-slate-100">
                    <div className="font-black text-slate-900">{u._count.walletSettings}</div>
                    <div className="text-[10px] text-slate-500">Numbers</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2 border border-slate-100">
                    <div className="font-black text-slate-900">{u._count.devices}</div>
                    <div className={`text-[10px] font-bold ${u.onlineDevices > 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
                      {u.onlineDevices > 0 ? `● ${u.onlineDevices} Live` : 'SMS App'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2 border border-slate-100">
                    <div className="font-black text-slate-900">{u._count.children}</div>
                    <div className="text-[10px] text-slate-500">Sub-Layer</div>
                  </div>
                </div>

                {/* Active Payment Numbers Preview */}
                {u.walletSettings?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <Wallet className="h-3.5 w-3.5 text-slate-400" />
                    {u.walletSettings.map((w: any) => (
                      <span
                        key={w.id}
                        className={`rounded-md border px-2 py-0.5 ${w.isActive ? 'bg-white border-slate-200 text-slate-800' : 'bg-red-50 border-red-200 text-red-500 line-through'}`}
                      >
                        <b className="uppercase">{w.gatewayCode}</b>: {w.accountValue}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleToggle(u)}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
                    u.status === 'ACTIVE'
                      ? 'bg-red-50 border border-red-200 text-red-700 hover:bg-red-100'
                      : 'bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  <Power className="h-3.5 w-3.5" /> {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={() => { setResetTarget({ id: u.id, email: u.email, agentCode: u.agentCode }); setResetPass(''); }}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Password
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(u)}
                  title="Delete Account"
                  className="inline-flex items-center rounded-xl border border-red-200 bg-white px-2.5 py-2 text-xs text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reset Sub-Account Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form onSubmit={handleResetPassword} className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Reset Password</h3>
              <button type="button" onClick={() => setResetTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-blue-600 font-mono">{resetTarget.email} ({resetTarget.agentCode})</p>
            <input
              type="password"
              required
              minLength={6}
              placeholder="New password (min 6 chars)"
              value={resetPass}
              onChange={(e) => setResetPass(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none"
            />
            <button className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700">
              Update Password
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
