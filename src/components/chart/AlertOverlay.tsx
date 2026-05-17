import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { ChartCoord } from '../../hooks/useChartCoords';
import { useAlertsStore } from '../../store/alertsStore';
import type { Alert, Operand, Operator } from '../../types';
import { INDICATORS, computeIndicator } from '../../services/indicators';
import { CANDLES } from '../../data/candles';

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

      {/* Alert chips on the right edge — solid, labeled, hard to miss.
          For indicator-vs-indicator alerts (no horizontal price line) we
          stack them at the top of the chart instead. */}
      {coords.map((c, idx) => {
        const armed = c.alert.status === 'armed';
        const fired = c.alert.status === 'fired';
        const indicatorAlertNoLine = !c.hasPriceLine;
        const stackIdx = coords.filter((x, i) => i < idx && !x.hasPriceLine).length;
        const top = c.y !== null ? c.y : 16 + stackIdx * 32;
        if (c.y === null && !indicatorAlertNoLine) return null;
        return (
          <div
            key={`chip-${c.id}`}
            className="absolute right-0 -translate-y-1/2 pointer-events-auto"
            style={{ top }}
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
                <div className="mt-1 text-[11px] text-ink3">
                  Then: <span className="text-ink2">{actionLabel(placed.alert.action)}</span>
                </div>
                {(() => {
                  const snap = snapshotPair(placed.alert);
                  if (!snap) return null;
                  return (
                    <div className="mt-2 flex items-center gap-3 text-[11px]">
                      <span>
                        <span className="text-ink3">{snap.leftLabel}: </span>
                        <span className="text-ink font-mono">{snap.leftValue}</span>
                      </span>
                      <span>
                        <span className="text-ink3">{snap.rightLabel}: </span>
                        <span className="text-ink font-mono">{snap.rightValue}</span>
                      </span>
                      {snap.gap !== null && (
                        <span>
                          <span className="text-ink3">gap: </span>
                          <span className="text-ink font-mono">{snap.gap}</span>
                        </span>
                      )}
                    </div>
                  );
                })()}
                {edgeAlreadyPast(placed.alert) && (
                  <div className="mt-2.5 rounded bg-bad/10 border border-bad/30 px-2 py-1.5 text-[11px] text-bad/90 leading-snug">
                    Heads up — the condition is already true. This alert is
                    edge-triggered, so it will fire only after the value swings
                    back and crosses again. Use <span className="font-mono">{'>'} </span>
                    or <span className="font-mono">{'<'}</span> for "fire while it is."
                  </div>
                )}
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

function operandLabel(o: Operand, ticker?: string): string {
  if (o.kind === 'constant') return `₹${o.value.toLocaleString('en-IN')}`;
  if (o.kind === 'price') return ticker ? `${ticker} price` : 'price';
  if (o.kind === 'volume') return 'volume';
  const meta = INDICATORS[o.id];
  const ps = o.params.length ? `(${o.params.join(',')})` : '';
  const f = o.field && o.field !== 'value' ? ` ${o.field}` : '';
  return `${meta.label}${ps}${f}`;
}

function operatorLabel(op: Operator): string {
  switch (op) {
    case 'crosses_above': return 'crosses above';
    case 'crosses_below': return 'crosses below';
    case 'gt': return '>';
    case 'lt': return '<';
    case 'eq_within': return '≈';
    case 'enters_range': return 'enters range';
    case 'exits_range': return 'exits range';
    case 'pct_change_gt': return 'changes by >';
  }
}

function operatorSymbol(op: Operator): string {
  switch (op) {
    case 'crosses_above': return '↗';
    case 'crosses_below': return '↘';
    case 'gt': return '>';
    case 'lt': return '<';
    case 'eq_within': return '≈';
    case 'enters_range': return '⇲';
    case 'exits_range': return '⇱';
    case 'pct_change_gt': return 'Δ%';
  }
}

function actionLabel(action: Alert['action']): string {
  switch (action.kind) {
    case 'notify_on_chart': return '🔔 notify on chart';
    case 'chain': return '🔗 chain another alert';
    case 'webhook': return '↗ send webhook (mocked)';
    case 'mock_order': return `💼 mock ${action.side} ${action.qty}`;
  }
}

function describePlaced(a: Alert): string {
  const c = a.condition;
  const left = operandLabel(c.left, a.ticker);
  const right = operandLabel(c.right, a.ticker);
  let s = `Will fire when ${left} ${operatorLabel(c.op)} ${right}`;
  if (c.volumeGate) {
    s += ` on ${c.volumeGate.multiplier}× ${c.volumeGate.windowDays}-day avg volume`;
  }
  return s + '.';
}

function labelFor(a: Alert): string {
  const c = a.condition;
  // Compact label for the chip on the right edge of the chart line
  const right = c.right.kind === 'constant'
    ? `₹${c.right.value.toLocaleString('en-IN')}`
    : operandLabel(c.right, a.ticker);
  if (c.left.kind === 'price' || c.left.kind === 'volume') {
    return `${operatorSymbol(c.op)} ${right}${c.volumeGate ? ` · vol ${c.volumeGate.multiplier}×` : ''}`;
  }
  // Indicator-led: show full left so user knows what's tracked
  const left = operandLabel(c.left, a.ticker);
  return `${left} ${operatorSymbol(c.op)} ${right}`;
}

// Snapshot evaluation of an operand using the last known candle data.
// Used to detect "edge alert placed when condition already holds."
function snapshotOperand(o: Operand, ticker: Alert['ticker']): number {
  if (o.kind === 'constant') return o.value;
  const candles = CANDLES[ticker];
  const last = candles[candles.length - 1];
  if (o.kind === 'price') return last.close;
  if (o.kind === 'volume') return last.volume;
  const s = computeIndicator(candles, o.id, o.params, o.field);
  return s[s.length - 1]?.value ?? NaN;
}

// Computes current values of both operands for the placement card. Lets
// the user see what the alert is watching *right now* — so an indicator
// alert isn't an abstraction, it has live numbers.
function snapshotPair(a: Alert): {
  leftLabel: string;
  rightLabel: string;
  leftValue: string;
  rightValue: string;
  gap: string | null;
} | null {
  const c = a.condition;
  const l = snapshotOperand(c.left, a.ticker);
  const r = snapshotOperand(c.right, a.ticker);
  if (Number.isNaN(l) || Number.isNaN(r)) return null;
  // Skip for pure "price vs constant" — the existing description already shows the constant.
  if (c.left.kind === 'price' && c.right.kind === 'constant') return null;
  if (c.left.kind === 'constant' && c.right.kind === 'price') return null;
  return {
    leftLabel: operandLabel(c.left, a.ticker),
    rightLabel: operandLabel(c.right, a.ticker),
    leftValue: fmt(l),
    rightValue: fmt(r),
    gap: r !== 0 ? `${(((l - r) / r) * 100).toFixed(2)}%` : null,
  };
}

function fmt(n: number): string {
  if (n >= 1000) return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return n.toFixed(2);
}

function edgeAlreadyPast(a: Alert): boolean {
  const c = a.condition;
  if (c.op !== 'crosses_above' && c.op !== 'crosses_below') return false;
  const l = snapshotOperand(c.left, a.ticker);
  const r = snapshotOperand(c.right, a.ticker);
  if (Number.isNaN(l) || Number.isNaN(r)) return false;
  return c.op === 'crosses_above' ? l > r : l < r;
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
