import { useBlobUrl, extForMime } from '../../hooks/useBlobUrl';
import { imagesForOwner, isStale } from '../../lib/anchorImages';
import { buildFileTag } from '../../lib/ledger/fileTag';
import { isWidescreen } from '../../lib/image';
import { sceneLightbox } from '../../lib/lightboxItems';
import { pickReferences, refsChanged } from '../../lib/sceneImages';
import { resolveRole, type ModelRoles } from '../../lib/settings';
import { useImageStore } from '../../store/imageStore';
import { useLightboxStore } from '../../store/lightboxStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { Scene } from '../../types/blueprint';
import { sceneOwner, type StoredAnchor } from '../../types/project';
import { useRef, useState } from 'react';
import AnchorChip from './AnchorChip';
import ImageError from './ImageError';
import ImageHistory from './ImageHistory';
import GreyStill from './GreyStill';

const btn = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
const ROLE_LABEL: Record<keyof ModelRoles, string> = { workhorse: 'Workhorse', hero: 'Hero', draft: 'Draft' };

export default function SceneFrame({ scene, anchors, allScenes, projectId }: { scene: Scene; anchors: StoredAnchor[]; allScenes: Scene[]; projectId: string }) {
  const owner = sceneOwner(scene.scene);
  const images = useImageStore((s) => s.images);
  const job = useImageStore((s) => s.jobs[owner]);
  const { generateFrame, changeFrame, uploadFrame, promote, removeCurrent, cancelJob, clearJob } = useImageStore.getState();
  const [change, setChange] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const geminiKey = useSettingsStore((s) => s.geminiKey);
  const { models, maxAnchorsPerScene, draftMode } = useSettingsStore((s) => s.settings);
  const openLightbox = useLightboxStore((s) => s.open);
  const [role, setRole] = useState<keyof ModelRoles>('workhorse');

  const sel = pickReferences(scene, anchors, images, maxAnchorsPerScene);
  const [current, ...older] = imagesForOwner(images, owner);
  const url = useBlobUrl(current?.blob, current?.id);
  const running = job?.status === 'running';
  const stale = isStale(current, scene.keyframe_prompt);
  const outdatedRefs = refsChanged(current, sel.used);
  const canUpgrade = !!current && current.source === 'generated' && current.model !== models.hero && !running && !!geminiKey;
  const state = (id: string): 'used' | 'missing' | 'dropped' | 'unknown' =>
    sel.used.some((u) => u.anchor.id === id) ? 'used' : sel.missing.some((a) => a.id === id) ? 'missing' : sel.dropped.some((a) => a.id === id) ? 'dropped' : 'unknown';
  const effective = models[resolveRole(role, draftMode)];
  const run = (r: keyof ModelRoles) => void generateFrame(projectId, { scene: scene.scene, keyframe_prompt: scene.keyframe_prompt, anchor_ids: scene.anchor_ids }, anchors, r);
  const zoom = () => {
    const { items, index } = sceneLightbox(allScenes, images, scene.scene);
    openLightbox(items, index);
  };

  return (
    <section aria-label={`Storyboard frame for scene ${scene.scene}`} className="mt-3 max-w-2xl">
      <div className="relative aspect-video overflow-hidden rounded border border-neutral-800 bg-black">
        {url ? (
          <button type="button" onClick={zoom} aria-label={`Enlarge scene ${scene.scene} frame`} className="h-full w-full cursor-zoom-in">
            <img src={url} alt={`Scene ${scene.scene} storyboard frame`} className="h-full w-full object-contain" />
          </button>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-neutral-600">{running ? '' : 'No storyboard frame yet'}</div>
        )}
        {running && (
          <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-xs text-neutral-200">
            Generating…
            <button type="button" onClick={() => cancelJob(owner)} className={btn}>Cancel</button>
          </div>
        )}
      </div>

      {current && (
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-neutral-500" data-frame-meta>
          <span>{current.source === 'uploaded' ? 'Uploaded' : current.model}</span>
          {current.fromStill && <span title="Made with the grey still as the layout and camera to follow">from the grey still</span>}
          <span>{current.width}×{current.height}</span>
          {!isWidescreen(current) && <span className="text-amber-300">not 16:9 ⚠</span>}
          {stale && <span className="text-amber-300" title="The keyframe prompt has changed since this frame was generated">prompt changed ⚠</span>}
          {outdatedRefs && <span className="text-amber-300" title="The anchor images sent as references have changed since this frame was generated">references changed ⚠</span>}
        </p>
      )}

      <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Attached reference anchors">
        {scene.anchor_ids.map((id) => {
          const a = anchors.find((x) => x.id === id);
          const pick = sel.used.find((u) => u.anchor.id === id);
          const [img] = pick ? [pick.image] : imagesForOwner(images, `anchor:${id}`);
          return <AnchorChip key={id} name={a?.name ?? id} image={img} state={state(id)} sheet={pick?.viaSheet} />;
        })}
      </div>
      {sel.missing.length > 0 && (
        <p className="mt-1 text-[11px] text-amber-300/90">No image yet for {sel.missing.map((a) => a.name).join(', ')}: not sent as a reference. Generate the anchors first for better continuity.</p>
      )}
      {sel.dropped.length > 0 && (
        <p className="mt-1 text-[11px] text-neutral-500">Not sent (limit of {maxAnchorsPerScene} per scene, see Settings): {sel.dropped.map((a) => a.name).join(', ')}.</p>
      )}

      <div className="no-print mt-2 flex flex-wrap items-center gap-1.5">
        <select aria-label={`Model for scene ${scene.scene} frame`} value={role} onChange={(e) => setRole(e.target.value as keyof ModelRoles)} disabled={running} title={effective} className="rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs">
          {(Object.keys(ROLE_LABEL) as (keyof ModelRoles)[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}{r === 'workhorse' && draftMode ? ' → Draft' : ''}</option>)}
        </select>
        <button type="button" disabled={running || !geminiKey} title={geminiKey ? effective : 'Add a Gemini API key in Settings'} onClick={() => run(role)} className="rounded border border-accent bg-accent px-2 py-1 text-xs font-medium text-accent-fg disabled:cursor-not-allowed disabled:opacity-40">
          {current ? 'Regenerate frame' : 'Generate frame'}
        </button>
        {canUpgrade && <button type="button" onClick={() => run('hero')} className={btn} title={`Re-render with ${models.hero}; the current frame stays in history`}>Upgrade to Hero</button>}
        {current && url && <a href={url} download={`${buildFileTag(scene).replace(/\.mp4$/, '')}.${extForMime(current.mime)}`} className={btn}>Download</a>}
        {current && <button type="button" disabled={running} onClick={() => void removeCurrent(projectId, owner)} className={btn}>Remove</button>}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-label={`Upload a frame for scene ${scene.scene}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void uploadFrame(projectId, scene.scene, f); }} />
        <button type="button" disabled={running} onClick={() => fileRef.current?.click()} className={btn} title="Use your own picture as this scene's frame (made in the Gemini app, edited elsewhere, anything). The current frame stays in history.">Upload a frame…</button>
      </div>
      {current && (
        <div className="no-print mt-2 flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            aria-label={`Change something in scene ${scene.scene}'s frame`}
            value={change}
            onChange={(e) => setChange(e.target.value)}
            placeholder="Change only this, e.g. close his mouth; one TV, not two"
            className="min-w-0 flex-1 rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500"
          />
          <button
            type="button"
            disabled={running || !geminiKey || !change.trim()}
            title="Sends this frame with your instruction (and the scene's reference anchors) to the image model chosen above, and keeps everything else. The current frame stays in history."
            onClick={() => void changeFrame(projectId, { scene: scene.scene, keyframe_prompt: scene.keyframe_prompt, anchor_ids: scene.anchor_ids }, anchors, change, role)}
            className={btn}
          >
            Change this frame
          </button>
        </div>
      )}

      {job?.status === 'error' && <ImageError job={job} onRetry={() => run(role)} onDismiss={() => clearJob(owner)} />}
      <ImageHistory older={older} onUse={(id) => void promote(projectId, id)} />
      <GreyStill scene={scene} anchors={anchors} projectId={projectId} role={role} />
    </section>
  );
}
