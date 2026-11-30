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

/** The link without the parts that only describe one partial read, so it fetches the whole file. The signed parts stay. */
export function wholeFileUrl(url) {
  const x = new URL(String(url));
  for (const k of ['range', 'rn', 'rbuf', 'cpn', 'alr', 'ump', 'srfvp']) x.searchParams.delete(k);
  return x.toString();
}

/**
 * Which remembered video is the new clip: first seen at or after `since`, and about `seconds` long (the length the
 * app asked Flow for, give or take a second and a half). The most recently seen wins. Null when none fits.
 */
export function pickVideo(videos, since, seconds, tolerance = 1.5) {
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
