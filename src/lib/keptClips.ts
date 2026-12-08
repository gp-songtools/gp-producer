import type { Scene } from '../types/blueprint';
import { listResults } from './db';
import { buildFileTag } from './ledger/fileTag';
import { useClipStore } from '../store/clipStore';
import { useProjectStore } from '../store/projectStore';

type SceneKey = Pick<Scene, 'scene' | 'section' | 'start_sec' | 'end_sec' | 'clip'>;

/** A video kept in this browser as a clip file, named by the scene's file tag, ready for Save clips to Drive. */
export function keptClipFile(scene: SceneKey, blob: Blob): File {
  return new File([blob], buildFileTag(scene), { type: blob.type || 'video/mp4' });
}

/**
 * Makes this video the scene's clip (a video just made, added by hand, or chosen in the kept list). The clip's Drive link is
 * forgotten only when it is a different file, so a clip already on Drive stays "On Drive".
 */
export async function takeAsClip(projectId: string, scene: SceneKey, blob: Blob): Promise<void> {
  const f = keptClipFile(scene, blob);
  useClipStore.getState().set(projectId, scene.scene, f);
  if (scene.clip?.name === f.name && scene.clip.size === f.size) return;
  await useProjectStore.getState().setClip(scene.scene, { name: f.name, size: f.size }, ['downloaded', 'tagged']);
}

/**
 * Fills in, from the videos kept in this browser, every scene that has no clip in this tab: the newest kept video, when the scene has
 * no clip yet or its clip is that same video. A clip picked from another file is left alone (choose a kept video for it by hand).
 * Returns how many scenes it filled.
 */
export async function fillClipsFromKept(projectId: string, scenes: SceneKey[]): Promise<number> {
  let n = 0;
  for (const s of scenes) {
    if (useClipStore.getState().get(projectId, s.scene)) continue;
    let newest;
    try {
      newest = (await listResults(projectId, s.scene))[0];
    } catch {
      return n; // storage unavailable (a private window)
    }
    if (!newest) continue;
    const f = keptClipFile(s, newest.blob);
    const same = s.clip?.name === f.name && s.clip.size === f.size;
    if (s.clip && !same) continue;
    useClipStore.getState().set(projectId, s.scene, f);
    if (!same) await useProjectStore.getState().setClip(s.scene, { name: f.name, size: f.size }, ['downloaded', 'tagged']);
    n++;
  }
  return n;
}
