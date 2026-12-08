import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, BlueprintError, isAbort } from '../lib/api/errors';
import { lessonsFor } from '../lib/resultsLog';
import { suggestStaging, type StagingResult } from '../lib/api/stagingFlow';
import { useProjectStore } from '../store/projectStore';
import { useSettingsStore } from '../store/settingsStore';
import type { Scene } from '../types/blueprint';
import type { Place } from '../types/project';

const placeFor = (scene: Scene, places: Place[] = []) => {
  const p = scene.staging?.layout?.place ? places.find((x) => x.id === scene.staging!.layout!.place) : undefined;
  return p ? { name: p.name, objects: p.objects } : undefined;
};

/** Asks Claude for one scene's grey set. The result is a proposal; nothing changes until the caller applies it. */
export function useStagingSuggestion(scene: Scene) {
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<StagingResult | null>(null);
  const [error, setError] = useState<{ message: string; problems: string[] } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const ask = useCallback(
    async (request: string, fix?: { previous: unknown; problems: string[] }) => {
      const { project, anchors } = useProjectStore.getState();
      const { anthropicKey, settings } = useSettingsStore.getState();
      if (!project) return;
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setError(null);
      setResult(null);
      setAsking(true);
      try {
        const r = await suggestStaging({
          apiKey: anthropicKey,
          model: settings.claudeModel,
          effort: settings.claudeEffort === 'default' ? undefined : settings.claudeEffort,
          signal: ctrl.signal,
          inputs: {
            treatment: project.treatment,
            anchors: scene.anchor_ids.map((id) => anchors.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a).map((a) => ({ id: a.id, name: a.name, prompt: a.prompt })),
            scene,
            request,
            style: project.targetStyle,
            footer: project.referenceFooter,
            lessons: lessonsFor(useProjectStore.getState().scenes, scene.scene),
            fix,
            place: placeFor(scene, project.places),
          },
        });
        if (!ctrl.signal.aborted) setResult(r);
      } catch (e) {
        if (isAbort(e)) return;
        if (e instanceof ApiError) setError({ message: e.message, problems: [] });
        else if (e instanceof BlueprintError) setError({ message: e.message, problems: e.problems });
        else setError({ message: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, problems: [] });
      } finally {
        abortRef.current = null;
        setAsking(false);
      }
    },
    [scene],
  );

  const cancel = useCallback(() => abortRef.current?.abort(), []);
  const clear = useCallback(() => {
    setResult(null);
    setError(null);
  }, []);
  return { asking, result, error, ask, cancel, clear };
}
