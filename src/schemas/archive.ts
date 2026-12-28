import { z } from 'zod';
import { anchorSchema, sceneSchema, treatmentSchema } from './blueprint';
import { layoutSchema, placeSchema } from './layout';

export const ARCHIVE_FORMAT = 'gp-producer-project';
export const ARCHIVE_VERSION = 1;

export const IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp'] as const;

const dim = z.number().int().positive().max(20_000);

export const imageMetaSchema = z.object({
  /** Also the file name inside `images/`, so it is restricted to safe characters. */
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  ownerKey: z.string().regex(/^(anchor:.{1,80}|sheet:.{1,80}|scene:\d{1,3})$/),
  kind: z.enum(['anchor', 'keyframe', 'sheet']),
  mime: z.enum(IMAGE_MIMES),
  width: dim,
  height: dim,
  model: z.string().nullable(),
  prompt: z.string().nullable(),
  source: z.enum(['generated', 'uploaded']),
  refImageIds: z.array(z.string()).optional(),
  fromStill: z.boolean().optional(),
  createdAt: z.number(),
});
export type ImageMeta = z.infer<typeof imageMetaSchema>;

const revisionSchema = z.object({
  at: z.number(),
  request: z.string(),
  old: z.object({ basePrompt: z.string(), extensionPrompt: z.string().nullable(), keyframePrompt: z.string(), needsReview: z.boolean().optional() }),
  notes: z.string(),
});

const stagingSchema = z.object({
  enabled: z.boolean(),
  camera: z.string(),
  angle: z.string(),
  objects: z.array(z.object({ name: z.string(), becomes: z.string() })),
  characters: z.array(
    z.object({
      who: z.string(),
      becomes: z.string(),
      motion: z.string(),
      render: z.object({ lane: z.string(), direction: z.enum(['right', 'left', '']), walk: z.string(), bodyHeight: z.string() }).optional(),
      asset: z.string().optional(),
    }),
  ),
  look: z.string(),
  sceneAsset: z.string().optional(),
  render: z.object({ arc: z.string(), distance: z.string(), height: z.string() }).optional(),
  layout: layoutSchema.optional(),
  results: z
    .array(z.object({ id: z.string(), at: z.string(), verdict: z.enum(['worked', 'partly', 'failed']), note: z.string(), renderer: z.enum(['cycles', 'workbench']).optional(), setup: z.string(), prompt: z.string() }))
    .max(40)
    .optional(),
  generations: z
    .array(z.object({ interaction: z.string(), at: z.string(), resolution: z.enum(['360p', '480p', '720p', '768p', '1080p', '2k', '4k']), seconds: z.number(), cost: z.number(), edit: z.boolean().optional() }))
    .max(30)
    .optional(),
  imagePicks: z.record(z.string(), z.string()).optional(),
});

const storedSceneSchema = sceneSchema.extend({
  staging: stagingSchema.optional(),
  needs_review: z.boolean().optional(),
  checklist: z.record(z.string(), z.boolean()).optional(),
  clip: z.object({ name: z.string(), size: z.number(), driveFileId: z.string().optional(), driveName: z.string().optional(), savedAt: z.string().optional() }).optional(),
  revisions: z.array(revisionSchema).optional(),
});

const visionSchema = z.object({
  narrativeArc: z.string().default(''),
  visualTone: z.string().default(''),
  mood: z.string().default(''),
  palette: z.string().default(''),
  aesthetic: z.string().default(''),
});

const projectSchema = z.object({
  name: z.string().min(1).max(200),
  runtimeSec: z.number().nullable(),
  /** The parsed lines are rebuilt from this on import rather than trusted. */
  lrcRaw: z.string(),
  audioFileName: z.string().optional(),
  vision: visionSchema,
  audioBrief: z.string(),
  treatment: treatmentSchema.nullable(),
  stopTagsChecked: z.string().optional(),
  manualTags: z.array(z.object({ t: z.number(), tag: z.string(), endT: z.number().optional() })).optional(),
  backingMode: z.enum(['tag', 'omit', 'include']).optional(),
  tagSpelling: z.enum(['instrumental', 'labeled', 'own']).optional(),
  sceneLength: z.enum(['quick', 'balanced', 'long', 'auto']).optional(),
  referenceFooter: z.string().max(2000).optional(),
  targetStyle: z.string().max(1000).optional(),
  imageNaming: z.enum(['order', 'chips']).optional(),
  places: z.array(placeSchema).max(20).optional(),
});

const runSchema = z.object({
  id: z.string(),
  kind: z.enum(['blueprint', 'revision']),
  createdAt: z.number(),
  payload: z.unknown(),
  usage: z.unknown().optional(),
});

export const archiveSchema = z.object({
  format: z.literal(ARCHIVE_FORMAT),
  version: z.literal(ARCHIVE_VERSION),
  exportedAt: z.number(),
  project: projectSchema,
  anchors: z.array(anchorSchema.extend({ order: z.number().int().optional(), useSheet: z.boolean().optional() })),
  scenes: z.array(storedSceneSchema),
  images: z.array(imageMetaSchema),
  runs: z.array(runSchema).default([]),
});
export type Archive = z.infer<typeof archiveSchema>;
