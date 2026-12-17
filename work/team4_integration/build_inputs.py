"""Immutable V10 inputs. No network, fallback to a previous build or file writes."""
import hashlib
import shutil
import sys
from pathlib import Path

WORK_DIR = Path(__file__).resolve().parents[1]
UPLOAD_DIR = WORK_DIR.parent / "upload"
BASE_HTML = UPLOAD_DIR / "naruto_storm_30_hd2d.html"
BASE_ASSETS = UPLOAD_DIR / "assets_85_v10_hd2d.json"
DIGESTS = {
    BASE_HTML.name: "0d1289801d99e3dba8279e19008dd82ac5e5caf85a73836e3c694bc02e45beaf",
    BASE_ASSETS.name: "233bdfb9c101e776988da43d3c981d0660b1f5eb0bb7d8268eee6c5416180c71",
}


def preflight(directory=UPLOAD_DIR):
    errors = []
    for name, expected in DIGESTS.items():
        path = directory / name
        if not path.is_file() or path.is_symlink():
            errors.append(f"Expected regular file: {path}")
        elif hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            errors.append(f"V10 SHA-256 mismatch: {path}")
    if not shutil.which("node"):
        errors.append("Missing node in PATH")
    if errors:
        print("BLOCKED", *errors, sep="\n", file=sys.stderr)
        return 2
    print("Verified V10 HTML and embedded ASSETS snapshot. Build and QA still required.")
    return 0
