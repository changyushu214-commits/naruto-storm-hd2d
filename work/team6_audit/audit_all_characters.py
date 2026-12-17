#!/usr/bin/env python3
"""
Naruto Storm HD-2D — Automated 100% Character Differentiation, Sprite Integrity & Feel Auditor
Module: audit_all_characters.py (Team 6: audit-feel-team)

Modes:
  --mode final    (default) Audits the integrated single-file HTML (+ optional assets JSON).
  --mode staged   Pre-audits team1..team6 deliverables before/during integration.
  --mode baseline Audits the original upload/naruto_storm_30_hd2d.html
                  (self-test proving the auditor detects all pre-upgrade issues).

Outputs:
  work/team6_audit/audit_report.json
  work/team6_audit/audit_report.md
"""

import argparse
import base64
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

# =============================================================================
# GOLDEN SPECIFICATION CONSTANTS (Aligned with Board #10, #11, #13)
# =============================================================================
EXPECTED_PLAYABLE_COUNT = 80
EXPECTED_AWAKEN_SWAP_COUNT = 16
EXPECTED_TOTAL_SPRITES = 96
EXPECTED_STAGE_COUNT = 18
EXPECTED_VFX_COUNT = 10

REMOVED_PLAYABLE_IDS = {
    "guy_gate6", "guy_gate7", "guy_gate8", "gate6_lee",
    "kurama_naruto", "kcm_naruto", "baryon",
    "cm2_sasuke", "taka_sasuke", "dms_kakashi", "war_obito",
    "sage_hashirama", "valley_madara", "edo_itachi",
    "edo_minato", "edo_nagato", "karma_boruto",
}

REMOVED_UNUSED_SPRITE_IDS = {"guy_gate6", "guy_gate7", "ems_sasuke"}

REQUIRED_AWAKEN_SWAPS = {
    "guy": "guy_gate8",
    "rocklee": "gate6_lee",
    "naruto_kid": "kurama_naruto",
    "naruto": "kcm_naruto",
    "sage_naruto": "sixtails_naruto",
    "hokage_naruto": "baryon",
    "sasuke_kid": "cm2_sasuke",
    "sasuke": "taka_sasuke",
    "kakashi": "dms_kakashi",
    "obito": "war_obito",
    "hashirama": "sage_hashirama",
    "madara": "valley_madara",
    "itachi": "edo_itachi",
    "minato": "edo_minato",
    "pain": "edo_nagato",
    "boruto": "karma_boruto",
}

REQUIRED_KID_IDS = [
    # Existing 3
    "naruto_kid", "sasuke_kid", "sakura_kid",
    # New 9 Konoha 12
    "kiba_kid", "shino_kid", "hinata_kid", "shikamaru_kid", "choji_kid",
    "ino_kid", "rocklee_kid", "neji_kid", "tenten_kid",
    # New 3 (Gaara + Kakashi Gaiden)
    "gaara_kid", "kakashi_kid", "obito_kid",
]

REQUIRED_NEW_STAGES = [
    "forest_death", "hokage_rock", "myoboku",
    "uchiha_shrine", "naruto_bridge", "suna_arena",
]

REQUIRED_NEW_VFX = [
    "hyuga_shadow", "beast_bug", "gates_weapon", "impact_storm",
]

NARUTO_FAMILY_IDS = {
    "naruto_kid", "naruto", "sage_naruto", "sixpaths_naruto", "hokage_naruto",
    "kurama_naruto", "kcm_naruto", "sixtails_naruto", "baryon",
}

BASELINE_ADULT_SASUKE_DUP_HASH = "33b79ac883de"

# Sprite geometry
SPRITE_W, SPRITE_H = 400, 44
CELL_W, CELL_H, NUM_FRAMES = 50, 44, 8
STAGE_W, STAGE_H = 352, 198
VFX_W, VFX_H = 352, 176
PORTRAIT_W, PORTRAIT_H = 112, 112

CJK_RE = re.compile(r"[\u4e00-\u9fff]")

OUT_DIR = Path(__file__).resolve().parents[1] / 'team6_audit'
DEFAULT_FINAL_HTML = Path(__file__).resolve().parents[1] / 'NARUTO_STORM_HD2D_85人連線版.html'
DEFAULT_BASELINE_HTML = Path(__file__).resolve().parents[2] / 'upload/naruto_storm_30_hd2d.html'
DEFAULT_BASELINE_ASSETS = Path(__file__).resolve().parents[2] / 'upload/assets_85_v10_hd2d.json'


# =============================================================================
# IMAGE & ASSET UTILITIES
# =============================================================================
def decode_data_uri(uri: str):
    if not isinstance(uri, str) or "," not in uri:
        return None, None
    header, b64 = uri.split(",", 1)
    raw = base64.b64decode(b64)
    img = Image.open(io.BytesIO(raw))
    return img, raw


def _get_pixels(img: Image.Image) -> list:
    if hasattr(img, "get_flattened_data"):
        return list(img.get_flattened_data())
    return list(img.getdata())


def analyze_sprite_sheet(sprite_id: str, uri: str) -> dict:
    """Strictly validates a 400x44 8-frame RGBA sprite sheet for integrity, animation variance & clipping."""
    res = {
        "id": sprite_id,
        "ok": True,
        "uri_sha256": hashlib.sha256(uri.encode("utf-8")).hexdigest()[:16],
        "pixel_sha256": None,
        "size": None,
        "format": None,
        "frame_nonempty": [],
        "mean_frame_diff": 0.0,
        "unique_frames": 0,
        "edge_clip_warnings": [],
        "errors": [],
    }
    try:
        img, _raw = decode_data_uri(uri)
        if img is None:
            res["ok"] = False
            res["errors"].append("Invalid data URI")
            return res
        res["format"] = img.format
        res["size"] = list(img.size)
        valid_sprite_sizes = {(400, 44), (512, 64), (768, 96)}
        if img.size not in valid_sprite_sizes:
            res["ok"] = False
            res["errors"].append(f"Expected one of {sorted(valid_sprite_sizes)}, got {img.size[0]}x{img.size[1]}")
            return res

        fw, fh = img.size[0] // NUM_FRAMES, img.size[1]
        rgba = img.convert("RGBA")
        px_bytes = rgba.tobytes()
        res["pixel_sha256"] = hashlib.sha256(px_bytes).hexdigest()[:16]

        frames = []
        frame_hashes = set()
        for idx in range(NUM_FRAMES):
            crop = rgba.crop((idx * fw, 0, (idx + 1) * fw, fh))
            data = _get_pixels(crop)
            opaque = sum(1 for r, g, b, a in data if a > 20)
            res["frame_nonempty"].append(opaque)
            if opaque < 35:
                res["ok"] = False
                res["errors"].append(f"Frame {idx} nearly empty ({opaque} opaque px)")

            # Check cell seam clipping (heavy opaque column right on col 0 or col fw-1)
            clip_lim = max(16, int(fh * 0.38))
            left_col = sum(1 for y in range(fh) if crop.getpixel((0, y))[3] > 120)
            right_col = sum(1 for y in range(fh) if crop.getpixel((fw - 1, y))[3] > 120)
            top_row = sum(1 for x in range(fw) if crop.getpixel((x, 0))[3] > 120)
            if left_col > clip_lim or right_col > clip_lim or top_row > clip_lim:
                res["edge_clip_warnings"].append(
                    f"Frame {idx} touches border (L={left_col},R={right_col},T={top_row})"
                )

            f_bytes = crop.tobytes()
            frame_hashes.add(hashlib.sha256(f_bytes).hexdigest()[:12])
            frames.append(data)

        res["unique_frames"] = len(frame_hashes)
        if res["unique_frames"] < 4:
            res["ok"] = False
            res["errors"].append(f"Too few distinct animation frames ({res['unique_frames']}/8)")

        # Compute mean pixel difference across consecutive frames (normalized 0..255)
        diffs = []
        for i in range(NUM_FRAMES - 1):
            f1, f2 = frames[i], frames[i + 1]
            tot = 0
            for p1, p2 in zip(f1, f2):
                tot += abs(p1[0] - p2[0]) + abs(p1[1] - p2[1]) + abs(p1[2] - p2[2]) + abs(p1[3] - p2[3])
            diffs.append(tot / (len(f1) * 4.0))
        res["mean_frame_diff"] = round(sum(diffs) / max(1, len(diffs)), 2)
        if res["mean_frame_diff"] < 1.5:
            res["ok"] = False
            res["errors"].append(f"Static/frozen sprite sheet (mean_frame_diff={res['mean_frame_diff']})")
    except Exception as exc:
        res["ok"] = False
        res["errors"].append(f"Decode error: {exc}")
    return res


