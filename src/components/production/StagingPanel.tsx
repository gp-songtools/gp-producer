import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import notebookTemplate from '../../../docs/templates/render-shots.ipynb?raw';
import { downloadBlob } from '../../lib/download';
import { shotFile } from '../../lib/export/shots';
import { renderShotFor, shotsBlock } from '../../lib/export/shotsBlock';
import { emptyStaging, referencePromptFor, stagingMissing, stagingNotes } from '../../lib/referencePrompt';
import { useProjectStore } from '../../store/projectStore';
import type { Scene, Staging, StagingCameraRender, StagingFigureRender } from '../../types/blueprint';
import CopyButton from '../ui/CopyButton';
import PromptPanel from './PromptPanel';

const field = 'w-full rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500';
const small = 'no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
const MAX_OBJECTS = 12;
const MAX_CHARACTERS = 6;
/** A numbered step with the place it happens in, so it is clear which window to be in. */
function StepHeading({ n, where, title, id }: { n: number; where: string; title: string; id: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-neutral-800 pb-1.5">
      <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-fg">{n}</span>
      <h3 id={id} className="text-sm font-semibold text-neutral-100">
        Step {n}: {title}
      </h3>
      <span className="rounded border border-accent/60 px-1.5 py-0.5 text-[11px] font-medium text-accent">{where}</span>
    </div>
  );
}
const noCamera: StagingCameraRender = { arc: '', distance: '', height: '' };
const noFigure: StagingFigureRender = { lane: '', direction: '', walk: '', bodyHeight: '' };

/**
 * Optional, per scene: the scene starts from a rough Blender render used as a reference video in Flow. This holds what the
 * reference-video prompt has to say. The render is made outside the app. While it is on, the scene's text prompt is not sent to
 * Flow from here (that would be a second, different generation of the same scene).
 */
