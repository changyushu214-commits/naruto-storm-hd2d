"""Shared, read-only prerequisites for the original V10 source chain."""
import json
import os
from pathlib import Path
import shutil
import sys

WORK_DIR = Path(__file__).resolve().parents[1]
UPLOAD_DIR = Path(os.environ.get("STORM_UPLOAD_DIR") or WORK_DIR.parent / "upload").expanduser().resolve()
BASE_HTML = UPLOAD_DIR / "naruto_storm_30_hd2d.html"
BASE_ASSETS = UPLOAD_DIR / "assets_85_v10_hd2d.json"
V10_HEADER = "<!-- NARUTO x BORUTO STORM HD-2D V10 85-FIGHTER DUAL-TRANSPORT CLOUD-RELAY+P2P VERIFIED -->"


def input_errors(html, assets):
    try:
        if V10_HEADER not in html.read_text(encoding="utf-8"):
            yield f"{html}: missing original V10 header"
    except (OSError, UnicodeError) as exc:
        yield str(exc)
    try:
        data = json.loads(assets.read_text(encoding="utf-8"))
        for key in ("sprites", "stages", "vfx"):
            if not isinstance(data, dict) or not isinstance(data.get(key), dict) or not data[key]:
                yield f"{assets}: expected non-empty object {key}"
    except (OSError, ValueError) as exc:
        yield str(exc)


def preflight():
    errors = list(input_errors(BASE_HTML, BASE_ASSETS))
    if not shutil.which("node"):
        errors.append("node missing from PATH")
    if errors:
        print("BLOCKED: check STORM_UPLOAD_DIR and Node.js", *errors, sep="\n", file=sys.stderr)
        return 2
    print(f"V10 input structure OK: {UPLOAD_DIR}. Strict build and QA still required.")
    return 0
