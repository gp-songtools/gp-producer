import type { LayoutCamera, Scene, Staging } from '../types/blueprint';
import { renderShotFor } from './export/shotsBlock';
import { STANDARD_SET } from './renderSet';
import { buildFileTag } from './ledger/fileTag';

type Promptable = Pick<Scene, 'base_sec' | 'start_sec' | 'end_sec' | 'section' | 'scene'>;

/** How a stand-in figure is told apart, by its place in the list: the first is the tall one in the far lane, the second the short one in the near lane. */
export const figureWho = (i: number) => (i === 0 ? 'the tall slim figure in the far lane' : i === 1 ? 'the short stocky figure in the near lane' : `the figure in lane ${i + 1}`);

/** A fresh, switched-off staging record. It already lists the grey set's objects and the two default figures, so nothing has to be counted. */
export const emptyStaging = (): Staging => ({
  enabled: false,
  camera: '',
  angle: '',
  objects: STANDARD_SET.map((o) => ({ name: o.name, becomes: '' })),
  characters: [0, 1].map((i) => ({ who: figureWho(i), becomes: '', motion: '' })),
  look: '',
});

/** The same staging with its objects lined up with the grey set, keeping what was typed for each. Older records had a free list. */
export const withSet = (st: Staging): Staging => ({ ...st, objects: STANDARD_SET.map((o, i) => ({ name: o.name, becomes: st.objects[i]?.becomes ?? '' })) });

/** One line of text with runs of whitespace (including line breaks) collapsed. */
const one = (s: string) => s.replace(/\s+/g, ' ').trim();
const bare = (s: string) => s.replace(/[.!?]+$/, '');
const stop = (s: string) => `${bare(s)}.`;
const upper = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** A name typed for an image in Flow, written as @Name (an @ typed already, spaces and stray @ marks are dropped). Empty when nothing was typed. */
export const atName = (s: string | undefined): string => {
  const t = (s ?? '').replace(/@/g, '').replace(/\s+/g, '');
  return t ? `@${t}` : '';
};

/** How the prompt points at the images attached in Flow: by their attach order ('order', no @) or by @Name chips bound on their first mention ('chips'). */
export type ImageNaming = 'order' | 'chips';
export const DEFAULT_NAMING: ImageNaming = 'order';
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const ordinal = (i: number) => ORDINALS[i] ?? `${i + 1}th`;

/**
 * Adds one sentence to the first paragraph for an extra attached image that is the last frame of the previous shot, so a scene can start
 * from how the last one ended. `index` is its position among the attached images (0 is the first). The reference video still sets the
 * camera and the layout. Untested: an experiment (docs/USER_GUIDE.md).
 */
export function withContinuity(prompt: string, index: number): string {
  const [first, ...rest] = prompt.split('\n\n');
  const sentence = `The ${ordinal(index)} attached image is the last frame of the previous shot: it shows how this shot should begin, with the same look, lighting and people as in that frame. The camera and the layout still come from the reference video.`;
  return [`${first} ${sentence}`, ...rest].join('\n\n');
}

/** One image to attach in Flow with this scene's grey video. */
export interface ImageRef {
  kind: 'scene' | 'character' | 'prop';
  /** The name typed for it, without @. */
  name: string;
  /** What it is, for the list shown to the user. */
  label: string;
}

const CROWD = /\b(crowds?|audiences?|crew|camera crews?|camera operators?|spectators|onlookers|passers-by|reporters|press|guests|dancers|extras|people)\b/i;

/**
 * The background people a scene has on purpose, as the set or the look names them ("audience", "crowd and camera crew"), or '' for none.
 * Only the set's objects and the look are read: a figure is a main person, and the scene text may mention people who are not there.
 */
export function backgroundPeople(st: Staging): string {
  const texts = [...objectsOf(st).flatMap((o) => [o.name, o.becomes]), st.look];
  const found: string[] = [];
  for (const t of texts) for (const m of t.matchAll(new RegExp(CROWD.source, 'gi'))) {
    const w = m[1].toLowerCase();
    if (!found.includes(w)) found.push(w);
  }
  if (!found.length) return '';
  const words = found.filter((w) => w !== 'people').slice(0, 2);
  return words.length ? words.join(' and ') : 'people';
}

