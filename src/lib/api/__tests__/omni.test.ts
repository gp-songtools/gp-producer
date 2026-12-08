import { describe, expect, it } from 'vitest';
import { ApiError } from '../errors';
import { fetchOmniResult, generateOmni, omniCost, outputVideo, type OmniRequest } from '../omni';
import { noSleep } from './fixtures';

const json = (body: unknown, init: ResponseInit = { status: 200 }) => new Response(JSON.stringify(body), { ...init, headers: { 'content-type': 'application/json' } });
const inlineVideo = (id = 'v1_abc') => json({ id, status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'video', mime_type: 'video/mp4', data: btoa('MP4DATA') }] }] });
const uriVideo = (id = 'v1_uri') => json({ id, steps: [{ type: 'model_output', content: [{ type: 'video', mime_type: 'video/mp4', uri: 'https://generativelanguage.googleapis.com/v1beta/files/zzz:download?alt=media' }] }] });

type Step = Response | Error;
function mockFetch(steps: Step[]) {
  const calls: { url: string; init: RequestInit; body: any }[] = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const s = steps.shift();
    if (!s) throw new Error('mockFetch: nothing queued');
    if (s instanceof Error) throw s;
    return s;
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const video = new Blob(['grey'], { type: 'video/mp4' });
const png = new Blob(['img'], { type: 'image/png' });
const base = (f: ReturnType<typeof mockFetch>, over: Partial<OmniRequest> = {}): OmniRequest => ({ apiKey: 'AIza-secret', resolution: '360p', seconds: 8, prompt: 'Restyle this reference video.', video, images: [png, png], fetchImpl: f.impl, sleep: noSleep, ...over });

describe('omniCost', () => {
  it('prices a draft and a final clip from the per-second rates', () => {
    expect(omniCost('360p', 8)).toBe(0.18);
    expect(omniCost('720p', 8)).toBe(0.56);
    expect(omniCost('1080p', 9)).toBe(0.94);
  });
});

describe('generateOmni', () => {
  it('sends the video, then the images in order, then the prompt, with the key in a header', async () => {
    const f = mockFetch([inlineVideo()]);
    const r = await generateOmni(base(f));
    expect(r.interactionId).toBe('v1_abc');
    expect(await r.video.text()).toBe('MP4DATA');
    expect(f.calls).toHaveLength(1);
    const c = f.calls[0];
    expect(c.url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect((c.init.headers as Record<string, string>)['x-goog-api-key']).toBe('AIza-secret');
    expect(c.url).not.toContain('AIza');
    expect(c.body.model).toBe('gemini-omni-1.2-flash');
    expect(c.body.response_format).toEqual({ type: 'video', resolution: '360p' });
    expect(c.body.generation_config).toEqual({ video_config: { task: 'edit' } });
    expect(c.body.input[0].type).toBe('user_input');
    expect(c.body.input[0].content.map((p: { type: string }) => p.type)).toEqual(['video', 'image', 'image', 'text']);
    expect(c.body.input[0].content[3].text).toBe('Restyle this reference video.');
  });

  it('makes a clip from images alone (no grey video): no edit task, and the length is asked for', async () => {
    const f = mockFetch([inlineVideo('v1_img')]);
    const r = await generateOmni(base(f, { video: undefined, seconds: 7 }));
    expect(r.interactionId).toBe('v1_img');
    const c = f.calls[0];
    expect(c.body.generation_config).toBeUndefined();
    expect(c.body.response_format).toEqual({ type: 'video', resolution: '360p', duration: '7s' });
    expect(c.body.input[0].content.map((p: { type: string }) => p.type)).toEqual(['image', 'image', 'text']);
  });

  it('edits an earlier result by its interaction id, with no files', async () => {
    const f = mockFetch([inlineVideo('v1_next')]);
    const r = await generateOmni(base(f, { video: undefined, images: undefined, previousInteractionId: 'v1_abc', prompt: 'Make the lamp warmer.' }));
    expect(r.interactionId).toBe('v1_next');
    expect(f.calls[0].body.previous_interaction_id).toBe('v1_abc');
    expect(f.calls[0].body.input).toBe('Make the lamp warmer.');
    expect(f.calls[0].body.generation_config).toBeUndefined();
  });

  it('asks for the result by address above 360p, waits until the file is ACTIVE, then downloads it', async () => {
    const f = mockFetch([uriVideo(), json({ state: 'PROCESSING' }), json({ state: 'ACTIVE' }), new Response('BIGVIDEO')]);
    const r = await generateOmni(base(f, { resolution: '720p' }));
    expect(f.calls[0].body.response_format).toEqual({ type: 'video', resolution: '720p', delivery: 'uri' });
    expect(f.calls[1].url).toBe('https://generativelanguage.googleapis.com/v1beta/files/zzz');
    expect(f.calls[3].url).toBe('https://generativelanguage.googleapis.com/v1beta/files/zzz:download?alt=media');
    expect(await r.video.text()).toBe('BIGVIDEO');
  });

  it('never retries a generation: a server error is reported once', async () => {
    const f = mockFetch([json({ error: { code: 503, message: 'busy', status: 'UNAVAILABLE' } }, { status: 503 }), inlineVideo()]);
    await expect(generateOmni(base(f))).rejects.toBeInstanceOf(ApiError);
    expect(f.calls).toHaveLength(1);
  });

  it('says what a rejected key or a blocked answer means', async () => {
    await expect(generateOmni(base(mockFetch([json({ error: { code: 400, message: 'API key not valid', status: 'INVALID_ARGUMENT' } }, { status: 400 })])))).rejects.toThrow('rejected the Gemini API key');
    await expect(generateOmni(base(mockFetch([json({ id: 'v1_x', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'no' }] }] })])))).rejects.toThrow('without a video');
  });

  it('refuses a bad length, a missing video and a request too big for one call before sending anything', async () => {
    const f = mockFetch([]);
    await expect(generateOmni(base(f, { seconds: 2 }))).rejects.toThrow('3 to 15 whole seconds');
    await expect(generateOmni(base(f, { seconds: 16 }))).rejects.toThrow('3 to 15 whole seconds');
    await expect(generateOmni(base(f, { video: undefined, images: [] }))).rejects.toThrow('Choose the grey video or a start image');
    await expect(generateOmni(base(f, { video: new Blob([new Uint8Array(12 * 1024 * 1024)]) }))).rejects.toThrow('more than a single request');
    expect(f.calls).toHaveLength(0);
  });
});

