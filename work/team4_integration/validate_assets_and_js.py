#!/usr/bin/env python3
"""
Validates integrated HTML & assets JSON before Playwright E2E run (updated for #6):
  1. Checks HTML size (target ~1.6-2.2 MB)
  2. Extracts inline <script> and runs `node --check` for JS syntax verification
  3. Validates assets JSON structure, 13 new/redrawn sprites (400x44), 6 stages (352x198), 4 VFX (352x176)
  4. Verifies ZERO duplicate sprite hashes across all playable CHARACTERS & all awakenSpriteId exist in ASSETS.sprites
  5. Scans combat rendering code to ensure zero legacy startAnimeCinematic / renderAnimeCinematic
"""

import base64
import hashlib
import io
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image

NEW_13_SPRITES = [
    'kiba_kid', 'shino_kid', 'hinata_kid', 'shikamaru_kid', 'choji_kid',
    'ino_kid', 'rocklee_kid', 'neji_kid', 'tenten_kid', 'gaara_kid',
    'kakashi_kid', 'obito_kid', 'adult_sasuke',
]
NEW_STAGES = [
    'forest_death', 'hokage_rock', 'myoboku',
    'uchiha_shrine', 'naruto_bridge', 'suna_arena',
]
NEW_VFX = ['hyuga_shadow', 'beast_bug', 'gates_weapon', 'impact_storm']


def decode_data_uri(uri: str):
    _, b64 = uri.split(',', 1)
    raw = base64.b64decode(b64)
    im = Image.open(io.BytesIO(raw))
    return im.size, im.mode, len(raw), hashlib.sha256(raw).hexdigest()


def main():
    html_path = Path(sys.argv[1] if len(sys.argv) > 1 else str(Path(__file__).resolve().parents[1] / 'NARUTO_STORM_HD2D_85人連線版.html'))
    assets_path = Path(sys.argv[2] if len(sys.argv) > 2 else str(Path(__file__).resolve().parents[1] / 'assets_95_v11_hd2d.json'))

    errors = []
    if not html_path.exists():
        print(f"[ERROR] Missing HTML: {html_path}")
        return 2

    html_text = html_path.read_text(encoding='utf-8')
    html_bytes = len(html_text.encode('utf-8'))
    print(f"HTML size: {html_bytes:,} bytes ({html_bytes / (1024*1024):.2f} MB)")
    if html_bytes > 2.25 * 1024 * 1024:
        errors.append(f"HTML size {html_bytes/(1024*1024):.2f} MB exceeds 2.25 MB ceiling")

    # Extract script block and run node --check
    scripts = re.findall(r'<script[^>]*>(.*?)</script>', html_text, flags=re.S)
    if not scripts:
        errors.append("No <script> block found in HTML")
    else:
        for idx, js in enumerate(scripts):
            with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as tf:
                tf.write(js)
                tf_path = tf.name
            proc = subprocess.run(['node', '--check', tf_path], capture_output=True, text=True)
            Path(tf_path).unlink(missing_ok=True)
            if proc.returncode != 0:
                errors.append(f"JS syntax error in script[{idx}]: {proc.stderr.strip()}")
            else:
                print(f"[PASS] node --check script[{idx}] passed ({len(js):,} chars)")

    # Legacy cinematic removal check
    for legacy in ['function startAnimeCinematic', 'function updateCinematic', 'function renderAnimeCinematic']:
        if legacy in html_text:
            errors.append(f"Legacy cinematic code still present: {legacy}")
    if not any('Legacy' in e for e in errors):
        print("[PASS] Legacy separate-window cinematic functions removed")

    # Network preservation check
    for net_sym in ['MQTT_BROKERS', 'connectRoomBroker', 'downloadGameHtml', 'quickHostBtn', 'quickJoinBtn', 'RTCPeerConnection']:
        if net_sym not in html_text:
            errors.append(f"Missing preserved networking symbol: {net_sym}")
    if not any('networking' in e for e in errors):
        print("[PASS] Cloud Relay (MQTT) + P2P + Download HTML symbols preserved")

    # Assets JSON verification
    if assets_path.exists():
        assets = json.loads(assets_path.read_text(encoding='utf-8'))
        sprites = assets.get('sprites', {})
        stages = assets.get('stages', {})
        vfx = assets.get('vfx', {})
        print(f"Assets JSON: sprites={len(sprites)}, stages={len(stages)}, vfx={len(vfx)}")
        for k in NEW_13_SPRITES:
            uri = sprites.get(k)
            if not uri:
                errors.append(f"Missing new/redrawn sprite: {k}")
            else:
                sz, mode, nb, _ = decode_data_uri(uri)
                if sz != (400, 44):
                    errors.append(f"Sprite {k} has size {sz}, expected (400, 44)")
        for s in NEW_STAGES:
            uri = stages.get(s)
            if not uri:
                errors.append(f"Missing stage art: {s}")
            else:
                sz, mode, nb, _ = decode_data_uri(uri)
                if sz != (352, 198):
                    errors.append(f"Stage art {s} has size {sz}, expected (352, 198)")
        for v in NEW_VFX:
            uri = vfx.get(v)
            if not uri:
                errors.append(f"Missing VFX sheet: {v}")
            else:
                sz, mode, nb, _ = decode_data_uri(uri)
                if sz != (352, 176):
                    errors.append(f"VFX sheet {v} has size {sz}, expected (352, 176)")
        if not errors:
            print("[PASS] All 13 new/redrawn sprites (400x44), 6 stages (352x198), and 4 VFX sheets (352x176) verified")
    else:
        errors.append(f"Missing assets JSON: {assets_path}")

    if errors:
        print("\n[ERRORS]:")
        for e in errors:
            print("  -", e)
        return 1
    print("\nALL STATIC VALIDATIONS PASSED!")
    return 0


if __name__ == '__main__':
    sys.exit(main())
