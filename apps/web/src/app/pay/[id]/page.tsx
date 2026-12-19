'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import CheckoutCard, { DEFAULT_CHECKOUT_DESIGN } from '@/components/CheckoutCard';

export default function CheckoutPage() {
  const params = useParams<{ id: string }>();
  const [session, setSession] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ status: string; message: string; redirectUrl: string } | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    apiFetch(`/api/checkout/${params.id}`)
      .then((data) => setSession(data))
      .catch((err) => setError(err.message));
  }, [params?.id]);

  async function handleSubmit(payload: { gatewayCode: string; category: string; trxId: string }) {
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ status: string; message: string; redirectUrl: string }>(
        `/api/checkout/${params.id}/submit`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
      setResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (!session && !error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm font-semibold text-slate-600">
        Loading secure checkout...
      </div>
    );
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

  const design = { ...DEFAULT_CHECKOUT_DESIGN, ...(session.checkoutDesign || {}) };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7] p-2.5 sm:p-5">
      <div className="w-full max-w-[460px]">
        <CheckoutCard
          design={design}
          brandName={session.brand.name}
          transactionId={session.transactionId}
          customerName={session.customerName}
          totalAmount={session.totalAmount}
          currency={session.currency || 'BDT'}
          status={session.status}
          expiresAt={session.expiresAt}
          successUrl={session.successUrl}
          wallets={session.wallets || []}
          lockedMethod={Boolean(session.lockedMethod)}
          submitting={submitting}
          error={error}
          result={result}
          onSubmitPayment={handleSubmit}
        />
      </div>
    </div>
  );
}
