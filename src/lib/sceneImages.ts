import { keyframeImagePrompt } from '../prompts/imagePrompts';
import { sceneOwner, sheetOwner, type ImageRecord } from '../types/project';
import { generateImage, type ImageSize, type ReferenceImage } from './api/gemini';
import { imagesForOwner, isStale, KEEP_VERSIONS, type Deps } from './anchorImages';
import * as db from './db';
import { imageDimensions, prepareReference, type PreparedImage } from './image';
import { anchorOwner } from '../types/project';

export interface AnchorLite {
  id: string;
  name: string;
  /** Use the anchor's character sheet, when it has one, as the reference instead of its single image. */
  useSheet?: boolean;
}

export interface SceneRef {
  scene: number;
  keyframe_prompt: string;
  anchor_ids: string[];
}

export interface RefPick {
  anchor: AnchorLite;
  image: ImageRecord;
  /** The image is the anchor's character sheet. */
  viaSheet?: boolean;
}

export interface RefSelection {
  /** Sent as references, in the scene's order. */
  used: RefPick[];
  /** Attached to the scene but with no image yet. */
  missing: AnchorLite[];
  /** Have an image but are over the per-scene cap, so not sent. */
  dropped: AnchorLite[];
  /** Ids the scene mentions that aren't anchors at all. */
  unknown: string[];
}

/** Decides which anchor images go with a scene: its attached anchors, in order, newest image each, up to `maxRefs`. */
export function pickReferences(scene: Pick<SceneRef, 'anchor_ids'>, anchors: AnchorLite[], images: ImageRecord[], maxRefs: number): RefSelection {
  const byId = new Map(anchors.map((a) => [a.id, a]));
  const out: RefSelection = { used: [], missing: [], dropped: [], unknown: [] };
  for (const id of new Set(scene.anchor_ids)) {
    const a = byId.get(id);
    if (!a) {
      out.unknown.push(id);
      continue;
    }
    const [sheet] = a.useSheet ? imagesForOwner(images, sheetOwner(id)) : [];
    const [img] = imagesForOwner(images, anchorOwner(id));
    const pick = sheet ?? img;
    if (!pick) out.missing.push(a);
    else if (out.used.length < maxRefs) out.used.push({ anchor: a, image: pick, ...(sheet ? { viaSheet: true } : {}) });
    else out.dropped.push(a);
  }
  return out;
}

/** True when a generated frame was made with different reference images than the scene would send now. */
export function refsChanged(frame: ImageRecord | undefined, used: RefPick[]): boolean {
  if (!frame || frame.source !== 'generated' || !frame.refImageIds) return false;
  const now = used.map((u) => u.image.id).sort().join('|');
  return frame.refImageIds.slice().sort().join('|') !== now;
}

/** Prepared (downscaled, base64) reference images, by image id: preparing is the slow part and images never change. */
const prepared = new Map<string, Promise<PreparedImage>>();
export const _resetPreparedCacheForTests = () => prepared.clear();

function prepareCached(img: ImageRecord, prepare: (b: Blob) => Promise<PreparedImage>): Promise<PreparedImage> {
  let p = prepared.get(img.id);
  if (!p) {
    p = prepare(img.blob);
    prepared.set(img.id, p);
    p.catch(() => prepared.delete(img.id));
  }
  return p;
}

export interface GenerateFrameOptions extends Deps {
  projectId: string;
  scene: SceneRef;
  refs: RefPick[];
  model: string;
  apiKey: string;
  imageSize?: ImageSize;
  signal?: AbortSignal;
  prepare?: (b: Blob) => Promise<PreparedImage>;
}

