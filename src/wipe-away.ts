import type { TrackingResults } from "./types.ts";

// Key landmark indices in MediaPipe's 21-point hand model.
const WRIST = 0;
const MIDDLE_MCP = 9;
// Tip + reference (PIP-ish) joint for each finger, used to test "extended".
const FINGERS: { tip: number; pip: number }[] = [
  { tip: 4, pip: 2 }, // thumb (tip vs MCP)
  { tip: 8, pip: 6 }, // index
  { tip: 12, pip: 10 }, // middle
  { tip: 16, pip: 14 }, // ring
  { tip: 20, pip: 18 }, // pinky
];
// All five fingertips, stamped into the mask as you wipe.
const FINGERTIPS = [4, 8, 12, 16, 20];
// Palm anchors averaged to find the hand's centre.
const PALM = [0, 5, 9, 13, 17];

/** Fingers (of five) that must be extended to count as an open, wiping hand. */
const MIN_EXTENDED = 4;
/** How fast the revealed area heals back per frame (0 = never, 1 = instant). */
const HEAL_RATE = 0;
/** Overall size of the wipe relative to the hand. Lower = smaller, tighter wipe. */
const WIPE_SCALE = 0.5;

interface Vec {
  x: number;
  y: number;
}

function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * True when the hand is held open with at least `MIN_EXTENDED` fingers spread —
 * i.e. each tip sits farther from the wrist than its knuckle joint.
 */
export function isOpenHand(landmarks: Vec[]): boolean {
  const wrist = landmarks[WRIST];
  if (!wrist) return false;
  let extended = 0;
  for (const { tip, pip } of FINGERS) {
    const t = landmarks[tip];
    const p = landmarks[pip];
    if (!t || !p) continue;
    if (dist(t, wrist) > dist(p, wrist)) extended++;
  }
  return extended >= MIN_EXTENDED;
}

// Persistent mask: white (opaque) where the filter has been wiped away to
// reveal the raw camera beneath. It accumulates as you move and slowly heals.
let mask: HTMLCanvasElement | null = null;
let maskCtx: CanvasRenderingContext2D | null = null;

function ensureMask(width: number, height: number): CanvasRenderingContext2D {
  if (!mask || mask.width !== width || mask.height !== height) {
    mask ??= document.createElement("canvas");
    mask.width = width;
    mask.height = height;
    maskCtx = mask.getContext("2d");
  }
  return maskCtx!;
}

/** Wipe the revealed region clear (e.g. when the feature is toggled off). */
export function resetWipeMask(): void {
  if (mask && maskCtx) maskCtx.clearRect(0, 0, mask.width, mask.height);
}

function stamp(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
  gradient.addColorStop(0.6, "rgba(255, 255, 255, 0.85)");
  gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Update and return the persistent wipe mask for this frame. Open hands paint
 * soft circles at the palm and fingertips; the whole mask heals a little each
 * frame so revealed areas gradually fade back to the filter.
 */
export function updateWipeMask(
  tracking: TrackingResults | undefined,
  width: number,
  height: number,
): HTMLCanvasElement {
  const ctx = ensureMask(width, height);

  // Heal: fade the whole mask towards transparent so old strokes recover.
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = `rgba(0, 0, 0, ${HEAL_RATE})`;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const hands = tracking?.hands;
  if (hands) {
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    for (const landmarks of hands.landmarks) {
      if (!isOpenHand(landmarks)) continue;

      const handSize = dist(landmarks[WRIST], landmarks[MIDDLE_MCP]) * Math.max(width, height);
      const tipRadius = Math.max(12, handSize * 0.5 * WIPE_SCALE);

      // A broad smear over the palm so the hand reads as a single wipe...
      let px = 0;
      let py = 0;
      for (const i of PALM) {
        px += landmarks[i].x;
        py += landmarks[i].y;
      }
      stamp(ctx, (px / PALM.length) * width, (py / PALM.length) * height, handSize * 0.9 * WIPE_SCALE);

      // ...plus each fingertip so the spread of the hand is covered.
      for (const i of FINGERTIPS) {
        stamp(ctx, landmarks[i].x * width, landmarks[i].y * height, tipRadius);
      }
    }
    ctx.restore();
  }

  return mask!;
}
