import { describe, expect, it } from 'vitest';
import { balanceCheck, creditsFor, creditsForScenes } from '../flowCredits';

describe('creditsFor', () => {
  it('matches every price given for the 720p model', () => {
    expect([4, 10, 12, 15].map(creditsFor)).toEqual([12, 30, 42, 60]);
  });
  it('estimates the lengths in between with the same rule', () => {
    expect([11, 13, 14].map(creditsFor)).toEqual([36, 48, 54]);
  });
  it('adds up scenes', () => expect(creditsForScenes([{ base_sec: 10 }, { base_sec: 15 }])).toBe(90));
});

describe('balanceCheck', () => {
  it('says nothing without a usable balance', () => {
    for (const b of ['', '  ', 'abc', '-5']) expect(balanceCheck(540, b)).toEqual({ state: 'none', text: '' });
  });
  it('says what is left when the estimate fits', () => {
    const r = balanceCheck(540, '1000');
    expect(r.state).toBe('ok');
    expect(r.text).toContain('leaves about 460');
  });
  it('says how far short it is when it does not', () => {
    const r = balanceCheck(540, '400');
    expect(r.state).toBe('short');
    expect(r.text).toContain('about 140 short');
  });
  it('treats an exact fit as fitting', () => expect(balanceCheck(540, '540').state).toBe('ok'));
});
