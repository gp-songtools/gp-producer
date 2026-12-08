import { describe, expect, it } from 'vitest';
import { cameraAt, figureMotion, frameAt, shotAt, smooth } from '../pose';
import type { RenderFigure, RenderShot } from '../../export/shotsBlock';

const fig = (o: Partial<RenderFigure> = {}): RenderFigure => ({ y: -3, body_r: 0.3, body_h: 1.4, head_r: 0.2, direction: 1, span: 6, ...o });

describe('clay pose', () => {
  it('walks the lane from one end to the other over the clip', () => {
    const m = figureMotion(fig(), 4);
    expect(m(0).x).toBeCloseTo(-3);
    expect(m(2).x).toBeCloseTo(0);
    expect(m(4).x).toBeCloseTo(3);
    expect(m(2).yaw).toBeCloseTo(0);
  });
  it('stands still facing a direction when there is no span', () => {
    const p = figureMotion(fig({ span: 0, x0: 1, face: [0, -1] }), 4)(1);
    expect([p.x, p.y]).toEqual([1, -3]);
    expect(p.yaw).toBeCloseTo(-Math.PI / 2);
  });
  it('turns the head during a look and holds it', () => {
    const m = figureMotion(fig({ span: 0, face: [1, 0], acts: [['look', 1, 2, [0, 1]]] }), 4);
    expect(m(0.5).neckYaw).toBe(0);
    expect(m(1.5).neckYaw).toBeCloseTo(Math.PI / 4);
    expect(m(3).neckYaw).toBeCloseTo(Math.PI / 2);
  });
  it('rises out of the ground', () => {
    const m = figureMotion(fig({ rise: [0, 2] }), 4);
    expect(m(0).z).toBeLessThan(-1);
    expect(m(2).z).toBeCloseTo(0);
  });
  it('moves the camera along its path with easing', () => {
    const shot = { n: 1, seconds: 4, orbit_deg: 0, radius: 16, height: 8, lens: 35, figures: [], camera: { start: [0, -3, 1], end: [0, -1, 1], target: [0, 1, 1], ease: true } } as RenderShot;
    expect(cameraAt(shot, 5, 1).pos).toEqual([0, -3, 1]);
    expect(cameraAt(shot, 5, 3).pos[1]).toBeCloseTo(-2);
    expect(cameraAt(shot, 5, 2).pos[1]).toBeCloseTo(-3 + 2 * smooth(0.25));
  });
  it('orbits when there is no camera path', () => {
    const shot = { n: 1, seconds: 4, orbit_deg: 90, radius: 10, height: 5, lens: 35, figures: [] } as RenderShot;
    const a = cameraAt(shot, 3, 1);
    expect(a.pos[0]).toBeCloseTo(10 * Math.cos(-Math.PI / 4));
    expect(a.target).toEqual([0, 0, 1]);
  });
});

describe('the shot at a given second', () => {
  const shot = { n: 1, seconds: 8, orbit_deg: 0, radius: 16, height: 8, lens: 35, figures: [], camera: { start: [0, -3, 1], end: [0, 1, 1], target: [0, 3, 1] } } as unknown as RenderShot;

  it('picks the frame of that second, never past the ends', () => {
    expect(frameAt(shot, 0)).toBe(1);
    expect(frameAt(shot, 1)).toBe(25);
    expect(frameAt(shot, 8)).toBe(192);
    expect(frameAt(shot, 99)).toBe(192);
  });

  it('puts the camera where that frame of the render has it', () => {
    expect(shotAt(shot, 0).pos).toEqual([0, -3, 1]);
    expect(shotAt(shot, 8).pos).toEqual([0, 1, 1]);
    expect(shotAt(shot, 4)).toEqual({ ...cameraAt(shot, 192, frameAt(shot, 4)), figures: [] });
  });
});
