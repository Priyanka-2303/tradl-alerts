# Tradl Alerts — Frontend Prototype

Three connected surfaces for the Tradl AI alert experience: chat to create alerts, alerts that live on the chart, and proactive AI suggestions.

See [RATIONALE.md](./RATIONALE.md) for design decisions.

---

## Run

```bash
npm install
npm run dev
```

Open http://localhost:5173.

**Live demo:** https://priyanka-2303.github.io/tradl-alerts/

Built with **Vite + React + TypeScript**, **Lightweight Charts v5**, **Zustand**, **Framer Motion**, **Tailwind**.

---

## Demo flow (use this for the Loom)

1. **Empty state** — chat shows three starter prompts. Click `Reliance 1450 ke upar jaye toh batana`.
2. **Hinglish parse** — the live "Alert preview" card on the right turns green (`high` confidence): `RELIANCE crosses above ₹1,450`. Click **Create alert**.
3. **Chart shows the alert** — dashed line at ₹1,450 appears on the right pane, with a chip on the right edge.
4. **Fire it** — top-right of the chart, click `⚡ Fire demo`. The chart auto-switches if needed, an edge glow plays, a pulsing marker drops at the cross, and a context card pops in: "Crossed above ₹1,450 · move 0.7%".
5. **AI suggestion** — the strip above the chat shows up to 2 portfolio-grounded suggestions. Click **Set alert** to arm one in one click. Click **Not relevant** to see it remembered.
6. **Novice path** — type `Tell me if anything interesting happens with my portfolio today`. The bot replies with three concrete portfolio alerts, each with `+ Arm this`.

The `⚡ Fire demo` button intelligently picks a price that crosses the *current* armed alert, so the take stays clean.

---

## File map

```
src/
├── App.tsx                          shell: header + 2-col grid (chat | chart)
├── types/index.ts                   Alert, AlertCondition, ChatMessage, Suggestion, Tick
├── data/
│   ├── candles.ts                   120d synthetic OHLCV for RELIANCE/TCS/INFY (deterministic seed)
│   ├── portfolio.ts                 mock holdings
│   └── hinglish.ts                  ~12 phrase dictionary applied during normalization
├── store/
│   ├── alertsStore.ts               zustand: alerts, selectedTicker, fire/snooze/rearm
│   ├── chatStore.ts                 messages, current draft alert
│   └── suggestionsStore.ts          active + dismissed suggestions
├── services/
│   ├── parser.ts                    text → AlertDraft (deterministic; LLM-swappable)
│   ├── tickEngine.ts                mean-reverting tick stream + alert evaluator + triggerNow
│   └── suggestionEngine.ts          rule-based portfolio scanner, capped at 2 active
├── hooks/useChartCoords.ts          syncs alert price/time → pixel coords on pan/zoom/resize
└── components/
    ├── chart/
    │   ├── ChartPane.tsx            Lightweight Charts instance + ticker switcher + fire-demo
    │   └── AlertOverlay.tsx         armed lines, chips, fire marker, edge glow, context card
    ├── chat/
    │   ├── ChatPane.tsx             messages + input + starter prompts + novice intent
    │   └── AlertPreviewCard.tsx     live structured preview (high/partial/low confidence)
    ├── suggestions/SuggestionStrip  AI suggestions above the chat (cap = 2)
    └── AlertList.tsx                bottom panel: armed/fired/snoozed alerts
```

## Demo helpers (browser console)

```js
window.fireDemo()                    // fires RELIANCE at ₹1,452 + 2.3× volume
window.fireDemo('TCS', 3920)         // any ticker, any price
```
