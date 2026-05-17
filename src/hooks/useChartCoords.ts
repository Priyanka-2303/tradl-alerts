import { useEffect, useState } from 'react';
import type { IChartApi, ISeriesApi, SeriesType, Time } from 'lightweight-charts';
import type { Alert, AlertCondition, Operand } from '../types';

export type ChartCoord = {
  id: string;
  alert: Alert;
  x: number | null; // pixel x of fire (or chart right edge)
  y: number | null; // pixel y of price line, if alert resolves to a horizontal line
  hasPriceLine: boolean; // false for indicator-vs-indicator alerts
};

/**
 * If the condition reduces to "<price-like operand> compared to a constant",
 * we can draw a single horizontal line at the constant. Otherwise (e.g.
 * EMA(9) crosses EMA(20)) the alert isn't a horizontal line — handled by a
 * different visual treatment.
 */
function priceLineFor(c: AlertCondition | undefined): number | null {
  if (!c?.left || !c?.op || !c?.right) return null;
  const isPriceLike = (o: Operand) => o.kind === 'price' || o.kind === 'volume';
  if (isPriceLike(c.left) && c.right.kind === 'constant') return c.right.value;
  if (isPriceLike(c.right) && c.left.kind === 'constant') return c.left.value;
  return null;
}

export function useChartCoords(
  chart: IChartApi | null,
  series: ISeriesApi<SeriesType> | null,
  alerts: Alert[],
  size: { w: number; h: number },
): ChartCoord[] {
  const [coords, setCoords] = useState<ChartCoord[]>([]);

  useEffect(() => {
    if (!chart || !series) return;
    const recompute = () => {
      const ts = chart.timeScale();
      const next: ChartCoord[] = alerts.map((a) => {
        const linePrice = priceLineFor(a.condition);
        const firePrice = a.fireContext?.price;
        const price = linePrice ?? firePrice ?? null;
        const y = price !== null ? series.priceToCoordinate(price) : null;
        const x = a.fireContext
          ? ts.timeToCoordinate(a.fireContext.candleTime as Time)
          : null;
        return { id: a.id, alert: a, x, y, hasPriceLine: linePrice !== null };
      });
      setCoords(next);
    };

    recompute();
    const ts = chart.timeScale();
    ts.subscribeVisibleTimeRangeChange(recompute);
    ts.subscribeVisibleLogicalRangeChange(recompute);
    chart.subscribeCrosshairMove(recompute);
    return () => {
      ts.unsubscribeVisibleTimeRangeChange(recompute);
      ts.unsubscribeVisibleLogicalRangeChange(recompute);
      chart.unsubscribeCrosshairMove(recompute);
    };
  }, [chart, series, alerts, size.w, size.h]);

  return coords;
}
