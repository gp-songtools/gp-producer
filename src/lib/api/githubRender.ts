import { ApiError } from './errors';
import { sleep as realSleep, type Sleep } from './retry';

/** The clay render on GitHub (an experiment): the workflow in .github/workflows/render-clay.yml, started and read with a fine-grained token. */
export const RENDER_REPO = 'gp-songtools/gp-producer';
export const RENDER_WORKFLOW = 'render-clay.yml';
export const RENDER_BRANCH = 'clay-renders';
const API = 'https://api.github.com';
const POLL_MS = 8000;
const FIND_TRIES = 20;
const RUN_TIMEOUT_MS = 30 * 60 * 1000;

export interface GithubRenderRequest {
  token: string;
  /** The SHOTS = [...] block, as Copy SHOTS block gives it. */
  shots: string;
  /** The scene numbers in that block: each comes back as shotN.mp4. */
  scenes: number[];
  engine?: 'WORKBENCH' | 'CYCLES';
  fast?: boolean;
  fps?: number;
  repo?: string;
  /** Called with a plain sentence about where the run is. */
  onStatus?: (message: string, runUrl?: string) => void;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  sleep?: Sleep;
  timeoutMs?: number;
  /** A short id for this run; made up when left out. */
  tag?: string;
}

const newTag = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, '').slice(0, 12);

const explain = (status: number, what: string): ApiError => {
  const msg =
    status === 401 ? 'GitHub did not accept the token. Check it in Settings.'
    : status === 403 ? `The token may not ${what}. It needs "Actions: read and write" and "Contents: read" on this repository only.`
    : status === 404 ? `GitHub could not find ${what}. Either the render workflow is not on the main branch yet (merge it first), or the token has no access to this repository.`
    : status === 422 ? 'GitHub refused the run (the render workflow is not on the main branch yet, or an input is wrong).'
    : `GitHub answered ${status} when asked to ${what}.`;
  return new ApiError(msg, status, 'github');
};

/**
 * Starts the render workflow, waits for it to finish, and returns each scene's video. The app never keeps the token anywhere but this browser.
 * A run takes about 3 to 5 minutes. Free on a public repository.
 */
export async function renderOnGithub(o: GithubRenderRequest): Promise<Map<number, Blob>> {
  const doFetch = o.fetchImpl ?? fetch;
  const wait = o.sleep ?? realSleep;
  const repo = o.repo ?? RENDER_REPO;
  const tag = o.tag ?? newTag();
  const headers = { Authorization: `Bearer ${o.token}`, 'X-GitHub-Api-Version': '2022-11-28' };
  const json = { ...headers, Accept: 'application/vnd.github+json', 'content-type': 'application/json' };
  const say = o.onStatus ?? (() => undefined);
  const net = (e: unknown) => {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError('Could not reach GitHub. Check your connection and try again.', null, 'network');
  };

  say('Asking GitHub to start the render…');
  const dispatch = await doFetch(`${API}/repos/${repo}/actions/workflows/render-clay.yml/dispatches`, {
    method: 'POST',
    headers: json,
    signal: o.signal,
    body: JSON.stringify({ ref: 'main', inputs: { tag, shots: o.shots, engine: o.engine ?? 'WORKBENCH', fast: String(o.fast ?? true), fps: String(o.fps ?? 24) } }),
  }).catch(net);
  if (dispatch.status !== 204) throw explain(dispatch.status, 'start the render workflow');

  // The dispatch answers with no run id: find the run by the tag in its title.
  let run: { id: number; html_url: string; status: string; conclusion: string | null } | undefined;
  for (let i = 0; i < FIND_TRIES && !run; i++) {
    await wait(i === 0 ? 3000 : 4000);
    const r = await doFetch(`${API}/repos/${repo}/actions/runs?event=workflow_dispatch&per_page=20`, { headers: json, signal: o.signal }).catch(net);
    if (!r.ok) throw explain(r.status, 'list the runs');
    const list = ((await r.json()) as { workflow_runs?: { id: number; display_title: string; html_url: string; status: string; conclusion: string | null }[] }).workflow_runs ?? [];
    run = list.find((w) => w.display_title.includes(tag));
  }
  if (!run) throw new ApiError('The render was requested but GitHub did not show the run. Look at the Actions tab of the repository.', null, 'no_run');
  say('The render is running on GitHub (about 3 to 5 minutes).', run.html_url);

  const deadline = Date.now() + (o.timeoutMs ?? RUN_TIMEOUT_MS);
  while (run.status !== 'completed') {
    if (Date.now() > deadline) throw new ApiError(`The render took more than 30 minutes. Look at the run: ${run.html_url}`, null, 'timeout');
    await wait(POLL_MS);
    const r = await doFetch(`${API}/repos/${repo}/actions/runs/${run.id}`, { headers: json, signal: o.signal }).catch(net);
    if (!r.ok) throw explain(r.status, 'read the run');
    run = (await r.json()) as typeof run;
    say(run!.status === 'queued' ? 'Waiting for a GitHub machine…' : 'The render is running on GitHub (about 3 to 5 minutes).', run!.html_url);
  }
  if (run.conclusion !== 'success') throw new ApiError(`The render did not finish (${run.conclusion ?? 'unknown'}). The log is here: ${run.html_url}`, null, 'run_failed');

  say('Downloading the video…');
  const out = new Map<number, Blob>();
  for (const n of o.scenes) {
    const r = await doFetch(`${API}/repos/${repo}/contents/${tag}/shot${n}.mp4?ref=${RENDER_BRANCH}`, { headers: { ...headers, Accept: 'application/vnd.github.raw+json' }, signal: o.signal }).catch(net);
    if (!r.ok) throw explain(r.status, `download shot${n}.mp4 from the ${RENDER_BRANCH} branch`);
    out.set(n, new Blob([await r.arrayBuffer()], { type: 'video/mp4' }));
  }
  return out;
}