/** The images this scene uses, in the order to attach them: the scene image, then the characters, then the props. */
export function imageRefs(st: Staging): ImageRef[] {
  const out: ImageRef[] = [];
  const scene = atName(st.sceneAsset).slice(1);
  if (scene) out.push({ kind: 'scene', name: scene, label: 'the scene image' });
  // One image per name: two figures (or props) given the same image share one attachment, labelled with both.
  const add = (kind: ImageRef['kind'], name: string, label: string) => {
    const same = out.find((r) => r.kind === kind && r.name === name);
    if (same) same.label = `${same.label}; also ${label}`;
    else out.push({ kind, name, label });
  };
  for (const c of charactersOf(st)) if (atName(c.asset)) add('character', atName(c.asset).slice(1), c.who);
  for (const o of objectsOf(st)) if (o.asset) add('prop', o.asset.slice(1), o.name);
  return out;
}

/** Every object of the set the render uses, with what each becomes (blank when not said yet): the scene's own layout, or else the grey set. */
export const objectsOf = (st: Staging) =>
  st.layout ? st.layout.objects.map((o) => ({ name: one(o.name), becomes: one(o.becomes), asset: atName(o.asset) })) : STANDARD_SET.map((o, i) => ({ name: o.name, becomes: one(st.objects[i]?.becomes ?? ''), asset: '' }));
const charactersOf = (st: Staging) => st.characters.map((c) => ({ who: one(c.who), becomes: one(c.becomes), motion: one(c.motion), asset: one(c.asset ?? '') })).filter((c) => c.who);

/** What the prompt still needs before it is worth sending: the camera move and the look are the two parts every shot needs. */
export function stagingMissing(st: Staging): string[] {
  const out: string[] = [];
  if (!one(st.camera)) out.push('the camera move');
  if (!one(st.look)) out.push('the look');
  return out;
}

/** "a", "a or b", "a, b or c". */
const orList = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}` : xs[0]);

/**
 * What to say about a straight camera move so Flow stops where the clay stops. A bare "pushes in toward X" let Flow keep
 * going until X filled the frame (tests 20 and 21); naming the size of the move, its ease and its end point fixed it (test 22).
 */
export const cameraEnd = (c: LayoutCamera): string => {
  if (c.arc) {
    const ease = c.ease ? ', easing in at the start and easing to a stop at the end' : ', at a steady speed';
    // The direction is said as the side the camera travels to, which is what a viewer sees; the sign means nothing to the model.
    return `The camera travels one smooth arc of about ${Math.round(Math.abs(c.arc) / 5) * 5} degrees around the subject, moving to its ${c.arc > 0 ? 'right' : 'left'}${ease}, always aimed at the subject. It does not cut, zoom or change direction, and does not keep moving after the reference ends: the last frame shows what the reference's last frame shows.`;
  }
  const metres = Math.hypot(c.end[0] - c.start[0], c.end[1] - c.start[1], c.end[2] - c.start[2]);
  const size = metres < 0.2 ? 'a very small move' : `one move of only about ${metres < 10 ? Math.round(metres * 2) / 2 : Math.round(metres)} metres`;
  const ease = c.ease ? ', easing in at the start and easing to a stop at the end' : '';
  return `The camera makes ${size}${ease}. It never gets closer than at the end of the reference video, does not zoom in, and does not keep moving after the reference ends: the last frame shows what the reference's last frame shows.`;
};

/**
 * The prompt that goes with a Blender reference video: what to keep from the reference (camera, framing, height,
 * objects, characters' paths) and what to change (materials, light, setting), then the clip length and the file name.
 *
 * Four plain paragraphs separated by one blank line, each a single line (tests 19 on: no headings, no all-caps labels):
 * 1. the video as a camera guide, the camera move, and one job for each attached character image;
 * 2. the objects that must stay in place;
 * 3. each character's replacement, path and timing, and the colour-cast guard;
 * 4. the audio line, the look, the project footer, the clip length and the file name.
 *
 * Built from what was learned in manual tests (docs/RENDER_PACK.md): Flow keeps the camera path and layout of a
 * reference video but may drift in height, drop an object, or invent what an object is unless the prompt says.
 * `footer` is the project's own look text, written at the end of every prompt exactly as typed. `targetStyle` is the project's finish, said once in the first paragraph.
 * `naming` says how attached images are pointed at (see ImageNaming): by order, or by @Name on the first mention only.
 */
