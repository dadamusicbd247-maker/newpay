'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BookOpen,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Palette,
  Power,
  RefreshCw,
  Search,
  Shield,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, clearToken, getToken, setToken } from '@/lib/api';
import ApiDocsPanel from '@/components/ApiDocsPanel';
import { BrandLogo, useSiteBranding } from '@/components/BrandLogo';
import { CheckoutDesignConfig, DEFAULT_CHECKOUT_DESIGN } from '@/components/CheckoutCard';
import { OwnerCheckoutCustomizer, OwnerGatewaysManager } from '@/components/OwnerCheckoutStudio';

type OwnerTab = 'overview' | 'clients' | 'keys' | 'devices' | 'gateways' | 'checkout' | 'webhooks' | 'docs' | 'security';

function timeAgo(iso?: string | null): string {
  if (!iso) return 'Never';
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 10) return 'Just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

export default function OwnerPanelPage() {
  const branding = useSiteBranding();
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
  const [allBrands, setAllBrands] = useState<any[]>([]);
  const [brandSearch, setBrandSearch] = useState('');
  const [gateways, setGateways] = useState<any[]>([]);
  const [checkoutDesign, setCheckoutDesign] = useState<CheckoutDesignConfig>(DEFAULT_CHECKOUT_DESIGN);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [notice, setNotice] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [createdCreds, setCreatedCreds] = useState<{ name: string; email: string; password: string } | null>(null);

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
      const [d, u, b, g, w, cd] = await Promise.all([
        apiFetch('/admin/dashboard', { authRole: 'admin' }),
        apiFetch('/admin/users', { authRole: 'admin' }),
        apiFetch('/admin/brands', { authRole: 'admin' }).catch(() => []),
        apiFetch('/admin/gateways', { authRole: 'admin' }),
        apiFetch('/admin/webhooks', { authRole: 'admin' }),
        apiFetch<CheckoutDesignConfig>('/admin/checkout-design', { authRole: 'admin' }).catch(() => DEFAULT_CHECKOUT_DESIGN),
      ]);
      setDash(d);
      setUsers(u);
      setAllBrands(b);
      setGateways(g);
      setWebhooks(w);
      setCheckoutDesign({ ...DEFAULT_CHECKOUT_DESIGN, ...(cd || {}) });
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

  // Silent 10-second live auto-refresh so Android SMS Online/Offline updates automatically
  useEffect(() => {
    if (!authed) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        loadAll();
      }
    }, 10_000);
    const onFocus = () => loadAll();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [authed, loadAll]);

  function copy(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1500);
  }

  function formatClientBundle(email: string, password?: string | null) {
    const loginUrl = typeof window !== 'undefined' ? window.location.origin : 'https://bijliplay.online';
    return password
      ? `BijliPay Client Portal\nLogin Link: ${loginUrl}\nEmail: ${email}\nPassword: ${password}`
      : `BijliPay Client Portal\nLogin Link: ${loginUrl}\nEmail: ${email}`;
  }

  function toggleReveal(id: string) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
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
      const createdEmail = newClient.email.trim().toLowerCase();
      const createdPass = newClient.password;
      const createdName = `${newClient.firstName.trim()} ${newClient.lastName.trim()}`.trim();
      await apiFetch('/admin/users', {
        method: 'POST',
        authRole: 'admin',
        body: JSON.stringify(newClient),
      });
      setCreatedCreds({ name: createdName, email: createdEmail, password: createdPass });
      setNotice(`Client account created for ${createdEmail}`);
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
      setCreatedCreds({ name: resetTarget.email, email: resetTarget.email, password: resetPass });
      setNotice(`Password reset for ${resetTarget.email}`);
      setResetTarget(null);
      setResetPass('');
      loadAll();
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
  }

  async function handleToggleBrand(b: any) {
    try {
      await apiFetch(`/admin/brands/${b.id}/toggle`, { method: 'POST', authRole: 'admin' });
      setNotice(`Brand "${b.name}" is now ${b.status === 'ACTIVE' ? 'SUSPENDED (OFF)' : 'ACTIVE (ON)'}`);
      await loadAll();
      if (inspected?.client?.id) openInspector(inspected.client.id);
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
  }

  async function handleRotateBrandKey(b: any) {
    if (!confirm(`Rotate API-KEY for "${b.name}"? The client website .env must be updated with the new API-KEY.`)) return;
    try {
      await apiFetch(`/admin/brands/${b.id}/rotate-key`, { method: 'POST', authRole: 'admin' });
      setNotice(`Rotated API-KEY for "${b.name}".`);
      await loadAll();
      if (inspected?.client?.id) openInspector(inspected.client.id);
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
  }

  async function handleRotateBrandSecret(b: any) {
    if (!confirm(`Regenerate X-SECRET-KEY for "${b.name}"? The client website .env must be updated with the new SECRET-KEY.`)) return;
    try {
      await apiFetch(`/admin/brands/${b.id}/rotate-secret`, { method: 'POST', authRole: 'admin' });
      setNotice(`Regenerated X-SECRET-KEY for "${b.name}".`);
      await loadAll();
      if (inspected?.client?.id) openInspector(inspected.client.id);
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
  }

  async function handleDeleteBrand(b: any) {
    if (!confirm(`Permanently DELETE brand "${b.name}" (${b.domain}) and all its payment numbers?`)) return;
    try {
      await apiFetch(`/admin/brands/${b.id}`, { method: 'DELETE', authRole: 'admin' });
      setNotice(`Deleted brand "${b.name}" permanently.`);
      await loadAll();
      if (inspected?.client?.id) openInspector(inspected.client.id);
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

  async function handleToggleDevice(d: any) {
    try {
      await apiFetch(`/admin/devices/${d.id}/toggle`, { method: 'POST', authRole: 'admin' });
      setNotice(
        d.status === 'ACTIVE'
          ? `Device "${d.name}" turned OFF — app will unlock for re-login.`
          : `Device "${d.name}" turned ON — user can connect again.`,
      );
      await loadAll();
      if (inspected?.client?.id) openInspector(inspected.client.id);
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
  }

  async function handleDeleteDevice(d: any) {
    if (!confirm(`Permanently delete device "${d.name}"? The Android app will stop working immediately.`)) return;
    try {
      await apiFetch(`/admin/devices/${d.id}`, { method: 'DELETE', authRole: 'admin' });
      setNotice(`Deleted device "${d.name}" permanently.`);
      await loadAll();
      if (inspected?.client?.id) openInspector(inspected.client.id);
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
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
    return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-semibold text-slate-500">Loading Owner Control Panel...</div>;
  }

  if (!authed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-sky-50/70 to-blue-100/60 p-4 text-slate-900">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 sm:p-8 shadow-xl shadow-slate-200/70">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BrandLogo size="md" />
              <div>
                <h1 className="text-lg font-black leading-none text-slate-900">{branding.brandName} Owner</h1>
                <p className="text-[11px] font-semibold text-blue-600">Master Control Panel</p>
              </div>
            </div>
            <Link href="/" className="text-xs font-semibold text-slate-500 hover:text-blue-600">Client Portal →</Link>
          </div>

          {loginErr && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {loginErr}
            </div>
          )}

          <form onSubmit={handleOwnerLogin} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">Owner Email</label>
              <input
                type="email"
                required
                placeholder="admin@sorolpay.com"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">Password</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              disabled={loggingIn}
              className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 text-sm font-bold text-white shadow-md shadow-blue-600/20 hover:opacity-95 disabled:opacity-50 transition"
            >
              {loggingIn ? 'Authenticating...' : 'Sign In as Owner'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const onlineDevCount = dash?.stats?.onlineDevices ?? 0;
  const navItems: { id: OwnerTab; label: string; icon: any; badge?: number | string; live?: boolean }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'clients', label: 'Clients Control', icon: Users, badge: users.length },
    { id: 'devices', label: 'SMS Devices', icon: Smartphone, badge: onlineDevCount > 0 ? `${onlineDevCount} Live` : (dash?.stats?.totalDevices ?? 0), live: onlineDevCount > 0 },
    { id: 'keys', label: 'Keys & IPs', icon: Globe, badge: allBrands.length },
    { id: 'gateways', label: 'Gateways & Icons', icon: Zap },
    { id: 'checkout', label: 'Checkout Design', icon: Palette },
    { id: 'webhooks', label: 'Webhook Logs', icon: Activity },
    { id: 'docs', label: 'API Docs', icon: BookOpen },
    { id: 'security', label: 'Owner Security', icon: Lock },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row pb-16 lg:pb-0">
      {/* Mobile Header */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2.5">
          <button onClick={() => setMobileMenuOpen(true)} className="rounded-xl border border-slate-200 p-2 text-slate-700">
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-black text-base text-slate-900">BijliPay <span className="text-blue-600">Owner</span></span>
        </div>
        <button
          onClick={() => { setTab('clients'); setShowCreate(true); }}
          className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs"
        >
          <UserPlus className="h-3.5 w-3.5" /> New Client
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 flex w-72 flex-col bg-white p-5 border-r border-slate-200 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <span className="font-black text-lg text-slate-900">BijliPay <span className="text-blue-600">Owner</span></span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1 text-slate-400"><X className="h-5 w-5" /></button>
            </div>
            <nav className="mt-4 flex-1 space-y-1">
              {navItems.map((n) => (
                <button
                  key={n.id}
                  onClick={() => { setTab(n.id); setMobileMenuOpen(false); }}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                    tab === n.id ? 'bg-blue-50 text-blue-700 border border-blue-200/70' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5"><n.icon className="h-4 w-4" /> {n.label}</span>
                  {n.badge !== undefined && (
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${n.live ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'}`}>
                      {n.badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>
            <button
              onClick={() => { clearToken('admin'); setAuthed(false); }}
              className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" /> Logout
            </button>
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white z-30">
        <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-slate-200 px-5">
          <BrandLogo size="sm" />
          <div>
            <div className="font-black text-base leading-none text-slate-900">{branding.brandName}</div>
            <div className="mt-0.5 text-[11px] font-semibold text-blue-600">Owner Master Panel</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto p-4 space-y-1.5">
          {navItems.map((n) => (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                tab === n.id ? 'bg-blue-50 text-blue-700 border border-blue-200/70' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5"><n.icon className="h-4 w-4" /> {n.label}</span>
              {n.badge !== undefined && (
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${n.live ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'}`}>
                  {n.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="space-y-2 p-4 border-t border-slate-100">
          <Link href="/" className="block rounded-xl bg-slate-100 py-2 text-center text-xs font-bold text-slate-700 hover:bg-slate-200">
            Client Portal →
          </Link>
          <button
            onClick={() => { clearToken('admin'); setAuthed(false); }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" /> Logout
          </button>
        </div>
      </aside>

      {/* Right Column: Sticky Desktop Top Header + Main Content */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-20 hidden lg:flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-6 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            {(() => {
              const activeNav = navItems.find((n) => n.id === tab);
              const ActiveIcon = activeNav?.icon || LayoutDashboard;
              return (
                <>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <ActiveIcon className="h-4 w-4" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black text-slate-900">{activeNav?.label || 'Master Overview'}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> System Live
                    </span>
                  </div>
                </>
              );
            })()}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => { setTab('clients'); setShowCreate(true); }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:opacity-95 transition"
            >
              <UserPlus className="h-3.5 w-3.5" /> New Client
            </button>
            <button
              onClick={() => setTab('docs')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                tab === 'docs'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" /> API Docs
            </button>
            <button
              onClick={() => loadAll()}
              title="Refresh data"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <div className="h-6 w-px bg-slate-200 mx-0.5" />
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 pl-1.5 pr-3 py-1">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 text-white">
                <Shield className="h-3.5 w-3.5" />
              </div>
              <div className="leading-tight">
                <div className="text-xs font-bold text-slate-900">Owner</div>
                <div className="text-[10px] text-slate-500">Super Admin</div>
              </div>
            </div>
            <button
              onClick={() => { clearToken('admin'); setAuthed(false); }}
              title="Logout"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 space-y-6 max-w-full overflow-x-hidden">
        {notice && (
          <div className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            notice.startsWith('Error:') ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}>
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="font-bold">✕</button>
          </div>
        )}

        {tab === 'overview' && dash && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900">Master Overview</h1>
                <p className="text-xs text-slate-500">Real-time control across all clients, brands, wallets & queues</p>
              </div>
              <button
                onClick={() => { setTab('clients'); setShowCreate(true); }}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md shadow-blue-500/20 hover:opacity-95"
              >
                <UserPlus className="h-4 w-4" /> Create Client Account
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {[
                { label: 'Today Volume', val: `৳${dash.stats.todayVolume.toLocaleString()}`, sub: `${dash.stats.todayCount} completed today`, accent: 'text-emerald-600' },
                { label: 'Total Volume', val: `৳${dash.stats.completedVolume.toLocaleString()}`, sub: `${dash.stats.completedCount} total completed`, accent: 'text-blue-600' },
                { label: 'Clients (Active / Off)', val: `${dash.stats.activeUsers} / ${dash.stats.suspendedUsers}`, sub: `${dash.stats.totalUsers} total clients`, accent: 'text-slate-900' },
                { label: 'Brands / Active Wallets', val: `${dash.stats.totalBrands} / ${dash.stats.totalWallets}`, sub: `${dash.stats.onlineDevices ?? 0} / ${dash.stats.totalDevices} Android Online`, accent: 'text-slate-900' },
              ].map((k) => (
                <div key={k.label} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs">
                  <p className="text-[11px] font-semibold text-slate-500">{k.label}</p>
                  <p className={`mt-1.5 text-xl sm:text-2xl font-black ${k.accent}`}>{k.val}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{k.sub}</p>
                </div>
              ))}
            </div>

            {/* Redis BullMQ Monitor */}
            <div className="rounded-2xl border border-blue-200/80 bg-white p-5 shadow-2xs">
              <h2 className="flex items-center gap-2 text-sm font-bold text-blue-700">
                <Activity className="h-4 w-4" /> Redis BullMQ Live Queue Engine
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-4 border border-slate-200/80 text-xs">
                  <p className="font-bold text-slate-900 mb-2">webhook-queue</p>
                  <div className="flex flex-wrap gap-3 text-slate-600">
                    <span>Waiting: <b className="text-slate-900">{dash.queues.webhooks.waiting ?? 0}</b></span>
                    <span>Retry: <b className="text-amber-600">{dash.queues.webhooks.delayed ?? 0}</b></span>
                    <span className="text-emerald-700">Delivered: <b>{dash.queues.webhooks.completed ?? 0}</b></span>
                    <span className="text-red-600">Failed: <b>{dash.queues.webhooks.failed ?? 0}</b></span>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-4 border border-slate-200/80 text-xs">
                  <p className="font-bold text-slate-900 mb-2">sms-ingest-queue</p>
                  <div className="flex flex-wrap gap-3 text-slate-600">
                    <span>Waiting: <b className="text-slate-900">{dash.queues.smsIngest.waiting ?? 0}</b></span>
                    <span>Active: <b className="text-blue-600">{dash.queues.smsIngest.active ?? 0}</b></span>
                    <span className="text-emerald-700">Processed: <b>{dash.queues.smsIngest.completed ?? 0}</b></span>
                    <span className="text-red-600">Failed: <b>{dash.queues.smsIngest.failed ?? 0}</b></span>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Android SMS Devices Control */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Smartphone className="h-4 w-4 text-blue-600" /> Live Android SMS Devices ({dash.stats.onlineDevices ?? 0} Online / {dash.stats.totalDevices})
                  </h3>
                  <p className="text-[11px] text-slate-500">Real-time VPN app connection status — Turn OFF to unlock app for re-login, or Delete to permanently stop</p>
                </div>
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {(dash.liveDevices || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No Android devices registered yet.</p>
                ) : (
                  (dash.liveDevices || []).map((d: any) => (
                    <div key={d.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{d.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">{d.userEmail}</div>
                        </div>
                        {d.status !== 'ACTIVE' ? (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-red-100 border border-red-200 px-2 py-0.5 text-[10px] font-bold text-red-700">
                            OFF (Admin)
                          </span>
                        ) : d.isOnline ? (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Online
                          </span>
                        ) : (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            Offline
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Last ping: <b className="text-slate-600">{timeAgo(d.lastSeenAt)}</b>
                      </div>
                      <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200/70">
                        <button
                          onClick={() => handleToggleDevice(d)}
                          className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                            d.status === 'ACTIVE'
                              ? 'bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100'
                              : 'bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          <Power className="h-3 w-3" /> {d.status === 'ACTIVE' ? 'Turn OFF' : 'Turn ON'}
                        </button>
                        <button
                          onClick={() => handleDeleteDevice(d)}
                          title="Delete Device Permanently"
                          className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Recent Global Transactions */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900">Recent Global Transactions</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Order</th>
                      <th className="px-3 py-2.5">Client / Brand</th>
                      <th className="px-3 py-2.5">Method</th>
                      <th className="px-3 py-2.5">Amount</th>
                      <th className="px-3 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dash.recentTransactions.map((t: any) => (
                      <tr key={t.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-3 font-mono font-bold text-blue-700">{t.transactionId}</td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-slate-900">{t.user?.email}</div>
                          <div className="text-[11px] text-slate-500">
                            {t.brand?.name}
                            {t.session?.agentUsername ? (
                              <span className="ml-1.5 font-semibold text-indigo-700">
                                · @{t.session.agentUsername}{t.session.receiverNumber ? ` (${t.session.receiverNumber})` : ''}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3 py-3 uppercase font-bold text-slate-700">{t.gatewayCode}</td>
                        <td className="px-3 py-3 font-black text-slate-900">৳{t.amount}</td>
                        <td className="px-3 py-3">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${t.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-700' : t.status === 'PENDING' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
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
                <h1 className="text-xl sm:text-2xl font-black text-slate-900">Client Accounts</h1>
                <p className="text-xs text-slate-500">Create client accounts, inspect full overflow, or suspend access in 1 click</p>
              </div>
              <button
                onClick={() => setShowCreate(!showCreate)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95"
              >
                <UserPlus className="h-4 w-4" /> {showCreate ? 'Close Form' : 'Create New Client'}
              </button>
            </div>

            {showCreate && (
              <form onSubmit={handleCreateClient} className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-blue-700">Create Client Credentials</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <input required placeholder="First Name" value={newClient.firstName} onChange={(e) => setNewClient({ ...newClient, firstName: e.target.value })} className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none" />
                  <input required placeholder="Last Name" value={newClient.lastName} onChange={(e) => setNewClient({ ...newClient, lastName: e.target.value })} className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none" />
                  <input required type="email" placeholder="Client Email" value={newClient.email} onChange={(e) => setNewClient({ ...newClient, email: e.target.value })} className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none" />
                  <input required minLength={6} placeholder="Password (min 6 chars)" value={newClient.password} onChange={(e) => setNewClient({ ...newClient, password: e.target.value })} className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none" />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input placeholder="Phone (optional)" value={newClient.phone} onChange={(e) => setNewClient({ ...newClient, phone: e.target.value })} className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none" />
                  <input placeholder="Initial Brand Name (optional)" value={newClient.brandName} onChange={(e) => setNewClient({ ...newClient, brandName: e.target.value })} className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none" />
                  <input placeholder="Initial Domain (e.g. site.com)" value={newClient.brandDomain} onChange={(e) => setNewClient({ ...newClient, brandDomain: e.target.value })} className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none" />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input placeholder="Initial VPS IP Whitelist (optional, e.g. 13.140.68.149)" value={newClient.initialIp} onChange={(e) => setNewClient({ ...newClient, initialIp: e.target.value })} className="flex-1 min-w-[220px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-mono focus:bg-white focus:border-blue-600 focus:outline-none" />
                  <button disabled={creating} className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                    {creating ? 'Creating...' : 'Create Client'}
                  </button>
                </div>
              </form>
            )}

            {createdCreds && (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50/90 p-5 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-emerald-900">Ready to Send — Client Login Credentials</h3>
                    <p className="text-xs text-emerald-700">Copy login link, email &amp; password together in 1 click</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copy(formatClientBundle(createdCreds.email, createdCreds.password), 'created-bundle')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                    >
                      {copiedId === 'created-bundle' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedId === 'created-bundle' ? 'Copied All!' : 'Copy Link + Email + Pass'}
                    </button>
                    <button onClick={() => setCreatedCreds(null)} className="rounded-xl bg-white/80 p-1.5 text-emerald-800 hover:bg-white">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-3 text-xs">
                  <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Login Link</div>
                    <div className="font-mono font-bold text-slate-900 truncate">
                      {typeof window !== 'undefined' ? window.location.origin : 'https://bijliplay.online'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Email</div>
                    <div className="font-mono font-bold text-blue-700 truncate">{createdCreds.email}</div>
                  </div>
                  <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Password</div>
                    <div className="font-mono font-bold text-slate-900 truncate">{createdCreds.password}</div>
                  </div>
                </div>
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              {users.map((u) => (
                <div key={u.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900 text-base">{u.firstName} {u.lastName}</h3>
                        <p className="text-xs text-blue-600 font-mono font-medium">{u.email}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${u.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-red-100 text-red-700 border border-red-200'}`}>
                        {u.status}
                      </span>
                    </div>

                    {/* Saved Login Credentials Strip (Link + Email + Password 1-Click Copy) */}
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/90 p-3 text-[11px] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-500">LOGIN CREDENTIALS</span>
                        <button
                          type="button"
                          onClick={() => copy(formatClientBundle(u.email, u.savedPassword), `cred-${u.id}`)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-slate-800"
                        >
                          {copiedId === `cred-${u.id}` ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                          {copiedId === `cred-${u.id}` ? 'Copied!' : 'Copy Link + Email + Pass'}
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-slate-700">
                        <span className="truncate">
                          Pass:{' '}
                          <b className="text-slate-900">
                            {u.savedPassword
                              ? revealedIds[`pw-${u.id}`]
                                ? u.savedPassword
                                : '••••••••'
                              : '(reset password once to save)'}
                          </b>
                        </span>
                        {u.savedPassword && (
                          <button
                            type="button"
                            onClick={() => toggleReveal(`pw-${u.id}`)}
                            className="inline-flex items-center gap-1 text-[10px] font-sans font-bold text-blue-600 hover:underline"
                          >
                            {revealedIds[`pw-${u.id}`] ? <><EyeOff className="h-3 w-3" /> Hide</> : <><Eye className="h-3 w-3" /> Show</>}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-5 gap-2 text-center text-[11px]">
                      <div className="rounded-xl bg-emerald-50/70 p-2 border border-emerald-100"><div className="font-black text-emerald-700">৳{(u.completedVolume ?? 0).toLocaleString()}</div><div className="text-emerald-600">Volume</div></div>
                      <div className="rounded-xl bg-slate-50 p-2 border border-slate-100"><div className="font-black text-slate-900">{u._count.brands}</div><div className="text-slate-500">Brands</div></div>
                      <div className="rounded-xl bg-slate-50 p-2 border border-slate-100"><div className="font-black text-slate-900">{u._count.walletSettings}</div><div className="text-slate-500">Numbers</div></div>
                      <div className="rounded-xl bg-slate-50 p-2 border border-slate-100">
                        <div className="font-black text-slate-900">{u._count.devices}</div>
                        <div className={`text-[10px] font-bold ${(u.onlineDevices ?? 0) > 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
                          {(u.onlineDevices ?? 0) > 0 ? `● ${u.onlineDevices} Online` : 'App Keys'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2 border border-slate-100"><div className="font-black text-slate-900">{u._count.transactions}</div><div className="text-slate-500">Tx</div></div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                    <button
                      onClick={() => openInspector(u.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
                    >
                      <Eye className="h-3.5 w-3.5" /> Full Overflow
                    </button>
                    <button
                      onClick={() => toggleClientStatus(u)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
                        u.status === 'ACTIVE' ? 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100' : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" /> {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </button>
                    <button
                      onClick={() => { setResetTarget({ id: u.id, email: u.email }); setResetPass(''); }}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Password
                    </button>
                    <button
                      onClick={() => handleDeleteClient(u)}
                      className="inline-flex items-center rounded-xl border border-red-200 bg-white px-2.5 py-2 text-xs text-red-600 hover:bg-red-50"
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

        {tab === 'keys' && (() => {
          const q = brandSearch.trim().toLowerCase();
          const filtered = allBrands.filter((b) => {
            if (!q) return true;
            return (
              b.name?.toLowerCase().includes(q) ||
              b.domain?.toLowerCase().includes(q) ||
              b.user?.email?.toLowerCase().includes(q) ||
              b.apiKey?.toLowerCase().includes(q) ||
              (b.allowedIps || []).some((ip: string) => ip.toLowerCase().includes(q))
            );
          });
          const readyCount = allBrands.filter((b) => b.apiState === 'ACTIVE_READY').length;
          const blockedCount = allBrands.filter((b) => b.apiState === 'NO_IP_BLOCKED').length;
          const offCount = allBrands.filter((b) => b.apiState === 'SUSPENDED').length;

          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900">All Secret Keys &amp; VPS IP Whitelist</h1>
                  <p className="text-xs text-slate-500">Monitor every client brand, API key, secret key, whitelisted VPS IP, and active/blocked status</p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    value={brandSearch}
                    onChange={(e) => setBrandSearch(e.target.value)}
                    placeholder="Search client, brand, domain or IP..."
                    className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-[11px] font-semibold text-slate-500">Total Brands</div>
                  <div className="mt-1 text-2xl font-black text-slate-900">{allBrands.length}</div>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="text-[11px] font-semibold text-emerald-700">Active &amp; Ready</div>
                  <div className="mt-1 text-2xl font-black text-emerald-700">{readyCount}</div>
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                  <div className="text-[11px] font-semibold text-amber-800">No IP (Blocked)</div>
                  <div className="mt-1 text-2xl font-black text-amber-700">{blockedCount}</div>
                </div>
                <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4">
                  <div className="text-[11px] font-semibold text-red-700">Off / Suspended</div>
                  <div className="mt-1 text-2xl font-black text-red-700">{offCount}</div>
                </div>
              </div>

              <div className="space-y-4">
                {filtered.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                    No matching brands or keys found.
                  </div>
                ) : (
                  filtered.map((b) => {
                    const secReveal = Boolean(revealedIds[`gsec-${b.id}`]);
                    const activeWallets = (b.walletSettings || []).filter((w: any) => w.isActive).length;
                    return (
                      <div key={b.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3.5 text-xs">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-black text-slate-900">{b.name}</h3>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">{b.domain}</span>
                              {b.apiState === 'ACTIVE_READY' && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> ACTIVE &amp; READY
                                </span>
                              )}
                              {b.apiState === 'NO_IP_BLOCKED' && (
                                <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                                  NO VPS IP (API BLOCKED)
                                </span>
                              )}
                              {b.apiState === 'SUSPENDED' && (
                                <span className="rounded-full bg-red-100 border border-red-200 px-2.5 py-0.5 text-[10px] font-bold text-red-700">
                                  OFF / SUSPENDED
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[11px] text-slate-500">
                              Client: <b className="text-blue-600 font-mono">{b.user?.email}</b> ({b.user?.status}) · {b._count?.transactions ?? 0} Tx · {activeWallets}/{(b.walletSettings || []).length} Active Numbers
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleBrand(b)}
                              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                                b.status === 'ACTIVE'
                                  ? 'bg-red-50 border border-red-200 text-red-700 hover:bg-red-100'
                                  : 'bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              <Power className="h-3.5 w-3.5" /> {b.status === 'ACTIVE' ? 'Turn OFF' : 'Turn ON'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBrand(b)}
                              title="Delete Brand Permanently"
                              className="inline-flex items-center rounded-xl border border-red-200 bg-white p-2 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid gap-2.5 lg:grid-cols-2">
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-[10px] font-bold uppercase text-slate-400">
                                <span>API-KEY</span>
                                <button type="button" onClick={() => handleRotateBrandKey(b)} className="text-blue-600 hover:underline normal-case">
                                  Rotate
                                </button>
                              </div>
                              <div className="font-mono font-bold text-slate-900 truncate">{b.apiKey}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => copy(b.apiKey, `gapi-${b.id}`)}
                              className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                            >
                              {copiedId === `gapi-${b.id}` ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />} Copy
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-400">
                                <span>X-SECRET-KEY</span>
                                {b.secretKey ? (
                                  <span className="rounded bg-emerald-100 px-1.5 text-[9px] text-emerald-700">ACTIVE</span>
                                ) : (
                                  <span className="rounded bg-red-100 px-1.5 text-[9px] text-red-700">MISSING</span>
                                )}
                                <button type="button" onClick={() => handleRotateBrandSecret(b)} className="text-blue-600 hover:underline normal-case ml-1">
                                  {b.secretKey ? 'Regenerate' : 'Generate'}
                                </button>
                              </div>
                              <div className="font-mono font-bold text-slate-900 truncate">
                                {b.secretKey ? (secReveal ? b.secretKey : '••••••••••••••••••••••••••••') : 'Not generated'}
                              </div>
                            </div>
                            {b.secretKey && (
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => toggleReveal(`gsec-${b.id}`)}
                                  className="rounded-lg bg-white border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
                                  title={secReveal ? 'Hide Secret' : 'Show Secret'}
                                >
                                  {secReveal ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => copy(b.secretKey, `gsec-${b.id}`)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                                >
                                  {copiedId === `gsec-${b.id}` ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />} Copy
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="font-bold text-slate-500">Whitelisted VPS IPs ({(b.allowedIps || []).length}):</span>
                          {(b.allowedIps || []).length > 0 ? (
                            b.allowedIps.map((ip: string) => (
                              <span
                                key={ip}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 font-mono font-bold ${
                                  b.apiState === 'ACTIVE_READY'
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                    : 'bg-slate-100 border-slate-300 text-slate-600 line-through'
                                }`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${b.apiState === 'ACTIVE_READY' ? 'bg-emerald-500' : 'bg-red-400'}`} />
                                {ip}
                              </span>
                            ))
                          ) : (
                            <span className="rounded-lg bg-red-50 border border-red-200 px-2.5 py-0.5 font-bold text-red-700">
                              None — API requests rejected until client adds VPS IP
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}

        {tab === 'devices' && dash && (() => {
          const allDevs: any[] = dash.liveDevices || [];
          const onlineCount = allDevs.filter((d) => d.isOnline).length;
          const adminOffCount = allDevs.filter((d) => d.status !== 'ACTIVE').length;
          const offlineCount = allDevs.length - onlineCount - adminOffCount;
          const smsFeed: any[] = dash.recentSmsLogs || [];

          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900">Live Android SMS Devices</h1>
                  <p className="text-xs text-slate-500">Real-time phone VPN connection status &amp; incoming MFS SMS stream</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> Auto-refresh every 10s
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-[11px] font-semibold text-slate-500">Total Phones</div>
                  <div className="mt-1 text-2xl font-black text-slate-900">{allDevs.length}</div>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="text-[11px] font-semibold text-emerald-700">Online (Connected)</div>
                  <div className="mt-1 text-2xl font-black text-emerald-700">{onlineCount}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-[11px] font-semibold text-slate-600">Offline</div>
                  <div className="mt-1 text-2xl font-black text-slate-700">{Math.max(0, offlineCount)}</div>
                </div>
                <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4">
                  <div className="text-[11px] font-semibold text-red-700">OFF (Admin)</div>
                  <div className="mt-1 text-2xl font-black text-red-700">{adminOffCount}</div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {allDevs.length === 0 ? (
                  <div className="md:col-span-2 lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                    No Android SMS devices registered yet.
                  </div>
                ) : (
                  allDevs.map((d) => (
                    <div
                      key={d.id}
                      className={`rounded-2xl border p-4 shadow-2xs space-y-3 text-xs ${
                        d.status !== 'ACTIVE'
                          ? 'border-red-200 bg-red-50/30'
                          : d.isOnline
                            ? 'border-emerald-300 bg-emerald-50/30'
                            : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Smartphone className={`h-4 w-4 shrink-0 ${d.isOnline ? 'text-emerald-600' : 'text-slate-400'}`} />
                            <span className="text-sm font-black text-slate-900 truncate">{d.name}</span>
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-blue-600 truncate">{d.userEmail}</div>
                        </div>
                        {d.status !== 'ACTIVE' ? (
                          <span className="shrink-0 rounded-full bg-red-100 border border-red-200 px-2.5 py-0.5 text-[10px] font-bold text-red-700">
                            OFF (Admin)
                          </span>
                        ) : d.isOnline ? (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> ONLINE
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                            OFFLINE
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                        <span className="font-mono text-[11px] text-slate-600 truncate">{d.deviceKey}</span>
                        <button
                          type="button"
                          onClick={() => copy(d.deviceKey, `dkey-${d.id}`)}
                          className="shrink-0 text-slate-600 hover:text-slate-900"
                          title="Copy Device Key"
                        >
                          {copiedId === `dkey-${d.id}` ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>Last ping: <b className={d.isOnline ? 'text-emerald-700' : 'text-slate-700'}>{timeAgo(d.lastSeenAt)}</b></span>
                        {d.lastSeenAt && <span className="text-[10px] text-slate-400">{new Date(d.lastSeenAt).toLocaleTimeString()}</span>}
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70">
                        <button
                          type="button"
                          onClick={() => handleToggleDevice(d)}
                          className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-bold ${
                            d.status === 'ACTIVE'
                              ? 'bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100'
                              : 'bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" /> {d.status === 'ACTIVE' ? 'Turn OFF' : 'Turn ON'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDevice(d)}
                          title="Delete Device Permanently"
                          className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-white px-3 py-2 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Live Incoming MFS SMS Feed */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <h2 className="text-sm font-black text-slate-900">Recent Incoming MFS SMS Stream ({smsFeed.length})</h2>
                <p className="text-[11px] text-slate-500">Every payment SMS forwarded from connected Android phones</p>
                <div className="mt-3 space-y-2 text-xs max-h-96 overflow-y-auto">
                  {smsFeed.length === 0 ? (
                    <p className="text-slate-500 py-4 text-center">No payment SMS forwarded yet.</p>
                  ) : (
                    smsFeed.map((s) => (
                      <div key={s.id} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 font-bold">
                            <span className="rounded-md bg-blue-100 px-2 py-0.5 uppercase text-[10px] text-blue-800">{s.detectedMethod || s.address}</span>
                            <span className="font-mono text-slate-900">TrxID: {s.parsedTrxId || '-'}</span>
                            <span className="text-emerald-700">৳{s.parsedAmount ?? '?'}</span>
                            <span className="text-slate-400 font-normal">· {s.user?.email}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-slate-400">{timeAgo(s.createdAt)}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${s.status === 'MATCHED' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                              {s.status}
                            </span>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-600 break-words">{s.rawMessage}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {tab === 'gateways' && (
          <OwnerGatewaysManager
            gateways={gateways}
            onUpdated={loadAll}
            onNotice={setNotice}
            onOpenDesign={() => setTab('checkout')}
          />
        )}

        {tab === 'checkout' && (
          <OwnerCheckoutCustomizer
            gateways={gateways}
            initialDesign={checkoutDesign}
            onSaved={(saved) => setCheckoutDesign(saved)}
            onNotice={setNotice}
            onOpenGateways={() => setTab('gateways')}
          />
        )}

        {tab === 'webhooks' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h2 className="text-base font-black text-slate-900">Global Webhook Delivery Logs</h2>
            <div className="mt-4 space-y-2 text-xs">
              {webhooks.length === 0 ? (
                <p className="text-slate-500">No webhook deliveries yet.</p>
              ) : (
                webhooks.map((w) => (
                  <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3 border border-slate-200/80">
                    <div>
                      <span className="font-bold text-slate-900">{w.event}</span> · <span className="font-semibold text-blue-600">{w.session?.brand?.name}</span> · <span className="text-slate-500 break-all">{w.url}</span>
                      {w.lastError && <div className="mt-1 text-red-600">{w.lastError}</div>}
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 font-bold ${w.status === 'DELIVERED' ? 'bg-emerald-100 text-emerald-700' : w.status === 'FAILED' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                      {w.status} ({w.attempts}x)
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'docs' && <ApiDocsPanel mode="owner" />}

        {tab === 'security' && (
          <form onSubmit={handleChangeOwnerPassword} className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4">
            <h2 className="text-base font-black text-slate-900">Change Owner Password</h2>
            <input type="password" required placeholder="Current Password" value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none" />
            <input type="password" required minLength={6} placeholder="New Password (min 6 chars)" value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none" />
            <button className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700">Update Password</button>
          </form>
        )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white py-2 lg:hidden">
        {([
          ['overview', 'Home', LayoutDashboard],
          ['clients', 'Clients', Users],
          ['keys', 'Keys/IPs', Globe],
          ['gateways', 'Icons', Zap],
          ['checkout', 'Design', Palette],
        ] as [OwnerTab, string, any][]).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-bold ${
              tab === id ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* Reset Client Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form onSubmit={handleResetClientPassword} className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Reset Client Password</h3>
              <button type="button" onClick={() => setResetTarget(null)} className="text-slate-400"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-xs text-blue-600 font-mono font-medium">{resetTarget.email}</p>
            <input required minLength={6} placeholder="Enter new password" value={resetPass} onChange={(e) => setResetPass(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-blue-600 focus:outline-none" />
            <button className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700">Save New Password</button>
          </form>
        </div>
      )}

      {/* Full Client Overflow Inspector Modal */}
      {(inspected || inspectLoading) && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-xs sm:p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl space-y-5">
            {inspectLoading ? (
              <div className="py-12 text-center text-sm text-slate-500">Loading full client overflow...</div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-lg font-black text-slate-900">{inspected.client.firstName} {inspected.client.lastName}</h3>
                    <p className="text-xs text-blue-600 font-mono">{inspected.client.email} · {inspected.client.status}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleClientStatus(inspected.client)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-bold text-white ${inspected.client.status === 'ACTIVE' ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}
                    >
                      {inspected.client.status === 'ACTIVE' ? 'Suspend Account' : 'Activate Account'}
                    </button>
                    <button onClick={() => setInspected(null)} className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"><X className="h-4 w-4" /></button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-200/70"><div className="text-emerald-700 font-semibold">Today Vol</div><div className="mt-1 text-lg font-black text-emerald-700">৳{inspected.stats.todayVolume}</div></div>
                  <div className="rounded-xl bg-blue-50 p-3 border border-blue-200/70"><div className="text-blue-700 font-semibold">Total Vol</div><div className="mt-1 text-lg font-black text-blue-700">৳{inspected.stats.totalVolume}</div></div>
                  <div className="rounded-xl bg-slate-50 p-3 border border-slate-200"><div className="text-slate-500 font-semibold">Brands</div><div className="mt-1 text-lg font-black text-slate-900">{inspected.brands.length}</div></div>
                  <div className="rounded-xl bg-slate-50 p-3 border border-slate-200"><div className="text-slate-500 font-semibold">Devices</div><div className="mt-1 text-lg font-black text-slate-900">{inspected.devices.length}</div></div>
                </div>

                <div className="space-y-3">
                  <h4 className="flex items-center gap-2 text-xs font-bold uppercase text-blue-700"><Globe className="h-4 w-4" /> Brands, Secret Keys, VPS IPs &amp; Payment Numbers</h4>
                  {inspected.brands.map((b: any) => {
                    const secVisible = Boolean(revealedIds[`isec-${b.id}`]);
                    const brandActive = b.status === 'ACTIVE' && inspected.client.status === 'ACTIVE';
                    return (
                      <div key={b.id} className="rounded-2xl bg-slate-50 p-4 border border-slate-200 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900">{b.name} <span className="text-slate-500">({b.domain})</span></span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${brandActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                              {b.status}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleBrand(b)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                                b.status === 'ACTIVE' ? 'bg-red-50 border border-red-200 text-red-700' : 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                              }`}
                            >
                              <Power className="h-3 w-3" /> {b.status === 'ACTIVE' ? 'Turn OFF' : 'Turn ON'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRotateBrandKey(b)}
                              className="rounded-lg border border-blue-200 bg-white px-2 py-1 text-[10px] font-bold text-blue-700 hover:bg-blue-50"
                            >
                              Rotate API
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRotateBrandSecret(b)}
                              className="rounded-lg border border-blue-200 bg-white px-2 py-1 text-[10px] font-bold text-blue-700 hover:bg-blue-50"
                            >
                              Regen Secret
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBrand(b)}
                              title="Delete Brand"
                              className="rounded-lg border border-red-200 bg-white p-1 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button onClick={() => copy(b.apiKey, `iapi-${b.id}`)} className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-800">
                            {copiedId === `iapi-${b.id}` ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />} API: {b.apiKey}
                          </button>
                          {b.secretKey && (
                            <div className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-800">
                              <span>SEC: {secVisible ? b.secretKey : '••••••••••••'}</span>
                              <button type="button" onClick={() => toggleReveal(`isec-${b.id}`)} className="text-blue-600 ml-1">
                                {secVisible ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                              </button>
                              <button type="button" onClick={() => copy(b.secretKey, `isec-${b.id}`)} className="text-slate-600 ml-0.5">
                                {copiedId === `isec-${b.id}` ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-slate-500 font-semibold">VPS IPs:</span>
                          {b.allowedIps?.length > 0 ? b.allowedIps.map((ip: string) => (
                            <span key={ip} className={`rounded-md border px-2 py-0.5 font-mono font-bold ${brandActive ? 'bg-emerald-100 border-emerald-300 text-emerald-800' : 'bg-slate-200 border-slate-300 text-slate-600 line-through'}`}>{ip}</span>
                          )) : <span className="text-red-600 font-bold">No IP whitelisted (API Blocked)</span>}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Wallet className="h-3.5 w-3.5 text-slate-400" />
                          {b.walletSettings?.length > 0 ? b.walletSettings.map((w: any) => (
                            <span key={w.id} className={`rounded-md px-2 py-0.5 border ${w.isActive ? 'bg-white border-slate-300 text-slate-800' : 'bg-red-50 border-red-200 text-red-500 line-through'}`}>
                              <b className="uppercase">{w.gatewayCode}</b> ({w.accountType}): {w.accountValue}
                            </span>
                          )) : <span className="text-slate-500">No numbers added</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200 space-y-2 text-xs">
                    <h4 className="flex items-center gap-1.5 font-bold text-slate-800"><Smartphone className="h-4 w-4 text-blue-600" /> Connected Agent App Keys &amp; Accounting ({inspected.devices.length})</h4>
                    {inspected.devices.length === 0 ? <p className="text-slate-500">None</p> : inspected.devices.map((d: any) => (
                      <div key={d.id} className="rounded-lg bg-white p-2.5 border border-slate-200 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900">{d.agentUsername || d.name}</span>
                            {d.agentLayer && (
                              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">{d.agentLayer}</span>
                            )}
                          </div>
                          {d.status !== 'ACTIVE' ? (
                            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">Turned OFF</span>
                          ) : d.isOnline ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Online
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">Offline</span>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-emerald-700">৳{(d.completedVolume || 0).toLocaleString()}</span>
                          <span className="text-slate-500">{d.completedCount || 0} completed tx</span>
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 break-all">{d.deviceKey}</div>
                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            onClick={() => handleToggleDevice(d)}
                            className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold ${
                              d.status === 'ACTIVE'
                                ? 'bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100'
                                : 'bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            <Power className="h-3 w-3" /> {d.status === 'ACTIVE' ? 'Turn OFF' : 'Turn ON'}
                          </button>
                          <button
                            onClick={() => handleDeleteDevice(d)}
                            className="rounded-lg border border-red-200 px-2 py-1 text-red-600 hover:bg-red-50"
                            title="Delete Device"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200 space-y-2 text-xs max-h-64 overflow-y-auto">
                    <h4 className="font-bold text-slate-800">Recent SMS Pool ({inspected.smsLogs.length})</h4>
                    {inspected.smsLogs.length === 0 ? <p className="text-slate-500">No SMS received</p> : inspected.smsLogs.map((s: any) => (
                      <div key={s.id} className="rounded-lg bg-white p-2 border border-slate-200">
                        <div className="flex justify-between font-bold">
                          <span className="uppercase text-blue-700">{s.detectedMethod || s.address} · {s.parsedTrxId || '-'} · ৳{s.parsedAmount ?? '?'}</span>
                          <span className={s.status === 'MATCHED' ? 'text-emerald-600' : 'text-amber-600'}>{s.status}</span>
                        </div>
                        {s.device && <div className="text-[10px] text-indigo-700">Phone: {s.device.agentUsername || s.device.name}</div>}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent Client Transactions Ledger */}
                {(inspected.transactions || []).length > 0 && (
                  <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200 space-y-2 text-xs">
                    <h4 className="font-bold text-slate-800">Recent Client Transactions ({inspected.transactions.length})</h4>
                    <div className="overflow-x-auto max-h-60 overflow-y-auto">
                      <table className="w-full text-left text-[11px]">
                        <thead className="border-b border-slate-200 text-slate-500 uppercase">
                          <tr>
                            <th className="py-1.5 pr-2">Order</th>
                            <th className="py-1.5 pr-2">Agent / Number</th>
                            <th className="py-1.5 pr-2">Method</th>
                            <th className="py-1.5 pr-2">TrxID</th>
                            <th className="py-1.5 pr-2">Amount</th>
                            <th className="py-1.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70">
                          {inspected.transactions.map((t: any) => (
                            <tr key={t.id}>
                              <td className="py-1.5 pr-2 font-mono font-bold text-slate-800">{t.transactionId}</td>
                              <td className="py-1.5 pr-2">
                                {t.session?.agentUsername ? (
                                  <span className="font-semibold text-indigo-700">@{t.session.agentUsername}</span>
                                ) : (
                                  <span className="text-slate-500">Direct</span>
                                )}
                                {t.session?.receiverNumber && <span className="ml-1 font-mono text-slate-600">({t.session.receiverNumber})</span>}
                              </td>
                              <td className="py-1.5 pr-2 uppercase font-bold">{t.gatewayCode}</td>
                              <td className="py-1.5 pr-2 font-mono">{t.externalTrxId || '-'}</td>
                              <td className="py-1.5 pr-2 font-black text-slate-900">৳{t.amount}</td>
                              <td className="py-1.5">
                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${t.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-700' : t.status === 'PENDING' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
                                  {t.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
