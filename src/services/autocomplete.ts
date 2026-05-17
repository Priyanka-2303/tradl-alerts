// Slot-aware autocomplete. Given the current input text, figures out which
// part of the alert is "next" and returns menu items appropriate to that slot.
//
// Powers the SuggestionMenu below the chat input. The same parser primitives
// (parse) are reused so a value picked from the menu produces the same draft
// as if the user had typed it.

import { parse } from './parser';
import { TICKERS } from '../types';
import type { Ticker, TriggerAction } from '../types';
import { INDICATORS, type IndicatorId } from './indicators';
import { OPERATORS } from '../types';

export type Slot = 'ticker' | 'left' | 'operator' | 'right' | 'action' | 'frequency' | 'done';

export type MenuItem = {
  id: string;
  label: string;
  hint?: string; // one-line description
  symbol?: string; // visual icon
  // Text that will be inserted into the input when the user accepts.
  // Either an absolute replacement or a snippet to append.
  insertText: string;
  // When true, the item is "complete" — accepting it doesn't open a sub-menu.
  terminal?: boolean;
  // Optional sub-menu kind (e.g. picking an indicator opens a period picker)
  opensSubmenu?: 'indicator-params';
  // For non-textual choices (trigger action, frequency) the menu item carries
  // a direct patch to the draft instead of (or in addition to) appending text.
  applyToDraft?: { action?: TriggerAction; frequency?: Frequency };
};

export type Frequency = 'once' | 'once_per_bar' | 'every_tick';

export type AutocompleteState = {
  nextSlot: Slot;
  title: string; // e.g. "Pick an operator"
  items: MenuItem[];
};

const COMMON_PERIODS: Record<IndicatorId, number[]> = {
  EMA: [9, 12, 20, 50, 200],
  SMA: [20, 50, 100, 200],
  RSI: [14, 21],
  MACD: [12], // composite default
  BB_UPPER: [20],
  BB_LOWER: [20],
};

// Quick check: does the text already mention a ticker?
function hasTicker(text: string): Ticker | undefined {
  const lower = text.toLowerCase();
  const aliases: Record<string, Ticker> = {
    reliance: 'RELIANCE',
    ril: 'RELIANCE',
    tcs: 'TCS',
    infy: 'INFY',
    infosys: 'INFY',
  };
  for (const k of Object.keys(aliases)) {
    if (new RegExp(`\\b${k}\\b`, 'i').test(lower)) return aliases[k];
  }
  return undefined;
}

function appendWithSpace(existing: string, addition: string): string {
  const trimmed = existing.replace(/\s+$/, '');
  return trimmed.length === 0 ? addition : `${trimmed} ${addition}`;
}

function tickerItem(text: string, t: Ticker): MenuItem {
  return {
    id: `ticker_${t}`,
    label: t,
    hint: 'Ticker',
    insertText: appendWithSpace(text, t),
    terminal: false,
  };
}

function indicatorItem(text: string, id: IndicatorId, period?: number): MenuItem {
  const meta = INDICATORS[id];
  const label = period !== undefined ? `${meta.label}(${period})` : meta.label;
  const insertText = appendWithSpace(text, period !== undefined ? `${meta.label} ${period}` : meta.label);
  return {
    id: `${id}_${period ?? 'pick'}`,
    label,
    hint: period !== undefined ? meta.label : 'Pick a period',
    insertText,
    terminal: period !== undefined,
    opensSubmenu: period === undefined ? 'indicator-params' : undefined,
  };
}

function operatorItem(text: string, op: typeof OPERATORS[number]): MenuItem {
  return {
    id: `op_${op.id}`,
    label: op.label,
    hint: op.desc,
    symbol: op.symbol,
    insertText: appendWithSpace(text, op.label),
    terminal: false,
  };
}

function constantItem(text: string, value: number, hint?: string): MenuItem {
  return {
    id: `const_${value}`,
    label: `${value}`,
    hint: hint ?? 'Constant value',
    insertText: appendWithSpace(text, String(value)),
    terminal: true,
  };
}

// Token-level checks for "partial" inputs — the parser only locks in a
// left operand when there's an operator. For autocomplete we want to
// advance slots as soon as keywords appear.
function looksLikeLeftPresent(text: string): boolean {
  const t = text.toLowerCase();
  if (/\b(price|spot|ltp|last\s+price|volume|vol)\b/.test(t)) return true;
  if (/\b(ema|sma|rsi|macd|bollinger|bb)\s*\d*/.test(t)) return true;
  // A bare number after the ticker also counts (e.g. "RELIANCE 1450")
  // but only if followed by no other tokens.
  return false;
}

