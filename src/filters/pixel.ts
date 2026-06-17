import { clamp8, imageDataFilter, luminance, readFrame } from "../helpers.ts";
import type { Filter } from "../types.ts";

export const pixelate: Filter = {
  id: "pixelate",
  name: "Pixelate",
  description: "Chunky low-resolution blocks.",
  controls: [{ id: "size", type: "slider", label: "Block size", min: 2, max: 64, default: 12 }],
  render(dest, ctx) {
    const size = Math.max(1, ctx.params.size as number);
    const w = Math.max(1, Math.round(ctx.width / size));
    const h = Math.max(1, Math.round(ctx.height / size));
    dest.imageSmoothingEnabled = false;
    dest.drawImage(ctx.source, 0, 0, w, h);
    dest.drawImage(dest.canvas, 0, 0, w, h, 0, 0, ctx.width, ctx.height);
    dest.imageSmoothingEnabled = true;
  },
};

export const dither = imageDataFilter(
  "dither",
  "Dither",
  (frame, ctx) => {
    const { width, height, data } = frame;
    const levels = Math.max(2, ctx.params.levels as number);
    const step = 255 / (levels - 1);
    // Work on a luminance buffer so error diffuses cleanly.
    const gray = new Float32Array(width * height);
    for (let i = 0; i < gray.length; i++) {
      gray[i] = luminance(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const old = gray[idx];
        const next = clamp8(Math.round(old / step) * step);
        const error = old - next;
        gray[idx] = next;
        if (x + 1 < width) gray[idx + 1] += (error * 7) / 16;
        if (y + 1 < height) {
          if (x > 0) gray[idx + width - 1] += (error * 3) / 16;
          gray[idx + width] += (error * 5) / 16;
          if (x + 1 < width) gray[idx + width + 1] += (error * 1) / 16;
        }
      }
    }
    for (let i = 0; i < gray.length; i++) {
      const v = clamp8(gray[i]);
      data[i * 4] = v;
      data[i * 4 + 1] = v;
      data[i * 4 + 2] = v;
    }
    return frame;
  },
  {
    description: "Floyd-Steinberg error-diffusion dithering.",
    controls: [{ id: "levels", type: "slider", label: "Levels", min: 2, max: 6, default: 2 }],
  },
);

const ASCII_RAMP = "@%#*+=-:. ";

export const ascii: Filter = {
  id: "ascii",
  name: "ASCII",
  description: "Render the frame as glowing terminal characters.",
  controls: [
    { id: "size", type: "slider", label: "Cell size", min: 4, max: 24, default: 8 },
    { id: "invert", type: "checkbox", label: "Invert ramp", default: false },
  ],
  render(dest, ctx) {
    const frame = readFrame(ctx);
    const data = frame.data;
    const cell = Math.max(4, ctx.params.size as number);
    const invert = ctx.params.invert as boolean;

    dest.fillStyle = "#05080d";
    dest.fillRect(0, 0, ctx.width, ctx.height);
    dest.font = `${cell}px monospace`;
    dest.textBaseline = "top";

    for (let y = 0; y < ctx.height; y += cell) {
      for (let x = 0; x < ctx.width; x += cell) {
        const idx = (y * ctx.width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        let t = luminance(r, g, b) / 255;
        if (invert) t = 1 - t;
        const char = ASCII_RAMP[Math.min(ASCII_RAMP.length - 1, Math.floor(t * ASCII_RAMP.length))];
        dest.fillStyle = `rgb(${r}, ${g}, ${b})`;
        dest.fillText(char, x, y);
      }
    }
  },
};

export const pixelFilters: Filter[] = [pixelate, dither, ascii];
