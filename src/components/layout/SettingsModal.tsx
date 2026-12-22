import { useEffect, useRef, useState } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { Link } from 'react-router-dom';
import { LipSyncToggle } from '../setup/LipSyncSwitch';
import { CLAUDE_MODEL_PRESETS, EFFORT_OPTIONS, type EffortSetting } from '../../lib/settings';
import * as db from '../../lib/db';
import { formatBytes, getStorageInfo, requestPersistence, type StorageInfo } from '../../lib/storage';
import { useImageStore } from '../../store/imageStore';
import { checklistHidden, useOnboardingStore } from '../../store/onboardingStore';
import { useStorageStore } from '../../store/storageStore';
import { useSettingsStore } from '../../store/settingsStore';
import GeminiModels from './GeminiModels';
import { checkRelay, checkRunpod } from '../../lib/api/runpod';
import { endpointId } from '../../lib/api/runpod';
import relayScript from '../../lib/runpodRelayWorker.js?raw';

const input = 'w-full rounded border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-sm outline-none focus:border-accent';
const label = 'block text-xs font-medium text-neutral-400 mb-1';

function KeyField({ id, text, value, onSave }: { id: string; text: string; value: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [show, setShow] = useState(false);
  useEffect(() => setDraft(value), [value]);
  return (
    <div>
      <label htmlFor={id} className={label}>{text}</label>
      <div className="flex gap-2">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => draft.trim() !== value && onSave(draft)}
          placeholder="Not set"
          autoComplete="off"
          spellCheck={false}
          className={input}
        />
        <button type="button" onClick={() => setShow((s) => !s)} className="rounded border border-neutral-700 px-2 text-xs hover:bg-neutral-800">
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
    </div>
  );
}

/** Asks RunPod, for free, whether this browser may call it with this key. */
function RunpodCheck({ runpodKey }: { runpodKey: string }) {
  const [result, setResult] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!runpodKey) return null;
  const check = async () => {
    setBusy(true);
    setResult(null);
    const r = await checkRunpod(runpodKey);
    setResult(
      r === 'ok'
        ? { text: 'RunPod answered: this browser can use Lip-sync on RunPod. Nothing was charged.' }
        : r === 'reached'
          ? { text: "RunPod answered: this browser can reach it. RunPod's shared service won't test a key for free, so the key is checked on your first run: if it is the key that works in Colab, it is fine. Nothing was charged." }
          : { text: 'This browser was not allowed to talk to RunPod. Use the Colab notebook on the Post tab instead, and tell Claude.', bad: true },
    );
    setBusy(false);
  };
  return (
    <div className="space-y-1">
      <button type="button" disabled={busy} onClick={() => void check()} className="rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:opacity-40">
        {busy ? 'Checking…' : 'Check RunPod'}
      </button>
      {result && <p role={result.bad ? 'alert' : 'status'} className={`text-xs ${result.bad ? 'text-red-300' : 'text-emerald-300'}`}>{result.text}</p>}
    </div>
  );
}

/**
 * The download relay: the user's own Cloudflare Worker that fetches RunPod's finished videos for the app, because RunPod's video
 * server refuses web pages. The script is copied from here and pasted into Cloudflare.
 */
function RunpodVideoEndpointField() {
  const id = useSettingsStore((s) => s.runpodVideoEndpoint);
  const setId = useSettingsStore((s) => s.setRunpodVideoEndpoint);
  const [draft, setDraft] = useState(id);
  useEffect(() => setDraft(id), [id]);
  const bad = !!draft.trim() && !endpointId(draft);
  return (
    <div className="space-y-1">
      <label htmlFor="runpod-video-endpoint" className={label}>
        Your InfiniteTalk endpoint ID, optional: to lip-sync a scene&rsquo;s generated video and keep its camera move (RunPod&rsquo;s ready-made service only animates a still)
      </label>
      <input
        id="runpod-video-endpoint"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => setId(draft)}
        placeholder="the ID from your endpoint's page on RunPod, or its address"
        autoComplete="off"
        spellCheck={false}
        className={input}
      />
      {bad && <p role="alert" className="text-xs text-red-300">That doesn&rsquo;t look like an endpoint ID (letters and numbers, from the endpoint&rsquo;s page on RunPod).</p>}
      <p className="text-xs text-neutral-500">
        Set up once on RunPod: Serverless, New Endpoint, from the Hub, <strong>Infinitetalk_Runpod_hub</strong> (by wlsdml1114). Pick the version <strong>infinitetalk_v2.1_blackwell</strong> (the skyreels versions take a still only) and only the <strong>32 GB PRO</strong> GPU (it crashes on 24 GB cards), with 0 idle workers so it costs nothing at rest. Then copy its ID here. It uses your RunPod key above and is billed per GPU second; the first run after a rest takes several minutes while a GPU starts.
      </p>
    </div>
  );
}

