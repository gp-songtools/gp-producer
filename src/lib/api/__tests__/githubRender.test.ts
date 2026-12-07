import { describe, expect, it, vi } from 'vitest';
import { renderOnGithub } from '../githubRender';

const res = (status: number, body?: unknown, isBinary = false) => ({ ok: status >= 200 && status < 300, status, json: async () => body, arrayBuffer: async () => (isBinary ? new Uint8Array([1, 2, 3]).buffer : new ArrayBuffer(0)) }) as unknown as Response;
const sleep = async () => undefined;

/** A fake GitHub: dispatch, then the run list, then the run, then the file. */
const fake = (opts: { dispatch?: number; conclusion?: string; file?: number } = {}) => {
  const calls: { url: string; init?: RequestInit }[] = [];
  let tag = '';
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.includes('/dispatches')) {
      tag = (JSON.parse(String(init?.body)) as { inputs: { tag: string } }).inputs.tag;
      return res(opts.dispatch ?? 204);
    }
    if (url.includes('/actions/runs?')) return res(200, { workflow_runs: [{ id: 7, display_title: `Render clay ${tag}`, html_url: 'https://github.com/x/y/actions/runs/7', status: 'queued', conclusion: null }] });
    if (url.endsWith('/actions/runs/7')) return res(200, { id: 7, html_url: 'https://github.com/x/y/actions/runs/7', status: 'completed', conclusion: opts.conclusion ?? 'success' });
    if (url.includes('/contents/')) return res(opts.file ?? 200, undefined, true);
    return res(404);
  });
  return { f, calls };
};

describe('renderOnGithub', () => {
  it('starts the workflow with the shots, finds the run by its tag, waits, and downloads each scene', async () => {
    const { f, calls } = fake();
    const status: string[] = [];
    const out = await renderOnGithub({ token: 'T', shots: 'SHOTS = []', scenes: [8], tag: 'abc123', fetchImpl: f as never, sleep, onStatus: (m) => status.push(m) });
    expect(out.get(8)?.size).toBe(3);
    const d = calls[0];
    expect(d.url).toBe('https://api.github.com/repos/gp-songtools/gp-producer/actions/workflows/render-clay.yml/dispatches');
    expect((d.init?.headers as Record<string, string>).Authorization).toBe('Bearer T');
    expect(JSON.parse(String(d.init?.body))).toEqual({ ref: 'main', inputs: { tag: 'abc123', shots: 'SHOTS = []', engine: 'WORKBENCH', fast: 'true', fps: '24' } });
    const file = calls[calls.length - 1];
    expect(file.url).toContain('/contents/abc123/shot8.mp4?ref=clay-renders');
    expect((file.init?.headers as Record<string, string>).Accept).toBe('application/vnd.github.raw+json');
    expect(status.some((m) => /running on GitHub/.test(m))).toBe(true);
  });
  it('explains a 404 on dispatch as the workflow not being on main or no access', async () => {
    const { f } = fake({ dispatch: 404 });
    await expect(renderOnGithub({ token: 'T', shots: 's', scenes: [8], fetchImpl: f as never, sleep })).rejects.toThrow(/not on the main branch yet|no access/);
  });
  it('explains a 403 as a token without the right permissions', async () => {
    const { f } = fake({ dispatch: 403 });
    await expect(renderOnGithub({ token: 'T', shots: 's', scenes: [8], fetchImpl: f as never, sleep })).rejects.toThrow(/Actions: read and write/);
  });
  it('reports a failed run with its address and downloads nothing', async () => {
    const { f, calls } = fake({ conclusion: 'failure' });
    await expect(renderOnGithub({ token: 'T', shots: 's', scenes: [8], fetchImpl: f as never, sleep })).rejects.toThrow(/did not finish \(failure\).*actions\/runs\/7/);
    expect(calls.some((c) => c.url.includes('/contents/'))).toBe(false);
  });
  it('says so when the video is missing from the branch', async () => {
    const { f } = fake({ file: 404 });
    await expect(renderOnGithub({ token: 'T', shots: 's', scenes: [8], fetchImpl: f as never, sleep })).rejects.toThrow(/clay-renders/);
  });
});
