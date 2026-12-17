"""Shared, read-only prerequisites for the original V10 source chain."""
import hashlib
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

DIGESTS = {
    BASE_HTML.name: "0d1289801d99e3dba8279e19008dd82ac5e5caf85a73836e3c694bc02e45beaf",
    BASE_ASSETS.name: "233bdfb9c101e776988da43d3c981d0660b1f5eb0bb7d8268eee6c5416180c71",
}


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


def preflight(directory=UPLOAD_DIR):
    errors = []
    for name, expected in DIGESTS.items():
        path = directory / name
        try:
            if path.is_symlink() or not path.is_file():
                errors.append(f"Expected regular file: {path}")
            elif hashlib.sha256(path.read_bytes()).hexdigest() != expected:
                errors.append(f"V10 SHA-256 mismatch: {path}")
        except OSError as exc:
            errors.append(str(exc))
    if not errors:
        errors.extend(input_errors(directory / BASE_HTML.name, directory / BASE_ASSETS.name))
    if not shutil.which("node"):
        errors.append("node missing from PATH")
    if errors:
        print("BLOCKED: check STORM_UPLOAD_DIR and Node.js", *errors, sep="\n", file=sys.stderr)
        return 2
    print(f"Verified V10 HTML and embedded ASSETS snapshot: {directory}. Strict build and QA still required.")
    return 0