def extract_script_from_html(html_text: str) -> str:
    scripts = re.findall(r"<script[^>]*>(.*?)</script>", html_text, flags=re.S | re.I)
    if not scripts:
        return ""
    return max(scripts, key=len)


def extract_assets_json_from_html(html_text: str) -> dict:
    m = re.search(r"const\s+ASSETS\s*=\s*(\{.*?\});\s*$", html_text, flags=re.M)
    if not m:
        # Try non-anchored line scan
        for line in html_text.splitlines():
            s = line.strip()
            if s.startswith("const ASSETS = {") and s.endswith("};"):
                return json.loads(s[len("const ASSETS = "):-1])
        return {}
    return json.loads(m.group(1))


def run_node_html_introspection(html_path: Path) -> dict:
    """
    Safely parses the main JS block from the HTML in Node.js (without DOM execution)
    to extract exact CHARACTERS, STAGES, ERA_MAP, CHAR_RANGE_TABLE, and run a
    headless combat simulation for all characters (fireSpecial, fireSuper, SFX, fallback check).
    """
    html_text = html_path.read_text(encoding="utf-8")
    script_text = extract_script_from_html(html_text)
    if not script_text:
        return {"error": "No <script> tag found in HTML"}

    # First check JS syntax via node --check
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf:
        tf.write(script_text)
        tmp_js = tf.name

    try:
        chk = subprocess.run(["node", "--check", tmp_js], capture_output=True, text=True, timeout=20)
        syntax_ok = (chk.returncode == 0)
        syntax_err = chk.stderr.strip() if not syntax_ok else ""
    finally:
        os.unlink(tmp_js)

    # Extract key arrays/functions safely by running a lightweight Node extractor
    extractor_js = r"""
const fs = require('fs');
const vm = require('vm');
const html = fs.readFileSync(process.argv[2], 'utf8');
const matches = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
let code = matches.map(m => m[1]).sort((a,b) => b.length - a.length)[0] || '';

// Strip huge ASSETS literal so VM startup is instantaneous (<50ms)
code = code.replace(/const\s+ASSETS\s*=\s*\{[^\n]*\};/, 'const ASSETS = {cw:50,ch:44,vw:88,vh:88,sprites:{},stages:{},vfx:{}};');

// Inject inspection hook right before the end of the main IIFE
const hook = `
  ;globalThis.__AUDIT_EXPORT__ = {
    CHARACTERS: typeof CHARACTERS !== 'undefined' ? CHARACTERS : null,
    STAGES: typeof STAGES !== 'undefined' ? STAGES : null,
    ERA_MAP: typeof ERA_MAP !== 'undefined' ? ERA_MAP : null,
    CHAR_RANGE_TABLE: typeof CHAR_RANGE_TABLE !== 'undefined' ? CHAR_RANGE_TABLE : (globalThis.SILKY_MOTION_MODULE ? globalThis.SILKY_MOTION_MODULE.CHAR_RANGE_TABLE : null),
    getComboProfile: typeof getComboProfile === 'function' ? getComboProfile : null,
    getComboMoveSpec: typeof getComboMoveSpec === 'function' ? getComboMoveSpec : null,
    getCharAudioVisualProfile: typeof getCharAudioVisualProfile === 'function' ? getCharAudioVisualProfile : null,
    getFighterReach: typeof getFighterReach === 'function' ? getFighterReach : (globalThis.SILKY_MOTION_MODULE ? globalThis.SILKY_MOTION_MODULE.getFighterReach : null),
    fireSpecial: typeof fireSpecial === 'function' ? fireSpecial : null,
    fireSuper: typeof fireSuper === 'function' ? fireSuper : null,
    fireCustomSpecials: typeof fireCustomSpecials === 'function' ? fireCustomSpecials : null,
    fireCustomUltimates: typeof fireCustomUltimates === 'function' ? fireCustomUltimates : null,
    fireAwakenedSpecial: typeof fireAwakenedSpecial === 'function' ? fireAwakenedSpecial : null,
    fireAwakenedAction: typeof fireAwakenedAction === 'function' ? fireAwakenedAction : null,
    sfx: typeof sfx !== 'undefined' ? sfx : null,
    battleRef: () => (typeof battle !== 'undefined' ? battle : null),
    setBattle: (b) => { if (typeof battle !== 'undefined') battle = b; },
    hasLegacyCinematic: typeof startAnimeCinematic === 'function' || typeof renderAnimeCinematic === 'function',
    hasSilkySymbols: {
      CHAR_RANGE_TABLE: typeof CHAR_RANGE_TABLE !== 'undefined' || !!(globalThis.SILKY_MOTION_MODULE && globalThis.SILKY_MOTION_MODULE.CHAR_RANGE_TABLE),
      drawWeaponArcs: typeof drawWeaponArcs === 'function' || !!(globalThis.SILKY_MOTION_MODULE && globalThis.SILKY_MOTION_MODULE.drawWeaponArcs),
      drawTelegraphs: typeof drawTelegraphs === 'function' || !!(globalThis.SILKY_MOTION_MODULE && globalThis.SILKY_MOTION_MODULE.drawTelegraphs),
      drawSilkyAfterimages: typeof drawSilkyAfterimages === 'function' || !!(globalThis.SILKY_MOTION_MODULE && globalThis.SILKY_MOTION_MODULE.drawSilkyAfterimages),
      updateInputBuffer: typeof updateInputBuffer === 'function' || !!(globalThis.SILKY_MOTION_MODULE && globalThis.SILKY_MOTION_MODULE.updateInputBuffer),
      getActiveSpriteId: typeof getActiveSpriteId === 'function' || !!(globalThis.SILKY_MOTION_MODULE && globalThis.SILKY_MOTION_MODULE.getActiveSpriteId)
    }
  };
`;
// Replace last })();
const idx = code.lastIndexOf('})();');
if (idx !== -1) {
  code = code.slice(0, idx) + hook + code.slice(idx);
} else {
  code += hook;
}

// Minimal browser DOM shim so the script initializes cleanly without errors
const noop = () => {};
const mockCtx = {
  imageSmoothingEnabled: false,
  save: noop, restore: noop, clearRect: noop, fillRect: noop, strokeRect: noop,
  translate: noop, scale: noop, rotate: noop, beginPath: noop, closePath: noop,
  moveTo: noop, lineTo: noop, arc: noop, ellipse: noop, quadraticCurveTo: noop,
  fill: noop, stroke: noop, fillText: noop, strokeText: noop, drawImage: noop,
  setLineDash: noop, clip: noop, rect: noop,
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop })
};
function makeEl() {
  return {
    style: {},
    classList: { toggle: noop, add: noop, remove: noop, contains: () => false },
    dataset: {},
    value: '3',
    textContent: '',
    innerHTML: '',
    width: 960, height: 540,
    getContext: () => mockCtx,
    appendChild: noop,
    addEventListener: noop,
    removeEventListener: noop,
    focus: noop,
    querySelectorAll: () => [],
    querySelector: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 })
  };
}
const sandbox = {
  console, Math, Date, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, Promise,
  Uint8Array, Int32Array, Float32Array, ArrayBuffer, DataView,
  parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
  setTimeout: () => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop,
  requestAnimationFrame: () => 0, cancelAnimationFrame: noop,
  performance: { now: () => 0 },
  navigator: { getGamepads: () => [], clipboard: { writeText: () => Promise.resolve() } },
  location: { href: 'http://localhost/', hash: '', search: '' },
  document: {
    getElementById: () => makeEl(),
    createElement: () => makeEl(),
    querySelector: () => makeEl(),
    querySelectorAll: () => [],
    addEventListener: noop,
    body: makeEl()
  },
  Image: class { constructor(){ this.complete = true; this.naturalWidth = 400; } addEventListener(){} },
  WebSocket: class {},
  RTCPeerConnection: class {},
  AudioContext: undefined,
  webkitAudioContext: undefined,
  addEventListener: noop,
  removeEventListener: noop
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.self = sandbox;

let vmErr = null;
try {
  vm.runInNewContext(code, sandbox, { timeout: 5000 });
} catch (e) {
  vmErr = String(e && e.stack || e);
}

const exp = sandbox.__AUDIT_EXPORT__ || {};
const out = {
  vm_error: vmErr,
  has_legacy_cinematic: !!exp.hasLegacyCinematic,
  silky_symbols: exp.hasSilkySymbols || {},
  characters: [],
  stages: (exp.STAGES || []).map(s => ({ id: s.id, name: s.name, gimmick: s.gimmick, platformCount: (s.platforms || []).length })),
  era_map_keys: exp.ERA_MAP ? Object.keys(exp.ERA_MAP).length : 0,
  range_table_keys: exp.CHAR_RANGE_TABLE ? Object.keys(exp.CHAR_RANGE_TABLE).length : 0,
  simulation: []
};

if (Array.isArray(exp.CHARACTERS)) {
  const sfxPlayed = [];
  if (exp.sfx && typeof exp.sfx.play === 'function') {
    const origPlay = exp.sfx.play.bind(exp.sfx);
    exp.sfx.play = (k) => { sfxPlayed.push(k); };
  }

  for (const ch of exp.CHARACTERS) {
    const rangeProf = exp.CHAR_RANGE_TABLE ? exp.CHAR_RANGE_TABLE[ch.id] : null;
    const comboProf = exp.getComboProfile ? exp.getComboProfile(ch.id) : null;
    const avProf = exp.getCharAudioVisualProfile ? exp.getCharAudioVisualProfile(ch.id, false) : null;
    const era = ch.era || (exp.ERA_MAP ? exp.ERA_MAP[ch.id] : null);

    out.characters.push({
      id: ch.id,
      name: ch.name,
      shortName: ch.shortName,
      group: ch.group,
      era: era,
      role: ch.role,
      awakenSpriteId: ch.awakenSpriteId || null,
      uKind: ch.uKind, wuKind: ch.wuKind, suKind: ch.suKind,
      iKind: ch.iKind, wiKind: ch.wiKind,
      cineType: ch.cineType,
      comboArchetype: (comboProf && (comboProf.archetype || comboProf.id)) || ch.comboProfile || null,
      meleeReach: (rangeProf && rangeProf.meleeReach) || (avProf && avProf.meleeReach) || (ch.rangeProfile && ch.rangeProfile.meleeReach) || null,
      meleeH: (rangeProf && rangeProf.meleeH) || (avProf && avProf.meleeH) || null,
      arcStyle: rangeProf ? rangeProf.arcStyle : null,
      specialRange: rangeProf ? rangeProf.specialRange : null,
      ultRange: rangeProf ? rangeProf.ultRange : null,
      sfxSig: (rangeProf && rangeProf.sfxSig) || (avProf ? { melee: avProf.meleeSfx || avProf.hitSfx, spec: avProf.specSfx, ult: avProf.ultSfx } : null)
    });

    // Simulate fireSpecial('neutral') + fireSuper('neutral') + fireSuper('down')
    if (exp.fireSuper && exp.fireSpecial && exp.setBattle) {
      const dummyBattle = {
        phase: 'fight', ambientTick: 30, shake: 0, skyDarken: 0, camPunch: 0, flashAlpha: 0,
        hitstop: 0, slowMo: 0, stage: (exp.STAGES && exp.STAGES[0]) || { id: 'konoha', platforms: [] },
        projectiles: [], particles: [], vfxBursts: [], floatingTexts: [], groundCracks: [],
        weaponArcs: [], telegraphs: [], hazards: [], pickups: [], assists: []
      };
      const mkF = (def, slot, x, facing) => ({
        def, slot, x, y: 472, prevY: 472, vx: 0, vy: 0, w: 42, h: 86, facing,
        hp: def.maxHp || 1000, maxHp: def.maxHp || 1000, displayHp: def.maxHp || 1000,
        energy: 300, awakenGauge: 0, awakened: false, awakenTimer: 0, subGauge: 400,
        state: 'idle', stateTimer: 0, stateDur: 16, invuln: 0, hitstun: 0, animTick: 10,
        comboStep: 0, comboCount: 0, maxCombo: 0, comboDisplayTimer: 0, hitConnected: false,
        visSx: 1, visSy: 1, visRot: 0, visOx: 0, visOy: 0, afterimages: [],
        buf: { atk: 0, spec: 0, sup: 0, jump: 0, dash: 0 }, totalDamage: 0, supersUsed: 0,
        rampage: 0, overTired: 0, freezeTimer: 0, burnTimer: 0, jumpsLeft: 2, onPlatform: false
      });
      const f1 = mkF(ch, 1, 420, 1);
      const f2 = mkF(exp.CHARACTERS[0], 2, 740, -1);
      dummyBattle.p1 = f1; dummyBattle.p2 = f2;
      exp.setBattle(dummyBattle);

      const simEntry = {
        id: ch.id, specKinds: [], specSfx: [], ultKinds: [], downUltKinds: [], downUltSfx: [],
        allUltTaggedIsUlt: true, simError: null,
        awkMeleeDiff: false, awkSpecDiff: false, awkActionDiff: false, awkActionTaggedIsUlt: true
      };
      try {
        // Base melee spec
        const baseSpec = exp.getComboMoveSpec ? exp.getComboMoveSpec(f1, 'atk4') : null;
        const baseReach = exp.getFighterReach ? exp.getFighterReach(f1, 'atk4').rx : null;

        sfxPlayed.length = 0; dummyBattle.projectiles.length = 0;
        exp.fireSpecial(f1, f2, 'neutral');
        simEntry.specKinds = dummyBattle.projectiles.map(p => p.kind);
        simEntry.specSfx = [...sfxPlayed];
        const baseSpecSig = JSON.stringify({ k: simEntry.specKinds, w: dummyBattle.projectiles.map(p => p.w), s: simEntry.specSfx });

        sfxPlayed.length = 0; dummyBattle.projectiles.length = 0;
        exp.fireSuper(f1, f2, 'neutral');
        simEntry.ultKinds = dummyBattle.projectiles.map(p => p.kind);
        if (dummyBattle.projectiles.some(p => !p.isUlt)) simEntry.allUltTaggedIsUlt = false;

        sfxPlayed.length = 0; dummyBattle.projectiles.length = 0;
        exp.fireSuper(f1, f2, 'down');
        simEntry.downUltKinds = dummyBattle.projectiles.map(p => p.kind);
        simEntry.downUltSfx = [...sfxPlayed];
        if (dummyBattle.projectiles.some(p => !p.isUlt)) simEntry.allUltTaggedIsUlt = false;
        const baseDownSig = JSON.stringify({ k: simEntry.downUltKinds, w: dummyBattle.projectiles.map(p => p.w), s: simEntry.downUltSfx });

        // Awakened state test (#22)
        f1.awakened = true; f1.awakenTimer = 840;
        const awkSpec = exp.getComboMoveSpec ? exp.getComboMoveSpec(f1, 'atk4') : null;
        const awkReach = exp.getFighterReach ? exp.getFighterReach(f1, 'atk4').rx : null;
        if ((awkReach !== null && baseReach !== null && awkReach !== baseReach) ||
            (awkSpec && baseSpec && JSON.stringify(awkSpec) !== JSON.stringify(baseSpec))) {
          simEntry.awkMeleeDiff = true;
        }

        sfxPlayed.length = 0; dummyBattle.projectiles.length = 0;
        exp.fireSpecial(f1, f2, 'neutral');
        const awkSpecSig = JSON.stringify({ k: dummyBattle.projectiles.map(p => p.kind), w: dummyBattle.projectiles.map(p => p.w), s: sfxPlayed });
        simEntry.awkSpecDiff = (awkSpecSig !== baseSpecSig) || dummyBattle.projectiles.some(p => p.awakened);

        sfxPlayed.length = 0; dummyBattle.projectiles.length = 0;
        exp.fireSuper(f1, f2, 'down');
        const awkDownSig = JSON.stringify({ k: dummyBattle.projectiles.map(p => p.kind), w: dummyBattle.projectiles.map(p => p.w), s: sfxPlayed });
        simEntry.awkActionDiff = (awkDownSig !== baseDownSig) || dummyBattle.projectiles.some(p => p.awakened || p.isAwakenAction);
        if (dummyBattle.projectiles.some(p => !p.isUlt)) simEntry.awkActionTaggedIsUlt = false;
      } catch (e) {
        simEntry.simError = String(e && e.message || e);
      }
      out.simulation.push(simEntry);
    }
  }
}

process.stdout.write(JSON.stringify(out));
"""
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as ef:
        ef.write(extractor_js)
        ext_path = ef.name

    try:
        proc = subprocess.run(["node", ext_path, str(html_path)], capture_output=True, text=True, timeout=30)
        if proc.returncode != 0:
            return {
                "syntax_ok": syntax_ok,
                "syntax_err": syntax_err,
                "error": f"Node introspection failed (rc={proc.returncode}): {proc.stderr.strip()}",
            }
        data = json.loads(proc.stdout)
        data["syntax_ok"] = syntax_ok
        data["syntax_err"] = syntax_err
        return data
    finally:
        os.unlink(ext_path)


