import type { LayoutObject, Staging, StagingLayout, Vec3 } from '../types/blueprint';
import type { StagingSuggestion } from '../schemas/stagingSuggestion';
import { corners } from './geometry';
import { cameraPose, easeOf, settleArc } from './cameraPath';
import { usePlace } from './places';
import type { Place } from '../types/project';
import { distToPath, pathLength, restingPlace, walkLength, walkSeconds } from './figurePath';

/**
 * The staging with a suggestion applied: the words, the figures' who and motion, and the layout of the set. Switched on; the user's choice of enabled is kept.
 * With `place` (the clay model of the scene's environment), the model's objects stay as they are and Claude's objects are this scene's own props.
 */
export function applySuggestion(st: Staging, s: StagingSuggestion, place?: Place): Staging {
  // Only the user types an @Name (it must match an image uploaded in Flow), so any @ Claude wrote is dropped and an object's image name is never taken from it.
  const noAt = (t: string) => t.replace(/@/g, '');
  const sharedNames = new Set((place?.objects ?? []).map((o) => o.name.trim().toLowerCase()));
  const layout: StagingLayout = {
    camera: s.camera ? settleArc(s.camera) : undefined,
    lens: s.lens,
    sky: s.sky,
    // Any object that repeats one of the clay model's by name is dropped: the model already has it.
    objects: s.objects.filter((o) => !sharedNames.has(o.name.trim().toLowerCase())).map(({ asset: _a, fromPlace: _f, ...o }) => ({ ...o, name: noAt(o.name), becomes: noAt(o.becomes) })),
    // A walk along points has its length as the span, so everything that asks "does it walk?" reads it the same way.
    figures: s.figures.map(({ who: _who, becomes: _b, motion: _m, ...geometry }) => (geometry.path ? { ...geometry, span: Number(pathLength(geometry.path).toFixed(1)) } : geometry)),
    autoShade: true,
  };
  return {
    ...st,
    layout: place ? usePlace(layout, place) : layout,
    camera: noAt(s.camera_text),
    angle: noAt(s.angle_text),
    look: noAt(s.look),
    // A name typed for a figure in Flow is kept when a new set is applied; only the words Claude wrote are replaced.
    characters: s.figures.map((f, i) => ({ who: noAt(f.who), becomes: noAt(f.becomes), motion: noAt(f.motion), ...(st.characters[i]?.asset ? { asset: st.characters[i].asset } : {}) })),
  };
}

/** Distance from a point to a horizontal segment, in the plane. */
function distToSegment(px: number, py: number, x1: number, x2: number, y: number): number {
  const cx = Math.min(Math.max(px, Math.min(x1, x2)), Math.max(x1, x2));
  return Math.hypot(px - cx, py - y);
}

/**
 * Plain-language problems in a layout that the manual tests showed to matter (docs/RENDER_PACK.md). Not blocking.
 * `seconds` is the clip length. `words` (optional, one per figure) is what the scene says about each figure (who, what it becomes, its motion).
 */
