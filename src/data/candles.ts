import type { Candle, Ticker } from '../types';

// Deterministic pseudo-random for repeatable demo
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function genSeries(opts: {
  seed: number;
  start: number; // starting close
  drift: number; // per-day mean drift
  vol: number; // daily volatility
  baseVolume: number;
  days: number;
  endTime: number; // unix seconds for last candle
}): Candle[] {
  const rand = mulberry32(opts.seed);
  const out: Candle[] = [];
  let prevClose = opts.start;
  const dayInSec = 24 * 60 * 60;
  for (let i = opts.days - 1; i >= 0; i--) {
    const time = opts.endTime - i * dayInSec;
    const change = (rand() - 0.5) * 2 * opts.vol + opts.drift;
    const open = prevClose;
    const close = +(open * (1 + change)).toFixed(2);
    const high = +(Math.max(open, close) * (1 + rand() * opts.vol * 0.6)).toFixed(2);
    const low = +(Math.min(open, close) * (1 - rand() * opts.vol * 0.6)).toFixed(2);
    const volume = Math.round(opts.baseVolume * (0.6 + rand() * 0.9));
    const oi = Math.round(opts.baseVolume * 4 * (0.85 + rand() * 0.3));
    out.push({ time, open, high, low, close, volume, oi });
    prevClose = close;
  }
  return out;
}

const NOW_DAY = Math.floor(Date.now() / 1000 / 86400) * 86400; // start of today UTC

export const CANDLES: Record<Ticker, Candle[]> = {
  RELIANCE: genSeries({
    seed: 42,
    start: 1320,
    drift: 0.0015,
    vol: 0.014,
    baseVolume: 9_500_000,
    days: 120,
    endTime: NOW_DAY,
  }),
  TCS: genSeries({
    seed: 7,
    start: 3850,
    drift: 0.0008,
    vol: 0.011,
    baseVolume: 2_100_000,
    days: 120,
    endTime: NOW_DAY,
  }),
  INFY: genSeries({
    seed: 99,
    start: 1640,
    drift: -0.0005,
    vol: 0.013,
    baseVolume: 5_400_000,
    days: 120,
    endTime: NOW_DAY,
  }),
};

// Tweak the last RELIANCE candle so its close is just under 1450 → demo can cross it
(() => {
  const r = CANDLES.RELIANCE;
  const last = r[r.length - 1];
  last.close = 1442;
  last.high = 1448;
  last.low = 1430;
  last.open = 1435;
  // Ensure prior candles' 20-day avg volume is ~9.5M; we'll fire with ~22M (2.3x)
})();

export function lastClose(ticker: Ticker): number {
  const c = CANDLES[ticker];
  return c[c.length - 1].close;
}

export function avgVolume(ticker: Ticker, days: number): number {
  const c = CANDLES[ticker].slice(-days);
  return c.reduce((s, k) => s + k.volume, 0) / c.length;
}

export function avgOI(ticker: Ticker, days: number): number {
  const c = CANDLES[ticker].slice(-days);
  return c.reduce((s, k) => s + (k.oi ?? 0), 0) / c.length;
}
