// Deterministic parser. Produces an AlertDraft in the new generalized
// shape: { left operand, operator, right operand, optional volume gate }.
//
// Designed so each extractor is independent — the autocomplete UX (Phase 4)
// will reuse the same primitives to figure out which slot is "next."

import { normalizeHinglish } from '../data/hinglish';
import type { AlertDraft, Operand, Operator, Ticker } from '../types';
import { TICKERS } from '../types';
import { INDICATORS, type IndicatorId } from './indicators';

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

// ---------- Operand extraction ----------
// Try indicator first; otherwise fall back to "price" if a ticker name is
// nearby; otherwise a constant number.
const INDICATOR_PATTERN: Record<string, IndicatorId> = {
  ema: 'EMA',
  sma: 'SMA',
  rsi: 'RSI',
  macd: 'MACD',
  'bollinger upper': 'BB_UPPER',
  'bollinger lower': 'BB_LOWER',
  'bb upper': 'BB_UPPER',
  'bb lower': 'BB_LOWER',
};

function extractOperandAt(text: string, startIdx: number): { operand: Operand; endIdx: number } | null {
  const slice = text.slice(startIdx).toLowerCase().trimStart();
  const offset = startIdx + (text.slice(startIdx).length - text.slice(startIdx).trimStart().length);

  // Indicator: "EMA 20", "RSI 14", "MACD signal"
  for (const key of Object.keys(INDICATOR_PATTERN).sort((a, b) => b.length - a.length)) {
    if (slice.startsWith(key)) {
      const id = INDICATOR_PATTERN[key];
      const rawAfter = slice.slice(key.length);
      const wsBeforeParams = rawAfter.length - rawAfter.trimStart().length;
      const after = rawAfter.trimStart();
      const numMatch = after.match(/^(\d+)(?:\s*,\s*(\d+))?(?:\s*,\s*(\d+))?/);
      const params: number[] = [];
      let consumed = key.length;
      if (numMatch) {
        for (let i = 1; i <= 3; i++) if (numMatch[i]) params.push(parseInt(numMatch[i], 10));
        consumed += wsBeforeParams + numMatch[0].length;
      }
      // MACD optional field
      let field: 'value' | 'signal' | 'histogram' | undefined;
      const tail = slice.slice(consumed).trimStart();
      if (id === 'MACD') {
        if (tail.startsWith('signal')) {
          field = 'signal';
          consumed += tail.indexOf('signal') + 'signal'.length;
        } else if (tail.startsWith('histogram')) {
          field = 'histogram';
          consumed += tail.indexOf('histogram') + 'histogram'.length;
        }
      }
      if (params.length === 0) params.push(...INDICATORS[id].defaultParams);
      return {
        operand: { kind: 'indicator', id, params, field },
        endIdx: offset + consumed,
      };
    }
  }

  // Price keywords
  const priceMatch = slice.match(/^(price|spot|ltp|last\s+price)/);
  if (priceMatch) {
    return { operand: { kind: 'price' }, endIdx: offset + priceMatch[0].length };
  }
  // Volume keywords
  const volMatch = slice.match(/^(volume|vol)\b/);
  if (volMatch) {
    return { operand: { kind: 'volume' }, endIdx: offset + volMatch[0].length };
  }
  // Constant
  const numMatch = slice.match(/^[₹$]?\s*([\d,]+(?:\.\d+)?)/);
  if (numMatch) {
    return {
      operand: { kind: 'constant', value: parseFloat(numMatch[1].replace(/,/g, '')) },
      endIdx: offset + numMatch[0].length,
    };
  }
  return null;
}

// ---------- Operator extraction ----------
const OPERATOR_PATTERNS: Array<[RegExp, Operator]> = [
  [/^crosses?\s+above/i, 'crosses_above'],
  [/^crosses?\s+below/i, 'crosses_below'],
  [/^crosses?/i, 'crosses_above'], // ambiguous → assume above
  [/^(is\s+)?(strictly\s+)?greater\s+than/i, 'gt'],
  [/^(is\s+)?(strictly\s+)?less\s+than/i, 'lt'],
  [/^above/i, 'gt'],
  [/^below/i, 'lt'],
  [/^over/i, 'gt'],
  [/^under/i, 'lt'],
  [/^>=?/, 'gt'],
  [/^<=?/, 'lt'],
  [/^=~|≈/, 'eq_within'],
  [/^equals?\s*\(?±\)?/i, 'eq_within'],
  [/^enters\s+range/i, 'enters_range'],
  [/^exits\s+range/i, 'exits_range'],
  [/^changes?\s+by\s+more\s+than/i, 'pct_change_gt'],
];

