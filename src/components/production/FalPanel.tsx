import { useEffect, useMemo, useState } from 'react';
import { useBlobUrl } from '../../hooks/useBlobUrl';
import { useSongSamples } from '../../hooks/useSongSamples';
import { flowName } from '../../lib/anchorNames';
import { imagesForOwner } from '../../lib/anchorImages';
import { encodeWav, maskSamples, projectStopTags, sliceSamples, vocalWindowsForScene } from '../../lib/audioSlice';
import { FAL_MODELS, falCost, falPrompt, falSeconds, generateFal, type FalModel, type FalResolution } from '../../lib/api/fal';
import { putResult } from '../../lib/db';
import { downloadBlob } from '../../lib/download';
import { refusalHelp, riskyWords, saferWords } from '../../lib/filterWords';
import { takeAsClip } from '../../lib/keptClips';
import { buildFileTag } from '../../lib/ledger/fileTag';
import { isBackingVocal } from '../../lib/lrc';
import { useImageStore } from '../../store/imageStore';
import { omniKey, useOmniStore } from '../../store/omniStore';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { Generation, Scene } from '../../types/blueprint';
import { anchorOwner, sceneOwner, sheetOwner, type StoredAnchor } from '../../types/project';

const small = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
const money = (n: number) => `$${n.toFixed(2)}`;

/**
 * Make the scene's clip on fal with Muse Video 2 or HappyWan, using the user's own fal key: the scene frame as the first frame, the
 * scene's character images, and optionally the scene's stretch of the song (for lip sync, with the timed lyrics in the prompt) and,
 * for HappyWan, the grey video. Nothing is sent until you click, and the cost is shown first. The video is kept in this browser and
 * becomes the scene's clip.
 */
