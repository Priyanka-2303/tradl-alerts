// Pure indicator functions over OHLCV candles. Each returns an array
// aligned 1:1 with the input candles; leading values are NaN until the
// indicator's lookback window is satisfied.
//
// Kept dependency-free so they can be reused server-side or in workers.

import type { Candle } from '../../types';

export type IndicatorPoint = { time: number; value: number };
export type IndicatorSeries = IndicatorPoint[];

// ---------- helpers ----------
const closes = (c: Candle[]) => c.map((k) => k.close);

// ---------- SMA ----------
export function sma(candles: Candle[], window: number): IndicatorSeries {
  const out: IndicatorSeries = [];
  const xs = closes(candles);
  let sum = 0;
  for (let i = 0; i < xs.length; i++) {
    sum += xs[i];
    if (i >= window) sum -= xs[i - window];
    const value = i >= window - 1 ? sum / window : NaN;
    out.push({ time: candles[i].time, value });
  }
  return out;
}

// ---------- EMA ----------
// Standard formula: EMA_t = alpha * close_t + (1 - alpha) * EMA_{t-1}
// Seeded with the SMA of the first `window` values.
export function ema(candles: Candle[], window: number): IndicatorSeries {
  const out: IndicatorSeries = [];
  const xs = closes(candles);
  const alpha = 2 / (window + 1);
  let prev = NaN;
  let seedSum = 0;
  for (let i = 0; i < xs.length; i++) {
    let value = NaN;
    if (i < window - 1) {
      seedSum += xs[i];
    } else if (i === window - 1) {
      seedSum += xs[i];
      value = seedSum / window;
      prev = value;
    } else {
      value = alpha * xs[i] + (1 - alpha) * prev;
      prev = value;
    }
    out.push({ time: candles[i].time, value });
  }
  return out;
}

// ---------- RSI (Wilder's smoothing) ----------
export function rsi(candles: Candle[], window = 14): IndicatorSeries {
  const out: IndicatorSeries = [];
  const xs = closes(candles);
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 0; i < xs.length; i++) {
    if (i === 0) {
      out.push({ time: candles[i].time, value: NaN });
      continue;
    }
    const change = xs[i] - xs[i - 1];
    const gain = Math.max(change, 0);
    const loss = Math.max(-change, 0);

    if (i <= window) {
      avgGain += gain;
      avgLoss += loss;
      if (i === window) {
        avgGain /= window;
        avgLoss /= window;
        const rs = avgLoss === 0 ? Infinity : avgGain / avgLoss;
        out.push({ time: candles[i].time, value: 100 - 100 / (1 + rs) });
      } else {
        out.push({ time: candles[i].time, value: NaN });
      }
    } else {
      avgGain = (avgGain * (window - 1) + gain) / window;
      avgLoss = (avgLoss * (window - 1) + loss) / window;
      const rs = avgLoss === 0 ? Infinity : avgGain / avgLoss;
      out.push({ time: candles[i].time, value: 100 - 100 / (1 + rs) });
    }
  }
  return out;
}

// ---------- MACD ----------
export type MacdSeries = {
  macd: IndicatorSeries; // fast EMA - slow EMA
  signal: IndicatorSeries; // EMA of MACD
  histogram: IndicatorSeries; // MACD - signal
};

export function macd(
  candles: Candle[],
  fast = 12,
  slow = 26,
  signalWindow = 9,
): MacdSeries {
  const fastE = ema(candles, fast);
  const slowE = ema(candles, slow);
  const macdLine: IndicatorSeries = candles.map((c, i) => ({
    time: c.time,
    value: fastE[i].value - slowE[i].value,
  }));

  // EMA of MACD — but MACD has leading NaNs; treat them as undefined and
  // start the signal EMA from the first defined MACD value.
  const signal: IndicatorSeries = candles.map((c) => ({ time: c.time, value: NaN }));
  const alpha = 2 / (signalWindow + 1);
  let prev = NaN;
  let seedSum = 0;
  let seedCount = 0;
  let started = false;
  for (let i = 0; i < macdLine.length; i++) {
    const v = macdLine[i].value;
    if (Number.isNaN(v)) continue;
    if (!started) {
      seedSum += v;
      seedCount += 1;
      if (seedCount === signalWindow) {
        prev = seedSum / signalWindow;
        signal[i].value = prev;
        started = true;
      }
    } else {
      prev = alpha * v + (1 - alpha) * prev;
      signal[i].value = prev;
    }
  }

  const histogram: IndicatorSeries = candles.map((c, i) => ({
    time: c.time,
    value: macdLine[i].value - signal[i].value,
  }));

  return { macd: macdLine, signal, histogram };
}

