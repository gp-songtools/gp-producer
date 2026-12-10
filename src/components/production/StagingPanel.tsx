import { useSettingsStore } from '../../store/settingsStore';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import notebookTemplate from '../../../docs/templates/render-shots.ipynb?raw';
import { downloadBlob } from '../../lib/download';
import { shotFile } from '../../lib/export/shots';
import { renderShotFor, shotsBlock } from '../../lib/export/shotsBlock';
import { DEFAULT_NAMING, emptyStaging, figureWho, imageRefs, referencePromptFor, stagingMissing, stagingNotes, withSet, type ImageNaming } from '../../lib/referencePrompt';
import { STANDARD_SET } from '../../lib/renderSet';
import { useProjectStore } from '../../store/projectStore';
import type { Scene, Staging, StagingCameraRender, StagingFigureRender } from '../../types/blueprint';
import CopyButton from '../ui/CopyButton';
import { FIGURE_COLOR_NAMES } from '../../lib/figureColors';
import { spreadGreys } from '../../lib/greySpread';
import { layoutWarnings } from '../../lib/stagingSuggestion';
import { fillImageNames } from '../../lib/anchorNames';
import PromptPanel from './PromptPanel';
import CameraFields from './CameraFields';
import ClayPanel from './ClayPanel';
import GreyVideoPicker from './GreyVideoPicker';
import FigureFields from './FigureFields';
import SetNumbers from './SetNumbers';
import SetView from './SetView';
import OmniPanel from './OmniPanel';
import ResultLog from './ResultLog';
import SuggestSetPanel from './SuggestSetPanel';
import PlacePanel from './PlacePanel';
import { placeForScene, toggleShared } from '../../lib/places';

