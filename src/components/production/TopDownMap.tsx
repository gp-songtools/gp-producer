import { useEffect, useRef, useState } from 'react';
import { fullMap, scrollBy, zoomAt, type MapView } from '../../lib/mapView';
import { topDownOf } from '../../lib/topDown';
import type { StagingLayout } from '../../types/blueprint';

const W = 560;
/** A figure's footprint on the map, metres (as lib/topDown.ts draws it). */
const FIG_R = 0.3;
const mapBtn = 'rounded border border-neutral-700 px-2 py-0.5 text-xs hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';

/**
 * A map of the set seen from above, drawn from the layout's numbers: the camera's path and what it sees at the start and the end,
 * every object's footprint, and the figures. The camera is at the bottom looking up the page: x is across, y is away from the camera.
 * The squares of the grid are one metre. Redrawn live as the numbers change, so a change can be seen before the clay is rendered.
 */
/** The camera and figures at one moment of the shot, to mark on the map. */
export interface MapMoment {
  pos: readonly number[];
  target: readonly number[];
  figures: { x: number; y: number; yaw: number }[];
  /** For the label, e.g. "3 s". */
  label: string;
}

/**
 * `labels`: write each object's name on it (for a clay model, where there is no camera and the names are the point).
 * `now`: mark where the camera and figures are at one moment. `onStep`: the left and right arrow keys step that moment back and forward
 * (up and down still move the map).
 */
