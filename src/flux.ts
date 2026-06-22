import { fal } from "@fal-ai/client";
import type { FilterContext } from "./types.ts";
import { measure } from "./perf.ts";

interface FluxInput {
  image_url: string;
  prompt: string;
  num_inference_steps: number;
  output_feedback_strength: number;
  image_size: "square";
  schedule_mu: number;
  seed: number;
}

type FluxConnection = ReturnType<typeof fal.realtime.connect<FluxInput>>;

const ENDPOINT = "fal-ai/flux-2/klein/realtime";
// fal recommends 704x704 JPEG at ~50% quality for the realtime endpoint.
const SIZE = 704;
const JPEG_QUALITY = 0.5;
// If a frame's result never arrives, allow a new send after this long.
const PENDING_TIMEOUT = 2500;

export type FluxStatus =
  | "idle"
  | "missing-key"
  | "connecting"
  | "streaming"
  | "paused"
  | "error";

export interface FluxParams {
  prompt: string;
  steps: number;
  feedback: number;
  intervalMs: number;
  scheduleMu: number;
  seed: number;
}

let status: FluxStatus = "idle";
let configured = false;
let connection: FluxConnection | null = null;
let latest: ImageBitmap | null = null;
let lastSentAt = 0;
let pendingSince = 0;
// True while a frame is being encoded off-thread, so we don't start another.
let encoding = false;
// Capture time of the in-flight frame, used to measure round-trip latency.
let pendingFrameTime = 0;
// Smoothed (EMA) capture-to-result latency in ms, or null until first measured.
let measuredLatency: number | null = null;
// Streaming stops once `performance.now()` passes this deadline (cost guard).
// `Infinity` means "no auto-stop"; `0` means "not armed / paused".
let deadline = 0;

// Offscreen scratch canvas used to downscale + JPEG-encode each frame. Using
// OffscreenCanvas lets `convertToBlob` run the encode off the main thread.
const scratch = new OffscreenCanvas(SIZE, SIZE);
const scratchCtx = scratch.getContext("2d")!;

export function getFluxStatus(): FluxStatus {
  return status;
}

export function getLatestFlux(): ImageBitmap | null {
  return latest;
}

/** Measured capture-to-result latency in ms (smoothed), or null if unknown. */
export function getFluxLatency(): number | null {
  return measuredLatency;
}

/** Forget the last generated frame (e.g. when switching to a new style). */
export function resetFlux(): void {
  latest?.close();
  latest = null;
  // Drop any in-flight frame so a late result from the old prompt can't flash.
  pendingSince = 0;
  pendingFrameTime = 0;
}

/** Manually stop streaming (cost guard). Resume by calling armFlux again. */
export function stopFlux(): void {
  deadline = 0;
  if (status !== "missing-key" && status !== "error") status = "paused";
}

/**
 * (Re)start streaming for `durationMs` before auto-stopping. Pass `0` to stream
 * indefinitely. Call this on filter switch, on resume, and when the user tweaks
 * settings so active use keeps it alive.
 */
export function armFlux(durationMs: number): void {
  deadline = durationMs <= 0 ? Infinity : performance.now() + durationMs;
  if (status === "paused" || status === "idle") {
    status = latest ? "streaming" : "connecting";
  }
}

/** Whether the auto-stop deadline has passed. */
export function isFluxPaused(): boolean {
  return status === "paused";
}

function configure(): boolean {
  if (configured) return true;
  const key = import.meta.env.VITE_FAL_API_KEY;
  if (!key) {
    status = "missing-key";
    return false;
  }
  fal.config({ credentials: key });
  configured = true;
  return true;
}

function ensureConnection(): FluxConnection | null {
  if (connection) return connection;
  if (!configure()) return null;
  status = "connecting";
  connection = fal.realtime.connect<FluxInput>(ENDPOINT, {
    // We throttle sends ourselves based on round-trip completion.
    throttleInterval: 0,
    maxBuffering: 2,
    onResult: (result) => {
      pendingSince = 0;
      // Measure round trip from the in-flight frame's capture time.
      if (pendingFrameTime) {
        const sample = performance.now() - pendingFrameTime;
        measuredLatency =
          measuredLatency === null ? sample : measuredLatency * 0.8 + sample * 0.2;
        measure("flux-roundtrip", pendingFrameTime);
        pendingFrameTime = 0;
      }
      const image = (result as { images?: { content?: unknown; content_type?: string }[] })
        .images?.[0];
      const content = image?.content;
      if (!content) return;
      const bytes =
        content instanceof Uint8Array ? content : new Uint8Array(content as ArrayBuffer);
      // Copy into a fresh ArrayBuffer so the Blob part is unambiguously typed.
      const buffer = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(buffer).set(bytes);
      const blob = new Blob([buffer], { type: image?.content_type ?? "image/jpeg" });
      createImageBitmap(blob)
        .then((bitmap) => {
          latest?.close();
          latest = bitmap;
          status = "streaming";
        })
        .catch((error) => console.error("Flux: failed to decode frame", error));
    },
    onError: (error) => {
      console.error("Flux realtime error", error);
      status = "error";
      pendingSince = 0;
    },
  });
  return connection;
}

