import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as db from '../../lib/db';
import { evaluate, factsOf, progress, runTarget, STEPS, type Step } from '../../lib/onboarding';
import { checklistHidden, useOnboardingStore } from '../../store/onboardingStore';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useStorageStore } from '../../store/storageStore';
import { useUiStore } from '../../store/uiStore';

const btn = 'rounded border border-neutral-600 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';

/**
 * A short checklist for someone new to the app. Steps tick themselves from what is actually stored (a key, a project,
 * lyrics, a blueprint…), so it can't disagree with reality. Hidden once dismissed; Settings brings it back.
 */
export default function GettingStarted({ compact = false, openProjectId }: { compact?: boolean; openProjectId?: string }) {
  const { exported, dismissed, completed, startedAt, snapshot } = useOnboardingStore();
  const openProject = useProjectStore((s) => (openProjectId && s.project?.id === openProjectId ? s.project : null));
  const openScenes = useProjectStore((s) => s.scenes);
  const anthropicKey = useSettingsStore((s) => s.anthropicKey);
  const [expanded, setExpanded] = useState(!compact);
  const navigate = useNavigate();

  useEffect(() => void useOnboardingStore.getState().refresh(), [anthropicKey, openProjectId]);

  // For the project being edited, read the live in-memory copy: saves are delayed a moment, and a step should tick as you type.
  const live = useMemo(() => {
    if (!openProject) return snapshot;
    const before = snapshot.projects.find((p) => p.id === openProject.id);
    const facts = { ...factsOf(openProject, openScenes, []), hasImages: before?.hasImages ?? false };
    return { hasAnthropicKey: !!anthropicKey, projects: [...snapshot.projects.filter((p) => p.id !== openProject.id), facts] };
  }, [openProject, openScenes, snapshot, anthropicKey]);

  // The steps after "Create a project" are about one project: the open one, else the most recently edited. A new project
  // starts again at "Set up the song", however far earlier projects got.
  const target = runTarget(live, startedAt, openProjectId);
  const done = useMemo(() => evaluate(live, target, exported, startedAt), [live, target, exported, startedAt]);
  const { requiredDone } = progress(done);

  // Once the main steps are done the checklist has done its job: retire it for good (Settings can start it again).
  const hidden = checklistHidden({ dismissed, completed });
  useEffect(() => {
    if (!hidden && requiredDone && snapshot.projects.length > 0) useOnboardingStore.getState().complete();
  }, [hidden, requiredDone, snapshot.projects.length]);
  const targetName = live.projects.find((p) => p.id === target)?.name;

  if (hidden) return null;
  // After a restart the steps follow one new project; on the Setup tab of any other project there is nothing to show.
  if (compact && startedAt !== null && openProjectId && target && openProjectId !== target) return null;
  const { done: count, total, next } = progress(done);

  const act = async (step: Step) => {
    if (step.id === 'key') return useUiStore.getState().openSettings();
    if (step.id === 'project') {
      try {
        const p = await db.createProject();
        navigate(`/p/${p.id}/setup`);
      } catch (e) {
        useStorageStore.getState().report(e);
      }
      return;
    }
    if (!target) return;
    const tab = step.id === 'setup' ? 'setup' : step.id === 'blueprint' || step.id === 'images' ? 'blueprint' : step.id === 'produce' ? 'production' : 'post';
    navigate(`/p/${target}/${tab}`);
  };
  const needsProject = (s: Step) => !['key', 'project'].includes(s.id) && !target;
  const label = (s: Step) => (s.id === 'key' ? 'Open Settings' : s.id === 'project' ? 'New project' : 'Open');

  const list = (
    <ol className="mt-2 space-y-2">
      {STEPS.map((s) => {
        const isDone = !!done[s.id];
        const isNext = next?.id === s.id;
        return (
          <li key={s.id} data-step={s.id} data-done={isDone ? 'true' : 'false'} className={`flex flex-wrap items-start gap-x-3 gap-y-1 rounded p-2 ${isNext ? 'border border-amber-500/50 bg-amber-950/20' : ''}`}>
            <span aria-hidden className={`mt-0.5 w-4 shrink-0 text-center ${isDone ? 'text-emerald-400' : 'text-neutral-500'}`}>{isDone ? '✓' : '○'}</span>
            <div className="min-w-0 flex-1">
              <p className={`text-sm ${isDone ? 'text-neutral-400 line-through decoration-neutral-600' : 'text-neutral-100'}`}>
                {s.title}
                {s.optional && <span className="ml-2 text-xs no-underline text-neutral-500">optional</span>}
                {isNext && <span className="ml-2 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold uppercase text-accent-fg">Next</span>}
                <span className="sr-only">{isDone ? ', done' : ', not done'}</span>
              </p>
              <p className="text-xs text-neutral-400">{s.detail}</p>
            </div>
            <div className="flex items-center gap-2">
              {!isDone && <button type="button" className={btn} disabled={needsProject(s)} title={needsProject(s) ? 'Create a project first' : undefined} onClick={() => void act(s)}>{label(s)}</button>}
              <Link to={`/help/${s.help}`} className="text-xs text-amber-300 underline hover:text-amber-200" aria-label={`How? ${s.title}`}>How?</Link>
            </div>
          </li>
        );
      })}
    </ol>
  );

  return (
    <section aria-label="Getting started" data-getting-started className="no-print rounded-lg border border-neutral-800 bg-neutral-900/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Getting started</h2>
        <div className="flex items-center gap-2">
          <span className="text-xs text-neutral-400" data-progress-text>{count} of {total} steps done</span>
          {compact && <button type="button" className={btn} aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>{expanded ? 'Hide steps' : 'Show all steps'}</button>}
          <button type="button" className={btn} onClick={() => useOnboardingStore.getState().dismiss()} title="You can bring it back from Settings">Hide checklist</button>
        </div>
      </div>
      {!compact && targetName && <p className="mt-1 text-xs text-neutral-400" data-checklist-project>The steps after "Create a project" follow your project "{targetName}".</p>}
      <div className="mt-2 h-1.5 overflow-hidden rounded bg-neutral-800" role="progressbar" aria-label="Getting started progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={count}>
        <div className="h-full bg-accent" style={{ width: `${(count / total) * 100}%` }} />
      </div>
      {compact && !expanded && next && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-neutral-400">Next:</span> <strong className="font-medium text-neutral-100">{next.title}</strong>
          <button type="button" className={btn} disabled={needsProject(next)} onClick={() => void act(next)}>{label(next)}</button>
        </p>
      )}
      {(expanded || !compact) && list}
      {!next && <p role="status" className="mt-2 text-sm text-emerald-300">You've done every step. Hide this checklist whenever you like.</p>}
      {next && requiredDone && <p className="mt-2 text-xs text-emerald-300">The required steps are done. What's left is optional.</p>}
    </section>
  );
}
