import { useEffect, useState } from 'react';
import type { IChartApi, ISeriesApi, SeriesType, Time } from 'lightweight-charts';
import type { Alert } from '../types';

export type ChartCoord = {
  id: string;
  alert: Alert;
  x: number | null; // pixel x of fire (or chart right edge)
  y: number | null; // pixel y of price line
};

/**
 * Sync alert price/time → pixel coordinates for the SVG overlay.
 * Re-runs on chart pan/zoom/resize so markers stick.
 */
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
        let price: number | null = null;
        if (a.condition.kind === 'price_cross' || a.condition.kind === 'price_cross_with_volume') {
          price = a.condition.value;
        } else if (a.fireContext) {
          price = a.fireContext.price;
        }
        const y = price !== null ? series.priceToCoordinate(price) : null;
        let x: number | null = null;
        if (a.fireContext) {
          x = ts.timeToCoordinate(a.fireContext.candleTime as Time);
        }
        return { id: a.id, alert: a, x, y };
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
