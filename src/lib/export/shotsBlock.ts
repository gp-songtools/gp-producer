import { FIGURE_COLORS } from '../figureColors';
import { spreadGreys } from '../greySpread';
import { pathLength } from '../figurePath';
import type { LayoutCamera, LayoutFigure, LayoutObject, Scene, Staging, StagingCharacter, Vec3 } from '../../types/blueprint';

/** What the render uses when a number is left blank. They are the settings that held up in the manual tests (docs/RENDER_PACK.md). */
export const RENDER_DEFAULTS = {
  arc: 0,
  distance: 16,
  height: 8,
  lens: 35,
  /** First lane, then one more every LANE_GAP metres, so two figures never overlap on screen. */
  lane: -3.6,
  laneGap: 1.8,
  /** Natural walking pace. The second and later figures walk a little slower, as in the tests. */
  paceFirst: 1.2,
  paceOthers: 0.93,
  bodyHeightTall: 1.4,
  bodyHeightShort: 1.0,
} as const;

export interface RenderFigure {
  y: number;
  body_r: number;
  body_h: number;
  head_r: number;
  /** 1 walks left to right across the frame, -1 right to left. */
  direction: 1 | -1;
  span: number;
  /** The rest only come from a scene's own layout. */
  x0?: number;
  face?: [number, number];
  /** A walk along points (x, y), seconds start and end, and where to look after it. `y`, `direction` and `span` then come from the path. */
  path?: [number, number][];
  t?: [number, number];
  face_end?: [number, number];
  hat?: boolean;
  shade?: number;
  /** Red, green and blue, 0 to 1. */
  color?: [number, number, number];
  rise?: [number, number];
  nod?: [number, number, number];
  /** Each as [kind, start s, end s, (dx, dy) or degrees]. */
  acts?: [string, number, number, [number, number] | number][];
}

export interface RenderShot {
  n: number;
  seconds: number;
  orbit_deg: number;
  radius: number;
  height: number;
  lens: number;
  figures: RenderFigure[];
  /** Only from a scene's own layout: a camera path instead of an orbit, the sky level and the set's objects. */
  camera?: LayoutCamera;
  sky?: number;
  objects?: LayoutObject[];
}

const RANGE = {
  arc: [-360, 720],
  distance: [6, 40],
  height: [1, 40],
  lane: [-30, 30],
  walk: [1, 40],
  bodyHeight: [0.5, 3],
} as const;

/** A blank or unreadable entry is "not set"; a number is kept within a sensible range. */
function num(text: string | undefined, [lo, hi]: readonly [number, number]): number | undefined {
  const t = (text ?? '').trim().replace(',', '.');
  if (!t) return undefined;
  const v = Number(t);
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined;
}

const round = (v: number, places = 2) => Number(v.toFixed(places));

function figureFor(c: StagingCharacter, i: number, seconds: number): RenderFigure {
  const r = c.render;
  const tall = i % 2 === 0;
  const bodyH = num(r?.bodyHeight, RANGE.bodyHeight) ?? (tall ? RENDER_DEFAULTS.bodyHeightTall : RENDER_DEFAULTS.bodyHeightShort);
  // A shorter figure is built a little stockier, as the tall and short stand-ins that worked were.
  const lean = RENDER_DEFAULTS.bodyHeightTall - bodyH;
  const pace = i === 0 ? RENDER_DEFAULTS.paceFirst : RENDER_DEFAULTS.paceOthers;
  return {
    y: round(num(r?.lane, RANGE.lane) ?? RENDER_DEFAULTS.lane - RENDER_DEFAULTS.laneGap * i),
    body_r: round(0.3 + lean * 0.2),
    body_h: round(bodyH),
    head_r: round(0.22 - lean * 0.05),
    direction: r?.direction === 'left' ? -1 : r?.direction === 'right' ? 1 : tall ? 1 : -1,
    span: round(num(r?.walk, RANGE.walk) ?? seconds * pace, 1),
  };
}

