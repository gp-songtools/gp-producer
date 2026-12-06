import { useState } from 'react';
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
  const shots = shotsFor(scenes);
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
        {shots.length} scene{shots.length === 1 ? ' uses' : 's use'} a Blender reference video. Each gets a prompt file named after its scene number. Save each render as the matching <code className="text-neutral-200">.mp4</code> in the same folder, then add the whole folder to your reference-video extension to send the shots as one batch. These scenes are skipped by Send to Flow, which sends text only.
      </p>
      <ul className="mt-2 space-y-0.5 text-xs" data-testid="shots-list">
        {shots.map((s) => (
          <li key={s.n} className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span>
              <code className="text-neutral-200">{shotFile(s.n, 'mp4')}</code> + <code className="text-neutral-200">{shotFile(s.n, 'txt')}</code> <span className="text-neutral-500">· {s.tag} · {s.seconds}s</span>
            </span>
            <span className={s.missing.length ? 'text-amber-300' : 'text-emerald-300'}>{s.missing.length ? `needs ${s.missing.join(' and ')}` : 'ready'}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void download()} disabled={ready === 0} className={btn}>Download shot prompts (.zip)</button>
        <CopyButton text={block} label="Copy SHOTS block" ariaLabel="Copy SHOTS block for the render notebook" />
        <button type="button" onClick={() => downloadBlob(new Blob([notebookTemplate], { type: 'application/x-ipynb+json' }), 'render-shots.ipynb', projectId)} className={btn}>Download render notebook</button>
      </div>
      <p className="mt-2 text-xs text-neutral-400">
        To render the clay videos in Google Colab: open the notebook there, paste the <strong className="font-medium text-neutral-200">SHOTS block</strong> over the list in its render cell, and run it. It makes every <code className="text-neutral-200">shotN.mp4</code> above in one go. The camera and walking numbers come from each scene's render numbers.
      </p>
      {note && <p role="status" className="mt-2 break-words text-xs text-neutral-300">{note}</p>}
    </section>
  );
}
