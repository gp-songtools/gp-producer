import { create } from 'zustand';
import { helperVersion } from '../lib/helperExt';

interface FlowState {
  /** `unknown` until checked. */
  helper: 'unknown' | 'missing' | 'ready';
  helperVersion: string | null;
  /** Save each finished clip with the helper. On by default, but only acts when the helper is installed. Not persisted. */
  autoSave: boolean;
  setAutoSave: (v: boolean) => void;
  refreshHelper: () => Promise<void>;
}

export const useFlowStore = create<FlowState>((set) => ({
  helper: 'unknown',
  helperVersion: null,
  autoSave: true,
  setAutoSave: (autoSave) => set({ autoSave }),
  refreshHelper: async () => {
    const v = await helperVersion();
    set({ helper: v ? 'ready' : 'missing', helperVersion: v });
  },
}));
