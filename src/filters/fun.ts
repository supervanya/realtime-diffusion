import { clamp8, imageDataFilter, luminance, pixelFilter } from "../helpers.ts";
import type { Filter } from "../types.ts";

export const mirror: Filter = {
  id: "mirror",
  name: "Mirror",
  description: "Reflect one half of the frame onto the other.",
  controls: [
    {
      id: "mode",
      type: "select",
      label: "Axis",
      default: "left",
      options: [
        { value: "left", label: "Left → Right" },
        { value: "right", label: "Right → Left" },
        { value: "top", label: "Top → Bottom" },
        { value: "bottom", label: "Bottom → Top" },
      ],
    },
  ],
  render(dest, ctx) {
    const { width, height, source } = ctx;
    const mode = ctx.params.mode as string;
    dest.drawImage(source, 0, 0);
    dest.save();
    const hw = width / 2;
    const hh = height / 2;
    if (mode === "left" || mode === "right") {
      dest.translate(width, 0);
      dest.scale(-1, 1);
      if (mode === "left") dest.drawImage(source, 0, 0, hw, height, 0, 0, hw, height);
      else dest.drawImage(source, hw, 0, hw, height, hw, 0, hw, height);
    } else {
      dest.translate(0, height);
      dest.scale(1, -1);
      if (mode === "top") dest.drawImage(source, 0, 0, width, hh, 0, 0, width, hh);
      else dest.drawImage(source, 0, hh, width, hh, 0, hh, width, hh);
    }
    dest.restore();
  },
};

export const kaleidoscope: Filter = {
  id: "kaleidoscope",
  name: "Kaleidoscope",
  description: "Rotational mirrored wedges.",
  controls: [{ id: "segments", type: "slider", label: "Segments", min: 3, max: 16, default: 8 }],
  render(dest, ctx) {
    const { width, height, source } = ctx;
    const segments = Math.max(2, ctx.params.segments as number);
    const cx = width / 2;
    const cy = height / 2;
    const angle = (Math.PI * 2) / segments;
    const radius = Math.hypot(width, height);
    dest.clearRect(0, 0, width, height);
    for (let i = 0; i < segments; i++) {
      dest.save();
      dest.translate(cx, cy);
      dest.rotate(angle * i);
      dest.beginPath();
      dest.moveTo(0, 0);
      dest.arc(0, 0, radius, -angle / 2, angle / 2);
      dest.closePath();
      dest.clip();
      if (i % 2 === 1) dest.scale(1, -1);
      dest.drawImage(source, -cx, -cy);
      dest.restore();
    }
  },
};

export const chromatic = imageDataFilter(
  "chromatic",
  "Chromatic Aberration",
  (frame, ctx) => {
    const { width, height, data } = frame;
    const offset = Math.round(ctx.params.offset as number);
    const out = new ImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const rx = Math.min(width - 1, Math.max(0, x + offset));
        const bx = Math.min(width - 1, Math.max(0, x - offset));
        out.data[idx] = data[(y * width + rx) * 4];
        out.data[idx + 1] = data[idx + 1];
        out.data[idx + 2] = data[(y * width + bx) * 4 + 2];
        out.data[idx + 3] = 255;
      }
    }
    return out;
  },
  {
    description: "Split the red and blue channels sideways.",
    controls: [{ id: "offset", type: "slider", label: "Offset", min: 0, max: 30, default: 8 }],
  },
);

export const scanlines = imageDataFilter(
  "scanlines",
  "CRT Scanlines",
  (frame, ctx) => {
    const { width, height, data } = frame;
    const intensity = ctx.params.intensity as number;
    for (let y = 0; y < height; y++) {
      const dark = y % 2 === 0 ? 1 : 1 - intensity;
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        // Subtle RGB phosphor mask across each triad of columns.
        const phase = x % 3;
        data[idx] = clamp8(data[idx] * dark * (phase === 0 ? 1 : 0.85));
        data[idx + 1] = clamp8(data[idx + 1] * dark * (phase === 1 ? 1 : 0.85));
        data[idx + 2] = clamp8(data[idx + 2] * dark * (phase === 2 ? 1 : 0.85));
      }
    }
    return frame;
  },
  {
    description: "Old-school CRT lines and phosphor mask.",
    controls: [
      { id: "intensity", type: "slider", label: "Intensity", min: 0, max: 1, step: 0.05, default: 0.5 },
    ],
  },
);

const THERMAL_STOPS: [number, [number, number, number]][] = [
  [0, [0, 0, 32]],
  [0.25, [40, 0, 120]],
  [0.5, [220, 40, 40]],
  [0.75, [250, 180, 30]],
  [1, [255, 255, 220]],
];

function thermalColor(t: number): [number, number, number] {
  for (let i = 1; i < THERMAL_STOPS.length; i++) {
    const [stop, color] = THERMAL_STOPS[i];
    if (t <= stop) {
      const [prevStop, prevColor] = THERMAL_STOPS[i - 1];
      const k = (t - prevStop) / (stop - prevStop);
      return [
        prevColor[0] + (color[0] - prevColor[0]) * k,
        prevColor[1] + (color[1] - prevColor[1]) * k,
        prevColor[2] + (color[2] - prevColor[2]) * k,
      ];
    }
  }
  return THERMAL_STOPS[THERMAL_STOPS.length - 1][1];
}

export const thermal = pixelFilter(
  "thermal",
  "Thermal",
  (r, g, b, a) => {
    const [nr, ng, nb] = thermalColor(luminance(r, g, b) / 255);
    return [clamp8(nr), clamp8(ng), clamp8(nb), a];
  },
  { description: "Map brightness to a heat-camera gradient." },
);

export const trail: Filter = {
  id: "trail",
  name: "Motion Trail",
  description: "Ghostly feedback that fades over time.",
  controls: [
    { id: "decay", type: "slider", label: "Persistence", min: 0.5, max: 0.98, step: 0.01, default: 0.85 },
  ],
  // Keep the previous output so each frame blends on top of the last.
  render(dest, ctx) {
    const decay = ctx.params.decay as number;
    dest.fillStyle = `rgba(0, 0, 0, ${1 - decay})`;
    dest.fillRect(0, 0, ctx.width, ctx.height);
    dest.globalAlpha = 1 - decay;
    dest.globalCompositeOperation = "lighter";
    dest.drawImage(ctx.source, 0, 0);
    dest.globalAlpha = 1;
    dest.globalCompositeOperation = "source-over";
  },
};

export const nightVision = imageDataFilter(
  "night-vision",
  "Night Vision",
  (frame, ctx) => {
    const { data } = frame;
    const noiseAmount = ctx.params.noise as number;
    for (let i = 0; i < data.length; i += 4) {
      const l = luminance(data[i], data[i + 1], data[i + 2]);
      const boosted = clamp8(l * 1.4 + (Math.random() - 0.5) * noiseAmount);
      data[i] = clamp8(boosted * 0.2);
      data[i + 1] = boosted;
      data[i + 2] = clamp8(boosted * 0.2);
    }
    return frame;
  },
  {
    description: "Amplified green low-light look with grain.",
    controls: [{ id: "noise", type: "slider", label: "Grain", min: 0, max: 120, default: 40 }],
  },
);

export const funFilters: Filter[] = [
  mirror,
  kaleidoscope,
  chromatic,
  scanlines,
  thermal,
  trail,
  nightVision,
];
