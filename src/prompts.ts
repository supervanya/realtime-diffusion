const uiPrefix = `Transform this website UI screenshot into a stylized scene. Preserve the original interface layout, hierarchy, cards, buttons, input boxes, panels, spacing, and overall composition. Reinterpret the UI elements as physical objects in the scene. Keep any readable text mostly intact unless the style makes text impossible.`;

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
    id: "bluey",
    name: "bluey",
    prompt: "transform this person into a Bluey dog.",
  },
  {
    id: "makeup",
    name: "Makeup",
    prompt:
      "Tranform this woman to have perfect skin and subtle makeup. Add hoop earings. Keep the hairstyle the same but make it perfectly tidy. Keep the rest of the scene as-is.",
  },
  {
    id: "elf",
    name: "elf",
    prompt: "transform this person into a cartoon christmas elf in Winterland",
  },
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
    prompt: `transform this man into a lean body builder. Keep the rest of the scene as-is.`,
  },
  {
    id: "xray",
    name: "X-Ray",
    prompt: `Turn this into an x-ray showing the bones, brain, muscles, etc. Do not include any skin or the background of the photo.  maintain the angle of the head. Show the heart.`,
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
  {
    id: "woman",
    name: "Woman",
    prompt: `transform the man into a beautiful blonde woman. keep the body sizing as-is.`,
  },
  {
    id: "cheese",
    name: "Cheese",
    prompt: `render the scene in 3D where everything is made from different types of cheese. Text must be high contrast and readable.`,
  },
  {
    id: "road-mat",
    name: "Road Mat",
    prompt: `Transform this scene into a childrens 3d road mat. Connect the input boxes as windings roads.  Maintain text.`,
  },
  {
    id: "felt-craft",

    name: "Felt Craft",

    prompt: `Transform this into a handmade felt craft scene. Everything is made from soft felt, stitched edges, layered fabric shapes, visible fibers, playful colors, and a cozy handmade texture. Preserve the original composition.`,
  },

  {
    id: "fisher-price",

    name: "Fisher-Price",

    prompt: `Transform this into a Fisher-Price toy style.`,
  },

  {
    id: "paper-diorama",

    name: "Paper Diorama",

    prompt: `Transform this into a layered paper-cut diorama. Use cut paper shapes, folded tabs, visible paper texture, soft shadows between layers, and a handmade editorial illustration look. Preserve the pose and layout.`,
  },

  {
    id: "needle-felted",

    name: "Needle Felted",

    prompt: `Transform this into a needle-felted wool sculpture. Use fuzzy wool fibers, soft rounded handmade shapes, tiny stitched details, and a cozy craft-table photography style.`,
  },

  {
    id: "knitted",

    name: "Knitted",

    prompt: `Transform the entire scene into knitted yarn. Everything is made of soft woven yarn, with visible stitches, cozy wool texture, plush forms, and warm soft lighting. Text must be dark and readable.`,
  },

  {
    id: "cardboard",

    name: "Cardboard",

    prompt: `Transform this into a cardboard craft model. Use corrugated cardboard, brown kraft paper, cut edges, tape, marker lines, glue seams, and a handmade prototype look.`,
  },

  {
    id: "sticker-book",

    name: "Sticker Book",

    prompt: `Transform this into a colorful sticker book scene. Use bold outlines, glossy stickers, simple shapes, playful icons, white sticker borders, and a flat illustrated sticker-sheet look.`,
  },

  {
    id: "coloring-book",

    name: "Coloring Book",

    prompt: `Transform this into a black-and-white coloring book page. Use clean bold outlines, simple shapes, no shading, white background, and child-friendly printable line art.`,
  },

  {
    id: "comic-book",

    name: "Comic Book",

    prompt: `Transform this into a dramatic comic book panel. Use bold ink outlines, halftone shading, dynamic lighting, speech-bubble energy, saturated colors, and printed comic texture.`,
  },

  {
    id: "sunday-comic",

    name: "Sunday Comic",

    prompt: `Transform this into a vintage Sunday newspaper comic strip. Use warm faded colors, simple linework, Ben-Day dots, aged newsprint texture, and charming expressive character design.`,
  },

  {
    id: "anime",

    name: "Anime",

    prompt: `Transform this into a polished anime scene. Use clean line art, expressive eyes, soft cel shading, cinematic lighting, detailed background, and vibrant colors while preserving the original pose.`,
  },

  {
    id: "manga",

    name: "Manga",

    prompt: `Transform this into a black-and-white manga panel. Use screen tones, expressive ink lines, dramatic shadows, speed lines where appropriate, and clean high-contrast composition.`,
  },

  {
    id: "storybook",

    name: "Storybook",

    prompt: `Transform this into a whimsical children's storybook illustration. Use soft painted textures, warm colors, charming simplified shapes, gentle lighting, and a magical cozy atmosphere.`,
  },

  {
    id: "golden-book",

    name: "Golden Book",

    prompt: `Transform this into a mid-century children's book illustration. Use warm gouache texture, simple charming shapes, slightly grainy paper, soft colors, and nostalgic printed-book composition.`,
  },

  {
    id: "retro-futurism",

    name: "Retro Future",

    prompt: `Transform this into a 1960s retro-futurist scene. Use sleek space-age shapes, chrome accents, pastel colors, starburst graphics, analog technology, and optimistic sci-fi design.`,
  },

  {
    id: "plushie",

    name: "Plushie",

    prompt: `Transform the subject and scene into soft plush toys. Use sewn fabric seams, embroidered details, stuffing, fuzzy textile texture, rounded cute forms, and soft studio lighting.`,
  },

  {
    id: "inflatable",

    name: "Inflatable",

    prompt: `Transform everything into glossy inflatable vinyl. Use puffy rounded forms, seams, air-filled shapes, shiny highlights, and a playful oversized balloon-like look.`,
  },

  {
    id: "marble-statue",

    name: "Marble Statue",

    prompt: `Transform this into a carved marble statue. Use white stone texture, chiseled details, classical sculpture lighting, subtle veins in the marble, and museum display atmosphere.`,
  },

  {
    id: "wood-carving",

    name: "Wood Carving",

    prompt: `Transform this into a carved wooden sculpture. Use visible wood grain, carved tool marks, warm varnished surfaces, rounded handmade details, and soft gallery lighting.`,
  },

  {
    id: "sand-sculpture",

    name: "Sand Sculpture",

    prompt: `Transform this into a detailed sand sculpture. Everything is made from compacted beach sand, with carved texture, crumbly edges, tiny grains, and warm sunlight.`,
  },

  {
    id: "ice-sculpture",

    name: "Ice Sculpture",

    prompt: `Transform this into a translucent ice sculpture. Use frosty edges, clear blue-tinted ice, carved details, internal refraction, cold mist, and dramatic winter lighting.`,
  },

  {
    id: "balloon-animal",

    name: "Balloon Animal",

    prompt: `Transform the subject into twisted balloon art. Use glossy latex balloons, inflated rounded segments, tied balloon knots, bright colors, and playful party lighting.`,
  },

  {
    id: "food-world",

    name: "Food World",

    prompt: `Transform the entire scene into a world made of food. Use bread, pasta, candy, vegetables, sauces, and snacks as materials while preserving the original layout and pose.`,
  },

  {
    id: "candy",

    name: "Candy",

    prompt: `Transform this into a candy-coated world. Everything is made from gummies, lollipops, hard candy, frosting, sprinkles, and glossy sugary textures.`,
  },

  {
    id: "editorial-collage",

    name: "Editorial Collage",

    prompt: `Transform this into a minimal editorial collage. Use cutout photography, halftone textures, paper grain, bold simple shapes, surreal composition, and magazine illustration style.`,
  },

  {
    id: "screenprint",

    name: "Screenprint",

    prompt: `Transform this into a vintage screenprinted poster. Use limited colors, rough ink texture, slight misregistration, bold shapes, and tactile printed-paper grain.`,
  },

  {
    id: "risograph",

    name: "Risograph",

    prompt: `Transform this into a risograph print. Use limited spot colors, grainy ink texture, imperfect registration, paper texture, and bold graphic shapes.`,
  },

  {
    id: "rubber-hose",

    name: "Rubber Hose",

    prompt: `Transform this into a 1930s rubber-hose cartoon. Use black-and-white ink, pie-cut eyes, bendy noodle limbs, vintage animation style, and old film grain.`,
  },

  {
    id: "mosaic",

    name: "Mosaic",

    prompt: `Transform this into a tile mosaic. Use small ceramic tiles, grout lines, simplified color blocks, handmade imperfections, and wall-art texture.`,
  },
  {
    id: "lego-ui",

    name: "LEGO UI",

    prompt: `${uiPrefix} Everything is made from LEGO bricks. Buttons become LEGO tiles, cards become brick-built panels, input fields become recessed LEGO plates, and icons become tiny LEGO pieces. Text must be high contrast and readable.`,
  },
  {
    id: "pizza",

    name: "Pizza",

    prompt: `${uiPrefix} Everything is made from ingredients for a pizza.`,
  },
];
