import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from '../db';
import { fillClipsFromKept, keptClipFile, takeAsClip } from '../keptClips';
import { useClipStore } from '../../store/clipStore';
import { useProjectStore } from '../../store/projectStore';
import type { Generation } from '../../types/blueprint';

const g: Generation = { interaction: 'x', at: '2026-12-08T10:00:00Z', resolution: '360p', seconds: 8, cost: 0.18 };
const scene = (n: number, clip?: { name: string; size: number; driveFileId?: string }) => ({ scene: n, section: 'Verse 1', start_sec: 10, end_sec: 18, ...(clip ? { clip } : {}) });
let setClip: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  await db._resetDbForTests();
  globalThis.indexedDB = new IDBFactory();
  useClipStore.setState({ files: new Map() });
  setClip = vi.fn(async () => undefined);
  useProjectStore.setState({ setClip } as never);
});

describe('kept videos as clips', () => {
  it('names the file by the scene tag', () => {
    const f = keptClipFile(scene(4), new Blob(['abc'], { type: 'video/mp4' }));
    expect(f.name).toBe('04_Verse1_10-18.mp4');
    expect(f.size).toBe(3);
  });

  it('fills each scene with its newest kept video', async () => {
    await db.putResult({ id: 'old', projectId: 'p', scene: 4, blob: new Blob(['old']), generation: g, createdAt: 1 });
    await db.putResult({ id: 'new', projectId: 'p', scene: 4, blob: new Blob(['newest']), generation: g, createdAt: 2 });
    expect(await fillClipsFromKept('p', [scene(4), scene(5)])).toBe(1);
    expect(useClipStore.getState().get('p', 4)?.size).toBe(6);
    expect(useClipStore.getState().get('p', 5)).toBeUndefined();
    expect(setClip).toHaveBeenCalledWith(4, { name: '04_Verse1_10-18.mp4', size: 6 }, ['downloaded', 'tagged']);
  });

  it('keeps a clip already on Drive on Drive, and leaves a clip from another file alone', async () => {
    await db.putResult({ id: 'a', projectId: 'p', scene: 4, blob: new Blob(['same']), generation: g, createdAt: 1 });
    await db.putResult({ id: 'b', projectId: 'p', scene: 5, blob: new Blob(['kept']), generation: g, createdAt: 1 });
    const n = await fillClipsFromKept('p', [scene(4, { name: '04_Verse1_10-18.mp4', size: 4, driveFileId: 'd' }), scene(5, { name: 'flow.mp4', size: 99 })]);
    expect(n).toBe(1);
    expect(useClipStore.getState().get('p', 4)).toBeDefined();
    expect(useClipStore.getState().get('p', 5)).toBeUndefined();
    expect(setClip).not.toHaveBeenCalled();
  });

  it('a chosen video replaces the clip', async () => {
    await takeAsClip('p', scene(4, { name: 'flow.mp4', size: 99, driveFileId: 'd' }), new Blob(['chosen']));
    expect(useClipStore.getState().get('p', 4)?.size).toBe(6);
    expect(setClip).toHaveBeenCalledWith(4, { name: '04_Verse1_10-18.mp4', size: 6 }, ['downloaded', 'tagged']);
  });
});
