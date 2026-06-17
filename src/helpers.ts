import type { Filter, FilterContext, FilterControl } from "./types.ts";

/** Clamp a number into the 0-255 byte range and round it. */
export function clamp8(value: number): number {
  return value < 0 ? 0 : value > 255 ? 255 : value | 0;
}

/** Perceptual luminance of an sRGB pixel (0-255). */
export function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Parse a `#rrggbb` hex string into an Rgb object. */
export function hexToRgb(hex: string): Rgb {
  const value = hex.replace("#", "");
  const int = Number.parseInt(value, 16);
  return {
    r: (int >> 16) & 255,
    g: (int >> 8) & 255,
    b: int & 255,
  };
}

/** Convert RGB (0-255) to HSL with h in [0,360), s/l in [0,1]. */
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  return [h, s, l];
}

/** Convert HSL (h in [0,360), s/l in [0,1]) back to RGB (0-255). */
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

/**
 * Apply a square convolution kernel to image data and return a new ImageData.
 * `divisor`/`offset` default to the kernel sum and 0.
 */
export function convolve(
  src: ImageData,
  kernel: number[],
  divisor?: number,
  offset = 0,
): ImageData {
  const side = Math.round(Math.sqrt(kernel.length));
  const half = Math.floor(side / 2);
  const { width, height, data } = src;
  const out = new ImageData(width, height);
  const sum = kernel.reduce((a, b) => a + b, 0);
  const div = divisor ?? (sum === 0 ? 1 : sum);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let ky = 0; ky < side; ky++) {
        for (let kx = 0; kx < side; kx++) {
          const px = Math.min(width - 1, Math.max(0, x + kx - half));
          const py = Math.min(height - 1, Math.max(0, y + ky - half));
          const offsetIdx = (py * width + px) * 4;
          const weight = kernel[ky * side + kx];
          r += data[offsetIdx] * weight;
          g += data[offsetIdx + 1] * weight;
          b += data[offsetIdx + 2] * weight;
        }
      }
      const idx = (y * width + x) * 4;
      out.data[idx] = clamp8(r / div + offset);
      out.data[idx + 1] = clamp8(g / div + offset);
      out.data[idx + 2] = clamp8(b / div + offset);
      out.data[idx + 3] = data[idx + 3];
    }
  }
  return out;
}

/** Read the raw frame from `ctx.source` as ImageData. */
export function readFrame(ctx: FilterContext): ImageData {
  const sourceCtx = ctx.source.getContext("2d")!;
  return sourceCtx.getImageData(0, 0, ctx.width, ctx.height);
}

export type Pixel = [number, number, number, number];

type PixelFn = (
  r: number,
  g: number,
  b: number,
  a: number,
  ctx: FilterContext,
) => Pixel;

/**
 * Build a per-pixel filter. `fn` receives a pixel's r,g,b,a (plus the frame
 * context for params) and returns the transformed pixel.
 */
export function pixelFilter(
  id: string,
  name: string,
  fn: PixelFn,
  options: { description?: string; controls?: FilterControl[] } = {},
): Filter {
  return {
    id,
    name,
    description: options.description,
    controls: options.controls,
    render(dest, ctx) {
      const frame = readFrame(ctx);
      const data = frame.data;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b, a] = fn(data[i], data[i + 1], data[i + 2], data[i + 3], ctx);
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = a;
      }
      dest.putImageData(frame, 0, 0);
    },
  };
}

type ImageDataFn = (frame: ImageData, ctx: FilterContext) => ImageData;

/**
 * Build a filter that transforms the whole ImageData at once (for blurs, edge
 * detection, dithering and other neighbourhood operations).
 */
export function imageDataFilter(
  id: string,
  name: string,
  fn: ImageDataFn,
  options: { description?: string; controls?: FilterControl[] } = {},
): Filter {
  return {
    id,
    name,
    description: options.description,
    controls: options.controls,
    render(dest, ctx) {
      const frame = readFrame(ctx);
      dest.putImageData(fn(frame, ctx), 0, 0);
    },
  };
}
