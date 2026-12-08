import { useEffect, useRef, useState } from 'react';
import type { ClayScene } from '../../lib/clay/clayScene';
import { frameAt, shotAt } from '../../lib/clay/pose';
import type { RenderShot } from '../../lib/export/shotsBlock';
import type { StagingLayout } from '../../types/blueprint';
import TopDownMap from './TopDownMap';

const btn = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
const FPS = 24;

/** The clay frame at second t of the shot, drawn in this browser; left and right arrows step through the shot. */
function ClayFrame({ shot, t, onStep, label }: { shot: RenderShot; t: number; onStep: (by: number) => void; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const clay = useRef<ClayScene | null>(null);
  const [error, setError] = useState('');
  const key = JSON.stringify(shot);
  const fr = frameAt(shot, t, FPS);
  const frRef = useRef(fr);
  frRef.current = fr;

  useEffect(() => {
    let gone = false;
    const c = canvas.current;
    if (!c) return;
    void import('three').then(async (T) => {
      const { buildClayScene } = await import('../../lib/clay/clayScene');
      if (gone) return;
      try {
        c.width = 960;
        c.height = 540;
        clay.current = buildClayScene(T, c, shot, { w: 960, h: 540 }, FPS);
        clay.current.render(frRef.current);
        setError('');
      } catch {
        setError('This browser has no 3D drawing (WebGL) available, so the frame cannot be drawn.');
      }
    });
    return () => {
      gone = true;
      clay.current?.dispose();
      clay.current = null;
    };
    // The key is the whole shot: new numbers build the scene again.
  }, [key]);

  useEffect(() => {
    clay.current?.render(fr);
  }, [fr]);

  return (
    <div className="relative aspect-video w-full max-w-xl overflow-hidden rounded border border-neutral-800 bg-black">
      <canvas
        ref={canvas}
        tabIndex={0}
        role="img"
        aria-label={label}
        data-frame={fr}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          onStep(e.key === 'ArrowLeft' ? -1 : 1);
        }}
        className="h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
      {error && <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-amber-300">{error}</div>}
    </div>
  );
}

/**
 * The scene's set two ways, Map (from above) and Render (the clay frame as the grey video shows it), with one clock: step through the
 * shot a second at a time with the buttons or the left and right arrow keys, and both show where the camera is at that second.
 */
export default function SetView({ layout, shot, sceneNo }: { layout: StagingLayout; shot: RenderShot; sceneNo: number }) {
  const [tab, setTab] = useState<'map' | 'render'>('map');
  const [t, setT] = useState(0);
  const end = shot.seconds;
  const at = Math.min(t, end);
  const step = (by: number) => setT((v) => Math.min(end, Math.max(0, Math.min(v, end) + by)));
  const moment = shotAt(shot, at, FPS);
  const label = `${at} s`;
  const tabBtn = (v: typeof tab, text: string) => (
    <button type="button" aria-pressed={tab === v} onClick={() => setTab(v)} className={`${btn} ${tab === v ? 'border-accent text-accent' : ''}`}>{text}</button>
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <div role="group" aria-label={`Show scene ${sceneNo}'s set as`} className="flex gap-1.5">
          {tabBtn('map', 'Map')}
          {tabBtn('render', 'Render')}
        </div>
        <div role="group" aria-label="Step through the shot" className="ml-2 flex items-center gap-1.5">
          <button type="button" aria-label="One second back" onClick={() => step(-1)} disabled={at <= 0} className={btn}>◀</button>
          <span className="min-w-[6.5rem] text-center text-xs text-neutral-200" aria-live="polite" data-time>
            {at} s of {end} s
          </span>
          <button type="button" aria-label="One second forward" onClick={() => step(1)} disabled={at >= end} className={btn}>▶</button>
        </div>
      </div>
      {tab === 'map' ? (
        <TopDownMap layout={layout} now={{ ...moment, label }} onStep={step} />
      ) : (
        <ClayFrame shot={shot} t={at} onStep={step} label={`Scene ${sceneNo} clay frame at ${at} s`} />
      )}
      <p className="text-[11px] text-neutral-500">
        Click the {tab === 'map' ? 'map' : 'picture'}, then the left and right arrow keys step one second back or forward. Camera at ({moment.pos.map((v) => v.toFixed(2)).join(', ')}), looking at ({moment.target.map((v) => v.toFixed(2)).join(', ')}).
      </p>
    </div>
  );
}
