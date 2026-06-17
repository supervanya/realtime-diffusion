import { clamp8, convolve, imageDataFilter, luminance } from "../helpers.ts";
import type { Filter } from "../types.ts";

/** Separable box blur — O(n * radius) instead of O(n * radius^2). */
function boxBlur(src: ImageData, radius: number): ImageData {
  if (radius < 1) return src;
  const { width, height, data } = src;
  const temp = new Uint8ClampedArray(data.length);
  const out = new ImageData(width, height);
  const window = radius * 2 + 1;

  // Horizontal pass.
  for (let y = 0; y < height; y++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let x = -radius; x <= radius; x++) {
        const px = Math.min(width - 1, Math.max(0, x));
        sum += data[(y * width + px) * 4 + c];
      }
      for (let x = 0; x < width; x++) {
        temp[(y * width + x) * 4 + c] = sum / window;
        const add = Math.min(width - 1, x + radius + 1);
        const sub = Math.max(0, x - radius);
        sum += data[(y * width + add) * 4 + c] - data[(y * width + sub) * 4 + c];
      }
    }
  }
  // Vertical pass.
  for (let x = 0; x < width; x++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let y = -radius; y <= radius; y++) {
        const py = Math.min(height - 1, Math.max(0, y));
        sum += temp[(py * width + x) * 4 + c];
      }
      for (let y = 0; y < height; y++) {
        out.data[(y * width + x) * 4 + c] = sum / window;
        const add = Math.min(height - 1, y + radius + 1);
        const sub = Math.max(0, y - radius);
        sum += temp[(add * width + x) * 4 + c] - temp[(sub * width + x) * 4 + c];
      }
    }
  }
  for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255;
  return out;
}

export const blur = imageDataFilter(
  "blur",
  "Blur",
  (frame, ctx) => boxBlur(frame, Math.round(ctx.params.radius as number)),
  {
    description: "Soft box blur.",
    controls: [{ id: "radius", type: "slider", label: "Radius", min: 0, max: 20, default: 4 }],
  },
);

export const sharpen = imageDataFilter(
  "sharpen",
  "Sharpen",
  (frame) => convolve(frame, [0, -1, 0, -1, 5, -1, 0, -1, 0], 1),
  { description: "Crisp up edges and detail." },
);

export const emboss = imageDataFilter(
  "emboss",
  "Emboss",
  (frame) => convolve(frame, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 1, 0),
  { description: "Raised 3D relief look." },
);

export const edge = imageDataFilter(
  "edge",
  "Edge Detect",
  (frame, ctx) => {
    const { width, height, data } = frame;
    const out = new ImageData(width, height);
    const strength = ctx.params.strength as number;
    const gx = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
    const gy = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sx = 0;
        let sy = 0;
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const px = Math.min(width - 1, Math.max(0, x + kx));
            const py = Math.min(height - 1, Math.max(0, y + ky));
            const l = luminance(
              data[(py * width + px) * 4],
              data[(py * width + px) * 4 + 1],
              data[(py * width + px) * 4 + 2],
            );
            const k = (ky + 1) * 3 + (kx + 1);
            sx += l * gx[k];
            sy += l * gy[k];
          }
        }
        const mag = clamp8(Math.hypot(sx, sy) * strength);
        const idx = (y * width + x) * 4;
        out.data[idx] = mag;
        out.data[idx + 1] = mag;
        out.data[idx + 2] = mag;
        out.data[idx + 3] = 255;
      }
    }
    return out;
  },
  {
    description: "Sobel gradient edges.",
    controls: [
      { id: "strength", type: "slider", label: "Strength", min: 0.2, max: 3, step: 0.1, default: 1 },
    ],
  },
);

export const convolveFilters: Filter[] = [blur, sharpen, emboss, edge];
