import { CLAY_LABEL, clayKey, useClayStore } from '../../store/clayStore';
import { omniKey, useOmniStore } from '../../store/omniStore';
import { useProjectStore } from '../../store/projectStore';
import type { Scene } from '../../types/blueprint';

const field = 'w-full rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500';

/**
 * Step 2's last part: add the grey video rendered in Colab, or pick one kept from before (made here, on GitHub or added as a
 * file). The one chosen is the grey video that step 3's Gemini panel sends.
 */
export default function GreyVideoPicker({ scene }: { scene: Scene }) {
  const projectId = useProjectStore((s) => s.project?.id) ?? '';
  const kept = useClayStore((s) => s.saved.get(clayKey(projectId, scene.scene))) ?? [];
  const using = useClayStore((s) => s.using.get(clayKey(projectId, scene.scene)));
  const grey = useOmniStore((s) => s.grey.get(omniKey(projectId, scene.scene)));
  return (
    <div className="space-y-1 text-xs text-neutral-300" data-testid="grey-video-picker">
      <label className="block">
        Add the grey video you rendered ({`shot${scene.scene}.mp4`}, silent, under about 10 MB)
        <input
          type="file"
          accept="video/mp4"
          aria-label="Grey video"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void useClayStore.getState().save(projectId, scene.scene, 'file', f, f.name);
            else useOmniStore.getState().setGrey(projectId, scene.scene, null);
          }}
          className={`${field} mt-1`}
        />
      </label>
      {kept.length > 0 && (
        <select aria-label="Kept grey video" value={using ?? ''} onChange={(e) => e.target.value && void useClayStore.getState().use(projectId, scene.scene, e.target.value as 'browser' | 'github' | 'file')} className={field}>
          {!using && <option value="">Use a kept grey video…</option>}
          {kept.map((r) => (
            <option key={r.source} value={r.source}>{CLAY_LABEL[r.source]}, {new Date(r.createdAt).toLocaleString()}</option>
          ))}
        </select>
      )}
      <span className="block text-neutral-500">{grey ? `Using: ${grey.name}.` : 'No grey video yet: add the file, or make one here below.'}</span>
    </div>
  );
}
