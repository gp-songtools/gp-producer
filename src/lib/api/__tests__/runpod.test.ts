import { describe, expect, it } from 'vitest';
import { checkRelay, checkRunpod, fetchRunpodVideo, findVideoUrl, relayBase, RunpodBlockedError, runpodLipSync, RUNPOD_LIPSYNC } from '../runpod';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('RunPod lip sync', () => {
  it('checks for free whether the browser reaches RunPod: answered, reached but refused, or blocked', async () => {
    expect(await checkRunpod('k', async () => json({ workers: {} }))).toBe('ok');
    expect(await checkRunpod('k', async () => json({ error: 'not found' }, 404))).toBe('ok');
    expect(await checkRunpod('k', async () => json({ error: 'Unauthorized' }, 401))).toBe('reached');
    expect(await checkRunpod('k', async () => { throw new TypeError('Failed to fetch'); })).toBe('blocked');
  });

  it('finds the video link wherever RunPod puts it', () => {
    expect(findVideoUrl({ video_url: 'https://x/v.mp4', cost: 0.25 })).toBe('https://x/v.mp4');
    expect(findVideoUrl({ result: [{ url: 'https://y/v.mp4' }] })).toBe('https://y/v.mp4');
    expect(findVideoUrl('https://z/v.mp4')).toBe('https://z/v.mp4');
    expect(findVideoUrl({ message: 'done' })).toBeNull();
  });

  it('sends a video instead of a picture for the video test, with no image field', async () => {
    let body = '';
    const f = (async (url: string, init?: RequestInit) => {
      if (url.endsWith('/run')) {
        body = String(init!.body);
        return json({ id: 'job2', status: 'IN_QUEUE' });
      }
      return json({ status: 'COMPLETED', output: { video_url: 'https://out/v.mp4' } });
    }) as typeof fetch;
    await runpodLipSync({ key: 'k', videoUrl: 'https://vid', audioUrl: 'https://aud', fetch: f, sleep: async () => undefined });
    const input = JSON.parse(body).input;
    expect(input).toMatchObject({ video: 'https://vid', audio: 'https://aud' });
    expect(input.image).toBeUndefined();
    expect(input.prompt).toMatch(/Keep everything else/);
  });

  it('sends the picture and audio links at 720p with the key, then polls until done', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    let polls = 0;
    const f = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith('/run')) return json({ id: 'job1', status: 'IN_QUEUE' });
      polls++;
      return polls < 3 ? json({ status: 'IN_PROGRESS' }) : json({ status: 'COMPLETED', output: { video_url: 'https://out/v.mp4', cost: 0.25 } });
    }) as typeof fetch;
    let t = 0;
    const seen: string[] = [];
    const r = await runpodLipSync({ key: 'secret', imageUrl: 'https://img', audioUrl: 'https://aud', fetch: f, sleep: async () => void (t += 5000), now: () => t, onStatus: (s) => seen.push(s) });
    expect(r).toEqual({ videoUrl: 'https://out/v.mp4', cost: 0.25, seconds: 15 });
    expect(calls[0].url).toBe(`${RUNPOD_LIPSYNC}/run`);
    expect((calls[0].init!.headers as Record<string, string>).Authorization).toBe('Bearer secret');
    const input = JSON.parse(String(calls[0].init!.body)).input;
    expect(input).toMatchObject({ image: 'https://img', audio: 'https://aud', size: '720p' });
    expect(calls[1].url).toBe(`${RUNPOD_LIPSYNC}/status/job1`);
    expect(seen).toEqual(['IN_QUEUE', 'IN_PROGRESS', 'IN_PROGRESS', 'COMPLETED']);
  });

  it('reports a failed job with RunPod\'s reason', async () => {
    const f = (async (url: string) => (url.endsWith('/run') ? json({ id: 'j' }) : json({ status: 'FAILED', error: 'Face not detected' }))) as typeof fetch;
    await expect(runpodLipSync({ key: 'k', imageUrl: 'a', audioUrl: 'b', fetch: f, sleep: async () => undefined })).rejects.toThrow(/FAILED.*Face not detected/);
  });

  it('says the browser was blocked, and keeps the video link when only the download is refused', async () => {
    const blocked = (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch;
    await expect(runpodLipSync({ key: 'k', imageUrl: 'a', audioUrl: 'b', fetch: blocked })).rejects.toBeInstanceOf(RunpodBlockedError);
    const e = await fetchRunpodVideo('https://out/v.mp4', blocked).catch((x) => x);
    expect(e).toBeInstanceOf(RunpodBlockedError);
    expect(e.url).toBe('https://out/v.mp4');
    const b = await fetchRunpodVideo('https://out/v.mp4', (async () => new Response(new Blob(['MP4']))) as typeof fetch);
    expect(b.type).toBe('video/mp4');
  });
});

