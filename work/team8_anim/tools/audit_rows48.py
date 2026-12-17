#!/usr/bin/env python3
"""Systematic 78-form Row 0..5 visual & programmatic audit for HD48 atlases.

Generates tiled contact sheets of Row 3 (24..31), Row 4 (32..39), Row 5 (40..47)
for all 78 forms in /tmp/audit_rows48/ alongside each character's actual 6 moves
(U, WU, SU, I, WI, SI) from work/team6_audit/v12_data.js, plus Row 0..2 sanity
checks. Also applies verified per-form `moves`, `vicCell`, and `hasVfx31`
metadata synchronously to both atlas48/manifest.json and
atlas48_single/manifest.json.

Usage:
  python3 work/team8_anim/tools/audit_rows48.py --sheets   # render contact sheets + metrics
  python3 work/team8_anim/tools/audit_rows48.py --apply    # sync verified moves to both manifests
  python3 work/team8_anim/tools/audit_rows48.py --verify   # verify both manifests & report stats
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from typing import Dict, List, Tuple

try:
    import numpy as np
except ImportError:
    np = None  # type: ignore
try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    Image = ImageDraw = ImageFont = None  # type: ignore

REPO = Path(__file__).resolve().parents[3]
ATLAS48_DIR = REPO / "work" / "team8_anim" / "atlas48"
ATLAS48_SINGLE_DIR = REPO / "work" / "team8_anim" / "atlas48_single"
V12_DATA_JS = REPO / "work" / "team6_audit" / "v12_data.js"
ROSTER80_JS = REPO / "work" / "team1_chars" / "characters_roster_80.js"
OUT_DIR = Path("/tmp/audit_rows48")

AWAKEN_TO_BASE = {
    "guy_gate8": "guy",
    "gate6_lee": "rocklee",
    "kurama_naruto": "naruto_kid",
    "kcm_naruto": "naruto",
    "sixtails_naruto": "sage_naruto",
    "baryon": "hokage_naruto",
    "cm2_sasuke": "sasuke_kid",
    "taka_sasuke": "sasuke",
    "dms_kakashi": "kakashi",
    "war_obito": "obito",
    "sage_hashirama": "hashirama",
    "valley_madara": "madara",
    "edo_itachi": "itachi",
    "edo_minato": "minato",
    "edo_nagato": "pain",
    "karma_boruto": "boruto",
}


def load_v12_moves() -> Dict[str, Dict[str, str]]:
    txt = V12_DATA_JS.read_text(encoding="utf-8")
    m = re.search(r"Object\.assign\(V12_MOVES,\s*(\{.*\})\);", txt)
    if not m:
        return {}
    raw = json.loads(m.group(1))
    out: Dict[str, Dict[str, str]] = {}
    for fid, mv in raw.items():
        out[fid] = {k: (v[0] if isinstance(v, list) else str(v)) for k, v in mv.items()}
    return out


def get_moves_for_form(fid: str, v12_moves: Dict[str, Dict[str, str]]) -> Dict[str, str]:
    if fid in v12_moves:
        return v12_moves[fid]
    base = AWAKEN_TO_BASE.get(fid)
    if base and base in v12_moves:
        return v12_moves[base]
    return {}


def cell_metrics(im: Image.Image, cw: int, ch: int, cols: int = 8) -> List[Dict]:
    arr = np.asarray(im.convert("RGBA"))
    out = []
    # Reference idle cell 0 color histogram (top 60% of opaque pixels)
    c0 = arr[0:ch, 0:cw]
    a0 = c0[:, :, 3] > 20
    n0 = int(a0.sum())
    for idx in range(48):
        r, c = divmod(idx, cols)
        patch = arr[r * ch : (r + 1) * ch, c * cw : (c + 1) * cw]
        alpha = patch[:, :, 3] > 20
        npx = int(alpha.sum())
        if npx < 20:
            out.append({"idx": idx, "px": npx, "empty": True, "bottom_gap": ch, "w": 0, "h": 0})
            continue
        ys, xs = np.where(alpha)
        y0, y1 = int(ys.min()), int(ys.max())
        x0, x1 = int(xs.min()), int(xs.max())
        bottom_gap = ch - 1 - y1
        out.append({
            "idx": idx,
            "px": npx,
            "empty": False,
            "ratio0": round(npx / max(1, n0), 2),
            "bottom_gap": bottom_gap,
            "w": x1 - x0 + 1,
            "h": y1 - y0 + 1,
            "y0": y0,
            "y1": y1,
        })
    return out


def make_contact_sheets() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((ATLAS48_DIR / "manifest.json").read_text(encoding="utf-8"))
    v12_moves = load_v12_moves()
    forms = sorted(manifest["forms"].keys())
    cw, ch = manifest["cell"]
    cols = manifest.get("cols", 8)

    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 14)
        font_sm = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", 12)
    except Exception:
        font = ImageFont.load_default()
        font_sm = font

    # Scale each cell to 112x100 for crisp visual inspection (8 cells wide = 896px per row; 3 rows = 300px per form)
    tw, th = 112, 100
    hdr_h = 34
    per_sheet = 6
    sanity_issues = []

    all_metrics = {}
    for fid in forms:
        im = Image.open(ATLAS48_DIR / f"{fid}.webp")
        ms = cell_metrics(im, cw, ch, cols)
        all_metrics[fid] = ms
        # Row 0..2 sanity check
        empty_0_23 = [m["idx"] for m in ms[:24] if m["empty"]]
        tiny_0_23 = [m["idx"] for m in ms[:24] if not m["empty"] and m["px"] < 250]
        if empty_0_23 or tiny_0_23:
            sanity_issues.append((fid, empty_0_23, tiny_0_23))

    print(f"[audit] Analyzed {len(forms)} forms. Row 0..23 issues: {len(sanity_issues)}")
    for fid, emp, tny in sanity_issues:
        print(f"  ROW0-2 ISSUE {fid}: empty={emp} tiny={tny}")

    # Render contact sheets in batches of 6
    for bi in range(0, len(forms), per_sheet):
        batch = forms[bi : bi + per_sheet]
        sheet_w = cols * tw + 16
        block_h = hdr_h + 3 * th + 10
        sheet_h = len(batch) * block_h + 12
        canvas = Image.new("RGB", (sheet_w, sheet_h), (24, 26, 36))
        draw = ImageDraw.Draw(canvas)

        for idx_in_batch, fid in enumerate(batch):
            im = Image.open(ATLAS48_DIR / f"{fid}.webp").convert("RGBA")
            ms = all_metrics[fid]
            mv = get_moves_for_form(fid, v12_moves)
            base_note = f" (awk of {AWAKEN_TO_BASE[fid]})" if fid in AWAKEN_TO_BASE else ""
            mv_str = " | ".join(f"{k}:{mv.get(k, '-')}" for k in ("U", "WU", "SU", "I", "WI", "SI"))
            y_top = 8 + idx_in_batch * block_h

            # Header bar
            draw.rectangle([8, y_top, sheet_w - 8, y_top + hdr_h - 2], fill=(40, 46, 66))
            draw.text((14, y_top + 2), f"{fid}{base_note}", fill=(255, 224, 102), font=font)
            draw.text((14, y_top + 18), mv_str[:125], fill=(210, 228, 255), font=font_sm)

            for row_i, row_num in enumerate((3, 4, 5)):
                ry = y_top + hdr_h + row_i * th
                for col_i in range(cols):
                    cell_idx = row_num * cols + col_i
                    rx = 8 + col_i * tw
                    # Checkerboard/dark cell background
                    bg = (34, 38, 52) if (row_i + col_i) % 2 == 0 else (44, 48, 64)
                    draw.rectangle([rx, ry, rx + tw - 1, ry + th - 1], fill=bg, outline=(70, 78, 102))

                    crop = im.crop((col_i * cw, row_num * ch, (col_i + 1) * cw, (row_num + 1) * ch))
                    crop = crop.resize((tw, th), Image.Resampling.LANCZOS)
                    canvas.paste(crop, (rx, ry), crop)

                    # Cell index label
                    m = ms[cell_idx]
                    lbl = f"{cell_idx}"
                    col_txt = (255, 255, 255)
                    if m["empty"]:
                        lbl += " E"
                        col_txt = (255, 90, 90)
                    elif m["bottom_gap"] > 28:
                        lbl += " F"
                        col_txt = (255, 190, 80)
                    draw.rectangle([rx + 1, ry + 1, rx + 36, ry + 15], fill=(12, 14, 22))
                    draw.text((rx + 3, ry + 1), lbl, fill=col_txt, font=font_sm)

        out_path = OUT_DIR / f"sheet_{bi // per_sheet:02d}_{batch[0]}_to_{batch[-1]}.png"
        canvas.save(out_path)
        print(f"  wrote {out_path.name} ({', '.join(batch)})")

    # Dump metrics summary json for reference
    (OUT_DIR / "metrics.json").write_text(json.dumps(all_metrics, indent=2), encoding="utf-8")


# Visually audited per-form 48-frame move mappings for ALL 94 HD48 forms.
# Every standalone-VFX cell (detached fireballs, dragons, wolves, explosions,
# Rasengan orbs, vortices, cubes, empty cells, logs) is strictly excluded.
VERIFIED_FORMS: Dict[str, Dict] = {
    # --- Sheet 00 ---
    "adult_sasuke": {
        "moves": {
            "U": [24, 28, 29, 30, 31],
            "WU": [24, 25, 26, 27, 30],
            "SU": [32, 33, 34],
            "I": [32, 35, 36, 37, 38],
            "WI": [40, 41, 44],
            "SI": [40, 41, 42, 43],
            "AI": [35, 36, 37],
            "awaken": [40, 41, 47],
        },
        "vicCell": 47,
        "hasVfx31": False,
    },
    "asuma": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29],
            "WU": [24, 26, 28, 29, 30, 31],
            "SU": [32, 33, 34, 35, 36, 37],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [28, 29, 31],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "boruto": {
        "moves": {
            "U": [24, 25, 26, 27, 30, 31],
            "WU": [35, 36, 37, 38, 39],
            "SU": [32, 33, 34],
            "I": [32, 35, 36, 37, 38, 39],
            "WI": [40, 41, 42, 43],
            "SI": [40, 41, 42, 43, 45],
            "AI": [24, 25, 27],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "choji_kid": {
        "moves": {
            "U": [32, 33, 34, 38, 39],
            "WU": [24, 25, 26, 27, 28, 29, 30, 31],
            "SU": [32, 33, 35, 36, 37, 38],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [24, 25, 26, 27, 28, 29, 30],
            "SI": [40, 41, 42, 43, 44],
            "AI": [32, 35, 37],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "cm2_sasuke": {
        "moves": {
            "U": [32, 33, 34],
            "WU": [35, 36, 37, 38, 39],
            "SU": [24, 25, 26, 27, 28],
            "I": [24, 25, 26, 27, 28, 29, 30],
            "WI": [32, 33, 34, 38, 39],
            "SI": [40, 41, 42, 37, 38, 39],
            "AI": [24, 28, 30],
        },
        "vicCell": 45,
        "hasVfx31": True,
    },
    "dms_kakashi": {
        "moves": {
            "U": [32, 33, 34, 35, 36, 37],
            "WU": [24, 25, 26, 27, 28, 29, 30, 31],
            "SU": [40, 41, 45],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [32, 34, 36],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    # --- Sheet 01 ---
    "edo_itachi": {
        "moves": {
            "U": [24, 26, 27, 28, 29, 30],
            "WU": [32, 34, 37, 38],
            "SU": [32, 34, 37, 38, 39],
            "I": [32, 33, 38, 39],
            "WI": [24, 25, 26, 27, 28, 29, 30],
            "SI": [40, 41, 42, 43, 44],
            "AI": [26, 28, 29],
            "awaken": [40, 41, 47],
        },
        "vicCell": 47,
        "hasVfx31": False,
    },
    "edo_minato": {
        "moves": {
            "U": [32, 33, 35, 36, 37, 38],
            "WU": [24, 25, 26, 27, 28, 29, 30],
            "SU": [32, 33, 34, 35, 37, 39],
            "I": [24, 27, 28, 29, 30, 31],
            "WI": [32, 33, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 45],
            "AI": [24, 29, 30],
            "awaken": [40, 41, 47],
        },
        "vicCell": 47,
        "hasVfx31": False,
    },
    "edo_nagato": {
        "moves": {
            "U": [24, 25, 26, 27, 28],
            "WU": [32, 33, 34],
            "SU": [35, 36, 37, 38, 39],
            "I": [35, 36, 37, 38, 39],
            "WI": [24, 25, 26, 27, 28, 29, 30, 31],
            "SI": [40, 41, 42, 43, 44],
            "AI": [25, 26, 27],
            "awaken": [40, 41, 46],
        },
        "vicCell": 46,
        "hasVfx31": False,
    },
    "gaara_kid": {
        "moves": {
            "U": [24, 25, 26, 27],
            "WU": [32, 33, 34],
            "SU": [35, 36, 37],
            "I": [24, 26, 27, 28, 29, 30, 31],
            "WI": [35, 36, 37],
            "SI": [40, 41, 42, 43],
            "AI": [32, 33, 34],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "gate6_lee": {
        "moves": {
            "U": [24, 25, 26, 27, 28],
            "WU": [32, 33, 34, 35, 36],
            "SU": [24, 25, 26, 27],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [28, 29, 30],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "guy": {
        "moves": {
            "U": [32, 35, 36, 37, 38],
            "WU": [32, 33, 35, 36, 37],
            "SU": [35, 36, 37, 38, 39],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 40, 41],
            "SI": [32, 33, 34, 40, 41, 38],
            "AI": [17, 18, 22],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    # --- Sheet 02 ---
    "guy_gate8": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29],
            "WU": [32, 33, 34, 35, 36],
            "SU": [35, 36, 37, 38, 39],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42],
            "AI": [36, 37, 38],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "hinata_kid": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30],
            "WU": [40, 41, 42, 43, 44],
            "SU": [32, 33, 34, 35, 36, 37, 38, 39],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [32, 36, 37],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "hokage_naruto": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30],
            "WU": [32, 33, 34, 35, 36],
            "SU": [32, 33, 34, 35, 37, 38, 39],
            "I": [24, 26, 27, 28, 29, 30],
            "WI": [40, 41, 42, 43],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [41, 42, 43],
        },
        "vicCell": 45,
        "hasVfx31": True,
    },
    "ino_kid": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [24, 25, 26, 27, 28, 29, 30],
            "SU": [24, 26, 27, 28, 29, 30],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [32, 34, 35, 36, 37, 38],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [36, 37, 38],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "isshiki": {
        "moves": {
            "U": [24, 25, 27, 28, 29, 30, 31],
            "WU": [24, 26, 27, 28, 29, 30],
            "SU": [40, 41],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34],
            "SI": [32, 33, 34, 40, 41],
            "AI": [32, 33, 34],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "itachi": {
        "moves": {
            "U": [24, 25, 26],
            "WU": [28, 29, 30],
            "SU": [28, 29, 30],
            "I": [32, 33, 34, 38, 39],
            "WI": [40, 41, 42, 43],
            "SI": [37, 38, 39, 40, 41, 44, 45],
            "AI": [26, 43, 24],
        },
        "vicCell": 0,
        "hasVfx31": True,
    },
    # --- Sheet 03 ---
    "juubidara": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [32, 33, 34, 35],
            "SU": [36, 37, 38, 39],
            "I": [32, 33, 34, 35, 45, 46],
            "WI": [24, 25, 26, 27, 28, 29, 30],
            "SI": [40, 41, 42, 43, 44],
            "AI": [36, 37, 38],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "kaguya": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [24, 25, 26, 28, 29],
            "SU": [32, 33, 34, 35, 36],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36],
            "SI": [40, 41, 42],
            "AI": [27, 28, 29],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "kakashi": {
        "moves": {
            "U": [32, 33, 29, 30],
            "WU": [24, 25, 26, 27, 28, 29, 30, 31],
            "SU": [36, 37, 38],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 29, 30, 31],
            "SI": [40, 41, 42, 43],
            "AI": [28, 29, 30],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "kakashi_kid": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30],
            "WU": [24, 25, 26, 27, 28, 29, 30, 31],
            "SU": [24, 26, 28, 29, 30, 31],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [41, 42, 43],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "kakuzu": {
        "moves": {
            "U": [32, 33, 34, 35, 36, 37, 38],
            "WU": [24, 25, 26, 27, 28, 29, 30],
            "SU": [24, 25, 26, 27, 28],
            "I": [24, 25, 26, 27, 28, 29, 30],
            "WI": [32, 33, 34, 35, 36, 37, 38],
            "SI": [40, 41, 42, 43, 44],
            "AI": [32, 37, 38],
        },
        "vicCell": 0,
        "hasVfx31": True,
    },
    "kankuro": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [24, 25, 26, 29, 30, 31],
            "SU": [40, 43, 44],
            "I": [24, 25, 26, 27, 28, 39],
            "WI": [40, 43, 44, 39],
            "SI": [40, 41, 42, 43, 44],
            "AI": [27, 29, 30],
        },
        "vicCell": 44,
        "hasVfx31": False,
    },
    # --- Sheet 04 ---
    "karma_boruto": {
        "moves": {
            "U": [24, 25, 26, 28, 29, 30, 31],
            "WU": [32, 33, 34, 35, 36, 37, 38],
            "SU": [32, 33, 34, 35, 36],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [40, 41, 42, 43, 44],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [42, 43, 44],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "kawaki": {
        "moves": {
            "U": [24, 25, 26, 27, 28],
            "WU": [24, 25, 29, 30, 31],
            "SU": [32, 33, 34, 35, 36, 37],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 36, 37, 38, 39],
            "AI": [20, 21, 22],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "kcm_naruto": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [32, 33, 34, 35, 36, 37],
            "SU": [24, 25, 26, 27, 28],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [24, 26, 27, 28, 29, 30, 31],
            "SI": [40, 41, 42, 43, 44],
            "AI": [36, 37, 38],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "kiba": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [32, 33, 34, 35, 36, 37, 38, 39],
            "SU": [24, 25, 26, 30, 31],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [40, 41, 42, 43, 45],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [24, 26, 27],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "kiba_kid": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [32, 33, 34, 35, 36, 37, 38, 39],
            "SU": [24, 25, 26, 27, 28],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [24, 28, 29],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "killerbee": {
        "moves": {
            "U": [32, 33, 34],
            "WU": [32, 35, 36, 37, 38, 39],
            "SU": [32, 33, 34],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [35, 36, 37, 38, 39, 45],
            "SI": [40, 41, 42, 43, 44],
            "AI": [18, 19, 22],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    # --- Sheet 05 ---
    "kimimaro": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [35, 36, 37, 38, 39],
            "SU": [32, 33, 34],
            "I": [32, 35, 36, 37, 38, 39],
            "WI": [35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43],
            "AI": [21, 22, 38],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "kisame": {
        "moves": {
            "U": [24, 26, 27],
            "WU": [24, 32, 33],
            "SU": [24, 32, 33, 40],
            "I": [24, 26, 27, 32, 33],
            "WI": [24, 32, 33, 40],
            "SI": [24, 26, 27, 32, 33, 40],
            "AI": [17, 18, 22],
        },
        "vicCell": 0,
        "hasVfx31": True,
    },
    "konan": {
        "moves": {
            "U": [24, 25, 26, 27, 28],
            "WU": [24, 25, 29, 30, 31],
            "SU": [32, 33, 34, 35, 36],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [24, 25, 26],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "kurama_naruto": {
        "moves": {
            "U": [24, 29, 30, 31],
            "WU": [32, 33, 34, 35],
            "SU": [24, 29, 30, 31],
            "I": [32, 33, 34, 35, 36, 37, 38],
            "WI": [24, 29, 30, 31, 36, 37, 38],
            "SI": [40, 41, 42, 43, 44],
            "AI": [32, 36, 37],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "madara": {
        "moves": {
            "U": [24, 25, 26, 29, 30, 31],
            "WU": [34, 35, 44, 45],
            "SU": [32, 33, 36, 37],
            "I": [24, 25, 26, 29, 30, 31],
            "WI": [34, 35, 36, 37, 38, 44, 45],
            "SI": [40, 41, 44, 45],
            "AI": [40, 41, 44],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "mei": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29],
            "WU": [32, 33, 34, 35, 36, 37],
            "SU": [40, 32, 33, 34],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 27, 28, 29, 30, 31],
            "AI": [27, 28, 29],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    # --- Sheet 06 ---
    "minato": {
        "moves": {
            "U": [24, 32, 33, 34, 40],
            "WU": [24, 27, 28, 29, 30, 31],
            "SU": [32, 35, 37, 39],
            "I": [24, 27, 28, 29, 30, 31],
            "WI": [40, 41, 42, 43],
            "SI": [40, 41, 42, 43, 45],
            "AI": [27, 29, 30],
            "awaken": [40, 41, 47],
        },
        "vicCell": 47,
        "hasVfx31": False,
    },
    "mitsuki": {
        "moves": {
            "U": [24, 25, 26],
            "WU": [32, 33, 34, 35, 36, 37, 38, 39],
            "SU": [24, 27, 28, 29, 30, 31],
            "I": [24, 25, 26, 27, 28, 29],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43],
            "AI": [25, 26, 35],
            "awaken": [40, 41, 47],
        },
        "vicCell": 47,
        "hasVfx31": False,
    },
    "momoshiki": {
        "moves": {
            "U": [24, 25, 39],
            "WU": [24, 25, 32, 35],
            "SU": [24, 25, 40],
            "I": [24, 25, 32, 35, 39],
            "WI": [32, 35, 39, 40],
            "SI": [32, 35, 39, 40],
            "AI": [40, 32, 35],
        },
        "vicCell": 0,
        "hasVfx31": True,
    },
    "naruto": {
        "moves": {
            "U": [24, 25, 26, 27, 28],
            "WU": [24, 25, 26, 27, 28, 29, 30],
            "SU": [24, 25, 31],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 39],
            "SI": [40, 41, 42],
            "AI": [32, 35, 36],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "naruto_kid": {
        "moves": {
            "U": [24, 25, 26, 27, 28],
            "WU": [32, 33, 34, 35, 36, 37, 38],
            "SU": [24, 25, 26, 27, 28, 29, 30, 31],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [24, 25, 26, 27, 28, 29, 30, 31],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [37, 38, 39],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "neji": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30],
            "WU": [24, 25, 26, 27, 28, 29, 30, 31],
            "SU": [32, 33, 34, 35, 36, 37, 38, 39],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [24, 27, 28],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    # --- Sheet 07 ---
    "neji_kid": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [40, 41, 42, 43, 44],
            "SU": [32, 33, 34, 35, 36, 37, 38, 39],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [32, 35, 37],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "obito": {
        "moves": {
            "U": [32, 33, 34, 35, 36, 37],
            "WU": [40, 41, 42],
            "SU": [24, 25, 26, 29, 30, 31],
            "I": [40, 41, 42],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [24, 43, 44, 45],
            "AI": [35, 36, 37],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "obito_kid": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [40, 41, 42, 43, 44],
            "SU": [32, 33, 34, 35, 36, 37],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44],
            "AI": [35, 36, 37],
            "awaken": [40, 41, 47],
        },
        "vicCell": 47,
        "hasVfx31": False,
    },
    "onoki": {
        "moves": {
            "U": [24, 25, 26, 28, 29, 30, 31],
            "WU": [32, 33, 34, 35, 36, 37, 38, 39],
            "SU": [24, 25, 26, 28],
            "I": [40, 41, 42, 43],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [32, 34, 36, 38, 39, 42, 43],
            "AI": [41, 42, 43],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "orochimaru": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [24, 38, 39],
            "SU": [32, 33, 34, 35],
            "I": [24, 38, 39],
            "WI": [32, 33, 34, 35, 36, 37],
            "SI": [44, 45, 28, 29, 30],
            "AI": [27, 28, 29],
            "awaken": [44, 45, 47],
        },
        "vicCell": 47,
        "hasVfx31": False,
    },
    "pain": {
        "moves": {
            "U": [24, 25, 27, 28],
            "WU": [24, 25, 26],
            "SU": [27, 28, 29, 30, 31],
            "I": [27, 28, 29, 30, 31],
            "WI": [35, 36, 37, 38, 39],
            "SI": [40, 41, 43, 44],
            "AI": [28, 29, 30, 31],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    # --- Sheet 08 ---
    "raikage": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29],
            "WU": [24, 25, 26, 27, 28, 29, 30],
            "SU": [32, 33, 34, 35, 36, 37],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [34, 35, 36],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "rinne_sasuke": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30],
            "WU": [24, 25, 26, 27, 28, 29, 30, 31],
            "SU": [32, 33, 34, 35, 36],
            "I": [32, 36, 37, 38, 39],
            "WI": [32, 33, 34, 35, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [28, 29, 30],
            "awaken": [40, 41, 47],
        },
        "vicCell": 47,
        "hasVfx31": False,
    },
    "rocklee": {
        "moves": {
            "U": [24, 25, 26, 27],
            "WU": [24, 25, 26, 27, 28],
            "SU": [32, 33, 34, 35, 36],
            "I": [24, 25, 26, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [29, 30, 31],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "rocklee_kid": {
        "moves": {
            "U": [24, 25, 26, 27],
            "WU": [24, 25, 26, 29, 30, 31],
            "SU": [24, 27, 28, 29, 30],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [32, 36, 37],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "sage_hashirama": {
        "moves": {
            "U": [24, 25, 32, 33],
            "WU": [24, 25, 32, 33],
            "SU": [32, 33, 40, 41],
            "I": [24, 25, 40, 41],
            "WI": [24, 25, 32, 33, 40, 41],
            "SI": [40, 41, 32, 33],
            "AI": [32, 33, 24, 25],
        },
        "vicCell": 0,
        "hasVfx31": True,
    },
    "sage_naruto": {
        "moves": {
            "U": [32, 33, 34, 35],
            "WU": [24, 25, 26, 27, 28, 29],
            "SU": [32, 35, 36, 39],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 35, 36, 39],
            "SI": [40, 41, 42, 43, 45],
            "AI": [41, 42, 43],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    # --- Sheet 09 ---
    "sai": {
        "moves": {
            "U": [24, 25, 26, 31],
            "WU": [24, 25, 26, 31],
            "SU": [32, 33, 34],
            "I": [24, 25, 26, 32, 33],
            "WI": [40, 41, 31],
            "SI": [40, 41, 33, 34],
            "AI": [32, 33, 40, 41],
        },
        "vicCell": 31,
        "hasVfx31": False,
    },
    "sakura": {
        "moves": {
            "U": [24, 25, 26, 27, 28],
            "WU": [24, 25, 26, 27, 28],
            "SU": [24, 25, 26, 27, 28, 31],
            "I": [24, 25, 26, 27, 28, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 28],
            "AI": [25, 27, 28],
        },
        "vicCell": 31,
        "hasVfx31": False,
    },
    "sakura_kid": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29],
            "WU": [32, 33, 34, 35, 36, 37],
            "SU": [24, 26, 27, 28, 29],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [24, 25, 26, 27, 28, 29],
            "SI": [40, 41, 42, 43, 44],
            "AI": [24, 26, 27],
        },
        "vicCell": 0,
        "hasVfx31": True,
    },
    "sarada": {
        "moves": {
            "U": [24, 25, 26, 27],
            "WU": [32, 35, 36, 37, 38, 39],
            "SU": [28, 29, 30, 31],
            "I": [28, 29, 30, 31],
            "WI": [24, 25, 26, 27],
            "SI": [40, 41, 42, 43, 44],
            "AI": [25, 26, 27],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "sasori": {
        "moves": {
            "U": [24, 25, 26, 27],
            "WU": [28, 29, 30, 31],
            "SU": [28, 29, 30, 31],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 40, 41, 42],
            "SI": [40, 41, 42, 43, 44],
            "AI": [32, 40, 41, 42],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "sasuke": {
        "moves": {
            "U": [24, 32, 33],
            "WU": [40, 41, 42],
            "SU": [34, 35, 36, 37, 38, 39],
            "I": [24, 25, 26, 27, 28, 29],
            "WI": [40, 41, 42],
            "SI": [43, 44, 45],
            "AI": [40, 41, 42],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    # --- Sheet 10 ---
    "sasuke_kid": {
        "moves": {
            "U": [24, 25, 26, 27],
            "WU": [32, 33, 34, 35, 36, 37, 38],
            "SU": [26, 28, 29, 30, 31],
            "I": [40, 41, 42, 43, 44],
            "WI": [24, 25, 26, 27, 28, 29],
            "SI": [32, 33, 34, 35, 38, 39],
            "AI": [19, 20, 21, 22],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "shikamaru": {
        "moves": {
            "U": [24, 25, 26, 28, 29, 30],
            "WU": [24, 25, 28, 29, 30, 31],
            "SU": [40, 41, 42, 43, 44],
            "I": [24, 25, 26, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44],
            "AI": [18, 41, 44],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "shikamaru_kid": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [32, 33, 34],
            "SU": [32, 33, 34],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43],
            "AI": [32, 33, 34],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "shino": {
        "moves": {
            "U": [24, 25, 26, 27, 31],
            "WU": [24, 25, 26, 27],
            "SU": [32, 33, 34, 35],
            "I": [24, 25, 26, 27, 31],
            "WI": [32, 33, 34, 35],
            "SI": [40, 41, 34, 35],
            "AI": [24, 26, 27],
        },
        "vicCell": 31,
        "hasVfx31": False,
    },
    "shino_kid": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [24, 25, 26, 27, 28, 29],
            "SU": [32, 33, 34, 35, 39],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 39],
            "SI": [40, 41, 42, 43],
            "AI": [41, 42, 43],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "shisui": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 30, 31],
            "WU": [32, 33, 34, 35, 36],
            "SU": [32, 33, 34, 35, 36],
            "I": [24, 25, 26, 27, 28, 30, 31],
            "WI": [40, 41, 42, 43, 44, 45],
            "SI": [37, 38, 39, 40, 41, 44, 45],
            "AI": [26, 27, 28],
        },
        "vicCell": 31,
        "hasVfx31": False,
    },
    # --- Sheet 11 ---
    "sixpaths_naruto": {
        "moves": {
            "U": [32, 33, 34, 35, 36, 37, 38, 39],
            "WU": [24, 25, 26, 27],
            "SU": [32, 33, 34, 35, 36],
            "I": [24, 25, 26, 27],
            "WI": [24, 25, 26, 27, 43],
            "SI": [40, 41, 43],
            "AI": [36, 37, 38, 39],
        },
        "vicCell": 0,
        "hasVfx31": True,
    },
    "sixtails_naruto": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [32, 33, 34, 35, 36, 37],
            "SU": [24, 25, 26, 29, 30, 31],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [32, 33, 34, 35, 36, 37, 38],
            "SI": [40, 41, 42, 43, 44],
            "AI": [35, 36, 37],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "suigetsu": {
        "moves": {
            "U": [24, 25, 26, 27],
            "WU": [32, 33, 36, 37],
            "SU": [32, 33, 36],
            "I": [28, 29, 30, 31],
            "WI": [36, 37, 38, 39],
            "SI": [28, 29, 30, 31, 37, 38],
            "AI": [18, 22, 30],
            "awaken": [32, 36, 47],
        },
        "vicCell": 47,
        "hasVfx31": False,
    },
    "taka_sasuke": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [32, 33, 34, 35, 36, 37, 38, 39],
            "SU": [32, 33, 34, 35, 36],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [40, 43, 44],
            "awaken": [40, 41, 47],
        },
        "vicCell": 47,
        "hasVfx31": False,
    },
    "temari": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [32, 33, 34, 35, 36, 37, 38],
            "SU": [24, 25, 26, 27, 28],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [40, 41, 42, 43, 44],
            "SI": [32, 33, 34, 35, 36, 37, 38],
            "AI": [27, 28, 29, 30],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "tenten": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [24, 25, 26, 27, 28, 29],
            "SU": [24, 25, 26, 30, 31],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [40, 41, 42, 43, 44],
            "SI": [32, 33, 34, 35, 36, 37, 38, 39],
            "AI": [22, 27, 28, 29],
            "awaken": [40, 41, 47],
        },
        "vicCell": 47,
        "hasVfx31": False,
    },
    # --- Sheet 12 ---
    "tenten_kid": {
        "moves": {
            "U": [32, 33, 34, 35, 36, 37, 38, 39],
            "WU": [24, 25, 26, 27, 28, 29, 30, 31],
            "SU": [32, 33, 34, 35, 36, 37],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [22, 32, 36],
            "awaken": [40, 41, 47],
        },
        "vicCell": 47,
        "hasVfx31": False,
    },
    "tobirama": {
        "moves": {
            "U": [24, 25, 29, 30, 31],
            "WU": [35, 36, 37, 38, 39],
            "SU": [24, 25, 29, 31],
            "I": [24, 25, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 39],
            "SI": [40, 41, 42, 43],
            "AI": [29, 30, 31],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "toneri": {
        "moves": {
            "U": [32, 33, 34, 35, 36, 37, 38, 39],
            "WU": [24, 25, 26, 27, 28, 29, 30, 31],
            "SU": [32, 33, 34, 38, 39],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [24, 25, 26, 27, 28, 29, 30, 31],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [28, 29, 30],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "tsunade": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [35, 36, 37, 38, 39],
            "SU": [40, 41],
            "I": [24, 25, 26, 27, 28, 29, 43, 44],
            "WI": [32, 33, 34, 45],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [22, 27, 28],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "valley_madara": {
        "moves": {
            "U": [24, 25, 26, 27],
            "WU": [32, 33, 34, 35, 36, 37],
            "SU": [38, 39],
            "I": [24, 25, 26, 27],
            "WI": [32, 33, 34, 35, 36, 37],
            "SI": [40, 41, 42, 45],
            "AI": [24, 26, 27],
        },
        "vicCell": 0,
        "hasVfx31": True,
    },
    "war_obito": {
        "moves": {
            "U": [24, 25, 27, 28, 29],
            "WU": [32, 33, 34, 35, 36],
            "SU": [37, 38, 39],
            "I": [32, 33, 34, 35, 36],
            "WI": [24, 25, 27, 28, 29],
            "SI": [40, 41, 42],
            "AI": [24, 28, 29],
        },
        "vicCell": 0,
        "hasVfx31": True,
    },
    # --- Draw2 16 new forms ---
    "anbu_kakashi": {
        "moves": {
            "U": [24, 25, 26, 45],
            "WU": [24, 25, 26, 27, 28, 29, 30, 31],
            "SU": [32, 33, 36],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [40, 41, 42, 43],
            "SI": [40, 41, 42, 43, 45],
            "AI": [28, 29, 30],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "ashura": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [24, 25, 26, 27, 28, 29, 30],
            "SU": [32, 33, 34, 35],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [26, 28, 29],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "baryon": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [24, 25, 26, 27, 28, 29],
            "SU": [32, 33, 34, 35, 36, 37],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [40, 41, 42, 43, 44],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [20, 22, 23],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "choji": {
        "moves": {
            "U": [32, 33, 34, 35, 36, 37],
            "WU": [24, 25, 26, 27, 28, 29, 30, 31],
            "SU": [32, 33, 34, 35, 36, 37, 38, 39],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [40, 41, 42, 43, 44, 45],
            "SI": [24, 25, 26, 27, 28, 29, 30, 31],
            "AI": [32, 33, 35],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "deidara": {
        "moves": {
            "U": [24, 25],
            "WU": [24, 25, 32],
            "SU": [24, 25, 40],
            "I": [32, 34],
            "WI": [32, 34, 40],
            "SI": [40, 43, 46],
            "AI": [25, 24, 32],
            "awaken": [40, 43, 46],
        },
        "vicCell": 46,
        "hasVfx31": True,
    },
    "gaara": {
        "moves": {
            "U": [24, 25, 26],
            "WU": [24, 25, 26],
            "SU": [27, 28, 29, 30],
            "I": [27, 28, 29, 30, 31],
            "WI": [32, 33],
            "SI": [40, 41, 45],
            "AI": [24, 25, 26],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "haku": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [32, 33, 34, 35, 37, 38, 39],
            "SU": [32, 33, 34, 35],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44],
            "AI": [20, 29, 30],
        },
        "vicCell": 39,
        "hasVfx31": False,
    },
    "hashirama": {
        "moves": {
            "U": [32, 33, 34, 35, 36, 37, 38, 39],
            "WU": [24, 25, 26, 27, 28, 29],
            "SU": [24, 25, 26, 27, 40],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [24, 25, 40, 45],
            "SI": [24, 25, 26, 27, 40, 45],
            "AI": [24, 25, 26],
            "awaken": [24, 25, 46],
        },
        "vicCell": 46,
        "hasVfx31": True,
    },
    "hidan": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [24, 25, 26, 27, 28, 29],
            "SU": [32, 33, 34, 35, 36, 37],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 35, 36, 37, 38, 39],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [20, 21, 24],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "hinata": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [32, 33, 34, 35, 36],
            "SU": [32, 33, 37, 38, 39],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [32, 33, 37, 38, 39],
            "SI": [40, 41, 42, 43, 45],
            "AI": [27, 28, 29],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "hiruzen": {
        "moves": {
            "U": [24, 25, 26],
            "WU": [32, 33, 34, 35, 36, 37, 39],
            "SU": [24, 25, 26],
            "I": [32, 33, 34, 35, 36, 37, 39],
            "WI": [40, 41, 42, 43],
            "SI": [40, 41, 42, 43, 39],
            "AI": [32, 35, 37],
        },
        "vicCell": 39,
        "hasVfx31": True,
    },
    "indra": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [32, 33, 34, 45],
            "SU": [32, 35, 36, 37, 38, 39],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [32, 33, 34, 43, 44, 45],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [25, 26, 31],
        },
        "vicCell": 45,
        "hasVfx31": False,
    },
    "ino": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [24, 25, 26, 27, 28, 29],
            "SU": [24, 26, 27, 28, 29, 30],
            "I": [32, 33, 34, 35, 36, 37, 38, 39],
            "WI": [24, 25, 26, 27, 28, 29, 30, 31],
            "SI": [40, 41, 42, 43, 44, 45],
            "AI": [26, 27, 28],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "jiraiya": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29, 30, 31],
            "WU": [32, 33, 34, 35, 36, 37],
            "SU": [24, 25, 26, 27],
            "I": [24, 25, 26, 27, 28, 29, 30, 31],
            "WI": [40, 41, 42, 43],
            "SI": [24, 25, 28, 29, 30, 31],
            "AI": [35, 37, 42],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "juubito": {
        "moves": {
            "U": [24, 25, 26, 27, 28, 29],
            "WU": [40, 41, 42, 43, 44, 45],
            "SU": [24, 25, 30, 31],
            "I": [40, 41, 42, 43, 44, 45],
            "WI": [24, 25, 26, 27, 28, 29, 30, 31],
            "SI": [32, 33, 34, 35, 36, 37],
            "AI": [42, 43, 44],
        },
        "vicCell": 0,
        "hasVfx31": False,
    },
    "kabuto": {
        "moves": {
            "U": [37, 38, 39],
            "WU": [24, 25, 26, 27],
            "SU": [35, 36],
            "I": [24, 25, 26, 27],
            "WI": [40, 41, 42],
            "SI": [32, 33, 34, 40, 41, 42],
            "AI": [40, 41, 42],
        },
        "vicCell": 0,
        "hasVfx31": True,
    },
}


def merge_draw2() -> None:
    p2_path = ATLAS48_DIR / "part_draw2.json"
    if not p2_path.exists():
        print("[merge] part_draw2.json not found, skipping.")
        return
    p2 = json.loads(p2_path.read_text(encoding="utf-8"))
    new_forms = p2.get("forms", {})

    # Merge into atlas48/manifest.json (160x144, baseline 136, 1280x864)
    m_hd_path = ATLAS48_DIR / "manifest.json"
    m_hd = json.loads(m_hd_path.read_text(encoding="utf-8"))
    added_hd = 0
    for fid, entry in new_forms.items():
        if fid not in m_hd["forms"]:
            added_hd += 1
        m_hd["forms"][fid] = dict(entry)
    m_hd["forms"] = dict(sorted(m_hd["forms"].items()))
    m_hd_path.write_text(json.dumps(m_hd, indent=2) + "\n", encoding="utf-8")

    # Merge into atlas48_single/manifest.json (96x86, baseline 81, 768x516, scaled bodyH)
    m_sg_path = ATLAS48_SINGLE_DIR / "manifest.json"
    m_sg = json.loads(m_sg_path.read_text(encoding="utf-8"))
    added_sg = 0
    for fid, entry in new_forms.items():
        if fid not in m_sg["forms"]:
            added_sg += 1
        hd_body_h = entry.get("bodyH", 104)
        m_sg["forms"][fid] = {
            "w": 768,
            "h": 516,
            "bodyH": round(hd_body_h * 86 / 144),
            "hasVfx31": entry.get("hasVfx31", False),
            "vicCell": entry.get("vicCell", 0),
        }
    m_sg["forms"] = dict(sorted(m_sg["forms"].items()))
    m_sg_path.write_text(json.dumps(m_sg, indent=2) + "\n", encoding="utf-8")
    print(f"[merge] Merged {len(new_forms)} draw2 forms (added hd={added_hd}, single={added_sg}); total={len(m_hd['forms'])}")


def apply_verified() -> None:
    for mpath in (ATLAS48_DIR / "manifest.json", ATLAS48_SINGLE_DIR / "manifest.json"):
        data = json.loads(mpath.read_text(encoding="utf-8"))
        forms = data["forms"]
        updated = 0
        for fid, cfg in VERIFIED_FORMS.items():
            if fid not in forms:
                continue
            entry = forms[fid]
            if "moves" in cfg:
                entry["moves"] = cfg["moves"]
            if "vicCell" in cfg:
                entry["vicCell"] = cfg["vicCell"]
            if "hasVfx31" in cfg:
                entry["hasVfx31"] = cfg["hasVfx31"]
            updated += 1
        data["forms"] = dict(sorted(forms.items()))
        mpath.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        print(f"[apply] Updated {updated}/{len(forms)} forms in {mpath}")


def verify_manifests() -> None:
    m1 = json.loads((ATLAS48_DIR / "manifest.json").read_text(encoding="utf-8"))
    m2 = json.loads((ATLAS48_SINGLE_DIR / "manifest.json").read_text(encoding="utf-8"))
    assert set(m1["forms"].keys()) == set(m2["forms"].keys()), "Form keys mismatch!"
    assert m1["cell"] == [160, 144] and m1["baseline"] == 136, f"HD manifest header changed: {m1['cell']}"
    assert m2["cell"] == [96, 86] and m2["baseline"] == 81, f"Single manifest header changed: {m2['cell']}"
    for fid in sorted(m1["forms"].keys()):
        f1, f2 = m1["forms"][fid], m2["forms"][fid]
        assert f1["w"] == 1280 and f1["h"] == 864, f"Bad HD dims for {fid}"
        assert f2["w"] == 768 and f2["h"] == 516, f"Bad single dims for {fid}"
        assert f1.get("moves") == f2.get("moves"), f"moves mismatch for {fid}"
        assert f1.get("vicCell") == f2.get("vicCell"), f"vicCell mismatch for {fid}"
        assert f1.get("hasVfx31") == f2.get("hasVfx31"), f"hasVfx31 mismatch for {fid}"
        mv = f1.get("moves")
        assert mv and all(k in mv and len(mv[k]) >= 1 for k in ("U", "WU", "SU", "I", "WI", "SI", "AI")), f"Incomplete moves for {fid}: {mv}"
        for k, seq in mv.items():
            for idx in seq:
                assert 0 <= idx <= 47, f"Out-of-range frame {idx} in {fid}.{k}"
    print(f"[verify] PASS: All {len(m1['forms'])} forms have synced, valid moves/vicCell/hasVfx31 in both manifests!")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sheets", action="store_true")
    ap.add_argument("--merge-draw2", action="store_true")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--verify", action="store_true")
    args = ap.parse_args()
    if args.merge_draw2:
        merge_draw2()
    if args.sheets:
        make_contact_sheets()
    if args.apply:
        apply_verified()
    if args.verify:
        verify_manifests()
    if not (args.sheets or args.merge_draw2 or args.apply or args.verify):
        make_contact_sheets()


if __name__ == "__main__":
    main()
