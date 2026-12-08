import { create } from 'zustand';
import * as db from '../lib/db';
import { parseLrc } from '../lib/lrc';
import { applyRevision, undoLatestRevision } from '../lib/revision';
import { useStorageStore } from './storageStore';
import type { RevisionProposal } from '../schemas/revision';
import type { BlueprintAnchor, ChecklistKey, Scene, SceneClip, Staging, Treatment } from '../types/blueprint';
import type { Place, Project, RunRecord, StoredAnchor, StoredScene } from '../types/project';
import { placeEditedIn, placeForScene, syncStaging } from '../lib/places';

/** Scenes brought up to date with the clay models of their environments; `changed` lists those to save. */
function syncScenes<S extends Scene>(scenes: S[], places: Place[] | undefined): { scenes: S[]; changed: S[] } {
  const changed: S[] = [];
  const out = scenes.map((s) => {
    const st = syncStaging(s.staging, placeForScene(s.anchor_ids, places));
    if (st === s.staging || !st) return s;
    const n = { ...s, staging: st };
    changed.push(n);
    return n;
  });
  return { scenes: out, changed };
}

const SAVE_DELAY_MS = 400;

interface ProjectState {
  project: Project | null;
  anchors: StoredAnchor[];
  scenes: StoredScene[];
  loading: boolean;
  notFound: boolean;
  /** Why the project couldn't be read from storage (not the same as it not existing). */
  loadError: string | null;
  load: (id: string) => Promise<void>;
  /** Merges fields into the project and saves it (debounced). */
  patch: (partial: Partial<Omit<Project, 'id' | 'createdAt'>>) => void;
  /** Sets the raw .lrc text and re-derives the parsed lines. */
  setLrc: (raw: string) => void;
  /** Stores a new blueprint (treatment, anchors, scenes) and an optional run record. Saves immediately. */
  setBlueprint: (bp: { treatment: Treatment; anchors: BlueprintAnchor[]; scenes: Scene[] }, run?: RunRecord) => Promise<void>;
  /** Replaces the scenes (snap/repair, edits). Saves immediately. */
  setScenes: (scenes: Scene[]) => Promise<void>;
  /** Character anchors: use (or stop using) the character sheet as the reference in storyboard frames. */
  setAnchorUseSheet: (anchorId: string, value: boolean) => Promise<void>;
  /** Ticks or clears one checklist item on a scene and saves just that scene. */
  setChecklist: (sceneNo: number, key: ChecklistKey, value: boolean) => Promise<void>;
  /** Sets a scene's clip facts (name, size, Drive id) and ticks the given checklist items, saving just that scene. */
  setClip: (sceneNo: number, clip: SceneClip, tick?: ChecklistKey[]) => Promise<void>;
  /** Sets (or clears, with null) a scene's Blender reference-video staging and saves just that scene. */
  setStaging: (sceneNo: number, staging: Staging | null) => Promise<void>;
  /** Replaces the project's clay models of environments and brings every scene that calls for one up to date. Saves now. */
  /** `clearOwnIn`: an environment id whose scenes drop their own objects first (their old copies of the furniture), keeping camera and figures. */
  setPlaces: (places: Place[], opts?: { clearOwnIn?: string }) => Promise<void>;
  /** Clears every checklist item on a scene. */
  resetChecklist: (sceneNo: number) => Promise<void>;
  /** Applies an accepted revision (prompt fields only) and keeps the replaced prompts in `revisions[]`. Returns the updated scene. */
  acceptRevision: (sceneNo: number, proposal: RevisionProposal, request: string) => Promise<Scene | null>;
  /** Reverts the scene's latest revision. */
  undoRevision: (sceneNo: number) => Promise<Scene | null>;
  /** Writes everything held in memory again: the "try saving again" after a failed save. */
  retrySave: () => Promise<void>;
  /** Writes any pending project changes now. */
  flush: () => Promise<void>;
  unload: () => Promise<void>;
}

let timer: ReturnType<typeof setTimeout> | undefined;
let dirty = false;
let loadToken = 0;

const empty = { project: null, anchors: [], scenes: [], loading: false, notFound: false, loadError: null };

