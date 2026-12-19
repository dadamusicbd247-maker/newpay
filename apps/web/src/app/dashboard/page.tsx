'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Store,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, clearToken, getToken } from '@/lib/api';
import ApiDocsPanel from '@/components/ApiDocsPanel';
import { BrandLogo, useSiteBranding } from '@/components/BrandLogo';
import LayerManagerPanel, { SubLayerData } from '@/components/LayerManagerPanel';

type Tab = 'overview' | 'brands' | 'layers' | 'wallets' | 'devices' | 'transactions' | 'docs' | 'security';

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

export default function ClientDashboardPage() {
  const router = useRouter();
  const branding = useSiteBranding();
  const [tab, setTab] = useState<Tab>('overview');
  const [mobileMenu, setMobileMenu] = useState(false);

  const [dash, setDash] = useState<any>(null);
  const [brands, setBrands] = useState<any[]>([]);
  const [layerData, setLayerData] = useState<SubLayerData | null>(null);
  const [devices, setDevices] = useState<any[]>([]);
  const [smsLogs, setSmsLogs] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [bankProofs, setBankProofs] = useState<any[]>([]);
  const [notice, setNotice] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});

  // Forms
  const [brandForm, setBrandForm] = useState({ name: '', domain: '', initialIp: '' });
  const [ipInputs, setIpInputs] = useState<Record<string, string>>({});
  const [walletForm, setWalletForm] = useState({ brandId: '', gatewayCode: 'bkash', accountType: 'personal', accountValue: '', instructions: '' });
  const [deviceName, setDeviceName] = useState('');
  const [testAmount, setTestAmount] = useState('100');
  const [testBrandId, setTestBrandId] = useState('');
  const [testPayUrl, setTestPayUrl] = useState('');
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });

  const loadAll = useCallback(async () => {
    try {
      const [d, b, lyr, dev, sms, tx, bp] = await Promise.all([
        apiFetch('/merchant/dashboard', { authRole: 'merchant' }),
        apiFetch('/merchant/brands', { authRole: 'merchant' }),
        apiFetch<SubLayerData>('/merchant/layers', { authRole: 'merchant' }).catch(() => null),
        apiFetch('/merchant/devices', { authRole: 'merchant' }),
        apiFetch('/merchant/sms-logs', { authRole: 'merchant' }),
        apiFetch('/merchant/transactions', { authRole: 'merchant' }),
        apiFetch('/merchant/bank-proofs', { authRole: 'merchant' }),
      ]);
      setDash(d);
      setBrands(b);
      setLayerData(lyr);
      setDevices(dev);
      setSmsLogs(sms);
      setTransactions(tx);
      setBankProofs(bp);
      if (b.length > 0) {
        setTestBrandId((prev) => prev || b[0].id);
        setWalletForm((prev) => ({ ...prev, brandId: prev.brandId || b[0].id }));
      }
    } catch {
      clearToken('merchant');
      router.replace('/');
    }
  }, [router]);

  useEffect(() => {
    if (!getToken('merchant')) {
      router.replace('/');
      return;
    }
    loadAll();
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
  }, [loadAll, router]);

  function copy(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1500);
  }

  async function runAction(fn: () => Promise<void>, successMsg?: string) {
    try {
      await fn();
      if (successMsg) setNotice(successMsg);
      await loadAll();
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
  }

  async function handleTestPayment() {
    const bId = testBrandId || brands[0]?.id;
    if (!bId) return setNotice('Create a brand first!');
    try {
      const res = await apiFetch<{ payment_url: string; transaction_id: string }>('/merchant/test-payment', {
        method: 'POST',
        authRole: 'merchant',
        body: JSON.stringify({ brandId: bId, amount: Number(testAmount) || 100, originUrl: window.location.origin }),
      });
      setTestPayUrl(res.payment_url);
      setNotice(`Test checkout ready! Order: ${res.transaction_id}`);
    } catch (err: any) {
      setNotice(`Error: ${err.message}`);
    }
  }

  if (!dash) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-semibold text-slate-500">Loading Client Portal...</div>;
  }

  const userLayer: string = dash.user.layer || 'OWNER';
  const isWebsiteOwner = userLayer === 'OWNER';
  const canCreateSubLayer = Boolean(dash.user.nextChildLayer);
  const subLayerNavLabel =
    dash.user.nextChildLayer === 'ADMIN'
      ? 'Admins'
      : dash.user.nextChildLayer === 'SUPER_AGENT'
        ? 'Super Agents'
        : dash.user.nextChildLayer === 'MASTER_AGENT'
          ? 'Master Agents'
          : 'Sub-Layers';

  const navItems: { id: Tab; label: string; icon: any; count?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    ...(isWebsiteOwner ? [{ id: 'brands' as Tab, label: 'Brands & Security', icon: Store, count: brands.length }] : []),
    ...(canCreateSubLayer ? [{ id: 'layers' as Tab, label: subLayerNavLabel, icon: Layers, count: layerData?.directChildren?.length ?? dash.stats?.directChildCount ?? 0 }] : []),
    { id: 'wallets', label: 'Payment Numbers', icon: Wallet },
    { id: 'devices', label: 'Android SMS', icon: Smartphone, count: devices.length },
    { id: 'transactions', label: 'Transactions', icon: Zap, count: transactions.length },
    ...(isWebsiteOwner ? [{ id: 'docs' as Tab, label: 'API Docs', icon: BookOpen }] : []),
    { id: 'security', label: 'Password', icon: Lock },
  ];

  const allWallets = brands.flatMap((b) => (b.walletSettings || []).map((w: any) => ({ ...w, brandName: b.name })));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row pb-16 lg:pb-0">
      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2.5">
          <button onClick={() => setMobileMenu(true)} className="rounded-xl border border-slate-200 p-2 text-slate-700">
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2 font-black text-base">
            <BrandLogo size="sm" />
            {branding.brandName}
          </div>
        </div>
        <button
          onClick={() => { clearToken('merchant'); router.replace('/'); }}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700"
        >
          <LogOut className="h-3.5 w-3.5" /> Exit
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenu && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenu(false)} />
          <div className="relative z-10 flex w-72 flex-col bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <div className="font-black text-lg text-slate-900">BijliPay Client</div>
                <div className="text-[11px] text-slate-500">{dash.user.email}</div>
              </div>
              <button onClick={() => setMobileMenu(false)} className="p-1 text-slate-400"><X className="h-5 w-5" /></button>
            </div>
            <nav className="mt-4 flex-1 space-y-1">
              {navItems.map((n) => (
                <button
                  key={n.id}
                  onClick={() => { setTab(n.id); setMobileMenu(false); }}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                    tab === n.id ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5"><n.icon className="h-4 w-4" /> {n.label}</span>
                  {n.count !== undefined && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold">{n.count}</span>}
                </button>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white z-30">
        <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-slate-200 px-5">
          <BrandLogo size="sm" />
          <div className="min-w-0">
            <div className="font-black text-base leading-none text-slate-900">{branding.brandName}</div>
            <div className="mt-0.5 truncate text-[11px] font-semibold text-blue-600">{dash.user.layerLabel || 'Client Portal'}</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto p-4 space-y-1">
          {navItems.map((n) => (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                tab === n.id ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5"><n.icon className="h-4 w-4" /> {n.label}</span>
              {n.count !== undefined && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">{n.count}</span>}
            </button>
          ))}
        </nav>
        <div className="border-t border-slate-100 p-4">
          <button
            onClick={() => { clearToken('merchant'); router.replace('/'); }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" /> Sign Out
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
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-slate-900">{activeNav?.label || 'Dashboard'}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                        {dash.user.layerLabel || 'Website Owner'}
                      </span>
                      {dash.user.agentCode && (
                        <button
                          type="button"
                          onClick={() => copy(dash.user.agentCode, 'my-agent-code')}
                          className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 hover:bg-slate-200"
                          title="Copy your Agent Code"
                        >
                          Code: {dash.user.agentCode}
                          {copiedId === 'my-agent-code' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                        </button>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Active
                      </span>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="/bijlipay-sms.apk"
              download
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
            >
              <Download className="h-3.5 w-3.5 text-blue-600" /> SMS App
            </a>
            {isWebsiteOwner && (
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
            )}
            <button
              onClick={() => loadAll()}
              title="Refresh data"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <div className="h-6 w-px bg-slate-200 mx-0.5" />
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 pl-1.5 pr-3 py-1">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 text-xs font-black text-white uppercase">
                {(dash.user.firstName || dash.user.email || 'U').slice(0, 1)}
              </div>
              <div className="leading-tight">
                <div className="text-xs font-bold text-slate-900">{dash.user.firstName}</div>
                <div className="text-[10px] text-slate-500 max-w-[140px] truncate">{dash.user.email}</div>
              </div>
            </div>
            <button
              onClick={() => { clearToken('merchant'); router.replace('/'); }}
              title="Sign Out"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Main Area */}
        <main className="flex-1 p-4 sm:p-6 max-w-full overflow-x-hidden space-y-5">
        {notice && (
          <div className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            notice.startsWith('Error:') ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}>
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="font-bold">✕</button>
          </div>
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900">Welcome, {dash.user.firstName}</h1>
              <p className="text-xs text-slate-500">Manage your brands, VPS IP whitelist, secret keys, and payment numbers</p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {[
                { label: 'Total Volume', val: `৳${dash.stats.totalVolume.toLocaleString()}` },
                { label: 'Completed Tx', val: dash.stats.completedCount },
                { label: 'Pending Tx', val: dash.stats.pendingCount },
                { label: 'SMS in Pool', val: dash.stats.unmatchedSms },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs">
                  <p className="text-[11px] font-semibold text-slate-500">{s.label}</p>
                  <p className="mt-1 text-xl sm:text-2xl font-black text-slate-900">{s.val}</p>
                </div>
              ))}
            </div>

            {/* Quick Test Checkout */}
            <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-sky-50 to-blue-50 p-5 sm:p-6 shadow-2xs">
              <h2 className="text-base font-black text-slate-900">Quick Checkout Tester</h2>
              <p className="mt-1 text-xs text-slate-600">Generate a live checkout link for any of your brands without leaving the dashboard.</p>
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <select value={testBrandId} onChange={(e) => setTestBrandId(e.target.value)} className="rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs sm:text-sm text-slate-900">
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <input type="number" value={testAmount} onChange={(e) => setTestAmount(e.target.value)} className="w-28 rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs sm:text-sm text-slate-900" />
                <button onClick={handleTestPayment} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-xs hover:opacity-95">
                  <Send className="h-3.5 w-3.5" /> Create Link
                </button>
                {testPayUrl && (
                  <a href={testPayUrl} target="_blank" className="inline-flex items-center gap-1.5 rounded-xl border border-blue-300 bg-white px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50">
                    Open Checkout <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>

            {/* Recent Webhooks */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900">Recent Webhook Deliveries</h3>
              {dash.recentWebhooks.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">No webhooks delivered yet.</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {dash.recentWebhooks.map((w: any) => (
                    <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs">
                      <div className="min-w-0">
                        <span className="font-bold text-slate-800">{w.event}</span>
                        <div className="truncate text-[11px] text-slate-500">{w.url} ({w.attempts} tries)</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 font-bold ${w.status === 'DELIVERED' ? 'bg-emerald-100 text-emerald-700' : w.status === 'FAILED' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                          {w.status}
                        </span>
                        <button
                          onClick={() => runAction(() => apiFetch(`/merchant/webhooks/${w.id}/resend`, { method: 'POST', authRole: 'merchant' }), 'Webhook re-queued!')}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          <RefreshCw className="h-3 w-3" /> Resend
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* BRANDS, SECRET KEYS & MANDATORY VPS IP WHITELIST */}
        {tab === 'brands' && (
          <div className="space-y-5">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900">Brands, Secret Keys & VPS IP Whitelist</h1>
              <p className="text-xs text-slate-500">Create brands, generate Secret Keys, and whitelist your VPS IP (mandatory for API access)</p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await apiFetch('/merchant/brands', { method: 'POST', authRole: 'merchant', body: JSON.stringify(brandForm) });
                  setBrandForm({ name: '', domain: '', initialIp: '' });
                }, 'New Brand created with API-KEY & Secret Key!');
              }}
              className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
            >
              <h3 className="flex items-center gap-2 text-sm font-bold"><Plus className="h-4 w-4 text-blue-600" /> Create New Brand</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <input required placeholder="Brand Name (e.g. AkSpin)" value={brandForm.name} onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })} className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
                <input required placeholder="Domain (e.g. akspin.com)" value={brandForm.domain} onChange={(e) => setBrandForm({ ...brandForm, domain: e.target.value })} className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
                <input placeholder="VPS IP (e.g. 13.140.68.149)" value={brandForm.initialIp} onChange={(e) => setBrandForm({ ...brandForm, initialIp: e.target.value })} className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono" />
              </div>
              <button className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800">
                Create Brand
              </button>
            </form>

            <div className="space-y-4">
              {brands.map((b) => {
                const secretShown = Boolean(revealedSecrets[b.id]);
                const hasIps = Array.isArray(b.allowedIps) && b.allowedIps.length > 0;
                return (
                  <div key={b.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-black text-slate-900">{b.name}</h3>
                        <p className="text-xs text-slate-500">{b.domain} · {b.currency}</p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-500">
                        <Lock className="h-3 w-3" /> Keys Locked (Admin Managed)
                      </span>
                    </div>

                    {/* API Key & Secret Key (Read-Only + Copy for Client; Rotate/Delete is Admin-Only) */}
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                          <span>API-KEY (Header: API-KEY)</span>
                          <span className="text-[10px] font-semibold text-emerald-700">Active</span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <code className="truncate font-mono text-xs font-bold text-slate-900">{b.apiKey}</code>
                          <button onClick={() => copy(b.apiKey, `api-${b.id}`)} className="shrink-0 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white">
                            {copiedId === `api-${b.id}` ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                          <span>SECRET-KEY (Header: X-SECRET-KEY)</span>
                          <span className="text-[10px] font-semibold text-emerald-700">Active</span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <code className="truncate font-mono text-xs font-bold text-slate-900">
                            {b.secretKey ? (secretShown ? b.secretKey : '••••••••••••••••••••••••') : 'Contact Owner'}
                          </code>
                          {b.secretKey && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button onClick={() => setRevealedSecrets((p) => ({ ...p, [b.id]: !p[b.id] }))} className="rounded-lg border border-slate-300 bg-white p-1 text-slate-600">
                                {secretShown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                              <button onClick={() => copy(b.secretKey, `sec-${b.id}`)} className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white">
                                {copiedId === `sec-${b.id}` ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Mandatory VPS IP Whitelist */}
                    <div className={`rounded-xl border p-4 ${hasIps ? 'border-emerald-200 bg-emerald-50/40' : 'border-amber-300 bg-amber-50'}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          {hasIps ? <ShieldCheck className="h-4 w-4 text-emerald-600" /> : <AlertTriangle className="h-4 w-4 text-amber-600" />}
                          Mandatory VPS IP Whitelist
                        </span>
                        <span className={`text-[11px] font-bold ${hasIps ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {hasIps ? `${b.allowedIps.length} IP(s) allowed` : 'Required: Add at least 1 VPS IP to activate API'}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {(b.allowedIps || []).map((ip: string) => (
                          <span key={ip} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-800">
                            {ip}
                            <button
                              onClick={() => runAction(() => apiFetch(`/merchant/brands/${b.id}/ips`, { method: 'DELETE', authRole: 'merchant', body: JSON.stringify({ ip }) }), `Removed IP ${ip}`)}
                              className="text-red-500 hover:text-red-700"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const ip = (ipInputs[b.id] || '').trim();
                          if (!ip) return;
                          runAction(async () => {
                            await apiFetch(`/merchant/brands/${b.id}/ips`, { method: 'POST', authRole: 'merchant', body: JSON.stringify({ ip }) });
                            setIpInputs((p) => ({ ...p, [b.id]: '' }));
                          }, `Whitelisted VPS IP ${ip}`);
                        }}
                        className="mt-3 flex gap-2"
                      >
                        <input
                          placeholder="Add VPS IPv4 (e.g. 13.140.68.149)"
                          value={ipInputs[b.id] || ''}
                          onChange={(e) => setIpInputs((p) => ({ ...p, [b.id]: e.target.value }))}
                          className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
                        />
                        <button className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800">
                          + Add IP
                        </button>
                      </form>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* PAYMENT NUMBERS (WALLETS) */}
        {tab === 'wallets' && (
          <div className="grid gap-5 lg:grid-cols-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const targetBrand = walletForm.brandId || brands[0]?.id;
                if (!targetBrand) return setNotice('Create a brand first!');
                runAction(async () => {
                  await apiFetch(`/merchant/brands/${targetBrand}/wallets`, {
                    method: 'POST',
                    authRole: 'merchant',
                    body: JSON.stringify({
                      gatewayCode: walletForm.gatewayCode,
                      category: walletForm.gatewayCode === 'bank' ? 'bank' : 'mobile',
                      accountType: walletForm.gatewayCode === 'bank' ? 'bank' : walletForm.accountType,
                      accountValue: walletForm.accountValue,
                      instructions: walletForm.instructions || undefined,
                      isActive: true,
                    }),
                  });
                  setWalletForm((p) => ({ ...p, accountValue: '', instructions: '' }));
                }, 'Payment number saved!');
              }}
              className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 h-fit"
            >
              <h2 className="flex items-center gap-2 text-sm font-black"><Wallet className="h-4 w-4 text-emerald-600" /> Add / Update Payment Number</h2>
              <select value={walletForm.brandId || brands[0]?.id || ''} onChange={(e) => setWalletForm({ ...walletForm, brandId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm">
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={walletForm.gatewayCode} onChange={(e) => setWalletForm({ ...walletForm, gatewayCode: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm">
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="rocket">Rocket</option>
                  <option value="upay">Upay</option>
                  <option value="cellfin">CellFin</option>
                  <option value="bank">Bank</option>
                </select>
                <select value={walletForm.accountType} onChange={(e) => setWalletForm({ ...walletForm, accountType: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm">
                  <option value="personal">Personal</option>
                  <option value="agent">Agent</option>
                  <option value="merchant">Merchant</option>
                </select>
              </div>
              <input required placeholder="Phone or Bank Account (e.g. 017XXXXXXXX)" value={walletForm.accountValue} onChange={(e) => setWalletForm({ ...walletForm, accountValue: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono" />
              <input placeholder="Customer Note (e.g. Send Money করুন)" value={walletForm.instructions} onChange={(e) => setWalletForm({ ...walletForm, instructions: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
              <button className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">Save Number</button>
            </form>

            <div className="lg:col-span-2 space-y-3">
              <h2 className="text-base font-black text-slate-900">Active & Saved Numbers ({allWallets.length})</h2>
              {allWallets.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No payment numbers added yet.</div>
              ) : (
                allWallets.map((w: any) => (
                  <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-slate-900 px-2 py-0.5 text-[11px] font-black uppercase text-white">{w.gatewayCode}</span>
                        <span className="text-xs font-semibold capitalize text-slate-500">{w.accountType}</span>
                        <span className="text-xs text-blue-600 font-semibold">• {w.brandName}</span>
                      </div>
                      <div className="mt-1 font-mono text-sm font-black text-slate-900">{w.accountValue}</div>
                      {w.instructions && <div className="text-xs text-slate-500">{w.instructions}</div>}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => runAction(() => apiFetch(`/merchant/wallets/${w.id}/toggle`, { method: 'PATCH', authRole: 'merchant' }), 'Wallet status updated!')}
                        className="p-1"
                        title="Toggle ON/OFF"
                      >
                        {w.isActive ? <ToggleRight className="h-7 w-7 text-emerald-500" /> : <ToggleLeft className="h-7 w-7 text-slate-400" />}
                      </button>
                      <button
                        onClick={() => runAction(() => apiFetch(`/merchant/wallets/${w.id}`, { method: 'DELETE', authRole: 'merchant' }), 'Wallet deleted!')}
                        className="rounded-xl border border-red-200 p-2 text-red-600 hover:bg-red-50"
                        title="Delete Number"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ANDROID SMS & DEVICES */}
        {tab === 'devices' && (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-200 bg-cyan-50 p-4">
                <div>
                  <h3 className="text-sm font-black text-slate-900">BijliPay Android SMS App</h3>
                  <p className="text-xs text-slate-600">Install on your phone for automatic bKash/Nagad/Rocket SMS verification.</p>
                </div>
                <a href="/bijlipay-sms.apk" download="bijlipay-sms.apk" className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800">
                  <Smartphone className="h-4 w-4" /> Download APK
                </a>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(async () => {
                    await apiFetch('/merchant/devices', { method: 'POST', authRole: 'merchant', body: JSON.stringify({ name: deviceName }) });
                    setDeviceName('');
                  }, 'Device key created!');
                }}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <h3 className="text-sm font-bold">Register Android Phone</h3>
                <div className="flex gap-2">
                  <input required placeholder="Phone Name (e.g. Tecno / Samsung)" value={deviceName} onChange={(e) => setDeviceName(e.target.value)} className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  <button className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white">Add</button>
                </div>
              </form>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
                <h4 className="text-xs font-bold uppercase text-slate-500">Connected Devices</h4>
                {devices.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs border border-slate-100">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900">{d.name}</span>
                        {d.status !== 'ACTIVE' ? (
                          <span className="rounded-full bg-red-100 border border-red-200 px-2 py-0.5 text-[10px] font-bold text-red-700">Turned OFF by Admin</span>
                        ) : d.isOnline ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Connected (Online)
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">Disconnected (Offline)</span>
                        )}
                      </div>
                      <div className="mt-1 font-mono text-slate-600 break-all">{d.deviceKey}</div>
                      <div className="text-[11px] text-slate-400">
                        Email: {d.userEmail} · Last ping: <b className={d.isOnline ? 'text-emerald-600' : 'text-slate-600'}>{timeAgo(d.lastSeenAt)}</b>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button onClick={() => copy(d.userEmail, `email-${d.id}`)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-800 hover:bg-slate-100">
                        {copiedId === `email-${d.id}` ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />} Copy Email
                      </button>
                      <button onClick={() => copy(d.deviceKey, d.id)} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 font-bold text-white hover:bg-slate-800">
                        {copiedId === d.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />} Copy Key
                      </button>
                      <button onClick={() => runAction(() => apiFetch(`/merchant/devices/${d.id}`, { method: 'DELETE', authRole: 'merchant' }), 'Device removed.')} className="rounded-lg border border-red-200 p-1.5 text-red-500">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5 max-h-[540px] overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase text-slate-500">Verified Received SMS Pool ({smsLogs.length})</h4>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                    <ShieldCheck className="h-3 w-3" /> Official MFS Only
                  </span>
                </div>
                {smsLogs.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    No official payment SMS received yet. Connect your Android SMS app to auto-sync bKash, Nagad, Rocket &amp; Upay deposits.
                  </p>
                ) : (
                  smsLogs.map((s) => (
                    <div key={s.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                      <div className="flex justify-between font-bold">
                        <span className="uppercase">{s.detectedMethod || s.address} · {s.parsedTrxId || '-'} · ৳{s.parsedAmount ?? '?'}</span>
                        <span className={s.status === 'MATCHED' ? 'text-emerald-600' : 'text-amber-600'}>{s.status}</span>
                      </div>
                      <p className="mt-1 text-slate-600">{s.rawMessage}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TRANSACTIONS & BANK PROOFS */}
        {tab === 'transactions' && (
          <div className="space-y-5">
            {bankProofs.filter((bp) => bp.status === 'PENDING').length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2.5">
                <h3 className="text-sm font-bold text-amber-900">Pending Bank Proofs</h3>
                {bankProofs.filter((bp) => bp.status === 'PENDING').map((bp) => (
                  <div key={bp.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 text-xs border border-amber-200">
                    <div>
                      <b>{bp.brand?.name}</b> · ৳{Number(bp.session?.amount)} · Ref: <code>{bp.referenceNo}</code>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => runAction(() => apiFetch(`/merchant/bank-proofs/${bp.id}/review`, { method: 'POST', authRole: 'merchant', body: JSON.stringify({ approve: true }) }), 'Bank deposit approved!')} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white">Approve</button>
                      <button onClick={() => runAction(() => apiFetch(`/merchant/bank-proofs/${bp.id}/review`, { method: 'POST', authRole: 'merchant', body: JSON.stringify({ approve: false }) }), 'Bank deposit rejected.')} className="rounded-lg bg-red-600 px-3 py-1.5 font-bold text-white">Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Brand</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">TrxID</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No transactions yet.</td></tr>
                  ) : (
                    transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-3 font-mono font-bold">{t.transactionId}</td>
                        <td className="px-4 py-3">{t.brand?.name}</td>
                        <td className="px-4 py-3 uppercase font-semibold">{t.gatewayCode}</td>
                        <td className="px-4 py-3 font-mono">{t.externalTrxId || '-'}</td>
                        <td className="px-4 py-3 font-bold">৳{Number(t.amount)}</td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2.5 py-0.5 font-bold ${t.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-700' : t.status === 'PENDING' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
                            {t.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CHAIN LAYERS (OWNER -> ADMIN -> SUPER AGENT -> MASTER AGENT) */}
        {tab === 'layers' && canCreateSubLayer && layerData && (
          <LayerManagerPanel
            data={layerData}
            onRefresh={loadAll}
            onNotice={setNotice}
          />
        )}

        {/* LIVE API DOCS (Website Owner Only) */}
        {tab === 'docs' && isWebsiteOwner && <ApiDocsPanel brands={brands} mode="client" />}

        {/* CHANGE PASSWORD */}
        {tab === 'security' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(async () => {
                await apiFetch('/auth/change-password', { method: 'POST', authRole: 'merchant', body: JSON.stringify(pwForm) });
                setPwForm({ currentPassword: '', newPassword: '' });
              }, 'Password updated!');
            }}
            className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <h2 className="text-base font-black">Change Account Password</h2>
            <input type="password" required placeholder="Current Password" value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
            <input type="password" required minLength={6} placeholder="New Password (min 6 chars)" value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
            <button className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800">Update Password</button>
          </form>
        )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white py-2 lg:hidden">
        {([
          ['overview', 'Home', LayoutDashboard],
          ...(isWebsiteOwner
            ? [['brands', 'Brands', Store] as [Tab, string, any]]
            : canCreateSubLayer
              ? [['layers', subLayerNavLabel.split(' ')[0], Layers] as [Tab, string, any]]
              : []),
          ...(isWebsiteOwner && canCreateSubLayer ? [['layers', 'Admins', Layers] as [Tab, string, any]] : []),
          ['wallets', 'Numbers', Wallet],
          ['devices', 'SMS App', Smartphone],
          ['transactions', 'Tx', Zap],
        ] as [Tab, string, any][]).slice(0, 5).map(([id, label, Icon]) => (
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
    </div>
  );
}
