import { useEffect, useRef, useState } from 'react';
import { ApiError, isAbort } from '../../lib/api/errors';
import { renderOnGithub } from '../../lib/api/githubRender';
import { downloadBlob } from '../../lib/download';
import { renderShotFor, shotsBlock } from '../../lib/export/shotsBlock';
import { omniKey, useOmniStore } from '../../store/omniStore';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { Scene, Staging } from '../../types/blueprint';

const small = 'no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';

/**
 * Optional experiments: make this scene's grey video without Colab. For now one route: a GitHub machine runs the same Blender render as the
 * notebook (free on a public repository, about 3 to 5 minutes). The video then fills in the grey video of the Gemini panel below.
 */
export default function ClayPanel({ scene, draft }: { scene: Scene; draft: Staging }) {
  const projectId = useProjectStore((s) => s.project?.id) ?? '';
  const githubKey = useSettingsStore((s) => s.githubKey);
  const grey = useOmniStore((s) => s.grey.get(omniKey(projectId, scene.scene)));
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
  const [src, setSrc] = useState('');
  useEffect(() => () => { ctrl.current?.abort(); bCtrl.current?.abort(); }, []);
  useEffect(() => {
    if (!grey) return setSrc('');
    const url = URL.createObjectURL(grey);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [grey]);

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
      useOmniStore.getState().setGrey(projectId, scene.scene, new File([blob], `shot${scene.scene}.mp4`, { type: 'video/mp4' }));
      setStatus('Done. The grey video below is filled in.');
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
      useOmniStore.getState().setGrey(projectId, scene.scene, new File([blob], `shot${scene.scene}.mp4`, { type: 'video/mp4' }));
      setBStatus(`Done in ${Math.round((Date.now() - t0) / 1000)} s. The grey video below is filled in.`);
    } catch (e) {
      setBStatus('');
      if (!isAbort(e)) setBError(e instanceof Error ? e.message : String(e));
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
        {src && (
          <div className="space-y-1">
            <video src={src} controls className="w-full max-w-md rounded border border-neutral-800" aria-label="Grey video" />
            <button type="button" onClick={() => grey && downloadBlob(grey, `shot${scene.scene}.mp4`, projectId)} className={small}>Download the grey video</button>
          </div>
        )}
      </div>
    </details>
  );
}
