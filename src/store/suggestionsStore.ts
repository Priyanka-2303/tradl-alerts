import { create } from 'zustand';
import type { Suggestion } from '../types';

type State = {
  suggestions: Suggestion[];
  dismissed: Set<string>;
  set: (s: Suggestion[]) => void;
  dismiss: (id: string) => void;
  notRelevant: (id: string) => void; // dismisses + remembers (in-session)
};

export const useSuggestionsStore = create<State>((setStore) => ({
  suggestions: [],
  dismissed: new Set(),
  set: (s) => setStore({ suggestions: s }),
  dismiss: (id) =>
    setStore((st) => ({
      suggestions: st.suggestions.filter((x) => x.id !== id),
    })),
  notRelevant: (id) =>
    setStore((st) => {
      const next = new Set(st.dismissed);
      next.add(id);
      return {
        dismissed: next,
        suggestions: st.suggestions.filter((x) => x.id !== id),
      };
    }),
}));
