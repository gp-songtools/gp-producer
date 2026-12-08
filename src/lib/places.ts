import type { LayoutObject, Staging, StagingLayout } from '../types/blueprint';
import type { Place } from '../types/project';

/**
 * Clay models of environments. Each environment anchor (the apartment) can have one clay model: a `Place` whose id is the anchor's id,
 * holding the objects that stand in the same spot in every scene shot there. A scene that calls for that environment (the anchor is in its
 * anchor_ids) gets a copy of those objects in its own layout, marked `fromPlace`, so the renderer, the SHOTS block, the Blender notebook and
 * the prompt read one plain list as before. The scene adds only its camera, figures and props of its own. Changing a model object in any
 * scene changes the model, and the model is copied again into every scene that calls for the environment.
 */

/** The clay model a scene stands in: that of the first environment it calls for that has one. */
export function placeForScene(anchorIds: readonly string[], places: readonly Place[] = []): Place | undefined {
  for (const id of anchorIds) {
    const p = places.find((x) => x.id === id);
    if (p) return p;
  }
  return undefined;
}

const strip = ({ fromPlace: _f, ...o }: LayoutObject): LayoutObject => (void _f, o);
const mark = (o: LayoutObject): LayoutObject => ({ ...strip(o), fromPlace: true });

/** The objects this scene adds to its place (all of them when it has no place). */
export const ownObjects = (lay: StagingLayout): LayoutObject[] => lay.objects.filter((o) => !o.fromPlace);
/** The place's objects as copied into this scene. */
export const sharedObjects = (lay: StagingLayout): LayoutObject[] => lay.objects.filter((o) => o.fromPlace);

/** The layout standing in `place`: the place's objects first, then the scene's own. The camera and figures are untouched. */
export function usePlace(lay: StagingLayout, place: Place): StagingLayout {
  return { ...lay, place: place.id, ...(place.sky !== undefined ? { sky: place.sky } : {}), objects: [...place.objects.map(mark), ...ownObjects(lay)] };
}

/** The layout out of its place: the shared objects are dropped, the scene's own are kept. */
export function leavePlace(lay: StagingLayout): StagingLayout {
  const { place: _p, ...rest } = lay;
  void _p;
  return { ...rest, objects: ownObjects(lay) };
}

/** The layout cut loose from its model (the model was removed, or the scene no longer calls for that environment): the model's objects stay, as the scene's own. */
export function keepAsOwn(lay: StagingLayout): StagingLayout {
  const { place: _p, ...rest } = lay;
  void _p;
  return { ...rest, objects: lay.objects.map(strip) };
}

/** A new place made from the chosen objects of a scene (by index; all when left out). The scene then stands in it. */
export function placeFromLayout(name: string, lay: StagingLayout, pick?: number[], id: string = crypto.randomUUID()): { place: Place; layout: StagingLayout } {
  const chosen = lay.objects.filter((_, i) => !pick || pick.includes(i));
  const place: Place = { id, name: name.trim() || 'Shared set', objects: chosen.map(strip), ...(lay.sky !== undefined ? { sky: lay.sky } : {}) };
  const rest = lay.objects.filter((o, i) => !(pick ? pick.includes(i) : true) && !o.fromPlace);
  return { place, layout: usePlace({ ...lay, objects: rest }, place) };
}

/** The place as this scene now has it: its shared objects, in order. Null when the scene does not stand in this place or nothing changed. */
export function placeEditedIn(lay: StagingLayout | undefined, place: Place): Place | null {
  if (!lay || lay.place !== place.id) return null;
  const objects = sharedObjects(lay).map(strip);
  const sky = lay.sky ?? place.sky;
  if (JSON.stringify(objects) === JSON.stringify(place.objects) && sky === place.sky) return null;
  return { ...place, objects, ...(sky !== undefined ? { sky } : {}) };
}

/** Moves one object between the scene's own and the shared ones (the place changes for every scene once saved). */
export function toggleShared(lay: StagingLayout, i: number): StagingLayout {
  if (!lay.place) return lay;
  const o = lay.objects[i];
  const flipped = o.fromPlace ? strip(o) : mark(o);
  const rest = lay.objects.filter((_, j) => j !== i);
  const objects = [...rest.filter((x) => x.fromPlace), ...(flipped.fromPlace ? [flipped] : []), ...rest.filter((x) => !x.fromPlace), ...(flipped.fromPlace ? [] : [flipped])];
  return { ...lay, objects };
}

/** A staging brought up to date with the clay model of its environment (the same object when nothing changes). A scene with no set of its own yet is left alone. */
export function syncStaging(st: Staging, place: Place | undefined): Staging {
  const lay = st.layout;
  if (!lay) return st;
  if (!place) return lay.place ? { ...st, layout: keepAsOwn(lay) } : st;
  const next = usePlace(lay, place);
  return JSON.stringify(next) === JSON.stringify(lay) ? st : { ...st, layout: next };
}

/** A layout to look at a clay model on its own: no figures, the camera high above the near left corner, looking at the middle. */
export function placeViewLayout(place: Place): StagingLayout {
  const xs = place.objects.flatMap((o) => [o.loc[0] - o.scale[0], o.loc[0] + o.scale[0]]);
  const ys = place.objects.flatMap((o) => [o.loc[1] - o.scale[1], o.loc[1] + o.scale[1]]);
  const top = Math.max(1, ...place.objects.map((o) => o.loc[2] + o.scale[2]));
  const [x0, x1, y0, y1] = xs.length ? [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] : [-2, 2, -2, 2];
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const span = Math.max(x1 - x0, y1 - y0, 2);
  const r = (v: number) => Math.round(v * 100) / 100;
  const pos: [number, number, number] = [r(cx - span * 0.55), r(cy - span * 1.05), r(top + span * 0.9)];
  return { camera: { start: pos, end: pos, target: [r(cx), r(cy), 0.6] }, lens: 24, ...(place.sky !== undefined ? { sky: place.sky } : {}), objects: place.objects, figures: [] };
}

/** Plain words on what a scene's set is made of. */
export function placeSummary(lay: StagingLayout, place: Place | undefined): string | null {
  if (!place || lay.place !== place.id) return null;
  const n = sharedObjects(lay).length;
  const own = ownObjects(lay).length;
  return `Uses the clay model of ${place.name} (${n} object${n === 1 ? '' : 's'} in fixed places), plus ${own} object${own === 1 ? '' : 's'} of its own.`;
}
