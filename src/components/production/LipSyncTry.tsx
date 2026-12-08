import { useState } from 'react';
import { useBlobUrl } from '../../hooks/useBlobUrl';
import { imagesForOwner } from '../../lib/anchorImages';
import { encodeWav, maskSamples, sliceSamples, type MonoAudio, type Span } from '../../lib/audioSlice';
import { generateOmni, omniCost, OMNI_MAX_SEC, OMNI_MIN_SEC } from '../../lib/api/omni';
import { canMuxAudio, stillWithAudio } from '../../lib/clay/stillWithAudio';
import { putResult } from '../../lib/db';
import { downloadBlob } from '../../lib/download';
import { takeAsClip } from '../../lib/keptClips';
import { videoSeconds } from '../../lib/lastFrame';
import { buildFileTag } from '../../lib/ledger/fileTag';
import { useImageStore } from '../../store/imageStore';
import { useProjectStore } from '../../store/projectStore';
import RunpodLipSync from './RunpodLipSync';
import { useSettingsStore } from '../../store/settingsStore';
import type { Generation, Scene } from '../../types/blueprint';
import { sceneOwner } from '../../types/project';

const btn = 'rounded border border-sky-800 px-2 py-1 text-xs hover:bg-sky-900/40 disabled:cursor-not-allowed disabled:opacity-40';
const money = (n: number) => `$${n.toFixed(2)}`;

export type Probe = 'omni-audio' | 'omni-muxed';

/** The words sent with each probe. */
export function probePrompt(p: Probe): string {
  return p === 'omni-audio'
    ? 'Start from the attached image as the first frame. The attached audio is the song for this shot, and the person in the picture is singing it. Move their lips and jaw exactly in time with the sung words in the audio, syllable by syllable, and keep the mouth closed wherever the audio is silent. Keep the same person, framing and light; the camera holds still. Use the attached audio as the soundtrack, unchanged.'
    : "Keep the exact audio track and vocal timing from the input video. Animate the person's mouth to lip-sync precisely to the sung words in that audio, syllable by syllable, and keep the mouth closed wherever the audio is silent. Keep the same person, framing and light; the camera holds still.";
}

/** Test B in words that do not mention lips, mouths or syncing a person to audio, in case those are what Google's filter objects to. */
export const PLAIN_B = 'Bring this still picture to life as a short music video shot. The person in it sings along with the soundtrack of this video. Keep the soundtrack exactly as it is, and keep the same person, framing and light; the camera holds still.';

/** Whole seconds Omni can make for a scene this long (3 to 15). */
export const probeSeconds = (scene: Pick<Scene, 'start_sec' | 'end_sec'>) => Math.min(OMNI_MAX_SEC, Math.max(OMNI_MIN_SEC, Math.round(scene.end_sec - scene.start_sec)));

/**
 * Ways to get the scene lip-synced to its slice. Two one-call tests of Gemini Omni (the slice sent as audio; the slice inside a video of the
 * frame), which Google's docs say should not work yet, and adding back a video a lip-sync tool made (the Colab notebook on the Post tab).
 */
