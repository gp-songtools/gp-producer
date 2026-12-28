import { describe, expect, it } from 'vitest';
import { ApiError } from '../errors';
import { falBody, falCost, falPricePerSec, falPrompt, falSeconds, generateFal, MUSE_PROMO_END, type FalRequest } from '../fal';
import { noSleep } from './fixtures';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function mockFetch(steps: (Response | Error)[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const impl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const s = steps.shift();
    if (!s) throw new Error('mockFetch: nothing queued');
    if (s instanceof Error) throw s;
    return s;
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const png = new Blob(['img'], { type: 'image/png' });
const queued = { request_id: 'req-1', status_url: 'https://queue.fal.run/meta/muse-video-2/requests/req-1/status', response_url: 'https://queue.fal.run/meta/muse-video-2/requests/req-1' };
const req = (f: ReturnType<typeof mockFetch>, over: Partial<FalRequest> = {}): FalRequest => ({ apiKey: 'fal-secret', model: 'muse', resolution: '720p', seconds: 10, prompt: 'A stage.', images: [png], fetchImpl: f.impl, sleep: noSleep, ...over });

describe('fal prices and lengths', () => {
  it('charges what the tests were billed, and Muse doubles after its offer', () => {
    expect(falCost('muse', '720p', 4, MUSE_PROMO_END - 1)).toBe(0.16);
    expect(falCost('happywan', '720p', 4)).toBe(0.2);
    expect(falPricePerSec('muse', '720p', MUSE_PROMO_END)).toBe(0.08);
    expect(falPricePerSec('happywan', '1080p')).toBe(0.1);
  });
  it('rounds the scene to whole seconds within each model’s range', () => {
    expect(falSeconds('muse', 10.4)).toBe(10);
    expect(falSeconds('muse', 2.2)).toBe(4);
    expect(falSeconds('happywan', 2.2)).toBe(2);
    expect(falSeconds('muse', 40)).toBe(30);
  });
});

describe('falPrompt', () => {
  it('names the inputs the way each model expects', () => {
    const muse = falPrompt('muse', { prompt: 'She walks.', frame: true, people: ['Singer'], audio: { singer: 'Singer', lyrics: [{ at: 1.25, text: 'Hello' }] } });
    expect(muse).toContain('@Image1 is the first frame');
    expect(muse).toContain("@Image2 is only a reference for Singer's");
    expect(muse).toContain('Copy the audio from @Audio1 exactly');
    expect(muse).toContain('1.3 s: "Hello"');
    expect(muse.endsWith('She walks.')).toBe(true);
    const wan = falPrompt('happywan', { prompt: 'x', frame: true, people: [], greyVideo: true });
    expect(wan).toContain('Image 1 is the first frame');
    expect(wan).toContain('Video 1 is a grey 3D layout');
  });
  it('keeps mouths closed when lip syncing is off and no song is sent', () => {
    expect(falPrompt('muse', { prompt: 'He waves.', frame: true, people: [], lipSync: false })).toContain('mouths stay closed');
  });
});

describe('falBody', () => {
  it('sends data URIs, and reference videos only to a model that takes them', async () => {
    const vid = new Blob(['v'], { type: 'video/mp4' });
    const muse = await falBody({ model: 'muse', resolution: '720p', seconds: 9.6, prompt: 'p', images: [png], videos: [vid] });
    expect(muse.duration).toBe(10);
    expect((muse.reference_image_urls as string[])[0]).toMatch(/^data:image\/png;base64,/);
    expect(muse.reference_video_urls).toBeUndefined();
    const wan = await falBody({ model: 'happywan', resolution: '1080p', seconds: 8, prompt: 'p', images: [png], videos: [vid] });
    expect((wan.reference_video_urls as string[])[0]).toMatch(/^data:video\/mp4;base64,/);
  });
});

describe('H3 lip sync', () => {
  it('sends only the frame and the song, with transcription off, at fal\'s resolution names', async () => {
    const wav = new Blob(['a'], { type: 'audio/wav' });
    const b = await falBody({ model: 'h3', resolution: '768p', seconds: 10, prompt: 'ignored', images: [png, png], audios: [wav] });
    expect(Object.keys(b).sort()).toEqual(['audio_url', 'enable_transcription', 'image_url', 'resolution']);
    expect(b.resolution).toBe('768P');
    expect(b.enable_transcription).toBe(false);
    expect(String(b.audio_url)).toMatch(/^data:audio\/wav;base64,/);
  });
  it('refuses without the song, and is priced at fal\'s list price', async () => {
    await expect(falBody({ model: 'h3', resolution: '768p', seconds: 10, prompt: '', images: [png] })).rejects.toThrow(/song/);
    expect(falCost('h3', '768p', 10)).toBe(0.8);
    expect(falSeconds('h3', 3)).toBe(5);
  });
});

describe('generateFal', () => {
  it('submits with the key, waits for the queue, and downloads the video', async () => {
    const f = mockFetch([json(queued), json({ status: 'IN_PROGRESS' }), json({ status: 'COMPLETED' }), json({ video: { url: 'https://v3b.fal.media/files/x.mp4' } }), new Response('MP4')]);
    const seen: string[] = [];
    const r = await generateFal(req(f, { onStatus: (s) => seen.push(s) }));
    expect(f.calls[0].url).toBe('https://queue.fal.run/meta/muse-video-2/reference-to-video');
    expect((f.calls[0].init?.headers as Record<string, string>).Authorization).toBe('Key fal-secret');
    expect(f.calls[1].url).toBe(queued.status_url);
    expect(r.requestId).toBe('req-1');
    expect(await r.video.text()).toBe('MP4');
    expect(seen).toContain('fal is making the video…');
  });
  it('keeps waiting through a failed status check', async () => {
    const f = mockFetch([json(queued), new TypeError('Failed to fetch'), json({ status: 'COMPLETED' }), json({ video: { url: 'https://v3b.fal.media/files/x.mp4' } }), new Response('MP4')]);
    const r = await generateFal(req(f));
    expect(await r.video.text()).toBe('MP4');
  });
  it('says which step failed and that nothing was charged when the request never got out', async () => {
    const f = mockFetch([new TypeError('Failed to fetch')]);
    await expect(generateFal(req(f))).rejects.toThrow(/while sending the request \(Failed to fetch\).*nothing was charged/);
  });
  it('reports fal’s own words when the generation fails', async () => {
    const f = mockFetch([json(queued), json({ status: 'COMPLETED' }), json({ detail: [{ msg: 'Downstream service unavailable' }] }, 500)]);
    await expect(generateFal(req(f))).rejects.toThrow(/Downstream service unavailable/);
  });
  it('points at the key when fal refuses it', async () => {
    const f = mockFetch([json({ detail: 'No such key' }, 401)]);
    const e = await generateFal(req(f)).catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.message).toMatch(/fal key in Settings/);
  });
  it('gives the link when the browser cannot download the video', async () => {
    const f = mockFetch([json(queued), json({ status: 'COMPLETED' }), json({ video: { url: 'https://v3b.fal.media/files/y.mp4' } }), new TypeError('blocked')]);
    await expect(generateFal(req(f))).rejects.toThrow(/https:\/\/v3b\.fal\.media\/files\/y\.mp4/);
  });
});
