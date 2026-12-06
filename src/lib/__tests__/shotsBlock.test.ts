import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { goodLedger } from '../ledger/__tests__/helpers';
import { renderShotFor, shotsBlock } from '../export/shotsBlock';
import { emptyStaging } from '../referencePrompt';
import { STANDARD_SET } from '../renderSet';
import type { Scene, Staging } from '../../types/blueprint';

const fig = (who: string, render?: Staging['characters'][number]['render']) => ({ who, becomes: '', motion: '', render });
const on = (over: Partial<Staging> = {}): Staging => ({ ...emptyStaging(), enabled: true, ...over });
const scene = (staging: Staging, n = 2): Scene => ({ ...goodLedger()[n - 1], staging });

describe('renderShotFor', () => {
  it('uses the settings that held up in the manual tests when nothing is filled in', () => {
    const s = { scene: 3, base_sec: 15 };
    expect(renderShotFor(s, on({ characters: [fig('a'), fig('b')] }))).toEqual({
      n: 3,
      seconds: 15,
      orbit_deg: 0,
      radius: 16,
      height: 8,
      lens: 35,
      figures: [
        { y: -3.6, body_r: 0.3, body_h: 1.4, head_r: 0.22, direction: 1, span: 18 },
        { y: -5.4, body_r: 0.38, body_h: 1, head_r: 0.2, direction: -1, span: 14 },
      ],
    });
  });
  it('takes typed numbers, with commas as decimals, and keeps them in range', () => {
    const r = renderShotFor(
      { scene: 1, base_sec: 10 },
      on({ render: { arc: '90', distance: '12,5', height: '999' }, characters: [fig('a', { lane: '-4', direction: 'left', walk: '9', bodyHeight: '1.2' })] }),
    );
    expect(r).toMatchObject({ orbit_deg: 90, radius: 12.5, height: 40 });
    expect(r.figures[0]).toMatchObject({ y: -4, direction: -1, span: 9, body_h: 1.2 });
  });
  it('ignores entries that are not numbers', () => {
    const r = renderShotFor({ scene: 1, base_sec: 10 }, on({ render: { arc: 'wide', distance: '', height: '  ' } }));
    expect(r).toMatchObject({ orbit_deg: 0, radius: 16, height: 8 });
  });
  it('skips a figure that has no name, as the prompt does', () => {
    expect(renderShotFor({ scene: 1, base_sec: 10 }, on({ characters: [fig(''), fig('a')] })).figures).toHaveLength(1);
  });
});

describe('shotsBlock', () => {
  it('is null when no scene uses a reference video', () => {
    expect(shotsBlock(goodLedger())).toBeNull();
    expect(shotsBlock([scene({ ...emptyStaging(), enabled: false })])).toBeNull();
  });
  it('writes a Python list with one entry per scene, in scene order, numbered by scene', () => {
    const scenes = goodLedger().map((s) => (s.scene === 4 ? { ...s, staging: on({ camera: 'x', characters: [] }) } : s.scene === 2 ? { ...s, staging: on({ characters: [fig('a')], render: { arc: '90', distance: '', height: '' } }) } : s));
    const text = shotsBlock(scenes)!;
    expect(text.startsWith('SHOTS = [\n')).toBe(true);
    expect(text.endsWith('\n]')).toBe(true);
    expect(text.indexOf('n=2,')).toBeLessThan(text.indexOf('n=4,'));
    expect(text).toContain('dict(n=2, seconds=13, orbit_deg=90, radius=16, height=8, lens=35,');
    expect(text).toContain('figures=[dict(y=-3.6, body_r=0.3, body_h=1.4, head_r=0.22, direction=1, span=15.6)]),');
    expect(text).toContain('figures=[]),');
  });
  it('puts a section name in a one-line comment, with nothing that could break the code', () => {
    const s = { ...scene(on()), section: 'Verse\n1 "é" # x' };
    const text = shotsBlock([s])!;
    expect(text).toContain('# scene 2: Verse 1 "" # x');
    expect(text.split('\n').filter((l) => l.includes('Verse'))).toHaveLength(1);
  });
});

describe('the notebook template', () => {
  const nb = JSON.parse(readFileSync(join(__dirname, '../../../docs/templates/render-shots.ipynb'), 'utf8')) as { cells: { cell_type: string; source: string[] }[] };
  const code = nb.cells.filter((c) => c.cell_type === 'code').map((c) => c.source.join(''));

  it('has a SHOTS list the app can replace, and reads every key the block writes', () => {
    const render = code.find((c) => c.includes('SHOTS = ['))!;
    expect(render).toBeTruthy();
    const block = shotsBlock([scene(on({ characters: [fig('a')] }))])!;
    for (const key of ['n', 'seconds', 'orbit_deg', 'radius', 'height', 'lens', 'figures']) {
      expect(block).toContain(`${key}=`);
      expect(render).toMatch(new RegExp(`\\b${key}\\b`));
    }
    for (const key of ['y', 'body_r', 'body_h', 'head_r', 'direction', 'span']) expect(render).toMatch(new RegExp(`['"]${key}['"]|\\b${key}\\b`));
  });
  it('names its output shotN.mp4, like the prompt files', () => {
    expect(code.join('\n')).toContain("f'shot{n}.mp4'");
  });
});

describe('the grey set', () => {
  it('is the same set the notebook builds when a shot gives no objects', () => {
    const nb = JSON.parse(readFileSync(join(__dirname, '../../../docs/templates/render-shots.ipynb'), 'utf8')) as { cells: { cell_type: string; source: string[] }[] };
    const code = nb.cells.filter((c) => c.cell_type === 'code').map((c) => c.source.join('')).join('\n');
    const block = code.slice(code.indexOf('STANDARD_OBJECTS = ['), code.indexOf(']\nSHOTS'));
    const nums = (t: string) => t.split(',').map((x) => Number(x.trim()));
    const found = [...block.matchAll(/\("(cube|sphere)",\s*\(([^)]*)\),\s*\(([^)]*)\)\)/g)].map((m) => ({ shape: m[1], loc: nums(m[2]), scale: nums(m[3]) }));
    expect(found).toEqual(STANDARD_SET.map((o) => ({ shape: o.shape, loc: [...o.loc], scale: [...o.scale] })));
  });
});
