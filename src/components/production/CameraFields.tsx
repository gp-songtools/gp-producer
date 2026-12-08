import { useEffect, useState } from 'react';
import { parsePoint } from '../../lib/cameraPoint';
import { cameraTravel, settleArc } from '../../lib/cameraPath';
import { LAYOUT_LIMITS } from '../../schemas/layout';
import type { LayoutCamera, Vec3 } from '../../types/blueprint';

const nums = 'w-full rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100';
const KEYS = ['start', 'end', 'target', 'target_end'] as const;
const LABELS = { start: 'Start', end: 'End', target: 'Looking at', target_end: 'Looking at (end)' } as const;
type Key = (typeof KEYS)[number];
const AXES = ['x', 'y', 'z'] as const;
const LIMIT = LAYOUT_LIMITS.coord;

/** Text for one point, so half-typed numbers survive until the box is left. */
const text = (v: Vec3) => v.map((n) => String(n));

/**
 * The scene's camera path as numbers: where it starts, where it ends and what it looks at. The prompt's move length and the SHOTS block
 * both come from these, so they always agree with the render. Metres; the camera starts at negative y and looks along +y, so a smaller
 * (more negative) y on the end point pulls the camera back.
 */
/** The numbers shown for each point; the end's look point is blank when the camera keeps looking at the same point. */
const drafts = (c: LayoutCamera): Record<Key, string[]> => ({ start: text(c.start), end: text(c.end), target: text(c.target), target_end: c.target_end ? text(c.target_end) : ['', '', ''] });

/**
 * `lens` and `onLens`: the lens in mm (blank is 35), shown with the camera because it decides what the camera sees.
 */
export default function CameraFields({ camera, onChange, lens, onLens }: { camera: LayoutCamera; onChange: (next: LayoutCamera) => void; lens?: number; onLens?: (mm: number | undefined) => void }) {
  const [draft, setDraft] = useState<Record<Key, string[]>>(drafts(camera));
  const [lensText, setLensText] = useState(lens ? String(lens) : '');
  const [bad, setBad] = useState('');
  // A new set from Claude (or another scene) replaces the numbers.
  const [arc, setArc] = useState(camera.arc ? String(camera.arc) : '');
  const sig = JSON.stringify([camera.start, camera.end, camera.target, camera.target_end, camera.arc, lens]);
  useEffect(() => {
    setDraft(drafts(camera));
    setArc(camera.arc ? String(camera.arc) : '');
    setLensText(lens ? String(lens) : '');
    setBad('');
  }, [sig]);

  const metres = cameraTravel(camera);
  // With an arc the end point follows from the start, the turn and the end's distance and height, so it is put where the camera really ends.
  const send = (next: LayoutCamera) => onChange(settleArc(next));

  const commit = (key: Key) => {
    // All three end look-point boxes empty: the camera looks at the same point all the way.
    if (key === 'target_end' && draft.target_end.every((v) => !v.trim())) {
      setBad('');
      if (!camera.target_end) return;
      const { target_end: _t, ...rest } = camera;
      void _t;
      return send(rest);
    }
    // Half typed (some boxes still empty): wait until all three have a number.
    if (key === 'target_end' && draft.target_end.some((v) => !v.trim())) return;
    const next = parsePoint(draft[key]);
    if (!next) {
      setBad(`${LABELS[key]} needs three numbers in metres (each between -${LIMIT} and ${LIMIT}). The old numbers are back.`);
      setDraft(drafts(camera));
      return;
    }
    setBad('');
    const was = camera[key];
    if (was && next.every((x, i) => x === was[i])) return;
    send({ ...camera, [key]: next });
  };

  const commitLens = () => {
    const t = lensText.trim().replace(',', '.');
    const v = t === '' ? undefined : Number(t);
    if (v !== undefined && (!Number.isFinite(v) || v < 10 || v > 200)) {
      setBad('The lens is millimetres between 10 and 200 (blank for 35). The old number is back.');
      setLensText(lens ? String(lens) : '');
      return;
    }
    setBad('');
    if (v !== lens) onLens?.(v);
  };

  const commitArc = () => {
    const t = arc.trim().replace(',', '.');
    const v = t === '' ? 0 : Number(t);
    if (!Number.isFinite(v) || Math.abs(v) > 360) {
      setBad('The arc is degrees between -360 and 360 (0 or blank for a straight move). The old number is back.');
      setArc(camera.arc ? String(camera.arc) : '');
      return;
    }
    setBad('');
    if (v === (camera.arc ?? 0)) return;
    const { arc: _old, ...rest } = camera;
    // Going back to a straight move keeps the end where the arc ended, so the camera finishes in the same place.
    send(v ? { ...rest, arc: v } : rest);
  };

  return (
    <fieldset className="space-y-1 rounded border border-neutral-800 p-2">
      <legend className="px-1 text-xs text-neutral-300">Camera path from the set, in metres (the camera starts at negative y and looks toward +y: a more negative y on the end pulls it back)</legend>
      {KEYS.map((key) => (
        <div key={key} className="grid grid-cols-[6rem_1fr_1fr_1fr] items-center gap-2 text-xs text-neutral-400">
          <span>{LABELS[key]}</span>
          {AXES.map((axis, i) => (
            <input
              key={axis}
              type="text"
              inputMode="decimal"
              aria-label={`Camera ${LABELS[key].toLowerCase()} ${axis}`}
              value={draft[key][i]}
              placeholder={key === 'target_end' ? String(camera.target[i]) : undefined}
              onChange={(e) => setDraft((d) => ({ ...d, [key]: d[key].map((s, j) => (j === i ? e.target.value : s)) }))}
              onBlur={() => commit(key)}
              className={nums}
            />
          ))}
        </div>
      ))}
      <p className="text-[11px] text-neutral-500">Looking at (end): where the camera looks when the move ends. Leave it empty to keep looking at the same point all the way.</p>
      {onLens && (
        <div className="grid grid-cols-[6rem_1fr] items-center gap-2 text-xs text-neutral-400">
          <span>Lens (mm)</span>
          <input type="text" inputMode="decimal" aria-label="Camera lens in mm" value={lensText} onChange={(e) => setLensText(e.target.value)} onBlur={commitLens} placeholder="35 (smaller is wider: 20 to 24 for a small room)" className={nums} />
        </div>
      )}
      <div className="grid grid-cols-[6rem_1fr] items-center gap-2 text-xs text-neutral-400">
        <span>Arc (degrees)</span>
        <input type="text" inputMode="decimal" aria-label="Camera arc in degrees" value={arc} onChange={(e) => setArc(e.target.value)} onBlur={commitArc} placeholder="0: a straight line from start to end" className={nums} />
      </div>
      <p className="text-xs text-neutral-500">
        {camera.arc
          ? `The camera travels ${Math.abs(camera.arc)} degrees around the point it looks at, moving to its ${camera.arc > 0 ? 'right' : 'left'} (${metres.toFixed(1)} m of travel${camera.ease ? ', easing in and out' : ''}). The end point only sets its final distance and height; the app moves it onto the arc. Keep the set's walls out of the circle the camera travels.`
          : `The move is ${metres.toFixed(1)} m long${camera.ease ? ', easing in and out' : ''}. The prompt says it to the nearest half metre. Keep the height (z) the same on start and end unless this is a crane move. An arc in degrees swings the camera around what it looks at instead.`}
      </p>
      {bad && <p role="alert" className="text-xs text-red-300">{bad}</p>}
    </fieldset>
  );
}
