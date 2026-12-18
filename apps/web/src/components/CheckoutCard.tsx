'use client';
import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { GatewayIcon } from './GatewayIcon';

export interface CheckoutDesignConfig {
  headerTitle: string;
  logoUrl: string | null;
  headerBgStart: string;
  headerBgEnd: string;
  primaryColor: string;
  cardStyle: 'clean' | 'gradient' | 'minimal';
  language: 'bn-en' | 'en' | 'bn';
  showTimer: boolean;
  showOrderMeta: boolean;
  footerText: string;
  customNotice: string;
}

export const DEFAULT_CHECKOUT_DESIGN: CheckoutDesignConfig = {
  headerTitle: 'BijliPay Secure Checkout',
  logoUrl: null,
  headerBgStart: '#0284C7',
  headerBgEnd: '#1D4ED8',
  primaryColor: '#2563EB',
  cardStyle: 'clean',
  language: 'bn-en',
  showTimer: true,
  showOrderMeta: true,
  footerText: 'Secured by BijliPay Automated Verification',
  customNotice: '',
};

export interface CheckoutWalletItem {
  id: string;
  gatewayCode: string;
  gatewayName: string;
  accentColor: string;
  logoUrl?: string | null;
  category: string;
  accountType: string;
  accountValue: string;
  instructions?: string | null;
}

export interface CheckoutCardProps {
  design: CheckoutDesignConfig;
  brandName: string;
  transactionId: string;
  customerName: string;
  totalAmount: number;
  status: string;
  expiresAt?: string | null;
  successUrl?: string;
  wallets: CheckoutWalletItem[];
  previewMode?: boolean;
  submitting?: boolean;
  error?: string;
  result?: { status: string; message: string; redirectUrl: string } | null;
  onSubmitPayment?: (payload: { gatewayCode: string; category: string; trxId: string }) => void;
}

function getCopy(lang: 'bn-en' | 'en' | 'bn') {
  if (lang === 'bn') {
    return {
      payable: 'মোট পরিশোধ',
      step1: '১. পেমেন্ট মাধ্যম নির্বাচন করুন',
      step2: '২. নিচের নম্বরে টাকা পাঠান',
      step3: '৩. ট্রানজেকশন আইডি (TrxID) দিন',
      sendMoneyLabel: 'সঠিক পরিমাণ টাকা পাঠান:',
      trxPlaceholder: 'যেমন: BIJLI998877 বা ট্রানজেকশন আইডি',
      verifyBtn: 'পেমেন্ট ভেরিফাই করুন',
      verifying: 'যাচাই করা হচ্ছে...',
      copied: 'কপি হয়েছে',
      copy: 'কপি',
      order: 'অর্ডার',
      noMethod: 'এই ব্র্যান্ডে এখনো কোনো পেমেন্ট নম্বর যুক্ত করা হয়নি।',
      defaultHint: (type: string) =>
        type === 'agent'
          ? 'Cash Out করে TrxID কপি করে নিচে বসান।'
          : type === 'merchant'
            ? 'Payment অপশন থেকে টাকা পাঠিয়ে TrxID নিচে বসান।'
            : 'Send Money করে প্রাপ্ত TrxID নিচে বসান।',
    };
  }
  if (lang === 'en') {
    return {
      payable: 'Total Payable',
      step1: '1. Select Payment Method',
      step2: '2. Send Payment to This Number',
      step3: '3. Enter Transaction ID (TrxID)',
      sendMoneyLabel: 'Send exact amount:',
      trxPlaceholder: 'e.g. BIJLI998877 or TrxID',
      verifyBtn: 'Verify Payment',
      verifying: 'Verifying...',
      copied: 'Copied',
      copy: 'Copy',
      order: 'Order',
      noMethod: 'No active payment numbers configured for this brand.',
      defaultHint: (type: string) =>
        type === 'agent'
          ? 'Complete Cash Out and enter the TrxID below.'
          : type === 'merchant'
            ? 'Complete Merchant Payment and enter the TrxID below.'
            : 'Complete Send Money and enter the TrxID below.',
    };
  }
  return {
    payable: 'Total Payable',
    step1: '1. Select Payment Method · মাধ্যম বেছে নিন',
    step2: '2. Transfer Exact Amount · টাকা পাঠান',
    step3: '3. Enter TrxID · ট্রানজেকশন আইডি দিন',
    sendMoneyLabel: 'Send exact amount / সঠিক পরিমাণ:',
    trxPlaceholder: 'Enter TrxID (e.g. BIJLI998877)',
    verifyBtn: 'Verify Payment · ভেরিফাই করুন',
    verifying: 'Verifying...',
    copied: 'Copied',
    copy: 'Copy',
    order: 'Order',
    noMethod: 'No active payment numbers configured for this brand.',
    defaultHint: (type: string) =>
      type === 'agent'
        ? 'Cash Out করে প্রাপ্ত TrxID নিচে বসিয়ে Verify চাপুন।'
        : type === 'merchant'
          ? 'Payment অপশন থেকে পেমেন্ট করে TrxID নিচে বসান।'
          : 'Send Money করে প্রাপ্ত TrxID নিচে বসিয়ে Verify চাপুন।',
  };
}

