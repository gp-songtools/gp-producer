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
  { id: 'export', title: 'Export or back up', detail: 'Optional, but your projects live only in this browser. Export a backup, or the files for lip-sync.', optional: true, help: 'exports-and-backups' },
];

/** What the checklist looks at. Gathered from the stored projects and the keys; no project data leaves this module. */
export interface ProjectFacts {
  id: string;
  name: string;
  createdAt: number;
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

/**
 * Which steps are done right now. The key and "create a project" are about the app, so they are global. Every later
 * step is about ONE project, the one the steps point at (`projectId`): a new project starts again at "Set up the song"
 * however far earlier projects got. `exported` is the list of projects that have had something exported.
 */
export function evaluate(s: Snapshot, projectId: string | null, exported: string[], startedAt: number | null = null): Done {
  const p = s.projects.find((x) => x.id === projectId);
  const ready = (f: ProjectFacts) => {
    const items = setupReadiness({ lrcLines: f.lrcLines, runtimeSec: f.runtimeSec, vision: f.vision, audioBrief: f.audioBrief, hasAnthropicKey: true, audioLoaded: false }).items;
    return ['lyrics', 'runtime', 'vision'].every((id) => items.find((i) => i.id === id)?.done);
  };
  return {
    key: s.hasAnthropicKey,
    // After a restart, only a project made since then counts: the walkthrough begins again with a new one.
    project: startedAt === null ? s.projects.length > 0 : s.projects.some((x) => x.createdAt >= startedAt),
    setup: !!p && ready(p),
    blueprint: !!p && p.sceneCount > 0,
    images: !!p && p.hasImages,
    produce: !!p && p.anyTick,
    export: !!p && exported.includes(p.id),
  };
}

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

/**
 * The project the steps follow. On the first run it is the open project, else the most recently edited. After a restart
 * it is the first project created since then (so the walkthrough starts from a new one), or none until there is one.
 */
export function runTarget(s: Snapshot, startedAt: number | null, openId?: string): string | null {
  if (startedAt === null) return targetProject(s, openId);
  return [...s.projects].filter((p) => p.createdAt >= startedAt).sort((a, b) => a.createdAt - b.createdAt)[0]?.id ?? null;
}

export interface Saved {
  /** Projects that have had something exported or backed up. */
  exported: string[];
  /** The user hid it. */
  dismissed: boolean;
  /** The main steps were done, so it retired itself for good. */
  completed: boolean;
  /** When the user last asked to start again; null for the first run. */
  startedAt: number | null;
}

/** Reads the saved state. An older format (which also stored ticked steps) is accepted and the ticks ignored. */
export function parseSaved(raw: string | null): Saved {
  try {
    const o = JSON.parse(raw ?? '') as { exported?: unknown; dismissed?: unknown; completed?: unknown; startedAt?: unknown };
    const exported = Array.isArray(o.exported) ? o.exported.filter((x): x is string => typeof x === 'string') : [];
    return { exported, dismissed: o.dismissed === true, completed: o.completed === true, startedAt: typeof o.startedAt === 'number' && Number.isFinite(o.startedAt) ? o.startedAt : null };
  } catch {
    return { exported: [], dismissed: false, completed: false, startedAt: null };
  }
}

export const serializeSaved = (s: Saved): string => JSON.stringify(s);

/** Reduces a stored project and its data to the few facts the checklist needs. */
export function factsOf(p: Project, scenes: Pick<Scene, 'checklist'>[], images: Pick<ImageRecord, 'id'>[]): ProjectFacts {
  return {
    id: p.id,
    name: p.name,
    createdAt: p.createdAt,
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
