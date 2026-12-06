import { describe, expect, it } from 'vitest';
import type { Staging } from '../../types/blueprint';
import { STANDARD_SET } from '../renderSet';
import { emptyStaging, lensCues, referencePromptFor, referencePromptIfOn, stagingMissing, stagingNotes, withSet } from '../referencePrompt';

const scene = { scene: 3, section: 'Verse 1', base_sec: 10, start_sec: 20, end_sec: 30 };
const full: Staging = {
  enabled: true,
  camera: 'a locked-off camera',
  angle: 'elevated, looking down about 30 degrees, no horizon visible',
  objects: [
    { name: '', becomes: 'a rooftop air-conditioning unit with fan grilles' },
    { name: '', becomes: 'a stack of wooden crates' },
    { name: '', becomes: 'a brick stairwell hut' },
    { name: '', becomes: 'a riveted steel storage tank' },
  ],
  characters: [{ who: 'the tall slim figure in the back lane', becomes: 'a man in a long dark trench coat', motion: 'walks left to right in a perfectly straight line, facing the way he walks' }],
  look: 'moody nighttime city rooftop, wet concrete, soft blue and magenta neon light',
};

describe('emptyStaging', () => {
  it('already lists the whole grey set and the two default figures, so nothing has to be counted', () => {
    const st = emptyStaging();
    expect(st.objects.map((o) => o.name)).toEqual(STANDARD_SET.map((o) => o.name));
    expect(st.characters.map((c) => c.who)).toEqual(['the tall slim figure in the far lane', 'the short stocky figure in the near lane']);
  });
  it('lines older staging up with the set, keeping what was typed for each object', () => {
    const old: Staging = { ...full, objects: [{ name: 'the big box', becomes: 'a crate' }] };
    const fixed = withSet(old);
    expect(fixed.objects).toHaveLength(STANDARD_SET.length);
    expect(fixed.objects[0]).toEqual({ name: 'the large central box', becomes: 'a crate' });
    expect(fixed.objects[3].becomes).toBe('');
  });
});

describe('referencePromptFor', () => {
  const text = referencePromptFor(scene, full);

  it('is one paragraph with no line breaks', () => {
    expect(text).not.toMatch(/[\r\n]/);
    expect(text.startsWith('Restyle this reference video.')).toBe(true);
  });
  it('says what to keep: camera, height, and every object of the set with what it is', () => {
    expect(text).toContain('Keep the camera movement, speed and framing exactly as in the reference: a locked-off camera.');
    expect(text).toContain('Hold the same camera height and angle as the reference throughout: elevated, looking down about 30 degrees, no horizon visible.');
    expect(text).toContain('All 4 objects in the reference must remain in place: the large central box is a rooftop air-conditioning unit with fan grilles, the low box in front of it is a stack of wooden crates, the tall box directly behind it is a brick stairwell hut, and the sphere to the right of the central box is a riveted steel storage tank.');
  });
  it('names each figure, what it becomes and how it moves', () => {
    expect(text).toContain('The tall slim figure in the back lane is a man in a long dark trench coat who walks left to right in a perfectly straight line, facing the way he walks.');
  });
  it('fills in a straight walk, the way the render numbers say, when no motion is typed', () => {
    const t = referencePromptFor(scene, { ...full, characters: [{ who: 'the man', becomes: 'a man in a coat', motion: '' }, { who: 'the woman', becomes: '', motion: '' }] });
    expect(t).toContain('The man is a man in a coat who walks left to right in a perfectly straight line, facing the direction of travel, with a natural walking gait and no swerving.');
    expect(t).toContain('The woman walks right to left in a perfectly straight line, facing the direction of travel, with a natural walking gait and no swerving.');
  });
  it('ends with the look, the exact length and the file name', () => {
    expect(text).toContain('Look: moody nighttime city rooftop, wet concrete, soft blue and magenta neon light.');
    expect(text.endsWith('Clip length: exactly 10 seconds. Name the video: 03_Verse1_20-30')).toBe(true);
  });
  it('collapses line breaks and stray spacing typed into a field', () => {
    const t = referencePromptFor(scene, { ...full, camera: '  a slow arc\n around   the set.  ', look: 'neon\n\nrain' });
    expect(t).not.toMatch(/[\r\n]/);
    expect(t).toContain('exactly as in the reference: a slow arc around the set.');
    expect(t).toContain('Look: neon rain.');
  });
  it('still names an object that has not been described, and leaves out a figure with no name', () => {
    const t = referencePromptFor(scene, { ...full, objects: [{ name: '', becomes: '' }], characters: [{ who: '', becomes: 'x', motion: 'y' }] });
    expect(t).toContain('All 4 objects in the reference must remain in place: the large central box, the low box in front of it, the tall box directly behind it, and the sphere to the right of the central box.');
    expect(t).not.toContain(' who ');
  });
  it('writes a figure with only a motion or only a look', () => {
    expect(referencePromptFor(scene, { ...full, characters: [{ who: 'the small figure', becomes: '', motion: 'walks right to left' }] })).toContain('The small figure walks right to left.');
    expect(referencePromptFor(scene, { ...full, characters: [{ who: 'the small figure', becomes: 'a child in a yellow raincoat', motion: '' }] })).toContain('The small figure is a child in a yellow raincoat who walks left to right in a perfectly straight line');
  });
  it('is a camera-only prompt when nothing else is staged, apart from the set', () => {
    const t = referencePromptFor(scene, { ...emptyStaging(), enabled: true, camera: 'a locked-off camera', look: 'a quiet street', characters: [] });
    expect(t).toContain('Keep the camera movement, speed and framing exactly as in the reference: a locked-off camera. All 4 objects');
    expect(t.endsWith('Look: a quiet street. Clip length: exactly 10 seconds. Name the video: 03_Verse1_20-30')).toBe(true);
  });
});

