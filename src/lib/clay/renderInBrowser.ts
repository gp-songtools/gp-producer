import type { RenderShot } from '../export/shotsBlock';
import type { Look } from './clayScene';
import { canEncodeMp4, startMp4 } from './encodeMp4';

export interface BrowserRenderOptions {
  fast?: boolean;
  fps?: number;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
  /** Only for tuning the light against the Blender render. */
  look?: Look;
}

/** Why this browser cannot make the video, or null when it can. */
export async function browserRenderProblem(fast = true, fps = 24): Promise<string | null> {
  const [w, h] = fast ? [960, 540] : [1280, 720];
  if (!(await canEncodeMp4(w, h, fps))) return 'This browser cannot make an MP4 video by itself. Use a recent Chrome or Edge.';
  try {
    if (!document.createElement('canvas').getContext('webgl2')) return 'This browser has no 3D drawing (WebGL) available.';
  } catch {
    return 'This browser has no 3D drawing (WebGL) available.';
  }
  return null;
}

/** Draws every frame of the shot in this tab with three.js and encodes an MP4. A few seconds to a minute, no server. */
export async function renderInBrowser(shot: RenderShot, o: BrowserRenderOptions = {}): Promise<Blob> {
  const fps = o.fps ?? 24;
  const [w, h] = o.fast === false ? [1280, 720] : [960, 540];
  const problem = await browserRenderProblem(o.fast !== false, fps);
  if (problem) throw new Error(problem);
  const [T, { buildClayScene }] = await Promise.all([import('three'), import('./clayScene')]);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const scene = buildClayScene(T, canvas, shot, { w, h }, fps, o.look);
  const enc = startMp4(w, h, fps);
  const frames = Math.max(1, Math.round(shot.seconds * fps));
  try {
    for (let fr = 1; fr <= frames; fr++) {
      if (o.signal?.aborted) throw new DOMException('Stopped', 'AbortError');
      scene.render(fr);
      await enc.add(canvas, fr - 1);
      o.onProgress?.(fr, frames);
      if (fr % 6 === 0) await new Promise((r) => setTimeout(r, 0)); // let the page breathe
    }
    return await enc.finish();
  } finally {
    enc.close();
    scene.dispose();
  }
}

/**
 * One grey picture of the shot: the first frame of its camera move, as a PNG. The same drawing as the video, so it is what the clay
 * video starts on. Needs WebGL only (no video encoder). 1280 x 720 unless a size is given.
 */
export async function renderStill(shot: RenderShot, size: { w: number; h: number } = { w: 1280, h: 720 }, frame = 1): Promise<Blob> {
  const [T, { buildClayScene }] = await Promise.all([import('three'), import('./clayScene')]);
  const canvas = document.createElement('canvas');
  canvas.width = size.w;
  canvas.height = size.h;
  let scene: ReturnType<typeof buildClayScene>;
  try {
    scene = buildClayScene(T, canvas, shot, size, 24);
  } catch {
    throw new Error('This browser has no 3D drawing (WebGL) available, so it cannot draw the grey still.');
  }
  try {
    scene.render(frame);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) throw new Error('The browser could not turn the grey still into a picture.');
    return blob;
  } finally {
    scene.dispose();
  }
}
