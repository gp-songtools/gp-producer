import { create } from 'zustand';

/** The local audio file lives only in this tab's memory. It is never saved or sent anywhere. */
interface AudioState {
  /** Which project the loaded file belongs to, so it doesn't follow you into another project. */
  projectId: string | null;
  url: string | null;
  name: string | null;
  /** The file itself, in memory only; used for scrubbing and, if you choose, for the Gemini audio brief. */
  file: File | null;
  duration: number | null;
  /** An isolated vocal track of the same song (optional, in memory only): lip-sync audio slices are cut from it when it is there. */
  vocalStem: File | null;
  load: (projectId: string, file: File) => void;
  setDuration: (d: number) => void;
  /** Adds (or with null, removes) the vocal stem. It belongs to the project the song belongs to. */
  setVocalStem: (projectId: string, file: File | null) => void;
  clear: () => void;
}

export const useAudioStore = create<AudioState>((set, get) => ({
  projectId: null,
  url: null,
  name: null,
  file: null,
  duration: null,
  vocalStem: null,
  load: (projectId, file) => {
    const old = get().url;
    if (old) URL.revokeObjectURL(old);
    set({ projectId, url: URL.createObjectURL(file), name: file.name, file, duration: null, ...(get().projectId !== projectId ? { vocalStem: null } : {}) });
  },
  setVocalStem: (projectId, vocalStem) => set(get().projectId === projectId ? { vocalStem } : { projectId, url: null, name: null, file: null, duration: null, vocalStem }),
  setDuration: (duration) => set({ duration }),
  clear: () => {
    const old = get().url;
    if (old) URL.revokeObjectURL(old);
    set({ projectId: null, url: null, name: null, file: null, duration: null, vocalStem: null });
  },
}));

const AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|oga|flac|opus)$/i;
export const isAudioFile = (f: File) => f.type.startsWith('audio/') || AUDIO_EXT.test(f.name);
