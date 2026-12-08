import { useSettingsStore } from '../../store/settingsStore';
import { useEffect, useRef, useState } from 'react';
import { downloadAllFromFlow, FLOW_GAP_MS, FlowError, flowConnected, flowFilename, runFlowQueue, type DownloadAllResult, type QueueEvent } from '../../lib/flowBridge';
import { balanceCheck, creditsForScenes, FLOW_PRICING } from '../../lib/flowCredits';
import { buildHelperZip, HELPER_FOLDER } from '../../lib/helperZip';
import { downloadBlob } from '../../lib/download';
import { MIN_HELPER_VERSION, olderThan, saveClip, thumbToken } from '../../lib/helperExt';
import { useFlowStore } from '../../store/flowStore';
import { flowPromptFor } from '../../lib/flowPrompt';
import { buildFileTag } from '../../lib/ledger/fileTag';
import type { Scene } from '../../types/blueprint';

const btn = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent';
type Row = { state: 'waiting' | 'sending' | 'done' | 'failed' | 'skipped'; note?: string; saveFailed?: boolean };

/** Optional: with the Flow to Agent extension, sends every scene's base prompt to Google Flow, one at a time. */
export default function FlowQueueCard({ scenes }: { scenes: Scene[] }) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [running, setRunning] = useState(false);
  const [rows, setRows] = useState<Map<number, Row>>(new Map());
  const [summary, setSummary] = useState('');
  const abort = useRef<AbortController | null>(null);
  // Downloading from Flow upscales the clips, so it is opt-in and starts off every time the page opens.
  const [upscaleOk, setUpscaleOk] = useState(false);
  const [dl, setDl] = useState<{ busy: boolean; result?: DownloadAllResult; error?: string }>({ busy: false });
  useEffect(() => () => abort.current?.abort(), []);

  // Scenes that start from a Blender reference video are generated from that video, not from text, so they are not sent here.
  const todo = scenes.filter((s) => !s.checklist?.baseGenerated && s.base_prompt.trim() && !s.staging?.enabled);
  // The balance can't be read from Flow, so the user types it. Remembered in this browser only, as a convenience.
  const [balance, setBalance] = useState(() => {
    try {
      return localStorage.getItem('gp.flowBalance') ?? '';
    } catch {
      return '';
    }
  });
  const changeBalance = (v: string) => {
    setBalance(v);
    try {
      localStorage.setItem('gp.flowBalance', v);
    } catch {
      /* not remembered: fine */
    }
  };
  const estimate = creditsForScenes(todo);
  const balanceNote = balanceCheck(estimate, balance);
  const helper = useFlowStore((s) => s.helper);
  const helperVer = useFlowStore((s) => s.helperVersion);
  const autoSave = useFlowStore((s) => s.autoSave);
  useEffect(() => {
    void useFlowStore.getState().refreshHelper();
  }, []);
  const check = async () => {
    setConnected(null);
    void useFlowStore.getState().refreshHelper();
    setConnected(await flowConnected());
  };

  const download = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setDl({ busy: true });
    try {
      setDl({ busy: false, result: await downloadAllFromFlow({ consentedToUpscale: upscaleOk, signal: ctrl.signal }) });
    } catch (e) {
      setDl({ busy: false, error: e instanceof FlowError ? e.message : 'The download failed.' });
    }
  };

  const start = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setSummary('');
    setRunning(true);
    if (!(await flowConnected(ctrl.signal))) {
      setConnected(false);
      setRunning(false);
      return;
    }
    setConnected(true);
    setRows(new Map(todo.map((s) => [s.scene, { state: 'waiting' } as Row])));
    const setRow = (id: number, row: Row) => setRows((m) => new Map(m).set(id, row));
    const startedAt = new Map<number, number>();
    const onEvent = (e: QueueEvent) => {
      if (e.state === 'failed') return setRow(e.id, { state: 'failed', note: e.error.message });
      if (e.state === 'sending') {
        startedAt.set(e.id, Date.now());
        return setRow(e.id, { state: 'sending' });
      }
      setRow(e.id, { state: 'done', note: e.result.message });
      const doneScene = todo.find((s) => s.scene === e.id);
      const thumb = thumbToken(e.result.mediaUrl);
      if (doneScene && thumb) useFlowStore.getState().setThumb(buildFileTag(doneScene), thumb);
      const { helper: h, autoSave: auto } = useFlowStore.getState();
      const scene = todo.find((s) => s.scene === e.id);
      if (h === 'ready' && auto && scene) {
        // Saved in the background, so the next scene isn't held up while a clip downloads.
        void saveClip(buildFileTag(scene), { since: startedAt.get(e.id) ?? Date.now() - 60_000, seconds: scene.base_sec, thumb }).then((o) => setRow(e.id, { state: 'done', note: o.text, saveFailed: !o.ok }));
      }
    };
    const r = await runFlowQueue(todo.map((s) => ({ id: s.scene, prompt: flowPromptFor(s, useSettingsStore.getState().settings.lipSync), filename: flowFilename(buildFileTag(s)) })), onEvent, { signal: ctrl.signal });
    setSummary(`${r.sent} sent, ${r.failed} failed${r.stoppedEarly ? ', stopped early' : ''}. Check each clip in Flow, then tick the checklists.`);
    setRunning(false);
  };

  return (
    <section aria-labelledby="flow-queue" className="no-print mb-4 rounded-lg border border-neutral-800 bg-neutral-900/50 p-3 text-sm">
      <h2 id="flow-queue" className="font-semibold text-neutral-100">Send to Google Flow <span className="ml-1 text-xs font-normal text-neutral-400">optional</span></h2>
      <p className="mt-1 text-xs text-neutral-400">
        With the Chrome extension <a href="https://chromewebstore.google.com/detail/flow-to-agent-%E2%80%94-ai-bridge/jialboajnlakejplgommfghiafoniaib" target="_blank" rel="noopener noreferrer" className="underline hover:text-neutral-200">Flow to Agent — AI Bridge for Google Flow</a> and its local bridge running, and a Google Flow project tab open (setup is in Help), the app can send each scene's base prompt to Flow for you, one at a time ({FLOW_GAP_MS / 1000} s apart), each with its clip length stated, because Flow otherwise makes the shortest clip it can. Only the prompt text and the file name go to the extension on your own computer. Extension prompts and reference anchors are still done by hand. Without the extension, copy the prompts as usual.
      </p>
      <p className="mt-2 text-xs text-neutral-300" data-testid="flow-credits">
        Estimated cost: about {estimate} credits for {todo.length} scene{todo.length === 1 ? '' : 's'} ({FLOW_PRICING.label}, base clips only; extensions aren't counted).
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
        <label className="flex items-center gap-1.5 text-neutral-300">
          Credits you have in Flow
          <input type="number" min={0} inputMode="numeric" value={balance} onChange={(e) => changeBalance(e.target.value)} aria-describedby="flow-balance-note" className="w-24 rounded border border-neutral-700 bg-neutral-950 px-1.5 py-0.5 text-neutral-100" />
        </label>
        <span className="text-neutral-500">(read it in Flow: the app can't see your account)</span>
      </div>
      <p id="flow-balance-note" role="status" className={`mt-0.5 text-xs ${balanceNote.state === 'short' ? 'text-amber-300' : 'text-neutral-300'}`} data-testid="flow-balance">{balanceNote.text}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className={btn} onClick={check} disabled={running}>Check connection</button>
        {running ? (
          <button type="button" className={btn} onClick={() => abort.current?.abort()}>Stop</button>
        ) : (
          <button type="button" className={btn} onClick={start} disabled={todo.length === 0}>Send {todo.length} scene{todo.length === 1 ? '' : 's'} to Flow</button>
        )}
        <span role="status" className="text-xs text-neutral-300">
          {connected === null && !running ? '' : connected === true ? 'Connected to Flow.' : connected === false ? FLOW_HELP : ''}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-neutral-500">Scenes with "Base clip generated" ticked are skipped. Keep the Flow tab visible while it runs.</p>
      {rows.size > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs">
          {todo.map((s) => {
            const r = rows.get(s.scene);
            return r ? (
              <li key={s.scene} className={r.state === 'failed' || r.saveFailed ? 'text-red-300' : 'text-neutral-300'}>
                Scene {String(s.scene).padStart(2, '0')} · {s.section}: {LABEL[r.state]}{(r.state === 'failed' || (r.state === 'done' && autoSave && helper === 'ready')) && r.note ? ` ${r.note}` : ''}
              </li>
            ) : null;
          })}
        </ul>
      )}
      <p role="status" className="mt-1 text-xs text-neutral-300">{summary}</p>

      <div className="mt-3 border-t border-neutral-800 pt-2" data-testid="helper-panel">
        <h3 className="text-xs font-semibold text-neutral-200">Save each finished clip to your computer</h3>
        {helper === 'ready' && helperVer && olderThan(helperVer, MIN_HELPER_VERSION) ? (
          <p className="mt-0.5 text-xs text-amber-300">
            The download helper is out of date (version {helperVer}; this app needs {MIN_HELPER_VERSION} or newer).{' '}
            <button type="button" className="underline hover:text-amber-100" onClick={async () => downloadBlob(await buildHelperZip(), `${HELPER_FOLDER}.zip`)}>Download the new helper (.zip)</button>
            , replace the files in your helper folder, and click the circular arrow on its card at chrome://extensions. Then click Check connection.
          </p>
        ) : helper === 'ready' ? (
          <label className="mt-1 flex items-start gap-2 text-xs text-neutral-200">
            <input type="checkbox" checked={autoSave} onChange={(e) => useFlowStore.getState().setAutoSave(e.target.checked)} className="mt-0.5" />
            <span>Save each clip to Downloads/GP Producer when it finishes, named after the scene. Download helper {helperVer} is installed. It previews each finished clip in the Flow tab for you and saves it, so keep that tab open and visible. No upscale, no credits.</span>
          </label>
        ) : (
          <p className="mt-0.5 text-xs text-neutral-400">
            {helper === 'unknown' ? 'Looking for the download helper…' : "The download helper extension isn't installed, so clips stay in Flow."} It is a small Chrome extension that watches the Flow tab for each new clip and saves it to Downloads/GP Producer, named after the scene, without upscaling.{' '}
            <button type="button" className="underline hover:text-neutral-200" onClick={async () => downloadBlob(await buildHelperZip(), `${HELPER_FOLDER}.zip`)}>Download the helper (.zip)</button>
            {' '}then follow the steps in README.txt inside it, or see Help → <em>Producing a scene in Google Flow</em>. After installing, click Check connection.
          </p>
        )}
      </div>

      <div className="mt-3 border-t border-neutral-800 pt-2">
        <h3 className="text-xs font-semibold text-neutral-200">Download all clips with the Flow extension (upscales)</h3>
        <p className="mt-0.5 text-xs text-neutral-400">
          The extension's batch download always picks the highest resolution (1080p for video) and saves each clip to your browser's download folder. That is an <strong>upscale</strong>, so Flow may charge credits for it. The app can't choose another resolution, see the files or move them. You can also download clips yourself from the extension's panel or from Flow.
        </p>
        <label className="mt-1 flex items-start gap-2 text-xs text-neutral-200">
          <input type="checkbox" checked={upscaleOk} onChange={(e) => setUpscaleOk(e.target.checked)} className="mt-0.5" />
          <span>I understand this upscales every clip in the Flow project and may use credits.</span>
        </label>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {dl.busy ? (
            <button type="button" className={btn} onClick={() => abort.current?.abort()}>Stop waiting</button>
          ) : (
            <button type="button" className={btn} onClick={download} disabled={!upscaleOk || running}>Download all clips from Flow (upscaled)</button>
          )}
        </div>
        <div role="status" className="mt-1 text-xs text-neutral-300">
          {dl.busy && 'Downloading… this can take a while. Keep the Flow tab open.'}
          {dl.error && <span className="text-red-300">{dl.error}</span>}
          {dl.result && (
            <>
              <p>{dl.result.files.length} of {dl.result.total} downloaded.</p>
              <ul className="mt-0.5 space-y-0.5">{dl.result.files.map((f) => <li key={f.filename}>{f.savedTo || f.filename}{f.resolution ? ` (${f.resolution})` : ''}</li>)}</ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

const FLOW_HELP = "Can't reach the Flow to Agent extension. Open Chrome with the extension active and a Google Flow project tab open. Chrome may also ask once to allow access to devices on your local network.";
const LABEL: Record<Row['state'], string> = { waiting: 'waiting', sending: 'sending…', done: 'sent ✓', failed: 'failed.', skipped: 'skipped' };