export function referencePromptFor(scene: Promptable, st: Staging, footer = '', targetStyle = '', naming: ImageNaming = DEFAULT_NAMING): string {
  const intro: string[] = ['Restyle this reference video.'];
  const style = one(targetStyle);
  if (style) intro.push(`It is only a guide to the blocking, the shapes and the camera: rebuild everything in this style: ${stop(style)}`);
  const camera = one(st.camera);
  intro.push(camera ? `Keep the camera movement, speed and framing exactly as in the reference: ${stop(camera)}` : 'Keep the camera movement, speed and framing exactly as in the reference.');
  const move = st.layout?.camera;
  if (move) intro.push(cameraEnd(move));
  const angle = one(st.angle);
  if (angle) intro.push(`Hold the same camera height and angle as the reference throughout: ${stop(angle)}`);

  // An image is pointed at by its attach order, or by an @Name chip bound on its first mention and the plain name after (a pasted @Name is only text in Flow).
  const refs = imageRefs(st);
  const nth = (kind: ImageRef['kind'], name: string) => ordinal(refs.findIndex((r) => r.kind === kind && r.name === name));
  const seen = new Set<string>();
  const mention = (name: string) => {
    if (naming !== 'chips' || seen.has(name)) return name;
    seen.add(name);
    return `@${name}`;
  };
  const named = (c: { asset: string }) => atName(c.asset).slice(1);
  // "Dev, a gaunt man" already begins with the name: write it once. Otherwise the name goes first, then what it becomes.
  const startsWith = (name: string, what: string) => what.toLowerCase().startsWith(name.toLowerCase());
  const called = (name: string, what: string) => (startsWith(name, what) ? what : what ? `${name}, ${what}` : name);
  const withName = (name: string, what: string) => (startsWith(name, what) ? `${mention(name)}${what.slice(name.length)}` : what ? `${mention(name)}, ${what}` : mention(name));
  const chars = charactersOf(st);
  const place0 = atName(st.sceneAsset).slice(1);
  if (place0) {
    if (naming === 'chips') intro.push(`The attached scene ${mention(place0)} shows the look of the place and anything on a screen in it: keep its lighting, colours and details as in that image.`);
    else intro.push(`The ${nth('scene', place0)} attached image is the scene, ${place0}: it shows the look of the place and anything on a screen in it. Keep its lighting, colours and the person or picture on any screen exactly as in that image.`);
  }
  const named_chars = chars.filter((c) => named(c));
  if (naming === 'chips') {
    const jobs = named_chars.map((c) => `${mention(named(c))} is ${c.becomes || c.who}`);
    if (jobs.length) intro.push(`The attached character ${jobs.length === 1 ? 'image is' : 'images are'}: ${jobs.join('; ')}.`);
  } else {
    // The image says what the character looks like and nothing else: where they stand and what they do come from the reference video.
    for (const c of named_chars) intro.push(`The ${nth('character', named(c))} attached image is ${named(c)}: it shows only what ${named(c)} looks like, not where ${named(c)} is or what ${named(c)} does. ${named(c)} appears only where the placeholder figure is in the reference video.`);
    for (const o of objectsOf(st)) if (o.asset) intro.push(`The ${nth('prop', o.asset.slice(1))} attached image is ${called(o.asset.slice(1), o.becomes || o.name)}.`);
  }

  const place: string[] = [];
  const objects = objectsOf(st);
  if (objects.length) {
    // A prop with its own image in Flow is called by its @name; every other object is described in plain words.
    const list = objects.map((o) => (o.asset ? `${o.name} is ${mention(o.asset.slice(1))}${o.becomes ? `, ${o.becomes}` : ''}` : o.becomes ? `${o.name} is ${o.becomes}` : o.name));
    const joined = list.length > 1 ? `${list.slice(0, -1).join(', ')}, and ${list[list.length - 1]}` : list[0];
    place.push(`${objects.length === 1 ? 'The object in the reference must remain in place' : `All ${objects.length} objects in the reference must remain in place`}: ${joined}.`);
    // With a moving camera an object seems to change size or shift (parallax); the model can add drift of its own on top (tests 22 to 26).
    if (move) place.push(objects.length === 1 ? 'It does not move, change size or drift on its own: it only looks larger or smaller because the camera moves, as in the reference video.' : 'None of them moves, changes size or drifts on its own: they only look larger or smaller because the camera moves, as in the reference video.');
  }

  // What a figure does when nothing else is said: walks across the frame the way its render numbers say, as straight as the tests that held.
  const figures = renderShotFor(scene, st).figures;
  // A figure with no walk length stands where it is: it adds nothing to the crossing and its default motion is to stay put.
  // A figure that walks in along a path and stops does not cross anyone: only lane walkers count.
  const directions = figures.filter((f) => f.span > 0 && !f.path).map((f) => f.direction);
  const people: string[] = [];
  const colours: string[] = [];
  chars.forEach((c, i) => {
    const standing = figures[i] !== undefined && figures[i].span === 0;
    const motion = c.motion || (figures[i]?.path ? 'walks in a straight line to its place at a natural walking pace with no swerving, then stops and stays there' : standing ? 'stands in the same spot for the whole clip and does not walk anywhere' : `walks ${figures[i]?.direction === -1 ? 'right to left' : 'left to right'} in a perfectly straight line, facing the direction of travel, with a natural walking gait and no swerving`);
    // A stand-in with its own colour is named by it, so the prompt says which shape in the video is the character.
    const colour = st.layout?.figures[i]?.color;
    const asset = named(c);
    if (colour) {
      // A coloured stand-in is swapped out, never described as a "red character": the colour must not become a look (tests 17 and 18: no bleed).
      if (!colours.includes(colour)) colours.push(colour);
      const into = asset ? withName(asset, c.becomes) : c.becomes || 'the character';
      people.push(`Replace the solid ${colour} placeholder figure, ${c.who}, with ${into}, keeping its exact position and movement from the video. The character ${stop(motion)}`);
    } else if (asset) people.push(`${upper(c.who)} is ${withName(asset, c.becomes)}${c.becomes ? ',' : ''} who ${stop(motion)}`);
    else if (c.becomes) people.push(`${upper(c.who)} is ${c.becomes} who ${stop(motion)}`);
    else people.push(`${upper(c.who)} ${stop(motion)}`);
  });
  // Tests 24 and 25: a close portrait of a character sometimes added a second copy of them. Said once, from the number of figures.
  // A crowd, an audience or a crew the scene itself has (scene 4: a studio audience and camera crew) must not be removed by that sentence.
  if (chars.length) {
    const who = chars.map((c) => named(c) || c.who);
    const crowd = backgroundPeople(st);
    if (crowd) people.push(chars.length === 1 ? `There is exactly one main person in the video, ${who[0]}, in the foreground. The ${crowd} in the background stay in the background, small and out of focus, no one comes forward from them, and no copy of ${who[0]} appears among them.` : `Exactly ${chars.length} main people appear in the foreground: ${orList(who).replace(/\bor\b/, 'and')}. The ${crowd} in the background stay in the background, no one comes forward from them, and no one appears twice.`);
    else people.push(chars.length === 1 ? `There is exactly one person in the video, ${who[0]}: no one else appears and no one is added.` : `Exactly ${chars.length} people appear in the video: ${orList(who).replace(/\bor\b/, 'and')}. No one else appears, no one is added, and no one appears twice.`);
  }
  if (colours.length) people.push(`There is no ${orList(colours)} colour cast anywhere in the scene.`);

  // Tests 7 to 9 all said this, and the crossing held. Written only when two figures really walk in opposite directions.
  if (directions.includes(1) && directions.includes(-1)) {
    people.push(`${directions.length === 2 ? 'The two figures cross' : 'The figures cross'} paths near the middle of the clip, pass each other without touching, and stay ${directions.length === 2 ? 'two separate people' : 'separate people'}.`);
  }

  const end: string[] = ['Audio: natural ambient sound only, no music, no dialogue.'];
  const look = one(st.look);
  if (look) end.push(`Look: ${stop(look)}`);
  const own = one(footer);
  if (own) end.push(stop(own));
  end.push(`Clip length: exactly ${scene.base_sec} seconds.`);
  end.push(`Name the video: ${buildFileTag(scene).replace(/\.mp4$/, '')}`);

  return [intro, place, people, end].filter((para) => para.length).map((para) => para.join(' ')).join('\n\n');
}

