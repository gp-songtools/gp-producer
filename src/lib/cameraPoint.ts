import { LAYOUT_LIMITS } from '../schemas/layout';
import type { Vec3 } from '../types/blueprint';

/** Three typed numbers in metres (a comma may be the decimal mark), or null if any is blank, not a number or outside the set's limits. */
export function parsePoint(parts: string[]): Vec3 | null {
  if (parts.length !== 3) return null;
  const out = parts.map((s) => (s.trim() === '' ? NaN : Number(s.trim().replace(',', '.'))));
  if (out.some((x) => !Number.isFinite(x) || Math.abs(x) > LAYOUT_LIMITS.coord)) return null;
  return out as Vec3;
}
