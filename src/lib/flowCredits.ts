/**
 * Estimated Google Flow credits for a clip. The prices come from the user's own Flow account (Omni 1.2 Flash, 720p):
 * 4 s = 12, 10 s = 30, 12 s = 42, 15 s = 60. They fit 3 credits per second up to 10 s and 6 per second after that.
 * Other lengths are worked out from that rule, so treat them as estimates. Flow reprices; change the numbers here.
 * Extensions are not priced: Flow's price for one hasn't been given.
 */
export const FLOW_PRICING = {
  label: 'Omni 1.2 Flash, 720p',
  /** Credits per second up to `tierSec`. */
  perSecBase: 3,
  tierSec: 10,
  /** Credits per second beyond `tierSec`. */
  perSecOver: 6,
} as const;

export function creditsFor(seconds: number): number {
  const { perSecBase, tierSec, perSecOver } = FLOW_PRICING;
  return perSecBase * Math.min(seconds, tierSec) + perSecOver * Math.max(0, seconds - tierSec);
}

/** Credits for the base clips of these scenes (extensions are left out). */
export function creditsForScenes(scenes: { base_sec: number }[]): number {
  return scenes.reduce((sum, s) => sum + creditsFor(s.base_sec), 0);
}
