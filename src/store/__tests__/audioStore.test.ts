import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from '../../lib/db';
import { useAudioStore } from '../audioStore';

const wav = (name: string, text = 'RIFF') => new File([text], name, { type: 'audio/wav' });
const settle = () => new Promise((r) => setTimeout(r, 20));

beforeEach(async () => {
  await db._resetDbForTests();
  globalThis.indexedDB = new IDBFactory();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
  useAudioStore.getState().clear();
});

describe('the song and vocal stem are kept with the project', () => {
  it('come back after a reload, per project', async () => {
    const a = useAudioStore.getState();
    a.load('p1', wav('song.wav', 'SONG'));
    a.setVocalStem('p1', wav('vocals.wav', 'STEM'));
    await settle();
    useAudioStore.getState().clear(); // the reload
    await useAudioStore.getState().restore('p1');
    const s = useAudioStore.getState();
    expect(s.projectId).toBe('p1');
    expect(s.name).toBe('song.wav');
    expect(await s.file!.text()).toBe('SONG');
    expect(s.vocalStem!.name).toBe('vocals.wav');
    expect(s.url).toBe('blob:x');
    await useAudioStore.getState().restore('p2');
    expect(useAudioStore.getState()).toMatchObject({ projectId: 'p2', file: null, vocalStem: null, url: null });
  });

  it('removing the song or the stem removes it from the browser too, and deleting the project deletes both', async () => {
    const p = await db.createProject('A');
    const a = useAudioStore.getState();
    a.load(p.id, wav('song.wav'));
    a.setVocalStem(p.id, wav('vocals.wav'));
    await settle();
    useAudioStore.getState().removeSong(p.id);
    await settle();
    expect(await db.getAudio(p.id, 'song')).toBeUndefined();
    expect((await db.getAudio(p.id, 'stem'))?.name).toBe('vocals.wav');
    await db.deleteProject(p.id);
    expect(await db.getAudio(p.id, 'stem')).toBeUndefined();
  });

  it('says so when the browser will not keep the file, and keeps it in memory', async () => {
    const put = vi.spyOn(db, 'putAudio').mockRejectedValue(new Error('QuotaExceededError'));
    useAudioStore.getState().load('p1', wav('song.wav'));
    await settle();
    expect(useAudioStore.getState().saveError).toMatch(/only until this tab closes/);
    expect(useAudioStore.getState().file).not.toBeNull();
    put.mockRestore();
  });
});
