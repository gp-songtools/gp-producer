import { describe, expect, it } from 'vitest';
import { scene as mk } from '../../ledger/__tests__/helpers';
import { emptyStaging } from '../../referencePrompt';
import { shotsBlock } from '../../export/shotsBlock';
import { applySuggestion, layoutWarnings } from '../../stagingSuggestion';
import { BlueprintError } from '../errors';
import { suggestStaging } from '../stagingFlow';
import { mockFetch, noSleep, textStream, toolStream, treatment } from './fixtures';

const scene = { ...mk(2, 12, 25), section: 'Gate', base_prompt: 'A slow push toward a crooked iron gate; a ghoul rises and tips his hat.' };
const good = {
  camera_text: 'a slow push-in at a constant height of 1.6 metres',
  angle_text: 'low and level',
  look: 'dark whimsical haunted gate, violet fog',
  camera: { start: [0, -11, 1.6], end: [0, -7.5, 1.6], target: [0, 0, 1.8] },
  objects: [{ name: 'the left gate pillar', becomes: 'a stone pillar', shape: 'cube', loc: [-2.6, 0, 1.3], scale: [0.4, 0.4, 1.3] }],
  figures: [{ who: 'the ghoul by the gate', becomes: 'a top-hatted ghoul', motion: 'stands and tips his hat', x0: 1.4, y: -1.4, span: 0, face: [0, -1], hat: true, rise: [6, 8], nod: [9.5, 11.5, 25] }],
  notes: '',
};
const opts = (f: ReturnType<typeof mockFetch>, over = {}) => ({
  apiKey: 'k',
  model: 'claude-sonnet-5-5',
  inputs: { treatment, anchors: [], scene, request: '' },
  fetchImpl: f.impl,
  sleep: noSleep,
  ...over,
});

describe('suggestStaging', () => {
  it('sends one tool with tool_choice auto, the scene description and its length', async () => {
    const f = mockFetch([toolStream(good)]);
    const r = await suggestStaging(opts(f));
    const { body } = f.calls[0];
    expect(body.tool_choice).toEqual({ type: 'auto' });
    expect(body.tools[0].name).toBe('submit_staging');
    expect(body.messages[0].content).toContain('crooked iron gate');
    expect(body.messages[0].content).toContain(`${scene.base_sec} seconds`);
    expect(body.system).toContain('HALF the size');
    expect(r.suggestion.objects).toHaveLength(1);
    expect(r.repaired).toBe(false);
  });
  it('nudges once when Claude replies with text only', async () => {
    const f = mockFetch([textStream('here you go'), toolStream(good)]);
    const r = await suggestStaging(opts(f));
    expect(f.calls).toHaveLength(2);
    expect(r.suggestion.camera_text).toContain('push-in');
  });
  it('asks once more when the set is unusable, then gives up with the problems', async () => {
    const bad = { ...good, objects: [{ ...good.objects[0], scale: [0, 0, 0] }] };
    const f = mockFetch([toolStream(bad), toolStream(bad)]);
    await expect(suggestStaging(opts(f))).rejects.toBeInstanceOf(BlueprintError);
    expect(f.calls).toHaveLength(2);
    expect(f.calls[1].body.messages[0].content).toContain('was rejected');
  });
  it('applies to a staging that writes a valid SHOTS entry and a prompt-ready record', async () => {
    const f = mockFetch([toolStream(good)]);
    const { suggestion } = await suggestStaging(opts(f));
    const st = applySuggestion({ ...emptyStaging(), enabled: true }, suggestion);
    expect(st.characters).toEqual([{ who: 'the ghoul by the gate', becomes: 'a top-hatted ghoul', motion: 'stands and tips his hat' }]);
    expect(st.layout?.figures[0]).not.toHaveProperty('who');
    expect(shotsBlock([{ ...scene, staging: st }])).toContain('rise=(6, 8)');
  });
});

