import type { ImageRef } from './referencePrompt';
import { anchorOwner, sceneOwner, sheetOwner, type ImageOwner, type ImageRecord, type StoredAnchor } from '../types/project';

/** One image the project already holds that a slot in the Gemini panel can use. */
export interface PickOption {
  owner: ImageOwner;
  label: string;
}

const squash = (s: string) => s.toLowerCase().replace(/^(prop|character|environment)\s*:\s*/, '').replace(/[^a-z0-9]+/g, '');

/**
 * The project's own images that fit a slot: the scene slot offers the places (environment anchors) and this scene's storyboard frame,
 * a character slot the character anchors and their sheets, a prop slot the props. Only ones that have an image.
 */
export function pickOptions(kind: ImageRef['kind'], anchors: StoredAnchor[], scene: number, images: Map<ImageOwner, ImageRecord>): PickOption[] {
  const out: PickOption[] = [];
  const category = kind === 'scene' ? 'environment' : kind;
  for (const a of anchors) {
    if (a.category !== category) continue;
    if (images.has(anchorOwner(a.id))) out.push({ owner: anchorOwner(a.id), label: a.name });
    if (kind === 'character' && images.has(sheetOwner(a.id))) out.push({ owner: sheetOwner(a.id), label: `${a.name}, character sheet` });
  }
  if (kind === 'scene' && images.has(sceneOwner(scene))) out.push({ owner: sceneOwner(scene), label: `Storyboard frame for scene ${scene}` });
  return out;
}

/**
 * The option whose name is the slot's name (Dev with an anchor called "Dev", or "Dev: the tired man"), or none.
 * A sheet is never chosen on its own, and the storyboard frame is never guessed.
 */
export function autoPick(name: string, options: PickOption[]): PickOption | undefined {
  const want = squash(name);
  if (!want) return undefined;
  const hits = options.filter((o) => o.owner.startsWith('anchor:') && (squash(o.label) === want || squash(o.label).includes(want) || (squash(o.label).length >= 3 && want.includes(squash(o.label)))));
  return hits.length === 1 ? hits[0] : hits.find((o) => squash(o.label) === want);
}
