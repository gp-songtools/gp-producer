import { useEffect, useState } from 'react';
import { parsePoint } from '../../lib/cameraPoint';
import { LAYOUT_LIMITS } from '../../schemas/layout';
import type { LayoutCamera, Vec3 } from '../../types/blueprint';

const nums = 'w-full rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-xs text-neutral-100';
const KEYS = ['start', 'end', 'target'] as const;
const LABELS = { start: 'Start', end: 'End', target: 'Looking at' } as const;
const AXES = ['x', 'y', 'z'] as const;
const LIMIT = LAYOUT_LIMITS.coord;

/** Text for one point, so half-typed numbers survive until the box is left. */
const text = (v: Vec3) => v.map((n) => String(n));

/**
 * The scene's camera path as numbers: where it starts, where it ends and what it looks at. The prompt's move length and the SHOTS block
 * both come from these, so they always agree with the render. Metres; the camera starts at negative y and looks along +y, so a smaller
 * (more negative) y on the end point pulls the camera back.
 */
export default function CameraFields({ camera, onChange }: { camera: LayoutCamera; onChange: (next: LayoutCamera) => void }) {
  const [draft, setDraft] = useState<Record<(typeof KEYS)[number], string[]>>({ start: text(camera.start), end: text(camera.end), target: text(camera.target) });
  const [bad, setBad] = useState('');
  // A new set from Claude (or another scene) replaces the numbers.
  const sig = JSON.stringify([camera.start, camera.end, camera.target]);
  useEffect(() => {
    setDraft({ start: text(camera.start), end: text(camera.end), target: text(camera.target) });
    setBad('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const metres = Math.hypot(camera.end[0] - camera.start[0], camera.end[1] - camera.start[1], camera.end[2] - camera.start[2]);

  const commit = (key: (typeof KEYS)[number]) => {
    const next = parsePoint(draft[key]);
    if (!next) {
      setBad(`${LABELS[key]} needs three numbers in metres (each between -${LIMIT} and ${LIMIT}). The old numbers are back.`);
      setDraft((d) => ({ ...d, [key]: text(camera[key]) }));
      return;
    }
    setBad('');
    if (next.every((x, i) => x === camera[key][i])) return;
    onChange({ ...camera, [key]: next });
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
              onChange={(e) => setDraft((d) => ({ ...d, [key]: d[key].map((s, j) => (j === i ? e.target.value : s)) }))}
              onBlur={() => commit(key)}
              className={nums}
            />
          ))}
        </div>
      ))}
      <p className="text-xs text-neutral-500">
        The move is {metres.toFixed(1)} m long{camera.ease ? ', easing in and out' : ''}. The prompt says it to the nearest half metre. Keep the height (z) the same on start and end unless this is a crane move.
      </p>
      {bad && <p role="alert" className="text-xs text-red-300">{bad}</p>}
    </fieldset>
  );
}