describe('layoutWarnings', () => {
  const obj = { name: 'the box', becomes: '', shape: 'cube' as const, loc: [0, 0, 1] as [number, number, number], scale: [1, 1, 1] as [number, number, number] };
  it('is quiet for the layout that worked', () => {
    expect(layoutWarnings({ objects: [obj], figures: [{ y: -3.6, direction: 1, span: 18 }] }, 15)).toEqual([]);
  });
  it('flags slow walks, lanes close to objects and to each other, and timings outside the clip', () => {
    const w = layoutWarnings({ objects: [obj], figures: [{ y: -1, span: 9 }, { y: -2, span: 18, rise: [6, 20] }] }, 15).join('\n');
    expect(w).toContain('Figure 1 walks 0.6 m/s');
    expect(w).toContain('within 0.0 m of the box');
    expect(w).toContain('lanes less than 1.8 m apart');
    expect(w).toContain('does not fit inside the 15 s clip');
  });
  it('lets a standing figure be near an object', () => {
    expect(layoutWarnings({ objects: [obj], figures: [{ y: -1.4, span: 0, x0: 1.4 }] }, 13)).toEqual([]);
  });
});

describe('layoutWarnings: what the Barker proposal got wrong', () => {
  const cube = (name: string, loc: [number, number, number], scale: [number, number, number]) => ({ name, becomes: '', shape: 'cube' as const, loc, scale });
  const ghoul = (x0: number) => ({ x0, y: -0.5 + (x0 === 1.4 ? -0.9 : 0), span: 0, face: [0, -1] as [number, number], bodyHeight: 1.9, hat: true, rise: [6.5, 8.5] as [number, number], nod: [9, 11, 25] as [number, number, number] });
  const push = (z0: number) => ({ start: [0, -9, 1.5] as [number, number, number], end: [0, -5, 1.5] as [number, number, number], target: [0, 10, z0] as [number, number, number], ease: true });
  it('says the ghoul at x 3.4 leaves the picture during the push-in', () => {
    const w = layoutWarnings({ camera: push(2.2), objects: [cube('the pillar', [-2.2, 0, 1.2], [0.25, 0.25, 1.2])], figures: [ghoul(3.4)] }, 13);
    expect(w.join('\n')).toContain('Figure 1 is out of the picture');
  });
  it('is quiet when the ghoul stays near the middle', () => {
    const w = layoutWarnings({ camera: push(2.2), objects: [cube('the pillar', [-2.2, 0, 1.2], [0.25, 0.25, 1.2])], figures: [ghoul(1.4)] }, 13);
    expect(w.filter((x) => x.includes('picture'))).toEqual([]);
  });
  it('flags a sign with nothing under it, but not a pumpkin on a pillar', () => {
    const pillar = cube('the pillar', [0, 0, 1.2], [0.25, 0.25, 1.2]);
    const pumpkin = { name: 'the pumpkin', becomes: '', shape: 'sphere' as const, loc: [0, 0, 2.65] as [number, number, number], scale: [0.38, 0.38, 0.32] as [number, number, number] };
    const sign = cube('the exit sign', [4.5, 4, 2], [0.4, 0.05, 0.2]);
    const w = layoutWarnings({ objects: [pillar, pumpkin, sign], figures: [] }, 13).join('\n');
    expect(w).toContain('the exit sign floats 1.8 m above the ground');
    expect(w).not.toContain('pumpkin');
  });
});

describe('layoutWarnings: the hand-written Barker entry that rendered well', () => {
  it('raises nothing about the picture', () => {
    const w = layoutWarnings(
      { camera: { start: [0, -11, 1.6], end: [0, -7.5, 1.6], target: [0, 0, 1.8] }, objects: [], figures: [{ x0: 1.4, y: -1.4, span: 0, face: [0, -1], bodyHeight: 1.5, hat: true, rise: [6, 8], nod: [9.5, 11.5, 25] }] },
      13,
    );
    expect(w.filter((x) => x.includes('picture'))).toEqual([]);
  });
});

