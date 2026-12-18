'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Check,
  Copy,
  Eye,
  Globe,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Power,
  Shield,
  Smartphone,
  ToggleLeft,
  ToggleRight,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, clearToken, getToken, setToken } from '@/lib/api';

type OwnerTab = 'overview' | 'clients' | 'gateways' | 'webhooks' | 'security';

export default function OwnerPanelPage() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Panel state
  const [tab, setTab] = useState<OwnerTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dash, setDash] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [gateways, setGateways] = useState<any[]>([]);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [notice, setNotice] = useState('');
  const [copiedId, setCopiedId] = useState('');

  // Create client modal
  const [showCreate, setShowCreate] = useState(false);
  const [newClient, setNewClient] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    phone: '',
    brandName: '',
    brandDomain: '',
    initialIp: '',
  });
  const [creating, setCreating] = useState(false);

  // Client Overflow Inspector
  const [inspected, setInspected] = useState<any>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<{ id: string; email: string } | null>(null);
  const [resetPass, setResetPass] = useState('');

  // Owner own password change
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });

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
      setAuthed(true);
    } catch {
      clearToken('admin');
      setAuthed(false);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (getToken('admin')) {
      loadAll();
    } else {
      setChecking(false);
    }
  }, [loadAll]);

  function copy(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1500);
  }

  async function handleOwnerLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginErr('');
    setLoggingIn(true);
    try {
      const res = await apiFetch<{ accessToken: string }>('/auth/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setToken(res.accessToken, 'admin');
      await loadAll();
    } catch (err: any) {
      setLoginErr(err.message);
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      await apiFetch('/admin/users', {
        method: 'POST',
        authRole: 'admin',
        body: JSON.stringify(newClient),
      });
      setNotice(`Client account created for ${newClient.email}`);
      setShowCreate(false);
      setNewClient({ firstName: '', lastName: '', email: '', password: '', phone: '', brandName: '', brandDomain: '', initialIp: '' });
      loadAll();
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    } finally {
      setCreating(false);
    }
  }

  async function toggleClientStatus(u: any) {
    const next = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    await apiFetch(`/admin/users/${u.id}/status`, {
      method: 'POST',
      authRole: 'admin',
      body: JSON.stringify({ status: next }),
    });
    setNotice(`${u.email} is now ${next}. ${next === 'SUSPENDED' ? 'All API keys, checkout & SMS sync blocked immediately.' : 'Access restored.'}`);
    loadAll();
    if (inspected?.client?.id === u.id) {
      openInspector(u.id);
    }
  }

  async function openInspector(userId: string) {
    setInspectLoading(true);
    try {
      const data = await apiFetch(`/admin/users/${userId}/overview`, { authRole: 'admin' });
      setInspected(data);
    } catch (err: any) {
      setNotice(`Error loading client: ${err.message}`);
    } finally {
      setInspectLoading(false);
    }
  }

  async function handleResetClientPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      await apiFetch(`/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        authRole: 'admin',
        body: JSON.stringify({ newPassword: resetPass }),
      });
      setNotice(`Password reset for ${resetTarget.email}`);
      setResetTarget(null);
      setResetPass('');
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
  }

  async function handleDeleteClient(u: any) {
    if (!confirm(`Permanently delete ${u.email} and all their brands/wallets?`)) return;
    await apiFetch(`/admin/users/${u.id}`, { method: 'DELETE', authRole: 'admin' });
    setNotice(`Deleted client ${u.email}`);
    if (inspected?.client?.id === u.id) setInspected(null);
    loadAll();
  }

  async function toggleGateway(id: string) {
    await apiFetch(`/admin/gateways/${id}/toggle`, { method: 'POST', authRole: 'admin' });
    loadAll();
  }

  async function handleChangeOwnerPassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        authRole: 'admin',
        body: JSON.stringify(pwForm),
      });
      setPwForm({ currentPassword: '', newPassword: '' });
      setNotice('Owner password updated successfully!');
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
  }

  if (checking) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">Loading Owner Control Panel...</div>;
  }

  if (!authed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4 text-white">
        <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/90 p-7 sm:p-8 shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-400 text-slate-950">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-black leading-none">BijliPay Owner</h1>
                <p className="text-[11px] text-cyan-400">Master Control Panel</p>
              </div>
            </div>
            <Link href="/" className="text-xs font-semibold text-slate-400 hover:text-white">Client Portal →</Link>
          </div>

          {loginErr && (
            <div className="mt-5 rounded-xl border border-red-800 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-300">
              {loginErr}
            </div>
          )}

          <form onSubmit={handleOwnerLogin} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-400">Owner Email</label>
              <input
                type="email"
                required
                placeholder="admin@sorolpay.com"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-400">Password</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <button
              disabled={loggingIn}
              className="w-full rounded-xl bg-cyan-400 py-3 text-sm font-black text-slate-950 hover:bg-cyan-300 disabled:opacity-50 transition"
            >
              {loggingIn ? 'Authenticating...' : 'Sign In as Owner'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const navItems: { id: OwnerTab; label: string; icon: any; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'clients', label: 'Clients Control', icon: Users, badge: users.length },
    { id: 'gateways', label: 'Gateways', icon: Zap },
    { id: 'webhooks', label: 'Webhook Logs', icon: Activity },
    { id: 'security', label: 'Owner Security', icon: Lock },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-800 bg-slate-900/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2.5">
          <button onClick={() => setMobileMenuOpen(true)} className="rounded-xl border border-slate-700 p-2 text-slate-200">
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-black text-base">BijliPay <span className="text-cyan-400">Owner</span></span>
        </div>
        <button
          onClick={() => { setTab('clients'); setShowCreate(true); }}
          className="inline-flex items-center gap-1 rounded-xl bg-cyan-400 px-3 py-1.5 text-xs font-black text-slate-950"
        >
          <UserPlus className="h-3.5 w-3.5" /> New Client
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 flex w-72 flex-col bg-slate-900 p-5 border-r border-slate-800">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <span className="font-black text-lg text-white">BijliPay <span className="text-cyan-400">Owner</span></span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1 text-slate-400"><X className="h-5 w-5" /></button>
            </div>
            <nav className="mt-4 flex-1 space-y-1">
              {navItems.map((n) => (
                <button
                  key={n.id}
                  onClick={() => { setTab(n.id); setMobileMenuOpen(false); }}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                    tab === n.id ? 'bg-cyan-400/15 text-cyan-300 border border-cyan-400/30' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5"><n.icon className="h-4 w-4" /> {n.label}</span>
                  {n.badge !== undefined && <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px]">{n.badge}</span>}
                </button>
              ))}
            </nav>
            <button
              onClick={() => { clearToken('admin'); setAuthed(false); }}
              className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-slate-700 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" /> Logout
            </button>
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800 bg-slate-900/90 p-5">
        <div className="flex items-center gap-2.5 pb-5 border-b border-slate-800">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-400 text-slate-950">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <div className="font-black text-base leading-none">BijliPay</div>
            <div className="text-[11px] font-semibold text-cyan-400">Owner Master Panel</div>
          </div>
        </div>
        <nav className="mt-5 flex-1 space-y-1.5">
          {navItems.map((n) => (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                tab === n.id ? 'bg-cyan-400/15 text-cyan-300 border border-cyan-400/30' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5"><n.icon className="h-4 w-4" /> {n.label}</span>
              {n.badge !== undefined && <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px]">{n.badge}</span>}
            </button>
          ))}
        </nav>
        <div className="space-y-2 pt-4 border-t border-slate-800">
          <Link href="/" className="block rounded-xl bg-slate-800 py-2 text-center text-xs font-semibold text-slate-300 hover:bg-slate-700">
            Client Portal →
          </Link>
          <button
            onClick={() => { clearToken('admin'); setAuthed(false); }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" /> Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 p-4 sm:p-6 space-y-6 max-w-full overflow-x-hidden">
        {notice && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-cyan-800 bg-cyan-950/60 px-4 py-3 text-xs sm:text-sm text-cyan-200">
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="text-cyan-400 font-bold">✕</button>
          </div>
        )}

        {tab === 'overview' && dash && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-black">Master Overview</h1>
                <p className="text-xs text-slate-400">Real-time control across all clients, brands, wallets & queues</p>
              </div>
              <button
                onClick={() => { setTab('clients'); setShowCreate(true); }}
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-xs sm:text-sm font-black text-slate-950 hover:bg-cyan-300"
              >
                <UserPlus className="h-4 w-4" /> Create Client Account
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {[
                { label: 'Today Volume', val: `৳${dash.stats.todayVolume.toLocaleString()}`, sub: `${dash.stats.todayCount} completed today` },
                { label: 'Total Volume', val: `৳${dash.stats.completedVolume.toLocaleString()}`, sub: `${dash.stats.completedCount} total completed` },
                { label: 'Clients (Active / Off)', val: `${dash.stats.activeUsers} / ${dash.stats.suspendedUsers}`, sub: `${dash.stats.totalUsers} total clients` },
                { label: 'Brands / Active Wallets', val: `${dash.stats.totalBrands} / ${dash.stats.totalWallets}`, sub: `${dash.stats.totalDevices} Android devices` },
              ].map((k) => (
                <div key={k.label} className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
                  <p className="text-[11px] font-semibold text-slate-400">{k.label}</p>
                  <p className="mt-1.5 text-xl sm:text-2xl font-black text-white">{k.val}</p>
                  <p className="mt-1 text-[11px] text-slate-500">{k.sub}</p>
                </div>
              ))}
            </div>

            {/* Redis BullMQ Monitor */}
            <div className="rounded-2xl border border-cyan-900/50 bg-slate-900 p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-cyan-300">
                <Activity className="h-4 w-4" /> Redis BullMQ Live Queue Engine
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-950 p-4 border border-slate-800 text-xs">
                  <p className="font-bold text-white mb-2">webhook-queue</p>
                  <div className="flex flex-wrap gap-3 text-slate-300">
                    <span>Waiting: <b>{dash.queues.webhooks.waiting ?? 0}</b></span>
                    <span>Retry: <b>{dash.queues.webhooks.delayed ?? 0}</b></span>
                    <span className="text-emerald-400">Delivered: <b>{dash.queues.webhooks.completed ?? 0}</b></span>
                    <span className="text-red-400">Failed: <b>{dash.queues.webhooks.failed ?? 0}</b></span>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950 p-4 border border-slate-800 text-xs">
                  <p className="font-bold text-white mb-2">sms-ingest-queue</p>
                  <div className="flex flex-wrap gap-3 text-slate-300">
                    <span>Waiting: <b>{dash.queues.smsIngest.waiting ?? 0}</b></span>
                    <span>Active: <b>{dash.queues.smsIngest.active ?? 0}</b></span>
                    <span className="text-emerald-400">Processed: <b>{dash.queues.smsIngest.completed ?? 0}</b></span>
                    <span className="text-red-400">Failed: <b>{dash.queues.smsIngest.failed ?? 0}</b></span>
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Global Transactions */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-white">Recent Global Transactions</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-slate-400 uppercase">
                    <tr>
                      <th className="py-2.5 pr-3">Order</th>
                      <th className="py-2.5 pr-3">Client / Brand</th>
                      <th className="py-2.5 pr-3">Method</th>
                      <th className="py-2.5 pr-3">Amount</th>
                      <th className="py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {dash.recentTransactions.map((t: any) => (
                      <tr key={t.id}>
                        <td className="py-2.5 pr-3 font-mono font-bold text-cyan-300">{t.transactionId}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-white">{t.user?.email}</div>
                          <div className="text-[11px] text-slate-400">{t.brand?.name}</div>
                        </td>
                        <td className="py-2.5 pr-3 uppercase font-semibold">{t.gatewayCode}</td>
                        <td className="py-2.5 pr-3 font-bold">৳{t.amount}</td>
                        <td className="py-2.5">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${t.status === 'COMPLETED' ? 'bg-emerald-900/60 text-emerald-300' : t.status === 'PENDING' ? 'bg-amber-900/60 text-amber-300' : 'bg-red-900/60 text-red-300'}`}>
                            {t.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {tab === 'clients' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-black">Client Accounts</h1>
                <p className="text-xs text-slate-400">Create client accounts, inspect full overflow, or suspend access in 1 click</p>
              </div>
              <button
                onClick={() => setShowCreate(!showCreate)}
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-xs sm:text-sm font-black text-slate-950 hover:bg-cyan-300"
              >
                <UserPlus className="h-4 w-4" /> {showCreate ? 'Close Form' : 'Create New Client'}
              </button>
            </div>

            {showCreate && (
              <form onSubmit={handleCreateClient} className="rounded-2xl border border-cyan-800/60 bg-slate-900 p-5 space-y-4">
                <h3 className="text-sm font-bold text-cyan-300">Create Client Credentials</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <input required placeholder="First Name" value={newClient.firstName} onChange={(e) => setNewClient({ ...newClient, firstName: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                  <input required placeholder="Last Name" value={newClient.lastName} onChange={(e) => setNewClient({ ...newClient, lastName: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                  <input required type="email" placeholder="Client Email" value={newClient.email} onChange={(e) => setNewClient({ ...newClient, email: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                  <input required minLength={6} placeholder="Password (min 6 chars)" value={newClient.password} onChange={(e) => setNewClient({ ...newClient, password: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input placeholder="Phone (optional)" value={newClient.phone} onChange={(e) => setNewClient({ ...newClient, phone: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                  <input placeholder="Initial Brand Name (optional)" value={newClient.brandName} onChange={(e) => setNewClient({ ...newClient, brandName: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                  <input placeholder="Initial Domain (e.g. site.com)" value={newClient.brandDomain} onChange={(e) => setNewClient({ ...newClient, brandDomain: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input placeholder="Initial VPS IP Whitelist (optional, e.g. 13.140.68.149)" value={newClient.initialIp} onChange={(e) => setNewClient({ ...newClient, initialIp: e.target.value })} className="flex-1 min-w-[220px] rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                  <button disabled={creating} className="rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-400 disabled:opacity-50">
                    {creating ? 'Creating...' : 'Create Client'}
                  </button>
                </div>
              </form>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              {users.map((u) => (
                <div key={u.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-white text-base">{u.firstName} {u.lastName}</h3>
                        <p className="text-xs text-cyan-300 font-mono">{u.email}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${u.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-red-500/20 text-red-300 border border-red-500/30'}`}>
                        {u.status}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-4 gap-2 text-center text-[11px]">
                      <div className="rounded-xl bg-slate-950 p-2 border border-slate-800"><div className="font-black text-white">{u._count.brands}</div><div className="text-slate-500">Brands</div></div>
                      <div className="rounded-xl bg-slate-950 p-2 border border-slate-800"><div className="font-black text-white">{u._count.walletSettings}</div><div className="text-slate-500">Numbers</div></div>
                      <div className="rounded-xl bg-slate-950 p-2 border border-slate-800"><div className="font-black text-white">{u._count.devices}</div><div className="text-slate-500">Devices</div></div>
                      <div className="rounded-xl bg-slate-950 p-2 border border-slate-800"><div className="font-black text-white">{u._count.transactions}</div><div className="text-slate-500">Tx</div></div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                    <button
                      onClick={() => openInspector(u.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 px-3 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-500/25"
                    >
                      <Eye className="h-3.5 w-3.5" /> Full Overflow
                    </button>
                    <button
                      onClick={() => toggleClientStatus(u)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
                        u.status === 'ACTIVE' ? 'bg-red-500/20 text-red-300 hover:bg-red-500/30' : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" /> {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </button>
                    <button
                      onClick={() => { setResetTarget({ id: u.id, email: u.email }); setResetPass(''); }}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700"
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Password
                    </button>
                    <button
                      onClick={() => handleDeleteClient(u)}
                      className="inline-flex items-center rounded-xl bg-slate-800 px-2.5 py-2 text-xs text-red-400 hover:bg-red-950"
                      title="Delete Client"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'gateways' && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-base font-black">Global Payment Gateways</h2>
            <p className="mt-1 text-xs text-slate-400">Turn any payment method ON or OFF globally across all clients</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {gateways.map((g) => (
                <button
                  key={g.id}
                  onClick={() => toggleGateway(g.id)}
                  className="flex items-center justify-between rounded-2xl bg-slate-950 px-4 py-3.5 border border-slate-800 hover:border-slate-700"
                >
                  <div className="flex items-center gap-3 text-left">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: g.accentColor }} />
                    <div>
                      <div className="text-sm font-bold text-white">{g.name}</div>
                      <div className="text-[11px] uppercase text-slate-500">{g.category}</div>
                    </div>
                  </div>
                  {g.isActive ? <ToggleRight className="h-6 w-6 text-emerald-400" /> : <ToggleLeft className="h-6 w-6 text-slate-600" />}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'webhooks' && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-base font-black">Global Webhook Delivery Logs</h2>
            <div className="mt-4 space-y-2 text-xs">
              {webhooks.length === 0 ? (
                <p className="text-slate-500">No webhook deliveries yet.</p>
              ) : (
                webhooks.map((w) => (
                  <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950 px-4 py-3 border border-slate-800">
                    <div>
                      <span className="font-bold text-white">{w.event}</span> · <span className="text-cyan-300">{w.session?.brand?.name}</span> · <span className="text-slate-400 break-all">{w.url}</span>
                      {w.lastError && <div className="mt-1 text-red-400">{w.lastError}</div>}
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 font-bold ${w.status === 'DELIVERED' ? 'bg-emerald-900/60 text-emerald-300' : w.status === 'FAILED' ? 'bg-red-900/60 text-red-300' : 'bg-amber-900/60 text-amber-300'}`}>
                      {w.status} ({w.attempts}x)
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'security' && (
          <form onSubmit={handleChangeOwnerPassword} className="max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-black">Change Owner Password</h2>
            <input type="password" required placeholder="Current Password" value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm" />
            <input type="password" required minLength={6} placeholder="New Password (min 6 chars)" value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm" />
            <button className="w-full rounded-xl bg-cyan-400 py-2.5 text-sm font-black text-slate-950 hover:bg-cyan-300">Update Password</button>
          </form>
        )}
      </main>

      {/* Reset Client Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={handleResetClientPassword} className="w-full max-w-sm rounded-3xl border border-slate-700 bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-white">Reset Client Password</h3>
              <button type="button" onClick={() => setResetTarget(null)} className="text-slate-400"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-xs text-cyan-300 font-mono">{resetTarget.email}</p>
            <input required minLength={6} placeholder="Enter new password" value={resetPass} onChange={(e) => setResetPass(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm" />
            <button className="w-full rounded-xl bg-cyan-400 py-2.5 text-sm font-black text-slate-950">Save New Password</button>
          </form>
        </div>
      )}

      {/* Full Client Overflow Inspector Modal */}
      {(inspected || inspectLoading) && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 sm:p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-slate-700 bg-slate-900 p-5 sm:p-6 space-y-5">
            {inspectLoading ? (
              <div className="py-12 text-center text-sm text-slate-400">Loading full client overflow...</div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                  <div>
                    <h3 className="text-lg font-black text-white">{inspected.client.firstName} {inspected.client.lastName}</h3>
                    <p className="text-xs text-cyan-300 font-mono">{inspected.client.email} · {inspected.client.status}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleClientStatus(inspected.client)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-black ${inspected.client.status === 'ACTIVE' ? 'bg-red-500 text-white' : 'bg-emerald-500 text-slate-950'}`}
                    >
                      {inspected.client.status === 'ACTIVE' ? 'Suspend Account' : 'Activate Account'}
                    </button>
                    <button onClick={() => setInspected(null)} className="rounded-xl bg-slate-800 p-2 text-slate-300"><X className="h-4 w-4" /></button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-950 p-3 border border-slate-800"><div className="text-slate-400">Today Vol</div><div className="mt-1 text-lg font-black text-emerald-400">৳{inspected.stats.todayVolume}</div></div>
                  <div className="rounded-xl bg-slate-950 p-3 border border-slate-800"><div className="text-slate-400">Total Vol</div><div className="mt-1 text-lg font-black text-white">৳{inspected.stats.totalVolume}</div></div>
                  <div className="rounded-xl bg-slate-950 p-3 border border-slate-800"><div className="text-slate-400">Brands</div><div className="mt-1 text-lg font-black text-cyan-300">{inspected.brands.length}</div></div>
                  <div className="rounded-xl bg-slate-950 p-3 border border-slate-800"><div className="text-slate-400">Devices</div><div className="mt-1 text-lg font-black text-white">{inspected.devices.length}</div></div>
                </div>

                {/* Client Brands, VPS IPs & Wallets */}
                <div className="space-y-3">
                  <h4 className="flex items-center gap-2 text-xs font-bold uppercase text-cyan-300"><Globe className="h-4 w-4" /> Brands, Keys, VPS IPs & Payment Numbers</h4>
                  {inspected.brands.map((b: any) => (
                    <div key={b.id} className="rounded-2xl bg-slate-950 p-4 border border-slate-800 space-y-2.5 text-xs">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="font-bold text-white">{b.name} <span className="text-slate-400">({b.domain})</span></span>
                        <button onClick={() => copy(b.apiKey, b.id)} className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 font-mono text-[11px] text-cyan-300">
                          {copiedId === b.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} {b.apiKey}
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-400">VPS IPs:</span>
                        {b.allowedIps?.length > 0 ? b.allowedIps.map((ip: string) => (
                          <span key={ip} className="rounded-md bg-emerald-950 border border-emerald-700 px-2 py-0.5 font-mono text-emerald-300">{ip}</span>
                        )) : <span className="text-red-400 font-semibold">No IP whitelisted (API Blocked)</span>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Wallet className="h-3.5 w-3.5 text-slate-400" />
                        {b.walletSettings?.length > 0 ? b.walletSettings.map((w: any) => (
                          <span key={w.id} className={`rounded-md px-2 py-0.5 border ${w.isActive ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-red-950/40 border-red-900 text-red-400 line-through'}`}>
                            <b className="uppercase">{w.gatewayCode}</b> ({w.accountType}): {w.accountValue}
                          </span>
                        )) : <span className="text-slate-500">No numbers added</span>}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Devices & Recent SMS */}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl bg-slate-950 p-4 border border-slate-800 space-y-2 text-xs">
                    <h4 className="flex items-center gap-1.5 font-bold text-slate-300"><Smartphone className="h-4 w-4 text-cyan-400" /> Android Devices</h4>
                    {inspected.devices.length === 0 ? <p className="text-slate-500">None</p> : inspected.devices.map((d: any) => (
                      <div key={d.id} className="rounded-lg bg-slate-900 p-2.5 border border-slate-800">
                        <div className="font-bold text-white">{d.name}</div>
                        <div className="font-mono text-[11px] text-slate-400 break-all">{d.deviceKey}</div>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-2xl bg-slate-950 p-4 border border-slate-800 space-y-2 text-xs max-h-56 overflow-y-auto">
                    <h4 className="font-bold text-slate-300">Recent SMS Pool ({inspected.smsLogs.length})</h4>
                    {inspected.smsLogs.length === 0 ? <p className="text-slate-500">No SMS received</p> : inspected.smsLogs.map((s: any) => (
                      <div key={s.id} className="rounded-lg bg-slate-900 p-2 border border-slate-800">
                        <div className="flex justify-between font-bold">
                          <span className="uppercase text-cyan-300">{s.detectedMethod || s.address} · {s.parsedTrxId || '-'} · ৳{s.parsedAmount ?? '?'}</span>
                          <span className={s.status === 'MATCHED' ? 'text-emerald-400' : 'text-amber-400'}>{s.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