function RunpodRelayField() {
  const relay = useSettingsStore((s) => s.runpodRelay);
  const setRelay = useSettingsStore((s) => s.setRunpodRelay);
  const [draft, setDraft] = useState(relay);
  const [result, setResult] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(relay), [relay]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(relayScript);
      setResult({ text: 'Copied the relay script. Paste it into a new Cloudflare Worker (steps in Help, Lip-sync on RunPod).' });
    } catch {
      setResult({ text: 'The browser would not copy it. The script is in Help, Lip-sync on RunPod.', bad: true });
    }
  };
  const check = async () => {
    setBusy(true);
    setResult(null);
    const r = await checkRelay(draft);
    setResult(
      r === 'ok'
        ? { text: 'Your relay answered: finished RunPod videos will now come into the app by themselves.' }
        : r === 'address'
          ? { text: 'Use the Worker\'s workers.dev address, starting with https:// (for example https://gp-runpod-relay.yourname.workers.dev).', bad: true }
          : r === 'wrong'
            ? { text: 'Something answered at that address, but not the GP Producer relay. Paste the relay script into the Worker and deploy it again.', bad: true }
            : { text: 'The relay could not be reached. Check the address, and that the Worker is deployed.', bad: true },
    );
    setBusy(false);
  };
  return (
    <div className="space-y-1">
      <label htmlFor="runpod-relay" className={label}>RunPod download relay, optional: your Cloudflare Worker's address, so finished videos come into the app by themselves</label>
      <input
        id="runpod-relay"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => draft.trim() !== relay && setRelay(draft)}
        placeholder="https://gp-runpod-relay.yourname.workers.dev"
        autoComplete="off"
        spellCheck={false}
        className={input}
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void copy()} className="rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800">
          Copy the relay script
        </button>
        <button type="button" disabled={busy || !draft.trim()} onClick={() => void check()} className="rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:opacity-40">
          {busy ? 'Checking…' : 'Check relay'}
        </button>
      </div>
      {result && <p role={result.bad ? 'alert' : 'status'} className={`text-xs ${result.bad ? 'text-red-300' : 'text-emerald-300'}`}>{result.text}</p>}
    </div>
  );
}

