import { LAYOUT_LIMITS } from '../schemas/layout';
import type { StagingLayout, Vec3 } from '../types/blueprint';

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** What to move together: object and figure numbers (0-based) and whether the camera and its target go too. */
export interface Selection {
  objects: number[];
  figures: number[];
  camera: boolean;
}

/** Three typed numbers within [min, max] (a comma may be the decimal mark), or null. */
export function parseTriple(parts: string[], min: number, max: number): Vec3 | null {
  if (parts.length !== 3) return null;
  const out = parts.map((s) => (s.trim() === '' ? NaN : Number(s.trim().replace(',', '.'))));
  return out.every((x) => Number.isFinite(x) && x >= min && x <= max) ? (out as Vec3) : null;
}

/** One typed number within [min, max], or null. */
export function parseOne(s: string, min: number, max: number): number | null {
  const v = parseTriple([s, '0', '0'], min, max);
  return v ? v[0] : null;
}

const within = (v: number) => Math.abs(v) <= LAYOUT_LIMITS.coord;

/**
 * Shifts the chosen things by (dx, dy, dz) metres: objects by their middle, figures by where they stand (and every point of a path),
 * the camera by its start, end and both look-at points. Heights of figures do not change (they stand on the floor). Returns the new layout,
 * or a message if nothing is chosen or something would leave the set (60 m either way).
 */
export function moveGroup(lay: StagingLayout, sel: Selection, d: Vec3): StagingLayout | string {
  const [dx, dy, dz] = d;
  if (!sel.objects.length && !sel.figures.length && !sel.camera) return 'Tick at least one thing to move.';
  if (dx === 0 && dy === 0 && dz === 0) return 'Give a distance to move by (not all zero).';
  const mv = (v: Vec3): Vec3 => [r3(v[0] + dx), r3(v[1] + dy), r3(v[2] + dz)];
  const objects = lay.objects.map((o, i) => (sel.objects.includes(i) ? { ...o, loc: mv(o.loc) } : o));
  const figures = lay.figures.map((f, i) => {
    if (!sel.figures.includes(i)) return f;
    return {
      ...f,
      y: r3(f.y + dy),
      ...(f.path ? { path: f.path.map(([x, y]) => [r3(x + dx), r3(y + dy)] as [number, number]) } : { x0: r3((f.x0 ?? 0) + dx) }),
    };
  });
  const camera = lay.camera && sel.camera ? { ...lay.camera, start: mv(lay.camera.start), end: mv(lay.camera.end), target: mv(lay.camera.target), ...(lay.camera.target_end ? { target_end: mv(lay.camera.target_end) } : {}) } : lay.camera;
  const next = { ...lay, objects, figures, ...(camera ? { camera } : {}) };
  const all: number[] = [
    ...next.objects.flatMap((o) => o.loc),
    ...next.figures.flatMap((f) => [f.y, f.x0 ?? 0, ...(f.path ?? []).flat()]),
    ...(next.camera ? [...next.camera.start, ...next.camera.end, ...next.camera.target] : []),
  ];
  return all.every(within) ? next : `That would move something more than ${LAYOUT_LIMITS.coord} m from the middle of the set.`;
}
