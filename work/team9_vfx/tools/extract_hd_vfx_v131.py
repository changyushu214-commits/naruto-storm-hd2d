#!/usr/bin/env python3
"""Extract & upgrade the comprehensive HD hand-drawn VFX library for Naruto Storm HD-2D v13.1.

Reads clean RGBA 48-frame sheets from `work/team8_anim/atlas48/*.webp` (1280x864, 8x6, cell 160x144),
preserves verified existing crisp parts, upgrades rough parts, extracts 33 new standalone hand-drawn
VFX motifs, writes tightly cropped & centered WebP files into `work/team9_vfx/hd_parts/*.webp`,
writes `work/team9_vfx/hd_parts/manifest_hd.json`, and renders a dark-background QA contact sheet
at `/tmp/vfx_hd_contact.png`.
"""

import colorsys
import json
import os
import pathlib
from collections import deque

import numpy as np
from PIL import Image, ImageDraw

REPO = pathlib.Path(__file__).resolve().parents[3]
ATLAS_DIR = REPO / "work" / "team8_anim" / "atlas48"
HD_DIR = REPO / "work" / "team9_vfx" / "hd_parts"
MANIFEST_PATH = HD_DIR / "manifest_hd.json"
CONTACT_PATH = pathlib.Path("/tmp/vfx_hd_contact.png")

CELL_W, CELL_H = 160, 144
WEBP_QUALITY = 86


def load_cell(sheet: str, cell: int) -> Image.Image:
    p = ATLAS_DIR / f"{sheet}.webp"
    if not p.exists():
        raise FileNotFoundError(f"Missing atlas48 sheet: {p}")
    im = Image.open(p).convert("RGBA")
    r, c = divmod(cell, 8)
    return im.crop((c * CELL_W, r * CELL_H, (c + 1) * CELL_W, (r + 1) * CELL_H))


def clean_enclosed_white_holes(im: Image.Image, thresh: int = 232, sat_max: float = 0.14) -> Image.Image:
    """Remove trapped near-white background pockets inside dark-outlined shapes (e.g. intertwined wood branches)."""
    arr = np.array(im, dtype=np.uint8)
    rgb = arr[:, :, :3].astype(np.float32)
    alpha = arr[:, :, 3]
    mx = rgb.max(axis=2)
    mn = rgb.min(axis=2)
    sat = (mx - mn) / np.maximum(mx, 1.0)
    is_white = (alpha > 10) & (mn >= thresh) & (sat <= sat_max)

    h, w = is_white.shape
    visited = np.zeros((h, w), dtype=bool)
    out = arr.copy()

    for y in range(h):
        for x in range(w):
            if is_white[y, x] and not visited[y, x]:
                q = deque([(y, x)])
                visited[y, x] = True
                comp = []
                while q:
                    cy, cx = q.popleft()
                    comp.append((cy, cx))
                    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and is_white[ny, nx] and not visited[ny, nx]:
                            visited[ny, nx] = True
                            q.append((ny, nx))
                # Clear trapped white pockets (typically 4..450 px) and feather their 1px rim
                if 3 <= len(comp) <= 600:
                    for cy, cx in comp:
                        out[cy, cx, 3] = 0
                    for cy, cx in comp:
                        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                            ny, nx = cy + dy, cx + dx
                            if 0 <= ny < h and 0 <= nx < w and out[ny, nx, 3] > 0:
                                r_, g_, b_ = int(out[ny, nx, 0]), int(out[ny, nx, 1]), int(out[ny, nx, 2])
                                if min(r_, g_, b_) > 185 and (max(r_, g_, b_) - min(r_, g_, b_)) < 40:
                                    out[ny, nx, 3] = int(out[ny, nx, 3] * 0.25)
    return Image.fromarray(out, "RGBA")


