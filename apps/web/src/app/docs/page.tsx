import Link from 'next/link';
import { ShieldCheck, Zap } from 'lucide-react';
import ApiDocsPanel from '@/components/ApiDocsPanel';

export default function PublicDocsPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
          <Link href="/" className="flex items-center gap-2 font-black text-base text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white">
              <Zap className="h-4 w-4 fill-current" />
            </span>
            BijliPay <span className="text-xs font-bold text-blue-600">API Docs</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/" className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
              Client Login
            </Link>
            <Link href="/owner" className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800">
              <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" /> Owner
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4 sm:p-6">
        <ApiDocsPanel mode="public" />
      </main>
    </div>
  );
}
