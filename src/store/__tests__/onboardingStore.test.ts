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
import { evaluate, progress, targetProject } from '../../lib/onboarding';
import { useOnboardingStore } from '../onboardingStore';
import { useSettingsStore } from '../settingsStore';

const reset = () => useOnboardingStore.setState({ exported: [], dismissed: false, snapshot: { hasAnthropicKey: false, projects: [] } });

beforeEach(async () => {
  await db._resetDbForTests();
  globalThis.indexedDB = new IDBFactory();
  mem.clear();
  useSettingsStore.setState({ anthropicKey: '' });
  reset();
});

const saved = () => JSON.parse(mem.get('gpp.onboarding') ?? '{}');
const vision = { narrativeArc: 'arc', visualTone: '', mood: '', palette: '', aesthetic: '' };

/** A finished project: lyrics, runtime, vision, a blueprint, an image and a ticked scene. */
async function finishedProject(name = 'Done') {
  const p = await db.createProject(name);
  await db.putProject({ ...p, lrcLines: [{ t: 1, text: 'a' }], runtimeSec: 60, vision });
  const scenes = goodLedger();
  scenes[0] = { ...scenes[0], checklist: { tagged: true } };
  await db.replaceBlueprint(p.id, [], scenes);
  await db.putImage({ id: `i-${p.id}`, projectId: p.id, ownerKey: 'scene:1', kind: 'keyframe', blob: new Blob(['x']), mime: 'image/png', width: 1, height: 1, model: 'm', prompt: 'p', source: 'generated', createdAt: 1 });
  return p.id;
}

const stepsFor = (id: string | undefined) => {
  const { snapshot, exported } = useOnboardingStore.getState();
  return evaluate(snapshot, targetProject(snapshot, id), exported);
};

describe('onboardingStore', () => {
  it('reads the keys and every project, without remembering ticks', async () => {
    useSettingsStore.setState({ anthropicKey: 'sk-x' });
    const id = await finishedProject();
    await useOnboardingStore.getState().refresh();
    const { snapshot } = useOnboardingStore.getState();
    expect(snapshot.hasAnthropicKey).toBe(true);
    expect(snapshot.projects).toHaveLength(1);
    expect(stepsFor(id)).toMatchObject({ key: true, project: true, setup: true, blueprint: true, images: true, produce: true, export: false });
    expect(mem.get('gpp.onboarding')).toBeUndefined(); // nothing about progress is saved
  });

  it('a new project starts again after a finished one, and the finished one stays finished', async () => {
    useSettingsStore.setState({ anthropicKey: 'sk-x' });
    const oldId = await finishedProject('Old');
    useOnboardingStore.getState().markExported(oldId);
    await new Promise((r) => setTimeout(r, 5));
    const fresh = await db.createProject('Fresh');
    await useOnboardingStore.getState().refresh();

    const fresher = stepsFor(fresh.id);
    expect(fresher).toEqual({ key: true, project: true, setup: false, blueprint: false, images: false, produce: false, export: false });
    expect(progress(fresher)).toMatchObject({ done: 2, next: { id: 'setup' } });
    expect(progress(stepsFor(oldId))).toMatchObject({ done: 7, next: null });
    // with nothing open, the most recently edited project is the one it follows
    expect(progress(stepsFor(undefined)).next?.id).toBe('setup');
  });

  it('un-ticks when the data goes away (it reflects what is there, not what once was)', async () => {
    useSettingsStore.setState({ anthropicKey: 'sk-x' });
    const id = await finishedProject();
    await useOnboardingStore.getState().refresh();
    expect(stepsFor(id).blueprint).toBe(true);
    await db.replaceBlueprint(id, [], []);
    useSettingsStore.setState({ anthropicKey: '' });
    await useOnboardingStore.getState().refresh();
    expect(stepsFor(id)).toMatchObject({ key: false, blueprint: false, produce: false });
  });

  it('remembers an export per project, once, and keeps it across a reload of the data', async () => {
    const a = await db.createProject('A');
    const b = await db.createProject('B');
    useOnboardingStore.getState().markExported(a.id);
    useOnboardingStore.getState().markExported(a.id);
    expect(useOnboardingStore.getState().exported).toEqual([a.id]);
    expect(saved().exported).toEqual([a.id]);
    await useOnboardingStore.getState().refresh();
    expect(stepsFor(a.id).export).toBe(true);
    expect(stepsFor(b.id).export).toBe(false);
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
  });
});
