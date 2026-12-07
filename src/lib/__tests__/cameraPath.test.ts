import { describe, expect, it } from 'vitest';
import { cameraPose, cameraTravel, settleArc } from '../cameraPath';
import type { LayoutCamera } from '../../types/blueprint';

const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 4));

describe('cameraPose', () => {
  it('goes in a straight line without an arc', () => {
    const c: LayoutCamera = { start: [0, -4, 1.6], end: [0, -2, 1.6], target: [0, 0, 1] };
    near(cameraPose(c, 0.5).pos, [0, -3, 1.6]);
    expect(cameraTravel(c)).toBeCloseTo(2, 6);
  });

  it('turns around the look point, to the right for a positive arc, and pushes in as it goes', () => {
    // The same numbers as the Blender script's cam_at gives (docs/templates/render-shots.ipynb).
    const c: LayoutCamera = { start: [0, -4, 1.6], end: [0, -3, 1.6], target: [0, 0, 1.1], arc: 90 };
    near(cameraPose(c, 0).pos, [0, -4, 1.6]);
    near(cameraPose(c, 0.5).pos, [2.4749, -2.4749, 1.6]);
    near(cameraPose(c, 1).pos, [3, 0, 1.6]);
    near(cameraPose(c, 1).target, [0, 0, 1.1]);
    // A quarter circle of the mean radius plus a little for the push-in.
    expect(cameraTravel(c)).toBeGreaterThan((Math.PI / 2) * 3.5);
    expect(cameraTravel(c)).toBeLessThan((Math.PI / 2) * 3.5 + 0.2);
  });

  it('turns to the left for a negative arc, and rises when end is higher', () => {
    const c: LayoutCamera = { start: [0, -4, 1], end: [0, -4, 2], target: [0, 0, 1], arc: -90 };
    near(cameraPose(c, 1).pos, [-4, 0, 2]);
  });

  it('turns around a moving look point', () => {
    // The end distance is measured from where the look point ends.
    const c: LayoutCamera = { start: [0, -2, 1], end: [1, -2, 1], target: [0, 0, 1], target_end: [1, 0, 1], arc: 180 };
    near(cameraPose(c, 1).pos, [1, 2, 1]);
  });
});

describe('settleArc', () => {
  it('moves the end onto the arc, and leaves a straight move alone', () => {
    const straight: LayoutCamera = { start: [0, -4, 1.6], end: [0, -2, 1.6], target: [0, 0, 1] };
    expect(settleArc(straight)).toBe(straight);
    const arc = settleArc({ start: [0, -4, 1.6], end: [0, -4, 1.6], target: [0, 0, 1], arc: 90 });
    expect(arc.end).toEqual([4, 0, 1.6]);
    expect(settleArc(arc)).toBe(arc);
  });
});
