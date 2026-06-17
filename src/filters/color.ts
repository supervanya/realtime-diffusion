import { clamp8, hexToRgb, hslToRgb, luminance, pixelFilter, rgbToHsl } from "../helpers.ts";
import type { Filter } from "../types.ts";

export const hueRotate = pixelFilter(
  "hue-rotate",
  "Hue Rotate",
  (r, g, b, a, ctx) => {
    const shift = ctx.params.hue as number;
    const [h, s, l] = rgbToHsl(r, g, b);
    const [nr, ng, nb] = hslToRgb((h + shift) % 360, s, l);
    return [clamp8(nr), clamp8(ng), clamp8(nb), a];
  },
  {
    description: "Spin every colour around the wheel.",
    controls: [{ id: "hue", type: "slider", label: "Hue", min: 0, max: 360, default: 90 }],
  },
);

export const saturation = pixelFilter(
  "saturation",
  "Saturation",
  (r, g, b, a, ctx) => {
    const amount = ctx.params.amount as number;
    const [h, s, l] = rgbToHsl(r, g, b);
    const [nr, ng, nb] = hslToRgb(h, Math.min(1, Math.max(0, s * amount)), l);
    return [clamp8(nr), clamp8(ng), clamp8(nb), a];
  },
  {
    description: "Boost or drain colour intensity.",
    controls: [
      { id: "amount", type: "slider", label: "Amount", min: 0, max: 3, step: 0.05, default: 1.6 },
    ],
  },
);

export const threshold = pixelFilter(
  "threshold",
  "Threshold",
  (r, g, b, a, ctx) => {
    const cutoff = ctx.params.cutoff as number;
    const value = luminance(r, g, b) >= cutoff ? 255 : 0;
    return [value, value, value, a];
  },
  {
    description: "Hard two-tone black and white.",
    controls: [{ id: "cutoff", type: "slider", label: "Cutoff", min: 0, max: 255, default: 128 }],
  },
);

export const posterize = pixelFilter(
  "posterize",
  "Posterize",
  (r, g, b, a, ctx) => {
    const levels = Math.max(2, ctx.params.levels as number);
    const step = 255 / (levels - 1);
    const quantize = (v: number) => clamp8(Math.round(v / step) * step);
    return [quantize(r), quantize(g), quantize(b), a];
  },
  {
    description: "Reduce to a handful of tonal bands.",
    controls: [{ id: "levels", type: "slider", label: "Levels", min: 2, max: 12, default: 5 }],
  },
);

export const duotone = pixelFilter(
  "duotone",
  "Duotone",
  (r, g, b, a, ctx) => {
    const shadow = hexToRgb(ctx.params.shadow as string);
    const highlight = hexToRgb(ctx.params.highlight as string);
    const t = luminance(r, g, b) / 255;
    return [
      clamp8(shadow.r + (highlight.r - shadow.r) * t),
      clamp8(shadow.g + (highlight.g - shadow.g) * t),
      clamp8(shadow.b + (highlight.b - shadow.b) * t),
      a,
    ];
  },
  {
    description: "Map shadows and highlights to two colours.",
    controls: [
      { id: "shadow", type: "color", label: "Shadow", default: "#1a1a4e" },
      { id: "highlight", type: "color", label: "Highlight", default: "#ff8a3d" },
    ],
  },
);

export const colorFilters: Filter[] = [
  hueRotate,
  saturation,
  threshold,
  posterize,
  duotone,
];