export function layoutWarnings(layout: StagingLayout, seconds: number, words: string[] = []): string[] {
  const out: string[] = [];
  if (!layout.objects.length) out.push('The set has no objects, so Flow has nothing to keep in place.');
  const walkers = layout.figures.map((f, i) => ({ f, i })).filter(({ f }) => f.span > 0 || f.path);
  walkers.forEach(({ f, i }) => {
    if (f.path && f.t && (f.t[0] < 0 || f.t[1] > seconds || f.t[0] >= f.t[1])) out.push(`Figure ${i + 1}: the walk (${f.t[0]} to ${f.t[1]} s) does not fit inside the ${seconds} s clip.`);
    const pace = walkLength(f) / (walkSeconds(f) ?? seconds);
    if (pace > 1.6 || pace < 1) out.push(`Figure ${i + 1} walks ${pace.toFixed(1)} m/s. About 1.2 m/s looked natural in the tests; a slower walk wandered.`);
    const x0 = f.x0 ?? 0;
    for (const o of layout.objects) {
      const radius = Math.max(o.scale[0], o.scale[1]);
      // A figure that walks in and stops beside a pillar is meant to be close to it, so a path is only flagged when it nearly touches.
      const gap = f.path ? distToPath(o.loc[0], o.loc[1], f.path) - radius : distToSegment(o.loc[0], o.loc[1], x0 - f.span / 2, x0 + f.span / 2, f.y) - radius;
      if (gap < (f.path ? 0.8 : 2)) {
        out.push(`Figure ${i + 1} walks within ${Math.max(0, gap).toFixed(1)} m of ${o.name}. Keep ${f.path ? 'the path about 1 m' : 'lanes about 2 m'} from objects, or Flow may bend the path.`);
        break;
      }
    }
  });
  const lanes = walkers.filter(({ f }) => !f.path);
  for (let a = 0; a < lanes.length; a++) {
    for (let b = a + 1; b < lanes.length; b++) {
      if (Math.abs(lanes[a].f.y - lanes[b].f.y) < 1.8) out.push(`Figures ${lanes[a].i + 1} and ${lanes[b].i + 1} walk in lanes less than 1.8 m apart; 1 m failed in the tests.`);
    }
  }
  // Where figures end up must be far enough apart that they stay two separate people.
  const spots = layout.figures.map((f, i) => ({ i, at: restingPlace(f) })).filter((s): s is { i: number; at: [number, number] } => !!s.at);
  for (let a = 0; a < spots.length; a++) {
    for (let b = a + 1; b < spots.length; b++) {
      if (Math.hypot(spots[a].at[0] - spots[b].at[0], spots[a].at[1] - spots[b].at[1]) < 1.5) out.push(`Figures ${spots[a].i + 1} and ${spots[b].i + 1} end up less than 1.5 m apart, close enough for Flow to merge them.`);
    }
  }
  const SATURATED = ['red', 'blue', 'green', 'orange', 'yellow', 'purple'];
  layout.figures.forEach((f, i) => {
    if (f.color && layout.figures.findIndex((g) => g.color === f.color) !== i) out.push(`Figures ${layout.figures.findIndex((g) => g.color === f.color) + 1} and ${i + 1} are both ${f.color}. Give each figure its own colour so Flow keeps them apart.`);
    if (f.color && SATURATED.includes(f.color)) out.push(`Figure ${i + 1} is a strong ${f.color}. A muted colour (slate, ochre, olive) is safer: a red stand-in once turned into red clothes (test 6).`);
  });
  layout.figures.forEach((f, i) => {
    if (f.rise) out.push(`Figure ${i + 1} rises out of the ground. In tests 11 to 15 every rise disturbed the whole image where the figure came into view; figures that walked in from the edge of the frame (tests 16 to 19) did not. Walking in is the safer choice.`);
  });
  out.push(...frameProblems(layout, seconds), ...objectFrameProblems(layout, seconds), ...cameraBlocked(layout, seconds), ...facingAtEnd(layout), ...floating(layout.objects));
  // A seated person drawn at standing height reads as a standing person in the clay (test 33).
  layout.figures.forEach((f, i) => {
    const h = f.bodyHeight ?? (i % 2 === 0 ? 1.4 : 1.0);
    if (h > 1.15 && SEATED.test(words[i] ?? '')) out.push(`Figure ${i + 1} sits, but its grey body is ${h} m tall, standing height, so the clay shows a standing person (test 33). Give it a body height of about 0.95 and a chair or couch shape under it, unless a desk or table hides its legs.`);
  });
  layout.figures.forEach((f, i) => {
    if (f.rise && (f.rise[0] < 0 || f.rise[1] > seconds || f.rise[0] >= f.rise[1])) out.push(`Figure ${i + 1}: the rise (${f.rise[0]} to ${f.rise[1]} s) does not fit inside the ${seconds} s clip.`);
    for (const a of f.acts ?? []) {
      if (a.start < 0 || a.end > seconds || a.start >= a.end) out.push(`Figure ${i + 1}: the ${a.kind} (${a.start} to ${a.end} s) does not fit inside the ${seconds} s clip.`);
      else if ((a.kind === 'look' || a.kind === 'turn') && (!a.toward || (a.toward[0] === 0 && a.toward[1] === 0))) out.push(`Figure ${i + 1}: the ${a.kind} has no direction to turn to.`);
      else if (a.end - a.start < 0.6) out.push(`Figure ${i + 1}: the ${a.kind} lasts ${(a.end - a.start).toFixed(1)} s. Under about 0.8 s it may be lost in the render.`);
    }
    if (f.nod && (f.nod[0] < 0 || f.nod[1] > seconds || f.nod[0] >= f.nod[1])) out.push(`Figure ${i + 1}: the nod (${f.nod[0]} to ${f.nod[1]} s) does not fit inside the ${seconds} s clip.`);
  });
  return out;
}

