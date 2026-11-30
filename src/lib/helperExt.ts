/**
 * Talks to the optional "GP Producer download helper" Chrome extension (see /extension). The helper notes the video
 * addresses Flow's page loads and, when asked, saves the new clip to the user's Downloads folder under the scene's file
 * tag. No upscale. (Flow's `mediaUrl` is only a preview picture, so the app doesn't pass it on.)
 * The page reaches it through Chrome's extension messaging, so no server and no extra network address is involved.
 * Where the helper isn't installed (or the browser isn't Chrome) every call fails cleanly.
 */

/** Fixed by the `key` in the helper's manifest, so the same extension has the same id on every computer. */
export const HELPER_ID = 'egghemlkkckopenadafnghgpeaoifmin';

interface HelperReply {
  ok: boolean;
  version?: string;
  path?: string;
  error?: string;
  message?: string;
}

type ChromeLike = { runtime?: { sendMessage?: (id: string, msg: unknown, cb: (r?: HelperReply) => void) => void; lastError?: unknown } };

/** Sends one message. Resolves null when there is no helper to answer (not installed, not Chrome, or no reply in time). */
function ask(msg: unknown, timeoutMs: number): Promise<HelperReply | null> {
  const chrome = (globalThis as { chrome?: ChromeLike }).chrome;
  const send = chrome?.runtime?.sendMessage;
  if (!send) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    try {
      send.call(chrome!.runtime, HELPER_ID, msg, (reply) => {
        clearTimeout(timer);
        void chrome!.runtime!.lastError; // reading it marks the error as handled
        resolve(reply ?? null);
      });
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

/** The installed helper's version, or null when it isn't there. */
export async function helperVersion(): Promise<string | null> {
  const r = await ask({ type: 'ping' }, 1500);
  return r?.ok && typeof r.version === 'string' ? r.version : null;
}

export interface SaveOutcome {
  ok: boolean;
  /** A sentence for the user. */
  text: string;
}

/** The oldest helper version the app works with (1.6.0 previews the clip in the Flow tab by itself so it can be saved without you hovering; 1.5.0 reads Flow's own player links and matches a clip to its exact preview picture). */
export const MIN_HELPER_VERSION = '1.6.0';

/** True when version `a` is older than `b` ("1.0.0" < "1.1.0"). */
export function olderThan(a: string, b: string): boolean {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d !== 0) return d < 0;
  }
  return false;
}

/**
 * Asks the helper to save the clip that appeared in Flow after `since` (ms since 1970, taken just before the scene was
 * sent) and is `seconds` long, as `<fileTag>` in Downloads/GP Producer. When `thumb` (the clip's preview-picture id) is
 * known, the helper uses exactly the video from that picture's tile instead. Waits until it is on disk.
 */
/** Flow's preview-picture id inside the `mediaUrl` its bridge returns, or ''. It names one clip exactly. */
export function thumbToken(mediaUrl: string | undefined): string {
  return /\/asb\/([A-Za-z0-9_-]{10,})/.exec(mediaUrl ?? '')?.[1] ?? '';
}

export async function saveClip(fileTag: string, found: { since: number; seconds: number; thumb?: string; waitMs?: number }): Promise<SaveOutcome> {
  const r = await ask({ type: 'save_latest', filename: fileTag, since: found.since, seconds: found.seconds, thumb: found.thumb ?? '', waitMs: found.waitMs ?? 45_000 }, 10 * 60_000 + 5000);
  if (!r) return { ok: false, text: "The download helper didn't answer. Check that it is installed and enabled." };
  if (r.ok) return { ok: true, text: `Saved to ${r.path || 'your Downloads folder'}.` };
  return { ok: false, text: r.message || 'The helper could not save the clip.' };
}
