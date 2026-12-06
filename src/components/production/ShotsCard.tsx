import { DEFAULT_NAMING, type ImageNaming } from '../../lib/referencePrompt';
import { useState } from 'react';
import { useProjectStore } from '../../store/projectStore';
import { useNavigate } from 'react-router-dom';
import notebookTemplate from '../../../docs/templates/render-shots.ipynb?raw';
import { downloadBlob } from '../../lib/download';
import { buildShotsZip, shotFile, shotsFor } from '../../lib/export/shots';
import { shotsBlock } from '../../lib/export/shotsBlock';
import CopyButton from '../ui/CopyButton';
import type { Scene } from '../../types/blueprint';

const btn = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent';

/** The scenes that use a Blender reference video, with one prompt file each ready to download. Hidden when none do. */
export default function ShotsCard({ scenes, projectName, projectId }: { scenes: Scene[]; projectName: string; projectId: string }) {
  const [note, setNote] = useState('');
  const navigate = useNavigate();
  const footer = useProjectStore((s) => s.project?.referenceFooter ?? '');
  const patch = useProjectStore((s) => s.patch);
  const style = useProjectStore((s) => s.project?.targetStyle ?? '');
  const naming: ImageNaming = useProjectStore((s) => s.project?.imageNaming) ?? DEFAULT_NAMING;
  const shots = shotsFor(scenes, footer, style, naming);
  if (!shots.length) return null;
  const ready = shots.filter((s) => !s.missing.length).length;
  const block = shotsBlock(scenes) ?? '';

  const download = async () => {
    const zip = await buildShotsZip(shots, projectName);
    downloadBlob(zip.blob, zip.filename, projectId);
    setNote(`Saved ${zip.filename}: ${zip.count} prompt file${zip.count === 1 ? '' : 's'}.${zip.skipped.length ? ` Left out (not ready): ${zip.skipped.map((n) => shotFile(n, 'txt')).join(', ')}.` : ''}`);
  };

  return (
    <section aria-label="Blender reference shots" className="mb-4 rounded-lg border border-neutral-800 bg-neutral-900/50 p-3" data-testid="shots-card">
      <h2 className="text-sm font-semibold">Blender reference shots</h2>
      <p className="mt-1 text-xs text-neutral-400">
        {shots.length} scene{shots.length === 1 ? ' starts' : 's start'} from a Blender reference video. Each scene has its own three steps (describe it in this app, render it in Google Colab, generate it in Google Flow): click <strong className="font-medium text-neutral-200">Go to scene</strong> to open them. The buttons below are for doing every scene in one go.
      </p>
      <ul className="mt-2 space-y-1 text-xs" data-testid="shots-list">
        {shots.map((s) => (
          <li key={s.n} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span>
              <code className="text-neutral-200">{shotFile(s.n, 'mp4')}</code> + <code className="text-neutral-200">{shotFile(s.n, 'txt')}</code> <span className="text-neutral-500">· {s.tag} · {s.seconds}s</span>
            </span>
            <span className="flex items-center gap-2">
              <span className={s.missing.length ? 'text-amber-300' : 'text-emerald-300'}>{s.missing.length ? `needs ${s.missing.join(' and ')}` : 'ready'}</span>
              <button type="button" aria-label={`Go to scene ${s.n}`} onClick={() => navigate(`/p/${projectId}/production/${s.n}`, { state: { blender: true } })} className={btn}>Go to scene</button>
            </span>
          </li>
        ))}
      </ul>
      <label className="mt-3 block text-xs text-neutral-300">
        Look footer for every reference prompt (optional)
        <textarea
          rows={2}
          aria-label="Look footer for every reference prompt"
          value={footer}
          onChange={(e) => patch({ referenceFooter: e.target.value })}
          placeholder="dark nocturnal atmosphere with violet fog rolling low across the ground, soft rim light, a muted cool colour grade, consistent depth and lighting across all surfaces"
          className="mt-1 w-full rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500"
        />
        <span className="mt-0.5 block text-neutral-500">Written once for the whole project and added to the end of every scene's prompt, so the look stays the same from scene to scene. Describe the finish in positive words and leave out lens words (35mm, bokeh): they count against the two camera and lens effects a prompt should have.</span>
      </label>
      <label className="mt-3 block text-xs text-neutral-300">
        Target style for every reference prompt (optional)
        <textarea
          rows={2}
          aria-label="Target style for every reference prompt"
          value={style}
          onChange={(e) => patch({ targetStyle: e.target.value })}
          placeholder="stylised dark-fantasy live action, painterly and cinematic, not a cartoon and not photoreal documentary"
          className="mt-1 w-full rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100 placeholder:text-neutral-500"
        />
        <span className="mt-0.5 block text-neutral-500">Written once for the whole project. Each prompt's first paragraph then says the grey video is only a guide to the blocking, shapes and camera, to be rebuilt in this style. It also goes to Claude when it suggests a set, so each scene's look stays inside it. Say what the finish is (live action, 3D animation, cel animation, painterly), not lighting or lens words.</span>
      </label>
      <fieldset className="mt-3 text-xs text-neutral-300">
        <legend className="font-medium text-neutral-200">How the prompts point at your images</legend>
        <label className="mt-1 flex items-start gap-2">
          <input type="radio" name="image-naming" checked={naming === 'order'} onChange={() => patch({ imageNaming: 'order' })} className="mt-0.5" />
          <span>
            <span className="text-neutral-100">By attach order, no @</span>: "the second attached image is Dev". You attach the images in the order the scene panel lists, and paste the prompt as it is.
          </span>
        </label>
        <label className="mt-1 flex items-start gap-2">
          <input type="radio" name="image-naming" checked={naming === 'chips'} onChange={() => patch({ imageNaming: 'chips' })} className="mt-0.5" />
          <span>
            <span className="text-neutral-100">By @Name chips</span>: the first mention of each image is written @Name and the rest use the plain name. A pasted @Name is only text in Flow, so you turn each first mention into a chip by retyping the @ and choosing the image.
          </span>
        </label>
      </fieldset>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void download()} disabled={ready === 0} className={btn}>Download shot prompts (.zip)</button>
        <span className="text-xs text-neutral-400">The prompt files for your reference-video extension, one per ready scene.</span>
      </div>
      <details className="mt-3 rounded border border-neutral-800 p-2">
        <summary className="cursor-pointer text-xs font-medium text-neutral-200">Optional: render all {shots.length} scene{shots.length === 1 ? '' : 's'} in one go</summary>
        <p className="mt-2 text-xs text-neutral-400">
          Skip this if you are doing one scene at a time: each scene's own panel has the same steps for just that scene. To do every scene together: download the notebook and open it in Colab, paste the SHOTS block for all scenes over the list in its settings and SHOTS cell, then run that cell and the render cell below it. It renders every <code className="text-neutral-200">shotN.mp4</code> listed above. The prompt files go with the videos into your reference-video extension.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <CopyButton text={block} label={`Copy SHOTS block (all ${shots.length})`} ariaLabel={`Copy SHOTS block for all ${shots.length} scenes`} />
          <button type="button" onClick={() => downloadBlob(new Blob([notebookTemplate], { type: 'application/x-ipynb+json' }), 'render-shots.ipynb', projectId)} className={btn}>Download render notebook</button>
        </div>
      </details>
      {note && <p role="status" className="mt-2 break-words text-xs text-neutral-300">{note}</p>}
    </section>
  );
}
