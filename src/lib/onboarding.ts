import { setupReadiness } from './setup';
import type { LrcLine, Scene } from '../types/blueprint';
import type { ImageRecord, Project } from '../types/project';

export type StepId = 'key' | 'project' | 'setup' | 'blueprint' | 'images' | 'produce' | 'export';

export interface Step {
  id: StepId;
  title: string;
  /** One line on what to do and why. */
  detail: string;
  optional?: boolean;
  /** The guide section that explains this step. */
  help: string;
}

/** In the order a first-time user does them. */
export const STEPS: Step[] = [
  { id: 'key', title: 'Add your Anthropic API key', detail: 'Claude writes the plan, so this is required. Keys stay in your browser.', help: 'keys-privacy-and-safety' },
  { id: 'project', title: 'Create a project', detail: 'One project per song.', help: 'your-projects' },
  { id: 'setup', title: 'Set up the song', detail: 'Paste your timed .lrc lyrics, enter the song length, and describe the look you want.', help: 'setup-tab' },
  { id: 'blueprint', title: 'Generate the blueprint', detail: 'Claude cuts the song into scenes with prompts. Check the red and amber messages.', help: 'blueprint-tab' },
  { id: 'images', title: 'Draw the reference images', detail: 'Optional: needs a Gemini key. Anchors first, then storyboard frames.', optional: true, help: 'anchor-images' },
  { id: 'produce', title: 'Make your first clip', detail: 'In the Production tab, copy a scene\'s prompt into Google Flow, then tick the checklist.', help: 'producing-a-scene-in-google-flow' },
  { id: 'export', title: 'Export or back up', detail: 'Your projects live only in this browser. Export a backup, or the files for lip-sync.', help: 'exports-and-backups' },
];

/** What the checklist looks at. Gathered from the stored projects and the keys; no project data leaves this module. */
export interface ProjectFacts {
  id: string;
  updatedAt: number;
  lrcLines: LrcLine[];
  runtimeSec: number | null;
  vision: Project['vision'];
  audioBrief: string;
  sceneCount: number;
  /** Any anchor image, character sheet or storyboard frame. */
  hasImages: boolean;
  /** Any checklist tick on any scene. */
  anyTick: boolean;
}

export interface Snapshot {
  hasAnthropicKey: boolean;
  projects: ProjectFacts[];
}

export type Done = Partial<Record<StepId, boolean>>;

/** Which steps are done right now, from the stored data. */
export function evaluate(s: Snapshot): Done {
  const ready = (p: ProjectFacts) => {
    const items = setupReadiness({ lrcLines: p.lrcLines, runtimeSec: p.runtimeSec, vision: p.vision, audioBrief: p.audioBrief, hasAnthropicKey: true, audioLoaded: false }).items;
    return ['lyrics', 'runtime', 'vision'].every((id) => items.find((i) => i.id === id)?.done);
  };
  return {
    key: s.hasAnthropicKey,
    project: s.projects.length > 0,
    setup: s.projects.some(ready),
    blueprint: s.projects.some((p) => p.sceneCount > 0),
    images: s.projects.some((p) => p.hasImages),
    produce: s.projects.some((p) => p.anyTick),
  };
}

/**
 * Steps only ever get ticked, never unticked: deleting a project or removing a key doesn't send an experienced user back
 * to the start. `flags` holds the steps that can't be read from data (exporting).
 */
export const mergeDone = (stored: Done, now: Done): Done => {
  const out: Done = {};
  for (const step of STEPS) if (stored[step.id] || now[step.id]) out[step.id] = true;
  return out;
};

export interface Progress {
  done: number;
  total: number;
  /** The first required step not done yet, or the first optional one if only those remain; null when everything is done. */
  next: Step | null;
  /** Every required step is done (optional ones may remain). */
  requiredDone: boolean;
}

export function progress(done: Done): Progress {
  const total = STEPS.length;
  const count = STEPS.filter((s) => done[s.id]).length;
  const next = STEPS.find((s) => !done[s.id] && !s.optional) ?? STEPS.find((s) => !done[s.id]) ?? null;
  return { done: count, total, next, requiredDone: STEPS.filter((s) => !s.optional).every((s) => done[s.id]) };
}

/** The project the steps should point at: the open one, else the one edited most recently. */
export const targetProject = (s: Snapshot, openId?: string): string | null =>
  (openId && s.projects.find((p) => p.id === openId)?.id) || [...s.projects].sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id || null;

export interface Saved {
  done: Done;
  dismissed: boolean;
}

export function parseSaved(raw: string | null): Saved {
  try {
    const o = JSON.parse(raw ?? '') as { done?: Record<string, unknown>; dismissed?: unknown };
    const done: Done = {};
    for (const step of STEPS) if (o.done?.[step.id] === true) done[step.id] = true;
    return { done, dismissed: o.dismissed === true };
  } catch {
    return { done: {}, dismissed: false };
  }
}

export const serializeSaved = (s: Saved): string => JSON.stringify({ done: s.done, dismissed: s.dismissed });

/** Reduces a stored project and its data to the few facts the checklist needs. */
export function factsOf(p: Project, scenes: Pick<Scene, 'checklist'>[], images: Pick<ImageRecord, 'id'>[]): ProjectFacts {
  return {
    id: p.id,
    updatedAt: p.updatedAt,
    lrcLines: p.lrcLines,
    runtimeSec: p.runtimeSec,
    vision: p.vision,
    audioBrief: p.audioBrief,
    sceneCount: scenes.length,
    hasImages: images.length > 0,
    anyTick: scenes.some((s) => Object.values(s.checklist ?? {}).some(Boolean)),
  };
}
