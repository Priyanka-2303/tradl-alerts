// Manages indicator line-series lifecycle inside a Lightweight Charts
// instance. Given the list of currently-needed indicators, this hook
// creates / updates / disposes line series so the chart matches.
//
// "Pane placement" is implicit from indicator metadata: EMA / SMA / BB
// land on the main (price) pane, RSI / MACD land on a separate oscillator
// pane below.

import { useEffect, useRef, useState } from 'react';
import {
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { Candle } from '../types';
import {
  INDICATORS,
  computeIndicator,
  type IndicatorId,
} from '../services/indicators';
import { colorFor, indicatorKey } from '../services/indicators/colors';

export type ActiveIndicator = {
  id: IndicatorId;
  params: number[];
  field?: string;
};

export type IndicatorRender = {
  key: string;
  color: string;
  label: string;
  pane: 'price' | 'oscillator';
  lastValue?: number;
};

const OSCILLATOR_PANE_INDEX = 1;

export function useIndicatorSeries(
  chart: IChartApi | null,
  candles: Candle[],
  indicators: ActiveIndicator[],
): IndicatorRender[] {
  // key → series
  const seriesRef = useRef<Map<string, ISeriesApi<'Line'>>>(new Map());
  const [renders, setRenders] = useState<IndicatorRender[]>([]);

  useEffect(() => {
    if (!chart) return;
    const live = seriesRef.current;
    const wantedKeys = new Set<string>();

    const next: IndicatorRender[] = [];

    for (const ind of indicators) {
      const key = indicatorKey(ind.id, ind.params, ind.field);
      wantedKeys.add(key);
      const meta = INDICATORS[ind.id];
      const color = colorFor(key);
      const data = computeIndicator(candles, ind.id, ind.params, ind.field as 'value' | 'signal' | 'histogram' | undefined)
        .filter((p) => !Number.isNaN(p.value))
        .map((p) => ({ time: p.time as UTCTimestamp, value: +p.value.toFixed(4) }));

      let s = live.get(key);
      if (!s) {
        // 3rd arg in v5 is paneIndex
        s = chart.addSeries(
          LineSeries,
          {
            color,
            lineWidth: 2,
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
          },
          meta.pane === 'oscillator' ? OSCILLATOR_PANE_INDEX : 0,
        );
        live.set(key, s);
      }
      s.setData(data);

      next.push({
        key,
        color,
        label: key,
        pane: meta.pane,
        lastValue: data.length ? data[data.length - 1].value : undefined,
      });
    }

    // Dispose anything no longer wanted
    for (const [key, s] of live.entries()) {
      if (!wantedKeys.has(key)) {
        try {
          chart.removeSeries(s);
        } catch {
          /* chart may be gone */
        }
        live.delete(key);
      }
    }

    setRenders(next);
  }, [chart, candles, indicators]);

  // Dispose all on unmount or chart change
  useEffect(() => {
    return () => {
      const live = seriesRef.current;
      if (chart) {
        for (const s of live.values()) {
          try {
            chart.removeSeries(s);
          } catch {
            /* ignore */
          }
        }
      }
      live.clear();
    };
  }, [chart]);

  return renders;
}
