import { buildStoryCorrection, buildStoryNudge, buildStorySystemPrompt, buildStoryUserMessage, type StoryCheckInputs } from '../../prompts/storyCheck';
import { STORY_TOOL, storyCheckSchema, type StoryCheck } from '../../schemas/storyCheck';
import type { Effort } from '../settings';
import { callTool, type ToolCallResult, type Usage } from './anthropic';
import { BlueprintError, NoToolCallError } from './errors';
import type { Sleep } from './retry';

export interface StoryCheckOptions {
  apiKey: string;
  model: string;
  inputs: StoryCheckInputs;
  effort?: Effort;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  sleep?: Sleep;
}

export interface StoryCheckResult {
  check: StoryCheck;
  usage: Usage;
}

const parse = (input: unknown): { ok: true; check: StoryCheck } | { ok: false; problems: string[] } => {
  const r = storyCheckSchema.safeParse(input);
  return r.success ? { ok: true, check: r.data } : { ok: false, problems: r.error.issues.map((i) => `${i.path.join('.') || 'submission'}: ${i.message}`) };
};

/**
 * Check the story: one Claude call that cuts the narrative arc into beats, labels each joint (but / therefore / meanwhile / and
 * then), names the weak ones and proposes a tighter arc. A text-only reply gets one nudge and an unusable one one correction.
 * Advice only: the arc is replaced only if the user chooses.
 */
export async function checkStory(o: StoryCheckOptions): Promise<StoryCheckResult> {
  if (!o.inputs.vision.narrativeArc.trim()) throw new BlueprintError('Write a narrative arc first: the story check reads it.');
  const original = buildStoryUserMessage(o.inputs);
  let usage: Usage = { input_tokens: 0, output_tokens: 0 };
  const ask = async (content: string): Promise<ToolCallResult> => {
    const r = await callTool({
      apiKey: o.apiKey,
      model: o.model,
      system: buildStorySystemPrompt(),
      tool: STORY_TOOL,
      messages: [{ role: 'user', content }],
      maxTokens: 8_000,
      effort: o.effort,
      signal: o.signal,
      fetchImpl: o.fetchImpl,
      sleep: o.sleep,
    });
    usage = { input_tokens: usage.input_tokens + r.usage.input_tokens, output_tokens: usage.output_tokens + r.usage.output_tokens };
    return r;
  };

  let first: ToolCallResult;
  try {
    first = await ask(original);
  } catch (e) {
    if (!(e instanceof NoToolCallError)) throw e;
    first = await ask(buildStoryNudge(original));
  }
  const a = parse(first.input);
  if (a.ok) return { check: a.check, usage };
  const second = await ask(buildStoryCorrection(original, first.input, a.problems));
  const b = parse(second.input);
  if (!b.ok) throw new BlueprintError("Claude's story check didn't have the expected parts, even after a correction.", b.problems);
  return { check: b.check, usage };
}