describe('fetchOmniResult (getting a lost video back by its saved id)', () => {
  it('reads the interaction with a GET and returns the inline video', async () => {
    const { impl, calls } = mockFetch([inlineVideo('v1_old')]);
    const blob = await fetchOmniResult('KEY', 'v1_old', impl);
    expect(await blob.text()).toBe('MP4DATA');
    expect(calls[0].url).toMatch(/\/interactions\/v1_old$/);
    expect(calls[0].init.method).toBeUndefined();
  });
  it('downloads a result by address', async () => {
    const { impl, calls } = mockFetch([uriVideo('v1_u'), new Response('BYTES')]);
    expect(await (await fetchOmniResult('KEY', 'v1_u', impl)).text()).toBe('BYTES');
    expect(calls[1].url).toContain('/files/zzz:download');
  });
  it('says so when Google no longer has it', async () => {
    const { impl } = mockFetch([json({ error: { code: 404, message: 'not found', status: 'NOT_FOUND' } }, { status: 404 })]);
    await expect(fetchOmniResult('KEY', 'v1_gone', impl)).rejects.toBeInstanceOf(ApiError);
  });
});

describe('outputVideo (scene 1: reading back returned the grey clip first)', () => {
  it('skips the grey clip sent as input and takes the generated video', () => {
    const stored = {
      id: 'v1_s1',
      input: [{ type: 'user_input', content: [{ type: 'video', mime_type: 'video/mp4', data: 'R1JFWQ==' }] }],
      steps: [
        { type: 'user_input', content: [{ type: 'video', mime_type: 'video/mp4', data: 'R1JFWQ==' }, { type: 'text', text: 'Restyle' }] },
        { type: 'model_output', content: [{ type: 'video', mime_type: 'video/mp4', data: 'TkVX' }] },
      ],
    };
    expect(outputVideo(stored)?.data).toBe('TkVX');
    expect(outputVideo({ id: 'x', input: [{ type: 'user_input', content: [{ type: 'video', data: 'R1JFWQ==' }] }] })).toBeNull();
  });
});