describe('a second try', () => {
  it('sends the previous set and the problems, and asks for the fewest changes', async () => {
    const f = mockFetch([toolStream(good)]);
    await suggestStaging(opts(f, { inputs: { treatment, anchors: [], scene, request: '', fix: { previous: good, problems: ['Figure 1 is out of the picture at the end of its rise (8.5 s)'] } } }));
    const msg = f.calls[0].body.messages[0].content as string;
    expect(msg).toContain('<previous_set>');
    expect(msg).toContain('the left gate pillar');
    expect(msg).toContain('<problems_to_fix>');
    expect(msg).toContain('out of the picture at the end of its rise');
    expect(msg).toContain('fewest things');
  });
  it('does not mention a second try on a first ask', async () => {
    const f = mockFetch([toolStream(good)]);
    await suggestStaging(opts(f));
    expect(f.calls[0].body.messages[0].content).not.toContain('second try');
  });
});

describe('applying a new set keeps the name a figure has in Flow', () => {
  it('keeps the typed @name and replaces the words', async () => {
    const f = mockFetch([toolStream(good)]);
    const { suggestion } = await suggestStaging(opts(f));
    const before = { ...emptyStaging(), enabled: true, characters: [{ who: 'old', becomes: 'old', motion: 'old', asset: 'Ghoul' }] };
    const st = applySuggestion(before, suggestion);
    expect(st.characters[0]).toEqual({ who: 'the ghoul by the gate', becomes: 'a top-hatted ghoul', motion: 'stands and tips his hat', asset: 'Ghoul' });
  });
});

describe('layoutWarnings: figures that walk in along a path', () => {
  const pillar = { name: 'the right pillar', becomes: '', shape: 'cube' as const, loc: [2.3, 0, 1.3] as [number, number, number], scale: [0.25, 0.25, 1.3] as [number, number, number] };
  const cam = { start: [0, -9, 1.5] as [number, number, number], end: [0, -6.9, 1.5] as [number, number, number], target: [0, 5, 1.8] as [number, number, number] };
  const walker = (over = {}) => ({ y: -1.8, span: 2.9, path: [[4.6, -1.8], [1.7, -1.8]] as [number, number][], t: [2.5, 5] as [number, number], faceEnd: [0, -1] as [number, number], bodyHeight: 1.9, ...over });
  it('is quiet for the walk-in that rendered well in tests 16 to 19', () => {
    expect(layoutWarnings({ camera: cam, objects: [pillar], figures: [walker()] }, 8)).toEqual([]);
  });
  it('flags a walk that is too slow, a walk outside the clip, and a stop outside the picture', () => {
    expect(layoutWarnings({ camera: cam, objects: [pillar], figures: [walker({ t: [1, 7] })] }, 8).join('\n')).toContain('walks 0.5 m/s');
    expect(layoutWarnings({ camera: cam, objects: [pillar], figures: [walker({ t: [6, 9] })] }, 8).join('\n')).toContain('does not fit inside the 8 s clip');
    expect(layoutWarnings({ camera: cam, objects: [pillar], figures: [walker({ path: [[7, -1.8], [4.5, -1.8]] })] }, 8).join('\n')).toContain('out of the picture when it stops walking');
  });
  it('flags a path that nearly touches an object, but not one that stops beside it', () => {
    expect(layoutWarnings({ camera: cam, objects: [pillar], figures: [walker({ path: [[4.6, -0.6], [2.3, -0.2]], span: 2.9 })] }, 8).join('\n')).toContain('walks within');
  });
  it('flags two figures that end up close together, and a rise, but not two walk-ins from opposite edges', () => {
    const left = walker({ path: [[-4.6, -1.8], [-1.7, -1.8]], t: [0.8, 3.3] });
    expect(layoutWarnings({ camera: cam, objects: [pillar], figures: [walker(), left] }, 8)).toEqual([]);
    expect(layoutWarnings({ camera: cam, objects: [pillar], figures: [walker(), walker({ path: [[4.6, -2.4], [2.4, -1.8]] })] }, 8).join('\n')).toContain('end up less than 1.5 m apart');
    expect(layoutWarnings({ camera: cam, objects: [pillar], figures: [{ x0: 1.4, y: -1.4, span: 0, face: [0, -1], rise: [2, 4] }] }, 8).join('\n')).toContain('rises out of the ground');
  });
  it('sets the span of an applied path to its length, so it reads as a walker', () => {
    const next = applySuggestion(emptyStaging(), { ...good, camera_text: 'x', angle_text: '', look: 'y', lens: undefined, sky: undefined, camera: undefined, notes: '', objects: [], figures: [{ who: 'the ghoul', becomes: 'a ghoul', motion: 'walks in', y: -1.8, span: 0, path: [[4.6, -1.8], [1.7, -1.8]], t: [2.5, 5] }] } as never);
    expect(next.layout!.figures[0].span).toBe(2.9);
    expect(next.layout!.figures[0].path).toEqual([[4.6, -1.8], [1.7, -1.8]]);
  });
});

