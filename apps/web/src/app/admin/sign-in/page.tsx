'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch, setToken } from '@/lib/api';

export default function AdminSignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState('admin@sorolpay.com');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken: string }>('/auth/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setToken(res.accessToken, 'admin');
      router.push('/admin');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-8 text-white shadow-2xl">
        <Link href="/" className="text-xs font-bold text-cyan-400">← Back to SorolPay</Link>
        <h1 className="mt-3 text-2xl font-black">Super Admin Sign In</h1>
        <p className="mt-1 text-xs text-slate-400">Default: <code className="rounded bg-slate-800 px-1.5 py-0.5 text-cyan-300">admin@sorolpay.com</code> / <code className="rounded bg-slate-800 px-1.5 py-0.5 text-cyan-300">admin123</code></p>
        {error && <div className="mt-4 rounded-xl bg-red-950/60 p-3 text-sm text-red-300 border border-red-800">{error}</div>}
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white" />
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white" />
          <button disabled={loading} className="w-full rounded-xl bg-cyan-400 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-50">
            {loading ? 'Authenticating...' : 'Sign In as Admin'}
          </button>
        </form>
      </div>
    </div>
  );
}
