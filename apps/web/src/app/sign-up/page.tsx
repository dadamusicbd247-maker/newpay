import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';

export default function SignUpDisabledPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-white">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
        <ShieldAlert className="mx-auto h-12 w-12 text-cyan-400" />
        <h1 className="mt-4 text-xl font-black">Invite-Only Access</h1>
        <p className="mt-2 text-sm text-slate-400">
          Public registration is disabled. Please contact the BijliPay Owner to receive your Client email and password.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block w-full rounded-xl bg-cyan-400 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-300"
        >
          Go to Client Login
        </Link>
      </div>
    </div>
  );
}
