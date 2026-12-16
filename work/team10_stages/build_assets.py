#!/usr/bin/env python3
"""Upscale src/<id>.jpg (1344x756 generated originals) -> assets/hd/<id>.webp (1920x1080)
and assets/lite/<id>.webp (1280x720, smaller, for the single-file fallback)."""
import os, glob
from PIL import Image, ImageFilter
H = os.path.dirname(os.path.abspath(__file__))
IDS = 'forest_death hokage_rock myoboku uchiha_shrine naruto_bridge suna_arena otsutsuki moon godtree cloud bridge war chunin ice rain konoha valley hideout'.split()
for d in ('hd', 'lite'):
    os.makedirs(f'{H}/assets/{d}', exist_ok=True)
for i in IDS:
    im = Image.open(f'{H}/src/{i}.jpg').convert('RGB')
    hd = im.resize((1920, 1080), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.6, percent=70, threshold=2))
    hd.save(f'{H}/assets/hd/{i}.webp', quality=84, method=6)
    lite = im.resize((1280, 720), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.2, percent=55, threshold=2))
    lite.save(f'{H}/assets/lite/{i}.webp', quality=66, method=6)
    print(i, os.path.getsize(f'{H}/assets/hd/{i}.webp') // 1024, 'KB hd',
          os.path.getsize(f'{H}/assets/lite/{i}.webp') // 1024, 'KB lite')
