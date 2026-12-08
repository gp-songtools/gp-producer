import { useEffect, useRef, useState } from 'react';
import { FlowError, flowFilename, sendToFlow } from '../../lib/flowBridge';
import { flowPromptFor } from '../../lib/flowPrompt';
import { saveClip, thumbToken } from '../../lib/helperExt';
import { useSettingsStore } from '../../store/settingsStore';
import { useFlowStore } from '../../store/flowStore';
import { buildFileTag } from '../../lib/ledger/fileTag';
import type { Scene } from '../../types/blueprint';

type State = { s: 'idle' } | { s: 'sending' } | { s: 'done'; note: string } | { s: 'failed'; message: string };

/** Sends one prompt to Google Flow through the Flow to Agent extension. Needs the extension; otherwise says so. */
export default function FlowSendButton({ scene, title }: { scene: Scene; title: string }) {
  const [state, setState] = useState<State>({ s: 'idle' });
  const abort = useRef<AbortController | null>(null);
  const sentAt = useRef<number | null>(null);
  const helper = useFlowStore((st) => st.helper);
  useEffect(() => () => abort.current?.abort(), []);

  const send = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setState({ s: 'sending' });
    const since = Date.now();
    sentAt.current = since;
    try {
      const r = await sendToFlow(flowPromptFor(scene, useSettingsStore.getState().settings.lipSync), flowFilename(buildFileTag(scene)), { signal: ctrl.signal });
      const tag = buildFileTag(scene);
      const thumb = thumbToken(r.mediaUrl);
      if (thumb) useFlowStore.getState().setThumb(tag, thumb);
      const { helper, autoSave } = useFlowStore.getState();
      let note = r.message ?? 'Flow finished this clip.';
      if (helper === 'ready' && autoSave) {
        setState({ s: 'sending' });
        note += ` ${(await saveClip(tag, { since, seconds: scene.base_sec, thumb })).text}`;
      }
      setState({ s: 'done', note });
    } catch (e) {
      setState({ s: 'failed', message: e instanceof FlowError ? e.message : 'Sending to Flow failed.' });
    }
  };

  /** After the user has played the clip in Flow: save it without generating anything again. */
  const saveNow = async () => {
    setState({ s: 'sending' });
    // Clips that appeared since this page sent the scene, or in the last two hours when it wasn't sent from here.
    const since = sentAt.current ?? Date.now() - 2 * 60 * 60_000;
    const tag = buildFileTag(scene);
    const o = await saveClip(tag, { since, seconds: scene.base_sec, thumb: useFlowStore.getState().thumbs[tag], waitMs: 5_000 });
    setState(o.ok ? { s: 'done', note: o.text } : { s: 'failed', message: o.text });
  };

  return (
    <>
      {state.s === 'sending' ? (
        <button type="button" onClick={() => abort.current?.abort()} className="no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800">Stop waiting</button>
      ) : (
        <button type="button" onClick={send} disabled={!scene.base_prompt.trim()} aria-label={`Send to Flow: ${title}`} title="Sends the words of the prompt only. Flow does not get the scene frame or any character image, so it makes up the person and the place. To keep the frame and the character, open Flow, choose Frames to Video, add the scene frame as the first frame and paste the prompt." className="no-print rounded border border-accent/60 px-2 py-1 text-xs text-accent hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-40">Send to Flow</button>
      )}
      {helper === 'ready' && state.s !== 'sending' && (
        <button type="button" onClick={saveNow} title="Play the clip in Flow once, then click this to save it to your computer. Nothing is generated again." aria-label={`Save clip from Flow: ${title}`} className="no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800">Save clip from Flow</button>
      )}
      {state.s === 'idle' && <span className="no-print text-xs text-amber-300">Words only: Flow won&rsquo;t see the frame or the character image.</span>}
      <span role="status" className={`no-print max-w-xs text-xs ${state.s === 'failed' ? 'text-red-300' : 'text-neutral-400'}`}>
        {state.s === 'sending' ? 'Waiting for Flow…' : state.s === 'done' ? `${state.note} Check the clip in Flow, then tick the checklist.` : state.s === 'failed' ? state.message : ''}
      </span>
    </>
  );
}
