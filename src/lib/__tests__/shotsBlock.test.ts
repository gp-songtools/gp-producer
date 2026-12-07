import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { goodLedger } from '../ledger/__tests__/helpers';
import { renderShotFor, shotsBlock } from '../export/shotsBlock';
import { emptyStaging, referencePromptFor, stagingNotes } from '../referencePrompt';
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

describe('a scene with its own layout', () => {
  const gate: Staging = on({
    camera: 'slow push-in',
    characters: [{ who: 'the ghoul beside the gate', becomes: 'a top-hatted ghoul', motion: '' }],
    layout: {
      lens: 35,
      camera: { start: [0, -11, 1.6], end: [0, -7.5, 1.6], target: [0, 0, 1.8] },
      objects: [
        { name: 'the stone gate pillars', becomes: 'stone pillars', shape: 'cube', loc: [-2.6, 0, 1.3], scale: [0.4, 0.4, 1.3] },
        { name: 'the gate leaf', becomes: 'iron gate', shape: 'cube', loc: [2.01, 0.52, 1.1], scale: [0.55, 0.05, 1.1], rot: [0, 0, 70] },
      ],
      figures: [{ x0: 1.4, y: -1.4, span: 0, face: [0, -1], bodyHeight: 1.5, hat: true, rise: [6, 8], nod: [9.5, 11.5, 25] }],
    },
  });
  it('writes the camera path, objects and the figure behaviours instead of an orbit and lanes', () => {
    const b = shotsBlock([scene(gate, 2)])!;
    expect(b).toContain('camera=dict(start=(0, -11, 1.6), end=(0, -7.5, 1.6), target=(0, 0, 1.8)),');
    expect(b).toContain("dict(shape='cube', loc=(-2.6, 0, 1.3), scale=(0.4, 0.4, 1.3)),  # the stone gate pillars");
    expect(b).toContain('rot=(0, 0, 70)');
    expect(b).toContain('face=(0, -1), span=0, hat=True, rise=(6, 8), nod=(9.5, 11.5, 25)');
    expect(b).not.toContain('orbit_deg');
    expect(b).not.toContain('direction=');
  });
  it('is valid Python of the shape the notebook reads', () => {
    const b = shotsBlock([scene(gate, 2)])!;
    const out = spawnSync('python3', ['-I', '-c', `import sys\n${b}\nassert SHOTS[0]['camera']['end'][1] == -7.5\nassert len(SHOTS[0]['objects']) == 2\nassert SHOTS[0]['figures'][0]['hat'] is True`], { encoding: 'utf8' });
    expect(out.stderr).toBe('');
    expect(out.status).toBe(0);
  });
  it('keeps the scene\'s objects in the prompt instead of the rooftop set', () => {
    const p = referencePromptFor({ scene: 2, base_sec: 13, section: 'x', start_sec: 0, end_sec: 13 }, gate);
    expect(p).toContain('All 2 objects in the reference must remain in place: the stone gate pillars is stone pillars, and the gate leaf is iron gate.');
    expect(p).toContain('stands in the same spot');
    expect(p).not.toContain('cross');
  });
});

describe('a figure with its own shade', () => {
  it('writes shade=, and leaves it out when not set', () => {
    const lay = (shade?: number): Staging => on({ characters: [{ who: 'the ghoul', becomes: '', motion: '' }], layout: { objects: [], figures: [{ x0: 1.4, y: -1.4, span: 0, face: [0, -1], shade }] } });
    expect(shotsBlock([scene(lay(0.2), 2)])).toContain('face=(0, -1), span=0, shade=0.2');
    expect(shotsBlock([scene(lay(), 2)])).not.toContain('shade');
  });
});

describe('an object with its own shade', () => {
  it('writes shade= on that object only', () => {
    const st: Staging = on({ layout: { objects: [{ name: 'the cart', becomes: '', shape: 'cube', loc: [0, -2.5, 0.4], scale: [0.6, 0.9, 0.35], shade: 0.3 }, { name: 'the pillar', becomes: '', shape: 'cube', loc: [2, 0, 1], scale: [0.3, 0.3, 1] }], figures: [] } });
    const b = shotsBlock([scene(st, 2)])!;
    expect(b).toContain('scale=(0.6, 0.9, 0.35), shade=0.3),  # the cart');
    expect(b).toContain('scale=(0.3, 0.3, 1)),  # the pillar');
  });
});

