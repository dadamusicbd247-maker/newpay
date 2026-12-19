'use client';
import { useEffect, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Monitor,
  Palette,
  RotateCcw,
  Save,
  Smartphone,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import CheckoutCard, {
  CheckoutDesignConfig,
  CheckoutWalletItem,
  DEFAULT_CHECKOUT_DESIGN,
} from './CheckoutCard';
import { GatewayIcon, fileToCompressedDataUrl } from './GatewayIcon';
import {
  DEFAULT_BRANDING,
  SiteBranding,
  broadcastBrandingUpdate,
  useSiteBranding,
} from './BrandLogo';

export interface GatewayItem {
  id: string;
  code: string;
  name: string;
  category: string;
  accentColor: string;
  logoUrl?: string | null;
  sortOrder: number;
  isActive: boolean;
}

const COLOR_SWATCHES = [
  { label: 'bKash Pink', color: '#E2136E' },
  { label: 'Nagad Orange', color: '#F6921E' },
  { label: 'Rocket Purple', color: '#8B1FA9' },
  { label: 'Upay Blue', color: '#0052A5' },
  { label: 'CellFin Teal', color: '#0D9488' },
  { label: 'Bank Slate', color: '#1E293B' },
  { label: 'Binance Gold', color: '#D97706' },
  { label: 'BijliPay Blue', color: '#2563EB' },
];

const THEME_PRESETS: {
  name: string;
  headerBgStart: string;
  headerBgEnd: string;
  primaryColor: string;
  cardStyle: 'cashier' | 'clean' | 'gradient' | 'minimal';
}[] = [
  {
    name: 'BDT Cashier (Default)',
    headerBgStart: '#1B4B8A',
    headerBgEnd: '#006B3E',
    primaryColor: '#006B3E',
    cardStyle: 'cashier',
  },
  {
    name: 'BijliPay Cashier Blue',
    headerBgStart: '#0F172A',
    headerBgEnd: '#0284C7',
    primaryColor: '#0284C7',
    cardStyle: 'cashier',
  },
  {
    name: 'Clean Light',
    headerBgStart: '#0284C7',
    headerBgEnd: '#1D4ED8',
    primaryColor: '#2563EB',
    cardStyle: 'clean',
  },
  {
    name: 'Ocean Gradient',
    headerBgStart: '#0EA5E9',
    headerBgEnd: '#1E40AF',
    primaryColor: '#0284C7',
    cardStyle: 'gradient',
  },
  {
    name: 'Minimal Bank',
    headerBgStart: '#0F172A',
    headerBgEnd: '#334155',
    primaryColor: '#0F172A',
    cardStyle: 'minimal',
  },
];

interface GatewaysManagerProps {
  gateways: GatewayItem[];
  onUpdated: () => Promise<void> | void;
  onNotice: (msg: string) => void;
  onOpenDesign: () => void;
}

export function OwnerGatewaysManager({
  gateways,
  onUpdated,
  onNotice,
  onOpenDesign,
}: GatewaysManagerProps) {
  const [editing, setEditing] = useState<GatewayItem | null>(null);
  const [name, setName] = useState('');
  const [accentColor, setAccentColor] = useState('#2563EB');
  const [logoUrl, setLogoUrl] = useState<string>('');
  const [saving, setSaving] = useState(false);

  function startEdit(gw: GatewayItem) {
    setEditing(gw);
    setName(gw.name);
    setAccentColor(gw.accentColor || '#2563EB');
    setLogoUrl(gw.logoUrl || '');
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToCompressedDataUrl(file, 220);
      setLogoUrl(dataUrl);
    } catch (err: any) {
      onNotice(`Error: ${err.message || 'Could not process image'}`);
    } finally {
      e.target.value = '';
    }
  }

  async function handleSaveGateway(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await apiFetch(`/admin/gateways/${editing.id}`, {
        method: 'PATCH',
        authRole: 'admin',
        body: JSON.stringify({
          name: name.trim(),
          accentColor: accentColor.trim(),
          logoUrl: logoUrl.trim() || null,
        }),
      });
      onNotice(`${name.trim()} gateway icon & settings saved!`);
      setEditing(null);
      await onUpdated();
    } catch (err: any) {
      onNotice(`Error: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(gw: GatewayItem) {
    try {
      await apiFetch(`/admin/gateways/${gw.id}/toggle`, { method: 'POST', authRole: 'admin' });
      await onUpdated();
    } catch (err: any) {
      onNotice(`Error: ${err.message}`);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-slate-900">Global Payment Gateways &amp; Icons</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload custom icons for bKash, Nagad, Rocket, Upay &amp; others — changes apply instantly to Checkout pages.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenDesign}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 transition"
          >
            <Palette className="h-3.5 w-3.5" /> Live Checkout Preview →
          </button>
        </div>

        <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {gateways.map((g) => (
            <div
              key={g.id}
              className={`rounded-2xl border p-4 transition ${
                g.isActive ? 'border-slate-200 bg-white hover:border-blue-300' : 'border-slate-200/80 bg-slate-50/70 opacity-75'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <GatewayIcon
                    name={g.name}
                    code={g.code}
                    logoUrl={g.logoUrl}
                    accentColor={g.accentColor}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-black text-slate-900">{g.name}</div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[10px] font-bold uppercase text-slate-500">{g.category}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-[10px] text-slate-400">{g.code}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggle(g)}
                  title={g.isActive ? 'Disable Gateway' : 'Enable Gateway'}
                  className="shrink-0"
                >
                  {g.isActive ? (
                    <ToggleRight className="h-6 w-6 text-emerald-500" />
                  ) : (
                    <ToggleLeft className="h-6 w-6 text-slate-400" />
                  )}
                </button>
              </div>

              <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span
                    className="h-3 w-3 rounded-full border border-black/10"
                    style={{ backgroundColor: g.accentColor }}
                  />
                  <span className="font-mono">{g.accentColor}</span>
                  {g.logoUrl ? (
                    <span className="ml-1 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                      Custom Icon
                    </span>
                  ) : (
                    <span className="ml-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                      Default
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => startEdit(g)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition"
                >
                  <ImageIcon className="h-3.5 w-3.5" /> Edit Icon
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Edit Gateway Icon & Color Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSaveGateway}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">Customize {editing.name}</h3>
                <p className="text-[11px] text-slate-500">Upload icon (PNG / SVG / WEBP) or set color</p>
              </div>
              <GatewayIcon
                name={name || editing.name}
                code={editing.code}
                logoUrl={logoUrl || null}
                accentColor={accentColor}
                size="lg"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Display Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">Gateway Icon</label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700 transition">
                  <Upload className="h-3.5 w-3.5" /> Upload Image
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoUrl('')}
                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove Icon
                  </button>
                )}
              </div>
              <input
                type="text"
                placeholder="Or paste image URL (https://...)"
                value={logoUrl.startsWith('data:') ? '' : logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
              {logoUrl.startsWith('data:') && (
                <p className="text-[11px] font-semibold text-emerald-700">
                  ✓ Uploaded image ready to save directly to database.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">Brand Accent Color</label>
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-xl border border-slate-300 bg-white p-1"
                />
                <input
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {COLOR_SWATCHES.map((s) => (
                  <button
                    key={s.color}
                    type="button"
                    title={s.label}
                    onClick={() => setAccentColor(s.color)}
                    className={`h-6 w-6 rounded-full border-2 transition ${
                      accentColor.toLowerCase() === s.color.toLowerCase()
                        ? 'border-slate-900 scale-110'
                        : 'border-white shadow-xs'
                    }`}
                    style={{ backgroundColor: s.color }}
                  />
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-200"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

interface CheckoutCustomizerProps {
  gateways: GatewayItem[];
  initialDesign: CheckoutDesignConfig;
  onSaved: (design: CheckoutDesignConfig) => void;
  onNotice: (msg: string) => void;
  onOpenGateways: () => void;
}

export function OwnerCheckoutCustomizer({
  gateways,
  initialDesign,
  onSaved,
  onNotice,
  onOpenGateways,
}: CheckoutCustomizerProps) {
  const [design, setDesign] = useState<CheckoutDesignConfig>({
    ...DEFAULT_CHECKOUT_DESIGN,
    ...initialDesign,
  });
  const [saving, setSaving] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'desktop'>('mobile');
  const [previewBrand, setPreviewBrand] = useState('AkSpin');
  const [previewAmount, setPreviewAmount] = useState(500);
  const [previewMethodCode, setPreviewMethodCode] = useState<string>('bkash');
  const [previewAccountType, setPreviewAccountType] = useState<'personal' | 'agent' | 'merchant'>('agent');
  const currentBranding = useSiteBranding();
  const [siteBrandName, setSiteBrandName] = useState(currentBranding.brandName);
  const [siteLogoUrl, setSiteLogoUrl] = useState(currentBranding.logoUrl);
  const [savingBrand, setSavingBrand] = useState(false);

  useEffect(() => {
    setSiteBrandName(currentBranding.brandName);
    setSiteLogoUrl(currentBranding.logoUrl);
  }, [currentBranding.brandName, currentBranding.logoUrl]);

  async function handleSiteLogoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToCompressedDataUrl(file, 320);
      setSiteLogoUrl(dataUrl);
    } catch (err: any) {
      onNotice(`Error: ${err.message || 'Could not process logo'}`);
    } finally {
      e.target.value = '';
    }
  }

  async function handleSaveSiteBranding() {
    setSavingBrand(true);
    try {
      const saved = await apiFetch<SiteBranding>('/admin/branding', {
        method: 'POST',
        authRole: 'admin',
        body: JSON.stringify({
          brandName: siteBrandName.trim() || 'BijliPay',
          logoUrl: siteLogoUrl.trim() || '/bijlipay-logo.svg',
        }),
      });
      broadcastBrandingUpdate(saved);
      onNotice('Permanent Brand Logo & Name saved across all pages!');
    } catch (err: any) {
      onNotice(`Error: ${err.message}`);
    } finally {
      setSavingBrand(false);
    }
  }

  useEffect(() => {
    setDesign({ ...DEFAULT_CHECKOUT_DESIGN, ...initialDesign });
  }, [initialDesign]);

  const activeGateways = gateways.filter((g) => g.isActive);
  const previewSource = activeGateways.length > 0 ? activeGateways : gateways;
  const previewWalletsAll: CheckoutWalletItem[] = previewSource.map((g, idx) => ({
    id: g.id,
    gatewayCode: g.code,
    gatewayName: g.name,
    accentColor: g.accentColor || '#2563EB',
    logoUrl: g.logoUrl || null,
    category: g.category,
    accountType: g.category === 'bank' ? 'bank' : previewAccountType,
    accountValue:
      g.category === 'bank'
        ? 'AC: 2050123456789'
        : g.category === 'crypto'
          ? 'PayID: 782910442'
          : `0177459456${(idx + 4) % 10}`,
    instructions: null,
  }));
  const selectedPreviewWallet =
    previewWalletsAll.find((w) => w.gatewayCode.toLowerCase() === previewMethodCode.toLowerCase()) ||
    previewWalletsAll[0];
  const previewWallets = selectedPreviewWallet ? [selectedPreviewWallet] : previewWalletsAll;

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToCompressedDataUrl(file, 260);
      setDesign((prev) => ({ ...prev, logoUrl: dataUrl }));
    } catch (err: any) {
      onNotice(`Error: ${err.message || 'Could not process logo'}`);
    } finally {
      e.target.value = '';
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      const saved = await apiFetch<CheckoutDesignConfig>('/admin/checkout-design', {
        method: 'POST',
        authRole: 'admin',
        body: JSON.stringify(design),
      });
      onSaved(saved);
      onNotice('Checkout page design saved! Live for all integrated websites.');
    } catch (err: any) {
      onNotice(`Error: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-12 items-start">
      {/* Left: Owner Customization Controls */}
      <div className="xl:col-span-6 space-y-5">
        {/* Permanent Global Site Brand Logo Card */}
        <div className="rounded-2xl border border-blue-200/80 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900">Site Brand Logo (Permanent SVG / Image)</h2>
              <p className="text-xs text-slate-500">
                Saved permanently in PostgreSQL — updates Login, Client Portal, Owner Panel &amp; Checkout logo
              </p>
            </div>
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1 shadow-xs flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={siteLogoUrl || '/bijlipay-logo.svg'} alt="Brand Logo" className="h-full w-full object-contain" />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Brand Name</label>
              <input
                value={siteBrandName}
                onChange={(e) => setSiteBrandName(e.target.value)}
                placeholder="BijliPay"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Upload New Logo (SVG / PNG / WEBP)</label>
              <div className="flex items-center gap-2">
                <label className="flex-1 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5 text-blue-600" /> Upload SVG/Image
                  <input
                    type="file"
                    accept="image/svg+xml,image/png,image/jpeg,image/webp"
                    onChange={handleSiteLogoFile}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => { setSiteBrandName(DEFAULT_BRANDING.brandName); setSiteLogoUrl(DEFAULT_BRANDING.logoUrl); }}
                  title="Reset to default BijliPay SVG"
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveSiteBranding}
            disabled={savingBrand}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {savingBrand ? 'Saving...' : 'Save Permanent Brand Logo'}
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-black text-slate-900">Checkout Page Customizer</h2>
              <p className="text-xs text-slate-500">
                Owner-only global checkout design shown to customers after website integration
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenGateways}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              Change Gateway Icons →
            </button>
          </div>

          {/* Quick Presets */}
          <div>
            <label className="mb-2 block text-xs font-bold text-slate-700">Quick Theme Presets</label>
            <div className="flex flex-wrap gap-2">
              {THEME_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() =>
                    setDesign((prev) => ({
                      ...prev,
                      headerBgStart: p.headerBgStart,
                      headerBgEnd: p.headerBgEnd,
                      primaryColor: p.primaryColor,
                      cardStyle: p.cardStyle,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-blue-400 hover:bg-white transition"
                >
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ background: `linear-gradient(135deg, ${p.headerBgStart}, ${p.headerBgEnd})` }}
                  />
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {/* Header Style & Language */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Header Card Style</label>
              <select
                value={design.cardStyle}
                onChange={(e) => setDesign({ ...design, cardStyle: e.target.value as any })}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              >
                <option value="cashier">BDT Cashier (GoldPay Style)</option>
                <option value="clean">Clean Top Accent (Light)</option>
                <option value="gradient">Full Gradient Banner</option>
                <option value="minimal">Minimal Bank White</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Default Language</label>
              <select
                value={design.language}
                onChange={(e) => setDesign({ ...design, language: e.target.value as any })}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              >
                <option value="bn">বাংলা Default (with EN | বাং Toggle)</option>
                <option value="en">English Default (with EN | বাং Toggle)</option>
                <option value="bn-en">বাংলা + English Combined</option>
              </select>
            </div>
          </div>

          {/* Color Pickers */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600">
                {design.cardStyle === 'cashier' ? 'Top Logo Bar Color' : 'Header Start Color'}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={design.headerBgStart}
                  onChange={(e) => setDesign({ ...design, headerBgStart: e.target.value })}
                  className="h-9 w-10 cursor-pointer rounded-lg border border-slate-300 p-0.5"
                />
                <input
                  value={design.headerBgStart}
                  onChange={(e) => setDesign({ ...design, headerBgStart: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 font-mono text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600">
                {design.cardStyle === 'cashier' ? 'Amount / Green Bar Color' : 'Header End Color'}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={design.headerBgEnd}
                  onChange={(e) => setDesign({ ...design, headerBgEnd: e.target.value })}
                  className="h-9 w-10 cursor-pointer rounded-lg border border-slate-300 p-0.5"
                />
                <input
                  value={design.headerBgEnd}
                  onChange={(e) => setDesign({ ...design, headerBgEnd: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 font-mono text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600">Primary Button Color</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={design.primaryColor}
                  onChange={(e) => setDesign({ ...design, primaryColor: e.target.value })}
                  className="h-9 w-10 cursor-pointer rounded-lg border border-slate-300 p-0.5"
                />
                <input
                  value={design.primaryColor}
                  onChange={(e) => setDesign({ ...design, primaryColor: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 font-mono text-xs"
                />
              </div>
            </div>
          </div>

          {/* Checkout Logo */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">Checkout Header Logo (Optional)</label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5 text-blue-600" /> Upload Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              {design.logoUrl && (
                <button
                  type="button"
                  onClick={() => setDesign({ ...design, logoUrl: null })}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove Logo
                </button>
              )}
            </div>
          </div>

          {/* Text Fields */}
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Top Tagline / Header Title</label>
              <input
                value={design.headerTitle}
                onChange={(e) => setDesign({ ...design, headerTitle: e.target.value })}
                placeholder="BijliPay Secure Checkout"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Optional Notice Banner (leave empty to hide)</label>
              <input
                value={design.customNotice}
                onChange={(e) => setDesign({ ...design, customNotice: e.target.value })}
                placeholder="e.g. অনুগ্রহ করে সঠিক পরিমাণ টাকা Send Money করে TrxID দিন।"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Footer Trust Text</label>
              <input
                value={design.footerText}
                onChange={(e) => setDesign({ ...design, footerText: e.target.value })}
                placeholder="Secured by BijliPay Automated Verification"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="flex flex-wrap gap-5 pt-1 text-xs font-semibold text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={design.showTimer}
                onChange={(e) => setDesign({ ...design, showTimer: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Show 15-min Countdown Timer
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={design.showOrderMeta}
                onChange={(e) => setDesign({ ...design, showOrderMeta: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Show Order ID &amp; Customer Name
            </label>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-500/20 hover:opacity-95 disabled:opacity-50"
            >
              {saving ? 'Saving...' : <><Check className="h-4 w-4" /> Save Live Design</>}
            </button>
            <button
              type="button"
              onClick={() => setDesign(DEFAULT_CHECKOUT_DESIGN)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        </div>
      </div>

      {/* Right: Real-Time Live Interactive Preview */}
      <div className="xl:col-span-6 xl:sticky xl:top-20 space-y-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">Live Checkout Preview</h3>
              <p className="text-[11px] text-slate-500">
                Exact view customers see after website integration (clickable preview)
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setPreviewDevice('mobile')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  previewDevice === 'mobile' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-600'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" /> Mobile
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('desktop')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  previewDevice === 'desktop' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-600'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" /> Desktop
              </button>
            </div>
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
            <input
              value={previewBrand}
              onChange={(e) => setPreviewBrand(e.target.value)}
              placeholder="Sample Brand Name"
              className="flex-1 min-w-[120px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800"
            />
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <span className="font-bold text-slate-500">BDT</span>
              <input
                type="number"
                value={previewAmount}
                onChange={(e) => setPreviewAmount(Number(e.target.value) || 0)}
                className="w-16 bg-transparent text-xs font-bold text-slate-800 focus:outline-none"
              />
            </div>
            <select
              value={previewAccountType}
              onChange={(e) => setPreviewAccountType(e.target.value as any)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700"
            >
              <option value="agent">Agent (Cash Out)</option>
              <option value="personal">Personal (Send Money)</option>
              <option value="merchant">Merchant (Payment)</option>
            </select>
          </div>

          {/* Clickable Method Preview Tabs (Simulates clicking bKash / Nagad / Rocket / Upay on client site) */}
          <div className="mb-4 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 mr-1">Preview Method:</span>
            {previewWalletsAll.slice(0, 6).map((w) => {
              const active = selectedPreviewWallet?.gatewayCode === w.gatewayCode;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setPreviewMethodCode(w.gatewayCode)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                    active ? 'border-slate-900 bg-slate-900 text-white shadow-2xs' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: w.accentColor }} />
                  {w.gatewayName}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-[#F4F5F7] p-3 sm:p-5 flex justify-center">
            <div className={`w-full transition-all duration-200 ${previewDevice === 'mobile' ? 'max-w-[390px]' : 'max-w-[460px]'}`}>
              <CheckoutCard
                design={design}
                brandName={previewBrand || 'AkSpin'}
                transactionId="BP2026DEMO8842"
                customerName="Rahim Ahmed"
                totalAmount={previewAmount}
                currency="BDT"
                status="INITIATED"
                wallets={previewWallets}
                lockedMethod={true}
                previewMode={true}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
