import { describe, expect, it } from 'vitest';
import type { Staging } from '../../types/blueprint';
import { STANDARD_SET } from '../renderSet';
import { emptyStaging, imageRefs, lensCues, referencePromptFor, referencePromptIfOn, stagingMissing, stagingNotes, withContinuity, withSet } from '../referencePrompt';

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

  it('is plain paragraphs: one blank line between them, no other line breaks, no headings', () => {
    const paras = text.split('\n\n');
    expect(paras.length).toBeGreaterThanOrEqual(3);
    for (const p of paras) expect(p).not.toMatch(/[\r\n]/);
    expect(text.startsWith('Restyle this reference video.')).toBe(true);
    expect(text).not.toMatch(/^[A-Z ]{4,}:/m);
  });
  it('puts the camera first, the objects second, the figures third and the audio, look and length last', () => {
    const [intro, objects, people, last] = text.split('\n\n');
    expect(intro).toContain('Keep the camera movement');
    expect(objects).toContain('must remain in place');
    expect(people).toContain('walks');
    expect(last.startsWith('Audio: natural ambient sound only, no music, no dialogue. Look:')).toBe(true);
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
  it('adds the project footer, as typed, before the length', () => {
    const t = referencePromptFor(scene, full, '  dark nocturnal\n atmosphere with violet fog  ');
    expect(t).toContain('Look: moody nighttime city rooftop, wet concrete, soft blue and magenta neon light. dark nocturnal atmosphere with violet fog. Clip length: exactly 10 seconds.');
    expect(referencePromptFor(scene, full, '')).toBe(text);
  });
  it('collapses line breaks and stray spacing typed into a field', () => {
    const t = referencePromptFor(scene, { ...full, camera: '  a slow arc\n around   the set.  ', look: 'neon\n\nrain' });
    expect(t.split('\n\n').every((p) => !/[\r\n]/.test(p))).toBe(true);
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
    expect(t).toContain('Keep the camera movement, speed and framing exactly as in the reference: a locked-off camera.\n\nAll 4 objects');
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
      expect(referencePromptFor(sc, st(a), '', '', 'chips')).toContain('The attached character image is: @Ghoul is a top-hatted ghoul in a purple coat.');
      expect(referencePromptFor(sc, st(a), '', '', 'chips')).toContain('The tall figure by the right pillar is Ghoul, a top-hatted ghoul in a purple coat, who stays in one spot.');
    }
  });
  it('is unchanged when no name is set', () => {
    expect(referencePromptFor(sc, st())).toContain('The tall figure by the right pillar is a top-hatted ghoul in a purple coat who stays in one spot.');
  });
});

describe('a coloured stand-in with its Flow name', () => {
  it('is swapped out for @Name, keeping position and movement, with a colour-cast guard', () => {
    const st: Staging = { ...emptyStaging(), enabled: true, characters: [{ who: 'the tall figure by the right pillar', becomes: 'a top-hatted ghoul in a purple coat', motion: 'stays in one spot', asset: 'Ghoul' }], layout: { objects: [], figures: [{ y: -1.8, span: 0, color: 'slate' }] } };
    const p = referencePromptFor({ scene: 2, base_sec: 13, section: 'x', start_sec: 0, end_sec: 13 }, st, '', '', 'chips');
    expect(p).toContain('Replace the solid slate placeholder figure, the tall figure by the right pillar, with Ghoul, a top-hatted ghoul in a purple coat, keeping its exact position and movement from the video. The character stays in one spot.');
    expect(p).toContain('There is no slate colour cast anywhere in the scene.');
  });
});

describe('two coloured stand-ins with their Flow names', () => {
  const sc = { scene: 2, base_sec: 8, section: 'x', start_sec: 0, end_sec: 8 };
  const st: Staging = {
    ...emptyStaging(),
    enabled: true,
    characters: [
      { who: 'the tall figure by the right pillar', becomes: 'a top-hatted ghoul in a purple coat', motion: 'walks in from the right edge and stops', asset: 'ghoul' },
      { who: 'the figure by the left pillar', becomes: 'a woman in a red parka', motion: 'walks in from the left edge and stands still', asset: 'Woman' },
    ],
    layout: { objects: [], figures: [{ y: -1.8, span: 0, color: 'slate' }, { y: -1.8, span: 0, color: 'ochre' }] },
  };
  const p = referencePromptFor(sc, st, '', '', 'chips');
  it('says what each attached character image is, by its name', () => {
    expect(p.split('\n\n')[0]).toContain('The attached character images are: @ghoul is a top-hatted ghoul in a purple coat; @Woman is a woman in a red parka.');
  });
  it('replaces each placeholder and writes one colour-cast line naming both colours', () => {
    expect(p).toContain('Replace the solid slate placeholder figure, the tall figure by the right pillar, with ghoul, a top-hatted ghoul in a purple coat, keeping its exact position and movement from the video.');
    expect(p).toContain('Replace the solid ochre placeholder figure, the figure by the left pillar, with Woman, a woman in a red parka, keeping its exact position and movement from the video.');
    expect(p).toContain('There is no slate or ochre colour cast anywhere in the scene.');
    expect(p.match(/colour cast/g)).toHaveLength(1);
  });
  it('has the muted, linear palette values that were tested', async () => {
    const { FIGURE_COLORS } = await import('../figureColors');
    expect(FIGURE_COLORS.slate).toEqual([0.076, 0.13, 0.195]);
    expect(FIGURE_COLORS.ochre).toEqual([0.381, 0.27, 0.156]);
    expect(FIGURE_COLORS.olive).toEqual([0.156, 0.178, 0.089]);
  });
});

