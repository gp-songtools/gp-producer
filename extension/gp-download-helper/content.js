// Runs only on Google Flow pages. It reports the ADDRESS of any video the page loads (from the <video> elements and the
// browser's own list of loaded resources) to the helper's background script, plus, when it can tell, the id of the
// clip's preview picture so the helper knows which clip the video is. It reads nothing else: not the page text, not the
// video data, not your account.
(() => {
  const seen = new Set();
  const tokenOf = (src) => {
    const m = /\/asb\/([A-Za-z0-9_-]{10,})/.exec(src || '');
    return m ? m[1] : '';
  };
  /** The preview picture of the tile a video sits in: its poster, or the one picture in its nearest container. */
  const thumbFor = (v) => {
    const fromPoster = tokenOf(v.poster);
    if (fromPoster) return fromPoster;
    let node = v.parentElement;
    for (let i = 0; i < 10 && node; i++, node = node.parentElement) {
      const tokens = new Set();
      for (const im of node.querySelectorAll('img')) {
        const t = tokenOf(im.currentSrc || im.src);
        if (t) tokens.add(t);
      }
      if (tokens.size === 1) return [...tokens][0];
      if (tokens.size > 1) return ''; // the container holds several clips: don't guess
    }
    return '';
  };
  const GOOGLE_VIDEO = /^https:\/\/[^/]*googlevideo\.com\/videoplayback/;
  const FLOW_VIDEO = /^https:\/\/flow\.google\.com\/asb\//;
  // `dur`: the length the page reports for a <video> element (Flow's player uses its own /asb/ link, not googlevideo).
  const report = (url, thumb, dur) => {
    if (!url || !(GOOGLE_VIDEO.test(url) || (FLOW_VIDEO.test(url) && dur > 0))) return;
    const key = url + '|' + (thumb || '') + '|' + (dur || 0);
    if (seen.has(key)) return;
    seen.add(key);
    try {
      chrome.runtime.sendMessage({ type: 'video_seen', url, thumb: thumb || '', dur: dur || 0 });
    } catch (e) {
      /* the extension was reloaded; this page needs a refresh */
    }
  };
  const scan = () => {
    for (const v of document.querySelectorAll('video')) {
      const thumb = thumbFor(v);
      const dur = Number.isFinite(v.duration) ? v.duration : 0;
      report(v.currentSrc || v.src, thumb, dur);
      for (const s of v.querySelectorAll('source')) report(s.src, thumb, dur);
    }
    for (const e of performance.getEntriesByType('resource')) report(e.name, '');
  };
  scan();
  try {
    new PerformanceObserver((list) => list.getEntries().forEach((e) => report(e.name, ''))).observe({ type: 'resource' });
  } catch (e) {
    /* older browsers: the scan below still runs */
  }
  setInterval(scan, 1500);
})();
