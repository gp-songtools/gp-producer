import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error: a plain JS Worker script, copied into Cloudflare as it is
import worker from '../runpodRelayWorker.js';

const APP = 'https://gp-songtools.github.io';
const ask = (url: string, origin = APP, method = 'GET') => (worker as { fetch: (r: Request) => Promise<Response> }).fetch(new Request(url, { method, headers: origin ? { Origin: origin } : {} }));

afterEach(() => vi.unstubAllGlobals());

describe('the RunPod relay Worker', () => {
  it('relays a RunPod video to GP Producer with permission to read it', async () => {
    const seen: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => (seen.push(u), new Response('MP4', { headers: { 'Content-Type': 'video/mp4' } })));
    const r = await ask(`https://relay.workers.dev/?url=${encodeURIComponent('https://image.runpod.ai/infinitetalk/abc/result.mp4')}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(APP);
    expect(r.headers.get('Content-Type')).toBe('video/mp4');
    expect(await r.text()).toBe('MP4');
    expect(seen).toEqual(['https://image.runpod.ai/infinitetalk/abc/result.mp4']);
  });

  it('answers the check, and refuses other sites, other hosts and other methods', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('must not fetch');
    });
    expect(await (await ask('https://relay.workers.dev/?check=1')).json()).toEqual({ relay: 'gp-producer-runpod', ok: true });
    expect((await ask('https://relay.workers.dev/?check=1', 'https://evil.example')).status).toBe(403);
    expect((await ask(`https://relay.workers.dev/?url=${encodeURIComponent('https://evil.example/x.mp4')}`)).status).toBe(400);
    expect((await ask(`https://relay.workers.dev/?url=${encodeURIComponent('https://evilrunpod.ai/x.mp4')}`)).status).toBe(400);
    expect((await ask(`https://relay.workers.dev/?url=${encodeURIComponent('http://image.runpod.ai/x.mp4')}`)).status).toBe(400);
    expect((await ask('https://relay.workers.dev/', APP, 'POST')).status).toBe(405);
    expect((await ask('https://relay.workers.dev/', APP, 'OPTIONS')).status).toBe(204);
  });
});

it('the user guide shows the same script Settings copies', async () => {
  const { readFileSync } = await import('node:fs');
  const script = readFileSync(new URL('../runpodRelayWorker.js', import.meta.url), 'utf8').trim();
  expect(readFileSync(new URL('../../../docs/USER_GUIDE.md', import.meta.url), 'utf8')).toContain(script);
});
