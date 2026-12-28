import { STORY_TOOL_NAME } from '../schemas/storyCheck';
import { fmt } from '../lib/ledger/format';
import type { LrcLine } from '../types/blueprint';
import type { Vision } from '../types/project';
import { STORY_CHAIN_RULES } from './storyChain';

export interface StoryCheckInputs {
  vision: Vision;
  lrc: LrcLine[];
  runtimeSec: number | null;
  audioBrief: string;
}

export function buildStorySystemPrompt(): string {
  return `You are the user's co-director on an AI music video. You check the STORY of their narrative arc, the plot only: what happens, and why each thing leads to the next. You do not edit sentences, and you do not plan shots, scenes or timings. You deliver it by calling the ${STORY_TOOL_NAME} tool exactly once.

# The method
${STORY_CHAIN_RULES}

# How to check
1. Cut the arc as it stands into its 4 to 12 biggest beats, in order, and place each in the song using the lyrics, their timestamps and the audio brief (a verse, a chorus, the bridge).
2. Label every joint as it stands now: but, therefore, meanwhile or and then. Be honest: most first drafts have several "and then" joints, and a joint is only "but" or "therefore" if the second beat really happens because of the first.
3. Name the weakest joints and how the story should change to fix each one.
4. Write the spine and the one-breath retelling of the improved story.
5. Write the revised arc plainly, in the user's voice and at about their length, keeping their characters, places, images, mood and ending unless a fix truly needs a change. Labels stay out of it. It must still fit the song: what the lyrics say, the sections, the length, and the visual ideas in the other vision fields.

You cannot hear the song: the lyrics, their timestamps and the audio brief are all you know about it. Your entire response must be one call to the ${STORY_TOOL_NAME} tool: write no text before or after it.`;
}

export function buildStoryUserMessage(i: StoryCheckInputs): string {
  const doc = {
    narrative_arc: i.vision.narrativeArc.trim(),
    other_vision: {
      visual_tone: i.vision.visualTone.trim(),
      mood: i.vision.mood.trim(),
      color_palette: i.vision.palette.trim(),
      film_aesthetic: i.vision.aesthetic.trim(),
    },
    runtime: i.runtimeSec ? fmt(i.runtimeSec) : null,
    lyrics_lrc: i.lrc.map((l) => `[${fmt(l.t)}] ${l.text}`),
    gemini_audio_brief: i.audioBrief.trim() || null,
  };
  return `Check the story of this music video's narrative arc by calling the ${STORY_TOOL_NAME} tool.\n\n<project_inputs>\n${JSON.stringify(doc, null, 2)}\n</project_inputs>`;
}

export const buildStoryNudge = (original: string) => `${original}\n\nCall the ${STORY_TOOL_NAME} tool now. Do not reply with text.`;

export const buildStoryCorrection = (original: string, previous: unknown, problems: string[]) =>
  `${original}\n\n<previous_submission>\n${JSON.stringify(previous)}\n</previous_submission>\n\nYour previous submission could not be used:\n${problems.map((p) => `- ${p}`).join('\n')}\n\nCall the ${STORY_TOOL_NAME} tool again with the complete, corrected check.`;
