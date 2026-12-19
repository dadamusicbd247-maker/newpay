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
} from 'lucide-react';
import { GatewayIcon } from './GatewayIcon';
import { useSiteBranding } from './BrandLogo';

export interface CheckoutDesignConfig {
  headerTitle: string;
  logoUrl: string | null;
  headerBgStart: string;
  headerBgEnd: string;
  primaryColor: string;
  cardStyle: 'cashier' | 'clean' | 'gradient' | 'minimal';
  language: 'bn-en' | 'en' | 'bn';
  showTimer: boolean;
  showOrderMeta: boolean;
  footerText: string;
  customNotice: string;
}

export const DEFAULT_CHECKOUT_DESIGN: CheckoutDesignConfig = {
  headerTitle: 'PAY SERVICE',
  logoUrl: null,
  headerBgStart: '#1B4B8A',
  headerBgEnd: '#006B3E',
  primaryColor: '#006B3E',
  cardStyle: 'cashier',
  language: 'bn',
  showTimer: false,
  showOrderMeta: false,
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
  currency?: string;
  status: string;
  expiresAt?: string | null;
  successUrl?: string;
  wallets: CheckoutWalletItem[];
  lockedMethod?: boolean;
  previewMode?: boolean;
  submitting?: boolean;
  error?: string;
  result?: { status: string; message: string; redirectUrl: string } | null;
  onSubmitPayment?: (payload: { gatewayCode: string; category: string; trxId: string }) => void;
}

const DEFAULT_METHOD_COLORS: Record<string, string> = {
  bkash: '#E2136E',
  nagad: '#EE4336',
  rocket: '#8B1FA9',
  upay: '#0052A5',
  cellfin: '#0B6E4F',
  tap: '#00A859',
  okwallet: '#FF6B00',
  surecash: '#0072BC',
  bank: '#1D4ED8',
};

function getActionTerms(accountType: string, lang: 'bn' | 'en') {
  const t = (accountType || 'personal').toLowerCase();
  if (lang === 'en') {
    if (t === 'agent') {
      return {
        doNotChange: 'Do not cash out more or less',
        onlyAccept: (method: string) => `Only Cash Out is accepted on this ${method} number`,
        trxLabel: 'Enter Cash Out TrxID number',
        actionVerb: 'Cash Out',
      };
    }
    if (t === 'merchant') {
      return {
        doNotChange: 'Do not pay more or less',
        onlyAccept: (method: string) => `Only Merchant Payment is accepted on this ${method} number`,
        trxLabel: 'Enter Payment TrxID number',
        actionVerb: 'Payment',
      };
    }
    if (t === 'bank') {
      return {
        doNotChange: 'Transfer the exact amount',
        onlyAccept: (method: string) => `Only Bank Transfer is accepted on this ${method} account`,
        trxLabel: 'Enter Bank Reference / TrxID',
        actionVerb: 'Bank Transfer',
      };
    }
    return {
      doNotChange: 'Do not send more or less',
      onlyAccept: (method: string) => `Only Send Money is accepted on this ${method} number`,
      trxLabel: 'Enter Send Money TrxID number',
      actionVerb: 'Send Money',
    };
  }

  // Bangla
  if (t === 'agent') {
    return {
      doNotChange: 'কম বা বেশি ক্যাশআউট করবেন না',
      onlyAccept: (method: string) => `এই ${method} নাম্বারে শুধুমাত্র ক্যাশআউট গ্রহণ করা হয়`,
      trxLabel: 'ক্যাশআউটের TrxID নাম্বারটি লিখুন',
      actionVerb: 'ক্যাশ আউট',
    };
  }
  if (t === 'merchant') {
    return {
      doNotChange: 'কম বা বেশি পেমেন্ট করবেন না',
      onlyAccept: (method: string) => `এই ${method} নাম্বারে শুধুমাত্র পেমেন্ট গ্রহণ করা হয়`,
      trxLabel: 'পেমেন্টের TrxID নাম্বারটি লিখুন',
      actionVerb: 'পেমেন্ট',
    };
  }
  if (t === 'bank') {
    return {
      doNotChange: 'সঠিক পরিমাণ টাকা ট্রান্সফার করুন',
      onlyAccept: (method: string) => `এই ${method} অ্যাকাউন্টে শুধুমাত্র ব্যাংক ট্রান্সফার গ্রহণ করা হয়`,
      trxLabel: 'ব্যাংক রেফারেন্স / TrxID লিখুন',
      actionVerb: 'ব্যাংক ট্রান্সফার',
    };
  }
  return {
    doNotChange: 'কম বা বেশি সেন্ড মানি করবেন না',
    onlyAccept: (method: string) => `এই ${method} নাম্বারে শুধুমাত্র সেন্ড মানি গ্রহণ করা হয়`,
    trxLabel: 'সেন্ড মানির TrxID নাম্বারটি লিখুন',
    actionVerb: 'সেন্ড মানি',
  };
}

