import { blobToBase64 } from '../image';
import { ApiError, isAbort } from './errors';
import { sleep as realSleep, type Sleep } from './retry';

/**
 * Video models on fal (fal.ai), called from the browser with the user's own fal key. Checked 2026-12-22: queue.fal.run answers the
 * GP Producer site's CORS requests (submit, status, result), images and audio can go in as data URIs (no upload step), and the finished
 * video on fal's file host downloads with no CORS block. A generation is never retried: every call is paid for.
 */
export type FalModel = 'muse' | 'happywan' | 'h3';
export type FalResolution = '480p' | '720p' | '768p' | '1080p' | '2k';

export interface FalModelInfo {
  label: string;
  /** Which job it does best in GP Producer. */
  role: string;
  endpoint: string;
  resolutions: FalResolution[];
  minSec: number;
  maxSec: number;
  maxImages: number;
  maxAudios: number;
  /** Reference videos it takes (0: none). */
  maxVideos: number;
  /** How the prompt names the nth input of a kind. */
  ref: (kind: 'Image' | 'Audio' | 'Video', n: number) => string;
  /** A lip-sync model: one picture and the audio, no prompt; the video is as long as the audio. */
  lipSyncOnly?: boolean;
  /** The resolution it starts on. */
  defaultResolution: FalResolution;
}

export const FAL_MODELS: Record<FalModel, FalModelInfo> = {
  muse: {
    label: 'Muse Video 2 (Meta)',
    role: 'Draft: the fastest (about 30 seconds) and the cheapest at 720p',
    endpoint: 'meta/muse-video-2/reference-to-video',
    resolutions: ['720p'],
    minSec: 4,
    maxSec: 30,
    maxImages: 20,
    maxAudios: 5,
    maxVideos: 0,
    ref: (kind, n) => `@${kind}${n}`,
    defaultResolution: '720p',
  },
  happywan: {
    label: 'HappyWan (Alibaba)',
    role: 'Hero: 1080p, and it can follow a reference video (the grey video)',
    endpoint: 'alibaba/happy-wan/reference-to-video',
    resolutions: ['480p', '720p', '1080p'],
    minSec: 2,
    maxSec: 45,
    maxImages: 50,
    maxAudios: 10,
    maxVideos: 10,
    ref: (kind, n) => `${kind} ${n}`,
    defaultResolution: '720p',
  },
  h3: {
    label: 'H3 Max Lip Sync (MiniMax)',
    role: 'Lip sync: makes the scene frame sing this scene\'s stretch of the song (no prompt, no camera move; at least 5 seconds)',
    endpoint: 'minimax/h3-max/lip-sync/image-to-video',
    resolutions: ['480p', '768p', '1080p', '2k'],
    minSec: 5,
    maxSec: 900,
    maxImages: 1,
    maxAudios: 1,
    maxVideos: 0,
    ref: (kind, n) => `${kind} ${n}`,
    lipSyncOnly: true,
    defaultResolution: '768p',
  },
};

export const FAL_QUEUE = 'https://queue.fal.run';
/** Muse's introductory price ends at midnight Pacific time on January 1, 2027 (08:00 UTC). */
export const MUSE_PROMO_END = Date.UTC(2027, 0, 1, 8);

/**
 * Dollars per second of video. These are what fal actually charged in the 2026-12-22 tests (4 s at 720p: Muse $0.16, HappyWan $0.20),
 * half the list prices on fal's pages. Muse goes to its list price of $0.08 after its offer ends; HappyWan's other resolutions are
 * assumed to be half their list prices too ($0.05 at 480p and $0.20 at 1080p listed).
 */
export function falPricePerSec(model: FalModel, resolution: FalResolution, now = Date.now()): number {
  if (model === 'muse') return now < MUSE_PROMO_END ? 0.04 : 0.08;
  // H3: fal's list price (not yet checked against a bill).
  if (model === 'h3') return ({ '480p': 0.05, '768p': 0.08, '1080p': 0.16, '2k': 0.32 } as Record<string, number>)[resolution] ?? 0.08;
  return ({ '480p': 0.025, '720p': 0.05, '1080p': 0.1 } as Record<string, number>)[resolution] ?? 0.05;
}

export const falCost = (model: FalModel, resolution: FalResolution, seconds: number, now = Date.now()): number =>
  Math.round(falPricePerSec(model, resolution, now) * seconds * 100) / 100;

