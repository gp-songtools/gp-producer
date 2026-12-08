import { z } from 'zod';

const n = z.number().finite();
const vec3 = z.tuple([n, n, n]);
const pair = z.tuple([n, n]);

/** Limits that came from testing (docs/SHOTS_FORMAT.md): a set bigger than this is not a clay set any more. */
export const LAYOUT_LIMITS = { objects: 40, figures: 6, coord: 60, size: 40 } as const;

const coord = n.min(-LAYOUT_LIMITS.coord).max(LAYOUT_LIMITS.coord);
const size = n.min(0.02).max(LAYOUT_LIMITS.size);
const pos = z.tuple([coord, coord, coord]);

export const layoutObjectSchema = z.object({
  name: z.string().min(1),
  becomes: z.string(),
  shape: z.enum(['cube', 'sphere', 'cylinder', 'cone']),
  loc: pos,
  scale: z.tuple([size, size, size]),
  rot: vec3.optional(),
  shade: n.min(0.05).max(0.95).optional(),
  asset: z.string().max(60).optional(),
  fromPlace: z.boolean().optional(),
});

export const layoutFigureSchema = z.object({
  x0: coord.optional(),
  y: coord,
  direction: z.union([z.literal(1), z.literal(-1)]).optional(),
  span: n.min(0).max(80),
  face: pair.optional(),
  path: z.array(z.tuple([coord, coord])).min(2).max(8).optional(),
  t: pair.optional(),
  faceEnd: pair.optional(),
  bodyHeight: n.min(0.5).max(3).optional(),
  hat: z.boolean().optional(),
  shade: n.min(0.05).max(0.95).optional(),
  color: z.enum(['red', 'blue', 'green', 'orange', 'yellow', 'purple', 'slate', 'ochre', 'olive', 'beige']).optional(),
  rise: pair.optional(),
  nod: vec3.optional(),
  acts: z
    .array(z.object({ kind: z.enum(['look', 'turn', 'lean', 'nod', 'shake']), start: n.min(0).max(60), end: n.min(0).max(60), toward: pair.optional(), degrees: n.min(-60).max(60).optional() }))
    .max(8)
    .optional(),
});

export const layoutCameraSchema = z.object({ start: pos, end: pos, target: pos, target_end: pos.optional(), ease: z.boolean().optional(), arc: n.min(-360).max(360).optional() });

export const layoutSchema = z.object({
  camera: layoutCameraSchema.optional(),
  lens: n.min(10).max(200).optional(),
  sky: n.min(0).max(1).optional(),
  objects: z.array(layoutObjectSchema).max(LAYOUT_LIMITS.objects),
  figures: z.array(layoutFigureSchema).max(LAYOUT_LIMITS.figures),
  autoShade: z.boolean().optional(),
  place: z.string().max(80).optional(),
});

export const placeSchema = z.object({ id: z.string().min(1).max(80), name: z.string().min(1).max(80), objects: z.array(layoutObjectSchema).max(LAYOUT_LIMITS.objects), sky: n.min(0).max(1).optional() });
