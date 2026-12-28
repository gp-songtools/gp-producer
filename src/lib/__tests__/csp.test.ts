import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FAL_QUEUE } from '../api/fal';

// The built app's Content Security Policy (vite.config.ts) blocks any host it does not list, and the tests never run under it,
// so a new service the app calls must be added there by hand. This checks the ones that were once forgotten.
const config = readFileSync(new URL('../../../vite.config.ts', import.meta.url), 'utf8');
const directive = (name: string) => config.match(new RegExp(`"${name} ([^"]*)"`))?.[1].split(' ') ?? [];

describe('Content Security Policy', () => {
  it('lets the app call fal and download its videos', () => {
    const connect = directive('connect-src');
    expect(connect).toContain(new URL(FAL_QUEUE).origin);
    expect(connect).toContain('https://*.fal.media');
    expect(directive('media-src')).toContain('https://*.fal.media');
  });
});
