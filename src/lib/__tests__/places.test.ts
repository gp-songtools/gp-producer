import { describe, expect, it } from 'vitest';
import { keepAsOwn, leavePlace, ownObjects, placeEditedIn, placeForScene, placeFromLayout, placeSummary, placeViewLayout, sharedObjects, syncStaging, toggleShared, usePlace } from '../places';
import { applySuggestion } from '../stagingSuggestion';
import { buildStagingUserMessage } from '../../prompts/stagingSuggestion';
import type { LayoutObject, Scene, Staging, StagingLayout } from '../../types/blueprint';
import type { Place } from '../../types/project';

const obj = (name: string, x: number): LayoutObject => ({ name, becomes: name, shape: 'cube', loc: [x, 1, 0.5], scale: [0.5, 0.5, 0.5] });
const cam = { start: [0, -4, 1.6], end: [0, -3, 1.6], target: [0, 0, 1] } as StagingLayout['camera'];
const lay = (objects: LayoutObject[]): StagingLayout => ({ camera: cam, objects, figures: [{ y: 0, span: 0 }] });
const apt: Place = { id: 'apt', name: 'Apartment', objects: [obj('the couch', 0), obj('the TV', 2)] };

describe('shared sets', () => {
  it('a scene in a place gets the place objects first, keeps its own, its camera and its figures', () => {
    const next = usePlace(lay([obj('the bucket', 1)]), apt);
    expect(next.place).toBe('apt');
    expect(next.objects.map((o) => o.name)).toEqual(['the couch', 'the TV', 'the bucket']);
    expect(sharedObjects(next)).toHaveLength(2);
    expect(ownObjects(next).map((o) => o.name)).toEqual(['the bucket']);
    expect(next.camera).toEqual(cam);
    expect(next.figures).toHaveLength(1);
  });

  it('using a place again replaces the old shared copy rather than adding a second one', () => {
    const once = usePlace(lay([obj('the bucket', 1)]), apt);
    const moved: Place = { ...apt, objects: [obj('the couch', -1), obj('the TV', 2)] };
    const twice = usePlace(once, moved);
    expect(twice.objects.map((o) => `${o.name}@${o.loc[0]}`)).toEqual(['the couch@-1', 'the TV@2', 'the bucket@1']);
  });

  it('leaving a place drops only the shared objects', () => {
    const out = leavePlace(usePlace(lay([obj('the bucket', 1)]), apt));
    expect(out.place).toBeUndefined();
    expect(out.objects.map((o) => o.name)).toEqual(['the bucket']);
  });

  it('makes a place from the ticked objects; the rest stay the scene own', () => {
    const { place, layout } = placeFromLayout('  Apartment ', lay([obj('the couch', 0), obj('the bucket', 1), obj('the TV', 2)]), [0, 2], 'p1');
    expect(place).toEqual({ id: 'p1', name: 'Apartment', objects: [obj('the couch', 0), obj('the TV', 2)] });
    expect(layout.place).toBe('p1');
    expect(layout.objects.map((o) => [o.name, !!o.fromPlace])).toEqual([['the couch', true], ['the TV', true], ['the bucket', false]]);
  });

  it('an edit of a shared object in one scene becomes the place; an edit of the scene own object does not', () => {
    const l = usePlace(lay([obj('the bucket', 1)]), apt);
    expect(placeEditedIn({ ...l, objects: l.objects.map((o) => (o.name === 'the bucket' ? { ...o, loc: [3, 3, 0.5] } : o)) }, apt)).toBeNull();
    const edited = placeEditedIn({ ...l, objects: l.objects.map((o) => (o.name === 'the TV' ? { ...o, loc: [2.5, 1, 0.5] } : o)) }, apt);
    expect(edited!.objects[1].loc).toEqual([2.5, 1, 0.5]);
    expect(edited!.objects.every((o) => o.fromPlace === undefined)).toBe(true);
    expect(placeEditedIn(l, { ...apt, id: 'other' })).toBeNull();
  });

  it('a scene uses the model of the first environment it calls for that has one', () => {
    const park: Place = { id: 'park', name: 'Park', objects: [] };
    expect(placeForScene(['character', 'apt', 'park'], [park, apt])).toBe(apt);
    expect(placeForScene(['character'], [apt])).toBeUndefined();
    expect(placeForScene(['apt'], undefined)).toBeUndefined();
  });

  it('brings a scene with a set up to date with its environment model, and gives a scene with no set the model with a starting camera', () => {
    const st = (l?: StagingLayout): Staging => ({ enabled: true, camera: '', angle: '', objects: [], characters: [], look: '', ...(l ? { layout: l } : {}) });
    const moved = { ...apt, objects: [obj('the couch', 5)] };
    // A scene with its own set, newly in a modelled environment: the model comes first, its own objects stay.
    expect(syncStaging(st(lay([obj('the bucket', 1)])), moved)!.layout!.objects.map((o) => `${o.name}@${o.loc[0]}`)).toEqual(['the couch@5', 'the bucket@1']);
    expect(syncStaging(st(usePlace(lay([]), apt)), moved)!.layout!.objects.map((o) => o.loc[0])).toEqual([5]);
    const same = st(usePlace(lay([]), moved));
    expect(syncStaging(same, moved)).toBe(same);
    const none = { ...st(), characters: [{ who: 'Dev', becomes: 'Dev', motion: 'walks in' }] };
    const given = syncStaging(none, moved)!;
    expect(given.layout!.place).toBe('apt');
    expect(given.layout!.objects.map((o) => o.name)).toEqual(['the couch']);
    expect(given.layout!.camera!.start).toEqual(given.layout!.camera!.end);
    expect(given.characters).toEqual(none.characters);
    const fresh = syncStaging(undefined, moved)!;
    expect(fresh.enabled).toBe(false);
    expect(fresh.layout!.place).toBe('apt');
    expect(syncStaging(undefined, undefined)).toBeUndefined();
    expect(syncStaging(st(), undefined)).toEqual(st());
    const plain = st(lay([obj('the bucket', 1)]));
    expect(syncStaging(plain, undefined)).toBe(plain);
  });

  it('when the model goes away, the scene keeps its furniture as its own', () => {
    const st: Staging = { enabled: true, camera: '', angle: '', objects: [], characters: [], look: '', layout: usePlace(lay([obj('the bucket', 1)]), apt) };
    const out = syncStaging(st, undefined)!.layout!;
    expect(out.place).toBeUndefined();
    expect(out.objects.map((o) => [o.name, o.fromPlace])).toEqual([['the couch', undefined], ['the TV', undefined], ['the bucket', undefined]]);
    expect(keepAsOwn(usePlace(lay([]), apt)).objects).toEqual(apt.objects);
  });

  it('views a model on its own from high above its near left corner, looking at its middle', () => {
    const v = placeViewLayout({ ...apt, sky: 0.3 });
    expect(v.figures).toEqual([]);
    expect(v.objects).toBe(apt.objects);
    expect(v.sky).toBe(0.3);
    const [x, y, z] = v.camera!.start;
    expect(x).toBeLessThan(1);
    expect(y).toBeLessThan(0);
    expect(z).toBeGreaterThan(2);
    expect(v.camera!.target).toEqual([1, 1, 0.6]);
  });

  it('ticks an object in or out of the shared set, keeping the shared ones first', () => {
    const l = usePlace(lay([obj('the bucket', 1)]), apt);
    const t = toggleShared(l, 2);
    expect(t.objects.map((o) => [o.name, !!o.fromPlace])).toEqual([['the couch', true], ['the TV', true], ['the bucket', true]]);
    expect(toggleShared(t, 0).objects.map((o) => [o.name, !!o.fromPlace])).toEqual([['the TV', true], ['the bucket', true], ['the couch', false]]);
  });

  it('says in plain words what the set is made of', () => {
    expect(placeSummary(usePlace(lay([obj('the bucket', 1)]), apt), apt)).toBe('Uses the clay model of Apartment (2 objects in fixed places), plus 1 object of its own.');
    expect(placeSummary(lay([]), apt)).toBeNull();
  });
});

