'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch, setToken } from '@/lib/api';

export default function SignUpPage() {
  const router = useRouter();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken: string }>('/auth/signup', {
        method: 'POST',
        body: JSON.stringify(form),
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
        <h1 className="mt-3 text-2xl font-black text-slate-900">Create Merchant Account</h1>
        {error && <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 border border-red-200">{error}</div>}
        <form onSubmit={onSubmit} className="mt-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="First Name" required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
            <input placeholder="Last Name" required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
          </div>
          <input type="email" placeholder="Email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
          <input placeholder="Phone (017...)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
          <input type="password" placeholder="Password (min 5 chars)" required minLength={5} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
          <button disabled={loading} className="w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50">
            {loading ? 'Creating...' : 'Create Account'}
          </button>
        </form>
        <p className="mt-4 text-center text-xs text-slate-500">
          Already registered? <Link href="/sign-in" className="font-bold text-blue-600">Sign In</Link>
        </p>
      </div>
    </div>
  );
}
