import { useState } from 'react';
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
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void download()} disabled={ready === 0} className={btn}>Download shot prompts (.zip)</button>
        <span className="text-xs text-neutral-400">The prompt files for your reference-video extension, one per ready scene.</span>
      </div>
      <details className="mt-3 rounded border border-neutral-800 p-2">
        <summary className="cursor-pointer text-xs font-medium text-neutral-200">Optional: render all {shots.length} scene{shots.length === 1 ? '' : 's'} in one go</summary>
        <p className="mt-2 text-xs text-neutral-400">
          Skip this if you are doing one scene at a time: each scene's own panel has the same steps for just that scene. To do every scene together: download the notebook and open it in Colab, paste the SHOTS block for all scenes over the list in its render cell, and run it. It renders every <code className="text-neutral-200">shotN.mp4</code> listed above. The prompt files go with the videos into your reference-video extension.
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
