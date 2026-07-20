"""
Image-to-image / editing CLI for FLUX.2 [klein] 4B.

Pass one or more input images plus a text instruction describing the edit.
Multiple --image flags enable multi-reference editing.

    # Single image edit
    python edit.py cat.png "turn this cat into a dog"

    # Multiple reference images
    python edit.py --image a.png --image b.png "combine these into one scene" --out combined.png

    # Remote image works too (URL)
    python edit.py https://example.com/photo.jpg "make it a watercolor painting"

Model card: https://huggingface.co/black-forest-labs/FLUX.2-klein-4B
"""

import argparse
import time

import torch
from diffusers import Flux2KleinPipeline
from diffusers.utils import load_image

MODEL_ID = "black-forest-labs/FLUX.2-klein-4B"


def pick_device() -> str:
    if torch.backends.mps.is_available():
        return "mps"
    if torch.cuda.is_available():
        return "cuda"
    return "cpu"


def main() -> None:
    parser = argparse.ArgumentParser(description="Edit / transform images with FLUX.2 [klein] 4B")
    parser.add_argument("input", nargs="?", help="Input image path or URL (or use --image, repeatable)")
    parser.add_argument("prompt", help="Edit instruction, e.g. 'turn this into a watercolor'")
    parser.add_argument("--image", action="append", default=[], help="Reference image (repeat for multi-reference)")
    parser.add_argument("--out", default="edited.png", help="Output file path")
    parser.add_argument("--steps", type=int, default=4, help="Inference steps (klein is distilled for ~4)")
    parser.add_argument("--guidance", type=float, default=1.0, help="Guidance scale")
    parser.add_argument("--seed", type=int, default=None, help="Optional seed for reproducibility")
    args = parser.parse_args()

    sources = list(args.image)
    if args.input:
        sources.insert(0, args.input)
    if not sources:
        parser.error("Provide at least one input image (positional or --image)")

    print(f"Loading {len(sources)} input image(s)...")
    images = [load_image(s) for s in sources]
    # Single image -> pass the image directly; multiple -> pass the list for multi-reference.
    image_arg = images[0] if len(images) == 1 else images

    device = pick_device()
    dtype = torch.float32 if device == "cpu" else torch.bfloat16
    print(f"Using device: {device}")

    print(f"Loading {MODEL_ID}...")
    t0 = time.time()
    pipe = Flux2KleinPipeline.from_pretrained(MODEL_ID, torch_dtype=dtype).to(device)
    print(f"Loaded in {time.time() - t0:.1f}s")

    generator = None
    if args.seed is not None:
        generator = torch.Generator(device=device).manual_seed(args.seed)

    print(f"Editing with prompt: {args.prompt!r}")
    t = time.time()
    result = pipe(
        image=image_arg,
        prompt=args.prompt,
        guidance_scale=args.guidance,
        num_inference_steps=args.steps,
        generator=generator,
    ).images[0]
    print(f"Done in {time.time() - t:.1f}s")

    result.save(args.out)
    print(f"Saved -> {args.out}")


if __name__ == "__main__":
    main()