/** A figure from the scene's own layout. Its body is built from the height the way the lane figures are. */
function layoutFigure(f: LayoutFigure, i: number): RenderFigure {
  const bodyH = f.bodyHeight ?? (i % 2 === 0 ? RENDER_DEFAULTS.bodyHeightTall : RENDER_DEFAULTS.bodyHeightShort);
  const lean = RENDER_DEFAULTS.bodyHeightTall - bodyH;
  const out: RenderFigure = { y: round(f.y), body_r: round(0.3 + lean * 0.2), body_h: round(bodyH), head_r: round(0.22 - lean * 0.05), direction: f.direction ?? 1, span: round(f.span, 1) };
  if (f.path) {
    // A walk along points: the lane numbers are only what the prompt and the warnings read.
    out.path = f.path.map((q) => [round(q[0]), round(q[1])] as [number, number]);
    out.y = out.path[0][1];
    out.span = round(pathLength(out.path), 1);
    out.direction = out.path[out.path.length - 1][0] >= out.path[0][0] ? 1 : -1;
    if (f.t) out.t = [round(f.t[0], 1), round(f.t[1], 1)];
    if (f.faceEnd) out.face_end = [round(f.faceEnd[0]), round(f.faceEnd[1])];
  } else if (f.x0 !== undefined) out.x0 = round(f.x0);
  if (f.face) out.face = [round(f.face[0]), round(f.face[1])];
  if (f.hat) out.hat = true;
  if (f.shade !== undefined) out.shade = round(f.shade);
  if (f.color) out.color = FIGURE_COLORS[f.color];
  if (f.rise) out.rise = [round(f.rise[0], 1), round(f.rise[1], 1)];
  if (f.nod) out.nod = [round(f.nod[0], 1), round(f.nod[1], 1), round(f.nod[2], 1)];
  const acts = (f.acts ?? [])
    .map((a): [string, number, number, [number, number] | number] | null =>
      a.kind === 'look' || a.kind === 'turn' ? (a.toward ? [a.kind, round(a.start, 1), round(a.end, 1), [round(a.toward[0]), round(a.toward[1])]] : null) : a.degrees !== undefined ? [a.kind, round(a.start, 1), round(a.end, 1), round(a.degrees, 1)] : null,
    )
    .filter((a): a is [string, number, number, [number, number] | number] => !!a);
  if (acts.length) out.acts = acts;
  return out;
}

/** The numbers the Colab notebook needs for one scene: camera, and where each stand-in walks. */
export function renderShotFor(scene: Pick<Scene, 'scene' | 'base_sec'>, st: Staging): RenderShot {
  const r = st.render;
  const lay = st.layout;
  if (lay) {
    const named = st.characters.filter((c) => c.who.trim());
    // Greys the app chose so that overlapping things are told apart; a shade set by hand is already in the layout and wins.
    const auto = lay.autoShade ? spreadGreys(lay, scene.base_sec) : null;
    const objects = lay.objects.map((o, i) => (o.shade === undefined && auto?.objects[i] !== undefined ? { ...o, shade: auto.objects[i] } : o));
    return {
      n: scene.scene,
      seconds: scene.base_sec,
      orbit_deg: 0,
      radius: RENDER_DEFAULTS.distance,
      height: RENDER_DEFAULTS.height,
      lens: lay.lens ?? RENDER_DEFAULTS.lens,
      figures: named.map((c, i) => (lay.figures[i] ? layoutFigure(auto?.figures[i] !== undefined && lay.figures[i].shade === undefined ? { ...lay.figures[i], shade: auto.figures[i] } : lay.figures[i], i) : figureFor(c, i, scene.base_sec))),
      camera: lay.camera,
      sky: lay.sky,
      objects,
    };
  }
  return {
    n: scene.scene,
    seconds: scene.base_sec,
    orbit_deg: round(num(r?.arc, RANGE.arc) ?? RENDER_DEFAULTS.arc),
    radius: round(num(r?.distance, RANGE.distance) ?? RENDER_DEFAULTS.distance),
    height: round(num(r?.height, RANGE.height) ?? RENDER_DEFAULTS.height),
    lens: RENDER_DEFAULTS.lens,
    figures: st.characters.filter((c) => c.who.trim()).map((c, i) => figureFor(c, i, scene.base_sec)),
  };
}

/** Python prints whole numbers without a point, which is still a valid number there. */
const py = (v: number) => String(v);

/** A section name safe to put in a Python comment: one line of plain characters. */
const comment = (s: string) => s.replace(/\s+/g, ' ').replace(/[^\x20-\x7E]/g, '').trim();

const tup = (v: readonly number[]) => `(${v.map(py).join(', ')})`;

