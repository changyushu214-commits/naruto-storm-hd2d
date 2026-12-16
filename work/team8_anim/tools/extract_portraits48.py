#!/usr/bin/env python3
"""Extract crisp 96x96 HD face/upper-body RGBA portraits for all 48-frame forms.

Reads cell 0 (top-left 160x144 cell) of each `work/team8_anim/atlas48/<id>.webp`,
locates the character's head/upper-body bounding box, crops a well-framed square
around the head & upper shoulders with headroom, and saves a compact 96x96 RGBA
WebP to `work/team8_anim/portraits48/<id>.webp`.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
TEAM8 = HERE.parent
ATLAS48_DIR = TEAM8 / 'atlas48'
OUT_DIR = TEAM8 / 'portraits48'
PORTRAIT_SIZE = 96
ALPHA_THRESH = 24


def alpha_bbox(im: Image.Image, thresh: int = ALPHA_THRESH) -> tuple[int, int, int, int] | None:
    alpha = im.getchannel('A')
    mask = alpha.point(lambda a: 255 if a >= thresh else 0)
    return mask.getbbox()


def head_center_x(cell: Image.Image, bbox: tuple[int, int, int, int]) -> tuple[float, int]:
    """Return (alpha-weighted center X, width) of the character's head/upper-torso band."""
    x0, y0, x1, y1 = bbox
    body_h = max(1, y1 - y0)
    band_y1 = min(y1, y0 + max(12, int(round(body_h * 0.38))))
    band = cell.crop((x0, y0, x1, band_y1))
    a_band = band.getchannel('A')
    w, h = a_band.size
    px = a_band.load()

    sum_w = 0.0
    sum_x = 0.0
    min_x = w
    max_x = 0
    for y in range(h):
        for x in range(w):
            a = px[x, y]
            if a >= ALPHA_THRESH:
                sum_w += a
                sum_x += a * (x + 0.5)
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
    if sum_w <= 0:
        return (x0 + x1) * 0.5, max(1, x1 - x0)
    cx = x0 + (sum_x / sum_w)
    hw = max(1, max_x - min_x + 1)
    return cx, hw


def extract_portrait(cell: Image.Image, size: int = PORTRAIT_SIZE) -> Image.Image:
    cell = cell.convert('RGBA')
    cw, ch = cell.size
    bbox = alpha_bbox(cell) or cell.getbbox()
    if not bbox:
        return Image.new('RGBA', (size, size), (0, 0, 0, 0))

    x0, y0, x1, y1 = bbox
    body_h = max(1, y1 - y0)
    cx, head_w = head_center_x(cell, bbox)

    # Frame head + upper shoulders: top ~62% of body height, with slight headroom
    pad_top = max(4, int(round(body_h * 0.07)))
    side = int(round(body_h * 0.62))
    # Ensure wide hair/headgear/hats are never clipped horizontally
    side = max(side, int(round(head_w * 1.16)))
    # Clamp side to a sensible range so small crouched chars stay well-proportioned
    side = max(52, min(side, int(round(body_h * 0.78)), min(cw, ch)))

    crop_top = int(round(y0 - pad_top))
    crop_left = int(round(cx - side * 0.5))

    # Build a clean transparent square canvas to avoid edge distortion/clipping
    square = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    src_x0 = max(0, crop_left)
    src_y0 = max(0, crop_top)
    src_x1 = min(cw, crop_left + side)
    src_y1 = min(ch, crop_top + side)
    if src_x1 > src_x0 and src_y1 > src_y0:
        patch = cell.crop((src_x0, src_y0, src_x1, src_y1))
        square.paste(patch, (src_x0 - crop_left, src_y0 - crop_top))

    return square.resize((size, size), Image.LANCZOS)


def make_contact_sheet(ids: list[str], out_path: Path, cols: int = 4) -> None:
    rows = (len(ids) + cols - 1) // cols
    cell = PORTRAIT_SIZE + 16
    sheet = Image.new('RGBA', (cols * cell, rows * cell), (22, 30, 46, 255))
    # Draw subtle arcade blue-gray tile backdrop behind each portrait to preview select grid look
    for idx, fid in enumerate(ids):
        p = OUT_DIR / f'{fid}.webp'
        if not p.exists():
            continue
        r, c = divmod(idx, cols)
        ox, oy = c * cell + 8, r * cell + 8
        bg = Image.new('RGBA', (PORTRAIT_SIZE, PORTRAIT_SIZE), (71, 94, 128, 255))
        port = Image.open(p).convert('RGBA')
        bg.alpha_composite(port)
        sheet.paste(bg, (ox, oy))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, 'PNG')


def main() -> None:
    ap = argparse.ArgumentParser(description='Extract 96x96 HD portraits from atlas48 cell 0.')
    ap.add_argument('--quality', type=int, default=82, help='WebP quality (default: 82)')
    ap.add_argument('--contact-sheet', type=Path, default=None, help='Optional PNG contact sheet output path')
    ap.add_argument('--sample', type=str, default='', help='Comma-separated form IDs for contact sheet')
    args = ap.parse_args()

    manifest_path = ATLAS48_DIR / 'manifest.json'
    cw, ch = 160, 144
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding='utf8'))
        cw, ch = manifest.get('cell', [160, 144])

    webp_files = sorted(ATLAS48_DIR.glob('*.webp'))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    total_bytes = 0
    extracted = 0

    for src in webp_files:
        fid = src.stem
        with Image.open(src) as im:
            cell0 = im.crop((0, 0, cw, ch)).convert('RGBA')
        port = extract_portrait(cell0, PORTRAIT_SIZE)
        dst = OUT_DIR / f'{fid}.webp'
        port.save(dst, 'WEBP', quality=args.quality, method=6)
        total_bytes += dst.stat().st_size
        extracted += 1

    print(f'Extracted {extracted}/{len(webp_files)} portraits ({PORTRAIT_SIZE}x{PORTRAIT_SIZE} RGBA WebP q={args.quality}) '
          f'-> {OUT_DIR} (total {total_bytes / 1024:.1f} KB, avg {total_bytes / max(1, extracted) / 1024:.2f} KB)')

    if args.contact_sheet:
        if args.sample.strip():
            sample = [s.strip() for s in args.sample.split(',') if s.strip()]
        else:
            sample = [
                'hokage_naruto', 'tsunade', 'itachi', 'tobirama',
                'sasuke', 'kakashi', 'naruto_kid', 'madara',
                'onoki', 'kisame', 'kiba', 'cm2_sasuke',
                'sixpaths_naruto', 'shikamaru', 'guy_gate8', 'kaguya',
            ]
        make_contact_sheet(sample, args.contact_sheet)
        print(f'Wrote contact sheet -> {args.contact_sheet}')


if __name__ == '__main__':
    main()
