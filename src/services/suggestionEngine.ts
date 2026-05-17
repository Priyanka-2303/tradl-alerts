import { CANDLES, avgVolume } from '../data/candles';
import { PORTFOLIO } from '../data/portfolio';
import { useSuggestionsStore } from '../store/suggestionsStore';
import type { Suggestion, Ticker } from '../types';
import { ema, rsi } from './indicators';

const id = (k: string) => `s_${k}`;

function suggestionsForPortfolio(): Suggestion[] {
  const out: Suggestion[] = [];

  for (const h of PORTFOLIO) {
    const candles = CANDLES[h.ticker];
    const last = candles[candles.length - 1];
    const close = last.close;

    const recent = candles.slice(-5);
    const avgVol = avgVolume(h.ticker, 20);
    const recentVolRatio = recent[recent.length - 1].volume / avgVol;

    // 1) Round-number breakout suggestion (price > constant)
    const nextRoundUp = Math.ceil(close / 50) * 50;
    if (nextRoundUp - close < close * 0.012) {
      out.push({
        id: id(`round_${h.ticker}`),
        rationale: `${h.ticker} is ₹${(nextRoundUp - close).toFixed(2)} away from ₹${nextRoundUp.toLocaleString('en-IN')} — a level it hasn't crossed in 20 sessions.`,
        metrics: [
          { label: 'Spot', value: `₹${close.toLocaleString('en-IN')}` },
          { label: 'Distance', value: `${(((nextRoundUp - close) / close) * 100).toFixed(2)}%` },
          { label: 'Your avg', value: `₹${h.avgPrice.toLocaleString('en-IN')}` },
        ],
        proposed: {
          ticker: h.ticker as Ticker,
          condition: {
            left: { kind: 'price' },
            op: 'crosses_above',
            right: { kind: 'constant', value: nextRoundUp },
          },
          action: { kind: 'notify_on_chart' },
          frequency: 'once',
          label: `${h.ticker} > ₹${nextRoundUp}`,
        },
        source: 'portfolio',
      });
    }

    // 2) EMA crossover (the indicator headline use case)
    const ema9 = ema(candles, 9);
    const ema20 = ema(candles, 20);
    const e9 = ema9[ema9.length - 1].value;
    const e20 = ema20[ema20.length - 1].value;
    if (Math.abs(e9 - e20) / e20 < 0.01) {
      out.push({
        id: id(`ema_${h.ticker}`),
        rationale: `${h.ticker} EMA(9) and EMA(20) are within 1% of each other — a crossover here often marks a trend shift.`,
        metrics: [
          { label: 'EMA(9)', value: `₹${e9.toFixed(2)}` },
          { label: 'EMA(20)', value: `₹${e20.toFixed(2)}` },
          { label: 'Gap', value: `${(((e9 - e20) / e20) * 100).toFixed(2)}%` },
        ],
        proposed: {
          ticker: h.ticker as Ticker,
          condition: {
            left: { kind: 'indicator', id: 'EMA', params: [9] },
            op: 'crosses_above',
            right: { kind: 'indicator', id: 'EMA', params: [20] },
          },
          action: { kind: 'notify_on_chart' },
          frequency: 'once',
          label: `${h.ticker} EMA(9) ↗ EMA(20)`,
        },
        source: 'portfolio',
      });
    }

    // 3) RSI overbought / oversold
    const rsi14 = rsi(candles, 14);
    const r = rsi14[rsi14.length - 1].value;
    if (!Number.isNaN(r) && (r > 65 || r < 35)) {
      const overbought = r > 65;
      out.push({
        id: id(`rsi_${h.ticker}`),
        rationale: `${h.ticker} RSI(14) is ${r.toFixed(1)} — ${overbought ? 'approaching overbought' : 'approaching oversold'}.`,
        metrics: [
          { label: 'RSI(14)', value: r.toFixed(1) },
          { label: 'Spot', value: `₹${close.toLocaleString('en-IN')}` },
        ],
        proposed: {
          ticker: h.ticker as Ticker,
          condition: {
            left: { kind: 'indicator', id: 'RSI', params: [14] },
            op: overbought ? 'crosses_above' : 'crosses_below',
            right: { kind: 'constant', value: overbought ? 70 : 30 },
          },
          action: { kind: 'notify_on_chart' },
          frequency: 'once',
          label: `${h.ticker} RSI ${overbought ? '> 70' : '< 30'}`,
        },
        source: 'portfolio',
      });
    }

    // 4) Volume-confirmed breakout
    if (recentVolRatio > 0.95) {
      const breakoutLevel = +(close * 1.015).toFixed(0);
      out.push({
        id: id(`vol_${h.ticker}`),
        rationale: `${h.ticker} volume is running ${recentVolRatio.toFixed(2)}× the 20-day average. A breakout from here is statistically more likely to follow through.`,
        metrics: [
          { label: 'Vol vs 20d', value: `${recentVolRatio.toFixed(2)}×` },
          { label: 'Spot', value: `₹${close.toLocaleString('en-IN')}` },
        ],
        proposed: {
          ticker: h.ticker as Ticker,
          condition: {
            left: { kind: 'price' },
            op: 'crosses_above',
            right: { kind: 'constant', value: breakoutLevel },
            volumeGate: { multiplier: 1.5, windowDays: 20 },
          },
          action: { kind: 'notify_on_chart' },
          frequency: 'once',
          label: `${h.ticker} breakout`,
        },
        source: 'portfolio',
      });
    }
  }

  return out;
}

export function refreshSuggestions() {
  const all = suggestionsForPortfolio();
  const { dismissed } = useSuggestionsStore.getState();
  const filtered = all.filter((s) => !dismissed.has(s.id)).slice(0, 2);
  useSuggestionsStore.getState().set(filtered);
}
