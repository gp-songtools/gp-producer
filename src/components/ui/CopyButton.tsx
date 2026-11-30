import { useEffect, useRef, useState } from 'react';

export default function CopyButton({ text, label = 'Copy', className = '', ariaLabel }: { text: string; label?: string; className?: string; /** A fuller name for screen readers when several Copy buttons share a page. */ ariaLabel?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('failed');
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 1800);
  };

  return (
    <>
      <button
        type="button"
        aria-label={state === 'idle' ? ariaLabel : undefined}
        onClick={copy}
        className={`no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 ${className}`}
      >
        {state === 'copied' ? 'Copied ✓' : state === 'failed' ? 'Copy failed: select the text' : label}
      </button>
      {/* Beside the button, not inside it: text changes inside a button aren't announced, a live region next to it is. */}
      <span role="status" className="sr-only">{state === 'copied' ? 'Copied to clipboard' : state === 'failed' ? 'Copy failed' : ''}</span>
    </>
  );
}
