// One scene lip-synced on RunPod: its picture and masked slice shared by temporary Drive links, RunPod's InfiniteTalk run on them,
// the links deleted, the video downloaded and made the scene's clip (kept with the scene's videos, marked lip-synced).
import type { Generation, Scene } from '../types/blueprint';
import type { SongDriveApi } from '../vendor/songdrive';
import { fetchRunpodVideo, RUNPOD_COST, runpodLipSync, RunpodBlockedError } from './api/runpod';
import { putResult } from './db';
import { deleteTemp, shareTemp } from './driveTemp';
import { takeAsClip } from './keptClips';
import { buildFileTag } from './ledger/fileTag';

export type SceneForRunpod = Pick<Scene, 'scene' | 'section' | 'start_sec' | 'end_sec' | 'clip'>;

export interface RunpodSceneDone {
  blob: Blob;
  cost: number;
  seconds: number;
  /** Temporary Drive files that could not be deleted (the user deletes them by hand). */
  leftOnDrive: string[];
}

/** Sends the scene to RunPod and makes the result its clip. A refused download throws RunpodBlockedError with the video's link. */
export async function lipSyncSceneOnRunpod(opts: {
  key: string;
  /** The user's own Hub endpoint ID, used for a video (its V2V workflow). */
  endpoint?: string;
  /** The words sent with a video to the user's own endpoint; blank keeps the default. */
  prompt?: string;
  /** The user's Cloudflare Worker that downloads the video (RunPod's server refuses web pages). */
  relay?: string;
  projectId: string;
  scene: SceneForRunpod;
  /** The picture to animate, or… */
  picture?: Blob;
  /** …the scene's video, sent instead (a test: whether RunPod re-times the mouth of a moving clip). */
  video?: Blob;
  wav: Blob;
  drive: Pick<SongDriveApi, 'TOKEN_KEY' | 'rootFolder' | 'upload'>;
  onStatus?: (text: string) => void;
  signal?: AbortSignal;
}): Promise<RunpodSceneDone> {
  const tag = buildFileTag(opts.scene).replace(/\.mp4$/i, '');
  const say = opts.onStatus ?? (() => undefined);
  const temp: string[] = [];
  let result;
  let leftOnDrive: string[] = [];
  try {
    say(`Putting the ${opts.video ? 'video' : 'picture'} and the audio on Drive for RunPod…`);
    const source = opts.video ?? opts.picture;
    if (!source) throw new Error('Nothing to lip-sync: no frame and no video.');
    const pic = await shareTemp(opts.drive, source, opts.video ? `${tag}_source.mp4` : `${tag}.${source.type === 'image/jpeg' ? 'jpg' : 'png'}`);
    temp.push(pic.id);
    const aud = await shareTemp(opts.drive, opts.wav, `${tag}_audio.wav`);
    temp.push(aud.id);
    say('Sent to RunPod…');
    result = await runpodLipSync({
      key: opts.key,
      ...(opts.video ? { videoUrl: pic.url, endpoint: opts.endpoint || undefined } : { imageUrl: pic.url }),
      audioUrl: aud.url,
      ...(opts.video && opts.prompt?.trim() ? { prompt: opts.prompt.trim() } : {}),
      signal: opts.signal,
      onStatus: (s, sec) => say(`RunPod: ${s === 'IN_QUEUE' ? 'waiting for a GPU' : s === 'IN_PROGRESS' ? 'making the video' : s.toLowerCase()} (${sec} s)`),
    });
  } finally {
    leftOnDrive = await deleteTemp(opts.drive, temp).catch(() => temp);
  }
  const cost = result.cost ?? RUNPOD_COST;
  say('Downloading the video…');
  let blob: Blob;
  try {
    blob = result.video ?? (await fetchRunpodVideo(result.videoUrl, fetch, opts.relay));
  } catch (e) {
    if (e instanceof RunpodBlockedError) throw e;
    throw new RunpodBlockedError(`${e instanceof Error ? e.message : String(e)}`, result.videoUrl);
  }
  await keepRunpodVideo(opts.projectId, opts.scene, blob, cost, !!opts.video);
  return { blob, cost, seconds: result.seconds, leftOnDrive };
}

/** Keeps a RunPod result with the scene's videos, marked lip-synced, and makes it the scene's clip. */
export async function keepRunpodVideo(projectId: string, scene: SceneForRunpod, blob: Blob, cost = RUNPOD_COST, fromVideo = false): Promise<void> {
  const id = `runpod-${Date.now()}-${scene.scene}`;
  const g: Generation = { interaction: id, at: new Date().toISOString(), resolution: '720p', seconds: Math.round((scene.end_sec - scene.start_sec) * 10) / 10, cost, fromFrame: !fromVideo, lipSynced: 'runpod' };
  await putResult({ id, projectId, scene: scene.scene, blob, generation: g, createdAt: Date.now() }).catch(() => undefined);
  await takeAsClip(projectId, scene, blob);
}

/**
 * The picture RunPod animates: the scene's frame image (the newest), or else the first frame of its clip in this tab. Null when the
 * scene has neither.
 */
export async function scenePicture(frame: Blob | undefined, clip: Blob | undefined, grab: (video: Blob) => Promise<Blob>): Promise<Blob | null> {
  if (frame) return frame;
  if (clip) return grab(clip);
  return null;
}