describe('stagingMissing', () => {
  it('needs the camera move and the look', () => {
    expect(stagingMissing(emptyStaging())).toEqual(['the camera move', 'the look']);
    expect(stagingMissing({ ...emptyStaging(), camera: ' x ' })).toEqual(['the look']);
    expect(stagingMissing(full)).toEqual([]);
  });
});

describe('referencePromptIfOn', () => {
  it('is null unless the scene uses a reference video', () => {
    expect(referencePromptIfOn({ ...scene })).toBeNull();
    expect(referencePromptIfOn({ ...scene, staging: { ...full, enabled: false } })).toBeNull();
    expect(referencePromptIfOn({ ...scene, staging: full })).toContain('Restyle this reference video.');
  });
});

describe('the crossing sentence', () => {
  const two = (a: 'right' | 'left' | '', b: 'right' | 'left' | ''): Staging => ({
    ...full,
    characters: [
      { who: 'the tall figure', becomes: 'a man', motion: 'walks', render: { lane: '', direction: a, walk: '', bodyHeight: '' } },
      { who: 'the short figure', becomes: 'a woman', motion: 'walks', render: { lane: '', direction: b, walk: '', bodyHeight: '' } },
    ],
  });
  it('is written when two figures walk in opposite directions', () => {
    expect(referencePromptFor(scene, two('', ''))).toContain('The two figures cross paths near the middle of the clip, pass each other without touching, and stay two separate people.');
    expect(referencePromptFor(scene, two('right', 'left'))).toContain('pass each other without touching');
  });
  it('is left out when they walk the same way, or there is one figure', () => {
    expect(referencePromptFor(scene, two('right', 'right'))).not.toContain('cross paths');
    expect(referencePromptFor(scene, full)).not.toContain('cross paths');
  });
});

describe('stagingNotes', () => {
  it('lists the objects that have not been described', () => {
    const [note] = stagingNotes({ ...full, objects: [{ name: '', becomes: 'a vent' }] });
    expect(note).toContain('Not described yet: the low box in front of it; the tall box directly behind it; the sphere to the right of the central box.');
    expect(stagingNotes(full)).toEqual([]);
  });
  it('warns when a figure is asked to do more than walk', () => {
    const notes = stagingNotes({ ...full, characters: [{ who: 'the short figure approaching from the right', becomes: 'a woman', motion: 'walks right to left, waving at the man' }] });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('Figure 1: "approaching"');
    expect(stagingNotes({ ...full, characters: [{ who: 'the man', becomes: 'x', motion: 'scanning the horizon as he walks' }] })[0]).toContain('"scanning"');
  });
  it('is quiet for plain walking', () => {
    expect(stagingNotes(emptyStaging()).some((n) => n.startsWith('Figure'))).toBe(false);
  });
});

describe('stacked lens cues', () => {
  const base = { ...emptyStaging(), enabled: true, objects: STANDARD_SET.map((o) => ({ name: o.name, becomes: 'x' })) };
  it('notes more than two camera or lens effects', () => {
    const n = stagingNotes({ ...base, look: 'dark and whimsical, 35mm anamorphic feel with gentle halation and oval bokeh' }).join('\n');
    expect(n).toContain('4 camera or lens effects');
    expect(n).toContain('an anamorphic look');
  });
  it('says nothing for one or two', () => {
    expect(stagingNotes({ ...base, look: 'dark and whimsical, 35mm lens with soft bokeh' }).filter((x) => x.includes('lens effects'))).toEqual([]);
    expect(lensCues({ camera: 'a slow push-in', angle: '', look: 'purples and blacks' })).toEqual([]);
  });
});

describe('the character called by its Flow name', () => {
  const sc = { scene: 2, base_sec: 13, section: 'x', start_sec: 0, end_sec: 13 };
  const st = (asset?: string): Staging => ({ ...emptyStaging(), enabled: true, characters: [{ who: 'the tall figure by the right pillar', becomes: 'a top-hatted ghoul in a purple coat', motion: 'stays in one spot', asset }] });
  it('uses @Name, with or without the @ typed', () => {
    for (const a of ['Ghoul', '@Ghoul', ' @@Ghoul ']) {
      expect(referencePromptFor(sc, st(a))).toContain('The tall figure by the right pillar is @Ghoul, a top-hatted ghoul in a purple coat, who stays in one spot.');
    }
  });
  it('is unchanged when no name is set', () => {
    expect(referencePromptFor(sc, st())).toContain('The tall figure by the right pillar is a top-hatted ghoul in a purple coat who stays in one spot.');
  });
});

describe('a coloured stand-in with its Flow name', () => {
  it('is swapped out for @Name, keeping position and movement, with a colour-cast guard', () => {
    const st: Staging = { ...emptyStaging(), enabled: true, characters: [{ who: 'the tall figure by the right pillar', becomes: 'a top-hatted ghoul in a purple coat', motion: 'stays in one spot', asset: 'Ghoul' }], layout: { objects: [], figures: [{ y: -1.8, span: 0, color: 'slate' }] } };
    const p = referencePromptFor({ scene: 2, base_sec: 13, section: 'x', start_sec: 0, end_sec: 13 }, st);
    expect(p).toContain('Replace the solid slate placeholder figure, the tall figure by the right pillar, with @Ghoul, a top-hatted ghoul in a purple coat, keeping its exact position and movement from the video. The character stays in one spot.');
    expect(p).toContain('There is no slate colour cast anywhere in the scene.');
  });
});
