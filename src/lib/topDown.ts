import type { StagingLayout, Vec3 } from '../types/blueprint';
import { cameraPathPoints } from './cameraPath';

/** One thing to draw on the top-down map, in metres (x to the right, y away from the camera). */
export type MapShape =
  | { kind: 'box'; label: string; points: [number, number][] }
  | { kind: 'ellipse'; label: string; cx: number; cy: number; rx: number; ry: number }
  | { kind: 'figure'; label: string; cx: number; cy: number; r: number; face?: [number, number] }
  | { kind: 'path'; label: string; points: [number, number][] };

export interface TopDown {
  shapes: MapShape[];
  /** path: the way the camera travels (two points for a straight move, a curve for an arc). targetEnd: what it looks at at the end. */
  camera?: { start: [number, number]; end: [number, number]; target: [number, number]; targetEnd: [number, number]; path: [number, number][]; arc?: number; halfFov: number; lens: number };
  /** The drawing area, metres, with a margin. */
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

const FIGURE_R = 0.3;
const SENSOR_MM = 36;

/** The horizontal half-angle of view, radians, for a lens length in millimetres (a 36 mm wide sensor). */
export const halfFov = (lens: number) => Math.atan(SENSOR_MM / 2 / Math.max(lens, 1));

const rotate = ([x, y]: [number, number], deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};

/** Everything in a scene's layout that has a place on the floor, as shapes in metres, plus the camera and a box that holds it all. */
export function topDownOf(lay: StagingLayout): TopDown {
  const shapes: MapShape[] = [];
  for (const o of lay.objects) {
    const [x, y] = o.loc;
    const [sx, sy] = o.scale;
    if (o.shape === 'cube') {
      const corners: [number, number][] = [[-sx, -sy], [sx, -sy], [sx, sy], [-sx, sy]];
      shapes.push({ kind: 'box', label: o.name, points: corners.map((c) => { const r = rotate(c, o.rot?.[2] ?? 0); return [x + r[0], y + r[1]] as [number, number]; }) });
    } else shapes.push({ kind: 'ellipse', label: o.name, cx: x, cy: y, rx: sx, ry: sy });
  }
  lay.figures.forEach((f, i) => {
    const label = `Figure ${i + 1}`;
    if (f.path && f.path.length) {
      shapes.push({ kind: 'path', label, points: f.path });
      const last = f.path[f.path.length - 1];
      shapes.push({ kind: 'figure', label, cx: last[0], cy: last[1], r: FIGURE_R, face: f.faceEnd ?? f.face });
    } else if (f.span > 0) {
      const x0 = f.x0 ?? 0;
      const a = x0 - (f.span / 2) * (f.direction ?? 1);
      const b = x0 + (f.span / 2) * (f.direction ?? 1);
      shapes.push({ kind: 'path', label, points: [[a, f.y], [b, f.y]] });
      shapes.push({ kind: 'figure', label, cx: b, cy: f.y, r: FIGURE_R });
    } else shapes.push({ kind: 'figure', label, cx: f.x0 ?? 0, cy: f.y, r: FIGURE_R, face: f.face });
  });

  const xy = (v: Vec3): [number, number] => [v[0], v[1]];
  const c = lay.camera;
  const path = c ? (c.arc ? cameraPathPoints(c, 48) : [c.start, c.end]).map(xy) : [];
  const camera = c
    ? { start: path[0], end: path[path.length - 1], target: xy(c.target), targetEnd: xy(c.target_end ?? c.target), path, ...(c.arc ? { arc: c.arc } : {}), halfFov: halfFov(lay.lens ?? 35), lens: lay.lens ?? 35 }
    : undefined;

  const xs: number[] = [];
  const ys: number[] = [];
  const add = (x: number, y: number, r = 0) => { xs.push(x - r, x + r); ys.push(y - r, y + r); };
  for (const s of shapes) {
    if (s.kind === 'box' || s.kind === 'path') s.points.forEach(([x, y]) => add(x, y));
    else if (s.kind === 'ellipse') { add(s.cx, s.cy, 0); xs.push(s.cx - s.rx, s.cx + s.rx); ys.push(s.cy - s.ry, s.cy + s.ry); }
    else add(s.cx, s.cy, s.r);
  }
  if (camera) { camera.path.forEach(([x, y]) => add(x, y)); add(...camera.target); add(...camera.targetEnd); }
  if (!xs.length) { xs.push(-3, 3); ys.push(-3, 3); }
  const pad = 1;
  return { shapes, camera, bounds: { minX: Math.floor(Math.min(...xs) - pad), maxX: Math.ceil(Math.max(...xs) + pad), minY: Math.floor(Math.min(...ys) - pad), maxY: Math.ceil(Math.max(...ys) + pad) } };
}
