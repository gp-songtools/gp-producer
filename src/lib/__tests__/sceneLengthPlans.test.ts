import { describe, expect, it } from 'vitest';
import { SCENE_RULES } from '../ledger/rules';
import { DEFAULT_PLAN, estimatePlan, planById, SCENE_LENGTH_PLANS } from '../sceneLengthPlans';

const plan = (id: string) => planById(id as never);

describe('plans', () => {
  it('stay inside what Flow allows and fall back to the default', () => {
    for (const p of SCENE_LENGTH_PLANS) {
      expect(p.range[0]).toBeGreaterThanOrEqual(SCENE_RULES.baseMin);
      expect(p.range[1]).toBeLessThanOrEqual(SCENE_RULES.baseMax);
    }
    expect(planById(undefined).id).toBe(DEFAULT_PLAN);
  });
});

describe('estimatePlan for a 3-minute song', () => {
  it('costs the same per second at 10 s or less', () => {
    for (const id of ['quick', 'balanced']) {
      const e = estimatePlan(plan(id), 180);
      expect([e.creditsLow, e.creditsHigh]).toEqual([540, 540]);
    }
  });
  it('costs more for long takes', () => {
    const e = estimatePlan(plan('long'), 180);
    expect(e).toMatchObject({ clipsLow: 12, clipsHigh: 15, creditsLow: 630, creditsHigh: 720, retryCredits: 60 });
  });
  it('spans the whole range when Claude chooses', () => {
    const e = estimatePlan(plan('auto'), 180);
    expect([e.clipsLow, e.clipsHigh, e.creditsLow, e.creditsHigh]).toEqual([12, 45, 540, 720]);
  });
  it('counts the 10 s and 15 s plans from the earlier comparison', () => {
    expect(estimatePlan({ ...plan('balanced'), range: [10, 10] }, 180).creditsLow).toBe(540);
    expect(estimatePlan({ ...plan('long'), range: [15, 15] }, 180).creditsLow).toBe(720);
  });
});