describe('Claude set suggestions in a modelled environment', () => {
  const base: Staging = { enabled: true, camera: '', angle: '', objects: [], characters: [], look: '' };
  const suggestion = { camera_text: 'a slow push', angle_text: '', look: 'dim', lens: 35, sky: 0.1, camera: cam, objects: [obj('the couch', 9), obj('the remote', 0.5)], figures: [], notes: '' };

  it('puts the model in, adds only new props, and drops a repeat of a model object, even for a scene with no set yet', () => {
    const out = applySuggestion(base, suggestion, { ...apt, sky: 0.4 }).layout!;
    expect(out.place).toBe('apt');
    expect(out.sky).toBe(0.4);
    expect(out.objects.map((o) => `${o.name}@${o.loc[0]}`)).toEqual(['the couch@0', 'the TV@2', 'the remote@0.5']);
    expect(out.camera).toEqual(cam);
  });

  it('a scene in no modelled environment takes the suggestion as before', () => {
    const out = applySuggestion(base, suggestion).layout!;
    expect(out.place).toBeUndefined();
    expect(out.objects.map((o) => o.name)).toEqual(['the couch', 'the remote']);
  });

  it('tells Claude the shared objects are fixed', () => {
    const scene = { scene: 3, section: 'Verse', base_sec: 8, base_prompt: 'Dev on the couch' } as Scene;
    const msg = buildStagingUserMessage({ treatment: null, anchors: [], scene, request: '', place: { name: 'Apartment', objects: apt.objects } });
    expect(msg).toContain('<shared_set name="Apartment">');
    expect(msg).toContain('"name":"the couch"');
    expect(msg).toContain('Do not move, resize or repeat them');
    expect(buildStagingUserMessage({ treatment: null, anchors: [], scene, request: '' })).not.toContain('shared_set');
  });
});