export default function FalPanel({ scene, anchors, projectId }: { scene: Scene; anchors: StoredAnchor[]; projectId: string }) {
  const falKey = useSettingsStore((s) => s.falKey);
  const lipSync = useSettingsStore((s) => s.settings.lipSync);
  const project = useProjectStore((s) => s.project);
  const images = useImageStore((s) => s.images);
  const frame = imagesForOwner(images, sceneOwner(scene.scene))[0];
  const frameUrl = useBlobUrl(frame?.blob, frame?.id);
  const grey = useOmniStore((s) => s.grey.get(omniKey(projectId, scene.scene)));
  const { audio } = useSongSamples(projectId);
  const people = useMemo(
    () =>
      anchors
        .filter((a) => a.category === 'character' && scene.anchor_ids.includes(a.id))
        .map((a) => ({ id: a.id, name: flowName(a.name), sheet: !!imagesForOwner(images, sheetOwner(a.id))[0], image: imagesForOwner(images, sheetOwner(a.id))[0] ?? imagesForOwner(images, anchorOwner(a.id))[0] }))
        .filter((p) => p.image),
    [anchors, images, scene.anchor_ids],
  );

  const [model, setModel] = useState<FalModel>('muse');
  const info = FAL_MODELS[model];
  const [resolution, setResolution] = useState<FalResolution>('720p');
  useEffect(() => setResolution(FAL_MODELS[model].defaultResolution), [model]);
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const [text, setText] = useState(scene.base_prompt);
  useEffect(() => setText(scene.base_prompt), [scene.scene, scene.base_prompt]);
  const singing = lipSync && !!scene.lip_sync;
  const [withSong, setWithSong] = useState(singing);
  useEffect(() => setWithSong(singing), [singing, scene.scene]);
  const [withGrey, setWithGrey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; bad?: boolean } | null>(null);
  const [made, setMade] = useState<{ blob: Blob; id: string; url: string } | null>(null);
  const madeUrl = useBlobUrl(made?.blob, made?.id);

  const seconds = falSeconds(model, scene.end_sec - scene.start_sec);
  const cost = falCost(model, resolution, seconds);
  const using = people.filter((p) => !skip.has(p.id));
  const lipOnly = !!info.lipSyncOnly;
  const sendSong = (lipOnly || withSong) && !!audio && !!project;
  const sendGrey = withGrey && info.maxVideos > 0 && !!grey;

  const lyrics = useMemo(() => {
    if (!project) return [];
    const end = scene.start_sec + seconds;
    return project.lrcLines.filter((l) => l.t >= scene.start_sec && l.t < end && l.text.trim() && !isBackingVocal(l.text)).map((l) => ({ at: l.t - scene.start_sec, text: l.text.trim() }));
  }, [project, scene.start_sec, seconds]);

  const prompt = falPrompt(model, {
    prompt: text,
    frame: !!frame,
    people: using.map((p) => p.name),
    audio: sendSong ? { singer: using[0]?.name ?? 'The singer', lyrics } : undefined,
    greyVideo: sendGrey,
    lipSync,
  });
  const risky = riskyWords(text);

  const make = async () => {
    if (!falKey || !frame || !project) return;
    if (!window.confirm(`Make a ${seconds}-second clip at ${resolution} with ${info.label} on fal? It costs about ${money(cost)}, charged to your fal credits.`)) return;
    setBusy(true);
    setMade(null);
    setStatus({ text: 'Sending to fal…' });
    try {
      let audios: Blob[] = [];
      if (sendSong && audio) {
        const windows = vocalWindowsForScene(scene, project.lrcLines, projectStopTags(project), project.backingMode ?? 'tag');
        audios = [encodeWav(maskSamples(sliceSamples(audio, scene.start_sec, scene.start_sec + seconds), audio.sampleRate, windows), audio.sampleRate)];
      }
      const r = await generateFal({
        apiKey: falKey,
        model,
        resolution,
        seconds,
        prompt,
        images: lipOnly ? [frame.blob] : [frame.blob, ...using.map((p) => p.image!.blob)],
        audios,
        videos: sendGrey && grey ? [grey] : [],
        onStatus: (s) => setStatus({ text: s }),
      });
      const g: Generation = { interaction: r.requestId, at: new Date().toISOString(), resolution, seconds, cost, fromFrame: true, model, ...(sendSong ? { lipSynced: 'fal' as const } : {}) };
      const current = useProjectStore.getState().scenes.find((x) => x.scene === scene.scene) ?? scene;
      setMade({ blob: r.video, id: r.requestId, url: r.url });
      await putResult({ id: r.requestId, projectId, scene: scene.scene, blob: r.video, generation: g, createdAt: Date.now() }).catch(() => undefined);
      await takeAsClip(projectId, current, r.video).catch(() => undefined);
      setStatus({ text: `Done, about ${money(cost)}. It is kept in this browser and is now this scene's clip for Save clips to Drive.` });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const help = refusalHelp(msg);
      setStatus({ text: `fal error: ${msg}${help ? ` ${help}` : ''}`, bad: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Make it on fal" className="rounded-lg border border-neutral-800 bg-neutral-900/50 p-3 text-xs" data-testid="fal-panel">
      <h3 className="text-sm font-semibold">Make it with Muse Video 2, HappyWan or H3 lip sync (fal)</h3>
      <div className="mt-2 space-y-2">
        <p className="text-neutral-400">
          Sends the scene frame as the first frame, the character images below and the prompt to the model you pick, with your fal key, and brings the
          video back here. It can also send the scene&rsquo;s stretch of the song so the singer lip-syncs to it. Nothing is sent until you click Make the clip.
        </p>
        {!falKey && <p className="text-amber-300">Add your fal API key in Settings first.</p>}
        <label className="flex flex-wrap items-center gap-1">
          Model
          <select aria-label="fal model" value={model} onChange={(e) => setModel(e.target.value as FalModel)} className="rounded border border-neutral-700 bg-neutral-950 px-1 py-0.5">
            {(Object.keys(FAL_MODELS) as FalModel[]).map((m) => <option key={m} value={m}>{FAL_MODELS[m].label}</option>)}
          </select>
          <span className="text-neutral-400">{info.role}.</span>
        </label>
        {frame ? (
          <div className="flex items-center gap-2">
            {frameUrl && <img src={frameUrl} alt={`Scene ${scene.scene} frame for fal`} className="h-14 rounded border border-neutral-700" />}
            <span className="text-neutral-300">First frame: the scene frame above (the newest one).</span>
          </div>
        ) : (
          <p className="text-amber-300">This scene has no frame yet. Make one above first: it is the picture the clip starts on.</p>
        )}
        {!lipOnly && people.map((p) => (
          <label key={p.id} className="flex items-center gap-2">
            <input type="checkbox" checked={!skip.has(p.id)} onChange={(e) => setSkip((cur) => { const n = new Set(cur); if (e.target.checked) n.delete(p.id); else n.add(p.id); return n; })} />
            Send {p.name}&rsquo;s {p.sheet ? 'character sheet' : 'image'}, so the clip keeps that look
          </label>
        ))}
        <label className="flex items-center gap-2">
          <input type="checkbox" aria-label="Send the song for lip sync" checked={sendSong} disabled={!audio || lipOnly} onChange={(e) => setWithSong(e.target.checked)} />
          {audio
            ? `Send this scene's ${seconds} s of the song, so ${using[0]?.name ?? 'the singer'} lip-syncs to it (the lyrics and their times go in the prompt)`
            : 'Send the song for lip sync (add the song on Setup first)'}
        </label>
        {lipOnly && <p className="text-neutral-400">This model needs no prompt: it animates the frame so the person in it sings the song, holding the framing. The video is as long as the scene&rsquo;s stretch of the song. Make the frame a clear, front-facing shot of the singer.</p>}
        {info.maxVideos > 0 && (
          <label className="flex items-center gap-2">
            <input type="checkbox" aria-label="Send the grey video" checked={sendGrey} disabled={!grey} onChange={(e) => setWithGrey(e.target.checked)} />
            {grey ? `Send the grey video (${grey.name}), so the camera and the people move as in Blender` : 'Send the grey video (none for this scene; add one in step 2 to use it)'}
          </label>
        )}
        {!lipOnly && (<>
        <label className="block">
          The prompt (edit it here; the scene card keeps its own)
          <textarea aria-label="Prompt for fal" value={text} onChange={(e) => setText(e.target.value)} rows={5} className="mt-1 w-full rounded border border-neutral-700 bg-neutral-950 p-1.5 text-xs text-neutral-100" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setText(scene.base_prompt)} disabled={text === scene.base_prompt} className={small}>Back to the scene&rsquo;s prompt</button>
        </div>
        <details>
          <summary className="cursor-pointer text-neutral-300">What is sent to {info.label}</summary>
          <pre className="mt-1 whitespace-pre-wrap rounded border border-neutral-800 bg-neutral-950 p-1.5 text-neutral-300" data-testid="fal-prompt">{prompt}</pre>
        </details>
        {risky.length > 0 && (
          <p className="text-amber-300">
            The filter may refuse: {risky.join(', ')}.{' '}
            <button type="button" onClick={() => setText(saferWords(text))} className="underline">Swap them for show-business words</button>
          </p>
        )}
        </>)}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1">
            Resolution
            <select aria-label="fal resolution" value={resolution} onChange={(e) => setResolution(e.target.value as FalResolution)} className="rounded border border-neutral-700 bg-neutral-950 px-1 py-0.5">
              {info.resolutions.map((r) => <option key={r} value={r}>{r} ({money(falCost(model, r, seconds))})</option>)}
            </select>
          </label>
          <button type="button" disabled={busy || !falKey || !frame || (lipOnly ? !sendSong : !text.trim())} onClick={() => void make()} className="rounded border border-accent/60 px-2 py-1 text-xs text-accent hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-40">
            Make the clip ({seconds}s, about {money(cost)})
          </button>
        </div>
        {status && <p role="status" className={status.bad ? 'text-amber-300' : 'text-neutral-300'}>{status.text}</p>}
        {made && madeUrl && (
          <div className="space-y-1">
            <video src={madeUrl} controls className="w-full rounded border border-neutral-700" />
            <button type="button" onClick={() => downloadBlob(made.blob, buildFileTag(scene), projectId)} className={small}>Download</button>
          </div>
        )}
      </div>
    </section>
  );
}
