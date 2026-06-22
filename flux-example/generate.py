"""
Minimal CLI to run FLUX.2 [klein] 4B locally on Apple Silicon (MPS).

Usage:
    python generate.py "a cat holding a sign that says hello world"
    python generate.py "a neon city at night" --steps 4 --size 1024 --out city.png

Model card: https://huggingface.co/black-forest-labs/FLUX.2-klein-4B
"""

import argparse
import time

import torch
from diffusers import Flux2KleinPipeline

MODEL_ID = "black-forest-labs/FLUX.2-klein-4B"


def pick_device() -> str:
    if torch.backends.mps.is_available():
        return "mps"
    if torch.cuda.is_available():
        return "cuda"
    return "cpu"


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate an image with FLUX.2 [klein] 4B")
    parser.add_argument("prompt", help="Text prompt to generate from")
    parser.add_argument("--out", default="flux-klein.png", help="Output file path")
    parser.add_argument("--steps", type=int, default=4, help="Inference steps (klein is distilled for ~4)")
    parser.add_argument("--size", type=int, default=1024, help="Square image size in px")
    parser.add_argument("--guidance", type=float, default=1.0, help="Guidance scale")
    parser.add_argument("--seed", type=int, default=None, help="Optional seed for reproducibility")
    args = parser.parse_args()

    device = pick_device()
    print(f"Using device: {device}")

    # bfloat16 works well on MPS/CUDA; fall back to float32 on CPU.
    dtype = torch.float32 if device == "cpu" else torch.bfloat16

    print(f"Loading {MODEL_ID} (first run downloads several GB)...")
    load_start = time.time()
    pipe = Flux2KleinPipeline.from_pretrained(MODEL_ID, torch_dtype=dtype).to(device)
    print(f"Loaded in {time.time() - load_start:.1f}s")

    generator = None
    if args.seed is not None:
        generator = torch.Generator(device=device).manual_seed(args.seed)

    print(f"Generating: {args.prompt!r}")
    gen_start = time.time()
    image = pipe(
        prompt=args.prompt,
        height=args.size,
        width=args.size,
        guidance_scale=args.guidance,
        num_inference_steps=args.steps,
        generator=generator,
    ).images[0]
    print(f"Generated in {time.time() - gen_start:.1f}s")

    image.save(args.out)
    print(f"Saved -> {args.out}")


if __name__ == "__main__":
    main()