export default function StagingPanel({ scene }: { scene: Scene }) {
  const [draft, setDraft] = useState<Staging>(scene.staging ?? emptyStaging());
  const latest = useRef(draft);
  const dirty = useRef(false);
  const sceneNo = scene.scene;
  const root = useRef<HTMLElement>(null);
  const location = useLocation();
  // Arriving from "Go to scene" on the shots card: show this panel instead of the top of the scene.
  const wantsFocus = (location.state as { blender?: boolean } | null)?.blender === true;
  useEffect(() => {
    if (wantsFocus) root.current?.scrollIntoView({ block: 'start' });
  }, [wantsFocus, location.key]);

  const commit = () => {
    if (!dirty.current) return;
    dirty.current = false;
    void useProjectStore.getState().setStaging(sceneNo, latest.current);
  };
  // Typing is kept in memory and saved when a field loses focus, and on the way out if the scene changes first.
  useEffect(
    () => () => {
      if (dirty.current) void useProjectStore.getState().setStaging(sceneNo, latest.current);
    },
    [sceneNo],
  );

  const change = (next: Staging, saveNow = false) => {
    latest.current = next;
    dirty.current = true;
    setDraft(next);
    if (saveNow) commit();
  };

  const missing = stagingMissing(draft);
  const notes = stagingNotes(draft);
  const prompt = referencePromptFor(scene, draft);
  // What the render will use, so a blank number box can show it as its placeholder.
  const effective = renderShotFor(scene, { ...draft, characters: draft.characters.map((c) => ({ ...c, who: c.who || 'figure' })) });
  const setCamera = (patch: Partial<StagingCameraRender>) => change({ ...draft, render: { ...noCamera, ...draft.render, ...patch } });
  const setFigure = (i: number, patch: Partial<StagingFigureRender>, saveNow = false) =>
    change({ ...draft, characters: draft.characters.map((x, j) => (j === i ? { ...x, render: { ...noFigure, ...x.render, ...patch } } : x)) }, saveNow);
  const nums = 'mt-1 w-full min-w-0 rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500';

  return (
    <section ref={root} id="blender-reference" aria-label="Blender reference video" className={`scroll-mt-4 rounded-lg border bg-neutral-900/50 p-3 ${draft.enabled ? 'border-2 border-accent/70' : 'border-neutral-800'}`}>
      <label className="flex items-start gap-2 text-sm text-neutral-100">
        <input type="checkbox" checked={draft.enabled} onChange={(e) => change({ ...draft, enabled: e.target.checked }, true)} className="mt-0.5" />
        <span>
          <span className="font-semibold">This scene starts from a Blender reference video</span>
          <span className="mt-0.5 block text-xs font-normal text-neutral-400">
            Optional. For a scene where the camera move or a character's path must be exact: render a rough grey version in Blender, add it in Flow as a reference video, and give Flow the prompt below with it.
          </span>
        </span>
      </label>

      {draft.enabled && (
        <div className="mt-3 space-y-4">
          <p className="rounded bg-neutral-800/50 p-2 text-xs text-neutral-300">
            Three steps, in this order. <strong className="font-semibold text-neutral-100">1</strong> describe the scene here, <strong className="font-semibold text-neutral-100">2</strong> render it in Google Colab, <strong className="font-semibold text-neutral-100">3</strong> generate it in Google Flow. This scene's files are <code className="text-neutral-200">{shotFile(scene.scene, 'mp4')}</code> (the render) and <code className="text-neutral-200">{shotFile(scene.scene, 'txt')}</code> (the prompt).
          </p>
          <StepHeading n={1} where="In this app" title="describe the scene" id={`blender-step1-${scene.scene}`} />
          {scene.lip_sync && (
            <p role="note" className="rounded border border-sky-800/60 bg-sky-950/30 p-2 text-xs text-sky-100">
              This is a singing scene. A grey stand-in has no face, so Flow will invent one. A reference video suits wide and moving shots better than close-ups of the singer.
            </p>
          )}

          <label className="block text-xs text-neutral-300">
            Camera move to keep
            <textarea rows={2} value={draft.camera} onChange={(e) => change({ ...draft, camera: e.target.value })} onBlur={commit} placeholder="a locked-off camera, or a slow, smooth 90-degree arc around the set at a constant height" className={`${field} mt-1`} />
          </label>
          <label className="block text-xs text-neutral-300">
            Camera height and angle to hold (optional)
            <input type="text" value={draft.angle} onChange={(e) => change({ ...draft, angle: e.target.value })} onBlur={commit} placeholder="elevated, looking down about 30 degrees, no horizon visible" className={`${field} mt-1`} />
          </label>
          <fieldset className="rounded border border-neutral-800 p-2">
            <legend className="px-1 text-xs text-neutral-300">Render numbers for the camera (optional; blank uses the value shown)</legend>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-xs text-neutral-400">
                Arc in degrees (0 is locked off)
                <input type="text" inputMode="decimal" value={draft.render?.arc ?? ''} onChange={(e) => setCamera({ arc: e.target.value })} onBlur={commit} placeholder={String(effective.orbit_deg)} className={nums} />
              </label>
              <label className="text-xs text-neutral-400">
                Distance in metres
                <input type="text" inputMode="decimal" value={draft.render?.distance ?? ''} onChange={(e) => setCamera({ distance: e.target.value })} onBlur={commit} placeholder={String(effective.radius)} className={nums} />
              </label>
              <label className="text-xs text-neutral-400">
                Height in metres
                <input type="text" inputMode="decimal" value={draft.render?.height ?? ''} onChange={(e) => setCamera({ height: e.target.value })} onBlur={commit} placeholder={String(effective.height)} className={nums} />
              </label>
            </div>
          </fieldset>

          <fieldset className="space-y-1.5">
            <legend className="text-xs text-neutral-300">Objects in the reference, and what each becomes</legend>
            {draft.objects.map((o, i) => (
              <div key={i} className="flex flex-wrap items-center gap-1.5">
                <input type="text" aria-label={`Object ${i + 1}: how the reference shows it`} value={o.name} onChange={(e) => change({ ...draft, objects: draft.objects.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} onBlur={commit} placeholder="the large central box" className={`${field} min-w-0 flex-1 basis-40`} />
                <input type="text" aria-label={`Object ${i + 1}: what it becomes`} value={o.becomes} onChange={(e) => change({ ...draft, objects: draft.objects.map((x, j) => (j === i ? { ...x, becomes: e.target.value } : x)) })} onBlur={commit} placeholder="a rooftop air-conditioning unit with fan grilles" className={`${field} min-w-0 flex-[2] basis-56`} />
                <button type="button" aria-label={`Remove object ${i + 1}`} onClick={() => change({ ...draft, objects: draft.objects.filter((_, j) => j !== i) }, true)} className={small}>Remove</button>
              </div>
            ))}
            <button type="button" onClick={() => change({ ...draft, objects: [...draft.objects, { name: '', becomes: '' }] })} disabled={draft.objects.length >= MAX_OBJECTS} className={small}>Add object</button>
          </fieldset>

          <fieldset className="space-y-1.5">
            <legend className="text-xs text-neutral-300">Stand-in figures: who they are, what they become, how they move</legend>
            {draft.characters.map((c, i) => (
              <div key={i} className="space-y-1 rounded border border-neutral-800/70 p-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <input type="text" aria-label={`Figure ${i + 1}: how to tell it apart`} value={c.who} onChange={(e) => change({ ...draft, characters: draft.characters.map((x, j) => (j === i ? { ...x, who: e.target.value } : x)) })} onBlur={commit} placeholder="the tall slim figure in the back lane" className={`${field} min-w-0 flex-1 basis-40`} />
                <input type="text" aria-label={`Figure ${i + 1}: what it becomes`} value={c.becomes} onChange={(e) => change({ ...draft, characters: draft.characters.map((x, j) => (j === i ? { ...x, becomes: e.target.value } : x)) })} onBlur={commit} placeholder="a man in a long dark trench coat" className={`${field} min-w-0 flex-1 basis-40`} />
                <input type="text" aria-label={`Figure ${i + 1}: how it moves`} value={c.motion} onChange={(e) => change({ ...draft, characters: draft.characters.map((x, j) => (j === i ? { ...x, motion: e.target.value } : x)) })} onBlur={commit} placeholder="walks left to right in a perfectly straight line, facing the way he walks" className={`${field} min-w-0 flex-[2] basis-56`} />
                <button type="button" aria-label={`Remove figure ${i + 1}`} onClick={() => change({ ...draft, characters: draft.characters.filter((_, j) => j !== i) }, true)} className={small}>Remove</button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className="text-xs text-neutral-400">
                  Lane (m)
                  <input type="text" inputMode="decimal" aria-label={`Figure ${i + 1}: lane in metres`} value={c.render?.lane ?? ''} onChange={(e) => setFigure(i, { lane: e.target.value })} onBlur={commit} placeholder={String(effective.figures[i]?.y ?? '')} className={nums} />
                </label>
                <label className="text-xs text-neutral-400">
                  Walks
                  <select aria-label={`Figure ${i + 1}: direction`} value={c.render?.direction ?? ''} onChange={(e) => setFigure(i, { direction: e.target.value as StagingFigureRender['direction'] }, true)} className={nums}>
                    <option value="">{effective.figures[i]?.direction === -1 ? 'right to left' : 'left to right'} (default)</option>
                    <option value="right">left to right</option>
                    <option value="left">right to left</option>
                  </select>
                </label>
                <label className="text-xs text-neutral-400">
                  Walk length (m)
                  <input type="text" inputMode="decimal" aria-label={`Figure ${i + 1}: walk length in metres`} value={c.render?.walk ?? ''} onChange={(e) => setFigure(i, { walk: e.target.value })} onBlur={commit} placeholder={String(effective.figures[i]?.span ?? '')} className={nums} />
                </label>
                <label className="text-xs text-neutral-400">
                  Body height (m)
                  <input type="text" inputMode="decimal" aria-label={`Figure ${i + 1}: body height in metres`} value={c.render?.bodyHeight ?? ''} onChange={(e) => setFigure(i, { bodyHeight: e.target.value })} onBlur={commit} placeholder={String(effective.figures[i]?.body_h ?? '')} className={nums} />
                </label>
              </div>
              </div>
            ))}
            <button type="button" onClick={() => change({ ...draft, characters: [...draft.characters, { who: '', becomes: '', motion: '' }] })} disabled={draft.characters.length >= MAX_CHARACTERS} className={small}>Add figure</button>
          </fieldset>

          <label className="block text-xs text-neutral-300">
            The finished look
            <textarea rows={2} value={draft.look} onChange={(e) => change({ ...draft, look: e.target.value })} onBlur={commit} placeholder="moody nighttime city rooftop, wet concrete, soft blue and magenta neon light, light haze" className={`${field} mt-1`} />
          </label>

          {missing.length > 0 && (
            <p role="status" className="text-xs text-amber-300">
              Still needed before this scene's prompt file is exported: {missing.join(' and ')}.
            </p>
          )}

          {notes.map((n) => (
            <p key={n} role="note" className="rounded border border-amber-700/60 bg-amber-950/20 p-2 text-xs text-amber-200">
              {n}
            </p>
          ))}

          <StepHeading n={2} where="In Google Colab" title="render the grey video" id={`blender-step2-${scene.scene}`} />
          <ol className="list-decimal space-y-1 pl-5 text-xs text-neutral-300">
            <li>First time only: click <strong className="font-medium text-neutral-100">Download render notebook</strong>, open it in Google Colab (File, Upload notebook) and run its first cell once.</li>
            <li>Click <strong className="font-medium text-neutral-100">Copy SHOTS block</strong> below (it covers this scene only). In Colab, paste it over the <code className="text-neutral-200">SHOTS</code> list in the render cell, choose a GPU runtime and run the cell.</li>
            <li>It shows this scene's middle frame first. If the heads are cut off or the figures overlap, press Stop and change the numbers above. Otherwise leave it running.</li>
            <li>When it finishes, <code className="text-neutral-200">{shotFile(scene.scene, 'mp4')}</code> is in your Drive, in <code className="text-neutral-200">BlenderRenders/shots</code>. Download it.</li>
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton text={shotsBlock([{ ...scene, staging: { ...draft, enabled: true } }]) ?? ''} label="Copy SHOTS block" ariaLabel={`Copy SHOTS block for scene ${scene.scene}`} />
            <button type="button" aria-label={`Download render notebook, scene ${scene.scene}`} onClick={() => downloadBlob(new Blob([notebookTemplate], { type: 'application/x-ipynb+json' }), 'render-shots.ipynb')} className={small}>Download render notebook</button>
          </div>

          <StepHeading n={3} where="In Google Flow" title="generate the scene" id={`blender-step3-${scene.scene}`} />
          <ol className="list-decimal space-y-1 pl-5 text-xs text-neutral-300">
            <li>In Flow, add <code className="text-neutral-200">{shotFile(scene.scene, 'mp4')}</code> as a <strong className="font-medium text-neutral-100">reference video</strong> (Omni models). Add a character's anchor image too if you want their look.</li>
            <li>Click <strong className="font-medium text-neutral-100">Copy prompt</strong> below and paste it into Flow's prompt box.</li>
            <li>Press Generate yourself, then check the clip and tick the checklist.</li>
          </ol>
          <PromptPanel id={`reference-prompt-${scene.scene}`} title="Reference-video prompt" note={`for ${shotFile(scene.scene, 'mp4')}`} text={prompt} />
          <p className="text-xs text-neutral-400">
            This prompt replaces the text prompt for this scene. Flow generates from the reference video, so the app no longer sends the text prompt on its own for this scene (that would pay for the scene twice).
          </p>
        </div>
      )}
    </section>
  );
}
