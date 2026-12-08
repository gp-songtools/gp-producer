import { useEffect, useState } from 'react';
import { useBlobUrl } from '../../hooks/useBlobUrl';
import { renderShotFor } from '../../lib/export/shotsBlock';
import { useImageStore } from '../../store/imageStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { ModelRoles } from '../../lib/settings';
import type { Scene } from '../../types/blueprint';
import { sceneOwner, type StoredAnchor } from '../../types/project';

const btn = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';

/** Drawn stills by shot, so the same set and camera is drawn once per visit. */
const drawn = new Map<string, Promise<Blob>>();

function stillFor(scene: Scene): { key: string; draw: () => Promise<Blob> } | null {
  const st = scene.staging;
  if (!st?.layout) return null;
  const shot = renderShotFor(scene, { ...st, enabled: true, characters: st.characters.map((c) => ({ ...c, who: c.who || 'figure' })) });
  const key = JSON.stringify(shot);
  return {
    key,
    draw: () => {
      let p = drawn.get(key);
      if (!p) {
        p = import('../../lib/clay/renderInBrowser').then((m) => m.renderStill(shot));
        drawn.set(key, p);
        p.catch(() => drawn.delete(key));
      }
      return p;
    },
  };
}

/**
 * The scene's grey still: its clay set seen from the first frame of its camera move, drawn in this browser. Shown under the scene's frame,
 * downloadable, and usable as the layout for a new frame (the test of docs/LATER.md, step 3).
 */
export default function GreyStill({ scene, anchors, projectId, role }: { scene: Scene; anchors: StoredAnchor[]; projectId: string; role: keyof ModelRoles }) {
  const still = stillFor(scene);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const url = useBlobUrl(blob ?? undefined, blob ? still?.key : undefined);
  const geminiKey = useSettingsStore((s) => s.geminiKey);
  const silent = useSettingsStore((s) => !s.settings.lipSync);
  const running = useImageStore((s) => s.jobs[sceneOwner(scene.scene)]?.status === 'running');

  useEffect(() => {
    if (!still) return;
    let live = true;
    setError('');
    setBlob(null); // so the picture's URL is made again for the new drawing
    still.draw().then(
      (b) => live && setBlob(b),
      (e) => live && (setBlob(null), setError(e instanceof Error ? e.message : String(e))),
    );
    return () => {
      live = false;
    };
    // The key is the whole shot: a new set or camera draws again.
  }, [still?.key]);

  if (!still) return null;
  const st = scene.staging!;
  const test = () => {
    if (!blob) return;
    const words = {
      objects: st.layout!.objects.map((o) => ({ name: o.name, becomes: o.becomes })),
      figures: st.characters.map((c) => ({ who: c.who, becomes: c.becomes })),
      silent,
    };
    void useImageStore.getState().frameFromStill(projectId, { scene: scene.scene, keyframe_prompt: scene.keyframe_prompt, anchor_ids: scene.anchor_ids }, anchors, blob, words, role);
  };

  return (
    <div className="no-print mt-3 rounded border border-neutral-800 p-2" aria-label={`Grey still for scene ${scene.scene}`}>
      <p className="text-xs text-neutral-300">
        <strong className="font-semibold text-neutral-100">Grey still.</strong> The scene's grey set from the first frame of its camera move{st.layout?.place ? ', in its shared set' : ''}.
      </p>
      <div className="mt-1.5 flex flex-wrap items-start gap-2">
        <div className="aspect-video w-64 overflow-hidden rounded border border-neutral-800 bg-black">
          {url ? <img src={url} alt={`Scene ${scene.scene} grey still`} className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-[11px] text-neutral-600">{error ? 'Not drawn' : 'Drawing…'}</div>}
        </div>
        <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1.5">
          {url && <a href={url} download={`scene${String(scene.scene).padStart(2, '0')}_grey_still.png`} className={`${btn} self-start`}>Download grey still</a>}
          {url && (
            <button type="button" disabled={running || !geminiKey} onClick={test} className={`${btn} self-start`} title={geminiKey ? 'Uses the model chosen above' : 'Add a Gemini API key in Settings'}>
              Test: make a frame from this still
            </button>
          )}
          <p className="text-[11px] text-neutral-500">
            The test sends this still, the scene's description and its anchor images to the image model, and asks it to keep the still's layout and camera. The new frame becomes the current one; the old one stays under Earlier versions, to compare and put back.
          </p>
          {error && <p className="text-[11px] text-amber-300">{error}</p>}
        </div>
      </div>
    </div>
  );
}
