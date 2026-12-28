import { useEffect, useRef, useState } from 'react';
import { ApiError, BlueprintError, isAbort } from '../../lib/api/errors';
import { checkStory } from '../../lib/api/storyCheckFlow';
import type { Joint, StoryCheck } from '../../schemas/storyCheck';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';

const small = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';

const JOINT_STYLE: Record<Joint, string> = {
  but: 'border-sky-700 text-sky-300',
  therefore: 'border-emerald-700 text-emerald-300',
  meanwhile: 'border-neutral-600 text-neutral-300',
  'and then': 'border-amber-600 text-amber-300',
};

/**
 * Check the story: Claude reads the narrative arc with the lyrics and the audio brief, cuts it into beats, labels each joint
 * (but / therefore / meanwhile / and then), names the weak ones and proposes a tighter arc. Nothing changes until "Use this arc".
 * The method is adapted from the and-then-but skill (MIT); see src/prompts/storyChain.ts.
 */
export default function StoryCheckPanel() {
  const project = useProjectStore((s) => s.project!);
  const patch = useProjectStore((s) => s.patch);
  const hasKey = useSettingsStore((s) => !!s.anthropicKey);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<StoryCheck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previous, setPrevious] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);
  const arc = project.vision.narrativeArc.trim();

  const run = async () => {
    const { anthropicKey, settings } = useSettingsStore.getState();
    const ctrl = (abortRef.current = new AbortController());
    setBusy(true);
    setError(null);
    setCheck(null);
    try {
      const r = await checkStory({
        apiKey: anthropicKey,
        model: settings.claudeModel,
        effort: settings.claudeEffort === 'default' ? undefined : settings.claudeEffort,
        signal: ctrl.signal,
        inputs: { vision: project.vision, lrc: project.lrcLines, runtimeSec: project.runtimeSec, audioBrief: project.audioBrief },
      });
      if (!ctrl.signal.aborted) setCheck(r.check);
    } catch (e) {
      if (isAbort(e)) return;
      setError(e instanceof ApiError || e instanceof BlueprintError ? e.message : `Something went wrong: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };

  const useArc = () => {
    if (!check) return;
    setPrevious(project.vision.narrativeArc);
    patch({ vision: { ...project.vision, narrativeArc: check.revised_arc } });
  };
  const undo = () => {
    if (previous === null) return;
    patch({ vision: { ...project.vision, narrativeArc: previous } });
    setPrevious(null);
  };

  const andThens = check ? check.beats.filter((b) => b.joint_to_next === 'and then').length : 0;

  return (
    <div className="mt-2 space-y-2 rounded border border-neutral-800 p-2 text-xs text-neutral-300" aria-label="Check the story">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || !hasKey || !arc} onClick={() => void run()} className={small}>
          {busy ? 'Checking the story…' : 'Check the story (but / therefore)'}
        </button>
        {busy && (
          <button type="button" onClick={() => abortRef.current?.abort()} className={small}>
            Cancel
          </button>
        )}
        {previous !== null && (
          <button type="button" onClick={undo} className={small}>
            Undo: put my arc back
          </button>
        )}
      </div>
      <p className="text-neutral-500">
        Claude checks that each part of the story happens <em>because</em> of the one before (<strong>but</strong> something goes wrong, <strong>therefore</strong> they act), not just <em>and then</em>, using the lyrics and the audio brief to place it in the song. You see the result first; your arc only changes if you click Use this arc. One short Claude call.
        {!hasKey && ' Needs your Anthropic key (Settings).'}
        {hasKey && !arc && ' Write a narrative arc first.'}
      </p>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {check && (
        <div className="space-y-2" data-story-check>
          <p>
            <strong className="text-neutral-100">Spine:</strong> {check.spine}
          </p>
          <div>
            <p className="font-medium text-neutral-100">Your arc, beat by beat{andThens ? ` (${andThens} "and then" joint${andThens === 1 ? '' : 's'})` : ''}:</p>
            <ol className="mt-1 space-y-1">
              {check.beats.map((b, i) => (
                <li key={i} className="flex flex-wrap items-baseline gap-2">
                  <span>
                    {b.when && <span className="text-neutral-500">{b.when}: </span>}
                    {b.beat}
                  </span>
                  {b.joint_to_next && <span className={`rounded border px-1.5 py-0.5 text-[11px] uppercase tracking-wide ${JOINT_STYLE[b.joint_to_next]}`}>{b.joint_to_next}</span>}
                </li>
              ))}
            </ol>
          </div>
          {check.weak_joints.length > 0 && (
            <div>
              <p className="font-medium text-neutral-100">Weakest joints:</p>
              <ul className="mt-1 list-disc space-y-1 pl-4">
                {check.weak_joints.map((w, i) => (
                  <li key={i}>
                    <strong>{w.between}.</strong> {w.problem} <span className="text-emerald-300">Fix: {w.fix}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p>
            <strong className="text-neutral-100">In one breath:</strong> {check.one_breath}
          </p>
          <div className="rounded border border-neutral-700 bg-neutral-950 p-2">
            <p className="font-medium text-neutral-100">Tighter arc:</p>
            <p className="mt-1 whitespace-pre-wrap">{check.revised_arc}</p>
            {check.notes && <p className="mt-1 text-neutral-500">{check.notes}</p>}
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={useArc} disabled={project.vision.narrativeArc === check.revised_arc} className={small}>
                Use this arc
              </button>
              <button type="button" onClick={() => setCheck(null)} className={small}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
