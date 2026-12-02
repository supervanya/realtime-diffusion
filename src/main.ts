import "./style.css";
import { registry } from "./filters/index.ts";
import type { Filter, FilterContext, ParamValues } from "./types.ts";
import { listCameras, startScreenShare, startWebcam } from "./webcam.ts";
import { detect, requestTrackers } from "./tracking.ts";
import { computeFingerFrame } from "./finger-frame.ts";
import { resetWipeMask, updateWipeMask } from "./wipe-away.ts";
import {
  armFlux,
  getFluxLatency,
  getFluxMessage,
  isFluxPaused,
  resetFlux,
  stopFlux,
  submitFluxFrame,
  type FluxBackend,
} from "./flux.ts";
import { captureFrame, delayedFrame, MAX_VIDEO_DELAY } from "./frame-delay.ts";
import { downloadRecording, startRecording, stopRecording } from "./recorder.ts";
import { flush as flushPerf, measure } from "./perf.ts";
import type { TrackingKind, TrackingResults } from "./types.ts";
import {
  defaultParams,
  renderControls,
  renderFilterList,
  setActiveFilter,
} from "./ui.ts";

const video = document.querySelector<HTMLVideoElement>("#video")!;
const output = document.querySelector<HTMLCanvasElement>("#output")!;
const cameraSelect = document.querySelector<HTMLSelectElement>("#camera-select")!;
const filterListEl = document.querySelector<HTMLElement>("#filter-list")!;
const controlsEl = document.querySelector<HTMLElement>("#controls")!;
const fpsEl = document.querySelector<HTMLElement>("#fps")!;
const statusEl = document.querySelector<HTMLElement>("#status")!;
const fluxStatusEl = document.querySelector<HTMLElement>("#flux-status")!;
const snapshotBtn = document.querySelector<HTMLButtonElement>("#snapshot")!;
const startFluxBtn = document.querySelector<HTMLButtonElement>("#start-flux")!;
const stopFluxBtn = document.querySelector<HTMLButtonElement>("#stop-flux")!;
const downloadRecordingBtn = document.querySelector<HTMLButtonElement>("#download-recording")!;
const backendSelect = document.querySelector<HTMLSelectElement>("#backend-select")!;
const mirrorToggle = document.querySelector<HTMLInputElement>("#mirror-toggle")!;
const fingerFrameToggle =document.querySelector<HTMLInputElement>("#finger-frame-toggle")!;
const wipeAwayToggle = document.querySelector<HTMLInputElement>("#wipe-away-toggle")!;
const splitScreenToggle = document.querySelector<HTMLInputElement>("#split-screen-toggle")!;

// Vertical divider position for split screen, 0 (far left) to 1 (far right).
let splitRatio = 0.5;

const outCtx = output.getContext("2d", { willReadFrequently: true })!;

// Offscreen canvas that always holds the raw, unfiltered frame.
const source = document.createElement("canvas");
const sourceCtx = source.getContext("2d", { willReadFrequently: true })!;

// Offscreen canvas the active filter renders into when the finger-frame mask is
// on, so we can clip it to the framed region over the raw video.
const filterCanvas = document.createElement("canvas");
const filterCtx = filterCanvas.getContext("2d", { willReadFrequently: true })!;

// Offscreen canvas used by "Wipe away" to clip the raw camera to the area the
// open hand has revealed, so it can be composited on top of the filter.
const revealCanvas = document.createElement("canvas");
const revealCtx = revealCanvas.getContext("2d", { willReadFrequently: true })!;


// Only the AI (Flux) filters are shown; the local canvas filters stay
// registered but hidden from the UI.
const filters = registry.all().filter((filter) => filter.filterType === "flux");
// Persist control values per filter so switching back and forth keeps settings.
const paramStore = new Map<string, ParamValues>();
for (const filter of filters) {
  paramStore.set(filter.id, defaultParams(filter));
}

let activeFilter: Filter = filters[0];
const startTime = performance.now();

/** Seconds-based auto-stop value for the active filter (0 = never). */
function autoStopMs(filter: Filter): number {
  return Number(paramStore.get(filter.id)?.autoStop ?? 0) * 1000;
}

/** Restart the Flux cost-guard timer for the active filter, if it's a Flux one. */
function rearmFlux(): void {
  if (activeFilter.filterType === "flux") {
    armFlux(autoStopMs(activeFilter));
    // Record the output canvas (webcam or screen share) while the AI runs.
    startRecording(output);
  }
}

