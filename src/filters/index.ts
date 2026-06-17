import { registry } from "../registry.ts";
import { basicFilters } from "./basic.ts";
import { colorFilters } from "./color.ts";
import { convolveFilters } from "./convolve.ts";
import { fluxFilters } from "./flux.ts";
import { funFilters } from "./fun.ts";
import { pixelFilters } from "./pixel.ts";
import { trackingFilters } from "./tracking.ts";

// Register every filter group. To add a new filter, create it (often with the
// `pixelFilter` / `imageDataFilter` helpers) and include it in one of these
// arrays — it will show up in the UI automatically with its controls.
const allFilters = [
  ...basicFilters,
  ...colorFilters,
  ...pixelFilters,
  ...convolveFilters,
  ...funFilters,
  ...trackingFilters,
  ...fluxFilters,
];

for (const filter of allFilters) {
  registry.register(filter);
}

export { registry };
