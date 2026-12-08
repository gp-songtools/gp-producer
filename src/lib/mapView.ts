/**
 * Zoom and scroll for the map from above: which part of the whole map shows. `z` is the zoom (1 shows it all), x and y the top left of
 * the part shown, in the map's own units. W and H are the whole map's size.
 */
export interface MapView {
  z: number;
  x: number;
  y: number;
}

export const MAX_ZOOM = 12;
export const fullMap: MapView = { z: 1, x: 0, y: 0 };

/** Keeps the shown part over the map: it may scroll past an edge by half its own size, no further. */
function keep(v: MapView, W: number, H: number): MapView {
  const w = W / v.z;
  const h = H / v.z;
  const c = (p: number, size: number, total: number) => Math.min(total - size / 2, Math.max(-size / 2, p));
  return { z: v.z, x: c(v.x, w, W), y: c(v.y, h, H) };
}

/** Zooms by `factor`, keeping the point under the pointer (fx, fy: 0 to 1 across the shown part) where it is. */
export function zoomAt(v: MapView, factor: number, fx: number, fy: number, W: number, H: number): MapView {
  const z = Math.min(MAX_ZOOM, Math.max(1, v.z * factor));
  if (z === 1) return fullMap;
  const px = v.x + (fx * W) / v.z;
  const py = v.y + (fy * H) / v.z;
  return keep({ z, x: px - (fx * W) / z, y: py - (fy * H) / z }, W, H);
}

/** Scrolls by a share of the shown part (0.5 is half of it), in any direction. Positive dx moves the view right, dy down. */
export function scrollBy(v: MapView, dx: number, dy: number, W: number, H: number): MapView {
  return keep({ ...v, x: v.x + (dx * W) / v.z, y: v.y + (dy * H) / v.z }, W, H);
}