describe('a scene image and prop images named in Flow', () => {
  const sc = { scene: 8, base_sec: 9, section: 'x', start_sec: 0, end_sec: 9 };
  const base: Staging = {
    ...emptyStaging(),
    enabled: true,
    camera: 'a slow push-in',
    characters: [{ who: 'the man at the desk', becomes: 'Dev, a tired man in a green hoodie', motion: 'sits still', asset: 'Dev' }],
    layout: { objects: [{ name: 'the TV', becomes: 'an old CRT television showing the politician', shape: 'cube', loc: [0, 0, 1], scale: [1, 0.1, 1] }, { name: 'the lantern', becomes: 'a brass lantern', shape: 'sphere', loc: [1, 0, 1], scale: [0.2, 0.2, 0.2], asset: 'Lantern' }], figures: [{ y: 2.9, span: 0 }] },
  };
  it('says what the scene image is for, in the first paragraph, only when a name is typed', () => {
    const p = referencePromptFor(sc, { ...base, sceneAsset: 'Room' }, '', '', 'chips');
    expect(p.split('\n\n')[0]).toContain('The attached scene @Room shows the look of the place and anything on a screen in it');
    expect(referencePromptFor(sc, base, '', '', 'chips')).not.toContain('The attached scene');
  });
  it('calls a prop by its name and leaves the rest in plain words', () => {
    const p = referencePromptFor(sc, base, '', '', 'chips');
    expect(p).toContain('the TV is an old CRT television showing the politician');
    expect(p).toContain('the lantern is @Lantern, a brass lantern');
    expect(p).not.toContain('the TV is @');
  });
  it('writes @Name once however it was typed', () => {
    expect(referencePromptFor(sc, { ...base, sceneAsset: ' @@Room ' }, '', '', 'chips')).toContain('The attached scene @Room shows');
  });
  it('notes more than 6 named images in one scene', () => {
    const many: Staging = { ...base, sceneAsset: 'Room', characters: ['A', 'B', 'C', 'D', 'E'].map((n) => ({ who: `the ${n}`, becomes: n, motion: '', asset: n })) };
    expect(stagingNotes(many).join('\n')).toContain('names 7 images');
    expect(stagingNotes(base).join('\n')).not.toContain('at most 6');
  });
});

