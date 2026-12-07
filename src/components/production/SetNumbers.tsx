import { useState } from 'react';
import { moveGroup, parseOne, parseTriple } from '../../lib/layoutEdit';
import { LAYOUT_LIMITS } from '../../schemas/layout';
import type { LayoutObject, StagingLayout } from '../../types/blueprint';

const box = 'rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100';
const small = 'no-print rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
const AX = ['x', 'y', 'z'] as const;
const C = LAYOUT_LIMITS.coord;
const S = LAYOUT_LIMITS.size;

/**
 * Where each object is and how big it is, as numbers, and a way to move several things together by the same amount (the desk, its legs,
 * its lamp and the person at it). The map above redraws as these change. Metres; `size` is half the object's size (an object with a half-size
 * of 0.7 across is 1.4 m wide).
 */
export default function SetNumbers({ layout, onChange }: { layout: StagingLayout; onChange: (next: StagingLayout) => void }) {
  const [bad, setBad] = useState('');
  // Bumped when typed text is refused or a group is moved, so the boxes show the saved numbers (not on every edit, which would drop focus).
  const [rev, setRev] = useState(0);
  const [sel, setSel] = useState<{ o: number[]; f: number[]; c: boolean }>({ o: [], f: [], c: false });
  const [by, setBy] = useState<[string, string, string]>(['0', '0', '0']);
  const refuse = (m: string) => {
    setBad(m);
    setRev((r) => r + 1);
  };
  const setObj = (i: number, patch: Partial<LayoutObject>) => onChange({ ...layout, objects: layout.objects.map((o, j) => (j === i ? { ...o, ...patch } : o)) });
  const toggle = (list: number[], i: number) => (list.includes(i) ? list.filter((x) => x !== i) : [...list, i]);

  const read = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
  const commitTriple = (i: number, kind: 'loc' | 'scale') => {
    const parts = AX.map((a) => read(`o${i}${kind}${a}`));
    const v = kind === 'loc' ? parseTriple(parts, -C, C) : parseTriple(parts, 0.02, S);
    if (!v) return refuse(`Object ${i + 1}: ${kind === 'loc' ? `the position needs three numbers between -${C} and ${C}` : `the half-size needs three numbers between 0.02 and ${S}`}. The old numbers are back.`);
    setBad('');
    setObj(i, kind === 'loc' ? { loc: v } : { scale: v });
  };
  const commitTurn = (i: number) => {
    const v = parseOne(read(`o${i}turn`), -360, 360);
    if (v === null) return refuse(`Object ${i + 1}: the turn needs a number of degrees between -360 and 360. The old number is back.`);
    setBad('');
    const rot = layout.objects[i].rot ?? [0, 0, 0];
    setObj(i, { rot: v === 0 && rot[0] === 0 && rot[1] === 0 ? undefined : [rot[0], rot[1], v] });
  };

  const doMove = () => {
    const d = parseTriple(by, -2 * C, 2 * C);
    if (!d) return setBad('Move by needs three numbers (x, y, z) in metres.');
    const r = moveGroup(layout, { objects: sel.o, figures: sel.f, camera: sel.c }, d);
    if (typeof r === 'string') return setBad(r);
    setBad('');
    setBy(['0', '0', '0']);
    setRev((n) => n + 1);
    onChange(r);
  };

  return (
    <div className="space-y-2 text-xs text-neutral-300">
      <p className="text-neutral-500">
        Metres. Position is the middle of the object: x across, y away from the camera, z up. Half-size is half of how big it is, so 0.7 across means 1.4 m wide. Turn is degrees about the vertical. Change a number and click out of the box; the map updates.
      </p>
      <div className="space-y-1">
        {layout.objects.map((o, i) => (
          <div key={`${i}-${rev}`} className="flex flex-wrap items-center gap-1.5">
            <label className="flex w-52 shrink-0 items-center gap-1 text-neutral-100">
              <input type="checkbox" aria-label={`Move object ${i + 1} with the group`} checked={sel.o.includes(i)} onChange={() => setSel((s) => ({ ...s, o: toggle(s.o, i) }))} />
              {i + 1}. {o.name}
            </label>
            <span className="text-neutral-500">at</span>
            {AX.map((a, k) => <input key={a} id={`o${i}loc${a}`} type="text" inputMode="decimal" aria-label={`Object ${i + 1} position ${a}`} defaultValue={o.loc[k]} onBlur={() => commitTriple(i, 'loc')} className={`${box} w-14`} />)}
            <span className="text-neutral-500">half-size</span>
            {AX.map((a, k) => <input key={a} id={`o${i}scale${a}`} type="text" inputMode="decimal" aria-label={`Object ${i + 1} half-size ${a}`} defaultValue={o.scale[k]} onBlur={() => commitTriple(i, 'scale')} className={`${box} w-14`} />)}
            <span className="text-neutral-500">turn</span>
            <input id={`o${i}turn`} type="text" inputMode="decimal" aria-label={`Object ${i + 1} turn in degrees`} defaultValue={o.rot?.[2] ?? 0} onBlur={() => commitTurn(i)} className={`${box} w-14`} />
          </div>
        ))}
      </div>

      <fieldset className="space-y-1 rounded border border-neutral-800 p-2">
        <legend className="px-1 text-neutral-300">Move several things together</legend>
        <p className="text-neutral-500">Tick the objects above (and anything below) that should move as one, say by how far, and click Move. For example, to widen the gap to the TV, tick the desk top, its legs, the lamp and the person at the desk, and move them 0.4 in x.</p>
        <div className="flex flex-wrap gap-3">
          {layout.figures.map((_, i) => (
            <label key={i} className="flex items-center gap-1">
              <input type="checkbox" aria-label={`Move figure ${i + 1} with the group`} checked={sel.f.includes(i)} onChange={() => setSel((s) => ({ ...s, f: toggle(s.f, i) }))} />
              Figure {i + 1}
            </label>
          ))}
          {layout.camera && (
            <label className="flex items-center gap-1">
              <input type="checkbox" aria-label="Move the camera with the group" checked={sel.c} onChange={(e) => setSel((s) => ({ ...s, c: e.target.checked }))} />
              The camera (start, end and what it looks at)
            </label>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span>Move by</span>
          {AX.map((a, k) => <input key={a} type="text" inputMode="decimal" aria-label={`Move by ${a}`} value={by[k]} onChange={(e) => setBy((b) => b.map((x, j) => (j === k ? e.target.value : x)) as [string, string, string])} className={`${box} w-14`} />)}
          <span className="text-neutral-500">(x, y, z)</span>
          <button type="button" onClick={doMove} className={small}>Move the ticked things</button>
          <button type="button" onClick={() => setSel({ o: [], f: [], c: false })} className={small}>Clear ticks</button>
        </div>
        <p className="text-neutral-500">A figure moves across and away (x, y), never up. Positive x is right, positive y is deeper into the room.</p>
      </fieldset>
      {bad && <p role="alert" className="text-red-300">{bad}</p>}
    </div>
  );
}
