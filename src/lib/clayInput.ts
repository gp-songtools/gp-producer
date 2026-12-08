import { LAYOUT_LIMITS } from '../schemas/layout';

/**
 * Tidies Claude's objects before they are checked. A floor or ground plane is the one thing Claude adds that the set already has (the
 * renderer draws a ground at z 0), and it tends to be huge: a flat slab at floor level wider than the size limit is dropped, and said.
 */
export function dropGroundSlabs(input: unknown): { input: unknown; dropped: string[] } {
  if (!input || typeof input !== 'object' || !Array.isArray((input as { objects?: unknown }).objects)) return { input, dropped: [] };
  const objects = (input as { objects: unknown[] }).objects;
  const dropped: string[] = [];
  const kept = objects.filter((o) => {
    const ob = o as { name?: unknown; loc?: unknown; scale?: unknown };
    if (!Array.isArray(ob.loc) || !Array.isArray(ob.scale) || ob.loc.length !== 3 || ob.scale.length !== 3) return true;
    const [, , z] = ob.loc as number[];
    const [sx, sy, sz] = ob.scale as number[];
    const flatOnFloor = typeof z === 'number' && typeof sz === 'number' && sz <= 0.15 && z - sz <= 0.05;
    const huge = Math.max(Number(sx), Number(sy)) > LAYOUT_LIMITS.size;
    if (flatOnFloor && huge) {
      dropped.push(typeof ob.name === 'string' ? ob.name : 'a floor slab');
      return false;
    }
    return true;
  });
  return { input: { ...(input as object), objects: kept }, dropped };
}

/** A check failure in words Claude can act on: which object (by its name), and what the limit means. */
export function plainProblem(input: unknown, path: (string | number)[], message: string): string {
  const objects = (input as { objects?: { name?: string }[] } | null)?.objects;
  if (path[0] === 'objects' && typeof path[1] === 'number' && objects?.[path[1]]) {
    const name = objects[path[1]].name ?? `object ${path[1] + 1}`;
    if (path[2] === 'scale') return `"${name}": a half-size (scale) is out of range (${message}). Scale is HALF the size in metres; every value must be between 0.02 and ${LAYOUT_LIMITS.size}. Do not include a floor, ground or sky plane: the ground already exists.`;
    if (path[2] === 'loc') return `"${name}": its position is out of range (${message}). Keep every coordinate within ${LAYOUT_LIMITS.coord} m of the middle.`;
    return `"${name}", ${path.slice(2).join('.')}: ${message}`;
  }
  return `${path.join('.') || 'input'}: ${message}`;
}
