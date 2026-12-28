import { describe, expect, it } from 'vitest';
import { buildSystemPrompt } from '../../../prompts/system';
import { STORY_CHAIN_RULES } from '../../../prompts/storyChain';
import { BlueprintError } from '../errors';
import { checkStory } from '../storyCheckFlow';
import { mockFetch, noSleep, toolStream } from './fixtures';

const vision = { narrativeArc: 'He walks the street, and then the band plays, and then the cube breaks.', visualTone: 'cyan', mood: 'paranoid', palette: 'amber', aesthetic: '35mm' };
const good = {
  beats: [
    { when: 'Verse 1', beat: 'He walks the fake street.', joint_to_next: 'and then' },
    { when: 'Chorus 1', beat: 'The band plays in the cube.', joint_to_next: 'and then' },
    { when: 'Final chorus', beat: 'The cube breaks.', joint_to_next: null },
  ],
  spine: 'He wants out, but every street loops back, therefore he attacks the glass, but the observers close in, therefore he shatters it.',
  weak_joints: [{ between: 'street to band', problem: 'They could swap.', fix: 'The hedge glitch sends him to the cube.' }],
  one_breath: 'He wants out, but the street loops, therefore he breaks the glass.',
  revised_arc: 'He tries to leave a street that keeps looping back...',
  notes: 'Added the cause.',
};
const opts = (f: ReturnType<typeof mockFetch>) => ({
  apiKey: 'k',
  model: 'claude-sonnet-5-5',
  inputs: { vision, lrc: [{ t: 27.04, text: "This place doesn't look familiar" }], runtimeSec: 220, audioBrief: 'Bridge at 2:15' },
  fetchImpl: f.impl,
  sleep: noSleep,
});

describe('Check the story', () => {
  it('sends the arc with the lyrics, the brief and the method, and returns the check', async () => {
    const f = mockFetch([toolStream(good, { usage: [5, 9] })]);
    const r = await checkStory(opts(f));
    const { body } = f.calls[0];
    expect(body.tools[0].name).toBe('submit_story_check');
    expect(body.system).toContain(STORY_CHAIN_RULES);
    const msg = body.messages[0].content as string;
    expect(msg).toContain('and then the band plays');
    expect(msg).toContain("[00:27] This place doesn't look familiar");
    expect(msg).toContain('Bridge at 2:15');
    expect(msg).toContain('03:40');
    expect(r.check.beats[2].joint_to_next).toBeNull();
    expect(r.check.revised_arc).toContain('looping');
    expect(r.usage).toEqual({ input_tokens: 5, output_tokens: 9 });
  });

  it('asks once more when the check is unusable, then gives up clearly', async () => {
    const f = mockFetch([toolStream({ beats: [] }), toolStream(good)]);
    expect((await checkStory(opts(f))).check.spine).toContain('He wants out');
    expect(f.calls[1].body.messages[0].content).toContain('<previous_submission>');
    const g = mockFetch([toolStream({ beats: [] }), toolStream({ beats: [] })]);
    await expect(checkStory(opts(g))).rejects.toBeInstanceOf(BlueprintError);
  });

  it('needs an arc to check', async () => {
    await expect(checkStory({ ...opts(mockFetch([])), inputs: { ...opts(mockFetch([])).inputs, vision: { ...vision, narrativeArc: ' ' } } })).rejects.toThrow(/narrative arc first/);
  });

  it('the blueprint follows the same method', () => {
    expect(buildSystemPrompt(true)).toContain(STORY_CHAIN_RULES);
    expect(buildSystemPrompt(false)).toContain('but / therefore, not and then');
  });
});
