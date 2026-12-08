import { useEffect, useRef, useState } from 'react';
import { useGreyStill } from '../../hooks/useGreyStill';
import { imagesForOwner } from '../../lib/anchorImages';
import { ApiError, BlueprintError, isAbort } from '../../lib/api/errors';
import { suggestEnvironmentClay } from '../../lib/api/environmentFlow';
import { renderShotFor } from '../../lib/export/shotsBlock';
import { prepareReference } from '../../lib/image';
import { placeViewLayout } from '../../lib/places';
import { emptyStaging } from '../../lib/referencePrompt';
import { useImageStore } from '../../store/imageStore';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { LayoutObject } from '../../types/blueprint';
import { anchorOwner, type Place, type StoredAnchor } from '../../types/project';
import SetNumbers from '../production/SetNumbers';
import TopDownMap from '../production/TopDownMap';

const btn = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
const field = 'rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500';

/** A picture of a clay model on its own, from high above a corner. */
function ModelStill({ place, label }: { place: Place; label: string }) {
  const shot = place.objects.length ? renderShotFor({ scene: 0, base_sec: 1 }, { ...emptyStaging(), enabled: true, layout: placeViewLayout(place) }) : null;
  const { url, error } = useGreyStill(shot);
  return (
    <div className="aspect-video w-full overflow-hidden rounded border border-neutral-800 bg-black">
      {url ? <img src={url} alt={label} className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-[11px] text-neutral-600">{error || (shot ? 'Drawing…' : 'No objects')}</div>}
    </div>
  );
}

type View = '3d' | 'map';

/** The model as a 3D picture or as a labelled map from above, with a switch between the two. */
function ModelView({ place, label, view, onView }: { place: Place; label: string; view: View; onView: (v: View) => void }) {
  const { camera: _c, ...noCamera } = placeViewLayout(place);
  void _c;
  const tab = (v: View, text: string) => (
    <button type="button" aria-pressed={view === v} onClick={() => onView(v)} className={`${btn} ${view === v ? 'border-accent text-accent' : ''}`}>{text}</button>
  );
  return (
    <div className="space-y-1.5">
      <div role="group" aria-label={`Show ${label} as`} className="flex gap-1.5">
        {tab('3d', '3D view')}
        {tab('map', 'Map')}
      </div>
      {view === '3d' ? <ModelStill place={place} label={`${label} from above`} /> : <TopDownMap layout={noCamera} labels />}
    </div>
  );
}

/**
 * The grey clay model of an environment (the apartment): the furniture that stands in the same spot in every scene that calls for this
 * environment. Made once here, by Claude from the environment's description and image, or taken from a scene's set. Every scene with this
 * environment attached then uses it, adding only its own camera, figures and props.
 */
export default function EnvironmentClay({ anchor }: { anchor: StoredAnchor }) {
  const places = useProjectStore((s) => s.project?.places) ?? [];
  const scenes = useProjectStore((s) => s.scenes);
  const images = useImageStore((s) => s.images);
  const hasKey = useSettingsStore((s) => !!s.anthropicKey);
  const place = places.find((p) => p.id === anchor.id);
  const here = scenes.filter((s) => s.anchor_ids.includes(anchor.id));
  const withSets = here.filter((s) => (s.staging?.layout?.objects.length ?? 0) > 0);
  const [request, setRequest] = useState('');
  const [asking, setAsking] = useState(false);
  const [proposal, setProposal] = useState<{ objects: LayoutObject[]; sky?: number; notes: string } | null>(null);
  const [error, setError] = useState<{ message: string; problems: string[] } | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  const [clearOwn, setClearOwn] = useState(true);
  const [view, setView] = useState<View>('3d');
  const save = (next: Place | null, replacing = false) =>
    useProjectStore.getState().setPlaces(next ? (place ? places.map((p) => (p.id === next.id ? next : p)) : [...places, next]) : places.filter((p) => p.id !== anchor.id), replacing && clearOwn ? { clearOwnIn: anchor.id } : undefined);
  const asPlace = (objects: LayoutObject[], sky?: number): Place => ({ id: anchor.id, name: anchor.name, objects, ...(sky !== undefined ? { sky } : {}) });

  const ask = async () => {
    const { anthropicKey, settings } = useSettingsStore.getState();
    const c = new AbortController();
    ctrl.current = c;
    setAsking(true);
    setError(null);
    setProposal(null);
    try {
      const [img] = imagesForOwner(images, anchorOwner(anchor.id));
      const image = img ? await prepareReference(img.blob) : undefined;
      const clay = await suggestEnvironmentClay({
        apiKey: anthropicKey,
        model: settings.claudeModel,
        effort: settings.claudeEffort === 'default' ? undefined : settings.claudeEffort,
        signal: c.signal,
        image,
        inputs: { name: anchor.name, prompt: anchor.prompt, scenes: here.map((s) => ({ scene: s.scene, text: s.base_prompt })), request },
      });
      if (!c.signal.aborted) setProposal(clay);
    } catch (e) {
      if (isAbort(e)) return;
      if (e instanceof ApiError) setError({ message: e.message, problems: [] });
      else if (e instanceof BlueprintError) setError({ message: e.message, problems: e.problems });
      else setError({ message: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, problems: [] });
    } finally {
      ctrl.current = null;
      setAsking(false);
    }
  };

  const layout = place ? placeViewLayout(place) : null;
  const setObjects = (objects: LayoutObject[]) => place && void save({ ...place, objects });

  return (
    <section aria-label={`${anchor.name} clay model`} className="no-print mt-3 space-y-2 rounded border border-neutral-800 p-2">
      <p className="text-xs text-neutral-300">
        <strong className="font-semibold text-neutral-100">Clay model.</strong> The grey 3D model of this place: the furniture stands in the same spot in every scene that calls for {anchor.name}
        {here.length ? ` (scene${here.length === 1 ? '' : 's'} ${here.map((s) => s.scene).join(', ')})` : ''}. Each scene adds only its camera, its figures and props of its own.
      </p>

      {place && layout && (
        <>
          <ModelView place={place} label={`${anchor.name} clay model`} view={view} onView={setView} />
          <fieldset className="space-y-1">
            <legend className="text-xs text-neutral-300">{place.objects.length} objects. Say what each one becomes.</legend>
            {place.objects.map((o, i) => (
              <label key={i} className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-300">
                <span className="w-48 shrink-0 text-neutral-100">{o.name}</span>
                <input type="text" aria-label={`${anchor.name} model, ${o.name}: what it becomes`} defaultValue={o.becomes} onBlur={(e) => e.target.value !== o.becomes && setObjects(place.objects.map((x, j) => (j === i ? { ...x, becomes: e.target.value } : x)))} className={`${field} min-w-0 flex-1`} />
                <button type="button" aria-label={`Remove ${o.name} from the ${anchor.name} model`} onClick={() => setObjects(place.objects.filter((_, j) => j !== i))} className={btn}>Remove</button>
              </label>
            ))}
          </fieldset>
          <details className="rounded border border-neutral-800 p-2">
            <summary className="cursor-pointer text-xs text-neutral-300">Position and size of the objects</summary>
            <div className="mt-2"><SetNumbers layout={layout} onChange={(next) => setObjects(next.objects)} /></div>
          </details>
          <button type="button" onClick={() => void save(null)} className={btn} title="The scenes keep these objects as their own.">Remove the clay model</button>
        </>
      )}

      <div className="space-y-1.5">
        <label className="block text-xs text-neutral-400">
          {place ? 'Ask Claude for a new model (optional direction)' : 'Build it with Claude (optional direction)'}
          <input type="text" value={request} onChange={(e) => setRequest(e.target.value)} placeholder="cramped, about 3.5 by 4.5 m; door on the left wall" className={`${field} mt-1 w-full`} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void ask()} disabled={asking || !hasKey} title={hasKey ? "Claude reads this environment's description, its image and the scenes set here" : 'Add an Anthropic API key in Settings'} className={btn}>
            {asking ? 'Asking Claude…' : place ? 'Suggest a new clay model' : 'Build the clay model with Claude'}
          </button>
          {asking && <button type="button" onClick={() => ctrl.current?.abort()} className={btn}>Cancel</button>}
          {!place && withSets.map((s) => (
            <button key={s.scene} type="button" onClick={() => void save(asPlace(s.staging!.layout!.objects.map(({ fromPlace: _f, ...o }) => o), s.staging!.layout!.sky), true)} className={btn} title={`Scene ${s.scene}'s grey set becomes the model. Remove any props only that scene has afterwards.`}>
              Take scene {s.scene}'s set
            </button>
          ))}
        </div>
        {withSets.length > 0 && (
          <label className="flex items-start gap-1.5 text-xs text-neutral-400">
            <input type="checkbox" checked={clearOwn} onChange={(e) => setClearOwn(e.target.checked)} className="mt-0.5" />
            <span>When a model is taken or accepted, scenes {withSets.map((s) => s.scene).join(', ')} drop their own copies of the furniture and use the model; they keep their camera and figures. Their own props go too: add back any a scene needs.</span>
          </label>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded border border-red-800 bg-red-950/30 p-2 text-xs text-red-200">
          {error.message}
          {error.problems.length > 0 && <ul className="mt-1 list-disc pl-5 font-mono">{error.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        </div>
      )}

      {proposal && (
        <div role="region" aria-label="Suggested clay model" className="space-y-1.5 rounded border border-accent/50 p-2 text-xs text-neutral-200">
          <ModelView place={asPlace(proposal.objects, proposal.sky)} label={`Suggested ${anchor.name} clay model`} view={view} onView={setView} />
          <ul className="list-disc pl-5 text-neutral-300">{proposal.objects.map((o, i) => <li key={i}>{o.name}: {o.becomes || 'not said'}</li>)}</ul>
          {proposal.notes && <p className="text-neutral-400">{proposal.notes}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { void save(asPlace(proposal.objects, proposal.sky), true); setProposal(null); }} className={`${btn} border-accent text-accent`}>
              {place ? 'Use this model instead' : 'Use this model'}
            </button>
            <button type="button" onClick={() => setProposal(null)} className={btn}>Discard</button>
          </div>
        </div>
      )}
    </section>
  );
}
