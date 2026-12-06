import { describe, expect, it } from 'vitest';
import { scene as mk } from '../../ledger/__tests__/helpers';
import { emptyStaging } from '../../referencePrompt';
import { shotsBlock } from '../../export/shotsBlock';
import { applySuggestion, layoutWarnings } from '../../stagingSuggestion';
import { BlueprintError } from '../errors';
import { suggestStaging } from '../stagingFlow';
import { mockFetch, noSleep, textStream, toolStream, treatment } from './fixtures';

const scene = { ...mk(2, 12, 25), section: 'Gate', base_prompt: 'A slow push toward a crooked iron gate; a ghoul rises and tips his hat.' };
const good = {
  camera_text: 'a slow push-in at a constant height of 1.6 metres',
  angle_text: 'low and level',
  look: 'dark whimsical haunted gate, violet fog',
  camera: { start: [0, -11, 1.6], end: [0, -7.5, 1.6], target: [0, 0, 1.8] },
  objects: [{ name: 'the left gate pillar', becomes: 'a stone pillar', shape: 'cube', loc: [-2.6, 0, 1.3], scale: [0.4, 0.4, 1.3] }],
  figures: [{ who: 'the ghoul by the gate', becomes: 'a top-hatted ghoul', motion: 'stands and tips his hat', x0: 1.4, y: -1.4, span: 0, face: [0, -1], hat: true, rise: [6, 8], nod: [9.5, 11.5, 25] }],
  notes: '',
};
const opts = (f: ReturnType<typeof mockFetch>, over = {}) => ({
  apiKey: 'k',
  model: 'claude-sonnet-5-5',
  inputs: { treatment, anchors: [], scene, request: '' },
  fetchImpl: f.impl,
  sleep: noSleep,
  ...over,
});

describe('suggestStaging', () => {
  it('sends one tool with tool_choice auto, the scene description and its length', async () => {
    const f = mockFetch([toolStream(good)]);
    const r = await suggestStaging(opts(f));
    const { body } = f.calls[0];
    expect(body.tool_choice).toEqual({ type: 'auto' });
    expect(body.tools[0].name).toBe('submit_staging');
    expect(body.messages[0].content).toContain('crooked iron gate');
    expect(body.messages[0].content).toContain(`${scene.base_sec} seconds`);
    expect(body.system).toContain('HALF the size');
    expect(r.suggestion.objects).toHaveLength(1);
    expect(r.repaired).toBe(false);
  });
  it('nudges once when Claude replies with text only', async () => {
    const f = mockFetch([textStream('here you go'), toolStream(good)]);
    const r = await suggestStaging(opts(f));
    expect(f.calls).toHaveLength(2);
    expect(r.suggestion.camera_text).toContain('push-in');
  });
  it('asks once more when the set is unusable, then gives up with the problems', async () => {
    const bad = { ...good, objects: [{ ...good.objects[0], scale: [0, 0, 0] }] };
    const f = mockFetch([toolStream(bad), toolStream(bad)]);
    await expect(suggestStaging(opts(f))).rejects.toBeInstanceOf(BlueprintError);
    expect(f.calls).toHaveLength(2);
    expect(f.calls[1].body.messages[0].content).toContain('was rejected');
  });
  it('applies to a staging that writes a valid SHOTS entry and a prompt-ready record', async () => {
    const f = mockFetch([toolStream(good)]);
    const { suggestion } = await suggestStaging(opts(f));
    const st = applySuggestion({ ...emptyStaging(), enabled: true }, suggestion);
    expect(st.characters).toEqual([{ who: 'the ghoul by the gate', becomes: 'a top-hatted ghoul', motion: 'stands and tips his hat' }]);
    expect(st.layout?.figures[0]).not.toHaveProperty('who');
    expect(shotsBlock([{ ...scene, staging: st }])).toContain('rise=(6, 8)');
  });
});

describe('layoutWarnings', () => {
  const obj = { name: 'the box', becomes: '', shape: 'cube' as const, loc: [0, 0, 1] as [number, number, number], scale: [1, 1, 1] as [number, number, number] };
  it('is quiet for the layout that worked', () => {
    expect(layoutWarnings({ objects: [obj], figures: [{ y: -3.6, direction: 1, span: 18 }] }, 15)).toEqual([]);
  });
  it('flags slow walks, lanes close to objects and to each other, and timings outside the clip', () => {
    const w = layoutWarnings({ objects: [obj], figures: [{ y: -1, span: 9 }, { y: -2, span: 18, rise: [6, 20] }] }, 15).join('\n');
    expect(w).toContain('Figure 1 walks 0.6 m/s');
    expect(w).toContain('within 0.0 m of the box');
    expect(w).toContain('lanes less than 1.8 m apart');
    expect(w).toContain('does not fit inside the 15 s clip');
  });
  it('lets a standing figure be near an object', () => {
    expect(layoutWarnings({ objects: [obj], figures: [{ y: -1.4, span: 0, x0: 1.4 }] }, 13)).toEqual([]);
  });
});
