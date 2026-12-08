import { useState } from 'react';
import { useStagingSuggestion } from '../../hooks/useStagingSuggestion';
import { applySuggestion, layoutWarnings } from '../../lib/stagingSuggestion';
import { useSettingsStore } from '../../store/settingsStore';
import { useProjectStore } from '../../store/projectStore';
import { fillImageNames } from '../../lib/anchorNames';
import { placeForScene } from '../../lib/places';
import type { Scene, Staging } from '../../types/blueprint';

const small = 'no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';

/**
 * Asks Claude to lay out this scene's grey set from the scene's own description: the objects and where they stand, the camera
 * path and the figures. Shown as a proposal with its size and warnings; nothing is changed until "Use this set".
 */
export default function SuggestSetPanel({ scene, draft, onApply }: { scene: Scene; draft: Staging; onApply: (next: Staging) => void }) {
  const { asking, result, error, ask, cancel, clear } = useStagingSuggestion(scene);
  const place = useProjectStore((st) => placeForScene(scene.anchor_ids, st.project?.places));
  const hasKey = useSettingsStore((s) => !!s.anthropicKey);
  const [request, setRequest] = useState('');
  const s = result?.suggestion;
  // Checked as it would be applied, so a scene in a shared set is checked against the shared objects too.
  const warnings = s ? layoutWarnings(applySuggestion(draft, s, place).layout!, scene.base_sec, s.figures.map((f) => `${f.who} ${f.becomes} ${f.motion}`)) : [];
  const has = !!draft.layout;
  const anchors = useProjectStore((st) => st.anchors);
  const sceneAnchors = anchors.filter((a) => scene.anchor_ids.includes(a.id));

  return (
    <div className="space-y-2 rounded border border-neutral-800 bg-neutral-950/40 p-2">
      <p className="text-xs text-neutral-300">
        <strong className="font-semibold text-neutral-100">Build the set from this scene.</strong> Claude reads the scene's description and proposes the objects, the camera path and the figures for the grey render, and the words for the prompt.
        {place ? ` This scene is in ${place.name}, which has a clay model: Claude keeps the model as it is and adds only the camera, the figures and any props of this scene.` : has ? ' This scene already has its own set; a new suggestion replaces it only if you accept it.' : ' Without this the render uses the grey rooftop set below.'}
      </p>
      <label className="block text-xs text-neutral-400">
        Anything to add (optional)
        <input type="text" value={request} onChange={(e) => setRequest(e.target.value)} placeholder="keep the figure on the right of the gate; make the track longer" className="mt-1 w-full rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500" />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void ask(request)} disabled={asking || !hasKey} title={hasKey ? undefined : 'Add an Anthropic API key in Settings'} className={small}>
          {asking ? 'Asking Claude…' : has ? 'Suggest a new set from this scene' : 'Suggest the set from this scene'}
        </button>
        {asking && <button type="button" onClick={cancel} className={small}>Cancel</button>}
        {!hasKey && <span className="text-xs text-amber-300">Add an Anthropic key in Settings first.</span>}
      </div>

      {error && (
        <div role="alert" className="rounded border border-red-800 bg-red-950/30 p-2 text-xs text-red-200">
          {error.message}
          {error.problems.length > 0 && <ul className="mt-1 list-disc pl-5 font-mono">{error.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        </div>
      )}

      {s && (
        <div role="region" aria-label="Suggested set" className="space-y-1.5 rounded border border-accent/50 p-2 text-xs text-neutral-200">
          <p>
            Proposed: <strong>{s.objects.length}</strong> object{s.objects.length === 1 ? '' : 's'}, <strong>{s.figures.length}</strong> figure{s.figures.length === 1 ? '' : 's'}, {s.camera ? 'a camera move' : 'a locked camera'}.
          </p>
          <ul className="list-disc pl-5 text-neutral-300">
            {s.objects.map((o, i) => <li key={i}>{o.name}: {o.becomes || 'not said'}</li>)}
            {s.figures.map((f, i) => <li key={`f${i}`}>Figure: {f.who}{f.span === 0 ? ' (stands)' : ' (walks)'}</li>)}
          </ul>
          {s.notes && <p className="text-neutral-400">{s.notes}</p>}
          {warnings.map((w) => <p key={w} role="note" className="rounded border border-amber-700/60 bg-amber-950/20 p-1.5 text-amber-200">{w}</p>)}
          <div className="flex flex-wrap gap-2">
            {warnings.length > 0 && (
              <button type="button" onClick={() => void ask(request, { previous: s, problems: warnings })} disabled={asking} className={small}>
                Ask Claude to fix these warnings
              </button>
            )}
            <button type="button" onClick={() => { onApply(fillImageNames(applySuggestion(draft, s, place), sceneAnchors)); clear(); }} className={`${small} border-accent text-accent`}>Use this set</button>
            <button type="button" onClick={clear} className={small}>Discard</button>
          </div>
        </div>
      )}
    </div>
  );
}
