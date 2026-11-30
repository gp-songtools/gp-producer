import { describe, expect, it } from 'vitest';
import { pageTitle } from '../pageTitle';

describe('pageTitle', () => {
  it('names the page, the project and the app', () => {
    expect(pageTitle('/p/abc/blueprint', 'Trailer Song')).toBe('Blueprint · Trailer Song · Music Video Director');
    expect(pageTitle('/p/abc/production/3', 'Trailer Song')).toBe('Production · Trailer Song · Music Video Director');
    expect(pageTitle('/p/abc', 'X')).toBe('Setup · X · Music Video Director');
  });
  it('copes with a project whose name is not loaded or is blank', () => {
    expect(pageTitle('/p/abc/post')).toBe('Post · Music Video Director');
    expect(pageTitle('/p/abc/post', '   ')).toBe('Post · Music Video Director');
  });
  it('titles the project list and Help', () => {
    expect(pageTitle('/')).toBe('Projects · Music Video Director');
    expect(pageTitle('/help/quick-start')).toBe('Help · Music Video Director');
    expect(pageTitle('/anything-else')).toBe('Projects · Music Video Director');
  });
});
