#!/usr/bin/env python3
"""Recolor Part 1 Genin Naruto (`naruto_kid`) dark navy/charcoal cloth back to
authentic Naruto Part 1 bright royal blue across all 48 frames.

Updates:
  - work/team8_anim/atlas48/naruto_kid.webp        (1280x864, 8x6 cells of 160x144, WebP q=88)
  - work/team8_anim/atlas48_single/naruto_kid.webp (768x516,  8x6 cells of 96x86,   WebP q=78)
  - work/team8_anim/portraits48/naruto_kid.webp    (96x96 from cell 0,              WebP q=82)

Idempotent: already-vivid royal blue pixels (S >= 0.62 or V >= 0.52) have zero
mask weight, so re-running this script does not over-brighten or shift colors.
"""
from __future__ import annotations

import argparse
import colorsys
import sys
from pathlib import Path
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
TEAM8 = HERE.parent
ATLAS48_PATH = TEAM8 / 'atlas48' / 'naruto_kid.webp'
ATLAS48_SINGLE_PATH = TEAM8 / 'atlas48_single' / 'naruto_kid.webp'
PORTRAIT_PATH = TEAM8 / 'portraits48' / 'naruto_kid.webp'

COLS, ROWS = 8, 6
HD_CW, HD_CH = 160, 144
SINGLE_CW, SINGLE_CH = 96, 86
PORTRAIT_SIZE = 96

# Import extract_portrait from sibling tool so portrait framing matches 100%
sys.path.insert(0, str(HERE))
from extract_portraits48 import extract_portrait  # noqa: E402


def _smoothstep(edge0: float, edge1: float, x: float) -> float:
    if edge1 == edge0:
        return 1.0 if x >= edge1 else 0.0
    t = (x - edge0) / (edge1 - edge0)
    if t <= 0.0:
        return 0.0
    if t >= 1.0:
        return 1.0
    return t * t * (3.0 - 2.0 * t)


def recolor_pixel(r: int, g: int, b: int, a: int) -> tuple[int, int, int, int, bool]:
    """Recolor a single RGBA pixel if it belongs to dark slate-blue cloth.

    Returns (new_r, new_g, new_b, a, changed).
    """
    if a < 16:
        return r, g, b, a, False

    # Require genuine blue channel dominance to exclude neutral greys,
    # white collar, silver headband plate, smoke, skin, hair, and orange cloth.
    br_diff = b - r
    bg_diff = b - g
    if br_diff <= 2 or bg_diff <= 1:
        return r, g, b, a, False

    rf, gf, bf = r / 255.0, g / 255.0, b / 255.0
    h, s, v = colorsys.rgb_to_hsv(rf, gf, bf)
    hd = h * 360.0

    # Strict HSV window for dark slate-blue / navy cloth:
    # - Excludes pure black outlines (v < 0.135)
    # - Excludes white/silver/bright cyan Rasengan & slash highlights (v > 0.52)
    # - Excludes neutral greys (s < 0.07) and already-vivid blues (s > 0.62)
    # - Excludes cyan/greenish tints (hd < 195) and magenta/purple (hd > 278)
    if v <= 0.135 or v >= 0.52:
        return r, g, b, a, False
    if s <= 0.07 or s >= 0.62:
        return r, g, b, a, False
    if hd <= 195.0 or hd >= 278.0:
        return r, g, b, a, False

    # Smooth mask weights for seamless anti-aliased transitions
    w_v_lo = _smoothstep(0.135, 0.185, v)
    w_v_hi = 1.0 - _smoothstep(0.45, 0.52, v)
    w_s_lo = _smoothstep(0.07, 0.135, s)
    w_s_hi = 1.0 - _smoothstep(0.48, 0.62, s)
    w_h_lo = _smoothstep(195.0, 208.0, hd)
    w_h_hi = 1.0 - _smoothstep(266.0, 278.0, hd)
    w_b = _smoothstep(2.0, 6.0, float(br_diff))

    w = w_v_lo * w_v_hi * w_s_lo * w_s_hi * w_h_lo * w_h_hi * w_b
    if w <= 0.01:
        return r, g, b, a, False

    # Normalized luminance position within the dark cloth shading range [0.15, 0.43]
    # Preserves hand-painted folds, shadows, and highlights:
    #   t=0.0 (shadow)    -> ~#1e3a8a / #1d4ed8 (H=225, S=0.79, V=0.54)
    #   t=0.5 (midtone)   -> ~#2563eb / #2e72e8 (H=220, S=0.83, V=0.88)
    #   t=1.0 (highlight) -> ~#3b82f6 / #4f95ff (H=216, S=0.71, V=0.98)
    t = max(0.0, min(1.0, (v - 0.15) / 0.28))
    nh = (225.0 - 9.0 * t) / 360.0
    if t < 0.5:
        ns = 0.78 + 0.06 * (t / 0.5)
    else:
        ns = 0.84 - 0.12 * ((t - 0.5) / 0.5)
    nv = 0.50 + 0.48 * (t ** 0.72)

    nr, ng, nb = colorsys.hsv_to_rgb(nh, ns, nv)
    out_r = int(round(r * (1.0 - w) + nr * 255.0 * w))
    out_g = int(round(g * (1.0 - w) + ng * 255.0 * w))
    out_b = int(round(b * (1.0 - w) + nb * 255.0 * w))

    out_r = max(0, min(255, out_r))
    out_g = max(0, min(255, out_g))
    out_b = max(0, min(255, out_b))
    return out_r, out_g, out_b, a, (out_r != r or out_g != g or out_b != b)