// (extractOperatorAt removed — scanOperatorAnywhere does the job and is
//  the only caller now that parse() anchors around the operator.)

// ---------- Volume gate (compound modifier) ----------
function extractVolumeGate(
  text: string,
): { multiplier: number; windowDays: number } | undefined {
  const m = text.match(
    /vol(?:ume)?\s+(\d+(?:\.\d+)?)\s*x\s*(?:the\s+)?(\d+)[\s-]?day/i,
  );
  if (m) return { multiplier: parseFloat(m[1]), windowDays: parseInt(m[2], 10) };
  const m2 = text.match(
    /(\d+(?:\.\d+)?)\s*x\s+(?:the\s+)?(\d+)[\s-]?day(?:\s+(?:avg|average))?/i,
  );
  if (m2) return { multiplier: parseFloat(m2[1]), windowDays: parseInt(m2[2], 10) };
  return undefined;
}

// ---------- Pretty-print ----------
function operandToString(o?: Operand, ticker?: Ticker): string {
  if (!o) return '?';
  if (o.kind === 'price') return ticker ? `${ticker} price` : 'price';
  if (o.kind === 'volume') return 'volume';
  if (o.kind === 'constant') return `₹${o.value.toLocaleString('en-IN')}`;
  if (o.kind === 'indicator') {
    const meta = INDICATORS[o.id];
    const ps = o.params.length ? `(${o.params.join(',')})` : '';
    const f = o.field && o.field !== 'value' ? ` ${o.field}` : '';
    return `${meta.label}${ps}${f}`;
  }
  return '?';
}

function operatorToString(op?: Operator): string {
  if (!op) return '?';
  switch (op) {
    case 'crosses_above': return 'crosses above';
    case 'crosses_below': return 'crosses below';
    case 'gt': return '>';
    case 'lt': return '<';
    case 'eq_within': return '≈';
    case 'enters_range': return 'enters range';
    case 'exits_range': return 'exits range';
    case 'pct_change_gt': return 'changes by >';
  }
}

function pretty(d: AlertDraft): string {
  const t = d.ticker ?? '?';
  const c = d.condition;
  if (!c?.left || !c?.op || !c?.right) {
    const parts = [
      operandToString(c?.left, d.ticker),
      operatorToString(c?.op),
      operandToString(c?.right, d.ticker),
    ];
    return `${t} · ${parts.join(' ')}`;
  }
  let s = `${t} · ${operandToString(c.left, d.ticker)} ${operatorToString(c.op)} ${operandToString(c.right, d.ticker)}`;
  if (c.volumeGate) {
    s += ` · vol ${c.volumeGate.multiplier}× ${c.volumeGate.windowDays}d`;
  }
  return s;
}

