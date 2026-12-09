/**
 * RunPod's ready-made InfiniteTalk service: one picture plus one audio file in, a video of the person singing it out. Billed by RunPod
 * per video (measured 2026-12-08: $0.25 for a 10-second scene at 720p, about 2 minutes). The key is the user's own, kept in this
 * browser. RunPod fetches the picture and the audio from links (see driveTemp.ts).
 */

export const RUNPOD_LIPSYNC = 'https://api.runpod.ai/v2/infinitetalk';
/** What RunPod charged per video in the user's test (720p). */
export const RUNPOD_COST = 0.25;
/** 720p moved the mouth far better than 480p in the user's test, for the same price. */
export const RUNPOD_SIZE = '720p';
export const RUNPOD_PROMPT =
  'The person sings passionately into a microphone, close-up. Their mouth opens wide and shapes every sung word, and their head and face move with the music.';

/** For a video sent instead of a picture (a test, 2026-12-09): keep the clip, change only the mouth. */
export const RUNPOD_VIDEO_PROMPT = 'The person in the video sings these words. Keep everything else in the video as it is: the camera move, the place, the light and the body movement.';

/**
 * The user's own endpoint from the RunPod Hub (wlsdml1114/Infinitetalk_Runpod_hub), which can re-time the mouth of an existing video
 * (its V2V workflow); RunPod's ready-made service only animates a still. Billed per GPU second on the user's account.
 */
export const runpodEndpointUrl = (id: string) => `https://api.runpod.ai/v2/${id}`;
/** The endpoint ID from what was pasted: the bare ID, or any RunPod address that contains it. */
export function endpointId(text: string): string {
  const t = text.trim();
  const m = t.match(/\/v2\/([a-z0-9]+)/i) ?? t.match(/endpoint\/([a-z0-9]+)/i);
  const id = m ? m[1] : t;
  return /^[a-z0-9]{6,40}$/i.test(id) ? id.toLowerCase() : '';
}
/** The size the video endpoint renders at: 16:9 like the clips (its default is a square 512). */
export const VIDEO_ENDPOINT_SIZE = { width: 1280, height: 720 };

type Fetch = typeof fetch;

/** The error when the browser stops the request because RunPod does not allow calls from web pages. */
export class RunpodBlockedError extends Error {
  /** The finished video's link, when only the download was refused. */
  url?: string;
  constructor(message: string, url?: string) {
    super(message);
    this.url = url;
    this.name = 'RunpodBlockedError';
  }
}

