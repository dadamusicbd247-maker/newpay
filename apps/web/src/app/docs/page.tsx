'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Zap } from 'lucide-react';
import { getToken } from '@/lib/api';
import ApiDocsPanel from '@/components/ApiDocsPanel';

export default function ProtectedDocsPage() {
  const router = useRouter();
  const [role, setRole] = useState<'admin' | 'merchant' | null>(null);

  useEffect(() => {
    if (getToken('admin')) {
      setRole('admin');
    } else if (getToken('merchant')) {
      setRole('merchant');
    } else {
      router.replace('/');
    }
  }, [router]);

  if (!role) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-semibold text-slate-500">
        Checking session...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2 font-black text-base text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white">
              <Zap className="h-4 w-4 fill-current" />
            </span>
            BijliPay <span className="text-xs font-bold text-blue-600">API Docs</span>
          </div>
          <Link
            href={role === 'admin' ? '/owner' : '/dashboard'}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Panel
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4 sm:p-6">
        <ApiDocsPanel mode={role === 'admin' ? 'owner' : 'public'} />
      </main>
    </div>
  );
}