def defringe_white_halo(im: Image.Image) -> Image.Image:
    """Gently remove residual semi-transparent white edge fringe without harming bright white cores."""
    arr = np.array(im, dtype=np.uint8)
    alpha = arr[:, :, 3]
    h, w = alpha.shape

    # Pixels adjacent to transparent (alpha <= 8)
    trans = alpha <= 8
    adj = np.zeros((h, w), dtype=bool)
    adj[1:, :] |= trans[:-1, :]
    adj[:-1, :] |= trans[1:, :]
    adj[:, 1:] |= trans[:, :-1]
    adj[:, :-1] |= trans[:, 1:]

    rgb = arr[:, :, :3].astype(np.float32)
    mx = rgb.max(axis=2)
    mn = rgb.min(axis=2)
    sat = (mx - mn) / np.maximum(mx, 1.0)

    # Only attenuate faint, desaturated bright edge pixels
    fringe = adj & (alpha > 0) & (alpha < 170) & (mn > 215) & (sat < 0.10)
    out = arr.copy()
    out[fringe, 3] = (out[fringe, 3].astype(np.float32) * 0.35).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def crop_and_center(im: Image.Image, pad: int = 4, min_alpha: int = 10) -> Image.Image:
    """Tightly crop to visible content and center onto an even-dimensioned RGBA canvas."""
    arr = np.array(im, dtype=np.uint8)
    ys, xs = np.where(arr[:, :, 3] >= min_alpha)
    if len(xs) == 0:
        return im
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    cropped = im.crop((x0, y0, x1, y1))
    cw, ch = cropped.size
    tw = cw + pad * 2
    th = ch + pad * 2
    if tw % 2 == 1:
        tw += 1
    if th % 2 == 1:
        th += 1
    canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    canvas.alpha_composite(cropped, ((tw - cw) // 2, (th - ch) // 2))
    return canvas


def recolor_hand_drawn(
    im: Image.Image,
    target_hue_deg: float,
    sat_scale: float = 1.0,
    val_scale: float = 1.0,
    hue_spread: float = 0.25,
    ink_tint: float = 0.45,
) -> Image.Image:
    """Recolor a hand-drawn VFX sprite preserving white-hot cores, brushwork shading, and dark ink outlines."""
    arr = np.array(im, dtype=np.uint8)
    out = arr.copy()
    h_img, w_img, _ = arr.shape
    target_h = (target_hue_deg % 360.0) / 360.0

    # Find median hue of saturated midtone pixels as anchor
    rgb_f = arr[:, :, :3].astype(np.float32) / 255.0
    a = arr[:, :, 3]
    hues = []
    for y in range(h_img):
        for x in range(w_img):
            if a[y, x] > 120:
                r, g, b = rgb_f[y, x]
                hh, ss, vv = colorsys.rgb_to_hsv(r, g, b)
                if ss > 0.25 and 0.25 < vv < 0.95:
                    hues.append(hh)
    anchor_h = float(np.median(hues)) if hues else 0.55

    for y in range(h_img):
        for x in range(w_img):
            if a[y, x] == 0:
                continue
            r, g, b = rgb_f[y, x]
            hh, ss, vv = colorsys.rgb_to_hsv(r, g, b)
            # Compute wrapped delta from anchor hue
            dh = ((hh - anchor_h + 0.5) % 1.0) - 0.5
            new_h = (target_h + dh * hue_spread) % 1.0

            if vv > 0.88 and ss < 0.16:
                # Preserve pure bright core with subtle tint
                new_s = min(1.0, ss * 0.75)
                new_v = vv
            elif vv < 0.26:
                # Preserve crisp dark ink outline with subtle hue tint
                new_s = min(1.0, ss * ink_tint + 0.15)
                new_v = vv
            else:
                new_s = min(1.0, ss * sat_scale)
                new_v = min(1.0, vv * val_scale)

            nr, ng, nb = colorsys.hsv_to_rgb(new_h, new_s, new_v)
            out[y, x, 0] = int(round(nr * 255))
            out[y, x, 1] = int(round(ng * 255))
            out[y, x, 2] = int(round(nb * 255))
    return Image.fromarray(out, "RGBA")


def extract_magatama() -> Image.Image:
    """Extract the 3 pure standalone fiery Yasaka Magatama beads from itachi:43 (x >= 94)."""
    tile = load_cell("itachi", 43)
    arr = np.array(tile, dtype=np.uint8)
    arr[:, :94, 3] = 0
    return crop_and_center(defringe_white_halo(Image.fromarray(arr, "RGBA")), pad=4)


def extract_katsuyu() -> Image.Image:
    """Extract Katsuyu cleanly from tsunade:41 with Tsunade removed and summoning smoke at base."""
    tile = load_cell("tsunade", 41)
    arr = np.array(tile, dtype=np.uint8)
    h, w, _ = arr.shape

    # Remove Tsunade completely: she occupies x < 103 for y >= 58, and her hair tip touches x=92..103 at y=60..84.
    # Katsuyu's clean head/upper-body/antennae are in x >= 76, y = 20..128 (with right smoke puff at bottom-right).
    # First mask out left tail + Tsunade cleanly, keeping Katsuyu's full iconic bust + face + tentacles + right cloud.
    for y in range(h):
        for x in range(w):
            # Left of Katsuyu's neck curve
            if x < 76:
                arr[y, x, 3] = 0
            elif y >= 58 and x < 104:
                # Remove Tsunade's head/hair/arm/leg cleanly while keeping Katsuyu's upper-left teal shoulder above y=62
                r_, g_, b_, a_ = arr[y, x]
                if a_ == 0:
                    continue
                # Katsuyu is cool pale blue-white or teal-blue (B >= R - 6); Tsunade is warm blonde/peach/green/dark-navy
                is_warm = (int(r_) - int(b_)) > 10
                is_green = (int(g_) - int(b_)) > 12 and (int(g_) - int(r_)) > 6
                is_dark_clothes = (max(int(r_), int(g_), int(b_)) < 95) and x < 103 and y >= 76
                if is_warm or is_green or is_dark_clothes or (y >= 62 and x < 102):
                    arr[y, x, 3] = 0

    # Also remove any tiny disconnected flecks left from Tsunade's hair on the left edge
    alpha = arr[:, :, 3]
    visited = np.zeros((h, w), dtype=bool)
    comps = []
    for y in range(h):
        for x in range(w):
            if alpha[y, x] > 10 and not visited[y, x]:
                q = deque([(y, x)])
                visited[y, x] = True
                comp = []
                while q:
                    cy, cx = q.popleft()
                    comp.append((cy, cx))
                    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and alpha[ny, nx] > 10 and not visited[ny, nx]:
                            visited[ny, nx] = True
                            q.append((ny, nx))
                comps.append(comp)
    comps.sort(key=len, reverse=True)
    # Keep largest component (Katsuyu body) + right floating cloud puff if >= 30 px
    for comp in comps[2:]:
        if len(comp) < 30:
            for cy, cx in comp:
                arr[cy, cx, 3] = 0

    katsuyu_fg = Image.fromarray(arr, "RGBA")

    # Composite a clean base summoning smoke puff from smoke_hd.webp so Katsuyu's base emerges naturally from cloud
    smoke_path = HD_DIR / "smoke_hd.webp"
    if smoke_path.exists():
        smoke = Image.open(smoke_path).convert("RGBA")
        smoke_base = smoke.resize((96, 50), Image.LANCZOS)
        base = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        base.alpha_composite(katsuyu_fg, (0, 0))
        s_arr = np.array(smoke_base, dtype=np.uint8)
        s_arr[:, :, 3] = (s_arr[:, :, 3].astype(np.float32) * 0.96).astype(np.uint8)
        base.alpha_composite(Image.fromarray(s_arr, "RGBA"), (64, 86))
        katsuyu_fg = base

    return crop_and_center(defringe_white_halo(katsuyu_fg), pad=4)


def extract_paper_storm() -> Image.Image:
    """Extract pure swirling white paper sheets from konan:46, removing Konan's dark silhouette in center."""
    tile = load_cell("konan", 46)
    arr = np.array(tile, dtype=np.uint8)
    rgb = arr[:, :, :3].astype(np.int16)
    alpha = arr[:, :, 3]
    h, w = alpha.shape

    # Paper sheets are bright cool/neutral white-grey (min RGB >= 150, low saturation)
    mn = rgb.min(axis=2)
    mx = rgb.max(axis=2)
    is_paper = (alpha > 20) & (mn >= 155) & ((mx - mn) <= 45)

    # Dilate paper mask by 1px to keep each paper sheet's crisp dark ink outline
    keep = is_paper.copy()
    keep[1:, :] |= is_paper[:-1, :]
    keep[:-1, :] |= is_paper[1:, :]
    keep[:, 1:] |= is_paper[:, :-1]
    keep[:, :-1] |= is_paper[:, 1:]

    out = arr.copy()
    out[~keep, 3] = 0
    return crop_and_center(defringe_white_halo(Image.fromarray(out, "RGBA")), pad=4)


def save_webp(im: Image.Image, filename: str) -> tuple[int, int, int]:
    out = HD_DIR / filename
    im.save(out, "WEBP", quality=WEBP_QUALITY, method=6)
    return im.width, im.height, out.stat().st_size


def main():
    HD_DIR.mkdir(parents=True, exist_ok=True)
    manifest = {}

    # 1. Keep verified existing crisp HD parts (record in manifest)
    kept_existing = [
        ("beam_fire_hd.webp", "beam", "right", "war_obito:30"),
        ("beam_lightning_hd.webp", "beam", "right", "kakuzu:31"),
        ("bijuudama_hd.webp", "orb", "radial", "kurama_naruto:39"),
        ("burst_crimson_hd.webp", "burst", "radial", "momoshiki:44"),
        ("dragon_water_hd.webp", "summon", "right", "tobirama:28"),
        ("fireball_hd.webp", "fire", "radial", "war_obito:31"),
        ("kamui_hd.webp", "vortex", "radial", "obito:45"),
        ("lightning_hd.webp", "lightning", "radial", "cm2_sasuke:31"),
        ("log_hd.webp", "utility", "up", "hokage_naruto:47"),
        ("rasengan_hd.webp", "orb", "radial", "hokage_naruto:31"),
        ("rasenshuriken_hd.webp", "orb", "radial", "sage_naruto:44"),
        ("shark_hd.webp", "summon", "right", "kisame:30"),
        ("slash_cyan_hd.webp", "slash", "right", "existing_hd:slash_cyan"),
        ("smoke_hd.webp", "smoke", "radial", "hokage_naruto:46"),
        ("toad_hd.webp", "summon", "up", "sage_naruto:38"),
        ("water_hd.webp", "water", "up", "existing_hd:water"),
        ("wind_hd.webp", "wind", "up", "temari:39"),
    ]
    for fname, cat, orient, src in kept_existing:
        p = HD_DIR / fname
        if not p.exists():
            raise FileNotFoundError(f"Expected existing HD part missing: {p}")
        im = Image.open(p).convert("RGBA")
        manifest[fname] = {
            "filename": fname,
            "key": fname.replace(".webp", ""),
            "width": im.width,
            "height": im.height,
            "bytes": p.stat().st_size,
            "category": cat,
            "orientation": orient,
            "source": src,
        }

    # 2. Direct clean extractions & upgrades from atlas48/*.webp
    direct_extracts = [
        # Upgraded existing parts
        ("buddha_hd.webp", "sage_hashirama", 42, "summon", "up", False),
        ("burst_chakra_hd.webp", "jiraiya", 39, "burst", "radial", False),
        ("sand_wave_hd.webp", "gaara", 37, "earth", "right", False),
        # New Fire / Explosion / Dark Flame
        ("amaterasu_hd.webp", "itachi", 36, "fire", "up", False),
        ("explosion_hd.webp", "tobirama", 44, "fire", "radial", False),
        ("mushroom_blast_hd.webp", "tobirama", 45, "fire", "up", False),
        ("lava_hd.webp", "sixpaths_naruto", 31, "fire", "up", False),
        ("meteor_hd.webp", "madara", 42, "fire", "right", False),
        ("dragon_fire_hd.webp", "hiruzen", 27, "summon", "right", False),
        ("dragon_crimson_hd.webp", "guy_gate8", 43, "summon", "right", False),
        # New Lightning
        ("wolf_lightning_hd.webp", "kakashi", 35, "lightning", "right", False),
        ("kirin_hd.webp", "cm2_sasuke", 44, "lightning", "up", False),
        # New Water / Ice / Wind / Sand / Earth / Wood
        ("water_splash_hd.webp", "kisame", 45, "water", "up", False),
        ("water_beam_hd.webp", "neji", 30, "beam", "right", False),
        ("beam_cyan_hd.webp", "karma_boruto", 27, "beam", "right", False),
        ("beam_gold_hd.webp", "kurama_naruto", 45, "beam", "right", False),
        ("ice_crystal_hd.webp", "haku", 36, "ice", "up", False),
        ("ice_shatter_hd.webp", "haku", 45, "ice", "radial", False),
        ("crater_rocks_hd.webp", "sakura", 45, "earth", "up", False),
        ("wood_spike_hd.webp", "sage_hashirama", 38, "wood", "up", True),
        ("dust_puff_hd.webp", "sixpaths_naruto", 45, "smoke", "radial", False),
        # New Orbs / Chakra / Summons / Impacts
        ("tso_orb_hd.webp", "kaguya", 45, "orb", "radial", False),
        ("burst_gold_hd.webp", "kcm_naruto", 45, "burst", "radial", False),
        ("crows_hd.webp", "itachi", 31, "summon", "radial", False),
        ("snake_hd.webp", "orochimaru", 42, "summon", "right", False),
        ("hit_spark_hd.webp", "deidara", 45, "impact", "radial", False),
        ("shuriken_storm_hd.webp", "hiruzen", 38, "projectile", "radial", False),
        ("clay_birds_hd.webp", "deidara", 27, "projectile", "right", False),
    ]

    for fname, sheet, cell, cat, orient, clean_holes in direct_extracts:
        im = load_cell(sheet, cell)
        if clean_holes:
            im = clean_enclosed_white_holes(im)
        im = defringe_white_halo(im)
        im = crop_and_center(im, pad=4)
        w, h, sz = save_webp(im, fname)
        manifest[fname] = {
            "filename": fname,
            "key": fname.replace(".webp", ""),
            "width": w,
            "height": h,
            "bytes": sz,
            "category": cat,
            "orientation": orient,
            "source": f"{sheet}:{cell}",
        }

    # 3. Special surgical extractions (zero character pixels)
    mag_im = extract_magatama()
    w, h, sz = save_webp(mag_im, "magatama_hd.webp")
    manifest["magatama_hd.webp"] = {
        "filename": "magatama_hd.webp",
        "key": "magatama_hd",
        "width": w,
        "height": h,
        "bytes": sz,
        "category": "fire",
        "orientation": "right",
        "source": "itachi:43[x>=94]",
    }

    kat_im = extract_katsuyu()
    w, h, sz = save_webp(kat_im, "katsuyu_hd.webp")
    manifest["katsuyu_hd.webp"] = {
        "filename": "katsuyu_hd.webp",
        "key": "katsuyu_hd",
        "width": w,
        "height": h,
        "bytes": sz,
        "category": "summon",
        "orientation": "up",
        "source": "tsunade:41[isolated_katsuyu+smoke]",
    }

    pap_im = extract_paper_storm()
    w, h, sz = save_webp(pap_im, "paper_storm_hd.webp")
    manifest["paper_storm_hd.webp"] = {
        "filename": "paper_storm_hd.webp",
        "key": "paper_storm_hd",
        "width": w,
        "height": h,
        "bytes": sz,
        "category": "wind",
        "orientation": "radial",
        "source": "konan:46[papers_only]",
    }

    # 4. Hand-drawn hue-derived slash variants & emerald Byakugo burst
    #    Derived from crisp hand-drawn brushwork (slash_cyan_hd & jiraiya:39) preserving ink & white cores
    base_slash = Image.open(HD_DIR / "slash_cyan_hd.webp").convert("RGBA")
    slash_specs = [
        ("slash_blue_hd.webp", 220.0, 1.25, 0.96, "slash_cyan_hd->blue"),
        ("slash_violet_hd.webp", 278.0, 1.25, 0.94, "slash_cyan_hd->violet"),
        ("slash_fire_hd.webp", 22.0, 1.35, 1.02, "slash_cyan_hd->fire"),
        ("slash_gold_hd.webp", 44.0, 1.30, 1.04, "slash_cyan_hd->gold"),
        ("slash_crimson_hd.webp", 352.0, 1.35, 0.96, "slash_cyan_hd->crimson"),
        ("slash_wind_hd.webp", 148.0, 1.15, 1.00, "slash_cyan_hd->wind"),
    ]
    for fname, hue, s_scale, v_scale, src in slash_specs:
        recolored = recolor_hand_drawn(base_slash, hue, sat_scale=s_scale, val_scale=v_scale, hue_spread=0.22)
        w, h, sz = save_webp(recolored, fname)
        manifest[fname] = {
            "filename": fname,
            "key": fname.replace(".webp", ""),
            "width": w,
            "height": h,
            "bytes": sz,
            "category": "slash",
            "orientation": "right",
            "source": src,
        }

    # burst_green_hd derived from crisp hand-drawn jiraiya:39 (burst_chakra_hd)
    base_burst = Image.open(HD_DIR / "burst_chakra_hd.webp").convert("RGBA")
    green_burst = recolor_hand_drawn(base_burst, 144.0, sat_scale=1.18, val_scale=1.02, hue_spread=0.20)
    w, h, sz = save_webp(green_burst, "burst_green_hd.webp")
    manifest["burst_green_hd.webp"] = {
        "filename": "burst_green_hd.webp",
        "key": "burst_green_hd",
        "width": w,
        "height": h,
        "bytes": sz,
        "category": "burst",
        "orientation": "radial",
        "source": "jiraiya:39->emerald_green",
    }

    # Sort manifest alphabetically by filename
    sorted_manifest = {k: manifest[k] for k in sorted(manifest.keys())}
    total_bytes = sum(v["bytes"] for v in sorted_manifest.values())
    out_doc = {
        "version": "13.1",
        "count": len(sorted_manifest),
        "total_bytes": total_bytes,
        "total_kb": round(total_bytes / 1024.0, 1),
        "parts": sorted_manifest,
    }
    MANIFEST_PATH.write_text(json.dumps(out_doc, indent=2) + "\n", encoding="utf-8")

    # 5. Render dark-background QA contact sheet for ALL hd_parts/*.webp
    webp_files = sorted(HD_DIR.glob("*.webp"))
    cols = 8
    rows = (len(webp_files) + cols - 1) // cols
    cw, ch = 168, 176
    canvas = Image.new("RGBA", (cols * cw, rows * ch), (18, 22, 32, 255))
    draw = ImageDraw.Draw(canvas)
    for i, p in enumerate(webp_files):
        im = Image.open(p).convert("RGBA")
        r, c = divmod(i, cols)
        x0, y0 = c * cw, r * ch
        draw.rectangle([x0 + 1, y0 + 1, x0 + cw - 2, y0 + ch - 2], outline=(52, 62, 82, 255))
        scale = min(152 / im.width, 134 / im.height, 1.25)
        nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
        im_r = im.resize((nw, nh), Image.LANCZOS)
        canvas.alpha_composite(im_r, (x0 + (cw - nw) // 2, y0 + 6 + (134 - nh) // 2))
        name = p.stem
        sz_kb = p.stat().st_size / 1024.0
        draw.text((x0 + 5, y0 + 144), f"{name}\n{im.width}x{im.height} ({sz_kb:.1f}K)", fill=(220, 232, 255, 255))
    canvas.save(CONTACT_PATH)

    print(f"Extracted/verified {len(sorted_manifest)} HD VFX parts, total {total_bytes / 1024.0:.1f} KB")
    print(f"Manifest: {MANIFEST_PATH}")
    print(f"Contact sheet: {CONTACT_PATH}")


if __name__ == "__main__":
    main()