const SENSOR_W = 36;
const SENSOR_H = (36 * 9) / 16;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A function that turns a point in the set into a place on the picture at time t of the camera move (or null behind the camera). x and y run from -1 to 1 across the picture. */
export function projector(layout: StagingLayout, seconds: number, t: number): (p: Vec3) => { x: number; y: number; depth: number } | null {
  // An orbit around the set has no path to follow: use a typical high camera looking at the middle.
  const c = layout.camera ?? { start: [0, -16, 8] as Vec3, end: [0, -16, 8] as Vec3, target: [0, 0, 1] as Vec3 };
  const { pos, target } = cameraPose(c, easeOf(c, t / seconds));
  const f = unit(sub(target, pos));
  const right = unit(cross(f, [0, 0, 1]));
  const up = cross(right, f);
  const lens = layout.lens ?? 35;
  return (p) => {
    const v = sub(p, pos);
    const depth = dot(v, f);
    if (depth < 0.5) return null;
    return { x: dot(v, right) / depth / (SENSOR_W / 2 / lens), y: dot(v, up) / depth / (SENSOR_H / 2 / lens), depth };
  };
}

/** Whether a point is inside the picture at time t of the camera move, with a small margin. */
function inFrame(layout: StagingLayout, seconds: number, t: number, p: Vec3): boolean {
  if (!layout.camera) return true; // an orbit around the set keeps everything near the middle
  const q = projector(layout, seconds, t)(p);
  return !!q && Math.abs(q.x) <= 0.95 && Math.abs(q.y) <= 0.95;
}

/**
 * A figure must be seen when it acts: at the end of its rise, for the whole nod, and (for a walk along a path) where it stops and at the end of the clip.
 * Checked at its feet-up middle and its head. A lane walker is left out: it is meant to run past the edge of the frame.
 */
function frameProblems(layout: StagingLayout, seconds: number): string[] {
  const out: string[] = [];
  layout.figures.forEach((f, i) => {
    if (f.span > 0 && !f.path) return;
    const h = f.bodyHeight ?? 1.4;
    const [x, y] = restingPlace(f) ?? [f.x0 ?? 0, f.y];
    const times: [number, string][] = [];
    if (f.path) times.push([f.t ? f.t[1] : seconds, `when it stops walking (${f.t ? f.t[1] : seconds} s)`], [seconds, 'at the end of the clip']);
    if (f.rise) times.push([f.rise[1], `at the end of its rise (${f.rise[1]} s)`]);
    for (const a of f.acts ?? []) times.push([a.end, `when its ${a.kind} ends (${a.end} s)`]);
    if (f.nod) times.push([f.nod[0], `when it starts to nod (${f.nod[0]} s)`], [f.nod[1], `when it finishes nodding (${f.nod[1]} s)`]);
    if (!times.length) times.push([seconds / 2, 'in the middle of the clip']);
    for (const [t, when] of times) {
      const seen = inFrame(layout, seconds, t, [x, y, h * 0.5]) && inFrame(layout, seconds, t, [x, y, h + 0.3]);
      if (!seen) {
        out.push(`Figure ${i + 1} is out of the picture ${when}, so what it does there will not be seen. Move it nearer the middle, or end the camera move further back.`);
        break;
      }
    }
  });
  return out;
}

