import { estimatePlan, planById, rangeText, SCENE_LENGTH_PLANS, type SceneLengthPlanId } from '../../lib/sceneLengthPlans';
import { FLOW_PRICING } from '../../lib/flowCredits';

/** Chosen before generating: how long the clips should be, with what each choice means for clip count and Flow credits. */
export default function SceneLengthCard({ value, runtimeSec, onChange, disabled }: { value: SceneLengthPlanId | undefined; runtimeSec: number | null; onChange: (id: SceneLengthPlanId) => void; disabled?: boolean }) {
  const current = planById(value);
  return (
    <fieldset disabled={disabled} className="no-print rounded-lg border border-neutral-800 bg-neutral-900/50 p-3">
      <legend className="px-1 text-sm font-semibold text-neutral-100">How long should the clips be?</legend>
      <p className="mb-2 text-xs text-neutral-400">
        Flow's shortest clip is 4 s and its longest 15 s. Claude plans the scenes to this preference. Credits are estimates for {FLOW_PRICING.label}, one pass, base clips only{runtimeSec ? '' : ' (enter the song length in Setup to see counts and costs)'}.
      </p>
      <div role="radiogroup" aria-label="Scene length plan" className="grid gap-2 sm:grid-cols-2">
        {SCENE_LENGTH_PLANS.map((p) => {
          const on = p.id === current.id;
          const e = runtimeSec ? estimatePlan(p, runtimeSec) : null;
          return (
            <label key={p.id} className={`cursor-pointer rounded border p-2 text-sm focus-within:ring-2 focus-within:ring-accent ${on ? 'border-accent bg-accent/10' : 'border-neutral-700 hover:bg-neutral-800/60'}`}>
              <input type="radio" name="scene-length" className="sr-only" checked={on} onChange={() => onChange(p.id)} />
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-medium text-neutral-100">{p.title}</span>
                <span className="font-mono text-xs text-neutral-400">{rangeText(...p.range)} s</span>
              </span>
              <span className="mt-0.5 block text-xs text-neutral-300">{p.summary}</span>
              {e && (
                <span className="mt-1 block text-xs text-neutral-200" data-plan-cost={p.id}>
                  About {rangeText(e.clipsLow, e.clipsHigh)} clips · {rangeText(e.creditsLow, e.creditsHigh)} credits · a redo costs up to {e.retryCredits}
                </span>
              )}
            </label>
          );
        })}
      </div>
      <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2" aria-live="polite">
        <div>
          <p className="font-medium text-emerald-300">{current.title}: advantages</p>
          <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-neutral-300">{current.pros.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
        <div>
          <p className="font-medium text-amber-300">{current.title}: trade-offs</p>
          <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-neutral-300">{current.cons.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-neutral-500">Flow charges 3 credits a second up to 10 s and 6 a second beyond, so every clip of 10 s or less costs the same per second of video. A song's cost only rises when its clips run past 10 s. Scenes that hold a sung line may still run longer than the plan.</p>
    </fieldset>
  );
}
