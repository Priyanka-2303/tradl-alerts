import { useEffect, useMemo, useRef, useState } from 'react';
import { useChatStore } from '../../store/chatStore';
import { useAlertsStore } from '../../store/alertsStore';
import { isNoviceIntent, parse } from '../../services/parser';
import AlertPreviewCard from './AlertPreviewCard';
import SuggestionMenu from './SuggestionMenu';
import { computeAutocomplete } from '../../services/autocomplete';
import type { AlertCondition, TriggerAction } from '../../types';
import SuggestionStrip from '../suggestions/SuggestionStrip';

const armDefaults = {
  action: { kind: 'notify_on_chart' as const } as TriggerAction,
  frequency: 'once_per_bar' as const,
};

const STARTERS = [
  'Reliance 1450 ke upar jaye toh batana',
  'Alert me when EMA 9 crosses above EMA 20 on RELIANCE',
  'TCS RSI 14 crosses above 70',
  'Tell me if anything interesting happens with my portfolio today',
];

export default function ChatPane() {
  const { messages, draft, send, reply, setDraft, clearDraft } = useChatStore();
  const addAlert = useAlertsStore((s) => s.add);
  const setSelectedTicker = useAlertsStore((s) => s.setSelectedTicker);

  const [input, setInput] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuHi, setMenuHi] = useState(0);
  const [inputFocused, setInputFocused] = useState(false);
  // Picked from the action pill row. Can't live in `input` because actions
  // aren't expressible as text — they're a separate dimension of the alert.
  const [pendingAction, setPendingAction] = useState<TriggerAction | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const autocomplete = useMemo(() => computeAutocomplete(input), [input]);
  const menuVisible = menuOpen && inputFocused && !isNoviceIntent(input);

  // Live parse as user types (debounced via state)
  useEffect(() => {
    if (!input.trim()) {
      setDraft(null);
      return;
    }
    if (isNoviceIntent(input)) {
      setDraft(null);
      return;
    }
    const d = parse(input);
    setDraft(d);
  }, [input, setDraft]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length]);

  const submit = (text: string) => {
    if (!text.trim()) return;
    send(text);
    setInput('');
    // Action persists into the actual arm via reply.draft, then clears.

    if (isNoviceIntent(text)) {
      reply(
        "Looking at your portfolio, here are 3 alerts worth setting today:",
      );
      setTimeout(() => {
        reply('1️⃣ RELIANCE crossing ₹1,450 (near a 20-session resistance you hold).', {
          ticker: 'RELIANCE',
          condition: {
            left: { kind: 'price' },
            op: 'crosses_above',
            right: { kind: 'constant', value: 1450 },
          },
          raw: text,
          confidence: 'high',
          missing: [],
          preview: 'RELIANCE crosses above ₹1,450',
        });
      }, 350);
      setTimeout(() => {
        reply('2️⃣ TCS EMA(9) crossing above EMA(20) — early trend signal.', {
          ticker: 'TCS',
          condition: {
            left: { kind: 'indicator', id: 'EMA', params: [9] },
            op: 'crosses_above',
            right: { kind: 'indicator', id: 'EMA', params: [20] },
          },
          raw: text,
          confidence: 'high',
          missing: [],
          preview: 'TCS EMA(9) crosses above EMA(20)',
        });
      }, 700);
      setTimeout(() => {
        reply('3️⃣ INFY RSI(14) crossing above 70 — overbought confirmation.', {
          ticker: 'INFY',
          condition: {
            left: { kind: 'indicator', id: 'RSI', params: [14] },
            op: 'crosses_above',
            right: { kind: 'constant', value: 70 },
          },
          raw: text,
          confidence: 'high',
          missing: [],
          preview: 'INFY RSI(14) crosses above 70',
        });
      }, 1050);
      return;
    }

    const d = parse(text);
    setDraft(d);
    if (d.confidence === 'high') {
      reply(`Got it. Alert ready — review below and confirm.`, d);
    } else if (d.confidence === 'partial') {
      reply(
        `Almost — I caught ${d.ticker ?? 'a ticker'}${d.preview ? `: "${d.preview}"` : ''}. Missing: ${d.missing?.join(', ')}. Add and resend?`,
        d,
      );
    } else {
      reply(
        `I couldn't fully parse that. Try a format like: "RELIANCE above 1450" or "Reliance 1450 ke upar jaye toh batana".`,
      );
    }
  };

  const confirmDraft = () => {
    if (!draft || !draft.ticker || !draft.condition) return;
    addAlert({
      ticker: draft.ticker,
      condition: draft.condition as AlertCondition,
      action: pendingAction ?? armDefaults.action,
      frequency: armDefaults.frequency,
      source: 'user',
    });
    setSelectedTicker(draft.ticker);
    reply(`✅ Alert armed on ${draft.ticker}. I'll surface it on the chart.`);
    clearDraft();
    setInput('');
    setPendingAction(null);
  };

  const showStarters = messages.length === 0;

  // Accept current highlighted menu item
  const acceptHighlighted = () => {
    const it = autocomplete.items[menuHi];
    if (!it) return;
    applyMenuItem(it);
  };

  const applyMenuItem = (it: import('../../services/autocomplete').MenuItem) => {
    if (it.applyToDraft?.action) setPendingAction(it.applyToDraft.action);
    // Only mutate text if the item carries a textual insertion that differs
    // from current input (action pills don't change the input text).
    if (it.insertText !== input) {
      setInput(it.insertText.endsWith(' ') ? it.insertText : it.insertText + ' ');
    }
    setMenuHi(0);
    inputRef.current?.focus();
  };

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!menuVisible) return;
    // Horizontal pill row — left/right navigate. ArrowDown/Up also work
    // for users who reach for the vertical arrows by habit.
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      // Don't hijack ArrowRight if the caret isn't at the end of the input —
      // the user probably wants to move the caret, not the pill cursor.
      if (e.key === 'ArrowRight') {
        const el = e.currentTarget;
        if (el.selectionStart !== el.value.length) return;
      }
      e.preventDefault();
      setMenuHi((i) => Math.min(autocomplete.items.length - 1, i + 1));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      if (e.key === 'ArrowLeft') {
        const el = e.currentTarget;
        if (el.selectionStart !== 0) return;
      }
      e.preventDefault();
      setMenuHi((i) => Math.max(0, i - 1));
    } else if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey && autocomplete.items[menuHi])) {
      const it = autocomplete.items[menuHi];
      if (!it) return;
      if (e.key === 'Enter' && autocomplete.nextSlot === 'frequency') return;
      e.preventDefault();
      acceptHighlighted();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setMenuOpen(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-panel border-r border-border">
      <div className="px-4 py-3 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-good animate-pulse" />
          <span className="text-ink text-sm font-semibold">Alert chat</span>
        </div>
        <span className="text-ink3 text-[10px] uppercase tracking-wider">
          EN · हिंदी · Hinglish
        </span>
      </div>

      <SuggestionStrip />

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {showStarters && <EmptyState onPick={(s) => submit(s)} />}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-lg px-3 py-2 text-sm leading-snug ${
                m.role === 'user'
                  ? 'bg-accent text-bg'
                  : 'bg-panel2 text-ink border border-border'
              }`}
            >
              <div>{m.text}</div>
              {m.draft && m.draft.confidence !== 'low' && (
                <button
                  className="mt-2 px-2 py-1 text-[11px] rounded bg-bg/40 hover:bg-bg/60 text-ink"
                  onClick={() => {
                    if (!m.draft || !m.draft.ticker || !m.draft.condition) return;
                    addAlert({
                      ticker: m.draft.ticker,
                      condition: m.draft.condition as AlertCondition,
                      action: pendingAction ?? armDefaults.action,
                      frequency: armDefaults.frequency,
                      source: 'user',
                    });
                    setSelectedTicker(m.draft.ticker);
                    reply(`✅ Alert armed on ${m.draft.ticker}.`);
                    setPendingAction(null);
                  }}
                >
                  + Arm this
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="px-4 pt-2 pb-1">
        <AlertPreviewCard draft={draft} onConfirm={confirmDraft} onCancel={clearDraft} />
      </div>

      {/* Autocomplete menu sits between the preview card and the input.
          Anchored to the input so it never overflows the chat pane. */}
      <div className="px-4">
        <SuggestionMenu
          state={autocomplete}
          highlighted={menuHi}
          onHighlight={setMenuHi}
          onAccept={applyMenuItem}
          onClose={() => setMenuOpen(false)}
          visible={menuVisible}
        />
      </div>

      <form
        className="px-4 py-3 border-t border-border flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit(input);
          setMenuOpen(false);
        }}
      >
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setMenuOpen(true);
          }}
          onFocus={() => {
            setInputFocused(true);
            setMenuOpen(true);
          }}
          onBlur={() => setInputFocused(false)}
          onKeyDown={onInputKeyDown}
          placeholder="Type an alert in EN, हिंदी, or Hinglish… (Tab to autocomplete)"
          className="flex-1 bg-panel2 border border-border rounded-md px-3 py-2 text-sm text-ink placeholder-ink3 focus:outline-none focus:border-accent/60"
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-md bg-accent text-bg text-sm font-semibold hover:opacity-90"
        >
          Send
        </button>
      </form>
    </div>
  );
}

function EmptyState({ onPick }: { onPick: (s: string) => void }) {
  return (
    <div className="rounded-lg border border-border bg-panel2/50 p-4">
      <div className="text-ink text-sm font-medium mb-2">
        Hi 👋 — describe an alert and I'll set it up.
      </div>
      <div className="text-ink2 text-xs mb-3">
        Try one of these:
      </div>
      <div className="space-y-1.5">
        {STARTERS.map((s) => (
          <button
            key={s}
            onClick={() => onPick(s)}
            className="w-full text-left text-xs text-accent hover:text-ink bg-bg/40 hover:bg-accent/10 rounded px-2 py-1.5 transition"
          >
            "{s}"
          </button>
        ))}
      </div>
    </div>
  );
}
