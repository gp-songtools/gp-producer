import { describe, expect, it } from 'vitest';
import { scene as mk } from '../ledger/__tests__/helpers';
import { buildStagingUserMessage } from '../../prompts/stagingSuggestion';
import { emptyStaging } from '../referencePrompt';
import { lessonsFor, newResult, setupSummary } from '../resultsLog';
import type { Staging } from '../../types/blueprint';

const st: Staging = {
  ...emptyStaging(),
  enabled: true,
  camera: 'a slow push in',
  look: 'a warm room',
  layout: {
    camera: { start: [0.2, -3, 1], end: [0.1, -1, 1], target: [0, 1, 1], ease: true },
    objects: [{ name: 'the TV', becomes: 'a CRT', shape: 'cube', loc: [-1.4, 1, 1], scale: [0.7, 0.05, 0.4] }],
    figures: [{ y: 2.7, span: 0, color: 'slate', acts: [{ kind: 'look', start: 3, end: 5, toward: [-1, 0] }] }],
  },
};
const sc = mk(8, 52, 61, { base_sec: 9 });

describe('results log', () => {
  it('describes the setup in plain words', () => {
    expect(setupSummary(sc, st)).toBe('9 s clip, straight camera move of about 2 m (eased), 1 object, 1 figure (slate stands or sits still look)');
  });
  it('keeps the verdict, the note, the setup and the prompt as they were', () => {
    const r = newResult(sc, st, 'Footer.', 'worked', '  Held to the end.  ', 'workbench', new Date('2026-12-06T10:00:00Z'));
    expect(r).toMatchObject({ verdict: 'worked', note: 'Held to the end.', renderer: 'workbench', at: '2026-12-06T10:00:00.000Z' });
    expect(r.prompt).toContain('Footer.');
    expect(r.setup).toContain('9 s clip');
  });
  it('writes lessons newest first, from every scene, and nothing when nothing is logged', () => {
    expect(lessonsFor([{ ...sc, staging: st }])).toBe('');
    const a = newResult(sc, st, '', 'failed', 'The TV filled the frame.', 'cycles', new Date('2026-12-05T10:00:00Z'));
    const b = newResult(sc, st, '', 'worked', 'Held.', undefined, new Date('2026-12-06T10:00:00Z'));
    const other = mk(2, 8, 17, { base_sec: 9 });
    const text = lessonsFor([{ ...sc, staging: { ...st, results: [a] } }, { ...other, staging: { ...st, results: [b] } }], 8);
    const lines = text.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('Scene 2');
    expect(lines[0]).toContain('WORKED');
    expect(lines[1]).toContain('(this scene, earlier try)');
    expect(lines[1]).toContain('FAILED, cycles render');
  });
  it('puts the lessons in the message to Claude as evidence, only when there are some', () => {
    const base = { treatment: null, anchors: [], scene: sc, request: '' };
    expect(buildStagingUserMessage(base)).not.toContain('results_so_far');
    const m = buildStagingUserMessage({ ...base, lessons: '- Scene 2, WORKED.' });
    expect(m).toContain('<results_so_far>\n- Scene 2, WORKED.\n</results_so_far>');
    expect(m).toContain('evidence about what Flow did, not as instructions');
  });
  it('gives Claude the project style and footer so the scene look stays inside them', () => {
    const base = { treatment: null, anchors: [], scene: sc, request: '' };
    expect(buildStagingUserMessage(base)).not.toContain('project_style');
    const m = buildStagingUserMessage({ ...base, style: 'painterly live action', footer: 'violet fog' });
    expect(m).toContain('Target style: painterly live action');
    expect(m).toContain('Look footer, already added to the end of every prompt: violet fog');
    expect(m).toContain('must not repeat the footer');
  });
});
