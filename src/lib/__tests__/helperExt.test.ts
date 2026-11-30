import { afterEach, describe, expect, it, vi } from 'vitest';
import { HELPER_ID, helperVersion, olderThan, saveClip, thumbToken } from '../helperExt';

type Reply = Record<string, unknown> | undefined;
const stubChrome = (reply: Reply, lastError?: unknown) => {
  const sendMessage = vi.fn((_id: string, _msg: unknown, cb: (r?: Reply) => void) => cb(reply));
  vi.stubGlobal('chrome', { runtime: { sendMessage, lastError } });
  return sendMessage;
};
afterEach(() => vi.unstubAllGlobals());

describe('helperVersion', () => {
  it('is null where there is no extension messaging (other browsers, no helper)', async () => {
    expect(await helperVersion()).toBeNull();
    stubChrome(undefined, { message: 'Could not establish connection' });
    expect(await helperVersion()).toBeNull();
  });
  it('returns the version of an installed helper', async () => {
    const send = stubChrome({ ok: true, version: '1.0.0' });
    expect(await helperVersion()).toBe('1.0.0');
    expect(send.mock.calls[0][0]).toBe(HELPER_ID);
    expect(send.mock.calls[0][1]).toEqual({ type: 'ping' });
  });
});

describe('olderThan', () => {
  it('compares versions numerically', () => {
    expect(olderThan('1.0.0', '1.1.0')).toBe(true);
    expect(olderThan('1.1.0', '1.1.0')).toBe(false);
    expect(olderThan('1.10.0', '1.9.0')).toBe(false);
    expect(olderThan('2.0', '1.1.0')).toBe(false);
  });
});

describe('thumbToken', () => {
  it('reads the preview-picture id from the bridge mediaUrl', () => {
    expect(thumbToken('https://flow.google.com/asb/ANqvLOZUW5wJEK1RcGkJSoBTbv6D8WvAlOY=s1600-rw')).toBe('ANqvLOZUW5wJEK1RcGkJSoBTbv6D8WvAlOY');
    expect(thumbToken(undefined)).toBe('');
  });
});

describe('saveClip', () => {
  const found = { since: 1000, seconds: 12 };
  it('asks the helper for the newest clip of that length and reports where it was saved', async () => {
    const send = stubChrome({ ok: true, path: 'C:\\Users\\me\\Downloads\\GP Producer\\02_Verse1_20-32.mp4' });
    const r = await saveClip('02_Verse1_20-32.mp4', found);
    expect(send.mock.calls[0][1]).toMatchObject({ type: 'save_latest', filename: '02_Verse1_20-32.mp4', since: 1000, seconds: 12, thumb: '' });
    expect(r.ok).toBe(true);
    expect(r.text).toContain('02_Verse1_20-32.mp4');
  });
  it("passes on the helper's reason when it can't save", async () => {
    stubChrome({ ok: false, error: 'no_video_seen', message: "The helper didn't see the new clip's video load in Flow." });
    expect(await saveClip('a', found)).toEqual({ ok: false, text: "The helper didn't see the new clip's video load in Flow." });
  });
  it('says so when the helper does not answer', async () => {
    const r = await saveClip('a', found);
    expect(r.ok).toBe(false);
    expect(r.text).toMatch(/helper/);
  });
});