/** Runs a save. A failure is reported (banner) and never thrown: the change stays on screen and can be re-saved. */
async function save(write: () => Promise<unknown>): Promise<boolean> {
  try {
    await write();
    useStorageStore.getState().saved();
    return true;
  } catch (e) {
    useStorageStore.getState().report(e);
    return false;
  }
}

export const useProjectStore = create<ProjectState>((set, get) => {
  const schedule = () => {
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(() => void get().flush(), SAVE_DELAY_MS);
  };

  return {
    ...empty,

    load: async (id) => {
      if (get().project?.id === id) return;
      const token = ++loadToken;
      await get().flush();
      set({ ...empty, loading: true });
      try {
        const p = await db.getProject(id);
        if (token !== loadToken) return; // a newer load started while awaiting
        if (!p) return set({ ...empty, notFound: true });
        const [anchors, stored] = await Promise.all([db.getAnchors(id), db.getScenes(id)]);
        if (token !== loadToken) return;
        // A scene whose environment got (or lost) a clay model since it was saved is brought up to date.
        const { scenes, changed } = syncScenes(stored, p.places);
        set({ project: p, anchors, scenes, loading: false, notFound: false });
        if (changed.length) void save(async () => { for (const s of changed) await db.putScene(id, s); });
      } catch (e) {
        if (token !== loadToken) return;
        set({ ...empty, loadError: e instanceof Error && e.message ? e.message : 'The browser would not let the app read its saved projects.' });
      }
    },

    patch: (partial) => {
      const p = get().project;
      if (!p) return;
      set({ project: { ...p, ...partial, updatedAt: Date.now() } });
      schedule();
    },

    setLrc: (raw) => get().patch({ lrcRaw: raw, lrcLines: parseLrc(raw).lines }),

    setBlueprint: async ({ treatment, anchors, scenes }, run) => {
      const p = get().project;
      if (!p) return;
      const next = { ...p, treatment, updatedAt: Date.now() };
      // The "use the character sheet" choice belongs to the anchor id, and sheet images are kept like anchor images.
      const useSheet = new Set(get().anchors.filter((a) => a.useSheet).map((a) => a.id));
      const withChoice = anchors.map((a) => (useSheet.has(a.id) ? { ...a, useSheet: true } : a));
      // Claude's blueprint costs real money, so it is kept on screen even if saving fails (banner; "try saving again").
      const ok = await save(async () => {
        await db.replaceBlueprint(p.id, withChoice, scenes);
        // Frames for scenes that no longer exist would be orphaned (and invisible); drop them.
        await db.deleteSceneImagesAbove(p.id, scenes.length);
        await db.putProject(next);
        if (run) await db.addRun(run);
      });
      dirty = !ok;
      clearTimeout(timer);
      set({
        project: next,
        anchors: withChoice.map((a, order) => ({ ...a, projectId: p.id, order })),
        scenes: scenes.map((s) => ({ ...s, projectId: p.id })),
      });
    },

    setScenes: async (scenes) => {
      const p = get().project;
      if (!p) return;
      // Scenes that call for an environment with a clay model stand in it.
      const synced = syncScenes(scenes, p.places).scenes;
      set({ scenes: synced.map((s) => ({ ...s, projectId: p.id })) });
      await save(() => db.replaceScenes(p.id, synced));
    },

    setAnchorUseSheet: async (anchorId, value) => {
      const p = get().project;
      const cur = get().anchors.find((a) => a.id === anchorId);
      if (!p || !cur) return;
      const { useSheet: _drop, ...rest } = cur;
      void _drop;
      const next: typeof cur = value ? { ...rest, useSheet: true } : rest;
      set({ anchors: get().anchors.map((a) => (a.id === anchorId ? next : a)) });
      await save(() => db.putAnchor(p.id, next));
    },

    setChecklist: async (sceneNo, key, value) => {
      const p = get().project;
      const cur = get().scenes.find((s) => s.scene === sceneNo);
      if (!p || !cur) return;
      const next = { ...cur, checklist: { ...cur.checklist, [key]: value } };
      set({ scenes: get().scenes.map((s) => (s.scene === sceneNo ? next : s)) });
      await save(() => db.putScene(p.id, next));
    },

    setClip: async (sceneNo, clip, tick = []) => {
      const p = get().project;
      const cur = get().scenes.find((s) => s.scene === sceneNo);
      if (!p || !cur) return;
      const checklist = tick.length ? { ...cur.checklist, ...Object.fromEntries(tick.map((k) => [k, true])) } : cur.checklist;
      const next = { ...cur, clip, ...(checklist ? { checklist } : {}) };
      set({ scenes: get().scenes.map((s) => (s.scene === sceneNo ? next : s)) });
      await db.putScene(p.id, next);
    },

    setStaging: async (sceneNo, staging) => {
      const p = get().project;
      const cur = get().scenes.find((s) => s.scene === sceneNo);
      if (!p || !cur) return;
      const { staging: _drop, ...rest } = cur;
      void _drop;
      const next = staging ? { ...rest, staging } : rest;
      set({ scenes: get().scenes.map((s) => (s.scene === sceneNo ? next : s)) });
      await save(() => db.putScene(p.id, next));
      // A model object changed in this scene changes the environment's clay model, and so every other scene that calls for it.
      const place = staging?.layout?.place ? p.places?.find((x) => x.id === staging.layout!.place) : undefined;
      const edited = place ? placeEditedIn(staging!.layout, place) : null;
      if (edited) await get().setPlaces((p.places ?? []).map((x) => (x.id === edited.id ? edited : x)));
    },

    setPlaces: async (places, opts) => {
      const p = get().project;
      if (!p) return;
      const project = { ...p, places, updatedAt: Date.now() };
      const env = opts?.clearOwnIn;
      const cleared = env
        ? get().scenes.map((s) => (s.anchor_ids.includes(env) && s.staging?.layout ? { ...s, staging: { ...s.staging, layout: { ...s.staging.layout, objects: s.staging.layout.objects.filter((o) => o.fromPlace) } } } : s))
        : get().scenes;
      const { scenes, changed } = syncScenes(cleared, places);
      set({ project, scenes });
      await save(async () => {
        await db.putProject(project);
        for (const s of changed) await db.putScene(p.id, s);
      });
    },

    resetChecklist: async (sceneNo) => {
      const p = get().project;
      const cur = get().scenes.find((s) => s.scene === sceneNo);
      if (!p || !cur) return;
      const { checklist: _drop, ...next } = cur;
      void _drop;
      set({ scenes: get().scenes.map((s) => (s.scene === sceneNo ? next : s)) });
      await save(() => db.putScene(p.id, next));
    },

    acceptRevision: async (sceneNo, proposal, request) => {
      const p = get().project;
      const cur = get().scenes.find((s) => s.scene === sceneNo);
      if (!p || !cur) return null;
      const next = { ...applyRevision(cur, proposal, request), projectId: p.id };
      set({ scenes: get().scenes.map((s) => (s.scene === sceneNo ? next : s)) });
      await save(() => db.putScene(p.id, next));
      return next;
    },

    undoRevision: async (sceneNo) => {
      const p = get().project;
      const cur = get().scenes.find((s) => s.scene === sceneNo);
      if (!p || !cur?.revisions?.length) return null;
      const next = { ...undoLatestRevision(cur), projectId: p.id };
      set({ scenes: get().scenes.map((s) => (s.scene === sceneNo ? next : s)) });
      await save(() => db.putScene(p.id, next));
      return next;
    },

    flush: async () => {
      clearTimeout(timer);
      const p = get().project;
      if (p && dirty) {
        dirty = false;
        // On failure the edit is still in memory: keep it marked unsaved so a retry writes it.
        if (!(await save(() => db.putProject(p)))) dirty = true;
      }
    },

    retrySave: async () => {
      clearTimeout(timer);
      const { project: p, anchors, scenes } = get();
      if (!p) return;
      const ok = await save(async () => {
        await db.putProject(p);
        await db.replaceBlueprint(p.id, anchors, scenes);
      });
      if (ok) dirty = false;
    },

    unload: async () => {
      await get().flush();
      set({ ...empty });
    },
  };
});
