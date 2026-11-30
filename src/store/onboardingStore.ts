import { create } from 'zustand';
import * as db from '../lib/db';
import { STORAGE_KEYS, storageGet, storageSet } from '../lib/keys';
import { evaluate, factsOf, STEPS, mergeDone, parseSaved, serializeSaved, targetProject, type Done, type Snapshot, type StepId } from '../lib/onboarding';
import { useSettingsStore } from './settingsStore';

interface OnboardingState {
  done: Done;
  dismissed: boolean;
  snapshot: Snapshot;
  /** Re-reads the stored projects and keys and ticks whatever is now true. Cheap enough to call on each page change. */
  refresh: () => Promise<void>;
  /** Ticks a step that can't be read from data (for example, having exported something). */
  mark: (id: StepId) => void;
  /** Ticks every step in `done` that isn't ticked yet (used by the live view of the open project). */
  absorb: (done: Done) => void;
  dismiss: () => void;
  show: () => void;
}

const STEP_IDS = STEPS.map((s) => s.id);
const initial = parseSaved(storageGet(STORAGE_KEYS.onboarding));
const save = (done: Done, dismissed: boolean) => storageSet(STORAGE_KEYS.onboarding, serializeSaved({ done, dismissed }));

export const useOnboardingStore = create<OnboardingState>((set, get) => ({
  done: initial.done,
  dismissed: initial.dismissed,
  snapshot: { hasAnthropicKey: false, projects: [] },

  refresh: async () => {
    const hasAnthropicKey = !!useSettingsStore.getState().anthropicKey;
    let projects: Snapshot['projects'] = [];
    try {
      const all = await db.listProjects();
      projects = await Promise.all(all.map(async (p) => factsOf(p, await db.getScenes(p.id), await db.listProjectImages(p.id))));
    } catch {
      // Storage unreadable (the storage banner covers that): keep what we knew.
      projects = get().snapshot.projects;
    }
    const snapshot = { hasAnthropicKey, projects };
    const merged = mergeDone(get().done, evaluate(snapshot));
    set({ snapshot, done: merged });
    save(merged, get().dismissed);
  },

  mark: (id) => {
    if (get().done[id]) return;
    const done = { ...get().done, [id]: true };
    set({ done });
    save(done, get().dismissed);
  },

  absorb: (next) => {
    const merged = mergeDone(get().done, next);
    if (STEP_IDS.every((id) => !!merged[id] === !!get().done[id])) return;
    set({ done: merged });
    save(merged, get().dismissed);
  },

  dismiss: () => {
    set({ dismissed: true });
    save(get().done, true);
  },
  show: () => {
    set({ dismissed: false });
    save(get().done, false);
  },
}));

export { targetProject };