/** Whole seconds the model can make for a scene this long. */
export const falSeconds = (model: FalModel, sceneSec: number): number => {
  const m = FAL_MODELS[model];
  return Math.min(m.maxSec, Math.max(m.minSec, Math.round(sceneSec)));
};

export interface FalPromptParts {
  /** The scene's own prompt. */
  prompt: string;
  /** True when the first image is the scene frame (the opening picture). */
  frame: boolean;
  /** Names of the people whose images follow the frame, in order. */
  people: string[];
  /** The song's stretch for this clip is attached, for lip sync. */
  audio?: { singer: string; lyrics: { at: number; text: string }[] };
  /** The grey video is attached (HappyWan only), for camera and movement. */
  greyVideo?: boolean;
  lipSync?: boolean;
}

/** The prompt sent to fal: which input is which, in the model's own way of naming them, then the scene's prompt. */
export function falPrompt(model: FalModel, p: FalPromptParts): string {
  const ref = FAL_MODELS[model].ref;
  const lines: string[] = [];
  let img = 0;
  if (p.frame) lines.push(`${ref('Image', ++img)} is the first frame: start exactly on that picture, with the same place, framing, light and people.`);
  for (const name of p.people) lines.push(`${ref('Image', ++img)} is only a reference for ${name}'s face, hair and clothes; ignore its background and never cut to its place.`);
  if (p.greyVideo) lines.push(`${ref('Video', 1)} is a grey 3D layout of this shot: follow its camera move and where the people stand and move, but make everything look real, in the look of the images.`);
  if (p.audio) {
    const words = p.audio.lyrics.map((l) => `${l.at.toFixed(1)} s: "${l.text}"`).join('; ');
    lines.push(
      `Copy the audio from ${ref('Audio', 1)} exactly as it is, as the soundtrack. ${p.audio.singer} sings it: lips and jaw move in time with the sung words, syllable by syllable, and the mouth stays closed wherever the audio is silent.${words ? ` The lyrics, with when each line starts: ${words}.` : ''}`,
    );
  }
  const body = p.prompt.trim();
  const silent = !p.audio && p.lipSync === false && !/no one (?:speaks|sings)|mouths? stays? closed/i.test(body) ? ' No one speaks or sings; mouths stay closed.' : '';
  return `${lines.join(' ')}${lines.length ? '\n\n' : ''}${body}${silent}`;
}

const dataUri = async (b: Blob, fallback: string) => `data:${b.type || fallback};base64,${await blobToBase64(b)}`;

export interface FalRequest {
  apiKey: string;
  model: FalModel;
  resolution: FalResolution;
  seconds: number;
  prompt: string;
  images?: Blob[];
  audios?: Blob[];
  videos?: Blob[];
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  sleep?: Sleep;
  /** Told each time the status changes. */
  onStatus?: (s: string) => void;
}

/** The JSON body for a model. */
export async function falBody(r: Pick<FalRequest, 'model' | 'resolution' | 'seconds' | 'prompt' | 'images' | 'audios' | 'videos'>): Promise<Record<string, unknown>> {
  const m = FAL_MODELS[r.model];
  if (m.lipSyncOnly) {
    const [image] = r.images ?? [];
    const [audio] = r.audios ?? [];
    if (!image || !audio) throw new ApiError(`${m.label} needs the scene frame and the song's stretch for this scene.`, null, 'input');
    // Transcription off: fal's docs say to turn it off for singing and music, which it can mishear as words.
    return { image_url: await dataUri(image, 'image/png'), audio_url: await dataUri(audio, 'audio/wav'), resolution: r.resolution.toUpperCase(), enable_transcription: false };
  }
  const body: Record<string, unknown> = { prompt: r.prompt, duration: falSeconds(r.model, r.seconds), resolution: r.resolution, aspect_ratio: '16:9' };
  const images = await Promise.all((r.images ?? []).slice(0, m.maxImages).map((b) => dataUri(b, 'image/png')));
  const audios = await Promise.all((r.audios ?? []).slice(0, m.maxAudios).map((b) => dataUri(b, 'audio/wav')));
  const videos = m.maxVideos ? await Promise.all((r.videos ?? []).slice(0, m.maxVideos).map((b) => dataUri(b, 'video/mp4'))) : [];
  if (images.length) body.reference_image_urls = images;
  if (audios.length) body.reference_audio_urls = audios;
  if (videos.length) body.reference_video_urls = videos;
  return body;
}

export interface FalResult {
  requestId: string;
  url: string;
  video: Blob;
}