/** Renders a scene's storyboard frame from its keyframe prompt and reference anchors. Nothing is saved on failure. */
export async function generateSceneFrame(o: GenerateFrameOptions): Promise<ImageRecord> {
  const generate = o.generate ?? generateImage;
  const dims = o.dims ?? imageDimensions;
  const prepare = o.prepare ?? prepareReference;

  const references: ReferenceImage[] = await Promise.all(
    o.refs.map(async (r) => {
      const p = await prepareCached(r.image, prepare);
      return { label: r.viaSheet ? `${r.anchor.name} (character sheet: front, side, back and face views of the same character)` : r.anchor.name, mimeType: p.mimeType, data: p.data };
    }),
  );
  const img = await generate({
    apiKey: o.apiKey,
    model: o.model,
    prompt: keyframeImagePrompt(o.scene.keyframe_prompt, references.length > 0),
    references,
    aspectRatio: '16:9',
    imageSize: o.imageSize,
    signal: o.signal,
  });
  const { width, height } = await dims(img.blob);
  const owner = sceneOwner(o.scene.scene);
  const rec: ImageRecord = {
    id: crypto.randomUUID(),
    projectId: o.projectId,
    ownerKey: owner,
    kind: 'keyframe',
    blob: img.blob,
    mime: img.mimeType,
    width,
    height,
    model: o.model,
    prompt: o.scene.keyframe_prompt,
    source: 'generated',
    refImageIds: o.refs.map((r) => r.image.id),
    createdAt: Date.now(),
  };
  await db.putImage(rec);
  await db.pruneImages(o.projectId, owner, KEEP_VERSIONS);
  return rec;
}

export type FrameMode = 'missing' | 'outdated';

/** Scenes a batch should render: those with no frame yet, or those whose frame no longer matches the scene. */
export function scenesNeedingFrames(
  scenes: SceneRef[],
  anchors: AnchorLite[],
  images: ImageRecord[],
  maxRefs: number,
  mode: FrameMode,
): SceneRef[] {
  return scenes.filter((s) => {
    const [frame] = imagesForOwner(images, sceneOwner(s.scene));
    if (mode === 'missing') return !frame;
    if (!frame) return false;
    return isStale(frame, s.keyframe_prompt) || refsChanged(frame, pickReferences(s, anchors, images, maxRefs).used);
  });
}

/** The instruction sent with "Change this frame": change only what is asked, keep the rest of the picture. */
export function frameChangePrompt(change: string, refNames: string[]): string {
  const refs = refNames.length ? ` The other attached images show ${refNames.join(', ')}: use them only to get those people and things right.` : '';
  return `Edit the first attached image, a 16:9 film still. Change only this: ${change.trim()} Keep everything else exactly as it is: the same people with the same faces, hair and clothes, the same framing and camera angle, the same room, the same light and colours, the same film look.${refs} Return one 16:9 image.`;
}

export interface ChangeFrameOptions extends Omit<GenerateFrameOptions, 'refs'> {
  /** The frame to change. */
  frame: ImageRecord;
  /** What to change, in the user's words. */
  change: string;
  refs: GenerateFrameOptions['refs'];
}

/** A new version of a scene's frame: the current frame changed by one instruction, with the scene's anchors as references. */
export async function changeSceneFrame(o: ChangeFrameOptions): Promise<ImageRecord> {
  const generate = o.generate ?? generateImage;
  const dims = o.dims ?? imageDimensions;
  const prepare = o.prepare ?? prepareReference;
  const f = await prepare(o.frame.blob);
  const refs: ReferenceImage[] = [{ label: 'the frame to edit', mimeType: f.mimeType, data: f.data }];
  for (const r of o.refs) {
    const p = await prepareCached(r.image, prepare);
    refs.push({ label: r.anchor.name, mimeType: p.mimeType, data: p.data });
  }
  const img = await generate({ apiKey: o.apiKey, model: o.model, prompt: frameChangePrompt(o.change, o.refs.map((r) => r.anchor.name)), references: refs, aspectRatio: '16:9', imageSize: o.imageSize, signal: o.signal });
  const { width, height } = await dims(img.blob);
  const owner = sceneOwner(o.scene.scene);
  const rec: ImageRecord = {
    id: crypto.randomUUID(),
    projectId: o.projectId,
    ownerKey: owner,
    kind: 'keyframe',
    blob: img.blob,
    mime: img.mimeType,
    width,
    height,
    model: o.model,
    // The keyframe prompt it still follows, so the frame is not flagged as made from an old prompt.
    prompt: o.scene.keyframe_prompt,
    source: 'generated',
    refImageIds: o.refs.map((r) => r.image.id),
    createdAt: Date.now(),
  };
  await db.putImage(rec);
  await db.pruneImages(o.projectId, owner, KEEP_VERSIONS);
  return rec;
}

