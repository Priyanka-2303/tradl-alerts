// Pure alert evaluator. Given the candle history, the latest tick, and an
// alert, returns a FireContext when the condition is satisfied — else null.
//
// Kept separate from tickEngine so it can be unit-tested and re-used by a
// future "would this alert have fired in the past?" backtest UI.

import { CANDLES, avgVolume } from '../data/candles';
import type {
  Alert,
  FireContext,
  Operand,
  Operator,
  Tick,
  Ticker,
} from '../types';
import { computeIndicator, INDICATORS } from './indicators';

type ResolvedSeries = {
  current: number;
  previous: number; // value one step back, for crosses_*
};

function resolveOperand(
  operand: Operand,
  ticker: Ticker,
  tick: Tick,
): ResolvedSeries {
  if (operand.kind === 'constant') {
    return { current: operand.value, previous: operand.value };
  }
  if (operand.kind === 'price') {
    // current = live tick; previous = last close before the tick
    const candles = CANDLES[ticker];
    return { current: tick.price, previous: candles[candles.length - 1].close };
  }
  if (operand.kind === 'volume') {
    const candles = CANDLES[ticker];
    return { current: tick.volume, previous: candles[candles.length - 1].volume };
  }
  // indicator
  const candles = CANDLES[ticker];
  const series = computeIndicator(candles, operand.id, operand.params, operand.field);
  // For "current" we use the last fully-formed candle's indicator value.
  // (A real product would recompute on the partial tick.)
  const last = series[series.length - 1]?.value ?? NaN;
  const prev = series[series.length - 2]?.value ?? NaN;
  return { current: last, previous: prev };
}

function applyOperator(
  op: Operator,
  left: ResolvedSeries,
  right: ResolvedSeries,
): boolean {
  switch (op) {
    case 'gt':
      return left.current > right.current;
    case 'lt':
      return left.current < right.current;
    case 'eq_within': {
      const ref = Math.max(Math.abs(left.current), Math.abs(right.current), 1);
      return Math.abs(left.current - right.current) / ref < 0.001;
    }
    case 'crosses_above':
      return left.previous <= right.previous && left.current > right.current;
    case 'crosses_below':
      return left.previous >= right.previous && left.current < right.current;
    case 'enters_range':
      // right is treated as "% band around the value" — simplification for prototype
      return Math.abs(left.current - right.current) / right.current < 0.005;
    case 'exits_range':
      return Math.abs(left.current - right.current) / right.current >= 0.01;
    case 'pct_change_gt': {
      if (!left.previous) return false;
      const pct = ((left.current - left.previous) / left.previous) * 100;
      return pct > right.current;
    }
  }
}

function describeOperand(o: Operand, ticker: Ticker): string {
  if (o.kind === 'constant') return `₹${o.value.toLocaleString('en-IN')}`;
  if (o.kind === 'price') return `${ticker} price`;
  if (o.kind === 'volume') return `${ticker} volume`;
  const meta = INDICATORS[o.id];
  const ps = o.params.length ? `(${o.params.join(',')})` : '';
  const field = o.field && o.field !== 'value' ? ` ${o.field}` : '';
  return `${meta.label}${ps}${field}`;
}

function describeOp(op: Operator): string {
  return op.replace(/_/g, ' ');
}

export function evaluate(alert: Alert, tick: Tick): FireContext | null {
  const c = alert.condition;
  if (!c?.left || !c?.op || !c?.right) return null;

  const left = resolveOperand(c.left, alert.ticker, tick);
  const right = resolveOperand(c.right, alert.ticker, tick);
  if ([left.current, right.current].some(Number.isNaN)) return null;

  if (!applyOperator(c.op, left, right)) return null;

  // Volume gate (if set)
  if (c.volumeGate) {
    const avg = avgVolume(alert.ticker, c.volumeGate.windowDays);
    if (tick.volume / avg < c.volumeGate.multiplier) return null;
  }

  const reason = `${describeOperand(c.left, alert.ticker)} ${describeOp(c.op)} ${describeOperand(c.right, alert.ticker)}`;
  const metrics: { label: string; value: string }[] = [
    { label: describeOperand(c.left, alert.ticker), value: formatNum(left.current) },
    { label: describeOperand(c.right, alert.ticker), value: formatNum(right.current) },
  ];
  if (c.volumeGate) {
    const avg = avgVolume(alert.ticker, c.volumeGate.windowDays);
    metrics.push({
      label: `Vol vs ${c.volumeGate.windowDays}d`,
      value: `${(tick.volume / avg).toFixed(2)}×`,
    });
  }

  return {
    price: tick.price,
    candleTime: CANDLES[alert.ticker][CANDLES[alert.ticker].length - 1].time,
    reason,
    metrics,
  };
}

function formatNum(n: number): string {
  if (n >= 1000) return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return n.toFixed(2);
}
