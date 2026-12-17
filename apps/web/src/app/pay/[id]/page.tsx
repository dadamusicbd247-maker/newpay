'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, Copy, CreditCard, ShieldCheck, Smartphone, AlertCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';

export default function CheckoutPage() {
  const params = useParams<{ id: string }>();
  const [session, setSession] = useState<any>(null);
  const [selected, setSelected] = useState<any>(null);
  const [trxId, setTrxId] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ status: string; message: string; redirectUrl: string } | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    apiFetch(`/api/checkout/${params.id}`)
      .then((data) => {
        setSession(data);
        if (data.wallets?.length > 0) setSelected(data.wallets[0]);
      })
      .catch((err) => setError(err.message));
  }, [params?.id]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ status: string; message: string; redirectUrl: string }>(`/api/checkout/${params.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          gatewayCode: selected.gatewayCode,
          category: selected.category,
          trxId,
        }),
      });
      setResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function copyNumber(val: string) {
    navigator.clipboard.writeText(val);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (!session && !error) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm font-semibold text-slate-600">Loading secure checkout...</div>;
  }

  if (error && !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-lg border border-slate-200">
          <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">Checkout Unavailable</h1>
          <p className="mt-1 text-sm text-slate-600">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 via-cyan-50/40 to-blue-50 p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        {/* Top Banner */}
        <div className="bg-slate-950 px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">SorolPay Secure Checkout</p>
              <h1 className="mt-0.5 text-xl font-black">{session.brand.name}</h1>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Total Payable</p>
              <p className="text-2xl font-black text-cyan-300">৳{session.totalAmount}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-400 border-t border-slate-800 pt-2.5">
            <span>Order: <code className="text-slate-200">{session.transactionId}</code></span>
            <span>{session.customerName}</span>
          </div>
        </div>

        <div className="p-6">
          {result || session.status === 'COMPLETED' ? (
            <div className="py-6 text-center">
              <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
              <h2 className="mt-3 text-xl font-black text-slate-900">
                {result?.status === 'pending' ? 'Submitted for Review' : 'Payment Verified!'}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {result?.message || 'This order has already been paid and confirmed.'}
              </p>
              <a
                href={result?.redirectUrl || session.successUrl}
                className="mt-6 inline-block rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white hover:bg-slate-800"
              >
                Return to Merchant →
              </a>
            </div>
          ) : (
            <>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">1. Select Payment Method</p>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                {session.wallets.map((w: any) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => { setSelected(w); setError(''); }}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left transition ${
                      selected?.id === w.id
                        ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white font-bold text-xs" style={{ backgroundColor: w.accentColor }}>
                      {w.category === 'bank' ? <CreditCard className="h-4 w-4" /> : <Smartphone className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-slate-900">{w.gatewayName}</div>
                      <div className="text-[11px] capitalize text-slate-500">{w.accountType}</div>
                    </div>
                  </button>
                ))}
              </div>

              {selected && (
                <form onSubmit={onSubmit} className="mt-5 space-y-4">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-semibold text-slate-500">
                      2. Send exactly <span className="font-bold text-slate-900">৳{session.totalAmount}</span> to this {selected.gatewayName} ({selected.accountType}) account:
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 border border-slate-200">
                      <span className="font-mono text-sm font-bold text-slate-900 break-all">{selected.accountValue}</span>
                      <button
                        type="button"
                        onClick={() => copyNumber(selected.accountValue)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                    {selected.instructions && (
                      <p className="mt-2 text-xs text-slate-600">{selected.instructions}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                      3. Enter {selected.category === 'bank' ? 'Bank Reference / Slip ID' : 'Transaction ID (TrxID)'}
                    </label>
                    <input
                      required
                      minLength={6}
                      placeholder={selected.category === 'bank' ? 'e.g. BANKREF98231' : 'e.g. BKS9X4K2M1'}
                      value={trxId}
                      onChange={(e) => setTrxId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 font-mono text-sm uppercase focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  {error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                      {error}
                    </div>
                  )}

                  <div className="flex gap-2.5">
                    <a href={session.cancelUrl} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                      Cancel
                    </a>
                    <button
                      disabled={submitting}
                      className="flex-1 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 text-sm font-bold text-white shadow-md hover:opacity-95 disabled:opacity-50"
                    >
                      {submitting ? 'Verifying via PostgreSQL...' : 'Verify Payment'}
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Protected by PostgreSQL Atomic Lock & BullMQ Webhook Engine
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