export default function TopDownMap({ layout, labels = false, now, onStep }: { layout: StagingLayout; labels?: boolean; now?: MapMoment; onStep?: (by: number) => void }) {
  const t = topDownOf(layout);
  const { minX, maxX, minY, maxY } = t.bounds;
  const m = Math.min(70, W / (maxX - minX));
  const H = (maxY - minY) * m;
  const X = (x: number) => (x - minX) * m;
  const Y = (y: number) => (maxY - y) * m; // y up the page
  const pts = (p: [number, number][]) => p.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
  const cone = (from: [number, number], to: [number, number], half: number) => {
    const dir = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const len = Math.max(maxY - minY, maxX - minX);
    const edge = (a: number): [number, number] => [from[0] + Math.cos(a) * len, from[1] + Math.sin(a) * len];
    return [from, edge(dir - half), edge(dir + half)] as [number, number][];
  };
  const gridX = Array.from({ length: maxX - minX + 1 }, (_, i) => minX + i);
  const gridY = Array.from({ length: maxY - minY + 1 }, (_, i) => minY + i);
  const Wv = (maxX - minX) * m;
  const [view, setView] = useState<MapView>(fullMap);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const size = useRef({ Wv, H });
  size.current = { Wv, H };
  // Text and markers keep their size on screen as the map zooms.
  const k = 1 / view.z;
  // Mouse wheel or pinch: zoom on the point under the pointer (a listener that may stop the page scrolling).
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const f = Math.exp(-(e.ctrlKey ? e.deltaY * 2 : e.deltaY) / 300);
      setView((v) => zoomAt(v, f, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, size.current.Wv, size.current.H));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  const zoomBy = (f: number) => setView((v) => zoomAt(v, f, 0.5, 0.5, Wv, H));
  const onKey = (e: React.KeyboardEvent) => {
    if (onStep && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      onStep(e.key === 'ArrowLeft' ? -1 : 1);
      return;
    }
    const moves: Record<string, [number, number]> = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] };
    if (moves[e.key]) {
      e.preventDefault();
      setView((v) => scrollBy(v, moves[e.key][0], moves[e.key][1], Wv, H));
    } else if (e.key === '+' || e.key === '=') zoomBy(1.4);
    else if (e.key === '-') zoomBy(1 / 1.4);
  };
  const summary = `Top-down map of the set: ${layout.objects.length} objects, ${layout.figures.length} figures${t.camera ? `, camera from (${t.camera.start.map((v) => v.toFixed(1)).join(', ')}) ${t.camera.arc ? `around a ${Math.abs(t.camera.arc)}-degree arc ` : ''}to (${t.camera.end.map((v) => v.toFixed(1)).join(', ')})` : ''}.`;

  return (
    <figure className="space-y-1">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Zoom the map">
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.4)} className={mapBtn}>+</button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.4)} disabled={view.z === 1} className={mapBtn}>−</button>
        <button type="button" onClick={() => setView(fullMap)} disabled={view.z === 1 && view.x === 0 && view.y === 0} className={mapBtn}>Reset the map</button>
        <span className="text-[11px] text-neutral-500" data-map-zoom>{view.z === 1 ? 'Whole map.' : `${view.z.toFixed(1)}×.`} Scroll the wheel to zoom; drag to move it.</span>
      </div>
      <svg
        ref={svg}
        role="img"
        tabIndex={0}
        aria-label={summary}
        viewBox={`${view.x} ${view.y} ${Wv / view.z} ${H / view.z}`}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const r = e.currentTarget.getBoundingClientRect();
          const dx = (drag.current.x - e.clientX) / r.width;
          const dy = (drag.current.y - e.clientY) / r.height;
          drag.current = { x: e.clientX, y: e.clientY };
          setView((v) => scrollBy(v, dx, dy, Wv, H));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={onKey}
        className="w-full max-w-xl cursor-grab touch-none rounded border border-neutral-800 bg-neutral-950 outline-none focus-visible:ring-2 focus-visible:ring-accent active:cursor-grabbing [&_*]:[vector-effect:non-scaling-stroke]"
      >
        {gridX.map((x) => (
          <g key={`x${x}`}>
            <line x1={X(x)} x2={X(x)} y1={0} y2={H} stroke="#262626" strokeWidth={x === 0 ? 1.5 : 0.5} />
            {x % 2 === 0 && <text x={X(x) + 2 * k} y={view.y + H / view.z - 3 * k} fontSize={9 * k} fill="#737373">{x}</text>}
          </g>
        ))}
        {gridY.map((y) => (
          <g key={`y${y}`}>
            <line y1={Y(y)} y2={Y(y)} x1={0} x2={(maxX - minX) * m} stroke="#262626" strokeWidth={y === 0 ? 1.5 : 0.5} />
            {y % 2 === 0 && <text x={view.x + 2 * k} y={Y(y) - 2 * k} fontSize={9 * k} fill="#737373">{y}</text>}
          </g>
        ))}
        {t.camera && (
          <>
            <polygon points={pts(cone(t.camera.start, t.camera.target, t.camera.halfFov))} fill="#38bdf8" fillOpacity={0.05} stroke="#38bdf8" strokeOpacity={0.25} strokeDasharray="3 3" />
            <polygon points={pts(cone(t.camera.end, t.camera.targetEnd, t.camera.halfFov))} fill="#38bdf8" fillOpacity={0.1} stroke="#38bdf8" strokeOpacity={0.6} />
          </>
        )}
        {t.shapes.map((s, i) => {
          if (s.kind === 'box') return <polygon key={i} points={pts(s.points)} fill="#a3a3a3" fillOpacity={0.35} stroke="#d4d4d4"><title>{s.label}</title></polygon>;
          if (s.kind === 'ellipse') return <ellipse key={i} cx={X(s.cx)} cy={Y(s.cy)} rx={s.rx * m} ry={s.ry * m} fill="#a3a3a3" fillOpacity={0.35} stroke="#d4d4d4"><title>{s.label}</title></ellipse>;
          if (s.kind === 'path') return <polyline key={i} points={pts(s.points)} fill="none" stroke="#fbbf24" strokeDasharray="4 3"><title>{s.label}</title></polyline>;
          const len = s.face ? Math.hypot(s.face[0], s.face[1]) : 0;
          return (
            <g key={i}>
              <circle cx={X(s.cx)} cy={Y(s.cy)} r={s.r * m} fill="#fbbf24" fillOpacity={0.6} stroke="#fbbf24"><title>{s.label}</title></circle>
              {s.face && len > 0 && <line x1={X(s.cx)} y1={Y(s.cy)} x2={X(s.cx + (s.face[0] / len) * 0.7)} y2={Y(s.cy + (s.face[1] / len) * 0.7)} stroke="#fbbf24" strokeWidth={2} />}
              <text x={X(s.cx) + s.r * m + 2 * k} y={Y(s.cy) + 3 * k} fontSize={10 * k} fill="#fbbf24">{s.label.replace('Figure ', '')}</text>
            </g>
          );
        })}
        {labels &&
          t.shapes.map((s, i) => {
            if (s.kind !== 'box' && s.kind !== 'ellipse') return null;
            const [cx, cy] = s.kind === 'box' ? [s.points.reduce((a, p) => a + p[0], 0) / s.points.length, s.points.reduce((a, p) => a + p[1], 0) / s.points.length] : [s.cx, s.cy];
            return <text key={`l${i}`} x={X(cx)} y={Y(cy) + 3 * k} fontSize={10 * k} textAnchor="middle" fill="#f5f5f5" stroke="#0a0a0a" strokeWidth={2.5} paintOrder="stroke">{s.label.replace(/^the /, '')}</text>;
          })}
        {t.camera && (
          <>
            <polyline points={pts(t.camera.path)} fill="none" stroke="#38bdf8" strokeWidth={2.5} />
            <circle cx={X(t.camera.start[0])} cy={Y(t.camera.start[1])} r={4 * k} fill="#0a0a0a" stroke="#38bdf8" strokeWidth={2} />
            <circle cx={X(t.camera.end[0])} cy={Y(t.camera.end[1])} r={5 * k} fill="#38bdf8" />
            <path d={`M${X(t.camera.target[0]) - 5 * k},${Y(t.camera.target[1])} h${10 * k} M${X(t.camera.target[0])},${Y(t.camera.target[1]) - 5 * k} v${10 * k}`} stroke="#38bdf8" strokeWidth={1.5} />
          </>
        )}
        {now && t.camera && (
          <g data-now>
            <polygon points={pts(cone([now.pos[0], now.pos[1]], [now.target[0], now.target[1]], t.camera.halfFov))} fill="#f472b6" fillOpacity={0.12} stroke="#f472b6" strokeOpacity={0.8} />
            {now.figures.map((f, i) => (
              <g key={i}>
                <circle cx={X(f.x)} cy={Y(f.y)} r={FIG_R * m} fill="none" stroke="#f472b6" strokeWidth={2} />
                <line x1={X(f.x)} y1={Y(f.y)} x2={X(f.x + Math.cos(f.yaw) * 0.6)} y2={Y(f.y + Math.sin(f.yaw) * 0.6)} stroke="#f472b6" strokeWidth={2} />
              </g>
            ))}
            <circle cx={X(now.pos[0])} cy={Y(now.pos[1])} r={6 * k} fill="#f472b6" stroke="#0a0a0a" strokeWidth={1.5} />
            <text x={X(now.pos[0]) + 8 * k} y={Y(now.pos[1]) + 4 * k} fontSize={11 * k} fill="#f472b6" stroke="#0a0a0a" strokeWidth={2.5} paintOrder="stroke">{now.label}</text>
          </g>
        )}
      </svg>
      <figcaption className="text-xs text-neutral-500">
        {!t.camera ? 'From above, with the main view looking up the page. Each square is 1 metre; x runs across, y runs away from the main view. Grey: objects, with their names.' : <>From above, the camera at the bottom looking up the page. Each square is 1 metre; x runs across, y runs away from the camera. Blue: the camera path (open dot = start, solid dot = end, + = what it looks at; a curve is an arc around it) and what it sees at the start (dashed) and the end at a {t.camera ? t.camera.lens : 35} mm lens. Grey: objects. Yellow: figures (number), with a line for the way a standing one faces. Hover a shape for its name.{now ? ' Pink: the camera, what it sees and the figures at the second shown.' : ''}</>}
      </figcaption>
    </figure>
  );
}
