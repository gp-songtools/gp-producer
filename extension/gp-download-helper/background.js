// GP Producer download helper. Answers two messages from the GP Producer web page, and nothing else:
//   { type: 'ping' }                       -> { ok: true, version }
//   { type: 'download', url, filename }    -> saves the clip to Downloads/GP Producer/<filename>.<ext>
// It checks the link really is a video first, so a preview image is never saved as a clip. It never upscales
// anything and never contacts any address except the Google link it is given.
import { allowedUrl, cleanName, extensionFor, FOLDER } from './rules.js';

const VERSION = chrome.runtime.getManifest().version;
const SAVE_TIMEOUT_MS = 10 * 60 * 1000;

chrome.runtime.onMessageExternal.addListener((msg, _sender, sendResponse) => {
  handle(msg).then(sendResponse, (e) => sendResponse({ ok: false, error: 'failed', message: String((e && e.message) || e) }));
  return true; // answer asynchronously
});

async function handle(msg) {
  if (msg && msg.type === 'ping') return { ok: true, version: VERSION };
  if (!msg || msg.type !== 'download') return { ok: false, error: 'unknown', message: 'Unknown request.' };
  if (!allowedUrl(msg.url)) return { ok: false, error: 'bad_url', message: 'That link is not a Google address, so it was not downloaded.' };

  const res = await fetch(msg.url, { credentials: 'include' });
  if (!res.ok) return { ok: false, error: 'http', message: `Google answered ${res.status} for the clip link. Make sure you are logged in to Google in this browser, then try again.` };
  const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (res.body) res.body.cancel().catch(() => {});
  const ext = extensionFor(type);
  if (!ext) return { ok: false, error: 'not_video', contentType: type, message: `That link is ${type || 'not a video'}, not the video file, so nothing was saved.` };

  const id = await chrome.downloads.download({ url: msg.url, filename: `${FOLDER}/${cleanName(msg.filename)}.${ext}`, conflictAction: 'uniquify', saveAs: false });
  return waitForDownload(id);
}

function waitForDownload(id) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => finish({ ok: false, error: 'timeout', message: 'The download did not finish in 10 minutes.' }), SAVE_TIMEOUT_MS);
    const onChanged = (delta) => {
      if (delta.id === id && delta.state) check();
    };
    chrome.downloads.onChanged.addListener(onChanged);

    function finish(result) {
      clearTimeout(timer);
      chrome.downloads.onChanged.removeListener(onChanged);
      resolve(result);
    }
    async function check() {
      const [item] = await chrome.downloads.search({ id });
      if (!item) return;
      if (item.state === 'complete') finish({ ok: true, path: item.filename, bytes: item.fileSize });
      else if (item.state === 'interrupted') finish({ ok: false, error: 'interrupted', message: `The download was interrupted (${item.error || 'unknown reason'}).` });
    }
    check(); // it may already be finished
  });
}
