import type { Staging, StagingLayout } from '../types/blueprint';
import type { StagingSuggestion } from '../schemas/stagingSuggestion';

/** The staging with a suggestion applied: the words, the figures' who and motion, and the layout of the set. Switched on; the user's choice of enabled is kept. */
export function applySuggestion(st: Staging, s: StagingSuggestion): Staging {
  const layout: StagingLayout = {
    camera: s.camera,
    lens: s.lens,
    sky: s.sky,
    objects: s.objects.map((o) => ({ ...o })),
    figures: s.figures.map(({ who: _who, becomes: _b, motion: _m, ...geometry }) => geometry),
  };
  return {
    ...st,
    camera: s.camera_text,
    angle: s.angle_text,
    look: s.look,
    characters: s.figures.map((f) => ({ who: f.who, becomes: f.becomes, motion: f.motion })),
    layout,
  };
}

/** Distance from a point to a horizontal segment, in the plane. */
function distToSegment(px: number, py: number, x1: number, x2: number, y: number): number {
  const cx = Math.min(Math.max(px, Math.min(x1, x2)), Math.max(x1, x2));
  return Math.hypot(px - cx, py - y);
}

/**
 * Plain-language problems in a layout that the manual tests showed to matter (docs/RENDER_PACK.md). Not blocking.
 * `seconds` is the clip length.
 */
export function layoutWarnings(layout: StagingLayout, seconds: number): string[] {
  const out: string[] = [];
  if (!layout.objects.length) out.push('The set has no objects, so Flow has nothing to keep in place.');
  const walkers = layout.figures.map((f, i) => ({ f, i })).filter(({ f }) => f.span > 0);
  walkers.forEach(({ f, i }) => {
    const pace = f.span / seconds;
    if (pace > 1.6 || pace < 1) out.push(`Figure ${i + 1} walks ${pace.toFixed(1)} m/s. About 1.2 m/s looked natural in the tests; a slower walk wandered.`);
    const x0 = f.x0 ?? 0;
    for (const o of layout.objects) {
      const radius = Math.max(o.scale[0], o.scale[1]);
      const gap = distToSegment(o.loc[0], o.loc[1], x0 - f.span / 2, x0 + f.span / 2, f.y) - radius;
      if (gap < 2) {
        out.push(`Figure ${i + 1} walks within ${Math.max(0, gap).toFixed(1)} m of ${o.name}. Keep lanes about 2 m from objects, or Flow may bend the path.`);
        break;
      }
    }
  });
  for (let a = 0; a < walkers.length; a++) {
    for (let b = a + 1; b < walkers.length; b++) {
      if (Math.abs(walkers[a].f.y - walkers[b].f.y) < 1.8) out.push(`Figures ${walkers[a].i + 1} and ${walkers[b].i + 1} walk in lanes less than 1.8 m apart; 1 m failed in the tests.`);
    }
  }
  layout.figures.forEach((f, i) => {
    if (f.rise && (f.rise[0] < 0 || f.rise[1] > seconds || f.rise[0] >= f.rise[1])) out.push(`Figure ${i + 1}: the rise (${f.rise[0]} to ${f.rise[1]} s) does not fit inside the ${seconds} s clip.`);
    if (f.nod && (f.nod[0] < 0 || f.nod[1] > seconds || f.nod[0] >= f.nod[1])) out.push(`Figure ${i + 1}: the nod (${f.nod[0]} to ${f.nod[1]} s) does not fit inside the ${seconds} s clip.`);
  });
  return out;
}
