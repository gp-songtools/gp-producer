import { describe, expect, it } from 'vitest';
import { deleteTemp, driveToken, shareTemp } from '../driveTemp';

const storage = { getItem: (k: string) => (k === 'tok' ? JSON.stringify({ value: 'abc', expires: Date.now() + 3_600_000 }) : null) };
const drive = {
  TOKEN_KEY: 'tok',
  rootFolder: async () => ({ id: 'root', name: 'GP Song Tools' }),
  upload: async (folderId: string, name: string) => ({ id: `${folderId}/${name}`, name }),
};

describe('temporary Drive links for RunPod', () => {
  it('uploads into GP Song Tools, shares by link with the shared sign-in token, and gives a direct download link', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const f = (async (url: string, init?: RequestInit) => (calls.push({ url, init }), new Response('{}'))) as typeof fetch;
    const link = await shareTemp(drive, new Blob(['x'], { type: 'audio/wav' }), 's01_audio.wav', { fetch: f, storage });
    expect(link.id).toBe('root/gp-producer-temp-s01_audio.wav');
    expect(link.url).toBe(`https://drive.google.com/uc?export=download&id=${link.id}`);
    expect(calls[0].url).toContain('/permissions');
    expect((calls[0].init!.headers as Record<string, string>).Authorization).toBe('Bearer abc');
    expect(JSON.parse(String(calls[0].init!.body))).toEqual({ type: 'anyone', role: 'reader' });
  });

  it('deletes the upload again when sharing is refused', async () => {
    const methods: string[] = [];
    const f = (async (_u: string, init?: RequestInit) => (methods.push(init!.method!), new Response(init!.method === 'POST' ? '{}' : null, { status: init!.method === 'POST' ? 403 : 204 }))) as typeof fetch;
    await expect(shareTemp(drive, new Blob(['x']), 'a.png', { fetch: f, storage })).rejects.toThrow(/would not make a link/);
    expect(methods).toEqual(['POST', 'DELETE']);
  });

  it('reports files it could not delete, and needs a sign-in', async () => {
    const f = (async (url: string) => new Response(null, { status: url.endsWith('/bad') ? 500 : 204 })) as typeof fetch;
    expect(await deleteTemp(drive, ['ok', 'bad'], { fetch: f, storage })).toEqual(['bad']);
    expect(() => driveToken(drive, { getItem: () => null })).toThrow(/Not signed in/);
  });
});
