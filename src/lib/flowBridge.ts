/**
 * Client for the optional "Flow to Agent — AI Bridge for Google Flow" Chrome extension's local bridge. The bridge runs on the user's own computer
 * and drives their open Google Flow tab. Nothing here is required: without the extension every call fails cleanly and
 * the app works as before (copy a prompt, paste it into Flow).
 *
 * Only the prompt text and a file name are sent, and only to this machine (127.0.0.1). Keys and project data never are.
 */

export const FLOW_BRIDGE_URL = 'http://127.0.0.1:8791';
/** Gap between prompts, to respect Flow's rate limits (the extension's own guidance). */
export const FLOW_GAP_MS = 15_000;
/** A video can take minutes to render; the bridge answers only when Flow is done. */
const GENERATE_TIMEOUT_MS = 10 * 60_000;
const STATUS_TIMEOUT_MS = 4_000;

export type FlowErrorCategory = 'policy_violation' | 'quota_exceeded' | 'generation_failed' | 'ui_error' | 'unreachable' | 'cancelled' | 'unknown';

export class FlowError extends Error {
  constructor(
    message: string,
    readonly category: FlowErrorCategory,
  ) {
    super(message);
    this.name = 'FlowError';
  }
}

export const FLOW_ERROR_TEXT: Record<FlowErrorCategory, string> = {
  policy_violation: "Flow's safety check rejected this prompt. Reword it (or use Revise scene) and try again.",
  quota_exceeded: "Your Google Flow quota has been reached. Wait for it to reset, then try again.",
  generation_failed: 'Flow failed to generate this clip. Try again.',
  ui_error: 'The extension could not drive the Flow page. Keep the Flow project tab open and visible, then try again.',
  unreachable: "Can't reach the Flow to Agent extension. Open Chrome with the extension active and a Google Flow project tab open.",
  cancelled: 'Stopped.',
  unknown: 'Flow returned an unexpected answer.',
};

const CATEGORIES = new Set<string>(['policy_violation', 'quota_exceeded', 'generation_failed', 'ui_error']);

/** The file name sent to Flow: the scene's file tag without its extension (the bridge adds the right one). */
export const flowFilename = (tag: string) => tag.replace(/\.[A-Za-z0-9]+$/, '');

function withTimeout(ms: number, signal?: AbortSignal): { signal: AbortSignal; done: () => void } {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort);
  if (signal?.aborted) ctrl.abort();
  return { signal: ctrl.signal, done: () => (clearTimeout(timer), signal?.removeEventListener('abort', onAbort)) };
}

/** True when the extension is connected to an open Flow tab. Never throws. */
export async function flowConnected(signal?: AbortSignal): Promise<boolean> {
  const t = withTimeout(STATUS_TIMEOUT_MS, signal);
  try {
    const res = await fetch(`${FLOW_BRIDGE_URL}/status`, { signal: t.signal });
    if (!res.ok) return false;
    const data = (await res.json()) as { connected?: unknown };
    return data.connected === true;
  } catch {
    return false;
  } finally {
    t.done();
  }
}

export interface FlowResult {
  message?: string;
  savedTo?: string;
  /** Google's link to the finished clip. */
  mediaUrl?: string;
}

