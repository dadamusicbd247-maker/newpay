'use client';
import { useState } from 'react';
import { BookOpen, Check, Copy, Download, ExternalLink, ShieldCheck } from 'lucide-react';
import { API_URL } from '@/lib/api';
import { buildApiSnippets, generateStandaloneDocsHtml } from '@/lib/docsHtmlGenerator';

interface BrandOption {
  id: string;
  name: string;
  domain: string;
  apiKey: string;
  secretKey?: string | null;
}

interface ApiDocsPanelProps {
  brands?: BrandOption[];
  mode?: 'client' | 'owner' | 'public';
}

const CREATE_LANGS = ['curl', 'nodejs', 'php', 'laravel', 'python'] as const;
const WEBHOOK_LANGS = ['nodejs', 'php'] as const;

export default function ApiDocsPanel({ brands = [], mode = 'public' }: ApiDocsPanelProps) {
  const [selectedBrandId, setSelectedBrandId] = useState<string>(brands[0]?.id || '');
  const [includeKeysInDownload, setIncludeKeysInDownload] = useState<boolean>(false);
  const [createLang, setCreateLang] = useState<(typeof CREATE_LANGS)[number]>('curl');
  const [verifyLang, setVerifyLang] = useState<(typeof CREATE_LANGS)[number]>('curl');
  const [webhookLang, setWebhookLang] = useState<(typeof WEBHOOK_LANGS)[number]>('nodejs');
  const [copiedId, setCopiedId] = useState<string>('');

  const activeBrand = brands.find((b) => b.id === selectedBrandId) || brands[0];
  const checkoutBase =
    typeof window !== 'undefined' ? `${window.location.origin}/pay` : 'https://bijliplay.online/pay';

  const snippets = buildApiSnippets({
    apiBaseUrl: API_URL,
    checkoutBaseUrl: checkoutBase,
    apiKey: mode === 'client' && activeBrand ? activeBrand.apiKey : 'YOUR_API_KEY',
    secretKey: mode === 'client' && activeBrand?.secretKey ? activeBrand.secretKey : 'YOUR_SECRET_KEY',
    brandName: activeBrand?.name,
    brandDomain: mode === 'client' && activeBrand?.domain ? activeBrand.domain : 'yourdomain.com',
  });

  function copy(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1500);
  }

  function handleDownloadHtml() {
    const useLiveKeys = mode === 'client' && includeKeysInDownload && activeBrand;
    const html = generateStandaloneDocsHtml({
      apiBaseUrl: API_URL,
      checkoutBaseUrl: checkoutBase,
      apiKey: useLiveKeys ? activeBrand.apiKey : 'YOUR_API_KEY',
      secretKey: useLiveKeys && activeBrand.secretKey ? activeBrand.secretKey : 'YOUR_SECRET_KEY',
      brandName: useLiveKeys ? activeBrand.name : 'BijliPay',
      brandDomain: useLiveKeys ? activeBrand.domain : 'yourdomain.com',
    });

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = useLiveKeys
      ? `BijliPay-API-Docs-${activeBrand.name.replace(/[^a-zA-Z0-9_-]/g, '')}.html`
      : 'BijliPay-API-Documentation.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Top Header with Corner Download HTML Button */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
              <BookOpen className="h-3.5 w-3.5" /> Universal Integration Docs v2.0
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">BijliPay Gateway API Documentation</h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Works with any website, backend, or language — Node.js, PHP, Laravel, Python, WordPress, or cURL.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode !== 'public' && (
              <a
                href="/docs"
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Open Full Page <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-500/20 hover:opacity-95"
            >
              <Download className="h-4 w-4" /> Download HTML
            </button>
          </div>
        </div>

        {/* Brand Selector & Download Key Option (Client Mode) */}
        {mode === 'client' && brands.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-600">Preview Keys for Brand:</span>
              <select
                value={selectedBrandId || brands[0]?.id}
                onChange={(e) => setSelectedBrandId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-900"
              >
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>{b.name} ({b.domain})</option>
                ))}
              </select>
            </div>
            <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={includeKeysInDownload}
                onChange={(e) => setIncludeKeysInDownload(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Embed selected Brand API &amp; Secret Key in downloaded HTML</span>
            </label>
          </div>
        )}
      </div>

      {/* Base URLs & 3-Layer Security */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5 text-xs">
          <h2 className="text-sm font-black text-slate-900">1. Base Endpoints</h2>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5 font-mono">
            <div><span className="text-slate-500">API Base:</span> <b className="text-blue-700">{API_URL}</b></div>
            <div><span className="text-slate-500">Create:</span> <b>POST {API_URL}/api/payment/create</b></div>
            <div><span className="text-slate-500">Verify:</span> <b>POST {API_URL}/api/payment/verify</b></div>
            <div><span className="text-slate-500">Checkout:</span> <b>{checkoutBase}/&#123;session_id&#125;</b></div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-2 text-xs">
          <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> 2. Mandatory 3-Layer Security
          </h2>
          <ul className="space-y-1.5 text-slate-700 list-disc pl-4">
            <li><b>Header <code>API-KEY</code>:</b> Your Brand&apos;s unique API key.</li>
            <li><b>Header <code>X-SECRET-KEY</code>:</b> Your Brand&apos;s generated Secret Key (server-side only).</li>
            <li><b>Mandatory VPS IP Whitelist:</b> Your server&apos;s public IPv4 must be whitelisted on the Brand — unlisted IPs receive <code>403 Forbidden</code>.</li>
          </ul>
        </div>
      </div>

      {/* Section 3: Create Payment */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-black text-blue-700">POST</span>
            <span className="ml-2 font-mono text-sm font-black text-slate-900">/api/payment/create</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {CREATE_LANGS.map((l) => (
              <button
                key={l}
                onClick={() => setCreateLang(l)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase ${
                  createLang === l ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
            <thead className="bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2">Field</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Required</th>
                <th className="px-3 py-2">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr><td className="px-3 py-2 font-mono font-bold">amount</td><td className="px-3 py-2">number</td><td className="px-3 py-2 text-emerald-700 font-bold">Yes</td><td className="px-3 py-2">Payment amount (1 – 1,000,000 BDT)</td></tr>
              <tr><td className="px-3 py-2 font-mono font-bold">success_url</td><td className="px-3 py-2">string</td><td className="px-3 py-2 text-emerald-700 font-bold">Yes</td><td className="px-3 py-2">Redirect URL after successful payment</td></tr>
              <tr><td className="px-3 py-2 font-mono font-bold">cancel_url</td><td className="px-3 py-2">string</td><td className="px-3 py-2 text-emerald-700 font-bold">Yes</td><td className="px-3 py-2">Redirect URL if customer cancels</td></tr>
              <tr><td className="px-3 py-2 font-mono font-bold">webhook_url</td><td className="px-3 py-2">string</td><td className="px-3 py-2 text-blue-600 font-semibold">Recommended</td><td className="px-3 py-2">Backend URL for instant signed webhook POST</td></tr>
              <tr><td className="px-3 py-2 font-mono font-bold">cus_name / cus_email</td><td className="px-3 py-2">string</td><td className="px-3 py-2 text-slate-500">Optional</td><td className="px-3 py-2">Customer display info on checkout</td></tr>
              <tr><td className="px-3 py-2 font-mono font-bold">method</td><td className="px-3 py-2">string</td><td className="px-3 py-2 text-slate-500">Optional</td><td className="px-3 py-2">Lock checkout to one method (<code>bkash</code>, <code>nagad</code>, <code>rocket</code>, <code>upay</code>)</td></tr>
              <tr><td className="px-3 py-2 font-mono font-bold">app_key</td><td className="px-3 py-2">string</td><td className="px-3 py-2 text-blue-600 font-semibold">Downline Agent</td><td className="px-3 py-2">Agent&apos;s unique App Key generated via <code>/api/agent-key/create</code> (matches SMS strictly on that agent&apos;s phone)</td></tr>
              <tr><td className="px-3 py-2 font-mono font-bold">receiver_number</td><td className="px-3 py-2">string</td><td className="px-3 py-2 text-blue-600 font-semibold">Downline Agent</td><td className="px-3 py-2">Agent&apos;s bKash/Nagad/Rocket/Upay number configured inside their own panel on your site</td></tr>
              <tr><td className="px-3 py-2 font-mono font-bold">account_type</td><td className="px-3 py-2">string</td><td className="px-3 py-2 text-slate-500">Optional</td><td className="px-3 py-2"><code>personal</code> (default), <code>agent</code>, or <code>merchant</code></td></tr>
              <tr><td className="px-3 py-2 font-mono font-bold">metadata</td><td className="px-3 py-2">object</td><td className="px-3 py-2 text-slate-500">Optional</td><td className="px-3 py-2">Custom JSON (e.g. order_id, user_id) echoed back in /verify</td></tr>
            </tbody>
          </table>
        </div>

        <div className="relative rounded-2xl bg-slate-950 p-4 text-xs text-emerald-300">
          <button
            onClick={() => copy(snippets.create[createLang], 'create-code')}
            className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
          >
            {copiedId === 'create-code' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />} Copy
          </button>
          <pre className="overflow-x-auto pr-16">{snippets.create[createLang]}</pre>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs">
          <div className="font-bold text-slate-700 mb-1">Response (HTTP 201 Created):</div>
          <pre className="overflow-x-auto font-mono text-slate-800">{`{
  "status": 1,
  "message": "Payment Link",
  "session_id": "cm...",
  "transaction_id": "BP1234567890",
  "payment_url": "${checkoutBase}/cm..."
}`}</pre>
        </div>
      </div>

      {/* Section 4: Verify Payment */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-black text-emerald-700">POST</span>
            <span className="ml-2 font-mono text-sm font-black text-slate-900">/api/payment/verify</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {CREATE_LANGS.map((l) => (
              <button
                key={l}
                onClick={() => setVerifyLang(l)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase ${
                  verifyLang === l ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div className="relative rounded-2xl bg-slate-950 p-4 text-xs text-cyan-200">
          <button
            onClick={() => copy(snippets.verify[verifyLang], 'verify-code')}
            className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
          >
            {copiedId === 'verify-code' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />} Copy
          </button>
          <pre className="overflow-x-auto pr-16">{snippets.verify[verifyLang]}</pre>
        </div>

        <div className="grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3"><b className="text-emerald-700">COMPLETED</b><p className="mt-1 text-slate-600">Verified &amp; paid. Credit order once (idempotent).</p></div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3"><b className="text-amber-700">PENDING</b><p className="mt-1 text-slate-600">Bank slip uploaded; awaiting manual approval.</p></div>
          <div className="rounded-xl border border-red-200 bg-red-50/50 p-3"><b className="text-red-700">ERROR</b><p className="mt-1 text-slate-600">Unpaid, expired, cancelled, or invalid.</p></div>
        </div>
      </div>

      {/* Section 5: Webhooks & HMAC */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900">5. Webhooks &amp; HMAC-SHA256 Signature</h2>
            <p className="text-xs text-slate-500">BullMQ automatically retries failed webhooks 5x (5s → 30s → 2m → 10m → 1h) with <code>X-BijliPay-Signature</code>.</p>
          </div>
          <div className="flex gap-1">
            {WEBHOOK_LANGS.map((l) => (
              <button
                key={l}
                onClick={() => setWebhookLang(l)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase ${
                  webhookLang === l ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div className="relative rounded-2xl bg-slate-950 p-4 text-xs text-amber-200">
          <button
            onClick={() => copy(snippets.webhook[webhookLang], 'webhook-code')}
            className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
          >
            {copiedId === 'webhook-code' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />} Copy
          </button>
          <pre className="overflow-x-auto pr-16">{snippets.webhook[webhookLang]}</pre>
        </div>
      </div>

      {/* Section 5.5: Owner-Only iGaming Downline Agent App-Key API */}
      <div className="rounded-2xl border border-indigo-200 bg-white p-5 space-y-4">
        <div>
          <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-[11px] font-black text-indigo-700">1 DOMAIN · 1 VPS · OWNER-ONLY</span>
          <h2 className="mt-1.5 text-sm font-black text-slate-900">5B. iGaming Downline App-Key API (Admin / Super / Master Agents)</h2>
          <p className="text-xs text-slate-600">
            Let your site&apos;s <b>Owner Panel</b> generate &amp; toggle unique <code>app_key</code> tokens for every downline agent via API (never expose key generation or ON/OFF to Admin/Super/Master roles). Each agent sets their own bKash/Nagad/Rocket number + <code>app_key</code> inside your site panel, and connects <b>only that 1 App Key</b> in <code>bijlipay-sms.apk</code>.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-3 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="font-mono font-bold text-indigo-700">POST /api/agent-key/create</div>
            <p className="mt-1 text-slate-600">Body: <code>{`{ "agent_username": "master_rahim", "layer": "MASTER_AGENT" }`}</code></p>
            <p className="mt-1 text-slate-500">Returns persistent <code>app_key</code> (<code>bp_app_...</code>). Only Owner role should call this.</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="font-mono font-bold text-indigo-700">POST /api/agent-key/toggle</div>
            <p className="mt-1 text-slate-600">Body: <code>{`{ "agent_username": "master_rahim", "active": false }`}</code></p>
            <p className="mt-1 text-slate-500">Instantly turns OFF/ON both the agent&apos;s Android SMS app and player deposits.</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="font-mono font-bold text-indigo-700">POST /api/agent-key/list</div>
            <p className="mt-1 text-slate-600">Headers: <code>API-KEY</code> + <code>X-SECRET-KEY</code></p>
            <p className="mt-1 text-slate-500">Lists all agent keys, live phone online status, and completed deposit volume.</p>
          </div>
        </div>
      </div>

      {/* Section 6: Status Codes */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-black text-slate-900 mb-3">6. HTTP Error Codes Reference</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {[
            ['400 Bad Request', 'Invalid amount or missing success_url / cancel_url'],
            ['401 Unauthorized', 'Invalid API-KEY or wrong X-SECRET-KEY header'],
            ['403 Forbidden', 'VPS IP not whitelisted or Client account suspended'],
            ['429 Rate Limit', 'Exceeded 120 requests/minute per IP'],
          ].map(([code, desc]) => (
            <div key={code} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="font-mono font-black text-slate-900">{code}</div>
              <div className="mt-1 text-slate-600">{desc}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