function selectFilter(filter: Filter): void {
  activeFilter = filter;
  setActiveFilter(filterListEl, filter.id, filters);
  renderControls(controlsEl, filter, paramStore.get(filter.id)!, rearmFlux);
  // Clear so a previous trail/feedback frame does not bleed into the new filter.
  outCtx.clearRect(0, 0, output.width, output.height);
  filterCtx.clearRect(0, 0, filterCanvas.width, filterCanvas.height);
  // Drop the previous AI frame so a new style does not flash the old result.
  resetFlux();
  // Heal any wiped-away area so the new filter starts fully covering the frame.
  resetWipeMask();
  // Arm the cost guard so streaming auto-stops after the configured timeout.
  rearmFlux();
}

renderFilterList(filterListEl, filters, activeFilter.id, selectFilter);
renderControls(controlsEl, activeFilter, paramStore.get(activeFilter.id)!, rearmFlux);

// The most recent finished recording, available to download until AI restarts.
let lastRecording: Blob | null = null;

// Explicit Start / Stop buttons control the (expensive) AI stream.
startFluxBtn.addEventListener("click", () => {
  // Starting a new session discards any not-yet-downloaded recording.
  lastRecording = null;
  downloadRecordingBtn.hidden = true;
  rearmFlux();
});

stopFluxBtn.addEventListener("click", async () => {
  stopFlux();
  // Finalize the recording and expose it via the Download button (no auto-save).
  try {
    lastRecording = await stopRecording();
    downloadRecordingBtn.hidden = !lastRecording;
  } catch (error) {
    console.error("Could not save recording", error);
  }
});

downloadRecordingBtn.addEventListener("click", () => {
  if (lastRecording) downloadRecording(lastRecording, `wescam-${activeFilter.id}`);
});

function syncSize(): void {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) return;
  // Everything is a square center-crop of the webcam, since the Flux AI frames
  // are always square — this avoids letterboxing/weirdness on the sides.
  const side = Math.min(w, h);
  if (output.width !== side || output.height !== side) {
    output.width = side;
    output.height = side;
    source.width = side;
    source.height = side;
    filterCanvas.width = side;
    filterCanvas.height = side;
    revealCanvas.width = side;
    revealCanvas.height = side;
  }
}

/** Draw a buffered (16:9) frame center-cropped into the square source canvas. */
function drawSquareCrop(frame: HTMLCanvasElement): void {
  const side = Math.min(frame.width, frame.height);
  const sx = (frame.width - side) / 2;
  const sy = (frame.height - side) / 2;
  sourceCtx.drawImage(frame, sx, sy, side, side, 0, 0, source.width, source.height);
}

let frames = 0;
let lastFpsUpdate = performance.now();

/** Mirror the active Flux filter's status into the DOM banner + Start/Stop buttons. */
function updateFluxStatus(): void {
  const isFlux = activeFilter.filterType === "flux";

  // Start/Stop only apply to AI filters; enable whichever action is available.
  startFluxBtn.hidden = !isFlux;
  stopFluxBtn.hidden = !isFlux;
  if (isFlux) {
    const paused = isFluxPaused();
    startFluxBtn.disabled = !paused;
    stopFluxBtn.disabled = paused;
  }

  const message = isFlux ? getFluxMessage() : null;
  if (!message) {
    if (!fluxStatusEl.hidden) fluxStatusEl.hidden = true;
    return;
  }
  if (fluxStatusEl.textContent !== message.text) fluxStatusEl.textContent = message.text;
  fluxStatusEl.dataset.level = message.level;
  fluxStatusEl.hidden = false;
}