export interface StillWords {
  /** Each grey object: its name in the set and what it becomes. */
  objects: { name: string; becomes: string }[];
  /** Each stand-in figure: how to tell it apart and who it becomes. */
  figures: { who: string; becomes: string }[];
  /** No one sings or talks (Lip syncing is off). */
  silent: boolean;
}

/**
 * The instruction sent with the grey still (the first frame of the scene's clay camera): keep its layout and camera, make the grey shapes real.
 * Where the scene's words and the still disagree on the camera or where things stand, the still wins (test 33: where the frame and the clay
 * disagreed, the image won; a frame made from the clay removes the disagreement).
 */
export function stillFramePrompt(keyframePrompt: string, refNames: string[], w: StillWords): string {
  const said = (xs: { a: string; b: string }[]) => xs.filter((x) => x.a.trim()).map((x) => (x.b.trim() ? `${x.a.trim()} becomes ${x.b.trim()}` : x.a.trim())).join('; ');
  const objects = said(w.objects.map((o) => ({ a: o.name, b: o.becomes })));
  const figures = said(w.figures.map((f) => ({ a: f.who, b: f.becomes })));
  return [
    'The first attached image is a grey 3D layout of this shot: plain grey shapes standing in for the furniture and the people, seen from the exact camera position, height and angle of the shot.',
    'Keep its layout and its camera exactly: the same framing, camera height and angle, the same horizon and perspective, every piece of furniture where its grey shape is, at the same size and spacing, and each person where their figure is, facing the same way. Where the scene description below disagrees with the grey layout on the camera or on where things stand, follow the grey layout.',
    objects && `The grey shapes: ${objects}.`,
    figures && `The figures: ${figures}.`,
    refNames.length ? `The other attached images show ${refNames.join(', ')}: use them for how the place and the people look (materials, colours, light, faces, clothes), not for the layout or the camera.` : '',
    `The scene: ${keyframePrompt.trim()}`,
    w.silent ? 'Nobody is singing, talking or shouting: every mouth is closed.' : '',
    'Render one photographic, cinematic 16:9 film still in the finished look. No grey shapes, no clay and no mannequins are left in the picture. No text, captions, logos or watermarks.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export interface StillFrameOptions extends GenerateFrameOptions {
  /** The grey still (PNG). */
  still: Blob;
  words: StillWords;
}

/**
 * A new version of a scene's frame made from its grey still plus the scene's anchors (the test of docs/LATER.md, step 3). The current
 * frame stays in history, so the two can be compared and the old one put back.
 */
export async function frameFromStill(o: StillFrameOptions): Promise<ImageRecord> {
  const generate = o.generate ?? generateImage;
  const dims = o.dims ?? imageDimensions;
  const prepare = o.prepare ?? prepareReference;
  const s = await prepare(o.still);
  const refs: ReferenceImage[] = [{ label: 'the grey 3D layout of the shot (keep its layout and camera)', mimeType: s.mimeType, data: s.data }];
  for (const r of o.refs) {
    const p = await prepareCached(r.image, prepare);
    refs.push({ label: r.viaSheet ? `${r.anchor.name} (character sheet: front, side, back and face views of the same character)` : r.anchor.name, mimeType: p.mimeType, data: p.data });
  }
  const img = await generate({ apiKey: o.apiKey, model: o.model, prompt: stillFramePrompt(o.scene.keyframe_prompt, o.refs.map((r) => r.anchor.name), o.words), references: refs, aspectRatio: '16:9', imageSize: o.imageSize, signal: o.signal });
  const { width, height } = await dims(img.blob);
  const owner = sceneOwner(o.scene.scene);
  const rec: ImageRecord = {
    id: crypto.randomUUID(),
    projectId: o.projectId,
    ownerKey: owner,
    kind: 'keyframe',
    blob: img.blob,
    mime: img.mimeType,
    width,
    height,
    model: o.model,
    prompt: o.scene.keyframe_prompt,
    source: 'generated',
    refImageIds: o.refs.map((r) => r.image.id),
    fromStill: true,
    createdAt: Date.now(),
  };
  await db.putImage(rec);
  await db.pruneImages(o.projectId, owner, KEEP_VERSIONS);
  return rec;
}
