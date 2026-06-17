import {
  DrawingUtils,
  FaceLandmarker,
  HandLandmarker,
  PoseLandmarker,
} from "@mediapipe/tasks-vision";
import type { Filter, FilterContext } from "../types.ts";
import { computeFingerFrame } from "../finger-frame.ts";

// One DrawingUtils per destination context (the output ctx is reused each frame).
const drawers = new WeakMap<CanvasRenderingContext2D, DrawingUtils>();
function utilsFor(dest: CanvasRenderingContext2D): DrawingUtils {
  let utils = drawers.get(dest);
  if (!utils) {
    utils = new DrawingUtils(dest);
    drawers.set(dest, utils);
  }
  return utils;
}

function paintBackground(dest: CanvasRenderingContext2D, ctx: FilterContext): void {
  if (ctx.params.video as boolean) {
    dest.drawImage(ctx.source, 0, 0);
  } else {
    dest.fillStyle = "#05080d";
    dest.fillRect(0, 0, ctx.width, ctx.height);
  }
}

function loadingBadge(dest: CanvasRenderingContext2D, ctx: FilterContext): void {
  if (ctx.tracking?.ready) return;
  dest.save();
  dest.font = "16px system-ui, sans-serif";
  dest.fillStyle = "rgba(0, 0, 0, 0.6)";
  dest.fillRect(12, 12, 230, 34);
  dest.fillStyle = "#00e0c6";
  dest.fillText("Loading MediaPipe models…", 24, 34);
  dest.restore();
}

const SHOW_VIDEO = {
  id: "video",
  type: "checkbox" as const,
  label: "Show camera",
  default: true,
};

function drawPose(dest: CanvasRenderingContext2D, ctx: FilterContext): void {
  const pose = ctx.tracking?.pose;
  if (!pose) return;
  const utils = utilsFor(dest);
  const lineWidth = ctx.params.lineWidth as number;
  const radius = ctx.params.pointSize as number;
  for (const landmarks of pose.landmarks) {
    utils.drawConnectors(landmarks, PoseLandmarker.POSE_CONNECTIONS, {
      color: "#5b8cff",
      lineWidth,
    });
    utils.drawLandmarks(landmarks, { color: "#00e0c6", fillColor: "#00e0c6", radius });
  }
}

function drawHands(dest: CanvasRenderingContext2D, ctx: FilterContext): void {
  const hands = ctx.tracking?.hands;
  if (!hands) return;
  const utils = utilsFor(dest);
  const lineWidth = ctx.params.lineWidth as number;
  const radius = ctx.params.pointSize as number;
  for (const landmarks of hands.landmarks) {
    utils.drawConnectors(landmarks, HandLandmarker.HAND_CONNECTIONS, {
      color: "#ffd166",
      lineWidth,
    });
    utils.drawLandmarks(landmarks, { color: "#ff6b6b", fillColor: "#ff6b6b", radius });
  }
}

function drawFace(dest: CanvasRenderingContext2D, ctx: FilterContext, detailed: boolean): void {
  const face = ctx.tracking?.face;
  if (!face) return;
  const utils = utilsFor(dest);
  for (const landmarks of face.faceLandmarks) {
    if (detailed) {
      utils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_TESSELATION, {
        color: "rgba(120, 200, 255, 0.25)",
        lineWidth: 1,
      });
    }
    utils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_FACE_OVAL, {
      color: "#5b8cff",
      lineWidth: 2,
    });
    utils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_LIPS, {
      color: "#ff6b6b",
      lineWidth: 2,
    });
    utils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, {
      color: "#00e0c6",
      lineWidth: 2,
    });
    utils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, {
      color: "#00e0c6",
      lineWidth: 2,
    });
    utils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_LEFT_IRIS, {
      color: "#ffd166",
      lineWidth: 2,
    });
    utils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_RIGHT_IRIS, {
      color: "#ffd166",
      lineWidth: 2,
    });
  }
}

export const poseSkeleton: Filter = {
  id: "pose-skeleton",
  name: "Body Tracking",
  description: "MediaPipe pose skeleton over your limbs and torso.",
  tracking: ["pose"],
  controls: [
    SHOW_VIDEO,
    { id: "lineWidth", type: "slider", label: "Bone width", min: 1, max: 12, default: 4 },
    { id: "pointSize", type: "slider", label: "Joint size", min: 1, max: 12, default: 5 },
  ],
  render(dest, ctx) {
    paintBackground(dest, ctx);
    drawPose(dest, ctx);
    loadingBadge(dest, ctx);
  },
};

