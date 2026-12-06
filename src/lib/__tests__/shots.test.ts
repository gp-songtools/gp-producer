import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { goodLedger } from '../ledger/__tests__/helpers';
import { buildShotsZip, shotFile, shotsFor } from '../export/shots';
import { emptyStaging } from '../referencePrompt';
import type { Scene, Staging } from '../../types/blueprint';

const ready: Staging = { ...emptyStaging(), enabled: true, camera: 'a locked-off camera', look: 'a rainy rooftop at night' };
const withStaging = (scenes: Scene[], over: Record<number, Staging>): Scene[] => scenes.map((s) => (over[s.scene] ? { ...s, staging: over[s.scene] } : s));

describe('shotsFor', () => {
  it('lists only scenes that use a reference video, numbered by scene number', () => {
    const scenes = withStaging(goodLedger(), { 2: ready, 4: ready, 3: { ...ready, enabled: false } });
    expect(shotsFor(scenes).map((s) => s.n)).toEqual([2, 4]);
    expect(shotsFor(goodLedger())).toEqual([]);
  });
  it('carries the scene length, the file tag and what is missing', () => {
    const [shot] = shotsFor(withStaging(goodLedger(), { 2: { ...ready, look: '' } }));
    expect(shot).toMatchObject({ scene: 2, seconds: 13, tag: '02_Sec2_12-25', missing: ['the look'], lipSync: false });
    expect(shot.prompt).toContain('Clip length: exactly 13 seconds.');
  });
  it('flags a singing scene', () => {
    const scenes = goodLedger().map((s) => (s.scene === 1 ? { ...s, lip_sync: { vocal_start_sec: 1, vocal_end_sec: 5 }, staging: ready } : s));
    expect(shotsFor(scenes)[0].lipSync).toBe(true);
  });
});

describe('shotFile', () => {
  it('pairs a prompt and a render by number', () => {
    expect(shotFile(3, 'txt')).toBe('shot3.txt');
    expect(shotFile(10, 'mp4')).toBe('shot10.mp4');
  });
});

describe('buildShotsZip', () => {
  it('holds only the prompt files of the ready shots, each with just the prompt', async () => {
    const shots = shotsFor(withStaging(goodLedger(), { 1: ready, 2: { ...ready, camera: '' }, 4: ready }));
    const out = await buildShotsZip(shots, 'My Song');
    expect(out.filename).toBe('My-Song-shots.zip');
    expect(out.count).toBe(2);
    expect(out.skipped).toEqual([2]);
    const zip = await JSZip.loadAsync(await out.blob.arrayBuffer());
    const files = Object.keys(zip.files).filter((n) => !zip.files[n].dir).sort();
    expect(files).toEqual(['My-Song-shots/shot1.txt', 'My-Song-shots/shot4.txt']);
    const text = await zip.file('My-Song-shots/shot4.txt')!.async('string');
    expect(text).toBe(shots.find((s) => s.n === 4)!.prompt);
    expect(text.split('\n\n').every((p) => !/[\r\n]/.test(p))).toBe(true);
    expect(text.endsWith('\n')).toBe(false);
  });
  it('makes an empty folder when nothing is ready', async () => {
    const out = await buildShotsZip(shotsFor(withStaging(goodLedger(), { 1: emptyStaging() })), 'X');
    expect(out.count).toBe(0);
  });
});
