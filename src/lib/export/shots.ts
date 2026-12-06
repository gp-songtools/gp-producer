import JSZip from 'jszip';
import type { Scene } from '../../types/blueprint';
import { slugName } from '../download';
import { buildFileTag } from '../ledger/fileTag';
import { DEFAULT_NAMING, referencePromptFor, stagingMissing, type ImageNaming } from '../referencePrompt';

export interface Shot {
  /** The shot number is the scene number, so `shot3` is always scene 3 and renumbering never happens. */
  n: number;
  scene: number;
  /** The scene's file tag without its extension. */
  tag: string;
  seconds: number;
  prompt: string;
  /** What the shot still needs before its prompt is exported (empty when it is ready). */
  missing: string[];
  /** The scene also has a sung line: the clay stand-in has no face, so Flow invents one. */
  lipSync: boolean;
}

/** Every scene that uses a Blender reference video, in scene order. */
export function shotsFor(scenes: Scene[], footer = '', targetStyle = '', naming: ImageNaming = DEFAULT_NAMING): Shot[] {
  return scenes
    .filter((s) => s.staging?.enabled)
    .sort((a, b) => a.scene - b.scene)
    .map((s) => ({
      n: s.scene,
      scene: s.scene,
      tag: buildFileTag(s).replace(/\.mp4$/, ''),
      seconds: s.base_sec,
      prompt: referencePromptFor(s, s.staging!, footer, targetStyle, naming),
      missing: stagingMissing(s.staging!),
      lipSync: !!s.lip_sync,
    }));
}

export const shotFile = (n: number, ext: 'txt' | 'mp4') => `shot${n}.${ext}`;

export interface ShotsZip {
  blob: Blob;
  filename: string;
  /** Prompts written. */
  count: number;
  /** Shots left out because they are not ready. */
  skipped: number[];
}

/**
 * A folder of `shotN.txt` files, one plain prompt each, for a tool that pairs them with `shotN.mp4` renders.
 * Only the prompt files go in, with nothing else beside them, so the whole folder can be handed to that tool as is.
 * Files hold just the prompt: no title, notes or trailing line break.
 */
export async function buildShotsZip(shots: Shot[], projectName: string): Promise<ShotsZip> {
  const ready = shots.filter((s) => !s.missing.length && s.prompt.trim());
  const root = `${slugName(projectName)}-shots`;
  const zip = new JSZip();
  const folder = zip.folder(root)!;
  for (const s of ready) folder.file(shotFile(s.n, 'txt'), s.prompt);
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  return { blob, filename: `${root}.zip`, count: ready.length, skipped: shots.filter((s) => !ready.includes(s)).map((s) => s.n) };
}
