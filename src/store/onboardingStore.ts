import { create } from 'zustand';
import * as db from '../lib/db';
import { STORAGE_KEYS, storageGet, storageSet } from '../lib/keys';
import { factsOf, parseSaved, serializeSaved, type Snapshot } from '../lib/onboarding';
import { useSettingsStore } from './settingsStore';

interface OnboardingState {
  /** Projects that have had something exported. Whether a step is done is worked out from the data each time, not stored. */
  exported: string[];
  dismissed: boolean;
  snapshot: Snapshot;
  /** Re-reads the stored projects and keys. Cheap enough to call on each page change. */
  refresh: () => Promise<void>;
  /** Remembers that something was exported from this project (that can't be read from the data). */
  markExported: (projectId: string) => void;
  dismiss: () => void;
  show: () => void;
}

const initial = parseSaved(storageGet(STORAGE_KEYS.onboarding));
const save = (exported: string[], dismissed: boolean) => storageSet(STORAGE_KEYS.onboarding, serializeSaved({ exported, dismissed }));

export const useOnboardingStore = create<OnboardingState>((set, get) => ({
  exported: initial.exported,
  dismissed: initial.dismissed,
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
    const exported = [...get().exported, projectId];
    set({ exported });
    save(exported, get().dismissed);
  },

  dismiss: () => {
    set({ dismissed: true });
    save(get().exported, true);
  },
  show: () => {
    set({ dismissed: false });
    save(get().exported, false);
  },
}));
