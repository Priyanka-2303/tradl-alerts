import type { IndicatorId } from '../services/indicators';

export type Ticker = 'RELIANCE' | 'TCS' | 'INFY';

export const TICKERS: Ticker[] = ['RELIANCE', 'TCS', 'INFY'];

export type Candle = {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  oi?: number; // open interest
};

export type Tick = {
  ticker: Ticker;
  price: number;
  volume: number;
  time: number;
};

// ---------- Operands ----------
// An operand is anything an alert can reason about: the live price,
// the live volume, a fixed number, or an indicator series.
export type Operand =
  | { kind: 'price' }
  | { kind: 'volume' }
  | { kind: 'constant'; value: number }
  | {
      kind: 'indicator';
      id: IndicatorId;
      params: number[];
      field?: 'value' | 'signal' | 'histogram';
    };

// ---------- Operators ----------
export type Operator =
  | 'gt' // strictly greater than
  | 'lt' // strictly less than
  | 'eq_within' // within ε
  | 'crosses_above' // edge: was <=, now >
  | 'crosses_below'
  | 'enters_range'
  | 'exits_range'
  | 'pct_change_gt';

// Order matters: the first 6 are surfaced in the autocomplete pills.
// Continuous operators (>, <) come first because most users typing
// "above"/"below" mean "fire whenever it is" — not "fire at the crossing
// moment." Edge-triggered crosses come next for the cases that do want
// the moment of change.
export const OPERATORS: { id: Operator; label: string; symbol: string; desc: string }[] = [
  { id: 'gt', label: 'is above', symbol: '>', desc: 'Fires while left is above right (continuous)' },
  { id: 'lt', label: 'is below', symbol: '<', desc: 'Fires while left is below right (continuous)' },
  { id: 'crosses_above', label: 'crosses above', symbol: '↗', desc: 'Fires once when left ticks above right (edge)' },
  { id: 'crosses_below', label: 'crosses below', symbol: '↘', desc: 'Fires once when left ticks below right (edge)' },
  { id: 'eq_within', label: 'equals (±)', symbol: '≈', desc: 'True when |left − right| < ε' },
  { id: 'enters_range', label: 'enters range', symbol: '⇲', desc: 'Triggers when left crosses into a band' },
  { id: 'exits_range', label: 'exits range', symbol: '⇱', desc: 'Triggers when left exits a band' },
  { id: 'pct_change_gt', label: '% change >', symbol: 'Δ%', desc: 'Triggers on % change above N over a window' },
];

// ---------- Conditions ----------
// One binary expression = the body of an alert. Optional volume gate keeps
// the "with volume" idiom expressive without a full boolean tree.
export type AlertCondition = {
  left: Operand;
  op: Operator;
  right: Operand;
  timeframe?: '1m' | '5m' | '15m' | '1h' | '1D';
  volumeGate?: { multiplier: number; windowDays: number };
};

// ---------- Trigger actions ----------
export type TriggerAction =
  | { kind: 'notify_on_chart' }
  | { kind: 'chain'; thenArmAlertId: string }
  | { kind: 'webhook'; url: string }
  | { kind: 'mock_order'; side: 'buy' | 'sell'; qty: number };

// ---------- Alert ----------
export type AlertStatus = 'armed' | 'fired' | 'snoozed';

export type FireContext = {
  price: number;
  candleTime: number;
  reason: string;
  metrics?: { label: string; value: string }[];
};

export type Alert = {
  id: string;
  ticker: Ticker;
  condition: AlertCondition;
  action: TriggerAction;
  frequency: 'once' | 'once_per_bar' | 'every_tick';
  expiresAt?: number;
  status: AlertStatus;
  createdAt: number;
  firedAt?: number;
  fireContext?: FireContext;
  source: 'user' | 'suggestion';
  label?: string;
};

// ---------- Chat ----------
export type ChatRole = 'user' | 'system';

export type ChatMessage = {
  id: string;
  role: ChatRole;
  text: string;
  ts: number;
  draft?: AlertDraft;
};

export type AlertDraft = {
  ticker?: Ticker;
  condition?: Partial<AlertCondition>;
  action?: TriggerAction;
  frequency?: Alert['frequency'];
  raw: string;
  confidence: 'high' | 'partial' | 'low';
  missing?: string[];
  preview?: string;
};

// ---------- Suggestions ----------
export type Suggestion = {
  id: string;
  rationale: string;
  metrics: { label: string; value: string }[];
  proposed: Omit<Alert, 'id' | 'createdAt' | 'status' | 'source'>;
  source: 'portfolio' | 'market';
};
