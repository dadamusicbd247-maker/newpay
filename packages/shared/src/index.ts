export type PaymentCategory = 'mobile' | 'bank' | 'crypto' | 'international';

export interface GatewayDefinition {
  code: string;
  name: string;
  category: PaymentCategory;
  accent: string;
  accountTypes: string[];
  smsSenders: string[];
}

export const SUPPORTED_GATEWAYS: GatewayDefinition[] = [
  { code: 'bkash', name: 'bKash', category: 'mobile', accent: '#E2136E', accountTypes: ['personal', 'agent', 'merchant'], smsSenders: ['bkash', 'bKash'] },
  { code: 'nagad', name: 'Nagad', category: 'mobile', accent: '#F26522', accountTypes: ['personal', 'agent', 'merchant'], smsSenders: ['nagad', 'NAGAD'] },
  { code: 'rocket', name: 'Rocket', category: 'mobile', accent: '#8C3494', accountTypes: ['personal', 'agent', 'merchant'], smsSenders: ['rocket', '16216', 'dbbl', 'dbblrocket'] },
  { code: 'upay', name: 'Upay', category: 'mobile', accent: '#FFD400', accountTypes: ['personal', 'agent', 'merchant'], smsSenders: ['upay', 'UPAY'] },
  { code: 'cellfin', name: 'CellFin', category: 'mobile', accent: '#0B6E4F', accountTypes: ['personal', 'merchant'], smsSenders: ['cellfin', 'IBBL'] },
  { code: 'tap', name: 'Tap', category: 'mobile', accent: '#00A859', accountTypes: ['personal', 'merchant'], smsSenders: ['tap', 'TAP', 'trustaxiatapay'] },
  { code: 'okwallet', name: 'OK Wallet', category: 'mobile', accent: '#FF6B00', accountTypes: ['personal', 'merchant'], smsSenders: ['okwallet'] },
  { code: 'surecash', name: 'SureCash', category: 'mobile', accent: '#0072BC', accountTypes: ['personal'], smsSenders: ['surecash'] },
  { code: 'bank', name: 'Local Bank Transfer', category: 'bank', accent: '#1D4ED8', accountTypes: ['bank'], smsSenders: [] },
  { code: 'bbrac', name: 'BRAC Bank', category: 'bank', accent: '#0056A6', accountTypes: ['bank'], smsSenders: [] },
  { code: 'dbbl', name: 'Dutch-Bangla Bank', category: 'bank', accent: '#006838', accountTypes: ['bank'], smsSenders: [] },
  { code: 'binance', name: 'Binance Pay', category: 'crypto', accent: '#F0B90B', accountTypes: ['api'], smsSenders: [] },
  { code: 'paypal', name: 'PayPal', category: 'international', accent: '#003087', accountTypes: ['api'], smsSenders: [] },
];

/** Exact normalized allowlist of official Bangladeshi MFS SMS Sender IDs */
const OFFICIAL_SENDER_TO_GATEWAY: Record<string, string> = {
  bkash: 'bkash',
  nagad: 'nagad',
  rocket: 'rocket',
  '16216': 'rocket',
  dbbl: 'rocket',
  dbblrocket: 'rocket',
  upay: 'upay',
  cellfin: 'cellfin',
  ibbl: 'cellfin',
  tap: 'tap',
  trustaxiatapay: 'tap',
  okwallet: 'okwallet',
  surecash: 'surecash',
};

/**
 * Resolves an SMS sender address STRICTLY against official MFS Sender IDs.
 * Rejects all normal personal/mobile phone numbers (e.g. 017..., +88018..., etc.).
 */
export function resolveOfficialMfsSender(address: string): string | null {
  const raw = String(address || '').trim();
  if (!raw) return null;

  // Reject any standard phone number (7+ digits, or starting with +880 / 880 / 01)
  const digitsOnly = raw.replace(/[\s\-()+]/g, '');
  if (/^\d{7,}$/.test(digitsOnly) || /^(?:\+?88)?01\d{9}$/.test(digitsOnly)) {
    return null;
  }

  const normalized = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  return OFFICIAL_SENDER_TO_GATEWAY[normalized] || null;
}

export function isOfficialMfsSender(address: string): boolean {
  return resolveOfficialMfsSender(address) !== null;
}

/**
 * Classifies whether an MFS SMS is an INCOMING credit/deposit (Personal Send Money received,
 * Agent Cash-Out from customer, Merchant Payment received) vs an OUTGOING debit.
 */
