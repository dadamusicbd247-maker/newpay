'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Lock, Mail, ShieldCheck, Smartphone, Zap } from 'lucide-react';
import { apiFetch, getToken, setToken } from '@/lib/api';

export default function ClientPortalLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (getToken('merchant')) {
      router.replace('/dashboard');
    }
  }, [router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setToken(res.accessToken, 'merchant');
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-sky-50/70 to-blue-100/50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-md shadow-blue-500/20">
            <Zap className="h-5 w-5 fill-current" />
          </div>
          <div>
            <div className="text-lg font-black tracking-tight leading-none text-slate-900">BijliPay</div>
            <div className="text-[11px] text-blue-600 font-semibold">Client Payment Portal</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/docs"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            API Docs
          </Link>
          <Link
            href="/owner"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600" /> Owner Panel
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-8 px-4 py-8 lg:flex-row lg:gap-14">
        <div className="max-w-md text-center lg:text-left">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3 py-1 text-[11px] font-bold text-blue-700 shadow-2xs">
            <ShieldCheck className="h-3.5 w-3.5" /> API-KEY + Secret Key + Mandatory VPS IP
          </span>
          <h1 className="mt-4 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl leading-tight">
            Fast Automated Gateway for Your Business
          </h1>
          <p className="mt-3 text-sm text-slate-600 leading-relaxed">
            Sign in with the account credentials provided by your Owner to manage your Brands, Secret Keys, VPS IP Whitelist, MFS Payment Numbers, and live Android SMS auto-verification.
          </p>
          <div className="mt-6 grid grid-cols-2 gap-3 text-left">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <Zap className="h-4 w-4 text-blue-600" />
              <div className="mt-2 text-xs font-bold text-slate-900">Instant Verification</div>
              <div className="text-[11px] text-slate-500">PostgreSQL atomic lock & Redis BullMQ webhooks</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <Smartphone className="h-4 w-4 text-emerald-600" />
              <div className="mt-2 text-xs font-bold text-slate-900">Android SMS Sync</div>
              <div className="text-[11px] text-slate-500">bKash, Nagad, Rocket & Upay auto-match</div>
            </div>
          </div>
        </div>

        {/* Login Card */}
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 text-slate-900 shadow-xl shadow-slate-200/70">
          <h2 className="text-2xl font-black text-slate-900">Client Sign In</h2>
          <p className="mt-1 text-xs text-slate-500">
            Enter the email and password provided by the Owner.
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">Email Address</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  placeholder="client@yourdomain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-3.5 py-2.5 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-3.5 py-2.5 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              disabled={loading}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 text-sm font-bold text-white shadow-md shadow-blue-600/20 hover:opacity-95 disabled:opacity-50 transition"
            >
              {loading ? 'Signing in...' : 'Sign In to Client Portal'} <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 rounded-xl bg-slate-50 p-3 text-center text-[11px] text-slate-500 border border-slate-100">
            Accounts are created exclusively by the Owner. Need access? Contact your administrator.
          </div>
        </div>
      </main>
    </div>
  );
}