// Top-level: compute next slot + items.
export function computeAutocomplete(rawText: string): AutocompleteState {
  const text = rawText;
  const trimmed = text.trim();
  const draft = parse(trimmed || 'placeholder'); // parser tolerates partial
  const t = hasTicker(trimmed);

  const c = draft.condition;
  const haveLeft = !!c?.left || looksLikeLeftPresent(trimmed);
  const haveOp = !!c?.op;
  const haveRight = !!c?.right;

  // Heuristic: even with all 3 condition slots filled, if ticker is missing
  // surface it as the next slot since alerts need one.
  if (!t) {
    return {
      nextSlot: 'ticker',
      title: 'Pick a ticker',
      items: TICKERS.map((tt) => tickerItem(text, tt)),
    };
  }

  if (!haveLeft) {
    return {
      nextSlot: 'left',
      title: 'What should the alert watch?',
      items: leftOperandItems(text),
    };
  }
  if (!haveOp) {
    return {
      nextSlot: 'operator',
      title: 'Pick an operator',
      items: OPERATORS.slice(0, 6).map((op) => operatorItem(text, op)),
    };
  }
  if (!haveRight) {
    return {
      nextSlot: 'right',
      title: 'Compare against',
      items: rightOperandItems(text, c?.left?.kind),
    };
  }

  // Condition is complete — surface trigger actions (what happens on fire).
  // This is the slot users almost always skip; surfacing it as a pill row
  // teaches the system can do more than notify.
  return {
    nextSlot: 'action',
    title: 'When it fires…',
    items: actionItems(text),
  };
}

function actionItems(text: string): MenuItem[] {
  return [
    {
      id: 'action_notify',
      label: 'Notify on chart',
      hint: 'Drop a marker + context card at the cross (default)',
      symbol: '🔔',
      insertText: text,
      applyToDraft: { action: { kind: 'notify_on_chart' } },
      terminal: true,
    },
    {
      id: 'action_chain',
      label: 'Chain alert',
      hint: 'Arm another alert when this one fires',
      symbol: '🔗',
      insertText: text,
      applyToDraft: { action: { kind: 'chain', thenArmAlertId: 'pick-on-arm' } },
      terminal: true,
    },
    {
      id: 'action_webhook',
      label: 'Send webhook',
      hint: 'POST the fire context to a URL (mocked)',
      symbol: '↗',
      insertText: text,
      applyToDraft: { action: { kind: 'webhook', url: 'https://example.com/hook' } },
      terminal: true,
    },
    {
      id: 'action_order',
      label: 'Place mock order',
      hint: 'Stub: side + qty, no execution',
      symbol: '💼',
      insertText: text,
      applyToDraft: { action: { kind: 'mock_order', side: 'buy', qty: 1 } },
      terminal: true,
    },
  ];
}

function leftOperandItems(text: string): MenuItem[] {
  // Most-common first; users rarely watch "volume" without a price gate.
  const items: MenuItem[] = [
    {
      id: 'left_price',
      label: 'Price',
      hint: 'Last traded price',
      symbol: '₹',
      insertText: appendWithSpace(text, 'price'),
      terminal: true,
    },
  ];
  // Indicators
  for (const id of ['EMA', 'SMA', 'RSI', 'MACD'] as IndicatorId[]) {
    for (const p of COMMON_PERIODS[id].slice(0, 2)) {
      items.push(indicatorItem(text, id, p));
    }
  }
  items.push({
    id: 'left_volume',
    label: 'Volume',
    hint: 'Tick volume',
    symbol: '▮',
    insertText: appendWithSpace(text, 'volume'),
    terminal: true,
  });
  return items;
}

function rightOperandItems(text: string, leftKind?: string): MenuItem[] {
  const items: MenuItem[] = [];

  if (leftKind === 'indicator') {
    // Right is often another indicator (crossover) — surface common ones
    for (const id of ['EMA', 'SMA'] as IndicatorId[]) {
      for (const p of COMMON_PERIODS[id].slice(0, 2)) {
        items.push(indicatorItem(text, id, p));
      }
    }
  }
  // Useful default constants
  const tInfer = hasTicker(text);
  const defaults: number[] = tInfer === 'RELIANCE' ? [1450, 1500] : tInfer === 'TCS' ? [3900, 4000] : tInfer === 'INFY' ? [1600, 1700] : [];
  for (const v of defaults) items.push(constantItem(text, v, `Common ${tInfer} level`));
  // RSI bands
  if (text.toLowerCase().includes('rsi')) {
    items.push(constantItem(text, 70, 'Overbought threshold'));
    items.push(constantItem(text, 30, 'Oversold threshold'));
  }
  items.push({
    id: 'right_free',
    label: 'a number…',
    hint: 'Type any value',
    insertText: text,
    terminal: true,
  });
  return items;
}
