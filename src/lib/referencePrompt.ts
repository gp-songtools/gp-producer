import type { Scene, Staging } from '../types/blueprint';
import { renderShotFor, STANDARD_OBJECT_COUNT } from './export/shotsBlock';
import { buildFileTag } from './ledger/fileTag';

type Promptable = Pick<Scene, 'base_sec' | 'start_sec' | 'end_sec' | 'section' | 'scene'>;

/** A fresh, switched-off staging record. */
export const emptyStaging = (): Staging => ({ enabled: false, camera: '', angle: '', objects: [], characters: [], look: '' });

/** One line of text with runs of whitespace (including line breaks) collapsed. */
const one = (s: string) => s.replace(/\s+/g, ' ').trim();
const bare = (s: string) => s.replace(/[.!?]+$/, '');
const stop = (s: string) => `${bare(s)}.`;
const upper = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

const objectsOf = (st: Staging) => st.objects.map((o) => ({ name: one(o.name), becomes: one(o.becomes) })).filter((o) => o.name);
const charactersOf = (st: Staging) => st.characters.map((c) => ({ who: one(c.who), becomes: one(c.becomes), motion: one(c.motion) })).filter((c) => c.who);

/** What the prompt still needs before it is worth sending: the camera move and the look are the two parts every shot needs. */
export function stagingMissing(st: Staging): string[] {
  const out: string[] = [];
  if (!one(st.camera)) out.push('the camera move');
  if (!one(st.look)) out.push('the look');
  return out;
}

/**
 * The prompt that goes with a Blender reference video: what to keep from the reference (camera, framing, height,
 * objects, characters' paths) and what to change (materials, light, setting), then the clip length and the file name.
 * One paragraph with no line breaks, so it types into Flow's prompt box as written.
 *
 * Built from what was learned in manual tests (docs/RENDER_PACK.md): Flow keeps the camera path and layout of a
 * reference video but may drift in height, drop an object, or invent what an object is unless the prompt says.
 */
export function referencePromptFor(scene: Promptable, st: Staging): string {
  const parts: string[] = ['Restyle this reference video.'];
  const camera = one(st.camera);
  parts.push(camera ? `Keep the camera movement, speed and framing exactly as in the reference: ${stop(camera)}` : 'Keep the camera movement, speed and framing exactly as in the reference.');
  const angle = one(st.angle);
  if (angle) parts.push(`Hold the same camera height and angle as the reference throughout: ${stop(angle)}`);

  const objects = objectsOf(st);
  if (objects.length) {
    const list = objects.map((o) => (o.becomes ? `${o.name} is ${o.becomes}` : o.name));
    const joined = list.length > 1 ? `${list.slice(0, -1).join(', ')}, and ${list[list.length - 1]}` : list[0];
    parts.push(`${objects.length === 1 ? 'The object in the reference must remain in place' : `All ${objects.length} objects in the reference must remain in place`}: ${joined}.`);
  }

  for (const c of charactersOf(st)) {
    if (c.becomes && c.motion) parts.push(`${upper(c.who)} is ${c.becomes} who ${stop(c.motion)}`);
    else if (c.becomes) parts.push(`${upper(c.who)} is ${stop(c.becomes)}`);
    else if (c.motion) parts.push(`${upper(c.who)} ${stop(c.motion)}`);
    else parts.push(`${upper(stop(c.who))}`);
  }

  // Tests 7 to 9 all said this, and the crossing held. Written only when two figures really walk in opposite directions.
  const directions = renderShotFor(scene, st).figures.map((f) => f.direction);
  if (directions.includes(1) && directions.includes(-1)) {
    parts.push(`${directions.length === 2 ? 'The two figures cross' : 'The figures cross'} paths near the middle of the clip, pass each other without touching, and stay ${directions.length === 2 ? 'two separate people' : 'separate people'}.`);
  }

  const look = one(st.look);
  if (look) parts.push(`Look: ${stop(look)}`);
  parts.push(`Clip length: exactly ${scene.base_sec} seconds.`);
  parts.push(`Name the video: ${buildFileTag(scene).replace(/\.mp4$/, '')}`);
  return parts.join(' ');
}

/** Words that ask a figure to do more than walk. In test 10 "waving at the man" made Flow stop the man and turn the pair towards each other. */
const INTERACTION = /\b(wav(?:e|es|ed|ing)|talk\w*|speak\w*|greet\w*|hug\w*|embrac\w*|shak(?:e|es|ing) hands|look(?:s|ing)? (?:at|toward|towards)|stop(?:s|ped|ping)?|paus\w*|turn(?:s|ed|ing)? (?:to|toward|towards|around|back)|approach\w*|meet(?:s|ing)?|point(?:s|ing)?|gestur\w*|scan(?:s|ning)?|glanc\w*|gaz\w*|chas\w*|run(?:s|ning)?|danc\w*|jump\w*)\b/i;

/**
 * Things worth fixing before spending credits. Not blocking: the prompt is still written.
 * - the grey set has more objects than are described (the ones left out got dropped or turned into something else in tests);
 * - a figure is asked to do more than walk (Flow stopped and turned the figures towards each other).
 */
export function stagingNotes(st: Staging): string[] {
  const out: string[] = [];
  const listed = objectsOf(st).length;
  if (listed < STANDARD_OBJECT_COUNT) {
    out.push(`The grey set has ${STANDARD_OBJECT_COUNT} objects (a large box, a tall box, a low box and a sphere) and only ${listed} ${listed === 1 ? 'is' : 'are'} described. The others can be dropped or turn into something you did not choose: add a row for each.`);
  }
  charactersOf(st).forEach((c, i) => {
    const hit = `${c.who} ${c.motion}`.match(INTERACTION);
    if (hit) out.push(`Figure ${i + 1}: "${hit[0]}" can make Flow stop or turn the figure towards the other one, and the straight path is lost. Keep the motion to walking, and film any action as a separate clip.`);
  });
  return out;
}

/** The prompt, or null when this scene doesn't use a reference video. */
export const referencePromptIfOn = (scene: Promptable & Pick<Scene, 'staging'>): string | null => (scene.staging?.enabled ? referencePromptFor(scene, scene.staging) : null);
