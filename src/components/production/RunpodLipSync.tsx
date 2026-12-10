import { useEffect, useState } from 'react';
import { listResults } from '../../lib/db';
import { Link } from 'react-router-dom';
import { imagesForOwner } from '../../lib/anchorImages';
import { fetchRunpodVideo, relayBase, RUNPOD_COST, RUNPOD_VIDEO_PROMPT, RunpodBlockedError } from '../../lib/api/runpod';
import { sceneWav, type MonoAudio, type Span } from '../../lib/audioSlice';
import { SongDrive } from '../../lib/drive';
import { firstFrame } from '../../lib/lastFrame';
import { keepRunpodVideo, lipSyncSceneOnRunpod, scenePicture } from '../../lib/runpodScene';
import { useClipStore } from '../../store/clipStore';
import { useImageStore } from '../../store/imageStore';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { Scene } from '../../types/blueprint';
import { sceneOwner } from '../../types/project';

const btn = 'rounded border border-sky-800 px-2 py-1 text-xs hover:bg-sky-900/40 disabled:cursor-not-allowed disabled:opacity-40';

export type RunpodStatus = { text: string; bad?: boolean; url?: string } | null;

/**
 * A status line for a RunPod run. When RunPod made the video but would not let this page download it (its video server only allows
 * RunPod's own site), the video plays here from RunPod's link, which needs no permission, so it can be saved from the player.
 */
export function RunpodStatusLine({ status }: { status: RunpodStatus }) {
  if (!status) return null;
  if (status.url)
    return (
      <div role="status" className="space-y-1 text-amber-200" data-runpod-result>
        <p>
          RunPod made the video, but only lets its own website download it. Save it from the player: the ⋮ menu, then <strong>Download</strong> (or right-click, <strong>Save video as…</strong>). Then add the saved file with <strong>Add the lip-synced video</strong>. RunPod keeps it for 7 days. To have the app bring it in by itself, set up the download relay in Settings.{' '}
          <a href={status.url} target="_blank" rel="noreferrer" className="underline">Open the video</a>
        </p>
        <video src={status.url} controls preload="metadata" className="w-full max-w-sm rounded border border-neutral-700" aria-label="The lip-synced video on RunPod" />
      </div>
    );
  return (
    <p role={status.bad ? 'alert' : 'status'} className={status.bad ? 'text-red-300' : 'text-emerald-300'}>
      {status.text}
    </p>
  );
}

/** The message for a failed run. */
export const runpodFailure = (e: unknown): RunpodStatus => ({ text: e instanceof Error ? e.message : String(e), bad: true, url: e instanceof RunpodBlockedError ? e.url : undefined });

/**
 * Lip-syncs the scene on RunPod: its frame (or its clip's first frame) and its masked slice go to RunPod's InfiniteTalk service by
 * temporary Drive links, and the video that comes back becomes the scene's clip. About 2 minutes and $0.25.
 */
