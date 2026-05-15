export type Ticker = 'RELIANCE' | 'TCS' | 'INFY';

export const TICKERS: Ticker[] = ['RELIANCE', 'TCS', 'INFY'];

export type Candle = {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  oi?: number; // open interest (for OI alerts)
};

export type Tick = {
  ticker: Ticker;
  price: number;
  volume: number;
  time: number;
};

export type AlertCondition =
  | { kind: 'price_cross'; op: '>' | '<'; value: number }
  | {
      kind: 'price_cross_with_volume';
      op: '>' | '<';
      value: number;
      volMultiplier: number; // e.g. 2 means 2x
      volWindow: number; // e.g. 20 days
    }
  | { kind: 'oi_buildup'; ticker: Ticker; threshold: number }; // % above 5-day avg

export type AlertStatus = 'armed' | 'fired' | 'snoozed';

export type FireContext = {
  price: number;
  candleTime: number;
  reason: string; // human readable: "Crossed ₹1,450 — volume 2.3× 20-day avg"
  metrics?: { label: string; value: string }[];
};

export type Alert = {
  id: string;
  ticker: Ticker;
  condition: AlertCondition;
  status: AlertStatus;
  createdAt: number;
  firedAt?: number;
  fireContext?: FireContext;
  source: 'user' | 'suggestion';
  label?: string; // optional human label
};

export type ChatRole = 'user' | 'system';

export type ChatMessage = {
  id: string;
  role: ChatRole;
  text: string;
  ts: number;
  draft?: AlertDraft; // when system extracted a draft alert
};

export type AlertDraft = {
  ticker?: Ticker;
  condition?: Partial<AlertCondition> & { kind?: AlertCondition['kind'] };
  raw: string;
  confidence: 'high' | 'partial' | 'low';
  missing?: string[]; // e.g. ["threshold", "ticker"]
  preview?: string; // human pretty version
};

export type Suggestion = {
  id: string;
  rationale: string;
  metrics: { label: string; value: string }[];
  proposed: Omit<Alert, 'id' | 'createdAt' | 'status' | 'source'>;
  source: 'portfolio' | 'market';
};
