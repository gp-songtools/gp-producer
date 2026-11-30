/**
 * Talks to the optional "GP Producer download helper" Chrome extension (see /extension). The helper saves a finished
 * Google Flow clip to the user's Downloads folder under the scene's file tag, with their Google login and no upscale.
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

/** Asks the helper to save the clip at `url` as `<fileTag>` in Downloads/GP Producer. Waits until it is on disk. */
export async function saveClip(url: string, fileTag: string): Promise<SaveOutcome> {
  const r = await ask({ type: 'download', url, filename: fileTag }, 10 * 60_000 + 5000);
  if (!r) return { ok: false, text: "The download helper didn't answer. Check that it is installed and enabled." };
  if (r.ok) return { ok: true, text: `Saved to ${r.path || 'your Downloads folder'}.` };
  return { ok: false, text: r.message || 'The helper could not save the clip.' };
}