def scan_chinese_in_combat_canvas(script_text: str) -> list:
    """
    Scans battle-canvas text calls (`spawnText`, `spawnMangaSfx`, canvas `fillText`/`strokeText`
    inside combat functions) for forbidden Chinese characters in the battle canvas.
    Allows:
      - HUD character name display (`f.def.name`, `f.def.awakenedName`)
      - Round/KO/Ultimate Finish banners (`終結奧義`, `獲勝`, `判定勝`, `戰鬥開始`)
    Flags:
      - Any `spawnText(...)` containing Chinese characters during gameplay!
      - Any `spawnMangaSfx(...)` containing Chinese characters!
      - Any Chinese string literals in `drawStagePlatformsAndGimmicks` / `drawNewStage*` / `drawTelegraphs` / `drawWeaponArcs` / `drawProjectiles` / `drawCustomProjectiles`.
    """
    findings = []
    lines = script_text.splitlines()
    for lineno, line in enumerate(lines, start=1):
        # 1. Any spawnText(...) or spawnMangaSfx(...) containing CJK
        for fn in ("spawnText", "spawnMangaSfx"):
            if f"{fn}(" in line and not line.strip().startswith("function "):
                # Find quoted/template strings on this line
                for m in re.finditer(r"(['\"`])([^'\"`]*?)\1", line):
                    txt = m.group(2)
                    if CJK_RE.search(txt):
                        findings.append({
                            "line": lineno,
                            "type": f"{fn}_chinese",
                            "text": txt,
                            "snippet": line.strip()[:120],
                        })
        # 2. Legacy cutIn / anime cinematic Chinese move title draws
        if ("fillText(" in line or "strokeText(" in line) and CJK_RE.search(line):
            # Ignore allowed banner / HUD / DOM / Japanese kana
            if any(ok in line for ok in ("終結奧義", "獲勝", "判定勝", "戰鬥開始", "battle.banner")):
                continue
            for m in re.finditer(r"(['\"`])([^'\"`]*?)\1", line):
                txt = m.group(2)
                if CJK_RE.search(txt):
                    findings.append({
                        "line": lineno,
                        "type": "canvas_fillText_chinese",
                        "text": txt,
                        "snippet": line.strip()[:120],
                    })
    return findings