export default function RunpodLipSync({ scene, projectId, audio, windows }: { scene: Scene; projectId: string; audio: MonoAudio; windows: Span[] }) {
  const key = useSettingsStore((s) => s.runpodKey);
  const relay = useSettingsStore((s) => s.runpodRelay);
  const endpoint = useSettingsStore((s) => s.runpodVideoEndpoint);
  const [link, setLink] = useState('');
  const frame = useImageStore((s) => imagesForOwner(s.images, sceneOwner(scene.scene))[0]);
  const clip = useClipStore((s) => s.files.get(`${projectId}:${scene.scene}`));
  const [busy, setBusy] = useState(false);
  const [videoPrompt, setVideoPrompt] = useState(RUNPOD_VIDEO_PROMPT);
  const [status, setStatus] = useState<RunpodStatus>(null);
  const current = () => useProjectStore.getState().scenes.find((x) => x.scene === scene.scene) ?? scene;
  const ready = !!key && (!!frame || !!clip) && windows.length > 0;
  // The newest video made for this scene that is not itself a lip-sync result: the one the video test sends.
  const [source, setSource] = useState<Blob | null>(null);
  useEffect(() => {
    let live = true;
    listResults(projectId, scene.scene)
      .then((list) => live && setSource(list.find((r) => !r.generation.lipSynced)?.blob ?? null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [projectId, scene.scene, busy]);
  const videoSource = source ?? clip ?? null;

  const run = (withVideo = false) => {
    const signing = SongDrive.signIn(); // straight from the click, before anything is awaited: Google's popup is blocked otherwise
    setBusy(true);
    setStatus({ text: 'Signing in to Google Drive…' });
    void (async () => {
      try {
        await signing;
        const video = withVideo ? videoSource : null;
        const picture = video ? undefined : await scenePicture(frame?.blob, clip, firstFrame);
        if (!video && !picture) throw new Error('Make or upload the scene frame first.');
        const done = await lipSyncSceneOnRunpod({
          key,
          projectId,
          scene: current(),
          picture: picture ?? undefined,
          video: video ?? undefined,
          endpoint,
          prompt: endpoint ? videoPrompt : undefined,
          wav: sceneWav(audio, scene, windows, 'masked'),
          relay,
          drive: SongDrive,
          onStatus: (text) => setStatus({ text }),
        });
        setStatus({
          text: `${video ? 'RunPod took the video. Check that the camera move and the place are the generated clip\'s, with the mouth now moving. ' : ''}Done in ${done.seconds} s, about $${done.cost.toFixed(2)}. It is now this scene's clip, marked lip-synced: play it above with the song.${done.leftOnDrive.length ? ' Some temporary files named gp-producer-temp-… could not be deleted from your GP Song Tools folder on Drive: delete them by hand.' : ''}`,
        });
      } catch (e) {
        setStatus(runpodFailure(e));
      } finally {
        setBusy(false);
      }
    })();
  };

  /** Brings in a video RunPod already made (by its link) through the relay, and makes it the scene's clip. Free: nothing runs again. */
  const fetchMade = (url: string) => {
    setBusy(true);
    setStatus({ text: 'Downloading the video through your relay…' });
    void (async () => {
      try {
        if (!/^https:\/\/[^/]*runpod\.(ai|io)\//.test(url)) throw new Error('That is not a RunPod video link (it should start with https://image.runpod.ai/…).');
        const blob = await fetchRunpodVideo(url, fetch, relay);
        await keepRunpodVideo(projectId, current(), blob);
        setLink('');
        setStatus({ text: "Added. It is now this scene's clip, marked lip-synced: play it above with the song." });
      } catch (e) {
        setStatus(runpodFailure(e));
      } finally {
        setBusy(false);
      }
    })();
  };

  return (
    <div className="space-y-1.5 rounded border border-emerald-800/60 p-2" aria-label="Lip-sync on RunPod">
      <p>
        <strong className="font-semibold">Lip-sync on RunPod.</strong> Animates the singer's face to this scene's masked slice (InfiniteTalk, on RunPod's GPUs): about 2 minutes and ${RUNPOD_COST.toFixed(2)} a scene, charged to your RunPod credit. The result becomes the scene's clip. RunPod fetches the {frame ? "scene's frame" : "first frame of the scene's clip"} and the slice from temporary links in your Google Drive, deleted when it is done.
      </p>
      {!key && (
        <p className="text-amber-200">
          Add your RunPod API key in Settings first (the gear at the top). <Link to="/help/lip-sync-on-runpod" className="underline">How to get one</Link>.
        </p>
      )}
      {key && !frame && !clip && <p className="text-amber-200">Make or upload the scene frame first: RunPod animates it.</p>}
      {key && windows.length === 0 && <p className="text-amber-200">Nobody sings in this scene's slice, so there is nothing to lip-sync.</p>}
      {endpoint && (
        <div className="space-y-1">
          <label className="block">
            Prompt sent with the video to your endpoint (edit it to say how the person sings: gentle, belting, eyes closed…)
            <textarea aria-label="RunPod video prompt" value={videoPrompt} onChange={(e) => setVideoPrompt(e.target.value)} rows={3} className="mt-1 w-full rounded border border-neutral-700 bg-neutral-950 p-1.5 text-xs text-neutral-100" />
          </label>
          {videoPrompt !== RUNPOD_VIDEO_PROMPT && (
            <button type="button" onClick={() => setVideoPrompt(RUNPOD_VIDEO_PROMPT)} className={btn}>Back to the default prompt</button>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !ready} onClick={() => run()} className={btn}>
          {busy ? 'Working…' : `Lip-sync on RunPod ($${RUNPOD_COST.toFixed(2)})`}
        </button>
        <button
          type="button"
          disabled={busy || !key || !videoSource || windows.length === 0}
          onClick={() => run(true)}
          className={btn}
          title={endpoint ? "Sends the scene's generated video (the newest one that is not a lip-sync result) to your own InfiniteTalk endpoint, which re-times the mouth and keeps the camera move and the place. Billed per GPU second on your RunPod account; the first run after a rest is slow while a GPU starts." : "A test: sends the scene's generated video to RunPod's ready-made service, which is documented for a still only, so it will probably refuse. For video lip sync, set up your own InfiniteTalk endpoint in Settings."}
        >
          {endpoint ? 'Lip-sync the scene\u2019s video (your endpoint)' : `Test: lip-sync the scene\u2019s video instead (about $${RUNPOD_COST.toFixed(2)})`}
        </button>
      </div>
      {endpoint && (
        <p className="text-neutral-400" data-testid="endpoint-cost">
          Your endpoint, for a 10-second scene at 1280×720: about 7 minutes and $0.20 on a 32 GB PRO GPU, billed by the second. That is the first run after a rest, while a GPU starts; the next one soon after is quicker.
        </p>
      )}
      {key && !videoSource && <p className="text-neutral-400">The video test needs a video made or added on this scene first.</p>}
      <RunpodStatusLine status={status} />
      {relayBase(relay) && status?.url && (
        <button type="button" disabled={busy} onClick={() => fetchMade(status.url!)} className={btn}>
          Try the download again through the relay
        </button>
      )}
      {relayBase(relay) && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`rp-link-${scene.scene}`} className="text-neutral-400">Already made it? Paste its RunPod link:</label>
          <input
            id={`rp-link-${scene.scene}`}
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://image.runpod.ai/…/result.mp4"
            spellCheck={false}
            className="min-w-0 flex-1 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-xs"
          />
          <button type="button" disabled={busy || !link.trim()} onClick={() => fetchMade(link.trim())} className={btn}>
            Add it as the clip (free)
          </button>
        </div>
      )}
    </div>
  );
}
