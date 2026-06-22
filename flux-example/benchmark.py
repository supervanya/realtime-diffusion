"""
Sweep FLUX.2 [klein] 4B across size/step combos to compare speed vs quality.

Loads the model ONCE, then runs every combo, saving each image plus a
results.md summary table with timings.

    python benchmark.py
"""

import time
from itertools import product

import torch
from diffusers import Flux2KleinPipeline

MODEL_ID = "black-forest-labs/FLUX.2-klein-4B"
PROMPT = "a cozy bookstore cafe on a rainy evening, warm lights, detailed, photographic"
SEED = 42
OUT_DIR = "bench"

SIZES = [512, 768, 1024]
STEPS = [1, 2, 4, 8]
# A few extra points beyond the full grid trimming for variety.
EXTRA = [(1280, 4), (1280, 8)]


def pick_device() -> str:
    if torch.backends.mps.is_available():
        return "mps"
    if torch.cuda.is_available():
        return "cuda"
    return "cpu"


def main() -> None:
    import os

    os.makedirs(OUT_DIR, exist_ok=True)
    device = pick_device()
    dtype = torch.float32 if device == "cpu" else torch.bfloat16

    print(f"Device: {device} | dtype: {dtype}")
    print("Loading model once...")
    t0 = time.time()
    pipe = Flux2KleinPipeline.from_pretrained(MODEL_ID, torch_dtype=dtype).to(device)
    load_s = time.time() - t0
    print(f"Loaded in {load_s:.1f}s\n")

    combos = list(product(SIZES, STEPS)) + EXTRA
    results = []

    for i, (size, steps) in enumerate(combos, 1):
        name = f"{OUT_DIR}/s{size}_st{steps}.png"
        print(f"[{i}/{len(combos)}] size={size} steps={steps} -> {name}")
        gen = torch.Generator(device=device).manual_seed(SEED)
        t = time.time()
        try:
            img = pipe(
                prompt=PROMPT,
                height=size,
                width=size,
                guidance_scale=1.0,
                num_inference_steps=steps,
                generator=gen,
            ).images[0]
            dur = time.time() - t
            img.save(name)
            results.append((size, steps, dur, name, "ok"))
            print(f"    done in {dur:.1f}s")
        except Exception as e:  # noqa: BLE001 - keep sweeping on failure
            dur = time.time() - t
            results.append((size, steps, dur, name, f"FAIL: {e}"))
            print(f"    FAILED after {dur:.1f}s: {e}")

    # Write summary
    lines = [
        "# FLUX.2 [klein] 4B — speed/quality sweep\n",
        f"Device: `{device}` | dtype: `{dtype}` | model load: {load_s:.1f}s once",
        f"Prompt: _{PROMPT}_ | seed: {SEED}\n",
        "| size | steps | time (s) | s/step | file | status |",
        "|------|-------|----------|--------|------|--------|",
    ]
    for size, steps, dur, name, status in results:
        per = dur / steps if steps else 0
        lines.append(f"| {size} | {steps} | {dur:.1f} | {per:.1f} | `{name}` | {status} |")
    summary = "\n".join(lines) + "\n"
    with open(f"{OUT_DIR}/results.md", "w") as f:
        f.write(summary)

    print("\n" + summary)
    print(f"Saved summary -> {OUT_DIR}/results.md")


if __name__ == "__main__":
    main()
