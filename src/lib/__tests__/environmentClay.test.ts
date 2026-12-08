import { describe, expect, it, vi } from 'vitest';
import { buildEnvironmentSystemPrompt, buildEnvironmentUserMessage } from '../../prompts/environmentClay';
import { parseEnvironmentClay, suggestEnvironmentClay } from '../api/environmentFlow';
import { ENVIRONMENT_TOOL } from '../../schemas/environmentClay';

const couch = { name: 'the @green couch', becomes: 'a worn couch', shape: 'cube', loc: [0, 1, 0.4], scale: [1, 0.45, 0.4], asset: '@Couch', fromPlace: true };

describe('environment clay model', () => {
  it('asks for real sizes, walls on all sides and fixed things only', () => {
    const sys = buildEnvironmentSystemPrompt();
    expect(sys).toContain('a cramped flat is about 3 to 4 m by 4 to 5 m, not 8 m');
    expect(sys).toContain('on all four sides');
    expect(sys).toContain('No people');
  });

  it('gives the place, the scenes set there, the image note and any direction', () => {
    const m = buildEnvironmentUserMessage({ name: 'Apartment', prompt: 'A cramped flat.', scenes: [{ scene: 3, text: 'Dev kicks the bucket.' }], request: 'door on the left', hasImage: true });
    expect(m).toContain('<place name="Apartment">\nA cramped flat.');
    expect(m).toContain('- scene 3: Dev kicks the bucket.');
    expect(m).toContain('The attached image is this place');
    expect(m).toContain('door on the left');
    expect(buildEnvironmentUserMessage({ name: 'A', prompt: 'p', scenes: [], request: '', hasImage: false })).not.toMatch(/attached image|extra_direction/);
  });

  it('reads the tool input, dropping @ and image names, and says what is wrong otherwise', () => {
    const r = parseEnvironmentClay({ objects: [couch], sky: null });
    expect(r).toEqual({ ok: true, clay: { objects: [{ name: 'the green couch', becomes: 'a worn couch', shape: 'cube', loc: [0, 1, 0.4], scale: [1, 0.45, 0.4] }], sky: undefined, notes: '' } });
    expect(parseEnvironmentClay({ objects: [] }).ok).toBe(false);
    expect(ENVIRONMENT_TOOL.input_schema.properties).toHaveProperty('objects');
  });

  it('sends the anchor image before the text', async () => {
    const body: { messages: { content: { type: string }[] }[] }[] = [];
    const sse = ['event: content_block_start', `data: ${JSON.stringify({ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 't1', name: ENVIRONMENT_TOOL.name, input: {} } })}`, '', 'event: content_block_delta', `data: ${JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify({ objects: [couch] }) } })}`, '', 'event: message_delta', `data: ${JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 1 } })}`, '', 'event: message_stop', `data: {"type":"message_stop"}`, '', ''].join('\n');
    const fetchImpl = vi.fn(async (_u: unknown, init: { body: string }) => {
      body.push(JSON.parse(init.body));
      return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    });
    const clay = await suggestEnvironmentClay({ apiKey: 'k', model: 'm', inputs: { name: 'Apartment', prompt: 'p', scenes: [], request: '' }, image: { mimeType: 'image/jpeg', data: 'AAA' }, fetchImpl: fetchImpl as never });
    expect(clay.objects[0].name).toBe('the green couch');
    expect(body[0].messages[0].content.map((c) => c.type)).toEqual(['image', 'text']);
  });
});

describe('a floor slab and out-of-range sizes from Claude', () => {
  const wall = { name: 'the back wall', becomes: 'a wall', shape: 'cube', loc: [0, 3, 1.25], scale: [2, 0.05, 1.25] };
  const floor = { name: 'the floor', becomes: 'bare boards', shape: 'cube', loc: [0, 0, 0.01], scale: [50, 50, 0.01] };

  it('drops a huge flat slab at floor level, and says so in the notes', () => {
    const r = parseEnvironmentClay({ objects: [floor, wall], notes: 'A small flat.' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.clay.objects.map((o) => o.name)).toEqual(['the back wall']);
    expect(r.clay.notes).toBe('A small flat. Left out the floor: the ground is already there.');
  });

  it('keeps a normal rug, and names an oversized object in plain words for the correction', () => {
    const rug = { name: 'the rug', becomes: 'a rug', shape: 'cube', loc: [0, 0, 0.02], scale: [1, 0.7, 0.02] };
    expect(parseEnvironmentClay({ objects: [rug] }).ok).toBe(true);
    const r = parseEnvironmentClay({ objects: [{ ...wall, name: 'the street outside', scale: [60, 0.05, 1.25] }] });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.problems[0]).toMatch(/^"the street outside": a half-size \(scale\) is out of range .* HALF the size in metres; every value must be between 0\.02 and 40\. Do not include a floor/);
  });

  it('tells Claude the ground is already there, for scenes too', async () => {
    const { buildStagingSystemPrompt } = await import('../../prompts/stagingSuggestion');
    for (const p of [buildEnvironmentSystemPrompt(), buildStagingSystemPrompt()]) expect(p).toContain('never add a floor, ground or terrain plane of your own');
    const { parseSuggestion } = await import('../api/stagingFlow');
    const r = parseSuggestion({ camera_text: 'a push', look: 'dim', objects: [floor, wall], figures: [] });
    expect(r.ok && r.suggestion.objects.map((o) => o.name)).toEqual(['the back wall']);
  });
});
