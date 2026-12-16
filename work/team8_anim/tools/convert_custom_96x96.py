#!/usr/bin/env python3
"""Convert a user-provided custom sprite sheet (8-cell strip, 2x4/4x2 grid, or folder of 8 PNGs)
into a crisp 768x96 RGBA sprite strip (8 cells x 96x96, feet aligned, horizontally centered)
and register it in work/hd2d_sprites/batch_custom.json.

Usage:
  python3 convert_custom_96x96.py <char_id> <input_image_or_dir> \
      [--flip] [--bg auto|white|black|green|none] [--layout auto|1x8|4x2|2x4|8x1] \
      [--out PATH] [--dry-run] [--apply]
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import os
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

TOOLS_DIR = Path(__file__).resolve().parent
REPO = TOOLS_DIR.parent.parent.parent
BATCH_CUSTOM = REPO / 'work' / 'hd2d_sprites' / 'batch_custom.json'

CELL_SIZE = 96
NUM_CELLS = 8
IMG_EXTS = {'.png', '.webp', '.jpg', '.jpeg', '.bmp', '.gif'}


def remove_background(img: Image.Image, mode: str = 'auto', tol: int = 28) -> Image.Image:
    """Cleanly remove solid exterior background via border-connected flood fill (preserves interior colors)."""
    arr = np.array(img.convert('RGBA'))
    h, w = arr.shape[:2]
    if mode == 'none' or h == 0 or w == 0:
        return Image.fromarray(arr, 'RGBA')

    alpha = arr[..., 3]
    if mode == 'auto':
        # If the image already has meaningful transparency (>=5% transparent pixels), keep it as-is.
        if (alpha < 200).mean() >= 0.05:
            arr[alpha < 24, 3] = 0
            return Image.fromarray(arr, 'RGBA')
        # Sample 4 corners + border pixels to estimate solid background color
        corners = np.array([arr[0, 0, :3], arr[0, w - 1, :3], arr[h - 1, 0, :3], arr[h - 1, w - 1, :3]], dtype=np.float32)
        bg_rgb = np.median(corners, axis=0)
        # Only strip if at least 3 corners agree with the estimated background color
        if int((np.linalg.norm(corners - bg_rgb, axis=1) <= tol * 1.4).sum()) < 3:
            return Image.fromarray(arr, 'RGBA')
        rgb = arr[..., :3].astype(np.float32)
        candidate = (np.linalg.norm(rgb - bg_rgb, axis=2) <= tol) | (alpha < 24)
    elif mode == 'white':
        rgb = arr[..., :3].astype(np.float32)
        candidate = (np.linalg.norm(rgb - np.array([255.0, 255.0, 255.0]), axis=2) <= tol) | (alpha < 24)
    elif mode == 'black':
        rgb = arr[..., :3].astype(np.float32)
        candidate = (np.linalg.norm(rgb - np.array([0.0, 0.0, 0.0]), axis=2) <= tol) | (alpha < 24)
    elif mode == 'green':
        r, g, b = arr[..., 0].astype(np.int16), arr[..., 1].astype(np.int16), arr[..., 2].astype(np.int16)
        chroma_g = (g > 100) & ((g - r) > max(20, tol)) & ((g - b) > max(20, tol))
        candidate = chroma_g | (alpha < 24)
    else:
        raise ValueError(f'Unknown --bg mode: {mode}')

    # Keep only candidate components touching the image border (flood-fill semantics)
    n_labels, labels = cv2.connectedComponents(candidate.astype(np.uint8), connectivity=4)
    border_labels = set(np.unique(labels[0, :]).tolist())
    border_labels.update(np.unique(labels[h - 1, :]).tolist())
    border_labels.update(np.unique(labels[:, 0]).tolist())
    border_labels.update(np.unique(labels[:, w - 1]).tolist())
    border_labels.discard(0)

    if border_labels:
        bg_mask = np.isin(labels, list(border_labels))
        arr[bg_mask] = 0

    # Strip tiny isolated 1-2px edge speckles
    fg = (arr[..., 3] > 24).astype(np.uint8)
    n_fg, fg_lab, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    for i in range(1, n_fg):
        if stats[i, cv2.CC_STAT_AREA] < 3:
            arr[fg_lab == i] = 0

    return Image.fromarray(arr, 'RGBA')


def detect_layout(w: int, h: int, layout: str) -> tuple[int, int]:
    """Return (cols, rows) for slicing a single sprite sheet into 8 cells."""
    if layout != 'auto':
        mapping = {'1x8': (8, 1), '4x2': (4, 2), '2x4': (2, 4), '8x1': (1, 8)}
        if layout not in mapping:
            raise ValueError(f'Unsupported layout: {layout}')
        return mapping[layout]
    ratio = w / max(1.0, float(h))
    if ratio >= 4.0:
        return (8, 1)
    if ratio >= 1.35:
        return (4, 2)
    if ratio <= 0.25:
        return (1, 8)
    return (2, 4)


def load_cells(src: Path, layout: str, bg_mode: str, tol: int) -> tuple[list[Image.Image], str]:
    """Load and slice input image or directory into 8 RGBA cell images."""
    if src.is_dir():
        files = sorted(p for p in src.iterdir() if p.is_file() and p.suffix.lower() in IMG_EXTS)
        if not files:
            raise FileNotFoundError(f'No image files found in directory: {src}')
        if len(files) > NUM_CELLS:
            print(f'[warn] {src} has {len(files)} images; using first {NUM_CELLS}', file=sys.stderr)
            files = files[:NUM_CELLS]
        cells = [remove_background(Image.open(p).convert('RGBA'), bg_mode, tol) for p in files]
        if len(cells) < NUM_CELLS:
            print(f'[warn] {src} has {len(cells)} images; padding to {NUM_CELLS} with last frame', file=sys.stderr)
            while len(cells) < NUM_CELLS:
                cells.append(cells[-1].copy())
        return cells, f'dir({len(files)} files)'

    if not src.is_file():
        raise FileNotFoundError(f'Input path does not exist: {src}')

    sheet = Image.open(src).convert('RGBA')
    cols, rows = detect_layout(sheet.width, sheet.height, layout)
    cw = sheet.width / cols
    ch = sheet.height / rows
    cells: list[Image.Image] = []
    for r in range(rows):
        for c in range(cols):
            x0, y0 = int(round(c * cw)), int(round(r * ch))
            x1, y1 = int(round((c + 1) * cw)), int(round((r + 1) * ch))
            crop = sheet.crop((x0, y0, x1, y1))
            cells.append(remove_background(crop, bg_mode, tol))
    return cells[:NUM_CELLS], f'{cols}x{rows} ({sheet.width}x{sheet.height})'


def crisp_resize(img: Image.Image, nw: int, nh: int) -> Image.Image:
    """Resize while preserving crisp pixel edges and clean binary-ish alpha."""
    nw, nh = max(1, nw), max(1, nh)
    sw, sh = img.size
    if nw >= sw or nh >= sh or (sw <= CELL_SIZE * 2 and sh <= CELL_SIZE * 2):
        return img.resize((nw, nh), Image.NEAREST)
    # High-res source downscaling: BOX/LANCZOS RGB + crisp alpha threshold to avoid muddy halos
    resized = img.resize((nw, nh), Image.LANCZOS)
    arr = np.array(resized)
    arr[arr[..., 3] < 120] = 0
    arr[arr[..., 3] >= 120, 3] = 255
    return Image.fromarray(arr, 'RGBA')


def assemble_768x96(cells: list[Image.Image], flip: bool = False, margin: int = 4) -> Image.Image:
    """Align feet to y=(96-margin), horizontally center each cell, and pack into 768x96 RGBA."""
    cropped: list[Image.Image | None] = []
    max_h = 1
    for cell in cells:
        if flip:
            cell = cell.transpose(Image.FLIP_LEFT_RIGHT)
        arr = np.array(cell)
        ys, xs = np.where(arr[..., 3] > 24)
        if len(ys) == 0:
            cropped.append(None)
            continue
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        y0, y1 = int(ys.min()), int(ys.max()) + 1
        sub = cell.crop((x0, y0, x1, y1))
        cropped.append(sub)
        max_h = max(max_h, sub.height)

    target_h = CELL_SIZE - 2 * margin
    target_w = CELL_SIZE - 2 * margin
    # Uniform height scale from idle/tallest pose so character height stays consistent across all 8 cells
    base_scale = target_h / float(max_h)
    baseline_y = CELL_SIZE - margin

    strip = Image.new('RGBA', (CELL_SIZE * NUM_CELLS, CELL_SIZE), (0, 0, 0, 0))
    for i, sub in enumerate(cropped):
        if sub is None:
            continue
        s = min(base_scale, target_w / float(max(1, sub.width)), target_h / float(max(1, sub.height)))
        nw = max(1, int(round(sub.width * s)))
        nh = max(1, int(round(sub.height * s)))
        res = crisp_resize(sub, nw, nh)
        px = i * CELL_SIZE + (CELL_SIZE - nw) // 2
        py = max(0, baseline_y - nh)
        strip.paste(res, (px, py), res)

    return strip


def png_data_uri(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.save(buf, format='PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')


def update_batch_custom(char_id: str, uri: str) -> int:
    BATCH_CUSTOM.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(BATCH_CUSTOM.read_text(encoding='utf-8')) if BATCH_CUSTOM.exists() else {}
    data[char_id] = uri
    BATCH_CUSTOM.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')
    return len(data)


def run_pipeline(char_id: str) -> None:
    steps = [
        [sys.executable, str(TOOLS_DIR / 'sprite_process.py'), char_id],
        [sys.executable, str(TOOLS_DIR / 'sprite_masks.py'), char_id],
        [sys.executable, str(TOOLS_DIR / 'build_rig.py'), '--only', char_id],
    ]
    for cmd in steps:
        print('[apply] running:', ' '.join(cmd))
        subprocess.run(cmd, check=True, cwd=str(REPO))


def main() -> int:
    ap = argparse.ArgumentParser(
        description='Convert custom sprite sheet / 8-PNG folder into a 768x96 RGBA strip for ANIM_V12.'
    )
    ap.add_argument('char_id', help='Target form ID (e.g. kakashi_kid, naruto, danzo)')
    ap.add_argument('input', help='Input sprite sheet image or folder of 8 PNGs')
    ap.add_argument('--flip', action='store_true', help='Flip horizontally so sprites face right')
    ap.add_argument('--bg', default='auto', choices=['auto', 'white', 'black', 'green', 'none'],
                    help='Background removal mode (default: auto)')
    ap.add_argument('--layout', default='auto', choices=['auto', '1x8', '4x2', '2x4', '8x1'],
                    help='Sheet grid layout for single-image inputs (default: auto)')
    ap.add_argument('--margin', type=int, default=4, help='Padding around 96x96 cell edges (default: 4)')
    ap.add_argument('--tol', type=int, default=28, help='Background color tolerance 0-255 (default: 28)')
    ap.add_argument('--out', default='', help='Optional path to also write the 768x96 RGBA PNG')
    ap.add_argument('--dry-run', action='store_true', help='Convert and report stats without modifying batch_custom.json')
    ap.add_argument('--apply', action='store_true',
                    help='After writing batch_custom.json, re-run sprite_process.py, sprite_masks.py, and build_rig.py')
    args = ap.parse_args()

    cells, desc = load_cells(Path(args.input), args.layout, args.bg, args.tol)
    strip = assemble_768x96(cells, flip=args.flip, margin=args.margin)
    uri = png_data_uri(strip)

    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        strip.save(out_path, format='PNG', optimize=True)
        print(f'[convert] wrote PNG -> {out_path} ({strip.width}x{strip.height})')

    non_empty = sum(1 for i in range(NUM_CELLS) if np.array(strip.crop((i * CELL_SIZE, 0, (i + 1) * CELL_SIZE, CELL_SIZE)))[..., 3].max() > 0)
    print(f'[convert] char_id={args.char_id} src={desc} bg={args.bg} flip={args.flip} '
          f'out={strip.width}x{strip.height} cells={non_empty}/{NUM_CELLS} uri_bytes={len(uri)}')

    if args.dry_run:
        print('[convert] --dry-run set; skipped writing batch_custom.json and --apply')
        return 0

    total = update_batch_custom(args.char_id, uri)
    print(f'[convert] updated {BATCH_CUSTOM} ({total} custom entries)')

    if args.apply:
        run_pipeline(args.char_id)
        print(f'[apply] DONE for {args.char_id}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
