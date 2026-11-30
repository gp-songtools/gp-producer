// GP Producer download helper. Two jobs:
//  1. While you use Google Flow, it notes the addresses of the videos that Flow's page loads (the address only: it
//     never reads the video, the page, or anything else). It learns them two ways: from the browser's network events,
//     and from a small script on Flow pages (content.js) that reports the <video> addresses and lengths.
//  2. When the GP Producer page asks (it answers that page and nothing else), it saves the new clip to
//     Downloads/GP Producer/<scene file tag>.mp4. It never upscales and never contacts anything but Google's video host.
//
//   { type: 'ping' }                                              -> { ok: true, version }
//   { type: 'save_latest', filename, since, seconds, thumb, waitMs } -> (previews the clip in the Flow tab if it isn't
//                                                                   loaded yet, then) saves the clip: the one from preview picture
//                                                                   `thumb` if known, else the newest of that length
import { cleanName, extensionFor, FOLDER, parseFlowVideo, parseVideoRequest, pickVideo, thumbToken, wholeFileUrl } from './rules.js';

const VERSION = chrome.runtime.getManifest().version;
const SAVE_TIMEOUT_MS = 10 * 60 * 1000;
const KEEP = 60;
const KEY = 'videos';

// ---- 1. remember Flow's video addresses (in session storage, so they survive the worker sleeping) ----
let chain = Promise.resolve();
const queue = (job) => {
  chain = chain.then(job).catch((e) => console.warn('GP helper:', e));
};

chrome.webRequest.onResponseStarted.addListener(
  (d) => {
    const v = parseVideoRequest(d.url, d.initiator);
    queue(() => count(v ? 'network' : 'networkIgnored'));
    if (v) queue(() => remember(v, d.url, ''));
  },
  { urls: ['https://*.googlevideo.com/*'] },
);

// From content.js on Flow pages.
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== 'video_seen' || sender.id !== chrome.runtime.id) return;
  const v = parseVideoRequest(msg.url, 'https://flow.google.com') || parseFlowVideo(msg.url, msg.dur);
  queue(() => count(v ? 'page' : 'pageIgnored'));
  if (v) queue(() => remember(v, msg.url, thumbToken('/asb/' + String(msg.thumb || ''))));
});

/** How many times each source reported something, so a failure can say what the helper did and didn't see. */
async function count(name) {
  const r = await chrome.storage.session.get('diag');
  const d = r.diag || {};
  d[name] = (d[name] || 0) + 1;
  await chrome.storage.session.set({ diag: d });
}

async function load() {
  const r = await chrome.storage.session.get(KEY);
  return r[KEY] || {};
}

async function remember(v, url, thumb) {
  const all = await load();
  const known = all[v.id];
  // t: when first seen. A known preview picture is never lost to a later report that lacks one.
  all[v.id] = { id: v.id, dur: v.dur, mime: v.mime, url: wholeFileUrl(url), t: known ? known.t : Date.now(), thumb: thumb || (known && known.thumb) || '' };
  const newest = Object.values(all).sort((a, b) => b.t - a.t).slice(0, KEEP);
  await chrome.storage.session.set({ [KEY]: Object.fromEntries(newest.map((x) => [x.id, x])) });
}

