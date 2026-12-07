import { create } from 'zustand';
import { deleteClay, getClayUse, listClays, putClay, setClayUse, type ClayRecord, type ClaySource } from '../lib/db';
import { useOmniStore } from './omniStore';

/**
 * The grey (clay) videos kept for each scene, one per way of making them (browser, GitHub, a file you picked), and which one the Gemini step
 * uses. They live in this browser's storage until you delete them, so a reload does not lose them; the Gemini panel still reads the chosen one
 * from omniStore.
 */
interface ClayState {
  saved: Map<string, ClayRecord[]>;
  using: Map<string, ClaySource | undefined>;
  load: (projectId: string, scene: number) => Promise<void>;
  save: (projectId: string, scene: number, source: ClaySource, blob: Blob, name?: string) => Promise<void>;
  use: (projectId: string, scene: number, source: ClaySource) => Promise<void>;
  remove: (projectId: string, scene: number, source: ClaySource) => Promise<void>;
}

const key = (p: string, s: number) => `${p}:${s}`;
const asFile = (r: ClayRecord) => new File([r.blob], r.name, { type: r.blob.type || 'video/mp4' });

async function refresh(projectId: string, scene: number, set: (f: (s: ClayState) => Partial<ClayState>) => void) {
  const [records, using] = await Promise.all([listClays(projectId, scene), getClayUse(projectId, scene)]);
  set((s) => ({ saved: new Map(s.saved).set(key(projectId, scene), records), using: new Map(s.using).set(key(projectId, scene), using) }));
  return { records, using };
}

export const useClayStore = create<ClayState>((set) => ({
  saved: new Map(),
  using: new Map(),
  async load(projectId, scene) {
    try {
      const { records, using } = await refresh(projectId, scene, set);
      const omni = useOmniStore.getState();
      const rec = records.find((r) => r.source === using);
      // A video already put in this tab wins; otherwise bring back the one the scene was using.
      if (rec && !omni.grey.get(`${projectId}:${scene}:`)) omni.setGrey(projectId, scene, asFile(rec));
    } catch {
      // Storage can be unavailable (private window): the videos then only live in this tab, as before.
    }
  },
  async save(projectId, scene, source, blob, name = `shot${scene}.mp4`) {
    useOmniStore.getState().setGrey(projectId, scene, new File([blob], name, { type: blob.type || 'video/mp4' }));
    try {
      await putClay({ projectId, scene, source, name, blob, createdAt: Date.now() });
      await setClayUse(projectId, scene, source);
      await refresh(projectId, scene, set);
    } catch {
      // not kept: still used in this tab
    }
  },
  async use(projectId, scene, source) {
    const rec = (await listClays(projectId, scene)).find((r) => r.source === source);
    if (!rec) return;
    useOmniStore.getState().setGrey(projectId, scene, asFile(rec));
    await setClayUse(projectId, scene, source);
    await refresh(projectId, scene, set);
  },
  async remove(projectId, scene, source) {
    await deleteClay(projectId, scene, source);
    const { using } = await refresh(projectId, scene, set);
    if (using === source) {
      await setClayUse(projectId, scene, undefined);
      useOmniStore.getState().setGrey(projectId, scene, null);
      await refresh(projectId, scene, set);
    }
  },
}));

export const clayKey = key;
export const CLAY_LABEL: Record<ClaySource, string> = { browser: 'Made in the browser', github: 'Made on GitHub', file: 'A file you picked' };
