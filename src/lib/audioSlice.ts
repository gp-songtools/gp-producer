import type { LrcLine, Scene } from '../types/blueprint';
import type { BackingMode, Project } from '../types/project';
import { inRanges, narratorRanges, NARRATOR, parseStopTags, stopTagSignature, usableTags, type StopTag } from './brief';
import { isBackingVocal } from './lrc';

/**
 * The song cut into one audio file per scene, for a lip-sync tool: exactly the scene's stretch of the song, with everything the on-screen
 * singer must not mouth turned to silence (outside the vocal window, after an INSTRUMENTAL or ECHO tag until the next sung line, a
 * narrator's stretch, backing vocals). Everything here is plain arithmetic on samples, so it is tested without a browser; only `decodeSong`
 * needs the browser's audio decoder.
 */

/** A stretch of time in seconds, [start, end). */
export interface Span {
  start: number;
  end: number;
}

/** The stop tags the exported lyrics file uses: the user's own, plus the Gemini brief's once checked by ear (as on the Post tab). */
export function projectStopTags(project: Pick<Project, 'audioBrief' | 'manualTags' | 'stopTagsChecked'>): StopTag[] {
  const brief = parseStopTags(project.audioBrief ?? '');
  const manual: StopTag[] = (project.manualTags ?? []).map((m) => ({ ...m, source: 'manual' }));
  const checked = brief.length > 0 && project.stopTagsChecked === stopTagSignature(brief);
  return usableTags(brief, manual, checked);
}