// ---- 2. answer GP Producer ----
chrome.runtime.onMessageExternal.addListener((msg, _sender, sendResponse) => {
  handle(msg).then(sendResponse, (e) => sendResponse({ ok: false, error: 'failed', message: String((e && e.message) || e) }));
  return true; // answer asynchronously
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function handle(msg) {
  if (msg && msg.type === 'ping') return { ok: true, version: VERSION };
  if (!msg || msg.type !== 'save_latest') return { ok: false, error: 'unknown', message: 'Unknown request.' };

  const since = Number(msg.since) || 0;
  const seconds = Number(msg.seconds) || 0;
  const thumb = thumbToken('/asb/' + String(msg.thumb || ''));
  const deadline = Date.now() + Math.min(Math.max(Number(msg.waitMs) || 0, 0), 120000);
  let hit = null;
  let attempt = 0;
  let lastNudge = 0;
  for (;;) {
    hit = pickVideo(Object.values(await load()), since, seconds, thumb);
    if (hit || Date.now() >= deadline) break;
    // Not loaded yet: ask the Flow tab to preview the clip (hover, then the play button), and try again every few seconds.
    if (thumb && Date.now() - lastNudge > 6000) {
      lastNudge = Date.now();
      await nudge(thumb, attempt++);
    }
    await sleep(1000);
  }
  if (!hit) {
    const all = Object.values(await load()).sort((a, b) => b.t - a.t);
    const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s > 120 ? `${Math.round(s / 60)} min ago` : `${s} s ago`; };
    const seen = all.slice(0, 5).map((v) => ({ dur: Math.round(v.dur * 10) / 10, agoSec: Math.round((Date.now() - v.t) / 1000) }));
    const what = all.length
      ? `It has seen ${all.length} Flow video${all.length === 1 ? '' : 's'} since it started (${all.slice(0, 5).map((v) => `${Math.round(v.dur * 10) / 10} s, ${ago(v.t)}`).join('; ')}), but none that matches this clip${seconds ? ` (about ${seconds} s long)` : ''}.`
      : "It hasn't seen any video load in Flow since it started.";
    const diag = (await chrome.storage.session.get('diag')).diag || {};
    const nudges = ` The helper tried to preview the clip ${diag.previewTried || 0} time(s); the clip's thumbnail was ${diag.tileNotFound ? `not found on the page ${diag.tileNotFound} time(s)` : 'found'}${diag.pageNotReachable ? `; the Flow page could not be reached ${diag.pageNotReachable} time(s) (reload the Flow tab)` : ''}.`;
    const counts = `Counts since it started: network events for Google video ${(diag.network || 0) + (diag.networkIgnored || 0)} (${diag.network || 0} were Flow videos), video addresses reported by Flow pages ${(diag.page || 0) + (diag.pageIgnored || 0)} (${diag.page || 0} were Flow videos).`;
    return { ok: false, error: 'no_video_seen', seen, message: `The helper didn't find the clip. ${what} ${counts} ${nudges} Keep the Flow tab open and visible (reload it once after updating the helper), hover over the clip's thumbnail in Flow until it previews, then click Save clip from Flow.` };
  }
  let mime = hit.mime;
  if (/^https:\/\/flow\.google\.com\//.test(hit.url)) {
    // Flow's own link also serves preview pictures, so check this one really is a video before saving it.
    const res = await fetch(hit.url, { credentials: 'include' });
    mime = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (res.body) res.body.cancel().catch(() => {});
    if (!res.ok) return { ok: false, error: 'http', message: `Flow answered ${res.status} for the clip's link. Make sure you are logged in to Google in this browser, then try again.` };
  }
  const ext = extensionFor(mime);
  if (!ext) return { ok: false, error: 'not_video', message: `The clip's link is ${mime || 'not a video'}, not a video file, so nothing was saved.` };
  const id = await chrome.downloads.download({ url: hit.url, filename: `${FOLDER}/${cleanName(msg.filename)}.${ext}`, conflictAction: 'uniquify', saveAs: false });
  return waitForDownload(id);
}

/** Asks every open Flow tab to preview the clip whose preview picture has this id. */
async function nudge(thumb, attempt) {
  let tabs = [];
  try {
    tabs = await chrome.tabs.query({ url: 'https://flow.google.com/*' });
  } catch (e) {
    return;
  }
  for (const tab of tabs) {
    try {
      const r = await chrome.tabs.sendMessage(tab.id, { type: 'preview', thumb, attempt });
      queue(() => count(r && r.found ? 'previewTried' : 'tileNotFound'));
    } catch (e) {
      queue(() => count('pageNotReachable')); // the tab needs a reload after the helper was updated
    }
  }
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
