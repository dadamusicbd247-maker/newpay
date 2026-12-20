export interface DocsGeneratorOptions {
  apiBaseUrl: string;
  checkoutBaseUrl: string;
  apiKey?: string;
  secretKey?: string;
  brandName?: string;
  brandDomain?: string;
}

export interface CodeSnippets {
  create: Record<'curl' | 'nodejs' | 'php' | 'laravel' | 'python', string>;
  verify: Record<'curl' | 'nodejs' | 'php' | 'laravel' | 'python', string>;
  webhook: Record<'nodejs' | 'php', string>;
}

export function buildApiSnippets(opts: DocsGeneratorOptions): CodeSnippets {
  const api = opts.apiBaseUrl.replace(/\/+$/, '');
  const key = opts.apiKey || 'YOUR_API_KEY';
  const sec = opts.secretKey || 'YOUR_SECRET_KEY';
  const domain = opts.brandDomain || 'yourdomain.com';

  return {
    create: {
      curl: `curl -X POST ${api}/api/payment/create \\
  -H "Content-Type: application/json" \\
  -H "API-KEY: ${key}" \\
  -H "X-SECRET-KEY: ${sec}" \\
  -d '{
    "cus_name": "Rahim Uddin",
    "cus_email": "rahim@example.com",
    "amount": 500,
    "success_url": "https://${domain}/payment/success",
    "cancel_url": "https://${domain}/payment/cancel",
    "webhook_url": "https://${domain}/api/bijlipay/webhook",
    "metadata": {
      "order_id": "ORD-1001"
    }
  }'`,
      nodejs: `const response = await fetch('${api}/api/payment/create', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'API-KEY': '${key}',
    'X-SECRET-KEY': '${sec}',
  },
  body: JSON.stringify({
    cus_name: 'Rahim Uddin',
    cus_email: 'rahim@example.com',
    amount: 500,
    success_url: 'https://${domain}/payment/success',
    cancel_url: 'https://${domain}/payment/cancel',
    webhook_url: 'https://${domain}/api/bijlipay/webhook',
    metadata: { order_id: 'ORD-1001' },
  }),
});

const data = await response.json();
if (data.status === 1 && data.payment_url) {
  // Redirect customer to data.payment_url
  // Save data.transaction_id in your database
  console.log('Checkout URL:', data.payment_url);
}`,
      php: `<?php
$payload = json_encode([
    'cus_name'    => 'Rahim Uddin',
    'cus_email'   => 'rahim@example.com',
    'amount'      => 500,
    'success_url' => 'https://${domain}/payment/success',
    'cancel_url'  => 'https://${domain}/payment/cancel',
    'webhook_url' => 'https://${domain}/api/bijlipay/webhook',
    'metadata'    => ['order_id' => 'ORD-1001'],
]);

$ch = curl_init('${api}/api/payment/create');
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => $payload,
    CURLOPT_HTTPHEADER     => [
        'Content-Type: application/json',
        'API-KEY: ${key}',
        'X-SECRET-KEY: ${sec}',
    ],
    CURLOPT_TIMEOUT        => 15,
]);
$res = json_decode(curl_exec($ch), true);
curl_close($ch);

if (!empty($res['payment_url'])) {
    header('Location: ' . $res['payment_url']);
    exit;
}`,
      laravel: `use Illuminate\\Support\\Facades\\Http;

$response = Http::withHeaders([
    'API-KEY'      => '${key}',
    'X-SECRET-KEY' => '${sec}',
])->timeout(15)->post('${api}/api/payment/create', [
    'cus_name'    => $user->name,
    'cus_email'   => $user->email,
    'amount'      => 500,
    'success_url' => url('/payment/success'),
    'cancel_url'  => url('/payment/cancel'),
    'webhook_url' => url('/api/bijlipay/webhook'),
    'metadata'    => ['order_id' => $order->id],
]);

$data = $response->json();
if (($data['status'] ?? 0) === 1 && !empty($data['payment_url'])) {
    return redirect()->away($data['payment_url']);
}`,
      python: `import requests

res = requests.post(
    "${api}/api/payment/create",
    headers={
        "Content-Type": "application/json",
        "API-KEY": "${key}",
        "X-SECRET-KEY": "${sec}",
    },
    json={
        "cus_name": "Rahim Uddin",
        "cus_email": "rahim@example.com",
        "amount": 500,
        "success_url": "https://${domain}/payment/success",
        "cancel_url": "https://${domain}/payment/cancel",
        "webhook_url": "https://${domain}/api/bijlipay/webhook",
        "metadata": {"order_id": "ORD-1001"},
    },
    timeout=15,
)
data = res.json()
print("Checkout URL:", data.get("payment_url"))`,
    },
    verify: {
      curl: `curl -X POST ${api}/api/payment/verify \\
  -H "Content-Type: application/json" \\
  -H "API-KEY: ${key}" \\
  -H "X-SECRET-KEY: ${sec}" \\
  -d '{"transaction_id": "BP1234567890"}'`,
      nodejs: `const verifyRes = await fetch('${api}/api/payment/verify', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'API-KEY': '${key}',
    'X-SECRET-KEY': '${sec}',
  },
  body: JSON.stringify({ transaction_id: 'BP1234567890' }),
});

const result = await verifyRes.json();
if (result.status === 'COMPLETED') {
  // Credit order atomically (check idempotency so you never credit twice!)
}`,
      php: `<?php
$ch = curl_init('${api}/api/payment/verify');
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => json_encode(['transaction_id' => 'BP1234567890']),
    CURLOPT_HTTPHEADER     => [
        'Content-Type: application/json',
        'API-KEY: ${key}',
        'X-SECRET-KEY: ${sec}',
    ],
    CURLOPT_TIMEOUT        => 15,
]);
$result = json_decode(curl_exec($ch), true);
curl_close($ch);

if (($result['status'] ?? '') === 'COMPLETED') {
    // Mark order as PAID
}`,
      laravel: `$result = Http::withHeaders([
    'API-KEY'      => '${key}',
    'X-SECRET-KEY' => '${sec}',
])->post('${api}/api/payment/verify', [
    'transaction_id' => $transactionId,
])->json();

if (($result['status'] ?? '') === 'COMPLETED') {
    // Fulfill order
}`,
      python: `import requests

res = requests.post(
    "${api}/api/payment/verify",
    headers={
        "Content-Type": "application/json",
        "API-KEY": "${key}",
        "X-SECRET-KEY": "${sec}",
    },
    json={"transaction_id": "BP1234567890"},
    timeout=15,
).json()

if res.get("status") == "COMPLETED":
    print("Paid!", res.get("amount"), res.get("external_trx_id"))`,
    },
    webhook: {
      nodejs: `import crypto from 'crypto';

// Express / Next.js Webhook Handler
export async function handleBijliPayWebhook(req, res) {
  const rawBody = JSON.stringify(req.body);
  const signature = req.headers['x-bijlipay-signature'];
  const expected = crypto
    .createHmac('sha256', process.env.BIJLIPAY_SECRET_KEY)
    .update(rawBody)
    .digest('hex');

  if (signature !== expected) {
    return res.status(401).json({ error: 'Invalid webhook signature' });
  }

  const { transactionId, status } = req.body;
  // Best practice: always double-verify via POST /api/payment/verify before crediting!
  const verified = await fetch('${api}/api/payment/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'API-KEY': process.env.BIJLIPAY_API_KEY,
      'X-SECRET-KEY': process.env.BIJLIPAY_SECRET_KEY,
    },
    body: JSON.stringify({ transaction_id: transactionId }),
  }).then((r) => r.json());

  if (verified.status === 'COMPLETED') {
    // Credit user/order idempotently (only once per transactionId)
  }

  return res.status(200).json({ received: true, status });
}`,
      php: `<?php
$rawBody = file_get_contents('php://input');
$signature = $_SERVER['HTTP_X_BIJLIPAY_SIGNATURE'] ?? '';
$expected = hash_hmac('sha256', $rawBody, getenv('BIJLIPAY_SECRET_KEY'));

if (!hash_equals($expected, $signature)) {
    http_response_code(401);
    exit('Invalid signature');
}

$data = json_decode($rawBody, true);
$trxId = $data['transactionId'] ?? '';

// Double-verify via POST ${api}/api/payment/verify before crediting!
http_response_code(200);
echo json_encode(['received' => true]);`,
    },
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateStandaloneDocsHtml(opts: DocsGeneratorOptions): string {
  const s = buildApiSnippets(opts);
  const api = opts.apiBaseUrl.replace(/\/+$/, '');
  const checkout = opts.checkoutBaseUrl.replace(/\/+$/, '');
  const generatedAt = new Date().toISOString().split('T')[0];

  const langTabsBlock = (group: string, map: Record<string, string>) => {
    const keys = Object.keys(map);
    const buttons = keys
      .map(
        (k, idx) =>
          `<button class="tab-btn${idx === 0 ? ' active' : ''}" onclick="switchTab('${group}','${k}',this)">${k.toUpperCase()}</button>`,
      )
      .join('');
    const panels = keys
      .map(
        (k, idx) =>
          `<div class="code-panel${idx === 0 ? ' active' : ''}" data-group="${group}" data-lang="${k}"><button class="copy-btn" onclick="copyCode(this)">Copy</button><pre><code>${escapeHtml(map[k])}</code></pre></div>`,
      )
      .join('');
    return `<div class="code-box"><div class="tab-bar">${buttons}</div>${panels}</div>`;
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>BijliPay — Universal Payment Gateway API Documentation</title>
<style>
  :root { --bg:#f8fafc; --card:#ffffff; --border:#e2e8f0; --text:#0f172a; --muted:#475569; --primary:#0284c7; --accent:#06b6d4; --code-bg:#0f172a; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif; background:var(--bg); color:var(--text); line-height:1.6; }
  .layout { display:flex; min-height:100vh; }
  .sidebar { width:260px; background:#fff; border-right:1px solid var(--border); padding:24px 18px; position:sticky; top:0; height:100vh; overflow-y:auto; flex-shrink:0; }
  .brand { font-size:20px; font-weight:900; color:#0f172a; display:flex; align-items:center; gap:10px; }
  .brand-badge { width:34px; height:34px; border-radius:10px; background:linear-gradient(135deg,#06b6d4,#2563eb); color:#fff; display:inline-flex; align-items:center; justify-content:center; font-weight:900; }
  .nav { margin-top:24px; display:flex; flex-direction:column; gap:6px; }
  .nav a { text-decoration:none; color:var(--muted); font-size:13px; font-weight:600; padding:8px 12px; border-radius:10px; }
  .nav a:hover { background:#eff6ff; color:#1d4ed8; }
  .main { flex:1; max-width:960px; margin:0 auto; padding:32px 24px 80px; }
  h1 { font-size:30px; font-weight:900; margin:0 0 8px; }
  h2 { font-size:20px; font-weight:800; margin:36px 0 12px; padding-bottom:8px; border-bottom:1px solid var(--border); }
  h3 { font-size:15px; font-weight:700; margin:20px 0 8px; }
  p { color:var(--muted); font-size:14px; margin:0 0 12px; }
  .card { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:20px; margin:14px 0; box-shadow:0 1px 2px rgba(15,23,42,.04); }
  .pill { display:inline-block; padding:3px 10px; border-radius:999px; font-size:11px; font-weight:800; }
  .pill-post { background:#dbeafe; color:#1d4ed8; }
  .pill-sec { background:#fef3c7; color:#b45309; }
  .pill-ok { background:#dcfce7; color:#15803d; }
  table { width:100%; border-collapse:collapse; font-size:13px; margin:12px 0; background:#fff; border:1px solid var(--border); border-radius:12px; overflow:hidden; }
  th, td { padding:10px 12px; border-bottom:1px solid var(--border); text-align:left; vertical-align:top; }
  th { background:#f8fafc; font-size:11px; text-transform:uppercase; color:#64748b; }
  code { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; background:#f1f5f9; padding:2px 6px; border-radius:6px; font-size:12px; color:#0f172a; }
  .code-box { background:var(--code-bg); border-radius:14px; overflow:hidden; margin:12px 0; border:1px solid #1e293b; }
  .tab-bar { display:flex; gap:4px; padding:8px 10px; background:#020617; border-bottom:1px solid #1e293b; flex-wrap:wrap; }
  .tab-btn { background:transparent; border:none; color:#94a3b8; font-size:11px; font-weight:700; padding:6px 10px; border-radius:8px; cursor:pointer; }
  .tab-btn.active { background:#0284c7; color:#fff; }
  .code-panel { display:none; position:relative; padding:16px; }
  .code-panel.active { display:block; }
  .code-panel pre { margin:0; overflow-x:auto; color:#a7f3d0; font-size:12px; line-height:1.55; }
  .code-panel code { background:transparent; color:inherit; padding:0; }
  .copy-btn { position:absolute; top:10px; right:10px; background:#1e293b; color:#e2e8f0; border:1px solid #334155; padding:4px 10px; border-radius:8px; font-size:11px; font-weight:700; cursor:pointer; }
  .copy-btn:hover { background:#334155; }
  .flow { display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:10px; margin:14px 0; }
  .step { background:#fff; border:1px solid var(--border); border-radius:12px; padding:12px; font-size:12px; }
  .step b { display:block; color:#0284c7; margin-bottom:4px; }
  @media (max-width: 820px) { .layout { flex-direction:column; } .sidebar { width:100%; height:auto; position:static; border-right:none; border-bottom:1px solid var(--border); } .nav { flex-direction:row; flex-wrap:wrap; } }
</style>
</head>
<body>
<div class="layout">
  <aside class="sidebar">
    <div class="brand"><span class="brand-badge">⚡</span> BijliPay API</div>
    <p style="font-size:11px;margin-top:6px;">Universal Integration Guide v2.0<br/>Generated: ${generatedAt}</p>
    <nav class="nav">
      <a href="#overview">1. Overview & Flow</a>
      <a href="#auth">2. 3-Layer Authentication</a>
      <a href="#create">3. Create Payment</a>
      <a href="#verify">4. Verify Payment</a>
      <a href="#webhooks">5. Webhooks & HMAC</a>
      <a href="#agent-keys">6. Downline App-Key API</a>
      <a href="#methods">7. Methods & Errors</a>
      <a href="#android">8. Android SMS Sync</a>
    </nav>
  </aside>
  <main class="main">
    <section id="overview">
      <span class="pill pill-ok">Production Ready • Universal REST API</span>
      <h1 style="margin-top:10px;">BijliPay Payment Gateway API Docs</h1>
      <p>Integrate automated Bangladeshi MFS (bKash, Nagad, Rocket, Upay, CellFin) & Bank payments into any website, SaaS, e-commerce store, or mobile backend using standard JSON REST APIs.</p>
      <div class="card">
        <div><strong>API Base URL:</strong> <code>${escapeHtml(api)}</code></div>
        <div style="margin-top:6px;"><strong>Checkout URL Format:</strong> <code>${escapeHtml(checkout)}/{session_id}</code></div>
      </div>
      <div class="flow">
        <div class="step"><b>1. Create Payment</b>Server calls <code>POST /api/payment/create</code> and receives <code>payment_url</code>.</div>
        <div class="step"><b>2. Customer Pays</b>Redirect customer to <code>payment_url</code> to pay and submit TrxID.</div>
        <div class="step"><b>3. Instant Auto-Match</b>BijliPay verifies TrxID atomically against Android SMS sync in PostgreSQL.</div>
        <div class="step"><b>4. Webhook + Verify</b>BullMQ sends signed Webhook POST & your server confirms via <code>/verify</code>.</div>
      </div>
    </section>

    <section id="auth">
      <h2>2. 3-Layer Security & Authentication</h2>
      <p>Every server-to-server request to <code>/api/payment/create</code> and <code>/api/payment/verify</code> MUST pass all three security checks:</p>
      <table>
        <thead><tr><th>Layer</th><th>Header / Source</th><th>Description</th></tr></thead>
        <tbody>
          <tr><td><strong>1. Brand API Key</strong></td><td><code>API-KEY</code></td><td>Unique Brand key generated inside your BijliPay Client Portal (<code>Brands &amp; Security</code>).</td></tr>
          <tr><td><strong>2. Brand Secret Key</strong></td><td><code>X-SECRET-KEY</code></td><td>Secret key generated inside your Brand settings. Never expose this key in frontend browser code!</td></tr>
          <tr><td><strong>3. Mandatory VPS IP</strong></td><td>Server Outbound IPv4</td><td>Your backend server's public IP MUST be added to the Brand's <strong>VPS IP Whitelist</strong>. Unlisted IPs receive <code>403 Forbidden</code>.</td></tr>
        </tbody>
      </table>
    </section>

    <section id="create">
      <h2>3. Create Payment <span class="pill pill-post">POST /api/payment/create</span></h2>
      <p>Creates a 30-minute checkout session and returns a hosted <code>payment_url</code> to redirect your customer.</p>
      <table>
        <thead><tr><th>Field</th><th>Type</th><th>Required</th><th>Description</th></tr></thead>
        <tbody>
          <tr><td><code>amount</code></td><td>number</td><td>Yes</td><td>Amount to collect (1 to 1,000,000 BDT).</td></tr>
          <tr><td><code>success_url</code></td><td>string</td><td>Yes</td><td>URL where customer is redirected after successful payment.</td></tr>
          <tr><td><code>cancel_url</code></td><td>string</td><td>Yes</td><td>URL where customer is redirected if they cancel checkout.</td></tr>
          <tr><td><code>webhook_url</code></td><td>string</td><td>Recommended</td><td>Your backend endpoint to receive instant server-to-server payment notifications.</td></tr>
          <tr><td><code>cus_name</code></td><td>string</td><td>Optional</td><td>Customer full name shown on checkout receipt.</td></tr>
          <tr><td><code>cus_email</code></td><td>string</td><td>Optional</td><td>Customer email address.</td></tr>
          <tr><td><code>method</code></td><td>string</td><td>Optional</td><td>Lock checkout to a single method (<code>bkash</code>, <code>nagad</code>, <code>rocket</code>, <code>upay</code>).</td></tr>
          <tr><td><code>app_key</code></td><td>string</td><td>Downline Agent</td><td>Agent&apos;s unique <code>app_key</code> generated via <code>POST /api/agent-key/create</code>. Matches TrxID strictly against that agent&apos;s connected Android phone!</td></tr>
          <tr><td><code>receiver_number</code></td><td>string</td><td>Downline Agent</td><td>Agent&apos;s bKash/Nagad/Rocket/Upay number configured in their own panel on your website.</td></tr>
          <tr><td><code>account_type</code></td><td>string</td><td>Optional</td><td><code>personal</code> (default), <code>agent</code>, or <code>merchant</code>.</td></tr>
          <tr><td><code>metadata</code></td><td>object</td><td>Optional</td><td>Custom JSON object (e.g. <code>{"order_id":"ORD-1001"}</code>) returned in <code>/verify</code>.</td></tr>
        </tbody>
      </table>
      ${langTabsBlock('create', s.create)}
      <h3>Success Response (HTTP 201)</h3>
      <div class="code-box"><div class="code-panel active"><pre><code>{
  "status": 1,
  "message": "Payment Link",
  "session_id": "cm...",
  "transaction_id": "BP1234567890",
  "payment_url": "${escapeHtml(checkout)}/cm..."
}</code></pre></div></div>
    </section>

    <section id="verify">
      <h2>4. Verify Payment <span class="pill pill-post">POST /api/payment/verify</span></h2>
      <p>Authoritatively check the real-time status of an order using the <code>transaction_id</code> returned by <code>/create</code>. Always verify before crediting a customer.</p>
      ${langTabsBlock('verify', s.verify)}
      <h3>Response Example (HTTP 200)</h3>
      <div class="code-box"><div class="code-panel active"><pre><code>{
  "cus_name": "Rahim Uddin",
  "cus_email": "rahim@example.com",
  "amount": 500,
  "fee_amount": 0,
  "transaction_id": "BP1234567890",
  "metadata": { "order_id": "ORD-1001" },
  "payment_method": "bkash",
  "external_trx_id": "BKS9X4K2M1",
  "status": "COMPLETED"
}</code></pre></div></div>
      <table>
        <thead><tr><th>Status</th><th>Meaning</th></tr></thead>
        <tbody>
          <tr><td><code>COMPLETED</code></td><td>Payment verified &amp; confirmed. Safe to credit order (enforce idempotency on <code>transaction_id</code>).</td></tr>
          <tr><td><code>PENDING</code></td><td>Awaiting manual review (e.g., Bank transfer slip uploaded).</td></tr>
          <tr><td><code>ERROR</code></td><td>Not paid, expired, cancelled, or failed verification.</td></tr>
        </tbody>
      </table>
    </section>

    <section id="webhooks">
      <h2>5. Webhooks &amp; HMAC-SHA256 Signature</h2>
      <p>When a payment completes, fails, or becomes pending, BijliPay's <strong>Redis BullMQ</strong> worker sends a <code>POST</code> JSON request to your <code>webhook_url</code>. If your server is temporarily unreachable, BullMQ retries automatically up to <strong>5 times</strong> with exponential backoff (5s → 30s → 2m → 10m → 1h).</p>
      <h3>Webhook Headers &amp; Payload</h3>
      <div class="code-box"><div class="code-panel active"><pre><code>Headers:
  Content-Type: application/json
  X-BijliPay-Delivery: &lt;delivery_id&gt;
  X-BijliPay-Signature: &lt;HMAC-SHA256 hex digest of raw JSON body using your Brand SECRET-KEY&gt;

Body:
{
  "paymentMethod": "bkash",
  "transactionId": "BP1234567890",
  "externalTrxId": "BKS9X4K2M1",
  "paymentAmount": 500,
  "paymentFee": 0,
  "status": "completed"
}</code></pre></div></div>
      ${langTabsBlock('webhook', s.webhook)}
    </section>

    <section id="agent-keys">
      <h2>6. iGaming Downline App-Key API <span class="pill pill-sec">1 Domain · 1 VPS · Owner-Only</span></h2>
      <p>For multi-layer websites (<strong>Owner → Admin → Super Agent → Master Agent</strong>) running on a single domain &amp; VPS: only your site&apos;s <strong>Owner</strong> role generates and toggles each downline agent&apos;s <code>app_key</code> via API. Downline agents never log into BijliPay — they save their own bKash/Nagad/Rocket numbers + the Owner&apos;s <code>app_key</code> inside their panel on your website, and paste ONLY that <code>app_key</code> into <code>bijlipay-sms.apk</code>.</p>
      <table>
        <thead><tr><th>Endpoint</th><th>Request Body</th><th>Purpose (Owner-Role Only)</th></tr></thead>
        <tbody>
          <tr><td><code>POST /api/agent-key/create</code></td><td><code>{"agent_username":"master_rahim","layer":"MASTER_AGENT"}</code></td><td>Creates (or returns existing) unique <code>app_key</code> (<code>bp_app_...</code>) for that downline agent.</td></tr>
          <tr><td><code>POST /api/agent-key/toggle</code></td><td><code>{"agent_username":"master_rahim","active":false}</code></td><td>Immediately turns OFF or ON the agent&apos;s Android SMS phone and player deposits.</td></tr>
          <tr><td><code>POST /api/agent-key/list</code></td><td><code>{}</code></td><td>Returns all agent App Keys, live online status, and completed deposit volume.</td></tr>
        </tbody>
      </table>
      <h3>Create Deposit for a Downline Agent&apos;s Player</h3>
      <div class="code-box"><div class="code-panel active"><button class="copy-btn" onclick="copyCode(this)">Copy</button><pre><code>POST ${escapeHtml(api)}/api/payment/create
Headers: API-KEY + X-SECRET-KEY (from your single whitelisted VPS IP)

{
  "amount": 500,
  "method": "bkash",
  "app_key": "bp_app_7a9f2c...",
  "receiver_number": "01711223344",
  "account_type": "personal",
  "cus_name": "Player01",
  "cus_email": "player01@yoursite.com",
  "success_url": "https://yoursite.com/deposit/success",
  "cancel_url": "https://yoursite.com/deposit/cancel",
  "webhook_url": "https://yoursite.com/api/bijlipay/webhook"
}</code></pre></div></div>
    </section>

    <section id="methods">
      <h2>7. Supported Payment Methods &amp; HTTP Status Codes</h2>
      <table>
        <thead><tr><th>Code</th><th>Method</th><th>Verification Mode</th></tr></thead>
        <tbody>
          <tr><td><code>bkash</code>, <code>nagad</code>, <code>rocket</code>, <code>upay</code>, <code>cellfin</code>, <code>tap</code></td><td>Mobile Financial Services (Personal / Agent / Merchant)</td><td>Instant automated SMS TrxID match (PostgreSQL atomic lock)</td></tr>
          <tr><td><code>bank</code>, <code>bbrac</code>, <code>dbbl</code></td><td>Local Bank Transfer</td><td>Pending review → Client approves in Dashboard → Webhook fires</td></tr>
        </tbody>
      </table>
      <table>
        <thead><tr><th>HTTP Code</th><th>Cause &amp; Fix</th></tr></thead>
        <tbody>
          <tr><td><code>200 / 201</code></td><td>Request succeeded.</td></tr>
          <tr><td><code>400</code></td><td>Invalid parameters (check <code>amount</code>, <code>success_url</code>, <code>cancel_url</code>).</td></tr>
          <tr><td><code>401</code></td><td>Invalid <code>API-KEY</code> or missing/wrong <code>X-SECRET-KEY</code> header.</td></tr>
          <tr><td><code>403</code></td><td>Caller VPS IP is not in Brand's Whitelist, OR Client account is suspended.</td></tr>
          <tr><td><code>429</code></td><td>Rate limit exceeded (120 req/min).</td></tr>
        </tbody>
      </table>
    </section>

    <section id="android">
      <h2>8. Android SMS Sync App (1-Field App Key)</h2>
      <p>Download the official <strong>BijliPay SMS Android App</strong> from <code>${escapeHtml(checkout.replace(/\/pay$/, ''))}/bijlipay-sms.apk</code>. Agents paste ONLY their <code>app_key</code> (no email needed) and tap Connect:</p>
      <ul>
        <li><code>POST ${escapeHtml(api)}/api/device-connect</code> — body: <code>{ "app_key" }</code> (also accepts <code>{ "user_email", "device_key" }</code>)</li>
        <li><code>POST ${escapeHtml(api)}/api/add-data</code> — body: <code>{ "app_key", "address", "message" }</code></li>
      </ul>
    </section>
  </main>
</div>
<script>
function switchTab(group, lang, btn) {
  var bar = btn.parentElement;
  bar.querySelectorAll('.tab-btn').forEach(function(b){ b.classList.remove('active'); });
  btn.classList.add('active');
  document.querySelectorAll('.code-panel[data-group="' + group + '"]').forEach(function(p){
    p.classList.toggle('active', p.getAttribute('data-lang') === lang);
  });
}
function copyCode(btn) {
  var text = btn.parentElement.querySelector('code').innerText;
  navigator.clipboard.writeText(text).then(function(){
    var old = btn.innerText; btn.innerText = 'Copied!';
    setTimeout(function(){ btn.innerText = old; }, 1400);
  });
}
</script>
</body>
</html>`;
}
