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

1. **Empty state** — chat shows four starter prompts.
2. **Auto-firing price alert (no buttons)** — type `RELIANCE above 1400` → Send → arm. Within ~2 seconds the tick engine catches it (last price ≈ ₹1,442) and the chart goes live: edge glow + pulsing marker + blue fire-context card.
3. **Hinglish price alert** — click `Reliance 1450 ke upar jaye toh batana`. The live "Alert preview" card turns green (`high` confidence): `RELIANCE crosses above ₹1,450`. The chart shows an orange `ALERT · ▲ ₹1,450` line + an "Alert placed" card. Click **+ Arm this**, then top-right of the chart click `⚡ Fire demo` to force the cross.
4. **Suggestion row (the headline UX)** — click into the empty input. A single-line pill strip appears above the input: `Symbol · [RELIANCE] [TCS] [INFY]`. Pick TCS (or just type). Pills morph to `Watch · [Price] [EMA(9)] [EMA(12)] [SMA(20)] …`. Pick `EMA(9)`. Pills morph to `Operator · [↗ crosses above] [↘ crosses below] [>] [<] …`. Pick crosses above. Pills morph to `Compare to · [EMA(9)] [EMA(12)] [SMA(20)] …`. Pick `EMA(20)`. Pills morph one final time to `When it fires · [🔔 Notify on chart] [🔗 Chain alert] [↗ Send webhook] [💼 Place mock order]` — pick one (or leave as Notify). Both keyboard (← → / Tab / Enter) and mouse work.
5. **Indicator alert end-to-end** — the EMA crossover is now armed. **Both EMA lines paint on the chart** automatically (amber EMA(9), purple EMA(20)) with color-coded legend chips in the chart header showing live values. The ALERT chip on the right reads `EMA(9) ↗ EMA(20)`. The placement card shows the live snapshot: *"EMA(9): 1,603.95 · EMA(20): 1,597.28 · gap: 0.42%"*. Click `⚡ Fire demo` to fire.
6. **AI suggestions** — strip above the chat. Cap of 2. One is the EMA(9)/EMA(20) crossover suggestion with real computed values. Click **Set alert** to arm in one click. **Not relevant** dismisses *and* remembers.
7. **Novice path** — type `Tell me if anything interesting happens with my portfolio today`. Bot replies with three concrete portfolio alerts (a price level, an EMA crossover, an RSI threshold), each with `+ Arm this`.

The `⚡ Fire demo` button intelligently picks a price that crosses the *current* armed alert, so the take stays clean.

### Demo prompts that fire predictably

Mock data starts at: **RELIANCE ≈ ₹1,442 · TCS ≈ ₹3,850 · INFY ≈ ₹1,640**.

**Fires within 1–2 seconds on its own** (the condition is already true — the tick evaluator catches it on the next tick):
- `RELIANCE above 1400`
- `RELIANCE below 1500`
- `TCS above 3000`
- `INFY below 2000`

> Note on operators: `above` / `below` parse as continuous (`>` / `<`) and fire whenever the condition holds — that's why the prompts above fire instantly. The pill labelled `↗ crosses above` (or `↘ crosses below`) is **edge-triggered** — it fires only at the moment the value ticks through the line. If you arm an edge alert whose condition is already true (e.g. *TCS crosses below 4700* when TCS is already at ₹3,850), the placement card surfaces a red warning explaining it'll only fire after the value swings back and crosses again.

**Fires deterministically when you click ⚡ Fire demo** (price has to actually cross — the button forces the right tick):
- `Reliance 1450 ke upar jaye toh batana`
- `RELIANCE crosses above 1500`
- `TCS crosses above 3900`

**Fires when the random walk drifts (5–60s, less predictable)** — good for a "wait and see" moment in the Loom:
- `RELIANCE crosses above 1445` (only ₹3 away from spot)
- `RELIANCE crosses below 1438`

---

## File map

```
src/
├── App.tsx                          shell: header + 2-col grid (chat | chart)
├── types/index.ts                   Operand, Operator, AlertCondition, TriggerAction, Alert, …
├── data/
│   ├── candles.ts                   120d synthetic OHLCV for RELIANCE/TCS/INFY (deterministic seed)
│   ├── portfolio.ts                 mock holdings
│   └── hinglish.ts                  ~12 phrase dictionary applied during normalization
├── services/
│   ├── indicators/                  pure EMA, SMA, RSI, MACD, Bollinger over candle arrays
│   ├── parser.ts                    text → AlertDraft. Anchors on operator, scans operands around it
│   ├── evaluator.ts                 condition + tick → FireContext | null (operand resolver + operator)
│   ├── autocomplete.ts              slot detector + slot-aware suggestion items
│   ├── tickEngine.ts                mean-reverting stream + triggerNow for the Loom demo
│   └── suggestionEngine.ts          rule-based portfolio scanner (round levels, EMA crossover, RSI band, volume)
├── store/
│   ├── alertsStore.ts               zustand: alerts, selectedTicker, fire/snooze/rearm
│   ├── chatStore.ts                 messages, current draft alert
│   └── suggestionsStore.ts          active + dismissed suggestions
├── hooks/
│   ├── useChartCoords.ts            syncs alert price/time → pixel coords on pan/zoom/resize
│   └── useIndicatorSeries.ts        diffs desired indicators → line series lifecycle on the chart
└── components/
    ├── chart/
    │   ├── ChartPane.tsx            Lightweight Charts instance + ticker switcher + fire-demo
    │   └── AlertOverlay.tsx         armed lines, chips, fire marker, edge glow, placement + fire cards
    ├── chat/
    │   ├── ChatPane.tsx             messages + input + starter prompts + novice intent
    │   ├── AlertPreviewCard.tsx     live structured preview (high/partial/low confidence)
    │   └── SuggestionMenu.tsx       slot-aware autocomplete popover (kb + mouse)
    ├── suggestions/SuggestionStrip  AI suggestions above the chat (cap = 2)
    └── AlertList.tsx                bottom panel: armed/fired/snoozed alerts
```

## Demo helpers (browser console)

```js
window.fireDemo()                    // fires RELIANCE at ₹1,452 + 2.3× volume
window.fireDemo('TCS', 3920)         // any ticker, any price
```