// ---------- Bollinger Bands ----------
export type BollingerSeries = {
  upper: IndicatorSeries;
  middle: IndicatorSeries;
  lower: IndicatorSeries;
};
export function bollinger(
  candles: Candle[],
  window = 20,
  stdDevMult = 2,
): BollingerSeries {
  const middle = sma(candles, window);
  const upper: IndicatorSeries = [];
  const lower: IndicatorSeries = [];
  const xs = closes(candles);
  for (let i = 0; i < xs.length; i++) {
    if (i < window - 1) {
      upper.push({ time: candles[i].time, value: NaN });
      lower.push({ time: candles[i].time, value: NaN });
      continue;
    }
    const slice = xs.slice(i - window + 1, i + 1);
    const mean = middle[i].value;
    const variance = slice.reduce((s, v) => s + (v - mean) ** 2, 0) / window;
    const sd = Math.sqrt(variance);
    upper.push({ time: candles[i].time, value: mean + stdDevMult * sd });
    lower.push({ time: candles[i].time, value: mean - stdDevMult * sd });
  }
  return { upper, middle, lower };
}

// ---------- Indicator catalog (for parser + autocomplete) ----------
export type IndicatorId = 'EMA' | 'SMA' | 'RSI' | 'MACD' | 'BB_UPPER' | 'BB_LOWER';

export type IndicatorMeta = {
  id: IndicatorId;
  label: string;
  paramLabels: string[]; // e.g. ['period']
  defaultParams: number[];
  // Some indicators have multiple sub-fields (MACD: value/signal/histogram)
  fields?: string[];
  pane: 'price' | 'oscillator';
};

export const INDICATORS: Record<IndicatorId, IndicatorMeta> = {
  EMA: { id: 'EMA', label: 'EMA', paramLabels: ['period'], defaultParams: [20], pane: 'price' },
  SMA: { id: 'SMA', label: 'SMA', paramLabels: ['period'], defaultParams: [50], pane: 'price' },
  RSI: { id: 'RSI', label: 'RSI', paramLabels: ['period'], defaultParams: [14], pane: 'oscillator' },
  MACD: {
    id: 'MACD',
    label: 'MACD',
    paramLabels: ['fast', 'slow', 'signal'],
    defaultParams: [12, 26, 9],
    fields: ['value', 'signal', 'histogram'],
    pane: 'oscillator',
  },
  BB_UPPER: {
    id: 'BB_UPPER',
    label: 'Bollinger upper',
    paramLabels: ['period', 'stdDev'],
    defaultParams: [20, 2],
    pane: 'price',
  },
  BB_LOWER: {
    id: 'BB_LOWER',
    label: 'Bollinger lower',
    paramLabels: ['period', 'stdDev'],
    defaultParams: [20, 2],
    pane: 'price',
  },
};

// ---------- Compute on demand by ID ----------
export function computeIndicator(
  candles: Candle[],
  id: IndicatorId,
  params: number[],
  field?: string,
): IndicatorSeries {
  switch (id) {
    case 'EMA':
      return ema(candles, params[0] ?? 20);
    case 'SMA':
      return sma(candles, params[0] ?? 50);
    case 'RSI':
      return rsi(candles, params[0] ?? 14);
    case 'MACD': {
      const m = macd(candles, params[0] ?? 12, params[1] ?? 26, params[2] ?? 9);
      if (field === 'signal') return m.signal;
      if (field === 'histogram') return m.histogram;
      return m.macd;
    }
    case 'BB_UPPER':
      return bollinger(candles, params[0] ?? 20, params[1] ?? 2).upper;
    case 'BB_LOWER':
      return bollinger(candles, params[0] ?? 20, params[1] ?? 2).lower;
  }
}