/**
 * An object that is cut by the edge of the picture at the start or end of the camera move. Test 20: the first proposal put the TV a quarter outside the picture
 * at the end of the push, and only figures were checked. Scenery meant to run off the edge (trees, a hill, the ground) can trip this too, so it says so.
 * Only an object that is cut (about a quarter to nearly all of it outside) and is not wider than the picture is named.
 */
function objectFrameProblems(layout: StagingLayout, seconds: number): string[] {
  if (!layout.camera) return [];
  const hits = new Map<number, string[]>();
  const moments: [number, string][] = [[0, 'at the start of'], [seconds, 'at the end of']];
  // An arc swings the picture across the set, so the middle of the move is checked as well.
  if (layout.camera.arc) moments.splice(1, 0, ...[0.25, 0.5, 0.75].map((k): [number, string] => [seconds * k, `${Math.round(seconds * k * 10) / 10} s into`]));
  for (const [t, when] of moments) {
    const project = projector(layout, seconds, t);
    layout.objects.forEach((o, i) => {
      const pts = corners({ lo: [o.loc[0] - o.scale[0], o.loc[1] - o.scale[1], o.loc[2] - o.scale[2]], hi: [o.loc[0] + o.scale[0], o.loc[1] + o.scale[1], o.loc[2] + o.scale[2]], rot: o.rot }).map(project);
      if (pts.some((p) => !p)) return; // part of it is behind the camera: not judged
      const xs = pts.map((p) => p!.x);
      const ys = pts.map((p) => p!.y);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const area = (x1 - x0) * (y1 - y0);
      if (area <= 0 || x1 - x0 > 2 || y1 - y0 > 2) return; // wider or taller than the whole picture: a wall, a hill or the ground
      const inside = (Math.max(0, Math.min(1, x1) - Math.max(-1, x0)) * Math.max(0, Math.min(1, y1) - Math.max(-1, y0))) / area;
      if (inside >= 0.25 && inside <= 0.75) hits.set(i, [...(hits.get(i) ?? []), when]);
    });
  }
  const out: string[] = [];
  for (const [i, whens] of hits) out.push(`${layout.objects[i].name} is cut by the edge of the picture ${listed(whens)} the camera move. Fine for scenery, but if it matters (a TV with something on it, a sign), move it or the camera so it is all in the picture.`);
  return out.slice(0, 4);
}

/** "a", "a and b", "a, b and c". */
const listed = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

const SEATED = /\b(sits?|sitting|seated|slumped|slumps|slouch\w*|perched|kneel\w*|crouch\w*)\b/i;

/** Which way a standing or seated figure's head points at the end of the clip: its last look or turn, else the way it faces. */
function finalFacing(f: StagingLayout['figures'][number]): [number, number] | undefined {
  const acts = (f.acts ?? []).filter((a) => (a.kind === 'look' || a.kind === 'turn') && a.toward).sort((a, b) => a.end - b.end);
  return acts.length ? acts[acts.length - 1].toward : (f.faceEnd ?? f.face);
}

/**
 * A figure that faces away from where the camera ends shows the back of its head in the last frame. Test 33: an arc that ended on the side
 * Dev turned away from showed his ear and hair instead of his profile. Said as a check, since a back view can be meant.
 */
function facingAtEnd(layout: StagingLayout): string[] {
  const c = layout.camera;
  if (!c) return [];
  const cam = cameraPose(c, 1).pos;
  const out: string[] = [];
  layout.figures.forEach((f, i) => {
    const at = restingPlace(f);
    const dir = finalFacing(f);
    if (!at || !dir || (dir[0] === 0 && dir[1] === 0)) return;
    const v = [cam[0] - at[0], cam[1] - at[1]];
    const cos = (v[0] * dir[0] + v[1] * dir[1]) / (Math.hypot(v[0], v[1]) * Math.hypot(dir[0], dir[1]) || 1);
    if (cos < -0.2) out.push(`At the end of the clip figure ${i + 1} faces away from the camera, so the last frame shows the back of its head. If the end should show the face or a profile, end the camera on the side it faces; for a profile, at right angles to where it looks.`);
  });
  return out;
}

