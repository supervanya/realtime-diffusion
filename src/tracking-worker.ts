/// <reference lib="webworker" />
import type { TrackingKind, TrackingResults } from "./types.ts";

// This is a *classic* worker (see tracking.ts for why). It must contain no
// runtime ES imports, so MediaPipe is loaded via importScripts from the CDN's
// plain non-module bundle (which exposes a global `Vision`). The `import type`
// above is erased at compile time, so no real import survives.
const VERSION = "0.10.36-rc.20260617";
const BUNDLE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/vision_bundle.js`;
const WASM_PATH = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;

importScripts(BUNDLE_URL);

// `Vision` is the global the UMD bundle attaches to self; type it from the npm
// package's declarations (type-only, erased at runtime).
declare const Vision: typeof import("@mediapipe/tasks-vision");
const { FaceLandmarker, FilesetResolver, HandLandmarker, PoseLandmarker } = Vision;

type Fileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;

const MODELS = {
  face:
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  pose:
    "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  hands:
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
} as const;

let filesetPromise: Promise<Fileset> | null = null;
function getFileset(): Promise<Fileset> {
  filesetPromise ??= FilesetResolver.forVisionTasks(WASM_PATH);
  return filesetPromise;
}

const landmarkers: {
  face?: Awaited<ReturnType<typeof FaceLandmarker.createFromOptions>>;
  pose?: Awaited<ReturnType<typeof PoseLandmarker.createFromOptions>>;
  hands?: Awaited<ReturnType<typeof HandLandmarker.createFromOptions>>;
} = {};
const loaders = new Map<TrackingKind, Promise<void>>();

async function loadFace(): Promise<void> {
  const fileset = await getFileset();
  landmarkers.face = await FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODELS.face, delegate: "GPU" },
    runningMode: "VIDEO",
    numFaces: 1,
  });
}

async function loadPose(): Promise<void> {
  const fileset = await getFileset();
  landmarkers.pose = await PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODELS.pose, delegate: "GPU" },
    runningMode: "VIDEO",
    numPoses: 1,
  });
}

async function loadHands(): Promise<void> {
  const fileset = await getFileset();
  landmarkers.hands = await HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODELS.hands, delegate: "GPU" },
    runningMode: "VIDEO",
    numHands: 2,
  });
}

const LOADERS: Record<TrackingKind, () => Promise<void>> = {
  face: loadFace,
  pose: loadPose,
  hands: loadHands,
};

function requestTrackers(kinds: TrackingKind[]): void {
  for (const kind of kinds) {
    if (!loaders.has(kind)) {
      loaders.set(
        kind,
        LOADERS[kind]().catch((error) => {
          console.error(`Failed to load ${kind} model`, error);
          loaders.delete(kind);
        }),
      );
    }
  }
}

type InMessage =
  | { type: "load"; kinds: TrackingKind[] }
  | { type: "detect"; bitmap: ImageBitmap; timestamp: number; kinds: TrackingKind[] };

self.onmessage = (event: MessageEvent<InMessage>) => {
  const data = event.data;

  if (data.type === "load") {
    requestTrackers(data.kinds);
    return;
  }

  // type === "detect"
  const { bitmap, timestamp, kinds } = data;
  const results: TrackingResults = { ready: true };
  let ready = true;

  for (const kind of kinds) {
    if (kind === "face" && landmarkers.face) {
      results.face = landmarkers.face.detectForVideo(bitmap, timestamp);
    } else if (kind === "pose" && landmarkers.pose) {
      results.pose = landmarkers.pose.detectForVideo(bitmap, timestamp);
    } else if (kind === "hands" && landmarkers.hands) {
      results.hands = landmarkers.hands.detectForVideo(bitmap, timestamp);
    } else {
      ready = false;
    }
  }

  results.ready = ready;
  bitmap.close();
  self.postMessage({ type: "results", results });
};
