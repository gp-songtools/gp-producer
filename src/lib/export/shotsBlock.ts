import type { Scene, Staging, StagingCharacter } from '../../types/blueprint';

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

/** The grey set the notebook builds when a shot gives no objects of its own: a large box, a tall box, a low box and a sphere. */
export const STANDARD_OBJECT_COUNT = 4;

export interface RenderFigure {
  y: number;
  body_r: number;
  body_h: number;
  head_r: number;
  /** 1 walks left to right across the frame, -1 right to left. */
  direction: 1 | -1;
  span: number;
}

export interface RenderShot {
  n: number;
  seconds: number;
  orbit_deg: number;
  radius: number;
  height: number;
  lens: number;
  figures: RenderFigure[];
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

/** The numbers the Colab notebook needs for one scene: camera, and where each stand-in walks. */
export function renderShotFor(scene: Pick<Scene, 'scene' | 'base_sec'>, st: Staging): RenderShot {
  const r = st.render;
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

function figureLine(f: RenderFigure): string {
  return `dict(y=${py(f.y)}, body_r=${py(f.body_r)}, body_h=${py(f.body_h)}, head_r=${py(f.head_r)}, direction=${f.direction}, span=${py(f.span)})`;
}

function shotLines(s: RenderShot, label: string): string[] {
  const head = `    dict(n=${s.n}, seconds=${s.seconds}, orbit_deg=${py(s.orbit_deg)}, radius=${py(s.radius)}, height=${py(s.height)}, lens=${s.lens},`;
  const figs = s.figures.map(figureLine);
  const out = [`    # scene ${s.n}${label ? `: ${label}` : ''}`, head];
  if (!figs.length) out.push('         figures=[]),');
  else figs.forEach((f, i) => out.push(`${i === 0 ? '         figures=[' : '                  '}${f}${i === figs.length - 1 ? ']),' : ','}`));
  return out;
}

/** A section name safe to put in a Python comment: one line of plain characters. */
const comment = (s: string) => s.replace(/\s+/g, ' ').replace(/[^\x20-\x7E]/g, '').trim();

/**
 * The `SHOTS = [...]` block for the render notebook: one entry per scene that starts from a Blender reference video, in
 * scene order, each numbered by scene number so the render is `shotN.mp4`. Pasting it over the notebook's SHOTS list is all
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
