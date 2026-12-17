#!/usr/bin/env python3
"""Batch-generate Sheet B (Movement/Melee Fluency) & Sheet C (6-Move Jutsu Breakdown)
via OpenAI Images Edit API using dual anti-drift reference images:
  1. work/team8_anim/openai_handoff/anchors/<id>_anchor.png  (2x crisp 3-panel character lock)
  2. work/team8_anim/hd_sheets/<id>.jpg                      (original 48-frame Sheet A)

Usage:
  export OPENAI_API_KEY="sk-..."
  # Step 1: Canary test 3 representative characters first (recommended!)
  python3 work/team8_anim/openai_handoff/generate_expansion.py --canary --sheet b --quality medium

  # Step 2: Run all 96 characters (automatically skips already-generated files)
  python3 work/team8_anim/openai_handoff/generate_expansion.py --sheet both --quality high --workers 3

  # Optional: override model name (e.g. gpt-image-1, gpt-image-1.5, etc.)
  python3 work/team8_anim/openai_handoff/generate_expansion.py --canary --sheet b --model gpt-image-1
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

try:
    from openai import OpenAI
except ImportError:
    print("ERROR: Please install openai SDK first: pip install openai pillow", file=sys.stderr)
    sys.exit(1)

REPO = Path(__file__).resolve().parents[3]
MANIFEST_PATH = Path(__file__).resolve().parent / "manifest_96.json"


def generate_one(
    client: OpenAI,
    entry: dict,
    sheet_type: str,
    model: str,
    quality: str,
    size: str,
    overwrite: bool,
) -> tuple[str, str, str]:
    cid = entry["id"]
    out_rel = entry["sheet_b_output"] if sheet_type == "b" else entry["sheet_c_output"]
    prompt = entry["sheet_b_prompt"] if sheet_type == "b" else entry["sheet_c_prompt"]
    out_path = REPO / out_rel
    if out_path.exists() and not overwrite:
        return cid, sheet_type, "skipped (exists)"

    out_path.parent.mkdir(parents=True, exist_ok=True)
    anchor_path = REPO / entry["anchor_card"]
    base_path = REPO / entry["base_sheet"]

    last_err = None
    for attempt in range(1, 4):
        try:
            with open(anchor_path, "rb") as f_anchor, open(base_path, "rb") as f_base:
                kwargs = dict(
                    model=model,
                    image=[f_anchor, f_base],
                    prompt=prompt,
                    size=size,
                    quality=quality,
                    input_fidelity="high",
                )
                try:
                    resp = client.images.edit(**kwargs)
                except TypeError:
                    # Fallback if older SDK/model does not accept input_fidelity
                    kwargs.pop("input_fidelity", None)
                    resp = client.images.edit(**kwargs)

            b64 = resp.data[0].b64_json
            if not b64:
                raise RuntimeError("API response missing b64_json")
            out_path.write_bytes(base64.b64decode(b64))
            return cid, sheet_type, f"ok -> {out_rel}"
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            wait = 2 ** attempt
            print(f"  [retry {attempt}/3] {cid} sheet_{sheet_type}: {exc} (sleep {wait}s)", file=sys.stderr)
            time.sleep(wait)

    return cid, sheet_type, f"FAILED: {last_err}"


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate Sheet B & Sheet C via OpenAI Images Edit API")
    parser.add_argument("--sheet", choices=["b", "c", "both"], default="b")
    parser.add_argument("--model", default="gpt-image-1", help="OpenAI image model ID")
    parser.add_argument("--quality", choices=["low", "medium", "high"], default="high")
    parser.add_argument("--size", default="1536x1024", help="Output size (1536x1024 recommended for 6x8)")
    parser.add_argument("--canary", action="store_true", help="Only run the 3 canary test characters")
    parser.add_argument("--chars", default="", help="Comma-separated subset of character IDs")
    parser.add_argument("--workers", type=int, default=2, help="Parallel API workers")
    parser.add_argument("--overwrite", action="store_true", help="Regenerate even if file exists")
    args = parser.parse_args()

    if not os.environ.get("OPENAI_API_KEY"):
        print("ERROR: OPENAI_API_KEY environment variable is not set.", file=sys.stderr)
        sys.exit(1)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    chars = manifest["characters"]

    if args.canary:
        canary_set = set(manifest["canary_characters"])
        chars = [c for c in chars if c["id"] in canary_set]
    elif args.chars:
        wanted = {x.strip() for x in args.chars.split(",") if x.strip()}
        chars = [c for c in chars if c["id"] in wanted]

    sheet_types = ["b", "c"] if args.sheet == "both" else [args.sheet]
    jobs = [(entry, st) for entry in chars for st in sheet_types]
    print(f"Running {len(jobs)} jobs (model={args.model}, quality={args.quality}, size={args.size})")

    client = OpenAI()
    ok = skip = fail = 0
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futs = [
            pool.submit(generate_one, client, entry, st, args.model, args.quality, args.size, args.overwrite)
            for entry, st in jobs
        ]
        for fut in as_completed(futs):
            cid, st, msg = fut.result()
            print(f"[{cid} | sheet_{st}] {msg}")
            if msg.startswith("ok"):
                ok += 1
            elif msg.startswith("skipped"):
                skip += 1
            else:
                fail += 1

    print(f"Done: {ok} generated, {skip} skipped, {fail} failed.")
    if fail:
        sys.exit(1)


if __name__ == "__main__":
    main()
