import type {
  FaceLandmarkerResult,
  HandLandmarkerResult,
  PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";

export type ParamValues = Record<string, number | string | boolean>;

export type TrackingKind = "face" | "pose" | "hands";

export interface TrackingResults {
  face?: FaceLandmarkerResult;
  pose?: PoseLandmarkerResult;
  hands?: HandLandmarkerResult;
  /** True once every requested model has finished loading. */
  ready: boolean;
}

interface BaseControl {
  id: string;
  label: string;
}

export interface SliderControl extends BaseControl {
  type: "slider";
  min: number;
  max: number;
  step?: number;
  default: number;
}

export interface SelectControl extends BaseControl {
  type: "select";
  options: { value: string; label: string }[];
  default: string;
}

export interface ColorControl extends BaseControl {
  type: "color";
  default: string;
}

export interface CheckboxControl extends BaseControl {
  type: "checkbox";
  default: boolean;
}

export interface TextControl extends BaseControl {
  type: "text";
  default: string;
  placeholder?: string;
}

export type FilterControl =
  | SliderControl
  | SelectControl
  | ColorControl
  | CheckboxControl
  | TextControl;

export interface FilterContext {
  /** Width of the current frame in pixels. */
  width: number;
  /** Height of the current frame in pixels. */
  height: number;
  /** Milliseconds elapsed since the loop started (handy for animation). */
  time: number;
  /** Current values for the active filter's controls, keyed by control id. */
  params: ParamValues;
  /** Offscreen canvas holding the raw, unfiltered frame. */
  source: HTMLCanvasElement;
  /** MediaPipe tracking results, present when the filter declares `tracking`. */
  tracking?: TrackingResults;
}

/**
 * "canvas" filters transform pixels locally each frame (the default). "flux"
 * filters stream frames to a Flux model (fal.ai or local) and paint the generated
 * result back; they share the same registry and UI.
 */
export type FilterType = "canvas" | "flux";

export interface Filter {
  id: string;
  name: string;
  description?: string;
  controls?: FilterControl[];
  /** Defaults to "canvas". Set to "flux" for AI realtime style transfer. */
  filterType?: FilterType;
  /**
   * MediaPipe models this filter needs. When set, the render loop runs
   * detection each frame and populates `ctx.tracking` before calling `render`.
   */
  tracking?: TrackingKind[];
  /**
   * Paint the processed frame onto `dest`. The raw frame is available on
   * `ctx.source`; most filters read its pixels, transform them, then write
   * the result back to `dest`.
   */
  render(dest: CanvasRenderingContext2D, ctx: FilterContext): void;
}
