import { describe, expect, it } from 'vitest';
import { downmix, encodeWav, maskSamples, projectStopTags, sceneWav, silentSpans, sliceFileName, sliceSamples, subtract, vocalWindowsForScene } from '../audioSlice';
import { stopTagSignature, parseStopTags } from '../brief';
import type { StopTag } from '../brief';

const line = (t: number, text: string) => ({ t, text });
const scene = (start: number, end: number, vs?: number, ve?: number) => ({ start_sec: start, end_sec: end, lip_sync: vs === undefined ? null : { vocal_start_sec: vs, vocal_end_sec: ve! } });

describe('vocal windows', () => {
  const lrc = [line(10, 'first line'), line(14, 'second line'), line(18, '(ooh ooh)'), line(20, 'third line'), line(26, 'fourth line')];

  it('is the vocal window inside the scene, in seconds from the start of the scene', () => {
    expect(vocalWindowsForScene(scene(8, 16, 10, 15), lrc, [])).toEqual([{ start: 2, end: 7 }]);
    // Clamped to the scene's own stretch.
    expect(vocalWindowsForScene(scene(8, 16, 5, 30), lrc, [])).toEqual([{ start: 0, end: 8 }]);
    // No lip-sync window: nobody sings on screen.
    expect(vocalWindowsForScene(scene(8, 16), lrc, [])).toEqual([]);
  });

  it('goes silent after an INSTRUMENTAL or ECHO tag until the next sung line', () => {
    const tags: StopTag[] = [{ t: 12, tag: 'INSTRUMENTAL' }];
    expect(vocalWindowsForScene(scene(8, 16, 8, 16), lrc, tags)).toEqual([{ start: 0, end: 4 }, { start: 6, end: 8 }]);
    expect(vocalWindowsForScene(scene(8, 16, 8, 16), lrc, [{ t: 15, tag: 'ECHO' }])).toEqual([{ start: 0, end: 7 }]);
  });

  it('skips a narrator span, and the lead lines inside it', () => {
    const tags: StopTag[] = [{ t: 13, tag: 'NARRATOR', endT: 15 }];
    expect(vocalWindowsForScene(scene(8, 16, 8, 16), lrc, tags)).toEqual([{ start: 0, end: 5 }, { start: 7, end: 8 }]);
    // A narrator tag with no end stops singing until the next lead line, like INSTRUMENTAL.
    expect(vocalWindowsForScene(scene(8, 16, 8, 16), lrc, [{ t: 15, tag: 'NARRATOR' }])).toEqual([{ start: 0, end: 7 }]);
  });

  it('silences backing vocals until the next lead line, unless they are kept as sung lines', () => {
    expect(vocalWindowsForScene(scene(16, 24, 16, 24), lrc, [], 'tag')).toEqual([{ start: 0, end: 2 }, { start: 4, end: 8 }]);
    expect(vocalWindowsForScene(scene(16, 24, 16, 24), lrc, [], 'omit')).toEqual([{ start: 0, end: 2 }, { start: 4, end: 8 }]);
    expect(vocalWindowsForScene(scene(16, 24, 16, 24), lrc, [], 'include')).toEqual([{ start: 0, end: 8 }]);
  });

  it('a stop tag after the last line stays silent to the end of the song', () => {
    expect(silentSpans(lrc, [{ t: 28, tag: 'INSTRUMENTAL' }], 'include', 40)).toEqual([{ start: 28, end: 40 }]);
  });

  it('subtracts spans', () => {
    expect(subtract([{ start: 0, end: 10 }], [{ start: 2, end: 3 }, { start: 5, end: 12 }])).toEqual([{ start: 0, end: 2 }, { start: 3, end: 5 }]);
    expect(subtract([{ start: 0, end: 10 }], [{ start: -1, end: 11 }])).toEqual([]);
  });

  it('uses the stop tags the Post tab exports: typed ones always, the brief\'s only once checked by ear', () => {
    const brief = 'STOP TAGS\n[00:12.00] [INSTRUMENTAL]\n';
    const fromBrief = parseStopTags(brief);
    expect(fromBrief.length).toBe(1);
    const manualTags = [{ t: 30, tag: 'ECHO' }];
    expect(projectStopTags({ audioBrief: brief, manualTags }).map((g) => g.t)).toEqual([30]);
    expect(projectStopTags({ audioBrief: brief, manualTags, stopTagsChecked: stopTagSignature(fromBrief) }).map((g) => g.t)).toEqual([12, 30]);
  });
});

