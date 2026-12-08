import { useEffect, useRef, useState } from 'react';
import { ApiError, isAbort } from '../../lib/api/errors';
import { fetchOmniResult, generateOmni, OMNI_MAX_SEC, OMNI_MIN_SEC, OMNI_RESOLUTIONS, omniCost, type OmniResolution } from '../../lib/api/omni';
import { autoPick, pickOptions } from '../../lib/blueprintImages';
import { latestImages } from '../../lib/db';
import { downloadBlob } from '../../lib/download';
import { lastFrame, trimExact, videoSeconds } from '../../lib/lastFrame';
import { imageRefs, withContinuity, type ImageNaming } from '../../lib/referencePrompt';
import { refusalHelp, riskyWords, saferWords } from '../../lib/filterWords';
import { deleteResult, listResults, putResult, type ResultRecord } from '../../lib/db';
import { takeAsClip } from '../../lib/keptClips';
import { newResult, VERDICTS } from '../../lib/resultsLog';
import { CLAY_LABEL, clayKey, useClayStore } from '../../store/clayStore';
import { omniKey, useOmniStore } from '../../store/omniStore';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { Generation, RenderResult, Scene, Staging } from '../../types/blueprint';
import type { ImageOwner, ImageRecord } from '../../types/project';

const field = 'w-full rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500';
const small = 'no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
const money = (n: number) => `$${n.toFixed(2)}`;

/**
 * Optional: send this scene's grey video, its images and its prompt to Gemini Omni (video editing) from the browser, with the Gemini key
 * already in Settings, instead of pasting the prompt into Flow. A draft at 360p costs about 18 cents for 8 seconds. Nothing is sent
 * until you click, and each click shows what it costs first. The video is never stored in the project, only the facts about it.
 */
