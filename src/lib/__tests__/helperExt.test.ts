import { afterEach, describe, expect, it, vi } from 'vitest';
import { HELPER_ID, helperVersion, saveClip } from '../helperExt';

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

describe('saveClip', () => {
  it('sends the link and the file tag, and reports where it was saved', async () => {
    const send = stubChrome({ ok: true, path: 'C:\\Users\\me\\Downloads\\GP Producer\\02_Verse1_20-32.mp4' });
    const r = await saveClip('https://flow.google.com/asb/x', '02_Verse1_20-32.mp4');
    expect(send.mock.calls[0][1]).toEqual({ type: 'download', url: 'https://flow.google.com/asb/x', filename: '02_Verse1_20-32.mp4' });
    expect(r.ok).toBe(true);
    expect(r.text).toContain('02_Verse1_20-32.mp4');
  });
  it("passes on the helper's reason when it can't save", async () => {
    stubChrome({ ok: false, error: 'not_video', message: 'That link is image/jpeg, not the video file, so nothing was saved.' });
    expect(await saveClip('https://flow.google.com/asb/x', 'a')).toEqual({ ok: false, text: 'That link is image/jpeg, not the video file, so nothing was saved.' });
  });
  it('says so when the helper does not answer', async () => {
    const r = await saveClip('https://flow.google.com/asb/x', 'a');
    expect(r.ok).toBe(false);
    expect(r.text).toMatch(/helper/);
  });
});
