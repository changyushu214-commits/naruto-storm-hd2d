#!/usr/bin/env python3
"""Build OpenAI cross-model anti-drift handoff package from all 96 HD 48-frame sheets.

Generates:
  - work/team8_anim/openai_handoff/anchors/<id>_anchor.png  (96 crisp 3-panel character lock cards)
  - work/team8_anim/openai_handoff/manifest_96.json         (96 characters: palette, 6 moves, Sheet B & C prompts)
"""
from __future__ import annotations

import json
import os
import re
from collections import Counter
from pathlib import Path
from PIL import Image, ImageChops

REPO = Path("/home/antigravity/changyushu214-commits/naruto-storm-hd2d")
SHEETS_DIR = REPO / "work/team8_anim/hd_sheets"
MOVES_MD = REPO / "work/team6_audit/moves_audit_v12.md"
OUT_DIR = REPO / "work/team8_anim/openai_handoff"
ANCHORS_DIR = OUT_DIR / "anchors"


def parse_moves(md_path: Path) -> dict[str, dict[str, str]]:
    """Parse canonical 6-slot moves (U, WU, SU, I, WI, SI) per character ID."""
    moves: dict[str, dict[str, str]] = {}
    pat = re.compile(
        r"^\|\s*`([^`]+)`\s*\|\s*`(U|WU|SU|I|WI|SI)`\s*\|\s*[^|]+\|\s*`([^`]+)`\s*\|\s*([^|]+)\|"
    )
    if not md_path.exists():
        return moves
    for line in md_path.read_text(encoding="utf-8").splitlines():
        m = pat.match(line.strip())
        if not m:
            continue
        raw_id, slot, move_id, desc = m.groups()
        # Handle awakening entries like `kakashi (dms_kakashi)` -> `dms_kakashi`
        paren = re.search(r"\(([^)]+)\)", raw_id)
        cid = paren.group(1).strip() if paren else raw_id.strip()
        moves.setdefault(cid, {})[slot] = f"{move_id}: {desc.strip()}"
    return moves


def extract_cell(img: Image.Image, row: int, col: int, rows: int = 6, cols: int = 8) -> Image.Image:
    w, h = img.size
    cw, ch = w / cols, h / rows
    x0 = int(round(col * cw))
    y0 = int(round(row * ch))
    x1 = int(round((col + 1) * cw))
    y1 = int(round((row + 1) * ch))
    return img.crop((x0, y0, x1, y1))


def tight_crop_white(cell: Image.Image, thresh: int = 242, pad: int = 4) -> Image.Image:
    rgb = cell.convert("RGB")
    bg = Image.new("RGB", rgb.size, (255, 255, 255))
    diff = ImageChops.difference(rgb, bg).convert("L")
    mask = diff.point(lambda p: 255 if p > (255 - thresh) else 0)
    bbox = mask.getbbox()
    if not bbox:
        return rgb
    x0 = max(0, bbox[0] - pad)
    y0 = max(0, bbox[1] - pad)
    x1 = min(rgb.width, bbox[2] + pad)
    y1 = min(rgb.height, bbox[3] + pad)
    return rgb.crop((x0, y0, x1, y1))


