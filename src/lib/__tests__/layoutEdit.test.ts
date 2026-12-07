import { describe, expect, it } from 'vitest';
import { moveGroup, parseOne, parseTriple } from '../layoutEdit';
import type { StagingLayout } from '../../types/blueprint';

const lay: StagingLayout = {
  camera: { start: [0.2, -3, 1], end: [0.1, -1.7, 1], target: [-0.4, 1.5, 0.9] },
  objects: [
    { name: 'the TV', becomes: '', shape: 'cube', loc: [-1.4, 1, 0.95], scale: [0.7, 0.05, 0.4] },
    { name: 'the desk top', becomes: '', shape: 'cube', loc: [1.2, 2, 0.75], scale: [1.1, 0.5, 0.04] },
    { name: 'the lamp', becomes: '', shape: 'cone', loc: [1.8, 2, 1.25], scale: [0.18, 0.18, 0.12] },
  ],
  figures: [{ x0: 0.8, y: 2.7, span: 0, face: [-0.3, -1] }, { y: 1, span: 0, path: [[4, 1], [2, 1]] }],
};

describe('parseTriple and parseOne', () => {
  it('read numbers within limits, comma decimals allowed', () => {
    expect(parseTriple(['1', '-2,5', '0'], -60, 60)).toEqual([1, -2.5, 0]);
    expect(parseOne(' 25 ', -360, 360)).toBe(25);
  });
  it('refuse blanks, words and out-of-range', () => {
    expect(parseTriple(['1', '', '0'], -60, 60)).toBeNull();
    expect(parseTriple(['1', 'a', '0'], -60, 60)).toBeNull();
    expect(parseTriple(['1', '99', '0'], -60, 60)).toBeNull();
    expect(parseTriple(['0', '1', '0'], 0.02, 40)).toBeNull();
    expect(parseOne('x', -360, 360)).toBeNull();
  });
});

describe('moveGroup', () => {
  it('moves the ticked objects and figures by the same amount and leaves the rest', () => {
    const r = moveGroup(lay, { objects: [1, 2], figures: [0], camera: false }, [0.4, 0, 0]);
    if (typeof r === 'string') throw new Error(r);
    expect(r.objects[0].loc).toEqual([-1.4, 1, 0.95]);
    expect(r.objects[1].loc).toEqual([1.6, 2, 0.75]);
    expect(r.objects[2].loc).toEqual([2.2, 2, 1.25]);
    expect(r.figures[0]).toMatchObject({ x0: 1.2, y: 2.7 });
    expect(r.figures[1]).toEqual(lay.figures[1]);
    expect(r.camera).toEqual(lay.camera);
  });
  it('moves a figure that walks a path along every point of it, never up', () => {
    const r = moveGroup(lay, { objects: [], figures: [1], camera: false }, [-1, 0.5, 3]);
    if (typeof r === 'string') throw new Error(r);
    expect(r.figures[1]).toMatchObject({ y: 1.5, path: [[3, 1.5], [1, 1.5]] });
  });
  it('moves the camera, its end and its target together, rounding away float noise', () => {
    const r = moveGroup(lay, { objects: [], figures: [], camera: true }, [0.1, 0.2, 0]);
    if (typeof r === 'string') throw new Error(r);
    expect(r.camera).toMatchObject({ start: [0.3, -2.8, 1], end: [0.2, -1.5, 1], target: [-0.3, 1.7, 0.9] });
  });
  it('says what is wrong when nothing is ticked, nothing moves, or it would leave the set', () => {
    expect(moveGroup(lay, { objects: [], figures: [], camera: false }, [1, 0, 0])).toMatch(/Tick at least one/);
    expect(moveGroup(lay, { objects: [0], figures: [], camera: false }, [0, 0, 0])).toMatch(/not all zero/);
    expect(moveGroup(lay, { objects: [0], figures: [], camera: false }, [100, 0, 0])).toMatch(/60 m/);
  });
});
