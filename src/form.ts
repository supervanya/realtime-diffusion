import "./style.css";
import "./form.css";
import { fluxPresets } from "./prompts.ts";
import {
  armFlux,
  drawFlux,
  getFluxMessage,
  resetFlux,
  stopFlux,
  submitFluxFrame,
  type FluxParams,
} from "./flux.ts";
import type { Filter, FilterContext } from "./types.ts";
import { playSound, preloadSounds, unlockAudio } from "./sounds.ts";

const capture = document.querySelector<HTMLElement>("#capture")!;
// The <canvas layoutsubtree> that holds the form + modal as direct children.
const captureCanvas = document.querySelector<HTMLCanvasElement>(".capture__canvas")!;
const captureCtx = captureCanvas.getContext("2d")!;
const form = document.querySelector<HTMLFormElement>(".contact")!;
const output = document.querySelector<HTMLCanvasElement>("#output")!;
const filterListEl = document.querySelector<HTMLElement>("#filter-list")!;
const promptEl = document.querySelector<HTMLTextAreaElement>("#prompt")!;
const fpsEl = document.querySelector<HTMLElement>("#fps")!;
const fluxStatusEl = document.querySelector<HTMLElement>("#flux-status")!;
const startFluxBtn = document.querySelector<HTMLButtonElement>("#start-flux")!;
const stopFluxBtn = document.querySelector<HTMLButtonElement>("#stop-flux")!;

// Flux only outputs square frames, so we snapshot the (square) form into a
// matching square source canvas.
const SIZE = 704;
const output_ctx = output.getContext("2d")!;
output.width = SIZE;
output.height = SIZE;

// `source` is what we feed Flux each frame: the live render of the form (drawn
// via the HTML-in-Canvas API) composited with a painted mouse cursor + text
// caret (which aren't part of the DOM, so the browser can't draw them for us).
const source = document.createElement("canvas");
source.width = SIZE;
source.height = SIZE;
const sourceCtx = source.getContext("2d")!;
// White first so the first frames (before a paint lands) aren't transparent.
sourceCtx.fillStyle = "#ffffff";
sourceCtx.fillRect(0, 0, SIZE, SIZE);

// HTML-in-Canvas is behind a flag (chrome://flags/#canvas-draw-element). Detect
// it so we can show a helpful message instead of throwing on unsupported browsers.
const HIC_SUPPORTED = "drawElementImage" in captureCtx;
if (!HIC_SUPPORTED) {
  console.warn(
    "HTML-in-Canvas (drawElementImage) is not available. Enable it in Chrome Canary " +
      "via chrome://flags/#canvas-draw-element.",
  );
}

// Offscreen context used only to measure text width for caret positioning.
const measureCtx = document.createElement("canvas").getContext("2d")!;

// Latest mouse position relative to the capture element (CSS px).
const mouse = { x: 0, y: 0, inside: false };
capture.addEventListener("pointermove", (event) => {
  const rect = capture.getBoundingClientRect();
  mouse.x = event.clientX - rect.left;
  mouse.y = event.clientY - rect.top;
  mouse.inside = true;
});
capture.addEventListener("pointerleave", () => {
  mouse.inside = false;
});

// --- UI sound effects for the form interactions -----------------------------
preloadSounds();
// Audio can't start until a user gesture; unlock on the first one anywhere.
for (const type of ["pointerdown", "keydown"] as const) {
  window.addEventListener(type, unlockAudio, { once: true });
}

const INTERACTIVE = "input, button, select, textarea, label, .contact__choice";
const isInteractive = (target: EventTarget | null): boolean =>
  target instanceof Element && !!target.closest(INTERACTIVE);

capture.addEventListener("pointerover", (event) => {
  if (isInteractive(event.target)) playSound("hover", { throttleMs: 70 });
});
capture.addEventListener("pointerdown", (event) => {
  if (isInteractive(event.target)) playSound("click-down");
});
capture.addEventListener("pointerup", (event) => {
  if (isInteractive(event.target)) playSound("click-up");
});
capture.addEventListener("keydown", (event) => {
  if (!event.repeat) playSound("key-down");
});
capture.addEventListener("focusin", () => playSound("input-focus"));
capture.addEventListener("focusout", () => playSound("blur"));

// Tweak the prompt; everything else uses the realtime defaults.
const params: FluxParams = {
  backend: "fal",
  prompt: fluxPresets[0].prompt,
  steps: 3,
  feedback: 1,
  intervalMs: 120,
  scheduleMu: 2.3,
  seed: 35,
};