describe('spreading greys automatically', () => {
  const o = (name: string, loc: [number, number, number], scale: [number, number, number], shape: 'cube' | 'sphere' | 'cone' = 'cube', shade?: number) => ({ name, becomes: '', shape, loc, scale, shade });
  const barker = (autoShade: boolean, extra: Partial<Staging['layout'] & object> = {}): Staging =>
    on({
      characters: [{ who: 'the ghoul', becomes: '', motion: '' }],
      layout: {
        autoShade,
        camera: { start: [0, -9, 1.5], end: [0, -7, 1.5], target: [0, 10, 2.2], ease: true },
        objects: [
          o('left pillar', [-2.2, 0, 1.2], [0.25, 0.25, 1.2]),
          o('right gate leaf', [1.1, 0, 1], [0.9, 0.05, 1]),
          o('cart', [0, -2.5, 0.4], [0.6, 0.9, 0.35]),
          o('far hill', [0, 22, 0], [12, 8, 3], 'sphere'),
          o('far tree', [11, 20, 4], [1.4, 1.4, 4], 'cone'),
        ],
        figures: [{ x0: 1.4, y: -1.4, span: 0, face: [0, -1], bodyHeight: 1.5, hat: true }],
        ...extra,
      },
    });
  const shades = (st: Staging) => renderShotFor({ scene: 2, base_sec: 13 }, st);
  it('does nothing unless it is switched on', () => {
    const s = shades(barker(false));
    expect(s.objects!.every((x) => x.shade === undefined)).toBe(true);
    expect(s.figures[0].shade).toBeUndefined();
  });
  it('gives the cart a grey that stands clear of the ground, and the ghoul one that stands clear of the gate leaf', () => {
    const s = shades(barker(true));
    const cart = s.objects!.find((x) => x.name === 'cart')!;
    expect(cart.shade).toBeDefined();
    expect(Math.abs(cart.shade! - 0.5)).toBeGreaterThanOrEqual(0.199);
    const leaf = s.objects!.find((x) => x.name === 'right gate leaf')!;
    const ghoul = s.figures[0];
    expect(Math.abs((ghoul.shade ?? 0.5) - (leaf.shade ?? 0.5))).toBeGreaterThanOrEqual(0.199);
  });
  it('keeps every grey between 0.3 and 0.8, and keeps a shade set by hand', () => {
    const st = barker(true);
    st.layout!.objects[2].shade = 0.12;
    const s = shades(st);
    expect(s.objects![2].shade).toBe(0.12);
    for (const x of [...s.objects!, ...s.figures]) if (x.shade !== undefined && x.shade !== 0.12) expect(x.shade).toBeGreaterThanOrEqual(0.3), expect(x.shade).toBeLessThanOrEqual(0.8);
  });
  it('writes the chosen shades into the block, and the block is valid Python', () => {
    const b = shotsBlock([scene(barker(true), 2)])!;
    expect(b).toMatch(/shade=0\.\d/);
    const out = spawnSync('python3', ['-I', '-c', `${b}\nassert len(SHOTS[0]['objects']) == 5`], { encoding: 'utf8' });
    expect(out.stderr).toBe('');
  });
});

describe('a figure with a colour', () => {
  const st = (color?: 'red' | 'blue'): Staging => on({ characters: [{ who: 'the tall figure by the right pillar', becomes: 'a top-hatted ghoul', motion: '' }], layout: { objects: [], figures: [{ x0: 1.7, y: -1.8, span: 0, face: [0, -1], shade: 0.2, color }] } });
  it('writes color= (which wins over shade) for the notebook', () => {
    const b = shotsBlock([scene(st('red'), 2)])!;
    expect(b).toContain('color=(0.8, 0.1, 0.1)');
    expect(b).not.toContain('shade=');
    expect(shotsBlock([scene(st(), 2)])).toContain('shade=0.2');
  });
  it('swaps the coloured stand-in out in the prompt instead of calling it a red character', () => {
    const p = referencePromptFor({ scene: 2, base_sec: 13, section: 'x', start_sec: 0, end_sec: 13 }, st('red'));
    expect(p).toContain('Replace the solid red placeholder figure, the tall figure by the right pillar, with a top-hatted ghoul, keeping its exact position and movement from the video.');
    expect(p).toContain('There is no red colour cast anywhere in the scene.');
    expect(p).not.toContain('The red figure');
  });
  it('notes a lens length in the text that differs from the camera', () => {
    const n = stagingNotes({ ...st(), look: '50mm lens, dark' }).join('\n');
    expect(n).toContain('50mm lens but the grey render\'s camera is 35mm');
    expect(stagingNotes({ ...st(), look: '35mm lens' }).join('\n')).not.toContain('grey render\'s camera');
  });
});

