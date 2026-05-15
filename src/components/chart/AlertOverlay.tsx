import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { ChartCoord } from '../../hooks/useChartCoords';
import { useAlertsStore } from '../../store/alertsStore';

type Props = {
  coords: ChartCoord[];
  chartSize: { w: number; h: number };
};

const PLACED_AUTO_DISMISS_MS = 6000;

export default function AlertOverlay({ coords, chartSize }: Props) {
  const rearm = useAlertsStore((s) => s.rearm);
  const remove = useAlertsStore((s) => s.remove);

  // Track which armed alerts the user has acknowledged the "placed" card for.
  // Auto-dismiss after PLACED_AUTO_DISMISS_MS so it never overstays.
  const [placedDismissed, setPlacedDismissed] = useState<Set<string>>(new Set());
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    coords.forEach((c) => {
      if (c.alert.status !== 'armed' || placedDismissed.has(c.id)) return;
      const remaining = PLACED_AUTO_DISMISS_MS - (Date.now() - c.alert.createdAt);
      if (remaining <= 0) {
        setPlacedDismissed((s) => new Set(s).add(c.id));
        return;
      }
      timers.push(
        setTimeout(() => {
          setPlacedDismissed((s) => new Set(s).add(c.id));
        }, remaining),
      );
    });
    return () => timers.forEach(clearTimeout);
  }, [coords, placedDismissed]);

  const fired = coords.find((c) => c.alert.status === 'fired');
  const placed = coords.find(
    (c) => c.alert.status === 'armed' && !placedDismissed.has(c.id),
  );

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
      {/* edge glow when an alert fires */}
      <AnimatePresence>
        {fired && (
          <motion.div
            key={fired.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="absolute inset-0 animate-edgeGlow"
            style={{
              boxShadow: 'inset 0 0 120px 12px rgba(110,168,255,0.45)',
            }}
          />
        )}
      </AnimatePresence>

      {/* SVG layer for price lines */}
      <svg width={chartSize.w} height={chartSize.h} className="absolute inset-0">
        {coords.map((c) => {
          if (c.y === null) return null;
          const armed = c.alert.status === 'armed';
          const fired = c.alert.status === 'fired';
          const color = fired ? '#6ea8ff' : armed ? '#ffb454' : '#5b6473';
          return (
            <g key={c.id}>
              {/* faint band so the line stands above candles */}
              <line
                x1={0}
                x2={chartSize.w - 88}
                y1={c.y}
                y2={c.y}
                stroke={color}
                strokeWidth={armed || fired ? 6 : 2}
                opacity={armed ? 0.12 : fired ? 0.18 : 0.05}
              />
              {/* the actual line */}
              <line
                x1={0}
                x2={chartSize.w - 88}
                y1={c.y}
                y2={c.y}
                stroke={color}
                strokeWidth={armed || fired ? 2 : 1}
                strokeDasharray={armed ? '8 5' : fired ? '0' : '2 6'}
                opacity={fired ? 1 : armed ? 1 : 0.6}
              />
              {/* dot at the right edge of the line */}
              <circle cx={chartSize.w - 88} cy={c.y} r={4} fill={color} />
            </g>
          );
        })}
      </svg>

      {/* Alert chips on the right edge — solid, labeled, hard to miss */}
      {coords.map((c) => {
        if (c.y === null) return null;
        const armed = c.alert.status === 'armed';
        const fired = c.alert.status === 'fired';
        return (
          <div
            key={`chip-${c.id}`}
            className="absolute right-0 -translate-y-1/2 pointer-events-auto"
            style={{ top: c.y }}
          >
            <div
              className={`flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-l-md text-[11px] font-mono shadow-lg ${
                fired
                  ? 'bg-accent text-bg ring-1 ring-accent'
                  : armed
                  ? 'bg-warn text-bg ring-1 ring-warn/60'
                  : 'bg-panel2 text-ink3 border border-border'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  fired
                    ? 'bg-bg shadow-[0_0_8px_rgba(11,13,18,0.6)]'
                    : armed
                    ? 'bg-bg animate-pulse'
                    : 'bg-ink3'
                }`}
              />
              <span className="font-bold">ALERT</span>
              <span className="opacity-90">· {labelFor(c.alert)}</span>
            </div>
          </div>
        );
      })}

      {/* Fire marker (pulsing ring) at exact (x, y); fall back to right edge if time
          is past the rendered data range. */}
      {coords.map((c) => {
        if (c.alert.status !== 'fired' || c.y === null) return null;
        const x = c.x ?? Math.max(0, chartSize.w - 80);
        return (
          <div
            key={`marker-${c.id}`}
            className="absolute"
            style={{ left: x, top: c.y, transform: 'translate(-50%, -50%)' }}
          >
            <div className="relative">
              <span className="absolute inset-0 -m-3 rounded-full bg-accent/40 animate-pulseRing" />
              <span className="absolute inset-0 -m-3 rounded-full bg-accent/30 animate-pulseRing" style={{ animationDelay: '0.4s' }} />
              <span className="block w-3 h-3 rounded-full bg-accent ring-2 ring-bg shadow-[0_0_18px_rgba(110,168,255,0.9)]" />
            </div>
          </div>
        );
      })}

      {/* "Just placed" card — same anchored pattern as fire, calmer color */}
      <AnimatePresence>
        {placed && !fired && (
          <motion.div
            key={`placed-${placed.id}`}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="absolute pointer-events-auto"
            style={cardPosition(placed, chartSize)}
          >
            <div className="w-72 bg-panel border border-warn/40 rounded-lg shadow-2xl shadow-warn/10 overflow-hidden">
              <div className="px-3 py-2 bg-warn/10 border-b border-warn/30 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-warn animate-pulse" />
                <span className="text-warn text-[10px] font-bold tracking-wider uppercase">
                  Alert placed · {placed.alert.ticker}
                </span>
                <button
                  onClick={() => setPlacedDismissed((s) => new Set(s).add(placed.id))}
                  className="ml-auto text-ink3 hover:text-ink text-xs"
                >
                  ×
                </button>
              </div>
              <div className="px-3 py-3">
                <div className="text-ink text-sm font-medium leading-snug">
                  {describePlaced(placed.alert)}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => setPlacedDismissed((s) => new Set(s).add(placed.id))}
                    className="px-2 py-1 rounded bg-warn/20 text-warn hover:bg-warn/30 text-[11px] font-semibold"
                  >
                    Got it
                  </button>
                  <button
                    onClick={() => remove(placed.alert.id)}
                    className="px-2 py-1 rounded bg-panel2 text-ink2 hover:text-ink text-[11px] font-medium"
                  >
                    Remove
                  </button>
                  <span className="ml-auto text-[10px] text-ink3">auto-hides in 6s</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fire context card */}
      <AnimatePresence>
        {fired && fired.alert.fireContext && (
          <motion.div
            key={`card-${fired.id}`}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="absolute pointer-events-auto"
            style={cardPosition(fired, chartSize)}
          >
            <div className="w-72 bg-panel border border-accent/40 rounded-lg shadow-2xl shadow-accent/10 overflow-hidden">
              <div className="px-3 py-2 bg-accent/10 border-b border-accent/30 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                <span className="text-accent text-[10px] font-bold tracking-wider uppercase">
                  Alert fired · {fired.alert.ticker}
                </span>
                <button
                  onClick={() => remove(fired.alert.id)}
                  className="ml-auto text-ink3 hover:text-ink text-xs"
                >
                  ×
                </button>
              </div>
              <div className="px-3 py-3">
                <div className="text-ink text-sm font-medium leading-snug">
                  {fired.alert.fireContext.reason}
                </div>
                {fired.alert.fireContext.metrics && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {fired.alert.fireContext.metrics.map((m) => (
                      <div key={m.label} className="bg-panel2 rounded px-2 py-1.5">
                        <div className="text-[9px] uppercase tracking-wider text-ink3">
                          {m.label}
                        </div>
                        <div className="text-ink text-xs font-mono mt-0.5">{m.value}</div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => rearm(fired.alert.id)}
                    className="px-2 py-1 rounded bg-panel2 text-ink2 hover:text-ink text-[11px] font-medium"
                  >
                    Re-arm
                  </button>
                  <button
                    onClick={() => remove(fired.alert.id)}
                    className="px-2 py-1 rounded bg-panel2 text-ink2 hover:text-ink text-[11px] font-medium"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function describePlaced(a: ChartCoord['alert']): string {
  const c = a.condition;
  if (c.kind === 'price_cross') {
    return `Will fire when ${a.ticker} ${c.op === '>' ? 'crosses above' : 'falls below'} ₹${c.value.toLocaleString('en-IN')}.`;
  }
  if (c.kind === 'price_cross_with_volume') {
    return `Will fire when ${a.ticker} ${c.op === '>' ? 'crosses' : 'falls below'} ₹${c.value.toLocaleString('en-IN')} on ${c.volMultiplier}× ${c.volWindow}-day average volume.`;
  }
  return `Will fire on unusual OI buildup (${c.threshold}% above 5-day avg).`;
}

function labelFor(a: ChartCoord['alert']): string {
  const c = a.condition;
  if (c.kind === 'price_cross') {
    return `${c.op === '>' ? '▲' : '▼'} ₹${c.value.toLocaleString('en-IN')}`;
  }
  if (c.kind === 'price_cross_with_volume') {
    return `${c.op === '>' ? '▲' : '▼'} ₹${c.value.toLocaleString('en-IN')} · vol ${c.volMultiplier}×`;
  }
  return `OI buildup`;
}

function cardPosition(c: ChartCoord, size: { w: number; h: number }) {
  const safeW = Math.max(size.w, 320);
  const safeH = Math.max(size.h, 240);
  const x = c.x ?? safeW - 80;
  const left = Math.min(Math.max(x - 304, 16), Math.max(16, safeW - 304));
  const desired = c.y !== null ? c.y - 40 : 80;
  const top = Math.min(Math.max(desired, 16), Math.max(16, safeH - 220));
  return { left, top };
}
