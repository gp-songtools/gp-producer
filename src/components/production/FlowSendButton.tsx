import { useEffect, useRef, useState } from 'react';
import { FlowError, flowFilename, sendToFlow } from '../../lib/flowBridge';

type State = { s: 'idle' } | { s: 'sending' } | { s: 'done'; note: string } | { s: 'failed'; message: string };

/** Sends one prompt to Google Flow through the Flow Connector extension. Needs the extension; otherwise says so. */
export default function FlowSendButton({ prompt, fileTag, title }: { prompt: string; fileTag: string; title: string }) {
  const [state, setState] = useState<State>({ s: 'idle' });
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const send = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setState({ s: 'sending' });
    try {
      const r = await sendToFlow(prompt, flowFilename(fileTag), { signal: ctrl.signal });
      setState({ s: 'done', note: r.message ?? 'Flow finished this clip.' });
    } catch (e) {
      setState({ s: 'failed', message: e instanceof FlowError ? e.message : 'Sending to Flow failed.' });
    }
  };

  return (
    <>
      {state.s === 'sending' ? (
        <button type="button" onClick={() => abort.current?.abort()} className="no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800">Stop waiting</button>
      ) : (
        <button type="button" onClick={send} disabled={!prompt.trim()} aria-label={`Send to Flow: ${title}`} className="no-print rounded border border-accent/60 px-2 py-1 text-xs text-accent hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-40">Send to Flow</button>
      )}
      <span role="status" className={`no-print max-w-xs text-xs ${state.s === 'failed' ? 'text-red-300' : 'text-neutral-400'}`}>
        {state.s === 'sending' ? 'Waiting for Flow…' : state.s === 'done' ? `${state.note} Check the clip in Flow, then tick the checklist.` : state.s === 'failed' ? state.message : ''}
      </span>
    </>
  );
}