def extract_palette_hex(panels: list[Image.Image], k: int = 8) -> list[str]:
    """Extract top dominant non-white, non-outline character colors (quantized to 16-step buckets)."""
    counts: Counter[tuple[int, int, int]] = Counter()
    fallback: Counter[tuple[int, int, int]] = Counter()
    for p in panels:
        for r, g, b in p.convert("RGB").getdata():
            if r > 232 and g > 232 and b > 232:
                continue
            qr, qg, qb = (r // 16) * 16 + 8, (g // 16) * 16 + 8, (b // 16) * 16 + 8
            fallback[(qr, qg, qb)] += 1
            if r < 36 and g < 36 and b < 36:
                continue
            counts[(qr, qg, qb)] += 1

    src = counts if counts else fallback
    # Deduplicate visually close colors (Euclidean distance >= 32)
    selected: list[tuple[int, int, int]] = []
    for rgb, _ in src.most_common(120):
        if all(sum((a - b) ** 2 for a, b in zip(rgb, s)) >= 32 ** 2 for s in selected):
            selected.append(rgb)
        if len(selected) >= k:
            break
    return [f"#{r:02X}{g:02X}{b:02X}" for r, g, b in selected]


def build_anchor_card(sheet_path: Path, out_path: Path) -> tuple[list[str], tuple[int, int]]:
    """Build crisp 3-panel 2x upscaled character anchor card (Idle, Run, Melee Attack)."""
    img = Image.open(sheet_path).convert("RGB")
    # Row 0 Col 0 (Idle), Row 0 Col 4 (Run), Row 2 Col 1 (Melee Attack)
    raw_panels = [
        tight_crop_white(extract_cell(img, 0, 0)),
        tight_crop_white(extract_cell(img, 0, 4)),
        tight_crop_white(extract_cell(img, 2, 1)),
    ]
    palette = extract_palette_hex(raw_panels, k=8)

    # Upscale 2x with NEAREST to preserve crisp pixel-art edges and outlines
    scaled = [p.resize((p.width * 2, p.height * 2), Image.Resampling.NEAREST) for p in raw_panels]
    cell_w = max(p.width for p in scaled) + 32
    cell_h = max(p.height for p in scaled) + 32
    canvas = Image.new("RGB", (cell_w * 3, cell_h), (255, 255, 255))
    for i, p in enumerate(scaled):
        ox = i * cell_w + (cell_w - p.width) // 2
        oy = cell_h - p.height - 16  # bottom-align feet
        canvas.paste(p, (ox, oy))
    canvas.save(out_path, format="PNG", optimize=True)
    return palette, img.size


def make_sheet_b_prompt(cid: str, palette_hex: list[str]) -> str:
    pal_str = ", ".join(palette_hex)
    return (
        f"STRICT CHARACTER & STYLE LOCK: Keep the EXACT character design, face, hair, outfit, "
        f"chibi-action proportions, crisp dark pixel-art outline (#181620), and shading style of '{cid}' "
        f"from the two attached reference images (Image 1 = 3-panel high-res character anchor card; "
        f"Image 2 = original 48-frame Sheet A). STRICT COLOR PALETTE LOCK: use ONLY the character's "
        f"original colors ({pal_str}) plus dark outline #181620; NO painterly gradients, NO anime cel-shading "
        f"style drift, NO redesigning clothes or hair. "
        f"Output a 16:9 (1536x1024 or 1344x756) 2D retro pixel-art fighting game expansion sprite sheet "
        f"(Sheet B: Smooth Locomotion, Jump & Melee Taijutsu Fluency) on a PURE FLAT SOLID WHITE background "
        f"(#FFFFFF) with ZERO text, ZERO grid lines, ZERO borders. Arrange 6 clean horizontal rows x 8 evenly "
        f"spaced right-facing frames (48 frames total), matching the exact sprite scale of Image 2: "
        f"Row 1: 8-frame ultra-smooth ninja running cycle (full stride loop, alternating arms/legs, subtle cloth/hair flow). "
        f"Row 2: 4-frame idle breathing & subtle weight shift + 2-frame dash startup & brake skid + 2-frame quick turn-around pivot. "
        f"Row 3: 8-frame complete jump & aerial recovery arc (deep takeoff crouch, upward launch, double-jump somersault, apex hang, fast-fall dive, impact landing squash, forward roll recovery, tech-roll). "
        f"Row 4: 8-frame Light & Heavy Punch Combo (4-frame Jab: anticipation -> smear strike -> impact hold -> follow-through; 4-frame Heavy Cross/Weapon Strike: windup -> wide smear arc -> peak extension -> recovery). "
        f"Row 5: 8-frame Low & High Kick Combo (4-frame Low Sweep Kick with anticipation/smear/recovery; 4-frame Spinning Roundhouse / Rising Launcher Kick with clean motion arc). "
        f"Row 6: 8-frame Air Combo & Dash Attack (3-frame Air Light-to-Heavy Attack, 3-frame Air Downward Dive Slam, 2-frame High-Speed Dash Lunge Strike). "
        f"Every frame crisp sharp pixel art, consistent character height and ground baseline."
    )


def make_sheet_c_prompt(cid: str, palette_hex: list[str], char_moves: dict[str, str]) -> str:
    pal_str = ", ".join(palette_hex)
    u = char_moves.get("U", "signature forward ninjutsu projectile or rush")
    wu = char_moves.get("WU", "upward anti-air rising special jutsu")
    su = char_moves.get("SU", "defensive counter or ground-slam special jutsu")
    i_mv = char_moves.get("I", "horizontal high-speed super jutsu")
    wi = char_moves.get("WI", "rising skyward super jutsu")
    si = char_moves.get("SI", "ultimate ougi finishing technique")
    return (
        f"STRICT CHARACTER & STYLE LOCK: Keep the EXACT character design, face, hair, outfit, "
        f"chibi-action proportions, crisp dark pixel-art outline (#181620), and shading style of '{cid}' "
        f"from the two attached reference images (Image 1 = 3-panel high-res character anchor card; "
        f"Image 2 = original 48-frame Sheet A). STRICT COLOR PALETTE LOCK: keep the character's exact "
        f"original colors ({pal_str}) with crisp pixel-art shading and dark outline #181620; NO style drift. "
        f"Output a 16:9 (1536x1024 or 1344x756) 2D retro pixel-art fighting game Jutsu & Ultimate Breakdown "
        f"sprite sheet (Sheet C: 6 Canonical Moves x 8 Frames Each) on a PURE FLAT SOLID WHITE background "
        f"(#FFFFFF) with ZERO text, ZERO grid lines, ZERO borders. Arrange 6 clean horizontal rows x 8 evenly "
        f"spaced right-facing frames (48 frames total), dedicating 1 full 8-frame row to each canonical move "
        f"(hand seal/startup -> chakra charge -> launch/strike -> active peak -> follow-through/recovery): "
        f"Row 1 (Move U): 8-frame complete breakdown of [{u}]. "
        f"Row 2 (Move W+U): 8-frame complete breakdown of [{wu}]. "
        f"Row 3 (Move S+U): 8-frame complete breakdown of [{su}]. "
        f"Row 4 (Super I): 8-frame complete breakdown of [{i_mv}]. "
        f"Row 5 (Super W+I): 8-frame complete breakdown of [{wi}]. "
        f"Row 6 (Ultimate S+I): 8-frame dramatic breakdown of [{si}]. "
        f"Keep character silhouette crisp and readable in every frame; keep chakra/weapon/elemental VFX tight "
        f"and vibrant in matching pixel-art style so frames slice cleanly without overlapping neighboring cells."
    )


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    ANCHORS_DIR.mkdir(parents=True, exist_ok=True)
    moves_map = parse_moves(MOVES_MD)
    sheets = sorted(SHEETS_DIR.glob("*.jpg"))
    manifest = {
        "schema_version": "1.0",
        "total_characters": len(sheets),
        "grid_spec": {
            "rows": 6,
            "cols": 8,
            "frames_per_sheet": 48,
            "background": "#FFFFFF",
            "facing": "right",
            "recommended_size": "1536x1024",
            "input_fidelity": "high",
        },
        "canary_characters": ["naruto", "valley_madara", "sixtails_naruto"],
        "characters": [],
    }
    for sp in sheets:
        cid = sp.stem
        anchor_path = ANCHORS_DIR / f"{cid}_anchor.png"
        palette, (sw, sh) = build_anchor_card(sp, anchor_path)
        cmoves = moves_map.get(cid, {})
        manifest["characters"].append({
            "id": cid,
            "base_sheet": str(sp.relative_to(REPO)),
            "base_size": [sw, sh],
            "anchor_card": str(anchor_path.relative_to(REPO)),
            "palette_hex": palette,
            "moves": cmoves,
            "sheet_b_output": f"work/team8_anim/hd_sheets_b/{cid}.png",
            "sheet_c_output": f"work/team8_anim/hd_sheets_c/{cid}.png",
            "sheet_b_prompt": make_sheet_b_prompt(cid, palette),
            "sheet_c_prompt": make_sheet_c_prompt(cid, palette, cmoves),
        })

    manifest_path = OUT_DIR / "manifest_96.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Built {len(sheets)} anchor cards in {ANCHORS_DIR}")
    print(f"Wrote {manifest_path} ({manifest_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