export default function LipSyncTry({ scene, projectId, audio, windows }: { scene: Scene; projectId: string; audio: MonoAudio; windows: Span[] }) {
  const geminiKey = useSettingsStore((s) => s.geminiKey);
  const frame = useImageStore((s) => imagesForOwner(s.images, sceneOwner(scene.scene))[0]);
  const [busy, setBusy] = useState(false);
  const [wordsB, setWordsB] = useState(probePrompt('omni-muxed'));
  const [silent, setSilent] = useState(false);
  const [status, setStatus] = useState<{ text: string; bad?: boolean } | null>(null);
  const [result, setResult] = useState<{ blob: Blob; probe: Probe } | null>(null);
  const url = useBlobUrl(result?.blob, result ? `${result.probe}:${result.blob.size}` : undefined);
  const seconds = probeSeconds(scene);
  const cost = omniCost('360p', seconds);
  const current = () => useProjectStore.getState().scenes.find((x) => x.scene === scene.scene) ?? scene;

  const run = async (probe: Probe) => {
    if (!geminiKey || !frame) return;
    if (probe === 'omni-muxed' && !(await canMuxAudio(audio.sampleRate))) {
      setStatus({ text: 'This browser cannot make a video with sound by itself. Use Chrome or Edge for this test.', bad: true });
      return;
    }
    if (!window.confirm(`Run lip-sync test ${probe === 'omni-audio' ? 'A' : 'B'}: one ${seconds}-second clip at 360p with Gemini Omni, about ${money(cost)} if Google makes it. A refusal costs nothing.`)) return;
    setBusy(true);
    setResult(null);
    setStatus({ text: probe === 'omni-muxed' ? 'Making the video of the frame with the song under it, then sending it…' : 'Sending the frame and the audio slice to Google…' });
    try {
      const sung = silent ? new Float32Array(Math.round(seconds * audio.sampleRate)) : maskSamples(sliceSamples(audio, scene.start_sec, scene.start_sec + seconds), audio.sampleRate, windows);
      const r =
        probe === 'omni-audio'
          ? await generateOmni({ apiKey: geminiKey, resolution: '360p', seconds, prompt: probePrompt(probe), images: [frame.blob], audio: encodeWav(sung, audio.sampleRate) })
          : await generateOmni({ apiKey: geminiKey, resolution: '360p', seconds, prompt: wordsB.trim() || probePrompt(probe), video: await stillWithAudio(frame.blob, sung, audio.sampleRate, seconds), task: 'edit' });
      const g: Generation = { interaction: r.interactionId, at: new Date().toISOString(), resolution: '360p', seconds, cost, fromFrame: true, lipSynced: probe };
      await putResult({ id: r.interactionId, projectId, scene: scene.scene, blob: r.video, generation: g, createdAt: Date.now() }).catch(() => undefined);
      setResult({ blob: r.video, probe });
      setStatus({ text: `Google made it (about ${money(cost)}). Play it with its own sound: is it the song, and do the lips follow it? It is kept with the scene's videos; it is not the scene's clip unless you choose it.` });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const filter = /sensitive|prohibited|blocked|safety/i.test(msg);
      setStatus({
        text: `Google refused or failed: ${msg} Nothing was charged for a refusal.${filter ? ` This test sends no words from your scene: only the words in the box${probe === 'omni-muxed' ? ' below' : ''}, the scene's frame and the audio. So the filter objected to one of those. For test B, try "Use plain words" (it does not mention lips, mouths or syncing a person to audio): if that goes through, the words were the problem; if not, it is the frame or the singing.` : ''} Tell Claude what it said.`,
        bad: true,
      });
    } finally {
      setBusy(false);
    }
  };

  const [adding, setAdding] = useState('');
  const addSynced = async (file: File) => {
    setAdding('Adding…');
    try {
      const secs = await videoSeconds(file).catch(() => 0);
      const id = `lipsync-${Date.now()}`;
      const g: Generation = { interaction: id, at: new Date().toISOString(), resolution: '720p', seconds: secs > 0 ? Math.round(secs * 10) / 10 : scene.end_sec - scene.start_sec, cost: 0, uploaded: file.name, lipSynced: 'tool' };
      await putResult({ id, projectId, scene: scene.scene, blob: file, generation: g, createdAt: Date.now() });
      await takeAsClip(projectId, current(), file);
      setAdding(`Added ${file.name}. It is now this scene's clip for Save clips to Drive, marked lip-synced, and plays above with the song.`);
    } catch (e) {
      setAdding(`Could not add it: ${e instanceof Error ? e.message : String(e)}. Storage may be full or unavailable (a private window).`);
    }
  };

  return (
    <div className="space-y-2 border-t border-sky-900/60 pt-2">
      <RunpodLipSync scene={scene} projectId={projectId} audio={audio} windows={windows} />
      <label className="block">
        <span className="font-medium">Add the lip-synced video</span> (from the Colab notebook on the Post tab, a RunPod run whose download was refused, or any lip-sync tool). It becomes this scene's clip.
        <input type="file" accept="video/*" aria-label={`Add the lip-synced video for scene ${scene.scene}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) void addSynced(f); e.target.value = ''; }} className="mt-1 block w-full text-xs" />
      </label>
      {adding && <p role="status" className="text-emerald-300">{adding}</p>}

      <details className="rounded border border-sky-900/60 p-2">
        <summary className="cursor-pointer">Test whether Gemini Omni can lip-sync to the song (two one-call tests, about {money(cost)} each)</summary>
        <div className="mt-1.5 space-y-1.5">
          <p className="text-sky-200">
            Google's documentation says Omni does not take audio yet and ignores the sound of a video it edits, so both tests will probably be refused or come back with invented singing. They find out for certain. Each makes one {seconds}-second 360p clip from the scene's frame. <strong>Test A</strong> sends this slice as an audio file next to the frame. <strong>Test B</strong> makes a video of the frame with the slice as its sound and asks Omni to edit it, keeping the sound. Omni making up its own singing does not count: only lips that follow your song do.
          </p>
          {!geminiKey && <p className="text-amber-300">Add your Gemini API key in Settings first.</p>}
          {!frame && <p className="text-amber-300">Make or upload the scene's frame first: both tests start from it.</p>}
          <label className="block">
            Test B's words (sent exactly as written; nothing from the scene is added)
            <textarea rows={3} value={wordsB} onChange={(e) => setWordsB(e.target.value)} aria-label="Words for lip-sync test B" className="mt-1 w-full rounded border border-sky-900 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setWordsB(PLAIN_B)} className={btn}>Use plain words</button>
            <button type="button" onClick={() => setWordsB(probePrompt('omni-muxed'))} className={btn}>Back to the lip-sync words</button>
          </div>
          <label className="flex items-start gap-1.5">
            <input type="checkbox" checked={silent} onChange={(e) => setSilent(e.target.checked)} className="mt-0.5" />
            <span>Send silence instead of the song (to find what the filter objects to: if a test with silence goes through and the same test with the song is refused, the filter is listening to the singing).</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || !geminiKey || !frame} onClick={() => void run('omni-audio')} className={btn}>Test A: send the slice as audio</button>
            <button type="button" disabled={busy || !geminiKey || !frame} onClick={() => void run('omni-muxed')} className={btn}>Test B: send it inside a video</button>
          </div>
          {status && <p role={status.bad ? 'alert' : 'status'} className={status.bad ? 'text-red-300' : 'text-emerald-300'}>{status.text}</p>}
          {url && result && (
            <div className="space-y-1">
              <video src={url} controls playsInline className="w-full max-w-md rounded border border-sky-900" aria-label={`Lip-sync test ${result.probe === 'omni-audio' ? 'A' : 'B'} result`} />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => downloadBlob(result.blob, buildFileTag(scene).replace(/\.mp4$/, `_lipsync_test_${result.probe === 'omni-audio' ? 'A' : 'B'}.mp4`), projectId)} className={btn}>Download</button>
                <button type="button" onClick={() => void takeAsClip(projectId, current(), result.blob)} className={btn}>Use as the scene's clip</button>
              </div>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
