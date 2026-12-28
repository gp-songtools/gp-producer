import { create } from 'zustand';
import { STORAGE_KEYS, storageAvailable, storageGet, storageRemove, storageSet } from '../lib/keys';
import { endpointId } from '../lib/api/runpod';
import { DEFAULT_BRIEF_MODEL, DEFAULT_MODELS, DEFAULT_SETTINGS, sanitizeSettings, type Settings } from '../lib/settings';

interface SettingsState {
  anthropicKey: string;
  geminiKey: string;
  /** A fine-grained GitHub token for the optional clay render on GitHub (experiment). Browser only. */
  githubKey: string;
  /** RunPod API key, for lip-syncing scenes with RunPod's InfiniteTalk service. Browser only. */
  runpodKey: string;
  /** The address of the user's Cloudflare Worker that downloads RunPod's videos for the app (RunPod's server refuses web pages). */
  runpodRelay: string;
  /** The ID of the user's own RunPod endpoint running InfiniteTalk from the Hub (wlsdml1114/Infinitetalk_Runpod_hub), for video-to-video lip sync. */
  runpodVideoEndpoint: string;
  /** fal.ai API key, for the Muse Video 2 and HappyWan video models. Browser only. */
  falKey: string;
  settings: Settings;
  /** False when localStorage is blocked: keys then live in memory for this tab only. */
  persistent: boolean;
  setAnthropicKey: (k: string) => void;
  setGeminiKey: (k: string) => void;
  setGithubKey: (k: string) => void;
  setRunpodKey: (k: string) => void;
  setRunpodRelay: (url: string) => void;
  setRunpodVideoEndpoint: (id: string) => void;
  setFalKey: (k: string) => void;
  updateSettings: (patch: Partial<Omit<Settings, 'models'>> & { models?: Partial<Settings['models']> }) => void;
  resetModels: () => void;
  forgetKeys: () => void;
  /** Re-reads localStorage (used on init and in tests). */
  reload: () => void;
}

function readSettings(): Settings {
  const raw = storageGet(STORAGE_KEYS.settings);
  if (!raw) return DEFAULT_SETTINGS;
  try {
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const read = () => ({
  anthropicKey: storageGet(STORAGE_KEYS.anthropic) ?? '',
  geminiKey: storageGet(STORAGE_KEYS.gemini) ?? '',
  githubKey: storageGet(STORAGE_KEYS.github) ?? '',
  runpodKey: storageGet(STORAGE_KEYS.runpod) ?? '',
  runpodRelay: storageGet(STORAGE_KEYS.runpodRelay) ?? '',
  runpodVideoEndpoint: storageGet(STORAGE_KEYS.runpodVideoEndpoint) ?? '',
  falKey: storageGet(STORAGE_KEYS.fal) ?? '',
  settings: readSettings(),
  persistent: storageAvailable(),
});

function saveKey(storageKey: string, value: string) {
  if (value) storageSet(storageKey, value);
  else storageRemove(storageKey);
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...read(),
  setAnthropicKey: (k) => {
    const v = k.trim();
    saveKey(STORAGE_KEYS.anthropic, v);
    set({ anthropicKey: v });
  },
  setGeminiKey: (k) => {
    const v = k.trim();
    saveKey(STORAGE_KEYS.gemini, v);
    set({ geminiKey: v });
  },
  setGithubKey: (k) => {
    const v = k.trim();
    saveKey(STORAGE_KEYS.github, v);
    set({ githubKey: v });
  },
  setRunpodKey: (k) => {
    const v = k.trim();
    saveKey(STORAGE_KEYS.runpod, v);
    set({ runpodKey: v });
  },
  setRunpodRelay: (url) => {
    const v = url.trim().replace(/\/+$/, '');
    saveKey(STORAGE_KEYS.runpodRelay, v);
    set({ runpodRelay: v });
  },
  setRunpodVideoEndpoint: (id) => {
    const v = endpointId(id);
    saveKey(STORAGE_KEYS.runpodVideoEndpoint, v);
    set({ runpodVideoEndpoint: v });
  },
  setFalKey: (k) => {
    const v = k.trim();
    saveKey(STORAGE_KEYS.fal, v);
    set({ falKey: v });
  },
  updateSettings: (patch) => {
    const cur = get().settings;
    const next = sanitizeSettings({ ...cur, ...patch, models: { ...cur.models, ...patch.models } });
    storageSet(STORAGE_KEYS.settings, JSON.stringify(next));
    set({ settings: next });
  },
  resetModels: () => get().updateSettings({ models: { ...DEFAULT_MODELS }, briefModel: DEFAULT_BRIEF_MODEL }),
  forgetKeys: () => {
    storageRemove(STORAGE_KEYS.anthropic);
    storageRemove(STORAGE_KEYS.gemini);
    storageRemove(STORAGE_KEYS.github);
    storageRemove(STORAGE_KEYS.runpod);
    storageRemove(STORAGE_KEYS.fal);
    set({ anthropicKey: '', geminiKey: '', githubKey: '', runpodKey: '', falKey: '' });
  },
  reload: () => set(read()),
}));
