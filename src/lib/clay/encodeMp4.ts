import { ArrayBufferTarget, Muxer } from 'mp4-muxer';

/** Whether this browser can turn frames into H.264 video by itself (Chrome, Edge, recent Safari). */
export async function canEncodeMp4(w: number, h: number, fps: number): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false;
  try {
    return !!(await VideoEncoder.isConfigSupported({ codec: 'avc1.4d0028', width: w, height: h, framerate: fps })).supported;
  } catch {
    return false;
  }
}

export interface Mp4Encoder {
  add(canvas: HTMLCanvasElement | OffscreenCanvas, index: number): Promise<void>;
  finish(): Promise<Blob>;
  close(): void;
}

export function startMp4(w: number, h: number, fps: number): Mp4Encoder {
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: 'avc', width: w, height: h, frameRate: fps }, fastStart: 'in-memory' });
  let failure: unknown;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => (failure = e) });
  enc.configure({ codec: 'avc1.4d0028', width: w, height: h, framerate: fps, bitrate: 6_000_000 });
  return {
    async add(canvas, index) {
      if (failure) throw failure;
      while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 5)); // do not let frames pile up in memory
      const frame = new VideoFrame(canvas, { timestamp: Math.round((index * 1_000_000) / fps), duration: Math.round(1_000_000 / fps) });
      enc.encode(frame, { keyFrame: index % fps === 0 });
      frame.close();
    },
    async finish() {
      await enc.flush();
      if (failure) throw failure;
      muxer.finalize();
      enc.close();
      return new Blob([target.buffer], { type: 'video/mp4' });
    },
    close() {
      if (enc.state !== 'closed') enc.close();
    },
  };
}
