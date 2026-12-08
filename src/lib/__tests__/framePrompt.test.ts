import { describe, expect, it } from 'vitest';
import { framePrompt } from '../framePrompt';

describe('framePrompt', () => {
  it('says which image is the first frame and which is each character, then the scene prompt', () => {
    const p = framePrompt('A 7-second shot. Dev sneers.', ['Dev']);
    expect(p).toMatch(/^The first attached image is the first frame/);
    expect(p).toContain("Attached image 2 is only a reference for Dev's face");
    expect(p).toContain('ignore its background');
    expect(p).toContain('come only from the first image');
    expect(p.endsWith('A 7-second shot. Dev sneers.')).toBe(true);
  });
  it('adds a silent line when lip syncing is off and the prompt has none', () => {
    expect(framePrompt('Dev sneers.', [], false)).toContain('No one speaks or sings');
    expect(framePrompt('Dev sneers. No one speaks or sings.', [], false).match(/No one speaks/g)).toHaveLength(1);
    expect(framePrompt('Dev sneers.', [])).not.toContain('No one speaks');
  });
});
