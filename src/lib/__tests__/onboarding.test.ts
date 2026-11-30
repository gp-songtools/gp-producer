import { describe, expect, it } from 'vitest';
import { emptyVision, newProject } from '../../types/project';
import type { ProjectFacts, Snapshot } from '../onboarding';
import { evaluate, factsOf, parseSaved, progress, runTarget, serializeSaved, STEPS, targetProject } from '../onboarding';

const facts = (over: Partial<ProjectFacts> = {}): ProjectFacts => ({ id: 'p', name: 'P', createdAt: 1, updatedAt: 1, lrcLines: [], runtimeSec: null, vision: emptyVision(), audioBrief: '', sceneCount: 0, hasImages: false, anyTick: false, ...over });
const snap = (projects: ProjectFacts[], hasAnthropicKey = false): Snapshot => ({ hasAnthropicKey, projects });
const ready = { lrcLines: [{ t: 3, text: 'hi' }], runtimeSec: 60, vision: { ...emptyVision(), narrativeArc: 'an arc' } };
const finished = (id: string, updatedAt = 1) => facts({ id, createdAt: updatedAt, updatedAt, ...ready, sceneCount: 5, hasImages: true, anyTick: true });

describe('evaluate', () => {
  it('has nothing done in a brand-new browser', () => {
    expect(evaluate(snap([]), null, [])).toEqual({ key: false, project: false, setup: false, blueprint: false, images: false, produce: false, export: false });
  });
  it('ticks the key and the project from what is stored', () => {
    expect(evaluate(snap([facts()], true), 'p', [])).toMatchObject({ key: true, project: true, setup: false });
  });
  it('counts the song as set up only with lyrics, a runtime and a vision', () => {
    const setup = (f: Partial<ProjectFacts>) => evaluate(snap([facts({ ...ready, ...f })]), 'p', []).setup;
    expect(setup({})).toBe(true);
    expect(setup({ lrcLines: [] })).toBe(false);
    expect(setup({ runtimeSec: null })).toBe(false);
    expect(setup({ vision: emptyVision() })).toBe(false);
    expect(setup({ vision: { ...emptyVision(), visualTone: 'tone' } })).toBe(true);
  });
  it('does not need the Anthropic key for the setup step (that is its own step)', () => {
    expect(evaluate(snap([facts({ ...ready })], false), 'p', []).setup).toBe(true);
  });
  it('reads the project steps from the chosen project only', () => {
    const d = evaluate(snap([facts({ id: 'a' }), facts({ id: 'b', sceneCount: 5, hasImages: true, anyTick: true })]), 'b', []);
    expect(d).toMatchObject({ blueprint: true, images: true, produce: true });
    expect(evaluate(snap([facts({ id: 'a' }), facts({ id: 'b', sceneCount: 5 })]), 'a', []).blueprint).toBe(false);
  });
  it('has no project steps without a chosen project, or with an unknown one', () => {
    expect(evaluate(snap([finished('a')], true), null, ['a'])).toMatchObject({ key: true, project: true, setup: false, blueprint: false, produce: false, export: false });
    expect(evaluate(snap([finished('a')], true), 'gone', ['a']).setup).toBe(false);
  });
  it('remembers an export for the project it came from, not for the others', () => {
    const s = snap([facts({ id: 'a' }), facts({ id: 'b' })]);
    expect(evaluate(s, 'a', ['a']).export).toBe(true);
    expect(evaluate(s, 'b', ['a']).export).toBe(false);
  });
});

describe('a new project after a finished one (the reported problem)', () => {
  const s = snap([finished('old', 1), facts({ id: 'new', name: 'Fresh', updatedAt: 9 })], true);
  it('starts again at "Set up the song", keeping only the key and the project step', () => {
    const d = evaluate(s, targetProject(s), ['old']);
    expect(d).toEqual({ key: true, project: true, setup: false, blueprint: false, images: false, produce: false, export: false });
    expect(progress(d)).toMatchObject({ done: 2, next: { id: 'setup' } });
  });
  it('the finished project still shows as finished when it is the one open', () => {
    const d = evaluate(s, targetProject(s, 'old'), ['old']);
    expect(progress(d)).toMatchObject({ done: 7, next: null, requiredDone: true });
  });
});

