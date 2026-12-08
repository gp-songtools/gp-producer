import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSongSamples } from '../../hooks/useSongSamples';
import type { StopTag } from '../../lib/brief';
import { downloadBlob } from '../../lib/download';
import { buildSlicePack, LIPSYNC_NOTEBOOK } from '../../lib/export/slicePack';
import { fillClipsFromKept } from '../../lib/keptClips';
import { useClipStore } from '../../store/clipStore';
import { useProjectStore } from '../../store/projectStore';
import type { BackingMode, TagSpelling } from '../../types/project';
import notebook from '../../../docs/templates/lipsync-shots.ipynb?raw';

const btn = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';

/** The lip-sync pack: every LIP-SYNC scene's audio slice (and clip, when it is in this tab), to lip-sync scene by scene in Colab. */
export default function SlicePackPanel({ tags, withheld, backing, spelling }: { tags: StopTag[]; withheld: number; backing: BackingMode; spelling: TagSpelling }) {
  const project = useProjectStore((s) => s.project!);
  const scenes = useProjectStore((s) => s.scenes);
  const { audio, source, error, missing } = useSongSamples(project.id);
  const files = useClipStore((s) => s.files);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState('');
  const lip = scenes.filter((s) => s.lip_sync);
  const clips = useClipStore.getState().forProject(project.id);
  const withClips = lip.filter((s) => clips.has(s.scene)).length;
  // A scene whose clip is not loaded in this tab takes its newest video kept in this browser (made with Gemini, or added by hand).
  const lipKey = lip.map((s) => s.scene).join(',');
  useEffect(() => {
    void fillClipsFromKept(project.id, lip);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, lipKey]);
  void files; // re-render when a clip is added in this tab

  const make = async () => {
    if (!audio || !source) return;
    setBusy(true);
    setSummary('');
    try {
      const p = await buildSlicePack({ project, scenes, audio, source, tags, withheld, backing, spelling, clips, notebook });
      downloadBlob(p.blob, p.filename, project.id);
      setSummary(`Downloaded ${p.filename}: ${p.entries.length} audio slice${p.entries.length === 1 ? '' : 's'}, ${p.entries.filter((e) => e.has_clip).length} clip${p.entries.filter((e) => e.has_clip).length === 1 ? '' : 's'}, and ${LIPSYNC_NOTEBOOK}.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Lip-sync audio slices" className="mt-4 border-t border-neutral-800 pt-3">
      <h3 className="text-sm font-semibold">Lip-sync audio slices, scene by scene</h3>
      <p className="mt-1 text-xs text-neutral-400">
        Each LIP-SYNC scene's stretch of the {source === 'stem' ? 'vocal stem' : 'song'} as its own WAV file, silent wherever the singer on screen must not sing, with the scene's clip (the one loaded in this tab, or else its newest video kept in this browser), and a Colab notebook that lip-syncs each clip to its slice. {lip.length} LIP-SYNC scene{lip.length === 1 ? '' : 's'}, {withClips} with a clip here.
      </p>
      {missing ? (
        <p className="mt-1 text-xs text-amber-300">Re-add your song (or vocal stem) on <Link to={`/p/${project.id}/setup`} className="underline">Setup</Link> to slice audio for lip sync.</p>
      ) : error ? (
        <p role="alert" className="mt-1 text-xs text-red-300">{error}</p>
      ) : (
        <button type="button" disabled={busy || !audio || lip.length === 0} onClick={() => void make()} className={`${btn} mt-2`}>
          {busy ? 'Building zip…' : !audio ? 'Reading the audio…' : 'Download lip-sync audio slices (.zip)'}
        </button>
      )}
      {summary && <p role="status" className="mt-2 text-xs text-emerald-300">{summary}</p>}
    </section>
  );
}
