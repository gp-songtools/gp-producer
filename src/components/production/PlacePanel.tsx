import { useState } from 'react';
import { leavePlace, ownObjects, placeFromLayout, placeSummary, usePlace } from '../../lib/places';
import { useProjectStore } from '../../store/projectStore';
import type { StagingLayout } from '../../types/blueprint';

const small = 'no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
const field = 'rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500';

/**
 * One set for several scenes shot in the same place (the apartment): pick a shared set for this scene, or make one from this scene's objects.
 * The shared objects then stand in the same spot in every scene that uses the set; this scene keeps its own camera, figures and props.
 */
export default function PlacePanel({ sceneNo, layout, onChange }: { sceneNo: number; layout: StagingLayout; onChange: (next: StagingLayout) => void }) {
  const places = useProjectStore((s) => s.project?.places) ?? [];
  const scenes = useProjectStore((s) => s.scenes);
  const [name, setName] = useState('');
  const [pick, setPick] = useState<number[] | null>(null);
  const place = places.find((p) => p.id === layout.place);
  const users = place ? scenes.filter((s) => s.staging?.layout?.place === place.id).map((s) => s.scene) : [];
  const summary = placeSummary(layout, places);
  const own = ownObjects(layout);

  const choose = (id: string) => {
    if (!id) return onChange(leavePlace(layout));
    const p = places.find((x) => x.id === id);
    if (p) onChange(usePlace(layout, p));
  };
  const make = async () => {
    const { place: p, layout: next } = placeFromLayout(name, layout, pick ?? undefined);
    await useProjectStore.getState().setPlaces([...places, p]);
    onChange(next);
    setName('');
    setPick(null);
  };
  const removeOwn = () => onChange({ ...layout, objects: layout.objects.filter((o) => o.fromPlace) });

  return (
    <div className="space-y-2 rounded border border-neutral-800 bg-neutral-950/40 p-2" aria-label="Shared set">
      <p className="text-xs text-neutral-300">
        <strong className="font-semibold text-neutral-100">Shared set.</strong> Scenes in the same place can share one set, so the room's furniture stands in the same spot in every scene. Each scene then adds only its camera, its figures and any props of its own.
      </p>
      <label className="flex flex-wrap items-center gap-2 text-xs text-neutral-300">
        This scene's set
        <select aria-label={`Shared set for scene ${sceneNo}`} value={place?.id ?? ''} onChange={(e) => choose(e.target.value)} className={field}>
          <option value="">its own set only</option>
          {places.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.objects.length} objects)</option>)}
        </select>
      </label>
      {summary && (
        <p className="text-xs text-neutral-400">
          {summary} Used by scene{users.length === 1 ? '' : 's'} {users.join(', ')}. Moving or changing a shared object here changes it in all of them.
        </p>
      )}
      {place && own.length > 0 && (
        <p className="text-xs text-amber-200/90">
          This scene still has {own.length} object{own.length === 1 ? '' : 's'} of its own ({own.map((o) => o.name).join(', ')}). Remove any the shared set already has, so the room is not furnished twice.{' '}
          <button type="button" onClick={removeOwn} className="underline hover:text-amber-100">Remove all of this scene's own objects</button>
        </p>
      )}
      {!place && layout.objects.length > 0 && (
        <details className="text-xs text-neutral-300" open={pick !== null} onToggle={(e) => setPick((e.target as HTMLDetailsElement).open ? (pick ?? layout.objects.map((_, i) => i)) : null)}>
          <summary className="cursor-pointer">Make a shared set from this scene's objects</summary>
          <div className="mt-1.5 space-y-1">
            <p className="text-neutral-400">Tick the furniture that belongs to the place (couch, shelf, TV, lamp, door). Leave props that only this scene has unticked.</p>
            {layout.objects.map((o, i) => (
              <label key={i} className="flex items-center gap-1.5">
                <input type="checkbox" checked={pick?.includes(i) ?? true} onChange={(e) => setPick((cur) => { const c = cur ?? layout.objects.map((_, j) => j); return e.target.checked ? [...c, i] : c.filter((j) => j !== i); })} />
                {o.name}
              </label>
            ))}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input type="text" aria-label="Name of the shared set" value={name} onChange={(e) => setName(e.target.value)} placeholder="Apartment" className={field} />
              <button type="button" disabled={!name.trim() || (pick?.length ?? 1) === 0} onClick={() => void make()} className={small}>Make the shared set</button>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}