describe('progress', () => {
  it('points at the first required step that is not done', () => {
    expect(progress({}).next?.id).toBe('key');
    expect(progress({ key: true }).next?.id).toBe('project');
    expect(progress({ key: true, project: true, setup: true }).next?.id).toBe('blueprint');
  });
  it('skips the optional images step while a required one remains, then offers it', () => {
    const q = progress({ key: true, project: true, setup: true, blueprint: true });
    expect(q.next?.id).toBe('produce');
    const r = progress({ key: true, project: true, setup: true, blueprint: true, produce: true });
    expect(r).toMatchObject({ requiredDone: true, done: 5, total: 7 });
    expect(r.next?.id).toBe('images');
  });
  it('is finished when every step is done', () => {
    const all = Object.fromEntries(STEPS.map((s) => [s.id, true]));
    expect(progress(all)).toMatchObject({ done: 7, total: 7, next: null, requiredDone: true });
  });
  it('lists each step once, with help sections; only images and export are optional', () => {
    expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length);
    expect(STEPS.filter((s) => s.optional).map((s) => s.id)).toEqual(['images', 'export']);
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
  const blank = { exported: [], dismissed: false, completed: false, startedAt: null };
  it('round-trips, and survives junk', () => {
    const full = { exported: ['a', 'b'], dismissed: true, completed: true, startedAt: 1234 };
    expect(parseSaved(serializeSaved(full))).toEqual(full);
    for (const bad of [null, '', '{nope', '[]', '{"exported":"x"}', '{"startedAt":"soon"}']) expect(parseSaved(bad)).toEqual(blank);
    expect(parseSaved('{"exported":["a",3,null]}').exported).toEqual(['a']);
  });
  it('accepts the older formats, ignoring stored ticks but keeping "hidden"', () => {
    expect(parseSaved('{"done":{"key":true,"blueprint":true,"export":true},"dismissed":true}')).toEqual({ ...blank, dismissed: true });
    expect(parseSaved('{"exported":["a"],"dismissed":false}')).toEqual({ ...blank, exported: ['a'] });
  });
});

describe('starting again from the beginning', () => {
  const old = finished('old', 100);
  const s = snap([old], true);
  it('the first run follows the open or most recent project', () => {
    expect(runTarget(s, null)).toBe('old');
  });
  it('after a restart, nothing earlier counts: no project, no steps, until a new one is made', () => {
    const d = evaluate(s, runTarget(s, 500), ['old'], 500);
    expect(runTarget(s, 500)).toBeNull();
    expect(d).toEqual({ key: true, project: false, setup: false, blueprint: false, images: false, produce: false, export: false });
    expect(progress(d)).toMatchObject({ done: 1, next: { id: 'project' } });
  });
  it('then follows the first project made since the restart', () => {
    const fresh = snap([old, facts({ id: 'fresh', name: 'Fresh', createdAt: 600, updatedAt: 600 }), facts({ id: 'later', createdAt: 700, updatedAt: 700 })], true);
    expect(runTarget(fresh, 500)).toBe('fresh');
    expect(runTarget(fresh, 500, 'old')).toBe('fresh'); // an older project that happens to be open doesn't change what the walkthrough follows
    const d = evaluate(fresh, 'fresh', ['old'], 500);
    expect(d).toMatchObject({ key: true, project: true, setup: false, export: false });
    expect(progress(d)).toMatchObject({ done: 2, next: { id: 'setup' } });
  });
  it('can be finished again, and the earlier project\'s export does not count for the new one', () => {
    const done = snap([old, finished('fresh', 600)], true);
    expect(progress(evaluate(done, 'fresh', ['old'], 500))).toMatchObject({ requiredDone: true, done: 6 });
    expect(evaluate(done, 'fresh', ['old', 'fresh'], 500).export).toBe(true);
  });
});

describe('factsOf', () => {
  it('reduces a project to the facts the checklist uses', () => {
    const p = { ...newProject('X'), ...ready };
    expect(factsOf(p, [{ checklist: { tagged: true } }, {}], [{ id: 'i' }])).toMatchObject({ name: 'X', sceneCount: 2, hasImages: true, anyTick: true, runtimeSec: 60 });
    expect(factsOf(p, [{ checklist: { tagged: false } }], [])).toMatchObject({ hasImages: false, anyTick: false });
  });
});
