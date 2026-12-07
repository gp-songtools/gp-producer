import type { RenderResult, Scene, Staging } from '../types/blueprint';
import { pathLength } from './figurePath';
import { cameraTravel } from './cameraPath';
import { DEFAULT_NAMING, referencePromptFor, type ImageNaming } from './referencePrompt';

export const VERDICTS: { id: RenderResult['verdict']; label: string }[] = [
  { id: 'worked', label: 'Worked' },
  { id: 'partly', label: 'Partly' },
  { id: 'failed', label: 'Failed' },
];

/** A short plain description of what a scene's reference video was, for the log and for Claude. */
export function setupSummary(scene: Pick<Scene, 'base_sec'>, st: Staging): string {
  const lay = st.layout;
  const parts: string[] = [`${scene.base_sec} s clip`];
  if (!lay) return `${parts[0]}, the standard grey set`;
  const c = lay.camera;
  if (c) {
    const m = cameraTravel(c);
    if (c.arc) parts.push(`camera arc of ${Math.abs(c.arc)} degrees to its ${c.arc > 0 ? 'right' : 'left'} around what it looks at${c.ease ? ' (eased)' : ''}`);
    else parts.push(m < 0.2 ? 'locked camera' : `straight camera move of about ${Math.round(m * 2) / 2} m${c.ease ? ' (eased)' : ''}`);
  } else parts.push('camera orbit');
  parts.push(`${lay.objects.length} object${lay.objects.length === 1 ? '' : 's'}`);
  const figs = lay.figures.map((f) => {
    const what: string[] = [];
    if (f.color) what.push(f.color);
    if (f.path) what.push(`walks in ${pathLength(f.path).toFixed(1)} m`);
    else if (f.span > 0) what.push('walks a lane');
    else what.push('stands or sits still');
    if (f.rise) what.push('rises');
    if (f.nod) what.push('nods');
    for (const a of f.acts ?? []) what.push(a.kind);
    return what.join(' ');
  });
  parts.push(figs.length ? `${figs.length} figure${figs.length === 1 ? '' : 's'} (${figs.join('; ')})` : 'no figures');
  if (st.sceneAsset) parts.push('with a scene image');
  return parts.join(', ');
}

/** A new log entry from the scene as it is now. */
export function newResult(scene: Scene, st: Staging, footer: string, verdict: RenderResult['verdict'], note: string, renderer: RenderResult['renderer'], now = new Date(), targetStyle = '', naming: ImageNaming = DEFAULT_NAMING): RenderResult {
  return { id: `${now.getTime()}-${(st.results?.length ?? 0) + 1}`, at: now.toISOString(), verdict, note: note.trim(), ...(renderer ? { renderer } : {}), setup: setupSummary(scene, st), prompt: referencePromptFor(scene, st, footer, targetStyle, naming) };
}

const MAX_LESSONS = 12;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * What the user has already seen in Flow on this project, as text for Claude when it suggests a set. Newest first, other scenes included
 * (a lesson about a walk-in applies everywhere). Empty when nothing has been logged. Everything here was typed by the user: it is evidence, not instruction.
 */
export function lessonsFor(scenes: Pick<Scene, 'scene' | 'section' | 'staging'>[], currentScene?: number): string {
  const all = scenes
    .flatMap((s) => (s.staging?.results ?? []).map((r) => ({ s, r })))
    .sort((a, b) => b.r.at.localeCompare(a.r.at))
    .slice(0, MAX_LESSONS);
  return all
    .map(({ s, r }) => `- Scene ${s.scene}${s.scene === currentScene ? ' (this scene, earlier try)' : ''} (${s.section}), ${r.verdict.toUpperCase()}${r.renderer ? `, ${r.renderer} render` : ''}. Setup: ${r.setup}. Result: ${clip(r.note.replace(/\s+/g, ' '), 240) || '(no note)'}`)
    .join('\n');
}
