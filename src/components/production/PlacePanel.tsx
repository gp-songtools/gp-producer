import { useState } from 'react';
import { ownObjects, placeForScene, placeFromLayout, placeSummary } from '../../lib/places';
import { useProjectStore } from '../../store/projectStore';
import type { StagingLayout } from '../../types/blueprint';

const small = 'no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
const field = 'rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500';

/**
 * Which environment's clay model this scene stands in. Nothing to pick: a scene uses the model of the environment it calls for (its
 * environment anchor). When that environment has no model yet, this scene's objects can become it.
 */
export default function PlacePanel({ anchorIds, layout, onChange }: { anchorIds: string[]; layout: StagingLayout; onChange: (next: StagingLayout) => void }) {
  const places = useProjectStore((s) => s.project?.places);
  const scenes = useProjectStore((s) => s.scenes);
  const envs = useProjectStore((s) => s.anchors).filter((a) => a.category === 'environment' && anchorIds.includes(a.id));
  const [pick, setPick] = useState<number[] | null>(null);
  const [target, setTarget] = useState('');
  const place = placeForScene(anchorIds, places);
  if (!envs.length) return null;

  if (place) {
    const users = scenes.filter((s) => s.staging?.layout?.place === place.id).map((s) => s.scene);
    const own = ownObjects(layout);
    return (
      <div className="space-y-1.5 rounded border border-neutral-800 bg-neutral-950/40 p-2 text-xs text-neutral-300" aria-label="Environment clay model">
        <p>
          <strong className="font-semibold text-neutral-100">{placeSummary(layout, place) ?? `Uses the clay model of ${place.name}.`}</strong> Scene{users.length === 1 ? '' : 's'} {users.join(', ')} use{users.length === 1 ? 's' : ''} it. Change the model on the Blueprint tab ({place.name} card), or move its objects here: every scene in {place.name} follows.
        </p>
        {own.length > 0 && (
          <p className="text-amber-200/90">
            This scene also has {own.length} object{own.length === 1 ? '' : 's'} of its own ({own.map((o) => o.name).join(', ')}). Keep only props this scene brings in; remove copies of furniture the model already has.{' '}
            <button type="button" onClick={() => onChange({ ...layout, objects: layout.objects.filter((o) => o.fromPlace) })} className="underline hover:text-amber-100">Remove all of this scene's own objects</button>
          </p>
        )}
      </div>
    );
  }

  const env = envs.find((e) => e.id === target) ?? envs[0];
  const make = async () => {
    const { place: p, layout: next } = placeFromLayout(env.name, layout, pick ?? undefined, env.id);
    await useProjectStore.getState().setPlaces([...(places ?? []), p]);
    onChange(next);
    setPick(null);
  };
  return (
    <div className="space-y-1.5 rounded border border-neutral-800 bg-neutral-950/40 p-2 text-xs text-neutral-300" aria-label="Environment clay model">
      <p>
        This scene calls for {envs.map((e) => e.name).join(' and ')}, which has no clay model yet. Build it on the Blueprint tab ({env.name} card), or take this scene's furniture as the model.
      </p>
      {layout.objects.length > 0 && (
        <details open={pick !== null} onToggle={(e) => setPick((e.target as HTMLDetailsElement).open ? (pick ?? layout.objects.map((_, i) => i)) : null)}>
          <summary className="cursor-pointer">Use this scene's objects as the clay model of {env.name}</summary>
          <div className="mt-1.5 space-y-1">
            <p className="text-neutral-400">Tick the furniture that belongs to the place. Leave props that only this scene has unticked.</p>
            {layout.objects.map((o, i) => (
              <label key={i} className="flex items-center gap-1.5">
                <input type="checkbox" checked={pick?.includes(i) ?? true} onChange={(e) => setPick((cur) => { const c = cur ?? layout.objects.map((_, j) => j); return e.target.checked ? [...c, i] : c.filter((j) => j !== i); })} />
                {o.name}
              </label>
            ))}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {envs.length > 1 && (
                <select aria-label="Which environment" value={env.id} onChange={(e) => setTarget(e.target.value)} className={field}>
                  {envs.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              )}
              <button type="button" disabled={(pick?.length ?? 1) === 0} onClick={() => void make()} className={small}>Make it the clay model of {env.name}</button>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}
