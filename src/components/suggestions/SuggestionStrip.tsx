import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useSuggestionsStore } from '../../store/suggestionsStore';
import { useAlertsStore } from '../../store/alertsStore';
import { refreshSuggestions } from '../../services/suggestionEngine';
import { useChatStore } from '../../store/chatStore';

export default function SuggestionStrip() {
  const suggestions = useSuggestionsStore((s) => s.suggestions);
  const dismiss = useSuggestionsStore((s) => s.dismiss);
  const notRelevant = useSuggestionsStore((s) => s.notRelevant);
  const addAlert = useAlertsStore((s) => s.add);
  const setSelectedTicker = useAlertsStore((s) => s.setSelectedTicker);
  const reply = useChatStore((s) => s.reply);

  useEffect(() => {
    refreshSuggestions();
  }, []);

  if (suggestions.length === 0) return null;

  return (
    <div className="px-4 py-2 border-b border-border bg-gradient-to-b from-accent/5 to-transparent">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-[10px] uppercase tracking-wider text-accent font-bold">
          AI suggestions
        </span>
        <span className="text-[10px] text-ink3">— based on your portfolio · max 2 shown</span>
      </div>
      <div className="space-y-2">
        <AnimatePresence>
          {suggestions.map((s) => (
            <motion.div
              key={s.id}
              layout
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 12 }}
              className="rounded-md border border-accent/30 bg-panel2 p-3"
            >
              <div className="flex items-start gap-3">
                <div className="flex-1">
                  <div className="text-ink text-xs leading-snug">{s.rationale}</div>
                  <div className="mt-2 flex items-center gap-3 flex-wrap">
                    {s.metrics.map((m) => (
                      <div key={m.label} className="text-[10px]">
                        <span className="text-ink3">{m.label}: </span>
                        <span className="text-ink font-mono">{m.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button
                  onClick={() => {
                    addAlert({ ...s.proposed, source: 'suggestion' });
                    setSelectedTicker(s.proposed.ticker);
                    reply(`✅ Armed: ${s.proposed.label ?? s.proposed.ticker}`);
                    dismiss(s.id);
                  }}
                  className="px-2.5 py-1 rounded bg-accent text-bg text-[11px] font-semibold hover:opacity-90"
                >
                  Set alert
                </button>
                <button
                  onClick={() => dismiss(s.id)}
                  className="px-2.5 py-1 rounded bg-panel text-ink2 text-[11px] hover:text-ink"
                >
                  Snooze
                </button>
                <button
                  onClick={() => notRelevant(s.id)}
                  className="px-2.5 py-1 rounded bg-panel text-ink3 text-[11px] hover:text-ink"
                >
                  Not relevant
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
