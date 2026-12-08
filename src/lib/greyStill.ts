import { renderShotFor, type RenderShot } from './export/shotsBlock';
import type { StillWords } from './sceneImages';
import type { Scene } from '../types/blueprint';

/** The render of a scene's grey set (its own, or its environment's clay model), or null when it has none. */
export function shotForScene(scene: Pick<Scene, 'scene' | 'base_sec' | 'staging'>): RenderShot | null {
  const st = scene.staging;
  if (!st?.layout) return null;
  return renderShotFor(scene, { ...st, enabled: true, characters: st.characters.map((c) => ({ ...c, who: c.who || 'figure' })) });
}

/** What the grey shapes and figures of a scene's still become, for the frame prompt. */
export function stillWords(scene: Pick<Scene, 'staging'>, silent: boolean): StillWords {
  const st = scene.staging;
  return {
    objects: (st?.layout?.objects ?? []).map((o) => ({ name: o.name, becomes: o.becomes })),
    figures: (st?.characters ?? []).map((c) => ({ who: c.who, becomes: c.becomes })),
    silent,
  };
}

/** Drawn stills by shot, so the same set and camera is drawn once per visit. */
const drawn = new Map<string, Promise<Blob>>();

/** The grey still of a shot (its first frame), drawn in this browser. */
export function drawStill(shot: RenderShot): Promise<Blob> {
  const key = JSON.stringify(shot);
  let p = drawn.get(key);
  if (!p) {
    p = import('./clay/renderInBrowser').then((m) => m.renderStill(shot));
    drawn.set(key, p);
    p.catch(() => drawn.delete(key));
  }
  return p;
}
