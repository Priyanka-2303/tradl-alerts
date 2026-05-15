import { normalizeHinglish } from '../data/hinglish';
import type { AlertDraft, Ticker } from '../types';
import { TICKERS } from '../types';

const TICKER_ALIASES: Record<string, Ticker> = {
  reliance: 'RELIANCE',
  ril: 'RELIANCE',
  tcs: 'TCS',
  infy: 'INFY',
  infosys: 'INFY',
};

function findTicker(text: string): Ticker | undefined {
  const lower = text.toLowerCase();
  for (const k of Object.keys(TICKER_ALIASES)) {
    const re = new RegExp(`\\b${k}\\b`, 'i');
    if (re.test(lower)) return TICKER_ALIASES[k];
  }
  for (const t of TICKERS) {
    if (lower.includes(t.toLowerCase())) return t;
  }
  return undefined;
}

function findOperatorAndValue(
  text: string,
): { op: '>' | '<'; value: number } | undefined {
  // patterns: "above 1450", "crosses above 1450", "> 1450", "below 3800", "falls below"
  const above = /(above|crosses?\s+above|crosses?|>|over)\s*[₹$]?\s*([\d,]+(?:\.\d+)?)/i;
  const below = /(below|falls?\s+below|under|<)\s*[₹$]?\s*([\d,]+(?:\.\d+)?)/i;
  let m = text.match(above);
  if (m) return { op: '>', value: parseFloat(m[2].replace(/,/g, '')) };
  m = text.match(below);
  if (m) return { op: '<', value: parseFloat(m[2].replace(/,/g, '')) };
  // bare number with no operator → assume above
  const bare = text.match(/(?:^|\s)[₹$]?\s*([\d,]+(?:\.\d+)?)(?:\s|$)/);
  if (bare) {
    const v = parseFloat(bare[1].replace(/,/g, ''));
    if (v > 10) return { op: '>', value: v };
  }
  return undefined;
}

function findVolume(
  text: string,
): { volMultiplier: number; volWindow: number } | undefined {
  // "volume 2x 20-day", "vol 2.3x 20 day average", "high volume" (no number → return undef)
  const m = text.match(
    /vol(?:ume)?\s+(\d+(?:\.\d+)?)\s*x\s*(?:the\s+)?(\d+)[\s-]?day/i,
  );
  if (m) return { volMultiplier: parseFloat(m[1]), volWindow: parseInt(m[2], 10) };
  const m2 = text.match(/(\d+(?:\.\d+)?)\s*x\s+(?:the\s+)?(\d+)[\s-]?day(?:\s+(?:avg|average))?/i);
  if (m2) return { volMultiplier: parseFloat(m2[1]), volWindow: parseInt(m2[2], 10) };
  return undefined;
}

function findOI(text: string): { threshold: number } | undefined {
  // "OI buildup", "open interest > 50%", "unusual OI"
  if (/\b(oi\s+buildup|unusual\s+oi|open\s+interest\s+buildup)\b/i.test(text)) {
    const m = text.match(/(\d+(?:\.\d+)?)\s*%/);
    return { threshold: m ? parseFloat(m[1]) : 30 };
  }
  return undefined;
}

function pretty(d: AlertDraft): string {
  const t = d.ticker ?? '?';
  const c = d.condition;
  if (!c || !c.kind) return `${t} — incomplete`;
  if (c.kind === 'oi_buildup') {
    const th = (c as { threshold?: number }).threshold ?? 30;
    return `${t} · OI buildup > ${th}% above 5-day avg`;
  }
  const cc = c as {
    op?: '>' | '<';
    value?: number;
    volMultiplier?: number;
    volWindow?: number;
  };
  const op = cc.op === '>' ? 'crosses above' : cc.op === '<' ? 'falls below' : '?';
  const v = cc.value !== undefined ? `₹${cc.value.toLocaleString('en-IN')}` : '?';
  let s = `${t} ${op} ${v}`;
  if (cc.volMultiplier) {
    s += ` · with volume ${cc.volMultiplier}× ${cc.volWindow ?? 20}-day avg`;
  }
  return s;
}

export function parse(rawIn: string): AlertDraft {
  const raw = rawIn.trim();
  const norm = normalizeHinglish(raw);

  const ticker = findTicker(norm);
  const oi = findOI(norm);
  const opVal = findOperatorAndValue(norm);
  const vol = findVolume(norm);

  const missing: string[] = [];
  if (!ticker) missing.push('ticker');

  let condition: AlertDraft['condition'] | undefined;
  if (oi && ticker) {
    condition = { kind: 'oi_buildup', threshold: oi.threshold };
  } else if (opVal) {
    if (vol) {
      condition = {
        kind: 'price_cross_with_volume',
        op: opVal.op,
        value: opVal.value,
        volMultiplier: vol.volMultiplier,
        volWindow: vol.volWindow,
      };
    } else {
      condition = { kind: 'price_cross', op: opVal.op, value: opVal.value };
    }
  } else if (!oi) {
    missing.push('threshold');
  }

  const confidence: AlertDraft['confidence'] =
    !ticker || (!opVal && !oi) ? 'low' : missing.length === 0 ? 'high' : 'partial';

  const draft: AlertDraft = { ticker, condition, raw, confidence, missing };
  draft.preview = pretty(draft);
  return draft;
}

// Detect the "novice" intent so the chat can offer a few canned alerts
export function isNoviceIntent(text: string): boolean {
  const t = text.toLowerCase();
  return (
    /interesting/.test(t) ||
    /anything\s+(important|happening)/.test(t) ||
    /portfolio.*today/.test(t) ||
    /kuch\s+bhi/.test(t)
  );
}
