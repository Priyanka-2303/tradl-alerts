import { useAlertsStore } from '../store/alertsStore';
import type { Alert } from '../types';

export default function AlertList() {
  const alerts = useAlertsStore((s) => s.alerts);
  const remove = useAlertsStore((s) => s.remove);
  const snooze = useAlertsStore((s) => s.snooze);
  const rearm = useAlertsStore((s) => s.rearm);
  const setTicker = useAlertsStore((s) => s.setSelectedTicker);

  if (alerts.length === 0) {
    return (
      <div className="p-4 text-ink3 text-xs border-t border-border">
        No alerts yet. Create one from chat or accept a suggestion.
      </div>
    );
  }

  const sorted = [...alerts].sort((a, b) => {
    const order = { fired: 0, armed: 1, snoozed: 2 } as const;
    return order[a.status] - order[b.status];
  });

  return (
    <div className="border-t border-border">
      <div className="px-4 py-2 flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-wider text-ink2 font-bold">
          Alerts ({alerts.length})
        </span>
      </div>
      <div className="max-h-48 overflow-y-auto">
        {sorted.map((a) => (
          <div
            key={a.id}
            className="px-4 py-2 hover:bg-panel2 cursor-pointer flex items-center gap-2 border-t border-border/40"
            onClick={() => setTicker(a.ticker)}
          >
            <StatusDot status={a.status} />
            <div className="flex-1 min-w-0">
              <div className="text-ink text-xs font-mono truncate">
                {a.ticker} · {summary(a)}
              </div>
              <div className="text-ink3 text-[10px]">
                {a.status === 'fired'
                  ? `fired ${timeAgo(a.firedAt!)}`
                  : a.status === 'snoozed'
                  ? 'snoozed'
                  : 'armed'}
                {a.source === 'suggestion' && ' · from AI'}
                <span className="ml-1">· then {actionLabel(a.action)}</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {a.status === 'armed' && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    snooze(a.id);
                  }}
                  className="text-[10px] text-ink3 hover:text-ink px-1.5 py-0.5"
                >
                  snooze
                </button>
              )}
              {a.status !== 'armed' && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    rearm(a.id);
                  }}
                  className="text-[10px] text-ink3 hover:text-accent px-1.5 py-0.5"
                >
                  re-arm
                </button>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  remove(a.id);
                }}
                className="text-[10px] text-ink3 hover:text-bad px-1.5 py-0.5"
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatusDot({ status }: { status: Alert['status'] }) {
  const cls =
    status === 'fired'
      ? 'bg-accent shadow-[0_0_8px_rgba(110,168,255,0.7)]'
      : status === 'armed'
      ? 'bg-warn animate-pulse'
      : 'bg-ink3';
  return <span className={`w-1.5 h-1.5 rounded-full ${cls}`} />;
}

function summary(a: Alert): string {
  const c = a.condition;
  const left = describeOperand(c.left);
  const right = describeOperand(c.right);
  const op = opSymbol(c.op);
  let s = `${left} ${op} ${right}`;
  if (c.volumeGate) s += ` · vol ${c.volumeGate.multiplier}×`;
  return s;
}

function describeOperand(o: Alert['condition']['left']): string {
  if (o.kind === 'constant') return `₹${o.value}`;
  if (o.kind === 'price') return 'price';
  if (o.kind === 'volume') return 'vol';
  const ps = o.params.length ? `(${o.params.join(',')})` : '';
  return `${o.id}${ps}${o.field && o.field !== 'value' ? ' ' + o.field : ''}`;
}

function actionLabel(action: Alert['action']): string {
  switch (action.kind) {
    case 'notify_on_chart': return '🔔 notify';
    case 'chain': return '🔗 chain';
    case 'webhook': return '↗ webhook';
    case 'mock_order': return `💼 ${action.side} ${action.qty}`;
  }
}

function opSymbol(op: Alert['condition']['op']): string {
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

function timeAgo(ts: number): string {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  return `${Math.floor(s / 60)}m ago`;
}
