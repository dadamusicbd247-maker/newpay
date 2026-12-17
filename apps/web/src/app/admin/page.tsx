'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Activity, LogOut, Shield, ToggleLeft, ToggleRight, Users } from 'lucide-react';
import { apiFetch, clearToken, getToken } from '@/lib/api';

export default function AdminDashboardPage() {
  const router = useRouter();
  const [dash, setDash] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [gateways, setGateways] = useState<any[]>([]);
  const [webhooks, setWebhooks] = useState<any[]>([]);

  const loadAll = useCallback(async () => {
    try {
      const [d, u, g, w] = await Promise.all([
        apiFetch('/admin/dashboard', { authRole: 'admin' }),
        apiFetch('/admin/users', { authRole: 'admin' }),
        apiFetch('/admin/gateways', { authRole: 'admin' }),
        apiFetch('/admin/webhooks', { authRole: 'admin' }),
      ]);
      setDash(d);
      setUsers(u);
      setGateways(g);
      setWebhooks(w);
    } catch {
      clearToken('admin');
      router.push('/admin/sign-in');
    }
  }, [router]);

  useEffect(() => {
    if (!getToken('admin')) {
      router.push('/admin/sign-in');
      return;
    }
    loadAll();
  }, [loadAll, router]);

  async function toggleUser(u: any) {
    const next = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    await apiFetch(`/admin/users/${u.id}/status`, { method: 'POST', authRole: 'admin', body: JSON.stringify({ status: next }) });
    loadAll();
  }

  async function toggleGateway(id: string) {
    await apiFetch(`/admin/gateways/${id}/toggle`, { method: 'POST', authRole: 'admin' });
    loadAll();
  }

  if (!dash) return <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">Loading Super Admin...</div>;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-cyan-400" />
            <Link href="/" className="font-black text-lg">SorolPay <span className="text-cyan-400">Super Admin</span></Link>
          </div>
          <button onClick={() => { clearToken('admin'); router.push('/admin/sign-in'); }} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-800">
            <LogOut className="h-3.5 w-3.5" /> Logout
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4 space-y-6">
        {/* KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Total Volume', val: `৳${dash.stats.completedVolume}` },
            { label: 'Merchants', val: `${dash.stats.activeUsers} / ${dash.stats.totalUsers}` },
            { label: 'Brands / Devices', val: `${dash.stats.totalBrands} / ${dash.stats.totalDevices}` },
            { label: 'Completed / Pending Tx', val: `${dash.stats.completedCount} / ${dash.stats.pendingTx}` },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <p className="text-xs text-slate-400">{k.label}</p>
              <p className="mt-1.5 text-2xl font-black text-white">{k.val}</p>
            </div>
          ))}
        </div>

        {/* Live Redis BullMQ Queue Health */}
        <div className="rounded-2xl border border-cyan-900/60 bg-slate-900 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-cyan-300">
            <Activity className="h-4 w-4" /> Redis BullMQ Live Queue Monitor
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-950 p-4 border border-slate-800 text-xs">
              <p className="font-bold text-white mb-2">webhook-queue</p>
              <div className="flex flex-wrap gap-3 text-slate-300">
                <span>Waiting: <b>{dash.queues.webhooks.waiting ?? 0}</b></span>
                <span>Active: <b>{dash.queues.webhooks.active ?? 0}</b></span>
                <span>Delayed (Retry): <b>{dash.queues.webhooks.delayed ?? 0}</b></span>
                <span className="text-emerald-400">Completed: <b>{dash.queues.webhooks.completed ?? 0}</b></span>
                <span className="text-red-400">Failed: <b>{dash.queues.webhooks.failed ?? 0}</b></span>
              </div>
            </div>
            <div className="rounded-xl bg-slate-950 p-4 border border-slate-800 text-xs">
              <p className="font-bold text-white mb-2">sms-ingest-queue</p>
              <div className="flex flex-wrap gap-3 text-slate-300">
                <span>Waiting: <b>{dash.queues.smsIngest.waiting ?? 0}</b></span>
                <span>Active: <b>{dash.queues.smsIngest.active ?? 0}</b></span>
                <span className="text-emerald-400">Completed: <b>{dash.queues.smsIngest.completed ?? 0}</b></span>
                <span className="text-red-400">Failed: <b>{dash.queues.smsIngest.failed ?? 0}</b></span>
              </div>
            </div>
          </div>
        </div>

        {/* Merchants & Gateways */}
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold"><Users className="h-4 w-4 text-cyan-400" /> Merchants</h3>
            <div className="mt-3 space-y-2">
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between rounded-xl bg-slate-950 px-3.5 py-2.5 text-xs border border-slate-800">
                  <div>
                    <div className="font-bold text-white">{u.firstName} {u.lastName} ({u.email})</div>
                    <div className="text-slate-400">Balance: ৳{u.balance} · Brands: {u._count.brands} · Tx: {u._count.transactions}</div>
                  </div>
                  <button onClick={() => toggleUser(u)} className={`rounded-lg px-2.5 py-1 font-bold ${u.status === 'ACTIVE' ? 'bg-emerald-900/60 text-emerald-300' : 'bg-red-900/60 text-red-300'}`}>
                    {u.status}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h3 className="text-sm font-bold">Payment Gateways</h3>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {gateways.map((g) => (
                <button key={g.id} onClick={() => toggleGateway(g.id)} className="flex items-center justify-between rounded-xl bg-slate-950 px-3 py-2 text-xs border border-slate-800 hover:border-slate-700">
                  <span className="font-semibold">{g.name}</span>
                  {g.isActive ? <ToggleRight className="h-5 w-5 text-emerald-400" /> : <ToggleLeft className="h-5 w-5 text-slate-600" />}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Webhook Audit */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h3 className="text-sm font-bold">Recent Global Webhook Deliveries</h3>
          <div className="mt-3 space-y-2 text-xs">
            {webhooks.length === 0 ? (
              <p className="text-slate-500">No webhook logs yet.</p>
            ) : (
              webhooks.map((w) => (
                <div key={w.id} className="flex flex-wrap justify-between rounded-xl bg-slate-950 px-3.5 py-2 border border-slate-800">
                  <span><b>{w.event}</b> → {w.url} ({w.session?.transactionId})</span>
                  <span className="font-bold text-cyan-300">{w.status} (tries: {w.attempts})</span>
                </div>
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
