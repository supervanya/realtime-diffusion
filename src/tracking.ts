import type { TrackingKind, TrackingResults } from "./types.ts";

// MediaPipe detection runs in a Web Worker so the (40ms+) synchronous detect
// call never blocks the render/Flux loop. The main thread only downscales the
// frame and hands an ImageBitmap to the worker (a zero-copy transfer).
//
// NOTE: this must be a *classic* worker (no `{ type: "module" }`). MediaPipe's
// WASM runtime relies on `importScripts`, which only exists in classic workers;
// in a module worker it fails with "ModuleFactory not set". Vite still bundles
// the worker's ES imports for us.
const worker = new Worker(new URL("./tracking-worker.ts", import.meta.url));

// Landmarks are normalized (0-1), so detection on a downscaled frame yields the
// same coordinates far more cheaply.
const DETECT_WIDTH = 320;
const scaleCanvas = new OffscreenCanvas(DETECT_WIDTH, DETECT_WIDTH);
const scaleCtx = scaleCanvas.getContext("2d")!;

// Most recent results, updated asynchronously as the worker replies. Returned
// synchronously to callers so overlays render every frame from cached data.
let lastResults: TrackingResults = { ready: false };
// True while the worker is processing a frame, so we never queue a backlog.
let busy = false;
// MediaPipe requires strictly increasing timestamps per landmarker.
let lastTimestamp = 0;

const requested = new Set<TrackingKind>();

interface ResultMessage {
  type: "results";
  results: TrackingResults;
}

worker.onmessage = (event: MessageEvent<ResultMessage>) => {
  if (event.data.type === "results") {
    lastResults = event.data.results;
    busy = false;
  }
};

/** Kick off loading the requested models in the worker (idempotent). */
export function requestTrackers(kinds: TrackingKind[]): void {
  let changed = false;
  for (const kind of kinds) {
    if (!requested.has(kind)) {
      requested.add(kind);
      changed = true;
    }
  }
  if (changed) worker.postMessage({ type: "load", kinds: [...requested] });
}

/**
 * Hand a frame to the detection worker (if it's idle) and return the latest
 * cached results. Non-blocking: the only main-thread cost is a downscale draw.
 */
export function detect(
  image: HTMLCanvasElement | HTMLVideoElement,
  timeMs: number,
  kinds: TrackingKind[],
): TrackingResults {
  if (busy) return lastResults;

  const w = image instanceof HTMLVideoElement ? image.videoWidth : image.width;
  const h = image instanceof HTMLVideoElement ? image.videoHeight : image.height;
  if (!w || !h) return lastResults;

  const dh = Math.max(1, Math.round((DETECT_WIDTH / w) * h));
  if (scaleCanvas.width !== DETECT_WIDTH || scaleCanvas.height !== dh) {
    scaleCanvas.width = DETECT_WIDTH;
    scaleCanvas.height = dh;
  }
  scaleCtx.drawImage(image, 0, 0, DETECT_WIDTH, dh);
  const bitmap = scaleCanvas.transferToImageBitmap();

  const timestamp = timeMs <= lastTimestamp ? lastTimestamp + 1 : timeMs;
  lastTimestamp = timestamp;

  busy = true;
  worker.postMessage({ type: "detect", bitmap, timestamp, kinds }, [bitmap]);
  return lastResults;
}
