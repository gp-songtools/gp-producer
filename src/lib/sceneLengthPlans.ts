import { creditsFor } from './flowCredits';
import { SCENE_RULES } from './ledger/rules';

export type SceneLengthPlanId = 'quick' | 'balanced' | 'long' | 'auto';

export interface SceneLengthPlan {
  id: SceneLengthPlanId;
  title: string;
  /** Preferred base clip length range, whole seconds. */
  range: [number, number];
  summary: string;
  pros: string[];
  cons: string[];
}

export const DEFAULT_PLAN: SceneLengthPlanId = 'balanced';

export const SCENE_LENGTH_PLANS: SceneLengthPlan[] = [
  {
    id: 'quick',
    title: 'Fast cuts',
    range: [SCENE_RULES.baseMin, 6],
    summary: 'Lots of short clips, a quick-cut music-video feel.',
    pros: ['Same price per second as 10 s clips', 'A bad clip is cheap to redo', 'Easy to land cuts on the beat'],
    cons: ['The most clips to generate, name and assemble', 'More seams, so more chances for a character or setting to drift', 'Too short to hold most sung lines, so lip-sync scenes will run longer'],
  },
  {
    id: 'balanced',
    title: 'Balanced',
    range: [7, 10],
    summary: 'Medium clips at the cheapest rate Flow charges.',
    pros: ['Cheapest price per second', 'Room for one camera move or one beat of action', 'A redo costs at most 30 credits', 'Holds most sung lines'],
    cons: ['Fewer long, flowing takes', 'Still a lot of clips for a long song'],
  },
  {
    id: 'long',
    title: 'Long takes',
    range: [12, 15],
    summary: 'Few, longer clips with a slower, cinematic pace.',
    pros: ['The fewest clips and cuts', 'Fewer seams, so better continuity', 'Holds a whole verse line or a complex move'],
    cons: ['Costs more per second: 12 s is 3.5 credits a second and 15 s is 4', 'A bad clip is expensive to redo (up to 60 credits)', 'More time on screen for anything that goes wrong in a clip'],
  },
  {
    id: 'auto',
    title: 'Let Claude choose',
    range: [SCENE_RULES.baseMin, SCENE_RULES.baseMax],
    summary: 'Claude picks each scene\'s length from the song, anywhere from 4 to 15 s.',
    pros: ['Cuts follow the lyrics and sections', 'Short for fast passages, long for sustained ones'],
    cons: ['The cost is the hardest to predict: anywhere between the other plans', 'Pacing is whatever Claude decides'],
  },
];

export const planById = (id: SceneLengthPlanId | undefined): SceneLengthPlan => SCENE_LENGTH_PLANS.find((p) => p.id === id) ?? SCENE_LENGTH_PLANS.find((p) => p.id === DEFAULT_PLAN)!;

export interface PlanEstimate {
  clipsLow: number;
  clipsHigh: number;
  creditsLow: number;
  creditsHigh: number;
  /** Redoing the longest clip in the plan. */
  retryCredits: number;
}

/** Credits per second of finished video never fall as clips get longer, so the ends of the range bound the cost. */
export function estimatePlan(plan: SceneLengthPlan, runtimeSec: number): PlanEstimate {
  const [lo, hi] = plan.range;
  return {
    clipsLow: Math.max(1, Math.ceil(runtimeSec / hi)),
    clipsHigh: Math.max(1, Math.floor(runtimeSec / lo)),
    creditsLow: Math.round((runtimeSec * creditsFor(lo)) / lo),
    creditsHigh: Math.round((runtimeSec * creditsFor(hi)) / hi),
    retryCredits: creditsFor(hi),
  };
}

export const rangeText = (a: number, b: number) => (a === b ? String(a) : `${a}–${b}`);
