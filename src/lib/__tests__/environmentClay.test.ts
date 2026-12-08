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