let activeId = fluxPresets[0].id;

// Build lightweight Filter objects so we can reuse the prompt-list UI helpers.
const promptFilters: Filter[] = fluxPresets.map((preset) => ({
  id: preset.id,
  name: preset.name,
  description: preset.prompt,
  render() {},
}));

function renderPromptList(): void {
  filterListEl.replaceChildren();
  for (const filter of promptFilters) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "filter-list__item";
    button.textContent = filter.name;
    button.title = filter.description ?? filter.name;
    button.setAttribute("aria-pressed", String(filter.id === activeId));
    button.addEventListener("click", () => selectPrompt(filter.id));
    filterListEl.append(button);
  }
}

function setActive(id: string): void {
  activeId = id;
  for (const button of filterListEl.querySelectorAll<HTMLButtonElement>(".filter-list__item")) {
    button.setAttribute(
      "aria-pressed",
      String(button.textContent === promptFilters.find((f) => f.id === id)?.name),
    );
  }
}

function selectPrompt(id: string): void {
  const preset = fluxPresets.find((p) => p.id === id);
  if (!preset) return;
  setActive(id);
  promptEl.value = preset.prompt;
  params.prompt = preset.prompt;
  // Drop the old style's last frame and keep streaming the new one.
  resetFlux();
  armFlux(0);
}

promptEl.value = params.prompt;
promptEl.addEventListener("input", () => {
  // Just update the prompt — don't start a (costly) stream from typing alone.
  // If we're already streaming, the loop picks up the new prompt next frame.
  params.prompt = promptEl.value;
});

startFluxBtn.addEventListener("click", () => armFlux(0));
stopFluxBtn.addEventListener("click", stopFlux);

// "Do you agree?" overlay — Submit (and the Terms link) open it; the dialog
// buttons close it. Toggling its visibility shows up in the live snapshot.
const agreeModal = document.querySelector<HTMLElement>("#agree-modal")!;
const openModal = () => {
  agreeModal.hidden = false;
};
const closeModal = () => {
  agreeModal.hidden = true;
};

document.querySelector<HTMLButtonElement>("#form-submit")?.addEventListener("click", openModal);
document.querySelector<HTMLButtonElement>("#terms-open")?.addEventListener("click", openModal);
document.querySelector<HTMLButtonElement>("#terms-close")?.addEventListener("click", closeModal);
document.querySelector<HTMLButtonElement>("#terms-accept")?.addEventListener("click", closeModal);

// Overlay mode: drop the rendered canvas on top of the live form (pointer-events
// none, so you can still click/type the real inputs underneath).
const overlayBtn = document.querySelector<HTMLButtonElement>("#overlay-toggle")!;
const outputHome = output.parentElement!;
let overlayOn = false;
overlayBtn.addEventListener("click", () => {
  overlayOn = !overlayOn;
  overlayBtn.setAttribute("aria-pressed", String(overlayOn));
  document.body.classList.toggle("overlay-on", overlayOn);
  if (overlayOn) {
    output.classList.add("output-overlay");
    capture.append(output);
  } else {
    output.classList.remove("output-overlay");
    outputHome.prepend(output);
  }
});

renderPromptList();

/** Caret position (in capture-local CSS px) for the focused text input, if any. */
function getCaretRect(): { x: number; y: number; h: number } | null {
  const el = document.activeElement;
  if (!(el instanceof HTMLInputElement) || !capture.contains(el)) return null;
  // Only single-line text-like inputs expose a measurable caret.
  if (!["text", "email", "search", "tel", "url", "password"].includes(el.type)) return null;

  const rect = capture.getBoundingClientRect();
  const ir = el.getBoundingClientRect();
  const cs = getComputedStyle(el);

  let pos = el.value.length;
  try {
    if (el.selectionStart !== null) pos = el.selectionStart;
  } catch {
    // Some input types throw when reading selectionStart — fall back to end.
  }

  const fontSize = parseFloat(cs.fontSize) || 16;
  measureCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const textW = measureCtx.measureText(el.value.slice(0, pos)).width;
  const padL = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
  const padT = parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth);

  return {
    x: ir.left - rect.left + padL + textW - el.scrollLeft,
    y: ir.top - rect.top + padT,
    h: fontSize * 1.2,
  };
}

