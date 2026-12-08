import { base64ToBlob, blobToBase64 } from '../image';
import { ApiError, isAbort } from './errors';
import { errorFromResponse, GEMINI_BASE, GEMINI_NETWORK_MESSAGE, MAX_REQUEST_BYTES } from './gemini';
import { sleep as realSleep, type Sleep } from './retry';

/**
 * Gemini Omni video editing from the browser (tests 24: inline upload, result inline or by address, all with no CORS block).
 * The grey video goes in as the video to edit, the named images as reference images, in the order the prompt names them.
 * A generation is never retried: every call is paid for, so a failure is reported and the person decides.
 */
export const OMNI_MODEL = 'gemini-omni-1.2-flash';
export type OmniResolution = '360p' | '720p' | '1080p' | '4k';
export const OMNI_RESOLUTIONS: OmniResolution[] = ['360p', '720p', '1080p', '4k'];
/** Dollars per second of output, from Google's pricing page (about $0.07 a second at 720p). */
export const OMNI_PRICE_PER_SEC: Record<OmniResolution, number> = { '360p': 0.023, '720p': 0.07, '1080p': 0.104, '4k': 0.209 };
/** Output length Omni accepts, in whole seconds. */
export const OMNI_MIN_SEC = 3;
export const OMNI_MAX_SEC = 15;
const GENERATE_TIMEOUT_MS = 12 * 60_000;
const POLL_MS = 4000;
const POLL_TRIES = 150;

/** What a clip costs to generate, in dollars, to the cent. Input tokens add a little on top. */
export const omniCost = (resolution: OmniResolution, seconds: number): number => Math.round(OMNI_PRICE_PER_SEC[resolution] * seconds * 100) / 100;

export interface OmniRequest {
  apiKey: string;
  resolution: OmniResolution;
  /** Length of the clip in whole seconds, 3 to 15. */
  seconds: number;
  prompt: string;
  /** The grey video to edit. Left out for a follow-up edit of an earlier result. */
  video?: Blob;
  /** Reference images, in the order the prompt names them. */
  images?: Blob[];
  /**
   * An audio file sent as its own part (the lip-sync test, Spike 0). Google's docs say audio input is not supported for video generation
   * yet, so expect a refusal; it is here to find out, one cheap call at a time.
   */
  audio?: Blob;
  /**
   * What the model is asked to do with the uploaded video. Google's docs say to try plain prompting first and list `edit` and `extend` as values.
   * We name `edit` so it cannot decide to continue the clip after its end (the grey clip then came back followed by the new one). Not used on a follow-up.
   */
  task?: 'edit' | 'extend';
  /** Edit the result of an earlier generation instead of uploading again. */
  previousInteractionId?: string;
  /** Also tell the model how long the clip should be. Off by default: in edit mode that made it add the new clip after the grey one. */
  sendDuration?: boolean;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  sleep?: Sleep;
  timeoutMs?: number;
}

export interface OmniResult {
  interactionId: string;
  video: Blob;
}

interface VideoPart {
  type: 'video';
  mime_type?: string;
  data?: string;
  uri?: string;
}

const findVideo = (node: unknown): VideoPart | null => {
  if (!node || typeof node !== 'object') return null;
  const o = node as Record<string, unknown>;
  if (o.type === 'video' && (typeof o.data === 'string' || typeof o.uri === 'string')) return o as unknown as VideoPart;
  for (const v of Object.values(o)) {
    const f = findVideo(v);
    if (f) return f;
  }
  return null;
};

async function filePart(kind: 'video' | 'image' | 'audio', blob: Blob, fallbackMime: string) {
  return { type: kind, mime_type: blob.type || fallbackMime, data: await blobToBase64(blob) };
}