export const handTracking: Filter = {
  id: "hand-tracking",
  name: "Hand Tracking",
  description: "Hands only — runs a single model, so it's the fastest tracker.",
  tracking: ["hands"],
  controls: [
    SHOW_VIDEO,
    { id: "lineWidth", type: "slider", label: "Bone width", min: 1, max: 12, default: 4 },
    { id: "pointSize", type: "slider", label: "Joint size", min: 1, max: 12, default: 5 },
  ],
  render(dest, ctx) {
    paintBackground(dest, ctx);
    drawHands(dest, ctx);
    loadingBadge(dest, ctx);
  },
};

export const fingerFrame: Filter = {
  id: "finger-frame",
  name: "Finger Frame",
  description:
    "Frame a rectangle between both hands; open your fingers to round the corners.",
  tracking: ["hands"],
  controls: [
    SHOW_VIDEO,
    { id: "lineWidth", type: "slider", label: "Frame width", min: 1, max: 12, default: 3 },
    {
      id: "touchGap",
      type: "slider",
      label: "Touch threshold",
      min: 0.1,
      max: 0.6,
      step: 0.05,
      default: 0.3,
    },
    { id: "dim", type: "checkbox", label: "Dim outside frame", default: true },
  ],
  render(dest, ctx) {
    paintBackground(dest, ctx);

    const frame = computeFingerFrame(
      ctx.tracking,
      ctx.width,
      ctx.height,
      ctx.params.touchGap as number,
    );

    if (frame) {
      const { x, y, w, h, radius } = frame;
      const lineWidth = ctx.params.lineWidth as number;

      if (ctx.params.dim as boolean) {
        // Darken everything outside the frame using an even-odd fill.
        dest.save();
        dest.fillStyle = "rgba(0, 0, 0, 0.55)";
        dest.beginPath();
        dest.rect(0, 0, ctx.width, ctx.height);
        dest.roundRect(x, y, w, h, radius);
        dest.fill("evenodd");
        dest.restore();
      }

      dest.save();
      dest.strokeStyle = "#00e0c6";
      dest.lineWidth = lineWidth;
      dest.beginPath();
      dest.roundRect(x, y, w, h, radius);
      dest.stroke();

      // Mark each finger-frame point.
      dest.fillStyle = "#ffd166";
      for (const p of frame.points) {
        dest.beginPath();
        dest.arc(p.x, p.y, lineWidth + 2, 0, Math.PI * 2);
        dest.fill();
      }
      dest.restore();
    }

    loadingBadge(dest, ctx);
  },
};

export const faceMesh: Filter = {
  id: "face-mesh",
  name: "Face Mesh",
  description: "MediaPipe 468-point face landmarks with eyes, lips and irises.",
  tracking: ["face"],
  controls: [
    SHOW_VIDEO,
    { id: "tesselation", type: "checkbox", label: "Show mesh", default: true },
  ],
  render(dest, ctx) {
    paintBackground(dest, ctx);
    drawFace(dest, ctx, ctx.params.tesselation as boolean);
    loadingBadge(dest, ctx);
  },
};

export const fullBody: Filter = {
  id: "full-body",
  name: "Face + Limbs",
  description: "Track the face, body pose and both hands at once.",
  tracking: ["face", "pose", "hands"],
  controls: [
    SHOW_VIDEO,
    { id: "lineWidth", type: "slider", label: "Bone width", min: 1, max: 12, default: 4 },
    { id: "pointSize", type: "slider", label: "Joint size", min: 1, max: 12, default: 5 },
    { id: "tesselation", type: "checkbox", label: "Face mesh", default: false },
  ],
  render(dest, ctx) {
    paintBackground(dest, ctx);
    drawPose(dest, ctx);
    drawHands(dest, ctx);
    drawFace(dest, ctx, ctx.params.tesselation as boolean);
    loadingBadge(dest, ctx);
  },
};

export const trackingFilters: Filter[] = [
  handTracking,
  fingerFrame,
  poseSkeleton,
  faceMesh,
  fullBody,
];