export default function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { anthropicKey, geminiKey, githubKey, runpodKey, falKey, settings, persistent, setAnthropicKey, setGeminiKey, setGithubKey, setRunpodKey, setFalKey, updateSettings, forgetKeys } =
    useSettingsStore();
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const onboardingHidden = useOnboardingStore((s) => checklistHidden(s));
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open);
  const [older, setOlder] = useState<{ ids: string[]; count: number; bytes: number } | null>(null);
  const [freed, setFreed] = useState<string | null>(null);
  const isPreset = CLAUDE_MODEL_PRESETS.some((p) => p.id === settings.claudeModel);
  const [customClaude, setCustomClaude] = useState(!isPreset);

  useEffect(() => {
    if (!open) return;
    void getStorageInfo().then(setStorage);
    setFreed(null);
    void db.olderImageVersions().then(setOlder).catch(() => setOlder(null));
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="my-8 w-full max-w-xl rounded-lg border border-neutral-700 bg-neutral-900 p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="settings-title" className="text-lg font-semibold">Settings</h2>

        <section className="mt-4 space-y-2 rounded border border-neutral-700 p-3">
          <h3 className="text-sm font-semibold">Lip syncing</h3>
          <LipSyncToggle />
        </section>

        <p className="mt-3 rounded border border-amber-700/50 bg-amber-950/40 p-3 text-sm text-amber-200">
          Keys are stored in this browser's <code>localStorage</code> in plain text and are sent only to Anthropic, Google, and (the RunPod and fal keys) RunPod and fal.
          On GitHub Pages that storage is shared with every other site on the same <code>github.io</code> origin. Never commit keys.{' '}
          <Link to="/help/keys-privacy-and-safety" onClick={onClose} className="underline">Read the safety notes</Link>.
        </p>
        {!persistent && (
          <p className="mt-2 rounded border border-red-700/50 bg-red-950/40 p-3 text-sm text-red-200">
            Browser storage is blocked here. Keys will be kept in memory for this tab only and will be lost on reload.
          </p>
        )}


        <section className="mt-5 space-y-3">
          <h3 className="text-sm font-semibold">API keys</h3>
          <KeyField id="anthropic-key" text="Anthropic API key" value={anthropicKey} onSave={setAnthropicKey} />
          <KeyField id="gemini-key" text="Gemini API key" value={geminiKey} onSave={setGeminiKey} />
          <KeyField id="runpod-key" text="RunPod API key, optional: for Lip-sync on RunPod (about $0.25 a scene)" value={runpodKey} onSave={setRunpodKey} />
          <RunpodCheck runpodKey={runpodKey} />
          <RunpodRelayField />
          <RunpodVideoEndpointField />
          <KeyField id="fal-key" text="fal API key, optional: for making scenes with Muse Video 2, HappyWan or H3 lip sync (about $0.40 to $0.80 for 10 seconds)" value={falKey} onSave={setFalKey} />
          <KeyField id="github-key" text="GitHub token, optional: only for making the grey video on GitHub" value={githubKey} onSave={setGithubKey} />
          <p className="text-xs text-neutral-400">
            Make a fine-grained token for this one repository with only <strong>Actions: read and write</strong> and <strong>Contents: read</strong>. It stays in this browser and goes only to GitHub.
          </p>
          <button
            type="button"
            onClick={() => window.confirm('Remove the API keys (Anthropic, Gemini, RunPod, fal) and the GitHub token from this browser?') && forgetKeys()}
            className="rounded border border-red-800 px-3 py-1 text-xs text-red-300 hover:bg-red-950"
          >
            Forget keys
          </button>
        </section>

        <section className="mt-6 space-y-3">
          <h3 className="text-sm font-semibold">Claude (Co-Director)</h3>
          <div>
            <label htmlFor="claude-model" className={label}>Model</label>
            <select
              id="claude-model"
              className={input}
              value={customClaude ? '__custom' : settings.claudeModel}
              onChange={(e) => {
                if (e.target.value === '__custom') setCustomClaude(true);
                else {
                  setCustomClaude(false);
                  updateSettings({ claudeModel: e.target.value });
                }
              }}
            >
              {CLAUDE_MODEL_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              <option value="__custom">Custom model ID…</option>
            </select>
            {customClaude && (
              <input
                aria-label="Custom Claude model ID"
                className={`${input} mt-2`}
                defaultValue={isPreset ? '' : settings.claudeModel}
                placeholder="model id"
                onBlur={(e) => e.target.value.trim() && updateSettings({ claudeModel: e.target.value })}
              />
            )}
          </div>
          <div>
            <label htmlFor="claude-effort" className={label}>Reasoning effort</label>
            <select
              id="claude-effort"
              className={input}
              value={settings.claudeEffort}
              onChange={(e) => updateSettings({ claudeEffort: e.target.value as EffortSetting })}
            >
              {EFFORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <p className="mt-1 text-xs text-neutral-500">
              Lower effort is cheaper and faster, because Claude's reasoning bills as output. It may be less careful with the timestamp
              arithmetic. "Model default" sends nothing. Not every model accepts every level.
            </p>
          </div>
        </section>


        <GeminiModels />

        <section className="mt-6 space-y-2">
          <h3 className="text-sm font-semibold">Storage</h3>
          <p className="text-sm text-neutral-400">
            {storage?.usage !== undefined && storage.quota !== undefined
              ? `${formatBytes(storage.usage)} used of about ${formatBytes(storage.quota)}. `
              : ''}
            {storage?.persisted === true && 'Persistent storage granted: the browser will not evict your projects.'}
            {storage?.persisted === false && 'Not persistent: the browser may evict projects under disk pressure.'}
            {storage?.persisted === null && 'Storage status unavailable.'}
          </p>
          {older && older.count > 0 && (
            <div className="rounded border border-neutral-800 p-2" data-older-versions>
              <p className="text-sm text-neutral-300">
                <strong>{older.count}</strong> older image version{older.count === 1 ? '' : 's'} ({formatBytes(older.bytes)}) across all your projects. These are the "Earlier versions" you can switch back to. The current image of every anchor, character sheet and storyboard frame is kept.
              </p>
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm(`Delete ${older.count} older image versions (${formatBytes(older.bytes)})? You won't be able to switch back to them. Current images are kept.`)) return;
                  await db.deleteImages(older.ids);
                  const id = useImageStore.getState().projectId;
                  if (id) await useImageStore.getState().load(id);
                  setFreed(`Freed about ${formatBytes(older.bytes)}.`);
                  setOlder({ ids: [], count: 0, bytes: 0 });
                  setStorage(await getStorageInfo());
                  void useStorageStore.getState().refresh();
                }}
                className="mt-2 rounded border border-neutral-700 px-3 py-1 text-xs hover:bg-neutral-800"
              >
                Delete older versions
              </button>
            </div>
          )}
          {freed && <p role="status" className="text-sm text-emerald-300">{freed}</p>}
          {storage?.persisted === false && (
            <button
              type="button"
              onClick={async () => { await requestPersistence(); setStorage(await getStorageInfo()); }}
              className="rounded border border-neutral-700 px-3 py-1 text-xs hover:bg-neutral-800"
            >
              Request persistent storage
            </button>
          )}
        </section>

        <section className="mt-6 space-y-2">
          <h3 className="text-sm font-semibold">Getting started</h3>
          <p className="text-sm text-neutral-400">
            {onboardingHidden
              ? 'The getting-started checklist is for the first time you use the app, so it is hidden now.'
              : 'The getting-started checklist is showing on the project list and the Setup tab.'}
          </p>
          <button type="button" onClick={() => useOnboardingStore.getState().restart()} className="rounded border border-neutral-700 px-3 py-1 text-xs hover:bg-neutral-800">
            {onboardingHidden ? 'Show the getting-started checklist again' : 'Start the checklist over'}
          </button>
          <p className="text-xs text-neutral-500">Either way it starts again from the beginning: you add your key if needed, make a new project, and work through the steps with it.</p>
        </section>

        <div className="mt-6 text-right">
          <button onClick={onClose} className="rounded bg-neutral-100 px-3 py-1.5 text-sm font-medium text-neutral-900">Done</button>
        </div>
      </div>
    </div>
  );
}
