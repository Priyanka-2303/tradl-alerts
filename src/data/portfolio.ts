import type { Ticker } from '../types';

export type Holding = { ticker: Ticker; qty: number; avgPrice: number };

export const PORTFOLIO: Holding[] = [
  { ticker: 'RELIANCE', qty: 60, avgPrice: 1280 },
  { ticker: 'TCS', qty: 12, avgPrice: 3700 },
  { ticker: 'INFY', qty: 80, avgPrice: 1550 },
];
