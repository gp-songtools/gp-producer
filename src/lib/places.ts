import type { LayoutObject, Staging, StagingLayout } from '../types/blueprint';
import type { Place } from '../types/project';

/**
 * Shared sets. A place (one apartment) holds the objects that stand in the same spot in every scene shot there. A scene that uses a place
 * gets a copy of those objects in its own layout, marked `fromPlace`, so the renderer, the SHOTS block, the Blender notebook and the prompt
 * read one plain list as before. The scene adds only its camera, figures and props of its own. Changing a shared object in any scene
 * changes the place, and the place is copied again into every scene that uses it.
 */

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

/** A staging brought up to date with its place (unchanged when it has none, or is already the same). */
export function syncStaging(st: Staging, places: Place[]): Staging {
  const lay = st.layout;
  if (!lay?.place) return st;
  const place = places.find((p) => p.id === lay.place);
  if (!place) return { ...st, layout: leavePlace(lay) };
  const next = usePlace(lay, place);
  return JSON.stringify(next) === JSON.stringify(lay) ? st : { ...st, layout: next };
}

/** Plain words on what a scene's set is made of. */
export function placeSummary(lay: StagingLayout, places: Place[]): string | null {
  const place = lay.place ? places.find((p) => p.id === lay.place) : undefined;
  if (!place) return null;
  const own = ownObjects(lay).length;
  return `Stands in the shared set "${place.name}" (${sharedObjects(lay).length} object${sharedObjects(lay).length === 1 ? '' : 's'} in fixed places), plus ${own} object${own === 1 ? '' : 's'} of its own.`;
}