/** Paint a classic arrow mouse pointer with the tip at (x, y), scaled by `s`. */
function drawPointer(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  const pts = [
    [0, 0],
    [0, 18],
    [4.5, 13.8],
    [7.4, 20],
    [10, 18.9],
    [7.1, 12.8],
    [12, 12.4],
  ];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#000000";
  ctx.stroke();
  ctx.restore();
}

/** Composite the latest render + caret + cursor into `source` for this frame. */
function composeSource(now: number): void {
  // The capture canvas already holds the live form (drawn in the paint event),
  // sized to the square box, so we just scale its pixels into our square source.
  sourceCtx.fillStyle = "#ffffff";
  sourceCtx.fillRect(0, 0, SIZE, SIZE);
  if (captureCanvas.width > 0 && captureCanvas.height > 0) {
    sourceCtx.drawImage(captureCanvas, 0, 0, SIZE, SIZE);
  }

  const rect = capture.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const sx = SIZE / rect.width;
  const sy = SIZE / rect.height;

  // Blinking text caret (on for 500ms, off for 500ms).
  const caret = getCaretRect();
  if (caret && Math.floor(now / 500) % 2 === 0) {
    sourceCtx.fillStyle = "#000000";
    sourceCtx.fillRect(caret.x * sx, caret.y * sy, Math.max(2, 2 * sx), caret.h * sy);
  }

  // Mouse pointer (only while hovering the form).
  if (mouse.inside) {
    drawPointer(sourceCtx, mouse.x * sx, mouse.y * sy, sx * 2);
  }
}

// Draw the form (and the modal, when open) into the capture canvas. Unlike
// SnapDom, drawElementImage renders the *live* element — so checkbox/radio/text
// state, :checked styling, focus, etc. are all captured with no DOM cloning and
// no need to mirror live state into HTML attributes. The form fills the square
// canvas (width/height: 100%), so a single draw at (0,0) covers it exactly.
//
// drawElementImage returns a CSS transform that keeps the element's DOM location
// aligned with where it was drawn, which keeps hit testing / focus working.
function paintForm(): void {
  if (!HIC_SUPPORTED) return;
  captureCtx.reset();
  const formTransform = captureCtx.drawElementImage(form, 0, 0);
  form.style.transform = formTransform.toString();

  if (!agreeModal.hidden) {
    const modalTransform = captureCtx.drawElementImage(agreeModal, 0, 0);
    agreeModal.style.transform = modalTransform.toString();
  }
}

if (HIC_SUPPORTED) {
  // The browser fires `paint` whenever a canvas child's rendering changes
  // (typing, toggling a checkbox, opening the modal, …), so the canvas stays in
  // sync with the live form without any polling.
  captureCanvas.onpaint = paintForm;

  // Match the canvas's pixel grid to the device scale factor so the render is
  // crisp, then ask for a paint to fill it for the first frame.
  const ro = new ResizeObserver(([entry]) => {
    const box = entry.devicePixelContentBoxSize?.[0];
    if (!box) return;
    captureCanvas.width = box.inlineSize;
    captureCanvas.height = box.blockSize;
    captureCanvas.requestPaint();
  });
  ro.observe(captureCanvas, { box: "device-pixel-content-box" });
}

function updateFluxStatus(): void {
  const message = getFluxMessage();
  if (!message) {
    if (!fluxStatusEl.hidden) fluxStatusEl.hidden = true;
    return;
  }
  if (fluxStatusEl.textContent !== message.text) fluxStatusEl.textContent = message.text;
  fluxStatusEl.dataset.level = message.level;
  fluxStatusEl.hidden = false;
}

const startTime = performance.now();
let frames = 0;
let lastFpsUpdate = performance.now();

function loop(): void {
  requestAnimationFrame(loop);
  const now = performance.now();

  // Repaint snapshot + cursor + caret into `source` before it's sent to Flux.
  composeSource(now);
  submitFluxFrame(source, params);

  const context: FilterContext = {
    width: output.width,
    height: output.height,
    time: now - startTime,
    params: params as unknown as FilterContext["params"],
    source,
  };
  drawFlux(output_ctx, context);

  updateFluxStatus();

  frames++;
  if (now - lastFpsUpdate >= 500) {
    fpsEl.textContent = `${Math.round((frames * 1000) / (now - lastFpsUpdate))} fps`;
    frames = 0;
    lastFpsUpdate = now;
  }
}

// Capture + preview run for free; AI streaming only starts when the user picks
// a prompt or clicks "Start AI" (it's the expensive part).
requestAnimationFrame(loop);
