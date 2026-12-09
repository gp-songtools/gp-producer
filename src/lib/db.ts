import { openDB, type IDBPDatabase, type IDBPTransaction } from 'idb';
import type { BlueprintAnchor, Generation, Scene } from '../types/blueprint';
import { newProject, type ImageOwner, type ImageRecord, type Project, type RunRecord, type StoredAnchor, type StoredScene } from '../types/project';

// Namespaced so it can't collide with other apps on the same github.io origin.
const DB_NAME = 'gp-producer';
const DB_VERSION = 4;

let dbPromise: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  dbPromise ??= openDB(DB_NAME, DB_VERSION, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
      const projects = d.createObjectStore('projects', { keyPath: 'id' });
      projects.createIndex('updatedAt', 'updatedAt');
      d.createObjectStore('anchors', { keyPath: ['projectId', 'id'] }).createIndex('projectId', 'projectId');
      d.createObjectStore('scenes', { keyPath: ['projectId', 'scene'] }).createIndex('projectId', 'projectId');
      const images = d.createObjectStore('images', { keyPath: 'id' });
      images.createIndex('projectId', 'projectId');
      images.createIndex('ownerKey', 'ownerKey');
      d.createObjectStore('runs', { keyPath: 'id' }).createIndex('projectId', 'projectId');
      d.createObjectStore('meta', { keyPath: 'key' });
      }
      if (oldVersion < 2) d.createObjectStore('clays', { keyPath: ['projectId', 'scene', 'source'] }).createIndex('projectId', 'projectId');
      if (oldVersion < 3) d.createObjectStore('results', { keyPath: 'id' }).createIndex('projectId', 'projectId');
      if (oldVersion < 4) d.createObjectStore('audio', { keyPath: ['projectId', 'kind'] }).createIndex('projectId', 'projectId');
    },
  });
  return dbPromise;
}

/** Test hook: drops the cached connection so a fresh IndexedDB factory is used. */
export async function _resetDbForTests(): Promise<void> {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}

const PER_PROJECT_STORES = ['anchors', 'scenes', 'images', 'runs', 'clays', 'results', 'audio'] as const;

/** The project's song or vocal stem, kept in this browser so a reload does not lose it. Never exported, never sent anywhere. */
export type AudioKind = 'song' | 'stem';
export interface AudioRecord {
  projectId: string;
  kind: AudioKind;
  name: string;
  type: string;
  blob: Blob;
  savedAt: number;
}

export async function putAudio(r: AudioRecord): Promise<void> {
  await (await db()).put('audio', r);
}

export async function getAudio(projectId: string, kind: AudioKind): Promise<AudioRecord | undefined> {
  return (await db()).get('audio', [projectId, kind]);
}

export async function deleteAudio(projectId: string, kind: AudioKind): Promise<void> {
  await (await db()).delete('audio', [projectId, kind]);
}

/** A grey (clay) video kept for a scene so a reload does not lose it. One per scene and way of making it. */
export type ClaySource = 'browser' | 'github' | 'file';
export interface ClayRecord {
  projectId: string;
  scene: number;
  source: ClaySource;
  name: string;
  blob: Blob;
  createdAt: number;
}

export async function putClay(r: ClayRecord): Promise<void> {
  await (await db()).put('clays', r);
}