def check_combat_iron_rules(script_text: str, intro: dict) -> dict:
    """Gate 5: Zero Chinese combat canvas text, zero legacy separate-window ult, KO-only Ult Finish, #13 Awakening."""
    failures = []
    warnings = []

    # 1. Zero Chinese text in battle canvas
    cn_hits = scan_chinese_in_combat_canvas(script_text)
    if cn_hits:
        failures.append(f"Found {len(cn_hits)} Chinese combat-canvas text calls (must be 0; Japanese SFX only!)")

    # 2. Zero legacy separate-window ultimate cinematic
    legacy_fns = []
    for fn in ("function startAnimeCinematic", "function updateCinematic", "function renderAnimeCinematic"):
        if fn in script_text:
            legacy_fns.append(fn)
    if legacy_fns or intro.get("has_legacy_cinematic"):
        failures.append(f"Legacy separate-window cinematic still present: {legacy_fns}")

    # Check if full-screen blocking battle.cutIn modal overlay still exists
    if re.search(r"if\s*\(\s*battle\.cutIn\s*\)\s*\{[^}]*fillRect\s*\(\s*0\s*,\s*0\s*,\s*CANVAS_W\s*,\s*CANVAS_H", script_text):
        failures.append("Legacy full-screen blocking battle.cutIn overlay still present in drawHUD")

    # 3. Ultimate Finish ONLY on KO (hp <= 0) & projectile isUlt propagation
    ult_finish_calls = [
        (i + 1, l.strip())
        for i, l in enumerate(script_text.splitlines())
        if ("triggerUltimateFinish(" in l or "triggerUltimateFinishV2(" in l)
        and not l.strip().startswith("function ")
    ]
    ko_guard_ok = False
    for ln, txt in ult_finish_calls:
        # Check surrounding 4 lines for hp <= 0 and isUlt
        ctx_block = "\n".join(script_text.splitlines()[max(0, ln - 4):ln + 2])
        if ("hp <= 0" in ctx_block) and ("isUlt" in ctx_block):
            ko_guard_ok = True
        else:
            failures.append(f"triggerUltimateFinish at L{ln} not strictly guarded by (hp <= 0 && isUlt): {txt}")
    if not ult_finish_calls:
        failures.append("No triggerUltimateFinish call found in combat engine")

    # Check updateProjectiles & explodeProjectile propagate isUlt: !!p.isUlt
    is_ult_prop_count = len(re.findall(r"isUlt\s*:\s*!!p\.isUlt|isUlt\s*:\s*Boolean\(p\.isUlt\)", script_text))
    if is_ult_prop_count < 2:
        failures.append(
            f"Projectile/explosion applyHit calls missing `isUlt: !!p.isUlt` propagation (found {is_ult_prop_count}, expected >= 2)"
        )

    # 4. Awakening swap rendering & #13 rules
    has_awaken_swap_render = ("awakenSpriteId" in script_text) and (
        "getActiveSpriteId" in script_text or re.search(r"awakened\s*&&\s*[^;]*awakenSpriteId", script_text)
    )
    if not has_awaken_swap_render:
        failures.append("drawRealSprite / drawHUDPortrait missing `awakenSpriteId` awakening sprite swap logic")

    has_840_awaken = bool(re.search(r"awakenTimer\s*=\s*(840|AWAKEN_DURATION_FRAMES)", script_text))
    if not has_840_awaken:
        warnings.append("Awakening duration not explicitly set to 840 frames (14s @ 60fps per #13)")

    has_comeback_boost = ("1.75" in script_text and "0.4" in script_text) or ("getAwakenGaugeMultiplier" in script_text)
    if not has_comeback_boost:
        warnings.append("Low-HP (<40%) 1.75x awakening comeback boost (#13) not detected")

    has_super_armor = ("hasAwakenSuperArmor" in script_text) or ("SUPER_ARMOR_AWAKEN" in script_text)
    if not has_super_armor:
        warnings.append("Awakened Bijuu/8-Gates light-hit super armor (#13) not detected")

    return {
        "passed": len(failures) == 0,
        "failures": failures,
        "warnings": warnings,
        "chinese_canvas_hits": cn_hits[:40],
        "chinese_canvas_total": len(cn_hits),
        "legacy_cinematic_fns": legacy_fns,
        "is_ult_propagations": is_ult_prop_count,
        "ko_only_ult_finish": ko_guard_ok and len(ult_finish_calls) > 0,
        "awaken_swap_wired": bool(has_awaken_swap_render),
        "awaken_840f": has_840_awaken,
        "comeback_boost_1_75x": has_comeback_boost,
        "super_armor_wired": has_super_armor,
    }


