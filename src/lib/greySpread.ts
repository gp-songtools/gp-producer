import type { LayoutFigure, LayoutObject, StagingLayout, Vec3 } from '../types/blueprint';
import { projector } from './stagingSuggestion';
import { walkBounds } from './figurePath';

/** The greys the spread may use. The sky is dark grey, so nothing goes below 0.3, and the standard clay is 0.5. */
export const SPREAD_GREYS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8] as const;
const CLAY = 0.5;
/** Two things count as overlapping when the shared part of their rectangles is at least this fraction of the smaller one. */
const OVERLAP = 0.04;

interface Rect { x0: number; x1: number; y0: number; y1: number }
type Box = { lo: Vec3; hi: Vec3; rot?: Vec3 };

function corners({ lo, hi, rot }: Box): Vec3[] {
  const c: Vec3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const h: Vec3 = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2];
  const [rx, ry, rz] = (rot ?? [0, 0, 0]).map((d) => (d * Math.PI) / 180);
  const out: Vec3[] = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    let [x, y, z] = [sx * h[0], sy * h[1], sz * h[2]];
    // Blender's XYZ euler: x first, then y, then z
    [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
    [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
    [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
    out.push([c[0] + x, c[1] + y, c[2] + z]);
  }
  return out;
}

const objectBox = (o: LayoutObject): Box => ({ lo: [o.loc[0] - o.scale[0], o.loc[1] - o.scale[1], o.loc[2] - o.scale[2]], hi: [o.loc[0] + o.scale[0], o.loc[1] + o.scale[1], o.loc[2] + o.scale[2]], rot: o.rot });

/** The space a figure sweeps: its whole walk, its body, its head and a hat. */
function figureBox(f: LayoutFigure): Box {
  const h = f.bodyHeight ?? 1.4;
  const r = 0.3;
  const w = walkBounds(f);
  return { lo: [w.x0 - r, w.y0 - r, 0], hi: [w.x1 + r, w.y1 + r, h + 0.7] };
}

interface Placed extends Rect { depth: number }

function rectOf(box: Box, project: ReturnType<typeof projector>): Placed | null {
  const pts = corners(box).map(project).filter((p): p is NonNullable<typeof p> => !!p);
  if (!pts.length) return null;
  const r = { x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), y1: Math.max(...pts.map((p) => p.y)) };
  // Only the part inside the picture counts.
  const c = { x0: Math.max(-1, r.x0), x1: Math.min(1, r.x1), y0: Math.max(-1, r.y0), y1: Math.min(1, r.y1) };
  const mid = project([(box.lo[0] + box.hi[0]) / 2, (box.lo[1] + box.hi[1]) / 2, (box.lo[2] + box.hi[2]) / 2]);
  return c.x1 > c.x0 && c.y1 > c.y0 ? { ...c, depth: mid?.depth ?? Math.min(...pts.map((p) => p.depth)) } : null;
}

/** Things far apart in depth are told apart by perspective already (a distant hill behind a gate), so only things at a similar distance need different greys. */
const similarDepth = (a: number, b: number) => Math.abs(a - b) <= Math.max(2, 0.35 * Math.min(a, b));

function overlaps(a: Rect, b: Rect): boolean {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  if (w <= 0 || h <= 0) return false;
  const small = Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0));
  return w * h >= small * OVERLAP;
}

export interface Shades {
  /** One per object, in order: a grey for each that is given one, otherwise undefined (the standard 0.5 clay). */
  objects: (number | undefined)[];
  figures: (number | undefined)[];
}

/**
 * Greys for the things in a set so that neighbours which overlap or touch on the picture are told apart, without setting each
 * one by hand. A shade you set yourself is kept and treated as fixed. Low objects lying on the ground count as neighbours of the
 * ground (a cart's lit top face was the same grey as the ground in test 14). Several moments of the clip are checked, because
 * a camera move changes what overlaps what. Stays between 0.3 and 0.8, clear of the dark sky.
 */
export function spreadGreys(layout: StagingLayout, seconds: number): Shades {
  const nO = layout.objects.length;
  const items = [...layout.objects.map((o) => ({ box: objectBox(o), fixed: o.shade, from: 0, low: o.loc[2] - o.scale[2] <= 0.15 && o.loc[2] + o.scale[2] <= 1.2 })), ...layout.figures.map((f) => ({ box: figureBox(f), fixed: f.shade, from: f.rise ? f.rise[0] : 0, low: false }))];
  const n = items.length;
  const edges: Set<number>[] = items.map(() => new Set());
  const onGround = items.map(() => false);
  const times = [0, 0.25, 0.5, 0.75, 1].map((u) => u * seconds);
  for (const t of times) {
    const project = projector(layout, seconds, Math.min(t, seconds));
    const rects = items.map((it) => (t >= it.from ? rectOf(it.box, project) : null));
    for (let i = 0; i < n; i++) {
      if (!rects[i]) continue;
      if (items[i].low) onGround[i] = true;
      for (let j = i + 1; j < n; j++) {
        if (rects[j] && similarDepth(rects[i]!.depth, rects[j]!.depth) && overlaps(rects[i]!, rects[j]!)) {
          edges[i].add(j);
          edges[j].add(i);
        }
      }
    }
  }
  const shade: (number | undefined)[] = items.map((it) => it.fixed);
  const seen = (v: number | undefined) => v ?? CLAY;
  // Most crowded first, so the hardest places get the best contrast.
  const order = items.map((_, i) => i).filter((i) => shade[i] === undefined && (edges[i].size > 0 || onGround[i])).sort((a, b) => edges[b].size + +onGround[b] - (edges[a].size + +onGround[a]));
  for (const i of order) {
    const around = [...edges[i]].map((j) => seen(shade[j]));
    if (onGround[i]) around.push(CLAY);
    let best = CLAY;
    let bestGap = -1;
    for (const g of SPREAD_GREYS) {
      const gap = Math.min(...around.map((a) => Math.abs(a - g)));
      // Ties go to the grey nearest the standard clay, so things only change when it helps.
      if (gap > bestGap + 0.02 || (Math.abs(gap - bestGap) <= 0.02 && Math.abs(g - CLAY) < Math.abs(best - CLAY))) {
        best = g;
        bestGap = gap;
      }
    }
    // Keep the standard grey when it already stands clear of everything around it.
    const keep = Math.min(...around.map((a) => Math.abs(a - CLAY)));
    shade[i] = keep >= 0.2 ? undefined : best;
  }
  return { objects: shade.slice(0, nO), figures: shade.slice(nO) };
}
