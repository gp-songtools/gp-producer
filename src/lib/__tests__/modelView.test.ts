import { describe, expect, it } from 'vitest';
import { cameraNumbers, drag, EYE, eyeOf, modelBounds, startView, switchMode, turn, walk, zoom } from '../modelView';
import type { LayoutObject } from '../../types/blueprint';

const box = (x: number, y: number): LayoutObject => ({ name: 'b', becomes: '', shape: 'cube', loc: [x, y, 0.5], scale: [0.5, 0.5, 0.5] });
const room = { objects: [box(-2, -2), box(2, 3)] };
const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 5));

describe('moving around a clay model', () => {
  it('finds the middle and size of the footprint', () => {
    expect(modelBounds(room)).toEqual({ cx: 0, cy: 0.5, span: 6 });
    expect(modelBounds({ objects: [] })).toEqual({ cx: 0, cy: 0, span: 4 });
  });

  it('starts outside, in front and to the left, above, looking at the middle', () => {
    const { pos, target } = eyeOf(startView(room));
    expect(target).toEqual([0, 0.5, 0.8]);
    expect(pos[0]).toBeLessThan(0);
    expect(pos[1]).toBeLessThan(0);
    expect(pos[2]).toBeGreaterThan(3);
  });

  it('circles at the same distance when dragged, never under the floor', () => {
    const v = startView(room);
    const d = (p: number[], c: number[]) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]);
    const after = drag(v, 120, 0);
    expect(d(eyeOf(after).pos, v.centre)).toBeCloseTo(v.dist, 5);
    expect(eyeOf(drag(v, 0, -10_000)).pos[2]).toBeGreaterThan(v.centre[2]);
    expect(zoom(v, 0.5).dist).toBeCloseTo(v.dist / 2, 5);
    expect(zoom(v, 0.0001).dist).toBe(0.8);
  });

  it('walks at eye height in the way it looks, and turns on the spot', () => {
    const w = switchMode(startView(room), 'walk');
    expect(w.pos).toEqual([0, 0.5, EYE]);
    const facingY = { ...w, yaw: Math.PI / 2, pitch: 0 };
    near(walk(facingY, 1, 0).pos, [0, 1.5, EYE]);
    near(walk(facingY, 0, 1).pos, [1, 0.5, EYE]); // to the right of +y is +x
    near(eyeOf(turn(facingY, Math.PI / 2)).target, [-1, 0.5, EYE]); // a left turn faces -x
    expect(walk(facingY, 0, 0).pos[2]).toBe(EYE);
    expect(zoom(facingY, 0.9).pos[1]).toBeGreaterThan(0.5); // scrolling in steps forward
  });

  it('switching back to circling keeps the way it looked', () => {
    const v = startView(room);
    expect(switchMode(switchMode(v, 'walk'), 'orbit').yaw).toBeCloseTo(v.yaw, 5);
    expect(switchMode(v, 'orbit')).toBe(v);
  });

  it('gives camera numbers to the centimetre, looking a few metres ahead when walking', () => {
    const w = { ...switchMode(startView(room), 'walk'), yaw: Math.PI / 2, pitch: 0 };
    expect(cameraNumbers(w)).toEqual({ pos: [0, 0.5, 1.6], target: [0, 3.5, 1.6] });
  });
});
