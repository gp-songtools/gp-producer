// Pure rules, kept apart from the Chrome APIs so they can be tested.

/** Clips are saved inside this folder of the browser's Downloads folder. */
export const FOLDER = 'GP Producer';

const FLOW_ORIGIN = 'https://flow.google.com';
const VIDEO_HOST = /(^|\.)googlevideo\.com$/;

/**
 * What a request is, if it is a video Flow is loading: { id, dur, mime, source }. Anything else (other hosts, images,
 * other pages' videos) gives null. `initiator` is the page that made the request.
 */
export function parseVideoRequest(url, initiator) {
  try {
    const x = new URL(String(url));
    if (x.protocol !== 'https:' || !VIDEO_HOST.test(x.hostname) || x.pathname !== '/videoplayback') return null;
    const p = x.searchParams;
    const mime = p.get('mime') || '';
    const source = p.get('source') || '';
    if (!mime.startsWith('video/')) return null;
    if (initiator !== FLOW_ORIGIN && !source.includes('ai_sandbox')) return null;
    const id = p.get('id') || '';
    if (!id) return null;
    return { id, dur: Number(p.get('dur')) || 0, mime, source };
  } catch {
    return null;
  }
}

/**
 * A <video> element whose source is Flow's own link (https://flow.google.com/asb/<id>), which is how Flow's player
 * loads a clip: { id, dur, mime, source } or null. `dur` is the length in seconds the page reports for the element.
 * The same /asb/ addresses also serve preview pictures, so this is only ever used for <video> elements.
 */
export function parseFlowVideo(url, dur) {
  const m = /^https:\/\/flow\.google\.com\/asb\/([A-Za-z0-9_-]{10,})/.exec(String(url ?? ''));
  const seconds = Number(dur);
  if (!m || !Number.isFinite(seconds) || seconds <= 0) return null;
  return { id: m[1], dur: seconds, mime: 'video/mp4', source: 'flow_asb' };
}

/** The link without the parts that only describe one partial read, so it fetches the whole file. The signed parts stay. */
export function wholeFileUrl(url) {
  const x = new URL(String(url));
  for (const k of ['range', 'rn', 'rbuf', 'cpn', 'alr', 'ump', 'srfvp']) x.searchParams.delete(k);
  return x.toString();
}

/** Flow's preview-picture id inside an address such as https://flow.google.com/asb/<id>=s1600-rw, or ''. */
export function thumbToken(src) {
  const m = /\/asb\/([A-Za-z0-9_-]{10,})/.exec(String(src ?? ''));
  return m ? m[1] : '';
}

/**
 * Which remembered video is the clip being asked for.
 *  1. If the app knows the clip's preview picture (`thumb`) and a remembered video came from that same picture's tile,
 *     that video is the answer, whenever it was seen: it is exactly the clip.
 *  2. Otherwise: first seen at or after `since`, and the length the app asked Flow for. Flow's real lengths are within
 *     a fraction of a second of that (12 -> 12.07, 13 -> 13.07), so the tolerance is tight: a 13 s clip must never
 *     pass for a 12 s one. Of those, the most recently seen wins. Null when none fits.
 */
export function pickVideo(videos, since, seconds, thumb = '', tolerance = 0.5) {
  if (thumb) {
    const exact = videos.filter((v) => v.thumb === thumb);
    if (exact.length) return exact.reduce((a, b) => (b.t > a.t ? b : a));
  }
  const fits = videos.filter((v) => v.t >= since && (!seconds || Math.abs(v.dur - seconds) <= tolerance));
  return fits.length ? fits.reduce((a, b) => (b.t > a.t ? b : a)) : null;
}

/** A safe file name (no extension, no folders, no odd characters). "02_Verse1_20-32.mp4" -> "02_Verse1_20-32". */
export function cleanName(name) {
  const base = String(name ?? '')
    .replace(/\.[A-Za-z0-9]{1,4}$/, '')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return base || 'clip';
}

/** The file extension for a video mime type, or null when it isn't one we save. */
export function extensionFor(mime) {
  switch (String(mime ?? '').split(';')[0].trim().toLowerCase()) {
    case 'video/mp4':
      return 'mp4';
    case 'video/webm':
      return 'webm';
    case 'video/quicktime':
      return 'mov';
    default:
      return null;
  }
}