/** Words that ask a figure to do more than walk. In test 10 "waving at the man" made Flow stop the man and turn the pair towards each other. */
const INTERACTION = /\b(wav(?:e|es|ed|ing)|talk\w*|speak\w*|greet\w*|hug\w*|embrac\w*|shak(?:e|es|ing) hands|look(?:s|ing)? (?:at|toward|towards)|stop(?:s|ped|ping)?|paus\w*|turn(?:s|ed|ing)? (?:to|toward|towards|around|back)|approach\w*|meet(?:s|ing)?|point(?:s|ing)?|gestur\w*|scan(?:s|ning)?|glanc\w*|gaz\w*|chas\w*|run(?:s|ning)?|danc\w*|jump\w*)\b/i;

/** Words that name a camera or lens effect. Stacked in one prompt they are said to make Flow split the difference between them (advice from another assistant; the house on the hill changing focus in test 14 is the only hint from our own runs). */
const LENS_CUES: [string, RegExp][] = [
  ['an anamorphic look', /\banamorphic\b/i],
  ['bokeh', /\bbokeh\b/i],
  ['halation', /\bhalation\b/i],
  ['a lens length', /\b\d{2,3}\s?mm\b/i],
  ['a shallow depth of field', /\b(shallow depth of field|depth of field|rack focus|soft focus)\b/i],
  ['a lens flare', /\blens flare\b/i],
  ['a handheld feel', /\bhandheld\b/i],
  ['a zoom', /\bzoom(?:s|ing)?\b/i],
];

