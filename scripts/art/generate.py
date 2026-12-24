"""Generates the game's illustrations with FLUX.2 [klein] 4B (Apache 2.0) on the CPU.

    pip install torch diffusers transformers accelerate pillow
    huggingface-cli download black-forest-labs/FLUX.2-klein-4B --local-dir <model>
    python scripts/art/generate.py <model> [KEY ...]      # no keys: everything that is still missing
    SEED=11 python scripts/art/generate.py <model> DAW-04 # another take of one image (delete the old one first)

Prompts, sizes and order live in prompts.py. PNG originals go to scripts/art/out (git-ignored); the cropped webp
files the game uses go to frontend/public/art. About 12 GB of RAM and one minute per image on 4 cores.
"""
import gc
import os
import sys
import time
from pathlib import Path

import torch
from diffusers import Flux2KleinPipeline
from PIL import Image, ImageOps

from focus import token_box
from prompts import ORDER, P, size

HERE = Path(__file__).parent
OUT = HERE / 'out'
ART = HERE.parents[1] / 'frontend' / 'public' / 'art'
CARD_PREFIXES = ('DAW', 'TID', 'DSK', 'EMB', 'WLD', 'LND', 'SKR')
SEED = int(os.environ.get('SEED', '7'))


def trim(im: Image.Image) -> Image.Image:
    """Cuts the margin where the painted card has its own rounded corners."""
    w, h = im.size
    return im.crop((int(w * 0.028), int(h * 0.028), w - int(w * 0.028), h - int(h * 0.028))).resize((500, 700), Image.LANCZOS)


def export(key: str) -> None:
    """Crop the corner where the model may paint a fake signature, then save webp (plus a thumbnail and a token portrait for cards)."""
    im = Image.open(OUT / f'{key}.png').convert('RGB')
    w, h = im.size
    if key.startswith('bg-'):
        im = im.crop((0, 0, w, int(h * 0.92)))
    elif key == 'card-back':
        im = trim(im)  # five colors in its star: it cannot be mirrored
    elif key.startswith('back-'):
        # Mirror the left half: a card back has to look the same from both sides
        w -= w % 2
        half = im.crop((0, 0, w // 2, h))
        im = im.crop((0, 0, w, h))
        im.paste(ImageOps.mirror(half), (w // 2, 0))
        im = trim(im)
    elif not key.startswith('ter-'):
        im = im.crop((0, 0, int(w * 0.94), int(h * 0.915)))
    is_card = key.startswith(CARD_PREFIXES)
    folder = ART / ('cards' if is_card else 'ui')
    folder.mkdir(parents=True, exist_ok=True)
    im.save(folder / f'{key}.webp', quality=84, method=6)
    if is_card:
        for sub in ('thumbs', 'tokens'):
            (ART / sub).mkdir(parents=True, exist_ok=True)
        if not key.startswith('LND') and '-S' not in key:
            im.crop(token_box(key, *im.size)).resize((256, 256), Image.LANCZOS).save(ART / 'tokens' / f'{key}.webp', quality=82, method=6)
        im.thumbnail((300, 600))
        im.save(ART / 'thumbs' / f'{key}.webp', quality=80, method=6)


def main() -> None:
    model, keys = sys.argv[1], sys.argv[2:] or ORDER
    OUT.mkdir(exist_ok=True)
    todo = [k for k in keys if not (OUT / f'{k}.png').exists()]
    # The text encoder and the transformer do not fit in memory together: encode everything first.
    pipe = Flux2KleinPipeline.from_pretrained(model, transformer=None, vae=None, torch_dtype=torch.bfloat16)
    embeds = {}
    with torch.inference_mode():
        for k in todo:
            embeds[k] = pipe.encode_prompt(P[k], device='cpu')[0].clone()
    del pipe
    gc.collect()
    pipe = Flux2KleinPipeline.from_pretrained(model, text_encoder=None, tokenizer=None, torch_dtype=torch.bfloat16)
    for k in todo:
        start = time.time()
        width, height = size(k)
        with torch.inference_mode():
            image = pipe(prompt_embeds=embeds[k], width=width, height=height, num_inference_steps=4, guidance_scale=1.0, generator=torch.Generator().manual_seed(SEED)).images[0]
        image.save(OUT / f'{k}.png')
        export(k)
        print(k, f'{time.time() - start:.0f}s', flush=True)


if __name__ == '__main__':
    main()