describe('a figure that walks in along a path', () => {
  const walkIn: Staging = on({
    camera: 'slow push-in',
    characters: [
      { who: 'the tall figure by the right pillar', becomes: 'a top-hatted ghoul', motion: '', asset: 'ghoul' },
      { who: 'the figure by the left pillar', becomes: 'a woman in a red parka', motion: '', asset: 'Woman' },
    ],
    layout: {
      lens: 35,
      camera: { start: [0, -9, 1.5], end: [0, -6.9, 1.5], target: [0, 5, 1.8] },
      objects: [{ name: 'the left pillar', becomes: 'stone', shape: 'cube', loc: [-2.3, 0, 1.3], scale: [0.25, 0.25, 1.3] }],
      figures: [
        { y: -1.8, span: 0, path: [[4.6, -1.8], [1.7, -1.8]], t: [2.5, 5], faceEnd: [0, -1], bodyHeight: 1.9, hat: true, color: 'slate', nod: [5.5, 7.5, 30] },
        { y: -1.8, span: 0, path: [[-4.6, -1.8], [-1.7, -1.8]], t: [0.8, 3.3], faceEnd: [0, -1], bodyHeight: 1.6, color: 'ochre' },
      ],
    },
  });
  const sc = { ...scene(walkIn, 2), base_sec: 8 };
  it('writes the path, when it walks and where it ends up looking, not a lane, direction or span', () => {
    const b = shotsBlock([sc])!;
    expect(b).toContain('path=[(4.6, -1.8), (1.7, -1.8)], t=(2.5, 5), face_end=(0, -1)');
    expect(b).toContain('path=[(-4.6, -1.8), (-1.7, -1.8)], t=(0.8, 3.3), face_end=(0, -1)');
    expect(b).toContain('color=(0.076, 0.13, 0.195), nod=(5.5, 7.5, 30)');
    expect(b).toContain('color=(0.381, 0.27, 0.156)');
    expect(b).not.toContain('direction=');
    expect(b).not.toContain('span=');
  });
  it('is valid Python of the shape the notebook reads', () => {
    const b = shotsBlock([sc])!;
    const out = spawnSync('python3', ['-I', '-c', `${b}\nf = SHOTS[0]['figures']\nassert len(f) == 2\nassert f[0]['path'] == [(4.6, -1.8), (1.7, -1.8)] and f[0]['t'] == (2.5, 5) and f[0]['face_end'] == (0, -1)\nassert f[1]['color'] == (0.381, 0.27, 0.156)\nassert 'y' not in f[0]`], { encoding: 'utf8' });
    expect(out.stderr).toBe('');
    expect(out.status).toBe(0);
  });
  it('does not call two walk-ins from opposite edges a crossing, and says the default way each moves', () => {
    const p = referencePromptFor({ scene: 2, base_sec: 8, section: 'x', start_sec: 0, end_sec: 8 }, walkIn);
    expect(p).not.toContain('cross paths');
    expect(p).toContain('walks in a straight line to its place at a natural walking pace with no swerving, then stops and stays there');
  });
});

describe('timed acts of a seated figure', () => {
  const seated: Staging = on({
    camera: 'slow push-in',
    characters: [{ who: 'the seated man', becomes: 'a young man', motion: '' }],
    layout: {
      lens: 35,
      camera: { start: [0.2, -3, 1], end: [0.1, -1, 1], target: [-0.4, 1.5, 0.9] },
      objects: [{ name: 'the TV', becomes: 'a CRT', shape: 'cube', loc: [-1.4, 1, 0.95], scale: [0.7, 0.05, 0.4] }],
      figures: [{ x0: 0.8, y: 2.7, span: 0, face: [-1, -0.6], bodyHeight: 1.1, color: 'slate', acts: [{ kind: 'look', start: 3, end: 4.5, toward: [-1, 0] }, { kind: 'lean', start: 5, end: 6, degrees: 10 }, { kind: 'shake', start: 6.5, end: 7.5, degrees: 20 }, { kind: 'look', start: 7, end: 8 }] }],
    },
  });
  const sc = { ...scene(seated, 3), base_sec: 9 };
  it('writes each act as (kind, start, end, direction or degrees) and leaves out one with no direction', () => {
    const b = shotsBlock([sc])!;
    expect(b).toContain("acts=[('look', 3, 4.5, (-1, 0)), ('lean', 5, 6, 10), ('shake', 6.5, 7.5, 20)]");
    expect(b).not.toContain('7, 8');
  });
  it('is valid Python', () => {
    const b = shotsBlock([sc])!;
    const out = spawnSync('python3', ['-I', '-c', `${b}\nassert SHOTS[0]['figures'][0]['acts'][0] == ('look', 3, 4.5, (-1, 0))`], { encoding: 'utf8' });
    expect(out.stderr).toBe('');
    expect(out.status).toBe(0);
  });
});
