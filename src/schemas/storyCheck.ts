import { z } from 'zod';

export const STORY_TOOL_NAME = 'submit_story_check';

export const JOINTS = ['but', 'therefore', 'meanwhile', 'and then'] as const;
export type Joint = (typeof JOINTS)[number];

/** Check the story: the beats with their joints, the spine, the weak joints and a tighter narrative arc. Advice only: nothing is applied until the user chooses. */
export const storyCheckSchema = z.object({
  beats: z
    .array(
      z.object({
        when: z.string().nullish().transform((v) => v ?? ''),
        beat: z.string().min(1),
        joint_to_next: z.enum(JOINTS).nullish().transform((v) => v ?? null),
      }),
    )
    .min(2),
  spine: z.string().min(1),
  weak_joints: z
    .array(z.object({ between: z.string(), problem: z.string(), fix: z.string() }))
    .nullish()
    .transform((v) => v ?? []),
  one_breath: z.string().min(1),
  revised_arc: z.string().min(1),
  notes: z.string().nullish().transform((v) => v ?? ''),
});
export type StoryCheck = z.infer<typeof storyCheckSchema>;

export const STORY_TOOL = {
  name: STORY_TOOL_NAME,
  description: "Submit the story check of the music video's narrative arc: its beats with the joint after each, the spine, the weak joints, a one-breath retelling and a tighter narrative arc.",
  input_schema: {
    type: 'object',
    required: ['beats', 'spine', 'weak_joints', 'one_breath', 'revised_arc', 'notes'],
    additionalProperties: false,
    properties: {
      beats: {
        type: 'array',
        description: "The user's arc as it stands, cut into its 4 to 12 big beats in order, each placed in the song.",
        items: {
          type: 'object',
          required: ['when', 'beat', 'joint_to_next'],
          additionalProperties: false,
          properties: {
            when: { type: 'string', description: 'Where in the song, for example "Verse 1 (0:27-0:51)" or "Bridge". Empty if the song gives no clue.' },
            beat: { type: 'string', description: 'What happens, in one short sentence.' },
            joint_to_next: { type: ['string', 'null'], enum: [...JOINTS, null], description: 'How this beat leads to the next one, as the arc stands now. null for the last beat.' },
          },
        },
      },
      spine: { type: 'string', description: 'One sentence: [someone] wants [something], but [obstacle], therefore [action], but [cost], therefore [ending]. For the improved story.' },
      weak_joints: {
        type: 'array',
        description: 'The weakest joints in the arc as it stands (the "and then" ones first), at most 5. Empty if the chain already holds.',
        items: {
          type: 'object',
          required: ['between', 'problem', 'fix'],
          additionalProperties: false,
          properties: {
            between: { type: 'string', description: 'Which two beats, in a few words.' },
            problem: { type: 'string', description: 'Why it is weak (it fails the swap test or the cut test, or the cause is missing).' },
            fix: { type: 'string', description: 'How the story changes to fix it: cut, merge, move, or the cause that links them.' },
          },
        },
      },
      one_breath: { type: 'string', description: 'The improved story retold in two or three sentences, using only but, therefore and meanwhile to join the beats.' },
      revised_arc: { type: 'string', description: "A tighter narrative arc to replace the user's, written plainly (no BUT/THEREFORE labels), in the same voice and about the same length, keeping their characters, places, images and ending unless a fix needs a change." },
      notes: { type: 'string', description: 'One or two sentences on what changed most, or why nothing needed to.' },
    },
  } as Record<string, unknown>,
};
