import { describe, expect, it } from 'vitest';
import { flowPromptFor, statesLength } from '../flowPrompt';

const scene = { scene: 2, section: 'Verse 1', base_sec: 12, start_sec: 20, end_sec: 32, base_prompt: 'Slow push-in on the keeper.', lip_sync: null };

describe('statesLength', () => {
  it('finds the length in common spellings only for the right number', () => {
    for (const t of ['A 12-second shot.', 'a 12 seconds clip', 'runs 12s total', 'exactly 12 sec']) expect(statesLength(t, 12)).toBe(true);
    for (const t of ['A 112-second shot', 'at 3.12s', '2 seconds in', 'no length here']) expect(statesLength(t, 12)).toBe(false);
  });
});

describe('flowPromptFor', () => {
  it('adds the exact length when the prompt lacks it', () => {
    const out = flowPromptFor(scene);
    expect(out).toContain('Clip length: exactly 12 seconds.');
    expect(out.endsWith('Slow push-in on the keeper.')).toBe(true);
  });
  it('asks Flow to name the video with the scene file tag', () => {
    expect(flowPromptFor(scene)).toContain('Name the video: 02_Verse1_20-32\n');
  });
  it('sends a prompt that already states its length and name unchanged', () => {
    const p = 'A 12-second shot called 02_Verse1_20-32. 0-6s: push in; 6-12s: pull out.';
    expect(flowPromptFor({ ...scene, base_prompt: p })).toBe(p);
  });
  it('places the sung line within the clip, not within the song', () => {
    const out = flowPromptFor({ ...scene, lip_sync: { vocal_start_sec: 23.5, vocal_end_sec: 29 } });
    expect(out).toContain('from 3.5s to 9s of the clip');
  });
  it('clips a sung line that runs past the clip and ignores one outside it', () => {
    expect(flowPromptFor({ ...scene, lip_sync: { vocal_start_sec: 30, vocal_end_sec: 40 } })).toContain('from 10s to 12s');
    expect(flowPromptFor({ ...scene, lip_sync: { vocal_start_sec: 40, vocal_end_sec: 50 } })).not.toContain('sung line');
  });
});
