import { useEffect, useRef, useState } from 'react';
import { ApiError, isAbort } from '../../lib/api/errors';
import { renderOnGithub } from '../../lib/api/githubRender';
import { downloadBlob } from '../../lib/download';
import { renderShotFor, shotsBlock } from '../../lib/export/shotsBlock';
import { CLAY_LABEL, clayKey, useClayStore } from '../../store/clayStore';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { ClayRecord } from '../../lib/db';
import type { Scene, Staging } from '../../types/blueprint';

const small = 'no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';

/**
 * Optional experiments: make this scene's grey video without Colab. For now one route: a GitHub machine runs the same Blender render as the
 * notebook (free on a public repository, about 3 to 5 minutes). The video then fills in the grey video of the Gemini panel below.
 */
export default function ClayPanel({ scene, draft }: { scene: Scene; draft: Staging }) {
  const projectId = useProjectStore((s) => s.project?.id) ?? '';
  const githubKey = useSettingsStore((s) => s.githubKey);
  const saved = useClayStore((s) => s.saved.get(clayKey(projectId, scene.scene))) ?? [];
  const using = useClayStore((s) => s.using.get(clayKey(projectId, scene.scene)));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [runUrl, setRunUrl] = useState('');
  const [error, setError] = useState('');
  const [fast, setFast] = useState(true);
  const ctrl = useRef<AbortController | null>(null);
  const [bBusy, setBBusy] = useState(false);
  const [bStatus, setBStatus] = useState('');
  const [bError, setBError] = useState('');
  const bCtrl = useRef<AbortController | null>(null);
  useEffect(() => () => { ctrl.current?.abort(); bCtrl.current?.abort(); }, []);
  useEffect(() => {
    if (projectId) void useClayStore.getState().load(projectId, scene.scene);
  }, [projectId, scene.scene]);

  const shots = shotsBlock([{ ...scene, staging: { ...draft, enabled: true } }]);

  const run = async () => {
    if (busy || !shots) return;
    setBusy(true);
    setError('');
    setRunUrl('');
    const c = new AbortController();
    ctrl.current = c;
    try {
      const videos = await renderOnGithub({ token: githubKey, shots, scenes: [scene.scene], fast, signal: c.signal, onStatus: (m, u) => { setStatus(m); if (u) setRunUrl(u); } });
      const blob = videos.get(scene.scene)!;
      await useClayStore.getState().save(projectId, scene.scene, 'github', blob);
      setStatus('Done. It is saved below and now used for Gemini.');
    } catch (e) {
      setStatus('');
      if (!isAbort(e)) setError(e instanceof ApiError ? e.message : `Something went wrong: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      ctrl.current = null;
      setBusy(false);
    }
  };

  const runHere = async () => {
    if (bBusy) return;
    setBBusy(true);
    setBError('');
    setBStatus('Starting…');
    const c = new AbortController();
    bCtrl.current = c;
    const t0 = Date.now();
    try {
      const { renderInBrowser } = await import('../../lib/clay/renderInBrowser');
      const blob = await renderInBrowser(renderShotFor(scene, { ...draft, enabled: true }), { fast, signal: c.signal, onProgress: (d, n) => setBStatus(`Drawing frame ${d} of ${n}…`) });
      await useClayStore.getState().save(projectId, scene.scene, 'browser', blob);
      setBStatus(`Done in ${Math.round((Date.now() - t0) / 1000)} s. It is saved below and now used for Gemini.`);
    } catch (e) {
      setBStatus('');
      if (!isAbort(e)) setBError(staleMessage(e) ?? (e instanceof Error ? e.message : String(e)));
    } finally {
      bCtrl.current = null;
      setBBusy(false);
    }
  };

  return (
    <details className="rounded border border-neutral-800 p-2">
      <summary className="cursor-pointer text-xs font-medium text-neutral-200">Experiment: make the grey video here instead of in Colab</summary>
      <div className="mt-2 space-y-2 text-xs text-neutral-300">
        <p>
          <strong>In this browser:</strong> this tab draws the scene itself (the same set, camera path and figures, grey shading copied from Blender's Workbench) and makes the MP4. No account, no key, no waiting for a server; it takes seconds to about a minute and keeps this tab busy. The picture is close to the Blender one but not identical, so look at it before you spend a generation.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={bBusy} onClick={() => void runHere()} className={`${small} border-accent text-accent`}>{bBusy ? 'Drawing…' : 'Render in this browser'}</button>
          {bBusy && <button type="button" onClick={() => bCtrl.current?.abort()} className={small}>Stop</button>}
        </div>
        {bStatus && <p role="status">{bStatus}</p>}
        {bError && <p role="alert" className="rounded border border-red-800/60 bg-red-950/30 p-2 text-red-200">{bError}</p>}
        <p>
          <strong>On GitHub:</strong> a GitHub machine runs the same Blender render as the notebook with this scene's numbers (the Workbench engine, no GPU), then the video appears here. About 3 to 5 minutes, free on a public repository. It needs the GitHub token in Settings and the render workflow merged into the main branch. Check the map and the numbers first: the render uses what is shown now.
        </p>
        {!githubKey && <p role="note" className="text-amber-200">Add a GitHub token in Settings first (only Actions and Contents access, this repository only).</p>}
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={fast} onChange={(e) => setFast(e.target.checked)} />
          Small and quick (960×540). Untick for 1280×720. (Both routes.)
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy || !githubKey || !shots} onClick={() => void run()} className={`${small} border-accent text-accent`}>
            {busy ? 'Rendering on GitHub…' : 'Render on GitHub'}
          </button>
          {busy && <button type="button" onClick={() => ctrl.current?.abort()} className={small}>Stop waiting</button>}
          {runUrl && <a href={runUrl} target="_blank" rel="noreferrer" className="text-accent underline">See the run on GitHub</a>}
        </div>
        {status && <p role="status">{status}</p>}
        {error && <p role="alert" className="rounded border border-red-800/60 bg-red-950/30 p-2 text-red-200">{error}</p>}
        {saved.length > 0 && (
          <div className="space-y-2">
            <p className="font-medium text-neutral-200">Grey videos kept for this scene (they stay until you delete them)</p>
            {saved.map((r) => (
              <SavedClay key={r.source} record={r} used={using === r.source} onUse={() => void useClayStore.getState().use(projectId, scene.scene, r.source)} onDelete={() => void useClayStore.getState().remove(projectId, scene.scene, r.source)} onDownload={() => downloadBlob(r.blob, r.name, projectId)} />
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

function SavedClay({ record, used, onUse, onDelete, onDownload }: { record: ClayRecord; used: boolean; onUse: () => void; onDelete: () => void; onDownload: () => void }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    const url = URL.createObjectURL(record.blob);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [record.blob]);
  return (
    <div className="space-y-1 rounded border border-neutral-800 p-2">
      <p>
        {CLAY_LABEL[record.source]}, {new Date(record.createdAt).toLocaleString()}, {(record.blob.size / 1_048_576).toFixed(1)} MB.{' '}
        {used && <strong className="text-accent">Used for Gemini.</strong>}
      </p>
      {src && <video src={src} controls className="w-full max-w-md rounded border border-neutral-800" aria-label={`Grey video: ${CLAY_LABEL[record.source]}`} />}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={used} onClick={onUse} className={small}>Use this one for Gemini</button>
        <button type="button" onClick={onDownload} className={small}>Download</button>
        <button type="button" onClick={onDelete} className={small}>Delete</button>
      </div>
    </div>
  );
}

/** A page left open across an update asks for a file that no longer exists: say so plainly. */
export function staleMessage(e: unknown): string | null {
  const m = e instanceof Error ? e.message : String(e);
  return /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(m)
    ? 'This page was opened before the app was updated, so it can no longer load the renderer. Reload it with Ctrl+Shift+R and try again. Your scene and your kept videos are saved.'
    : null;
}
