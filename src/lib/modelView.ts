import type { Vec3 } from '../types/blueprint';
import type { Place } from '../types/project';

/**
 * Moving around a clay model by hand. Two ways: circling it from outside (`orbit`: drag turns around the middle, scroll comes closer) and
 * walking inside it at eye height (`walk`: drag looks around, keys walk). Angles are radians; yaw 0 looks along +x, pi/2 along +y (into
 * the set, the way the main view looks).
 */
export interface ModelView {
  mode: 'orbit' | 'walk';
  /** Orbit: the point circled. */
  centre: Vec3;
  /** Orbit: the direction from the centre to the eye. Walk: the direction the eye looks. */
  yaw: number;
  pitch: number;
  /** Orbit: metres from the centre. */
  dist: number;
  /** Walk: where the eye is. */
  pos: Vec3;
}

export const EYE = 1.6;
const DEG = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;

/** The middle of a model's footprint and its size across. */
export function modelBounds(place: Pick<Place, 'objects'>): { cx: number; cy: number; span: number } {
  if (!place.objects.length) return { cx: 0, cy: 0, span: 4 };
  const xs = place.objects.flatMap((o) => [o.loc[0] - o.scale[0], o.loc[0] + o.scale[0]]);
  const ys = place.objects.flatMap((o) => [o.loc[1] - o.scale[1], o.loc[1] + o.scale[1]]);
  return { cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2, span: Math.max(2, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) };
}

/** The first view: from the front left, above, the whole model in sight. */
export function startView(place: Pick<Place, 'objects'>): ModelView {
  const { cx, cy, span } = modelBounds(place);
  return { mode: 'orbit', centre: [cx, cy, 0.8], yaw: -115 * DEG, pitch: 40 * DEG, dist: span * 1.25 + 1.5, pos: [cx, cy, EYE] };
}

/** Where the eye is and the point it looks at. */
export function eyeOf(v: ModelView): { pos: Vec3; target: Vec3 } {
  const dir: Vec3 = [Math.cos(v.pitch) * Math.cos(v.yaw), Math.cos(v.pitch) * Math.sin(v.yaw), Math.sin(v.pitch)];
  if (v.mode === 'orbit') return { pos: [v.centre[0] + v.dist * dir[0], v.centre[1] + v.dist * dir[1], v.centre[2] + v.dist * dir[2]], target: v.centre };
  return { pos: v.pos, target: [v.pos[0] + dir[0], v.pos[1] + dir[1], v.pos[2] + dir[2]] };
}

/** A drag of dx, dy pixels: circles the model, or turns the head. Dragging right turns the view right in both. */
export function drag(v: ModelView, dx: number, dy: number): ModelView {
  if (v.mode === 'orbit') return { ...v, yaw: v.yaw - dx * 0.01, pitch: clamp(v.pitch + dy * 0.01, 3 * DEG, 89 * DEG) };
  return { ...v, yaw: v.yaw - dx * 0.005, pitch: clamp(v.pitch - dy * 0.005, -80 * DEG, 80 * DEG) };
}

/** Scroll or pinch: closer (factor below 1) or further. Walking, it steps forward or back instead. */
export function zoom(v: ModelView, factor: number): ModelView {
  if (v.mode === 'orbit') return { ...v, dist: clamp(v.dist * factor, 0.8, 60) };
  return walk(v, (1 - factor) * 4, 0);
}

/** Walks `forward` and `right` metres on the floor, the way the eye looks. */
export function walk(v: ModelView, forward: number, right: number): ModelView {
  const [c, s] = [Math.cos(v.yaw), Math.sin(v.yaw)];
  return { ...v, pos: [v.pos[0] + forward * c + right * s, v.pos[1] + forward * s - right * c, v.pos[2]] };
}

/** Turns on the spot (positive: to the left). */
export const turn = (v: ModelView, radians: number): ModelView => ({ ...v, yaw: v.yaw + radians });

/** From circling to walking: stand in the middle at eye height, looking the way the orbit looked. From walking back to circling: as it was. */
export function switchMode(v: ModelView, mode: ModelView['mode']): ModelView {
  if (mode === v.mode) return v;
  if (mode === 'walk') return { ...v, mode, pos: [v.centre[0], v.centre[1], EYE], yaw: v.yaw + Math.PI, pitch: -5 * DEG };
  return { ...v, mode, yaw: v.yaw - Math.PI, pitch: 40 * DEG };
}

/** The eye and its look point to the centimetre, as camera numbers for a scene (start and target). */
export function cameraNumbers(v: ModelView): { pos: Vec3; target: Vec3 } {
  const { pos, target } = eyeOf(v);
  // A look point a few metres out reads better in a scene's camera than one 1 m ahead.
  const far: Vec3 = v.mode === 'walk' ? [pos[0] + (target[0] - pos[0]) * 3, pos[1] + (target[1] - pos[1]) * 3, pos[2] + (target[2] - pos[2]) * 3] : target;
  return { pos: pos.map(r2) as Vec3, target: far.map(r2) as Vec3 };
}
