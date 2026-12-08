import { useState } from 'react';
import { ACT_KINDS, MAX_ACTS, newAct, parseAct, parseDirection, usesDirection } from '../../lib/figureActs';
import type { FigureAct, LayoutFigure } from '../../types/blueprint';

const box = 'rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100';
const small = 'no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800';

/**
 * A stand-in's facing and its timed actions (head turn, body turn, lean, nod, shake) as numbers, so the SHOTS block carries them
 * and nothing is added by hand in Colab. Times are seconds into the clip. The prompt's sentence about the action is the figure's
 * "how it moves" text, which is still yours to write.
 */
export default function FigureFields({ n, figure, clip, onChange }: { n: number; figure: LayoutFigure; clip: number; onChange: (next: LayoutFigure) => void }) {
  const [bad, setBad] = useState('');
  // Bumped when typed text is refused, so the boxes show the saved numbers again (not on every save, which would drop focus).
  const [rev, setRev] = useState(0);
  const refuse = (m: string) => {
    setBad(m);
    setRev((r) => r + 1);
  };
  const acts = figure.acts ?? [];
  const setActs = (next: FigureAct[]) => onChange({ ...figure, acts: next.length ? next : undefined });
  const fx = figure.face?.[0];
  const fy = figure.face?.[1];

  const commitFace = (x: string, y: string) => {
    if (x.trim() === '' && y.trim() === '') {
      setBad('');
      onChange({ ...figure, face: undefined });
      return;
    }
    const d = parseDirection(x, y);
    if (!d) return refuse('Facing needs two numbers (x and y), not both zero, or both left blank. The old numbers are back.');
    setBad('');
    onChange({ ...figure, face: d });
  };

  // The default heights the render uses when none is set: the first figure tall, the second short, and so on (lib/export/shotsBlock.ts).
  const defaultHeight = (n - 1) % 2 === 0 ? 1.4 : 1.0;
  const commitHeight = (text: string) => {
    const t = text.trim().replace(',', '.');
    if (t === '') {
      setBad('');
      if (figure.bodyHeight !== undefined) onChange({ ...figure, bodyHeight: undefined });
      return;
    }
    const v = Number(t);
    if (!Number.isFinite(v) || v < 0.5 || v > 3) return refuse('Body height is metres between 0.5 and 3. The old number is back.');
    setBad('');
    if (v !== figure.bodyHeight) onChange({ ...figure, bodyHeight: v });
  };

  const commitAct = (i: number, kind: FigureAct['kind'], start: string, end: string, a: string, b: string) => {
    const r = parseAct(kind, start, end, a, b, clip);
    if (typeof r === 'string') return refuse(`Action ${i + 1}: ${r} The old numbers are back.`);
    setBad('');
    setActs(acts.map((x, j) => (j === i ? r : x)));
  };

  return (
    <fieldset className="space-y-1 rounded border border-neutral-800 p-2 text-xs text-neutral-400">
      <legend className="px-1 text-neutral-300">Figure {n}: height, facing and timed actions</legend>
      <div className="flex flex-wrap items-center gap-2">
        <span>Body height (m)</span>
        <input type="text" inputMode="decimal" aria-label={`Figure ${n}: body height in metres`} defaultValue={figure.bodyHeight ?? ''} key={`h${rev}-${figure.bodyHeight}`} placeholder={String(defaultHeight)} className={`${box} w-14`} onBlur={(e) => commitHeight(e.target.value)} />
        <span className="text-neutral-500">The height of the shoulders (the head sits on top and is drawn about twice life size): about 1.5 for a standing adult, 1.0 for a short one or a child, about 0.95 for a seated adult. Blank is {defaultHeight}.</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span>Facing (x, y)</span>
        <input type="text" inputMode="decimal" aria-label={`Figure ${n}: facing x`} defaultValue={fx ?? ''} key={`fx${rev}`} id={`fx${n}`} className={`${box} w-14`} onBlur={(e) => commitFace(e.target.value, (document.getElementById(`fy${n}`) as HTMLInputElement).value)} />
        <input type="text" inputMode="decimal" aria-label={`Figure ${n}: facing y`} defaultValue={fy ?? ''} key={`fy${rev}`} id={`fy${n}`} className={`${box} w-14`} onBlur={(e) => commitFace((document.getElementById(`fx${n}`) as HTMLInputElement).value, e.target.value)} />
        <span className="text-neutral-500">The camera is at negative y: (0, -1) faces it. Blank keeps the default.</span>
      </div>
      {acts.map((a, i) => {
        const id = `act${n}-${i}`;
        const read = (suffix: string) => (document.getElementById(`${id}${suffix}`) as HTMLInputElement | HTMLSelectElement).value;
        const go = () => commitAct(i, read('k') as FigureAct['kind'], read('s'), read('e'), read('a'), read('b'));
        return (
          <div key={`${i}-${a.kind}-${rev}`} className="flex flex-wrap items-center gap-2">
            <span>{i + 1}.</span>
            <span>from</span>
            <input id={`${id}s`} type="text" inputMode="decimal" aria-label={`Figure ${n} action ${i + 1}: start second`} defaultValue={a.start} onBlur={go} className={`${box} w-12`} />
            <span>to</span>
            <input id={`${id}e`} type="text" inputMode="decimal" aria-label={`Figure ${n} action ${i + 1}: end second`} defaultValue={a.end} onBlur={go} className={`${box} w-12`} />
            <span>s, it</span>
            <select id={`${id}k`} aria-label={`Figure ${n} action ${i + 1}: what it does`} defaultValue={a.kind} onChange={(e) => { const k = e.target.value as FigureAct['kind']; setActs(acts.map((x, j) => (j === i ? (usesDirection(k) ? { kind: k, start: x.start, end: x.end, toward: x.toward ?? [-1, -0.8] } : { kind: k, start: x.start, end: x.end, degrees: x.degrees ?? 10 }) : x))); }} className={box}>
              {ACT_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
            {usesDirection(a.kind) ? (
              <>
                <input id={`${id}a`} type="text" inputMode="decimal" aria-label={`Figure ${n} action ${i + 1}: direction x`} defaultValue={a.toward?.[0] ?? ''} onBlur={go} className={`${box} w-14`} />
                <input id={`${id}b`} type="text" inputMode="decimal" aria-label={`Figure ${n} action ${i + 1}: direction y`} defaultValue={a.toward?.[1] ?? ''} onBlur={go} className={`${box} w-14`} />
              </>
            ) : (
              <>
                <input id={`${id}a`} type="text" inputMode="decimal" aria-label={`Figure ${n} action ${i + 1}: degrees`} defaultValue={a.degrees ?? ''} onBlur={go} className={`${box} w-14`} />
                <input id={`${id}b`} type="hidden" defaultValue="" />
                <span>degrees</span>
              </>
            )}
            <button type="button" aria-label={`Remove figure ${n} action ${i + 1}`} onClick={() => setActs(acts.filter((_, j) => j !== i))} className={small}>Remove</button>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={acts.length >= MAX_ACTS} onClick={() => setActs([...acts, newAct(clip)])} className={`${small} disabled:opacity-40`}>Add a timed action</button>
        <span className="text-neutral-500">Each lasts at least 0.8 s. Only the head turn has been seen working; the others are untested.</span>
      </div>
      {bad && <p role="alert" className="text-red-300">{bad}</p>}
    </fieldset>
  );
}