/** Posts to the bridge's /generate endpoint and returns the parsed answer, or throws a `FlowError`. */
async function postGenerate(body: Record<string, unknown>, timeoutMs: number, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const t = withTimeout(timeoutMs, signal);
  let data: Record<string, unknown>;
  try {
    const res = await fetch(`${FLOW_BRIDGE_URL}/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: t.signal });
    data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok && data.status !== 'error') throw new FlowError(`The Flow to Agent extension answered with HTTP ${res.status}.`, 'unknown');
  } catch (e) {
    if (e instanceof FlowError) throw e;
    if (signal?.aborted) throw new FlowError(FLOW_ERROR_TEXT.cancelled, 'cancelled');
    if (e instanceof DOMException && e.name === 'AbortError') throw new FlowError('Flow took too long to answer. Check the Flow tab, then try again.', 'ui_error');
    throw new FlowError(FLOW_ERROR_TEXT.unreachable, 'unreachable');
  } finally {
    t.done();
  }
  if (data.status === 'error') {
    const cat = typeof data.category === 'string' && CATEGORIES.has(data.category) ? (data.category as FlowErrorCategory) : 'generation_failed';
    const details = typeof data.details === 'string' && data.details ? ` (${data.details.slice(0, 200)})` : '';
    throw new FlowError(`${FLOW_ERROR_TEXT[cat]}${details}`, cat);
  }
  return data;
}

/** Asks Flow to generate one clip and waits until it finishes. Throws a `FlowError` on any failure. */
export async function sendToFlow(prompt: string, filename: string, opts: { mode?: 'video' | 'image'; signal?: AbortSignal } = {}): Promise<FlowResult> {
  const data = await postGenerate({ prompt, mode: opts.mode ?? 'video', filename }, GENERATE_TIMEOUT_MS, opts.signal);
  if (data.status === 'completed') return { message: typeof data.message === 'string' ? data.message : undefined, savedTo: typeof data.savedTo === 'string' ? data.savedTo : undefined, mediaUrl: typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined };
  throw new FlowError(FLOW_ERROR_TEXT.unknown, 'unknown');
}

export interface DownloadedFile {
  filename: string;
  savedTo: string;
  resolution?: string;
}

export interface DownloadAllResult {
  total: number;
  files: DownloadedFile[];
}

const DOWNLOAD_TIMEOUT_MS = 30 * 60_000;

/**
 * The extension's "Batch Download & Upscale": it picks the maximum resolution (1080p for video) for every item in the
 * Flow project and downloads them one after another. That is an UPSCALE and may use credits, so this refuses to run
 * unless the caller passes `consentedToUpscale: true`, which the UI sets only from an explicit, default-off checkbox.
 * Files go to the browser's download folder; the app can't see or move them.
 */
export async function downloadAllFromFlow(opts: { consentedToUpscale: boolean; signal?: AbortSignal }): Promise<DownloadAllResult> {
  if (opts.consentedToUpscale !== true) throw new Error('Downloading from Flow upscales the clips and needs the user\'s explicit consent.');
  const data = await postGenerate({ action: 'UPSCALE_ALL', resolution: 'max' }, DOWNLOAD_TIMEOUT_MS, opts.signal);
  if (data.status !== 'completed') throw new FlowError(FLOW_ERROR_TEXT.unknown, 'unknown');
  const list = Array.isArray(data.downloadedFiles) ? (data.downloadedFiles as Record<string, unknown>[]) : [];
  const files = list
    .filter((f) => (f.status === undefined || f.status === 'completed') && typeof f.filename === 'string')
    .map((f) => ({ filename: String(f.filename), savedTo: typeof f.savedTo === 'string' ? f.savedTo : '', resolution: typeof f.resolution === 'string' ? f.resolution : undefined }));
  return { total: typeof data.totalImages === 'number' ? data.totalImages : list.length, files };
}

export interface QueueItem {
  id: number;
  prompt: string;
  filename: string;
}

export type QueueEvent = { id: number; state: 'sending' } | { id: number; state: 'done'; result: FlowResult } | { id: number; state: 'failed'; error: FlowError };

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done);
  });

/**
 * Sends the items one at a time with a gap after each. A failed item is reported and the queue goes on, except when
 * Flow is unreachable or out of quota, where every later item would fail the same way, so it stops there.
 */
export async function runFlowQueue(items: QueueItem[], onEvent: (e: QueueEvent) => void, opts: { signal?: AbortSignal; gapMs?: number; send?: typeof sendToFlow } = {}): Promise<{ sent: number; failed: number; stoppedEarly: boolean }> {
  const { signal, gapMs = FLOW_GAP_MS, send = sendToFlow } = opts;
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < items.length; i++) {
    if (signal?.aborted) return { sent, failed, stoppedEarly: true };
    const item = items[i];
    onEvent({ id: item.id, state: 'sending' });
    try {
      const result = await send(item.prompt, item.filename, { mode: 'video', signal });
      sent++;
      onEvent({ id: item.id, state: 'done', result });
    } catch (e) {
      const error = e instanceof FlowError ? e : new FlowError(FLOW_ERROR_TEXT.unknown, 'unknown');
      failed++;
      onEvent({ id: item.id, state: 'failed', error });
      if (error.category === 'unreachable' || error.category === 'quota_exceeded' || error.category === 'cancelled') return { sent, failed, stoppedEarly: true };
    }
    if (i < items.length - 1) await sleep(gapMs, signal);
  }
  return { sent, failed, stoppedEarly: false };
}
