import type { AlertDraft } from '../../types';

type Props = {
  draft: AlertDraft | null;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function AlertPreviewCard({ draft, onConfirm, onCancel }: Props) {
  if (!draft) {
    return (
      <div className="rounded-lg border border-dashed border-border p-4 text-ink3 text-xs">
        Start typing — I'll structure your alert here as you go.
      </div>
    );
  }

  const ready = draft.confidence === 'high';
  const ringClass =
    draft.confidence === 'high'
      ? 'border-good/50 bg-good/5'
      : draft.confidence === 'partial'
      ? 'border-warn/50 bg-warn/5'
      : 'border-bad/50 bg-bad/5';

  return (
    <div className={`rounded-lg border ${ringClass} overflow-hidden`}>
      <div className="px-3 py-2 border-b border-border flex items-center gap-2">
        <span className="text-[10px] uppercase tracking-wider text-ink2 font-bold">
          Alert preview
        </span>
        <span
          className={`text-[10px] px-1.5 py-0.5 rounded ${
            draft.confidence === 'high'
              ? 'bg-good/20 text-good'
              : draft.confidence === 'partial'
              ? 'bg-warn/20 text-warn'
              : 'bg-bad/20 text-bad'
          }`}
        >
          {draft.confidence}
        </span>
      </div>
      <div className="px-3 py-3 space-y-2.5">
        <Row label="Ticker" value={draft.ticker ?? '—'} mono />
        <Row label="Trigger" value={draft.preview ?? '—'} />
        {draft.missing && draft.missing.length > 0 && (
          <div className="text-[11px] text-warn">
            Missing: <span className="font-mono">{draft.missing.join(', ')}</span>
          </div>
        )}
        <div className="flex items-center gap-2 pt-1">
          <button
            disabled={!ready}
            onClick={onConfirm}
            className={`flex-1 px-3 py-1.5 rounded text-xs font-semibold transition ${
              ready
                ? 'bg-accent text-bg hover:opacity-90'
                : 'bg-panel2 text-ink3 cursor-not-allowed'
            }`}
          >
            Create alert
          </button>
          <button
            onClick={onCancel}
            className="px-3 py-1.5 rounded text-xs font-medium bg-panel2 text-ink2 hover:text-ink"
          >
            Discard
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="text-[10px] uppercase tracking-wider text-ink3 w-14">{label}</span>
      <span className={`text-ink text-sm ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  );
}
