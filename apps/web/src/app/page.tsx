import Link from 'next/link';
import { ArrowRight, CheckCircle2, Cpu, Database, Lock, ShieldCheck, Smartphone, Zap } from 'lucide-react';
import { API_URL } from '@/lib/api';

async function getLandingData() {
  try {
    const serverApi = process.env.INTERNAL_API_URL || API_URL;
    const res = await fetch(`${serverApi}/public/landing`, { cache: 'no-store' });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const data = await getLandingData();
  const plans = data?.plans ?? [];
  const gateways = data?.gateways ?? [];
  const faqs = data?.faqs ?? [];

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-2.5 font-extrabold text-xl tracking-tight">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-sm">
              S
            </span>
            <span>SorolPay <span className="text-xs font-semibold rounded-full bg-cyan-50 text-cyan-700 px-2 py-0.5 border border-cyan-200">v2</span></span>
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#features" className="hover:text-slate-900">Features</a>
            <a href="#methods" className="hover:text-slate-900">Methods</a>
            <a href="#pricing" className="hover:text-slate-900">Pricing</a>
            <a href="#faq" className="hover:text-slate-900">FAQ</a>
            <a href={`${API_URL}/api/docs`} target="_blank" className="hover:text-slate-900">API Docs</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link href="/admin/sign-in" className="rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
              Admin
            </Link>
            <Link href="/sign-in" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50">
              Sign In
            </Link>
            <Link href="/sign-up" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800">
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pt-16 pb-20 text-center">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-50/80 px-4 py-1.5 text-xs font-semibold text-cyan-800">
          <Zap className="h-3.5 w-3.5" /> Powered by NestJS • PostgreSQL ACID Lock • Redis BullMQ
        </div>
        <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-black tracking-tight text-slate-950 sm:text-6xl leading-[1.08]">
          Automated Payment Gateway for{' '}
          <span className="bg-gradient-to-r from-cyan-500 to-blue-600 bg-clip-text text-transparent">
            Modern Businesses
          </span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base sm:text-lg text-slate-600">
          Accept bKash, Nagad, Rocket, Upay, Bank Transfers & Crypto with instant Android SMS verification, zero double-spend PostgreSQL locking, and guaranteed Redis BullMQ webhook delivery.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/sign-in" className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-500/20 hover:opacity-95">
            Open Merchant Dashboard <ArrowRight className="h-4 w-4" />
          </Link>
          <a href={`${API_URL}/api/docs`} target="_blank" className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-slate-800 hover:bg-slate-50">
            Explore Swagger API Docs
          </a>
        </div>
      </section>

      {/* Architecture Highlights */}
      <section id="features" className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-5 md:grid-cols-3">
          {[
            { icon: Database, title: 'PostgreSQL Row-Level Lock', desc: 'SELECT ... FOR UPDATE SKIP LOCKED ensures a TrxID can never be claimed twice even under heavy concurrent requests.' },
            { icon: Cpu, title: 'Redis BullMQ Webhook Queue', desc: 'Automatic 5x exponential backoff retries, delivery audit logs, and 1-click manual resend directly from the dashboard.' },
            { icon: Smartphone, title: '100% Plugin & App Compatible', desc: 'Drop-in compatibility with existing WordPress, WHMCS, SMM plugins and Android SMS forwarding apps (/api/add-data).' },
            { icon: Lock, title: 'Redis-Cached API Keys', desc: 'Sub-millisecond brand API-KEY validation with instant cache invalidation upon key rotation.' },
            { icon: ShieldCheck, title: 'Multi-Brand & Bank Review', desc: 'Manage multiple stores, custom fees, MFS personal/agent/merchant numbers, and manual bank slip approvals.' },
            { icon: Zap, title: 'Fast Mobile Checkout', desc: 'Zero-bloat Next.js checkout page with 1-tap number copy, instant TrxID matching, and automated redirect.' },
          ].map((f) => (
            <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">{f.title}</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Supported Methods */}
      {gateways.length > 0 && (
        <section id="methods" className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="text-center text-2xl font-extrabold text-slate-900">Supported Payment Gateways</h2>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {gateways.map((g: any) => (
              <div key={g.id} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold shadow-xs">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: g.accentColor }} />
                <span>{g.name}</span>
                <span className="text-[11px] uppercase text-slate-400">{g.category}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pricing */}
      {plans.length > 0 && (
        <section id="pricing" className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-center text-2xl font-extrabold text-slate-900">Simple Transparent Pricing</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {plans.map((p: any, idx: number) => (
              <div key={p.id} className={`rounded-3xl border p-7 ${idx === 1 ? 'border-blue-500 bg-slate-950 text-white shadow-xl' : 'border-slate-200 bg-white'}`}>
                <h3 className="text-lg font-bold">{p.name}</h3>
                <p className={`mt-1 text-sm ${idx === 1 ? 'text-slate-300' : 'text-slate-500'}`}>{p.description}</p>
                <div className="mt-5 flex items-baseline gap-2">
                  <span className="text-4xl font-black">৳{Number(p.finalPrice)}</span>
                  <span className={`text-sm line-through ${idx === 1 ? 'text-slate-400' : 'text-slate-400'}`}>৳{Number(p.price)}</span>
                  <span className="text-xs opacity-75">/ {p.durationDays}d</span>
                </div>
                <ul className="mt-6 space-y-2.5 text-sm">
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-cyan-400" /> Up to {p.maxBrands} Brands</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-cyan-400" /> Up to {p.maxDevices} Android Devices</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-cyan-400" /> {p.maxTxPerMonth.toLocaleString()} Transactions / mo</li>
                </ul>
                <Link href="/sign-up" className={`mt-7 block w-full rounded-xl py-2.5 text-center text-sm font-bold ${idx === 1 ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300' : 'bg-slate-900 text-white hover:bg-slate-800'}`}>
                  Start with {p.name}
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* FAQ */}
      {faqs.length > 0 && (
        <section id="faq" className="mx-auto max-w-4xl px-4 py-12">
          <h2 className="text-center text-2xl font-extrabold text-slate-900">Frequently Asked Questions</h2>
          <div className="mt-6 space-y-3">
            {faqs.map((f: any) => (
              <div key={f.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="font-bold text-slate-900">{f.question}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{f.answer}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <footer className="mt-12 border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} SorolPay v2 — NestJS + PostgreSQL + Redis BullMQ + Next.js
      </footer>
    </div>
  );
}