export default function CheckoutCard({
  design,
  brandName,
  transactionId,
  customerName,
  totalAmount,
  status,
  expiresAt,
  successUrl,
  wallets,
  previewMode = false,
  submitting = false,
  error = '',
  result = null,
  onSubmitPayment,
}: CheckoutCardProps) {
  const [selectedId, setSelectedId] = useState<string>(wallets[0]?.id || '');
  const [trxId, setTrxId] = useState('');
  const [copied, setCopied] = useState(false);
  const [previewToast, setPreviewToast] = useState('');
  const [remainingSec, setRemainingSec] = useState<number>(900);

  const selected = wallets.find((w) => w.id === selectedId) || wallets[0] || null;
  const copyText = getCopy(design.language);

  useEffect(() => {
    if (!wallets.find((w) => w.id === selectedId) && wallets[0]) {
      setSelectedId(wallets[0].id);
    }
  }, [wallets, selectedId]);

  useEffect(() => {
    if (!design.showTimer) return;
    if (previewMode) {
      setRemainingSec(872);
      return;
    }
    const target = expiresAt ? new Date(expiresAt).getTime() : Date.now() + 15 * 60 * 1000;
    const tick = () => {
      const diff = Math.max(0, Math.floor((target - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [design.showTimer, expiresAt, previewMode]);

  const mins = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const secs = String(remainingSec % 60).padStart(2, '0');

  function copyNumber(val: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    if (previewMode) {
      setPreviewToast(`Preview OK: ${selected.gatewayName} (${trxId || 'DEMO12345'})`);
      setTimeout(() => setPreviewToast(''), 2500);
      return;
    }
    onSubmitPayment?.({
      gatewayCode: selected.gatewayCode,
      category: selected.category,
      trxId,
    });
  }

  const isGradientHeader = design.cardStyle === 'gradient';
  const isMinimalHeader = design.cardStyle === 'minimal';

  return (
    <div className="w-full overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xl shadow-slate-200/70">
      {/* Header Banner */}
      {isGradientHeader ? (
        <div
          className="px-5 sm:px-6 py-5 text-white"
          style={{
            background: `linear-gradient(135deg, ${design.headerBgStart}, ${design.headerBgEnd})`,
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {design.logoUrl ? (
                <div className="h-11 w-11 shrink-0 rounded-2xl bg-white p-1.5 shadow-sm flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={design.logoUrl} alt="Logo" className="h-full w-full object-contain" />
                </div>
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-xs border border-white/25">
                  <Zap className="h-5 w-5 fill-current" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/80 truncate">
                  {design.headerTitle}
                </p>
                <h1 className="text-lg sm:text-xl font-black leading-tight truncate">{brandName}</h1>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] font-medium text-white/80">{copyText.payable}</p>
              <p className="text-xl sm:text-2xl font-black tracking-tight">৳{totalAmount.toLocaleString()}</p>
            </div>
          </div>

          {(design.showOrderMeta || design.showTimer) && (
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/20 pt-2.5 text-[11px] text-white/90">
              {design.showOrderMeta ? (
                <span className="truncate">
                  {copyText.order}: <code className="font-mono font-bold text-white">{transactionId}</code> · {customerName}
                </span>
              ) : <span />}
              {design.showTimer && (
                <span className="inline-flex items-center gap-1 rounded-full bg-black/20 px-2.5 py-0.5 font-mono font-bold">
                  <Clock className="h-3 w-3" /> {mins}:{secs}
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        <div
          className={`px-5 sm:px-6 py-5 ${
            isMinimalHeader ? 'bg-white border-b border-slate-200' : 'bg-gradient-to-b from-slate-50 to-white border-b border-slate-200'
          }`}
        >
          {!isMinimalHeader && (
            <div
              className="h-1.5 -mx-5 sm:-mx-6 -mt-5 mb-4"
              style={{
                background: `linear-gradient(90deg, ${design.headerBgStart}, ${design.headerBgEnd})`,
              }}
            />
          )}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {design.logoUrl ? (
                <div className="h-11 w-11 shrink-0 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={design.logoUrl} alt="Logo" className="h-full w-full object-contain" />
                </div>
              ) : (
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-xs"
                  style={{
                    background: `linear-gradient(135deg, ${design.headerBgStart}, ${design.headerBgEnd})`,
                  }}
                >
                  <Zap className="h-5 w-5 fill-current" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider truncate" style={{ color: design.primaryColor }}>
                  {design.headerTitle}
                </p>
                <h1 className="text-lg sm:text-xl font-black text-slate-900 leading-tight truncate">{brandName}</h1>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] font-semibold text-slate-500">{copyText.payable}</p>
              <p className="text-xl sm:text-2xl font-black tracking-tight" style={{ color: design.primaryColor }}>
                ৳{totalAmount.toLocaleString()}
              </p>
            </div>
          </div>

          {(design.showOrderMeta || design.showTimer) && (
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
              {design.showOrderMeta ? (
                <span className="truncate">
                  {copyText.order}: <code className="font-mono font-bold text-slate-800">{transactionId}</code> · {customerName}
                </span>
              ) : <span />}
              {design.showTimer && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 font-mono font-bold text-amber-700">
                  <Clock className="h-3 w-3" /> {mins}:{secs}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Body */}
      <div className="p-5 sm:p-6">
        {design.customNotice && (
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs font-medium text-amber-900">
            {design.customNotice}
          </div>
        )}

        {previewToast && (
          <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
            {previewToast}
          </div>
        )}

        {!previewMode && (result || status === 'COMPLETED') ? (
          <div className="py-6 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
            <h2 className="mt-3 text-xl font-black text-slate-900">
              {result?.status === 'pending' ? 'Submitted for Review' : 'Payment Verified!'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {result?.message || 'This order has already been paid and confirmed.'}
            </p>
            <a
              href={result?.redirectUrl || successUrl || '#'}
              className="mt-6 inline-block rounded-xl px-6 py-3 text-sm font-bold text-white shadow-sm hover:opacity-95"
              style={{ backgroundColor: design.primaryColor }}
            >
              Return to Merchant →
            </a>
          </div>
        ) : (
          <>
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
              {copyText.step1}
            </p>

            {wallets.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                {copyText.noMethod}
              </div>
            ) : (
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                {wallets.map((w) => {
                  const active = selected?.id === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedId(w.id)}
                      className={`group flex items-center gap-2.5 rounded-2xl border p-2.5 sm:p-3 text-left transition ${
                        active
                          ? 'bg-blue-50/50 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                      style={
                        active
                          ? {
                              borderColor: w.accentColor || design.primaryColor,
                              boxShadow: `0 0 0 2px ${(w.accentColor || design.primaryColor)}22`,
                            }
                          : undefined
                      }
                    >
                      <GatewayIcon
                        name={w.gatewayName}
                        code={w.gatewayCode}
                        logoUrl={w.logoUrl}
                        accentColor={w.accentColor}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs sm:text-sm font-extrabold text-slate-900">
                          {w.gatewayName}
                        </p>
                        <p className="truncate text-[10px] font-semibold uppercase text-slate-500">
                          {w.accountType}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {selected && (
              <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
                {/* Payment Number Box */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                      {copyText.step2}
                    </span>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-white"
                      style={{ backgroundColor: selected.accentColor || design.primaryColor }}
                    >
                      {selected.gatewayName} {selected.accountType}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GatewayIcon
                        name={selected.gatewayName}
                        code={selected.gatewayCode}
                        logoUrl={selected.logoUrl}
                        accentColor={selected.accentColor}
                        size="sm"
                      />
                      <span className="font-mono text-base sm:text-lg font-black text-slate-900 truncate">
                        {selected.accountValue}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyNumber(selected.accountValue)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? copyText.copied : copyText.copy}
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600">
                    <span>{copyText.sendMoneyLabel}</span>
                    <span className="font-black text-slate-900">৳{totalAmount.toLocaleString()}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {selected.instructions || copyText.defaultHint(selected.accountType)}
                  </p>
                </div>

                {/* TrxID Field */}
                <div>
                  <label className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-wide text-slate-600">
                    {copyText.step3}
                  </label>
                  <input
                    required={!previewMode}
                    placeholder={copyText.trxPlaceholder}
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-mono text-sm font-bold uppercase text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                  />
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black text-white shadow-md transition hover:opacity-95 disabled:opacity-50"
                  style={{ backgroundColor: design.primaryColor }}
                >
                  <CreditCard className="h-4 w-4" />
                  {submitting ? copyText.verifying : `${copyText.verifyBtn} (৳${totalAmount.toLocaleString()})`}
                </button>
              </form>
            )}
          </>
        )}

        {design.footerText && (
          <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-4 text-[11px] font-semibold text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span>{design.footerText}</span>
          </div>
        )}
      </div>
    </div>
  );
}
