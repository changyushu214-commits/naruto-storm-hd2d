#!/usr/bin/env python3
"""
calibrate_ranges_48.py — Sprite-Measured Per-Character Attack & Jutsu Range Calibrator
for Naruto Storm HD-2D v13.1 (all 94 HD48 sprite sheets + 4 non-HD48/legacy forms = 98 forms).

Measures actual non-transparent pixel extents from every 160x144 cell in
work/team8_anim/atlas48/*.webp (center X=80, baseline Y=136), scaled by
(BASE_FORM_H / bodyH) * FORM_SCALE[id], across:
  - Row 2 Melee (cells 16..23):
      * Neutral combo (16..19) -> meleeRx (80..162px), meleeRy (72..116px)
      * Upward anti-air (20..22) -> upMult (0.88..1.22)
      * Low sweep (18..19) -> downMult (0.88..1.22)
      * Forward lunge (23) -> fwdMult (0.88..1.28)
  - Row 3 / Row 4 / Row 5 Jutsu & Ultimates (cells 24..45, using manifest.json moves):
      * Special moves: U, W+U, S+U -> uW, wuW, suW (0.85..1.42)
      * Ultimate moves: I, W+I, S+I -> iW, wiW, siW (0.85..1.45)

Usage:
  python3 work/team6_audit/tools/calibrate_ranges_48.py [--json] [--js]
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[3]
ATLAS48_DIR = REPO_ROOT / "work" / "team8_anim" / "atlas48"
MANIFEST_PATH = ATLAS48_DIR / "manifest.json"
ANIM_JS_PATH = REPO_ROOT / "work" / "team8_anim" / "anim_v12.js"
SILKY_JS_PATH = REPO_ROOT / "work" / "team6_audit" / "silky_motion_and_ranges.js"

BASE_FORM_H = 114.0
ALPHA_THRESH = 24
MIN_PIXELS = 28


def clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def load_form_scales() -> Dict[str, float]:
    txt = ANIM_JS_PATH.read_text(encoding="utf-8")
    m = re.search(r"const\s+FORM_SCALE\s*=\s*\{(.*?)\};", txt, re.S)
    if not m:
        raise RuntimeError(f"Could not find FORM_SCALE in {ANIM_JS_PATH}")
    return {k: float(v) for k, v in re.findall(r"(\w+)\s*:\s*([0-9.]+)", m.group(1))}


def load_char_range_baselines() -> Dict[str, Tuple[float, float, float, float]]:
    """
    Parse existing CHAR_RANGE_TABLE entries from silky_motion_and_ranges.js:
    returns { id: (meleeReach, meleeH, specW, ultW) }
    """
    txt = SILKY_JS_PATH.read_text(encoding="utf-8")
    pat = re.compile(
        r"(\w+)\s*:\s*R\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*'[^']+'\s*,\s*'[^']+'\s*,\s*'[^']+'\s*,"
        r"\s*'[^']+'\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*[0-9.]+\s*,\s*[0-9.]+\s*,"
        r"\s*'[^']+'\s*,\s*[0-9.]+\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)"
    )
    out: Dict[str, Tuple[float, float, float, float]] = {}
    for m in pat.finditer(txt):
        cid = m.group(1)
        out[cid] = (float(m.group(2)), float(m.group(3)), float(m.group(4)), float(m.group(6)))
    return out


def measure_cell(alpha: np.ndarray, idx: int, cols: int, cw: int, ch: int, base_y: float) -> Optional[Tuple[float, float, float, float]]:
    """
    Measure a single cell's alpha mask.
    Returns (fwd_reach_px, span_x_px, span_y_from_base_px, low_fwd_px) or None if empty.
    """
    r, c = divmod(idx, cols)
    cell = alpha[r * ch : (r + 1) * ch, c * cw : (c + 1) * cw]
    ys, xs = np.where(cell > ALPHA_THRESH)
    if xs.size < MIN_PIXELS:
        return None
    # Use 99.5th / 0.5th percentile to reject isolated 1px stray alpha dots
    max_x = float(np.percentile(xs, 99.5))
    min_x = float(np.percentile(xs, 0.5))
    min_y = float(np.percentile(ys, 0.5))
    fwd = max(0.0, max_x - cw * 0.5)
    span_x = max(1.0, max_x - min_x)
    span_y = max(1.0, base_y - min_y)

    # Lower-body forward reach (bottom 45% of cell, for low sweep kicks/slashes)
    low_mask = ys >= (base_y - ch * 0.42)
    if np.count_nonzero(low_mask) >= 16:
        low_fwd = max(0.0, float(np.percentile(xs[low_mask], 99.0)) - cw * 0.5)
    else:
        low_fwd = fwd
    return (fwd, span_x, span_y, low_fwd)


def aggregate_cells(
    alpha: np.ndarray,
    idxs: List[int],
    cols: int,
    cw: int,
    ch: int,
    base_y: float,
    scale: float,
) -> Optional[Tuple[float, float, float, float]]:
    vals = []
    for i in idxs:
        if 0 <= i < 48:
            m = measure_cell(alpha, i, cols, cw, ch, base_y)
            if m is not None:
                vals.append(m)
    if not vals:
        return None
    max_fwd = max(v[0] for v in vals) * scale
    max_span_x = max(v[1] for v in vals) * scale
    max_span_y = max(v[2] for v in vals) * scale
    max_low_fwd = max(v[3] for v in vals) * scale
    return (max_fwd, max_span_x, max_span_y, max_low_fwd)


def calibrate_all() -> Tuple[Dict[str, List[float]], Dict[str, dict]]:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    cw, ch = manifest["cell"]
    cols = manifest["cols"]
    base_y = float(manifest.get("baseline", 136))
    form_scales = load_form_scales()
    baselines = load_char_range_baselines()

    raw_metrics: Dict[str, dict] = {}
    for fid, fmeta in sorted(manifest["forms"].items()):
        img_path = ATLAS48_DIR / f"{fid}.webp"
        if not img_path.exists():
            continue
        alpha = np.array(Image.open(img_path).convert("RGBA"))[:, :, 3]
        body_h = float(fmeta.get("bodyH") or (ch * 0.67))
        ds48 = clamp(BASE_FORM_H / body_h, 0.45, 2.6)
        fs = form_scales.get(fid, 1.0)
        sc = ds48 * fs

        neutral = aggregate_cells(alpha, [16, 17, 18, 19], cols, cw, ch, base_y, sc) or (58.0, 96.0, 108.0, 52.0)
        up_m = aggregate_cells(alpha, [20, 21, 22], cols, cw, ch, base_y, sc) or neutral
        dn_m = aggregate_cells(alpha, [18, 19], cols, cw, ch, base_y, sc) or neutral
        fw_m = aggregate_cells(alpha, [23], cols, cw, ch, base_y, sc) or neutral

        mv = fmeta.get("moves", {})
        row3_def = [24, 25, 26, 27, 28, 29, 30] if fmeta.get("hasVfx31", False) else [24, 25, 26, 27, 28, 29, 30, 31]
        row4_def = [32, 33, 34, 35, 36, 37, 38, 39]
        row5_def = [40, 41, 42, 43, 44, 45]

        u_m = aggregate_cells(alpha, mv.get("U") or row3_def, cols, cw, ch, base_y, sc) or neutral
        wu_m = aggregate_cells(alpha, mv.get("WU") or row4_def, cols, cw, ch, base_y, sc) or u_m
        su_m = aggregate_cells(alpha, mv.get("SU") or row4_def, cols, cw, ch, base_y, sc) or u_m
        i_m = aggregate_cells(alpha, mv.get("I") or row3_def, cols, cw, ch, base_y, sc) or u_m
        wi_m = aggregate_cells(alpha, mv.get("WI") or row4_def, cols, cw, ch, base_y, sc) or i_m
        si_m = aggregate_cells(alpha, mv.get("SI") or row5_def, cols, cw, ch, base_y, sc) or i_m

        # Effective jutsu visual footprint combines horizontal spread (70%) + vertical spread (30%)
        def footprint(m_tup: Tuple[float, float, float, float]) -> float:
            return 0.70 * m_tup[1] + 0.30 * m_tup[2]

        raw_metrics[fid] = {
            "scale": round(sc, 3),
            "neutral_fwd": neutral[0],
            "neutral_h": neutral[2],
            "up_fwd": up_m[0],
            "up_h": up_m[2],
            "dn_fwd": max(dn_m[0], dn_m[3]),
            "fw_fwd": fw_m[0],
            "u_fp": footprint(u_m),
            "wu_fp": footprint(wu_m),
            "su_fp": footprint(su_m),
            "i_fp": footprint(i_m),
            "wi_fp": footprint(wi_m),
            "si_fp": footprint(si_m),
        }

    # Compute dataset medians for robust sprite-relative normalization
    med_nfwd = float(np.median([d["neutral_fwd"] for d in raw_metrics.values()]))
    med_nh = float(np.median([d["neutral_h"] for d in raw_metrics.values()]))
    med_u = float(np.median([d["u_fp"] for d in raw_metrics.values()]))
    med_wu = float(np.median([d["wu_fp"] for d in raw_metrics.values()]))
    med_su = float(np.median([d["su_fp"] for d in raw_metrics.values()]))
    med_i = float(np.median([d["i_fp"] for d in raw_metrics.values()]))
    med_wi = float(np.median([d["wi_fp"] for d in raw_metrics.values()]))
    med_si = float(np.median([d["si_fp"] for d in raw_metrics.values()]))

    profiles: Dict[str, List[float]] = {}
    for fid, d in sorted(raw_metrics.items()):
        base_rx, base_ry, base_spec_w, base_ult_w = baselines.get(fid, (104.0, 82.0, 1.0, 1.15))

        # 1. Sprite-measured neutral melee reach (center-to-center hitbox):
        #    sprite forward tip (neutral_fwd ~40..97px) + opponent body half-width + lunge (~44px)
        #    yields ~84..141px directly from pixels; blend 55% sprite-measured + 45% canonical weapon archetype
        #    so weapon/ranged silhouettes and measured pixel tips work in harmony!
        sprite_rx = 44.0 + d["neutral_fwd"] * 1.12
        melee_rx = round(clamp(0.55 * sprite_rx + 0.45 * base_rx, 80.0, 162.0))

        # Vertical melee hitbox height from sprite vertical span (neutral_h ~81..139px)
        sprite_ry = d["neutral_h"] * 0.78
        melee_ry = round(clamp(0.60 * sprite_ry + 0.40 * base_ry, 72.0, 116.0))

        # 2. Directional melee multipliers measured directly from Row 2 cells:
        #    - upMult from cells 20..22 (anti-air height + reach vs neutral 16..19)
        up_ratio = 0.65 * (d["up_h"] / max(1.0, d["neutral_h"])) + 0.35 * (d["up_fwd"] / max(1.0, d["neutral_fwd"]))
        up_mult = round(clamp(0.40 + 0.60 * up_ratio, 0.88, 1.22), 2)

        #    - downMult from cells 18..19 low-sweep reach vs neutral
        dn_ratio = d["dn_fwd"] / max(1.0, d["neutral_fwd"])
        down_mult = round(clamp(0.52 + 0.48 * dn_ratio, 0.88, 1.22), 2)

        #    - fwdMult from cell 23 forward lunge reach vs neutral
        fw_ratio = d["fw_fwd"] / max(1.0, d["neutral_fwd"])
        fwd_mult = round(clamp(0.62 + 0.42 * fw_ratio, 0.88, 1.28), 2)

        # 3. Per-move Jutsu & Ultimate multipliers from Row 3 / Row 4 / Row 5 sprite footprints:
        #    Combine measured per-move sprite art spread (normalized to roster median)
        #    with character's canonical special/ultimate tier!
        def move_mult(fp: float, med_fp: float, base_mult: float, lo: float, hi: float) -> float:
            spr_ratio = clamp(fp / max(1.0, med_fp), 0.72, 1.38)
            blended = 0.52 * (base_mult * spr_ratio) + 0.48 * (0.5 * base_mult + 0.5 * spr_ratio)
            return round(clamp(blended, lo, hi), 2)

        u_w = move_mult(d["u_fp"], med_u, base_spec_w, 0.85, 1.42)
        wu_w = move_mult(d["wu_fp"], med_wu, base_spec_w, 0.85, 1.42)
        su_w = move_mult(d["su_fp"], med_su, base_spec_w, 0.85, 1.42)
        i_w = move_mult(d["i_fp"], med_i, base_ult_w, 0.85, 1.45)
        wi_w = move_mult(d["wi_fp"], med_wi, base_ult_w, 0.85, 1.45)
        si_w = move_mult(d["si_fp"], med_si, base_ult_w, 0.85, 1.45)

        profiles[fid] = [
            int(melee_rx), int(melee_ry),
            up_mult, down_mult, fwd_mult,
            u_w, wu_w, su_w,
            i_w, wi_w, si_w,
        ]

    return profiles, raw_metrics


def format_js_table(profiles: Dict[str, List[float]]) -> str:
    lines = [
        "  // Auto-generated by work/team6_audit/tools/calibrate_ranges_48.py from all 94 HD48 sprite sheets",
        "  // Format: [meleeRx, meleeRy, upMult, downMult, fwdMult, uW, wuW, suW, iW, wiW, siW]",
        "  const SPRITE48_RANGE_PROFILES = {",
    ]
    for fid, arr in sorted(profiles.items()):
        vals = ", ".join(str(x) for x in arr)
        lines.append(f"    {fid}: [{vals}],")
    lines.append("  };")
    return "\n".join(lines)


def main() -> int:
    ap = argparse.ArgumentParser(description="Calibrate per-character ranges from all 94 HD48 sprite sheets.")
    ap.add_argument("--json", action="store_true", help="Print JSON profiles to stdout")
    ap.add_argument("--js", action="store_true", help="Print JS SPRITE48_RANGE_PROFILES block to stdout")
    args = ap.parse_args()

    profiles, raw = calibrate_all()
    if args.json:
        print(json.dumps(profiles, indent=2))
        return 0
    if args.js:
        print(format_js_table(profiles))
        return 0

    rxs = [v[0] for v in profiles.values()]
    rys = [v[1] for v in profiles.values()]
    print(f"Calibrated {len(profiles)} HD48 sprite forms:")
    print(f"  meleeRx: min={min(rxs)} med={int(np.median(rxs))} max={max(rxs)}")
    print(f"  meleeRy: min={min(rys)} med={int(np.median(rys))} max={max(rys)}")
    for k in [
        "rocklee_kid", "rocklee", "guy", "tsunade", "naruto", "hokage_naruto",
        "sasuke", "kakashi", "tobirama", "kisame", "madara", "hashirama",
        "gaara", "tenten", "kaguya", "guy_gate8", "sixtails_naruto",
    ]:
        if k in profiles:
            print(f"  {k:16s}: {profiles[k]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