function figureLine(f: RenderFigure): string {
  const body = [`body_r=${py(f.body_r)}`, `body_h=${py(f.body_h)}`, `head_r=${py(f.head_r)}`];
  // A walk along points writes the points and when it happens, and no lane, direction or span.
  const parts: string[] = f.path
    ? [`path=[${f.path.map((q) => tup(q)).join(', ')}]`, ...(f.t ? [`t=${tup(f.t)}`] : []), ...(f.face ? [`face=${tup(f.face)}`] : []), ...(f.face_end ? [`face_end=${tup(f.face_end)}`] : []), ...body]
    : [f.x0 !== undefined ? `x0=${py(f.x0)}` : '', `y=${py(f.y)}`, ...body, !f.face ? `direction=${f.direction}` : `face=${tup(f.face)}`, `span=${py(f.span)}`];
  if (f.hat) parts.push('hat=True');
  if (f.color) parts.push(`color=${tup(f.color)}`);
  else if (f.shade !== undefined) parts.push(`shade=${py(f.shade)}`);
  if (f.rise) parts.push(`rise=${tup(f.rise)}`);
  if (f.nod) parts.push(`nod=${tup(f.nod)}`);
  if (f.acts) parts.push(`acts=[${f.acts.map((a) => `('${a[0]}', ${py(a[1])}, ${py(a[2])}, ${typeof a[3] === 'number' ? py(a[3]) : tup(a[3])})`).join(', ')}]`);
  return `dict(${parts.filter(Boolean).join(', ')})`;
}

const cameraLine = (c: LayoutCamera) =>
  `camera=dict(start=${tup(c.start)}, end=${tup(c.end)}, target=${tup(c.target)}${c.target_end ? `, target_end=${tup(c.target_end)}` : ''}${c.ease ? ', ease=True' : ''}${c.arc ? `, arc=${py(c.arc)}` : ''}),`;

function objectLine(o: LayoutObject): string {
  const name = comment(o.name);
  return `dict(shape='${o.shape}', loc=${tup(o.loc as Vec3)}, scale=${tup(o.scale)}${o.rot ? `, rot=${tup(o.rot)}` : ''}${o.shade !== undefined ? `, shade=${py(o.shade)}` : ''}),${name ? `  # ${name}` : ''}`;
}

function shotLines(s: RenderShot, label: string): string[] {
  const pad = '         ';
  const out = [`    # scene ${s.n}${label ? `: ${label}` : ''}`];
  if (s.camera) out.push(`    dict(n=${s.n}, seconds=${s.seconds}, lens=${s.lens},${s.sky !== undefined ? ` sky=${py(s.sky)},` : ''}`, `${pad}${cameraLine(s.camera)}`);
  else out.push(`    dict(n=${s.n}, seconds=${s.seconds}, orbit_deg=${py(s.orbit_deg)}, radius=${py(s.radius)}, height=${py(s.height)}, lens=${s.lens},${s.sky !== undefined ? ` sky=${py(s.sky)},` : ''}`);
  if (s.objects) {
    if (!s.objects.length) out.push(`${pad}objects=[],`);
    else {
      out.push(`${pad}objects=[`);
      s.objects.forEach((o) => out.push(`${pad}    ${objectLine(o)}`));
      out.push(`${pad}],`);
    }
  }
  const figs = s.figures.map(figureLine);
  if (!figs.length) out.push(`${pad}figures=[]),`);
  else figs.forEach((f, i) => out.push(`${i === 0 ? `${pad}figures=[` : `${pad}         `}${f}${i === figs.length - 1 ? ']),' : ','}`));
  return out;
}


/**
 * The `SHOTS = [...]` block for the render notebook: one entry per scene that starts from a Blender reference video, in
 * scene order, each numbered by scene number so the render is `shotN.mp4`. Pasting it over the SHOTS list in the notebook's settings cell is all
 * the notebook needs. Null when no scene uses a reference video.
 */
export function shotsBlock(scenes: Scene[]): string | null {
  const on = scenes.filter((s) => s.staging?.enabled).sort((a, b) => a.scene - b.scene);
  if (!on.length) return null;
  const lines = ['SHOTS = ['];
  for (const s of on) lines.push(...shotLines(renderShotFor(s, s.staging!), comment(s.section)));
  lines.push(']');
  return lines.join('\n');
}
