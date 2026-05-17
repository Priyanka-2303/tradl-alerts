import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  HistogramSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import { CANDLES, lastClose } from '../../data/candles';
import { useAlertsStore } from '../../store/alertsStore';
import { tickEngine } from '../../services/tickEngine';
import { useChartCoords } from '../../hooks/useChartCoords';
import AlertOverlay from './AlertOverlay';
import { TICKERS, type Operand } from '../../types';
import { useIndicatorSeries, type ActiveIndicator } from '../../hooks/useIndicatorSeries';
import { indicatorKey } from '../../services/indicators/colors';

export default function ChartPane() {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [livePrice, setLivePrice] = useState<number>(0);

  const ticker = useAlertsStore((s) => s.selectedTicker);
  const setTicker = useAlertsStore((s) => s.setSelectedTicker);
  const alerts = useAlertsStore((s) => s.alerts);

  const tickerAlerts = useMemo(
    () => alerts.filter((a) => a.ticker === ticker),
    [alerts, ticker],
  );

  // Derive the indicators the chart needs from the alerts on this ticker.
  // Auto-add → the user doesn't manage indicators separately; arming an
  // alert that watches EMA(9) lights up the EMA(9) line on the chart.
  const activeIndicators = useMemo<ActiveIndicator[]>(() => {
    const seen = new Set<string>();
    const out: ActiveIndicator[] = [];
    const push = (o: Operand) => {
      if (o.kind !== 'indicator') return;
      const k = indicatorKey(o.id, o.params, o.field);
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ id: o.id, params: o.params, field: o.field });
    };
    for (const a of tickerAlerts) {
      push(a.condition.left);
      push(a.condition.right);
    }
    return out;
  }, [tickerAlerts]);

  // Init chart once
  useEffect(() => {
    if (!containerRef.current) return;
    const chart = createChart(containerRef.current, {
      layout: {
        background: { color: '#0b0d12' },
        textColor: '#9aa3b2',
        fontFamily: 'Inter, system-ui, sans-serif',
      },
      grid: {
        vertLines: { color: '#161b25' },
        horzLines: { color: '#161b25' },
      },
      rightPriceScale: { borderColor: '#1f2633' },
      timeScale: { borderColor: '#1f2633', timeVisible: false },
      crosshair: { mode: 1 },
      autoSize: true,
    });
    chartRef.current = chart;

    const candle = chart.addSeries(CandlestickSeries, {
      upColor: '#3ddc84',
      downColor: '#ff5d6c',
      wickUpColor: '#3ddc84',
      wickDownColor: '#ff5d6c',
      borderVisible: false,
      // Hide the library's default last-price line/label so it doesn't
      // get confused with our alert lines.
      priceLineVisible: false,
      lastValueVisible: false,
    });
    candleRef.current = candle;

    const vol = chart.addSeries(HistogramSeries, {
      color: '#26344d',
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
      priceLineVisible: false,
      lastValueVisible: false,
    });
    chart.priceScale('vol').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    volumeRef.current = vol;

    const ro = new ResizeObserver(() => {
      const r = containerRef.current!.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      candleRef.current = null;
      volumeRef.current = null;
    };
  }, []);

  // Update data when ticker changes
  useEffect(() => {
    if (!candleRef.current || !volumeRef.current) return;
    const data = CANDLES[ticker].map((c) => ({
      time: c.time as UTCTimestamp,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));
    const volData = CANDLES[ticker].map((c) => ({
      time: c.time as UTCTimestamp,
      value: c.volume,
      color: c.close >= c.open ? 'rgba(61,220,132,0.35)' : 'rgba(255,93,108,0.35)',
    }));
    candleRef.current.setData(data);
    volumeRef.current.setData(volData);
    chartRef.current?.timeScale().fitContent();
    setLivePrice(lastClose(ticker));
  }, [ticker]);

  // Subscribe to live ticks for the price label
  useEffect(() => {
    const unsub = tickEngine.subscribe((t) => {
      if (t.ticker === ticker) setLivePrice(t.price);
    });
    return () => {
      unsub();
    };
  }, [ticker]);

  const coords = useChartCoords(chartRef.current, candleRef.current, tickerAlerts, size);

  // Render indicator lines + collect render metadata for the legend.
  const indicatorRenders = useIndicatorSeries(
    chartRef.current,
    CANDLES[ticker],
    activeIndicators,
  );

  return (
    <div className="relative h-full w-full bg-bg flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-panel/60 backdrop-blur">
        <div className="flex items-center gap-2">
          {TICKERS.map((t) => (
            <button
              key={t}
              onClick={() => setTicker(t)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold tracking-wide transition ${
                t === ticker
                  ? 'bg-accent text-bg'
                  : 'bg-panel2 text-ink2 hover:text-ink hover:bg-border'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-4">
          {/* Indicator legend — one chip per active indicator. Auto-derived
              from alerts on this ticker. */}
          {indicatorRenders.length > 0 && (
            <div className="flex items-center gap-1.5">
              {indicatorRenders.map((r) => (
                <div
                  key={r.key}
                  className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-panel2 border border-border text-[10px] font-mono text-ink2"
                  title={`${r.label}${r.lastValue !== undefined ? ` · ${r.lastValue.toFixed(2)}` : ''}`}
                >
                  <span
                    className="w-2.5 h-0.5 rounded-sm"
                    style={{ backgroundColor: r.color }}
                  />
                  <span>{r.label}</span>
                  {r.lastValue !== undefined && (
                    <span className="text-ink3">{r.lastValue.toFixed(2)}</span>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="flex items-baseline gap-2">
            <span className="text-ink2 text-xs uppercase tracking-wider">Last</span>
            <span className="text-ink font-mono text-lg">
              ₹{livePrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <button
            onClick={() => {
              // Prefer firing the user's actual armed alert on this ticker
              const armed = tickerAlerts.find((a) => a.status === 'armed');
              let target = livePrice * 1.01;
              if (armed) {
                const c = armed.condition;
                // Pick a price that crosses if alert reduces to "price vs constant"
                const priceLeft = c.left.kind === 'price';
                const constRight = c.right.kind === 'constant' ? c.right.value : null;
                const priceRight = c.right.kind === 'price';
                const constLeft = c.left.kind === 'constant' ? c.left.value : null;
                if (priceLeft && constRight !== null) {
                  target = c.op === 'crosses_below' || c.op === 'lt' ? constRight - 2 : constRight + 2;
                } else if (priceRight && constLeft !== null) {
                  target = c.op === 'crosses_below' || c.op === 'lt' ? constLeft + 2 : constLeft - 2;
                }
              }
              tickEngine.triggerNow(ticker, +target.toFixed(2), 2.3);
            }}
            className="px-3 py-1.5 rounded-md text-xs font-semibold bg-warn/20 text-warn hover:bg-warn/30 transition"
            title="Force a price tick that fires the armed alert"
          >
            ⚡ Fire demo
          </button>
        </div>
      </div>

      {/* Chart + overlay */}
      <div className="relative flex-1">
        <div ref={containerRef} className="absolute inset-0" />
        <AlertOverlay coords={coords} chartSize={size} />
      </div>
    </div>
  );
}
