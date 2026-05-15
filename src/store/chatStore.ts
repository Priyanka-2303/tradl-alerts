import { create } from 'zustand';
import type { AlertDraft, ChatMessage } from '../types';

type State = {
  messages: ChatMessage[];
  draft: AlertDraft | null;
  send: (text: string) => void; // user message
  reply: (text: string, draft?: AlertDraft) => void; // system message
  setDraft: (d: AlertDraft | null) => void;
  clearDraft: () => void;
  reset: () => void;
};

let n = 0;
const newId = () => `m_${Date.now().toString(36)}_${(n++).toString(36)}`;

export const useChatStore = create<State>((set) => ({
  messages: [],
  draft: null,
  send: (text) =>
    set((s) => ({
      messages: [...s.messages, { id: newId(), role: 'user', text, ts: Date.now() }],
    })),
  reply: (text, draft) =>
    set((s) => ({
      messages: [...s.messages, { id: newId(), role: 'system', text, ts: Date.now(), draft }],
      draft: draft ?? s.draft,
    })),
  setDraft: (d) => set({ draft: d }),
  clearDraft: () => set({ draft: null }),
  reset: () => set({ messages: [], draft: null }),
}));