// ---------- Top-level parse ----------
// Strategy: find the operator's position in the string, then look for an
// operand immediately to its left and another immediately to its right.
// Robust to real prompts like "Alert me when EMA 9 crosses above EMA 20".
export function parse(rawIn: string): AlertDraft {
  const raw = rawIn.trim();
  const norm = normalizeHinglish(raw);

  const ticker = findTicker(norm);
  const opHit = scanOperatorAnywhere(norm);

  let leftOperand: Operand | undefined;
  let right: { operand: Operand; endIdx: number } | null = null;

  if (opHit) {
    const beforeOp = norm.slice(0, opHit.startIdx).trim();
    leftOperand = scanOperandFromRight(beforeOp);
    right = extractOperandAt(norm, opHit.endIdx);
  }

  // If we have op + right but no left, default to price
  if (!leftOperand && ticker && opHit && right) leftOperand = { kind: 'price' };

  const volumeGate = extractVolumeGate(norm);
  const op = opHit ? { op: opHit.op, endIdx: opHit.endIdx } : null;

  const condition: AlertDraft['condition'] = {};
  if (leftOperand) condition.left = leftOperand;
  if (op) condition.op = op.op;
  if (right) condition.right = right.operand;
  if (volumeGate) condition.volumeGate = volumeGate;

  const missing: string[] = [];
  if (!ticker) missing.push('ticker');
  if (!leftOperand) missing.push('left operand');
  if (!op) missing.push('operator');
  if (!right) missing.push('right operand');

  const confidence: AlertDraft['confidence'] =
    missing.length === 0 ? 'high' : missing.length <= 2 ? 'partial' : 'low';

  const draft: AlertDraft = {
    ticker,
    condition: Object.keys(condition).length ? condition : undefined,
    action: { kind: 'notify_on_chart' },
    frequency: 'once_per_bar',
    raw,
    confidence,
    missing,
  };
  draft.preview = pretty(draft);
  return draft;
}

function scanOperatorAnywhere(
  text: string,
): { op: Operator; startIdx: number; endIdx: number } | null {
  // Patterns are anchored (^) for the original "extract at position" use.
  // Strip the anchor here so we can find an operator anywhere in the text.
  let best: { op: Operator; startIdx: number; endIdx: number } | null = null;
  for (const [re, op] of OPERATOR_PATTERNS) {
    const source = re.source.startsWith('^') ? re.source.slice(1) : re.source;
    // Word boundary only when the pattern starts with a letter, so symbolic
    // operators like `>` still match.
    const prefix = /^[a-zA-Z(]/.test(source) ? '\\b' : '';
    const re2 = new RegExp(`${prefix}${source}`, re.flags.includes('i') ? 'gi' : 'g');
    const m = re2.exec(text);
    if (m && m.index !== undefined) {
      if (!best || m.index < best.startIdx) {
        best = { op, startIdx: m.index, endIdx: m.index + m[0].length };
      }
    }
  }
  return best;
}

// Find the right-most operand in a substring (the one immediately before
// the operator). e.g. for "Alert me when EMA 9" returns EMA(9), not 9.
//
// Strategy: collect all candidates with their consumed [start, end] range,
// prefer the one whose end-position is latest (closest to text end). If
// ranges tie, prefer the one that starts earliest (longer match).
function scanOperandFromRight(text: string): Operand | undefined {
  type Candidate = { operand: Operand; startIdx: number; endIdx: number };
  const cands: Candidate[] = [];
  const lower = text.toLowerCase();

  for (const key of Object.keys(INDICATOR_PATTERN).sort((a, b) => b.length - a.length)) {
    let from = 0;
    while (true) {
      const idx = lower.indexOf(key, from);
      if (idx < 0) break;
      const r = extractOperandAt(text, idx);
      if (r) cands.push({ operand: r.operand, startIdx: idx, endIdx: r.endIdx });
      from = idx + key.length;
    }
  }
  for (const kw of ['last price', 'price', 'spot', 'ltp', 'volume', 'vol']) {
    const idx = lower.lastIndexOf(kw);
    if (idx >= 0) {
      const r = extractOperandAt(text, idx);
      if (r) cands.push({ operand: r.operand, startIdx: idx, endIdx: r.endIdx });
    }
  }
  // Trailing number → constant (only if not already inside another candidate)
  const numMatch = text.match(/[₹$]?\s*([\d,]+(?:\.\d+)?)\s*$/);
  if (numMatch) {
    const idx = text.length - numMatch[0].length + (numMatch[0].length - numMatch[0].trimStart().length);
    const insideOther = cands.some((c) => idx >= c.startIdx && idx < c.endIdx);
    if (!insideOther) {
      cands.push({
        operand: { kind: 'constant', value: parseFloat(numMatch[1].replace(/,/g, '')) },
        startIdx: idx,
        endIdx: text.length,
      });
    }
  }

  if (cands.length === 0) return undefined;
  cands.sort((a, b) => b.endIdx - a.endIdx || a.startIdx - b.startIdx);
  return cands[0].operand;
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
