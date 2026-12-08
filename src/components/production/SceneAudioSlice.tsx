import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useBlobUrl } from '../../hooks/useBlobUrl';
import { useSongSamples } from '../../hooks/useSongSamples';
import { projectStopTags, sceneWav, sliceFileName, vocalWindowsForScene, type SliceKind } from '../../lib/audioSlice';
import { downloadBlob } from '../../lib/download';
import { buildFileTag } from '../../lib/ledger/fileTag';
import { useClipStore } from '../../store/clipStore';
import { useProjectStore } from '../../store/projectStore';
import type { Scene } from '../../types/blueprint';
import LipSyncTry from './LipSyncTry';

const btn = 'rounded border border-sky-800 px-2 py-1 text-xs hover:bg-sky-900/40 disabled:cursor-not-allowed disabled:opacity-40';

/** The file name of a scene's slice: `<file tag>_audio.wav` for the masked one (the one to lip-sync to), `_audio_full.wav` for the raw one. */
export const sliceName = (s: Scene, kind: SliceKind) => (kind === 'masked' ? sliceFileName(buildFileTag(s)) : sliceFileName(buildFileTag(s)).replace(/_audio\.wav$/, '_audio_full.wav'));

/**
 * The scene's stretch of the song as its own audio file, for a lip-sync tool: raw, or masked so it is silent wherever the on-screen
 * singer must not sing. Cut in this browser from the song (or the vocal stem) added on Setup. With the scene's clip, plays the clip
 * muted against the real song, to judge the timing.
 */
export default function SceneAudioSlice({ scene, projectId }: { scene: Scene; projectId: string }) {
  const project = useProjectStore((s) => s.project!);
  const { audio, source, error, missing } = useSongSamples(projectId);
  const [kind, setKind] = useState<SliceKind>('masked');
  const windows = useMemo(() => vocalWindowsForScene(scene, project.lrcLines, projectStopTags(project), project.backingMode ?? 'tag'), [scene, project]);
  const wav = useMemo(() => (audio ? sceneWav(audio, scene, windows, kind) : null), [audio, scene, windows, kind]);
  const url = useBlobUrl(wav ?? undefined, wav ? `${scene.scene}:${kind}:${wav.size}:${JSON.stringify(windows)}:${source}` : undefined);
  const clip = useClipStore((s) => s.files.get(`${projectId}:${scene.scene}`));
  const clipUrl = useBlobUrl(clip, clip ? `${clip.name}:${clip.size}:${clip.lastModified}` : undefined);
  const video = useRef<HTMLVideoElement>(null);
  const sound = useRef<HTMLAudioElement>(null);

  // The clip plays muted and the slice plays with it, kept together on play, pause and seek.
  useEffect(() => {
    const v = video.current;
    const a = sound.current;
    if (!v || !a) return;
    const sync = () => {
      if (Math.abs(a.currentTime - v.currentTime) > 0.04) a.currentTime = v.currentTime;
    };
    const play = () => {
      sync();
      void a.play().catch(() => undefined);
    };
    const pause = () => a.pause();
    v.addEventListener('play', play);
    v.addEventListener('pause', pause);
    v.addEventListener('seeked', sync);
    v.addEventListener('ended', pause);
    return () => {
      v.removeEventListener('play', play);
      v.removeEventListener('pause', pause);
      v.removeEventListener('seeked', sync);
      v.removeEventListener('ended', pause);
    };
  }, [clipUrl, url]);

  const said = windows.length ? windows.map((w) => `${w.start.toFixed(2)}–${w.end.toFixed(2)} s`).join(', ') : 'nowhere (the masked slice is silent)';

  return (
    <div className="mt-2 space-y-1.5 rounded border border-sky-800/60 p-2" aria-label="Scene audio slice">
      <p>
        <strong className="font-semibold">Scene audio slice.</strong> This scene's {(scene.end_sec - scene.start_sec).toFixed(2)} s of the {source === 'stem' ? 'vocal stem' : 'song'}, as a WAV file for a lip-sync tool. The masked slice is silent wherever the singer on screen must not sing: outside the vocal window, after an INSTRUMENTAL or ECHO tag, in a narrator's stretch and on backing vocals. Singing here: <span data-windows>{said}</span>.
      </p>
      {missing ? (
        <p className="text-amber-200" role="note">
          Re-add your song (or vocal stem) on <Link to={`/p/${projectId}/setup`} className="underline">Setup</Link> to slice audio for lip sync. Audio is kept in this tab's memory only, so a reload forgets it.
        </p>
      ) : error ? (
        <p role="alert" className="text-red-300">{error}</p>
      ) : !url ? (
        <p className="text-sky-200">Cutting the slice…</p>
      ) : (
        <>
          <div role="group" aria-label="Which slice" className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={kind === 'masked'} onClick={() => setKind('masked')} className={`${btn} ${kind === 'masked' ? 'border-sky-400 text-sky-50' : ''}`}>Masked to the singing</button>
            <button type="button" aria-pressed={kind === 'raw'} onClick={() => setKind('raw')} className={`${btn} ${kind === 'raw' ? 'border-sky-400 text-sky-50' : ''}`}>Raw slice</button>
          </div>
          <audio ref={sound} src={url} controls={!clipUrl} className={clipUrl ? 'hidden' : 'w-full'} aria-label={`Scene ${scene.scene} audio slice`} data-slice={kind} />
          {clipUrl && (
            <div className="space-y-1">
              <video ref={video} src={clipUrl} controls muted playsInline className="w-full max-w-md rounded border border-sky-900" aria-label={`Scene ${scene.scene} clip with the song`} />
              <p className="text-sky-200">The scene's clip, muted, playing with this slice of the song, to judge the timing.</p>
            </div>
          )}
          <button type="button" onClick={() => wav && downloadBlob(wav, sliceName(scene, kind), projectId)} className={btn}>
            Download audio slice (.wav)
          </button>
          {audio && <LipSyncTry scene={scene} projectId={projectId} audio={audio} windows={windows} />}
        </>
      )}
    </div>
  );
}