describe('figure colours in a proposal', () => {
  const two = [
    { who: 'the ghoul', becomes: 'a ghoul', motion: 'walks in', y: -1.8, span: 0, path: [[4.6, -1.8], [1.7, -1.8]], t: [2.5, 5], color: 'slate' },
    { who: 'the woman', becomes: 'a woman', motion: 'walks in', y: -1.8, span: 0, path: [[-4.6, -1.8], [-1.7, -1.8]], t: [0.8, 3.3], color: 'ochre' },
  ];
  it('offers only the muted colours in the tool and tells Claude to use them in order', async () => {
    const f = mockFetch([toolStream({ ...good, figures: two })]);
    const r = await suggestStaging(opts(f));
    const props = f.calls[0].body.tools[0].input_schema.properties.figures.items.properties;
    expect(props.color.enum).toEqual(['slate', 'ochre', 'olive', 'beige']);
    expect(f.calls[0].body.system).toContain('slate, ochre, olive and beige');
    expect(r.suggestion.figures.map((x) => x.color)).toEqual(['slate', 'ochre']);
  });
  it('keeps the colours when the set is applied, and the SHOTS block writes the muted numbers', async () => {
    const f = mockFetch([toolStream({ ...good, figures: two })]);
    const { suggestion } = await suggestStaging(opts(f));
    const st = applySuggestion(emptyStaging(), suggestion);
    expect(st.layout!.figures.map((x) => x.color)).toEqual(['slate', 'ochre']);
    const block = shotsBlock([{ ...mk(2, 12, 20), staging: { ...st, enabled: true } }])!;
    expect(block).toContain('color=(0.076, 0.13, 0.195)');
    expect(block).toContain('color=(0.381, 0.27, 0.156)');
  });
  it('warns about two figures with the same colour and about a strong colour', () => {
    const lay = (a: string, b: string) => ({ objects: [], figures: [{ y: -1.8, span: 0, color: a as never }, { x0: 3, y: -1.8, span: 0, color: b as never }] });
    expect(layoutWarnings(lay('slate', 'slate'), 8).join('\n')).toContain('Figures 1 and 2 are both slate');
    expect(layoutWarnings(lay('slate', 'red'), 8).join('\n')).toContain('Figure 2 is a strong red');
    expect(layoutWarnings(lay('slate', 'ochre'), 8).filter((x) => /colour|slate|ochre/.test(x))).toEqual([]);
  });
});

