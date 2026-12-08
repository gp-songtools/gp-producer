import type { Scene } from '../types/blueprint';
import { buildFileTag } from './ledger/fileTag';

type Sendable = Pick<Scene, 'base_sec' | 'base_prompt' | 'start_sec' | 'end_sec' | 'section' | 'scene' | 'lip_sync'>;

const n1 = (x: number) => String(Math.round(x * 10) / 10);

/** True when the prompt already states this many seconds ("12-second", "12 seconds", "12s"). */
export function statesLength(prompt: string, seconds: number): boolean {
  return new RegExp(`(^|[^\\d.])${seconds}\\s*-?\\s*(s|sec|secs|second|seconds)\\b`, 'i').test(prompt);
}

/**
 * The text actually sent to Google Flow. Flow doesn't work out a clip's length from the scene (left alone it makes the
 * shortest clip it can), so the prompt must say how long the clip is and when things happen. New blueprints already
 * ask Claude to write that; this adds the length (and the sung line's place in the clip) when the prompt lacks it, so
 * older blueprints and hand-edited prompts are covered too. A prompt that already states its length is sent unchanged.
 *
 * It also asks Flow to name the video with the scene's file tag, so the downloaded clip is already named right.
 */
export function flowPromptFor(s: Sendable, lipSync = true): string {
  const lines: string[] = [];
  const name = buildFileTag(s).replace(/\.mp4$/, '');
  if (!s.base_prompt.includes(name)) lines.push(`Name the video: ${name}`);
  if (!statesLength(s.base_prompt, s.base_sec)) {
    lines.push(`Clip length: exactly ${s.base_sec} seconds. Pace the action across the full ${s.base_sec} seconds and do not end early.`);
  }
  if (lipSync && s.lip_sync) {
    const from = Math.max(0, s.lip_sync.vocal_start_sec - s.start_sec);
    const to = Math.min(s.base_sec, s.lip_sync.vocal_end_sec - s.start_sec);
    if (to > from && !/\bsung line\b|\bsings?\b.*\d\s*s\b/i.test(s.base_prompt)) lines.push(`Timing: the sung line runs from ${n1(from)}s to ${n1(to)}s of the clip.`);
  }
  return lines.length ? `${lines.join('\n')}\n\n${s.base_prompt}` : s.base_prompt;
}