const POLL_MS = 5000;
const POLL_TRIES = 180; // 15 minutes

async function errorText(res: Response): Promise<string> {
  const raw = await res.text().catch(() => '');
  try {
    const j = JSON.parse(raw) as { detail?: unknown };
    if (typeof j.detail === 'string') return j.detail;
    if (Array.isArray(j.detail)) return j.detail.map((d: { msg?: string }) => d?.msg ?? JSON.stringify(d)).join('; ');
  } catch {
    // not JSON
  }
  return raw.slice(0, 300) || res.statusText;
}

/** Sends one generation to fal's queue, waits for it, and downloads the video. Throws ApiError with fal's own words on a failure. */
export async function generateFal(r: FalRequest): Promise<FalResult> {
  const f = r.fetchImpl ?? fetch;
  const wait = r.sleep ?? realSleep;
  const headers = { Authorization: `Key ${r.apiKey}` };
  const call = async (url: string, step: string, init: RequestInit = {}) => {
    try {
      return await f(url, { ...init, headers: { ...headers, ...(init.headers ?? {}) }, signal: r.signal });
    } catch (e) {
      if (isAbort(e)) throw e;
      const why = e instanceof Error ? e.message : String(e);
      throw new ApiError(`Could not reach fal while ${step} (${why}).`, null, 'network');
    }
  };
  const submit = await call(`${FAL_QUEUE}/${FAL_MODELS[r.model].endpoint}`, 'sending the request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(await falBody(r)),
  }).catch((e) => {
    throw e instanceof ApiError && e.kind === 'network'
      ? new ApiError(`${e.message} Nothing was sent, so nothing was charged. Check your connection; if it keeps happening, a browser extension (an ad or privacy blocker) may be blocking fal.run: allow it for this site.`, null, 'network')
      : e;
  });
  if (!submit.ok) {
    const msg = await errorText(submit);
    throw new ApiError(submit.status === 401 || submit.status === 403 ? `fal refused the key: ${msg} Check the fal key in Settings.` : `fal refused the request: ${msg}`, submit.status, 'fal');
  }
  const job = (await submit.json()) as { request_id: string; status_url: string; response_url: string };
  r.onStatus?.('In fal’s queue…');
  let last = '';
  let misses = 0;
  const sent = `fal has the request (id ${job.request_id}) and keeps making it, so it may still be charged: find the video in fal's dashboard under Requests.`;
  for (let i = 0; ; i++) {
    if (i >= POLL_TRIES) throw new ApiError(`fal has not finished after 15 minutes. ${sent}`, null, 'timeout');
    await wait(POLL_MS, r.signal);
    // A failed check (a network blip, the computer asleep) is not the end: the job keeps running at fal, so keep asking for a while.
    const st = await call(job.status_url, 'checking on the video').catch((e) => {
      if (!(e instanceof ApiError) || e.kind !== 'network') throw e;
      return null;
    });
    if (!st) {
      if (++misses >= 12) throw new ApiError(`Lost touch with fal for a minute while waiting. ${sent}`, null, 'network');
      r.onStatus?.('Lost touch with fal for a moment; still trying…');
      last = '';
      continue;
    }
    misses = 0;
    if (!st.ok) continue; // a hiccup while waiting; the job keeps running
    const s = ((await st.json()) as { status?: string }).status ?? '';
    if (s !== last) r.onStatus?.(s === 'IN_PROGRESS' ? 'fal is making the video…' : s === 'IN_QUEUE' ? 'In fal’s queue…' : s);
    last = s;
    if (s === 'COMPLETED') break;
  }
  const res = await call(job.response_url, 'fetching the finished video').catch((e) => {
    throw e instanceof ApiError && e.kind === 'network' ? new ApiError(`${e.message} ${sent}`, null, 'network') : e;
  });
  if (!res.ok) throw new ApiError(`fal could not make the video: ${await errorText(res)}`, res.status, 'fal');
  const out = (await res.json()) as { video?: { url?: string } };
  const url = out.video?.url;
  if (!url) throw new ApiError('fal finished but sent no video.', null, 'fal');
  let video: Blob;
  try {
    const v = await f(url, { signal: r.signal });
    if (!v.ok) throw new Error(String(v.status));
    video = await v.blob();
  } catch (e) {
    if (isAbort(e)) throw e;
    throw new ApiError(`fal made the video but this browser could not download it. Open it here and save it: ${url}`, null, 'download');
  }
  return { requestId: job.request_id, url, video };
}
