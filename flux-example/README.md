# FLUX.2 [klein] 4B — local CLI example

A tiny, self-contained example for running [`black-forest-labs/FLUX.2-klein-4B`](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B)
locally on your Mac (M1 Max, 64GB) via the Apple Silicon `mps` backend.

Besides the CLI scripts, `server.py` lets the web app use this model as its "Local" Flux backend.

## Setup

```bash
cd flux-example
uv venv
uv pip install -r requirements.txt
```

To clean up later, delete `.venv` (and `~/.cache/huggingface` for the weights).

## Run

```bash
uv run python generate.py "a cat holding a sign that says hello world"
```

Options:

```bash
uv run python generate.py "a neon city at night" --steps 4 --size 1024 --seed 42 --out city.png
```

## Use it from the web app

```bash
uv run python server.py --size 512   # in flux-example/
pnpm dev                              # in the repo root
```

Then pick **Backend → Local** in the header. Vite proxies `/local-flux/*` to
`http://127.0.0.1:8000`. Expect a few seconds per frame (see `bench/results.md`), so lower
`--size` and Steps for faster updates. Feedback and Schedule Mu only apply to fal.ai.

## Notes

- First run downloads several GB of weights from Hugging Face (cached in `~/.cache/huggingface` afterward).
- `klein` is distilled for ~4 steps and `guidance_scale=1.0` — more steps won't necessarily look better.
- On M1 Max expect a few seconds per image (the "sub-second" claim is for high-end NVIDIA GPUs).
- You have plenty of memory; no CPU offloading needed.
