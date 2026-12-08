import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { scene as mk } from '../../ledger/__tests__/helpers';
import { buildSlicePack, type SliceEntry } from '../slicePack';

const lrc = [{ t: 3, text: 'hello' }, { t: 14, text: 'sing it' }, { t: 17, text: '(oh)' }, { t: 19, text: 'again' }];
const scenes = [mk(2, 12, 25, { section: 'Verse 1A', lip_sync: { vocal_start_sec: 14, vocal_end_sec: 22 } }), mk(1, 0, 12, { section: 'Intro' })];
const audio = { samples: new Float32Array(8000 * 30).fill(0.5), sampleRate: 8000 };

describe('buildSlicePack', () => {
  it('has each LIP-SYNC scene\'s masked slice, its clip when there is one, and a manifest pairing them', async () => {
    const p = await buildSlicePack({ project: { name: 'My Song', lrcLines: lrc }, scenes, audio, source: 'stem', tags: [{ t: 21, tag: 'ECHO' }], withheld: 0, backing: 'tag', clips: new Map([[2, new Blob(['MP4'])]]), notebook: '{"cells":[]}' });
    expect(p.filename).toBe('My-Song-lipsync.zip');
    const zip = await JSZip.loadAsync(await p.blob.arrayBuffer());
    const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir).sort();
    expect(names).toEqual(['My-Song-lipsync/lipsync-handoff.txt', 'My-Song-lipsync/lipsync-shots.ipynb', 'My-Song-lipsync/lyrics-for-lipsync.txt', 'My-Song-lipsync/scenes/02_Verse1A_12-25.mp4', 'My-Song-lipsync/scenes/02_Verse1A_12-25_audio.wav', 'My-Song-lipsync/slices.json'].sort());
    const wav = await zip.file('My-Song-lipsync/scenes/02_Verse1A_12-25_audio.wav')!.async('uint8array');
    expect(wav.length).toBe(44 + 13 * 8000 * 2);
    const m = JSON.parse(await zip.file('My-Song-lipsync/slices.json')!.async('string')) as { cut_from: string; scenes: SliceEntry[] };
    expect(m.cut_from).toBe('stem');
    // Singing from 14 to 17 (the backing line), again from 19 until the ECHO tag at 21: seconds from the scene's start at 12.
    expect(m.scenes).toEqual([{ scene: 2, clip: '02_Verse1A_12-25.mp4', audio: '02_Verse1A_12-25_audio.wav', start_sec: 12, end_sec: 25, singing: [{ start: 2, end: 5 }, { start: 7, end: 9 }], has_clip: true }]);
    // Silent before the singing, sound in it.
    const v = new DataView(wav.buffer, wav.byteOffset);
    expect(v.getInt16(44 + 1 * 8000 * 2, true)).toBe(0);
    expect(v.getInt16(44 + 3 * 8000 * 2, true)).toBeGreaterThan(10000);
  });
});
