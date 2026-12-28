import { deflateSync, crc32 } from 'node:zlib';

/** A short song: 40 seconds, four lyric lines (one a backing vocal). */
export const LRC = ['[00:03.00] Hello there', '[00:14.00] I sing this line', '[00:20.00] (oh oh)', '[00:30.00] And this is the end'].join('\n');
export const RUNTIME = '0:40';

/** The blueprint Claude "returns": 3 scenes tiling 0-40 (12s, 13+3, 12), a lip-sync scene, and two anchors. */
export const blueprint = {
  treatment: {
    title: 'The Keeper',
    paragraphs: ['A lighthouse keeper signals a ship that never arrives.', 'The light fails, and dawn answers.'],
    facets: { narrative_metaphor: 'Waiting as devotion', visual_symbolism: 'Light against dark water', pacing_arc: 'Slow, then urgent, then still', camera_language: 'Long takes, slow pushes', color_progression: 'Cold cyan to warm amber' },
  },
  anchors: [
    { id: 'character', name: 'Character', category: 'character', prompt: 'A weathered lighthouse keeper in a yellow oilskin coat, 16:9, cinematic.' },
    { id: 'environment', name: 'Environment', category: 'environment', prompt: 'A stone lighthouse on a wet black rock at dusk, 16:9, cinematic.' },
  ],
  scenes: [
    { scene: 1, section: 'Intro', start_sec: 0, end_sec: 12, base_sec: 12, extension_sec: null, extension_reason: null, duration_sec: 12, anchor_ids: ['character', 'environment'], keyframe_prompt: 'The keeper at the lamp room window.', base_prompt: 'Slow push in on the keeper at the lamp room window as the beam turns.', extension_prompt: null, lip_sync: null },
    { scene: 2, section: 'Verse 1', start_sec: 12, end_sec: 28, base_sec: 13, extension_sec: 3, extension_reason: 'A continuous move that must land on the second line.', duration_sec: 16, anchor_ids: ['character'], keyframe_prompt: 'Close-up of the keeper singing, rain on the glass.', base_prompt: 'Close-up of the keeper singing, face large and front-facing, microphone below the chin.', extension_prompt: 'Continue the shot, drifting back as the beam crosses his face.', lip_sync: { vocal_start_sec: 14, vocal_end_sec: 24 } },
    { scene: 3, section: 'Outro', start_sec: 28, end_sec: 40, base_sec: 12, extension_sec: null, extension_reason: null, duration_sec: 12, anchor_ids: ['character', 'environment'], keyframe_prompt: 'Dawn over the rock, the lamp dark.', base_prompt: 'Wide static shot as dawn breaks and the lamp goes dark.', extension_prompt: null, lip_sync: null },
  ],
};

export const revision = { base_prompt: 'Close-up of the keeper singing, face large and front-facing, a slow gentle dolly in.', extension_prompt: 'Continue the shot, drifting back slowly as the beam crosses his face.', keyframe_prompt: 'Close-up of the keeper singing, rain on the glass, softer light.', notes: 'Slowed the camera move.' };

export const story = {
  beats: [
    { when: 'Verse 1', beat: 'The keeper signals the ship.', joint_to_next: 'and then' },
    { when: 'Chorus', beat: 'The storm comes.', joint_to_next: 'but' },
    { when: 'Outro', beat: 'Dawn answers.', joint_to_next: null },
  ],
  spine: 'The keeper wants the ship home, but the storm drowns his light, therefore he climbs out to the lamp, but it breaks, therefore he signals with fire until dawn answers.',
  weak_joints: [{ between: 'signal to storm', problem: 'The storm does not come because of anything he did.', fix: 'His signalling draws him out into the storm.' }],
  one_breath: 'He wants the ship home, but the storm drowns his light, therefore he climbs to the lamp, but it breaks, therefore he signals with fire.',
  revised_arc: 'A lighthouse keeper keeps signalling a ship that never comes; when a storm drowns his light he climbs out to the lamp, and when it breaks he signals with fire until dawn answers.',
  notes: 'Gave the storm a cause.',
};

export const BRIEF = ['# SONG OVERVIEW', '- Total length: 00:40', '', '# VOCAL MAP', '| Start | End | Type | Words or description |', '| :--- | :--- | :--- | :--- |', '| 00:00 | 00:12 | SPOKEN | Hello there |', '| 00:12 | 00:28 | LEAD SINGING | I sing this line |', '| 00:28 | 00:40 | NO VOCALS | Outro |', '', '# SINGING STOP TAGS', '[00:28.00] [INSTRUMENTAL]', ''].join('\n');

/** Server-sent events for a tool call, the way Anthropic streams it. */
export function toolStream(name: string, input: unknown): string {
  const json = JSON.stringify(input);
  const events: Record<string, unknown>[] = [
    { type: 'message_start', message: { usage: { input_tokens: 100, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_1', name, input: {} } },
  ];
  for (let i = 0; i < json.length; i += 400) events.push({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: json.slice(i, i + 400) } });
  events.push({ type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 200 } }, { type: 'message_stop' });
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

/** A solid-colour PNG of the given size, built here so no binary file is needed. */
export function png(width: number, height: number, rgb: [number, number, number]): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => rgb).flat())]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Enough bytes to pass as an audio file. The Gemini call that receives it is mocked. */
export const FAKE_MP3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2000, 1)]);
