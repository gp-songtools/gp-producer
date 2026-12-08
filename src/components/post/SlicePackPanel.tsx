import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSongSamples } from '../../hooks/useSongSamples';
import { imagesForOwner } from '../../lib/anchorImages';
import { RUNPOD_COST } from '../../lib/api/runpod';
import { sceneWav, vocalWindowsForScene } from '../../lib/audioSlice';
import type { StopTag } from '../../lib/brief';
import { SongDrive } from '../../lib/drive';
import { firstFrame } from '../../lib/lastFrame';
import { lipSyncSceneOnRunpod, scenePicture } from '../../lib/runpodScene';
import { useImageStore } from '../../store/imageStore';
import { useSettingsStore } from '../../store/settingsStore';
import { sceneOwner } from '../../types/project';
import { runpodFailure, RunpodStatusLine, type RunpodStatus } from '../production/RunpodLipSync';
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
  const runpodKey = useSettingsStore((s) => s.runpodKey);
  const runpodRelay = useSettingsStore((s) => s.runpodRelay);
  const images = useImageStore((s) => s.images);
  const [rp, setRp] = useState<Record<number, RunpodStatus>>({});
  const [rpBusy, setRpBusy] = useState(false);
  // The scenes RunPod can do: someone sings in the slice, and there is a frame or a clip to animate.
  const singing = lip.filter((s) => vocalWindowsForScene(s, project.lrcLines, tags, backing).length > 0);
  const runnable = singing.filter((s) => imagesForOwner(images, sceneOwner(s.scene)).length > 0 || clips.has(s.scene));

  const runAll = () => {
    const signing = SongDrive.signIn(); // straight from the click: Google's popup is blocked otherwise
    setRpBusy(true);
    void (async () => {
      try {
        await signing;
        if (!audio) return;
        const cost = (runnable.length * RUNPOD_COST).toFixed(2);
        if (!window.confirm(`Lip-sync ${runnable.length} scene${runnable.length === 1 ? '' : 's'} on RunPod, all at once: about $${cost} from your RunPod credit, a few minutes in all. Each result becomes its scene's clip.`)) return;
        setRp(Object.fromEntries(runnable.map((s) => [s.scene, { text: 'Waiting…' }])));
        await Promise.allSettled(
          runnable.map(async (s) => {
            const say = (st: RunpodStatus) => setRp((cur) => ({ ...cur, [s.scene]: st }));
            try {
              const frame = imagesForOwner(useImageStore.getState().images, sceneOwner(s.scene))[0];
              const picture = await scenePicture(frame?.blob, useClipStore.getState().get(project.id, s.scene), firstFrame);
              if (!picture) throw new Error('No frame or clip to animate.');
              const windows = vocalWindowsForScene(s, project.lrcLines, tags, backing);
              const done = await lipSyncSceneOnRunpod({
                key: runpodKey,
                relay: runpodRelay,
                projectId: project.id,
                scene: useProjectStore.getState().scenes.find((x) => x.scene === s.scene) ?? s,
                picture,
                wav: sceneWav(audio, s, windows, 'masked'),
                drive: SongDrive,
                onStatus: (text) => say({ text }),
              });
              const left = done.leftOnDrive.length ? ' Some temporary gp-producer-temp-… files stayed on Drive: remove them by hand.' : '';
              say({ text: `Done in ${done.seconds} s, about $${done.cost.toFixed(2)}: now the scene's clip.${left}` });
            } catch (e) {
              say(runpodFailure(e));
            }
          }),
        );
      } catch (e) {
        setRp({ 0: runpodFailure(e) });
      } finally {
        setRpBusy(false);
      }
    })();
  };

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
      <div className="mt-3 space-y-1.5 text-xs" aria-label="Lip-sync all on RunPod">
        <p className="text-neutral-400">
          Or skip the notebook: lip-sync every LIP-SYNC scene on RunPod straight from here, all at once, about ${RUNPOD_COST.toFixed(2)} a scene. Each result becomes its scene's clip. {runnable.length} of {lip.length} can go: each needs someone singing in its slice and a frame or a clip.
        </p>
        {!runpodKey ? (
          <p className="text-amber-300">Add your RunPod API key in Settings to use this. <Link to="/help/lip-sync-on-runpod" className="underline">How</Link>.</p>
        ) : (
          <button type="button" disabled={rpBusy || !audio || runnable.length === 0} onClick={runAll} className={btn}>
            {rpBusy ? 'Working…' : `Lip-sync all on RunPod (${runnable.length}, about $${(runnable.length * RUNPOD_COST).toFixed(2)})`}
          </button>
        )}
        {Object.keys(rp).length > 0 && (
          <ul className="space-y-1">
            {Object.entries(rp).map(([n, st]) => (
              <li key={n}>
                {n !== '0' && <span className="font-medium">Scene {n}: </span>}
                <RunpodStatusLine status={st} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
