import { describe, expect, it } from 'vitest';
import { fullMap, MAX_ZOOM, scrollBy, zoomAt } from '../mapView';

describe('map zoom and scroll', () => {
  it('zooms in keeping the point under the pointer still', () => {
    const v = zoomAt(fullMap, 2, 0.25, 0.75, 400, 200);
    expect(v).toEqual({ z: 2, x: 50, y: 75 });
    // The point under the pointer: 0.25 across a 200-wide view from 50 = 100, as before (0.25 of 400).
    expect(v.x + 0.25 * (400 / v.z)).toBe(100);
  });

  it('never zooms out past the whole map or in past the limit', () => {
    expect(zoomAt({ z: 2, x: 50, y: 50 }, 0.1, 0.5, 0.5, 400, 200)).toBe(fullMap);
    expect(zoomAt(fullMap, 1000, 0.5, 0.5, 400, 200).z).toBe(MAX_ZOOM);
  });

  it('scrolls in any direction, past an edge by at most half the view', () => {
    const v = { z: 2, x: 100, y: 50 };
    expect(scrollBy(v, 0.25, -0.25, 400, 200)).toEqual({ z: 2, x: 150, y: 25 });
    expect(scrollBy(v, -10, 0, 400, 200).x).toBe(-100);
    expect(scrollBy(v, 10, 10, 400, 200)).toEqual({ z: 2, x: 300, y: 150 });
  });
});
