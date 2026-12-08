import { describe, expect, it } from 'vitest';
import { NO_LIP_SYNC_RULE, singingWords } from '../noLipSync';
import { buildSystemPrompt } from '../system';
import { buildRevisionSystemPrompt } from '../revision';
import { buildStagingSystemPrompt } from '../stagingSuggestion';
import { flowPromptFor } from '../../lib/flowPrompt';
import { sanitizeSettings } from '../../lib/settings';

describe('Lip syncing off', () => {
  it('is on unless turned off', () => {
    expect(sanitizeSettings({}).lipSync).toBe(true);
    expect(sanitizeSettings({ lipSync: false }).lipSync).toBe(false);
  });

  it('every Claude prompt says no visible singing, and only when off', () => {
    expect(buildSystemPrompt(false)).toContain('lip_sync: always null');
    expect(buildSystemPrompt(false)).toContain(NO_LIP_SYNC_RULE);
    expect(buildSystemPrompt(false)).not.toContain('when the sung line starts');
    expect(buildSystemPrompt()).toContain('set only for scenes with a close-up singing performance');
    expect(buildSystemPrompt()).not.toContain(NO_LIP_SYNC_RULE);
    expect(buildRevisionSystemPrompt(false)).toContain(NO_LIP_SYNC_RULE);
    expect(buildRevisionSystemPrompt(false)).not.toContain('If the scene is LIP-SYNC');
    expect(buildRevisionSystemPrompt()).toContain('If the scene is LIP-SYNC');
    expect(buildStagingSystemPrompt(false)).toContain(NO_LIP_SYNC_RULE);
    expect(buildStagingSystemPrompt()).not.toContain(NO_LIP_SYNC_RULE);
  });

  it('Flow gets no sung-line timing', () => {
    const s = { scene: 5, section: 'Verse', start_sec: 30, end_sec: 38, base_sec: 8, base_prompt: 'An 8-second shot. Dev stares.', lip_sync: { vocal_start_sec: 31, vocal_end_sec: 37 } };
    expect(flowPromptFor(s)).toContain('sung line runs');
    expect(flowPromptFor(s, false)).not.toContain('sung line');
  });

  it('finds singing and talking in a prompt', () => {
    expect(singingWords('He gives a sharp shout and starts singing; he sings the line.')).toEqual(['shout', 'singing', 'sings']);
    expect(singingWords('Dev stares at the screen, mouth closed.')).toEqual([]);
  });
});
