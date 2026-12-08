import { useEffect, useRef, useState } from 'react';
import type { ClayScene } from '../../lib/clay/clayScene';
import { renderShotFor } from '../../lib/export/shotsBlock';
import { cameraNumbers, drag, eyeOf, startView, switchMode, turn, walk, zoom, type ModelView } from '../../lib/modelView';
import { placeViewLayout } from '../../lib/places';
import { emptyStaging } from '../../lib/referencePrompt';
import type { Place } from '../../types/project';

const btn = 'rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';
const STEP = 0.25;
const TURN = Math.PI / 24;

/**
 * A clay model you can move around in: circle it from outside (drag, scroll), or walk inside it at eye height (drag to look, W A S D or
 * the arrow keys, or the buttons). Drawn by the same browser renderer as the clay videos, with a darker floor and outlined edges so the
 * furniture reads. Shows where the eye is, as camera numbers a scene can use.
 */
export default function ModelViewer({ place, label }: { place: Place; label: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const clay = useRef<ClayScene | null>(null);
  const [view, setView] = useState<ModelView>(() => startView(place));
  const viewRef = useRef(view);
  viewRef.current = view;
  const [error, setError] = useState('');
  const key = JSON.stringify(place.objects) + String(place.sky);

  // Build the 3D scene for this model; draw at the size of the box.
  useEffect(() => {
    let gone = false;
    const c = canvas.current;
    if (!c) return;
    const size = () => {
      const w = Math.max(320, Math.round((wrap.current?.clientWidth ?? 640) * Math.min(2, window.devicePixelRatio || 1)));
      return { w, h: Math.round((w * 9) / 16) };
    };
    void import('three').then(async (T) => {
      const { buildClayScene, DEFAULT_LOOK } = await import('../../lib/clay/clayScene');
      if (gone) return;
      try {
        const shot = renderShotFor({ scene: 0, base_sec: 1 }, { ...emptyStaging(), enabled: true, layout: { ...placeViewLayout(place), lens: 20 } });
        const { w, h } = size();
        c.width = w;
        c.height = h;
        clay.current = buildClayScene(T, c, shot, { w, h }, 24, DEFAULT_LOOK, { ground: 0.32, edges: true });
        const e = eyeOf(viewRef.current);
        clay.current.view(e.pos, e.target);
      } catch {
        setError('This browser has no 3D drawing (WebGL) available, so the model cannot be shown.');
      }
    });
    const ro = new ResizeObserver(() => {
      if (!clay.current) return;
      const { w, h } = size();
      c.width = w;
      c.height = h;
      clay.current.resize(w, h);
      const e = eyeOf(viewRef.current);
      clay.current.view(e.pos, e.target);
    });
    if (wrap.current) ro.observe(wrap.current);
    return () => {
      gone = true;
      ro.disconnect();
      clay.current?.dispose();
      clay.current = null;
    };
    // The key is the model: a changed model is built again. The view is kept.
  }, [key]);

  // Draw again whenever the view moves.
  useEffect(() => {
    const e = eyeOf(view);
    clay.current?.view(e.pos, e.target);
  }, [view]);

  // Scroll to come closer (a listener that may stop the page scrolling).
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setView((v) => zoom(v, e.deltaY > 0 ? 1.1 : 1 / 1.1));
    };
    c.addEventListener('wheel', onWheel, { passive: false });
    return () => c.removeEventListener('wheel', onWheel);
  }, []);

  const last = useRef<{ x: number; y: number } | null>(null);
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase();
    const walking = view.mode === 'walk';
    const moves: Record<string, (v: ModelView) => ModelView> = walking
      ? { w: (v) => walk(v, STEP, 0), arrowup: (v) => walk(v, STEP, 0), s: (v) => walk(v, -STEP, 0), arrowdown: (v) => walk(v, -STEP, 0), a: (v) => walk(v, 0, -STEP), d: (v) => walk(v, 0, STEP), arrowleft: (v) => turn(v, TURN), arrowright: (v) => turn(v, -TURN) }
      : { arrowleft: (v) => drag(v, -20, 0), arrowright: (v) => drag(v, 20, 0), arrowup: (v) => drag(v, 0, 10), arrowdown: (v) => drag(v, 0, -10), w: (v) => zoom(v, 0.9), s: (v) => zoom(v, 1.1) };
    const f = moves[k];
    if (!f) return;
    e.preventDefault();
    setView(f);
  };
  const cam = cameraNumbers(view);
  const fmt = (v: number[]) => v.map((x) => x.toFixed(2)).join(', ');

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`How to move around the ${label}`}>
        <button type="button" aria-pressed={view.mode === 'orbit'} onClick={() => setView((v) => switchMode(v, 'orbit'))} className={`${btn} ${view.mode === 'orbit' ? 'border-accent text-accent' : ''}`}>Look around</button>
        <button type="button" aria-pressed={view.mode === 'walk'} onClick={() => setView((v) => switchMode(v, 'walk'))} className={`${btn} ${view.mode === 'walk' ? 'border-accent text-accent' : ''}`}>Walk inside</button>
        <button type="button" onClick={() => setView(startView(place))} className={btn}>Reset view</button>
        {view.mode === 'walk' && (
          <>
            <button type="button" aria-label="Turn left" onClick={() => setView((v) => turn(v, TURN * 2))} className={btn}>↺</button>
            <button type="button" aria-label="Step forward" onClick={() => setView((v) => walk(v, STEP * 2, 0))} className={btn}>↑</button>
            <button type="button" aria-label="Step back" onClick={() => setView((v) => walk(v, -STEP * 2, 0))} className={btn}>↓</button>
            <button type="button" aria-label="Turn right" onClick={() => setView((v) => turn(v, -TURN * 2))} className={btn}>↻</button>
          </>
        )}
      </div>
      <div ref={wrap} className="relative aspect-video w-full overflow-hidden rounded border border-neutral-800 bg-black">
        <canvas
          ref={canvas}
          tabIndex={0}
          role="application"
          aria-label={`${label}, in 3D. ${view.mode === 'walk' ? 'Drag to look around; W, A, S, D or the arrow keys to walk and turn.' : 'Drag to circle it; scroll, or W and S, to come closer.'}`}
          className="h-full w-full cursor-grab touch-none outline-none focus-visible:ring-2 focus-visible:ring-accent active:cursor-grabbing"
          onPointerDown={(e) => {
            last.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!last.current) return;
            const dx = e.clientX - last.current.x;
            const dy = e.clientY - last.current.y;
            last.current = { x: e.clientX, y: e.clientY };
            setView((v) => drag(v, dx, dy));
          }}
          onPointerUp={() => (last.current = null)}
          onPointerCancel={() => (last.current = null)}
          onKeyDown={onKey}
        />
        {error && <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-amber-300">{error}</div>}
      </div>
      <p className="text-[11px] text-neutral-500" data-eye>
        {view.mode === 'walk' ? 'Drag to look around. Click the picture, then W, A, S, D or the arrow keys walk and turn. You walk through walls.' : 'Drag to circle the model; scroll to come closer. "Walk inside" puts you in the middle at eye height.'} Eye at ({fmt(cam.pos)}), looking at ({fmt(cam.target)}): the camera numbers for a scene shot from here.
      </p>
    </div>
  );
}
