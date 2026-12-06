import type { LayoutFigure } from '../types/blueprint';

type Point = readonly [number, number];

/** Metres along a list of (x, y) points. */
export const pathLength = (pts: readonly Point[]): number => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

/** Metres a figure walks: along its path when it has one, otherwise the lane distance. */
export const walkLength = (f: Pick<LayoutFigure, 'span' | 'path'>): number => (f.path ? pathLength(f.path) : f.span);

/** Seconds a path walk takes, or null when the figure has no timed path. */
export const walkSeconds = (f: Pick<LayoutFigure, 't' | 'path'>): number | null => (f.path && f.t ? f.t[1] - f.t[0] : null);

/** Where the figure ends up: the last point of its path, or its place in the lane. Null for a lane walker (it keeps moving). */
export const restingPlace = (f: LayoutFigure): [number, number] | null => (f.path ? [f.path[f.path.length - 1][0], f.path[f.path.length - 1][1]] : f.span === 0 ? [f.x0 ?? 0, f.y] : null);

/** The ground a figure sweeps over the clip: its whole walk. */
export function walkBounds(f: LayoutFigure): { x0: number; x1: number; y0: number; y1: number } {
  if (f.path) {
    const xs = f.path.map((p) => p[0]);
    const ys = f.path.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }
  const x0 = f.x0 ?? 0;
  return { x0: x0 - f.span / 2, x1: x0 + f.span / 2, y0: f.y, y1: f.y };
}

/** Distance from a point to the nearest part of a polyline. */
export function distToPath(px: number, py: number, pts: readonly Point[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const len2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const u = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / len2));
    best = Math.min(best, Math.hypot(px - (ax + (bx - ax) * u), py - (ay + (by - ay) * u)));
  }
  return pts.length === 1 ? Math.hypot(px - pts[0][0], py - pts[0][1]) : best;
}
