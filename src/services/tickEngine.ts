import { avgOI, avgVolume, CANDLES, lastClose } from '../data/candles';
import { useAlertsStore } from '../store/alertsStore';
import type { Alert, FireContext, Tick, Ticker } from '../types';
import { TICKERS } from '../types';

type Listener = (t: Tick) => void;

class TickEngineImpl {
  private timer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<Listener>();
  // Random-walk last price per ticker around the most recent close
  private lastPrice: Record<Ticker, number> = {
    RELIANCE: lastClose('RELIANCE'),
    TCS: lastClose('TCS'),
    INFY: lastClose('INFY'),
  };

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      for (const t of TICKERS) {
        // Mean-reverting walk so prices stay near the seed close — keeps the
        // demo predictable without freezing motion.
        const seed = lastClose(t);
        const reversion = (seed - this.lastPrice[t]) / seed * 0.05;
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
      const ctx = this.checkAlert(a, tick);
      if (ctx) {
        fire(a.id, ctx);
        // Auto-switch chart so the user sees the moment of fire
        setSelectedTicker(a.ticker);
      }
    }
  }

  private checkAlert(a: Alert, tick: Tick): FireContext | null {
    const c = a.condition;
    if (c.kind === 'price_cross') {
      const crossed = c.op === '>' ? tick.price >= c.value : tick.price <= c.value;
      if (!crossed) return null;
      return {
        price: tick.price,
        candleTime: CANDLES[a.ticker][CANDLES[a.ticker].length - 1].time,
        reason: `${c.op === '>' ? 'Crossed above' : 'Fell below'} ₹${c.value.toLocaleString('en-IN')}`,
        metrics: [
          { label: 'Last price', value: `₹${tick.price.toLocaleString('en-IN')}` },
          {
            label: 'Move from prev close',
            value: `${(((tick.price - lastClose(a.ticker)) / lastClose(a.ticker)) * 100).toFixed(2)}%`,
          },
        ],
      };
    }
    if (c.kind === 'price_cross_with_volume') {
      const crossed = c.op === '>' ? tick.price >= c.value : tick.price <= c.value;
      if (!crossed) return null;
      const avg = avgVolume(a.ticker, c.volWindow);
      const ratio = tick.volume / avg;
      if (ratio < c.volMultiplier) return null;
      return {
        price: tick.price,
        candleTime: CANDLES[a.ticker][CANDLES[a.ticker].length - 1].time,
        reason: `${c.op === '>' ? 'Crossed' : 'Fell to'} ₹${c.value.toLocaleString('en-IN')} on ${ratio.toFixed(1)}× ${c.volWindow}-day avg volume`,
        metrics: [
          { label: 'Price', value: `₹${tick.price.toLocaleString('en-IN')}` },
          { label: `Volume vs ${c.volWindow}d`, value: `${ratio.toFixed(2)}×` },
          { label: 'Tick volume', value: tick.volume.toLocaleString('en-IN') },
        ],
      };
    }
    if (c.kind === 'oi_buildup') {
      const avg = avgOI(a.ticker, 5);
      const oi = avg * (1 + c.threshold / 100 + Math.random() * 0.1);
      const pct = ((oi - avg) / avg) * 100;
      if (pct < c.threshold) return null;
      return {
        price: tick.price,
        candleTime: CANDLES[a.ticker][CANDLES[a.ticker].length - 1].time,
        reason: `Open Interest up ${pct.toFixed(1)}% vs 5-day avg`,
        metrics: [
          { label: 'OI vs 5d avg', value: `+${pct.toFixed(1)}%` },
          { label: 'Spot', value: `₹${tick.price.toLocaleString('en-IN')}` },
        ],
      };
    }
    return null;
  }
}

export const tickEngine = new TickEngineImpl();

// Expose to window for Loom demo: window.fireDemo()
if (typeof window !== 'undefined') {
  (window as unknown as { fireDemo: (ticker?: Ticker, price?: number) => void }).fireDemo = (
    ticker = 'RELIANCE',
    price = 1452,
  ) => tickEngine.triggerNow(ticker, price);
}