export function isIncomingCreditSms(message: string): boolean {
  const text = String(message || '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!text) return false;

  // Hard reject obvious outgoing / non-deposit notifications
  const outgoingPatterns = [
    /\byou have sent\b/i,
    /\bsend money\s+(?:of\s+)?(?:tk\.?|bdt)\s*[0-9,]+(?:\.[0-9]{1,2})?\s+to\b/i,
    /\bsend money\s+successful\b/i,
    /\bcash[\s-]?out\s+(?:of\s+)?(?:tk\.?|bdt)\s*[0-9,]+(?:\.[0-9]{1,2})?\s+to\b/i,
    /\byou have paid\b/i,
    /\bpayment\s+(?:of\s+)?(?:tk\.?|bdt)\s*[0-9,]+(?:\.[0-9]{1,2})?\s+to\b/i,
    /\bmobile\s*recharge\b/i,
    /\bbill\s*pay\b/i,
    /\bpay\s*bill\b/i,
    /\bdebited\b/i,
    /\botp\b/i,
    /\bverification code\b/i,
    /\bdo not share\b/i,
  ];
  if (outgoingPatterns.some((rx) => rx.test(text))) {
    return false;
  }

  // Require an explicit incoming credit phrase
  const incomingPatterns = [
    /\byou have received\b/i,
    /\bmoney received\b/i,
    /\bpayment received\b/i,
    /\bcash[\s-]?in\b/i,
    /\bcash[\s-]?out\b[\s\S]{0,45}\b(?:from|received)\b/i,
    /\breceived\s+(?:payment\s+)?(?:of\s+)?(?:tk\.?|bdt)/i,
    /(?:tk\.?|bdt)\s*[0-9,]+(?:\.[0-9]{1,2})?\s*received\s+from\b/i,
    /\bpayment\b[\s\S]{0,45}\bfrom\s*(?:a\/c\s*[:#-]?\s*)?(?:\+?88)?01[3-9]\d{8}/i,
    /\bcredited\b/i,
  ];
  return incomingPatterns.some((rx) => rx.test(text));
}

export interface ParsedSmsResult {
  trxId: string | null;
  amount: number | null;
  senderNumber: string | null;
  detectedMethod: string | null;
  isOfficialSender: boolean;
  isIncomingCredit: boolean;
}

/**
 * Strict parser for official Bangladeshi MFS deposit SMS messages
 * (bKash, Nagad, Rocket, Upay, CellFin, Tap, OK Wallet, SureCash).
 */
export function parseMfsSms(address: string, message: string): ParsedSmsResult {
  const clean = String(message || '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  const detectedMethod = resolveOfficialMfsSender(address);
  const isOfficialSender = detectedMethod !== null;
  const isIncomingCredit = isIncomingCreditSms(clean);

  // Strict explicit TrxID / TxnId / Transaction ID patterns (never matches generic English words)
  const trxPatterns = [
    /(?:TrxID|TxnId|TxnID|TxID|Trx\s*ID|Txn\s*ID|Transaction\s*ID|Trans\s*ID)\s*[:#-]?\s*([A-Z0-9]{6,20})\b/i,
  ];
  let trxId: string | null = null;
  for (const p of trxPatterns) {
    const m = clean.match(p);
    if (m && m[1]) {
      trxId = m[1].toUpperCase();
      break;
    }
  }

  // Transaction amount patterns (prioritized BEFORE "Balance Tk ..." so we never read account balance)
  const amtPatterns = [
    /(?:received|cash[\s-]?in|cash[\s-]?out|payment|credit(?:ed)?|amount)\s*[:\-]?\s*(?:of\s*)?(?:Tk\.?|BDT)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
    /(?:Tk\.?|BDT)\s*([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:received|credited)/i,
    /(?:Tk\.?|BDT)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
  ];
  let amount: number | null = null;
  for (const p of amtPatterns) {
    const m = clean.match(p);
    if (m && m[1]) {
      const parsed = Number(m[1].replace(/,/g, ''));
      if (!Number.isNaN(parsed) && parsed > 0) {
        amount = parsed;
        break;
      }
    }
  }

  const phoneMatch = clean.match(/(?:\+?88)?(01[3-9]\d{8})/);
  const senderNumber = phoneMatch ? phoneMatch[1] : null;

  return {
    trxId,
    amount,
    senderNumber,
    detectedMethod,
    isOfficialSender,
    isIncomingCredit,
  };
}