# =============================================================================
# FULL AUDIT RUNNER (FINAL / BASELINE HTML)
# =============================================================================
def run_html_audit(html_path: Path, mode: str) -> dict:
    if not html_path.exists():
        return {
            "mode": mode,
            "target": str(html_path),
            "overall_passed": False,
            "error": f"Target HTML not found: {html_path}",
        }

    html_text = html_path.read_text(encoding="utf-8")
    file_size_bytes = html_path.stat().st_size
    script_text = extract_script_from_html(html_text)
    assets = extract_assets_json_from_html(html_text)
    intro = run_node_html_introspection(html_path)

    report = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "mode": mode,
        "target_html": str(html_path),
        "file_size_mb": round(file_size_bytes / (1024 * 1024), 3),
        "js_syntax_ok": intro.get("syntax_ok", False),
        "js_syntax_err": intro.get("syntax_err", ""),
        "vm_error": intro.get("vm_error"),
        "gates": {},
    }

    chars = intro.get("characters", [])
    char_by_id = {c["id"]: c for c in chars}
    sprites_dict = assets.get("sprites", {})
    stages_dict = assets.get("stages", {})
    vfx_dict = assets.get("vfx", {})

    # -------------------------------------------------------------------------
    # GATE 1: Sprite 100% Uniqueness, 400x44 Geometry & 8-Frame Animation
    # -------------------------------------------------------------------------
    g1_failures = []
    g1_warnings = []
    sprite_analyses = {}
    uri_hashes = defaultdict(list)
    px_hashes = defaultdict(list)

    for sid, uri in sprites_dict.items():
        info = analyze_sprite_sheet(sid, uri)
        sprite_analyses[sid] = info
        uri_hashes[info["uri_sha256"]].append(sid)
        if info["pixel_sha256"]:
            px_hashes[info["pixel_sha256"]].append(sid)
        if not info["ok"]:
            g1_failures.append(f"Sprite `{sid}` failed integrity: {'; '.join(info['errors'])}")
        if info["edge_clip_warnings"]:
            g1_warnings.append(f"Sprite `{sid}` border touch: {info['edge_clip_warnings'][0]}")

    dup_uri_groups = {h: ids for h, ids in uri_hashes.items() if len(ids) > 1}
    dup_px_groups = {h: ids for h, ids in px_hashes.items() if len(ids) > 1}
    if dup_uri_groups:
        g1_failures.append(f"Duplicate sprite Data URI hashes found: {dup_uri_groups}")
    if dup_px_groups:
        g1_failures.append(f"Duplicate sprite decoded RGBA pixels found: {dup_px_groups}")

    # Check every playable character & every awakenSpriteId exists in ASSETS.sprites
    missing_playable_sprites = [c["id"] for c in chars if c["id"] not in sprites_dict]
    if missing_playable_sprites:
        g1_failures.append(f"Playable characters missing sprite sheet: {missing_playable_sprites}")

    missing_awaken_sprites = [
        f"{cid}->{awk}" for cid, awk in REQUIRED_AWAKEN_SWAPS.items() if awk not in sprites_dict
    ]
    if missing_awaken_sprites:
        g1_failures.append(f"Missing awakenSpriteId sprite sheets in ASSETS.sprites: {missing_awaken_sprites}")

    leftover_unused_sprites = sorted(REMOVED_UNUSED_SPRITE_IDS & set(sprites_dict.keys()))
    if leftover_unused_sprites:
        g1_warnings.append(f"Unused removed sprites still in ASSETS.sprites (can drop to save size): {leftover_unused_sprites}")

    # Check adult_sasuke specifically is NOT duplicate of rinne_sasuke or baseline hash
    if "adult_sasuke" in sprite_analyses:
        as_h = sprite_analyses["adult_sasuke"]["uri_sha256"]
        rs_h = sprite_analyses.get("rinne_sasuke", {}).get("uri_sha256")
        if as_h == rs_h or as_h.startswith(BASELINE_ADULT_SASUKE_DUP_HASH):
            g1_failures.append("`adult_sasuke` still uses duplicate `rinne_sasuke` sprite — must be independently redrawn!")
    else:
        g1_failures.append("`adult_sasuke` sprite missing from ASSETS.sprites")

    # Stage & VFX asset counts & dimensions
    bad_stage_art = []
    for st_id, uri in stages_dict.items():
        img, _ = decode_data_uri(uri)
        if img is None or img.size != (STAGE_W, STAGE_H):
            bad_stage_art.append(f"{st_id}:{img.size if img else 'invalid'}")
    if bad_stage_art:
        g1_failures.append(f"Invalid stage art dimensions (expected {STAGE_W}x{STAGE_H}): {bad_stage_art}")

    bad_vfx_art = []
    for vf_id, uri in vfx_dict.items():
        img, _ = decode_data_uri(uri)
        if img is None or img.size != (VFX_W, VFX_H):
            bad_vfx_art.append(f"{vf_id}:{img.size if img else 'invalid'}")
    if bad_vfx_art:
        g1_failures.append(f"Invalid VFX sheet dimensions (expected {VFX_W}x{VFX_H}): {bad_vfx_art}")

    # HD Portraits check (#15/#42: 96 x 48x48/96x96/112x112 WebP, zero duplicates)
    portraits_dict = assets.get("portraits", {})
    dup_portrait_groups = {}
    bad_portraits = []
    missing_portraits = []
    valid_portrait_sizes = {(48, 48), (96, 96), (112, 112)}
    if portraits_dict:
        p_hashes = defaultdict(list)
        for pid, uri in portraits_dict.items():
            p_hashes[hashlib.sha256(uri.encode("utf-8")).hexdigest()[:16]].append(pid)
            img, _ = decode_data_uri(uri)
            if img is None or img.size not in valid_portrait_sizes:
                bad_portraits.append(f"{pid}:{img.size if img else 'invalid'}")
        dup_portrait_groups = {h: ks for h, ks in p_hashes.items() if len(ks) > 1}
        expected_p_ids = set(c["id"] for c in chars) | set(REQUIRED_AWAKEN_SWAPS.values())
        missing_portraits = sorted(expected_p_ids - set(portraits_dict.keys()))
        if dup_portrait_groups:
            g1_failures.append(f"Duplicate HD portrait hashes found: {dup_portrait_groups}")
        if bad_portraits:
            g1_failures.append(f"Invalid HD portrait dimensions (expected one of {sorted(valid_portrait_sizes)}): {bad_portraits[:12]}")
        if missing_portraits:
            g1_failures.append(f"Missing HD portraits ({len(missing_portraits)}): {missing_portraits[:12]}")
    else:
        g1_failures.append("ASSETS.portraits missing (expected 96 HD pixel portraits per #15/#42)")

    report["gates"]["gate1_sprite_uniqueness"] = {
        "passed": len(g1_failures) == 0,
        "total_sprites": len(sprites_dict),
        "expected_total_sprites": EXPECTED_TOTAL_SPRITES,
        "duplicate_uri_groups": dup_uri_groups,
        "duplicate_pixel_groups": dup_px_groups,
        "total_portraits": len(portraits_dict),
        "duplicate_portrait_groups": dup_portrait_groups,
        "total_stages_art": len(stages_dict),
        "total_vfx_art": len(vfx_dict),
        "failures": g1_failures,
        "warnings": g1_warnings[:25],
    }

    # -------------------------------------------------------------------------
    # GATE 2: Roster Streamlining (80 Playable + 16 Awaken Swaps + 15 Kids)
    # -------------------------------------------------------------------------
    g2_failures = []
    g2_warnings = []
    playable_ids = [c["id"] for c in chars]
    playable_set = set(playable_ids)

    if len(playable_ids) != EXPECTED_PLAYABLE_COUNT:
        g2_failures.append(f"Expected {EXPECTED_PLAYABLE_COUNT} playable characters, found {len(playable_ids)}")
    if len(playable_set) != len(playable_ids):
        dups = [k for k, v in Counter(playable_ids).items() if v > 1]
        g2_failures.append(f"Duplicate character IDs in CHARACTERS: {dups}")

    still_present_removed = sorted(REMOVED_PLAYABLE_IDS & playable_set)
    if still_present_removed:
        g2_failures.append(
            f"Pure-transform duplicate slots still in playable CHARACTERS ({len(still_present_removed)}): {still_present_removed}"
        )

    missing_kids = [k for k in REQUIRED_KID_IDS if k not in playable_set]
    if missing_kids:
        g2_failures.append(f"Missing required kid-era characters ({len(missing_kids)}): {missing_kids}")

    if "sage_naruto" not in playable_set:
        g2_failures.append("`sage_naruto` must remain as standalone playable character (per #11)")

    wrong_awaken_bindings = []
    for base_id, expected_awk in REQUIRED_AWAKEN_SWAPS.items():
        ch = char_by_id.get(base_id)
        if not ch:
            wrong_awaken_bindings.append(f"{base_id} (missing from roster)")
        elif ch.get("awakenSpriteId") != expected_awk:
            wrong_awaken_bindings.append(
                f"{base_id} (expected awakenSpriteId='{expected_awk}', got '{ch.get('awakenSpriteId')}')"
            )
    if wrong_awaken_bindings:
        g2_failures.append(f"Incorrect/missing awakenSpriteId bindings: {wrong_awaken_bindings}")

    missing_era = [c["id"] for c in chars if not c.get("era")]
    if missing_era:
        g2_failures.append(f"Characters missing era badge ({len(missing_era)}): {missing_era[:12]}")

    stage_ids = {s["id"] for s in intro.get("stages", [])}
    missing_stages = [s for s in REQUIRED_NEW_STAGES if s not in stage_ids]
    if len(stage_ids) != EXPECTED_STAGE_COUNT or missing_stages:
        g2_failures.append(
            f"Stages mismatch: found {len(stage_ids)} (expected {EXPECTED_STAGE_COUNT}), missing new: {missing_stages}"
        )

    missing_vfx = [v for v in REQUIRED_NEW_VFX if v not in vfx_dict]
    if len(vfx_dict) < EXPECTED_VFX_COUNT or missing_vfx:
        g2_failures.append(
            f"VFX sheets mismatch: found {len(vfx_dict)} (expected {EXPECTED_VFX_COUNT}), missing: {missing_vfx}"
        )

    report["gates"]["gate2_roster_and_eras"] = {
        "passed": len(g2_failures) == 0,
        "playable_count": len(playable_ids),
        "awaken_swaps_verified": EXPECTED_AWAKEN_SWAP_COUNT - len(wrong_awaken_bindings),
        "kids_present": len(REQUIRED_KID_IDS) - len(missing_kids),
        "stages_count": len(stage_ids),
        "vfx_count": len(vfx_dict),
        "failures": g2_failures,
        "warnings": g2_warnings,
    }

    # -------------------------------------------------------------------------
    # GATE 3: 100% Character Differentiation & Anti-Fallback Verification
    # -------------------------------------------------------------------------
    g3_failures = []
    g3_warnings = []
    sim_by_id = {s["id"]: s for s in intro.get("simulation", [])}

    non_naruto_so6p_fallbacks = []
    empty_down_ults = []
    untagged_ult_chars = []
    sim_errors = []
    tuple_buckets = defaultdict(list)
    spec_sfx_set = set()
    ult_sfx_set = set()
    melee_sfx_set = set()
    awk_melee_diff = 0
    awk_spec_diff = 0
    awk_action_diff = 0
    awk_untagged_ult = []

    for c in chars:
        cid = c["id"]
        sim = sim_by_id.get(cid, {})
        if sim.get("simError"):
            sim_errors.append(f"{cid}: {sim['simError']}")
        down_kinds = sim.get("downUltKinds", [])
        if "so6pShuriken" in down_kinds and cid not in NARUTO_FAMILY_IDS:
            non_naruto_so6p_fallbacks.append(cid)
        if not down_kinds:
            empty_down_ults.append(cid)
        if not sim.get("allUltTaggedIsUlt", True):
            untagged_ult_chars.append(cid)
        if sim.get("awkMeleeDiff"):
            awk_melee_diff += 1
        if sim.get("awkSpecDiff"):
            awk_spec_diff += 1
        if sim.get("awkActionDiff"):
            awk_action_diff += 1
        if not sim.get("awkActionTaggedIsUlt", True):
            awk_untagged_ult.append(cid)

        for k in sim.get("specSfx", []):
            spec_sfx_set.add(k)
        for k in sim.get("downUltSfx", []):
            ult_sfx_set.add(k)
        if isinstance(c.get("sfxSig"), dict):
            if c["sfxSig"].get("melee"):
                melee_sfx_set.add(c["sfxSig"]["melee"])
            if c["sfxSig"].get("spec"):
                spec_sfx_set.add(c["sfxSig"]["spec"])
            if c["sfxSig"].get("ult"):
                ult_sfx_set.add(c["sfxSig"]["ult"])

        def _hval(v):
            return json.dumps(v, sort_keys=True) if isinstance(v, (dict, list)) else v
        sig_tuple = (
            _hval(c.get("comboArchetype")),
            _hval(c.get("meleeReach")),
            _hval(c.get("uKind")),
            _hval(c.get("wuKind")),
            _hval(c.get("suKind")),
            _hval(c.get("iKind")),
            _hval(c.get("wiKind")),
            tuple(_hval(dk) for dk in down_kinds),
            json.dumps(c.get("sfxSig"), sort_keys=True) if c.get("sfxSig") else None,
        )
        tuple_buckets[sig_tuple].append(cid)

    if non_naruto_so6p_fallbacks:
        g3_failures.append(
            f"Non-Naruto characters falling into generic `so6pShuriken` fallback ({len(non_naruto_so6p_fallbacks)}): {non_naruto_so6p_fallbacks}"
        )
    if empty_down_ults:
        g3_warnings.append(f"Characters whose downSuper spawned 0 projectiles (verify melee/instant ult): {empty_down_ults[:15]}")
    if untagged_ult_chars:
        g3_failures.append(f"Characters with ultimate projectiles missing `isUlt: true` ({len(untagged_ult_chars)}): {untagged_ult_chars[:15]}")
    if awk_untagged_ult:
        g3_failures.append(f"Awakened actions missing `isUlt: true` for KO Ultimate Finish ({len(awk_untagged_ult)}): {awk_untagged_ult[:12]}")
    if sim_errors:
        g3_failures.append(f"Simulation runtime errors during fireSpecial/fireSuper ({len(sim_errors)}): {sim_errors[:10]}")

    min_awk_req = int(len(chars) * 0.90) if chars else 72
    if awk_melee_diff < min_awk_req:
        g3_failures.append(f"Awakened melee differentiation (#22) too low: {awk_melee_diff}/{len(chars)} (expected >= {min_awk_req})")
    if awk_spec_diff < min_awk_req:
        g3_failures.append(f"Awakened special differentiation (#22) too low: {awk_spec_diff}/{len(chars)} (expected >= {min_awk_req})")
    if awk_action_diff < min_awk_req:
        g3_failures.append(f"Awakened burst action differentiation (#22, locks regular S+I) too low: {awk_action_diff}/{len(chars)} (expected >= {min_awk_req})")

    exact_dup_tuples = [ids for ids in tuple_buckets.values() if len(ids) > 1]
    unique_ratio = round(len(tuple_buckets) / max(1, len(chars)) * 100, 1)
    if exact_dup_tuples:
        g3_failures.append(
            f"Identical combat differentiation tuples found ({len(exact_dup_tuples)} collision groups, uniqueness {unique_ratio}%): {exact_dup_tuples[:10]}"
        )
    if len(spec_sfx_set) < 8:
        g3_failures.append(f"Low Special SFX diversity: only {len(spec_sfx_set)} distinct SFX keys ({sorted(spec_sfx_set)})")
    if len(ult_sfx_set) < 8:
        g3_failures.append(f"Low Ultimate SFX diversity: only {len(ult_sfx_set)} distinct SFX keys ({sorted(ult_sfx_set)})")

    report["gates"]["gate3_differentiation"] = {
        "passed": len(g3_failures) == 0,
        "unique_combat_signatures": len(tuple_buckets),
        "total_characters": len(chars),
        "uniqueness_pct": unique_ratio,
        "non_naruto_so6p_fallback_count": len(non_naruto_so6p_fallbacks),
        "non_naruto_so6p_fallbacks": non_naruto_so6p_fallbacks,
        "awakened_diff": {
            "melee_transformed": awk_melee_diff,
            "special_transformed": awk_spec_diff,
            "action_transformed": awk_action_diff,
        },
        "distinct_melee_sfx": sorted(melee_sfx_set),
        "distinct_spec_sfx": sorted(spec_sfx_set),
        "distinct_ult_sfx": sorted(ult_sfx_set),
        "exact_tuple_collisions": exact_dup_tuples,
        "failures": g3_failures,
        "warnings": g3_warnings,
    }

    # -------------------------------------------------------------------------
    # GATE 4: Attack Range Tier Distribution Verification
    # -------------------------------------------------------------------------
    g4_failures = []
    g4_warnings = []
    reaches = [c["meleeReach"] for c in chars if isinstance(c.get("meleeReach"), (int, float))]
    missing_reach = [c["id"] for c in chars if not isinstance(c.get("meleeReach"), (int, float))]

    short_c = sum(1 for r in reaches if r <= 92)
    mid_c = sum(1 for r in reaches if 93 <= r <= 126)
    long_c = sum(1 for r in reaches if r >= 127)

    spec_cls_counts = Counter()
    ult_cls_counts = Counter()
    cataclysm_no_telegraph = []
    for c in chars:
        sr = c.get("specialRange")
        if isinstance(sr, dict) and sr.get("cls"):
            spec_cls_counts[sr["cls"]] += 1
        ur = c.get("ultRange")
        if isinstance(ur, dict) and ur.get("cls"):
            ult_cls_counts[ur["cls"]] += 1
            if ur["cls"] == "cataclysm" and (ur.get("telegraphFrames", 0) < 18):
                cataclysm_no_telegraph.append(c["id"])

    if missing_reach:
        g4_failures.append(f"Characters missing `meleeReach` ({len(missing_reach)}): {missing_reach[:12]}")
    if reaches:
        min_r, max_r = min(reaches), max(reaches)
        if min_r > 80:
            g4_failures.append(f"Shortest meleeReach ({min_r}px) not short enough (expected <= 80px)")
        if max_r < 150:
            g4_failures.append(f"Longest meleeReach ({max_r}px) not long enough (expected >= 150px)")
        if short_c < 10 or mid_c < 15 or long_c < 15:
            g4_failures.append(f"Unbalanced melee reach tiers: short={short_c}, mid={mid_c}, long={long_c}")
    else:
        min_r, max_r = None, None
        g4_failures.append("No meleeReach data found on any character")

    if len(spec_cls_counts) < 3:
        g4_failures.append(f"specialRange must cover all 3 classes (tight/mid/wide), found: {dict(spec_cls_counts)}")
    if len(ult_cls_counts) < 3:
        g4_failures.append(f"ultRange must cover all 3 classes (precision/beam/cataclysm), found: {dict(ult_cls_counts)}")
    if cataclysm_no_telegraph:
        g4_failures.append(f"Cataclysm ultimates missing >=18f telegraphFrames: {cataclysm_no_telegraph}")

    report["gates"]["gate4_range_tiers"] = {
        "passed": len(g4_failures) == 0,
        "melee_reach_min": min_r,
        "melee_reach_max": max_r,
        "melee_reach_spread": (max_r - min_r) if (min_r is not None and max_r is not None) else 0,
        "melee_tiers": {"short_le92": short_c, "mid_93_126": mid_c, "long_ge127": long_c},
        "special_range_classes": dict(spec_cls_counts),
        "ult_range_classes": dict(ult_cls_counts),
        "failures": g4_failures,
        "warnings": g4_warnings,
    }

    # -------------------------------------------------------------------------
    # GATE 5: Ironclad Combat Rules (Zero Chinese, In-Arena Ult, KO-Only Finish)
    # -------------------------------------------------------------------------
    report["gates"]["gate5_iron_rules"] = check_combat_iron_rules(script_text, intro)

    # -------------------------------------------------------------------------
    # GATE 6: Silky Feel, Storm 3/4 Mechanics (#15/#18) & File Size Budget
    # -------------------------------------------------------------------------
    g6_failures = []
    g6_warnings = []
    silky = intro.get("silky_symbols", {})
    missing_silky = [k for k, v in silky.items() if not v]
    if missing_silky:
        g6_failures.append(f"Silky motion module symbols missing from HTML: {missing_silky}")
    if not intro.get("syntax_ok", False):
        g6_failures.append(f"JS syntax check failed: {intro.get('syntax_err')}")

    # Check #15 & #18 Storm 3/4 feel upgrades
    storm_features = {
        "projectile_clash": ("resolveProjectileClashes" in script_text) or ("clash" in script_text.lower() and "ガキィン" in script_text),
        "just_guard": ("tryJustGuardParry" in script_text) or ("justGuard" in script_text),
        "chakra_chase": ("tryChakraChaseDash" in script_text) or ("chakraChase" in script_text),
        "impact_frame": ("triggerImpactFrame" in script_text) or ("impactFrame" in script_text),
        "leader_switch_3v3": ("switchLeader" in script_text) or ("tagIn" in script_text) or ("swL" in script_text),
        "team_bond": ("teamBond" in script_text) or ("TEAM_BONDS" in script_text) or ("羈絆" in html_text),
    }
    missing_storm = [k for k, ok in storm_features.items() if not ok]
    if missing_storm:
        g6_warnings.append(f"Storm 3/4 feel upgrades (#15/#18) not detected: {missing_storm}")

    if report["file_size_mb"] > 2.6:
        g6_warnings.append(f"HTML file size {report['file_size_mb']} MB exceeds ideal 2.2 MB budget")

    report["gates"]["gate6_silky_feel"] = {
        "passed": len(g6_failures) == 0,
        "silky_symbols": silky,
        "storm_features": storm_features,
        "file_size_mb": report["file_size_mb"],
        "failures": g6_failures,
        "warnings": g6_warnings,
    }

    report["overall_passed"] = all(g["passed"] for g in report["gates"].values())
    return report


