import { describe, expect, it } from 'vitest';
import type { Staging } from '../../types/blueprint';
import { emptyStaging, referencePromptFor, referencePromptIfOn, stagingMissing, stagingNotes } from '../referencePrompt';

const scene = { scene: 3, section: 'Verse 1', base_sec: 10, start_sec: 20, end_sec: 30 };
const full: Staging = {
  enabled: true,
  camera: 'a locked-off camera',
  angle: 'elevated, looking down about 30 degrees, no horizon visible',
  objects: [
    { name: 'the large central box', becomes: 'a rooftop air-conditioning unit with fan grilles' },
    { name: 'the tall box at the back', becomes: 'a ventilation stack with pipes' },
    { name: 'the sphere', becomes: 'a riveted steel storage tank' },
  ],
  characters: [{ who: 'the tall slim figure in the back lane', becomes: 'a man in a long dark trench coat', motion: 'walks left to right in a perfectly straight line, facing the way he walks' }],
  look: 'moody nighttime city rooftop, wet concrete, soft blue and magenta neon light',
};

describe('referencePromptFor', () => {
  const text = referencePromptFor(scene, full);

  it('is one paragraph with no line breaks', () => {
    expect(text).not.toMatch(/[\r\n]/);
    expect(text.startsWith('Restyle this reference video.')).toBe(true);
  });
  it('says what to keep: camera, height, and every object with what it is', () => {
    expect(text).toContain('Keep the camera movement, speed and framing exactly as in the reference: a locked-off camera.');
    expect(text).toContain('Hold the same camera height and angle as the reference throughout: elevated, looking down about 30 degrees, no horizon visible.');
    expect(text).toContain('All 3 objects in the reference must remain in place: the large central box is a rooftop air-conditioning unit with fan grilles, the tall box at the back is a ventilation stack with pipes, and the sphere is a riveted steel storage tank.');
  });
  it('names each figure, what it becomes and how it moves', () => {
    expect(text).toContain('The tall slim figure in the back lane is a man in a long dark trench coat who walks left to right in a perfectly straight line, facing the way he walks.');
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
  it('leaves out the parts that were not filled in', () => {
    const t = referencePromptFor(scene, { ...emptyStaging(), enabled: true, camera: 'a locked-off camera', look: 'a quiet street' });
    expect(t).not.toContain('Hold the same camera height');
    expect(t).not.toContain('objects in the reference');
    expect(t).toBe('Restyle this reference video. Keep the camera movement, speed and framing exactly as in the reference: a locked-off camera. Look: a quiet street. Clip length: exactly 10 seconds. Name the video: 03_Verse1_20-30');
  });
  it('skips blank rows, and keeps an object that has no description', () => {
    const t = referencePromptFor(scene, { ...full, objects: [{ name: '', becomes: 'ignored' }, { name: 'the only box', becomes: '' }], characters: [{ who: '', becomes: 'x', motion: 'y' }] });
    expect(t).toContain('The object in the reference must remain in place: the only box.');
    expect(t).not.toContain('ignored');
    expect(t).not.toContain(' who ');
  });
  it('writes a figure with only a motion or only a look', () => {
    expect(referencePromptFor(scene, { ...full, characters: [{ who: 'the small figure', becomes: '', motion: 'walks right to left' }] })).toContain('The small figure walks right to left.');
    expect(referencePromptFor(scene, { ...full, characters: [{ who: 'the small figure', becomes: 'a child in a yellow raincoat', motion: '' }] })).toContain('The small figure is a child in a yellow raincoat.');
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
  it('warns when the grey set has more objects than are described', () => {
    const [note] = stagingNotes(full);
    expect(note).toContain('has 4 objects');
    expect(note).toContain('only 3 are described');
    expect(stagingNotes({ ...full, objects: [...full.objects, { name: 'the low box', becomes: 'a vent' }] })).toEqual([]);
  });
  it('warns when a figure is asked to do more than walk', () => {
    const four = [...full.objects, { name: 'the low box', becomes: 'a vent' }];
    const notes = stagingNotes({ ...full, objects: four, characters: [{ who: 'the short figure approaching from the right', becomes: 'a woman', motion: 'walks right to left, waving at the man' }] });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('Figure 1: "approaching"');
    expect(stagingNotes({ ...full, objects: four, characters: [{ who: 'the man', becomes: 'x', motion: 'scanning the horizon as he walks' }] })[0]).toContain('"scanning"');
  });
  it('is quiet for plain walking', () => {
    expect(stagingNotes({ ...full, objects: [...full.objects, { name: 'a', becomes: 'b' }] })).toEqual([]);
  });
});
