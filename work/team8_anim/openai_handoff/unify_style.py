#!/usr/bin/env python3
"""Cross-model pixel-art style & palette unifier (pure Pillow).

Aligns OpenAI-generated Sheet B / Sheet C images to match the exact resolution (1344x756),
pure #FFFFFF background, and color statistics of each character's original Sheet A
(work/team8_anim/hd_sheets/<id>.jpg) so all frames blend seamlessly in-game.

Usage:
  python3 work/team8_anim/openai_handoff/unify_style.py --src work/team8_anim/hd_sheets_b --dst work/team8_anim/hd_sheets_b_unified
"""
from __future__ import annotations

import argparse
from pathlib import Path
from PIL import Image, ImageStat

REPO = Path(__file__).resolve().parents[3]
BASE_DIR = REPO / "work/team8_anim/hd_sheets"
TARGET_SIZE = (1344, 756)


def fg_channel_stats(img: Image.Image, white_thresh: int = 240) -> tuple[list[float], list[float]]:
    """Compute per-channel mean and std over non-white foreground pixels."""
    sums = [0.0, 0.0, 0.0]
    sq_sums = [0.0, 0.0, 0.0]
    n = 0
    for r, g, b in img.convert("RGB").getdata():
        if r > white_thresh and g > white_thresh and b > white_thresh:
            continue
        sums[0] += r
        sums[1] += g
        sums[2] += b
        sq_sums[0] += r * r
        sq_sums[1] += g * g
        sq_sums[2] += b * b
        n += 1
    if n == 0:
        return [128.0, 128.0, 128.0], [50.0, 50.0, 50.0]
    means = [s / n for s in sums]
    stds = [max(1.0, (sq / n - m * m) ** 0.5) for sq, m in zip(sq_sums, means)]
    return means, stds


def unify_one(gen_path: Path, ref_path: Path, out_path: Path, blend: float = 0.65) -> None:
    ref = Image.open(ref_path).convert("RGB")
    gen = Image.open(gen_path).convert("RGB")
    if gen.size != TARGET_SIZE:
        gen = gen.resize(TARGET_SIZE, Image.Resampling.LANCZOS)

    ref_mean, ref_std = fg_channel_stats(ref)
    gen_mean, gen_std = fg_channel_stats(gen)

    # Gently match foreground channel mean/contrast toward Sheet A & snap near-white bg to #FFFFFF
    px = list(gen.getdata())
    out_px = []
    for r, g, b in px:
        if r >= 242 and g >= 242 and b >= 242:
            out_px.append((255, 255, 255))
            continue
        vals = []
        for ch, rm, rs, gm, gs in zip((r, g, b), ref_mean, ref_std, gen_mean, gen_std):
            matched = (ch - gm) * (rs / gs) + rm
            v = int(round(ch * (1.0 - blend) + matched * blend))
            vals.append(max(0, min(255, v)))
        # Keep dark pixel outlines crisp & dark
        if r < 40 and g < 40 and b < 40:
            vals = [min(v, 30) for v in vals]
        out_px.append(tuple(vals))

    out_img = Image.new("RGB", TARGET_SIZE)
    out_img.putdata(out_px)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_img.save(out_path, format="JPEG", quality=95)


def main() -> None:
    parser = argparse.ArgumentParser(description="Unify OpenAI-generated sheets with Sheet A style/palette")
    parser.add_argument("--src", required=True, help="Directory of OpenAI-generated sheets (PNG/JPG)")
    parser.add_argument("--dst", required=True, help="Output directory for unified 1344x756 JPGs")
    parser.add_argument("--blend", type=float, default=0.65, help="Color match strength toward Sheet A (0..1)")
    args = parser.parse_args()

    src_dir = Path(args.src)
    dst_dir = Path(args.dst)
    files = sorted(list(src_dir.glob("*.png")) + list(src_dir.glob("*.jpg")))
    if not files:
        print(f"No PNG/JPG files found in {src_dir}")
        return

    count = 0
    for f in files:
        ref = BASE_DIR / f"{f.stem}.jpg"
        if not ref.exists():
            print(f"[skip] no Sheet A reference for {f.stem}")
            continue
        out = dst_dir / f"{f.stem}.jpg"
        unify_one(f, ref, out, blend=args.blend)
        count += 1
        print(f"[unified] {f.stem} -> {out}")
    print(f"Unified {count} sheets into {dst_dir}")


if __name__ == "__main__":
    main()
