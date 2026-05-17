// Deterministic color per (indicator, params) so the user learns the
// legend once. We use a small fixed palette and hash (id, params) into it.

import type { Operand } from '../../types';
import type { IndicatorId } from './index';

// Palette tuned for the dark chart background — readable but quieter than
// the candle red/green and the accent blue used for alert fire.
const PALETTE = [
  '#f59e0b', // amber
  '#a78bfa', // violet
  '#22d3ee', // cyan
  '#fb7185', // rose
  '#facc15', // yellow
  '#34d399', // emerald
  '#60a5fa', // sky
  '#fb923c', // orange
];

export type IndicatorKey = string; // canonical "EMA(9)" / "RSI(14)/value"

export function indicatorKey(id: IndicatorId, params: number[], field?: string): IndicatorKey {
  const ps = params.length ? `(${params.join(',')})` : '';
  const f = field && field !== 'value' ? `/${field}` : '';
  return `${id}${ps}${f}`;
}

export function operandKey(o: Operand): IndicatorKey | null {
  if (o.kind !== 'indicator') return null;
  return indicatorKey(o.id, o.params, o.field);
}

// Stable color from key — fixed mapping for common params, hash fallback.
const FIXED: Record<string, string> = {
  'EMA(9)': '#f59e0b',
  'EMA(12)': '#fb923c',
  'EMA(20)': '#a78bfa',
  'EMA(50)': '#22d3ee',
  'EMA(200)': '#60a5fa',
  'SMA(20)': '#facc15',
  'SMA(50)': '#34d399',
  'SMA(100)': '#fb7185',
  'SMA(200)': '#60a5fa',
  'RSI(14)': '#a78bfa',
  'RSI(21)': '#f59e0b',
};

export function colorFor(key: IndicatorKey): string {
  if (FIXED[key]) return FIXED[key];
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
