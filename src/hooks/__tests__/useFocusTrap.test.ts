import { describe, expect, it } from 'vitest';
import { nextFocusIndex } from '../useFocusTrap';

describe('nextFocusIndex (Tab inside a dialog)', () => {
  it('lets the browser move focus in the middle of the dialog', () => {
    expect(nextFocusIndex(1, 4, false)).toBeNull();
    expect(nextFocusIndex(2, 4, true)).toBeNull();
  });
  it('wraps from the last item to the first, and from the first back to the last', () => {
    expect(nextFocusIndex(3, 4, false)).toBe(0);
    expect(nextFocusIndex(0, 4, true)).toBe(3);
  });
  it('pulls focus back in when it has escaped the dialog', () => {
    expect(nextFocusIndex(-1, 4, false)).toBe(0);
    expect(nextFocusIndex(-1, 4, true)).toBe(3);
  });
  it('keeps focus on the dialog when it has nothing focusable', () => {
    expect(nextFocusIndex(-1, 0, false)).toBe(-1);
    expect(nextFocusIndex(0, 0, true)).toBe(-1);
  });
  it('handles a dialog with a single control', () => {
    expect(nextFocusIndex(0, 1, false)).toBe(0);
    expect(nextFocusIndex(0, 1, true)).toBe(0);
  });
});