# =============================================================================
# STAGED PRE-INTEGRATION AUDIT (TEAM 1..7 ARTIFACTS)
# =============================================================================
def run_staged_audit() -> dict:
    """Audits all currently delivered team artifacts before/during integration."""
    base_assets = json.loads(DEFAULT_BASELINE_ASSETS.read_text(encoding="utf-8"))
    team1_dir = Path(__file__).resolve().parents[1] / 'team1_chars'
    team2_dir = Path(__file__).resolve().parents[1] / 'team2_stages'
    team3_dir = Path(__file__).resolve().parents[1] / 'team3_vfx_sfx'
    team5_dir = Path(__file__).resolve().parents[1] / 'team5_netcode'
    team6_dir = Path(__file__).resolve().parents[1] / 'team6_audit'
    team7_dir = Path(__file__).resolve().parents[1] / 'team7_portraits'

    merged_sprites = dict(base_assets.get("sprites", {}))
    for k in REMOVED_UNUSED_SPRITE_IDS:
        merged_sprites.pop(k, None)

    new_sprite_files = [
        team1_dir / "sprites_14_new.json",
        team1_dir / "sprites_13_new.json",
        team1_dir / "sprites_10_kids.json",
    ]
    loaded_t1_sprites = []
    for f in new_sprite_files:
        if f.exists():
            data = json.loads(f.read_text(encoding="utf-8"))
            merged_sprites.update(data)
            loaded_t1_sprites.append(f"{f.name} ({len(data)} keys)")
            break
    # Check if sixtails_naruto is in a separate file
    six_f = team1_dir / "sprite_sixtails_naruto.json"
    if six_f.exists():
        data = json.loads(six_f.read_text(encoding="utf-8"))
        merged_sprites.update(data)
        loaded_t1_sprites.append(f"{six_f.name} ({len(data)} keys)")

    # Analyze all merged sprites
    uri_hashes = defaultdict(list)
    px_hashes = defaultdict(list)
    bad_sprites = []
    for sid, uri in merged_sprites.items():
        info = analyze_sprite_sheet(sid, uri)
        uri_hashes[info["uri_sha256"]].append(sid)
        if info["pixel_sha256"]:
            px_hashes[info["pixel_sha256"]].append(sid)
        if not info["ok"]:
            bad_sprites.append({sid: info["errors"]})

    dup_uri = {h: ks for h, ks in uri_hashes.items() if len(ks) > 1}
    dup_px = {h: ks for h, ks in px_hashes.items() if len(ks) > 1}

    # Check team2 stages
    t2_art_path = team2_dir / "stages_new6_art.json"
    t2_stages_ok = False
    t2_stage_keys = []
    if t2_art_path.exists():
        t2_art = json.loads(t2_art_path.read_text(encoding="utf-8"))
        t2_stage_keys = list(t2_art.keys())
        t2_stages_ok = all(k in t2_art for k in REQUIRED_NEW_STAGES)

    # Check team3 vfx
    t3_vfx_path = team3_dir / "vfx_new4_sheets.json"
    t3_vfx_ok = False
    t3_vfx_keys = []
    if t3_vfx_path.exists():
        t3_vfx = json.loads(t3_vfx_path.read_text(encoding="utf-8"))
        t3_vfx_keys = list(t3_vfx.keys())
        t3_vfx_ok = all(k in t3_vfx for k in REQUIRED_NEW_VFX)

    # Check team6 silky module
    t6_silky = team6_dir / "silky_motion_and_ranges.js"
    silky_entries = 0
    if t6_silky.exists():
        proc = subprocess.run(
            ["node", "-e", f"const M=require('{t6_silky}'); console.log(Object.keys(M.CHAR_RANGE_TABLE).length);"],
            capture_output=True, text=True, timeout=10
        )
        if proc.returncode == 0:
            silky_entries = int(proc.stdout.strip())

    # Check team7 HD portraits
    t7_port_path = team7_dir / "portraits_96_hd.json"
    t7_port_count = 0
    t7_port_dups = {}
    t7_port_bad = []
    if t7_port_path.exists():
        t7_ports = json.loads(t7_port_path.read_text(encoding="utf-8"))
        t7_port_count = len(t7_ports)
        ph = defaultdict(list)
        for pid, uri in t7_ports.items():
            ph[hashlib.sha256(uri.encode("utf-8")).hexdigest()[:16]].append(pid)
            img, _ = decode_data_uri(uri)
            if img is None or img.size != (PORTRAIT_W, PORTRAIT_H):
                t7_port_bad.append(pid)
        t7_port_dups = {h: ks for h, ks in ph.items() if len(ks) > 1}

    expected_all_96 = set(REQUIRED_KID_IDS) | set(REQUIRED_AWAKEN_SWAPS.values()) | {"adult_sasuke", "sage_naruto"}
    missing_from_merged = sorted(expected_all_96 - set(merged_sprites.keys()))

    return {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "mode": "staged",
        "team1_sprite_sources": loaded_t1_sprites,
        "merged_sprite_count": len(merged_sprites),
        "expected_sprite_count": EXPECTED_TOTAL_SPRITES,
        "missing_required_sprites": missing_from_merged,
        "duplicate_uri_groups": dup_uri,
        "duplicate_pixel_groups": dup_px,
        "bad_sprites": bad_sprites,
        "team2_new6_stages_ok": t2_stages_ok,
        "team2_stage_keys": t2_stage_keys,
        "team3_new4_vfx_ok": t3_vfx_ok,
        "team3_vfx_keys": t3_vfx_keys,
        "team3_sound_v2_exists": (team3_dir / "sound_engine_v2.js").exists(),
        "team3_combat_fx_exists": (team3_dir / "vfx_projectiles_and_combat_fx.js").exists(),
        "team5_netcode_exists": (team5_dir / "netcode_v2.js").exists(),
        "team6_silky_range_entries": silky_entries,
        "team7_portraits_count": t7_port_count,
        "team7_portraits_dups": t7_port_dups,
        "team7_portraits_bad": t7_port_bad,
        "overall_passed": (
            len(merged_sprites) == EXPECTED_TOTAL_SPRITES
            and not missing_from_merged
            and not dup_uri
            and not dup_px
            and not bad_sprites
            and t2_stages_ok
            and t3_vfx_ok
            and silky_entries == EXPECTED_TOTAL_SPRITES
        ),
    }