/** Whether a point is inside an object's box (its rotation about z counted; a sphere, cylinder or cone is taken as its box). */
function inside(o: LayoutObject, p: Vec3, margin = 0): boolean {
  const a = (-(o.rot?.[2] ?? 0) * Math.PI) / 180;
  const dx = p[0] - o.loc[0];
  const dy = p[1] - o.loc[1];
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= o.scale[0] + margin && Math.abs(ly) <= o.scale[1] + margin && Math.abs(p[2] - o.loc[2]) <= o.scale[2] + margin;
}

/**
 * A camera that goes through an object (a wall it orbits past) shows the inside of a grey box, and an object between the camera and what it
 * looks at hides the subject. Both matter most for an arc in a room, where the walls behind the camera at the start are in front of it later.
 * Checked at 13 moments of the move; tilted objects are skipped.
 */
function cameraBlocked(layout: StagingLayout, seconds: number): string[] {
  const c = layout.camera;
  if (!c) return [];
  const steps = 12;
  const through = new Map<number, number>();
  const blocks = new Map<number, number>();
  for (let k = 0; k <= steps; k++) {
    const t = (seconds * k) / steps;
    const { pos, target } = cameraPose(c, easeOf(c, k / steps));
    layout.objects.forEach((o, i) => {
      if (o.rot && (o.rot[0] || o.rot[1])) return;
      if (inside(o, pos, 0.15)) {
        if (!through.has(i)) through.set(i, t);
        return;
      }
      if (inside(o, target)) return; // the object being looked at
      // Samples along the line of sight, leaving out the first 0.3 m and the last 0.4 m (the subject itself).
      const len = Math.hypot(target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]);
      for (let d = 0.3; d < len - 0.4; d += 0.1) {
        const u = d / len;
        if (inside(o, [pos[0] + (target[0] - pos[0]) * u, pos[1] + (target[1] - pos[1]) * u, pos[2] + (target[2] - pos[2]) * u])) {
          if (!blocks.has(i)) blocks.set(i, t);
          break;
        }
      }
    });
  }
  const at = (t: number) => `${Math.round(t * 10) / 10} s`;
  const out: string[] = [];
  for (const [i, t] of through) out.push(`The camera goes through ${layout.objects[i].name} at about ${at(t)}. Move or shorten it, or change the camera path, so the camera stays clear of it.`);
  for (const [i, t] of blocks) if (!through.has(i)) out.push(`${layout.objects[i].name} stands between the camera and what it looks at from about ${at(t)}, hiding it. Move it, lower it, or leave it out on that side of the set.`);
  return out.slice(0, 4);
}

/** Objects with nothing under them: a sign or a lamp needs a post, or Flow draws it hanging in the air. Rotated objects are skipped. */
function floating(objects: LayoutObject[]): string[] {
  const out: string[] = [];
  objects.forEach((o, i) => {
    if (o.rot && o.rot.some((r) => r !== 0)) return;
    const bottom = o.loc[2] - o.scale[2];
    if (bottom <= 0.15) return;
    const held = objects.some(
      (b, j) => j !== i && b.loc[2] < o.loc[2] && Math.abs(b.loc[0] - o.loc[0]) <= b.scale[0] + o.scale[0] && Math.abs(b.loc[1] - o.loc[1]) <= b.scale[1] + o.scale[1] && b.loc[2] + b.scale[2] >= bottom - 0.15,
    );
    if (!held) out.push(`${o.name} floats ${bottom.toFixed(1)} m above the ground with nothing under it. Give it a post, or lower it.`);
  });
  return out;
}
