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
