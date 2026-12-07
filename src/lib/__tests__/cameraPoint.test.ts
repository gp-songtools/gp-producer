import { describe, expect, it } from 'vitest';
import { parsePoint } from '../cameraPoint';
import { cameraEnd } from '../referencePrompt';

describe('parsePoint', () => {
  it('reads three numbers, with a comma as the decimal mark and spaces around', () => {
    expect(parsePoint(['0.1', ' -1,7 ', '1'])).toEqual([0.1, -1.7, 1]);
  });
  it('refuses a blank, a word or a number outside the set', () => {
    expect(parsePoint(['0', '', '1'])).toBeNull();
    expect(parsePoint(['0', 'far', '1'])).toBeNull();
    expect(parsePoint(['0', '99', '1'])).toBeNull();
    expect(parsePoint(['0', '1'])).toBeNull();
  });
});

describe('the camera numbers drive the prompt', () => {
  it('moving the end back shortens the move the prompt names', () => {
    const cam = { start: [0.2, -3, 1] as [number, number, number], end: [0.1, -1, 1] as [number, number, number], target: [-0.4, 1.5, 0.9] as [number, number, number], ease: true };
    expect(cameraEnd(cam)).toContain('about 2 metres');
    expect(cameraEnd({ ...cam, end: [0.1, -1.7, 1] })).toContain('about 1.5 metres');
  });
});
