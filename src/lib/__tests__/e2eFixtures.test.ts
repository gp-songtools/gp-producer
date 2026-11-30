import { describe, expect, it } from 'vitest';
import { blueprint, BRIEF, LRC, png, revision, RUNTIME, toolStream } from '../../../e2e/fixtures';
import { parseBlueprint, validateBlueprintExtras } from '../blueprint';
import { parseStopTags, parseVocalMap } from '../brief';
import { validateLedger } from '../ledger/validate';
import { parseLrc } from '../lrc';
import { parseRevision } from '../revision';
import { parseTimeInput } from '../ledger/format';

// The end-to-end tests feed the app made-up replies from Claude and Gemini. If those replies stop being valid by the app's
// own rules, the e2e tests would start failing for the wrong reason (or pass while testing nothing). These keep them honest.
describe('end-to-end test fixtures', () => {
  it('the blueprint passes the app\'s own schema and every validator, with no errors or warnings', () => {
    const parsed = parseBlueprint(blueprint);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const runtime = parseTimeInput(RUNTIME)!;
    const issues = [...validateLedger(parsed.blueprint.scenes, runtime, parseLrc(LRC).lines, new Set(parsed.blueprint.anchors.map((a) => a.id))), ...validateBlueprintExtras(parsed.blueprint)];
    expect(issues).toEqual([]);
  });

  it('is the shape the tests rely on: 3 scenes, scene 2 extended and lip-sync, a character anchor first', () => {
    expect(blueprint.scenes.map((s) => [s.scene, s.start_sec, s.end_sec])).toEqual([[1, 0, 12], [2, 12, 28], [3, 28, 40]]);
    expect(blueprint.scenes[1]).toMatchObject({ extension_sec: 3, lip_sync: { vocal_start_sec: 14, vocal_end_sec: 24 } });
    expect(blueprint.anchors[0]).toMatchObject({ id: 'character', category: 'character' });
  });

  it('the revision is accepted for scene 2, and the lyrics have the backing line the tests expect', () => {
    expect(parseRevision(revision, blueprint.scenes[1]).ok).toBe(true);
    expect(parseLrc(LRC).lines.map((l) => l.text)).toEqual(['Hello there', 'I sing this line', '(oh oh)', 'And this is the end']);
  });

  it('the audio brief has the stop tag and vocal map the Post tab tests read', () => {
    expect(parseStopTags(BRIEF)).toEqual([{ t: 28, tag: 'INSTRUMENTAL', source: 'brief' }]);
    expect(parseVocalMap(BRIEF).map((v) => v.type)).toEqual(['SPOKEN', 'LEAD SINGING', 'NO VOCALS']);
  });

  it('builds a valid 16:9 PNG without a binary file, and a well-formed event stream', () => {
    const p = png(160, 90, [1, 2, 3]);
    expect([...p.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(p.readUInt32BE(16)).toBe(160);
    expect(p.readUInt32BE(20)).toBe(90);
    const s = toolStream('submit_blueprint', { a: 1 });
    expect(s).toContain('event: message_start');
    expect(s).toContain('"stop_reason":"tool_use"');
    expect(s.endsWith('\n\n')).toBe(true);
  });
});
