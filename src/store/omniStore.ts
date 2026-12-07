import { create } from 'zustand';
import type { Generation } from '../types/blueprint';

/**
 * Files chosen and videos made in this session for the Gemini API step, by project and scene. Never persisted: videos are
 * large. Only the facts (Generation) are saved on the scene.
 */
export interface OmniOutput {
  video: Blob;
  interactionId: string;
  generation: Generation;
}

interface OmniState {
  grey: Map<string, File>;
  images: Map<string, File>;
  outputs: Map<string, OmniOutput>;
  /** The last frame of a scene's newest result, or a frame picked by hand, to start the next scene from. */
  frames: Map<string, Blob>;
  setGrey: (projectId: string, scene: number, file: File | null) => void;
  setImage: (projectId: string, scene: number, name: string, file: File | null) => void;
  setOutput: (projectId: string, scene: number, out: OmniOutput | null) => void;
  setFrame: (projectId: string, scene: number, frame: Blob | null) => void;
}

const k = (projectId: string, scene: number, name = '') => `${projectId}:${scene}:${name}`;
const put = <V,>(m: Map<string, V>, key: string, v: V | null) => {
  const next = new Map(m);
  if (v) next.set(key, v);
  else next.delete(key);
  return next;
};

export const useOmniStore = create<OmniState>((set) => ({
  grey: new Map(),
  images: new Map(),
  outputs: new Map(),
  frames: new Map(),
  setGrey: (p, s, f) => set((st) => ({ grey: put(st.grey, k(p, s), f) })),
  setImage: (p, s, n, f) => set((st) => ({ images: put(st.images, k(p, s, n), f) })),
  setOutput: (p, s, o) => set((st) => ({ outputs: put(st.outputs, k(p, s), o) })),
  setFrame: (p, s, f) => set((st) => ({ frames: put(st.frames, k(p, s), f) })),
}));

export const omniKey = k;
