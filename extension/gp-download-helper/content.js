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
  // ---- Asked by the helper (after GP Producer says a scene has finished): make Flow load that clip's video by doing
  // what you would do, hovering over its thumbnail and, on a later try, pressing the play button on that tile.
  const asked = (token) => /^[A-Za-z0-9_-]{10,}$/.test(token || '');
  const hover = (el) => {
    for (let i = 0, n = el; i < 6 && n; i++, n = n.parentElement) {
      for (const type of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'mousemove']) {
        try {
          const Ev = type.startsWith('pointer') ? PointerEvent : MouseEvent;
          n.dispatchEvent(new Ev(type, { bubbles: true, cancelable: true, view: window }));
        } catch (e) {
          /* some events can't be built here: skip */
        }
      }
    }
  };
  const playButton = (img) => {
    for (let i = 0, n = img; i < 6 && n; i++, n = n.parentElement) {
      for (const b of n.querySelectorAll('button, [role="button"]')) {
        if (/\bplay\b/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.title || ''))) return b;
      }
    }
    return null;
  };
  const preview = (token, attempt) => {
    if (!asked(token)) return { found: false };
    const img = [...document.querySelectorAll('img')].find((i) => (i.currentSrc || i.src || '').includes('/asb/' + token));
    if (!img) return { found: false };
    try {
      img.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } catch (e) {
      /* fine */
    }
    hover(img);
    if (attempt >= 1) {
      const b = playButton(img);
      if (b) b.click();
    }
    return { found: true };
  };
  try {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg && msg.type === 'preview') sendResponse(preview(msg.thumb, Number(msg.attempt) || 0));
    });
  } catch (e) {
    /* not an extension page */
  }

  scan();
  try {
    new PerformanceObserver((list) => list.getEntries().forEach((e) => report(e.name, ''))).observe({ type: 'resource' });
  } catch (e) {
    /* older browsers: the scan below still runs */
  }
  setInterval(scan, 1500);
})();
