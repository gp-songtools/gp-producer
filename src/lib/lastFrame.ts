/** The final picture of a video, as a PNG. Used to carry one scene's last frame into the next as a continuity image. Browser only. */
export async function lastFrame(video: Blob): Promise<Blob> {
  return frameAt(video, 'last');
}

/** The first picture of a video, as a PNG (for a lip-sync service, when the scene has no frame image of its own). Browser only. */
export async function firstFrame(video: Blob): Promise<Blob> {
  return frameAt(video, 'first');
}

async function frameAt(video: Blob, which: 'first' | 'last'): Promise<Blob> {
  const url = URL.createObjectURL(video);
  try {
    const el = document.createElement('video');
    el.muted = true;
    el.preload = 'auto';
    el.src = url;
    await new Promise<void>((res, rej) => {
      el.onloadedmetadata = () => res();
      el.onerror = () => rej(new Error('The video could not be read.'));
    });
    await new Promise<void>((res, rej) => {
      el.onseeked = () => res();
      el.onerror = () => rej(new Error('The video could not be read.'));
      // a hair before the end: seeking to exactly the end can give an empty frame; a hair after the start, likewise
      el.currentTime = which === 'first' ? 0.04 : Math.max(0, (Number.isFinite(el.duration) ? el.duration : 0) - 0.05);
    });
    const c = document.createElement('canvas');
    c.width = el.videoWidth;
    c.height = el.videoHeight;
    c.getContext('2d')!.drawImage(el, 0, 0);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not save the frame.'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

const openVideo = async (blob: Blob): Promise<{ el: HTMLVideoElement; url: string }> => {
  const url = URL.createObjectURL(blob);
  const el = document.createElement('video');
  el.muted = true;
  el.preload = 'auto';
  el.src = url;
  await new Promise<void>((res, rej) => {
    el.onloadedmetadata = () => res();
    el.onerror = () => rej(new Error('The video could not be read.'));
  });
  return { el, url };
};

/** Length of a video in seconds, or 0 if it cannot be read. */
export async function videoSeconds(blob: Blob): Promise<number> {
  try {
    const { el, url } = await openVideo(blob);
    URL.revokeObjectURL(url);
    return Number.isFinite(el.duration) ? el.duration : 0;
  } catch {
    return 0;
  }
}

/** The frame rate of a video, from the times its frames are shown while it plays for a moment. 24 when that cannot be told. */
async function frameRate(el: HTMLVideoElement): Promise<number> {
  const rvfc = (el as HTMLVideoElement & { requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number }).requestVideoFrameCallback?.bind(el);
  if (!rvfc) return 24;
  const times: number[] = [];
  try {
    await new Promise<void>((res) => {
      const tick = (_n: number, meta: { mediaTime: number }) => {
        times.push(meta.mediaTime);
        if (times.length >= 12) res();
        else rvfc(tick);
      };
      rvfc(tick);
      void el.play().catch(() => res());
      setTimeout(res, 1500);
    });
  } finally {
    el.pause();
  }
  const gaps = times.slice(1).map((t, i) => t - times[i]).filter((g) => g > 0.005 && g < 0.2).sort((a, b) => a - b);
  if (!gaps.length) return 24;
  const fps = 1 / gaps[Math.floor(gaps.length / 2)];
  return [24, 25, 30, 48, 50, 60].find((f) => Math.abs(f - fps) < 1) ?? 24;
}

/**
 * The part of a video from `start` seconds on, cut exactly into a new MP4: each picture is read at its own moment and encoded again, much faster
 * than real time and without touching the sound (these clips are silent). Needs a browser that can make H.264 video; otherwise it falls back to trimFrom.
 */
export async function trimExact(blob: Blob, start: number, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const { canEncodeMp4, startMp4 } = await import('./clay/encodeMp4');
  const { el, url } = await openVideo(blob);
  try {
    const w = el.videoWidth - (el.videoWidth % 2);
    const h = el.videoHeight - (el.videoHeight % 2);
    const fps = await frameRate(el);
    if (!(await canEncodeMp4(w, h, fps))) return await trimFrom(blob, start);
    if (!Number.isFinite(el.duration) || el.duration - start > 120) throw new Error('This video is not the length expected, so it was not cut.');
    const total = Math.max(0, Math.floor((el.duration - start) * fps));
    if (!total) throw new Error('There is nothing after that point in the video.');
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const enc = startMp4(w, h, fps);
    try {
      for (let i = 0; i < total; i++) {
        await new Promise<void>((res, rej) => {
          el.onseeked = () => res();
          el.onerror = () => rej(new Error('The video could not be read.'));
          el.currentTime = start + (i + 0.5) / fps; // the middle of the frame's time, so rounding cannot pick its neighbour
        });
        ctx.drawImage(el, 0, 0, w, h);
        await enc.add(canvas, i);
        onProgress?.(i + 1, total);
      }
      return await enc.finish();
    } finally {
      enc.close();
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * The part of a video from `start` seconds on, recorded again in the browser (it plays in real time, so it takes as long as the clip).
 * The result is a .webm or .mp4 depending on what this browser can record.
 */
export async function trimFrom(blob: Blob, start: number): Promise<Blob> {
  const { el, url } = await openVideo(blob);
  try {
    const stream = (el as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
    if (!stream || typeof MediaRecorder === 'undefined') throw new Error('This browser cannot cut the video. Download the whole file and trim it in a video editor.');
    el.muted = false;
    el.volume = 0;
    await new Promise<void>((res) => {
      el.onseeked = () => res();
      el.currentTime = start;
    });
    const rec = new MediaRecorder(stream);
    const parts: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const done = new Promise<Blob>((res) => (rec.onstop = () => res(new Blob(parts, { type: rec.mimeType || 'video/webm' }))));
    rec.start();
    el.onended = () => rec.state !== 'inactive' && rec.stop();
    await el.play();
    return await done;
  } finally {
    URL.revokeObjectURL(url);
  }
}
