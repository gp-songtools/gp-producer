import { describe, expect, it } from 'vitest';
import { layoutWarnings } from '../stagingSuggestion';
import { topDownOf } from '../topDown';
import { setupSummary } from '../resultsLog';
import { cameraEnd, emptyStaging, referencePromptFor } from '../referencePrompt';
import { renderShotFor, shotsBlock } from '../export/shotsBlock';
import type { Scene } from '../../types/blueprint';
import { cameraAt } from '../clay/pose';
import type { StagingLayout } from '../../types/blueprint';

// A seated man at the middle of a room, a camera that circles 90 degrees to its right around him.
const room = (extra: StagingLayout['objects'] = []): StagingLayout => ({
  camera: { start: [0, -3.5, 1.5], end: [3.5, 0, 1.5], target: [0, 0, 1.1], ease: true, arc: 90 },
  objects: [
    { name: 'the armchair', becomes: 'a worn armchair', shape: 'cube', loc: [0, 0.3, 0.45], scale: [0.5, 0.5, 0.45] },
    { name: 'the TV', becomes: 'an old TV', shape: 'cube', loc: [-1.5, -1.5, 0.6], scale: [0.4, 0.3, 0.3] },
    ...extra,
  ],
  figures: [{ y: 0, x0: 0, span: 0, face: [0, -1] }],
});

describe('an arc in the set', () => {
  it('warns when the camera would pass through a wall', () => {
    const w = layoutWarnings(room([{ name: 'the right wall', becomes: 'a wall', shape: 'cube', loc: [2.5, -1, 1.3], scale: [0.05, 3, 1.3] }]), 8);
    expect(w.some((s) => s.startsWith('The camera goes through the right wall'))).toBe(true);
  });

  it('warns when something stands between the camera and the subject', () => {
    const w = layoutWarnings(room([{ name: 'the tall shelf', becomes: 'a shelf', shape: 'cube', loc: [1.3, -1.3, 1], scale: [0.3, 0.3, 1] }]), 8);
    expect(w.some((s) => s.startsWith('the tall shelf stands between the camera'))).toBe(true);
  });

  it('gives no such warning for a clear set, and none for the subject itself', () => {
    const w = layoutWarnings(room(), 8);
    expect(w.filter((s) => /goes through|stands between/.test(s))).toEqual([]);
  });

  it('draws the arc as a curve on the map', () => {
    const t = topDownOf(room());
    expect(t.camera!.path.length).toBeGreaterThan(10);
    expect(t.camera!.end[0]).toBeCloseTo(3.5, 4);
    expect(t.bounds.maxX).toBeGreaterThanOrEqual(4);
  });

  it('says the arc and its direction in the prompt and the log', () => {
    expect(cameraEnd(room().camera!)).toContain('one smooth arc of about 90 degrees around the subject, moving to its right');
    expect(cameraEnd({ ...room().camera!, arc: -40 })).toContain('about 40 degrees around the subject, moving to its left');
    expect(setupSummary({ base_sec: 8 }, { ...emptyStaging(), layout: room() })).toContain('camera arc of 90 degrees to its right');
  });

  it('puts the arc in the SHOTS block and the browser renderer follows it', () => {
    const st = { ...emptyStaging(), enabled: true, layout: room() };
    const shot = renderShotFor({ scene: 3, base_sec: 8 }, st);
    expect(shotsBlock([{ scene: 3, section: 'Verse', base_sec: 8, staging: st } as Scene])).toContain('ease=True, arc=90),');
    const end = cameraAt(shot, 192, 192).pos;
    expect(end[0]).toBeCloseTo(3.5, 4);
    expect(end[1]).toBeCloseTo(0, 4);
  });
});

describe('a person at the end of an arc (test 33)', () => {
  const seated = (arc: number, end: [number, number, number]): StagingLayout => ({
    camera: { start: [0, -3, 1.3], end, target: [0, 0, 1.1], ease: true, arc },
    objects: [{ name: 'the armchair seat', becomes: 'an armchair', shape: 'cube', loc: [0, 0.2, 0.22], scale: [0.4, 0.4, 0.22] }],
    figures: [{ y: 0, x0: 0, span: 0, face: [0, 1], bodyHeight: 0.95, acts: [{ kind: 'look', start: 2.5, end: 5, toward: [1, 1] }] }],
  });
  const away = (w: string[]) => w.some((s) => s.includes('faces away from the camera'));

  it('warns when the camera ends behind where he looks, and not when it ends at right angles (his profile)', () => {
    expect(away(layoutWarnings(seated(-45, [-1.27, -1.27, 1.2]), 7))).toBe(true);
    expect(away(layoutWarnings(seated(-90, [-2.6, 0, 1.2]), 7))).toBe(true);
    expect(away(layoutWarnings(seated(45, [1.27, -1.27, 1.2]), 7))).toBe(false);
  });

  it('warns about a seated man at standing height', () => {
    const tall = { ...seated(45, [1.27, -1.27, 1.2]), figures: [{ y: 0, x0: 0, span: 0, face: [0, 1] as [number, number] }] };
    const sits = (w: string[]) => w.some((s) => s.includes('sits, but its grey body is 1.4 m tall'));
    expect(sits(layoutWarnings(tall, 7, ['the man sits slumped on the chair']))).toBe(true);
    expect(sits(layoutWarnings(tall, 7, ['the man walks in']))).toBe(false);
    expect(sits(layoutWarnings(seated(45, [1.27, -1.27, 1.2]), 7, ['the man sits slumped']))).toBe(false);
  });
});

describe('a main person with a crowd behind (scene 4)', () => {
  const studio = (look: string, extra: StagingLayout['objects'] = []) => ({
    ...emptyStaging(),
    enabled: true,
    look,
    characters: [{ who: 'the man at the podium', becomes: 'a politician in a navy suit', motion: 'raises a hand', asset: 'Senator' }],
    layout: { objects: [{ name: 'the gold podium', becomes: 'a gold podium', shape: 'cube' as const, loc: [0, 0, 0.55] as [number, number, number], scale: [0.6, 0.3, 0.55] as [number, number, number] }, ...extra], figures: [{ y: 0.5, span: 0 }] },
  });
  it('keeps the audience and crew in the background instead of saying no one else appears', () => {
    const p = referencePromptFor({ scene: 4, base_sec: 7, section: 'Chorus' } as never, studio('a gilded studio', [{ name: 'the studio audience on the left', becomes: 'a seated studio audience', shape: 'cube', loc: [-4, 3, 0.55], scale: [1.5, 1, 0.55] }, { name: 'the camera crew on the right', becomes: 'camera operators', shape: 'cube', loc: [4, 3, 0.85], scale: [1, 1, 0.85] }]));
    expect(p).toContain('There is exactly one main person in the video, Senator, in the foreground. The audience and camera crew in the background stay in the background');
    expect(p).not.toContain('no one else appears');
  });
  it('still says exactly one person when the scene has no crowd', () => {
    const p = referencePromptFor({ scene: 4, base_sec: 7, section: 'Chorus' } as never, studio('a gilded studio, icy cyan light'));
    expect(p).toContain('There is exactly one person in the video, Senator: no one else appears and no one is added.');
  });
});
