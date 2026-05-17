// Slot-aware suggestion row. Lightweight horizontal pills above the input —
// "soft" hints the user can ignore. Not a modal picker.
//
// Keyboard: ← → navigate the row, Enter/Tab accept the highlighted pill,
// Esc closes the row. Hint text is only shown on hover of the active pill,
// not as a vertical list — so the row stays one line tall.

import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { AutocompleteState, MenuItem } from '../../services/autocomplete';

type Props = {
  state: AutocompleteState;
  highlighted: number;
  onHighlight: (i: number) => void;
  onAccept: (item: MenuItem) => void;
  onClose: () => void;
  visible: boolean;
};

export default function SuggestionMenu({
  state,
  highlighted,
  onHighlight,
  onAccept,
  onClose,
  visible,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (highlighted >= state.items.length) onHighlight(0);
  }, [state.items.length, highlighted, onHighlight]);

  // Keep the highlighted pill in view if the row overflows.
  useEffect(() => {
    const node = scrollRef.current?.querySelector(`[data-idx="${highlighted}"]`);
    if (node instanceof HTMLElement) {
      // 'nearest' keeps the first pills visible when the highlight is still
      // early in the list — only scrolls when the active pill is actually
      // out of view.
      node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
  }, [highlighted]);

  return (
    <AnimatePresence>
      {visible && state.items.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 4 }}
          transition={{ duration: 0.12 }}
          className="rounded-md border border-border bg-panel2/90 backdrop-blur"
        >
          <div className="flex items-center gap-2 px-2.5 py-1.5">
            {/* Slot label — compact */}
            <span className="text-[9px] uppercase tracking-wider text-accent font-bold shrink-0">
              {slotLabel(state.nextSlot)}
            </span>

            {/* Horizontal pill row */}
            <div
              ref={scrollRef}
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0"
            >
              {state.items.map((it, i) => {
                const active = i === highlighted;
                return (
                  <button
                    key={it.id}
                    data-idx={i}
                    onMouseEnter={() => onHighlight(i)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onAccept(it);
                    }}
                    title={it.hint}
                    className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono transition whitespace-nowrap ${
                      active
                        ? 'bg-accent text-bg'
                        : 'bg-bg/40 text-ink2 hover:bg-bg/60 hover:text-ink border border-border'
                    }`}
                  >
                    {it.symbol && <span>{it.symbol}</span>}
                    <span>{it.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Close */}
            <button
              onClick={onClose}
              tabIndex={-1}
              className="shrink-0 text-ink3 hover:text-ink text-[10px] px-1"
              title="Hide suggestions (Esc)"
            >
              esc
            </button>
          </div>

          {/* Hint for the active pill — single line, only when hovered/active */}
          {state.items[highlighted]?.hint && (
            <div className="px-2.5 pb-1.5 -mt-1 text-[10px] text-ink3 truncate">
              {state.items[highlighted].hint}
              <span className="ml-2 text-ink3/60">
                · ← → navigate · ↵/tab accept
              </span>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function slotLabel(s: AutocompleteState['nextSlot']): string {
  switch (s) {
    case 'ticker': return 'Symbol';
    case 'left': return 'Watch';
    case 'operator': return 'Operator';
    case 'right': return 'Compare to';
    case 'action': return 'When it fires';
    case 'frequency': return 'Frequency';
    case 'done': return 'Done';
  }
}
