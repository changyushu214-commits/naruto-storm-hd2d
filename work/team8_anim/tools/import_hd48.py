#!/usr/bin/env python3
"""work/team8_anim/tools/import_hd48.py — v13 48-Frame HD-2D Atlas Converter.

Converts:
  1) 48-frame 8x6 white-bg JPEG sheets (`sheet_<id>_<ts>.jpg`, 1344x756) into:
     - Pages HD WebP:  work/team8_anim/atlas48/<id>.webp         (1280x864, cell 160x144, baseline 136, q=88)
     - Single WebP:    work/team8_anim/atlas48_single/<id>.webp  (768x516,  cell 96x86,   baseline 81,  q=78)
     - Manifests:      atlas48/manifest.json & atlas48_single/manifest.json
       (or partial manifest via --out-manifest for parallel Wave 2 workers, merged via --merge)
  2) 8-frame 4x2 chroma-key JPEG sheets (`<id>_sheet_raw_<ts>.jpg`, 1344x756, auto-detects green/magenta/cyan):
     - Upgraded HD sprites:   work/team13_v124_roster/assets/sprites/<id>.webp   (768x96 RGBA)
     - Upgraded HD portraits: work/team13_v124_roster/assets/portraits/<id>.webp (64x64)
  3) Standalone HD VFX PNGs from sheet_hokage_naruto (cell 46 smoke, cell 47 wood log):
     - work/team9_vfx/hd_parts/smoke_hd.png
     - work/team9_vfx/hd_parts/log_hd.png

Usage examples:
  # Wave 1 (16 priority forms + 7 chroma-key Danzo/Assists + smoke/log VFX + QA sheets)
  python3 import_hd48.py --forms wave1 --green --vfx --qa-dir /tmp/hd48_qa

  # Wave 2A / 2B (parallel workers, separate partial manifests)
  python3 import_hd48.py --forms asuma,boruto,... --out-manifest work/team8_anim/atlas48/part_a.json
  python3 import_hd48.py --forms neji_kid,obito,... --out-manifest work/team8_anim/atlas48/part_b.json

  # Merge all partial manifests into atlas48/manifest.json & atlas48_single/manifest.json
  python3 import_hd48.py --merge
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import re
import sys
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_IN_DIR = Path('/tmp/naruto_draw_in/extracted/naruto draw')
ATLAS48_DIR = REPO_ROOT / 'work' / 'team8_anim' / 'atlas48'
ATLAS48_SINGLE_DIR = REPO_ROOT / 'work' / 'team8_anim' / 'atlas48_single'
V124_ASSETS_DIR = REPO_ROOT / 'work' / 'team13_v124_roster' / 'assets'
VFX_HD_DIR = REPO_ROOT / 'work' / 'team9_vfx' / 'hd_parts'

COLS = 8
ROWS = 6
CELL_W, CELL_H = 160, 144
BASELINE = 136
SINGLE_W, SINGLE_H = 96, 86
SINGLE_BASELINE = 81

WAVE1_FORMS = [
    'naruto', 'hokage_naruto', 'naruto_kid', 'kcm_naruto',
    'sasuke', 'sasuke_kid', 'adult_sasuke', 'itachi',
    'edo_itachi', 'kakashi', 'dms_kakashi', 'tsunade',
    'tobirama', 'madara', 'minato', 'sakura',
]

GREEN_FORMS = [
    'danzo', 'danzo_izanagi', 'iruka', 'kurenai', 'anko', 'karin', 'jugo',
]

# Aerial frames (rise, flip/airdash, fall) & VFX frames are centered vertically rather than foot-grounded.
AERIAL_CELLS = {9, 10, 11}
VFX_CELLS = {46, 47}


def _find_sheet_path(in_dir: Path, char_id: str, green: bool = False) -> Optional[Path]:
    if green:
        pat = str(in_dir / f'{char_id}_sheet_raw_*.jpg')
        rx = re.compile(rf'^{re.escape(char_id)}_sheet_raw_\d+\.jpg$')
        matches = [Path(p) for p in sorted(glob.glob(pat)) if rx.match(os.path.basename(p))]
        if matches:
            return matches[-1]
        direct = in_dir / f'{char_id}.jpg'
        return direct if direct.exists() else None
    pat = str(in_dir / f'sheet_{char_id}_*.jpg')
    rx = re.compile(rf'^sheet_{re.escape(char_id)}_\d+\.jpg$')
    matches = [Path(p) for p in sorted(glob.glob(pat)) if rx.match(os.path.basename(p))]
    if matches:
        return matches[-1]
    direct = in_dir / f'{char_id}.jpg'
    return direct if direct.exists() else None


def _list_all_48_ids(in_dir: Path) -> List[str]:
    seen = set()
    ids = []
    rx = re.compile(r'^sheet_(.+)_\d+\.jpg$')
    for p in sorted(in_dir.glob('sheet_*.jpg')):
        m = rx.match(p.name)
        if m and m.group(1) not in seen:
            seen.add(m.group(1))
            ids.append(m.group(1))
    for p in sorted(in_dir.glob('*.jpg')):
        if p.name.startswith('sheet_') or '_sheet_raw_' in p.name:
            continue
        cid = p.stem
        if cid not in seen:
            seen.add(cid)
            ids.append(cid)
    return ids


def remove_white_bg_floodfill(rgb: np.ndarray) -> np.ndarray:
    """Exterior-only flood-fill white background removal + 2-pass anti-halo decontamination.

    Guarantees interior white details (Hokage cloak, Tobirama hair, eyes, smoke) inside
    dark/colored outlines remain 100% OPAQUE, while eliminating JPEG white edge halos.
    """
    h, w, _ = rgb.shape
    r = rgb[:, :, 0].astype(np.int16)
    g = rgb[:, :, 1].astype(np.int16)
    b = rgb[:, :, 2].astype(np.int16)
    maxc = np.maximum(np.maximum(r, g), b)
    minc = np.minimum(np.minimum(r, g), b)
    sat = maxc - minc

    # Candidate white background pixels
    is_white = (minc > 232) & (sat < 22)

    # Connected components (4-connectivity) on is_white; keep ONLY components touching outer border
    num_labels, labels = cv2.connectedComponents(is_white.astype(np.uint8), connectivity=4)
    border_labels = set()
    border_labels.update(np.unique(labels[0, :]).tolist())
    border_labels.update(np.unique(labels[h - 1, :]).tolist())
    border_labels.update(np.unique(labels[:, 0]).tolist())
    border_labels.update(np.unique(labels[:, w - 1]).tolist())
    border_labels.discard(0)

    if border_labels:
        lut = np.zeros(num_labels, dtype=np.bool_)
        for lbl in border_labels:
            lut[lbl] = True
        bg = lut[labels]
    else:
        bg = np.zeros((h, w), dtype=np.bool_)

    fg = ~bg
    out_rgb = rgb.astype(np.float32).copy()
    alpha = np.where(fg, 255.0, 0.0).astype(np.float32)

    # Pass 1: 1px outer skin of foreground touching background
    kernel3 = np.ones((3, 3), dtype=np.uint8)
    dil_bg = cv2.dilate(bg.astype(np.uint8), kernel3, iterations=1).astype(np.bool_)
    border1 = fg & dil_bg

    lum = 0.299 * r + 0.587 * g + 0.114 * b

    # 1a) Low-saturation bright fringe (JPEG ringing / anti-aliased outline against white)
    fringe_low = border1 & (sat < 36) & (lum > 165)
    if np.any(fringe_low):
        # Smooth alpha falloff from lum=135 (opaque) to lum=234 (transparent)
        a_f = np.clip((234.0 - lum[fringe_low]) / (234.0 - 135.0), 0.0, 1.0)
        # Kill near-white JPEG dust completely
        near_white = (lum[fringe_low] > 224) & (sat[fringe_low] < 24)
        a_f = np.where(near_white, 0.0, a_f)
        alpha[fringe_low] = a_f * 255.0
        # Un-premultiply white halo: C_true = (C_obs - (1 - a)*255) / a
        denom = np.maximum(a_f, 0.28)[:, None]
        c_obs = out_rgb[fringe_low]
        c_true = np.clip((c_obs - (1.0 - a_f[:, None]) * 255.0) / denom, 0.0, 255.0)
        # Slightly darken low-alpha outline fringe so it blends cleanly on dark stages
        out_rgb[fringe_low] = c_true

    # 1b) High-saturation bright fringe (e.g. cyan Rasengan / golden chakra fading into white)
    fringe_col = border1 & (sat >= 36) & (minc > 195)
    if np.any(fringe_col):
        a_f = np.clip((250.0 - minc[fringe_col]) / (250.0 - 180.0), 0.12, 1.0)
        alpha[fringe_col] = a_f * 255.0
        denom = np.maximum(a_f, 0.28)[:, None]
        c_obs = out_rgb[fringe_col]
        out_rgb[fringe_col] = np.clip((c_obs - (1.0 - a_f[:, None]) * 255.0) / denom, 0.0, 255.0)

    # Pass 2: 2nd pixel inward, ONLY where adjacent to now-transparent/semi-transparent pixels
    soft_bg = alpha < 72.0
    dil_soft = cv2.dilate(soft_bg.astype(np.uint8), kernel3, iterations=1).astype(np.bool_)
    border2 = fg & (~border1) & dil_soft
    fringe2 = border2 & (sat < 26) & (lum > 205)
    if np.any(fringe2):
        a_f = np.clip((238.0 - lum[fringe2]) / (238.0 - 170.0), 0.0, 1.0)
        alpha[fringe2] = a_f * 255.0
        denom = np.maximum(a_f, 0.35)[:, None]
        c_obs = out_rgb[fringe2]
        out_rgb[fringe2] = np.clip((c_obs - (1.0 - a_f[:, None]) * 255.0) / denom, 0.0, 255.0)

    # Zero RGB on fully transparent pixels for better WebP compression
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = np.clip(np.round(out_rgb), 0, 255).astype(np.uint8)
    rgba[:, :, 3] = np.clip(np.round(alpha), 0, 255).astype(np.uint8)
    rgba[rgba[:, :, 3] == 0] = 0
    return rgba


def remove_chromakey_bg(rgb: np.ndarray) -> Tuple[np.ndarray, str]:
    """Auto-detects green (#00ff00), magenta (#ff00ff), or cyan (#00ffff) chroma-key bg.

    Performs exterior flood-fill + extreme-neon interior gap removal + 2px spill suppression.
    """
    h, w, _ = rgb.shape
    # Sample 4 corners (8x8 patches)
    corners = np.concatenate([
        rgb[:8, :8].reshape(-1, 3),
        rgb[:8, -8:].reshape(-1, 3),
        rgb[-8:, :8].reshape(-1, 3),
        rgb[-8:, -8:].reshape(-1, 3),
    ], axis=0)
    med = np.median(corners, axis=0)
    mr, mg, mb = float(med[0]), float(med[1]), float(med[2])

    r = rgb[:, :, 0].astype(np.int16)
    g = rgb[:, :, 1].astype(np.int16)
    b = rgb[:, :, 2].astype(np.int16)

    if mg > 180 and mr < 80 and mb < 80:
        key_type = 'green'
        key_rgb = np.array([0.0, 255.0, 0.0], dtype=np.float32)
        dom = g - np.maximum(r, b)
        soft_key = (g > 125) & (dom > 42)
        strong_key = (g > 165) & (dom > 78)
    elif mr > 180 and mb > 180 and mg < 80:
        key_type = 'magenta'
        key_rgb = np.array([255.0, 0.0, 255.0], dtype=np.float32)
        dom = np.minimum(r, b) - g
        soft_key = (r > 125) & (b > 125) & (dom > 42)
        strong_key = (r > 165) & (b > 165) & (dom > 78)
    elif mg > 180 and mb > 180 and mr < 80:
        key_type = 'cyan'
        key_rgb = np.array([0.0, 255.0, 255.0], dtype=np.float32)
        dom = np.minimum(g, b) - r
        soft_key = (g > 125) & (b > 125) & (dom > 42)
        strong_key = (g > 165) & (b > 165) & (dom > 78)
    else:
        # Fallback: white bg
        return remove_white_bg_floodfill(rgb), 'white'

    # Exterior flood-fill on soft_key
    num_labels, labels = cv2.connectedComponents(soft_key.astype(np.uint8), connectivity=4)
    border_labels = set()
    border_labels.update(np.unique(labels[0, :]).tolist())
    border_labels.update(np.unique(labels[h - 1, :]).tolist())
    border_labels.update(np.unique(labels[:, 0]).tolist())
    border_labels.update(np.unique(labels[:, w - 1]).tolist())
    border_labels.discard(0)

    lut = np.zeros(num_labels, dtype=np.bool_)
    for lbl in border_labels:
        lut[lbl] = True
    bg_ext = lut[labels]

    # Also remove enclosed pure-neon background gaps (e.g. between legs / under arm / inside guard arc)
    bg = bg_ext.copy()
    if np.any(strong_key & (~bg_ext)):
        hole_labels = np.unique(labels[strong_key & (~bg_ext)])
        for lbl in hole_labels:
            if lbl == 0:
                continue
            comp_strong = int(np.sum((labels == lbl) & strong_key))
            if comp_strong >= 2:
                bg |= (labels == lbl)

    fg = ~bg
    out_rgb = rgb.astype(np.float32).copy()
    alpha = np.where(fg, 255.0, 0.0).astype(np.float32)

    # 2px border spill suppression + fringe alpha unblending
    kernel3 = np.ones((3, 3), dtype=np.uint8)
    dil_bg1 = cv2.dilate(bg.astype(np.uint8), kernel3, iterations=1).astype(np.bool_)
    dil_bg2 = cv2.dilate(bg.astype(np.uint8), kernel3, iterations=2).astype(np.bool_)
    border1 = fg & dil_bg1
    border2 = fg & dil_bg2

    # Unblend outer 1px fringe where key dominance is noticeable
    fringe1 = border1 & (dom > 16)
    if np.any(fringe1):
        a_f = np.clip((52.0 - dom[fringe1]) / (52.0 - 12.0), 0.0, 1.0)
        alpha[fringe1] = a_f * 255.0
        denom = np.maximum(a_f, 0.30)[:, None]
        c_obs = out_rgb[fringe1]
        out_rgb[fringe1] = np.clip((c_obs - (1.0 - a_f[:, None]) * key_rgb) / denom, 0.0, 255.0)

    # Despill across 2px border so zero green/magenta/cyan halo remains
    if key_type == 'green':
        sp = border2 & (out_rgb[:, :, 1] > np.maximum(out_rgb[:, :, 0], out_rgb[:, :, 2]) + 6.0)
        if np.any(sp):
            cap = np.maximum(out_rgb[sp, 0], out_rgb[sp, 2]) + 6.0
            out_rgb[sp, 1] = np.minimum(out_rgb[sp, 1], cap)
    elif key_type == 'magenta':
        sp = border2 & (np.minimum(out_rgb[:, :, 0], out_rgb[:, :, 2]) > out_rgb[:, :, 1] + 8.0)
        if np.any(sp):
            # Pull R and B down proportionally toward G+8 while preserving hue balance
            g_val = out_rgb[sp, 1]
            excess = np.minimum(out_rgb[sp, 0], out_rgb[sp, 2]) - (g_val + 8.0)
            out_rgb[sp, 0] = np.clip(out_rgb[sp, 0] - excess, 0.0, 255.0)
            out_rgb[sp, 2] = np.clip(out_rgb[sp, 2] - excess, 0.0, 255.0)
    elif key_type == 'cyan':
        sp = border2 & (np.minimum(out_rgb[:, :, 1], out_rgb[:, :, 2]) > out_rgb[:, :, 0] + 8.0)
        if np.any(sp):
            r_val = out_rgb[sp, 0]
            excess = np.minimum(out_rgb[sp, 1], out_rgb[sp, 2]) - (r_val + 8.0)
            out_rgb[sp, 1] = np.clip(out_rgb[sp, 1] - excess, 0.0, 255.0)
            out_rgb[sp, 2] = np.clip(out_rgb[sp, 2] - excess, 0.0, 255.0)

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, :3] = np.clip(np.round(out_rgb), 0, 255).astype(np.uint8)
    rgba[:, :, 3] = np.clip(np.round(alpha), 0, 255).astype(np.uint8)
    rgba[rgba[:, :, 3] == 0] = 0
    return rgba, key_type


def find_smart_seams(alpha: np.ndarray, cols: int, rows: int, search_y: int = 18, search_x: int = 20) -> Tuple[List[int], List[List[int]]]:
    """Find minimum-ink horizontal row seams and per-row vertical column seams."""
    h, w = alpha.shape
    ink = (alpha > 24).astype(np.int32)

    # Horizontal seams
    row_sum = ink.sum(axis=1)
    y_cuts = [0]
    for r in range(1, rows):
        nom = int(round(r * h / rows))
        lo = max(1, nom - search_y)
        hi = min(h - 1, nom + search_y)
        best_y = nom
        best_score = 10**12
        for y in range(lo, hi + 1):
            # Prefer 0 ink; tiny distance penalty breaks ties toward nominal grid
            score = int(row_sum[y]) * 100 + abs(y - nom)
            if score < best_score:
                best_score = score
                best_y = y
        y_cuts.append(best_y)
    y_cuts.append(h)

    # Per-row vertical seams
    x_cuts_per_row: List[List[int]] = []
    for r in range(rows):
        y0, y1 = y_cuts[r], y_cuts[r + 1]
        col_sum = ink[y0:y1, :].sum(axis=0)
        xs = [0]
        for c in range(1, cols):
            nom = int(round(c * w / cols))
            lo = max(1, nom - search_x)
            hi = min(w - 1, nom + search_x)
            best_x = nom
            best_score = 10**12
            for x in range(lo, hi + 1):
                score = int(col_sum[x]) * 100 + abs(x - nom)
                if score < best_score:
                    best_score = score
                    best_x = x
            xs.append(best_x)
        xs.append(w)
        x_cuts_per_row.append(xs)

    return y_cuts, x_cuts_per_row


def prune_edge_specks(cell_rgba: np.ndarray) -> np.ndarray:
    """Remove tiny (<12px) disconnected stray specks touching the cut edges of a cell."""
    a = cell_rgba[:, :, 3]
    mask = (a > 24).astype(np.uint8)
    num, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    if num <= 2:
        return cell_rgba
    h, w = a.shape
    out = cell_rgba.copy()
    for lbl in range(1, num):
        area = stats[lbl, cv2.CC_STAT_AREA]
        if area >= 12:
            continue
        x = stats[lbl, cv2.CC_STAT_LEFT]
        y = stats[lbl, cv2.CC_STAT_TOP]
        bw = stats[lbl, cv2.CC_STAT_WIDTH]
        bh = stats[lbl, cv2.CC_STAT_HEIGHT]
        if x == 0 or y == 0 or (x + bw) >= w or (y + bh) >= h:
            out[labels == lbl] = 0
    return out


def detect_vfx31(cell31: np.ndarray, cell0: np.ndarray) -> bool:
    """Detect whether frame 31 is a standalone VFX orb (e.g. Rasengan) vs a character pose.

    Heuristic: compare dark-outline / warm-skin pixel density & vertical aspect ratio vs idle cell 0.
    """
    a31 = cell31[:, :, 3] > 40
    if int(a31.sum()) < 80:
        return False
    ys, xs = np.where(a31)
    h31 = int(ys.max() - ys.min() + 1)
    w31 = int(xs.max() - xs.min() + 1)

    # Check skin-like warm pixels (characters almost always have face/hands skin tones)
    r = cell31[:, :, 0][a31].astype(np.int16)
    g = cell31[:, :, 1][a31].astype(np.int16)
    b = cell31[:, :, 2][a31].astype(np.int16)
    skin = (r > 155) & (g > 105) & (g < 225) & (b > 75) & (b < 195) & ((r - b) > 28) & ((r - g) > 8) & ((r - g) < 80)
    skin_ratio = float(skin.mean())

    # Check very dark ink pixels (character outlines / boots / clothes)
    dark = (r < 55) & (g < 55) & (b < 55)
    dark_ratio = float(dark.mean())

    # Compare against idle cell 0
    a0 = cell0[:, :, 3] > 40
    r0 = cell0[:, :, 0][a0].astype(np.int16)
    g0 = cell0[:, :, 1][a0].astype(np.int16)
    b0 = cell0[:, :, 2][a0].astype(np.int16)
    skin0 = (r0 > 155) & (g0 > 105) & (g0 < 225) & (b0 > 75) & (b0 < 195) & ((r0 - b0) > 28) & ((r0 - g0) > 8) & ((r0 - g0) < 80)
    dark0 = (r0 < 55) & (g0 < 55) & (b0 < 55)

    # Standalone orbs (Rasengan, lightning ball, etc.) have almost zero dark ink & zero skin
    if dark_ratio < 0.035 and skin_ratio < 0.015:
        return True
    if dark_ratio < 0.06 and skin_ratio < 0.008 and float(dark0.mean()) > 0.14 and abs(w31 - h31) < 35:
        return True
    return False


def place_cell(
    cell_rgba: np.ndarray,
    dst_w: int,
    dst_h: int,
    baseline: int,
    centered: bool = False,
    pad: int = 2,
) -> Tuple[np.ndarray, int]:
    """Trim cell to tight bbox, scale down ONLY if it exceeds target cell, align to baseline or center."""
    a = cell_rgba[:, :, 3]
    ys, xs = np.where(a > 16)
    out = np.zeros((dst_h, dst_w, 4), dtype=np.uint8)
    if len(ys) == 0:
        return out, 0

    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    crop = cell_rgba[y0:y1, x0:x1]
    ch, cw = crop.shape[:2]

    max_w = dst_w - 2 * pad
    max_h = (dst_h - 2 * pad) if centered else (baseline - pad)
    if ch > max_h or cw > max_w:
        scale = min(max_w / cw, max_h / ch)
        nw = max(1, int(round(cw * scale)))
        nh = max(1, int(round(ch * scale)))
        crop_img = Image.fromarray(crop, mode='RGBA').resize((nw, nh), Image.Resampling.LANCZOS)
        crop = np.array(crop_img)
        ch, cw = nh, nw

    # Horizontal placement: center of tight bbox at dst_w // 2
    dx = (dst_w - cw) // 2
    dx = max(0, min(dst_w - cw, dx))

    if centered:
        dy = (dst_h - ch) // 2
    else:
        dy = baseline - ch
    dy = max(0, min(dst_h - ch, dy))

    out[dy:dy + ch, dx:dx + cw] = crop
    return out, ch


def convert_48_sheet(char_id: str, in_dir: Path, out_hd: Path, out_single: Path) -> Tuple[str, Dict, Dict]:
    """Convert one 48-frame white-bg sheet into HD (1280x864) and Single (768x516) WebPs."""
    src_path = _find_sheet_path(in_dir, char_id, green=False)
    if src_path is None:
        raise FileNotFoundError(f'Missing 48f sheet for {char_id} in {in_dir}')

    rgb = np.array(Image.open(src_path).convert('RGB'))
    rgba = remove_white_bg_floodfill(rgb)
    y_cuts, x_cuts_per_row = find_smart_seams(rgba[:, :, 3], COLS, ROWS)

    # Extract all 48 raw cells
    raw_cells: List[np.ndarray] = []
    for r in range(ROWS):
        y0, y1 = y_cuts[r], y_cuts[r + 1]
        xs = x_cuts_per_row[r]
        for c in range(COLS):
            x0, x1 = xs[c], xs[c + 1]
            cell = prune_edge_specks(rgba[y0:y1, x0:x1])
            raw_cells.append(cell)

    has_vfx31 = detect_vfx31(raw_cells[31], raw_cells[0])
    c45_ok = int((raw_cells[45][:, :, 3] > 24).sum()) > 100 and (not detect_vfx31(raw_cells[45], raw_cells[0]))
    vic_cell = 45 if c45_ok else 0

    atlas_hd = np.zeros((ROWS * CELL_H, COLS * CELL_W, 4), dtype=np.uint8)
    atlas_s = np.zeros((ROWS * SINGLE_H, COLS * SINGLE_W, 4), dtype=np.uint8)

    idle_heights_hd = []
    idle_heights_s = []

    for idx, cell in enumerate(raw_cells):
        r = idx // COLS
        c = idx % COLS
        is_centered = (idx in AERIAL_CELLS) or (idx in VFX_CELLS) or (idx == 31 and has_vfx31)
        placed_hd, h_hd = place_cell(cell, CELL_W, CELL_H, BASELINE, centered=is_centered, pad=2)
        atlas_hd[r * CELL_H:(r + 1) * CELL_H, c * CELL_W:(c + 1) * CELL_W] = placed_hd

        # Downsample each placed HD cell individually to 96x86 so zero cross-cell bleed occurs
        cell_s_img = Image.fromarray(placed_hd, mode='RGBA').resize((SINGLE_W, SINGLE_H), Image.Resampling.LANCZOS)
        atlas_s[r * SINGLE_H:(r + 1) * SINGLE_H, c * SINGLE_W:(c + 1) * SINGLE_W] = np.array(cell_s_img)

        if idx in (0, 1, 2) and h_hd > 0:
            idle_heights_hd.append(h_hd)
            idle_heights_s.append(int(round(h_hd * (SINGLE_H / CELL_H))))

    body_h_hd = int(round(np.median(idle_heights_hd))) if idle_heights_hd else 104
    body_h_s = int(round(np.median(idle_heights_s))) if idle_heights_s else 62

    out_hd.mkdir(parents=True, exist_ok=True)
    out_single.mkdir(parents=True, exist_ok=True)

    hd_path = out_hd / f'{char_id}.webp'
    s_path = out_single / f'{char_id}.webp'

    Image.fromarray(atlas_hd, mode='RGBA').save(hd_path, format='WEBP', quality=88, method=6)
    Image.fromarray(atlas_s, mode='RGBA').save(s_path, format='WEBP', quality=78, method=6)

    meta_hd = {
        'w': COLS * CELL_W,
        'h': ROWS * CELL_H,
        'bodyH': body_h_hd,
        'hasVfx31': bool(has_vfx31),
        'vicCell': int(vic_cell),
    }
    meta_s = {
        'w': COLS * SINGLE_W,
        'h': ROWS * SINGLE_H,
        'bodyH': body_h_s,
        'hasVfx31': bool(has_vfx31),
        'vicCell': int(vic_cell),
    }
    return char_id, meta_hd, meta_s


def convert_green_sheet(char_id: str, in_dir: Path, assets_dir: Path) -> Tuple[str, str, int, int]:
    """Convert one 4x2 chroma-key HD sheet into 768x96 RGBA sprite WebP + 64x64 portrait WebP."""
    src_path = _find_sheet_path(in_dir, char_id, green=True)
    if src_path is None:
        raise FileNotFoundError(f'Missing chroma-key sheet for {char_id} in {in_dir}')

    rgb = np.array(Image.open(src_path).convert('RGB'))
    rgba, key_type = remove_chromakey_bg(rgb)
    y_cuts, x_cuts_per_row = find_smart_seams(rgba[:, :, 3], cols=4, rows=2, search_y=28, search_x=28)

    raw_poses: List[np.ndarray] = []
    for r in range(2):
        y0, y1 = y_cuts[r], y_cuts[r + 1]
        xs = x_cuts_per_row[r]
        for c in range(4):
            x0, x1 = xs[c], xs[c + 1]
            cell = prune_edge_specks(rgba[y0:y1, x0:x1])
            raw_poses.append(cell)

    # Compute uniform character scale from pose 0 (idle) so height ~ 82px in 96x96 cell (baseline y=92)
    a0 = raw_poses[0][:, :, 3] > 24
    ys0, xs0 = np.where(a0)
    idle_h = int(ys0.max() - ys0.min() + 1) if len(ys0) else 260
    base_scale = 82.0 / max(1.0, float(idle_h))

    strip = np.zeros((96, 768, 4), dtype=np.uint8)
    for idx, cell in enumerate(raw_poses):
        a = cell[:, :, 3]
        ys, xs = np.where(a > 16)
        if len(ys) == 0:
            continue
        crop = cell[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1]
        ch, cw = crop.shape[:2]

        # Keep uniform scale unless wide/tall VFX pose exceeds 92x90
        s = min(base_scale, 92.0 / cw, 90.0 / ch)
        nw = max(1, int(round(cw * s)))
        nh = max(1, int(round(ch * s)))
        resized = np.array(Image.fromarray(crop, mode='RGBA').resize((nw, nh), Image.Resampling.LANCZOS))

        dx = (96 - nw) // 2
        if idx == 4:  # jump pose: slightly lifted
            dy = max(2, min(96 - nh, (92 - nh) // 2 + 2))
        else:
            dy = max(0, min(96 - nh, 92 - nh))
        strip[dy:dy + nh, idx * 96 + dx:idx * 96 + dx + nw] = resized

    sprites_dir = assets_dir / 'sprites'
    portraits_dir = assets_dir / 'portraits'
    sprites_dir.mkdir(parents=True, exist_ok=True)
    portraits_dir.mkdir(parents=True, exist_ok=True)

    sp_path = sprites_dir / f'{char_id}.webp'
    Image.fromarray(strip, mode='RGBA').save(sp_path, format='WEBP', quality=92, method=6)

    # Build crisp 64x64 face/bust portrait from high-res pose 0 (idle)
    p0 = raw_poses[0]
    a0 = p0[:, :, 3] > 24
    ys0, xs0 = np.where(a0)
    y0, y1 = int(ys0.min()), int(ys0.max()) + 1
    x0, x1 = int(xs0.min()), int(xs0.max()) + 1
    body_h = y1 - y0
    # Focus on head + upper chest (~top 52% of body height)
    head_y0 = max(0, y0 - int(body_h * 0.05))
    head_y1 = min(p0.shape[0], y0 + int(body_h * 0.54))
    head_band = p0[head_y0:head_y1, x0:x1]
    # Center horizontally on the head pixels specifically (top 38% of body)
    hy_end = min(head_band.shape[0], max(1, int(body_h * 0.36)))
    _, hxs = np.where(head_band[:hy_end, :, 3] > 24)
    head_cx = x0 + (int(round(np.mean(hxs))) if len(hxs) else (x1 - x0) // 2)
    side = max(head_y1 - head_y0, 1)
    cx0 = head_cx - side // 2
    cx1 = cx0 + side

    # Pad into square RGBA canvas
    sq = np.zeros((side, side, 4), dtype=np.uint8)
    sx0 = max(0, cx0)
    sx1 = min(p0.shape[1], cx1)
    sy0 = max(0, head_y0)
    sy1 = min(p0.shape[0], head_y1)
    sq[sy0 - head_y0:sy1 - head_y0, sx0 - cx0:sx1 - cx0] = p0[sy0:sy1, sx0:sx1]

    fg_port = Image.fromarray(sq, mode='RGBA').resize((64, 64), Image.Resampling.LANCZOS)
    # Dark shinobi gradient background matching existing v124 portraits (#12141e -> #1e2438)
    bg_arr = np.zeros((64, 64, 4), dtype=np.uint8)
    for y in range(64):
        t = y / 63.0
        bg_arr[y, :, 0] = int(round(18 + 14 * t))
        bg_arr[y, :, 1] = int(round(20 + 18 * t))
        bg_arr[y, :, 2] = int(round(30 + 28 * t))
        bg_arr[y, :, 3] = 255
    port_img = Image.alpha_composite(Image.fromarray(bg_arr, mode='RGBA'), fg_port).convert('RGB')
    pt_path = portraits_dir / f'{char_id}.webp'
    port_img.save(pt_path, format='WEBP', quality=92, method=6)

    return char_id, key_type, sp_path.stat().st_size, pt_path.stat().st_size


def extract_hd_vfx_parts(in_dir: Path, vfx_dir: Path) -> Dict[str, Tuple[int, int, int]]:
    """Extract crisp smoke puff (cell 46) and wood log (cell 47) from sheet_hokage_naruto."""
    src_path = _find_sheet_path(in_dir, 'hokage_naruto', green=False)
    if src_path is None:
        raise FileNotFoundError('Missing sheet_hokage_naruto for VFX extraction')
    rgb = np.array(Image.open(src_path).convert('RGB'))
    rgba = remove_white_bg_floodfill(rgb)
    y_cuts, x_cuts_per_row = find_smart_seams(rgba[:, :, 3], COLS, ROWS)

    vfx_dir.mkdir(parents=True, exist_ok=True)
    results = {}
    for idx, fname in [(46, 'smoke_hd.png'), (47, 'log_hd.png')]:
        r, c = idx // COLS, idx % COLS
        cell = prune_edge_specks(rgba[y_cuts[r]:y_cuts[r + 1], x_cuts_per_row[r][c]:x_cuts_per_row[r][c + 1]])
        ys, xs = np.where(cell[:, :, 3] > 16)
        crop = cell[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1]
        # Pad 4px transparent margin
        ch, cw = crop.shape[:2]
        padded = np.zeros((ch + 8, cw + 8, 4), dtype=np.uint8)
        padded[4:4 + ch, 4:4 + cw] = crop
        out_path = vfx_dir / fname
        Image.fromarray(padded, mode='RGBA').save(out_path, format='PNG', optimize=True)
        results[fname] = (padded.shape[1], padded.shape[0], out_path.stat().st_size)
    return results


def build_manifest_dict(forms_map: Dict[str, Dict], single: bool = False) -> Dict:
    return {
        'version': 1,
        'cell': [SINGLE_W, SINGLE_H] if single else [CELL_W, CELL_H],
        'cols': COLS,
        'rows': ROWS,
        'baseline': SINGLE_BASELINE if single else BASELINE,
        'forms': dict(sorted(forms_map.items())),
    }


def merge_manifests(out_hd: Path, out_single: Path) -> Tuple[int, Path, Path]:
    """Merge atlas48/manifest.json + atlas48/part_*.json into both HD and Single manifests."""
    hd_forms: Dict[str, Dict] = {}
    s_forms: Dict[str, Dict] = {}

    main_hd = out_hd / 'manifest.json'
    if main_hd.exists():
        data = json.loads(main_hd.read_text(encoding='utf-8'))
        hd_forms.update(data.get('forms', {}))

    for part_path in sorted(out_hd.glob('part_*.json')):
        data = json.loads(part_path.read_text(encoding='utf-8'))
        hd_forms.update(data.get('forms', {}))

    for fid, meta in hd_forms.items():
        s_forms[fid] = {
            'w': COLS * SINGLE_W,
            'h': ROWS * SINGLE_H,
            'bodyH': int(round(meta.get('bodyH', 104) * (SINGLE_H / CELL_H))),
            'hasVfx31': bool(meta.get('hasVfx31', False)),
            'vicCell': int(meta.get('vicCell', 45)),
        }

    out_hd.mkdir(parents=True, exist_ok=True)
    out_single.mkdir(parents=True, exist_ok=True)
    main_s = out_single / 'manifest.json'
    main_hd.write_text(json.dumps(build_manifest_dict(hd_forms, single=False), indent=2) + '\n', encoding='utf-8')
    main_s.write_text(json.dumps(build_manifest_dict(s_forms, single=True), indent=2) + '\n', encoding='utf-8')
    return len(hd_forms), main_hd, main_s


def render_qa_sheet_48(char_ids: List[str], atlas_dir: Path, qa_path: Path) -> None:
    """Render selected 48-frame sheets on a dark checkerboard/slate background for visual QA."""
    # Show 8 representative frames per char: 0(idle), 4(run), 10(flip), 18(atk), 27(sp1), 31(sp1/vfx), 36(sp2), 45(ult/vic)
    sample_cells = [0, 4, 10, 18, 27, 31, 36, 45]
    tw, th = CELL_W, CELL_H
    canvas = Image.new('RGB', (len(sample_cells) * tw, len(char_ids) * (th + 18)), (18, 22, 34))
    draw = ImageDraw.Draw(canvas)

    for row_i, cid in enumerate(char_ids):
        webp_path = atlas_dir / f'{cid}.webp'
        if not webp_path.exists():
            continue
        sheet = Image.open(webp_path).convert('RGBA')
        y_off = row_i * (th + 18)
        draw.rectangle([0, y_off, canvas.width, y_off + 18], fill=(10, 14, 24))
        draw.text((6, y_off + 3), f'{cid}  (cells: {sample_cells})', fill=(250, 204, 21))
        for col_i, cell_idx in enumerate(sample_cells):
            r, c = cell_idx // COLS, cell_idx % COLS
            tile = sheet.crop((c * tw, r * th, (c + 1) * tw, (r + 1) * th))
            # Dark bg with subtle grid + baseline indicator
            x_off = col_i * tw
            bg = Image.new('RGBA', (tw, th), (24, 28, 44, 255) if (col_i % 2 == 0) else (16, 20, 32, 255))
            comp = Image.alpha_composite(bg, tile).convert('RGB')
            canvas.paste(comp, (x_off, y_off + 18))
            draw.line([(x_off, y_off + 18 + BASELINE), (x_off + tw, y_off + 18 + BASELINE)], fill=(255, 60, 80), width=1)
    qa_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(qa_path, format='PNG')


def render_qa_sheet_green(char_ids: List[str], assets_dir: Path, qa_path: Path) -> None:
    """Render upgraded 768x96 sprites + 64x64 portraits on a dark background for visual QA."""
    row_h = 114
    canvas = Image.new('RGB', (768 + 80, len(char_ids) * row_h), (18, 22, 34))
    draw = ImageDraw.Draw(canvas)
    for row_i, cid in enumerate(char_ids):
        y_off = row_i * row_h
        draw.rectangle([0, y_off, canvas.width, y_off + 16], fill=(10, 14, 24))
        draw.text((6, y_off + 2), f'{cid} (portrait + 8 HD poses)', fill=(74, 222, 128))
        pt = Image.open(assets_dir / 'portraits' / f'{cid}.webp').convert('RGB')
        canvas.paste(pt, (8, y_off + 24))
        sp = Image.open(assets_dir / 'sprites' / f'{cid}.webp').convert('RGBA')
        bg = Image.new('RGBA', (768, 96), (22, 26, 40, 255))
        comp = Image.alpha_composite(bg, sp).convert('RGB')
        canvas.paste(comp, (80, y_off + 16))
        draw.line([(80, y_off + 16 + 92), (80 + 768, y_off + 16 + 92)], fill=(255, 60, 80), width=1)
    qa_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(qa_path, format='PNG')


def main() -> int:
    ap = argparse.ArgumentParser(description='Convert 48-frame HD sheets & chroma-key Danzo/Assist sheets.')
    ap.add_argument('--in-dir', type=Path, default=DEFAULT_IN_DIR)
    ap.add_argument('--forms', type=str, default='', help='Comma-separated form IDs, or "wave1", or "all"')
    ap.add_argument('--out-manifest', type=Path, default=None, help='Write partial manifest JSON here (does not touch manifest.json)')
    ap.add_argument('--merge', action='store_true', help='Merge manifest.json + part_*.json into HD & Single manifests')
    ap.add_argument('--green', action='store_true', help='Convert the 7 chroma-key Danzo/Assist sheets')
    ap.add_argument('--vfx', action='store_true', help='Extract smoke_hd.png and log_hd.png from sheet_hokage_naruto')
    ap.add_argument('--qa-dir', type=Path, default=None, help='Write dark-bg QA contact sheets here')
    ap.add_argument('--workers', type=int, default=min(8, os.cpu_count() or 4))
    args = ap.parse_args()

    forms_list: List[str] = []
    if args.forms:
        if args.forms.strip().lower() == 'wave1':
            forms_list = list(WAVE1_FORMS)
        elif args.forms.strip().lower() == 'all':
            forms_list = _list_all_48_ids(args.in_dir)
        else:
            forms_list = [x.strip() for x in args.forms.replace(' ', ',').split(',') if x.strip()]

    hd_meta: Dict[str, Dict] = {}
    s_meta: Dict[str, Dict] = {}

    if forms_list:
        print(f'[import_hd48] Converting {len(forms_list)} 48-frame sheets with {args.workers} workers...')
        with ProcessPoolExecutor(max_workers=args.workers) as ex:
            futs = {
                ex.submit(convert_48_sheet, cid, args.in_dir, ATLAS48_DIR, ATLAS48_SINGLE_DIR): cid
                for cid in forms_list
            }
            for fut in as_completed(futs):
                cid = futs[fut]
                cid_out, m_hd, m_s = fut.result()
                hd_meta[cid_out] = m_hd
                s_meta[cid_out] = m_s
                hd_kb = (ATLAS48_DIR / f'{cid_out}.webp').stat().st_size / 1024.0
                s_kb = (ATLAS48_SINGLE_DIR / f'{cid_out}.webp').stat().st_size / 1024.0
                print(f'  OK {cid_out:18s} bodyH={m_hd["bodyH"]:3d} vfx31={str(m_hd["hasVfx31"]):5s} vic={m_hd["vicCell"]:2d} | HD={hd_kb:5.1f}KB single={s_kb:4.1f}KB')

        if args.out_manifest:
            args.out_manifest.parent.mkdir(parents=True, exist_ok=True)
            args.out_manifest.write_text(
                json.dumps(build_manifest_dict(hd_meta, single=False), indent=2) + '\n',
                encoding='utf-8',
            )
            print(f'[import_hd48] Wrote partial manifest: {args.out_manifest} ({len(hd_meta)} forms)')
        else:
            # Update existing manifests cleanly
            main_hd = ATLAS48_DIR / 'manifest.json'
            main_s = ATLAS48_SINGLE_DIR / 'manifest.json'
            existing_hd = json.loads(main_hd.read_text(encoding='utf-8')).get('forms', {}) if main_hd.exists() else {}
            existing_s = json.loads(main_s.read_text(encoding='utf-8')).get('forms', {}) if main_s.exists() else {}
            existing_hd.update(hd_meta)
            existing_s.update(s_meta)
            main_hd.write_text(json.dumps(build_manifest_dict(existing_hd, single=False), indent=2) + '\n', encoding='utf-8')
            main_s.write_text(json.dumps(build_manifest_dict(existing_s, single=True), indent=2) + '\n', encoding='utf-8')
            print(f'[import_hd48] Updated manifests: {len(existing_hd)} total forms')

    if args.green:
        print(f'[import_hd48] Converting {len(GREEN_FORMS)} chroma-key Danzo/Assist sheets...')
        for cid in GREEN_FORMS:
            cid_out, key_t, sp_b, pt_b = convert_green_sheet(cid, args.in_dir, V124_ASSETS_DIR)
            print(f'  OK {cid_out:15s} key={key_t:7s} sprite={sp_b/1024:5.1f}KB portrait={pt_b/1024:4.1f}KB')

    if args.vfx:
        vfx_res = extract_hd_vfx_parts(args.in_dir, VFX_HD_DIR)
        for fn, (vw, vh, vb) in vfx_res.items():
            print(f'  OK VFX {fn:14s} {vw}x{vh} ({vb/1024:.1f}KB)')

    if args.merge:
        n_total, p_hd, p_s = merge_manifests(ATLAS48_DIR, ATLAS48_SINGLE_DIR)
        print(f'[import_hd48] Merged {n_total} forms -> {p_hd} & {p_s}')

    if args.qa_dir:
        if forms_list:
            qa_ids = [c for c in ['hokage_naruto', 'tsunade', 'itachi', 'tobirama', 'naruto', 'dms_kakashi'] if c in forms_list]
            if not qa_ids:
                qa_ids = forms_list[:6]
            qa48 = args.qa_dir / 'qa_48f_dark.png'
            render_qa_sheet_48(qa_ids, ATLAS48_DIR, qa48)
            print(f'[import_hd48] Wrote QA sheet: {qa48}')
        if args.green:
            qag = args.qa_dir / 'qa_green_dark.png'
            render_qa_sheet_green(GREEN_FORMS, V124_ASSETS_DIR, qag)
            print(f'[import_hd48] Wrote QA sheet: {qag}')

    return 0


if __name__ == '__main__':
    raise SystemExit(main())
