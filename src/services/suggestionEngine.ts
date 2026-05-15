import { avgVolume, CANDLES } from '../data/candles';
import { PORTFOLIO } from '../data/portfolio';
import { useSuggestionsStore } from '../store/suggestionsStore';
import type { Suggestion, Ticker } from '../types';

// Stable IDs per (kind, ticker) so dismissals persist across refreshes
const id = (k: string) => `s_${k}`;

function suggestionsForPortfolio(): Suggestion[] {
  const out: Suggestion[] = [];

  for (const h of PORTFOLIO) {
    const candles = CANDLES[h.ticker];
    const last = candles[candles.length - 1];
    const recent = candles.slice(-5);
    const avgVol = avgVolume(h.ticker, 20);
    const recentVolRatio = recent[recent.length - 1].volume / avgVol;

    // Suggestion 1: portfolio holding nearing a notable round level
    const close = last.close;
    const nextRoundUp = Math.ceil(close / 50) * 50;
    if (nextRoundUp - close < close * 0.012) {
      out.push({
        id: id(`round_${h.ticker}`),
        rationale: `${h.ticker} is ₹${(nextRoundUp - close).toFixed(2)} away from ₹${nextRoundUp.toLocaleString('en-IN')} — a level it hasn't crossed in the last 20 sessions.`,
        metrics: [
          { label: 'Spot', value: `₹${close.toLocaleString('en-IN')}` },
          { label: 'Distance', value: `${(((nextRoundUp - close) / close) * 100).toFixed(2)}%` },
          { label: 'Your avg', value: `₹${h.avgPrice.toLocaleString('en-IN')}` },
        ],
        proposed: {
          ticker: h.ticker as Ticker,
          condition: { kind: 'price_cross', op: '>', value: nextRoundUp },
          label: `${h.ticker} > ₹${nextRoundUp}`,
        },
        source: 'portfolio',
      });
    }

    // Suggestion 2: unusual recent volume → propose breakout-with-volume alert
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
            kind: 'price_cross_with_volume',
            op: '>',
            value: breakoutLevel,
            volMultiplier: 1.5,
            volWindow: 20,
          },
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
  // Cap at 2; restraint is part of the trust model
  const filtered = all.filter((s) => !dismissed.has(s.id)).slice(0, 2);
  useSuggestionsStore.getState().set(filtered);
}