async function call(f: Fetch, key: string, method: 'GET' | 'POST', url: string, body?: unknown, signal?: AbortSignal): Promise<Record<string, unknown>> {
  let r: Response;
  try {
    r = await f(url, { method, signal, headers: { Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    if (signal?.aborted) throw e;
    // A request the browser refused to send or read (no CORS permission, or offline) fails with a TypeError and no response.
    if (e instanceof TypeError) throw new RunpodBlockedError('This browser was not allowed to talk to RunPod (RunPod does not take calls from web pages, or you are offline). The Colab notebook on the Post tab does the same job.');
    throw e;
  }
  const text = await r.text();
  if (r.status === 401 || r.status === 403) throw new Error('RunPod did not accept the API key. Check it in Settings (an API key, not an S3 key, with access to endpoints).');
  if (!r.ok) throw new Error(`RunPod answered ${r.status}: ${text.slice(0, 300)}`);
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`RunPod's answer was not readable: ${text.slice(0, 200)}`);
  }
}

/**
 * Whether this browser can talk to RunPod with this key, for free: asks the service how it is doing. 'ok' (it answered), 'key' (it
 * refused the key) or 'blocked' (the browser was not allowed to call it).
 */
export async function checkRunpod(key: string, f: Fetch = fetch): Promise<'ok' | 'reached' | 'blocked'> {
  try {
    await call(f, key, 'GET', `${RUNPOD_LIPSYNC}/health`);
    return 'ok';
  } catch (e) {
    if (e instanceof RunpodBlockedError) return 'blocked';
    // RunPod refuses the health check of its shared services even with a good key (seen 2026-12-08 with a key that works
    // from Colab), so a refusal here says only that the browser reached RunPod: the key is tested by the first real run.
    if (e instanceof Error && /API key/.test(e.message)) return 'reached';
    // Any other answer (such as 404 for a health check this service lacks) still means the browser could reach RunPod.
    return 'ok';
  }
}

/** The link to the video in RunPod's output, wherever it is. */
export function findVideoUrl(x: unknown): string | null {
  if (typeof x === 'string') return /^https?:\/\//.test(x) ? x : null;
  const values = Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : [];
  for (const v of values) {
    const u = findVideoUrl(v);
    if (u) return u;
  }
  return null;
}

/** A base64 MP4 (optionally a data: address) as a video file. */
export function base64Video(b64: string): Blob {
  const raw = atob(b64.replace(/^data:[^,]*,/, '').replace(/\s/g, ''));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Blob([bytes], { type: 'video/mp4' });
}

export interface RunpodResult {
  videoUrl: string;
  /** The video itself, when the endpoint sent it in its answer (the Hub endpoint does). */
  video?: Blob;
  /** What RunPod says it charged, when it says. */
  cost?: number;
  seconds: number;
}

const FINISHED = ['COMPLETED', 'FAILED', 'CANCELLED', 'TIMED_OUT'];

/** Sends one job (picture and audio as links) and waits for it, reporting RunPod's status every poll. */
export async function runpodLipSync(opts: {
  key: string;
  /** The picture to animate. */
  imageUrl?: string;
  /** Or a video whose mouth is re-timed to the audio (a test: RunPod's documented input is a picture). */
  videoUrl?: string;
  /** The user's own Hub endpoint ID: then the job goes there, in that endpoint's own field names. */
  endpoint?: string;
  audioUrl: string;
  prompt?: string;
  size?: string;
  onStatus?: (status: string, seconds: number) => void;
  signal?: AbortSignal;
  fetch?: Fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** Give up after this long (default an hour). */
  timeoutMs?: number;
}): Promise<RunpodResult> {
  const f = opts.fetch ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const t0 = now();
  const base = opts.endpoint ? runpodEndpointUrl(opts.endpoint) : RUNPOD_LIPSYNC;
  const own = opts.endpoint
    ? {
        input_type: opts.videoUrl ? 'video' : 'image',
        person_count: 'single',
        prompt: opts.prompt ?? (opts.videoUrl ? RUNPOD_VIDEO_PROMPT : RUNPOD_PROMPT),
        ...(opts.videoUrl ? { video_url: opts.videoUrl } : { image_url: opts.imageUrl }),
        wav_url: opts.audioUrl,
        ...VIDEO_ENDPOINT_SIZE,
      }
    : null;
  const job = await call(f, opts.key, 'POST', `${base}/run`, own ? { input: own } : {
    input: {
      prompt: opts.prompt ?? (opts.videoUrl ? RUNPOD_VIDEO_PROMPT : RUNPOD_PROMPT),
      ...(opts.videoUrl ? { video: opts.videoUrl } : { image: opts.imageUrl }),
      audio: opts.audioUrl,
      size: opts.size ?? RUNPOD_SIZE,
      enable_safety_checker: false,
    },
  }, opts.signal);
  const id = String(job.id ?? '');
  if (!id) throw new Error(`RunPod did not start the job: ${JSON.stringify(job).slice(0, 300)}`);
  opts.onStatus?.(String(job.status ?? 'IN_QUEUE'), 0);
  for (;;) {
    await sleep(5000);
    if (opts.signal?.aborted) throw new Error('Stopped.');
    const st = await call(f, opts.key, 'GET', `${base}/status/${id}`, undefined, opts.signal);
    const status = String(st.status ?? '');
    const seconds = Math.round((now() - t0) / 1000);
    opts.onStatus?.(status, seconds);
    if (FINISHED.includes(status)) {
      if (status !== 'COMPLETED') throw new Error(`RunPod said ${status}: ${JSON.stringify(st.error ?? st.output ?? st).slice(0, 300)}`);
      const out0 = st.output as { video?: unknown; error?: unknown } | undefined;
      if (out0 && typeof out0 === 'object' && typeof out0.error === 'string') throw new Error(`Your endpoint said: ${out0.error.slice(0, 300)}`);
      // The Hub endpoint sends the video itself, as base64 under "video" (with or without a data: prefix).
      if (out0 && typeof out0 === 'object' && typeof out0.video === 'string' && !/^https?:\/\//.test(out0.video)) {
        return { videoUrl: '', video: base64Video(out0.video), seconds };
      }
      const videoUrl = findVideoUrl(st.output);
      if (!videoUrl) throw new Error(`RunPod finished but sent no link to the video: ${JSON.stringify(st.output).slice(0, 300)}`);
      const out = st.output as { cost?: unknown } | undefined;
      const cost = out && typeof out === 'object' && typeof out.cost === 'number' ? out.cost : undefined;
      return { videoUrl, cost, seconds };
    }
    if (now() - t0 > (opts.timeoutMs ?? 3_600_000)) throw new Error('RunPod has not finished after an hour.');
  }
}

/** The relay's address as typed: trimmed, without a trailing slash; empty when it is not a https workers.dev address. */
export function relayBase(relay: string | undefined): string {
  const v = (relay ?? '').trim().replace(/\/+$/, '');
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && u.hostname.endsWith('.workers.dev') ? v : '';
  } catch {
    return '';
  }
}

