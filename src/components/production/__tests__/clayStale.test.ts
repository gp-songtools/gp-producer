import { describe, expect, it } from 'vitest';
import { staleMessage } from '../ClayPanel';

describe('stale page message', () => {
  it('explains a missing chunk after an update', () => {
    expect(staleMessage(new TypeError('Failed to fetch dynamically imported module: https://x/assets/renderInBrowser-abc.js'))).toMatch(/Ctrl\+Shift\+R/);
    expect(staleMessage(new TypeError('error loading dynamically imported module'))).not.toBeNull();
  });
  it('leaves other errors alone', () => {
    expect(staleMessage(new Error('This browser has no 3D drawing (WebGL) available.'))).toBeNull();
  });
});
