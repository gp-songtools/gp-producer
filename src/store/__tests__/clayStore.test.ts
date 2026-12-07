import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from '../../lib/db';
import { clayKey, useClayStore } from '../clayStore';
import { omniKey, useOmniStore } from '../omniStore';

const blob = (t: string) => new Blob([t], { type: 'video/mp4' });

beforeEach(async () => {
  await db._resetDbForTests();
  globalThis.indexedDB = new IDBFactory();
  useClayStore.setState({ saved: new Map(), using: new Map() });
  useOmniStore.setState({ grey: new Map() });
});

describe('kept grey videos', () => {
  it('keeps a video, uses it for Gemini, and brings it back after a reload', async () => {
    await useClayStore.getState().save('p', 8, 'browser', blob('a'));
    expect(useOmniStore.getState().grey.get(omniKey('p', 8))?.name).toBe('shot8.mp4');
    expect(useClayStore.getState().using.get(clayKey('p', 8))).toBe('browser');
    // a reload: memory is empty, storage is not
    useClayStore.setState({ saved: new Map(), using: new Map() });
    useOmniStore.setState({ grey: new Map() });
    await useClayStore.getState().load('p', 8);
    expect(useClayStore.getState().saved.get(clayKey('p', 8))).toHaveLength(1);
    expect(await useOmniStore.getState().grey.get(omniKey('p', 8))?.text()).toBe('a');
  });
  it('keeps one per way of making it and switches between them', async () => {
    await useClayStore.getState().save('p', 8, 'browser', blob('a'));
    await useClayStore.getState().save('p', 8, 'github', blob('b'));
    expect(await useOmniStore.getState().grey.get(omniKey('p', 8))?.text()).toBe('b');
    await useClayStore.getState().use('p', 8, 'browser');
    expect(await useOmniStore.getState().grey.get(omniKey('p', 8))?.text()).toBe('a');
    expect(useClayStore.getState().using.get(clayKey('p', 8))).toBe('browser');
  });
  it('a video made again replaces the earlier one of the same kind', async () => {
    await useClayStore.getState().save('p', 8, 'browser', blob('a'));
    await useClayStore.getState().save('p', 8, 'browser', blob('c'));
    expect(useClayStore.getState().saved.get(clayKey('p', 8))).toHaveLength(1);
  });
  it('deleting the one in use clears Gemini’s grey video; other scenes are untouched', async () => {
    await useClayStore.getState().save('p', 8, 'browser', blob('a'));
    await useClayStore.getState().save('p', 9, 'browser', blob('z'));
    await useClayStore.getState().remove('p', 8, 'browser');
    expect(useOmniStore.getState().grey.get(omniKey('p', 8))).toBeUndefined();
    expect(useClayStore.getState().saved.get(clayKey('p', 8))).toEqual([]);
    expect(await db.listClays('p', 9)).toHaveLength(1);
  });
  it('is removed with its project', async () => {
    const p = await db.createProject('x');
    await useClayStore.getState().save(p.id, 1, 'file', blob('a'), 'mine.mp4');
    await db.deleteProject(p.id);
    expect(await db.listClays(p.id, 1)).toEqual([]);
  });
});