/** Asks the relay (the user's Cloudflare Worker) whether it is the GP Producer RunPod relay and answers this page. */
export async function checkRelay(relay: string, f: Fetch = fetch): Promise<'ok' | 'address' | 'wrong' | 'blocked'> {
  const base = relayBase(relay);
  if (!base) return 'address';
  try {
    const r = await f(`${base}/?check=1`);
    const body = (await r.json().catch(() => null)) as { relay?: string } | null;
    return r.ok && body?.relay === 'gp-producer-runpod' ? 'ok' : 'wrong';
  } catch {
    return 'blocked';
  }
}

/**
 * Downloads the finished video. RunPod's video server only lets RunPod's own site read its files (seen 2026-12-08), so with a relay
 * (the user's Cloudflare Worker) the video comes through it; without one, or if the relay fails, the page tries RunPod directly, and a
 * refusal throws RunpodBlockedError with the link so the video can be played and saved by hand.
 */
export async function fetchRunpodVideo(url: string, f: Fetch = fetch, relay?: string): Promise<Blob> {
  const base = relayBase(relay);
  let relayProblem = '';
  if (base) {
    try {
      const r = await f(`${base}/?url=${encodeURIComponent(url)}`);
      if (r.ok) {
        const b = await r.blob();
        return b.type.startsWith('video/') ? b : new Blob([b], { type: 'video/mp4' });
      }
      relayProblem = ` Your relay answered ${r.status}.`;
    } catch {
      relayProblem = ' Your relay could not be reached (check its address in Settings).';
    }
  }
  let r: Response;
  try {
    r = await f(url);
  } catch (e) {
    if (e instanceof TypeError) throw new RunpodBlockedError(`This browser was not allowed to download the finished video.${relayProblem} Save it from RunPod's link (RunPod keeps it for 7 days) and add it with Add the lip-synced video.`, url);
    throw e;
  }
  if (!r.ok) throw new Error(`The finished video could not be downloaded (${r.status}).${relayProblem} RunPod keeps it for 7 days at ${url}`);
  const b = await r.blob();
  return b.type.startsWith('video/') ? b : new Blob([b], { type: 'video/mp4' });
}
