import type { FigureAct } from '../types/blueprint';

export const ACT_KINDS: { id: FigureAct['kind']; label: string; hint: string }[] = [
  { id: 'look', label: 'turns the head toward', hint: 'a direction (x, y); the camera is at negative y, so (0, -1) faces it' },
  { id: 'turn', label: 'turns the whole body toward', hint: 'a direction (x, y)' },
  { id: 'lean', label: 'leans forward by', hint: 'degrees; negative leans back; keep it small for a seated figure' },
  { id: 'nod', label: 'nods by', hint: 'degrees' },
  { id: 'shake', label: 'shakes the head by', hint: 'degrees' },
];
export const usesDirection = (k: FigureAct['kind']) => k === 'look' || k === 'turn';
export const MAX_ACTS = 8;
/** The shortest an action should last (docs/SHOTS_FORMAT.md). */
export const MIN_ACT_SECONDS = 0.8;

const num = (s: string) => (s.trim() === '' ? NaN : Number(s.trim().replace(',', '.')));

/** A new action with sensible numbers, for the Add button. */
export const newAct = (clip: number): FigureAct => ({ kind: 'look', start: Math.min(3, Math.max(0, clip - 2)), end: Math.min(5, clip), toward: [-1, -0.8] });

/** Two typed numbers as a direction, or null. At least one must be non-zero. */
export function parseDirection(x: string, y: string): [number, number] | null {
  const v: [number, number] = [num(x), num(y)];
  return v.every(Number.isFinite) && v.some((n) => n !== 0) && v.every((n) => Math.abs(n) <= 10) ? v : null;
}

/** One action from what was typed, or the message to show. The times must fit the clip and last at least 0.8 s. */
export function parseAct(kind: FigureAct['kind'], start: string, end: string, a: string, b: string, clip: number): FigureAct | string {
  const s = num(start);
  const e = num(end);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 'Start and end need numbers, in seconds.';
  if (s < 0 || e > clip) return `The times must be inside the clip (0 to ${clip} s).`;
  if (e - s < MIN_ACT_SECONDS - 1e-9) return `An action needs at least ${MIN_ACT_SECONDS} s between start and end.`;
  if (usesDirection(kind)) {
    const d = parseDirection(a, b);
    return d ? { kind, start: s, end: e, toward: d } : 'The direction needs two numbers (x and y), not both zero.';
  }
  const deg = num(a);
  if (!Number.isFinite(deg) || Math.abs(deg) > 60) return 'Degrees needs a number between -60 and 60.';
  return { kind, start: s, end: e, degrees: deg };
}