function loop(): void {
  requestAnimationFrame(loop);
  if (video.readyState < 2 || !video.videoWidth) return;

  const frameStart = performance.now();
  syncSize();

  // Buffer the live frame, then display a delayed copy so the camera lines up
  // with the (laggy) AI output. The delay auto-tracks the measured Flux
  // round-trip latency. Flux itself is always fed the live frame.
  //
  // Only Flux filters have a laggy output to sync to — for everything else
  // (e.g. finger-frame tracking) the delay must be zero or the overlay lags
  // far behind your hands.
  const now = performance.now();
  const delayMs =
    activeFilter.filterType === "flux"
      ? Math.min(MAX_VIDEO_DELAY, Math.max(0, Math.round(getFluxLatency() ?? 0)))
      : 0;
  const live = captureFrame(video, now, delayMs, mirrorToggle.checked);
  const display = delayedFrame(delayMs, now) ?? live;
  drawSquareCrop(display);

  const maskOn = fingerFrameToggle.checked;
  const wipeOn = wipeAwayToggle.checked;
  const splitOn = splitScreenToggle.checked;

  const context: FilterContext = {
    width: output.width,
    height: output.height,
    time: now - startTime,
    params: paramStore.get(activeFilter.id)!,
    source,
  };

  // Run every model the active filter needs, plus hands when the global
  // finger-frame mask is on. Detection happens in a Web Worker, so this call is
  // non-blocking: it ships a frame off-thread and returns cached results.
  const kinds = new Set<TrackingKind>(activeFilter.tracking ?? []);
  if (maskOn || wipeOn) kinds.add("hands");
  let tracking: TrackingResults | undefined;
  if (kinds.size) {
    requestTrackers([...kinds]);
    const detectStart = performance.now();
    tracking = detect(source, context.time, [...kinds]);
    measure("detect", detectStart);
  }
  if (activeFilter.tracking?.length) context.tracking = tracking;

  // Stream the live (un-delayed) frame to the Flux realtime model for AI filters.
  if (activeFilter.filterType === "flux") {
    const fluxStart = performance.now();
    submitFluxFrame(live, {
      backend: backendSelect.value as FluxBackend,
      prompt: String(context.params.prompt ?? ""),
      steps: Number(context.params.steps ?? 3),
      feedback: Number(context.params.feedback ?? 1),
      intervalMs: Number(context.params.interval ?? 120),
      scheduleMu: Number(context.params.scheduleMu ?? 2.3),
      seed: Number(context.params.seed ?? 35),
    });
    measure("flux-submit", fluxStart);
  }

  const renderStart = performance.now();
  try {
    if (wipeOn) {
      // Raw camera covers the whole frame; an open hand wipes to reveal the
      // filter "beneath" wherever it passes.
      activeFilter.render(filterCtx, context);
      outCtx.clearRect(0, 0, output.width, output.height);
      outCtx.drawImage(source, 0, 0);

      const wipeMask = updateWipeMask(tracking, context.width, context.height);
      // Clip the filtered frame to the revealed area, then paint it over the raw video.
      revealCtx.clearRect(0, 0, revealCanvas.width, revealCanvas.height);
      revealCtx.globalCompositeOperation = "source-over";
      revealCtx.drawImage(filterCanvas, 0, 0);
      revealCtx.globalCompositeOperation = "destination-in";
      revealCtx.drawImage(wipeMask, 0, 0);
      revealCtx.globalCompositeOperation = "source-over";
      outCtx.drawImage(revealCanvas, 0, 0);
    } else if (splitOn) {
      // Raw camera on the right, filter on the left; drag the divider to slide.
      activeFilter.render(filterCtx, context);
      outCtx.clearRect(0, 0, output.width, output.height);
      outCtx.drawImage(source, 0, 0);

      const splitX = Math.round(splitRatio * context.width);
      outCtx.save();
      outCtx.beginPath();
      outCtx.rect(0, 0, splitX, context.height);
      outCtx.clip();
      outCtx.drawImage(filterCanvas, 0, 0);
      outCtx.restore();

      // Divider line with a grab handle in the middle.
      outCtx.save();
      outCtx.strokeStyle = "#00e0c6";
      outCtx.lineWidth = 3;
      outCtx.beginPath();
      outCtx.moveTo(splitX, 0);
      outCtx.lineTo(splitX, context.height);
      outCtx.stroke();
      outCtx.fillStyle = "#00e0c6";
      outCtx.beginPath();
      outCtx.arc(splitX, context.height / 2, 10, 0, Math.PI * 2);
      outCtx.fill();
      outCtx.restore();
    } else if (maskOn) {
      const frame = computeFingerFrame(tracking, context.width, context.height);
      // Raw video everywhere, then the filtered frame clipped inside the frame.
      outCtx.clearRect(0, 0, output.width, output.height);
      outCtx.drawImage(source, 0, 0);
      if (frame) {
        activeFilter.render(filterCtx, context);
        outCtx.save();
        outCtx.beginPath();
        outCtx.roundRect(frame.x, frame.y, frame.w, frame.h, frame.radius);
        outCtx.clip();
        outCtx.drawImage(filterCanvas, 0, 0);
        outCtx.restore();
        // Outline so the framed region is visible.
        outCtx.save();
        outCtx.strokeStyle = "#ffc600";
        outCtx.lineWidth = 3;
        outCtx.beginPath();
        outCtx.roundRect(frame.x, frame.y, frame.w, frame.h, frame.radius);
        outCtx.stroke();
        outCtx.restore();
      }
    } else {
      activeFilter.render(outCtx, context);
    }
  } catch (error) {
    console.error(`Filter "${activeFilter.id}" failed`, error);
  }
  measure("render", renderStart);

  updateFluxStatus();

  measure("frame", frameStart);
  flushPerf(now);

  frames++;
  if (now - lastFpsUpdate >= 500) {
    const fps = Math.round((frames * 1000) / (now - lastFpsUpdate));
    fpsEl.textContent = `${fps} fps`;
    frames = 0;
    lastFpsUpdate = now;
  }
}