describe('the download relay (the user\'s Cloudflare Worker)', () => {
  it('only takes a https workers.dev address', () => {
    expect(relayBase(' https://r.me.workers.dev/ ')).toBe('https://r.me.workers.dev');
    expect(relayBase('http://r.me.workers.dev')).toBe('');
    expect(relayBase('https://example.com')).toBe('');
    expect(relayBase('')).toBe('');
  });

  it('checks that the address is the GP Producer relay', async () => {
    expect(await checkRelay('https://r.me.workers.dev', async () => json({ relay: 'gp-producer-runpod', ok: true }))).toBe('ok');
    expect(await checkRelay('https://r.me.workers.dev', async () => json({ hello: 1 }))).toBe('wrong');
    expect(await checkRelay('https://r.me.workers.dev', async () => { throw new TypeError('Failed to fetch'); })).toBe('blocked');
    expect(await checkRelay('nonsense')).toBe('address');
  });

  it('downloads through the relay, and falls back to the link when the relay fails', async () => {
    const urls: string[] = [];
    const ok = (async (u: string) => (urls.push(u), new Response(new Blob(['MP4'], { type: 'video/mp4' })))) as typeof fetch;
    const b = await fetchRunpodVideo('https://image.runpod.ai/x/result.mp4', ok, 'https://r.me.workers.dev');
    expect(b.type).toBe('video/mp4');
    expect(urls).toEqual([`https://r.me.workers.dev/?url=${encodeURIComponent('https://image.runpod.ai/x/result.mp4')}`]);
    const down = (async (u: string) => {
      throw new TypeError(u);
    }) as typeof fetch;
    const e = await fetchRunpodVideo('https://image.runpod.ai/x/result.mp4', down, 'https://r.me.workers.dev').catch((x) => x);
    expect(e).toBeInstanceOf(RunpodBlockedError);
    expect(e.message).toMatch(/relay could not be reached/);
  });
});

describe('your own InfiniteTalk endpoint (video to video)', () => {
  it('reads the ID from a bare ID or an address', async () => {
    const { endpointId } = await import('../runpod');
    expect(endpointId('abc123xyz')).toBe('abc123xyz');
    expect(endpointId('https://api.runpod.ai/v2/AbC123xyz/run')).toBe('abc123xyz');
    expect(endpointId('https://console.runpod.io/serverless/user/endpoint/q1w2e3r4t5')).toBe('q1w2e3r4t5');
    expect(endpointId('not an id!')).toBe('');
  });

  it('sends the video in the endpoint\'s own fields and takes the base64 video from its answer', async () => {
    const { runpodLipSync, RUNPOD_VIDEO_PROMPT: RUNPOD_VIDEO_PROMPT_TEXT } = await import('../runpod');
    const urls: string[] = [];
    let body = '';
    const f = (async (url: string, init?: RequestInit) => {
      urls.push(url);
      if (url.endsWith('/run')) {
        body = String(init!.body);
        return new Response(JSON.stringify({ id: 'j9', status: 'IN_QUEUE' }), { status: 200 });
      }
      return new Response(JSON.stringify({ status: 'COMPLETED', output: { video: `data:video/mp4;base64,${btoa('MP4')}` } }), { status: 200 });
    }) as typeof fetch;
    const r = await runpodLipSync({ key: 'k', endpoint: 'myend1', videoUrl: 'https://vid', audioUrl: 'https://aud', fetch: f, sleep: async () => undefined });
    expect(urls[0]).toBe('https://api.runpod.ai/v2/myend1/run');
    expect(urls[1]).toBe('https://api.runpod.ai/v2/myend1/status/j9');
    expect(JSON.parse(body).input).toMatchObject({ input_type: 'video', person_count: 'single', video_url: 'https://vid', wav_url: 'https://aud', width: 1280, height: 720 });
    expect(await r.video!.text()).toBe('MP4');
    expect(JSON.parse(body).input.prompt).toBe(RUNPOD_VIDEO_PROMPT_TEXT);
    await runpodLipSync({ key: 'k', endpoint: 'myend1', videoUrl: 'https://vid', audioUrl: 'https://aud', prompt: 'She belts the chorus, eyes closed.', fetch: f, sleep: async () => undefined });
    expect(JSON.parse(body).input.prompt).toBe('She belts the chorus, eyes closed.');
  });
});