describe('camera end point (test 22)', () => {
  const scene = { base_sec: 9, start_sec: 52, end_sec: 61, section: 'Chorus 1B', scene: 8 } as never;
  const mk = (camera?: { start: [number, number, number]; end: [number, number, number]; target: [number, number, number]; ease?: boolean }) =>
    ({ ...emptyStaging(), enabled: true, camera: 'a hip-height push in toward the TV', look: 'x', layout: { objects: [], figures: [], camera } }) as Staging;
  it('names the size of a straight move, its ease and where it must stop', () => {
    const p = referencePromptFor(scene, mk({ start: [0.2, -3, 1], end: [0.1, -1, 1], target: [0, 1, 1], ease: true }));
    expect(p).toContain('one move of only about 2 metres, easing in at the start and easing to a stop at the end');
    expect(p).toContain('never gets closer than at the end of the reference video');
    expect(p).toContain('does not keep moving after the reference ends');
  });
  it('says nothing extra for an orbit or a locked camera', () => {
    expect(referencePromptFor(scene, mk())).not.toContain('never gets closer');
  });
});
describe('project target style', () => {
  const sc = { base_sec: 9, start_sec: 52, end_sec: 61, section: 'Chorus 1B', scene: 8 } as never;
  const st = { ...emptyStaging(), enabled: true, camera: 'a locked-off camera', look: 'a warm room' };
  it('is said once in the first paragraph, after the opening line', () => {
    const p = referencePromptFor(sc, st, '', 'stylised dark-fantasy live action');
    const first = p.split('\n\n')[0];
    expect(first.startsWith('Restyle this reference video. It is only a guide to the blocking, the shapes and the camera: rebuild everything in this style: stylised dark-fantasy live action.')).toBe(true);
    expect(p.match(/rebuild everything in this style/g)).toHaveLength(1);
  });
  it('changes nothing when it is empty', () => {
    expect(referencePromptFor(sc, st, '')).toBe(referencePromptFor(sc, st, '', '  '));
    expect(referencePromptFor(sc, st, '')).not.toContain('rebuild everything');
  });
});
describe('pointing at the attached images', () => {
  const sc = { scene: 8, base_sec: 9, section: 'x', start_sec: 0, end_sec: 9 };
  const st: Staging = {
    ...emptyStaging(),
    enabled: true,
    camera: 'a slow push-in',
    sceneAsset: 'Room',
    characters: [{ who: 'the man at the desk', becomes: 'Dev, a tired man in a green hoodie', motion: 'sits still', asset: 'Dev' }],
    layout: { objects: [{ name: 'the lantern', becomes: 'a brass lantern', shape: 'sphere', loc: [1, 0, 1], scale: [0.2, 0.2, 0.2], asset: 'Lantern' }], figures: [{ y: 2.9, span: 0, color: 'slate' }] },
  };
  it('lists the images to attach: the scene image, then the characters, then the props', () => {
    expect(imageRefs(st).map((r) => `${r.kind}:${r.name}`)).toEqual(['scene:Room', 'character:Dev', 'prop:Lantern']);
    expect(imageRefs({ ...st, sceneAsset: '', characters: [] }).map((r) => r.name)).toEqual(['Lantern']);
  });
  it('lists an image once when two figures are given the same one, labelled with both', () => {
    const two = { ...st, characters: [...st.characters, { ...st.characters[0], who: 'the woman at the door' }] };
    const refs = imageRefs(two);
    expect(refs.map((r) => `${r.kind}:${r.name}`)).toEqual(['scene:Room', 'character:Dev', 'prop:Lantern']);
    expect(refs[1].label).toBe('the man at the desk; also the woman at the door');
  });
  it('by default says "the second attached image is Dev" with no @ anywhere', () => {
    const p = referencePromptFor(sc, st);
    expect(p).not.toContain('@');
    const first = p.split('\n\n')[0];
    expect(first).toContain('The first attached image is the scene, Room: it shows the look of the place and anything on a screen in it. Keep its lighting, colours and the person or picture on any screen exactly as in that image.');
    expect(first).toContain('The second attached image is Dev: it shows only what Dev looks like, not where Dev is or what Dev does. Dev appears only where the placeholder figure is in the reference video.');
    expect(first).not.toContain('Dev, Dev');
    expect(first).toContain('The third attached image is Lantern, a brass lantern.');
    expect(p).toContain('with Dev, a tired man in a green hoodie, keeping its exact position');
    expect(p).not.toContain('Dev, Dev');
  });
  it('says how many people appear, once, from the number of characters', () => {
    const p = referencePromptFor(sc, st);
    expect(p).toContain('There is exactly one person in the video, Dev: no one else appears and no one is added.');
    expect(p.match(/exactly one person/g)).toHaveLength(1);
    const two = { ...st, characters: [...st.characters, { ...st.characters[0], asset: '@Ann', who: 'the second figure' }] };
    expect(referencePromptFor(sc, two)).toContain('Exactly 2 people appear in the video: Dev and Ann. No one else appears, no one is added, and no one appears twice.');
    expect(referencePromptFor(sc, { ...st, characters: [] })).not.toContain('people appear');
  });
  it('says objects do not drift on their own only when the camera moves', () => {
    const moving = { ...st, layout: { ...(st.layout ?? ({} as NonNullable<typeof st.layout>)), camera: { start: [0, -3, 1], end: [0, -1.7, 1], target: [0, 1.5, 1] } } } as typeof st;
    const p = referencePromptFor(sc, moving);
    expect(p).toMatch(/(None of them moves|It does not move), change/);
    expect(referencePromptFor(sc, st)).not.toContain('drift on its own');
  });
  it('with chips writes @Name only on the first mention and the plain name after', () => {
    const p = referencePromptFor(sc, st, '', '', 'chips');
    expect(p.match(/@Room/g)).toHaveLength(1);
    expect(p.match(/@Dev/g)).toHaveLength(1);
    expect(p.match(/@Lantern/g)).toHaveLength(1);
    expect(p.indexOf('@Dev')).toBeLessThan(p.indexOf('placeholder figure'));
    expect(p.indexOf('@Lantern')).toBeGreaterThan(p.indexOf('All 1 object'));
  });
});




describe('withContinuity', () => {
  it('adds one sentence about the extra image to the first paragraph only, by its position', () => {
    const p = 'Restyle this reference video. Keep the camera.\n\nAll 2 objects must remain in place.\n\nAudio: none.';
    const out = withContinuity(p, 2);
    const [first, ...rest] = out.split('\n\n');
    expect(first).toContain('The third attached image is the last frame of the previous shot');
    expect(first).toContain('The camera and the layout still come from the reference video.');
    expect(rest).toEqual(['All 2 objects must remain in place.', 'Audio: none.']);
    expect(withContinuity(p, 0).split('\n\n')[0]).toContain('The first attached image is the last frame');
  });
});
