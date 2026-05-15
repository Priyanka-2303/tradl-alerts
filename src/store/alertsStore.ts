import { create } from 'zustand';
import type { Alert, FireContext, Ticker } from '../types';

type State = {
  alerts: Alert[];
  selectedTicker: Ticker;
  setSelectedTicker: (t: Ticker) => void;
  add: (a: Omit<Alert, 'id' | 'createdAt' | 'status'> & { status?: Alert['status'] }) => string;
  remove: (id: string) => void;
  fire: (id: string, ctx: FireContext) => void;
  snooze: (id: string) => void;
  rearm: (id: string) => void;
  clearFired: () => void;
};

let n = 0;
const newId = () => `a_${Date.now().toString(36)}_${(n++).toString(36)}`;

export const useAlertsStore = create<State>((set) => ({
  alerts: [],
  selectedTicker: 'RELIANCE',
  setSelectedTicker: (t) => set({ selectedTicker: t }),
  add: (a) => {
    const id = newId();
    set((s) => ({
      alerts: [
        ...s.alerts,
        { ...a, id, createdAt: Date.now(), status: a.status ?? 'armed' } as Alert,
      ],
    }));
    return id;
  },
  remove: (id) => set((s) => ({ alerts: s.alerts.filter((x) => x.id !== id) })),
  fire: (id, ctx) =>
    set((s) => ({
      alerts: s.alerts.map((x) =>
        x.id === id ? { ...x, status: 'fired', firedAt: Date.now(), fireContext: ctx } : x,
      ),
    })),
  snooze: (id) =>
    set((s) => ({
      alerts: s.alerts.map((x) => (x.id === id ? { ...x, status: 'snoozed' } : x)),
    })),
  rearm: (id) =>
    set((s) => ({
      alerts: s.alerts.map((x) =>
        x.id === id ? { ...x, status: 'armed', firedAt: undefined, fireContext: undefined } : x,
      ),
    })),
  clearFired: () =>
    set((s) => ({ alerts: s.alerts.filter((x) => x.status !== 'fired') })),
}));
