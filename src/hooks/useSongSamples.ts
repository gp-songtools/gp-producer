import { useEffect, useState } from 'react';
import { decodeSong, type MonoAudio } from '../lib/audioSlice';
import { useAudioStore } from '../store/audioStore';

/** Decoded files, so each is decoded once however many scenes use it. */
const decoded = new WeakMap<Blob, Promise<MonoAudio>>();

export function decodeOnce(file: Blob): Promise<MonoAudio> {
  let p = decoded.get(file);
  if (!p) {
    p = decodeSong(file);
    decoded.set(file, p);
    p.catch(() => decoded.delete(file));
  }
  return p;
}

export type SongSource = 'stem' | 'song';

/** The project's audio to cut lip-sync slices from: the vocal stem when there is one, else the song. Null until it is added. */
export function useSliceSource(projectId: string): { file: File; source: SongSource } | null {
  const a = useAudioStore();
  if (a.projectId !== projectId) return null;
  if (a.vocalStem) return { file: a.vocalStem, source: 'stem' };
  if (a.file) return { file: a.file, source: 'song' };
  return null;
}

/** The decoded samples of the slice source (decoded in this browser, the first time they are needed). */
export function useSongSamples(projectId: string): { audio: MonoAudio | null; source: SongSource | null; error: string; missing: boolean } {
  const src = useSliceSource(projectId);
  const [audio, setAudio] = useState<{ file: File; audio: MonoAudio } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!src) return;
    let live = true;
    setError('');
    decodeOnce(src.file).then(
      (a) => live && setAudio({ file: src.file, audio: a }),
      () => live && setError(`The browser could not decode ${src.file.name}. Try an MP3 or WAV.`),
    );
    return () => {
      live = false;
    };
  }, [src?.file]);
  const current = audio && src && audio.file === src.file ? audio.audio : null;
  return { audio: current, source: src?.source ?? null, error, missing: !src };
}