const field = 'w-full rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500';
const small = 'no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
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
  const lipSyncOn = useSettingsStore((st) => st.settings.lipSync);
  const [draft, setDraft] = useState<Staging>(withSet(scene.staging ?? emptyStaging()));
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

  // Another scene changed the shared set: take the new copy, unless this panel has typing not yet saved.
  useEffect(() => {
    if (!dirty.current && scene.staging && scene.staging !== latest.current) {
      const w = withSet(scene.staging);
      latest.current = w;
      setDraft(w);
    }
  }, [scene.staging]);

  const change = (next: Staging, saveNow = false) => {
    latest.current = next;
    dirty.current = true;
    setDraft(next);
    if (saveNow) commit();
  };

  const place = useProjectStore((s) => placeForScene(scene.anchor_ids, s.project?.places));
  const missing = stagingMissing(draft);
  const lay = draft.layout;
  const autoGrey = lay?.autoShade ? spreadGreys(lay, scene.base_sec) : null;
  const notes = [...stagingNotes(draft), ...(lay ? layoutWarnings(lay, scene.base_sec, draft.characters.map((c) => `${c.who} ${c.becomes} ${c.motion}`)) : [])];
  const footer = useProjectStore((s) => s.project?.referenceFooter ?? '');
  const style = useProjectStore((s) => s.project?.targetStyle ?? '');
  const naming: ImageNaming = useProjectStore((s) => s.project?.imageNaming) ?? DEFAULT_NAMING;
  const refs = imageRefs(draft);
  const allAnchors = useProjectStore((s) => s.anchors);
  // The scene image, figure and prop names the anchors attached to this scene would fill in, where nothing is typed yet.
  const named = fillImageNames(draft, allAnchors.filter((a) => scene.anchor_ids.includes(a.id)));
  const prompt = referencePromptFor(scene, draft, footer, style, naming);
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
      {place && (
        <p role="note" data-clay-model className="mt-2 rounded border border-accent/40 bg-neutral-950/40 p-2 text-xs text-neutral-300">
          <strong className="font-semibold text-neutral-100">Clay model: {place.name}</strong> ({place.objects.length} objects). This scene calls for {place.name}, so its grey set and grey video stand in that model.
          {!draft.enabled && ' Tick the box above to see it here, set the camera and make the grey video.'}
        </p>
      )}

      {draft.enabled && (
        <div className="mt-3 space-y-4">
          <p className="rounded bg-neutral-800/50 p-2 text-xs text-neutral-300">
            Four steps, in this order. <strong className="font-semibold text-neutral-100">1</strong> describe the scene here, <strong className="font-semibold text-neutral-100">2</strong> render it in Google Colab, <strong className="font-semibold text-neutral-100">3</strong> generate it in Google Flow, <strong className="font-semibold text-neutral-100">4</strong> record how it went. This scene's files are <code className="text-neutral-200">{shotFile(scene.scene, 'mp4')}</code> (the render) and <code className="text-neutral-200">{shotFile(scene.scene, 'txt')}</code> (the prompt).
          </p>
          <StepHeading n={1} where="In this app" title="describe the scene" id={`blender-step1-${scene.scene}`} />
          {lipSyncOn && scene.lip_sync && (
            <p role="note" className="rounded border border-sky-800/60 bg-sky-950/30 p-2 text-xs text-sky-100">
              This is a singing scene. A grey stand-in has no face, so Flow will invent one. A reference video suits wide and moving shots better than close-ups of the singer.
            </p>
          )}

          <SuggestSetPanel scene={scene} draft={draft} onApply={(next) => change(next, true)} />
          {lay && <PlacePanel anchorIds={scene.anchor_ids} layout={lay} onChange={(next) => change({ ...draft, layout: next }, true)} />}

          <label className="block text-xs text-neutral-300">
            Camera move to keep
            <textarea rows={2} value={draft.camera} onChange={(e) => change({ ...draft, camera: e.target.value })} onBlur={commit} placeholder="a locked-off camera, or a slow, smooth 90-degree arc around the set at a constant height" className={`${field} mt-1`} />
          </label>
          <label className="block text-xs text-neutral-300">
            Camera height and angle to hold (optional)
            <input type="text" value={draft.angle} onChange={(e) => change({ ...draft, angle: e.target.value })} onBlur={commit} placeholder="elevated, looking down about 30 degrees, no horizon visible" className={`${field} mt-1`} />
          </label>
          {lay ? (
            <>
              {lay.camera ? (
                <CameraFields
                  camera={lay.camera}
                  onChange={(camera) => change({ ...draft, layout: { ...lay, camera } }, true)}
                  lens={lay.lens}
                  onLens={(mm) => change({ ...draft, layout: (({ lens: _l, ...rest }) => (mm === undefined ? rest : { ...rest, lens: mm }))(lay) }, true)}
                />
              ) : (
                <p className="text-xs text-neutral-400">
                  This set has no camera path, so the clay uses a high camera 16 m from the middle.{' '}
                  <button type="button" onClick={() => change({ ...draft, layout: { ...lay, camera: { start: [0, -5, 1.6], end: [0, -5, 1.6], target: [0, 0, 1] } } }, true)} className="underline hover:text-neutral-200">
                    Give it a camera path
                  </button>{' '}
                  (a locked camera 5 m back at eye level, to edit below).
                </p>
              )}
              {!lay.camera && <p className="text-xs text-neutral-500">Lens {lay.lens ?? 35} mm.</p>}
              <details open className="rounded border border-neutral-800 p-2">
                <summary className="cursor-pointer text-xs text-neutral-300">See the set: a map from above, or the clay render, second by second</summary>
                <div className="mt-2"><SetView layout={lay} shot={effective} sceneNo={scene.scene} /></div>
              </details>
              <details className="rounded border border-neutral-800 p-2">
                <summary className="cursor-pointer text-xs text-neutral-300">Position and size of the objects, and move several together</summary>
                <div className="mt-2"><SetNumbers layout={lay} onChange={(next) => change({ ...draft, layout: next }, true)} /></div>
              </details>
            </>
          ) : (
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
          )}

          {lay ? (
            <fieldset className="space-y-1.5">
              <legend className="text-xs text-neutral-300">This scene's set has {lay.objects.length} object{lay.objects.length === 1 ? '' : 's'}. Say what each one becomes.</legend>
              {lay.objects.map((o, i) => (
                <label key={i} className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-300">
                  <span className="w-56 shrink-0 text-neutral-100">Object {i + 1}: {o.name} <span className="text-neutral-500">({o.shape} at {o.loc.join(', ')})</span>{lay.place && (
                    <label className="ml-1 inline-flex items-center gap-1 text-[11px] text-neutral-400" title="Part of the environment's clay model: it stands in the same place in every scene there, and changing it here changes it in all of them. Untick for a prop only this scene has.">
                      <input type="checkbox" aria-label={`Object ${i + 1}: part of the environment's clay model`} checked={!!o.fromPlace} onChange={() => change({ ...draft, layout: toggleShared(lay, i) }, true)} />
                      model
                    </label>
                  )}</span>
                  <input type="text" aria-label={`Object ${i + 1}: what ${o.name} becomes`} value={o.becomes} onChange={(e) => change({ ...draft, layout: { ...lay, objects: lay.objects.map((x, j) => (j === i ? { ...x, becomes: e.target.value } : x)) } })} onBlur={commit} className={`${field} min-w-0 flex-1 basis-56`} />
                  <input type="text" inputMode="decimal" aria-label={`Object ${i + 1}: shade`} defaultValue={o.shade ?? ''} placeholder={autoGrey?.objects[i] !== undefined ? String(autoGrey.objects[i]) : 'shade'} title="Its own grey: 0 black, 1 white. Blank is 0.5, or the grey chosen automatically." onBlur={(e) => {
                    const t = e.target.value.trim().replace(',', '.');
                    const v = t === '' ? undefined : Math.min(0.95, Math.max(0.05, Number(t)));
                    change({ ...draft, layout: { ...lay, objects: lay.objects.map((x, j) => (j === i ? { ...x, shade: v !== undefined && Number.isFinite(v) ? v : undefined } : x)) } }, true);
                  }} className={`${field} w-16`} />
                  <input type="text" aria-label={`Object ${i + 1}: its name in Flow`} value={o.asset ?? ''} onChange={(e) => change({ ...draft, layout: { ...lay, objects: lay.objects.map((x, j) => (j === i ? { ...x, asset: e.target.value || undefined } : x)) } })} onBlur={commit} placeholder="name in Flow" title="Only for a distinctive prop with its own image in Flow (a lantern, a car). The prompt then calls it @Name. Leave empty for ordinary set dressing." className={`${field} w-28`} />
                  <button type="button" aria-label={`Remove object ${i + 1}`} onClick={() => change({ ...draft, layout: { ...lay, objects: lay.objects.filter((_, j) => j !== i) } }, true)} className={small}>Remove</button>
                </label>
              ))}
              <label className="flex items-start gap-2 text-xs text-neutral-300">
                <input type="checkbox" checked={!!lay.autoShade} onChange={(e) => change({ ...draft, layout: { ...lay, autoShade: e.target.checked } }, true)} className="mt-0.5" />
                <span>
                  Spread the greys automatically. Things that overlap on the picture get different greys (between 0.3 and 0.8, clear of the dark sky) so Flow can tell them apart. A shade you type in a box always wins; the number shown faintly in a box is the automatic one.
                </span>
              </label>
              <button type="button" onClick={() => change((({ layout: _l, ...rest }) => rest)(draft), true)} className={small}>Use the grey rooftop set instead</button>
            </fieldset>
          ) : (
          <fieldset className="space-y-1.5">
            <legend className="text-xs text-neutral-300">The grey set has {STANDARD_SET.length} objects. Say what each one becomes.</legend>
            {STANDARD_SET.map((o, i) => (
              <label key={o.name} className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-300">
                <span className="w-56 shrink-0 text-neutral-100">Object {i + 1}: {o.name}</span>
                <input type="text" aria-label={`Object ${i + 1}: what ${o.name} becomes`} value={draft.objects[i]?.becomes ?? ''} onChange={(e) => change({ ...draft, objects: STANDARD_SET.map((x, j) => ({ name: x.name, becomes: j === i ? e.target.value : (draft.objects[j]?.becomes ?? '') })) })} onBlur={commit} placeholder={o.hint} className={`${field} min-w-0 flex-1 basis-56`} />
              </label>
            ))}
          </fieldset>
          )}

          <fieldset className="space-y-1.5">
            <legend className="text-xs text-neutral-300">Stand-in figures: {draft.characters.length} listed. Say what each becomes. Add or remove rows to match the scene.</legend>
            {draft.characters.map((c, i) => (
              <div key={i} className="space-y-1 rounded border border-neutral-800/70 p-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex min-w-0 flex-1 basis-40 flex-col"><span aria-hidden="true" className="text-[11px] text-neutral-400">1. Which figure (how to tell it apart)</span><input type="text" aria-label={`Figure ${i + 1}: how to tell it apart`} value={c.who} onChange={(e) => change({ ...draft, characters: draft.characters.map((x, j) => (j === i ? { ...x, who: e.target.value } : x)) })} onBlur={commit} placeholder={figureWho(i)} className={`${field} min-w-0`} /></div>
                <div className="flex min-w-0 flex-1 basis-32 flex-col"><span aria-hidden="true" className="text-[11px] text-neutral-400">2. Name in Flow (the prompt then says @Name)</span><input type="text" aria-label={`Figure ${i + 1}: its name in Flow`} value={c.asset ?? ''} onChange={(e) => change({ ...draft, characters: draft.characters.map((x, j) => (j === i ? { ...x, asset: e.target.value } : x)) })} onBlur={commit} placeholder="@Ghoul (its name in Flow)" title="The name of the character's image in Flow. The prompt then calls the character by it." className={`${field} min-w-0`} /></div>
                <div className="flex min-w-0 flex-1 basis-40 flex-col"><span aria-hidden="true" className="text-[11px] text-neutral-400">3. What it becomes</span><input type="text" aria-label={`Figure ${i + 1}: what it becomes`} value={c.becomes} onChange={(e) => change({ ...draft, characters: draft.characters.map((x, j) => (j === i ? { ...x, becomes: e.target.value } : x)) })} onBlur={commit} placeholder="a man in a long dark trench coat" className={`${field} min-w-0`} /></div>
                <div className="flex min-w-0 flex-1 basis-56 flex-col"><span aria-hidden="true" className="text-[11px] text-neutral-400">4. How it moves</span><input type="text" aria-label={`Figure ${i + 1}: how it moves`} value={c.motion} onChange={(e) => change({ ...draft, characters: draft.characters.map((x, j) => (j === i ? { ...x, motion: e.target.value } : x)) })} onBlur={commit} placeholder={`walks ${effective.figures[i]?.direction === -1 ? 'right to left' : 'left to right'} in a perfectly straight line (filled in for you if left blank)`} className={`${field} min-w-0`} /></div>
                <button type="button" aria-label={`Remove figure ${i + 1}`} onClick={() => change({ ...draft, characters: draft.characters.filter((_, j) => j !== i), ...(lay ? { layout: { ...lay, figures: lay.figures.filter((_, j) => j !== i) } } : {}) }, true)} className={small}>Remove</button>
              </div>
              {lay?.figures[i] ? (
                <>
                <p className="text-xs text-neutral-400">
                  From the set: {lay.figures[i].path ? `walks in from (${lay.figures[i].path![0].join(', ')}) to (${lay.figures[i].path![lay.figures[i].path!.length - 1].join(', ')})${lay.figures[i].t ? ` between ${lay.figures[i].t![0]} and ${lay.figures[i].t![1]} s` : ''}` : lay.figures[i].span === 0 ? `stands at (${lay.figures[i].x0 ?? 0}, ${lay.figures[i].y})` : `walks ${lay.figures[i].span} m in lane ${lay.figures[i].y}`}
                  {lay.figures[i].hat ? ', top hat' : ''}{lay.figures[i].rise ? `, rises ${lay.figures[i].rise![0]} to ${lay.figures[i].rise![1]} s` : ''}{lay.figures[i].nod ? `, nods ${lay.figures[i].nod![0]} to ${lay.figures[i].nod![1]} s` : ''}{(lay.figures[i].acts ?? []).map((a) => `, ${a.kind}s ${a.start} to ${a.end} s`).join('')}.
                  <label className="ml-2 inline-flex items-center gap-1">
                    Colour
                    <select aria-label={`Figure ${i + 1}: colour`} value={lay.figures[i].color ?? ''} onChange={(e) => change({ ...draft, layout: { ...lay, figures: lay.figures.map((x, j) => (j === i ? { ...x, color: (e.target.value || undefined) as typeof x.color } : x)) } }, true)} className={`${field} w-24`}>
                      <option value="">grey</option>
                      {FIGURE_COLOR_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <label className="ml-2 inline-flex items-center gap-1">
                    Shade (0 black, 1 white)
                    <input type="text" inputMode="decimal" aria-label={`Figure ${i + 1}: shade`} defaultValue={lay.figures[i].shade ?? ''} onBlur={(e) => {
                      const t = e.target.value.trim().replace(',', '.');
                      const v = t === '' ? undefined : Math.min(0.95, Math.max(0.05, Number(t)));
                      change({ ...draft, layout: { ...lay, figures: lay.figures.map((x, j) => (j === i ? { ...x, shade: v !== undefined && Number.isFinite(v) ? v : undefined } : x)) } }, true);
                    }} placeholder={autoGrey?.figures[i] !== undefined ? String(autoGrey.figures[i]) : '0.5'} className={`${field} w-14`} />
                  </label>
                </p>
                <FigureFields n={i + 1} figure={lay.figures[i]} clip={scene.base_sec} onChange={(f) => change({ ...draft, layout: { ...lay, figures: lay.figures.map((x, j) => (j === i ? f : x)) } }, true)} />
                </>
              ) : (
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
              )}
              </div>
            ))}
            <button type="button" onClick={() => change({ ...draft, characters: [...draft.characters, { who: figureWho(draft.characters.length), becomes: '', motion: '' }] })} disabled={draft.characters.length >= MAX_CHARACTERS} className={small}>Add figure</button>
          </fieldset>

          {named !== draft && (
            <p className="text-xs text-neutral-400">
              Some image names are empty, and this scene's anchors can fill them.{' '}
              <button type="button" onClick={() => change(named, true)} className="underline hover:text-neutral-200">Fill the names from this scene's anchors</button>{' '}
              ({[named.sceneAsset !== draft.sceneAsset && `scene image: ${named.sceneAsset}`, ...named.characters.map((c, i) => c.asset !== draft.characters[i]?.asset && `figure ${i + 1}: ${c.asset}`), ...(named.layout?.objects ?? []).map((o, i) => o.asset !== draft.layout?.objects[i]?.asset && `${o.name}: ${o.asset}`)].filter(Boolean).join(', ')}). The Gemini panel then shows a slot for each.
            </p>
          )}
          <label className="block text-xs text-neutral-300">
            Scene image name in Flow (optional)
            <input type="text" aria-label="Scene image name in Flow" value={draft.sceneAsset ?? ''} onChange={(e) => change({ ...draft, sceneAsset: e.target.value || undefined })} onBlur={commit} placeholder="Room" className={`${field} mt-1`} />
            <span className="mt-0.5 block text-neutral-500">If you attach a picture of the place (the first frame, a location image) and name it in Flow, type that name here. The prompt then says what it is for. Leave it empty when there is no scene image.</span>
          </label>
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

          <StepHeading n={2} where="In Google Colab, then here" title="render the grey video and add it" id={`blender-step2-${scene.scene}`} />
          <ol className="list-decimal space-y-1 pl-5 text-xs text-neutral-300">
            <li>First time only: click <strong className="font-medium text-neutral-100">Download render notebook</strong>, open it in Google Colab (File, Upload notebook) and run its setup cell once.</li>
            <li>Click <strong className="font-medium text-neutral-100">Copy SHOTS block</strong> below (it covers this scene only). In Colab, paste it over the <code className="text-neutral-200">SHOTS</code> list in the settings and SHOTS cell, choose a GPU runtime (Cycles only), then run that cell and the render cell below it.</li>
            <li>It shows this scene's middle frame first. If the heads are cut off or the figures overlap, press Stop and change the numbers above. Otherwise leave it running.</li>
            <li>When it finishes, <code className="text-neutral-200">{shotFile(scene.scene, 'mp4')}</code> is in your Drive, in <code className="text-neutral-200">BlenderRenders/shots</code>. Download it.</li>
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton text={shotsBlock([{ ...scene, staging: { ...draft, enabled: true } }]) ?? ''} label="Copy SHOTS block" ariaLabel={`Copy SHOTS block for scene ${scene.scene}`} />
            <button type="button" aria-label={`Download render notebook, scene ${scene.scene}`} onClick={() => downloadBlob(new Blob([notebookTemplate], { type: 'application/x-ipynb+json' }), 'render-shots.ipynb')} className={small}>Download render notebook</button>
          </div>
          <GreyVideoPicker scene={scene} />
          <ClayPanel scene={scene} draft={draft} />

          <StepHeading n={3} where="In Google Flow" title="generate the scene" id={`blender-step3-${scene.scene}`} />
          <ol className="list-decimal space-y-1 pl-5 text-xs text-neutral-300">
            <li>In Flow, add <code className="text-neutral-200">{shotFile(scene.scene, 'mp4')}</code> as a <strong className="font-medium text-neutral-100">reference video</strong> (Omni models). Add a character's anchor image too if you want their look: crop one view (the front view) from the character sheet, because a sheet with several views can make Flow draw several copies of the character.</li>
            {refs.length > 0 && (
              <li>
                {naming === 'order' ? 'Attach the images in this order (the prompt refers to them as the first, second and so on; the grey video can go anywhere): ' : 'Attach the images, then in the prompt box turn the first mention of each name into a chip (retype the @ and pick the image): '}
                {naming === 'order' ? refs.map((r, i) => `${i + 1}. ${r.name} (${r.label})`).join('; ') : refs.map((r) => `@${r.name} (${r.label})`).join('; ')}.
              </li>
            )}
            <li>Click <strong className="font-medium text-neutral-100">Copy prompt</strong> below and paste it into Flow's prompt box.</li>
            <li>Press Generate yourself, then check the clip and tick the checklist.</li>
          </ol>
          <PromptPanel id={`reference-prompt-${scene.scene}`} title="Reference-video prompt" note={`for ${shotFile(scene.scene, 'mp4')}`} text={prompt} />
          <p className="text-xs text-neutral-400">
            This prompt replaces the text prompt for this scene. Flow generates from the reference video, so the app no longer sends the text prompt on its own for this scene (that would pay for the scene twice).
          </p>

          <OmniPanel scene={scene} draft={draft} prompt={prompt} footer={footer} style={style} naming={naming} onChange={change} />

          <StepHeading n={4} where="In this app" title="record how it went" id={`blender-step4-${scene.scene}`} />
          <ResultLog scene={scene} draft={draft} footer={footer} style={style} naming={naming} onChange={change} />
        </div>
      )}
    </section>
  );
}
