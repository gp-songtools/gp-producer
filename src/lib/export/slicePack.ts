import JSZip from 'jszip';
import type { Scene } from '../../types/blueprint';
import type { BackingMode, Project, TagSpelling } from '../../types/project';
import { sceneWav, sliceFileName, vocalWindowsForScene, type MonoAudio } from '../audioSlice';
import type { StopTag } from '../brief';
import { slugName } from '../download';
import { buildFileTag } from '../ledger/fileTag';
import { HANDOFF_FILENAME, LYRICS_FILENAME } from './bundle';
import { buildHandoff } from './handoff';
import { buildLyricsFile } from './lyricsFile';

export const SLICES_MANIFEST = 'slices.json';
export const LIPSYNC_NOTEBOOK = 'lipsync-shots.ipynb';

export interface SlicePackInput {
  project: Pick<Project, 'name' | 'lrcLines'>;
  scenes: Scene[];
  /** The decoded song or vocal stem. */
  audio: MonoAudio;
  /** Which file the slices were cut from, for the manifest. */
  source: 'song' | 'stem';
  tags: StopTag[];
  withheld: number;
  backing: BackingMode;
  spelling?: TagSpelling;
  /** The scenes' clips in this tab, by scene number: put in the pack next to their slices so the notebook can pair them. */
  clips?: Map<number, Blob>;
  /** The Colab lip-sync notebook, when there is one to include. */
  notebook?: string;
}

/** One line of `slices.json`: what the notebook needs to pair a clip with its audio. */
export interface SliceEntry {
  scene: number;
  clip: string;
  audio: string;
  start_sec: number;
  end_sec: number;
  /** Where the singer on screen sings, in seconds from the start of the clip. Silent everywhere else in the audio. */
  singing: { start: number; end: number }[];
  has_clip: boolean;
}

/**
 * The lip-sync pack: for every LIP-SYNC scene, its masked audio slice (`<file tag>_audio.wav`) and, when it is in this tab, its clip
 * (`<file tag>.mp4`), plus `slices.json` pairing them, the handoff sheet, the lyrics file and the Colab notebook.
 */
export async function buildSlicePack(i: SlicePackInput): Promise<{ blob: Blob; filename: string; files: string[]; entries: SliceEntry[] }> {
  const root = `${slugName(i.project.name)}-lipsync`;
  const zip = new JSZip();
  const folder = zip.folder(root)!;
  const files: string[] = [];
  const add = (path: string, data: string | Uint8Array) => {
    folder.file(path, data);
    files.push(`${root}/${path}`);
  };
  const lip = [...i.scenes].filter((s) => s.lip_sync).sort((a, b) => a.scene - b.scene);
  const entries: SliceEntry[] = [];
  for (const s of lip) {
    const tag = buildFileTag(s);
    const singing = vocalWindowsForScene(s, i.project.lrcLines, i.tags, i.backing);
    add(`scenes/${sliceFileName(tag)}`, new Uint8Array(await sceneWav(i.audio, s, singing, 'masked').arrayBuffer()));
    const clip = i.clips?.get(s.scene);
    if (clip) add(`scenes/${tag}`, new Uint8Array(await clip.arrayBuffer()));
    entries.push({ scene: s.scene, clip: tag, audio: sliceFileName(tag), start_sec: s.start_sec, end_sec: s.end_sec, singing, has_clip: !!clip });
  }
  add(SLICES_MANIFEST, `${JSON.stringify({ schema_version: 1, cut_from: i.source, sample_rate: i.audio.sampleRate, scenes: entries }, null, 2)}\n`);
  add(HANDOFF_FILENAME, buildHandoff({ projectName: i.project.name, scenes: i.scenes, lrc: i.project.lrcLines, tags: i.tags, withheld: i.withheld }));
  const lyrics = buildLyricsFile(i.project.lrcLines, i.tags, i.backing, i.spelling);
  if (lyrics) add(LYRICS_FILENAME, lyrics);
  if (i.notebook) add(LIPSYNC_NOTEBOOK, i.notebook);
  // Clips are already compressed: storing them is as small and much faster.
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  return { blob, filename: `${root}.zip`, files, entries };
}
