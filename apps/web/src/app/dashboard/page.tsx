'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Copy, ExternalLink, LogOut, Plus, RefreshCw, Send, Smartphone, Store, Wallet } from 'lucide-react';
import { API_URL, apiFetch, clearToken, getToken } from '@/lib/api';

type Tab = 'overview' | 'brands' | 'devices' | 'transactions' | 'bank';

export default function MerchantDashboardPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('overview');
  const [dash, setDash] = useState<any>(null);
  const [brands, setBrands] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [smsLogs, setSmsLogs] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [bankProofs, setBankProofs] = useState<any[]>([]);
  const [notice, setNotice] = useState('');
  const [copiedId, setCopiedId] = useState('');

  // Quick Forms
  const [brandForm, setBrandForm] = useState({ name: '', domain: '' });
  const [walletForm, setWalletForm] = useState({ brandId: '', gatewayCode: 'bkash', category: 'mobile', accountType: 'personal', accountValue: '', instructions: '' });
  const [deviceName, setDeviceName] = useState('');
  const [smsForm, setSmsForm] = useState({ address: 'bKash', message: 'You have received Tk 500.00 from 01712345678. TrxID DEMO998877 at 18/12/2026.' });
  const [testPayUrl, setTestPayUrl] = useState('');
  const [testAmount, setTestAmount] = useState('500');

  const loadAll = useCallback(async () => {
    try {
      const [d, b, dev, sms, tx, bp] = await Promise.all([
        apiFetch('/merchant/dashboard', { authRole: 'merchant' }),
        apiFetch('/merchant/brands', { authRole: 'merchant' }),
        apiFetch('/merchant/devices', { authRole: 'merchant' }),
        apiFetch('/merchant/sms-logs', { authRole: 'merchant' }),
        apiFetch('/merchant/transactions', { authRole: 'merchant' }),
        apiFetch('/merchant/bank-proofs', { authRole: 'merchant' }),
      ]);
      setDash(d);
      setBrands(b);
      setDevices(dev);
      setSmsLogs(sms);
      setTransactions(tx);
      setBankProofs(bp);
    } catch {
      clearToken('merchant');
      router.push('/sign-in');
    }
  }, [router]);

  useEffect(() => {
    if (!getToken('merchant')) {
      router.push('/sign-in');
      return;
    }
    loadAll();
  }, [loadAll, router]);

  function copy(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1500);
  }

  async function createTestPayment() {
    const firstBrand = brands[0];
    if (!firstBrand) return setNotice('Create a brand first!');
    const res = await fetch(`${API_URL}/api/payment/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'API-KEY': firstBrand.apiKey },
      body: JSON.stringify({
        cus_name: 'Test Customer',
        cus_email: 'customer@example.com',
        amount: Number(testAmount) || 500,
        success_url: `${window.location.origin}/dashboard?paid=1`,
        cancel_url: `${window.location.origin}/dashboard?cancel=1`,
      }),
    }).then((r) => r.json());
    if (res.payment_url) {
      setTestPayUrl(res.payment_url);
      setNotice(`Payment link generated! Order: ${res.transaction_id}`);
    } else {
      setNotice(res.message || 'Failed to create payment');
    }
  }

  async function handleCreateBrand(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/merchant/brands', { method: 'POST', authRole: 'merchant', body: JSON.stringify(brandForm) });
    setBrandForm({ name: '', domain: '' });
    setNotice('Brand created!');
    loadAll();
  }

  async function handleSaveWallet(e: React.FormEvent) {
    e.preventDefault();
    const targetBrandId = walletForm.brandId || brands[0]?.id;
    if (!targetBrandId) return setNotice('Create a brand first!');
    await apiFetch(`/merchant/brands/${targetBrandId}/wallets`, {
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
    setWalletForm({ ...walletForm, accountValue: '', instructions: '' });
    setNotice('Wallet number saved!');
    loadAll();
  }

  async function handleAddDevice(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/merchant/devices', { method: 'POST', authRole: 'merchant', body: JSON.stringify({ name: deviceName }) });
    setDeviceName('');
    setNotice('Device key generated!');
    loadAll();
  }

  async function handleAddSms(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/merchant/sms-logs', { method: 'POST', authRole: 'merchant', body: JSON.stringify(smsForm) });
    setNotice('SMS added & parsed into PostgreSQL!');
    loadAll();
  }

  async function handleReviewBank(id: string, approve: boolean) {
    await apiFetch(`/merchant/bank-proofs/${id}/review`, { method: 'POST', authRole: 'merchant', body: JSON.stringify({ approve }) });
    setNotice(approve ? 'Bank payment approved & webhook queued!' : 'Bank payment rejected.');
    loadAll();
  }

  async function handleResendWebhook(id: string) {
    await apiFetch(`/merchant/webhooks/${id}/resend`, { method: 'POST', authRole: 'merchant' });
    setNotice('Webhook re-queued in Redis BullMQ!');
    loadAll();
  }

  if (!dash) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading Merchant Portal...</div>;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Link href="/" className="font-black text-lg text-slate-900">SorolPay <span className="text-cyan-600">Merchant</span></Link>
            <span className="hidden sm:inline rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              Balance: ৳{dash.user.balance}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 hidden sm:inline">{dash.user.email}</span>
            <button onClick={() => { clearToken('merchant'); router.push('/sign-in'); }} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4">
          {([
            ['overview', 'Overview'],
            ['brands', `Brands & Wallets (${brands.length})`],
            ['devices', `Devices & SMS (${smsLogs.length})`],
            ['transactions', `Transactions (${transactions.length})`],
            ['bank', `Bank Proofs (${bankProofs.length})`],
          ] as [Tab, string][]).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`border-b-2 px-4 py-2.5 text-xs font-bold whitespace-nowrap ${
                tab === key ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4 space-y-5">
        {notice && (
          <div className="flex items-center justify-between rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-800">
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="text-xs font-bold">✕</button>
          </div>
        )}

        {tab === 'overview' && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Total Volume', val: `৳${dash.stats.totalVolume}` },
                { label: 'Completed Payments', val: dash.stats.completedCount },
                { label: 'Pending Payments', val: dash.stats.pendingCount },
                { label: 'Unmatched SMS in Pool', val: dash.stats.unmatchedSms },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <p className="text-xs font-semibold text-slate-500">{s.label}</p>
                  <p className="mt-1.5 text-2xl font-black text-slate-900">{s.val}</p>
                </div>
              ))}
            </div>

            {/* Instant Demo Checkout Tester */}
            <div className="rounded-2xl border border-cyan-200 bg-gradient-to-r from-slate-950 to-slate-900 p-6 text-white">
              <h2 className="text-base font-bold">Quick Test: Create Live Checkout Payment Link</h2>
              <p className="mt-1 text-xs text-slate-300">
                Calls <code className="text-cyan-300">POST /api/payment/create</code> using your first Brand API-KEY. Add a matching SMS in the <b>Devices & SMS</b> tab to test instant atomic verification!
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <input
                  type="number"
                  value={testAmount}
                  onChange={(e) => setTestAmount(e.target.value)}
                  className="w-32 rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white"
                  placeholder="Amount"
                />
                <button onClick={createTestPayment} className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-cyan-300">
                  <Send className="h-4 w-4" /> Generate Checkout Link
                </button>
                {testPayUrl && (
                  <a href={testPayUrl} target="_blank" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2 text-xs font-bold text-cyan-200 hover:bg-white/20">
                    Open Checkout <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>

            {/* Recent Webhooks */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900">Recent BullMQ Webhook Deliveries</h3>
              {dash.recentWebhooks.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">No webhooks queued yet.</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {dash.recentWebhooks.map((w: any) => (
                    <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs">
                      <div>
                        <span className="font-bold text-slate-800">{w.event}</span> · <span className="text-slate-500">{w.url}</span>
                        <span className="ml-2 text-slate-400">Attempts: {w.attempts}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 font-bold ${w.status === 'DELIVERED' ? 'bg-emerald-100 text-emerald-700' : w.status === 'FAILED' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                          {w.status}
                        </span>
                        <button onClick={() => handleResendWebhook(w.id)} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white">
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

        {tab === 'brands' && (
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="space-y-4 h-fit">
              <form onSubmit={handleCreateBrand} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold"><Store className="h-4 w-4 text-blue-600" /> Add New Brand</h3>
                <input required placeholder="Brand Name" value={brandForm.name} onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input required placeholder="Domain (e.g. akspin.com)" value={brandForm.domain} onChange={(e) => setBrandForm({ ...brandForm, domain: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <button className="w-full inline-flex justify-center items-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white">
                  <Plus className="h-4 w-4" /> Create Brand
                </button>
              </form>

              <form onSubmit={handleSaveWallet} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold"><Wallet className="h-4 w-4 text-emerald-600" /> Add / Update Payment Number</h3>
                <select value={walletForm.brandId || brands[0]?.id || ''} onChange={(e) => setWalletForm({ ...walletForm, brandId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select value={walletForm.gatewayCode} onChange={(e) => setWalletForm({ ...walletForm, gatewayCode: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="bkash">bKash</option>
                    <option value="nagad">Nagad</option>
                    <option value="rocket">Rocket</option>
                    <option value="upay">Upay</option>
                    <option value="bank">Bank</option>
                  </select>
                  <select value={walletForm.accountType} onChange={(e) => setWalletForm({ ...walletForm, accountType: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="personal">Personal</option>
                    <option value="agent">Agent</option>
                    <option value="merchant">Merchant</option>
                  </select>
                </div>
                <input required placeholder="Phone / Bank Account (e.g. 017XXXXXXXX)" value={walletForm.accountValue} onChange={(e) => setWalletForm({ ...walletForm, accountValue: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Note (e.g. Send Money করুন)" value={walletForm.instructions} onChange={(e) => setWalletForm({ ...walletForm, instructions: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <button className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">
                  Save Wallet Number
                </button>
              </form>
            </div>
            <div className="lg:col-span-2 space-y-3">
              {brands.map((b) => (
                <div key={b.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-slate-900">{b.name}</h4>
                      <p className="text-xs text-slate-500">{b.domain} · {b.currency}</p>
                    </div>
                    <button onClick={() => copy(b.apiKey, b.id)} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 font-mono text-xs font-bold text-slate-800 hover:bg-slate-200">
                      {copiedId === b.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />} {b.apiKey}
                    </button>
                  </div>
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <p className="text-xs font-bold text-slate-500 mb-2 flex items-center gap-1.5"><Wallet className="h-3.5 w-3.5" /> Active Wallets</p>
                    <div className="flex flex-wrap gap-2">
                      {b.walletSettings?.map((w: any) => (
                        <span key={w.id} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs">
                          <b className="uppercase">{w.gatewayCode}</b> ({w.accountType}): {w.accountValue}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'devices' && (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-200 bg-cyan-50/70 p-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">BijliPay Android SMS App</h3>
                  <p className="text-xs text-slate-600">Download & install on your Android phone for automatic bKash/Nagad/Rocket SMS sync.</p>
                </div>
                <a
                  href="/bijlipay-sms.apk"
                  download="bijlipay-sms.apk"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  <Smartphone className="h-3.5 w-3.5" /> Download APK
                </a>
              </div>
              <form onSubmit={handleAddDevice} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold"><Smartphone className="h-4 w-4 text-blue-600" /> Register Android SMS Device</h3>
                <div className="flex gap-2">
                  <input required placeholder="Phone Name (e.g. Samsung A15)" value={deviceName} onChange={(e) => setDeviceName(e.target.value)} className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <button className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white">Add</button>
                </div>
              </form>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
                <h4 className="text-xs font-bold uppercase text-slate-500">Connected Devices</h4>
                {devices.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                    <div>
                      <div className="font-bold text-slate-900">{d.name}</div>
                      <div className="font-mono text-slate-600">{d.deviceKey}</div>
                      <div className="text-[11px] text-slate-400">Email: {d.userEmail}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copy(d.deviceKey, d.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 font-bold text-white hover:bg-slate-800"
                    >
                      {copiedId === d.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />} Copy Key
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <form onSubmit={handleAddSms} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold">Manual SMS Simulator (Instant Test)</h3>
                <input required value={smsForm.address} onChange={(e) => setSmsForm({ ...smsForm, address: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="Sender (bKash / Nagad / Rocket)" />
                <textarea required rows={3} value={smsForm.message} onChange={(e) => setSmsForm({ ...smsForm, message: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <button className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700">Inject & Parse SMS</button>
              </form>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2 max-h-80 overflow-y-auto">
                <h4 className="text-xs font-bold uppercase text-slate-500">Stored SMS Pool</h4>
                {smsLogs.map((s) => (
                  <div key={s.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div className="flex justify-between">
                      <span className="font-bold uppercase text-slate-800">{s.detectedMethod || s.address} · TrxID: {s.parsedTrxId || 'N/A'} · ৳{s.parsedAmount ?? '?'}</span>
                      <span className={`font-bold ${s.status === 'MATCHED' ? 'text-emerald-600' : 'text-amber-600'}`}>{s.status}</span>
                    </div>
                    <p className="mt-1 text-slate-600">{s.rawMessage}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'transactions' && (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Brand</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">TrxID</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((t) => (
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
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'bank' && (
          <div className="space-y-3">
            {bankProofs.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No bank transfer proofs submitted yet.</div>
            ) : (
              bankProofs.map((bp) => (
                <div key={bp.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm">
                  <div>
                    <div className="font-bold">{bp.brand?.name} · ৳{Number(bp.session?.amount)}</div>
                    <div className="text-xs text-slate-500">Order: {bp.session?.transactionId} · Ref: <code>{bp.referenceNo}</code></div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold">{bp.status}</span>
                    {bp.status === 'PENDING' && (
                      <>
                        <button onClick={() => handleReviewBank(bp.id, true)} className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white">Approve</button>
                        <button onClick={() => handleReviewBank(bp.id, false)} className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white">Reject</button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