def recolor_atlas(src_im: Image.Image) -> tuple[Image.Image, int]:
    """Return (recolored_RGBA_image, changed_pixel_count)."""
    im = src_im.convert('RGBA')
    w, h = im.size
    out = Image.new('RGBA', (w, h))
    src_px = im.load()
    dst_px = out.load()

    changed = 0
    for y in range(h):
        for x in range(w):
            r, g, b, a = src_px[x, y]
            nr, ng, nb, na, chg = recolor_pixel(r, g, b, a)
            dst_px[x, y] = (nr, ng, nb, na)
            if chg:
                changed += 1
    return out, changed


def build_single_atlas(hd_atlas: Image.Image) -> Image.Image:
    """Downsample each 160x144 cell individually to 96x86 (LANCZOS) so zero cross-cell bleed occurs."""
    single = Image.new('RGBA', (COLS * SINGLE_CW, ROWS * SINGLE_CH), (0, 0, 0, 0))
    for r in range(ROWS):
        for c in range(COLS):
            cell = hd_atlas.crop((c * HD_CW, r * HD_CH, (c + 1) * HD_CW, (r + 1) * HD_CH))
            cell_s = cell.resize((SINGLE_CW, SINGLE_CH), Image.Resampling.LANCZOS)
            single.paste(cell_s, (c * SINGLE_CW, r * SINGLE_CH))
    return single


