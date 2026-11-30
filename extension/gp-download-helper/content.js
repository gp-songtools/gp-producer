// Runs only on Google Flow pages. It reports the ADDRESS of any video the page loads (from the <video> elements and the
// browser's own list of loaded resources) to the helper's background script. It reads nothing else: not the page, not the
// video data, not your account.
(() => {
  const seen = new Set();
  const report = (url) => {
    if (!url || seen.has(url) || !/^https:\/\/[^/]*googlevideo\.com\/videoplayback/.test(url)) return;
    seen.add(url);
    try {
      chrome.runtime.sendMessage({ type: 'video_seen', url });
    } catch (e) {
      /* the extension was reloaded; this page needs a refresh */
    }
  };
  const scan = () => {
    for (const v of document.querySelectorAll('video')) {
      report(v.currentSrc || v.src);
      for (const s of v.querySelectorAll('source')) report(s.src);
    }
    for (const e of performance.getEntriesByType('resource')) report(e.name);
  };
  scan();
  try {
    new PerformanceObserver((list) => list.getEntries().forEach((e) => report(e.name))).observe({ type: 'resource' });
  } catch (e) {
    /* older browsers: the scan below still runs */
  }
  setInterval(scan, 1500);
})();
