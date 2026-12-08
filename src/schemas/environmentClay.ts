import { z } from 'zod';
import { layoutObjectSchema } from './layout';
import { STAGING_TOOL } from './stagingSuggestion';

export const ENVIRONMENT_TOOL_NAME = 'submit_environment_clay';

/** What Claude proposes for an environment's clay model: the fixed objects of the place, and the sky level. */
export const environmentClaySchema = z.object({
  objects: z.array(layoutObjectSchema).min(1).max(40),
  sky: z.number().min(0).max(1).nullish().transform((v) => v ?? undefined),
  notes: z.string().nullish().transform((v) => v ?? ''),
});
export type EnvironmentClay = z.infer<typeof environmentClaySchema>;

const stagingProps = STAGING_TOOL.input_schema.properties as Record<string, unknown>;

export const ENVIRONMENT_TOOL = {
  name: ENVIRONMENT_TOOL_NAME,
  description: 'Submit the grey clay model of one place: its fixed objects (walls, floor-standing furniture, doors, windows) in metres.',
  input_schema: {
    type: 'object',
    required: ['objects'],
    additionalProperties: false,
    properties: {
      objects: stagingProps.objects,
      sky: { type: 'number', description: 'Sky level 0 to 1. Leave out for the default dark grey (0.2).' },
      notes: { type: 'string', description: 'One or two sentences: the room size you chose and anything approximated.' },
    },
  } as Record<string, unknown>,
};