export default function OmniPanel({ scene, draft, prompt, footer, style, naming, onChange }: { scene: Scene; draft: Staging; prompt: string; footer: string; style: string; naming: ImageNaming; onChange: (next: Staging, saveNow?: boolean) => void }) {
  const projectId = useProjectStore((s) => s.project?.id) ?? '';
  const geminiKey = useSettingsStore((s) => s.geminiKey);
  const keptClays = useClayStore((s) => s.saved.get(clayKey(projectId, scene.scene))) ?? [];
  const keptUse = useClayStore((s) => s.using.get(clayKey(projectId, scene.scene)));
  const grey = useOmniStore((s) => s.grey.get(omniKey(projectId, scene.scene)));
  const files = useOmniStore((s) => s.images);
  const out = useOmniStore((s) => s.outputs.get(omniKey(projectId, scene.scene)));
  const store = useOmniStore.getState;
  // Every video made here is kept in this browser (before, a refresh lost them all). The newest comes back after a reload.
  const [kept, setKept] = useState<ResultRecord[]>([]);
  const reloadKept = async (showNewest = false) => {
    try {
      const list = await listResults(projectId, scene.scene);
      setKept(list);
      if (showNewest && list[0] && !store().outputs.get(omniKey(projectId, scene.scene))) store().setOutput(projectId, scene.scene, { video: list[0].blob, interactionId: list[0].id, generation: list[0].generation });
    } catch {
      // Storage unavailable (a private window): results then only live in this tab.
    }
  };
  useEffect(() => {
    if (projectId) void reloadKept(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, scene.scene]);
  // Generations made before videos were kept: their ids are saved on the scene, and Google may still have them.
  const lost = (draft.generations ?? []).filter((g) => !kept.some((r) => r.id === g.interaction));
  const [recovering, setRecovering] = useState('');
  const recover = async () => {
    if (!geminiKey) return;
    let got = 0;
    const gone: string[] = [];
    for (const [i, g] of lost.entries()) {
      setRecovering(`Asking Google for ${i + 1} of ${lost.length}…`);
      try {
        const blob = await fetchOmniResult(geminiKey, g.interaction);
        await putResult({ id: g.interaction, projectId, scene: scene.scene, blob, generation: g, createdAt: Date.parse(g.at) || Date.now() });
        got++;
      } catch (e) {
        gone.push(`${new Date(g.at).toLocaleString()}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    await reloadKept(true);
    setRecovering(`${got} of ${lost.length} brought back.${gone.length ? ` Google no longer has the rest (${gone.join('; ')}).` : ''}`);
  };
  // A video made somewhere else (Flow, the Gemini app, or one downloaded earlier), kept with this scene's takes.
  const [adding, setAdding] = useState('');
  const addOwn = async (file: File) => {
    setAdding('Adding…');
    try {
      const secs = await videoSeconds(file).catch(() => 0);
      const at = new Date().toISOString();
      const id = `upload-${Date.now()}`;
      const g: Generation = { interaction: id, at, resolution: '720p', seconds: secs > 0 ? Math.round(secs * 10) / 10 : seconds, cost: 0, uploaded: file.name };
      await putResult({ id, projectId, scene: scene.scene, blob: file, generation: g, createdAt: Date.now() });
      store().setOutput(projectId, scene.scene, { video: file, interactionId: id, generation: g });
      await asClip(file);
      void lastFrame(file).then((f) => store().setFrame(projectId, scene.scene, f)).catch(() => undefined);
      await reloadKept();
      setAdding(`Added ${file.name}. It is shown below, kept with this scene's videos, and is now this scene's clip for Save clips to Drive.`);
    } catch (e) {
      setAdding(`Could not add it: ${e instanceof Error ? e.message : String(e)}. Storage may be full or unavailable (a private window).`);
    }
  };
  const refetch = async (r: ResultRecord) => {
    if (!geminiKey) return;
    setRecovering('Asking Google for it again…');
    try {
      const blob = await fetchOmniResult(geminiKey, r.id);
      await putResult({ ...r, blob });
      await reloadKept();
      if (store().outputs.get(omniKey(projectId, scene.scene))?.interactionId === r.id) store().setOutput(projectId, scene.scene, { video: blob, interactionId: r.id, generation: r.generation });
      setRecovering('Replaced with the copy Google has.');
    } catch (e) {
      setRecovering(`Could not get it again: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  // The newest video becomes the scene's clip for Save clips to Drive (another kept one can be chosen in the list).
  const asClip = (blob: Blob) => takeAsClip(projectId, useProjectStore.getState().scenes.find((x) => x.scene === scene.scene) ?? scene, blob).catch(() => undefined);
  const keep = (video: Blob, interactionId: string, generation: Generation) =>
    void putResult({ id: interactionId, projectId, scene: scene.scene, blob: video, generation, createdAt: Date.parse(generation.at) || Date.now() })
      .then(() => Promise.all([reloadKept(), asClip(video)]))
      .catch(() => undefined);
  const anchors = useProjectStore((s) => s.anchors);
  const allScenes = useProjectStore((s) => s.scenes);
  const prev = [...allScenes].filter((x) => x.scene < scene.scene).sort((a, b) => b.scene - a.scene)[0];
  const prevFrame = useOmniStore((s) => (prev ? s.frames.get(omniKey(projectId, prev.scene)) : undefined));
  const [useFrame, setUseFrame] = useState(false);
  const [library, setLibrary] = useState<Map<ImageOwner, ImageRecord>>(new Map());
  useEffect(() => {
    let live = true;
    if (projectId) void latestImages(projectId).then((m) => live && setLibrary(m)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [projectId, anchors]);
  const refs = imageRefs(draft);
  const [resolution, setResolution] = useState<OmniResolution>('360p');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState('');
  const [note, setNote] = useState('');
  const [edited, setEdited] = useState<string | null>(null);
  const sent = edited ?? prompt;
  const risky = riskyWords(sent);
  const [rated, setRated] = useState<RenderResult['verdict'] | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const playUrl = useRef('');
  const [src, setSrc] = useState('');
  const [lead, setLead] = useState(0);
  const [trimming, setTrimming] = useState(false);
  useEffect(() => () => ctrl.current?.abort(), []);
  useEffect(() => {
    if (playUrl.current) URL.revokeObjectURL(playUrl.current);
    playUrl.current = out ? URL.createObjectURL(out.video) : '';
    setSrc(playUrl.current);
    setLead(0);
    // If the answer is the grey clip followed by the new one, skip the grey part.
    // An uploaded video is the user's own cut: never trimmed.
    if (out && grey && !out.generation.uploaded) {
      let live = true;
      // The new part starts where the grey clip ends. Cut it out at once, so only the generation is shown and kept.
      void Promise.all([videoSeconds(out.video), videoSeconds(grey)]).then(async ([a, b]) => {
        if (!live || !(b > 0 && a > b + 1)) return;
        setLead(Math.round(b * 10) / 10);
        setTrimming(true);
        try {
          const cut = await trimExact(out.video, b);
          if (live) store().setOutput(projectId, scene.scene, { ...out, video: cut });
          keep(cut, out.interactionId, out.generation);
        } catch {
          // The buttons below still offer the cut by hand.
        } finally {
          setTrimming(false);
        }
      });
      return () => {
        live = false;
        if (playUrl.current) URL.revokeObjectURL(playUrl.current);
      };
    }
    return () => {
      if (playUrl.current) URL.revokeObjectURL(playUrl.current);
    };
  }, [out]);

  const seconds = scene.base_sec;
  const lengthOk = Number.isInteger(seconds) && seconds >= OMNI_MIN_SEC && seconds <= OMNI_MAX_SEC;
  const images = refs.map((r) => files.get(omniKey(projectId, scene.scene, r.name)));
  const missing = [!geminiKey && 'a Gemini API key (Settings)', !grey && 'the grey video', ...refs.filter((_, i) => !images[i]).map((r) => `the image for ${r.name}`)].filter(Boolean) as string[];

  const fileFrom = (rec: ImageRecord, name: string) => new File([rec.blob], `${name}.${rec.mime.includes('jpeg') ? 'jpg' : rec.mime.includes('webp') ? 'webp' : 'png'}`, { type: rec.mime });
  const optionsFor = (r: (typeof refs)[number]) => pickOptions(r.kind, anchors, scene.scene, library);
  // Fill every empty slot from the project's own images: the choice saved for it, else the anchor with the same name.
  const refKey = refs.map((r) => `${r.kind}:${r.name}`).join('|');
  useEffect(() => {
    for (const r of refs) {
      if (store().images.get(omniKey(projectId, scene.scene, r.name))) continue;
      const opts = pickOptions(r.kind, anchors, scene.scene, library);
      const saved = draft.imagePicks?.[r.name];
      const hit = opts.find((o) => o.owner === saved) ?? (saved ? undefined : autoPick(r.name, opts));
      const rec = hit && library.get(hit.owner);
      if (rec) store().setImage(projectId, scene.scene, r.name, fileFrom(rec, r.name));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refKey, library, anchors, projectId, scene.scene]);
  const choose = (name: string, owner: string) => {
    const picks = { ...(draft.imagePicks ?? {}) };
    if (owner) picks[name] = owner;
    else delete picks[name];
    const rec = owner ? library.get(owner as ImageOwner) : undefined;
    store().setImage(projectId, scene.scene, name, rec ? fileFrom(rec, name) : null);
    onChange({ ...draft, imagePicks: Object.keys(picks).length ? picks : undefined }, true);
  };

  const run = async (opts: { resolution: OmniResolution; edit?: string }) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setRated(null);
    const c = new AbortController();
    ctrl.current = c;
    try {
      const followUp = opts.edit && out ? out.interactionId : undefined;
      const continuity = !followUp && useFrame && !!prevFrame;
      const r = await generateOmni({
        apiKey: geminiKey,
        resolution: opts.resolution,
        seconds,
        prompt: followUp ? opts.edit! : continuity ? withContinuity(sent, images.length) : sent,
        video: followUp ? undefined : grey,
        images: followUp ? undefined : continuity ? [...(images as File[]), prevFrame!] : (images as File[]),
        previousInteractionId: followUp,
        signal: c.signal,
      });
      const g: Generation = { interaction: r.interactionId, at: new Date().toISOString(), resolution: opts.resolution, seconds, cost: omniCost(opts.resolution, seconds), ...(followUp ? { edit: true } : {}) };
      store().setOutput(projectId, scene.scene, { video: r.video, interactionId: r.interactionId, generation: g });
      keep(r.video, r.interactionId, g);
      // Keep this result's last frame for the next scene's continuity image (best effort).
      void lastFrame(r.video).then((f) => store().setFrame(projectId, scene.scene, f)).catch(() => undefined);
      onChange({ ...draft, generations: [...(draft.generations ?? []), g].slice(-30) }, true);
      setEdit('');
    } catch (e) {
      if (!isAbort(e)) setError(e instanceof ApiError ? e.message : `Something went wrong: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      ctrl.current = null;
      setBusy(false);
    }
  };

  const rate = (verdict: RenderResult['verdict']) => {
    if (!out) return;
    const g = out.generation;
    const line = g.uploaded ? `Made elsewhere and added by hand (${g.uploaded}), ${g.seconds}s.${note.trim() ? ` ${note.trim()}` : ''}` : `API ${g.resolution} ${g.seconds}s${g.edit ? ' edit' : ''}, ${money(g.cost)}.${note.trim() ? ` ${note.trim()}` : ''}`;
    onChange({ ...draft, results: [...(draft.results ?? []), newResult(scene, draft, footer, verdict, line, undefined, new Date(), style, naming)].slice(-40) }, true);
    setRated(verdict);
    setNote('');
  };

  const total = (draft.generations ?? []).reduce((n, g) => n + g.cost, 0);

  return (
    <details className="rounded border border-neutral-800 p-2">
      <summary className="cursor-pointer text-xs font-medium text-neutral-200">Optional: generate here with the Gemini API instead of Flow</summary>
      <div className="mt-2 space-y-2 text-xs text-neutral-300">
        <p>
          Sends the grey video, your images and the prompt above to Gemini Omni (video editing) from this browser, with the Gemini key in Settings. It is paid by your Google AI account, not Flow credits. Start with a 360p draft: about {money(omniCost('360p', Math.max(seconds, OMNI_MIN_SEC)))} for this clip. Nothing is sent until you click. Not available in the EEA, Switzerland and the UK.
        </p>
        {!lengthOk && <p role="note" className="rounded border border-amber-700/60 bg-amber-950/20 p-2 text-amber-200">This scene is {seconds} s. Omni makes {OMNI_MIN_SEC} to {OMNI_MAX_SEC} whole seconds, so it can't be generated here.</p>}

        <label className="block">
          The grey video you rendered ({`shot${scene.scene}.mp4`}, silent, under about 10 MB)
          <input type="file" accept="video/mp4" aria-label="Grey video" onChange={(e) => { const f = e.target.files?.[0]; if (f) void useClayStore.getState().save(projectId, scene.scene, 'file', f, f.name); else store().setGrey(projectId, scene.scene, null); }} className={`${field} mt-1`} />
        </label>
        {keptClays.length > 0 && (
          <select aria-label="Kept grey video" value={keptUse ?? ''} onChange={(e) => e.target.value && void useClayStore.getState().use(projectId, scene.scene, e.target.value as 'browser' | 'github' | 'file')} className={field}>
            {!keptUse && <option value="">Use a kept grey video…</option>}
            {keptClays.map((r) => (
              <option key={r.source} value={r.source}>{CLAY_LABEL[r.source]}, {new Date(r.createdAt).toLocaleString()}</option>
            ))}
          </select>
        )}
        <span className="block text-neutral-500">{grey ? `Using: ${grey.name}. Videos made in the browser or on GitHub (the section above) are kept and chosen there.` : 'No grey video yet: pick a file, or make one in the section above.'}</span>
        {refs.length > 0 && (
          <fieldset className="space-y-1">
            <legend className="text-neutral-300">Images, in the order the prompt names them{naming === 'chips' ? ' (the prompt is set to use @Name chips, which do nothing here: switch to attach order above)' : ''}</legend>
            {refs.map((r, i) => {
              const opts = optionsFor(r);
              const picked = draft.imagePicks?.[r.name] ?? '';
              const have = images[i];
              return (
                <div key={r.name} className="space-y-1">
                  <span className="block">{i + 1}. {r.name} ({r.label})</span>
                  {opts.length > 0 && (
                    <select aria-label={`Project image for ${r.name}`} value={opts.some((o) => o.owner === picked) ? picked : ''} onChange={(e) => choose(r.name, e.target.value)} className={field}>
                      <option value="">Choose a file below, or use one from this project…</option>
                      {opts.map((o) => (
                        <option key={o.owner} value={o.owner}>{o.label}</option>
                      ))}
                    </select>
                  )}
                  <input type="file" accept="image/*" aria-label={`Image for ${r.name}`} onChange={(e) => { store().setImage(projectId, scene.scene, r.name, e.target.files?.[0] ?? null); if (picked) { const picks = { ...(draft.imagePicks ?? {}) }; delete picks[r.name]; onChange({ ...draft, imagePicks: Object.keys(picks).length ? picks : undefined }, true); } }} className={field} />
                  <span className="block text-neutral-500">{have ? `Using: ${have.name}` : 'No image yet.'}</span>
                </div>
              );
            })}
          </fieldset>
        )}

        {prev && (
          <div className="space-y-1 rounded border border-neutral-800 p-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={useFrame && !!prevFrame} disabled={!prevFrame} onChange={(e) => setUseFrame(e.target.checked)} />
              Start from the last frame of scene {prev.scene} (experiment)
            </label>
            <p className="text-neutral-500">
              {prevFrame ? `Attaches scene ${prev.scene}'s last frame as one more image, after the others, and adds one sentence to the prompt.` : `Nothing yet for scene ${prev.scene}: generate it here, or pick a frame from its Flow result.`}
            </p>
            <input type="file" accept="image/*" aria-label={`Last frame of scene ${prev.scene}`} onChange={(e) => { const f = e.target.files?.[0] ?? null; store().setFrame(projectId, prev.scene, f); if (f) setUseFrame(true); }} className={field} />
          </div>
        )}
        {risky.length > 0 && (
          <div role="status" className="space-y-1 rounded border border-amber-800/60 bg-amber-950/20 p-2 text-amber-200">
            <p>
              The prompt has news, politics or government words ({risky.join(', ')}). Google refused scene 4 for wording like this, even with an invented character, and accepted it with show-business words (test 34).
            </p>
            <button type="button" onClick={() => setEdited(saferWords(sent))} className={small}>Swap them for show-business words</button>
            <span className="ml-2 text-amber-200/70">The swap goes into "Edit the prompt before sending" below, where you can check it.</span>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1">
            Quality
            <select aria-label="Quality" value={resolution} onChange={(e) => setResolution(e.target.value as OmniResolution)} className="rounded border border-neutral-700 bg-neutral-950 px-1 py-0.5 text-xs text-neutral-100">
              {OMNI_RESOLUTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}{r === '360p' ? ' (draft)' : ''} {lengthOk ? `about ${money(omniCost(r, seconds))}` : ''}
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={busy || !lengthOk || missing.length > 0} onClick={() => void run({ resolution })} className={`${small} border-accent text-accent`}>
            {busy ? 'Generating…' : `Generate ${resolution}${lengthOk ? `, about ${money(omniCost(resolution, seconds))}` : ''}`}
          </button>
          {busy && (
            <button type="button" onClick={() => ctrl.current?.abort()} className={small}>
              Stop waiting
            </button>
          )}
        </div>
        <details className="rounded border border-neutral-800 p-2">
          <summary className="cursor-pointer text-neutral-300">{edited === null ? 'Edit the prompt before sending (optional)' : 'Prompt edited for this send'}</summary>
          <div className="mt-2 space-y-1">
            <textarea rows={10} aria-label="Prompt to send" value={sent} onChange={(e) => setEdited(e.target.value)} className={field} />
            <p className="text-neutral-500">Only what is in this box is sent. Try adding: "Every person stays exactly where they are in the reference video, in the same place in the frame, for the whole clip." The scene's own prompt is not changed.</p>
            {edited !== null && <button type="button" onClick={() => setEdited(null)} className={small}>Use the app's prompt again</button>}
          </div>
        </details>
        {missing.length > 0 && <p className="text-neutral-500">Still needed: {missing.join('; ')}.</p>}
        {busy && <p role="status">Generating. A 360p clip takes about half a minute; higher quality takes longer. Stopping the wait does not cancel it at Google, so it can still be charged.</p>}
        {lead > 0 && out && <p role="status" className="text-amber-300">The answer came back as your grey clip ({lead} s) followed by the new one. {trimming ? 'Cutting the new part out…' : 'The cut did not work here: the player starts at the new part, and Download only the new part tries again.'}</p>}
        {error && <p role="alert" className="rounded border border-red-800/60 bg-red-950/30 p-2 text-red-200">{error}{refusalHelp(error) && <span className="mt-1 block text-red-100/80">{refusalHelp(error)}</span>}</p>}

        <div className="space-y-1 rounded border border-neutral-800 p-2">
          <label className="block">
            Add a video you made elsewhere (Flow, the Gemini app, or one you downloaded before)
            <input type="file" accept="video/*" aria-label="Add a video made elsewhere to this scene" onChange={(e) => { const f = e.target.files?.[0]; if (f) void addOwn(f); e.target.value = ''; }} className={`${field} mt-1`} />
          </label>
          <p className="text-neutral-500">It is kept with this scene's videos in this browser, shown below, and its last frame can start the next scene. Free: nothing is sent anywhere.</p>
          {adding && <p role="status">{adding}</p>}
        </div>
        {lost.length > 0 && (
          <div className="space-y-1 rounded border border-sky-800/60 bg-sky-950/20 p-2 text-sky-100">
            <p>
              {lost.length} video{lost.length === 1 ? ' was' : 's were'} made here before the app kept them, so a refresh lost {lost.length === 1 ? 'it' : 'them'}. Google may still have {lost.length === 1 ? 'it' : 'them'}: asking is free and generates nothing.
            </p>
            <button type="button" disabled={!!recovering && recovering.startsWith('Asking') || !geminiKey} onClick={() => void recover()} className={small}>Get {lost.length === 1 ? 'it' : 'them'} back from Google</button>
            {recovering && <p role="status">{recovering}</p>}
          </div>
        )}
        {out && (
          <div className="space-y-2">
            <video src={lead ? `${src}#t=${lead}` : src} controls className="w-full rounded border border-neutral-800" aria-label="Generated video" />
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => downloadBlob(out.video, `shot${scene.scene}_omni_${out.generation.resolution}.mp4`, projectId)} className={small}>{lead ? 'Download the whole file' : 'Download'}</button>
              {lead > 0 && (
                <button type="button" disabled={trimming} onClick={() => { setTrimming(true); void trimExact(out.video, lead).then((b) => downloadBlob(b, `shot${scene.scene}_omni_new.${b.type.includes('mp4') ? 'mp4' : 'webm'}`, projectId)).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not cut the video.')).finally(() => setTrimming(false)); }} className={small}>
                  {trimming ? 'Cutting…' : 'Download only the new part'}
                </button>
              )}
              <button type="button" onClick={() => void lastFrame(out.video).then((b) => downloadBlob(b, `shot${scene.scene}_lastframe.png`)).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not save the frame.'))} className={small}>Save the last frame (PNG)</button>
              {out.generation.resolution === '360p' && !out.generation.uploaded && (
                <button type="button" disabled={busy || missing.length > 0 || !!out.generation.edit} onClick={() => void run({ resolution: '720p' })} className={small}>
                  Run the same at 720p, about {money(omniCost('720p', seconds))}
                </button>
              )}
            </div>
            {kept.length > 0 && (
              <details className="rounded border border-neutral-800 p-2">
                <summary className="cursor-pointer text-neutral-300">Videos kept for this scene ({kept.length})</summary>
                <p className="mt-1 text-neutral-500">Every video made here is kept in this browser, so a refresh does not lose it. They are not in the project backup file: download the ones you want to keep for good.</p>
                {recovering && !lost.length && <p role="status" className="mt-1">{recovering}</p>}
                <ul className="mt-1 space-y-1">
                  {kept.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-2">
                      <span className={r.id === out.interactionId ? 'text-neutral-100' : ''}>
                        {new Date(r.generation.at).toLocaleString()}, {r.generation.uploaded ? `added by you (${r.generation.uploaded})` : r.generation.resolution}{r.generation.edit ? ', an edit' : ''}{r.id === out.interactionId ? ' (shown above)' : ''}
                      </span>
                      {r.id !== out.interactionId && <button type="button" onClick={() => store().setOutput(projectId, scene.scene, { video: r.blob, interactionId: r.id, generation: r.generation })} className={small}>Show</button>}
                      <button type="button" title="Save clips to Drive (at the top of the page) uploads this one for the scene." onClick={() => void asClip(r.blob).then(() => setRecovering('This video is now the scene\'s clip for Save clips to Drive.'))} className={small}>Use as this scene&rsquo;s clip</button>
                      <button type="button" onClick={() => downloadBlob(r.blob, `shot${scene.scene}_omni_${r.generation.resolution}_${r.generation.at.slice(0, 16).replace(/[-:T]/g, '')}.mp4`, projectId)} className={small}>Download</button>
                      {!r.generation.uploaded && <button type="button" disabled={!geminiKey || recovering.startsWith('Asking')} title="Asks Google for this generation again by its id and replaces the kept copy. Free; generates nothing." onClick={() => void refetch(r)} className={small}>Get it again from Google</button>}
                      <button type="button" onClick={() => { if (window.confirm('Delete this kept video from this browser? Download it first if you want it.')) void deleteResult(r.id).then(() => reloadKept()); }} className={small}>Delete</button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {!out.generation.uploaded && (
              <>
            <label className="block">
              Change something, keeping the rest (costs about {money(omniCost(out.generation.resolution, seconds))}; the camera may move a little)
              <input type="text" aria-label="Change something in the video" value={edit} onChange={(e) => setEdit(e.target.value)} placeholder="Make the lamp light a little warmer." className={`${field} mt-1`} />
            </label>
            <button type="button" disabled={busy || !edit.trim()} onClick={() => void run({ resolution: out.generation.resolution, edit: edit.trim() })} className={small}>Apply the change</button>
              </>
            )}

            <div className="space-y-1 border-t border-neutral-800 pt-2">
              {rated ? (
                <p role="status" className="text-emerald-300">Saved to the results log as {VERDICTS.find((v) => v.id === rated)?.label}.</p>
              ) : (
                <>
                  <p>How did it go? One click saves it to the results log with the quality and cost filled in.</p>
                  <input type="text" aria-label="One line about the result (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="One line, optional: what held and what drifted" className={field} />
                  <div className="flex gap-2">
                    {VERDICTS.map((v) => (
                      <button key={v.id} type="button" onClick={() => rate(v.id)} className={small}>{v.label}</button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
        {total > 0 && <p className="text-neutral-500">Spent on this scene through the API: about {money(total)} in {(draft.generations ?? []).length} generation{(draft.generations ?? []).length === 1 ? '' : 's'}.</p>}
      </div>
    </details>
  );
}
