import type { TrackingResults } from "./types.ts";

// Key landmark indices in MediaPipe's 21-point hand model.
const THUMB_TIP = 4;
const INDEX_TIP = 8;
const WRIST = 0;
const MIDDLE_MCP = 9;

/** Gap (as a fraction of hand size) below which fingers count as fully touching. */
export const DEFAULT_TOUCH_GAP = 0.3;

interface FramePoint {
  x: number;
  y: number;
  /** 0 = fingers touching (sharp corner), 1 = fingers wide open (max radius). */
  openness: number;
}

export interface FrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Corner radius in pixels, derived from how open the fingers are. */
  radius: number;
  /** The two finger-frame anchor points (for markers). */
  points: { x: number; y: number }[];
}

function getFramePoint(
  landmarks: { x: number; y: number }[],
  width: number,
  height: number,
  touchGap: number,
): FramePoint | null {
  const thumb = landmarks[THUMB_TIP];
  const index = landmarks[INDEX_TIP];
  const wrist = landmarks[WRIST];
  const middle = landmarks[MIDDLE_MCP];
  if (!thumb || !index || !wrist || !middle) return null;

  const midX = (thumb.x + index.x) / 2;
  const midY = (thumb.y + index.y) / 2;
  // Both fingers must be within the visible frame.
  if (midX < 0 || midX > 1 || midY < 0 || midY > 1) return null;

  // Measure in pixels so x/y aspect ratios are comparable.
  const pinchDist = Math.hypot((thumb.x - index.x) * width, (thumb.y - index.y) * height);
  const handSize = Math.hypot((wrist.x - middle.x) * width, (wrist.y - middle.y) * height);
  if (handSize === 0) return null;

  // Gap as a fraction of hand size. Below `touchGap` is "touching" (openness 0);
  // it ramps to 1 as the fingers spread roughly one hand-length apart.
  const gapRatio = pinchDist / handSize;
  const openness = Math.min(1, Math.max(0, (gapRatio - touchGap) / (1 - touchGap)));

  return { x: midX * width, y: midY * height, openness };
}

/**
 * Compute the rounded rectangle framed between both hands, or null if fewer than
 * two hands are detected on screen. Corner radius scales with finger openness.
 */
export function computeFingerFrame(
  tracking: TrackingResults | undefined,
  width: number,
  height: number,
  touchGap = DEFAULT_TOUCH_GAP,
): FrameRect | null {
  const hands = tracking?.hands;
  if (!hands) return null;

  const points: FramePoint[] = [];
  for (const landmarks of hands.landmarks) {
    const point = getFramePoint(landmarks, width, height, touchGap);
    if (point) points.push(point);
  }
  if (points.length < 2) return null;

  const [a, b] = points;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const w = Math.abs(a.x - b.x);
  const h = Math.abs(a.y - b.y);
  const openness = (a.openness + b.openness) / 2;
  const radius = (openness * Math.min(w, h)) / 2;

  return { x, y, w, h, radius, points: [a, b] };
}
