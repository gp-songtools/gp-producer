import { create } from 'zustand';
import { helperVersion } from '../lib/helperExt';

interface FlowState {
  /** `unknown` until checked. */
  helper: 'unknown' | 'missing' | 'ready';
  helperVersion: string | null;
  /** Save each finished clip with the helper. On by default, but only acts when the helper is installed. Not persisted. */
  autoSave: boolean;
  setAutoSave: (v: boolean) => void;
  /** The preview-picture id Flow gave for each scene's clip (by file tag), for this page visit only. */
  thumbs: Record<string, string>;
  setThumb: (fileTag: string, token: string) => void;
  refreshHelper: () => Promise<void>;
}

export const useFlowStore = create<FlowState>((set) => ({
  helper: 'unknown',
  helperVersion: null,
  autoSave: true,
  setAutoSave: (autoSave) => set({ autoSave }),
  thumbs: {},
  setThumb: (fileTag, token) => set((st) => ({ thumbs: { ...st.thumbs, [fileTag]: token } })),
  refreshHelper: async () => {
    const v = await helperVersion();
    set({ helper: v ? 'ready' : 'missing', helperVersion: v });
  },
}));
