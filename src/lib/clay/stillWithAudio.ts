import { ArrayBufferTarget, Muxer } from 'mp4-muxer';

/** Whether this browser can make an MP4 with sound by itself (H.264 and AAC through WebCodecs: Chrome, Edge). */
export async function canMuxAudio(sampleRate: number): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined' || typeof VideoEncoder === 'undefined') return false;
  try {
    return !!(await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate, numberOfChannels: 1, bitrate: 96_000 })).supported;
  } catch {
    return false;
  }
}

const W = 1280;
const H = 720;
const FPS = 24;

/**
 * An MP4 of one picture held for `seconds`, with the audio under it (AAC, mono). For the lip-sync test that sends the song inside the
 * video to edit (Spike 0, probe B): the picture is the scene's frame, the sound its slice of the song.
 */
export async function stillWithAudio(picture: Blob, samples: Float32Array, sampleRate: number, seconds: number): Promise<Blob> {
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: 'avc', width: W, height: H, frameRate: FPS }, audio: { codec: 'aac', numberOfChannels: 1, sampleRate }, fastStart: 'in-memory' });
  let failure: unknown;
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => (failure = e) });
  venc.configure({ codec: 'avc1.4d0028', width: W, height: H, framerate: FPS, bitrate: 4_000_000 });
  const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => (failure = e) });
  aenc.configure({ codec: 'mp4a.40.2', sampleRate, numberOfChannels: 1, bitrate: 96_000 });
  try {
    // The picture, filling the frame (cropped to 16:9 if it is not).
    const bmp = await createImageBitmap(picture);
    const canvas = new OffscreenCanvas(W, H);
    const g = canvas.getContext('2d')!;
    const scale = Math.max(W / bmp.width, H / bmp.height);
    g.drawImage(bmp, (W - bmp.width * scale) / 2, (H - bmp.height * scale) / 2, bmp.width * scale, bmp.height * scale);
    bmp.close();
    const frames = Math.round(seconds * FPS);
    for (let i = 0; i < frames; i++) {
      if (failure) throw failure;
      while (venc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 5));
      const f = new VideoFrame(canvas, { timestamp: Math.round((i * 1_000_000) / FPS), duration: Math.round(1_000_000 / FPS) });
      venc.encode(f, { keyFrame: i % FPS === 0 });
      f.close();
    }
    // The sound, exactly as long as the picture (padded with silence or cut).
    const n = Math.round(seconds * sampleRate);
    const pcm = new Float32Array(n);
    pcm.set(samples.subarray(0, n));
    const block = 4096;
    for (let at = 0; at < n; at += block) {
      const part = pcm.slice(at, Math.min(n, at + block));
      const d = new AudioData({ format: 'f32-planar', sampleRate, numberOfFrames: part.length, numberOfChannels: 1, timestamp: Math.round((at * 1_000_000) / sampleRate), data: part });
      aenc.encode(d);
      d.close();
    }
    await venc.flush();
    await aenc.flush();
    if (failure) throw failure;
    muxer.finalize();
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    if (venc.state !== 'closed') venc.close();
    if (aenc.state !== 'closed') aenc.close();
  }
}
