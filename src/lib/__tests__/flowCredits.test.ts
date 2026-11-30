import { describe, expect, it } from 'vitest';
import { creditsFor, creditsForScenes } from '../flowCredits';

describe('creditsFor', () => {
  it('matches every price given for the 720p model', () => {
    expect([4, 10, 12, 15].map(creditsFor)).toEqual([12, 30, 42, 60]);
  });
  it('estimates the lengths in between with the same rule', () => {
    expect([11, 13, 14].map(creditsFor)).toEqual([36, 48, 54]);
  });
  it('adds up scenes', () => expect(creditsForScenes([{ base_sec: 10 }, { base_sec: 15 }])).toBe(90));
});
