import { drawFlux } from "../flux.ts";
import { fluxPresets } from "../prompts.ts";
import type { Filter, FilterControl } from "../types.ts";

/** Shared controls every Flux style exposes. */
function fluxControls(prompt: string): FilterControl[] {
  return [
    { id: "prompt", type: "text", label: "Prompt", default: prompt, placeholder: "Describe the look…" },
    { id: "steps", type: "slider", label: "Steps", min: 1, max: 8, default: 3 },
    {
      id: "feedback",
      type: "slider",
      label: "Feedback",
      min: 0,
      max: 1,
      step: 0.05,
      default: 1,
    },
    {
      id: "scheduleMu",
      type: "slider",
      label: "Schedule Mu",
      min: 0.3,
      max: 2.5,
      step: 0.1,
      default: 2.3,
    },
    {
      id: "seed",
      type: "slider",
      label: "Seed",
      min: 0,
      max: 1000,
      default: 35,
    },
    {
      id: "interval",
      type: "slider",
      label: "Send interval (ms)",
      min: 40,
      max: 1000,
      step: 10,
      default: 120,
    },
    {
      id: "autoStop",
      type: "slider",
      label: "Auto-stop (s, 0 = never)",
      min: 0,
      max: 60,
      default: 0,
    },
  ];
}

export const fluxFilters: Filter[] = fluxPresets.map((preset) => ({
  id: `flux-${preset.id}`,
  name: preset.name,
  description: "Flux realtime AI style — from fal.ai or a local server.",
  filterType: "flux",
  controls: fluxControls(preset.prompt),
  render(dest, ctx) {
    drawFlux(dest, ctx);
  },
}));
