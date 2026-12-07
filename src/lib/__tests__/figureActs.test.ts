import { describe, expect, it } from 'vitest';
import { newAct, parseAct, parseDirection } from '../figureActs';

describe('parseDirection', () => {
  it('reads x and y, comma decimals allowed', () => {
    expect(parseDirection('-1', '-0,8')).toEqual([-1, -0.8]);
  });
  it('refuses blanks, words, (0, 0) and huge numbers', () => {
    expect(parseDirection('', '1')).toBeNull();
    expect(parseDirection('a', '1')).toBeNull();
    expect(parseDirection('0', '0')).toBeNull();
    expect(parseDirection('50', '1')).toBeNull();
  });
});

describe('parseAct', () => {
  it('builds a head turn with its direction', () => {
    expect(parseAct('look', '3', '5', '-1', '-0.8', 9)).toEqual({ kind: 'look', start: 3, end: 5, toward: [-1, -0.8] });
  });
  it('builds a nod with degrees', () => {
    expect(parseAct('nod', '5', '5.8', '20', '', 9)).toEqual({ kind: 'nod', start: 5, end: 5.8, degrees: 20 });
  });
  it('refuses times outside the clip, too short, or not numbers', () => {
    expect(parseAct('look', '3', '10', '-1', '0', 9)).toMatch(/inside the clip/);
    expect(parseAct('look', '3', '3.5', '-1', '0', 9)).toMatch(/at least 0.8/);
    expect(parseAct('look', 'x', '5', '-1', '0', 9)).toMatch(/numbers/);
  });
  it('refuses degrees beyond 60 and a missing direction', () => {
    expect(parseAct('lean', '1', '3', '90', '', 9)).toMatch(/-60 and 60/);
    expect(parseAct('look', '1', '3', '', '', 9)).toMatch(/direction/);
  });
});

describe('newAct', () => {
  it('fits a short clip', () => {
    const a = newAct(4);
    expect(a.end).toBeLessThanOrEqual(4);
    expect(a.end - a.start).toBeGreaterThanOrEqual(0.8);
  });
});
