/** The final picture of a video, as a PNG. Used to carry one scene's last frame into the next as a continuity image. Browser only. */
export async function lastFrame(video: Blob): Promise<Blob> {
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
      // a hair before the end: seeking to exactly the end can give an empty frame
      el.currentTime = Math.max(0, (Number.isFinite(el.duration) ? el.duration : 0) - 0.05);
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
