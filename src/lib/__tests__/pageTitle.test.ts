import { describe, expect, it } from 'vitest';
import { pageTitle } from '../pageTitle';

describe('pageTitle', () => {
  it('names the page, the project and the app', () => {
    expect(pageTitle('/p/abc/blueprint', 'Trailer Song')).toBe('Blueprint · Trailer Song · GP Producer');
    expect(pageTitle('/p/abc/production/3', 'Trailer Song')).toBe('Production · Trailer Song · GP Producer');
    expect(pageTitle('/p/abc', 'X')).toBe('Setup · X · GP Producer');
  });
  it('copes with a project whose name is not loaded or is blank', () => {
    expect(pageTitle('/p/abc/post')).toBe('Post · GP Producer');
    expect(pageTitle('/p/abc/post', '   ')).toBe('Post · GP Producer');
  });
  it('titles the project list and Help', () => {
    expect(pageTitle('/')).toBe('Projects · GP Producer');
    expect(pageTitle('/help/quick-start')).toBe('Help · GP Producer');
    expect(pageTitle('/anything-else')).toBe('Projects · GP Producer');
  });
});