describe('slicing and masking samples', () => {
  const rate = 100;
  const song = { samples: Float32Array.from({ length: 1000 }, (_, i) => (i % 2 ? 0.5 : -0.5)), sampleRate: rate };

  it('cuts exactly the scene, padding with silence past either end of the song', () => {
    const s = sliceSamples(song, 2, 4.5);
    expect(s.length).toBe(250);
    expect(s[0]).toBe(song.samples[200]);
    const late = sliceSamples(song, 9, 11);
    expect(late.length).toBe(200);
    expect(late[99]).toBe(song.samples[999]);
    expect(late[100]).toBe(0);
    const early = sliceSamples(song, -1, 1);
    expect(early[99]).toBe(0);
    expect(early[100]).toBe(song.samples[0]);
  });

  it('keeps the sung windows, fades just outside them and silences the rest', () => {
    const ones = new Float32Array(300).fill(1);
    const m = maskSamples(ones, rate, [{ start: 1, end: 2 }], 0.1);
    expect(m[50]).toBe(0);
    expect(m[100]).toBe(1);
    expect(m[199]).toBe(1);
    expect(m[95]).toBeGreaterThan(0);
    expect(m[95]).toBeLessThan(1);
    expect(m[205]).toBeGreaterThan(0);
    expect(m[205]).toBeLessThan(1);
    expect(m[250]).toBe(0);
    expect([...m].every((v) => v >= 0 && v <= 1)).toBe(true);
  });

  it('mixes channels down to one', () => {
    expect([...downmix([Float32Array.from([1, 0]), Float32Array.from([0, 0])])]).toEqual([0.5, 0]);
  });
});

describe('WAV files', () => {
  it('writes a mono 16-bit PCM header and exactly the samples', async () => {
    const b = encodeWav(Float32Array.from([0, 1, -1, 2]), 16000);
    expect(b.type).toBe('audio/wav');
    const v = new DataView(await b.arrayBuffer());
    const str = (at: number, n: number) => String.fromCharCode(...Array.from({ length: n }, (_, i) => v.getUint8(at + i)));
    expect(str(0, 4)).toBe('RIFF');
    expect(v.getUint32(4, true)).toBe(36 + 8);
    expect(str(8, 4)).toBe('WAVE');
    expect(v.getUint16(20, true)).toBe(1);
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(16000);
    expect(v.getUint16(34, true)).toBe(16);
    expect(str(36, 4)).toBe('data');
    expect(v.getUint32(40, true)).toBe(8);
    expect([0, 1, 2, 3].map((i) => v.getInt16(44 + i * 2, true))).toEqual([0, 32767, -32768, 32767]);
  });

  it('a scene slice has round(duration x rate) samples, raw or masked', async () => {
    const song = { samples: new Float32Array(44_100 * 20).fill(0.25), sampleRate: 44_100 };
    const sc = scene(3.3, 10.45, 4, 9);
    for (const kind of ['raw', 'masked'] as const) {
      const b = sceneWav(song, sc, [{ start: 0.7, end: 5.7 }], kind);
      expect(b.size).toBe(44 + Math.round(7.15 * 44_100) * 2);
    }
    expect(sliceFileName('s03_verse_0003-0010.mp4')).toBe('s03_verse_0003-0010_audio.wav');
  });
});
