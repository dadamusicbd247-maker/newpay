'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch, setToken } from '@/lib/api';

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState('demo@sorolpay.com');
  const [password, setPassword] = useState('demo123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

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
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-lg">
        <Link href="/" className="text-sm font-bold text-blue-600">← Back to SorolPay</Link>
        <h1 className="mt-3 text-2xl font-black text-slate-900">Merchant Sign In</h1>
        <p className="mt-1 text-sm text-slate-500">Demo: <code className="rounded bg-slate-100 px-1.5 py-0.5">demo@sorolpay.com</code> / <code className="rounded bg-slate-100 px-1.5 py-0.5">demo123</code></p>
        {error && <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 border border-red-200">{error}</div>}
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Password</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none" />
          </div>
          <button disabled={loading} className="w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50">
            {loading ? 'Signing in...' : 'Sign In to Dashboard'}
          </button>
        </form>
        <p className="mt-5 text-center text-xs text-slate-500">
          Don&apos;t have an account? <Link href="/sign-up" className="font-bold text-blue-600">Sign Up</Link> · <Link href="/admin/sign-in" className="font-bold text-slate-700">Admin Login</Link>
        </p>
      </div>
    </div>
  );
}
