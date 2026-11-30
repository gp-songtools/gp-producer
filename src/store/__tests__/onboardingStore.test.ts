import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// A working localStorage, so persistence can be checked (the test runner has none).
const mem = vi.hoisted(() => {
  const data = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  return data;
});

import * as db from '../../lib/db';
import { goodLedger } from '../../lib/ledger/__tests__/helpers';
import { useOnboardingStore } from '../onboardingStore';
import { useSettingsStore } from '../settingsStore';

const reset = () => useOnboardingStore.setState({ done: {}, dismissed: false, snapshot: { hasAnthropicKey: false, projects: [] } });

beforeEach(async () => {
  await db._resetDbForTests();
  globalThis.indexedDB = new IDBFactory();
  mem.clear();
  useSettingsStore.setState({ anthropicKey: '' });
  reset();
});

const saved = () => JSON.parse(mem.get('gpp.onboarding') ?? '{}');

describe('onboardingStore', () => {
  it('ticks steps from what is stored, and remembers them', async () => {
    await useOnboardingStore.getState().refresh();
    expect(useOnboardingStore.getState().done).toEqual({});
    useSettingsStore.setState({ anthropicKey: 'sk-x' });
    const p = await db.createProject('P');
    await db.putProject({ ...p, lrcLines: [{ t: 1, text: 'a' }], runtimeSec: 60, vision: { narrativeArc: 'arc', visualTone: '', mood: '', palette: '', aesthetic: '' } });
    await db.replaceBlueprint(p.id, [], goodLedger());
    await useOnboardingStore.getState().refresh();
    expect(useOnboardingStore.getState().done).toEqual({ key: true, project: true, setup: true, blueprint: true });
    expect(saved().done).toEqual({ key: true, project: true, setup: true, blueprint: true });
  });

  it('notices images and a ticked scene checklist', async () => {
    const p = await db.createProject('P');
    const scenes = goodLedger();
    scenes[0] = { ...scenes[0], checklist: { tagged: true } };
    await db.replaceBlueprint(p.id, [], scenes);
    await db.putImage({ id: 'i', projectId: p.id, ownerKey: 'scene:1', kind: 'keyframe', blob: new Blob(['x']), mime: 'image/png', width: 1, height: 1, model: 'm', prompt: 'p', source: 'generated', createdAt: 1 });
    await useOnboardingStore.getState().refresh();
    expect(useOnboardingStore.getState().done).toMatchObject({ images: true, produce: true });
  });

  it('never un-ticks: deleting the project or the key leaves progress alone', async () => {
    useSettingsStore.setState({ anthropicKey: 'sk-x' });
    const p = await db.createProject('P');
    await useOnboardingStore.getState().refresh();
    await db.deleteProject(p.id);
    useSettingsStore.setState({ anthropicKey: '' });
    await useOnboardingStore.getState().refresh();
    expect(useOnboardingStore.getState().done).toEqual({ key: true, project: true });
  });

  it('marks an export, which cannot be read from data, once', () => {
    useOnboardingStore.getState().mark('export');
    useOnboardingStore.getState().mark('export');
    expect(useOnboardingStore.getState().done).toEqual({ export: true });
    expect(saved().done).toEqual({ export: true });
  });

  it('absorbs steps found by the live view, adding only', () => {
    useOnboardingStore.getState().mark('key');
    useOnboardingStore.getState().absorb({ setup: true });
    expect(useOnboardingStore.getState().done).toEqual({ key: true, setup: true });
    useOnboardingStore.getState().absorb({});
    expect(useOnboardingStore.getState().done).toEqual({ key: true, setup: true });
  });

  it('can be hidden and shown again, and that is remembered', () => {
    useOnboardingStore.getState().dismiss();
    expect(useOnboardingStore.getState().dismissed).toBe(true);
    expect(saved().dismissed).toBe(true);
    useOnboardingStore.getState().show();
    expect(useOnboardingStore.getState().dismissed).toBe(false);
    expect(saved().dismissed).toBe(false);
  });

  it('keeps what it knew if storage cannot be read', async () => {
    const p = await db.createProject('P');
    await useOnboardingStore.getState().refresh();
    expect(useOnboardingStore.getState().snapshot.projects.map((x) => x.id)).toEqual([p.id]);
    await db._resetDbForTests();
    (globalThis as { indexedDB: unknown }).indexedDB = { open: () => { throw new Error('blocked'); } };
    await useOnboardingStore.getState().refresh();
    expect(useOnboardingStore.getState().snapshot.projects.map((x) => x.id)).toEqual([p.id]);
    expect(useOnboardingStore.getState().done.project).toBe(true);
  });
});
