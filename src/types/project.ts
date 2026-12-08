import type { BlueprintAnchor, LayoutObject, LrcLine, Scene, Treatment } from './blueprint';

/** A set shared by several scenes (one apartment): its objects stand in the same place in every scene that uses it (lib/places.ts). */
export interface Place {
  id: string;
  name: string;
  objects: LayoutObject[];
  /** 0 (black) to 1 (white); left out keeps each scene's own. */
  sky?: number;
}

export interface Vision {
  narrativeArc: string;
  visualTone: string;
  mood: string;
  palette: string;
  aesthetic: string;
}

/**
 * How the no-singing tags the app generates (NARRATOR spans, backing runs) are written into lyrics-for-lipsync.txt.
 * `instrumental`: `[INSTRUMENTAL]`, the tag the lip-sync notebook already honours (default). `labeled`: `[INSTRUMENTAL NARRATOR]`.
 * `own`: `[NARRATOR]` / `[BACKING]`, for a notebook taught those names. Other tags are always written as typed.
 */
export type TagSpelling = 'instrumental' | 'labeled' | 'own';

/** `tag`: replace a run of backing lines with one [BACKING] no-singing tag; `omit`: drop them; `include`: keep them as sung lines. */
export type BackingMode = 'tag' | 'omit' | 'include';

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** Total song runtime in whole seconds; null until entered (an .lrc doesn't contain it). */
  runtimeSec: number | null;
  lrcRaw: string;
  lrcLines: LrcLine[];
  /** Name only. The audio itself is never persisted or uploaded. */
  audioFileName?: string;
  vision: Vision;
  /** Pasted Gemini audio brief. */
  audioBrief: string;
  /** Signature of the singing stop tags the user has checked by ear (see `stopTagSignature`). Stale once the tags change. */
  stopTagsChecked?: string;
  /** Stop tags typed in by the user (they count as checked by ear). */
  manualTags?: { t: number; tag: string; endT?: number }[];
  /** How backing-vocal lines (wholly in parentheses) appear in lyrics-for-lipsync.txt. Default: a no-singing tag in their place. */
  backingMode?: BackingMode;
  tagSpelling?: TagSpelling;
  /** Preferred clip length plan for the blueprint (see `sceneLengthPlans`). Default: balanced. */
  sceneLength?: 'quick' | 'balanced' | 'long' | 'auto';
  /** Look text added to the end of every Blender reference prompt, the same on every scene (style, light, atmosphere). No lens words: they count against the two camera/lens cues. */
  referenceFooter?: string;
  /** The finish every reference-video prompt rebuilds the grey video in, e.g. "stylised dark fantasy, painterly live action". Said once in each prompt's first paragraph. Optional. */
  targetStyle?: string;
  /** How reference prompts point at the images attached in Flow: 'order' (the default; no @, "the second attached image") or 'chips' (@Name bound on its first mention). */
  imageNaming?: 'order' | 'chips';
  /** Shared sets: one per location, used by several scenes. */
  places?: Place[];
  treatment: Treatment | null;
}

export type StoredAnchor = BlueprintAnchor & {
  projectId: string;
  order: number;
  /** Character anchors: send the character sheet instead of the single anchor image as this anchor's reference in storyboard frames. */
  useSheet?: boolean;
};
export type StoredScene = Scene & { projectId: string };

/** What an image belongs to: an anchor (by its id, so it survives a re-blueprint) or a scene (by number). */
export type ImageOwner = `anchor:${string}` | `scene:${number}` | `sheet:${string}`;
export const anchorOwner = (id: string): ImageOwner => `anchor:${id}`;
/** A character anchor's multi-view character sheet (kept beside the anchor image, never replacing it). */
export const sheetOwner = (anchorId: string): ImageOwner => `sheet:${anchorId}`;
export const sceneOwner = (n: number): ImageOwner => `scene:${n}`;

export interface ImageRecord {
  id: string;
  projectId: string;
  ownerKey: ImageOwner;
  kind: 'anchor' | 'keyframe' | 'sheet';
  blob: Blob;
  mime: string;
  width: number;
  height: number;
  /** Model ID that produced it, or null for an upload. */
  model: string | null;
  /** The prompt used, or null for an upload. */
  prompt: string | null;
  source: 'generated' | 'uploaded';
  /** For scene frames and sheets: the image ids sent as references, so a later change can be detected. */
  refImageIds?: string[];
  /** A scene frame made with the scene's grey still (the first frame of its clay camera) as the layout to follow. */
  fromStill?: boolean;
  createdAt: number;
}

export interface RunRecord {
  id: string;
  projectId: string;
  kind: 'blueprint' | 'revision';
  createdAt: number;
  payload: unknown;
  usage?: unknown;
}

export const emptyVision = (): Vision => ({ narrativeArc: '', visualTone: '', mood: '', palette: '', aesthetic: '' });

export const newProject = (name = 'Untitled project'): Project => {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    name,
    createdAt: now,
    updatedAt: now,
    runtimeSec: null,
    lrcRaw: '',
    lrcLines: [],
    vision: emptyVision(),
    audioBrief: '',
    treatment: null,
  };
};