/** Spans minus spans. Both sorted or not; the result is sorted, with no empty pieces. */
export function subtract(keep: Span[], cut: Span[]): Span[] {
  let out = keep.filter((k) => k.end > k.start).map((k) => ({ ...k }));
  for (const c of cut) {
    if (c.end <= c.start) continue;
    out = out.flatMap((k) => {
      if (c.end <= k.start || c.start >= k.end) return [k];
      const parts: Span[] = [];
      if (c.start > k.start) parts.push({ start: k.start, end: c.start });
      if (c.end < k.end) parts.push({ start: c.end, end: k.end });
      return parts;
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

/**
 * Where nobody on screen should be singing, in song seconds: each stop tag (INSTRUMENTAL, ECHO, any label) until the next sung lead
 * line; a NARRATOR span from its time to its end (a NARRATOR tag with no end acts like a stop tag); and, unless backing vocals are kept
 * as sung lines, each run of backing lines (wholly in parentheses) until the next lead line.
 */
export function silentSpans(lrc: LrcLine[], tags: StopTag[], backing: BackingMode, songEnd: number): Span[] {
  const narrated = narratorRanges(tags);
  const sorted = [...lrc].sort((a, b) => a.t - b.t);
  const lead = sorted.filter((l) => !inRanges(l.t, narrated) && l.text.trim() && (backing === 'include' || !isBackingVocal(l.text)));
  const nextLead = (t: number) => lead.find((l) => l.t > t)?.t ?? songEnd;
  const out: Span[] = [...narrated];
  for (const g of tags) {
    if (g.tag === NARRATOR && g.endT !== undefined && g.endT > g.t) continue;
    out.push({ start: g.t, end: nextLead(g.t) });
  }
  if (backing !== 'include') for (const l of sorted) if (isBackingVocal(l.text) && !inRanges(l.t, narrated)) out.push({ start: l.t, end: nextLead(l.t) });
  return out.filter((s) => s.end > s.start).sort((a, b) => a.start - b.start);
}

export type SceneTimes = Pick<Scene, 'start_sec' | 'end_sec' | 'lip_sync'>;

/**
 * Where the on-screen singer sings in this scene, in seconds from the start of the scene's slice: the scene's vocal window, minus the
 * silent spans. A scene with no lip-sync window has none (its masked slice is all silence).
 */
export function vocalWindowsForScene(scene: SceneTimes, lrc: LrcLine[], tags: StopTag[], backing: BackingMode = 'tag'): Span[] {
  if (!scene.lip_sync) return [];
  const from = Math.max(scene.start_sec, scene.lip_sync.vocal_start_sec);
  const to = Math.min(scene.end_sec, scene.lip_sync.vocal_end_sec);
  if (to <= from) return [];
  const songEnd = Math.max(scene.end_sec, ...lrc.map((l) => l.t + 1));
  return subtract([{ start: from, end: to }], silentSpans(lrc, tags, backing, songEnd))
    .map((s) => ({ start: round(s.start - scene.start_sec), end: round(s.end - scene.start_sec) }))
    .filter((s) => s.end - s.start > 0.001);
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** Decoded audio, mono: the samples and how many there are per second. */
export interface MonoAudio {
  samples: Float32Array;
  sampleRate: number;
}

/**
 * Exactly [start, end) seconds of the song, sample-accurate, padded with silence where it runs past either end of the song. The length is
 * always round((end - start) * sampleRate) samples.
 */
export function sliceSamples(song: MonoAudio, start: number, end: number): Float32Array {
  const n = Math.max(0, Math.round((end - start) * song.sampleRate));
  const out = new Float32Array(n);
  const first = Math.round(start * song.sampleRate);
  const from = Math.max(0, first);
  const to = Math.min(song.samples.length, first + n);
  if (to > from) out.set(song.samples.subarray(from, to), from - first);
  return out;
}

/** The default fade around each sung stretch: short enough not to blur the timing, long enough that there is no click. */
export const FADE_SEC = 0.02;

/**
 * A copy of the slice with everything outside the windows silent. The sound fades in over `fade` seconds just before each window and out
 * just after it (a half cosine), so a sung word is never clipped and there is no click.
 */
export function maskSamples(samples: Float32Array, sampleRate: number, windows: Span[], fade = FADE_SEC): Float32Array {
  const out = new Float32Array(samples.length);
  const f = Math.max(1, Math.round(fade * sampleRate));
  for (const w of windows) {
    const a = Math.max(0, Math.round(w.start * sampleRate));
    const b = Math.min(samples.length, Math.round(w.end * sampleRate));
    for (let i = Math.max(0, a - f); i < Math.min(samples.length, b + f); i++) {
      const g = i < a ? 0.5 - 0.5 * Math.cos((Math.PI * (i - (a - f))) / f) : i >= b ? 0.5 + 0.5 * Math.cos((Math.PI * (i - b + 1)) / f) : 1;
      // Two windows close together share their fades: keep the louder.
      const v = samples[i] * g;
      if (Math.abs(v) > Math.abs(out[i])) out[i] = v;
    }
  }
  return out;
}

/** A mono 16-bit PCM WAV file of the samples (clipped to -1..1). */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const bytes = samples.length * 2;
  const buf = new ArrayBuffer(44 + bytes);
  const v = new DataView(buf);
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  v.setUint32(4, 36 + bytes, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  v.setUint32(16, 16, true); // size of the fmt chunk
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); // bytes per second
  v.setUint16(32, 2, true); // bytes per sample frame
  v.setUint16(34, 16, true); // bits per sample
  text(36, 'data');
  v.setUint32(40, bytes, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

/** The two versions of a scene's slice. */
export type SliceKind = 'raw' | 'masked';

/** One scene's audio as a WAV: the raw stretch of the song, or the same masked to where the on-screen singer sings. */
export function sceneWav(song: MonoAudio, scene: SceneTimes, windows: Span[], kind: SliceKind): Blob {
  const raw = sliceSamples(song, scene.start_sec, scene.end_sec);
  return encodeWav(kind === 'raw' ? raw : maskSamples(raw, song.sampleRate, windows), song.sampleRate);
}

/** `<file tag>_audio.wav`: the scene's clip name with `_audio` before the extension, so the pair sorts together. */
export const sliceFileName = (fileTag: string): string => `${fileTag.replace(/\.mp4$/i, '')}_audio.wav`;

/** The sample rate slices are made at: what lip-sync tools take, and small (about 88 KB a second). */
export const SLICE_RATE = 44_100;

/** Mixes the channels of decoded audio down to one. */
export function downmix(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const n = Math.min(...channels.map((c) => c.length));
  const out = new Float32Array(n);
  for (const c of channels) for (let i = 0; i < n; i++) out[i] += c[i] / channels.length;
  return out;
}

/** Decodes a song file in this browser, resampled to `SLICE_RATE`, mono. Nothing leaves the browser. */
export async function decodeSong(file: Blob): Promise<MonoAudio> {
  const Ctx = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  // An offline context decodes without needing a click first, and resamples to its own rate.
  const ctx = new Ctx(1, 1, SLICE_RATE);
  const buf = await ctx.decodeAudioData(await file.arrayBuffer());
  const channels = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  return { samples: downmix(channels), sampleRate: buf.sampleRate };
}