// Sentinel option value for the screen-share entry in the camera dropdown.
const SCREEN_SHARE_VALUE = "screen-share";

// The last successfully selected source, so we can restore the dropdown if the
// user cancels the screen-share picker.
let lastSource = cameraSelect.value;

async function refreshCameras(): Promise<void> {
  const cameras = await listCameras();
  cameraSelect.replaceChildren();
  cameras.forEach((camera, index) => {
    const option = document.createElement("option");
    option.value = camera.deviceId;
    option.textContent = camera.label || `Camera ${index + 1}`;
    cameraSelect.append(option);
  });
  const screenOption = document.createElement("option");
  screenOption.value = SCREEN_SHARE_VALUE;
  screenOption.textContent = "Screen share";
  cameraSelect.append(screenOption);
  cameraSelect.disabled = cameraSelect.options.length <= 1;
  lastSource = cameraSelect.value;
}

/** Revert to the default webcam and reset the dropdown to the first camera. */
async function fallbackToWebcam(): Promise<void> {
  await startWebcam(video);
  const firstCamera = [...cameraSelect.options].find(
    (option) => option.value !== SCREEN_SHARE_VALUE,
  );
  if (firstCamera) cameraSelect.value = firstCamera.value;
  lastSource = cameraSelect.value;
  mirrorToggle.checked = true;
}

cameraSelect.addEventListener("change", async () => {
  try {
    if (cameraSelect.value === SCREEN_SHARE_VALUE) {
      const { stream } = await startScreenShare(video);
      // The browser's "Stop sharing" UI ends the track; fall back to webcam.
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        fallbackToWebcam().catch((error) =>
          console.error("Could not fall back to webcam", error),
        );
      });
    } else {
      await startWebcam(video, cameraSelect.value);
    }
    lastSource = cameraSelect.value;
    // Mirror cameras by default; a mirrored screen share would show backwards text.
    mirrorToggle.checked = cameraSelect.value !== SCREEN_SHARE_VALUE;
  } catch (error) {
    console.error("Could not switch source", error);
    // Restore the previous selection (e.g. user cancelled the screen picker).
    cameraSelect.value = lastSource;
  }
});

// Switching backend counts as activity, like any control change, for auto-stop.
backendSelect.addEventListener("change", rearmFlux);

// Only one overlay mode can be active at a time.
const modeToggles = [fingerFrameToggle, wipeAwayToggle, splitScreenToggle];
for (const toggle of modeToggles) {
  toggle.addEventListener("change", () => {
    if (toggle.checked) {
      for (const other of modeToggles) {
        if (other !== toggle) other.checked = false;
      }
    }
    outCtx.clearRect(0, 0, output.width, output.height);
    filterCtx.clearRect(0, 0, filterCanvas.width, filterCanvas.height);
    // Start each session with a clean (un-wiped) filter.
    resetWipeMask();
    output.style.cursor = splitScreenToggle.checked ? "ew-resize" : "";
  });
}

// Drag left/right across the canvas to move the split-screen divider.
let dragging = false;

function updateSplitFromEvent(event: PointerEvent | MouseEvent): void {
  const rect = output.getBoundingClientRect();
  if (rect.width === 0) return;
  splitRatio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
}

output.addEventListener("pointerdown", (event) => {
  if (!splitScreenToggle.checked) return;
  dragging = true;
  updateSplitFromEvent(event);
  event.preventDefault();
});

// Listen on the window so the divider keeps tracking even if the pointer
// briefly leaves the canvas while dragging.
window.addEventListener("pointermove", (event) => {
  if (dragging) updateSplitFromEvent(event);
});

window.addEventListener("pointerup", () => {
  dragging = false;
});

snapshotBtn.addEventListener("click", () => {
  const link = document.createElement("a");
  link.download = `filter-${activeFilter.id}-${Date.now()}.png`;
  link.href = output.toDataURL("image/png");
  link.click();
});

async function init(): Promise<void> {
  try {
    await startWebcam(video);
    await refreshCameras();
    statusEl.hidden = true;
    snapshotBtn.disabled = false;
    requestAnimationFrame(loop);
  } catch (error) {
    console.error(error);
    statusEl.hidden = false;
    statusEl.textContent =
      "Camera access was blocked. Allow webcam permission and reload the page.";
  }
}

output.style.cursor = splitScreenToggle.checked ? "ew-resize" : "";
snapshotBtn.disabled = true;
init();