def make_before_after(
    before_atlas: Image.Image,
    after_atlas: Image.Image,
    before_port: Image.Image,
    after_port: Image.Image,
    out_path: Path,
) -> None:
    """Create high-magnification Before vs After comparison sheet."""
    samples = [
        (0, 0, 'Cell 0: Idle'),
        (0, 4, 'Cell 4: Run'),
        (2, 0, 'Cell 16: Punch'),
        (2, 2, 'Cell 18: Kunai Slash'),
        (4, 4, 'Cell 36: Rasengan'),
        (5, 1, 'Cell 41: Kyuubi'),
    ]
    scale = 2
    tile_w = HD_CW * scale
    tile_h = HD_CH * scale
    label_h = 28
    pad = 12
    n_cols = len(samples) + 1  # +1 for 96x96 portrait (scaled 3x -> 288x288)

    canvas_w = pad + n_cols * (tile_w + pad)
    canvas_h = label_h + 2 * (tile_h + label_h + pad) + pad
    canvas = Image.new('RGBA', (canvas_w, canvas_h), (28, 32, 42, 255))
    draw = ImageDraw.Draw(canvas)

    def draw_tile(img: Image.Image, col_idx: int, row_idx: int, title: str, bg=(58, 66, 82, 255)):
        ox = pad + col_idx * (tile_w + pad)
        oy = pad + row_idx * (tile_h + label_h + pad)
        draw.text((ox + 4, oy + 4), title, fill=(235, 240, 250, 255))
        box = Image.new('RGBA', (tile_w, tile_h), bg)
        # Center image inside tile
        ix = (tile_w - img.width) // 2
        iy = (tile_h - img.height) // 2
        box.alpha_composite(img, (ix, iy))
        canvas.paste(box, (ox, oy + label_h))

    for i, (r, c, name) in enumerate(samples):
        cb = before_atlas.crop((c * HD_CW, r * HD_CH, (c + 1) * HD_CW, (r + 1) * HD_CH))
        ca = after_atlas.crop((c * HD_CW, r * HD_CH, (c + 1) * HD_CW, (r + 1) * HD_CH))
        draw_tile(cb.resize((tile_w, tile_h), Image.Resampling.NEAREST), i, 0, f'BEFORE | {name}')
        draw_tile(ca.resize((tile_w, tile_h), Image.Resampling.NEAREST), i, 1, f'AFTER  | {name}')

    # Portrait 96x96 scaled 3x (288x288)
    pb_big = before_port.convert('RGBA').resize((PORTRAIT_SIZE * 3, PORTRAIT_SIZE * 3), Image.Resampling.NEAREST)
    pa_big = after_port.convert('RGBA').resize((PORTRAIT_SIZE * 3, PORTRAIT_SIZE * 3), Image.Resampling.NEAREST)
    draw_tile(pb_big, len(samples), 0, 'BEFORE | Portrait 96x96 (3x)', bg=(71, 94, 128, 255))
    draw_tile(pa_big, len(samples), 1, 'AFTER  | Portrait 96x96 (3x)', bg=(71, 94, 128, 255))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, 'PNG')


def main() -> None:
    ap = argparse.ArgumentParser(description='Fix naruto_kid shoulder/sleeve blue color across all 48 frames.')
    ap.add_argument('--src', type=Path, default=ATLAS48_PATH, help='Source 1280x864 atlas48 WebP')
    ap.add_argument('--before-after', type=Path, default=None, help='Optional PNG path for Before vs After comparison')
    ap.add_argument('--dry-run', action='store_true', help='Do not overwrite repo WebP assets')
    args = ap.parse_args()

    before_atlas = Image.open(args.src).convert('RGBA')
    assert before_atlas.size == (COLS * HD_CW, ROWS * HD_CH), f'Unexpected atlas size: {before_atlas.size}'
    before_port = Image.open(PORTRAIT_PATH).convert('RGBA') if PORTRAIT_PATH.exists() else extract_portrait(
        before_atlas.crop((0, 0, HD_CW, HD_CH)), PORTRAIT_SIZE
    )

    after_atlas, changed = recolor_atlas(before_atlas)
    after_single = build_single_atlas(after_atlas)
    after_port = extract_portrait(after_atlas.crop((0, 0, HD_CW, HD_CH)), PORTRAIT_SIZE)

    print(f'Recolored {changed} pixels in {args.src.name} ({after_atlas.size[0]}x{after_atlas.size[1]})')

    if not args.dry_run:
        ATLAS48_PATH.parent.mkdir(parents=True, exist_ok=True)
        ATLAS48_SINGLE_PATH.parent.mkdir(parents=True, exist_ok=True)
        PORTRAIT_PATH.parent.mkdir(parents=True, exist_ok=True)

        after_atlas.save(ATLAS48_PATH, format='WEBP', quality=88, method=6)
        after_single.save(ATLAS48_SINGLE_PATH, format='WEBP', quality=78, method=6)
        after_port.save(PORTRAIT_PATH, format='WEBP', quality=82, method=6)

        print(f'Wrote {ATLAS48_PATH} ({after_atlas.size}, {ATLAS48_PATH.stat().st_size} bytes)')
        print(f'Wrote {ATLAS48_SINGLE_PATH} ({after_single.size}, {ATLAS48_SINGLE_PATH.stat().st_size} bytes)')
        print(f'Wrote {PORTRAIT_PATH} ({after_port.size}, {PORTRAIT_PATH.stat().st_size} bytes)')

    if args.before_after:
        make_before_after(before_atlas, after_atlas, before_port, after_port, args.before_after)
        print(f'Wrote comparison sheet -> {args.before_after}')


if __name__ == '__main__':
    main()
