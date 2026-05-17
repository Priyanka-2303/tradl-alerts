import { avgVolume, lastClose } from '../data/candles';
import { useAlertsStore } from '../store/alertsStore';
import type { Tick, Ticker } from '../types';
import { TICKERS } from '../types';
import { evaluate } from './evaluator';

type Listener = (t: Tick) => void;

class TickEngineImpl {
  private timer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<Listener>();
  private lastPrice: Record<Ticker, number> = {
    RELIANCE: lastClose('RELIANCE'),
    TCS: lastClose('TCS'),
    INFY: lastClose('INFY'),
  };

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      for (const t of TICKERS) {
        // Mean-reverting walk so prices stay near the seed close.
        const seed = lastClose(t);
        const reversion = ((seed - this.lastPrice[t]) / seed) * 0.05;
        const noise = (Math.random() - 0.5) * 0.0006;
        const next = +(this.lastPrice[t] * (1 + reversion + noise)).toFixed(2);
        this.lastPrice[t] = next;
        const tick: Tick = {
          ticker: t,
          price: next,
          volume: Math.round(avgVolume(t, 20) * (0.8 + Math.random() * 0.4)),
          time: Math.floor(Date.now() / 1000),
        };
        this.emit(tick);
        this.evaluateAlerts(tick);
      }
    }, 1500);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // Manual trigger for the Loom demo: forces a price for a ticker so a known alert fires.
  triggerNow(ticker: Ticker, price: number, volumeMultiplier = 2.3) {
    this.lastPrice[ticker] = price;
    const tick: Tick = {
      ticker,
      price,
      volume: Math.round(avgVolume(ticker, 20) * volumeMultiplier),
      time: Math.floor(Date.now() / 1000),
    };
    this.emit(tick);
    this.evaluateAlerts(tick);
  }

  private emit(tick: Tick) {
    this.listeners.forEach((l) => l(tick));
  }

  private evaluateAlerts(tick: Tick) {
    const { alerts, fire, setSelectedTicker } = useAlertsStore.getState();
    for (const a of alerts) {
      if (a.status !== 'armed') continue;
      if (a.ticker !== tick.ticker) continue;
      const ctx = evaluate(a, tick);
      if (ctx) {
        fire(a.id, ctx);
        setSelectedTicker(a.ticker);
      }
    }
  }
}

export const tickEngine = new TickEngineImpl();

if (typeof window !== 'undefined') {
  (window as unknown as { fireDemo: (ticker?: Ticker, price?: number) => void }).fireDemo = (
    ticker = 'RELIANCE',
    price = 1452,
  ) => tickEngine.triggerNow(ticker, price);
}
