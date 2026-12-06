import { useState } from 'react';
import type { ImageNaming } from '../../lib/referencePrompt';
import { newResult, VERDICTS } from '../../lib/resultsLog';
import type { RenderResult, Scene, Staging } from '../../types/blueprint';

const field = 'w-full rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500';
const small = 'no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
const tone: Record<RenderResult['verdict'], string> = { worked: 'text-emerald-300', partly: 'text-amber-300', failed: 'text-red-300' };

/**
 * Step 4 of the reference-video panel: what Flow did with this scene's grey video. Each entry keeps the setup and the prompt as they were,
 * and the notes go to Claude the next time it suggests a set, in this scene or any other of the project.
 */
export default function ResultLog({ scene, draft, footer, style, naming, onChange }: { scene: Scene; draft: Staging; footer: string; style: string; naming: ImageNaming; onChange: (next: Staging, saveNow?: boolean) => void }) {
  const [verdict, setVerdict] = useState<RenderResult['verdict'] | ''>('');
  const [renderer, setRenderer] = useState<'' | 'cycles' | 'workbench'>('');
  const [note, setNote] = useState('');
  const results = draft.results ?? [];

  const save = () => {
    if (!verdict) return;
    onChange({ ...draft, results: [...results, newResult(scene, draft, footer, verdict, note, renderer || undefined, new Date(), style, naming)].slice(-40) }, true);
    setVerdict('');
    setNote('');
  };

  return (
    <div className="space-y-2">
      <p className="text-xs text-neutral-300">
        After you have seen the clip, say how it went. The note is saved with this scene's setup and prompt, and Claude reads it the next time it suggests a set, so what worked is repeated and what failed is avoided. Say what you saw: what held (layout, camera, colours), what drifted, flicker, cost.
      </p>
      <fieldset className="flex flex-wrap items-center gap-3 text-xs text-neutral-200">
        <legend className="sr-only">How it went</legend>
        {VERDICTS.map((v) => (
          <label key={v.id} className="flex items-center gap-1">
            <input type="radio" name={`verdict-${scene.scene}`} checked={verdict === v.id} onChange={() => setVerdict(v.id)} />
            {v.label}
          </label>
        ))}
        <label className="ml-auto flex items-center gap-1 text-neutral-400">
          Grey video made with
          <select aria-label="Grey video made with" value={renderer} onChange={(e) => setRenderer(e.target.value as typeof renderer)} className="rounded border border-neutral-700 bg-neutral-950 px-1 py-0.5 text-xs text-neutral-100">
            <option value="">not said</option>
            <option value="cycles">Cycles</option>
            <option value="workbench">Workbench</option>
          </select>
        </label>
      </fieldset>
      <textarea rows={3} aria-label="What you saw in Flow" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Layout and camera held; the TV stayed in frame to the end. No flicker, no blue tint on Dev. He turned his head toward the TV. 27 credits." className={field} />
      <button type="button" onClick={save} disabled={!verdict} className={`${small} border-accent text-accent`}>
        Save this result
      </button>

      {results.length > 0 && (
        <ul aria-label="Saved results" className="space-y-1.5">
          {[...results].reverse().map((r) => (
            <li key={r.id} className="rounded border border-neutral-800 p-2 text-xs text-neutral-300">
              <div className="flex flex-wrap items-center gap-2">
                <strong className={`font-semibold ${tone[r.verdict]}`}>{VERDICTS.find((v) => v.id === r.verdict)?.label}</strong>
                <span className="text-neutral-500">{new Date(r.at).toLocaleDateString()}</span>
                {r.renderer && <span className="text-neutral-500">{r.renderer === 'cycles' ? 'Cycles' : 'Workbench'}</span>}
                <button type="button" aria-label={`Delete the result saved ${new Date(r.at).toLocaleDateString()}`} onClick={() => onChange({ ...draft, results: results.filter((x) => x.id !== r.id) }, true)} className="ml-auto text-neutral-500 hover:text-red-300">
                  Delete
                </button>
              </div>
              <p className="mt-0.5 text-neutral-500">{r.setup}</p>
              {r.note && <p className="mt-0.5 whitespace-pre-wrap text-neutral-200">{r.note}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
