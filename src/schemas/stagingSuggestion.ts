import { z } from 'zod';
import { layoutCameraSchema, layoutFigureSchema, layoutObjectSchema } from './layout';

export const STAGING_TOOL_NAME = 'submit_staging';

const text = z.string().nullish().transform((v) => v ?? '');

/** What Claude proposes for a scene's Blender reference: the set, the camera path, the figures, and the words for the prompt. */
export const stagingSuggestionSchema = z.object({
  camera_text: z.string().min(1),
  angle_text: text,
  look: z.string().min(1),
  lens: z.number().min(10).max(200).nullish().transform((v) => v ?? undefined),
  sky: z.number().min(0).max(1).nullish().transform((v) => v ?? undefined),
  camera: layoutCameraSchema.nullish().transform((v) => v ?? undefined),
  objects: z.array(layoutObjectSchema).max(40),
  figures: z.array(layoutFigureSchema.extend({ who: z.string().min(1), becomes: z.string(), motion: text })).max(6),
  notes: text,
});
export type StagingSuggestion = z.infer<typeof stagingSuggestionSchema>;

const num = { type: 'number' };
const vec = (n: number) => ({ type: 'array', items: num, minItems: n, maxItems: n });

export const STAGING_TOOL = {
  name: STAGING_TOOL_NAME,
  description: 'Submit the grey stand-in set, camera path and figures for this one scene, plus the words the reference-video prompt needs.',
  input_schema: {
    type: 'object',
    required: ['camera_text', 'look', 'objects', 'figures', 'camera'],
    additionalProperties: false,
    properties: {
      camera_text: { type: 'string', description: 'The camera move as a sentence for the prompt, e.g. "a slow, smooth push-in at a constant height of 1.6 metres".' },
      angle_text: { type: 'string', description: 'Height and angle to hold, e.g. "low, level with the gate, no tilt". May be empty.' },
      look: { type: 'string', description: 'The finished look: setting, materials, light, fog, colours. This is where everything the grey clay cannot carry goes.' },
      lens: { type: 'number', description: 'Focal length in mm. Default 35.' },
      sky: { type: 'number', description: 'Sky level 0 to 1. Leave out for the default dark grey (0.2).' },
      camera: {
        type: 'object',
        required: ['start', 'end', 'target'],
        additionalProperties: false,
        properties: {
          start: vec(3),
          end: vec(3),
          target: vec(3),
          target_end: vec(3),
          ease: { type: 'boolean' },
          arc: { type: 'number', description: 'Degrees the camera travels around target instead of a straight line; positive moves it to its own right (anticlockwise seen from above). With arc, end gives only the final floor distance from target and the height. Leave out for a straight move.' },
        },
        description: 'Camera move in metres: x, y, z with z up. Start at negative y looking along +y. A straight move from start to end, equal start and end for a locked-off camera, or an arc around target with arc.',
      },
      objects: {
        type: 'array',
        maxItems: 40,
        description: 'Every object that must be in the shot, as grey primitives. Name each one so the prompt can say what it becomes.',
        items: {
          type: 'object',
          required: ['name', 'becomes', 'shape', 'loc', 'scale'],
          additionalProperties: false,
          properties: {
            name: { type: 'string', description: 'How the prompt names it, e.g. "the left stone gate pillar". Singular and specific.' },
            becomes: { type: 'string', description: 'What it becomes in the finished video.' },
            shape: { type: 'string', enum: ['cube', 'sphere', 'cylinder', 'cone'] },
            loc: vec(3),
            scale: vec(3),
            rot: vec(3),
            shade: { type: 'number', description: 'Its own grey, 0.05 to 0.95 (default 0.5). Use about 0.3 for a low object lying on the ground (a cart, rocks, a track) so its top is not the ground\'s grey.' },
          },
        },
      },
      figures: {
        type: 'array',
        maxItems: 6,
        description: 'Stand-in figures, one per person or creature the scene needs.',
        items: {
          type: 'object',
          required: ['who', 'becomes', 'y', 'span'],
          additionalProperties: false,
          properties: {
            who: { type: 'string', description: 'How to tell this stand-in apart in the reference, e.g. "the tall figure standing beside the right gate pillar".' },
            becomes: { type: 'string' },
            motion: { type: 'string', description: 'What it does, in words for the prompt. Walking only unless it stands. A tip of the hat or rising out of fog can be said here when rise or nod is set.' },
            x0: num,
            y: num,
            direction: { type: 'integer', enum: [1, -1] },
            span: { type: 'number', description: 'Metres walked over the clip in a lane; 0 stands still. For a figure with a path give 0: the app uses the path length.' },
            face: { ...vec(2), description: 'Which way a standing figure looks, as x and y; (0, -1) faces the camera.' },
            path: {
              type: 'array',
              minItems: 2,
              maxItems: 8,
              items: vec(2),
              description: 'A walk along points (x, y) in metres, for a figure that walks in from outside the picture and stops. Start 1 to 2 m outside the picture (see the width rule), end at the place where it stands. Use t for when it walks. Replaces direction and span (give span 0).',
            },
            t: { ...vec(2), description: 'With path: seconds the walk starts and ends. About 1.2 m/s, so a 3 m walk takes about 2.5 s.' },
            faceEnd: { ...vec(2), description: 'With path: after the walk it turns to look this way, e.g. (0, -1) to face the camera.' },
            bodyHeight: num,
            hat: { type: 'boolean' },
            color: { type: 'string', enum: ['slate', 'ochre', 'olive', 'beige'], description: 'A flat muted colour for this stand-in, a different one for each figure: slate for the first, ochre for the second, olive for the third, beige for the fourth. Leave out for a single figure standing alone against the set.' },
            shade: { type: 'number', description: 'Its own grey, 0.05 to 0.95 (objects are 0.5). Use about 0.2 for a figure that stands in front of a big flat object, so the two are not one grey shape. Leave out when a colour is given: the colour wins.' },
            rise: { ...vec(2), description: 'Seconds: start and end of rising out of the ground.' },
            nod: { ...vec(3), description: 'Seconds start and end, then degrees the head tips forward and back.' },
            acts: {
              type: 'array',
              maxItems: 8,
              description: 'Timed actions, only when the scene text asks for one (a head turn, a lean, a shake of the head). look: the head turns toward (x, y) and holds. turn: the whole body turns toward (x, y) and holds. lean: the body tips forward by degrees (negative back) and holds. nod, shake: the head moves and comes back. Times are seconds inside the clip, at least 0.8 s long. Not yet tested in Flow, so use few.',
              items: {
                type: 'object',
                required: ['kind', 'start', 'end'],
                properties: {
                  kind: { type: 'string', enum: ['look', 'turn', 'lean', 'nod', 'shake'] },
                  start: { type: 'number' },
                  end: { type: 'number' },
                  toward: { ...vec(2), description: 'For look and turn: the direction as x and y. The camera is at negative y, so (0, -1) faces it.' },
                  degrees: { type: 'number', description: 'For lean, nod and shake: degrees, about 10 to 25.' },
                },
              },
            },
          },
        },
      },
      notes: { type: 'string', description: 'One or two sentences on anything left out or approximated.' },
    },
  } as Record<string, unknown>,
};
