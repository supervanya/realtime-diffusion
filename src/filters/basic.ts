import { clamp8, luminance, pixelFilter } from "../helpers.ts";
import type { Filter } from "../types.ts";

export const passthrough: Filter = {
  id: "passthrough",
  name: "Original",
  description: "The raw webcam frame, untouched.",
  render(dest, ctx) {
    dest.drawImage(ctx.source, 0, 0);
  },
};

export const grayscale = pixelFilter(
  "grayscale",
  "Grayscale",
  (r, g, b, a) => {
    const l = luminance(r, g, b);
    return [l, l, l, a];
  },
  { description: "Luminance-weighted black and white." },
);

export const invert = pixelFilter(
  "invert",
  "Invert",
  (r, g, b, a) => [255 - r, 255 - g, 255 - b, a],
  { description: "Photographic negative." },
);

export const sepia = pixelFilter(
  "sepia",
  "Sepia",
  (r, g, b, a) => [
    clamp8(r * 0.393 + g * 0.769 + b * 0.189),
    clamp8(r * 0.349 + g * 0.686 + b * 0.168),
    clamp8(r * 0.272 + g * 0.534 + b * 0.131),
    a,
  ],
  { description: "Warm vintage tone." },
);

export const brightnessContrast = pixelFilter(
  "brightness-contrast",
  "Brightness / Contrast",
  (r, g, b, a, ctx) => {
    const brightness = ctx.params.brightness as number;
    const contrast = ctx.params.contrast as number;
    const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
    return [
      clamp8(factor * (r - 128) + 128 + brightness),
      clamp8(factor * (g - 128) + 128 + brightness),
      clamp8(factor * (b - 128) + 128 + brightness),
      a,
    ];
  },
  {
    description: "Adjust exposure and contrast.",
    controls: [
      { id: "brightness", type: "slider", label: "Brightness", min: -100, max: 100, default: 0 },
      { id: "contrast", type: "slider", label: "Contrast", min: -100, max: 100, default: 0 },
    ],
  },
);

export const basicFilters: Filter[] = [
  passthrough,
  grayscale,
  invert,
  sepia,
  brightnessContrast,
];
