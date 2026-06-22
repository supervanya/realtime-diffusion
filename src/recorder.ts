// Continuously records the output canvas (whatever the source — webcam or
// screen share) into a single MediaRecorder. Stopping finalizes the clip and
// hands back a downloadable Blob.

let recorder: MediaRecorder | null = null;
let chunks: Blob[] = [];
let activeMimeType = "video/webm";

// Prefer MP4 where supported (Safari), otherwise fall back to WebM codecs.
const MIME_CANDIDATES = [
  "video/mp4",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
];

function pickMimeType(): string {
  const supports = (type: string): boolean =>
    typeof MediaRecorder !== "undefined" &&
    typeof MediaRecorder.isTypeSupported === "function" &&
    MediaRecorder.isTypeSupported(type);
  return MIME_CANDIDATES.find(supports) ?? "video/webm";
}

/** Begin recording `canvas`. No-op if a recording is already running. */
export function startRecording(canvas: HTMLCanvasElement, fps = 30): void {
  if (recorder && recorder.state !== "inactive") return;
  const stream = canvas.captureStream(fps);
  activeMimeType = pickMimeType();
  recorder = new MediaRecorder(stream, { mimeType: activeMimeType });
  chunks = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.start();
}

export function isRecording(): boolean {
  return recorder?.state === "recording";
}

/**
 * Stop the current recording and return the finished clip as a Blob (or null if
 * nothing was captured). Call `startRecording` again to record a new clip.
 */
export async function stopRecording(): Promise<Blob | null> {
  const rec = recorder;
  recorder = null;
  if (!rec || rec.state === "inactive") return null;

  await new Promise<void>((resolve) => {
    rec.addEventListener("stop", () => resolve(), { once: true });
    rec.stop();
  });
  // Release the capture stream's tracks.
  rec.stream.getTracks().forEach((track) => track.stop());

  if (chunks.length === 0) return null;
  const blob = new Blob(chunks, { type: activeMimeType });
  chunks = [];
  return blob;
}

/** Trigger a browser download for a recorded clip. */
export function downloadRecording(blob: Blob, prefix = "wescam"): void {
  const extension = activeMimeType.includes("mp4") ? "mp4" : "webm";
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = `${prefix}-${Date.now()}.${extension}`;
  link.href = url;
  link.click();
  URL.revokeObjectURL(url);
}