function getModernCopy(lang: 'bn-en' | 'en' | 'bn') {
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
  currency = 'BDT',
  status,
  expiresAt,
  successUrl,
  wallets,
  lockedMethod = false,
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
  const [activeLang, setActiveLang] = useState<'bn' | 'en'>(design.language === 'en' ? 'en' : 'bn');
  const siteBranding = useSiteBranding();
  const effectiveLogo = design.logoUrl || siteBranding.logoUrl || '/bijlipay-logo.svg';

  const selected = wallets.find((w) => w.id === selectedId) || wallets[0] || null;
  const showMethodSelector = !lockedMethod && wallets.length > 1;

  useEffect(() => {
    setActiveLang(design.language === 'en' ? 'en' : 'bn');
  }, [design.language]);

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
    setTimeout(() => setCopied(false), 1800);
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

  // =========================================================================
  // STYLE 1 (DEFAULT): GOLDPAY-STYLE BDT CASHIER LAYOUT
  // =========================================================================
  if (design.cardStyle === 'cashier') {
    const terms = getActionTerms(selected?.accountType || 'personal', activeLang);
    const methodBannerColor =
      selected?.accentColor ||
      DEFAULT_METHOD_COLORS[(selected?.gatewayCode || '').toLowerCase()] ||
      '#EE4336';
    const methodDisplayName = selected
      ? selected.gatewayCode.toLowerCase() === 'bkash'
        ? 'bKash'
        : selected.gatewayName.toUpperCase()
      : 'MFS';

    return (
      <div className="w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-300/60">
        {/* Top Navy / Brand Logo Header Bar */}
        <div
          className="flex items-center justify-center px-4 py-3.5"
          style={{ backgroundColor: design.headerBgStart || '#1B4B8A' }}
        >
          <div className="flex items-center gap-2.5">
            <div className="h-11 w-11 rounded-2xl bg-white/95 p-1 shadow-md flex items-center justify-center overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={effectiveLogo} alt={siteBranding.brandName} className="h-full w-full object-contain" />
            </div>
            <span className="text-lg font-black tracking-tight text-white drop-shadow-xs">
              {siteBranding.brandName}
            </span>
          </div>
        </div>

        {/* Green Amount & Service + EN/বাং Toggle Bar */}
        <div
          className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 text-white"
          style={{ backgroundColor: design.headerBgEnd || '#006B3E' }}
        >
          <div className="min-w-0">
            <div className="text-lg sm:text-xl font-black tracking-tight leading-tight">
              {currency} {totalAmount.toLocaleString()}
            </div>
            <p className="mt-1 text-xs sm:text-[13px] font-bold text-white/95 leading-snug">
              {terms.doNotChange}
            </p>
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-black tracking-wide" style={{ color: design.headerBgEnd || '#006B3E' }}>
                PAY
              </span>
              <span className="text-xs font-bold tracking-[0.14em] uppercase text-white">
                {design.headerTitle && design.headerTitle.toUpperCase() !== 'PAY SERVICE'
                  ? design.headerTitle.replace(/^PAY\s+/i, '')
                  : 'SERVICE'}
              </span>
            </div>

            {/* Interactive EN | বাং Toggle */}
            <div className="inline-flex overflow-hidden rounded border border-white/25 bg-black/25 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setActiveLang('en')}
                className={`px-2.5 py-0.5 transition ${
                  activeLang === 'en' ? 'bg-white text-slate-900' : 'text-white/85 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setActiveLang('bn')}
                className={`px-2.5 py-0.5 transition ${
                  activeLang === 'bn' ? 'bg-white text-slate-900' : 'text-white/85 hover:text-white'
                }`}
              >
                বাং
              </button>
            </div>
          </div>
        </div>

        {/* Optional Order Meta / Timer Strip (when enabled by Owner) */}
        {(design.showOrderMeta || design.showTimer) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 sm:px-5 py-2 text-[11px] text-slate-600">
            {design.showOrderMeta ? (
              <span className="truncate">
                {brandName} · <code className="font-mono font-bold text-slate-800">{transactionId}</code>
              </span>
            ) : <span />}
            {design.showTimer && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 font-mono font-bold text-amber-700">
                <Clock className="h-3 w-3" /> {mins}:{secs}
              </span>
            )}
          </div>
        )}

        {/* Cashier Body */}
        <div className="p-4 sm:p-6">
          {design.customNotice && (
            <div className="mb-3.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
              {design.customNotice}
            </div>
          )}

          {previewToast && (
            <div className="mb-3.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800">
              {previewToast}
            </div>
          )}

          {!previewMode && (result || status === 'COMPLETED') ? (
            <div className="py-8 text-center">
              <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
              <h2 className="mt-3 text-xl font-black text-slate-900">
                {result?.status === 'pending'
                  ? activeLang === 'bn' ? 'রিভিউয়ের জন্য জমা হয়েছে' : 'Submitted for Review'
                  : activeLang === 'bn' ? 'পেমেন্ট সফলভাবে সম্পন্ন!' : 'Payment Verified!'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                {result?.message || (activeLang === 'bn' ? 'আপনার ডিপোজিট নিশ্চিত করা হয়েছে।' : 'This order has already been paid and confirmed.')}
              </p>
              <a
                href={result?.redirectUrl || successUrl || '#'}
                className="mt-6 inline-block rounded-xl px-6 py-3 text-sm font-bold text-white shadow-sm hover:opacity-95"
                style={{ backgroundColor: design.primaryColor || '#006B3E' }}
              >
                {activeLang === 'bn' ? 'ওয়েবসাইটে ফিরে যান →' : 'Return to Merchant →'}
              </a>
            </div>
          ) : wallets.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center text-xs font-semibold text-amber-800">
              {activeLang === 'bn'
                ? 'এই ব্র্যান্ডে এখনো কোনো সক্রিয় পেমেন্ট নম্বর যুক্ত করা হয়নি।'
                : 'No active payment numbers configured for this brand.'}
            </div>
          ) : (
            <>
              {/* Red Amount Change Warning */}
              <p className="text-[14px] sm:text-[15px] font-bold leading-snug text-[#E53935]">
                {activeLang === 'bn'
                  ? `আপনি যদি টাকার পরিমাণ পরিবর্তন করেন (${currency} ${totalAmount.toLocaleString()}), আপনি ক্রেডিট পেতে সক্ষম হবেন না।`
                  : `If you change the deposit amount (${currency} ${totalAmount.toLocaleString()}), you will not be able to receive credit.`}
              </p>

              {/* Show Method Selector ONLY when website did NOT lock a specific method */}
              {showMethodSelector && (
                <div className="mt-3.5 flex flex-wrap gap-2">
                  {wallets.map((w) => {
                    const active = selected?.id === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setSelectedId(w.id)}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                          active ? 'bg-slate-900 text-white border-slate-900 shadow-xs' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <GatewayIcon
                          name={w.gatewayName}
                          code={w.gatewayCode}
                          logoUrl={w.logoUrl}
                          accentColor={w.accentColor}
                          size="sm"
                        />
                        <span>{w.gatewayName}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {selected && (
                <form onSubmit={handleFormSubmit} className="mt-3.5 space-y-3.5">
                  {/* Colored Gateway Banner (bKash Pink / Nagad Red-Orange / Rocket Purple / Upay Blue) */}
                  <div
                    className="flex items-center gap-3.5 rounded-lg px-4 py-2.5 text-white shadow-xs"
                    style={{ backgroundColor: methodBannerColor }}
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white p-1.5 shadow-sm overflow-hidden">
                      {selected.logoUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={selected.logoUrl}
                          alt={selected.gatewayName}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span
                          className="text-sm font-black"
                          style={{ color: methodBannerColor }}
                        >
                          {selected.gatewayName.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-base sm:text-lg font-extrabold tracking-wide truncate">
                        {methodDisplayName} Deposit
                      </div>
                    </div>
                  </div>

                  {/* Wallet No* Box */}
                  <div className="space-y-1.5">
                    <div className="text-sm font-extrabold text-slate-900">
                      Wallet No<span className="text-purple-600">*</span>
                    </div>
                    <p className="text-[13px] font-medium text-slate-800">
                      {selected.instructions || terms.onlyAccept(methodDisplayName)}
                    </p>
                    <div className="flex items-center justify-between gap-2 rounded-md bg-[#F1F1F1] px-4 py-3.5">
                      <span className="font-mono text-base sm:text-[17px] font-semibold text-slate-900 select-all">
                        {selected.accountValue}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyNumber(selected.accountValue)}
                        title={activeLang === 'bn' ? 'নম্বর কপি করুন' : 'Copy number'}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-bold transition hover:bg-black/5"
                        style={{ color: design.headerBgEnd || '#006B3E' }}
                      >
                        {copied ? (
                          <>
                            <Check className="h-5 w-5 text-emerald-600" />
                            <span>{activeLang === 'bn' ? 'কপি হয়েছে' : 'Copied'}</span>
                          </>
                        ) : (
                          <Copy className="h-5 w-5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* TrxID Red-Bordered Input */}
                  <div className="space-y-2 pt-0.5">
                    <label className="block text-[14px] font-extrabold text-slate-900">
                      {terms.trxLabel}
                      <span className="text-[#E53935]">
                        {activeLang === 'bn' ? '(প্রয়োজন)' : ' (Required)'}
                      </span>
                    </label>
                    <input
                      required={!previewMode}
                      placeholder={activeLang === 'bn' ? 'TrxID অবশ্যই পূরণ করতে হবে!' : 'TrxID is required!'}
                      value={trxId}
                      onChange={(e) => setTrxId(e.target.value)}
                      className="w-full rounded-md border-2 border-[#E53935] bg-white px-3.5 py-3 font-mono text-sm font-bold uppercase text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 focus:border-[#C62828] focus:outline-none"
                    />
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* Centered Confirm Button (নিশ্চিত) */}
                  <div className="flex justify-center pt-1.5">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-w-[165px] rounded-xl border border-slate-800 bg-white px-8 py-2.5 text-sm font-bold text-slate-900 shadow-2xs transition hover:bg-slate-900 hover:text-white disabled:opacity-50"
                    >
                      {submitting
                        ? activeLang === 'bn' ? 'যাচাই হচ্ছে...' : 'Verifying...'
                        : activeLang === 'bn' ? 'নিশ্চিত' : 'Confirm'}
                    </button>
                  </div>

                  {/* Bottom Warning Section (সতর্কতাঃ) */}
                  <div className="pt-3 space-y-1">
                    <p className="text-xs font-extrabold text-slate-900">
                      {activeLang === 'bn' ? 'সতর্কতাঃ' : 'Warning:'}
                    </p>
                    <p className="text-xs font-bold leading-relaxed text-[#E53935]">
                      {activeLang === 'bn'
                        ? 'লেনদেন আইডি সঠিকভাবে পূরণ করতে হবে, অন্যথায় স্কোর ব্যর্থ হবে!!'
                        : 'Transaction ID must be filled in correctly, otherwise the credit will fail!!'}
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-500">
                      {activeLang === 'bn'
                        ? `অনুগ্রহ করে নিশ্চিত হয়ে নিন যে আপনি ${methodDisplayName} deposit ওয়ালেট নাম্বারে ${terms.actionVerb} করছেন। এই নাম্বারের অন্য কোন ওয়ালেট থেকে ${terms.actionVerb} করলে সেই টাকা পাওয়ার কোন সম্ভাবনা নাই।`
                        : `Please make sure you are completing ${terms.actionVerb} to this ${methodDisplayName} deposit wallet number. Transfers sent from or to another wallet type will not be credited.`}
                    </p>
                  </div>
                </form>
              )}
            </>
          )}

          {design.footerText && (
            <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-3.5 text-[11px] font-semibold text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span>{design.footerText}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // ALTERNATE STYLES: CLEAN / GRADIENT / MINIMAL (Owner-Selectable)
  // =========================================================================
  const copyText = getModernCopy(design.language);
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
              <div className="h-11 w-11 shrink-0 rounded-2xl bg-white p-1 shadow-sm flex items-center justify-center overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={effectiveLogo} alt="Logo" className="h-full w-full object-contain" />
              </div>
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
              <div className="h-11 w-11 shrink-0 rounded-2xl border border-slate-200 bg-white p-1 shadow-2xs flex items-center justify-center overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={effectiveLogo} alt="Logo" className="h-full w-full object-contain" />
              </div>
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
            {showMethodSelector && (
              <>
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                  {copyText.step1}
                </p>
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
              </>
            )}

            {wallets.length === 0 && (
              <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                {copyText.noMethod}
              </div>
            )}

            {selected && (
              <form onSubmit={handleFormSubmit} className={`${showMethodSelector ? 'mt-5' : ''} space-y-4`}>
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
