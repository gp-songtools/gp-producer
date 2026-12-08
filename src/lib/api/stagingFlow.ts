import { useSettingsStore } from '../../store/settingsStore';
import { buildStagingSystemPrompt, buildStagingUserMessage, type StagingInputs } from '../../prompts/stagingSuggestion';
import { STAGING_TOOL, stagingSuggestionSchema, type StagingSuggestion } from '../../schemas/stagingSuggestion';
import type { Effort } from '../settings';
import { callTool, type ToolCallResult, type Usage } from './anthropic';
import { BlueprintError, NoToolCallError } from './errors';
import type { Sleep } from './retry';
import { dropGroundSlabs, plainProblem } from '../clayInput';

export interface StagingOptions {
  apiKey: string;
  model: string;
  inputs: StagingInputs;
  effort?: Effort;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  sleep?: Sleep;
  maxTokens?: number;
}

export interface StagingResult {
  suggestion: StagingSuggestion;
  usage: Usage;
  repaired: boolean;
}

const call = (o: StagingOptions, content: string): Promise<ToolCallResult> =>
  callTool({
    apiKey: o.apiKey,
    model: o.model,
    system: buildStagingSystemPrompt(useSettingsStore.getState().settings.lipSync),
    tool: STAGING_TOOL,
    messages: [{ role: 'user', content }],
    maxTokens: o.maxTokens ?? 8_000,
    effort: o.effort,
    signal: o.signal,
    fetchImpl: o.fetchImpl,
    sleep: o.sleep,
  });

const add = (a: Usage, b: Usage): Usage => ({ input_tokens: a.input_tokens + b.input_tokens, output_tokens: a.output_tokens + b.output_tokens });

/** Reads a tool input, or says what is wrong with it in plain lines. */
export function parseSuggestion(raw: unknown): { ok: true; suggestion: StagingSuggestion } | { ok: false; problems: string[] } {
  const { input, dropped } = dropGroundSlabs(raw);
  const r = stagingSuggestionSchema.safeParse(input);
  if (r.success) return { ok: true, suggestion: dropped.length ? { ...r.data, notes: [r.data.notes, `Left out ${dropped.join(', ')}: the ground is already there.`].filter(Boolean).join(' ') } : r.data };
  return { ok: false, problems: r.error.issues.slice(0, 8).map((i) => plainProblem(input, i.path as (string | number)[], i.message)) };
}

/**
 * Asks Claude to lay out one scene's grey set. As with the revision, a text-only reply gets one nudge and an unusable
 * submission one correction. The answer is a proposal: nothing is applied until the user accepts it.
 */
export async function suggestStaging(o: StagingOptions): Promise<StagingResult> {
  const original = buildStagingUserMessage(o.inputs);
  let usage: Usage = { input_tokens: 0, output_tokens: 0 };
  const ask = async (content: string): Promise<ToolCallResult> => {
    const r = await call(o, content);
    usage = add(usage, r.usage);
    return r;
  };

  let first: ToolCallResult;
  try {
    first = await ask(original);
  } catch (e) {
    if (!(e instanceof NoToolCallError)) throw e;
    first = await ask(`${original}\nYour last reply had no tool call. Reply with the ${STAGING_TOOL.name} tool call only.\n`);
  }
  const parsed = parseSuggestion(first.input);
  if (parsed.ok) return { suggestion: parsed.suggestion, usage, repaired: false };

  const second = await ask(`${original}\nYour last ${STAGING_TOOL.name} call was rejected:\n${parsed.problems.map((p) => `- ${p}`).join('\n')}\nCall the tool again with these fixed.\n`);
  const again = parseSuggestion(second.input);
  if (!again.ok) throw new BlueprintError("Claude's set didn't have the expected shape, even after a correction.", again.problems);
  return { suggestion: again.suggestion, usage, repaired: true };
}
