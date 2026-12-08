import { create } from 'zustand';
import { deleteAudio, getAudio, putAudio, type AudioKind } from '../lib/db';

/**
 * The song (and the optional vocal stem) of the open project. Kept in this browser's IndexedDB with the project, so a reload brings them
 * back; never exported and never sent anywhere except where the user asks (the Gemini audio brief, a Gemini lip-sync test, RunPod slices).
 */
interface AudioState {
  /** Which project the loaded file belongs to, so it doesn't follow you into another project. */
  projectId: string | null;
  url: string | null;
  name: string | null;
  /** The file itself; used for scrubbing and, if you choose, for the Gemini audio brief. */
  file: File | null;
  duration: number | null;
  /** An isolated vocal track of the same song (optional): lip-sync audio slices are cut from it when it is there. */
  vocalStem: File | null;
  /** Set when the browser would not keep a file (storage full or blocked): it still works until the tab is closed. */
  saveError: string | null;
  load: (projectId: string, file: File) => void;
  setDuration: (d: number) => void;
  /** Adds (or with null, removes) the vocal stem. It belongs to the project the song belongs to. */
  setVocalStem: (projectId: string, file: File | null) => void;
  /** Removes the song (not the stem) from the project and from this browser. */
  removeSong: (projectId: string) => void;
  /** Brings back the project's saved song and stem after a reload or a project switch. */
  restore: (projectId: string) => Promise<void>;
  /** Forgets what is in memory (nothing is deleted from the browser). */
  clear: () => void;
}

const NOT_KEPT = "The browser would not keep this file (its storage may be full or blocked), so it is here only until this tab closes.";

function keep(projectId: string, kind: AudioKind, file: File, onError: () => void) {
  void putAudio({ projectId, kind, name: file.name, type: file.type, blob: file, savedAt: Date.now() }).catch(onError);
}

const asFile = (r: { blob: Blob; name: string; type: string }) => new File([r.blob], r.name, { type: r.type || r.blob.type });

export const useAudioStore = create<AudioState>((set, get) => ({
  projectId: null,
  url: null,
  name: null,
  file: null,
  duration: null,
  vocalStem: null,
  saveError: null,
  load: (projectId, file) => {
    const old = get().url;
    if (old) URL.revokeObjectURL(old);
    set({ projectId, url: URL.createObjectURL(file), name: file.name, file, duration: null, saveError: null, ...(get().projectId !== projectId ? { vocalStem: null } : {}) });
    keep(projectId, 'song', file, () => set({ saveError: NOT_KEPT }));
  },
  setVocalStem: (projectId, vocalStem) => {
    set(get().projectId === projectId ? { vocalStem, saveError: null } : { projectId, url: null, name: null, file: null, duration: null, vocalStem, saveError: null });
    if (vocalStem) keep(projectId, 'stem', vocalStem, () => set({ saveError: NOT_KEPT }));
    else void deleteAudio(projectId, 'stem').catch(() => undefined);
  },
  removeSong: (projectId) => {
    const old = get().url;
    if (old && get().projectId === projectId) {
      URL.revokeObjectURL(old);
      set({ url: null, name: null, file: null, duration: null });
    }
    void deleteAudio(projectId, 'song').catch(() => undefined);
  },
  restore: async (projectId) => {
    const s = get();
    if (s.projectId === projectId && (s.file || s.vocalStem)) return;
    const [song, stem] = await Promise.all([getAudio(projectId, 'song').catch(() => undefined), getAudio(projectId, 'stem').catch(() => undefined)]);
    const now = get();
    // Something was added for this project while the files were being read: keep it.
    if (now.projectId === projectId && (now.file || now.vocalStem)) return;
    if (now.url) URL.revokeObjectURL(now.url);
    const file = song ? asFile(song) : null;
    set({ projectId, url: file ? URL.createObjectURL(file) : null, name: file?.name ?? null, file, duration: null, vocalStem: stem ? asFile(stem) : null, saveError: null });
  },
  setDuration: (duration) => set({ duration }),
  clear: () => {
    const old = get().url;
    if (old) URL.revokeObjectURL(old);
    set({ projectId: null, url: null, name: null, file: null, duration: null, vocalStem: null, saveError: null });
  },
}));

const AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|oga|flac|opus)$/i;
export const isAudioFile = (f: File) => f.type.startsWith('audio/') || AUDIO_EXT.test(f.name);
