import type { LayoutCamera, Vec3 } from '../types/blueprint';

/**
 * Where a set's camera is, and what it looks at, at a point of its move. One function for the browser renderer, the frame checks, the map
 * and the prompt; the Blender script in docs/templates/render-shots.ipynb (cam_at) does the same sums.
 *
 * Without `arc` the camera goes in a straight line from start to end (a push, a pull, a slide or a crane).
 * With `arc` (degrees) it travels around the point it looks at: it starts at `start` and turns that many degrees about the vertical through
 * the look point; positive turns anticlockwise seen from above, which moves the camera to its own right. Meanwhile its distance from the look
 * point (along the floor) and its height go from start's to end's, so an arc can also push in or rise. The look point can move too
 * (target to target_end). With an arc, end only gives the final distance and height; settleArc puts it where the camera really ends.
 */
export function cameraPose(c: LayoutCamera, e: number): { pos: Vec3; target: Vec3 } {
  const target = mix(c.target, c.target_end ?? c.target, e);
  if (!c.arc) return { pos: mix(c.start, c.end, e), target };
  const t0 = c.target;
  const t1 = c.target_end ?? c.target;
  const a0 = Math.atan2(c.start[1] - t0[1], c.start[0] - t0[0]);
  const d0 = Math.hypot(c.start[0] - t0[0], c.start[1] - t0[1]);
  const d1 = Math.hypot(c.end[0] - t1[0], c.end[1] - t1[1]);
  const a = a0 + ((c.arc * Math.PI) / 180) * e;
  const d = d0 + (d1 - d0) * e;
  return { pos: [target[0] + d * Math.cos(a), target[1] + d * Math.sin(a), c.start[2] + (c.end[2] - c.start[2]) * e], target };
}

/** The share of the move done at time u (0 to 1 of the clip), with the soft start and stop when the camera eases. */
export const easeOf = (c: Pick<LayoutCamera, 'ease'>, u: number): number => {
  const k = Math.min(1, Math.max(0, u));
  return c.ease ? k * k * (3 - 2 * k) : k;
};

/** The camera with its end point moved to where an arc really ends (to the centimetre). A straight move is returned as it is. */
export function settleArc(c: LayoutCamera): LayoutCamera {
  if (!c.arc) return c;
  const end = cameraPose(c, 1).pos.map((v) => Math.round(v * 100) / 100) as Vec3;
  return end.every((v, i) => v === c.end[i]) ? c : { ...c, end };
}

/** Points along the move, n + 1 of them from start to end (evenly in the move, not in time). */
export function cameraPathPoints(c: LayoutCamera, n = 24): Vec3[] {
  return Array.from({ length: n + 1 }, (_, i) => cameraPose(c, i / n).pos);
}

/** How far the camera travels, in metres. */
export function cameraTravel(c: LayoutCamera): number {
  const p = cameraPathPoints(c, c.arc ? 48 : 1);
  let m = 0;
  for (let i = 1; i < p.length; i++) m += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]);
  return m;
}

const mix = (a: Vec3, b: Vec3, e: number): Vec3 => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