/** Cover-fit `source` into the square scratch canvas (center-cropped). */
function drawCover(source: HTMLCanvasElement): void {
  const scale = Math.max(SIZE / source.width, SIZE / source.height);
  const w = source.width * scale;
  const h = source.height * scale;
  scratchCtx.drawImage(source, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
}

/** base64 data URI from a Blob. FileReader does the encoding off-thread. */
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Send the current frame to Flux if we're due for another send. The JPEG and
 * base64 encoding run off the main thread so the render loop stays smooth.
 * Backpressure: we wait for the previous frame's result (or a timeout) before
 * sending again, and never encode two frames at once, so we never flood.
 */
export function submitFluxFrame(source: HTMLCanvasElement, params: FluxParams): void {
  const now = performance.now();

  // Cost guard: stop streaming once the auto-stop deadline passes.
  if (now > deadline) {
    if (status !== "missing-key" && status !== "error") status = "paused";
    return;
  }

  const conn = ensureConnection();
  if (!conn) return;

  if (encoding) return;
  if (now - lastSentAt < params.intervalMs) return;
  if (pendingSince && now - pendingSince < PENDING_TIMEOUT) return;
  if (!params.prompt.trim()) return;

  // Reserve the slot before the async work so concurrent frames don't pile up.
  encoding = true;
  lastSentAt = now;
  pendingFrameTime = now;

  // The only main-thread cost is this drawImage; encode happens off-thread.
  drawCover(source);
  const encodeStart = performance.now();
  scratch
    .convertToBlob({ type: "image/jpeg", quality: JPEG_QUALITY })
    .then(blobToDataUrl)
    .then((dataUrl) => {
      encoding = false;
      measure("flux-encode", encodeStart);
      pendingSince = performance.now();
      conn.send({
        image_url: dataUrl,
        prompt: params.prompt,
        num_inference_steps: params.steps,
        output_feedback_strength: params.feedback,
        image_size: "square",
        schedule_mu: params.scheduleMu,
        seed: params.seed,
      });
    })
    .catch((error) => {
      encoding = false;
      console.error("Flux: failed to encode frame", error);
    });
}

/**
 * Draw the most recent generated frame, falling back to the live video. The
 * Flux model only outputs square images, so we render into a centered square
 * (pillarboxed) that maps 1:1 to the square crop we send — no stretching.
 */
export function drawFlux(dest: CanvasRenderingContext2D, ctx: FilterContext): void {
  const side = Math.min(ctx.width, ctx.height);
  const dx = (ctx.width - side) / 2;
  const dy = (ctx.height - side) / 2;

  // Dark bars beside the square output.
  dest.fillStyle = "#05080d";
  dest.fillRect(0, 0, ctx.width, ctx.height);

  if (latest) {
    dest.drawImage(latest, dx, dy, side, side);
  } else {
    // While waiting for the first frame, show the same square crop of the video.
    const sMin = Math.min(ctx.source.width, ctx.source.height);
    const sx = (ctx.source.width - sMin) / 2;
    const sy = (ctx.source.height - sMin) / 2;
    dest.drawImage(ctx.source, sx, sy, sMin, sMin, dx, dy, side, side);
  }
}

export type FluxMessageLevel = "info" | "warn";

/** Current Flux status as a DOM-friendly message, or null when there's nothing to show. */
export function getFluxMessage(): { text: string; level: FluxMessageLevel } | null {
  const text = statusMessage();
  if (!text) return null;
  const warn = status === "error" || status === "missing-key" || status === "paused";
  return { text, level: warn ? "warn" : "info" };
}

function statusMessage(): string | null {
  switch (status) {
    case "missing-key":
      return "Set VITE_FAL_API_KEY in .env to use Flux";
    case "connecting":
      return "Connecting to Flux…";
    case "error":
      return "Flux connection error — see console";
    case "paused":
      return "Auto-stopped to save credits — click to resume";
    case "streaming":
      return latest ? null : "Generating…";
    default:
      return "Starting Flux…";
  }
}
