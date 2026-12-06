import type { Vec3 } from '../types/blueprint';

/** A box given by its low and high corners, turned about x, y, z (degrees, Blender's XYZ order). */
export type Box = { lo: Vec3; hi: Vec3; rot?: Vec3 };

export function corners({ lo, hi, rot }: Box): Vec3[] {
  const c: Vec3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const h: Vec3 = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2];
  const [rx, ry, rz] = (rot ?? [0, 0, 0]).map((d) => (d * Math.PI) / 180);
  const out: Vec3[] = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    let [x, y, z] = [sx * h[0], sy * h[1], sz * h[2]];
    // Blender's XYZ euler: x first, then y, then z
    [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
    [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
    [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
    out.push([c[0] + x, c[1] + y, c[2] + z]);
  }
  return out;
}
