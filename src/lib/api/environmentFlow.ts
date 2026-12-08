import { buildEnvironmentSystemPrompt, buildEnvironmentUserMessage, type EnvironmentClayInputs } from '../../prompts/environmentClay';
import { ENVIRONMENT_TOOL, environmentClaySchema, type EnvironmentClay } from '../../schemas/environmentClay';
import type { Effort } from '../settings';
import { callTool, type ContentBlock, type ToolCallResult } from './anthropic';
import { BlueprintError, NoToolCallError } from './errors';
import type { Sleep } from './retry';
import { dropGroundSlabs, plainProblem } from '../clayInput';

export interface EnvironmentClayOptions {
  apiKey: string;
  model: string;
  inputs: Omit<EnvironmentClayInputs, 'hasImage'>;
  /** The environment anchor's image, prepared (base64, no data: prefix). */
  image?: { mimeType: string; data: string };
  effort?: Effort;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  sleep?: Sleep;
}

export function parseEnvironmentClay(raw: unknown): { ok: true; clay: EnvironmentClay } | { ok: false; problems: string[] } {
  const { input, dropped } = dropGroundSlabs(raw);
  const r = environmentClaySchema.safeParse(input);
  if (r.success) {
    const objects = r.data.objects.map(({ asset: _a, fromPlace: _f, ...o }) => ({ ...o, name: o.name.replace(/@/g, ''), becomes: o.becomes.replace(/@/g, '') }));
    const note = dropped.length ? `Left out ${dropped.join(', ')}: the ground is already there.` : '';
    return { ok: true, clay: { ...r.data, objects, notes: [r.data.notes, note].filter(Boolean).join(' ') } };
  }
  return { ok: false, problems: r.error.issues.slice(0, 8).map((i) => plainProblem(input, i.path as (string | number)[], i.message)) };
}

/** Asks Claude for the clay model of one environment (a place several scenes share). A proposal: nothing changes until the user accepts it. */
export async function suggestEnvironmentClay(o: EnvironmentClayOptions): Promise<EnvironmentClay> {
  const text = buildEnvironmentUserMessage({ ...o.inputs, hasImage: !!o.image });
  const content = (t: string): ContentBlock[] => [...(o.image ? [{ type: 'image' as const, source: { type: 'base64' as const, media_type: o.image.mimeType, data: o.image.data } }] : []), { type: 'text', text: t }];
  const ask = (t: string): Promise<ToolCallResult> =>
    callTool({ apiKey: o.apiKey, model: o.model, system: buildEnvironmentSystemPrompt(), tool: ENVIRONMENT_TOOL, messages: [{ role: 'user', content: content(t) }], maxTokens: 8_000, effort: o.effort, signal: o.signal, fetchImpl: o.fetchImpl, sleep: o.sleep });

  let first: ToolCallResult;
  try {
    first = await ask(text);
  } catch (e) {
    if (!(e instanceof NoToolCallError)) throw e;
    first = await ask(`${text}\nYour last reply had no tool call. Reply with the ${ENVIRONMENT_TOOL.name} tool call only.\n`);
  }
  const parsed = parseEnvironmentClay(first.input);
  if (parsed.ok) return parsed.clay;
  const second = await ask(`${text}\nYour last ${ENVIRONMENT_TOOL.name} call was rejected:\n${parsed.problems.map((p) => `- ${p}`).join('\n')}\nCall the tool again with these fixed.\n`);
  const again = parseEnvironmentClay(second.input);
  if (!again.ok) throw new BlueprintError("Claude's clay model didn't have the expected shape, even after a correction.", again.problems);
  return again.clay;
}
