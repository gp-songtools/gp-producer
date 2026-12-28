import { useEffect, useMemo, useState } from 'react';
import { useBlobUrl } from '../../hooks/useBlobUrl';
import { flowName } from '../../lib/anchorNames';
import { imagesForOwner } from '../../lib/anchorImages';
import { generateOmni, omniCost, OMNI_MAX_SEC, OMNI_MIN_SEC, OMNI_RESOLUTIONS, type OmniResolution } from '../../lib/api/omni';
import { deleteResult, listResults, putResult, RESULT_SAVED, resultEvents, type ResultRecord } from '../../lib/db';
import { downloadBlob } from '../../lib/download';
import { refusalHelp, riskyWords, saferWords } from '../../lib/filterWords';
import { framePrompt } from '../../lib/framePrompt';
import { takeAsClip } from '../../lib/keptClips';
import { lastFrame } from '../../lib/lastFrame';
import { buildFileTag } from '../../lib/ledger/fileTag';
import { singingWords } from '../../prompts/noLipSync';
import { useImageStore } from '../../store/imageStore';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { Generation, Scene } from '../../types/blueprint';
import { anchorOwner, sceneOwner, sheetOwner, type StoredAnchor } from '../../types/project';

const small = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
const money = (n: number) => `$${n.toFixed(2)}`;

/**
 * For a scene with no Blender reference: make the clip with the Gemini API (Omni) instead of Flow, from the scene frame as the first
 * frame, the scene's character images and the prompt (which can be edited here before sending). Nothing is sent until you click, and
 * the cost is shown first. Every video is kept in this browser, and the newest becomes the scene's clip for Save clips to Drive.
 */
