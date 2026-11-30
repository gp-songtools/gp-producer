// Pure rules, kept apart from the Chrome APIs so they can be tested.

/** Clips are saved inside this folder of the browser's Downloads folder. */
export const FOLDER = 'GP Producer';

const HOSTS = [/^flow\.google\.com$/, /(^|\.)googleusercontent\.com$/, /(^|\.)googleapis\.com$/, /(^|\.)google\.com$/];

/** Only https links on Google's own hosts are ever fetched. */
export function allowedUrl(u) {
  try {
    const x = new URL(String(u));
    return x.protocol === 'https:' && HOSTS.some((r) => r.test(x.hostname));
  } catch {
    return false;
  }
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

/** The file extension for a video content type, or null when the link isn't a video. */
export function extensionFor(contentType) {
  switch (String(contentType ?? '').split(';')[0].trim().toLowerCase()) {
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
