/** Maximum delay we buffer for, in milliseconds (caps memory use). */
export const MAX_VIDEO_DELAY = 1000;

interface BufferedFrame {
  t: number;
  canvas: HTMLCanvasElement;
}

// Ring of recent frames, oldest first. Canvases are recycled via `pool`.
const buffer: BufferedFrame[] = [];
const pool: HTMLCanvasElement[] = [];

function takeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = pool.pop() ?? document.createElement("canvas");
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return canvas;
}

/**
 * Copy the current video frame into the delay buffer and return that (live)
 * frame. Only `retainMs` of history is kept (so memory stays small when the
 * delay is low); older frames are recycled. With `mirror`, the frame is flipped
 * horizontally here so the AI, tracking and display all see the same image.
 */
export function captureFrame(
  video: HTMLVideoElement,
  now: number,
  retainMs: number,
  mirror: boolean,
): HTMLCanvasElement {
  const width = video.videoWidth;
  const height = video.videoHeight;
  const canvas = takeCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  // setTransform (not scale) because recycled canvases keep their old transform.
  ctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? width : 0, 0);
  ctx.drawImage(video, 0, 0, width, height);
  buffer.push({ t: now, canvas });

  // Keep a little extra so `delayedFrame` can always find a frame old enough.
  const keep = Math.min(MAX_VIDEO_DELAY, Math.max(0, retainMs) + 200);
  while (buffer.length > 1 && now - buffer[0].t > keep) {
    pool.push(buffer.shift()!.canvas);
  }
  return canvas;
}

/** The most recent (live) frame, or null if nothing buffered yet. */
export function liveFrame(): HTMLCanvasElement | null {
  return buffer.length ? buffer[buffer.length - 1].canvas : null;
}

/**
 * The newest buffered frame that is at least `delayMs` old, so the display lags
 * real time by `delayMs`. Falls back to the live frame while the buffer fills.
 */
export function delayedFrame(delayMs: number, now: number): HTMLCanvasElement | null {
  if (buffer.length === 0) return null;
  if (delayMs <= 0) return buffer[buffer.length - 1].canvas;
  const target = now - delayMs;
  for (let i = buffer.length - 1; i >= 0; i--) {
    if (buffer[i].t <= target) return buffer[i].canvas;
  }
  return buffer[0].canvas;
}
