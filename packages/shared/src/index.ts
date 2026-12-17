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
  { code: 'rocket', name: 'Rocket', category: 'mobile', accent: '#8C3494', accountTypes: ['personal', 'agent', 'merchant'], smsSenders: ['rocket', '16216'] },
  { code: 'upay', name: 'Upay', category: 'mobile', accent: '#FFD400', accountTypes: ['personal', 'agent', 'merchant'], smsSenders: ['upay', 'UPAY'] },
  { code: 'cellfin', name: 'CellFin', category: 'mobile', accent: '#0B6E4F', accountTypes: ['personal', 'merchant'], smsSenders: ['cellfin', 'IBBL'] },
  { code: 'tap', name: 'Tap', category: 'mobile', accent: '#00A859', accountTypes: ['personal', 'merchant'], smsSenders: ['tap', 'TAP'] },
  { code: 'okwallet', name: 'OK Wallet', category: 'mobile', accent: '#FF6B00', accountTypes: ['personal', 'merchant'], smsSenders: ['okwallet'] },
  { code: 'surecash', name: 'SureCash', category: 'mobile', accent: '#0072BC', accountTypes: ['personal'], smsSenders: ['surecash'] },
  { code: 'bank', name: 'Local Bank Transfer', category: 'bank', accent: '#1D4ED8', accountTypes: ['bank'], smsSenders: [] },
  { code: 'bbrac', name: 'BRAC Bank', category: 'bank', accent: '#0056A6', accountTypes: ['bank'], smsSenders: [] },
  { code: 'dbbl', name: 'Dutch-Bangla Bank', category: 'bank', accent: '#006838', accountTypes: ['bank'], smsSenders: [] },
  { code: 'binance', name: 'Binance Pay', category: 'crypto', accent: '#F0B90B', accountTypes: ['api'], smsSenders: [] },
  { code: 'paypal', name: 'PayPal', category: 'international', accent: '#003087', accountTypes: ['api'], smsSenders: [] },
];

export interface ParsedSmsResult {
  trxId: string | null;
  amount: number | null;
  senderNumber: string | null;
  detectedMethod: string | null;
}

/**
 * Extracts TrxID, amount, and sender from common Bangladeshi MFS SMS messages
 * (bKash, Nagad, Rocket, Upay, CellFin, Tap).
 */
export function parseMfsSms(address: string, message: string): ParsedSmsResult {
  const clean = message.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  const addrLower = (address || '').toLowerCase();

  let detectedMethod: string | null = null;
  for (const gw of SUPPORTED_GATEWAYS) {
    if (gw.category !== 'mobile') continue;
    if (
      addrLower.includes(gw.code) ||
      gw.smsSenders.some((s) => addrLower.includes(s.toLowerCase())) ||
      clean.toLowerCase().includes(gw.code)
    ) {
      detectedMethod = gw.code;
      break;
    }
  }

  // TrxID / TxnId / Transaction ID patterns
  const trxPatterns = [
    /(?:TrxID|TxnId|TxnID|TxID|Transaction\s*ID|Trans\s*ID)\s*[:#-]?\s*([A-Z0-9]{6,20})/i,
    /\b([A-Z0-9]{8,14})\b(?=\s*(?:at|on|\.|$))/i,
  ];
  let trxId: string | null = null;
  for (const p of trxPatterns) {
    const m = clean.match(p);
    if (m && m[1]) {
      trxId = m[1].toUpperCase();
      break;
    }
  }

  // Amount patterns: "Tk 500.00", "BDT 1,250.50", "Amount: Tk 500"
  const amtPatterns = [
    /(?:received|cash\s*in|payment|credit(?:ed)?|amount)\s*(?:of\s*)?(?:Tk\.?|BDT)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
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

  return { trxId, amount, senderNumber, detectedMethod };
}