/** The camera and lens effects named in the camera and look text. */
export const lensCues = (st: Pick<Staging, 'camera' | 'angle' | 'look'>): string[] => {
  const text = `${st.camera} ${st.angle} ${st.look}`;
  return LENS_CUES.filter(([, re]) => re.test(text)).map(([name]) => name);
};

/**
 * Things worth fixing before spending credits. Not blocking: the prompt is still written.
 * - the grey set has more objects than are described (the ones left out got dropped or turned into something else in tests);
 * - a figure is asked to do more than walk (Flow stopped and turned the figures towards each other).
 */
export function stagingNotes(st: Staging): string[] {
  const out: string[] = [];
  const bare = objectsOf(st).filter((o) => !o.becomes);
  if (bare.length) {
    out.push(`Not described yet: ${bare.map((o) => o.name).join('; ')}. Flow decides what an undescribed object becomes (in test 10 two boxes became plain roof vents), so say what each one is.`);
  }
  const mm = `${st.camera} ${st.angle} ${st.look}`.match(/\b(\d{2,3})\s?mm\b/i);
  const lens = st.layout?.lens ?? 35;
  if (mm && Number(mm[1]) !== lens) {
    out.push(`The text says a ${mm[1]}mm lens but the grey render's camera is ${lens}mm. Keep the two the same, or Flow gets two different framings to follow.`);
  }
  const cues = lensCues(st);
  if (cues.length > 2) {
    out.push(`The prompt asks for ${cues.length} camera or lens effects (${cues.join(', ')}). More than two may make Flow split the difference between them and soften or warp the shapes; keep one or two.`);
  }
  // Flow takes at most 6 reference images per prompt (tester); each @Name is one of them.
  const images = imageRefs(st).map((r) => r.name);
  if (images.length > 6) out.push(`This scene names ${images.length} images (${images.join(', ')}). Flow takes at most 6 reference images in one prompt, so drop the ones that would not visibly drift, and describe them in words instead.`);
  charactersOf(st).forEach((c, i) => {
    const hit = `${c.who} ${c.motion}`.match(INTERACTION);
    if (hit) out.push(`Figure ${i + 1}: "${hit[0]}" can make Flow stop or turn the figure towards the other one, and the straight path is lost. Keep the motion to walking, and film any action as a separate clip.`);
  });
  return out;
}

/** The prompt, or null when this scene doesn't use a reference video. */
export const referencePromptIfOn = (scene: Promptable & Pick<Scene, 'staging'>, footer = '', targetStyle = '', naming: ImageNaming = DEFAULT_NAMING): string | null => (scene.staging?.enabled ? referencePromptFor(scene, scene.staging, footer, targetStyle, naming) : null);