export async function listClays(projectId: string, scene: number): Promise<ClayRecord[]> {
  const all = (await (await db()).getAllFromIndex('clays', 'projectId', projectId)) as ClayRecord[];
  return all.filter((c) => c.scene === scene).sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteClay(projectId: string, scene: number, source: ClaySource): Promise<void> {
  await (await db()).delete('clays', [projectId, scene, source]);
}

/** A video made with the Gemini API, kept so a reload does not lose it (before this, a refresh lost every result). Keyed by Google's interaction id. */
export interface ResultRecord {
  id: string;
  projectId: string;
  scene: number;
  blob: Blob;
  generation: Generation;
  createdAt: number;
}

/** The event fired after a result is saved, so every panel showing that scene's videos can reload. */
export const RESULT_SAVED = 'gpp:result-saved';
export const resultEvents = new EventTarget();

export async function putResult(r: ResultRecord): Promise<void> {
  await (await db()).put('results', r);
  resultEvents.dispatchEvent(new CustomEvent(RESULT_SAVED, { detail: { projectId: r.projectId, scene: r.scene } }));
}

/** A scene's kept results, newest first. */
export async function listResults(projectId: string, scene: number): Promise<ResultRecord[]> {
  const all = (await (await db()).getAllFromIndex('results', 'projectId', projectId)) as ResultRecord[];
  return all.filter((r) => r.scene === scene).sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteResult(id: string): Promise<void> {
  await (await db()).delete('results', id);
}

const useKey = (projectId: string, scene: number) => `clayUse:${projectId}:${scene}`;
/** Which saved grey video the scene uses for Gemini. */
export async function getClayUse(projectId: string, scene: number): Promise<ClaySource | undefined> {
  return ((await (await db()).get('meta', useKey(projectId, scene))) as { value?: ClaySource } | undefined)?.value;
}
export async function setClayUse(projectId: string, scene: number, source: ClaySource | undefined): Promise<void> {
  const d = await db();
  if (source) await d.put('meta', { key: useKey(projectId, scene), value: source });
  else await d.delete('meta', useKey(projectId, scene));
}

export async function listProjects(): Promise<Project[]> {
  const all = (await (await db()).getAll('projects')) as Project[];
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProject(id: string): Promise<Project | undefined> {
  return (await db()).get('projects', id);
}

export async function putProject(p: Project): Promise<void> {
  await (await db()).put('projects', p);
}

export async function createProject(name?: string): Promise<Project> {
  const p = newProject(name);
  await putProject(p);
  return p;
}

export async function deleteProject(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(['projects', ...PER_PROJECT_STORES], 'readwrite');
  tx.objectStore('projects').delete(id);
  for (const name of PER_PROJECT_STORES) {
    const store = tx.objectStore(name);
    for (const key of await store.index('projectId').getAllKeys(id)) store.delete(key);
  }
  await tx.done;
}

/** Copies the project, its anchors, scenes and images under a new id. */
export async function duplicateProject(id: string): Promise<Project | undefined> {
  const src = await getProject(id);
  if (!src) return undefined;
  const now = Date.now();
  const copy: Project = { ...structuredClone(src), id: crypto.randomUUID(), name: `${src.name} (copy)`, createdAt: now, updatedAt: now };
  const d = await db();
  const [anchors, scenes] = await Promise.all([getAnchors(id), getScenes(id)]);
  const images = await listProjectImages(id);
  const tx = d.transaction(['projects', 'anchors', 'scenes', 'images'], 'readwrite');
  tx.objectStore('projects').put(copy);
  for (const a of anchors) tx.objectStore('anchors').put({ ...a, projectId: copy.id });
  for (const s of scenes) tx.objectStore('scenes').put({ ...s, projectId: copy.id });
  // Images are keyed by owner (anchor id / scene number), so a copy needs only new ids.
  for (const im of images) tx.objectStore('images').put({ ...im, id: crypto.randomUUID(), projectId: copy.id });
  await tx.done;
  return copy;
}

export async function getAnchors(projectId: string): Promise<StoredAnchor[]> {
  const rows = (await (await db()).getAllFromIndex('anchors', 'projectId', projectId)) as StoredAnchor[];
  return rows.sort((a, b) => a.order - b.order);
}

export async function getScenes(projectId: string): Promise<StoredScene[]> {
  const rows = (await (await db()).getAllFromIndex('scenes', 'projectId', projectId)) as StoredScene[];
  return rows.sort((a, b) => a.scene - b.scene);
}

async function clearByProject(
  tx: IDBPTransaction<unknown, string[], 'readwrite'>,
  store: 'anchors' | 'scenes',
  projectId: string,
) {
  const s = tx.objectStore(store);
  for (const key of await s.index('projectId').getAllKeys(projectId)) s.delete(key);
}

/** Replaces all scenes for a project atomically (used by snap/repair and scene edits). */
export async function replaceScenes(projectId: string, scenes: Scene[]): Promise<void> {
  const d = await db();
  const tx = d.transaction(['scenes'], 'readwrite');
  await clearByProject(tx, 'scenes', projectId);
  for (const s of scenes) tx.objectStore('scenes').put({ ...s, projectId });
  await tx.done;
}

/** Writes one anchor (for example its "use the character sheet" choice) without touching the others. */
export async function putAnchor(projectId: string, anchor: StoredAnchor): Promise<void> {
  const d = await db();
  await d.put('anchors', { ...anchor, projectId });
}

/** Writes one scene (a checklist tick, a revision) without touching the others. */
export async function putScene(projectId: string, scene: Scene): Promise<void> {
  const d = await db();
  await d.put('scenes', { ...scene, projectId });
}

/** Replaces anchors and scenes for a project atomically (a new blueprint). */
export async function replaceBlueprint(
  projectId: string,
  anchors: BlueprintAnchor[],
  scenes: Scene[],
): Promise<void> {
  const d = await db();
  const tx = d.transaction(['anchors', 'scenes'], 'readwrite');
  await clearByProject(tx, 'anchors', projectId);
  await clearByProject(tx, 'scenes', projectId);
  anchors.forEach((a, order) => tx.objectStore('anchors').put({ ...a, projectId, order }));
  for (const s of scenes) tx.objectStore('scenes').put({ ...s, projectId });
  await tx.done;
}

export async function addRun(run: RunRecord): Promise<void> {
  await (await db()).put('runs', run);
}

export async function listRuns(projectId: string): Promise<RunRecord[]> {
  const rows = (await (await db()).getAllFromIndex('runs', 'projectId', projectId)) as RunRecord[];
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

// ---- images -------------------------------------------------------------------------------------------------

export async function putImage(rec: ImageRecord): Promise<void> {
  await (await db()).put('images', rec);
}

export async function getImage(id: string): Promise<ImageRecord | undefined> {
  return (await db()).get('images', id);
}

export async function listProjectImages(projectId: string): Promise<ImageRecord[]> {
  return (await (await db()).getAllFromIndex('images', 'projectId', projectId)) as ImageRecord[];
}

/** Every image for one owner, newest first. The newest is the one in use. */
export async function listImages(projectId: string, owner: ImageOwner): Promise<ImageRecord[]> {
  const rows = (await (await db()).getAllFromIndex('images', 'ownerKey', owner)) as ImageRecord[];
  return rows.filter((r) => r.projectId === projectId).sort((a, b) => b.createdAt - a.createdAt);
}

/** The newest image per owner, for loading a whole gallery in one read. */
export async function latestImages(projectId: string): Promise<Map<ImageOwner, ImageRecord>> {
  const out = new Map<ImageOwner, ImageRecord>();
  for (const r of await listProjectImages(projectId)) {
    const cur = out.get(r.ownerKey);
    if (!cur || r.createdAt > cur.createdAt) out.set(r.ownerKey, r);
  }
  return out;
}

export async function deleteImage(id: string): Promise<void> {
  await (await db()).delete('images', id);
}

/** Deletes all of an owner's images (for example when a scene's keyframe no longer matches a new blueprint). */
export async function deleteOwnerImages(projectId: string, owner: ImageOwner): Promise<void> {
  const d = await db();
  // Read first: awaiting a separate read while a transaction is open lets it auto-commit before the deletes.
  const rows = await listImages(projectId, owner);
  const tx = d.transaction('images', 'readwrite');
  for (const r of rows) tx.store.delete(r.id);
  await tx.done;
}

/** Keeps only the newest `keep` images for an owner, so regenerating can be undone without unbounded growth. */
export async function pruneImages(projectId: string, owner: ImageOwner, keep = 3): Promise<void> {
  const d = await db();
  const rows = await listImages(projectId, owner);
  const tx = d.transaction('images', 'readwrite');
  for (const r of rows.slice(keep)) tx.store.delete(r.id);
  await tx.done;
}

/** Makes an older version the one in use again, by giving it the newest timestamp. */
export async function promoteImage(id: string): Promise<void> {
  const d = await db();
  const rec = (await d.get('images', id)) as ImageRecord | undefined;
  if (!rec) return;
  const [newest] = await listImages(rec.projectId, rec.ownerKey);
  await d.put('images', { ...rec, createdAt: Math.max(Date.now(), (newest?.createdAt ?? 0) + 1) });
}

/** Removes scene images whose scene number no longer exists (a new blueprint with fewer scenes). */
export async function deleteSceneImagesAbove(projectId: string, sceneCount: number): Promise<void> {
  const d = await db();
  const rows = (await listProjectImages(projectId)).filter((r) => {
    const m = /^scene:(\d+)$/.exec(r.ownerKey);
    return m && Number(m[1]) > sceneCount;
  });
  const tx = d.transaction('images', 'readwrite');
  for (const r of rows) tx.store.delete(r.id);
  await tx.done;
}

/** Images that are not the newest of their owner: the history kept for "Earlier versions". Across all projects. */
export async function olderImageVersions(): Promise<{ ids: string[]; count: number; bytes: number }> {
  const d = await db();
  const all = (await d.getAll('images')) as ImageRecord[];
  const newest = new Map<string, number>();
  for (const r of all) {
    const key = `${r.projectId}|${r.ownerKey}`;
    newest.set(key, Math.max(newest.get(key) ?? 0, r.createdAt));
  }
  const old = all.filter((r) => r.createdAt < newest.get(`${r.projectId}|${r.ownerKey}`)!);
  return { ids: old.map((r) => r.id), count: old.length, bytes: old.reduce((n, r) => n + (r.blob?.size ?? 0), 0) };
}

export async function deleteImages(ids: string[]): Promise<void> {
  const d = await db();
  const tx = d.transaction('images', 'readwrite');
  for (const id of ids) tx.store.delete(id);
  await tx.done;
}