# =============================================================================
# MARKDOWN REPORT GENERATOR
# =============================================================================
def render_markdown_report(report: dict) -> str:
    lines = []
    status_badge = "PASS" if report.get("overall_passed") else "FAIL"
    lines.append(f"# 全角色 100% 差異化與絲滑手感總審計報告 (`{report.get('mode')}` — **{status_badge}**)")
    lines.append("")
    lines.append(f"- 審計時間：`{report.get('timestamp')}`")
    if "target_html" in report:
        lines.append(f"- 目標檔案：`{report['target_html']}`（**{report.get('file_size_mb')} MB**）")
        lines.append(f"- JS 語法檢查：`{'PASS' if report.get('js_syntax_ok') else 'FAIL'}`")
    lines.append("")

    if report.get("mode") == "staged":
        lines.append("## Staged 整合前預檢摘要")
        lines.append(f"- 合併精靈圖總數：**{report['merged_sprite_count']} / {report['expected_sprite_count']}**（來源：{', '.join(report['team1_sprite_sources']) or '尚未產出'}）")
        lines.append(f"- 尚缺關鍵精靈圖：`{report['missing_required_sprites']}`")
        lines.append(f"- 精靈圖重複 URI 雜湊：`{report['duplicate_uri_groups']}`")
        lines.append(f"- 精靈圖重複像素雜湊：`{report['duplicate_pixel_groups']}`")
        lines.append(f"- 異常精靈圖：`{len(report['bad_sprites'])}`")
        lines.append(f"- Team 2 新 6 場地：`{'OK' if report['team2_new6_stages_ok'] else 'PENDING'}` ({report['team2_stage_keys']})")
        lines.append(f"- Team 3 新 4 VFX 表：`{'OK' if report['team3_new4_vfx_ok'] else 'PENDING'}` ({report['team3_vfx_keys']})")
        lines.append(f"- Team 3 音效 v2 / 招式模組：`{report['team3_sound_v2_exists']}` / `{report['team3_combat_fx_exists']}`")
        lines.append(f"- Team 5 連線 v2：`{report['team5_netcode_exists']}`")
        lines.append(f"- Team 6 範圍矩陣覆蓋：**{report['team6_silky_range_entries']} / {report['expected_sprite_count']}**")
        return "\n".join(lines) + "\n"

    gates = report.get("gates", {})
    lines.append("## 六大審計閘門總覽")
    lines.append("")
    lines.append("| 閘門 | 狀態 | 關鍵指標 | 缺失數 |")
    lines.append("|---|---|---|---|")
    gate_labels = {
        "gate1_sprite_uniqueness": "1. 精靈圖 100% 獨立與 8 幀動作品質",
        "gate2_roster_and_eras": "2. 陣容精簡（80人＋16覺醒＋15少年＋18場地＋10VFX）",
        "gate3_differentiation": "3. 全角色招式／音效差異化＆零通用 Fallback",
        "gate4_range_tiers": "4. 普攻／小招／大招攻擊範圍分級＆預警",
        "gate5_iron_rules": "5. 鐵律檢核（零中文戰場／同視窗大招／擊殺終結奧義）",
        "gate6_silky_feel": "6. 超級絲滑手感模組整合與體積控管",
    }
    for gk, label in gate_labels.items():
        g = gates.get(gk, {})
        st = "✅ PASS" if g.get("passed") else "❌ FAIL"
        fc = len(g.get("failures", []))
        if gk == "gate1_sprite_uniqueness":
            metric = f"{g.get('total_sprites')}/{g.get('expected_total_sprites')} 精靈圖, 重複={len(g.get('duplicate_uri_groups', {}))}"
        elif gk == "gate2_roster_and_eras":
            metric = f"{g.get('playable_count')}角, {g.get('awaken_swaps_verified')}/16覺醒, {g.get('kids_present')}/15少年, {g.get('stages_count')}場地"
        elif gk == "gate3_differentiation":
            metric = f"獨立度 {g.get('uniqueness_pct')}%, 非鳴人so6p={g.get('non_naruto_so6p_fallback_count')}, SFX={len(g.get('distinct_spec_sfx',[]))}/{len(g.get('distinct_ult_sfx',[]))}"
        elif gk == "gate4_range_tiers":
            t = g.get("melee_tiers", {})
            metric = f"{g.get('melee_reach_min')}~{g.get('melee_reach_max')}px (短{t.get('short_le92')}/中{t.get('mid_93_126')}/長{t.get('long_ge127')})"
        elif gk == "gate5_iron_rules":
            metric = f"中文戰場字={g.get('chinese_canvas_total')}, isUlt傳遞={g.get('is_ult_propagations')}, 覺醒換圖={g.get('awaken_swap_wired')}"
        else:
            metric = f"{g.get('file_size_mb')} MB"
        lines.append(f"| {label} | {st} | {metric} | {fc} |")

    lines.append("")
    for gk, label in gate_labels.items():
        g = gates.get(gk, {})
        lines.append(f"### {label} — `{'PASS' if g.get('passed') else 'FAIL'}`")
        if g.get("failures"):
            lines.append("**Failures（必須修正）：**")
            for f in g["failures"]:
                lines.append(f"- ❌ {f}")
        if g.get("warnings"):
            lines.append("**Warnings：**")
            for w in g["warnings"][:10]:
                lines.append(f"- ⚠️ {w}")
        if not g.get("failures") and not g.get("warnings"):
            lines.append("- ✅ 全部項目 100% 通過，零缺陷！")
        lines.append("")

    # Range distribution breakdown
    g4 = gates.get("gate4_range_tiers", {})
    if g4:
        lines.append("## 攻擊範圍分級統計")
        lines.append(f"- 普攻距離：`{g4.get('melee_reach_min')}px` ～ `{g4.get('melee_reach_max')}px`（差距 `{g4.get('melee_reach_spread')}px`）")
        lines.append(f"- 普攻分佈：`{g4.get('melee_tiers')}`")
        lines.append(f"- 小招分佈：`{g4.get('special_range_classes')}`")
        lines.append(f"- 必殺/大招分佈：`{g4.get('ult_range_classes')}`")
        lines.append("")

    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="Naruto Storm HD-2D 100% Character Audit Script")
    parser.add_argument("--mode", choices=["final", "staged", "baseline"], default="final")
    parser.add_argument("--html", type=str, default=None, help="Path to HTML file for final/baseline mode")
    parser.add_argument("--out-prefix", type=str, default="audit_report", help="Output filename prefix in team6_audit/")
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    if args.mode == "staged":
        report = run_staged_audit()
    elif args.mode == "baseline":
        target = Path(args.html) if args.html else DEFAULT_BASELINE_HTML
        report = run_html_audit(target, mode="baseline")
    else:
        target = Path(args.html) if args.html else DEFAULT_FINAL_HTML
        report = run_html_audit(target, mode="final")

    json_path = OUT_DIR / f"{args.out_prefix}.json"
    md_path = OUT_DIR / f"{args.out_prefix}.md"
    json_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    md_path.write_text(render_markdown_report(report), encoding="utf-8")

    print(f"[audit_all_characters] mode={args.mode} overall_passed={report.get('overall_passed')}")
    print(f"  JSON: {json_path}")
    print(f"  MD  : {md_path}")
    if args.mode != "staged" and "gates" in report:
        for gk, g in report["gates"].items():
            print(f"  - {gk}: {'PASS' if g['passed'] else 'FAIL'} (failures={len(g.get('failures', []))})")
    elif args.mode == "staged":
        print(f"  - merged_sprites={report['merged_sprite_count']}/{report['expected_sprite_count']} missing={report['missing_required_sprites']}")
        print(f"  - dup_uri={report['duplicate_uri_groups']} dup_px={report['duplicate_pixel_groups']} bad={len(report['bad_sprites'])}")
        print(f"  - team2={report['team2_new6_stages_ok']} team3_vfx={report['team3_new4_vfx_ok']} team6_ranges={report['team6_silky_range_entries']}")

    sys.exit(0 if report.get("overall_passed") else 1)


if __name__ == "__main__":
    main()
