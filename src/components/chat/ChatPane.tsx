import { useEffect, useRef, useState } from 'react';
import { useChatStore } from '../../store/chatStore';
import { useAlertsStore } from '../../store/alertsStore';
import { isNoviceIntent, parse } from '../../services/parser';
import AlertPreviewCard from './AlertPreviewCard';
import type { AlertCondition } from '../../types';
import SuggestionStrip from '../suggestions/SuggestionStrip';

const STARTERS = [
  'Reliance 1450 ke upar jaye toh batana',
  'Alert me when TCS crosses 3900 with volume 2x 20-day avg',
  'Tell me if anything interesting happens with my portfolio today',
  'INFY OI buildup',
];

export default function ChatPane() {
  const { messages, draft, send, reply, setDraft, clearDraft } = useChatStore();
  const addAlert = useAlertsStore((s) => s.add);
  const setSelectedTicker = useAlertsStore((s) => s.setSelectedTicker);

  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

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

    if (isNoviceIntent(text)) {
      reply(
        "Looking at your portfolio, here are 3 alerts worth setting today:",
      );
      // Push 3 canned drafts as separate messages
      setTimeout(() => {
        reply('1️⃣ RELIANCE crossing ₹1,450 (near a 20-session resistance you hold).', {
          ticker: 'RELIANCE',
          condition: { kind: 'price_cross', op: '>', value: 1450 },
          raw: text,
          confidence: 'high',
          missing: [],
          preview: 'RELIANCE crosses above ₹1,450',
        });
      }, 350);
      setTimeout(() => {
        reply('2️⃣ TCS falling below ₹3,800 (would put your position under cost).', {
          ticker: 'TCS',
          condition: { kind: 'price_cross', op: '<', value: 3800 },
          raw: text,
          confidence: 'high',
          missing: [],
          preview: 'TCS falls below ₹3,800',
        });
      }, 700);
      setTimeout(() => {
        reply('3️⃣ INFY breakout: ₹1,680 with 1.5× volume.', {
          ticker: 'INFY',
          condition: {
            kind: 'price_cross_with_volume',
            op: '>',
            value: 1680,
            volMultiplier: 1.5,
            volWindow: 20,
          },
          raw: text,
          confidence: 'high',
          missing: [],
          preview: 'INFY crosses above ₹1,680 with vol 1.5× 20-day avg',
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
      source: 'user',
    });
    setSelectedTicker(draft.ticker);
    reply(`✅ Alert armed on ${draft.ticker}. I'll surface it on the chart.`);
    clearDraft();
    setInput('');
  };

  const showStarters = messages.length === 0;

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
                      source: 'user',
                    });
                    setSelectedTicker(m.draft.ticker);
                    reply(`✅ Alert armed on ${m.draft.ticker}.`);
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

      <form
        className="px-4 py-3 border-t border-border flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type an alert in EN, हिंदी, or Hinglish…"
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
