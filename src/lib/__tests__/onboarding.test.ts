import { describe, expect, it } from 'vitest';
import { emptyVision } from '../../types/project';
import type { ProjectFacts, Snapshot } from '../onboarding';
import { evaluate, factsOf, mergeDone, parseSaved, progress, serializeSaved, STEPS, targetProject } from '../onboarding';
import { newProject } from '../../types/project';

const facts = (over: Partial<ProjectFacts> = {}): ProjectFacts => ({ id: 'p', updatedAt: 1, lrcLines: [], runtimeSec: null, vision: emptyVision(), audioBrief: '', sceneCount: 0, hasImages: false, anyTick: false, ...over });
const snap = (projects: ProjectFacts[], hasAnthropicKey = false): Snapshot => ({ hasAnthropicKey, projects });
const ready = { lrcLines: [{ t: 3, text: 'hi' }], runtimeSec: 60, vision: { ...emptyVision(), narrativeArc: 'an arc' } };

describe('evaluate', () => {
  it('has nothing done in a brand-new browser', () => {
    expect(evaluate(snap([]))).toEqual({ key: false, project: false, setup: false, blueprint: false, images: false, produce: false });
  });
  it('ticks the key and the project from what is stored', () => {
    expect(evaluate(snap([facts()], true))).toMatchObject({ key: true, project: true, setup: false });
  });
  it('counts the song as set up only with lyrics, a runtime and a vision', () => {
    expect(evaluate(snap([facts({ ...ready })])).setup).toBe(true);
    expect(evaluate(snap([facts({ ...ready, lrcLines: [] })])).setup).toBe(false);
    expect(evaluate(snap([facts({ ...ready, runtimeSec: null })])).setup).toBe(false);
    expect(evaluate(snap([facts({ ...ready, vision: emptyVision() })])).setup).toBe(false);
    expect(evaluate(snap([facts({ ...ready, vision: { ...emptyVision(), visualTone: 'tone' } })])).setup).toBe(true);
  });
  it('does not need the Anthropic key for the setup step (that is its own step)', () => {
    expect(evaluate(snap([facts({ ...ready })], false)).setup).toBe(true);
  });
  it('ticks a step when ANY project reaches it', () => {
    const d = evaluate(snap([facts({ id: 'a' }), facts({ id: 'b', sceneCount: 5, hasImages: true, anyTick: true })]));
    expect(d).toMatchObject({ blueprint: true, images: true, produce: true });
  });
});

describe('mergeDone', () => {
  it('only ever adds: a step stays ticked after its data is gone', () => {
    expect(mergeDone({ key: true, blueprint: true }, { project: true })).toEqual({ key: true, blueprint: true, project: true });
    expect(mergeDone({ key: true }, { key: false })).toEqual({ key: true });
  });
  it('drops anything that is not a real step', () => {
    expect(mergeDone({ nonsense: true } as never, {})).toEqual({});
  });
});

describe('progress', () => {
  it('points at the first required step that is not done', () => {
    expect(progress({}).next?.id).toBe('key');
    expect(progress({ key: true }).next?.id).toBe('project');
    expect(progress({ key: true, project: true, setup: true }).next?.id).toBe('blueprint');
  });
  it('skips the optional images step while a required one remains, then offers it', () => {
    const p = progress({ key: true, project: true, setup: true });
    expect(p.next?.id).toBe('blueprint');
    const q = progress({ key: true, project: true, setup: true, blueprint: true });
    expect(q.next?.id).toBe('produce'); // images is optional, so the next required one comes first
    const r = progress({ key: true, project: true, setup: true, blueprint: true, produce: true, export: true });
    expect(r).toMatchObject({ requiredDone: true, done: 6, total: 7 });
    expect(r.next?.id).toBe('images');
  });
  it('is finished when every step is done', () => {
    const all = Object.fromEntries(STEPS.map((s) => [s.id, true]));
    expect(progress(all)).toMatchObject({ done: 7, total: 7, next: null, requiredDone: true });
  });
  it('lists each step once, with help sections and an optional flag only on images', () => {
    expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length);
    expect(STEPS.filter((s) => s.optional).map((s) => s.id)).toEqual(['images']);
    for (const s of STEPS) expect(s.help).toMatch(/^[a-z0-9-]+$/);
  });
});

describe('targetProject', () => {
  const s = snap([facts({ id: 'old', updatedAt: 1 }), facts({ id: 'new', updatedAt: 9 })]);
  it('prefers the open project, then the most recently edited', () => {
    expect(targetProject(s, 'old')).toBe('old');
    expect(targetProject(s)).toBe('new');
    expect(targetProject(s, 'gone')).toBe('new');
  });
  it('is null with no projects', () => expect(targetProject(snap([]))).toBeNull());
});

describe('saved state', () => {
  it('round-trips, and survives junk', () => {
    const raw = serializeSaved({ done: { key: true, export: true }, dismissed: true });
    expect(parseSaved(raw)).toEqual({ done: { key: true, export: true }, dismissed: true });
    for (const bad of [null, '', '{nope', '[]', '{"done":{"key":"yes"}}']) expect(parseSaved(bad)).toEqual({ done: {}, dismissed: false });
  });
});

describe('factsOf', () => {
  it('reduces a project to the facts the checklist uses', () => {
    const p = { ...newProject('X'), ...ready };
    expect(factsOf(p, [{ checklist: { tagged: true } }, {}], [{ id: 'i' }])).toMatchObject({ sceneCount: 2, hasImages: true, anyTick: true, runtimeSec: 60 });
    expect(factsOf(p, [{ checklist: { tagged: false } }], [])).toMatchObject({ hasImages: false, anyTick: false });
  });
});