export default function GeminiFramePanel({ scene, anchors, projectId }: { scene: Scene; anchors: StoredAnchor[]; projectId: string }) {
  const geminiKey = useSettingsStore((s) => s.geminiKey);
  const lipSync = useSettingsStore((s) => s.settings.lipSync);
  const images = useImageStore((s) => s.images);
  const frame = imagesForOwner(images, sceneOwner(scene.scene))[0];
  const frameUrl = useBlobUrl(frame?.blob, frame?.id);
  const people = useMemo(
    () =>
      anchors
        .filter((a) => a.category === 'character' && scene.anchor_ids.includes(a.id))
        // The character sheet first when there is one: plain background, so nothing of another place comes with the face.
        .map((a) => ({ id: a.id, name: flowName(a.name), sheet: !!imagesForOwner(images, sheetOwner(a.id))[0], image: imagesForOwner(images, sheetOwner(a.id))[0] ?? imagesForOwner(images, anchorOwner(a.id))[0] }))
        .filter((p) => p.image),
    [anchors, images, scene.anchor_ids],
  );
  // The previous scene's last frame, so this scene can start where that one ended. Taken from its newest kept video, or picked by hand.
  const allScenes = useProjectStore((s) => s.scenes);
  const prev = useMemo(() => [...allScenes].filter((x) => x.scene < scene.scene).sort((a, b) => b.scene - a.scene)[0], [allScenes, scene.scene]);
  const [prevLast, setPrevLast] = useState<Blob | null>(null);
  const [fromPrev, setFromPrev] = useState(false);
  const prevLastUrl = useBlobUrl(prevLast, prevLast ? `prev-last-${prev?.scene}-${prevLast.size}` : undefined);
  useEffect(() => {
    setPrevLast(null);
    setFromPrev(false);
    if (!prev || !projectId) return;
    let live = true;
    void listResults(projectId, prev.scene)
      .then(async (list) => {
        if (!list[0]) return;
        const f = await lastFrame(list[0].blob);
        if (live) setPrevLast(f);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [projectId, prev?.scene]);
  const start = fromPrev && prevLast ? prevLast : frame?.blob;
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const [text, setText] = useState(scene.base_prompt);
  useEffect(() => setText(scene.base_prompt), [scene.scene, scene.base_prompt]);
  const [resolution, setResolution] = useState<OmniResolution>('360p');
  const seconds = Math.min(OMNI_MAX_SEC, Math.max(OMNI_MIN_SEC, Math.round(scene.base_sec)));
  const cost = omniCost(resolution, seconds);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; bad?: boolean } | null>(null);
  const [kept, setKept] = useState<ResultRecord[]>([]);
  const [shown, setShown] = useState<ResultRecord | null>(null);
  const shownUrl = useBlobUrl(shown?.blob, shown?.id);

  const reload = async (showNewest = false) => {
    try {
      const list = await listResults(projectId, scene.scene);
      setKept(list);
      if (showNewest) setShown(list[0] ?? null);
    } catch {
      // storage unavailable (a private window)
    }
  };
  useEffect(() => {
    setShown(null);
    if (projectId) void reload(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, scene.scene]);
  // A video saved elsewhere for this scene (a RunPod lip sync) becomes the one shown.
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ projectId: string; scene: number }>).detail;
      if (d?.projectId === projectId && d.scene === scene.scene) void reload(true);
    };
    resultEvents.addEventListener(RESULT_SAVED, on);
    return () => resultEvents.removeEventListener(RESULT_SAVED, on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, scene.scene]);

  const using = people.filter((p) => !skip.has(p.id));
  const risky = riskyWords(text);
  const sung = lipSync ? [] : singingWords(text);
  const asClip = (blob: Blob) => takeAsClip(projectId, useProjectStore.getState().scenes.find((x) => x.scene === scene.scene) ?? scene, blob);

  const make = async () => {
    if (!geminiKey || !start) return;
    if (!window.confirm(`Make a ${seconds}-second clip at ${resolution} with the Gemini API? It costs about ${money(cost)}, charged to your Google account. A refusal costs nothing.`)) return;
    setBusy(true);
    setStatus({ text: 'Sending to Google and waiting for the video (usually one to three minutes)…' });
    try {
      const r = await generateOmni({
        apiKey: geminiKey,
        resolution,
        seconds,
        prompt: framePrompt(text, using.map((p) => p.name), lipSync),
        images: [start, ...using.map((p) => p.image!.blob)],
      });
      const g: Generation = { interaction: r.interactionId, at: new Date().toISOString(), resolution, seconds, cost, fromFrame: true };
      const rec: ResultRecord = { id: r.interactionId, projectId, scene: scene.scene, blob: r.video, generation: g, createdAt: Date.now() };
      setShown(rec);
      await putResult(rec).catch(() => undefined);
      await asClip(r.video).catch(() => undefined);
      await reload();
      setStatus({ text: `Done, about ${money(cost)}. It is kept in this browser and is now this scene's clip for Save clips to Drive.` });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const help = refusalHelp(msg);
      setStatus({ text: `Gemini error: ${msg}${help ? ` ${help}` : ''}`, bad: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Make it with the Gemini API" className="rounded-lg border border-neutral-800 bg-neutral-900/50 p-3 text-xs" data-testid="gemini-frame-panel">
      <h3 className="text-sm font-semibold">Make it with the Gemini API instead of Flow</h3>
      <div className="mt-2 space-y-2">
        <p className="text-neutral-400">
          Sends the scene frame as the first frame, the character images below and the prompt to Google&rsquo;s video model with your Gemini key,
          and brings the video back here. Nothing is sent until you click Make the clip.
        </p>
        {!geminiKey && <p className="text-amber-300">Add your Gemini API key in Settings first.</p>}
        {frame ? (
          <div className="flex items-center gap-2">
            {frameUrl && <img src={frameUrl} alt={`Scene ${scene.scene} frame`} className="h-14 rounded border border-neutral-700" />}
            <span className="text-neutral-300">{fromPrev && prevLast ? `First frame: the last frame of scene ${prev?.scene} (below), not this one.` : 'First frame: the scene frame above (the newest one).'}</span>
          </div>
        ) : (
          <p className="text-amber-300">This scene has no frame yet. Make one above first: it is the picture the clip starts on.</p>
        )}
        {prev && (
          <div className="space-y-1 rounded border border-neutral-800 p-2" data-testid="start-from-previous">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={fromPrev && !!prevLast} disabled={!prevLast} onChange={(e) => setFromPrev(e.target.checked)} />
              Start from the last frame of scene {prev.scene} instead, so the two scenes join up
            </label>
            {prevLastUrl && <img src={prevLastUrl} alt={`Last frame of scene ${prev.scene}`} className="h-14 rounded border border-neutral-700" />}
            <p className="text-neutral-500">
              {prevLast ? `Taken from scene ${prev.scene}'s newest kept video. When ticked, it is sent as the first frame in place of this scene's frame.` : `Scene ${prev.scene} has no kept video in this browser. Pick its last frame as an image to use it:`}
            </p>
            <input type="file" accept="image/*" aria-label={`Last frame of scene ${prev.scene}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPrevLast(f); setFromPrev(true); } }} className="w-full text-xs text-neutral-300" />
          </div>
        )}
        {people.length > 0 && (
          <div className="space-y-1">
            {people.map((p) => (
              <label key={p.id} className="flex items-center gap-2">
                <input type="checkbox" checked={!skip.has(p.id)} onChange={(e) => setSkip((cur) => { const n = new Set(cur); if (e.target.checked) n.delete(p.id); else n.add(p.id); return n; })} />
                Send {p.name}&rsquo;s {p.sheet ? 'character sheet' : 'image'}, so the clip keeps that look{p.sheet ? '' : ' (if the place changes to the background of this image, untick it or make a character sheet on the Blueprint tab)'}
              </label>
            ))}
          </div>
        )}
        <label className="block">
          The prompt (edit it here; the scene card keeps its own)
          <textarea aria-label="Prompt for the Gemini API" value={text} onChange={(e) => setText(e.target.value)} rows={6} className="mt-1 w-full rounded border border-neutral-700 bg-neutral-950 p-1.5 text-xs text-neutral-100" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setText(scene.base_prompt)} disabled={text === scene.base_prompt} className={small}>Back to the scene&rsquo;s prompt</button>
        </div>
        {sung.length > 0 && <p className="text-amber-300">Lip syncing is off, but this prompt still has someone {sung.join(', ')}. Change those words above before sending.</p>}
        {risky.length > 0 && (
          <p className="text-amber-300">
            Google&rsquo;s filter may refuse: {risky.join(', ')}.{' '}
            <button type="button" onClick={() => setText(saferWords(text))} className="underline">Swap them for show-business words</button>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1">
            Resolution
            <select aria-label="Resolution" value={resolution} onChange={(e) => setResolution(e.target.value as OmniResolution)} className="rounded border border-neutral-700 bg-neutral-950 px-1 py-0.5">
              {OMNI_RESOLUTIONS.map((r) => <option key={r} value={r}>{r} ({money(omniCost(r, seconds))})</option>)}
            </select>
          </label>
          <button type="button" disabled={busy || !geminiKey || !start || !text.trim()} onClick={() => void make()} className="rounded border border-accent/60 px-2 py-1 text-xs text-accent hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-40">
            Make the clip ({seconds}s, about {money(cost)})
          </button>
        </div>
        {status && <p role="status" className={status.bad ? 'text-amber-300' : 'text-neutral-300'}>{status.text}</p>}
        {shown && shownUrl && (
          <div className="space-y-1">
            <video src={shownUrl} controls className="w-full rounded border border-neutral-700" />
            <button type="button" onClick={() => downloadBlob(shown.blob, buildFileTag(scene), projectId)} className={small}>Download</button>
          </div>
        )}
        {kept.length > 0 && (
          <details>
            <summary className="cursor-pointer text-neutral-300">Videos kept for this scene ({kept.length})</summary>
            <ul className="mt-1 space-y-1">
              {kept.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2">
                  <span className={r.id === shown?.id ? 'text-neutral-100' : 'text-neutral-400'}>
                    {new Date(r.generation.at).toLocaleString()}, {r.generation.lipSynced === 'runpod' ? 'lip-synced on RunPod' : r.generation.model ? `${{ muse: 'Muse', happywan: 'HappyWan', h3: 'H3 lip sync' }[r.generation.model]} on fal, ${r.generation.resolution}${r.generation.lipSynced ? ', with the song' : ''}` : r.generation.uploaded ? `added by you (${r.generation.uploaded})` : `${r.generation.resolution}${r.generation.fromFrame ? ', from the frame' : ', from clay'}`}
                    {r.id === shown?.id ? ' (shown above)' : ''}
                  </span>
                  {r.id !== shown?.id && <button type="button" onClick={() => setShown(r)} className={small}>Show</button>}
                  <button type="button" onClick={() => void asClip(r.blob).then(() => setStatus({ text: "This video is now the scene's clip for Save clips to Drive." }))} className={small}>Use as this scene&rsquo;s clip</button>
                  <button type="button" onClick={() => { if (window.confirm('Delete this kept video from this browser? Download it first if you want it.')) void deleteResult(r.id).then(() => reload(r.id === shown?.id)); }} className={small}>Delete</button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}
