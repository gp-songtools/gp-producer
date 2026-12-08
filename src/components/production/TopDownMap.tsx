import { topDownOf } from '../../lib/topDown';
import type { StagingLayout } from '../../types/blueprint';

const W = 560;

/**
 * A map of the set seen from above, drawn from the layout's numbers: the camera's path and what it sees at the start and the end,
 * every object's footprint, and the figures. The camera is at the bottom looking up the page: x is across, y is away from the camera.
 * The squares of the grid are one metre. Redrawn live as the numbers change, so a change can be seen before the clay is rendered.
 */
/** `labels`: write each object's name on it (for a clay model, where there is no camera and the names are the point). */
export default function TopDownMap({ layout, labels = false }: { layout: StagingLayout; labels?: boolean }) {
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
  const summary = `Top-down map of the set: ${layout.objects.length} objects, ${layout.figures.length} figures${t.camera ? `, camera from (${t.camera.start.map((v) => v.toFixed(1)).join(', ')}) ${t.camera.arc ? `around a ${Math.abs(t.camera.arc)}-degree arc ` : ''}to (${t.camera.end.map((v) => v.toFixed(1)).join(', ')})` : ''}.`;

  return (
    <figure className="space-y-1">
      <svg role="img" aria-label={summary} viewBox={`0 0 ${(maxX - minX) * m} ${H}`} className="w-full max-w-xl rounded border border-neutral-800 bg-neutral-950">
        {gridX.map((x) => (
          <g key={`x${x}`}>
            <line x1={X(x)} x2={X(x)} y1={0} y2={H} stroke="#262626" strokeWidth={x === 0 ? 1.5 : 0.5} />
            {x % 2 === 0 && <text x={X(x) + 2} y={H - 3} fontSize={9} fill="#737373">{x}</text>}
          </g>
        ))}
        {gridY.map((y) => (
          <g key={`y${y}`}>
            <line y1={Y(y)} y2={Y(y)} x1={0} x2={(maxX - minX) * m} stroke="#262626" strokeWidth={y === 0 ? 1.5 : 0.5} />
            {y % 2 === 0 && <text x={2} y={Y(y) - 2} fontSize={9} fill="#737373">{y}</text>}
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
              <text x={X(s.cx) + s.r * m + 2} y={Y(s.cy) + 3} fontSize={10} fill="#fbbf24">{s.label.replace('Figure ', '')}</text>
            </g>
          );
        })}
        {labels &&
          t.shapes.map((s, i) => {
            if (s.kind !== 'box' && s.kind !== 'ellipse') return null;
            const [cx, cy] = s.kind === 'box' ? [s.points.reduce((a, p) => a + p[0], 0) / s.points.length, s.points.reduce((a, p) => a + p[1], 0) / s.points.length] : [s.cx, s.cy];
            return <text key={`l${i}`} x={X(cx)} y={Y(cy) + 3} fontSize={10} textAnchor="middle" fill="#f5f5f5" stroke="#0a0a0a" strokeWidth={2.5} paintOrder="stroke">{s.label.replace(/^the /, '')}</text>;
          })}
        {t.camera && (
          <>
            <polyline points={pts(t.camera.path)} fill="none" stroke="#38bdf8" strokeWidth={2.5} />
            <circle cx={X(t.camera.start[0])} cy={Y(t.camera.start[1])} r={4} fill="#0a0a0a" stroke="#38bdf8" strokeWidth={2} />
            <circle cx={X(t.camera.end[0])} cy={Y(t.camera.end[1])} r={5} fill="#38bdf8" />
            <path d={`M${X(t.camera.target[0]) - 5},${Y(t.camera.target[1])} h10 M${X(t.camera.target[0])},${Y(t.camera.target[1]) - 5} v10`} stroke="#38bdf8" strokeWidth={1.5} />
          </>
        )}
      </svg>
      <figcaption className="text-xs text-neutral-500">
        {!t.camera ? 'From above, with the main view looking up the page. Each square is 1 metre; x runs across, y runs away from the main view. Grey: objects, with their names.' : <>From above, the camera at the bottom looking up the page. Each square is 1 metre; x runs across, y runs away from the camera. Blue: the camera path (open dot = start, solid dot = end, + = what it looks at; a curve is an arc around it) and what it sees at the start (dashed) and the end at a {t.camera ? t.camera.lens : 35} mm lens. Grey: objects. Yellow: figures (number), with a line for the way a standing one faces. Hover a shape for its name.</>}
      </figcaption>
    </figure>
  );
}
