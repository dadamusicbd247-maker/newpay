import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';

export default function SignUpDisabledPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 text-slate-900">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl">
        <ShieldAlert className="mx-auto h-12 w-12 text-blue-600" />
        <h1 className="mt-4 text-xl font-black">Invite-Only Access</h1>
        <p className="mt-2 text-sm text-slate-500">
          Public registration is disabled. Please contact the BijliPay Owner to receive your Client email and password.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 text-sm font-bold text-white shadow-md hover:opacity-95"
        >
          Go to Client Login
        </Link>
      </div>
    </div>
  );
}
