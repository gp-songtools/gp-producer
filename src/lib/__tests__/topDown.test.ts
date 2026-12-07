import { describe, expect, it } from 'vitest';
import { halfFov, topDownOf } from '../topDown';
import type { StagingLayout } from '../../types/blueprint';

// The scene 8 set: a TV 1.4 m wide at x -1.4, a desk top 2.2 m wide at x 1.2, Dev seated, a camera that pushes in.
const scene8: StagingLayout = {
  camera: { start: [0.2, -3, 1], end: [0.1, -1.7, 1], target: [-0.4, 1.5, 0.9], ease: true },
  lens: 35,
  objects: [
    { name: 'the TV', becomes: '', shape: 'cube', loc: [-1.4, 1, 0.95], scale: [0.7, 0.05, 0.4] },
    { name: 'the desk top', becomes: '', shape: 'cube', loc: [1.2, 2, 0.75], scale: [1.1, 0.5, 0.04] },
    { name: 'the lamp shade', becomes: '', shape: 'cone', loc: [1.8, 2, 1.25], scale: [0.18, 0.18, 0.12] },
  ],
  figures: [{ x0: 0.8, y: 2.7, span: 0, face: [-0.3, -1] }],
};

describe('topDownOf', () => {
  it('makes a box from a cube, half-sizes doubled: the TV runs from x -2.1 to -0.7, the desk top from 0.1 to 2.3', () => {
    const t = topDownOf(scene8);
    const box = (label: string) => t.shapes.find((s) => s.kind === 'box' && s.label === label) as { points: [number, number][] };
    const xs = (label: string) => box(label).points.map((p) => p[0]);
    expect(Math.min(...xs('the TV'))).toBeCloseTo(-2.1);
    expect(Math.max(...xs('the TV'))).toBeCloseTo(-0.7);
    expect(Math.min(...xs('the desk top'))).toBeCloseTo(0.1);
    expect(Math.max(...xs('the desk top'))).toBeCloseTo(2.3);
  });
  it('draws a cone as an ellipse, a standing figure as a circle that faces, and keeps everything inside the bounds', () => {
    const t = topDownOf(scene8);
    expect(t.shapes.some((s) => s.kind === 'ellipse' && s.label === 'the lamp shade')).toBe(true);
    const fig = t.shapes.find((s) => s.kind === 'figure');
    expect(fig).toMatchObject({ cx: 0.8, cy: 2.7, face: [-0.3, -1] });
    expect(t.bounds.minY).toBeLessThanOrEqual(-3);
    expect(t.bounds.maxX).toBeGreaterThanOrEqual(2.3);
    expect(t.bounds.minX).toBeLessThanOrEqual(-2.1);
  });
  it('carries the camera and turns a rotated cube', () => {
    const t = topDownOf({ ...scene8, objects: [{ name: 'tilted', becomes: '', shape: 'cube', loc: [0, 0, 0], scale: [1, 0.1, 1], rot: [0, 0, 90] }] });
    expect(t.camera).toMatchObject({ end: [0.1, -1.7], lens: 35 });
    const box = t.shapes[0] as { points: [number, number][] };
    expect(Math.max(...box.points.map((p) => Math.abs(p[1])))).toBeCloseTo(1);
  });
  it('still gives a drawing area for an empty set', () => {
    const t = topDownOf({ objects: [], figures: [] });
    expect(t.bounds.maxX).toBeGreaterThan(t.bounds.minX);
  });
});

describe('halfFov', () => {
  it('is about 27 degrees for a 35 mm lens', () => {
    expect((halfFov(35) * 180) / Math.PI).toBeCloseTo(27.2, 0);
  });
});
