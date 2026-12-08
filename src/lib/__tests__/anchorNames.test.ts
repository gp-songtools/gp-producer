import { describe, expect, it } from 'vitest';
import { fillImageNames, flowName } from '../anchorNames';
import { emptyStaging } from '../referencePrompt';
import type { Staging } from '../../types/blueprint';

const room = { name: 'Room', category: 'environment' as const };
const dev = { name: 'Character: Dev', category: 'character' as const };
const mara = { name: 'Mara: the neighbour', category: 'character' as const };
const lantern = { name: 'Prop: Lantern', category: 'prop' as const };

const scene3 = (): Staging => ({
  ...emptyStaging(),
  characters: [{ who: 'the seated man', becomes: 'Dev, a gaunt man in an olive hoodie', motion: 'sits up' }],
  layout: { objects: [{ name: 'the floor lamp', becomes: 'a lamp', shape: 'cylinder', loc: [0, 0, 1], scale: [0.1, 0.1, 1] }, { name: 'the lantern on the shelf', becomes: 'an old lantern', shape: 'cube', loc: [1, 1, 1], scale: [0.1, 0.1, 0.1] }], figures: [{ y: 0, span: 0 }] },
});

describe('flowName', () => {
  it('takes the name, not the kind of anchor', () => {
    expect(flowName('Character: Dev')).toBe('Dev');
    expect(flowName('Dev: the tired man')).toBe('Dev');
    expect(flowName('Prop: Lantern')).toBe('Lantern');
    expect(flowName('Room')).toBe('Room');
  });
});

describe('fillImageNames', () => {
  it('fills the scene image, the figure named in its words and a prop (test 33: the slots were missing)', () => {
    const st = fillImageNames(scene3(), [room, dev, lantern]);
    expect(st.sceneAsset).toBe('Room');
    expect(st.characters[0].asset).toBe('Dev');
    expect(st.layout!.objects.map((o) => o.asset)).toEqual([undefined, 'Lantern']);
  });

  it('gives a lone unnamed figure the one character left, and matches two figures by name', () => {
    const lone = { ...scene3(), characters: [{ who: 'the man', becomes: 'a gaunt man', motion: '' }] };
    expect(fillImageNames(lone, [dev]).characters[0].asset).toBe('Dev');
    const two = { ...scene3(), characters: [{ who: 'the woman', becomes: 'Mara at the door', motion: '' }, { who: 'the man', becomes: 'Dev on the chair', motion: '' }] };
    expect(fillImageNames(two, [dev, mara]).characters.map((c) => c.asset)).toEqual(['Mara', 'Dev']);
  });

  it('never changes a typed name, guesses no place when there are two, and returns the same object when nothing changes', () => {
    const typed = { ...scene3(), sceneAsset: 'Flat', characters: [{ ...scene3().characters[0], asset: 'Devon' }] };
    const st = fillImageNames(typed, [room, dev]);
    expect(st.sceneAsset).toBe('Flat');
    expect(st.characters[0].asset).toBe('Devon');
    const none = { ...emptyStaging(), characters: [] };
    expect(fillImageNames(none, [room, { name: 'Street', category: 'environment' }])).toBe(none);
  });
});
