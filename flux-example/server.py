"""
Local HTTP backend for the web app's "Local" Flux option.

Loads FLUX.2 [klein] 4B once, then answers each POST /generate (JPEG frame as
the body; prompt, steps and seed in the query string) with a generated JPEG.
The server is single-threaded on purpose: one GPU means one frame at a time.

    uv run python server.py --size 512

Vite proxies /local-flux/* to this server, so run `pnpm dev` alongside it.
"""

import argparse
import io
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

import torch
from diffusers import Flux2KleinPipeline
from PIL import Image

from generate import MODEL_ID, pick_device


def make_handler(pipe: Flux2KleinPipeline, device: str, size: int) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            url = urlparse(self.path)
            if url.path != "/generate":
                self.send_error(404)
                return
            query = {key: values[0] for key, values in parse_qs(url.query).items()}
            frame = Image.open(io.BytesIO(self.rfile.read(int(self.headers["Content-Length"]))))

            start = time.time()
            image = pipe(
                # The reference's tokens join the output's in attention, so a
                # larger reference than output only costs time.
                image=frame.convert("RGB").resize((size, size)),
                prompt=query["prompt"],
                height=size,
                width=size,
                guidance_scale=1.0,
                num_inference_steps=int(query.get("steps", 2)),
                generator=torch.Generator(device=device).manual_seed(int(query.get("seed", 0))),
            ).images[0]
            print(f"Generated in {time.time() - start:.1f}s")

            out = io.BytesIO()
            image.save(out, "JPEG", quality=85)
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Content-Length", str(out.tell()))
            self.end_headers()
            self.wfile.write(out.getvalue())

    return Handler


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve FLUX.2 [klein] 4B to the web app")
    parser.add_argument("--port", type=int, default=8000, help="Port (must match vite.config.ts)")
    parser.add_argument("--size", type=int, default=512, help="Square output size in px (smaller is faster)")
    args = parser.parse_args()

    device = pick_device()
    dtype = torch.float32 if device == "cpu" else torch.bfloat16
    print(f"Loading {MODEL_ID} on {device}...")
    pipe = Flux2KleinPipeline.from_pretrained(MODEL_ID, dtype=dtype).to(device)

    server = HTTPServer(("127.0.0.1", args.port), make_handler(pipe, device, args.size))
    print(f"Serving on http://127.0.0.1:{args.port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
