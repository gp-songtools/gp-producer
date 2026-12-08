import { useGreyStill } from '../../hooks/useGreyStill';
import { shotForScene } from '../../lib/greyStill';
import type { Scene } from '../../types/blueprint';

const btn = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';

/**
 * The scene's grey still: its clay set seen from the first frame of its camera move, drawn in this browser. Shown under the scene's frame
 * and downloadable. Generate frame sends it as the layout and camera to follow (lib/greyStill.ts, store/imageStore.ts).
 */
export default function GreyStill({ scene }: { scene: Scene }) {
  const shot = shotForScene(scene);
  const { url, error } = useGreyStill(shot);
  if (!shot) return null;
  const st = scene.staging!;

  return (
    <div className="no-print mt-3 rounded border border-neutral-800 p-2" aria-label={`Grey still for scene ${scene.scene}`}>
      <p className="text-xs text-neutral-300">
        <strong className="font-semibold text-neutral-100">Grey still.</strong> The scene's grey set from the first frame of its camera move{st.layout?.place ? ", in its environment's clay model" : ''}.
      </p>
      <div className="mt-1.5 flex flex-wrap items-start gap-2">
        <div className="aspect-video w-64 overflow-hidden rounded border border-neutral-800 bg-black">
          {url ? <img src={url} alt={`Scene ${scene.scene} grey still`} className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-[11px] text-neutral-600">{error ? 'Not drawn' : 'Drawing…'}</div>}
        </div>
        <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1.5">
          {url && <a href={url} download={`scene${String(scene.scene).padStart(2, '0')}_grey_still.png`} className={`${btn} self-start`}>Download grey still</a>}
          <p className="text-[11px] text-neutral-500">
            Generate frame sends this still first, with the scene's description and its anchor images, and asks for the still's layout and camera in the finished look. The frame then says "from the grey still". Earlier frames stay under Earlier versions, to compare and put back.
          </p>
          {error && <p className="text-[11px] text-amber-300">{error}</p>}
        </div>
      </div>
    </div>
  );
}
