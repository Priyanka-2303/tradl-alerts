# Tradl Alerts — Rationale

> Frontend prototype for the Tradl AI alerts assignment.
> Three connected surfaces — chat, chart, AI suggestions — built around one principle: an alert is a *moment on the chart*, not a buzz in a tray.

---

## 1 · Persona I designed for

**The retail options seller — "Karan"**, 34, salaried product manager in Pune, sells weekly index/options on the side. Trades 4–6 positions per week, mostly NSE F&O. Cannot watch screens 9:15–3:30 because of his day job, but checks his phone every ~45 minutes and dives in when something happens.

I picked Karan over the pure beginner or the pure expert because he's the most honest design tension in the brief:

- He **knows what he wants to monitor** (specific levels, OI, IV) — so he needs precision on Surface 1.
- He **can't watch the chart** — so when an alert fires, the context has to arrive *with* it. Surface 2 has to do real work, not just say "RIL crossed 1450."
- He's **pattern-aware but not omniscient** — he'll appreciate Surface 3 if suggestions are sharp and rare, and will mute Tradl forever if they're noisy.

Every decision below maps back to Karan.

---

## 2 · Surface 1 — The alert conversation

### What I built
Split layout: chat on the left, a **live structured "Alert preview" card** that fills in as the user types. The card has three states colored by parser confidence: `high` (green, "Create alert" enabled), `partial` (amber, shows what's missing), `low` (red, asks for a clearer phrasing).

Supports three input shapes:
1. **Expert syntax** — `Alert me when EMA 9 crosses above EMA 20 on RELIANCE`, `TCS RSI 14 crosses above 70`, `RELIANCE crosses 1450 with volume 2x 20-day avg`
2. **Hinglish** — `Reliance 1450 ke upar jaye toh batana`
3. **Novice intent** — `Tell me if anything interesting happens with my portfolio today` → bot replies with three concrete, portfolio-grounded alerts the user can arm with one click each.

Backed by a **slot-aware suggestion row** — a single horizontal line of pills above the input. The row always shows the *next* valid choice — symbol first, then "what to watch" (price / EMA / SMA / RSI / MACD / volume), then operator (`crosses above`, `crosses below`, `>`, `<`, etc., each with an icon and a one-line hint), then "compare to" (another indicator, common levels for the chosen ticker, or a free number). Keyboard: `← → navigate`, `↵ / tab accept`, `esc close`. Mouse works too.

### Why pills in a single line, not a vertical dropdown
First version of this was a tall vertical list — looked like a "real" autocomplete, but it dominated the chat pane and felt like a *modal picker*: it implied the user had to pick something. The whole point is the opposite — these are **soft suggestions** the user can ignore. A horizontal pill row reads as a hint strip, not a form, takes one line, and never pushes the alert list or chat history out of view. Long lists scroll horizontally inside the row; the active pill stays in view but doesn't aggressively re-center.

The keyboard model follows the visual: ← → for the pills (with caret-position guarding so left/right still moves the caret when there's text inside the input to navigate). Power users keep typing; novices arrow-key through; both produce the same structured alert.

### Why the suggestion row sits next to free text, not as a separate form
TradingView's alert builder is a modal full of dropdowns: Symbol → Condition → Action → Notification. It's powerful but it's a context switch — you stop conversing and start filling a form. I wanted the *power* of structured pickers without the *modality*. Solution: the input stays free-text, but as the user types, a single-line strip shows what's next. Experts blow past it by typing; novices arrow-key through it; both produce the same structured alert. The mental model is one input that knows what comes next, not "chat *or* form."

Token-by-token suggestions also teach the user the system's vocabulary without a tutorial. Type "RELIANCE EMA 9" and the operator pills appear — the user learns operators *by seeing them as the next step*, not by reading docs.

### Why a live preview card alongside the menu
A chatbot that asks back-and-forth ("which ticker?" "above or below?") is a worse UX than a form for a structured task like this. But a form is a worse UX than free text for an *expressive* task like Karan's. The live preview is the resolution: the user types freely, sees the structure forming in real time, and confirms when it looks right. It uses the AI to *reduce* dialogue turns, not to perform conversation theatre.

The confidence color is the trust signal — Karan can glance at it and know whether to hit Create or rephrase. No need to read the bot's words.

### Why deterministic parser over an LLM call
The brief is a frontend prototype and the assignment will be reviewed via Loom. A live LLM call is two risks I don't need:
1. Recording reliability (latency, rate limits, model variance during the take).
2. Reviewer reproducibility — they should see the same behavior I demoed.

The deterministic parser proves the *interaction model*. Swapping in Claude/GPT in production is a one-file change behind the same `parse(text): AlertDraft` interface. That's documented in the README.

### Why English + Hinglish dictionary, not Hindi NLU
Hinglish is a dialect, not a language — most Indian retail traders type romanized Hindi mixed with English ("Reliance upar jaye toh batao"). A lookup table of ~12 high-frequency phrases (`upar jaye → crosses above`, `niche aaye → falls below`, `kal ka high → yesterday's high`, `batao → alert me`, etc.) covers the majority of intents I'd expect in this surface, runs deterministically, and ships in an afternoon. Devanagari Hindi NLU would need a real model. v1 = dictionary; v2 (post-PMF) = small fine-tune or LLM with constrained output.

### Generalized condition model (the data backbone)
Conditions started as three hand-written kinds (`price_cross`, `price_cross_with_volume`, `oi_buildup`). That worked for a demo but couldn't express *"EMA(9) crosses above EMA(20)"*. So I generalized:

```ts
type Operand = { kind: 'price' | 'volume' | 'constant' | 'indicator', … }
type Operator = 'gt' | 'lt' | 'crosses_above' | 'crosses_below'
              | 'eq_within' | 'enters_range' | 'exits_range' | 'pct_change_gt'
type AlertCondition = { left: Operand, op: Operator, right: Operand,
                        volumeGate?: { multiplier, windowDays } }
```

Every alert is now a binary expression. The same model handles `price > 1450`, `EMA(9) crosses_above EMA(20)`, `RSI(14) > 70`, `volume crosses_above 2x avg`. The autocomplete menu, the evaluator, and the visual treatment all read from this one shape, so adding a new indicator or operator is local.

**Indicators** (EMA, SMA, RSI, MACD, Bollinger) live in `services/indicators/` as pure functions over the candle array — no UI dependencies, unit-testable, would move to a worker in production. Standard formulas (Wilder's smoothing for RSI, signal-EMA for MACD).

**Trigger actions** are first-class too. Once the condition is complete, the suggestion strip switches to a `When it fires` slot with four pills:
- 🔔 **Notify on chart** — default; drops the marker + context card we built in Surface 2.
- 🔗 **Chain alert** — arms another alert when this one fires (for sequenced strategies).
- ↗ **Send webhook** (mocked) — POST the fire context to a URL.
- 💼 **Place mock order** — side + qty, no execution.

The picked action threads through the draft into the armed alert and is visible in both the placement card (`Then: 🔔 notify on chart`) and the alert list row (`fired 0s ago · then ↗ webhook`). Only `notify_on_chart` actually executes in this prototype; the others arm with the right metadata so the *interaction* lands — proving the model carries through end-to-end. Borrowed directly from TradingView's Symbol → Condition → **Action** → Notification structure, but folded into the same conversational slot machine as everything else.

### Indicators rendered on the chart (auto-derived from alerts)
Indicator lines aren't a separate "studies" panel the user has to manage — they auto-appear from the alerts that need them. Arm an `EMA(9) crosses above EMA(20)` alert and both EMA lines paint on the chart with deterministic colors (amber for EMA(9), purple for EMA(20)). Remove the alert and the lines disappear. The chart only shows the user what they've already asked about, never noise.

Each indicator gets a small chip in the chart header showing its name, color swatch, and **current value** (`— EMA(9) 1,603.95`). That gives users a live read on what the alert is watching — so an "EMA crossover" isn't an abstraction, it's two numbers with a visible gap. The placement card for indicator alerts goes further: it shows both operand values + the current gap percentage right under the description (`EMA(9): 1,603.95 · EMA(20): 1,597.28 · gap: 0.42%`).

Implementation: `useIndicatorSeries` diffs the desired indicator list against the live `Map<key, ISeriesApi>` and creates / disposes line series accordingly. Pane placement is implicit from indicator metadata — price-scale indicators (EMA, SMA, Bollinger) overlay the main pane; oscillators (RSI, MACD) land on a sub-pane.

### What I deliberately left out
- **Multi-turn dialogue.** No "OK, what threshold?" follow-ups. The preview card + autocomplete menu removes the need.
- **Manual indicator "studies" panel.** Indicators auto-appear from alerts. A user-toggleable indicator manager would be the next iteration — easy to add since the underlying engine and color scheme are in place.
- **Free-form chat history per ticker.** The chat is task-scoped (creating alerts), not a conversation log. Less UI clutter, less expectation that Tradl is a generic ChatGPT for stocks.
- **Voice input.** Real product, not a prototype concern.

---

## 3 · Surface 2 — The alert on the chart (the heart)

### What I built
When Karan creates an alert, the chart reacts immediately — **placement and fire share one visual language**, anchored card and all:

1. A **dashed orange horizontal line** at the threshold runs across the chart, with a clearly labeled chip on the right edge: `● ALERT · ▲ ₹1,450`. The chip dot pulses slowly while armed — present but quiet.
2. **An "Alert placed" card slides in next to the line** the moment the alert is created — orange, with the human-readable description ("Will fire when RELIANCE crosses above ₹1,450"), `Got it` / `Remove` buttons, and an `auto-hides in 6s` indicator. Karan never has to wonder *if* his alert landed.
3. When the price crosses, the chart **comes alive at that exact spot**: line and chip turn accent-blue, a pulsing ring marker drops at the (price, time) intersection, the chart frame gets a subtle inner glow that fades out, and the **fire context card** anchors next to the marker — same shape as the placement card, blue instead of orange, populated with what fired and why (`Crossed above ₹1,450 · move 0.69%`, with stat tiles for price, volume ratio, move %). Buttons: Re-arm · Dismiss.

If Karan was on a different ticker when the alert fired, the chart **auto-switches** so the moment isn't missed.

### Continuous vs edge operators — and the "already past" safeguard
The operator pills surface continuous operators first (`>` is above, `<` is below) and edge operators next (`↗ crosses above`, `↘ crosses below`). Most users typing "above" or "below" mean *"fire whenever it is"* — the continuous interpretation — not *"fire at the moment of crossing."* TradingView puts edge operators first; in our retail-trader test that produced a steady stream of "why didn't my alert fire?" — the answer being *"price was already past the line when you armed it."*

So we (a) re-ordered the pills, and (b) detect that exact case at arm-time: if the user picks an edge operator and the condition is *already true* against the latest candle, the placement card surfaces a red note — *"Heads up — the condition is already true. This alert is edge-triggered, so it will fire only after the value swings back and crosses again. Use `>` or `<` for 'fire while it is.'"* — and points them at the right operator. Users learn the distinction at the moment it matters, not from a tooltip.

### Why the same card for both placement and fire
The first version only popped a card on fire. Placement was just "a dashed line appears" — easy to miss in a busy chart, and Karan had to mentally verify "did my alert land where I asked?". Reusing the anchored card pattern for placement closes that loop: the chart reacts identically the moment an alert is created and the moment it fires. One pattern, two states (orange = waiting, blue = alive). Consistent visual language reduces cognitive load and lets us teach the user once.

The placement card auto-dismisses after 6 seconds so it doesn't become wallpaper. The line and chip persist.

### One small detail that mattered
Lightweight Charts auto-renders a green/red "last price" label on the price scale. Left on, users mistook it for the alert. Disabled (`priceLineVisible: false`, `lastValueVisible: false`) so the only horizontal line on the chart is *Karan's alert*. Negative space is a feature.

### Why a contextual card, not a notification toast
A toast that says "RIL crossed 1450" makes Karan switch context: read toast → open chart → find candle → mentally reconstruct what happened. A card anchored to the candle that fired collapses all four steps. The chart *is* the notification.

This is also why the card has stat tiles, not prose. Karan has 3 seconds to decide whether to act. "Volume 2.3×" beats "the volume was significantly higher than average, suggesting institutional interest."

### Why pulse + edge glow + marker, not just one
Three layers because they earn attention without yelling:
- **Edge glow** — peripheral signal. Catches Karan's eye if he's looking at the chat or alert list.
- **Pulse ring** — directional signal. Tells him *where* on the chart.
- **Marker dot + line color shift** — persistent signal. Stays after the animation so he can come back 10 minutes later and still see it.

The animations time out (~1.6s) so they don't become wallpaper. The marker and color persist.

### Why Lightweight Charts + an SVG overlay
The brief allowed any advanced charting library. I picked Lightweight Charts because:
- It's the open-source TradingView library — same idioms, no application required.
- It's fast (canvas, not DOM) — important when we want a busy overlay on top.
- It exposes `series.priceToCoordinate(price)` and `timeScale.timeToCoordinate(time)`, which is exactly what an alert overlay needs.

The overlay is a single absolutely-positioned `<svg>` + `<div>` layer, kept in sync via `useChartCoords` — a hook that recomputes pixel positions on every chart pan/zoom/resize. This is the highest-risk piece of the prototype, so I built it first.

Built-in price lines from Lightweight Charts would have been simpler but couldn't carry the chip, the pulse ring, or the contextual card — they're a label, not a UI surface. The custom overlay was worth the complexity.

### What I deliberately left out
- **Sound.** Easy to add (`new Audio().play()` on fire), but the brief said "moments not buzzes." A blue glow is a moment; a ding is a buzz.
- **Browser push notifications.** Out of scope for a prototype, and they reintroduce the tray problem.
- **Multi-alert grouping on chart.** With one or two armed alerts the current overlay reads cleanly; with ten you'd want to cluster. Future work.

---

## 4 · Surface 3 — The AI suggestion layer

### What I built
A **suggestion strip above the chat**, capped at two cards visible at any time. Each card:
- Leads with the *rationale*, not the alert ("RELIANCE is ₹8 away from ₹1,450 — a level it hasn't crossed in the last 20 sessions").
- Shows three numeric tiles backing the claim (spot, distance, your average cost).
- Three actions: **Set alert** (one-click arm, switches the chart), **Snooze**, **Not relevant** (dismisses *and* remembers in-session so the same idea doesn't reappear).

The engine is rule-based on the user's portfolio — for each holding it checks if price is near a round-number resistance and if recent volume is above the 20-day average. Both are real swing-trading patterns.

### Where suggestions live and why
**Above the chat, not in a notification tray.** The brief was explicit: "decide where suggestions live and how they earn trust without nagging." A separate tray would be exactly the structure Tradl is trying to escape. The strip lives at the top of the conversation surface because that's where Karan goes when he's *thinking about* what to alert — that's the moment of receptivity.

### How it earns trust
1. **Cap of 2 visible.** If a system suggests five things, you trust none. If it suggests one and it's right, you trust the next one.
2. **Rationale first, alert second.** The card's headline is *why*, not what. Karan reads "OI buildup 1.8× 5-day avg" before he reads "set alert at 1500."
3. **"Not relevant" is a real signal.** The strip remembers dismissals in-session; in production this trains the per-user suggestion model. Without that, "Not relevant" is theatre.
4. **Suggestions are grounded in the user's portfolio**, not market-wide. A breakout on a stock Karan doesn't own isn't worth his attention.

### What I deliberately left out
- **Time-of-day cadence.** A real version would batch suggestions to pre-open and lunch hour, not stream them all day. Ran out of scope for the prototype.
- **News-driven suggestions** ("RIL just announced…"). Listed in the bonus, would need real data.
- **Cross-portfolio pattern suggestions** ("3 of your holdings are showing similar setups"). Strong v2 idea.

---

## 5 · Trade-offs & what I'd do next

### What's faked
- **Tick stream:** mean-reverting random walk around mock candle closes, every 1.5s. The "Fire demo" button forces a tick that crosses the user's armed alert — needed for a clean Loom take.
- **Parser:** deterministic. Swap-in: replace `services/parser.ts` with an LLM call returning the same `AlertDraft` shape.
- **Suggestion engine:** two rules over portfolio data. Real version: a small ranking model over (signal strength × user holding × recency × past dismissals).
- **Hinglish coverage:** ~12 phrases. Covers the demo and common cases, not exhaustive.

### What I'd build next, in priority order
1. **Real LLM parser with the same `AlertDraft` interface.** One file, one day. Keep the deterministic parser as a fallback when latency or quota fails.
2. **Persist alerts + chat across sessions.** Currently in-memory only.
3. **Mobile responsive layout.** The chart-card combo needs rethinking for portrait (probably bottom-sheet card).
4. **Real NSE data via Kite Connect or similar broker WebSocket.** This is the honest moment of truth.
5. **Backtest visualizer.** "If you'd had this alert active for the last 30 days, it would have fired 4 times. Here's what happened next." This is the trust-builder for AI suggestions.
6. **Group operations** (snooze all, archive fired) — bonus item, would matter at scale.

### What I'd cut from this prototype if I had to ship tomorrow
The OI buildup alert type. It's there to prove the system isn't price-only, but the visual treatment doesn't change much for it — the value is in showing the parser/engine handle a second condition kind. In a real v1 launch I'd ship price-only, get usage data, then decide which second type wins.

---

## 6 · One thing that is open for discussion for us would be the auto-switches on alert- 
The auto-switch on fire (chart jumps to the alert's ticker the moment it fires) is a strong opinion. It's right when Karan is glancing for *one* moment to act on. It's wrong if he's deep-focused on charting another stock. A real product needs a setting — but a prototype needs an opinion. I picked auto-switch.