describe('layoutWarnings: an object cut by the edge of the picture (test 20)', () => {
  const o = (name: string, loc: [number, number, number], scale: [number, number, number], rot?: [number, number, number]) => ({ name, becomes: '', shape: 'cube' as const, loc, scale, ...(rot ? { rot } : {}) });
  const room = [
    o('the TV', [-1.4, 1, 0.95], [0.7, 0.05, 0.4], [0, 0, -25]),
    o('the TV stand', [-1.4, 1, 0.3], [0.6, 0.35, 0.3]),
    o('the cluttered desk top', [1.2, 2, 0.75], [1.1, 0.5, 0.04]),
    o('the bookshelf', [1, 3.6, 1], [1.3, 0.2, 1]),
  ];
  const dev = { x0: 0.8, y: 2.9, span: 0, face: [-1, -0.6] as [number, number], bodyHeight: 1.1 };
  const push = (end: [number, number, number], start: [number, number, number] = [0.2, -3, 1]) => ({ start, end, target: [-0.4, 1.5, 0.9] as [number, number, number], ease: true });
  it('names the TV when the push crops it at the end', () => {
    const w = layoutWarnings({ camera: push([0.1, -1, 1]), objects: room, figures: [dev] }, 9).join('\n');
    expect(w).toContain('the TV is cut by the edge of the picture at the end of the camera move');
  });
  it('is quiet when the whole TV stays inside, even though the stand below it is cropped', () => {
    const w = layoutWarnings({ camera: push([0.2, -2.3, 1], [0.2, -3.4, 1]), objects: room, figures: [dev] }, 9).join('\n');
    expect(w).not.toContain('the TV is cut');
  });
  it('leaves out things wider than the picture, like a wall, and a locked-off camera it cannot judge', () => {
    const wall = o('the back wall', [0, 4.2, 2], [5, 0.1, 2]);
    expect(layoutWarnings({ camera: push([0.2, -2.3, 1], [0.2, -3.4, 1]), objects: [wall], figures: [] }, 9).join('\n')).not.toContain('the back wall is cut');
    expect(layoutWarnings({ objects: room, figures: [] }, 9).join('\n')).not.toContain('is cut by the edge');
  });
});

describe('an @ in Claude\'s words', () => {
  it('is dropped, and an object image name is never taken from the proposal', () => {
    const next = applySuggestion(emptyStaging(), { ...good, camera_text: 'a push-in toward @Gate', angle_text: '', look: 'dark, with @Fog', lens: undefined, sky: undefined, camera: undefined, notes: '', objects: [{ name: 'the @gate', becomes: 'iron', shape: 'cube', loc: [0, 0, 1], scale: [1, 0.1, 1], asset: 'Gate' }], figures: [{ who: 'the @ghoul', becomes: 'a ghoul', motion: 'stands', y: -1.8, span: 0 }] } as never);
    expect(next.camera).toBe('a push-in toward Gate');
    expect(next.look).toBe('dark, with Fog');
    expect(next.layout!.objects[0]).not.toHaveProperty('asset');
    expect(next.layout!.objects[0].name).toBe('the gate');
    expect(next.characters[0].who).toBe('the ghoul');
  });
  it('is forbidden in the instructions Claude gets', async () => {
    const f = mockFetch([toolStream(good)]);
    await suggestStaging(opts(f));
    expect(f.calls[0].body.system).toContain('Never write an @ anywhere');
  });
});

describe('timed acts', () => {
  const lay = (acts: NonNullable<Parameters<typeof layoutWarnings>[0]['figures'][number]['acts']>) => ({
    objects: [{ name: 'the TV', becomes: 'a CRT', shape: 'cube' as const, loc: [-1.4, 1, 0.95] as [number, number, number], scale: [0.7, 0.05, 0.4] as [number, number, number] }],
    figures: [{ x0: 0.8, y: 2.7, span: 0, face: [-1, -0.6] as [number, number], bodyHeight: 1.1, acts }],
  });
  it('warns about an act outside the clip, with no direction, or too short', () => {
    const w = layoutWarnings(lay([{ kind: 'look', start: 8, end: 11, toward: [-1, 0] }, { kind: 'turn', start: 1, end: 2 }, { kind: 'lean', start: 3, end: 3.3, degrees: 10 }]), 9).join(' ');
    expect(w).toContain('the look (8 to 11 s) does not fit inside the 9 s clip');
    expect(w).toContain('the turn has no direction');
    expect(w).toContain('the lean lasts 0.3 s');
  });
  it('is quiet about a good act', () => {
    expect(layoutWarnings(lay([{ kind: 'look', start: 3, end: 4.5, toward: [-1, 0] }]), 9).filter((x) => x.includes('look'))).toEqual([]);
  });
});
