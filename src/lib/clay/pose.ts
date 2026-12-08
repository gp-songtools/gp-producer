import type { RenderFigure, RenderShot } from '../export/shotsBlock';
import type { Vec3 } from '../../types/blueprint';
import { cameraPose } from '../cameraPath';

/**
 * Where everything is at one moment of a clay shot. It is a line-for-line port of the Blender script in the render notebook
 * (docs/templates/render-shots.ipynb), in the same coordinates (metres, x right, y away from the camera, z up), so the browser render and
 * the Blender render agree. Nothing here needs a screen, so it is tested on its own.
 */
export const smooth = (u: number) => {
  const c = Math.min(1, Math.max(0, u));
  return c * c * (3 - 2 * c);
};
const wrap = (d: number) => ((((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

export interface FigurePose {
  x: number;
  y: number;
  z: number;
  /** Turn of the whole body about z, radians; 0 faces +x. */
  yaw: number;
  /** Tip of the body forward, radians about y. */
  lean: number;
  /** The head on the neck: nod about y, turn about z, radians. */
  neckPitch: number;
  neckYaw: number;
}

export function figureHeight(f: RenderFigure): number {
  return f.body_h + f.head_r * 2 + (f.hat ? f.head_r * 1.7 : 0) + 0.3;
}

/** A function of time for one figure. `lastSeconds` is (frames - 1) / fps, the default end of a walk. */
export function figureMotion(f: RenderFigure, lastSeconds: number): (t: number) => FigurePose {
  const pts: [number, number][] = f.path?.length
    ? f.path.map((p) => [p[0], p[1]])
    : f.span
      ? ((d, x0) => [[x0 - (f.span / 2) * d, f.y] as [number, number], [x0 + (f.span / 2) * d, f.y] as [number, number]])(f.direction ?? 1, f.x0 ?? 0)
      : [[f.x0 ?? 0, f.y]];
  const [t0, t1] = f.t ?? [0, lastSeconds];
  const face = f.face;
  const seg = pts.slice(0, -1).map((p, i) => Math.hypot(pts[i + 1][0] - p[0], pts[i + 1][1] - p[1]));
  const total = seg.reduce((a, b) => a + b, 0);

  const placePath = (t: number): [number, number, number] => {
    if (pts.length === 1 || total === 0) {
      const [fx, fy] = face ?? [1, 0];
      return [pts[0][0], pts[0][1], Math.atan2(fy, fx)];
    }
    const u = t1 <= t0 ? 1 : Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    let dist = u * total;
    for (let i = 0; i < seg.length; i++) {
      const L = seg[i];
      if (dist <= L || i === seg.length - 1) {
        const v = L === 0 ? 0 : Math.min(1, dist / L);
        const [ax, ay] = pts[i];
        const [bx, by] = pts[i + 1];
        let yaw = Math.atan2(by - ay, bx - ax);
        if (face) yaw = Math.atan2(face[1], face[0]);
        return [ax + (bx - ax) * v, ay + (by - ay) * v, yaw];
      }
      dist -= L;
    }
    return [pts[0][0], pts[0][1], 0];
  };
  const place = (t: number): [number, number, number] => {
    const [x, y, yaw0] = placePath(t);
    let yaw = yaw0;
    if (f.face_end && !face && t > t1) yaw += wrap(Math.atan2(f.face_end[1], f.face_end[0]) - yaw) * smooth((t - t1) / 0.8);
    return [x, y, yaw];
  };

  const acts = [...(f.acts ?? [])].sort((a, b) => a[1] - b[1]);
  const vec = (a: (typeof acts)[number]): [number, number] => (Array.isArray(a[3]) ? a[3] : [1, 0]);
  const deg = (a: (typeof acts)[number]) => (typeof a[3] === 'number' ? a[3] : 0);
  const turns = acts.filter((a) => a[0] === 'turn').map((a) => ({ ta: a[1], tb: a[2], tgt: Math.atan2(vec(a)[1], vec(a)[0]) }));
  const yawAt = (t: number, k = turns.length): number => {
    if (k === 0) return place(t)[2];
    const { ta, tb, tgt } = turns[k - 1];
    const prev = yawAt(Math.min(t, ta), k - 1);
    if (t <= ta) return prev;
    return prev + wrap(tgt - prev) * smooth((t - ta) / Math.max(tb - ta, 1e-6));
  };
  const looks = acts
    .filter((a) => a[0] === 'look')
    .map((a) => ({ ta: a[1], tb: a[2], to: Math.max(-1.75, Math.min(1.75, wrap(Math.atan2(vec(a)[1], vec(a)[0]) - yawAt(a[2])))) }));
  const leans = acts.filter((a) => a[0] === 'lean').map((a) => ({ ta: a[1], tb: a[2], to: (deg(a) * Math.PI) / 180 }));
  const hold = (t: number, steps: { ta: number; tb: number; to: number }[]) => {
    let v = 0;
    for (const { ta, tb, to } of steps) {
      if (t >= tb) v = to;
      else if (t > ta) {
        v += (to - v) * smooth((t - ta) / Math.max(tb - ta, 1e-6));
        break;
      } else break;
    }
    return v;
  };
  const swing = (t: number, kind: 'nod' | 'shake') => {
    let v = 0;
    for (const a of acts) {
      if (a[0] === kind && a[1] < t && t < a[2]) {
        const u = (t - a[1]) / (a[2] - a[1]);
        const r = (deg(a) * Math.PI) / 180;
        v += kind === 'nod' ? r * (u <= 0.5 ? smooth(2 * u) : smooth(2 * (1 - u))) : r * Math.sin(2 * Math.PI * 2 * u) * Math.sin(Math.PI * u);
      }
    }
    return v;
  };
  const depth = figureHeight(f);
  return (t) => {
    const [x, y, yaw0] = place(t);
    const yaw = turns.length ? yawAt(t) : yaw0;
    const z = f.rise ? -depth * (1 - smooth((t - f.rise[0]) / (f.rise[1] - f.rise[0]))) : 0;
    let pitch = swing(t, 'nod');
    if (f.nod) {
      const mid = (f.nod[0] + f.nod[1]) / 2;
      const u = t <= mid ? (t - f.nod[0]) / (mid - f.nod[0]) : (f.nod[1] - t) / (f.nod[1] - mid);
      pitch += (f.nod[2] * Math.PI) / 180 * smooth(u);
    }
    return { x, y, z, yaw, lean: hold(t, leans), neckPitch: pitch, neckYaw: hold(t, looks) + swing(t, 'shake') };
  };
}

/** The camera and what it looks at, for frame number `fr` (1-based) of `frames`. */
export function cameraAt(shot: RenderShot, frames: number, fr: number): { pos: Vec3; target: Vec3 } {
  const u = (fr - 1) / Math.max(frames - 1, 1);
  const cam = shot.camera;
  if (cam) return cameraPose(cam, cam.ease ? smooth(u) : u);
  const a = ((-45 + shot.orbit_deg * u) * Math.PI) / 180;
  return { pos: [shot.radius * Math.cos(a), shot.radius * Math.sin(a), shot.height], target: [0, 0, 1] };
}

/** The frame (1 to the last) that shows second t of the shot. */
export const frameAt = (shot: RenderShot, t: number, fps = 24): number => {
  const frames = Math.max(1, Math.round(shot.seconds * fps));
  return Math.min(frames, Math.max(1, Math.round(t * fps) + 1));
};

/**
 * Where the camera is, what it looks at and where each figure stands at second t of the shot: the same sums as the clay render, so a map
 * marker sits exactly where the rendered frame was taken. Figures are given as x, y and the way the body faces (radians, 0 is +x).
 */
export function shotAt(shot: RenderShot, t: number, fps = 24): { pos: Vec3; target: Vec3; figures: { x: number; y: number; yaw: number }[] } {
  const frames = Math.max(1, Math.round(shot.seconds * fps));
  const fr = frameAt(shot, t, fps);
  const cam = cameraAt(shot, frames, fr);
  const last = (frames - 1) / fps;
  const figures = shot.figures.map((f) => {
    const p = figureMotion(f, last)((fr - 1) / fps);
    return { x: p.x, y: p.y, yaw: p.yaw };
  });
  return { ...cam, figures };
}