/** Submits one generation and waits for the video. Throws ApiError with a message a person can act on. */
export async function generateOmni(o: OmniRequest): Promise<OmniResult> {
  if (!Number.isInteger(o.seconds) || o.seconds < OMNI_MIN_SEC || o.seconds > OMNI_MAX_SEC) {
    throw new ApiError(`Omni makes clips of ${OMNI_MIN_SEC} to ${OMNI_MAX_SEC} whole seconds; this one is ${o.seconds}.`, null, 'bad_length');
  }
  const followUp = !!o.previousInteractionId;
  // Without a video the model makes a new clip from the images and the prompt (a scene with no Blender reference).
  const fromImages = !followUp && !o.video;
  if (fromImages && !o.images?.length) throw new ApiError('Choose the grey video or a start image first.', null, 'no_video');
  const bytes = (o.video?.size ?? 0) + (o.audio?.size ?? 0) + (o.images ?? []).reduce((n, b) => n + b.size, 0);
  // base64 grows the data by a third; the whole request has to fit one call (the Files API route works too but is not wired in yet).
  if (bytes * 1.37 > MAX_REQUEST_BYTES) {
    throw new ApiError(`The video and images are ${(bytes / 1_048_576).toFixed(1)} MB together, more than a single request can carry. Render the grey video at the smaller size (FAST = True) or use fewer or smaller images.`, null, 'too_large');
  }

  const delivery = o.resolution === '360p' ? {} : { delivery: 'uri' };
  const body: Record<string, unknown> = { model: OMNI_MODEL, response_format: { type: 'video', resolution: o.resolution, ...(o.sendDuration || fromImages ? { duration: `${o.seconds}s` } : {}), ...delivery } };
  if (followUp) {
    body.previous_interaction_id = o.previousInteractionId;
    body.input = o.prompt;
  } else {
    const content: unknown[] = [];
    if (o.video) {
      body.generation_config = { video_config: { task: o.task ?? 'edit' } };
      content.push(await filePart('video', o.video, 'video/mp4'));
    }
    for (const img of o.images ?? []) content.push(await filePart('image', img, 'image/png'));
    if (o.audio) content.push(await filePart('audio', o.audio, 'audio/wav'));
    content.push({ type: 'text', text: o.prompt });
    body.input = [{ type: 'user_input', content }];
  }

  const doFetch = o.fetchImpl ?? fetch;
  const wait = o.sleep ?? realSleep;
  const ctrl = new AbortController();
  let timedOut = false;
  const onAbort = () => ctrl.abort();
  o.signal?.addEventListener('abort', onAbort, { once: true });
  if (o.signal?.aborted) ctrl.abort();
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, o.timeoutMs ?? GENERATE_TIMEOUT_MS);
  const headers = { 'x-goog-api-key': o.apiKey };

  try {
    let res: Response;
    try {
      res = await doFetch(`${GEMINI_BASE}/interactions`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal });
    } catch (e) {
      if (timedOut) throw new ApiError('Omni took too long to answer. The generation may still have been charged: check your Google AI usage before trying again.', null, 'timeout');
      if (isAbort(e)) throw e;
      throw new ApiError(GEMINI_NETWORK_MESSAGE, null, 'network');
    }
    if (!res.ok) throw await errorFromResponse(res, OMNI_MODEL);
    let j: { id?: string; steps?: unknown };
    try {
      j = (await res.json()) as typeof j;
    } catch {
      if (o.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      throw new ApiError('Omni returned an unreadable answer. It may still have been charged: check your Google AI usage before trying again.', res.status, 'bad_response');
    }
    const video = findVideo(j);
    if (!j.id || !video) throw new ApiError('Omni answered without a video. Its safety check may have blocked the prompt or an image; reword it and try again.', res.status, 'no_video');
    if (video.data) return { interactionId: j.id, video: base64ToBlob(video.data, video.mime_type || 'video/mp4') };

    // A result by address: wait until the file is ready, then fetch it.
    const uri = video.uri!;
    const name = uri.split('/files/').pop()!.split(':')[0];
    for (let i = 0; ; i++) {
      if (i >= POLL_TRIES) throw new ApiError('The video was still not ready after 10 minutes. It may still be charged: check your Google AI usage.', null, 'timeout');
      const st = await doFetch(`${GEMINI_BASE}/files/${name}`, { headers, signal: ctrl.signal }).catch((e) => {
        if (isAbort(e)) throw e;
        throw new ApiError(GEMINI_NETWORK_MESSAGE, null, 'network');
      });
      if (!st.ok) throw await errorFromResponse(st);
      const state = ((await st.json()) as { state?: string }).state;
      if (state === 'ACTIVE') break;
      if (state === 'FAILED') throw new ApiError('Omni could not finish the video. Try again.', null, 'failed');
      await wait(POLL_MS, ctrl.signal);
    }
    const dl = await doFetch(uri, { headers, signal: ctrl.signal }).catch((e) => {
      if (isAbort(e)) throw e;
      throw new ApiError(GEMINI_NETWORK_MESSAGE, null, 'network');
    });
    if (!dl.ok) throw await errorFromResponse(dl);
    return { interactionId: j.id, video: await dl.blob() };
  } finally {
    clearTimeout(timer);
    o.signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * The generated video in a stored interaction. Reading an interaction back returns what was sent as well (the grey clip is a video too, under
 * the user's input), so anything under an input is skipped and the last video of the model's output is taken.
 */
export function outputVideo(node: unknown): VideoPart | null {
  const found: VideoPart[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    const o = n as Record<string, unknown>;
    if (o.type === 'user_input') return;
    if (o.type === 'video' && (typeof o.data === 'string' || typeof o.uri === 'string')) {
      found.push(o as unknown as VideoPart);
      return;
    }
    for (const [k, v] of Object.entries(o)) if (k !== 'input') walk(v);
  };
  walk(node);
  return found.length ? found[found.length - 1] : null;
}

/**
 * Fetches a result Google still keeps, by the interaction id the app saved on the scene. A read, so it costs nothing. Throws ApiError when
 * Google no longer has it (it keeps interactions for a limited time) or the answer has no video.
 */
export async function fetchOmniResult(apiKey: string, interactionId: string, fetchImpl: typeof fetch = fetch): Promise<Blob> {
  const headers = { 'x-goog-api-key': apiKey };
  let res: Response;
  try {
    res = await fetchImpl(`${GEMINI_BASE}/interactions/${encodeURIComponent(interactionId)}`, { headers });
  } catch {
    throw new ApiError(GEMINI_NETWORK_MESSAGE, null, 'network');
  }
  if (!res.ok) throw await errorFromResponse(res, OMNI_MODEL);
  const video = outputVideo(await res.json());
  if (!video) throw new ApiError('Google still has this generation but no video in it.', res.status, 'no_video');
  if (video.data) return base64ToBlob(video.data, video.mime_type || 'video/mp4');
  let dl: Response;
  try {
    dl = await fetchImpl(video.uri!, { headers });
  } catch {
    throw new ApiError(GEMINI_NETWORK_MESSAGE, null, 'network');
  }
  if (!dl.ok) throw await errorFromResponse(dl);
  return dl.blob();
}
