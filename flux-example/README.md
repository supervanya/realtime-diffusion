# FLUX.2 [klein] 4B — local CLI example

A tiny, self-contained example for running [`black-forest-labs/FLUX.2-klein-4B`](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B)
locally on your Mac (M1 Max, 64GB) via the Apple Silicon `mps` backend.

This folder is standalone and does not touch the Vite app.

## Setup

PyTorch doesn't ship wheels for Python 3.14 yet, so use 3.13:

```bash
cd flux-example
python3.13 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```

## Run

```bash
python generate.py "a cat holding a sign that says hello world"
```

Options:

```bash
python generate.py "a neon city at night" --steps 4 --size 1024 --seed 42 --out city.png
```

## Notes

- First run downloads several GB of weights from Hugging Face (cached in `~/.cache/huggingface` afterward).
- `klein` is distilled for ~4 steps and `guidance_scale=1.0` — more steps won't necessarily look better.
- On M1 Max expect a few seconds per image (the "sub-second" claim is for high-end NVIDIA GPUs).
- You have plenty of memory; no CPU offloading needed.
