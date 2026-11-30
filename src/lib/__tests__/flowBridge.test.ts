import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadAllFromFlow, FlowError, flowConnected, flowFilename, runFlowQueue, sendToFlow, type QueueEvent } from '../flowBridge';

const reply = (body: unknown, status = 200) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
afterEach(() => vi.unstubAllGlobals());

describe('flowFilename', () => {
  it('drops the extension', () => expect(flowFilename('02_Verse1A_12-28.mp4')).toBe('02_Verse1A_12-28'));
});

describe('flowConnected', () => {
  it('is true only for connected: true', async () => {
    vi.stubGlobal('fetch', reply({ connected: true }));
    expect(await flowConnected()).toBe(true);
    vi.stubGlobal('fetch', reply({ connected: false }));
    expect(await flowConnected()).toBe(false);
  });
  it('is false (not a throw) when the bridge is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    expect(await flowConnected()).toBe(false);
  });
});

describe('sendToFlow', () => {
  it('posts the prompt, mode and file name', async () => {
    const f = reply({ status: 'completed', message: 'ok' });
    vi.stubGlobal('fetch', f);
    const r = await sendToFlow('a prompt', '01_A_0-10');
    expect(r.message).toBe('ok');
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('http://127.0.0.1:8791/generate');
    expect(JSON.parse(init.body)).toEqual({ prompt: 'a prompt', mode: 'video', filename: '01_A_0-10' });
  });
  it('maps the bridge error categories', async () => {
    vi.stubGlobal('fetch', reply({ status: 'error', category: 'quota_exceeded' }));
    await expect(sendToFlow('p', 'f')).rejects.toMatchObject({ category: 'quota_exceeded' });
    vi.stubGlobal('fetch', reply({ status: 'error', category: 'policy_violation', details: 'blocked' }));
    await expect(sendToFlow('p', 'f')).rejects.toThrow(/blocked/);
    vi.stubGlobal('fetch', reply({ status: 'error', category: 'something_new' }));
    await expect(sendToFlow('p', 'f')).rejects.toMatchObject({ category: 'generation_failed' });
  });
  it('reports an unreachable bridge and an unknown answer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(sendToFlow('p', 'f')).rejects.toMatchObject({ category: 'unreachable' });
    vi.stubGlobal('fetch', reply({ status: 'queued' }));
    await expect(sendToFlow('p', 'f')).rejects.toMatchObject({ category: 'unknown' });
  });
  it('reports a cancel', async () => {
    const ctrl = new AbortController();
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => { ctrl.abort(); return Promise.reject(new DOMException('x', 'AbortError')); }));
    await expect(sendToFlow('p', 'f', { signal: ctrl.signal })).rejects.toMatchObject({ category: 'cancelled' });
  });
});

describe('runFlowQueue', () => {
  const items = [1, 2, 3].map((id) => ({ id, prompt: `p${id}`, filename: `f${id}` }));
  const collect = () => { const ev: QueueEvent[] = []; return { ev, on: (e: QueueEvent) => void ev.push(e) }; };

  it('sends in order and reports each', async () => {
    const { ev, on } = collect();
    const send = vi.fn().mockResolvedValue({});
    const r = await runFlowQueue(items, on, { gapMs: 0, send });
    expect(r).toEqual({ sent: 3, failed: 0, stoppedEarly: false });
    expect(send.mock.calls.map((c) => c[1])).toEqual(['f1', 'f2', 'f3']);
    expect(ev.filter((e) => e.state === 'done')).toHaveLength(3);
  });
  it('carries on after a policy failure', async () => {
    const send = vi.fn().mockRejectedValueOnce(new FlowError('no', 'policy_violation')).mockResolvedValue({});
    const r = await runFlowQueue(items, () => {}, { gapMs: 0, send });
    expect(r).toEqual({ sent: 2, failed: 1, stoppedEarly: false });
  });
  it('stops when quota is spent or the bridge is gone', async () => {
    const send = vi.fn().mockRejectedValue(new FlowError('q', 'quota_exceeded'));
    expect(await runFlowQueue(items, () => {}, { gapMs: 0, send })).toEqual({ sent: 0, failed: 1, stoppedEarly: true });
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('waits the gap between sends but not after the last', async () => {
    vi.useFakeTimers();
    const send = vi.fn().mockResolvedValue({});
    const p = runFlowQueue(items, () => {}, { gapMs: 1000, send });
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1000);
    expect((await p).sent).toBe(3);
    vi.useRealTimers();
  });
  it('stops starting new items once aborted', async () => {
    const ctrl = new AbortController();
    const send = vi.fn().mockImplementation(async () => { ctrl.abort(); return {}; });
    const r = await runFlowQueue(items, () => {}, { gapMs: 5000, send, signal: ctrl.signal });
    expect(send).toHaveBeenCalledTimes(1);
    expect(r.stoppedEarly).toBe(true);
  });
});

describe('downloadAllFromFlow', () => {
  it('refuses without explicit consent and never calls the bridge', async () => {
    const f = reply({ status: 'completed' });
    vi.stubGlobal('fetch', f);
    await expect(downloadAllFromFlow({ consentedToUpscale: false })).rejects.toThrow(/consent/);
    expect(f).not.toHaveBeenCalled();
  });
  it('asks for the maximum resolution and lists what was saved', async () => {
    const f = reply({ status: 'completed', totalImages: 2, downloadedFiles: [{ filename: 'a.mp4', savedTo: '~/Downloads/a.mp4', resolution: '1080p', status: 'completed' }, { filename: 'b.mp4', status: 'failed' }] });
    vi.stubGlobal('fetch', f);
    const r = await downloadAllFromFlow({ consentedToUpscale: true });
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ action: 'UPSCALE_ALL', resolution: 'max' });
    expect(r).toEqual({ total: 2, files: [{ filename: 'a.mp4', savedTo: '~/Downloads/a.mp4', resolution: '1080p' }] });
  });
  it('reports bridge errors', async () => {
    vi.stubGlobal('fetch', reply({ status: 'error', category: 'ui_error' }));
    await expect(downloadAllFromFlow({ consentedToUpscale: true })).rejects.toMatchObject({ category: 'ui_error' });
  });
});
