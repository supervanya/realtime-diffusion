import "./style.css";
import { registry } from "./filters/index.ts";
import type { Filter, FilterContext, ParamValues } from "./types.ts";
import { listCameras, startWebcam } from "./webcam.ts";
import { detect, requestTrackers } from "./tracking.ts";
import { computeFingerFrame } from "./finger-frame.ts";
import { resetWipeMask, updateWipeMask } from "./wipe-away.ts";
import { armFlux, getFluxLatency, resetFlux, submitFluxFrame } from "./flux.ts";
import { captureFrame, delayedFrame, MAX_VIDEO_DELAY } from "./frame-delay.ts";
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
const snapshotBtn = document.querySelector<HTMLButtonElement>("#snapshot")!;
const fingerFrameToggle = document.querySelector<HTMLInputElement>("#finger-frame-toggle")!;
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


const filters = registry.all();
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
  if (activeFilter.filterType === "flux") armFlux(autoStopMs(activeFilter));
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

// Click the canvas to resume Flux streaming after it auto-stops.
output.addEventListener("click", rearmFlux);

function syncSize(): void {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (w && h && (output.width !== w || output.height !== h)) {
    output.width = w;
    output.height = h;
    source.width = w;
    source.height = h;
    filterCanvas.width = w;
    filterCanvas.height = h;
    revealCanvas.width = w;
    revealCanvas.height = h;
  }
}

let frames = 0;
let lastFpsUpdate = performance.now();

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
  const live = captureFrame(video, now, delayMs);
  const display = delayedFrame(delayMs, now) ?? live;
  sourceCtx.drawImage(display, 0, 0, source.width, source.height);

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

async function refreshCameras(): Promise<void> {
  const cameras = await listCameras();
  cameraSelect.replaceChildren();
  cameras.forEach((camera, index) => {
    const option = document.createElement("option");
    option.value = camera.deviceId;
    option.textContent = camera.label || `Camera ${index + 1}`;
    cameraSelect.append(option);
  });
  cameraSelect.disabled = cameras.length <= 1;
}

cameraSelect.addEventListener("change", async () => {
  try {
    await startWebcam(video, cameraSelect.value);
  } catch (error) {
    console.error("Could not switch camera", error);
  }
});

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

snapshotBtn.disabled = true;
init();
