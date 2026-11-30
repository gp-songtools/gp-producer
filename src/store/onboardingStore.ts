import { create } from 'zustand';
import * as db from '../lib/db';
import { STORAGE_KEYS, storageGet, storageSet } from '../lib/keys';
import { factsOf, parseSaved, serializeSaved, type Saved, type Snapshot } from '../lib/onboarding';
import { useSettingsStore } from './settingsStore';

interface OnboardingState extends Saved {
  snapshot: Snapshot;
  /** Re-reads the stored projects and keys. Cheap enough to call on each page change. */
  refresh: () => Promise<void>;
  /** Remembers that something was exported from this project (that can't be read from the data). */
  markExported: (projectId: string) => void;
  /** The user hides the checklist. */
  dismiss: () => void;
  /** The main steps are done: the checklist retires itself for good. */
  complete: () => void;
  /** The user asks for it again: it starts from the beginning, with a new project. */
  restart: () => void;
}

const initial = parseSaved(storageGet(STORAGE_KEYS.onboarding));
const persist = (s: Saved) => storageSet(STORAGE_KEYS.onboarding, serializeSaved({ exported: s.exported, dismissed: s.dismissed, completed: s.completed, startedAt: s.startedAt }));

export const useOnboardingStore = create<OnboardingState>((set, get) => {
  const update = (patch: Partial<Saved>) => {
    set(patch);
    persist({ ...get(), ...patch });
  };
  return {
    ...initial,
    snapshot: { hasAnthropicKey: false, projects: [] },

    refresh: async () => {
      const hasAnthropicKey = !!useSettingsStore.getState().anthropicKey;
      let projects: Snapshot['projects'];
      try {
        const all = await db.listProjects();
        projects = await Promise.all(all.map(async (p) => factsOf(p, await db.getScenes(p.id), await db.listProjectImages(p.id))));
      } catch {
        // Storage unreadable (the storage banner covers that): keep what we knew.
        projects = get().snapshot.projects;
      }
      set({ snapshot: { hasAnthropicKey, projects } });
    },

    markExported: (projectId) => {
      if (get().exported.includes(projectId)) return;
      update({ exported: [...get().exported, projectId] });
    },

    dismiss: () => update({ dismissed: true }),
    complete: () => {
      if (!get().completed) update({ completed: true });
    },
    restart: () => update({ dismissed: false, completed: false, startedAt: Date.now() }),
  };
});

/** Whether the checklist should be on screen at all. */
export const checklistHidden = (s: Pick<Saved, 'dismissed' | 'completed'>): boolean => s.dismissed || s.completed;
