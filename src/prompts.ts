export interface FluxPreset {
  /** Stable id used as the filter id (prefixed with `flux-`). */
  id: string;
  /** Display name in the filter list. */
  name: string;
  /** The editing prompt sent to the Flux realtime model. */
  prompt: string;
}

export const playdoh = `transform this into a painting made with playdoh. The man has dark blonde hair and no beard.`;

export const fluxPresets: FluxPreset[] = [
  {
    id: "playdoh",
    name: "Play-Doh",
    prompt: playdoh,
  },
  {
    id: "simpsons",
    name: "The Simpsons",
    prompt: `transform this into the style of the Simpsons.`,
  },
  {
    id: "toy-story",
    name: "Toy Story",
    prompt: `transform this into the style of Toy Story, Pixar 3D animation.`,
  },
  {
    id: "lego",
    name: "LEGO",
    prompt: `everything is made from LEGO. The man has dark blonde hair and no beard.`,
  },
  {
    id: "bodybuilder",
    name: "Bodybuilder",
    prompt: `transform this man into a body builder. Keep the rest of the scene as-is.`,
  },
  {
    id: "xray",
    name: "X-Ray",
    prompt: `Turn this into an x-ray showing the bones, brain, muscles, etc. Do not include any skin or the background of the photo.`,
  },
  {
    id: "oil-painting",
    name: "Oil Painting",
    prompt: `Turn this into a living oil painting with thick impasto brush strokes, melting gold and sapphire.`,
  },
  {
    id: "watercolor",
    name: "Watercolor",
    prompt: `Turn this into a soft watercolor painting with bleeding pigments on textured paper.`,
  },
  {
    id: "cyberpunk",
    name: "Cyberpunk",
    prompt: `Turn this into a neon cyberpunk scene with glowing magenta and cyan rim light, rainy night city.`,
  },
  {
    id: "claymation",
    name: "Claymation",
    prompt: `Turn this into a claymation character, sculpted plasticine with visible fingerprints.`,
  },
];
