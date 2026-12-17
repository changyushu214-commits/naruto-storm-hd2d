#!/usr/bin/env python3
"""
Master Integration Builder for NARUTO STORM HD-2D (80 Unique Fighters + 16 Awaken Swaps
+ 96 HD Portraits + 18 Stages + 10 VFX Sheets + 38 SFX + Silky Motion + 3v3 Leader Switch
+ Team Bonds + Storm 3 Clash/Parry/Chase + Upgraded Netcode v2).

Strictly read-only on /home/antigravity/upload/!
Outputs:
  - /home/antigravity/work/assets_95_v11_hd2d.json
  - /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html
"""

import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

UPLOAD_DIR = Path('/home/antigravity/upload')
WORK_DIR = Path('/home/antigravity/work')

BASE_HTML = UPLOAD_DIR / 'naruto_storm_30_hd2d.html'
BASE_ASSETS = UPLOAD_DIR / 'assets_85_v10_hd2d.json'

TEAM1 = WORK_DIR / 'team1_chars'
TEAM2 = WORK_DIR / 'team2_stages'
TEAM3 = WORK_DIR / 'team3_vfx_sfx'
TEAM4 = WORK_DIR / 'team4_integration'
TEAM5 = WORK_DIR / 'team5_netcode'
TEAM6 = WORK_DIR / 'team6_audit'
TEAM7 = WORK_DIR / 'team7_portraits'
HD2D_SPRITES = WORK_DIR / 'hd2d_sprites'

OUT_ASSETS = WORK_DIR / 'assets_95_v11_hd2d.json'
OUT_HTML = WORK_DIR / 'NARUTO_STORM_HD2D_85人連線版.html'

# 26 AI-drawn 768x96 HD-2D sprite IDs across batch1..4
HD2D_26_IDS = [
    'kiba_kid', 'shino_kid', 'hinata_kid', 'shikamaru_kid', 'choji_kid', 'ino_kid', 'rocklee_kid',
    'neji_kid', 'tenten_kid', 'gaara_kid', 'kakashi_kid', 'obito_kid', 'adult_sasuke', 'sixtails_naruto',
    'dms_kakashi', 'edo_minato', 'edo_nagato', 'war_obito', 'valley_madara', 'sage_hashirama',
    'karma_boruto', 'gate6_lee', 'edo_itachi', 'juubidara', 'naruto', 'sasuke',
]

# Exact thematic 5-page x 16-char = 80 playable fighter ordering
THEMATIC_ORDER_80 = [
    # Page 1: 主角・木葉核心 (16)
    'naruto_kid', 'naruto', 'sage_naruto', 'sixpaths_naruto', 'hokage_naruto',
    'sasuke_kid', 'sasuke', 'rinne_sasuke', 'adult_sasuke',
    'sakura', 'kakashi', 'anbu_kakashi', 'guy', 'hinata', 'rocklee', 'neji',
    # Page 2: 少年篇・中忍考試 (16)
    'sakura_kid', 'kiba_kid', 'shino_kid', 'hinata_kid', 'shikamaru_kid',
    'choji_kid', 'ino_kid', 'rocklee_kid', 'neji_kid', 'tenten_kid',
    'gaara_kid', 'kakashi_kid', 'obito_kid', 'zabuza', 'haku', 'kimimaro',
    # Page 3: 木葉上忍・三忍・砂隱 (16)
    'kiba', 'shino', 'shikamaru', 'choji', 'ino', 'tenten',
    'sai', 'asuma', 'yamato', 'jiraiya', 'tsunade', 'orochimaru',
    'gaara', 'temari', 'kankuro', 'suigetsu',
    # Page 4: 曉組織・歷代火影 (16)
    'itachi', 'pain', 'konan', 'deidara', 'kisame', 'obito', 'hidan', 'kakuzu', 'sasori',
    'hashirama', 'tobirama', 'hiruzen', 'minato', 'shisui', 'killerbee', 'kabuto',
    # Page 5: 五影・六道・博人傳 (16)
    'raikage', 'onoki', 'mei', 'madara', 'juubidara', 'juubito',
    'kaguya', 'toneri', 'indra', 'ashura', 'momoshiki', 'isshiki',
    'boruto', 'kawaki', 'sarada', 'mitsuki',
]


def must_replace(text: str, old: str, new: str, label: str) -> str:
    if old not in text:
        raise RuntimeError(f"Anchor not found for [{label}]: {old[:120]!r}")
    return text.replace(old, new, 1)


def replace_block(text: str, start_marker: str, end_marker: str, replacement: str, label: str, include_end: bool = False) -> str:
    s = text.find(start_marker)
    if s < 0:
        raise RuntimeError(f"Start marker not found for [{label}]: {start_marker!r}")
    e = text.find(end_marker, s + len(start_marker))
    if e < 0:
        raise RuntimeError(f"End marker not found for [{label}]: {end_marker!r}")
    if include_end:
        e += len(end_marker)
    return text[:s] + replacement + text[e:]


def build_assets():
    assets = json.loads(BASE_ASSETS.read_text(encoding='utf-8'))

    # Prune unused pure-duplicate transformation sprites per #10/#11
    for prune_id in ['guy_gate6', 'guy_gate7', 'ems_sasuke']:
        assets['sprites'].pop(prune_id, None)

    # Baseline fallback for the 14 new/redrawn sprites (before AI HD-2D 768x96 batches overwrite them)
    sprites14_path = TEAM1 / 'sprites_14_new.json'
    if sprites14_path.exists():
        sprites14 = json.loads(sprites14_path.read_text(encoding='utf-8'))
        assets['sprites'].update(sprites14)

    # Overlay AI-drawn 768x96 HD-2D sprite batches (batch1..batch4 = 26 high-res 96x96/cell sheets!)
    hd_loaded = {}
    for b_idx in (1, 2, 3, 4):
        b_path = HD2D_SPRITES / f'batch{b_idx}.json'
        if b_path.exists():
            b_data = json.loads(b_path.read_text(encoding='utf-8'))
            valid_entries = {k: v for k, v in b_data.items() if isinstance(v, str) and v.startswith('data:image/')}
            assets['sprites'].update(valid_entries)
            hd_loaded[f'batch{b_idx}'] = len(valid_entries)
            print(f"[ASSETS] Overlaid {len(valid_entries)} AI HD-2D 768x96 sprites from {b_path.name}")
        else:
            print(f"[ASSETS] Pending: {b_path} not yet delivered (using fallback until sprite-art-{b_idx} completes)")

    # Re-prune strictly in case any batch/fallback reintroduced pruned IDs
    for prune_id in ['guy_gate6', 'guy_gate7', 'ems_sasuke']:
        assets['sprites'].pop(prune_id, None)

    # Verify 96 total & 100% unique sprite URIs
    sp_hashes = {}
    sp_dups = []
    for sid, suri in assets['sprites'].items():
        h = hashlib.sha256(suri.encode('utf-8')).hexdigest()[:16]
        if h in sp_hashes:
            sp_dups.append((sp_hashes[h], sid))
        else:
            sp_hashes[h] = sid
    print(f"[ASSETS] Sprites total={len(assets['sprites'])} (unique={len(sp_hashes)}, dups={len(sp_dups)}, hd2d_batches={hd_loaded})")
    if sp_dups:
        print(f"[WARN] Duplicate sprite hashes detected: {sp_dups}")

    # Merge 6 new stage backgrounds
    stages6 = json.loads((TEAM2 / 'stages_new6_art.json').read_text(encoding='utf-8'))
    assets['stages'].update(stages6)

    # Merge 4 new VFX sheets
    vfx4 = json.loads((TEAM3 / 'vfx_new4_sheets.json').read_text(encoding='utf-8'))
    assets['vfx'].update(vfx4)

    # Merge 96 Cute 32-bit Pixel Portraits from team7_portraits
    portraits_file = TEAM7 / 'portraits_96_hd.json'
    if portraits_file.exists():
        portraits96 = json.loads(portraits_file.read_text(encoding='utf-8'))
        assets['portraits'] = portraits96
        p_hashes = {hashlib.sha256(v.encode('utf-8')).hexdigest()[:16] for v in portraits96.values() if isinstance(v, str)}
        print(f"[ASSETS] Merged {len(portraits96)} cute 32-bit HD portraits (unique={len(p_hashes)}) from team7_portraits")
    else:
        print("[ASSETS] Pending: team7_portraits/portraits_96_hd.json not yet delivered — using sprite-crop fallback until portrait-art-ai completes")

    out_str = json.dumps(assets, separators=(',', ':'), ensure_ascii=False)
    OUT_ASSETS.write_text(out_str, encoding='utf-8')
    (WORK_DIR / 'assets_80_v11_hd2d.json').write_text(out_str, encoding='utf-8')
    print(f"[ASSETS] Wrote {OUT_ASSETS} & assets_80_v11_hd2d.json ({len(out_str.encode('utf-8')):,} bytes) | "
          f"sprites={len(assets['sprites'])}, stages={len(assets['stages'])}, "
          f"vfx={len(assets['vfx'])}, portraits={len(assets.get('portraits', {}))}")
    return out_str


def build_html(assets_json_str: str):
    html = BASE_HTML.read_text(encoding='utf-8')

    # Read external modules
    roster_js = (TEAM1 / 'characters_roster_80.js').read_text(encoding='utf-8')
    combo_js = (TEAM1 / 'combo_profiles.js').read_text(encoding='utf-8')
    stages_js = (TEAM2 / 'stages_new6_code.js').read_text(encoding='utf-8')
    sound_js = (TEAM3 / 'sound_engine_v2.js').read_text(encoding='utf-8')
    vfx_js = (TEAM3 / 'vfx_projectiles_and_combat_fx.js').read_text(encoding='utf-8')
    silky_js = (TEAM6 / 'silky_motion_and_ranges.js').read_text(encoding='utf-8')
    team_switch_js = (TEAM4 / 'team_leader_switch.js').read_text(encoding='utf-8')
    core_js = (TEAM4 / 'combat_upgrades_core.js').read_text(encoding='utf-8')
    netcode_js = (TEAM5 / 'netcode_v2.js').read_text(encoding='utf-8')

    # Patch silky_js drawSilkyAfterimages so it dynamically handles both 768x96 (96x96/cell) and 400x44 (50x44/cell) sheets!
    silky_js = must_replace(
        silky_js,
        """      if (scratch && _tintCtx) {
        _tintCtx.clearRect(0, 0, 160, 160);
        _tintCtx.globalCompositeOperation = 'source-over';
        _tintCtx.imageSmoothingEnabled = false;
        _tintCtx.drawImage(sheet, (ai.pose || 0) * cw, 0, cw, ch, 1, 160 - dh, dw, dh);
        _tintCtx.globalCompositeOperation = 'source-in';
        _tintCtx.fillStyle = ai.color || '#38bdf8';
        _tintCtx.fillRect(0, 0, 160, 160);
        _tintCtx.globalCompositeOperation = 'source-over';

        // Crisp colored silhouette + faint inner sprite core
        c.globalAlpha = ai.alpha * 0.62;
        c.drawImage(scratch, -dw * 0.5 - 1, -160 + 6);
        c.globalAlpha = ai.alpha * 0.24;
        c.drawImage(sheet, (ai.pose || 0) * cw, 0, cw, ch, -dw * 0.5, -dh + 6, dw, dh);
      } else {
        c.globalAlpha = ai.alpha * 0.45;
        c.drawImage(sheet, (ai.pose || 0) * cw, 0, cw, ch, -dw * 0.5, -dh + 6, dw, dh);
      }""",
        """      const sw = sheet.naturalWidth || sheet.width || (cw * 8);
      const sh = sheet.naturalHeight || sheet.height || ch;
      const fw = Math.max(1, Math.round(sw / 8));
      const fh = Math.max(1, sh);
      const sdh = dh;
      const sdw = Math.min(158, Math.round(sdh * (fw / fh)));
      if (scratch && _tintCtx) {
        _tintCtx.clearRect(0, 0, 160, 160);
        _tintCtx.globalCompositeOperation = 'source-over';
        _tintCtx.imageSmoothingEnabled = false;
        _tintCtx.drawImage(sheet, (ai.pose || 0) * fw, 0, fw, fh, 1, 160 - sdh, sdw, sdh);
        _tintCtx.globalCompositeOperation = 'source-in';
        _tintCtx.fillStyle = ai.color || '#38bdf8';
        _tintCtx.fillRect(0, 0, 160, 160);
        _tintCtx.globalCompositeOperation = 'source-over';

        // Crisp colored silhouette + faint inner sprite core
        c.globalAlpha = ai.alpha * 0.62;
        c.drawImage(scratch, -sdw * 0.5 - 1, -160 + 6);
        c.globalAlpha = ai.alpha * 0.24;
        c.drawImage(sheet, (ai.pose || 0) * fw, 0, fw, fh, -sdw * 0.5, -sdh + 6, sdw, sdh);
      } else {
        c.globalAlpha = ai.alpha * 0.45;
        c.drawImage(sheet, (ai.pose || 0) * fw, 0, fw, fh, -sdw * 0.5, -sdh + 6, sdw, sdh);
      }""",
        'silky_js dynamic 768x96 afterimages'
    )

    # -------------------------------------------------------------------------
    # 1. HTML HEADER, TITLE, CSS ADDITIONS (Cute 32-bit Arcade Portrait Grid,
    #    Golden ? Random Tile, Assist Portrait Tiles, Era Dots, Rival Bar, Bond Pill)
    # -------------------------------------------------------------------------
    html = must_replace(
        html,
        '<!-- NARUTO x BORUTO STORM HD-2D V10 85-FIGHTER DUAL-TRANSPORT CLOUD-RELAY+P2P VERIFIED -->',
        '<!-- NARUTO x BORUTO STORM HD-2D V11 80-UNIQUE-FIGHTERS + 16-AWAKEN-SWAPS + 18-STAGES + 3V3-LEADER-SWITCH + NETCODE-V2 -->',
        'header comment'
    )
    html = must_replace(
        html,
        '<title>NARUTO x BORUTO 終極風暴 HD-2D・85人五頁全時代完全版</title>',
        '<title>NARUTO x BORUTO 終極風暴 HD-2D・80人全時代覺醒進化版</title>',
        'title tag'
    )

    extra_css = """
  /* ===== V11 UPGRADES: CUTE 32-BIT ARCADE PIXEL-PORTRAIT SELECT GRID & ASSIST TILES ===== */
  .sel-main {
    grid-template-columns: clamp(174px, 22.5%, 226px) 1fr clamp(174px, 22.5%, 226px);
    gap: 8px;
  }
  .preview-box {
    min-height: 108px; padding: 4px 6px;
    background: radial-gradient(circle at 50% 60%, rgba(30,41,59,0.72), rgba(7,10,20,0.92));
  }
  .preview-box canvas {
    width: 100%; height: 100%; max-width: 214px; max-height: 136px; object-fit: contain; image-rendering: pixelated;
  }
  .fp-foot { padding: 5px 7px; }
  .fp-name { font-size: 14px; }
  .fp-sub { display: block !important; font-size: 9.5px; color: #facc15; margin-top: 2px; }
  .fp-ult { display: block !important; font-size: 9px; color: #cbd5e1; margin-top: 2px; }
  .fp-head { flex-wrap: nowrap; gap: 4px; }
  .fp-era-pill {
    font-size: 8.5px; font-weight: 900; padding: 1px 5px; border-radius: 4px; white-space: nowrap;
    overflow: hidden; text-overflow: ellipsis; max-width: 112px;
  }
  /* Arcade Blue-Gray Scanline Roster Board (Classic Naruto NDS / BvN Style!) */
  .roster-grid {
    flex: 1; min-height: 196px;
    display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); grid-template-rows: repeat(3, minmax(60px, 1fr));
    gap: 4px; padding: 4px; border-radius: 6px;
    background: linear-gradient(180deg, rgba(15,23,42,0.94), rgba(9,13,24,0.96));
    border: 1.5px solid rgba(148,163,184,0.45);
    box-shadow: inset 0 0 14px rgba(0,0,0,0.65);
  }
  .p-slot, .p-empty-slot {
    position: relative; display: flex; flex-direction: column; min-height: 60px;
    border-radius: 2px; overflow: hidden;
    background:
      repeating-linear-gradient(180deg, rgba(186,204,230,0.16) 0px, rgba(186,204,230,0.16) 2px, rgba(46,64,92,0.34) 2px, rgba(46,64,92,0.34) 4px),
      linear-gradient(180deg, #6b81a4 0%, #52688a 52%, #3d5170 100%);
    border: 2px solid #e2e8f0;
    box-shadow: inset 0 0 0 1px rgba(10,14,24,0.88), 0 1px 3px rgba(0,0,0,0.72);
    transition: transform 0.09s ease-out, border-color 0.1s, box-shadow 0.1s;
  }
  .p-empty-slot { opacity: 0.45; pointer-events: none; }
  .p-slot { cursor: pointer; }
  .p-slot.ak, .p-slot.lg, .p-slot.st { border-color: #e2e8f0; }
  .p-slot:hover {
    transform: scale(1.06); z-index: 6;
    border-color: #fef08a;
    box-shadow: inset 0 0 0 1.5px #090d16, 0 0 0 2px rgba(250,204,21,0.95), 0 0 14px rgba(250,204,21,0.8);
  }
  .p-slot.p1-pick {
    z-index: 4; border-color: #f97316;
    box-shadow: inset 0 0 0 1.5px #fff, 0 0 0 2px #f97316, 0 0 14px rgba(249,115,22,0.95);
  }
  .p-slot.p2-pick {
    z-index: 4; border-color: #ef4444;
    box-shadow: inset 0 0 0 1.5px #fff, 0 0 0 2px #ef4444, 0 0 14px rgba(239,68,68,0.95);
  }
  .p-slot.both-pick {
    z-index: 5; border-color: #facc15;
    box-shadow: inset 0 0 0 1.5px #fff, 0 0 0 2px #facc15, 0 0 16px rgba(250,204,21,0.98);
  }
  /* Classic Golden ? Random Select Tile (Top-Left Slot #1) */
  .p-slot.rand-char {
    align-items: center; justify-content: center;
    background:
      repeating-linear-gradient(180deg, rgba(186,204,230,0.2) 0px, rgba(186,204,230,0.2) 2px, rgba(44,62,90,0.38) 2px, rgba(44,62,90,0.38) 4px),
      linear-gradient(180deg, #748bb0 0%, #566e94 55%, #3d5275 100%);
    border: 2px solid #f8fafc;
  }
  .p-slot.rand-char:hover {
    border-color: #fde047;
    box-shadow: inset 0 0 0 1.5px #090d16, 0 0 0 2px #facc15, 0 0 16px rgba(250,204,21,0.9);
  }
  .rand-qmark {
    font-family: "Impact", "Arial Black", "Noto Sans TC", sans-serif;
    font-size: 38px; font-weight: 900; line-height: 1;
    color: #facc15;
    background: linear-gradient(180deg, #fef08a 0%, #facc15 52%, #d97706 100%);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    filter: drop-shadow(2px 0 0 #090d16) drop-shadow(-2px 0 0 #090d16) drop-shadow(0 2px 0 #090d16) drop-shadow(0 -1px 0 #090d16) drop-shadow(0 3px 4px rgba(0,0,0,0.65));
    user-select: none; pointer-events: none;
  }
  .p-slot .p-img-wrap {
    flex: 1; min-height: 0; width: 100%; height: 100%; padding: 0;
    display: flex; align-items: center; justify-content: center; overflow: hidden;
  }
  .p-slot img.hd-portrait {
    width: 100%; height: 100%; object-fit: cover; object-position: center 20%;
    image-rendering: pixelated; display: block; border-radius: 0; pointer-events: none;
  }
  .p-slot img.sprite-fallback {
    max-width: 92%; max-height: 92%; object-fit: contain; image-rendering: pixelated; pointer-events: none;
  }
  /* Minimal Unobtrusive Corner Indicators (Zero Cluttered Text Inside Portrait Cells!) */
  .p-badge {
    position: absolute; top: 1px; z-index: 5;
    font-size: 9px; font-weight: 900; padding: 0 4px; border-radius: 2px; line-height: 1.25;
    letter-spacing: 0.4px; pointer-events: none;
    border: 1px solid #090d16; box-shadow: 0 1px 3px rgba(0,0,0,0.85);
  }
  .p-badge.b1 { left: 1px; background: linear-gradient(180deg, #fb923c, #ea580c); color: #fff; }
  .p-badge.b2 { right: 1px; background: linear-gradient(180deg, #f87171, #dc2626); color: #fff; }
  .era-badge.era-dot {
    position: absolute; bottom: 3px; left: 3px; z-index: 4;
    width: 8px; height: 8px; padding: 0; border-radius: 50%;
    border: 1.5px solid rgba(15,23,42,0.95);
    box-shadow: 0 0 0 1px rgba(255,255,255,0.7), 0 1px 3px rgba(0,0,0,0.85);
    pointer-events: none;
  }
  .awk-dot {
    position: absolute; bottom: 2px; right: 2px; z-index: 4;
    width: 13px; height: 13px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-size: 8px; font-weight: 900; line-height: 1;
    background: radial-gradient(circle, #fef08a 10%, #ea580c 90%);
    color: #090d16; border: 1px solid #fff;
    box-shadow: 0 0 6px rgba(250,204,21,0.9); pointer-events: none;
  }
  /* Cute 32-bit Pixel Portrait Assist Tiles */
  .assist-bar {
    padding: 3px 7px; gap: 6px; min-height: 44px;
  }
  #assistGrid { display: flex; gap: 5px; flex-wrap: nowrap; align-items: center; }
  .as-chip.as-portrait {
    position: relative; width: 36px; height: 36px; padding: 0; overflow: hidden; flex-shrink: 0;
    border-radius: 3px; cursor: pointer;
    background:
      repeating-linear-gradient(180deg, rgba(186,204,230,0.16) 0px, rgba(186,204,230,0.16) 2px, rgba(46,64,92,0.34) 2px, rgba(46,64,92,0.34) 4px),
      linear-gradient(180deg, #6b81a4 0%, #3d5170 100%);
    border: 1.5px solid #e2e8f0;
    box-shadow: inset 0 0 0 1px rgba(10,14,24,0.85);
    transition: transform 0.1s, border-color 0.1s, box-shadow 0.1s;
  }
  .as-chip.as-portrait img {
    width: 100%; height: 100%; object-fit: cover; object-position: center 20%;
    image-rendering: pixelated; display: block; pointer-events: none;
  }
  .as-chip.as-portrait:hover {
    transform: scale(1.1); z-index: 4; border-color: #fde047;
    box-shadow: 0 0 10px rgba(250,204,21,0.85);
  }
  .as-chip.as-portrait.s1 {
    border: 2px solid #f97316; box-shadow: 0 0 0 1px #fff, 0 0 10px rgba(249,115,22,0.95);
  }
  .as-chip.as-portrait.s2 {
    border: 2px solid #ef4444; box-shadow: 0 0 0 1px #fff, 0 0 10px rgba(239,68,68,0.95);
  }
  .as-chip.as-portrait.s1.s2 {
    border: 2px solid #facc15; box-shadow: 0 0 0 1px #fff, 0 0 11px rgba(250,204,21,0.95);
  }
  .as-tag {
    position: absolute; top: 0; font-size: 7.5px; font-weight: 900; padding: 0 2.5px; line-height: 1.25;
    border-radius: 1px; pointer-events: none; border: 1px solid #090d16;
  }
  .as-tag.t1 { left: 0; background: #f97316; color: #fff; }
  .as-tag.t2 { right: 0; background: #dc2626; color: #fff; }
  .bond-pill {
    display: none; margin: 3px 6px 0; padding: 2px 6px; border-radius: 5px;
    text-align: center; font-size: 9.5px; font-weight: 900;
    background: linear-gradient(90deg, rgba(234,179,8,0.28), rgba(249,115,22,0.34));
    border: 1px solid #facc15; color: #fef08a;
    box-shadow: 0 0 10px rgba(250,204,21,0.35);
  }
  .bond-pill.show { display: block; }
  .rival-bar {
    flex-shrink: 0; display: flex; align-items: center; gap: 5px;
    background: linear-gradient(90deg, rgba(249,115,22,0.16), rgba(15,23,42,0.92), rgba(168,85,247,0.16));
    border: 1px solid rgba(250,204,21,0.34); border-radius: 7px; padding: 3px 8px;
    font-size: 10px; overflow-x: auto; white-space: nowrap;
  }
  .rival-btn {
    padding: 2px 8px; border-radius: 4px; font-size: 10px; font-weight: 900; cursor: pointer;
    background: rgba(30,41,59,0.95); border: 1px solid rgba(250,204,21,0.42); color: #fef08a;
    transition: all 0.12s; white-space: nowrap;
  }
  .rival-btn:hover { background: linear-gradient(135deg, #ea580c, #dc2626); border-color: #fff; color: #fff; transform: translateY(-1px); }
  /* ===== DUAL-PLAYER KEYBOARD SELECT CURSORS (1P ORANGE-GOLD / 2P CYAN-RED) ===== */
  .kb-cur-p1 {
    position: relative; z-index: 8 !important;
    outline: 2.5px solid #fb923c !important;
    outline-offset: -1px;
    box-shadow: 0 0 0 2px #fde047, 0 0 14px rgba(251,146,60,0.95) !important;
    transform: scale(1.05);
  }
  .kb-cur-p2 {
    position: relative; z-index: 8 !important;
    outline: 2.5px solid #22d3ee !important;
    outline-offset: -1px;
    box-shadow: 0 0 0 2px #f43f5e, 0 0 14px rgba(34,211,238,0.92) !important;
    transform: scale(1.05);
  }
  .kb-cur-both {
    position: relative; z-index: 9 !important;
    outline: 2.5px solid #fde047 !important;
    outline-offset: -1px;
    box-shadow: -3px 0 0 1px #fb923c, 3px 0 0 1px #22d3ee, 0 0 16px rgba(250,204,21,0.95) !important;
    transform: scale(1.06);
  }
  .kb-cur-wrap {
    position: absolute; bottom: 1px; left: 50%; transform: translateX(-50%); z-index: 12;
    display: flex; gap: 2px; align-items: center; pointer-events: none; white-space: nowrap;
  }
  .kb-cur-tag {
    font-size: 8px; font-weight: 900; line-height: 1.2; padding: 0 3.5px; border-radius: 2px;
    border: 1px solid #090d16; box-shadow: 0 1px 4px rgba(0,0,0,0.92); letter-spacing: 0.2px;
  }
  .kb-cur-tag.p1 { background: linear-gradient(180deg, #fde047, #f97316); color: #090d16; }
  .kb-cur-tag.p2 { background: linear-gradient(180deg, #67e8f9, #e11d48); color: #ffffff; }
  .sel-kb-hint {
    flex-shrink: 0; display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 10px;
    padding: 3px 10px; margin-top: 2px; border-radius: 6px;
    background: rgba(9,13,24,0.88); border: 1px solid rgba(148,163,184,0.36);
    font-size: 10.5px; font-weight: 800; color: #e2e8f0; line-height: 1.3;
  }
  .sel-kb-hint .kh-p1 { color: #fdba74; }
  .sel-kb-hint .kh-p2 { color: #67e8f9; }
  .sel-kb-hint kbd {
    display: inline-block; padding: 0 4px; margin: 0 1px; border-radius: 3px;
    background: #1e293b; border: 1px solid #64748b; color: #fef08a; font-size: 9.5px; font-weight: 900;
  }
"""
    html = must_replace(html, '</style>', extra_css + '</style>', 'extra CSS')

    # Update Topbar & Title Screen copy
    html = must_replace(
        html,
        '<span>火影忍者：曉之決戰 × 博人傳（85人全時代）</span>',
        '<span>火影忍者：終極風暴 HD-2D（81人獨立造型＋16覺醒換圖）</span>',
        'topbar brand'
    )
    html = must_replace(
        html,
        '<span class="storm-badge">ULTIMATE NINJA STORM HD-2D・85 ERA FIGHTERS</span>',
        '<span class="storm-badge">ULTIMATE NINJA STORM HD-2D・80 UNIQUE FIGHTERS × 16 AWAKEN FORMS × 18 STAGES</span>',
        'title badge'
    )
    html = must_replace(
        html,
        '<div class="logo-sub">85 位 32-bit 像素忍者（鳴人/佐助/阿凱全時期）・12 座立體機關場地・專屬替身特效・5 段動畫真奧義</div>',
        '<div class="logo-sub">80 位獨立像素忍者＋16 組覺醒換圖變身（含六尾骨甲鳴人／夜凱／少年木葉十二忍＆卡卡西＆帶土）・18 座 HD-2D 立體機關場地・3v3 領隊即時切換＆小隊羈絆・雙人線上連線</div>',
        'title subtitle'
    )
    html = must_replace(
        html,
        '<div><div class="m-title">🔥 3V3 車輪團體戰</div><div class="m-sub">曉之決戰經典 3 人小隊輪戰</div></div>',
        '<div><div class="m-title">🔥 3V3 領隊即時切換戰</div><div class="m-sub">Q/E 即時換人突襲斬・後台紅血回復・13 組小隊羈絆合體奧義</div></div>',
        '3v3 title button'
    )

    # Update Select Screen HTML (80 fighters 5 pages, wider side preview canvases, visible metadata, Rival Bar, Bond Badges, Online 1v1/3v3 toggle)
    html = must_replace(
        html,
        '<div id="selectTitle" class="sel-title">忍者選擇 85人 (第1/5頁)</div>',
        '<div id="selectTitle" class="sel-title">忍者選擇 80人 (第1/5頁)</div>',
        'selectTitle'
    )
    html = must_replace(
        html,
        '<button id="presetSanninBtn" class="btn">三忍戰</button>',
        '<button id="presetSanninBtn" class="btn">三忍戰</button>\n        <button id="onlineFormatBtn" class="btn cyan" style="display:none;">線上：1V1</button>',
        'onlineFormatBtn'
    )
    html = must_replace(
        html,
        """        <div class="fp-head"><span class="fp-tag">1P</span><span id="p1RoleBadge" style="display:none;"></span></div>
        <div id="p1TeamSlots" class="team-pills" style="display:none;"></div>
        <div class="preview-box"><canvas id="p1Preview" width="150" height="145"></canvas></div>
        <div class="fp-foot">
          <div id="p1Name" class="fp-name">漩渦鳴人</div>
          <div id="p1Faction" class="fp-sub" style="display:none;"></div>
          <div id="p1Skills" class="fp-ult" style="display:none;"></div>
        </div>""",
        """        <div class="fp-head"><span class="fp-tag">1P</span><span id="p1EraBadge" class="fp-era-pill"></span><span id="p1RoleBadge"></span></div>
        <div id="p1TeamSlots" class="team-pills" style="display:none;"></div>
        <div id="p1BondBadge" class="bond-pill"></div>
        <div class="preview-box"><canvas id="p1Preview" width="212" height="132"></canvas></div>
        <div class="fp-foot">
          <div id="p1Name" class="fp-name">漩渦鳴人</div>
          <div id="p1Faction" class="fp-sub"></div>
          <div id="p1Skills" class="fp-ult"></div>
        </div>""",
        'p1 panel upgrade'
    )
    html = must_replace(
        html,
        """        <div class="fp-head"><span id="p2RoleTag" class="fp-tag">CPU Lv.3</span><span id="p2RoleBadge" style="display:none;"></span></div>
        <div id="p2TeamSlots" class="team-pills" style="display:none;"></div>
        <div class="preview-box"><canvas id="p2Preview" width="150" height="145"></canvas></div>
        <div class="fp-foot">
          <div id="p2Name" class="fp-name">宇智波鼬</div>
          <div id="p2Faction" class="fp-sub" style="display:none;"></div>
          <div id="p2Skills" class="fp-ult" style="display:none;"></div>
        </div>""",
        """        <div class="fp-head"><span id="p2RoleTag" class="fp-tag">CPU Lv.3</span><span id="p2EraBadge" class="fp-era-pill"></span><span id="p2RoleBadge"></span></div>
        <div id="p2TeamSlots" class="team-pills" style="display:none;"></div>
        <div id="p2BondBadge" class="bond-pill"></div>
        <div class="preview-box"><canvas id="p2Preview" width="212" height="132"></canvas></div>
        <div class="fp-foot">
          <div id="p2Name" class="fp-name">宇智波鼬</div>
          <div id="p2Faction" class="fp-sub"></div>
          <div id="p2Skills" class="fp-ult"></div>
        </div>""",
        'p2 panel upgrade'
    )
    html = must_replace(
        html,
        """            <button id="pgTab0" class="pg-btn active">1.全時代主角＆凱</button>
            <button id="pgTab1" class="pg-btn">2.木葉十二忍</button>
            <button id="pgTab2" class="pg-btn">3.三忍・傳說</button>
            <button id="pgTab3" class="pg-btn">4.曉・五影</button>
            <button id="pgTab4" class="pg-btn">5.六道・博人傳</button>""",
        """            <button id="pgTab0" class="pg-btn active">1.主角・木葉核心</button>
            <button id="pgTab1" class="pg-btn">2.少年篇・中忍試</button>
            <button id="pgTab2" class="pg-btn">3.上忍・三忍砂隱</button>
            <button id="pgTab3" class="pg-btn">4.曉組織・歷代影</button>
            <button id="pgTab4" class="pg-btn">5.五影・六道博人</button>""",
        'page tab labels'
    )
    html = must_replace(
        html,
        '<div id="rosterGrid" class="roster-grid"></div>',
        """<div id="rivalBar" class="rival-bar" style="justify-content:space-between;flex-wrap:wrap;gap:4px;">
          <div style="display:flex;align-items:center;gap:4px;flex-wrap:nowrap;">
            <span style="color:#fb923c;font-weight:900;">⚡宿命：</span>
            <button class="rival-btn" data-rival="pain_assault">培因襲擊</button>
            <button class="rival-btn" data-rival="final_valley">終結之谷</button>
            <button class="rival-btn" data-rival="chunin_exam">中忍考試</button>
            <button class="rival-btn" data-rival="shinobi_war">忍界大戰</button>
            <button class="rival-btn" data-rival="kannabi">神無毘橋</button>
          </div>
          <div id="matchRulesBar" style="display:flex;align-items:center;gap:4px;flex-wrap:nowrap;">
            <button id="ruleGimmickBtn" class="rival-btn" title="開關場地陷阱與機關">⚠️陷阱:開</button>
            <button id="ruleTimeBtn" class="rival-btn" title="切換對戰時間 (60/99/180/無限)">⏱99秒</button>
            <button id="ruleHpBtn" class="rival-btn" title="切換血條數 (1/2/3條)">❤️血條×1</button>
            <button id="ruleRoundsBtn" class="rival-btn" title="切換勝場賽制 (1戰/3戰2勝/5戰3勝)">🏆3戰2勝</button>
          </div>
        </div>
        <div id="rosterGrid" class="roster-grid"></div>""",
        'rival bar + match rules bar'
    )
    html = must_replace(
        html,
        """    <div class="stage-bar">
      <span style="font-size:10.5px;font-weight:900;color:#fde047;white-space:nowrap;">場地</span>
      <div id="stageGrid" class="stage-strip"></div>
    </div>
  </div>""",
        """    <div class="stage-bar">
      <span style="font-size:10.5px;font-weight:900;color:#fde047;white-space:nowrap;">場地</span>
      <div id="stageGrid" class="stage-strip"></div>
    </div>
    <div id="selectKbHint" class="sel-kb-hint">
      <span class="kh-p1">1P: <kbd>WASD</kbd>移動 / <kbd>J</kbd>確認 / <kbd>K</kbd>返回</span>
      <span style="color:#64748b;">｜</span>
      <span class="kh-p2">2P: <kbd>方向鍵</kbd>移動 / <kbd>Num1</kbd>(或<kbd>1</kbd>)確認 / <kbd>Num2</kbd>(或<kbd>2</kbd>)返回</span>
    </div>
  </div>""",
        'selectScreen keyboard hint footer'
    )
    html = must_replace(
        html,
        '※ 雙方連線成功後會自動跳入 85 人選角畫面；若所在網路封鎖連線，可切換上方「手動邀請碼」。',
        '※ 雙方連線成功後會自動跳入 80 人全時代選角大廳（支援線上 1V1 / 3V3 領隊切換）；若所在網路封鎖連線，可切換上方「手動邀請碼」。',
        'online modal subtitle'
    )
    html = must_replace(
        html,
        '三向奧義：<kbd>I</kbd>(1氣) ／ <kbd>W+I</kbd>(1.5氣) ／ <b><kbd>S+I</kbd>(2氣・5段動畫真奧義!)</b><br>\n          援護：<kbd>O</kbd> ／ 長按蓄氣或滿條覺醒：<kbd>H</kbd>（或 <kbd>J+K</kbd>）',
        '四向奧義：<kbd>I</kbd>(1氣) ／ <kbd>W+I</kbd>(1.5氣) ／ <kbd>空中I</kbd>(1氣) ／ <b><kbd>S+I</kbd>(2氣・同視窗真奧義，擊殺觸發終結奧義!)</b><br>\n          援護：<kbd>O</kbd> ／ 覺醒換圖變身：<kbd>H</kbd>（血量&lt;40% 集氣×1.75；覺醒完整支援四向奧義！）<br>\n          <b>3v3 領隊切換</b>：<kbd>Q</kbd>/<kbd>E</kbd>（連段中換人突襲斬！）｜ <b>完美格擋</b>：受擊前7幀按 <kbd>S</kbd> ｜ <b>查克拉空中追擊</b>：擊飛後按 <kbd>L</kbd>',
        'controls 1P'
    )
    html = must_replace(
        html,
        '2P 忍術：<kbd>4</kbd> ／ 奧義：<kbd>5</kbd> ／ 援護：<kbd>6</kbd> ／ 覺醒：<kbd>0</kbd><br>',
        '2P 忍術：<kbd>4</kbd> ／ 奧義：<kbd>5</kbd> ／ 援護：<kbd>6</kbd> ／ 覺醒：<kbd>0</kbd> ／ 3v3切換：<kbd>7</kbd>/<kbd>9</kbd>（或 <kbd>[</kbd>/<kbd>]</kbd>）<br>',
        'controls 2P'
    )
    html = must_replace(
        html,
        '<b>RB/R1</b>奧義 ｜ <b>LB/L1</b>援護 ｜ <b>LT/L2</b>防禦 ｜ <b>RT/R2</b>覺醒<br>',
        '<b>RB/R1</b>奧義 ｜ <b>LB/L1</b>援護 ｜ <b>LT/L2</b>防禦 ｜ <b>RT/R2</b>覺醒 ｜ <b>右蘑菇頭左右</b>3v3切換<br>',
        'controls gamepad'
    )

    # -------------------------------------------------------------------------
    # 2. EMBED ASSETS + EXTERNAL STANDALONE IIFE MODULES AT TOP OF <script>
    # -------------------------------------------------------------------------
    old_assets_line_re = re.compile(r'  const ASSETS = \{.*?\};\n')
    m_assets = old_assets_line_re.search(html)
    if not m_assets:
        raise RuntimeError("Could not locate `const ASSETS = {...};` line")
    prelude_modules = (
        f"  const ASSETS = {assets_json_str};\n"
        f"  // === TEAM 1: 80-FIGHTER ROSTER & 16 AWAKEN SWAPS ===\n{roster_js}\n"
        f"  // === TEAM 1: 12-ARCHETYPE SILKY COMBO PROFILES ===\n{combo_js}\n"
        f"  // === TEAM 6: SUPER-SILKY MOTION, WEAPON ARCS & RANGE TABLE ===\n{silky_js}\n"
        f"  // === TEAM 5: UPGRADED NETCODE V2 (3-BROKER MQTT + P2P + FULL SNAPSHOT) ===\n{netcode_js}\n"
        f"  const ROSTER_MOD = window.ROSTER_80_MODULE;\n"
        f"  const COMBO_MOD = window.COMBO_PROFILES_MODULE;\n"
        f"  const SILKY_MOD = window.SILKY_MOTION_MODULE;\n"
    )
    html = html[:m_assets.start()] + prelude_modules + html[m_assets.end():]

    # -------------------------------------------------------------------------
    # 3. UPGRADE ASSET LOADER (DYNAMIC 768x96 + 400x44 SPRITE HELPER + 96 HD PORTRAITS + drawVFXCellV2)
    # -------------------------------------------------------------------------
    new_loader_and_vfx = """  // Dynamic frame dimension reader for mixed 768x96 (96x96/cell) + 400x44 (50x44/cell) HD-2D sprite sheets!
  function getSpriteFrameDims(sheet) {
    if (!sheet) return { fw: CELL_W, fh: CELL_H, isHD: false };
    const sw = sheet.naturalWidth || sheet.width || (CELL_W * 8);
    const sh = sheet.naturalHeight || sheet.height || CELL_H;
    const fw = Math.max(1, Math.round(sw / 8));
    const fh = Math.max(1, sh);
    return { fw, fh, isHD: fh >= 64 };
  }
  function buildPortraitFromSprite(id, img) {
    if (PORTRAIT_URLS[id] && ASSETS && ASSETS.portraits && ASSETS.portraits[id]) return;
    const { fw, fh } = getSpriteFrameDims(img);
    const pc = document.createElement('canvas');
    pc.width = 56; pc.height = 56;
    const pctx = pc.getContext('2d');
    pctx.imageSmoothingEnabled = false;
    pctx.drawImage(img, Math.round(fw * 0.14), Math.round(fh * 0.04), Math.round(fw * 0.72), Math.round(fh * 0.78), 0, 2, 56, 54);
    const url = pc.toDataURL('image/png');
    PORTRAIT_URLS[id] = url;
    const pi = new Image(); pi.src = url; IMG_PORTRAITS[id] = pi;
    document.querySelectorAll(`img[data-pid="${id}"]`).forEach(el => { el.src = url; });
  }
  if (ASSETS) {
    document.getElementById('titleScreen').style.backgroundImage = `url(${ASSETS.cover})`;
    document.getElementById('selectScreen').style.backgroundImage = `url(${ASSETS.stages.otsutsuki})`;
    for (const [id, uri] of Object.entries(ASSETS.stages)) { const im = new Image(); im.src = uri; IMG_STAGES[id] = im; }
    for (const [id, uri] of Object.entries(ASSETS.vfx)) { const im = new Image(); im.src = uri; IMG_VFX[id] = im; }
    // Load 96 Cute 32-bit Pixel Portraits first (covering all 80 playable + 16 awakened forms + all assists!)
    if (ASSETS.portraits) {
      for (const [pid, puri] of Object.entries(ASSETS.portraits)) {
        PORTRAIT_URLS[pid] = puri;
        const pim = new Image(); pim.src = puri; IMG_PORTRAITS[pid] = pim;
      }
    }
    const ERA_META = ASSETS.aliases || {};
    function buildPortraitWithFilter(id, img, filt) {
      if (PORTRAIT_URLS[id] && ASSETS.portraits && ASSETS.portraits[id]) return;
      const { fw, fh } = getSpriteFrameDims(img);
      const pc = document.createElement('canvas'); pc.width = 56; pc.height = 56;
      const pctx = pc.getContext('2d'); pctx.imageSmoothingEnabled = false;
      if (filt) pctx.filter = filt;
      pctx.drawImage(img, Math.round(fw * 0.12), Math.round(fh * 0.04), Math.round(fw * 0.76), Math.round(fh * 0.80), 0, 2, 56, 54);
      pctx.filter = 'none';
      const url = pc.toDataURL('image/png'); PORTRAIT_URLS[id] = url;
      const pi = new Image(); pi.src = url; IMG_PORTRAITS[id] = pi;
      document.querySelectorAll(`img[data-pid="${id}"]`).forEach(el => { el.src = url; });
    }
    for (const [id, uri] of Object.entries(ASSETS.sprites)) {
      const im = new Image();
      im.onload = () => {
        buildPortraitWithFilter(id, im, '');
        for (const [aid, meta] of Object.entries(ERA_META)) {
          if (meta.base === id && !ASSETS.sprites[aid]) { IMG_SPRITES[aid] = im; buildPortraitWithFilter(aid, im, meta.f); }
        }
      };
      im.src = uri; IMG_SPRITES[id] = im;
    }
  }
  function drawVFXCell(c, sheetKey, cellIdx, x, y, w, h, opts = {}) {
    if (typeof drawVFXCellV2 === 'function') return drawVFXCellV2(c, sheetKey, cellIdx, x, y, w, h, opts);
    const sh = IMG_VFX[sheetKey];
    if (!sh || !sh.complete) return false;
    const col = cellIdx % 4, row = Math.floor(cellIdx / 4);
    c.save();
    c.translate(Math.round(x), Math.round(y));
    if (opts.flipX) c.scale(-1, 1);
    if (opts.rot) c.rotate(opts.rot);
    if (opts.alpha !== undefined) c.globalAlpha = opts.alpha;
    if (opts.additive !== false && sheetKey !== 'special' && !['hyuga_shadow','beast_bug','gates_weapon','impact_storm'].includes(sheetKey)) {
      c.globalCompositeOperation = 'lighter';
    } else if (opts.additive === true) {
      c.globalCompositeOperation = 'lighter';
    }
    if (opts.filter) c.filter = opts.filter;
    c.imageSmoothingEnabled = false;
    c.drawImage(sh, col * VFX_W, row * VFX_H, VFX_W, VFX_H, -w * 0.5, -h * 0.5, w, h);
    c.restore();
    return true;
  }
"""
    html = replace_block(html, '  function buildPortraitFromSprite(', '  class SoundEngine {', new_loader_and_vfx, 'asset loader + getSpriteFrameDims + drawVFXCell')

    # -------------------------------------------------------------------------
    # 4. REPLACE SoundEngine WITH TEAM 3 sound_engine_v2.js
    # -------------------------------------------------------------------------
    html = replace_block(
        html,
        '  class SoundEngine {',
        '  const sfx = new SoundEngine();',
        f"  // === TEAM 3: UPGRADED SOUND ENGINE V2 (38 SFX + JAPANESE ROCK BGM) ===\n{sound_js}\n",
        'SoundEngine v2'
    )

    # -------------------------------------------------------------------------
    # 5. STREAMLINED 80-CHARACTER ROSTER + THEMATIC 5-PAGE ORDER + 18 STAGES
    # -------------------------------------------------------------------------
    html = must_replace(html, '  const CHARACTERS = [', '  const BASE_CHARACTERS = [', 'rename BASE_CHARACTERS')
    thematic_json = json.dumps(THEMATIC_ORDER_80)
    roster_build_code = f"""  ];
  const THEMATIC_ORDER_80 = {thematic_json};
  const CHARACTERS = (() => {{
    const raw80 = ROSTER_MOD.buildStreamlinedRoster80(BASE_CHARACTERS);
    const byId = Object.fromEntries(raw80.map(c => [c.id, c]));
    const ordered = [];
    for (const id of THEMATIC_ORDER_80) {{
      if (byId[id]) {{ ordered.push(byId[id]); delete byId[id]; }}
    }}
    for (const rest of Object.values(byId)) ordered.push(rest);
    return ordered;
  }})();
  function findCharIdx(id) {{
    const i = CHARACTERS.findIndex(c => c.id === id);
    return i >= 0 ? i : 0;
  }}
  function getActiveSpriteIdSafe(f) {{
    if (!f || !f.def) return 'naruto';
    if (f.awakened && f.def.awakenSpriteId && IMG_SPRITES[f.def.awakenSpriteId]) return f.def.awakenSpriteId;
    return f.def.id;
  }}
"""
    html = must_replace(html, '  ];\n  const ASSISTS = [', roster_build_code + '  const ASSISTS = [', 'CHARACTERS 80 build')

    # Merge 6 new stages into STAGES
    html = must_replace(html, '  const STAGES = [', '  const BASE_STAGES = [', 'rename BASE_STAGES')
    stages_inject = (
        f"  ];\n"
        f"  // === TEAM 2: 6 NEW HD-2D STAGES, GIMMICKS, ATMOSPHERE & NET SYNC ===\n{stages_js}\n"
        f"  const STAGES = [...BASE_STAGES, ...NEW_STAGES];\n"
        f"  function findStageIdx(id) {{ const i = STAGES.findIndex(s => s.id === id); return i >= 0 ? i : 0; }}\n"
        f"  // === TEAM 4: 3V3 LEADER SWITCH & 13 CLASSIC TEAM BOND SYNERGIES ===\n{team_switch_js}\n"
        f"  const RIVAL_MATCHUPS = [\n"
        f"    {{ id:'pain_assault', label:'培因襲擊', p1:'sage_naruto', p2:'pain',       stage:'konoha' }},\n"
        f"    {{ id:'final_valley', label:'終結之谷', p1:'naruto_kid',  p2:'sasuke_kid', stage:'valley' }},\n"
        f"    {{ id:'chunin_exam',  label:'中忍考試', p1:'rocklee_kid', p2:'gaara_kid',  stage:'chunin' }},\n"
        f"    {{ id:'shinobi_war',  label:'忍界大戰', p1:'guy',         p2:'madara',     stage:'war' }},\n"
        f"    {{ id:'kannabi',      label:'神無毘橋', p1:'kakashi_kid', p2:'obito_kid',  stage:'forest_death' }}\n"
        f"  ];\n"
    )
    html = must_replace(
        html,
        '  ];\n  const CANVAS_W = 960,',
        stages_inject + '  const CANVAS_W = 960,',
        'STAGES 18 merge'
    )

    # Update appState default teams (by ID, not stale index!) + onlineIsTurns + hoverCharIdx + match rules + tutorial text
    html = must_replace(
        html,
        "    p1Team:[1, 2, 7], p2Team:[16, 12, 51], p1AssistIdx:0, p2AssistIdx:5,\n    stageIdx: -1, // -1 = RANDOM STAGE!",
        "    p1Team:[findCharIdx('naruto'), findCharIdx('sasuke'), findCharIdx('sakura')],\n    p2Team:[findCharIdx('itachi'), findCharIdx('pain'), findCharIdx('madara')],\n    p1AssistIdx:0, p2AssistIdx:5, onlineIsTurns:false, hoverCharIdx:-1,\n    trainGimmicks:false, matchTimeSec:99, hpBars:1, roundsToWin:2,\n    stageIdx: -1, // -1 = RANDOM STAGE!",
        'appState default teams + match rules'
    )
    html = must_replace(
        html,
        "{ id:'cine', text:'7. 5段動畫真奧義：按 S + I (2氣) 命中！' }",
        "{ id:'cine', text:'7. 同視窗真奧義：按 S + I (2氣) 命中！' }",
        'TUT_STEPS cine text'
    )
    html = must_replace(
        html,
        "cine:'S+I真奧義'",
        "cine:'S+I同視窗真奧義'",
        'shortLabels cine'
    )

    # -------------------------------------------------------------------------
    # 6. KEYS & GAMEPAD: ADD 3V3 LEADER SWITCH (1P Q/E, 2P 7/9/[/], GP RS L/R)
    #    + DUAL-PLAYER SELECT SCREEN KEYBOARD HOOK
    # -------------------------------------------------------------------------
    html = must_replace(
        html,
        """  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (PREVENT.has(e.code) || PREVENT.has(e.key)) { if (appState.screen === 'battle') e.preventDefault(); }
    if (!keysDown.has(e.code)) justPressed.add(e.code);
    keysDown.add(e.code);
    if (e.code === 'Escape' && appState.screen === 'battle') togglePause();
  });""",
        """  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (PREVENT.has(e.code) || PREVENT.has(e.key)) { if (appState.screen === 'battle' || appState.screen === 'select') e.preventDefault(); }
    if (appState.screen === 'select' && typeof handleSelectKeydown === 'function') {
      if (handleSelectKeydown(e)) return;
    }
    if (!keysDown.has(e.code)) justPressed.add(e.code);
    keysDown.add(e.code);
    if (e.code === 'Escape' && appState.screen === 'battle') togglePause();
  });""",
        'keydown select-screen dual keyboard hook'
    )
    html = must_replace(
        html,
        "const P1_KEYS = { left:['KeyA'], right:['KeyD'], up:['KeyW'], down:['KeyS'], atk:['KeyJ'], jump:['KeyK'], dash:['KeyL'], spec:['KeyU'], sup:['KeyI'], assist:['KeyO'], awakenHold:['KeyH'] };",
        "const P1_KEYS = { left:['KeyA'], right:['KeyD'], up:['KeyW'], down:['KeyS'], atk:['KeyJ'], jump:['KeyK'], dash:['KeyL'], spec:['KeyU'], sup:['KeyI'], assist:['KeyO'], awakenHold:['KeyH'], swL:['KeyQ'], swR:['KeyE'] };",
        'P1_KEYS Q/E'
    )
    html = must_replace(
        html,
        "const P2_KEYS = { left:['ArrowLeft'], right:['ArrowRight'], up:['ArrowUp'], down:['ArrowDown'], atk:['Digit1','Numpad1'], jump:['Digit2','Numpad2'], dash:['Digit3','Numpad3'], spec:['Digit4','Numpad4'], sup:['Digit5','Numpad5'], assist:['Digit6','Numpad6'], awakenHold:['Digit0','Numpad0'] };",
        "const P2_KEYS = { left:['ArrowLeft'], right:['ArrowRight'], up:['ArrowUp'], down:['ArrowDown'], atk:['Digit1','Numpad1'], jump:['Digit2','Numpad2'], dash:['Digit3','Numpad3'], spec:['Digit4','Numpad4'], sup:['Digit5','Numpad5'], assist:['Digit6','Numpad6'], awakenHold:['Digit0','Numpad0'], swL:['Digit7','Numpad7','BracketLeft','Comma'], swR:['Digit9','Numpad9','BracketRight','Period'] };",
        'P2_KEYS 7/9'
    )
    html = must_replace(
        html,
        "const empty = { left:false, right:false, up:false, down:false, atk:false, jump:false, dash:false, spec:false, sup:false, assist:false, awakenHold:false, awakenTap:false, pauseTap:false };",
        "const empty = { left:false, right:false, up:false, down:false, atk:false, jump:false, dash:false, spec:false, sup:false, assist:false, awakenHold:false, awakenTap:false, pauseTap:false, swL:false, swR:false };",
        'pollGamepad empty'
    )
    html = must_replace(
        html,
        "const axX = gp.axes[0] || 0, axY = gp.axes[1] || 0;\n    const cur = { left: axX < -0.35 || btn(14), right: axX > 0.35 || btn(15), up: axY < -0.4 || btn(12), down: axY > 0.4 || btn(13) || btn(6), atk: btn(2), jump: btn(0), dash: btn(1), spec: btn(3), sup: btn(5), assist: btn(4), awakenHold: btn(7), pause: btn(9) };\n    const prev = gpPrev[slot]; gpPrev[slot] = cur;\n    return { left:cur.left, right:cur.right, up:cur.up, down:cur.down, atk:cur.atk&&!prev.atk, jump:cur.jump&&!prev.jump, dash:cur.dash&&!prev.dash, spec:cur.spec&&!prev.spec, sup:cur.sup&&!prev.sup, assist:cur.assist&&!prev.assist, awakenHold:cur.awakenHold, awakenTap:(cur.awakenHold&&!prev.awakenHold)||(cur.atk&&cur.jump&&(!prev.atk||!prev.jump)), pauseTap:cur.pause&&!prev.pause };",
        "const axX = gp.axes[0] || 0, axY = gp.axes[1] || 0, rAxX = gp.axes[2] || 0;\n    const cur = { left: axX < -0.35 || btn(14), right: axX > 0.35 || btn(15), up: axY < -0.4 || btn(12), down: axY > 0.4 || btn(13) || btn(6), atk: btn(2), jump: btn(0), dash: btn(1), spec: btn(3), sup: btn(5), assist: btn(4), awakenHold: btn(7), pause: btn(9), swL: rAxX < -0.6, swR: rAxX > 0.6 };\n    const prev = gpPrev[slot]; gpPrev[slot] = cur;\n    return { left:cur.left, right:cur.right, up:cur.up, down:cur.down, atk:cur.atk&&!prev.atk, jump:cur.jump&&!prev.jump, dash:cur.dash&&!prev.dash, spec:cur.spec&&!prev.spec, sup:cur.sup&&!prev.sup, assist:cur.assist&&!prev.assist, awakenHold:cur.awakenHold, awakenTap:(cur.awakenHold&&!prev.awakenHold)||(cur.atk&&cur.jump&&(!prev.atk||!prev.jump)), pauseTap:cur.pause&&!prev.pause, swL:cur.swL&&!prev.swL, swR:cur.swR&&!prev.swR };",
        'pollGamepad right stick swL/swR'
    )
    html = must_replace(
        html,
        "return { left:kb.left||gp.left, right:kb.right||gp.right, up:kb.up||gp.up, down:kb.down||gp.down, atk:kb.atk||gp.atk, jump:kb.jump||gp.jump, dash:kb.dash||gp.dash, spec:kb.spec||gp.spec, sup:kb.sup||gp.sup, assist:kb.assist||gp.assist, awakenHold:kb.awakenHold||gp.awakenHold, awakenTap:kb.awakenTap||gp.awakenTap };",
        "return { left:kb.left||gp.left, right:kb.right||gp.right, up:kb.up||gp.up, down:kb.down||gp.down, atk:kb.atk||gp.atk, jump:kb.jump||gp.jump, dash:kb.dash||gp.dash, spec:kb.spec||gp.spec, sup:kb.sup||gp.sup, assist:kb.assist||gp.assist, awakenHold:kb.awakenHold||gp.awakenHold, awakenTap:kb.awakenTap||gp.awakenTap, swL:!!(kb.swL||gp.swL), swR:!!(kb.swR||gp.swR) };",
        'mergeInput swL/swR'
    )

    # -------------------------------------------------------------------------
    # 7. CREATE FIGHTER & START MATCH / NEXT ROUND (Silky state, 3v3 Teams, Stage Reset)
    # -------------------------------------------------------------------------
    html = must_replace(
        html,
        "      hp: charDef.maxHp, displayHp: charDef.maxHp, maxHp: charDef.maxHp,",
        "      hp: Math.round(charDef.maxHp * (appState.hpBars || 1)), displayHp: Math.round(charDef.maxHp * (appState.hpBars || 1)), maxHp: Math.round(charDef.maxHp * (appState.hpBars || 1)),",
        'createFighter hpBars multiplier'
    )
    html = must_replace(
        html,
        "      visSx: 1, visSy: 1, visRot: 0, visOx: 0, visOy: 0, lastPose: 0, ghostPose: 0, ghostAlpha: 0\n    };",
        "      visSx: 1, visSy: 1, visRot: 0, visOx: 0, visOy: 0, lastPose: 0, ghostPose: 0, ghostAlpha: 0,\n      guardFrames: 0, multiHitDone: {}, chaseTarget: null, coyoteTimer: 0,\n      guardMeter: 100, guardRegenDelay: 0, shieldFlash: 0, dashCd: 0, airDashesUsed: 0, airDash: false, airTime: 0, airComboUsed: false, airHoverUsed: false, airAtkCd: 0, fastFall: false, ffReq: false, prevDownHeld: false, noChakraFlash: 0,\n      comboTaken: 0, hurtGraceTimer: 0, whiffPenaltyApplied: false, moveFeed: null, lastExchangeTag: '',\n      comboLinkStep: 0, comboLinkTimer: 0, dirLinkState: '', dirLinkTimer: 0,\n      dashMomentumTimer: 0, moveDrag: 0, airDownHold: false, airDownLanded: false\n    };",
        'createFighter extra fields'
    )
    new_start_match = """  function isGimmicksActive() {
    return appState.mode === 'train' ? !!appState.trainGimmicks : !!appState.gimmicksEnabled;
  }
  const _preloadedV12Keys = new Set();
  function preloadCharForms(charList, assistList) {
    const seen = new Set();
    const ids = [];
    const pushId = (id) => {
      if (!id || seen.has(id)) return;
      seen.add(id);
      ids.push(id);
    };
    (charList || []).forEach(c => {
      if (!c) return;
      if (typeof c === 'string') { pushId(c); return; }
      pushId(c.id);
      if (c.awakenSpriteId) pushId(c.awakenSpriteId);
    });
    (assistList || []).forEach(a => {
      if (!a) return;
      pushId(typeof a === 'string' ? a : a.id);
    });
    if (!ids.length) return;
    if (window.ANIM_V12 && typeof window.ANIM_V12.preload === 'function') {
      try { window.ANIM_V12.preload(ids); } catch (e) {}
    }
    if (window.V12 && typeof window.V12.preload === 'function' && typeof window.V12.has === 'function') {
      const keys = [];
      for (let i = 0; i < ids.length; i++) {
        const k48 = 'anim48/' + ids[i] + '.webp';
        const k8 = 'anim/' + ids[i] + '.webp';
        if (!_preloadedV12Keys.has(k48) && window.V12.has(k48)) { _preloadedV12Keys.add(k48); keys.push(k48); }
        if (!_preloadedV12Keys.has(k8) && window.V12.has(k8)) { _preloadedV12Keys.add(k8); keys.push(k8); }
      }
      if (keys.length) {
        try { window.V12.preload(keys); } catch (e) {}
      }
    }
  }
  function startBattleMatch() {
    const isTurns = appState.mode === 'turns' || (appState.mode === 'online' && !!appState.onlineIsTurns);
    const _matchChars = [
      ...(appState.p1Team || []).map(i => CHARACTERS[i]).filter(Boolean),
      ...(appState.p2Team || []).map(i => CHARACTERS[i]).filter(Boolean)
    ];
    preloadCharForms(_matchChars, [ASSISTS[appState.p1AssistIdx], ASSISTS[appState.p2AssistIdx]]);
    const stage = resolveStageForMatch();
    if (typeof resetNewStageState === 'function') resetNewStageState(stage);
    const teams = isTurns ? {
      1: initTeam3v3State(1, appState.p1Team, CHARACTERS),
      2: initTeam3v3State(2, appState.p2Team, CHARACTERS)
    } : null;
    const p1F = createFighter(1, CHARACTERS[appState.p1Team[0]], ASSISTS[appState.p1AssistIdx], WORLD_W * 0.5 - 200, 1);
    const p2F = createFighter(2, CHARACTERS[appState.p2Team[0]], ASSISTS[appState.p2AssistIdx], WORLD_W * 0.5 + 200, -1);
    if (SILKY_MOD && SILKY_MOD.initSilkyState) { SILKY_MOD.initSilkyState(p1F); SILKY_MOD.initSilkyState(p2F); }
    const initTimer = (appState.matchTimeSec == null ? 99 : appState.matchTimeSec) > 0 ? (appState.matchTimeSec == null ? 99 : appState.matchTimeSec) * 60 : -1;
    battle = {
      stage, isTurns, teams, round: 1, p1Wins: 0, p2Wins: 0, p1TeamIdx: 0, p2TeamIdx: 0,
      timerFrames: initTimer, phase: 'intro', phaseTimer: 72, hitstop: 0, slowMo: 0, shake: 0, flashAlpha: 0, flashColor: '#fff',
      impactFrame: 0, clashCooldown: 0,
      cutIn: null, cinematic: null, camPunch: 0, ultFinish: null,
      bannerText: appState.mode === 'train' ? 'TRAINING MODE' : (isTurns ? '3V3 LEADER BATTLE' : 'ROUND 1'),
      bannerSub: `${stage.name}`, bannerTimer: 82,
      p1: p1F, p2: p2F,
      projectiles: [], assists: [], particles: [], vfxBursts: [], floatingTexts: [], groundCracks: [], skyDarken: 0,
      weaponArcs: [], telegraphs: [], recentFloatingLog: [],
      hazards: [], pickups: [], gimmickTimer: 180, windForce: 0,
      camX: WORLD_W * 0.5, camY: 300, camZoom: 1.0, ambientTick: 0
    };
    appState.paused = false; setScreen('battle'); canvas.focus();
    const isTrain = appState.mode === 'train';
    document.getElementById('dockNormalBar').style.display = isTrain ? 'none' : 'flex';
    document.getElementById('dockTrainBar').style.display = isTrain ? 'flex' : 'none';
    if (isTrain) {
      const tpGm = document.getElementById('tpGimmick');
      if (tpGm) {
        const gmOn = isGimmicksActive();
        tpGm.textContent = gmOn ? '⚠️陷阱:開' : '🛡️陷阱:關';
        tpGm.classList.toggle('on', gmOn);
      }
      refreshTrainGuide(); renderTutorialList();
    }
  }
  function nextRoundOrTurn(winnerSlot) {
    const s1 = { maxCombo: battle.p1.maxCombo, totalDamage: battle.p1.totalDamage, supersUsed: battle.p1.supersUsed };
    const s2 = { maxCombo: battle.p2.maxCombo, totalDamage: battle.p2.totalDamage, supersUsed: battle.p2.supersUsed };
    if (battle.isTurns) {
      // In 3v3 Leader Switch mode, match ends when all 3 teammates of one side are KO'd
      battle.phase = 'matchOver'; showResultModal(winnerSlot); return;
    } else {
      if (winnerSlot === 1) battle.p1Wins++; else battle.p2Wins++;
      const reqWins = appState.roundsToWin || 2;
      if (battle.p1Wins >= reqWins || battle.p2Wins >= reqWins) { battle.phase = 'matchOver'; showResultModal(winnerSlot); return; }
      battle.round++;
      if (typeof resetNewStageState === 'function') resetNewStageState(battle.stage);
      battle.p1 = createFighter(1, CHARACTERS[appState.p1Team[0]], ASSISTS[appState.p1AssistIdx], WORLD_W * 0.5 - 200, 1, s1);
      battle.p2 = createFighter(2, CHARACTERS[appState.p2Team[0]], ASSISTS[appState.p2AssistIdx], WORLD_W * 0.5 + 200, -1, s2);
      if (SILKY_MOD && SILKY_MOD.initSilkyState) { SILKY_MOD.initSilkyState(battle.p1); SILKY_MOD.initSilkyState(battle.p2); }
      battle.bannerText = `ROUND ${battle.round}`; battle.bannerSub = battle.round >= (reqWins * 2 - 1) ? 'FINAL ROUND!' : 'READY';
    }
    const initTimer = (appState.matchTimeSec == null ? 99 : appState.matchTimeSec) > 0 ? (appState.matchTimeSec == null ? 99 : appState.matchTimeSec) * 60 : -1;
    battle.projectiles = []; battle.assists = []; battle.particles = []; battle.vfxBursts = []; battle.floatingTexts = []; battle.groundCracks = []; battle.skyDarken = 0; battle.hazards = []; battle.pickups = []; battle.weaponArcs = []; battle.telegraphs = [];
    battle.timerFrames = initTimer; battle.phase = 'intro'; battle.phaseTimer = 72; battle.cutIn = null; battle.cinematic = null; battle.slowMo = 0; battle.hitstop = 0; battle.impactFrame = 0; battle.bannerTimer = 72;
  }
"""
    html = replace_block(html, '  function startBattleMatch() {', '  function spawnVfxBurst(', new_start_match, 'startBattleMatch + nextRoundOrTurn')

    # -------------------------------------------------------------------------
    # 8. REMOVE LEGACY startAnimeCinematic / updateCinematic & EMBED TEAM 3 VFX MODULE
    # -------------------------------------------------------------------------
    sanitized_vfx_and_team3 = f"""  function spawnMangaSfx(x, y, text, color = '#fde047', size = 24) {{
    const clean = (typeof sanitizeCombatMangaText === 'function') ? sanitizeCombatMangaText(text) : (/[\\u4e00-\\u9fff]/.test(text) ? 'ドォォン!!' : text);
    if (!clean || /[\\u4e00-\\u9fff]/.test(clean)) return;
    battle.floatingTexts.push({{ x: x + (Math.random()-0.5)*26, y, text: clean, color, size, vy: -0.9, rot: (Math.random()-0.5)*0.34, life: 28, maxLife: 28 }});
    if (battle.recentFloatingLog) {{ battle.recentFloatingLog.push(clean); if (battle.recentFloatingLog.length > 60) battle.recentFloatingLog.shift(); }}
  }}
  function spawnText(x, y, text, color = '#fbbf24', size = 15) {{
    // STRICT ZERO-CHINESE COMBAT RULE: only Japanese manga onomatopoeia allowed!
    if (/[ァ-ヶー！!]/.test(text) && !/[\\u4e00-\\u9fff]/.test(text)) spawnMangaSfx(x, y, text, color, Math.max(20, size));
  }}
  function triggerCutIn(fighter, text, sub, color) {{
    if (typeof triggerCutInV2 === 'function') {{ triggerCutInV2(fighter, text, sub, color); return; }}
    battle.flashAlpha = 0.34; battle.flashColor = color; battle.shake = Math.max(battle.shake, 9);
    spawnMangaSfx(fighter.x, fighter.y - 108, 'ゴゴゴ!!', color, 28);
  }}
  // === TEAM 3: VFX, CUSTOM SPECIALS/ULTIMATES, AWAKENING V2, CLASH, PARRY, IMPACT FRAMES ===
{vfx_js}
  // === V12 CORE COMBAT (guard durability, super flash, victory, draw hook) ===
{core_js}
"""
    html = replace_block(html, '  function spawnMangaSfx(', '  function getFighterInput(f) {', sanitized_vfx_and_team3, 'remove legacy cinematic + inject team3 VFX module')

    # -------------------------------------------------------------------------
    # 9. UPDATE getFighterInput (swL/swR + netcode v2 consumeRemoteInput) & SMART AI
    # -------------------------------------------------------------------------
    new_input_and_ai = """  function getFighterInput(f) {
    if (f.slot === 1) {
      return mergeInput({
        left:isDown(P1_KEYS.left), right:isDown(P1_KEYS.right), up:isDown(P1_KEYS.up), down:isDown(P1_KEYS.down),
        atk:isJust(P1_KEYS.atk), jump:isJust(P1_KEYS.jump), dash:isJust(P1_KEYS.dash), spec:isJust(P1_KEYS.spec), sup:isJust(P1_KEYS.sup), assist:isJust(P1_KEYS.assist),
        awakenHold:isDown(P1_KEYS.awakenHold), awakenTap:isJust(P1_KEYS.awakenHold)||(isDown(P1_KEYS.atk)&&isDown(P1_KEYS.jump)&&(isJust(P1_KEYS.atk)||isJust(P1_KEYS.jump))),
        swL:isJust(P1_KEYS.swL), swR:isJust(P1_KEYS.swR)
      }, frameGp1);
    } else if (appState.mode === 'online' && net.role === 'host') {
      if (netApi && typeof netApi.consumeRemoteInput === 'function') return netApi.consumeRemoteInput();
      const ri = { ...net.remoteHeld, ...net.remoteTaps };
      net.remoteTaps = { atk:false, jump:false, dash:false, spec:false, sup:false, assist:false, awakenTap:false, swL:false, swR:false };
      return ri;
    } else if (appState.mode === '2p') {
      return mergeInput({
        left:isDown(P2_KEYS.left), right:isDown(P2_KEYS.right), up:isDown(P2_KEYS.up), down:isDown(P2_KEYS.down),
        atk:isJust(P2_KEYS.atk), jump:isJust(P2_KEYS.jump), dash:isJust(P2_KEYS.dash), spec:isJust(P2_KEYS.spec), sup:isJust(P2_KEYS.sup), assist:isJust(P2_KEYS.assist),
        awakenHold:isDown(P2_KEYS.awakenHold), awakenTap:isJust(P2_KEYS.awakenHold)||(isDown(P2_KEYS.atk)&&isDown(P2_KEYS.jump)&&(isJust(P2_KEYS.atk)||isJust(P2_KEYS.jump))),
        swL:isJust(P2_KEYS.swL), swR:isJust(P2_KEYS.swR)
      }, frameGp2);
    } else if (appState.mode === 'train') {
      const dm = appState.trainDummy;
      if (dm === 'guard') return { left:false, right:false, up:false, down:true, atk:false, jump:false, dash:false, spec:false, sup:false, assist:false, awakenHold:false, awakenTap:false, swL:false, swR:false };
      if (dm === 'jump') return { left:false, right:false, up:false, down:false, atk:false, jump:(battle.ambientTick % 78 === 0), dash:false, spec:false, sup:false, assist:false, awakenHold:false, awakenTap:false, swL:false, swR:false };
      if (dm === 'light') return computeAIInput(f, battle.p1, 1);
      return { left:false, right:false, up:false, down:false, atk:false, jump:false, dash:false, spec:false, sup:false, assist:false, awakenHold:false, awakenTap:false, swL:false, swR:false };
    } else {
      return computeAIInput(f, battle.p1, appState.aiLevel);
    }
  }
  function computeAIInput(ai, opp, lv) {
    const inp = { left:false, right:false, up:false, down:false, atk:false, jump:false, dash:false, spec:false, sup:false, assist:false, awakenHold:false, awakenTap:false, swL:false, swR:false };
    const aggro = 0.14 + (lv / 12) * 0.78, react = 0.02 + (lv / 12) * 0.17;
    const dx = opp.x - ai.x, dist = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
    // Substitution escape
    if (ai.state === 'hurt' && ai.subGauge >= 100 && Math.random() < react * 0.40) { inp.dash = true; return inp; }
    // Comeback Awakening (<42% HP very eager to transform & turn the tide!)
    if (!ai.awakened && ai.awakenGauge >= 100 && (ai.hp < ai.maxHp * 0.42 ? Math.random() < 0.25 : (dist > 85 && Math.random() < 0.045 * aggro))) {
      inp.awakenTap = true; return inp;
    }
    // 3v3 smart tag-out when injured and teammate healthy
    if (battle.isTurns && battle.teams && battle.teams[ai.slot] && battle.teams[ai.slot].switchCd <= 0 && ai.hp < ai.maxHp * 0.30 && Math.random() < 0.05 * aggro) {
      if (findNextAliveTeammate(battle.teams[ai.slot], 1) >= 0) { inp.swR = true; return inp; }
    }
    // Evade incoming telegraph warning rings or stage hazards!
    const inTelegraph = (battle.telegraphs && battle.telegraphs.some(t => t.owner !== ai.slot && Math.abs(t.x - ai.x) < (t.r || 95)))
      || (battle.hazards && battle.hazards.some(h => h.warn > 0 && Math.abs(h.x - ai.x) < (h.r || 65) + 18));
    if (inTelegraph && Math.random() < 0.38 + (lv / 12) * 0.48) {
      if (Math.random() < 0.55) inp.jump = true;
      else { inp.dash = true; if (ai.x > WORLD_W * 0.5) inp.left = true; else inp.right = true; }
      return inp;
    }
    if (ai.assistCd <= 0 && dist < 430 && Math.random() < 0.012 * aggro) inp.assist = true;
    const threat = battle.projectiles.some(p => p.owner !== ai.slot && Math.abs(p.x - ai.x) < 165);
    if (threat && Math.random() < aggro * 0.48) { if (Math.random() < 0.38) inp.jump = true; else inp.down = true; return inp; }
    // Smart branch combo chaining!
    if (['atk1','atk2','atk3','upAtk','downAtk','airAtk'].includes(ai.state) && ai.hitConnected && dist < 150 && Math.random() < aggro * 0.88) {
      const br = Math.random();
      if (ai.state === 'atk2' && br < 0.34) inp.up = true;
      else if (ai.state === 'atk2' && br < 0.62) inp.down = true;
      inp.atk = true; return inp;
    }
    // Chakra Chase Dash follow-up when opponent is launched!
    if ((opp.state === 'hurt' || opp.state === 'knockdown') && opp.y < GROUND_Y - 35 && dist > 105 && dist < 440 && ai.energy >= 24 && Math.random() < 0.14 * aggro) {
      inp.dash = true; return inp;
    }
    if (opp.y < ai.y - 75 && Math.random() < 0.045) inp.jump = true;
    ai.aiThinkCd--;
    if (ai.aiThinkCd <= 0) {
      ai.aiThinkCd = Math.max(8, 32 - lv * 2);
      const rp = (SILKY_MOD && SILKY_MOD.getCharRangeProfile) ? SILKY_MOD.getCharRangeProfile(ai.def.id, ai.awakened) : { meleeReach: 105 };
      const idealMelee = Math.max(92, rp.meleeReach + 12);
      if (dist > 290) { const r = Math.random(); if (r < 0.40 * aggro) ai.aiAction = 'spec'; else if (r < 0.62 * aggro) ai.aiAction = 'dashIn'; else ai.aiAction = 'approach'; }
      else if (dist > idealMelee) {
        const r = Math.random();
        if (ai.energy >= 200 && lv >= 4 && r < (ai.awakened ? 0.22 : 0.14) * aggro) ai.aiAction = 'downSuper';
        else if (ai.energy >= 150 && r < (ai.awakened ? 0.34 : 0.26) * aggro) ai.aiAction = 'upSuper';
        else if (ai.energy >= 100 && r < (ai.awakened ? 0.48 : 0.40) * aggro) ai.aiAction = 'super';
        else if (r < 0.65 * aggro) ai.aiAction = Math.random() < 0.5 ? 'fwdAtk' : 'subSpec';
        else ai.aiAction = 'approach';
      } else {
        const r = Math.random();
        if (opp.state === 'guard' && r < 0.58) ai.aiAction = 'downAtk';
        else if (r < 0.68 * aggro) ai.aiAction = 'melee';
        else if (r < 0.84) ai.aiAction = 'upAtk';
        else ai.aiAction = 'retreat';
      }
    }
    if (ai.aiAction === 'approach') { if (dir > 0) inp.right = true; else inp.left = true; }
    else if (ai.aiAction === 'retreat') { if (dir > 0) inp.left = true; else inp.right = true; }
    else if (ai.facing !== dir && dist > 18 && ['melee','fwdAtk','upAtk','downAtk','spec','subSpec','super','upSuper','downSuper'].includes(ai.aiAction)) {
      if (dir > 0) inp.right = true; else inp.left = true;
    }
    else if (ai.aiAction === 'dashIn') { if (dir > 0) inp.right = true; else inp.left = true; inp.dash = true; ai.aiAction = 'melee'; }
    else if (ai.aiAction === 'melee') { if (dist > 82) { if (dir > 0) inp.right = true; else inp.left = true; } inp.atk = true; }
    else if (ai.aiAction === 'fwdAtk') { if (dir > 0) inp.right = true; else inp.left = true; inp.atk = true; ai.aiAction = 'approach'; }
    else if (ai.aiAction === 'upAtk') { inp.up = true; inp.atk = true; ai.aiAction = 'approach'; }
    else if (ai.aiAction === 'downAtk') { inp.down = true; inp.atk = true; ai.aiAction = 'approach'; }
    else if (ai.aiAction === 'spec') { inp.spec = true; ai.aiAction = 'approach'; }
    else if (ai.aiAction === 'subSpec') { inp.down = true; inp.spec = true; ai.aiAction = 'approach'; }
    else if (ai.aiAction === 'super') { inp.sup = true; ai.aiAction = 'approach'; }
    else if (ai.aiAction === 'upSuper') { inp.up = true; inp.sup = true; ai.aiAction = 'approach'; }
    else if (ai.aiAction === 'downSuper') { inp.down = true; inp.sup = true; ai.aiAction = 'approach'; }
    return inp;
  }
"""
    html = replace_block(html, '  function getFighterInput(f) {', '  function addRampage(f, amount) {', new_input_and_ai, 'getFighterInput + smart AI')

    # -------------------------------------------------------------------------
    # 10. CLEAN LEGACY CHINESE spawnText + UPGRADE applyHit, triggerUltimateFinish,
    #     triggerKO (3v3 auto tag-in!), spawnCustomSubVfx, performSubstitution,
    #     triggerAwakening, callAssist (3v3 bench assist!)
    # -------------------------------------------------------------------------
    new_combat_core = """  function addRampage(f, amount) {
    // V12: legacy rampage / 'tired' freeze removed entirely (replaced by guard durability).
    return;
  }
  function getCharStyle(id) {
    if (typeof getCharAudioVisualProfile === 'function') {
      const av = getCharAudioVisualProfile(id, false);
      if (av) return { kind: av.kind || 'taijutsu', sheet: av.hitSheet || 'impact_storm', c1: av.hitCell ?? 0, c2: av.heavyCell ?? 0, sfx: av.meleeSfx || 'hit', manga: av.manga || 'ドン!!' };
    }
    return { kind: 'taijutsu', sheet: 'impact_storm', c1: 0, c2: 1, sfx: 'hit', manga: 'ドン!!' };
  }
  function triggerUltimateFinish(winner, loser, ultColor) {
    if (!loser || !(loser.hp <= 0)) return; // KO-only Ultimate Finish guard (hp <= 0 && isUlt)
    if (typeof triggerUltimateFinishV2 === 'function') { triggerUltimateFinishV2(winner, loser, ultColor); loser.state = 'knockdown'; loser.stateTimer = V12_TUNING.KNOCKDOWN_FRAMES; loser.stateDur = V12_TUNING.KNOCKDOWN_FRAMES; if (window.V12_VICTORY) V12_VICTORY(winner); return; }
    if (battle.phase !== 'fight') return;
    battle.phase = 'ko'; battle.phaseTimer = 132; battle.slowMo = 56; battle.shake = 26;
    battle.flashAlpha = 0.85; battle.flashColor = '#ffffff'; battle.camPunch = 0.24;
    loser.state = 'knockdown'; loser.stateTimer = V12_TUNING.KNOCKDOWN_FRAMES; loser.stateDur = V12_TUNING.KNOCKDOWN_FRAMES; loser.vx = (loser.x >= winner.x ? 1 : -1) * 18; loser.vy = -14;
    battle.ultFinish = { winner, loser, color: ultColor || winner.def.themeColor, timer: 120, maxTimer: 120 };
    sfx.play('ult_finish'); sfx.play('ko');
    spawnVfxBurst('fire', 2, loser.x, loser.y - 45, 290, 28);
    spawnVfxBurst('impact_storm', 0, loser.x, loser.y - 45, 340, 26);
    spawnMangaSfx(loser.x, loser.y - 95, 'ドォォン!!', '#fde047', 40);
    battle.bannerText = '終結奧義'; battle.bannerSub = 'ULTIMATE FINISH!'; battle.bannerTimer = 120;
    if (window.V12_VICTORY) V12_VICTORY(winner);
  }
  function applyHit(attacker, defender, dmg, kbX, kbY, hitstun, options = {}) {
    if (defender.invuln > 0 || defender.state === 'knockdown' || battle.phase !== 'fight') return false;
    const rm = ROLE_META[attacker.def.role] || ROLE_META.ninjutsu;
    let dmgMult = (attacker.awakened ? (attacker.def.id === 'guy' ? 1.36 : 1.2) : 1.0) * (options.chip ? rm.jutsuM : rm.meleeM);
    const finalDmg = Math.round(dmg * dmgMult);
    const fromFront = Math.sign(attacker.x - defender.x) === defender.facing || Math.abs(attacker.x - defender.x) < 26;
    const isGuard = defender.state === 'guard' && fromFront && !options.unblockable && !options.guardBreak;
    attacker.hitConnected = true;
    const defAwkMult = (typeof getAwakenChargeMultiplier === 'function') ? getAwakenChargeMultiplier(defender) : (defender.hp < defender.maxHp * 0.4 ? 1.75 : 1.0);
    const atkAwkMult = (typeof getAwakenChargeMultiplier === 'function') ? getAwakenChargeMultiplier(attacker) : (attacker.hp < attacker.maxHp * 0.4 ? 1.75 : 1.0);
    if (isGuard) {
      // Storm 3 Just Guard (Perfect Parry within first 7 frames of guard!)
      if (typeof tryJustGuardParry === 'function' && tryJustGuardParry(attacker, defender, battle)) {
        defender.shieldFlash = V12_TUNING.SHIELD_FLASH_FRAMES;
        return true;
      }
      defender.hp = Math.max(1, defender.hp - Math.round(finalDmg * (options.chip ? 0.15 : 0.06)));
      defender.vx = Math.sign(defender.x - attacker.x || attacker.facing) * Math.abs(kbX) * 0.5;
      attacker.energy = Math.min(300, attacker.energy + V12_TUNING.CHAKRA_GUARD_ATK);
      defender.energy = Math.min(300, defender.energy + V12_TUNING.CHAKRA_GUARD_DEF);
      if (!defender.awakened) defender.awakenGauge = Math.min(100, defender.awakenGauge + 4 * defAwkMult);
      if (v12OnGuardBlock(attacker, defender, finalDmg, options)) return true;
      sfx.play('guard');
      spawnVfxBurst('impact_storm', 0, defender.x + defender.facing * 18, defender.y - 46, 72, 9);
      battle.hitstop = Math.max(battle.hitstop, 2); return true;
    }
    if (options.guardBreak && defender.state === 'guard') {
      v12GuardBreak(defender, attacker);
      return true;
    }
    // Check Awakening Super Armor (Bijuu / Eight Gates / Expansion resist light hits!)
    const hasArmor = !options.heavy && !options.guardBreak && !options.unblockable && !options.isUlt
      && (typeof hasAwakenSuperArmor === 'function' ? hasAwakenSuperArmor(defender) : false);
    // V12.3 COUNTER / PUNISH detection (+12% bonus damage + Move Feed highlight)
    const defAttacking = ['atk1','atk2','atk3','atk4','fwdAtk','upAtk','upAtk2','upAtk3','downAtk','downAtk2','downAtk3','airAtk','airAtk2','airAtk3','airDownAtk','spec','upSpec','subSpec','airSpec','super','upSuper','downSuper','airSuper'].includes(defender.state);
    const isCounter = !hasArmor && defAttacking && !defender.hitChecked;
    const isPunish = !hasArmor && defAttacking && !!defender.hitChecked && !defender.hitConnected;
    // V12.2 Anti-Infinite Combo Protection: track comboTaken, damage scaling, hitstun decay, and hit-5+ hard knockdown
    const wasInCombo = (defender.state === 'hurt' || defender.state === 'guardBreak' || (defender.hurtGraceTimer || 0) > 0);
    const prevComboTaken = wasInCombo ? (defender.comboTaken || 0) : 0;
    const nextComboTaken = hasArmor ? prevComboTaken : (prevComboTaken + 1);
    if (!hasArmor) {
      defender.comboTaken = nextComboTaken;
      defender.hurtGraceTimer = V12_TUNING.ANTI_INFINITE_GRACE_FRAMES;
    }
    const comboScale = Math.max(V12_TUNING.COMBO_DMG_SCALE_MIN, 1 - prevComboTaken * V12_TUNING.COMBO_DMG_SCALE_STEP);
    const counterMult = (isCounter || isPunish) ? V12_TUNING.COUNTER_PUNISH_DMG_MULT : 1.0;
    const scaledDmg = Math.max(1, Math.round(finalDmg * comboScale * counterMult));
    const appliedDmg = hasArmor ? Math.round(scaledDmg * 0.65) : scaledDmg;
    defender.hp = appState.mode === 'train' ? Math.max(1, defender.hp - appliedDmg) : Math.max(0, defender.hp - appliedDmg);
    attacker.totalDamage += appliedDmg;
    if (isCounter || isPunish) {
      attacker.lastExchangeTag = isCounter ? 'COUNTER' : 'PUNISH';
      v12PushMoveFeed(attacker, isCounter ? 'カウンター!!' : 'パニッシュ!!', isCounter ? 'COUNTER +12%' : 'PUNISH +12%', isCounter ? '#facc15' : '#fb923c');
      spawnMangaSfx(defender.x, defender.y - 108, isCounter ? 'カウンター!!' : 'パニッシュ!!', isCounter ? '#facc15' : '#fb923c', 24);
    }
    if (defender.awakened && (defender.def.id === 'sakura' || defender.def.id === 'tsunade') && defender.hp > 0 && defender.energy >= 24) {
      const heal = Math.round(appliedDmg * 0.42); defender.hp = Math.min(defender.maxHp, defender.hp + heal); defender.energy -= 24;
      spawnParticles(defender.x, defender.y - 48, 10, '#4ade80', 4.5, 4, -0.06, 20);
    }
    if (defender.awakened && defender.def.id === 'hidan' && attacker.hp > 1) {
      const refl = Math.round(appliedDmg * 0.35); attacker.hp = Math.max(1, attacker.hp - refl);
      spawnParticles(attacker.x, attacker.y - 48, 10, '#ef4444', 5, 4, 0, 18);
    }
    const isBaryonAwk = attacker.awakened && attacker.def.id === 'hokage_naruto';
    if (options.drainChakra || isBaryonAwk || (attacker.awakened && ['kisame','momoshiki','boruto','kawaki','hinata','neji','hinata_kid','neji_kid','shino','shino_kid'].includes(attacker.def.id))) {
      const stolen = Math.min(defender.energy, Math.round((options.drainChakra || (isBaryonAwk ? 24 : 18)) * 0.5));
      defender.energy -= stolen; attacker.energy = Math.min(300, attacker.energy + stolen);
      if (isBaryonAwk && !defender.awakened) defender.awakenGauge = Math.max(0, defender.awakenGauge - 6);
      if (stolen > 0) spawnParticles(defender.x, defender.y - 52, 8, '#38bdf8', 5, 3.5, -0.05, 16);
    }
    const egAtk = options.heavy ? V12_TUNING.CHAKRA_HEAVY_ATK : V12_TUNING.CHAKRA_HIT_ATK;
    const egDef = options.heavy ? V12_TUNING.CHAKRA_HEAVY_DEF : V12_TUNING.CHAKRA_HIT_DEF;
    attacker.energy = Math.min(300, attacker.energy + egAtk);
    defender.energy = Math.min(300, defender.energy + egDef);
    if (!attacker.awakened) attacker.awakenGauge = Math.min(100, attacker.awakenGauge + (options.heavy ? 9 : 5) * atkAwkMult);
    if (!defender.awakened) defender.awakenGauge = Math.min(100, defender.awakenGauge + (options.heavy ? 11 : 6) * defAwkMult);
    attacker.comboCount++; attacker.comboDisplayTimer = 112;
    if (attacker.comboCount > attacker.maxCombo) attacker.maxCombo = attacker.comboCount;
    const pushDir = options.dir || (defender.x >= attacker.x ? 1 : -1);
    if (hasArmor) {
      // Super armor absorbs hitstun with gold/red flash!
      defender.vx += pushDir * kbX * 0.22;
      defender.visSx = 1.12; defender.visSy = 0.9;
      sfx.play('guard');
      spawnVfxBurst('impact_storm', 1, defender.x, defender.y - 46, 95, 9);
      spawnMangaSfx(defender.x, defender.y - 88, 'ガキィン!!', '#facc15', 22);
    } else {
      // Hitstun decay after hit 4, and forced hard knockdown at hit 5+ or on atk4 / heavy combo ender
      let effHitstun = hitstun;
      if (nextComboTaken >= 4) {
        effHitstun = Math.max(12, Math.round(hitstun * Math.max(0.55, 1 - (nextComboTaken - 3) * 0.15)));
      }
      const isComboEnder = !!(options.heavyEnder || options.isComboEnder || options.downwardKnockdown || options.isUlt || ['atk4','upAtk3','downAtk3','airAtk3'].includes(attacker.state));
      const forceImmediateKD = (!options.multiHitUlt && nextComboTaken >= V12_TUNING.ANTI_INFINITE_KNOCKDOWN_HIT)
        || !!(options.isUlt && !options.multiHitUlt)
        || !!options.hardKnockdown;
      // Force-interrupt defender immediately so they CANNOT trade hits on the same tick!
      defender.state = forceImmediateKD ? 'knockdown' : 'hurt';
      defender.hitChecked = true;
      defender.hitConnected = false;
      defender.comboStep = 0;
      defender.multiHitDone = {};
      if (defender.buf && typeof defender.buf === 'object') {
        for (const k in defender.buf) defender.buf[k] = 0;
      }
      if (forceImmediateKD) {
        defender.vx = pushDir * Math.min(Math.max(Math.abs(kbX) * 0.58, 4.8), 7.2);
        defender.vy = options.downwardKnockdown ? Math.max(kbY, 8.5) : Math.min(Math.max(kbY, -6.5), -5.2);
        defender.hitstun = V12_TUNING.KNOCKDOWN_FRAMES;
        defender.stateTimer = V12_TUNING.KNOCKDOWN_FRAMES;
        defender.stateDur = V12_TUNING.KNOCKDOWN_FRAMES;
        defender.pendingKnockdown = false;
        defender.comboTaken = 0;
        defender.hurtGraceTimer = 0;
      } else {
        const cappedKbX = !options.chip ? Math.min(Math.abs(kbX), 5.8) : Math.min(Math.abs(kbX), 7.0);
        defender.vx = pushDir * cappedKbX;
        defender.vy = options.downwardKnockdown ? Math.max(kbY, 8.0) : kbY;
        defender.hitstun = effHitstun;
        defender.stateTimer = effHitstun;
        defender.stateDur = effHitstun;
        if (isComboEnder) defender.pendingKnockdown = true;
      }
      defender.visSx = 0.76; defender.visSy = 1.26;
      if (options.freeze) defender.freezeTimer = Math.max(defender.freezeTimer, options.freeze);
      if (options.burn) defender.burnTimer = Math.max(defender.burnTimer, options.burn);
      const av = (typeof getCharAudioVisualProfile === 'function') ? getCharAudioVisualProfile(attacker.def.id, attacker.awakened) : null;
      sfx.play(options.sfx || (options.heavy ? (av ? av.heavySfx : 'heavy') : (av ? av.meleeSfx : 'hit')));
      if (SILKY_MOD && SILKY_MOD.applySilkyHitFeel) {
        SILKY_MOD.applySilkyHitFeel(battle, attacker, defender, attacker.state, options);
      } else {
        battle.hitstop = Math.max(battle.hitstop, options.hitstop || (options.heavy ? 6 : 3));
        battle.shake = Math.max(battle.shake, options.shake || (options.heavy ? 13 : 5.5));
        battle.camPunch = Math.max(battle.camPunch, options.heavy ? 0.095 : 0.032);
      }
      if (options.heavy || options.isUlt) {
        battle.flashAlpha = Math.max(battle.flashAlpha, options.isUlt ? 0.32 : 0.20);
        battle.flashColor = '#ffffff';
        if (options.isUlt || ['atk4','upAtk3','downAtk3','airAtk3','airDownAtk'].includes(attacker.state)) {
          if (typeof triggerImpactFrame === 'function') triggerImpactFrame(battle, options.isUlt ? 3 : 2);
        }
      }
      const hitCol = options.color || (attacker.awakened ? attacker.def.awakenColor : attacker.def.themeColor);
      if (typeof spawnEnhancedHitVfx === 'function') {
        spawnEnhancedHitVfx(attacker, defender, !!options.heavy, hitCol, pushDir);
      } else {
        spawnVfxBurst('impact_storm', 0, defender.x, defender.y - 46, options.heavy ? 136 : 84, options.heavy ? 13 : 9, { rot: Math.random() * 3 });
      }
      if (options.heavy || options.manga || options.isUlt) {
        spawnMangaSfx(defender.x, defender.y - 92, options.manga || (options.isUlt ? 'ドォォン!!' : (av ? av.manga : 'ドン!!')), options.heavy ? '#fde047' : hitCol, options.isUlt ? 34 : (options.heavy ? 24 : 18));
      }
    }
    if (battle.isTurns) syncActiveFighterToTeam(battle, defender.slot);
    if (defender.hp <= 0) {
      // In 3v3 Leader Switch mode, if defender still has an alive benched teammate, auto-tag them in!
      if (battle.isTurns && battle.teams && battle.teams[defender.slot] && findNextAliveTeammate(battle.teams[defender.slot], 1) >= 0) {
        battle.slowMo = 18; battle.shake = 16; battle.flashAlpha = 0.52; battle.flashColor = '#ffffff';
        sfx.play('ko');
        spawnVfxBurst('fire', 2, defender.x, defender.y - 44, 180, 18);
        spawnMangaSfx(defender.x, defender.y - 92, 'ドォォン!!', '#facc15', 32);
        performLeaderSwitch(battle, defender.slot, 1, attacker, { sfx, spawnVfxBurst, spawnParticles, spawnMangaSfx, WORLD_W, GROUND_Y }, true);
        return true;
      }
      const hitCol = options.color || (attacker.awakened ? attacker.def.awakenColor : attacker.def.themeColor);
      if (defender.hp <= 0 && options.isUlt) triggerUltimateFinish(attacker, defender, hitCol);
      else triggerKO(attacker, defender);
    }
    return true;
  }
  function triggerKO(winner, loser) {
    if (battle.phase !== 'fight') return;
    battle.phase = 'ko'; battle.phaseTimer = 156; battle.slowMo = 38; battle.shake = 18; battle.flashAlpha = 0.7; battle.flashColor = '#ffffff';
    loser.state = 'knockdown'; loser.stateTimer = V12_TUNING.KNOCKDOWN_FRAMES; loser.stateDur = V12_TUNING.KNOCKDOWN_FRAMES; loser.vx = (loser.x >= winner.x ? 1 : -1) * 12; loser.vy = -11;
    sfx.play('ko'); battle.bannerText = 'K.O.!'; battle.bannerSub = `${winner.def.name} WIN!`; battle.bannerTimer = 108;
    if (window.V12_VICTORY) V12_VICTORY(winner);
  }
  function startAttack(f, s, dur, rc = 0) {
    f.state = s; f.stateTimer = dur; f.stateDur = dur; f.hitChecked = false; f.hitConnected = false; f.comboWindow = 0; f.multiHitDone = {};
    f.whiffPenaltyApplied = false;
    f.subReactTimer = 0;
    f.fastFall = false;
    f.dashMomentumTimer = 0;
    f.moveDrag = 0;
    f.airDownHold = false;
    f.airDownLanded = false;
    f.canJumpCancelOnHit = false;
    f.visSx = 1.18; f.visSy = 0.86;
  }
  function spawnCustomSubVfx(f) {
    if (typeof spawnEnhancedSubVfx === 'function') { spawnEnhancedSubVfx(f); return; }
    spawnSmokeLog(f.x, f.y);
  }
  function performSubstitution(f, opp, inpOverride) {
    const oldX = f.x, oldY = f.y;
    const inp = inpOverride || getFighterInput(f) || {};
    f.subGauge = Math.max(0, f.subGauge - 100);
    spawnSmokeLog(oldX, oldY);
    spawnCustomSubVfx(f);
    if (window.VFX_V12 && typeof VFX_V12.spawn === 'function') {
      try { VFX_V12.spawn('smoke_puff_anime', { x: oldX, y: oldY - 35, facing: f.facing, scale: 1.15 }); } catch (e) {}
    }
    sfx.play('sub_wood'); spawnMangaSfx(oldX, oldY - 72, 'ボフッ!!', '#e2e8f0', 22);
    v12PushMoveFeed(f, 'カワリミ!!', 'SUB', '#38bdf8');
    const clampX = (x) => Math.max(64, Math.min(WORLD_W - 64, x));
    const awayDir = (oldX >= opp.x) ? 1 : -1;
    let newX = oldX, newY = Math.min(GROUND_Y, opp.y), newVy = 0, newState = 'idle';
    if (inp.up) {
      const hOff = (inp.left && !inp.right) ? -65 : ((inp.right && !inp.left) ? 65 : awayDir * 55);
      newX = clampX(oldX + hOff);
      newY = Math.max(150, oldY - 135);
      newVy = -3;
      newState = 'fall';
    } else if (inp.down) {
      newX = clampX(oldX + awayDir * 155);
      newY = GROUND_Y;
    } else if (inp.left && !inp.right) {
      newX = clampX(oldX - 165);
      newY = Math.min(GROUND_Y, oldY);
    } else if (inp.right && !inp.left) {
      newX = clampX(oldX + 165);
      newY = Math.min(GROUND_Y, oldY);
    } else {
      newX = clampX(opp.x - opp.facing * 92);
      newY = Math.min(GROUND_Y, opp.y);
    }
    f.x = newX; f.y = newY; f.prevY = newY; f.vx = 0; f.vy = newVy;
    f.facing = (opp.x >= f.x) ? 1 : -1;
    f.state = newState; f.stateTimer = 0; f.hitstun = 0;
    f.comboTaken = 0; f.hurtGraceTimer = 0; f.pendingKnockdown = false;
    if (opp) opp.subReactTimer = 24;
    f.invuln = V12_TUNING.SUB_INVULN_FRAMES;
    f.hitChecked = false; f.hitConnected = false;
    f.visSx = 0.8; f.visSy = 1.2;
    spawnParticles(f.x, f.y - 44, 12, f.def.themeColor, 4.5, 4, 0, 16);
  }
  function performDash(f, dir, isAir = false) {
    if (f.dashCd > 0) return false;
    if (isAir && f.airDashesUsed >= V12_TUNING.AIR_DASHES) return false;
    if (dir === -1 || dir === 1) f.facing = dir;
    const d = f.facing;
    f.state = 'dash'; f.stateTimer = V12_TUNING.DASH_FRAMES; f.stateDur = V12_TUNING.DASH_FRAMES;
    f.invuln = 9; f.dashCd = V12_TUNING.DASH_CD;
    f.airDash = !!isAir; f.fastFall = false;
    if (isAir) { f.airDashesUsed = (f.airDashesUsed || 0) + 1; f.vy = 0; }
    else f.vy = Math.min(f.vy, 0);
    f.vx = d * (f.awakened ? V12_TUNING.DASH_SPEED_AWK : V12_TUNING.DASH_SPEED);
    f.visSx = 1.26; f.visSy = 0.80; f.visRot = d * 0.16;
    sfx.play('dash');
    if (typeof spawnShunshinCancelVfx === 'function') spawnShunshinCancelVfx(f);
    else spawnVfxBurst('impact_storm', 2, f.x - d * 18, f.y - 38, 72, 9);
    spawnParticles(f.x, f.y - 8, 8, '#cbd5e1', 3.5, 4, 0.05, 16);
    return true;
  }
  function triggerAwakening(f, opp, isBurst) {
    v12PushMoveFeed(f, v12GetMoveNameJP(f, 'awaken'), 'AWAKEN', f.def.awakenColor);
    if (typeof triggerAwakeningV2 === 'function') {
      triggerAwakeningV2(f, opp, isBurst);
      return;
    }
    if (isBurst) {
      f.energy = Math.max(0, f.energy - 100);
      if (Math.abs(opp.x - f.x) < 220) { opp.vx = (opp.x >= f.x ? 1 : -1) * 16; opp.vy = -8.5; opp.state = 'knockdown'; opp.stateTimer = 36; }
    } else f.energy = Math.min(300, f.energy + 60);
    f.awakened = true; f.awakenGauge = 100; f.awakenTimer = 840;
    f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.1));
    f.state = 'awaken'; f.stateTimer = 26; f.stateDur = 26; f.invuln = 44; f.vx = 0; f.hitstun = 0;
    const awkSfx = (SILKY_MOD && SILKY_MOD.getAwakenSfxKey) ? SILKY_MOD.getAwakenSfxKey(f) : 'awaken';
    sfx.play(awkSfx); battle.shake = 16; battle.camPunch = 0.12;
    spawnVfxBurst('impact_storm', 1, f.x, f.y - 46, 195, 18);
    spawnMangaSfx(f.x, f.y - 114, 'ゴゴゴ!!', f.def.awakenColor, 30);
    spawnParticles(f.x, f.y - 48, 36, f.def.awakenColor, 9.5, 6, -0.05, 34);
  }
  function callAssist(f, opp) {
    const team = (battle.isTurns && battle.teams) ? battle.teams[f.slot] : null;
    const cdBase = (team && team.bond) ? 390 : 520;
    f.assistCd = cdBase;
    const bench = getNextAliveBenchedMember(battle, f.slot);
    const a = bench ? { id: bench.def.id, name: bench.def.name, color: bench.def.themeColor, benchDef: bench.def } : f.assistDef;
    const sx = Math.max(50, Math.min(WORLD_W - 50, f.x - f.facing * 55));
    sfx.play('dash'); spawnParticles(sx, f.y - 40, 14, a.color, 5, 5, 0, 20);
    spawnMangaSfx(sx, f.y - 96, 'シュン!!', a.color, 22);
    battle.assists.push({ owner: f.slot, def: a, x: sx, y: f.y, facing: opp.x >= sx ? 1 : -1, timer: 54, maxTimer: 54, fired: false, benchDef: a.benchDef || null });
  }
"""
    html = replace_block(html, '  function addRampage(f, amount) {', '  function fireSpecial(f, opp, mode) {', new_combat_core, 'combat core + awakening V2 + 3v3 auto-tag')

    # -------------------------------------------------------------------------
    # 11. HOOK fireSpecial & fireSuper WITH TEAM 3 AWAKENED/CUSTOM SPECIALS + ULTIMATES + TELEGRAPHS + TEAM BOND
    # -------------------------------------------------------------------------
    html = must_replace(
        html,
        "  function fireSpecial(f, opp, mode) {\n    const d = f.def, awk = f.awakened, col = awk ? d.awakenColor : d.themeColor;",
        """  function fireSpecial(f, opp, mode) {
    const d = f.def, awk = f.awakened, col = awk ? d.awakenColor : d.themeColor;
    const preLen = battle.projectiles.length;
    const keepLunge = () => {
      if (Math.abs(f.vx) >= 8.5 && !f.moveDrag) {
        f.moveDrag = 0.96;
        f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, Math.min(20, Math.max(10, f.stateTimer || 14)));
      }
    };
    if (awk && typeof fireAwakenedSpecial === 'function' && fireAwakenedSpecial(f, opp, mode)) {
      keepLunge();
      v12StripHoming(preLen);
      if (SILKY_MOD && SILKY_MOD.applyRangeToProjectile) {
        for (let i = preLen; i < battle.projectiles.length; i++) SILKY_MOD.applyRangeToProjectile(f, battle.projectiles[i], 'special');
      }
      return;
    }
    if (typeof fireCustomSpecials === 'function' && fireCustomSpecials(f, opp, mode)) {
      keepLunge();
      v12StripHoming(preLen);
      if (SILKY_MOD && SILKY_MOD.applyRangeToProjectile) {
        for (let i = preLen; i < battle.projectiles.length; i++) SILKY_MOD.applyRangeToProjectile(f, battle.projectiles[i], 'special');
      }
      return;
    }""",
        'fireSpecial custom + awakened hook'
    )
    # Remove legacy Chinese spawnText inside fireSpecial pull & fireSuper healBlast
    html = must_replace(html, "spawnText(f.x, f.y - 110, '萬象天引！', '#c084fc', 16);", "spawnMangaSfx(f.x, f.y - 110, 'ゴゴゴ!!', '#c084fc', 26);", 'clean 萬象天引 spawnText')
    html = must_replace(html, "spawnText(f.x, f.y - 110, `治癒 +${heal}`, '#4ade80', 16);", "spawnParticles(f.x, f.y - 48, 18, '#4ade80', 6, 4.5, -0.08, 26);", 'clean 治癒 spawnText')

    # Hook fireSuper: awakened 4-way supers + custom ultimates + Team Bond Synergy + guarantee isUlt:true + momentum preservation!
    html = must_replace(
        html,
        "  function fireSuper(f, opp, mode) {\n    const d = f.def, awk = f.awakened, col = awk ? d.awakenColor : d.themeColor, id = d.id;",
        """  function fireSuper(f, opp, mode) {
    const d = f.def, awk = f.awakened, col = awk ? d.awakenColor : d.themeColor, id = d.id;
    const preLen = battle.projectiles.length;
    const keepSupLunge = () => {
      if (Math.abs(f.vx) >= 8.5 && !f.moveDrag) {
        f.moveDrag = 0.96;
        f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, Math.min(22, Math.max(12, f.stateTimer || 16)));
      }
    };
    if (mode === 'down' && battle.isTurns) {
      triggerTeamBondUltimateAssist(battle, f, opp, { sfx, spawnVfxBurst, spawnParticles, spawnMangaSfx, WORLD_W, GROUND_Y });
    }
    if (awk && typeof fireAwakenedAction === 'function' && fireAwakenedAction(f, opp, mode)) {
      keepSupLunge();
      for (let i = preLen; i < battle.projectiles.length; i++) {
        battle.projectiles[i].isUlt = true;
        if (SILKY_MOD && SILKY_MOD.applyRangeToProjectile) SILKY_MOD.applyRangeToProjectile(f, battle.projectiles[i], 'ult');
      }
      v12StripHoming(preLen); v12PostSuper(f, opp, mode, preLen);
      return;
    }
    if (typeof fireCustomUltimates === 'function' && fireCustomUltimates(f, opp, mode)) {
      keepSupLunge();
      for (let i = preLen; i < battle.projectiles.length; i++) {
        battle.projectiles[i].isUlt = true;
        if (SILKY_MOD && SILKY_MOD.applyRangeToProjectile) SILKY_MOD.applyRangeToProjectile(f, battle.projectiles[i], 'ult');
      }
      v12StripHoming(preLen); v12PostSuper(f, opp, mode, preLen);
      return;
    }""",
        'fireSuper awakened + custom + bond hook'
    )
    # Mark all remaining legacy super projectiles as isUlt: true so lethal hits ALWAYS trigger Ultimate Finish!
    html = must_replace(
        html,
        "    } else if (k === 'dragons' || k === 'eightyGods' || k === 'nightGuyUltra') {\n      for (let m = 0; m < 4; m++) battle.projectiles.push({ owner:f.slot, kind:k==='dragons'?'clayBird':'fireDragon', x:f.x+f.facing*(48+m*26), y:f.y-74-(m%2)*24, vx:f.facing*(12.2+m*1.2), vy:k==='dragons'?2.0:0, w:76, h:58, dmg:70, kbX:12, kbY:-8, hitstun:36, color:col, life:62, heavy:true, explodeRadius:k==='dragons'?135:0, pierce:k!=='dragons' });\n    }\n  }",
        "    } else if (k === 'dragons' || k === 'eightyGods' || k === 'nightGuyUltra') {\n      for (let m = 0; m < 4; m++) battle.projectiles.push({ owner:f.slot, kind:k==='dragons'?'clayBird':'fireDragon', x:f.x+f.facing*(48+m*26), y:f.y-74-(m%2)*24, vx:f.facing*(12.2+m*1.2), vy:k==='dragons'?2.0:0, w:76, h:58, dmg:70, kbX:12, kbY:-8, hitstun:36, color:col, life:62, heavy:true, explodeRadius:k==='dragons'?135:0, pierce:k!=='dragons' });\n    }\n    for (let i = preLen; i < battle.projectiles.length; i++) {\n      battle.projectiles[i].isUlt = true;\n      if (SILKY_MOD && SILKY_MOD.applyRangeToProjectile) SILKY_MOD.applyRangeToProjectile(f, battle.projectiles[i], 'ult');\n    }\n    v12StripHoming(preLen); v12PostSuper(f, opp, mode, preLen);\n  }",
        'fireSuper mark isUlt on all legacy supers'
    )

    # -------------------------------------------------------------------------
    # 12. HOOK updateStageGimmicks & CLEAN LEGACY CHINESE spawnText IN STAGE GIMMICKS
    # -------------------------------------------------------------------------
    html = must_replace(
        html,
        "  function updateStageGimmicks() {\n    if (!appState.gimmicksEnabled || battle.phase !== 'fight') return;\n    const gm = battle.stage.gimmick;",
        """  function updateStageGimmicks() {
    if (!isGimmicksActive() || battle.phase !== 'fight') return;
    if (typeof updateNewStageGimmicks === 'function') {
      const handled = updateNewStageGimmicks(battle, { WORLD_W, GROUND_Y, gimmicksEnabled: isGimmicksActive(), sfx, spawnVfxBurst, spawnGroundCrack, spawnParticles, spawnMangaSfx });
      if (handled) return;
    }
    const gm = battle.stage.gimmick;""",
        'updateStageGimmicks hook'
    )
    html = must_replace(
        html,
        "    if (!appState.gimmicksEnabled) return;\n    if (stage.gimmick === 'trampoline') {",
        "    if (!isGimmicksActive()) return;\n    if (stage.gimmick === 'trampoline') {",
        'drawHD2DStage isGimmicksActive'
    )
    html = must_replace(html, "spawnText(640, GROUND_Y - 35, '彈簧起飛！', '#fde047', 13);", "spawnMangaSfx(640, GROUND_Y - 40, 'シュン!!', '#fde047', 20);", 'clean trampoline text')
    html = must_replace(
        html,
        """    } else if (gm === 'updraft') {
      const zones = battle.stage.id === 'valley' ? [WORLD_W * 0.5] : [180, WORLD_W - 180];
      [battle.p1, battle.p2].forEach(f => {
        zones.forEach(zx => {
          if (Math.abs(f.x - zx) < 62 && f.y > 190) { f.vy = Math.max(-10, f.vy - 0.95); }
        });
      });""",
        """    } else if (gm === 'updraft') {
      const zones = battle.stage.id === 'valley' ? [WORLD_W * 0.5] : [180, WORLD_W - 180];
      [battle.p1, battle.p2].forEach(f => {
        zones.forEach(zx => {
          if (Math.abs(f.x - zx) < 58 && f.y >= GROUND_Y - 36 && (f.updraftCd || 0) <= 0 && !f.fastFall && f.state !== 'knockdown' && f.state !== 'guard') {
            f.vy = -15.2;
            f.updraftCd = 78;
            f.visSx = 0.84; f.visSy = 1.22;
            sfx.play('jump');
            spawnParticles(zx, GROUND_Y - 14, 14, '#bae6fd', 5.5, 4.5, -0.14, 22);
            spawnMangaSfx(f.x, f.y - 82, 'ビュォッ!!', '#7dd3fc', 24);
          }
        });
      });""",
        'v12.5 updraft crisp takeoff launch'
    )
    html = must_replace(
        html,
        """    } else if (stage.gimmick === 'updraft') {
      const zones = stage.id === 'valley' ? [WORLD_W * 0.5] : [180, WORLD_W - 180];
      c.save(); c.strokeStyle = 'rgba(186,230,253,0.42)'; c.lineWidth = 2.5;
      zones.forEach(zx => {
        for (let k = 0; k < 4; k++) {
          const yy = GROUND_Y - ((tick * 5 + k * 65) % 260);
          c.beginPath(); c.moveTo(zx - 32 + k * 20, yy); c.lineTo(zx - 32 + k * 20, yy - 32); c.stroke();
        }
      });
      c.restore();""",
        """    } else if (stage.gimmick === 'updraft') {
      const zones = stage.id === 'valley' ? [WORLD_W * 0.5] : [180, WORLD_W - 180];
      c.save();
      zones.forEach(zx => {
        const colGrd = c.createLinearGradient(zx, GROUND_Y, zx, GROUND_Y - 260);
        colGrd.addColorStop(0, 'rgba(125,211,252,0.22)');
        colGrd.addColorStop(0.55, 'rgba(186,230,253,0.10)');
        colGrd.addColorStop(1, 'rgba(186,230,253,0)');
        c.fillStyle = colGrd;
        c.fillRect(zx - 54, GROUND_Y - 260, 108, 260);
        c.strokeStyle = 'rgba(125,211,252,0.52)'; c.lineWidth = 2;
        c.beginPath(); c.ellipse(zx, GROUND_Y - 3, 54, 10, 0, 0, Math.PI * 2); c.stroke();
        for (let r = 0; r < 3; r++) {
          const prog = ((tick * 4 + r * 86) % 258) / 258;
          const ry = GROUND_Y - prog * 250;
          const rx = 48 - prog * 14;
          c.strokeStyle = `rgba(186,230,253,${(0.55 * (1 - prog)).toFixed(2)})`;
          c.lineWidth = 2.2;
          c.beginPath(); c.ellipse(zx, ry, rx, rx * 0.22, 0, 0, Math.PI * 2); c.stroke();
        }
        c.strokeStyle = 'rgba(224,242,254,0.58)'; c.lineWidth = 2.2;
        for (let k = 0; k < 5; k++) {
          const yy = GROUND_Y - ((tick * 6 + k * 52) % 250);
          const xx = zx - 40 + k * 20 + Math.sin((tick * 0.12) + k) * 5;
          c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx, yy - 36); c.stroke();
        }
      });
      c.restore();""",
        'v12.5 updraft wind-column visuals'
    )
    html = must_replace(html, "if (h.active === 48) spawnText(f.x, f.y - 90, '轉生眼氣流 +氣！', '#2dd4bf', 13);", "if (h.active === 48) spawnMangaSfx(f.x, f.y - 90, 'シュン!!', '#2dd4bf', 20);", 'clean geyser text')
    html = must_replace(html, "f.state = 'hurt'; f.stateTimer = 24; spawnText(f.x, f.y - 92, '場地機關命中！', '#f97316', 13);", "f.state = 'hurt'; f.stateTimer = 24; spawnMangaSfx(f.x, f.y - 92, 'ドカッ!!', '#f97316', 22);", 'clean hazard text')
    html = must_replace(html, "spawnText(f.x, f.y - 102, '🍎 神樹果實 +120氣！', '#f43f5e', 15);", "spawnMangaSfx(f.x, f.y - 102, 'ゴゴゴ!!', '#f43f5e', 22);", 'clean fruit text')
    html = must_replace(html, "spawnText(f.x, f.y - 102, '📜 忍者補給 +HP/氣！', '#4ade80', 15);", "spawnMangaSfx(f.x, f.y - 102, 'ポンッ!!', '#4ade80', 22);", 'clean scroll text')

    # -------------------------------------------------------------------------
    # 13. UPGRADE updateBattle (Remove legacy cinematic/cutIn, add impactFrame,
    #     3v3 team tick, melee clash, weaponArcs & telegraphs updates!)
    # -------------------------------------------------------------------------
    new_update_battle = """  function updateBattle() {
    if (!battle || appState.paused) return;
    battle.ambientTick++;
    if (v12SuperFlashTick()) return;
    if (battle.flashAlpha > 0) battle.flashAlpha = Math.max(0, battle.flashAlpha - 0.045);
    if (battle.shake > 0) battle.shake = Math.max(0, battle.shake - 0.9);
    if (battle.impactFrame > 0) battle.impactFrame--;
    if (battle.hitstop > 0) {
      battle.hitstop--;
      if (battle.phase === 'fight') {
        [battle.p1, battle.p2].forEach(f => {
          const bi = getFighterInput(f);
          ['atk','spec','sup','jump','dash'].forEach(k => { if (bi[k]) f.buf[k] = 8; });
        });
      }
      return;
    }
    if (battle.slowMo > 0) { battle.slowMo--; if (battle.slowMo % 3 !== 0) return; }
    if (battle.bannerTimer > 0) battle.bannerTimer--;
    if (battle.phase === 'intro') { battle.phaseTimer--; if (battle.phaseTimer === 24) { battle.bannerText = 'FIGHT!'; battle.bannerSub = 'BATTLE START'; battle.bannerTimer = 34; sfx.play('super'); } if (battle.phaseTimer <= 0) battle.phase = 'fight'; }
    else if (battle.phase === 'fight') {
      if (appState.mode !== 'train') {
        if (battle.timerFrames > 0) {
          battle.timerFrames = Math.max(0, battle.timerFrames - 1);
          if (battle.timerFrames === 0) { const w = (battle.p1.hp/battle.p1.maxHp)>=(battle.p2.hp/battle.p2.maxHp)?battle.p1:battle.p2; battle.phase = 'ko'; battle.phaseTimer = 156; battle.bannerText = 'TIME UP!'; battle.bannerSub = `${w.def.name} WIN`; battle.bannerTimer = 100; sfx.play('ko'); if (window.V12_VICTORY) V12_VICTORY(w); }
        }
      } else {
        if (battle.p2.state === 'idle' || battle.p2.state === 'guard') battle.p2.hp = Math.min(battle.p2.maxHp, battle.p2.hp + 12);
        if (battle.p1.state === 'idle') battle.p1.hp = Math.min(battle.p1.maxHp, battle.p1.hp + 12);
        battle.p1.energy = 300; if (!battle.p1.awakened) battle.p1.awakenGauge = 100; battle.p1.assistCd = 0; battle.p1.subGauge = 400;
      }
    } else if (battle.phase === 'ko') { v12VictoryTick(); battle.phaseTimer--; if (battle.phaseTimer <= 0) { nextRoundOrTurn((battle.p1.hp/battle.p1.maxHp)>=(battle.p2.hp/battle.p2.maxHp)?1:2); return; } }
    updateStageGimmicks();
    updateTeam3v3Tick(battle);
    if (battle.ambientTick & 1) {
      updateFighter(battle.p2, battle.p1);
      updateFighter(battle.p1, battle.p2);
    } else {
      updateFighter(battle.p1, battle.p2);
      updateFighter(battle.p2, battle.p1);
    }
    const p1 = battle.p1, p2 = battle.p2;
    const dx = p2.x - p1.x, dy = Math.abs(p2.y - p1.y);
    const nudgeCornered = (other, amt) => {
      if (other.x <= 84) other.x = Math.min(WORLD_W - 48, other.x + amt);
      else if (other.x >= WORLD_W - 84) other.x = Math.max(48, other.x - amt);
    };
    if (Math.abs(dx) < 48 && dy < 72) {
      if (p1.state === 'dash' && p2.state !== 'dash') nudgeCornered(p2, 9);
      else if (p2.state === 'dash' && p1.state !== 'dash') nudgeCornered(p1, 9);
    }
    if (Math.abs(dx) < 48) {
      if (p1.y < p2.y - 16 && (p2.x <= 88 || p2.x >= WORLD_W - 88)) {
        p2.x = p2.x <= 88 ? Math.min(WORLD_W - 48, p2.x + 6) : Math.max(48, p2.x - 6);
      } else if (p2.y < p1.y - 16 && (p1.x <= 88 || p1.x >= WORLD_W - 88)) {
        p1.x = p1.x <= 88 ? Math.min(WORLD_W - 48, p1.x + 6) : Math.max(48, p1.x - 6);
      }
    }
    const dx2 = p2.x - p1.x;
    if (Math.abs(dx2) < 38 && dy < 54 && p1.state !== 'dash' && p2.state !== 'dash') {
      const push = (38 - Math.abs(dx2)) * 0.3;
      const s = dx2 > 0 ? 1 : (dx2 < 0 ? -1 : ((p2.vx - p1.vx) !== 0 ? ((p2.vx - p1.vx) > 0 ? 1 : -1) : (p1.facing >= 0 ? 1 : -1)));
      const p1AtL = p1.x <= 52, p1AtR = p1.x >= WORLD_W - 52;
      const p2AtL = p2.x <= 52, p2AtR = p2.x >= WORLD_W - 52;
      if ((p2AtR && (p1.vx > 0.5 || p1.y < p2.y - 4)) || (p2AtL && (p1.vx < -0.5 || p1.y < p2.y - 4))) {
        p2.x = p2AtR ? Math.max(48, p2.x - Math.max(push * 2, 6)) : Math.min(WORLD_W - 48, p2.x + Math.max(push * 2, 6));
      } else if ((p1AtR && (p2.vx > 0.5 || p2.y < p1.y - 4)) || (p1AtL && (p2.vx < -0.5 || p2.y < p1.y - 4))) {
        p1.x = p1AtR ? Math.max(48, p1.x - Math.max(push * 2, 6)) : Math.min(WORLD_W - 48, p1.x + Math.max(push * 2, 6));
      } else {
        p1.x = Math.max(48, Math.min(WORLD_W - 48, p1.x - s * push));
        p2.x = Math.max(48, Math.min(WORLD_W - 48, p2.x + s * push));
      }
    }
    updateAssists(); updateProjectiles(); updateParticles();
    if (SILKY_MOD && SILKY_MOD.updateWeaponArcs) SILKY_MOD.updateWeaponArcs(battle);
    if (SILKY_MOD && SILKY_MOD.updateTelegraphs) SILKY_MOD.updateTelegraphs(battle);
    updateCamera();
  }
"""
    html = replace_block(html, '  function updateBattle() {', '  function updateFighter(f, opp) {', new_update_battle, 'updateBattle')

    # -------------------------------------------------------------------------
    # 14. UPGRADE updateFighter (Awaken 840f, <40% x1.75, 8f buffer, 3v3 Q/E switch,
    #     Chakra Chase Dash, Guard Frames for Just Guard, Awakened Exclusive Action,
    #     Combo Profiles + RangeProfile + Hitbox-Exact Weapon Arcs + Special Hooks!)
    # -------------------------------------------------------------------------
    new_update_fighter = """  function updateFighter(f, opp) {
    f.animTick++;
    f.prevY = f.y;
    if (SILKY_MOD && SILKY_MOD.updateSilkyVisuals) {
      SILKY_MOD.updateSilkyVisuals(f, getSpritePoseIndex);
    } else {
      f.visSx += (1 - f.visSx) * 0.24; f.visSy += (1 - f.visSy) * 0.24;
      f.visRot += (0 - f.visRot) * 0.22; f.visOx += (0 - f.visOx) * 0.28; f.visOy += (0 - f.visOy) * 0.28;
    }
    if (f.displayHp > f.hp) f.displayHp = Math.max(f.hp, f.displayHp - 5.5); else f.displayHp = f.hp;
    if (f.invuln > 0) f.invuln--; if (f.assistCd > 0) f.assistCd--; if (f.dropThroughTimer > 0) f.dropThroughTimer--;
    if (f.subGauge < 400 && battle.phase === 'fight') f.subGauge = Math.min(400, f.subGauge + 0.38);
    if (f.moveHintTimer > 0) f.moveHintTimer--;
    if (f.comboLinkTimer > 0) { f.comboLinkTimer--; if (f.comboLinkTimer === 0) f.comboLinkStep = 0; }
    if (f.dirLinkTimer > 0) { f.dirLinkTimer--; if (f.dirLinkTimer === 0) f.dirLinkState = ''; }
    if (f.state === 'hurt' || f.state === 'knockdown' || f.state === 'guardBreak') {
      f.comboLinkStep = 0; f.comboLinkTimer = 0; f.dirLinkState = ''; f.dirLinkTimer = 0;
    }
    if (f.comboDisplayTimer > 0) { f.comboDisplayTimer--; if (f.comboDisplayTimer === 0) f.comboCount = 0; }
    if (f.awakened) {
      f.awakenTimer--; f.awakenGauge = Math.max(0, (f.awakenTimer / 840) * 100);
      if (f.awakenTimer <= 0) {
        f.awakened = false;
        spawnParticles(f.x, f.y - 46, 18, '#e2e8f0', 4.5, 4.5, -0.06, 22);
      }
      if (['hashirama','ashura','jiraiya','toneri','sage_naruto'].includes(f.def.id) && battle.phase === 'fight') f.energy = Math.min(300, f.energy + 0.35 * V12_TUNING.REGEN_MULT);
      if (f.animTick % 4 === 0) battle.particles.push({ x: f.x + (Math.random() - 0.5) * 44, y: f.y - Math.random() * 74, vx: (Math.random() - 0.5) * 1.2, vy: -2.5 - Math.random() * 2, color: f.def.awakenColor, size: 4 + Math.random() * 3.5, gravity: -0.05, life: 18, maxLife: 18, kind: 'spark' });
    }
    if (battle.phase === 'fight') f.energy = Math.min(300, f.energy + ((ROLE_META[f.def.role]||ROLE_META.ninjutsu).regen) * V12_TUNING.REGEN_MULT);
    if (f.freezeTimer > 0) { f.freezeTimer--; if (f.animTick % 6 === 0) spawnParticles(f.x, f.y - 46, 1, '#94a3b8', 1.4, 4, 0.02, 14); }
    if (f.burnTimer > 0) { f.burnTimer--; if (f.burnTimer % 14 === 0 && battle.phase === 'fight' && f.hp > 1) { f.hp = Math.max(1, f.hp - 7); spawnParticles(f.x, f.y - 46, 3, '#dc2626', 2.5, 5, -0.08, 18); } }
    if (f.state === 'guard') f.guardFrames = (f.guardFrames || 0) + 1; else f.guardFrames = 0;

    const onGround = f.y >= GROUND_Y - 0.5 || f.onPlatform;
    v12TickFighter(f, onGround);
    if (onGround) { f.jumpsLeft = (f.awakened && ['konan','kaguya','toneri'].includes(f.def.id)) ? 3 : 2; f.coyoteTimer = 5; }
    else if (f.coyoteTimer > 0) f.coyoteTimer--;

    if (f.state === 'victory') {
      if (f.stateTimer > 0) f.stateTimer--;
      f.vx *= 0.8;
      applyPhysicsAndPlatforms(f);
      return;
    }
    if (f.state === 'guardBreak') {
      f.stateTimer--;
      v12GuardBreakTick(f);
      if (f.stateTimer <= 0) { f.state = onGround ? 'idle' : 'fall'; f.stateTimer = 0; }
      applyPhysicsAndPlatforms(f);
      return;
    }

    const inp = battle.phase === 'fight' ? getFighterInput(f) : { left:false, right:false, up:false, down:false, atk:false, jump:false, dash:false, spec:false, sup:false, assist:false, awakenHold:false, awakenTap:false, swL:false, swR:false };
    // V13 Instant Left/Right Turn + Last-Key-Wins SOCD
    if (inp.left && !f.prevLeft) f.lastDir = -1;
    if (inp.right && !f.prevRight) f.lastDir = 1;
    f.prevLeft = !!inp.left; f.prevRight = !!inp.right;
    const dirInput = (inp.left && inp.right) ? (f.lastDir || f.facing) : (inp.left ? -1 : (inp.right ? 1 : 0));
    // 8-frame silky input buffer!
    ['atk','spec','sup','jump','dash'].forEach(k => { if (inp[k]) f.buf[k] = 8; else if (f.buf[k] > 0) f.buf[k]--; });
    const useBuf = (k) => { if (f.buf[k] > 0) { f.buf[k] = 0; return true; } return false; };

    // 3v3 Instant Leader Switch (Q/E, 2P 7/9, GP Right Stick)
    if (battle.isTurns && battle.phase === 'fight' && (inp.swL || inp.swR)) {
      if (performLeaderSwitch(battle, f.slot, inp.swR ? 1 : -1, opp, { sfx, spawnVfxBurst, spawnParticles, spawnMangaSfx, WORLD_W, GROUND_Y }, false)) {
        applyPhysicsAndPlatforms(f);
        return;
      }
    }

    if (inp.assist && f.assistCd <= 0 && f.state !== 'knockdown' && f.state !== 'guardBreak') callAssist(f, opp);
    if (f.state === 'hurt' && inp.awakenTap && !f.awakened && f.hp < opp.hp && f.energy >= 100 && f.hp > 0) { triggerAwakening(f, opp, true); return; }
    if (f.state === 'hurt' && useBuf('dash') && f.subGauge >= 100 && f.hp > 0) { performSubstitution(f, opp, inp); return; }

    const isMeleeState = ['atk1','atk2','atk3','atk4','fwdAtk','upAtk','upAtk2','upAtk3','downAtk','downAtk2','downAtk3','airAtk','airAtk2','airAtk3'].includes(f.state);
    const isAirDownLandedHit = (f.state === 'airDownAtk' && onGround && f.hitConnected);
    const isSpecState = ['spec','upSpec','subSpec','airSpec'].includes(f.state);
    const canHitCancel = (isMeleeState && f.hitConnected) || isAirDownLandedHit;
    const canSuperCancel = (isSpecState && f.hitConnected);
    const isBaseCanAct = ['idle', 'walk', 'jump', 'fall', 'guard', 'charge'].includes(f.state);
    const canSubReact = !isBaseCanAct && ((f.subReactTimer || 0) > 0) && (isMeleeState || isSpecState);
    const canAct = isBaseCanAct || canSubReact;
    if (f.state === 'airDownAtk') {
      f.airDownHold = !onGround && !!inp.down;
    }
    // V13 Frame-1 instant turning whenever actionable (including A+J, A+U, A+I, A+K, A+S guard & anti-sub reaction!)
    if (canAct && dirInput !== 0) f.facing = dirInput;
    const moveSpd = f.def.speed * ((ROLE_META[f.def.role]||ROLE_META.ninjutsu).spdM) * (f.awakened ? 1.24 : 1.0) * (f.freezeTimer > 0 ? 0.35 : 1.0);
    // V12: holdingFwd is strictly relative to player's current facing (no auto-aim/auto-facing!)
    const holdingFwd = (dirInput !== 0 && dirInput === f.facing);

    const launchMove = (moveState, fallbackDur, fallbackRc, defaultVx, defaultVy) => {
      if (dirInput !== 0) f.facing = dirInput;
      const spec = (COMBO_MOD && COMBO_MOD.getComboMoveSpec) ? COMBO_MOD.getComboMoveSpec(f, moveState) : null;
      const dur = spec ? spec.dur : fallbackDur;
      startAttack(f, moveState, dur, 0);
      if (moveState === 'airDownAtk') f.airDownHold = !!inp.down;
      f.vx = f.facing * (spec ? spec.vx : defaultVx);
      if (moveState === 'airAtk') {
        // V12.3 Air hover cap: light upward stall (-1.5) at most ONCE per jump
        if (!f.airHoverUsed) {
          f.vy = Math.min(f.vy, V12_TUNING.AIR_HOVER_VY);
          f.airHoverUsed = true;
        }
      } else if (moveState === 'airAtk2' || moveState === 'airAtk3') {
        // airAtk2 neutral, airAtk3 obeys normal gravity (no infinite mid-air hover!)
        f.vy = Math.max(f.vy, 0);
      } else if (spec && spec.vy !== undefined && spec.vy !== 0) {
        f.vy = spec.vy;
      } else if (defaultVy !== null && defaultVy !== undefined) {
        f.vy = defaultVy;
      }
      if (spec && spec.invuln) f.invuln = Math.max(f.invuln, spec.invuln);
      sfx.play((spec && spec.swingSfx) ? spec.swingSfx : (moveState === 'atk1' ? 'swing' : 'slash'));
    };

    if (canAct || canHitCancel || canSuperCancel) {
      const sCost = 200, wCost = 150, nCost = 100;
      const supState = !onGround ? 'airSuper' : (inp.down ? 'downSuper' : (inp.up ? 'upSuper' : 'super'));
      const reqSupCost = supState === 'downSuper' ? sCost : (supState === 'upSuper' ? wCost : nCost);
      if (f.buf.sup > 0 && f.energy < reqSupCost) {
        // Insufficient chakra: clear buffer immediately so it never blocks spec/atk/move!
        f.buf.sup = 0; f.noChakraFlash = 10;
      }
      if (canAct && inp.awakenTap && !f.awakened && f.awakenGauge >= 100 && onGround) triggerAwakening(f, opp, false);
      else if (f.buf.sup > 0 && f.energy >= reqSupCost) {
        if (dirInput !== 0) f.facing = dirInput;
        const _airSupVx = (!onGround && holdingFwd) ? (f.facing * 5) : 0;
        if ((canHitCancel || canSuperCancel) && f.slot === 1) completeTut('cancel');
        useBuf('sup'); f.energy -= reqSupCost; f.supersUsed++;
        const supDur = supState === 'downSuper' ? 32 : (supState === 'upSuper' ? 30 : (supState === 'airSuper' ? 28 : (f.awakened ? 26 : 28)));
        startAttack(f, supState, supDur, 0);
        f.invuln = 0; f.vx = _airSupVx;
        if (!onGround) f.vy = Math.min(f.vy, supState === 'airSuper' ? 0.3 : 0.4);
        sfx.play((supState === 'downSuper' || f.awakened) ? 'awaken' : 'super');
        const hintMap = {
          airSuper: f.awakened ? '覺醒・空中 I 奧義！' : '空中 I 奧義',
          downSuper: f.awakened ? '覺醒・S+I 真奧義！' : 'S+I 同視窗真奧義！',
          upSuper: f.awakened ? '覺醒・W+I 對空奧義！' : 'W+I 對空奧義',
          super: f.awakened ? '覺醒・I 招牌奧義！' : 'I 招牌奧義'
        };
        setMoveHint(f, hintMap[supState] || 'I 招牌奧義');
        if (window.SUPER_FLASH) SUPER_FLASH(f, supState);
        const fbMove = supState === 'downSuper' ? (f.def.moves.si || f.def.moves.i)
          : (supState === 'upSuper' ? (f.def.moves.wi || f.def.moves.i)
          : (supState === 'airSuper' ? (f.def.moves.ai || (f.awakened ? f.def.moves.awkI : null) || f.def.moves.i)
          : (f.awakened ? (f.def.moves.awkI || f.def.moves.i) : f.def.moves.i)));
        const cutMove = f.awakened ? (v12GetMoveNameJP(f, supState) || fbMove) : fbMove;
        const cutSpeaker = f.awakened ? (f.def.awakenedName || f.def.name) : f.def.name;
        const cutCol = f.awakened ? (f.def.awakenColor || f.def.themeColor) : f.def.themeColor;
        triggerCutIn(f, cutMove, cutSpeaker, cutCol);
      }
      else if (!canSuperCancel && f.buf.spec > 0 && (onGround || !f.airComboUsed)) {
        if (dirInput !== 0) f.facing = dirInput;
        useBuf('spec');
        if (canHitCancel && f.slot === 1) completeTut('cancel');
        const col = f.awakened ? f.def.awakenColor : f.def.themeColor;
        if (!onGround) {
          startAttack(f, 'airSpec', 19, 0);
          v12PushMoveFeed(f, v12GetMoveNameJP(f, 'spec'), 'AIR U', col);
        } else if (inp.up) {
          startAttack(f, 'upSpec', 22, 0);
          v12PushMoveFeed(f, v12GetMoveNameJP(f, 'upSpec'), 'W+U', col);
        } else if (inp.down) {
          startAttack(f, 'subSpec', 22, 0);
          v12PushMoveFeed(f, v12GetMoveNameJP(f, 'subSpec'), 'S+U', col);
        } else {
          startAttack(f, 'spec', 20, 0); f.vx *= 0.45;
          v12PushMoveFeed(f, v12GetMoveNameJP(f, 'spec'), 'U', col);
        }
      }
      else if (canHitCancel && inp.down && onGround && !f.buf.atk && !f.buf.dash) {
        if (dirInput !== 0) f.facing = dirInput;
        f.state = 'guard'; f.stateTimer = 0; f.vx *= 0.65; f.subReactTimer = 0;
        f.comboLinkStep = 0; f.comboLinkTimer = 0; f.dirLinkState = ''; f.dirLinkTimer = 0;
      }
      else if (canHitCancel && f.buf.dash > 0 && f.dashCd <= 0 && (onGround || f.airDashesUsed < V12_TUNING.AIR_DASHES)) {
        useBuf('dash');
        if (f.slot === 1) completeTut('cancel');
        const dDir = dirInput || f.facing;
        if (performDash(f, dDir, !onGround)) {
          if (SILKY_MOD && SILKY_MOD.triggerDashCancelBurst) SILKY_MOD.triggerDashCancelBurst(battle, f, dDir, sfx);
        }
      }
      else if (((canHitCancel && ['upAtk','upAtk2','upAtk3'].includes(f.state)) || ((canHitCancel || canSuperCancel) && f.canJumpCancelOnHit)) && useBuf('jump') && f.jumpsLeft > 0) {
        f.vy = -f.def.jumpPower * 0.96; f.jumpsLeft--; f.state = 'jump'; f.canJumpCancelOnHit = false; f.visSx = 0.82; f.visSy = 1.24; sfx.play('jump');
      }
      else if (canHitCancel && ['fwdAtk','upAtk','upAtk2','downAtk','downAtk2','airAtk','airAtk2','airDownAtk'].includes(f.state) && useBuf('atk')) {
        if (f.slot === 1) completeTut('cancel');
        if (f.state === 'upAtk') {
          if (inp.down) launchMove('downAtk2', 16, 0, 9, 8);
          else launchMove('upAtk2', 16, 0, 5.2, -6.8);
        } else if (f.state === 'upAtk2') {
          if (inp.down) launchMove('airDownAtk', 20, 0, 7, 16);
          else launchMove('upAtk3', 20, 0, 6.5, -4.5);
        } else if (f.state === 'downAtk') {
          if (inp.up) launchMove('upAtk', 18, 0, 5.5, -8.6);
          else launchMove('downAtk2', 16, 0, 8.5, null);
        } else if (f.state === 'downAtk2') {
          if (inp.up) launchMove('upAtk', 18, 0, 5.5, -8.6);
          else launchMove('downAtk3', 22, 0, 10, null);
        } else if (f.state === 'airAtk') {
          if (inp.down) launchMove('airDownAtk', 20, 0, 6.5, 16.5);
          else launchMove('airAtk2', 15, 0, 5.5, 0);
        } else if (f.state === 'airAtk2') {
          if (inp.down) launchMove('airDownAtk', 20, 0, 6.5, 16.5);
          else launchMove('airAtk3', 20, 0, 7.5, 0);
        } else if (f.state === 'airDownAtk') {
          if (inp.up) launchMove('upAtk', 18, 0, 5.5, -8.6);
          else if (inp.down) launchMove('downAtk', 17, 0, 10.5, null);
          else { launchMove('atk1', 13, 0, 4.2, null); f.comboStep = 1; }
        } else if (f.state === 'fwdAtk') {
          if (inp.up) launchMove('upAtk', 18, 0, 5.5, -8.6);
          else if (inp.down) launchMove('downAtk', 17, 0, 10.5, null);
          else { launchMove('atk2', 14, 0, 6.5, null); f.comboStep = 2; }
        }
      }
      else if (canAct) {
        if (inp.awakenHold && onGround && !f.awakened && f.awakenGauge < 100) {
          const chgMult = (typeof getAwakenChargeMultiplier === 'function') ? getAwakenChargeMultiplier(f) : (f.hp < f.maxHp * 0.4 ? 1.75 : 1.0);
          f.state = 'charge'; f.vx *= 0.7; f.awakenGauge = Math.min(100, f.awakenGauge + 1.3 * chgMult); f.energy = Math.min(300, f.energy + 0.95 * V12_TUNING.REGEN_MULT);
          if (f.animTick % 8 === 0) { sfx.play('charge'); spawnParticles(f.x, f.y - 32, 3, f.def.awakenColor, 3, 4, -0.08, 16); }
          if (f.awakenGauge >= 100) triggerAwakening(f, opp, false);
        } else if (f.buf.dash > 0 && f.dashCd <= 0 && (onGround || f.airDashesUsed < V12_TUNING.AIR_DASHES)) {
          useBuf('dash'); f.subReactTimer = 0;
          performDash(f, dirInput || f.facing, !onGround);
        }
        else if (inp.down && f.onPlatform && useBuf('jump')) {
          f.dropThroughTimer = 14; f.onPlatform = false; f.y += 4; f.vy = 4.5; f.state = 'fall'; f.fastFall = false; f.subReactTimer = 0;
          f.comboLinkStep = 0; f.comboLinkTimer = 0; f.dirLinkState = ''; f.dirLinkTimer = 0;
          setMoveHint(f, 'S+K 穿過平台下跳');
        }
        else if (f.buf.atk > 0 && (onGround || (!f.airComboUsed && (f.airAtkCd || 0) <= 0))) {
          useBuf('atk');
          if (!onGround) {
            if (inp.up && f.dirLinkTimer > 0 && (f.dirLinkState === 'upAtk2' || f.dirLinkState === 'upAtk3')) {
              const nextUp = f.dirLinkState;
              f.dirLinkTimer = 0; f.dirLinkState = ''; f.comboLinkTimer = 0; f.comboLinkStep = 0;
              if (nextUp === 'upAtk2') { launchMove('upAtk2', 16, 0, 5.2, -6.8); setMoveHint(f, 'W+J 升龍 2段！'); }
              else { launchMove('upAtk3', 20, 0, 6.5, -4.5); setMoveHint(f, 'W+J 升龍終結！'); }
            } else if (inp.down) {
              f.comboLinkStep = 0; f.comboLinkTimer = 0; f.dirLinkState = ''; f.dirLinkTimer = 0;
              launchMove('airDownAtk', 20, 0, 6.5, 16.5); setMoveHint(f, '空中下+J 流星重砸！');
            } else {
              f.comboLinkStep = 0; f.comboLinkTimer = 0; f.dirLinkState = ''; f.dirLinkTimer = 0;
              launchMove('airAtk', 15, 0, 4.5, V12_TUNING.AIR_HOVER_VY); setMoveHint(f, '空中J 滯空三連斬！'); if (f.slot === 1) completeTut('launchAir');
            }
          } else if (inp.up) {
            if (f.dirLinkTimer > 0 && f.dirLinkState === 'upAtk2') {
              f.dirLinkTimer = 0; f.dirLinkState = ''; f.comboLinkTimer = 0; f.comboLinkStep = 0;
              launchMove('upAtk2', 16, 0, 5.2, -6.8); setMoveHint(f, 'W+J 升龍 2段！');
            } else if (f.dirLinkTimer > 0 && f.dirLinkState === 'upAtk3') {
              f.dirLinkTimer = 0; f.dirLinkState = ''; f.comboLinkTimer = 0; f.comboLinkStep = 0;
              launchMove('upAtk3', 20, 0, 6.5, -4.5); setMoveHint(f, 'W+J 升龍終結！');
            } else {
              f.dirLinkTimer = 0; f.dirLinkState = ''; f.comboLinkTimer = 0; f.comboLinkStep = 0;
              launchMove('upAtk', 20, 0, 4.8, -8.6); setMoveHint(f, 'W+J 升龍浮空挑飛！');
            }
          } else if (inp.down) {
            if (f.dirLinkTimer > 0 && f.dirLinkState === 'downAtk2') {
              f.dirLinkTimer = 0; f.dirLinkState = ''; f.comboLinkTimer = 0; f.comboLinkStep = 0;
              launchMove('downAtk2', 16, 0, 8.5, null); setMoveHint(f, 'S+J 下段 2段！');
            } else if (f.dirLinkTimer > 0 && f.dirLinkState === 'downAtk3') {
              f.dirLinkTimer = 0; f.dirLinkState = ''; f.comboLinkTimer = 0; f.comboLinkStep = 0;
              launchMove('downAtk3', 22, 0, 10, null); setMoveHint(f, 'S+J 下段終結！');
            } else {
              f.dirLinkTimer = 0; f.dirLinkState = ''; f.comboLinkTimer = 0; f.comboLinkStep = 0;
              launchMove('downAtk', 18, 0, 10.5, null); setMoveHint(f, 'S+J 下段破防連段！'); if (f.slot === 1) completeTut('sweep');
            }
          } else if (holdingFwd) {
            f.comboLinkStep = 0; f.comboLinkTimer = 0; f.dirLinkState = ''; f.dirLinkTimer = 0;
            launchMove('fwdAtk', 19, 0, 15.5, null); f.invuln = Math.max(f.invuln, 6); setMoveHint(f, '前+J 突進斬！'); if (f.slot === 1) completeTut('fwd');
          } else {
            if (f.comboLinkTimer > 0 && f.comboLinkStep === 1) {
              f.comboLinkTimer = 0; f.comboLinkStep = 0; f.dirLinkTimer = 0; f.dirLinkState = '';
              launchMove('atk2', 14, 0, 6.5, null); f.comboStep = 2; setMoveHint(f, 'J 專屬連擊 2段');
            } else if (f.comboLinkTimer > 0 && f.comboLinkStep === 2) {
              f.comboLinkTimer = 0; f.comboLinkStep = 0; f.dirLinkTimer = 0; f.dirLinkState = '';
              launchMove('atk3', 15, 0, 7.5, null); f.comboStep = 3; setMoveHint(f, 'J 專屬連擊 3段');
            } else if (f.comboLinkTimer > 0 && f.comboLinkStep === 3) {
              f.comboLinkTimer = 0; f.comboLinkStep = 0; f.dirLinkTimer = 0; f.dirLinkState = '';
              launchMove('atk4', 20, 0, 10.5, null); f.comboStep = 4; setMoveHint(f, 'J 專屬連擊 4段終結！'); if (f.slot === 1) completeTut('combo4');
            } else {
              f.comboLinkTimer = 0; f.comboLinkStep = 0; f.dirLinkTimer = 0; f.dirLinkState = '';
              launchMove('atk1', 13, 0, 4.2, null); f.comboStep = 1; setMoveHint(f, 'J 專屬連擊 1段');
            }
          }
        } else if (useBuf('jump') && (f.jumpsLeft > 0 || f.coyoteTimer > 0)) {
          f.vy = -f.def.jumpPower; if (f.coyoteTimer > 0 && !onGround) { f.coyoteTimer = 0; f.jumpsLeft = Math.max(1, f.jumpsLeft - 1); } else f.jumpsLeft--;
          f.onPlatform = false; f.state = 'jump'; f.fastFall = false; f.subReactTimer = 0; f.visSx = 0.8; f.visSy = 1.26;
          f.comboLinkStep = 0; f.comboLinkTimer = 0; f.dirLinkState = ''; f.dirLinkTimer = 0;
          if (f.jumpsLeft === 0) f.visRot = f.facing * 0.55;
          sfx.play('jump'); spawnParticles(f.x, f.y, 7, '#cbd5e1', 3.5, 3.5, 0.1, 14);
        } else if (inp.down && onGround) {
          f.state = 'guard'; f.stateTimer = 0; f.vx *= 0.65; f.subReactTimer = 0;
          f.comboLinkStep = 0; f.comboLinkTimer = 0; f.dirLinkState = ''; f.dirLinkTimer = 0;
          if (f.slot === 1) { setMoveHint(f, 'S 防禦盾（前7幀完美格擋彈反！）'); completeTut('guard'); }
        } else if (isBaseCanAct) {
          const fric = (battle.stage.friction && onGround) ? battle.stage.friction : (onGround ? 0.72 : 0.93);
          if (dirInput !== 0) {
            const accel = onGround ? ((f.vx * dirInput < 0) ? 0.60 : 0.42) : 0.25;
            f.vx += (dirInput * moveSpd - f.vx) * accel;
            f.facing = dirInput;
            if (onGround) {
              f.state = 'walk';
              f.comboLinkStep = 0; f.comboLinkTimer = 0; f.dirLinkState = ''; f.dirLinkTimer = 0;
              if (f.animTick % 9 === 0) spawnParticles(f.x - dirInput * 12, f.y, 2, '#cbd5e1', 1.8, 3, 0.05, 12);
            }
          }
          else { f.vx *= fric; if (Math.abs(f.vx) < 0.18) f.vx = 0; if (onGround) f.state = 'idle'; }
          // V12 Fast-fall: in air, pressing S (2P Down) alone after short buffer or past apex
          if (!onGround) {
            if (inp.down && !inp.atk && !inp.spec && !inp.sup && !inp.jump && !inp.dash && f.dropThroughTimer <= 0 && (f.airTime >= V12_TUNING.FASTFALL_MIN_AIR || f.vy > 0)) {
              if (!f.fastFall) {
                f.fastFall = true;
                f.visSx = 0.84; f.visSy = 1.22;
                spawnParticles(f.x, f.y - 36, 5, '#e2e8f0', 2.5, 3, -0.05, 12);
                if (window.SFX_V12 && typeof SFX_V12.play === 'function') { try { SFX_V12.play('fastfall'); } catch (e) {} }
              }
              f.vy = Math.max(f.vy, V12_TUNING.FASTFALL_VY);
            }
            f.state = f.vy < 0 ? 'jump' : 'fall';
          }
        }
      }
    }
    if (!isBaseCanAct && !['idle', 'walk', 'jump', 'fall', 'guard', 'charge'].includes(f.state)) {
      f.stateTimer--;
      // V12.2 Whiff Recovery Rule: combo step transitions require f.hitConnected (hit OR blocked)!
      if (f.hitConnected) {
        if (f.state === 'atk1' && f.stateTimer <= 8 && f.stateTimer > 0 && useBuf('atk')) {
          if (inp.up) launchMove('upAtk', 18, 0, 5, -8.6);
          else if (inp.down) launchMove('downAtk', 17, 0, 10.5, null);
          else if (holdingFwd) launchMove('fwdAtk', 17, 0, 15, null);
          else { launchMove('atk2', 14, 0, 6.5, null); f.comboStep = 2; }
        } else if (f.state === 'atk2' && f.stateTimer <= 9 && f.stateTimer > 0 && useBuf('atk')) {
          if (inp.up) launchMove('upAtk', 18, 0, 5, -8.6);
          else if (inp.down) launchMove('downAtk', 17, 0, 10.5, null);
          else if (holdingFwd) launchMove('fwdAtk', 17, 0, 15, null);
          else { launchMove('atk3', 15, 0, 7.5, null); f.comboStep = 3; }
        } else if (f.state === 'atk3' && f.stateTimer <= 10 && f.stateTimer > 0 && useBuf('atk')) {
          if (inp.up) launchMove('upAtk', 18, 0, 5, -8.6);
          else if (inp.down) launchMove('downAtk', 17, 0, 10.5, null);
          else { launchMove('atk4', 20, 0, 10.5, null); f.comboStep = 4; if (f.slot === 1) completeTut('combo4'); }
        } else if (f.state === 'upAtk' && f.stateTimer <= 9 && f.stateTimer > 0 && useBuf('atk')) {
          if (inp.down) launchMove('downAtk2', 16, 0, 8, 8); else launchMove('upAtk2', 16, 0, 5.2, -6.8);
        } else if (f.state === 'upAtk2' && f.stateTimer <= 8 && f.stateTimer > 0 && useBuf('atk')) {
          if (inp.down) launchMove('airDownAtk', 20, 0, 7, 16); else launchMove('upAtk3', 20, 0, 6.5, -4.5);
        } else if (f.state === 'downAtk' && f.stateTimer <= 9 && f.stateTimer > 0 && useBuf('atk')) {
          if (inp.up) launchMove('upAtk', 18, 0, 5.5, -8.6); else launchMove('downAtk2', 16, 0, 8.5, null);
        } else if (f.state === 'downAtk2' && f.stateTimer <= 8 && f.stateTimer > 0 && useBuf('atk')) {
          if (inp.up) launchMove('upAtk', 18, 0, 5.5, -8.6); else launchMove('downAtk3', 22, 0, 10, null);
        } else if (f.state === 'airAtk' && f.stateTimer <= 8 && f.stateTimer > 0 && useBuf('atk')) {
          if (inp.down) launchMove('airDownAtk', 20, 0, 6.5, 16.5); else launchMove('airAtk2', 15, 0, 5.5, -3.4);
        } else if (f.state === 'airAtk2' && f.stateTimer <= 8 && f.stateTimer > 0 && useBuf('atk')) {
          if (inp.down) launchMove('airDownAtk', 20, 0, 6.5, 16.5); else launchMove('airAtk3', 20, 0, 7.5, -1.5);
        }
      }

      // Data-driven melee hitboxes + multi-hit + hitbox-exact Weapon Arcs + Character Combo Hooks!
      const isMeleeHitState = ['atk1','atk2','atk3','atk4','fwdAtk','upAtk','upAtk2','upAtk3','downAtk','downAtk2','downAtk3','airAtk','airAtk2','airAtk3','airDownAtk'].includes(f.state);
      if (isMeleeHitState) {
        const spec = (COMBO_MOD && COMBO_MOD.getComboMoveSpec) ? COMBO_MOD.getComboMoveSpec(f, f.state) : null;
        const elapsed = Math.max(0, f.stateDur - f.stateTimer);
        const hitFrames = (spec && Array.isArray(spec.hitFrames) && spec.hitFrames.length) ? spec.hitFrames : [Math.max(3, Math.floor(f.stateDur * 0.36))];
        const airDownOnSurface = (f.state === 'airDownAtk' && (f.y >= GROUND_Y - 6 || f.onPlatform));
        const forceSlam = airDownOnSurface && !f.airDownLanded && !f.hitConnected;
        if (airDownOnSurface && !f.airDownLanded) {
          f.airDownLanded = true;
          f.airDownHold = false;
          if (f.hitConnected) {
            spawnGroundCrack(f.x + f.facing * 32, f.y, 145, f.awakened ? f.def.awakenColor : f.def.themeColor);
          }
        }
        for (let hi = 0; hi < hitFrames.length; hi++) {
          const hf = hitFrames[hi];
          if ((elapsed === hf && !f.multiHitDone[hi]) || (forceSlam && hi === 0)) {
            f.multiHitDone[hi] = true;
            f.hitChecked = true;
            const reachObj = (SILKY_MOD && SILKY_MOD.getFighterReach) ? SILKY_MOD.getFighterReach(f, f.state) : { rx: (spec ? spec.reach : 100), ry: (spec ? spec.hitH : 82) };
            const rx = Math.round(reachObj.rx || (spec ? spec.reach : 100));
            const ry = Math.round(reachObj.ry || (spec ? spec.hitH : 82));
            const perHitDmg = Math.max(12, Math.round((spec ? spec.dmg : 42) / hitFrames.length));
            const isFinisher = (hi === hitFrames.length - 1);
            const isAirDown = (f.state === 'airDownAtk');
            const heavy = isFinisher && !!(spec ? spec.heavy : ['atk4','fwdAtk','upAtk3','downAtk3','airAtk3','airDownAtk'].includes(f.state));
            const isComboEnder = isFinisher && ['atk4','upAtk3','downAtk3','airAtk3'].includes(f.state);
            const downwardKnockdown = isFinisher && (f.state === 'airAtk3');
            const meleeHitstun = isAirDown ? Math.max(30, v12GetMeleeHitstun(f.state, spec ? spec.hitstun : 30)) : v12GetMeleeHitstun(f.state, spec ? spec.hitstun : 22);
            const hitKbX = isAirDown ? 3.8 : (isFinisher ? (spec ? spec.kbX : 7) : 2.2);
            const hitKbY = isAirDown ? -7.2 : (isFinisher ? (spec ? spec.kbY : -4) : -1.8);
            f.visOx = f.facing * (heavy ? 22 : 12);
            if (hi === 0 && SILKY_MOD && SILKY_MOD.spawnWeaponArc) SILKY_MOD.spawnWeaponArc(battle, f, f.state, rx, ry);
            if (spec && spec.vfxSheet) {
              spawnVfxBurst(spec.vfxSheet, spec.vfxCell || 0, f.x + f.facing * (rx * 0.52), f.y - 46, Math.round(rx * 1.15), heavy ? 14 : 10, { flipX: f.facing < 0, rot: spec.vfxRot || 0 });
            }
            if ((heavy && ['atk4','downAtk','downAtk3'].includes(f.state)) || (isAirDown && (airDownOnSurface || heavy))) {
              spawnGroundCrack(f.x + f.facing * (rx * 0.45), f.y, Math.min(185, rx + 24), f.awakened ? f.def.awakenColor : f.def.themeColor);
            }
            if (hi === 0 && COMBO_MOD && COMBO_MOD.executeSpecialComboHook) {
              COMBO_MOD.executeSpecialComboHook(f, opp, f.state, { battle, sfx, spawnVfxBurst, spawnGroundCrack, spawnParticles, spawnMangaSfx, checkMeleeHit, applyHit, WORLD_W, GROUND_Y });
            }
            checkMeleeHit(f, opp, rx, ry, perHitDmg,
              hitKbX,
              hitKbY,
              meleeHitstun, heavy, {
                isComboEnder,
                downwardKnockdown,
                guardBreak: !!(spec && spec.guardBreak),
                drainChakra: (spec && spec.drainChakra) ? spec.drainChakra : 0,
                burn: (spec && spec.burn) ? spec.burn : 0,
                freeze: (spec && spec.freeze) ? spec.freeze : 0,
                sfx: spec ? spec.hitSfx : undefined,
                manga: isFinisher && spec ? spec.manga : undefined
              });
          }
        }
      } else if (!f.hitChecked) {
        // V12: Robust threshold crossing (<= instead of ===) so specials & supers NEVER get stuck!
        if (f.state === 'spec' && f.stateTimer <= 14) { f.hitChecked = true; fireSpecial(f, opp, 'neutral'); }
        else if (f.state === 'upSpec' && f.stateTimer <= 15) { f.hitChecked = true; fireSpecial(f, opp, 'up'); }
        else if (f.state === 'subSpec' && f.stateTimer <= 16) { f.hitChecked = true; fireSpecial(f, opp, 'down'); }
        else if (f.state === 'airSpec' && f.stateTimer <= 12) { f.hitChecked = true; fireSpecial(f, opp, 'air'); }
        else if (f.state === 'super' && f.stateTimer <= Math.min(22, Math.floor(f.stateDur * 0.72))) { f.hitChecked = true; fireSuper(f, opp, 'neutral'); }
        else if (f.state === 'upSuper' && f.stateTimer <= 22) { f.hitChecked = true; fireSuper(f, opp, 'up'); }
        else if (f.state === 'downSuper' && f.stateTimer <= 24) { f.hitChecked = true; fireSuper(f, opp, 'down'); }
        else if (f.state === 'airSuper' && f.stateTimer <= 20) { f.hitChecked = true; fireSuper(f, opp, 'air'); }
      }
      if (f.state === 'dash') { f.vx *= V12_TUNING.DASH_DECAY; if (f.airDash) f.vy = 0; }
      else if (f.state === 'fwdAtk') f.vx *= 0.91;
      else if (f.state === 'hurt') f.vx *= onGround ? 0.84 : 0.97;
      else if (f.state === 'knockdown') f.vx *= onGround ? 0.76 : 0.94;
      else if (f.moveDrag > 0 && ((f.dashMomentumTimer || 0) > 0 || ['spec','upSpec','subSpec','airSpec','super','upSuper','downSuper','airSuper'].includes(f.state))) {
        f.vx *= f.moveDrag;
      }
      else if (f.state === 'airSuper') f.vx *= 0.93;
      else if (f.state !== 'super' && f.state !== 'upSuper' && f.state !== 'downSuper') f.vx *= 0.82;
      else f.vx *= 0.92;
      if (!onGround && !f.hitChecked && (f.state === 'super' || f.state === 'upSuper' || f.state === 'downSuper' || f.state === 'airSuper')) {
        f.vy = Math.min(f.vy, f.state === 'airSuper' ? 0.3 : 0.4);
      }
      if (f.state === 'hurt' && f.pendingKnockdown && onGround && f.vy > 3.5) {
        f.state = 'knockdown';
        f.stateTimer = 30;
        f.stateDur = 30;
        f.pendingKnockdown = false;
        f.vx *= 0.65;
        f.vy = 0;
        f.comboTaken = 0;
        f.hurtGraceTimer = 0;
      } else if (f.stateTimer <= 0) {
        if ((isMeleeHitState || isSpecState) && !f.hitConnected && !f.whiffPenaltyApplied) {
          // V12.2 Whiff Recovery Penalty: +5 extra recovery frames on whiffed melee/specials!
          f.whiffPenaltyApplied = true;
          f.stateTimer = V12_TUNING.WHIFF_RECOVERY_EXTRA;
          f.stateDur += V12_TUNING.WHIFF_RECOVERY_EXTRA;
        } else if (f.state === 'hurt' && f.pendingKnockdown) {
          f.state = 'knockdown';
          f.stateTimer = 30;
          f.stateDur = 30;
          f.pendingKnockdown = false;
          f.vx *= 0.65;
          f.comboTaken = 0;
          f.hurtGraceTimer = 0;
        } else if (f.state === 'knockdown' && f.hp <= 0) {
          f.stateTimer = 0;
        } else {
          if (['airAtk','airAtk2','airAtk3','airDownAtk','airSpec'].includes(f.state) && !onGround) {
            f.airComboUsed = true;
            if (f.state === 'airAtk' || f.state === 'airAtk2') f.airAtkCd = V12_TUNING.AIR_ATK_CD;
          }
          if (f.state === 'knockdown') {
            f.invuln = V12_TUNING.WAKEUP_INVULN_FRAMES;
            f.comboTaken = 0;
            f.hurtGraceTimer = 0;
            f.pendingKnockdown = false;
          }
          if (f.state === 'dash') f.airDash = false;
          f.moveDrag = 0;
          f.dashMomentumTimer = 0;
          f.airDownHold = false;
          f.airDownLanded = false;
          // Post-recovery combo link memory for shadowboxing/whiff chains (!f.hitConnected)
          // (only after full recovery/whiff penalty finishes -> preserves V12.2 whiff rule & hit-reset anti-infinite behavior!)
          if (!f.hitConnected && (f.state === 'atk1' || f.state === 'fwdAtk')) { f.comboLinkStep = 1; f.comboLinkTimer = 26; f.dirLinkState = ''; f.dirLinkTimer = 0; }
          else if (!f.hitConnected && f.state === 'atk2') { f.comboLinkStep = 2; f.comboLinkTimer = 26; f.dirLinkState = ''; f.dirLinkTimer = 0; }
          else if (!f.hitConnected && f.state === 'atk3') { f.comboLinkStep = 3; f.comboLinkTimer = 26; f.dirLinkState = ''; f.dirLinkTimer = 0; }
          else if (!f.hitConnected && f.state === 'upAtk') { f.dirLinkState = 'upAtk2'; f.dirLinkTimer = 24; f.comboLinkStep = 0; f.comboLinkTimer = 0; }
          else if (!f.hitConnected && f.state === 'upAtk2') { f.dirLinkState = 'upAtk3'; f.dirLinkTimer = 24; f.comboLinkStep = 0; f.comboLinkTimer = 0; }
          else if (!f.hitConnected && f.state === 'downAtk') { f.dirLinkState = 'downAtk2'; f.dirLinkTimer = 24; f.comboLinkStep = 0; f.comboLinkTimer = 0; }
          else if (!f.hitConnected && f.state === 'downAtk2') { f.dirLinkState = 'downAtk3'; f.dirLinkTimer = 24; f.comboLinkStep = 0; f.comboLinkTimer = 0; }
          else { f.comboLinkStep = 0; f.comboLinkTimer = 0; f.dirLinkState = ''; f.dirLinkTimer = 0; }
          f.state = onGround ? 'idle' : 'fall';
        }
      }
    }
    applyPhysicsAndPlatforms(f);
  }
"""
    html = replace_block(html, '  function updateFighter(f, opp) {', '  function applyPhysicsAndPlatforms(f) {', new_update_fighter, 'updateFighter')

    # -------------------------------------------------------------------------
    # 15. UPGRADE applyPhysicsAndPlatforms (skip broken pillars + airDownHold drop-through),
    #     updateAssists (3v3 bench + bond ult), updateProjectiles (custom motion + beams + grav + sky-drops + clashes + isUlt),
    #     explodeProjectile (isUlt)
    # -------------------------------------------------------------------------
    html = must_replace(
        html,
        "      for (const pl of battle.stage.platforms) {\n        if (f.x >= pl.x - 16 && f.x <= pl.x + pl.w + 16 && f.prevY <= pl.y + 8 && f.y >= pl.y) {",
        "      for (const pl of battle.stage.platforms) {\n        if (pl.broken || pl.x < -500) continue;\n        if (f.state === 'airDownAtk' && f.airDownHold) continue;\n        if (f.x >= pl.x - 16 && f.x <= pl.x + pl.w + 16 && f.prevY <= pl.y + 8 && f.y >= pl.y) {",
        'applyPhysicsAndPlatforms skip broken pillars & airDownHold'
    )
    html = must_replace(
        html,
        "        else if (a.def.id === 'orochimaru') battle.projectiles.push({ owner:a.owner, kind:'pillar', x:opp.x, y:opp.y-56, vx:0, vy:0, w:90, h:125, dmg:58, kbX:2, kbY:-4, hitstun:36, color:'#9333ea', life:28, pierce:true, freeze:85, burn:90 });\n      }",
        """        else if (a.def.id === 'orochimaru') battle.projectiles.push({ owner:a.owner, kind:'pillar', x:opp.x, y:opp.y-56, vx:0, vy:0, w:90, h:125, dmg:58, kbX:2, kbY:-4, hitstun:36, color:'#9333ea', life:28, pierce:true, freeze:85, burn:90 });
        else {
          // 3v3 Benched Teammate / Team Bond Synchronized Ultimate Assist!
          const dmgV = a.isBondUlt ? 68 : 58;
          battle.projectiles.push({ owner:a.owner, kind: a.isBondUlt ? 'rasengan' : 'fireball', charId:a.def.id, x:a.x+a.facing*48, y:a.y-50, vx:a.facing*14, vy:0, w:a.isBondUlt?96:72, h:a.isBondUlt?96:64, dmg:dmgV, kbX:11, kbY:-7, hitstun:30, color:a.def.color, life:52, heavy:true, isUlt:!!a.isBondUlt });
        }
      }""",
        'updateAssists 3v3 bench & bond ult'
    )

    new_update_projectiles = """  function updateProjectiles() {
    for (let i = battle.projectiles.length - 1; i >= 0; i--) {
      const p = battle.projectiles[i]; p.life--;
      if (p.telegraph && p.telegraph > 0) {
        p.telegraph--;
        if (p.life <= 0) battle.projectiles.splice(i, 1);
        continue;
      }
      const atk = p.owner === 1 ? battle.p1 : battle.p2, def = p.owner === 1 ? battle.p2 : battle.p1;
      const cm = (typeof updateCustomProjectileMotion === 'function') ? updateCustomProjectileMotion(p, atk, def) : null;
      if (cm && cm.skipHit) {
        if (p.life <= 0) battle.projectiles.splice(i, 1);
        continue;
      }
      if (!(cm && cm.handledPos)) {
        if (p.followOwner) {
          p.x = p.followOwner.x + p.followOwner.facing * (p.offsetX || 0);
          p.y = p.followOwner.y + (p.offsetY || 0);
        } else {
          p.x += (p.vx || 0);
          p.y += (p.vy || 0);
          const g = p.gravity || p.grav || 0;
          if (g) p.vy = (p.vy || 0) + g;
          if (p.bounce && p.y >= GROUND_Y - (p.h || 60) * 0.35 && p.vy > 0) {
            p.y = GROUND_Y - (p.h || 60) * 0.35;
            p.vy = -Math.max(6.5, Math.abs(p.vy) * 0.78);
            battle.shake = Math.max(battle.shake, 7);
            spawnGroundCrack(p.x, GROUND_Y, 95, p.color);
            sfx.play('boulder_roll');
          }
        }
      }
      if (p.hitTick > 0) p.hitTick--;
      if (p.life % 2 === 0 && p.kind !== 'vanishRasengan') battle.particles.push({ x: p.x + (Math.random() - 0.5) * p.w * 0.4, y: p.y + (Math.random() - 0.5) * p.h * 0.4, vx: -(p.vx || 0) * 0.14 + (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5, color: p.color, size: 3.5 + Math.random() * 3.5, gravity: 0, life: 14, maxLife: 14, kind: 'spark' });
      const hit = Math.abs(def.x - p.x) < (p.w * 0.5 + def.w * 0.48) && Math.abs((def.y - 46) - p.y) < (p.h * 0.5 + def.h * 0.48);
      if (hit && (!p.hasHit || (p.multiHitCd && !p.hitTick))) {
        p.hasHit = true; if (p.multiHitCd) p.hitTick = p.multiHitCd;
        const hd = p.multiHitCd ? Math.round(p.dmg * 0.34) : p.dmg;
        const dir = p.dir || (p.vx !== 0 ? Math.sign(p.vx) : (def.x >= atk.x ? 1 : -1));
        applyHit(atk, def, hd, p.kbX, p.kbY, p.hitstun, { heavy: !!p.heavy, heavyEnder: !!(p.heavy && !p.multiHitCd), dir, color: p.color, chip: true, unblockable: !!p.unblockable, guardBreak: !!p.guardBreak, freeze: p.freeze || 0, burn: p.burn || 0, drainChakra: p.drainChakra || 0, isUlt: !!p.isUlt, multiHitUlt: !!(p.isUlt && p.multiHitCd) });
        if (p.explodeRadius) { explodeProjectile(p, atk, def, false); p.life = 0; } else if (!p.pierce) p.life = 0;
      }
      if (p.y >= GROUND_Y && p.life > 0 && !p.followOwner && !p.bounce) {
        if (p.explodeRadius) {
          explodeProjectile(p, atk, def, true);
          p.life = 0;
        } else if ((p.vy || 0) > 0) {
          spawnParticles(p.x, GROUND_Y - 4, 10, p.color || '#fde047', 4.5, 4, 0.08, 16);
          p.life = 0;
        }
      }
      const halfW = (p.w || 0) * 0.5;
      if (p.life <= 0 || (p.x + halfW) < -220 || (p.x - halfW) > WORLD_W + 220 || p.y > GROUND_Y + 140) battle.projectiles.splice(i, 1);
    }
    // Storm 3 Projectile / Beam Clash!
    if (typeof resolveProjectileClashes === 'function') resolveProjectileClashes(battle);
  }
  function explodeProjectile(p, atk, def, splash) {
    battle.shake = Math.max(battle.shake, 18); battle.flashAlpha = 0.45; battle.flashColor = p.color; sfx.play('explode');
    spawnGroundCrack(p.x, GROUND_Y, Math.max(130, p.explodeRadius), p.color);
    if (p.kind === 'shuriken') {
      battle.projectiles.push({ owner:p.owner, kind:'rasenDome', isUlt:!!p.isUlt, x:p.x, y:Math.min(GROUND_Y-60, p.y), vx:0, vy:0, w:230, h:230, dmg:95, kbX:6, kbY:-10, hitstun:36, color:'#7dd3fc', life:38, maxLife:38, pierce:true, heavy:true, multiHitCd:8 });
    } else {
      spawnVfxBurst('fire', 2, p.x, Math.min(GROUND_Y - 24, p.y), Math.max(150, p.explodeRadius * 1.25), 24);
    }
    spawnVfxBurst('impact_storm', 0, p.x, Math.min(GROUND_Y - 12, p.y), Math.max(135, p.explodeRadius), 16);
    spawnParticles(p.x, Math.min(GROUND_Y, p.y), 34, p.color, 10, 6, 0.06, 30);
    if (splash && Math.hypot(def.x - p.x, (def.y - 46) - Math.min(GROUND_Y, p.y)) <= p.explodeRadius) applyHit(atk, def, p.dmg, p.kbX, p.kbY, p.hitstun, { heavy: true, heavyEnder: true, hardKnockdown: !!p.isUlt, color: p.color, unblockable: !!p.unblockable, isUlt: !!p.isUlt });
  }
"""
    html = replace_block(html, '  function updateProjectiles() {', '  function updateParticles() {', new_update_projectiles, 'updateProjectiles + explodeProjectile isUlt fix')
    html = must_replace(
        html,
        "applyHit(atk, def, dmg, kbX, kbY, hs, { heavy, knockdown: heavy && kbX > 10, ...extra });",
        "applyHit(atk, def, dmg, kbX, kbY, hs, { heavy, heavyEnder: ['atk4','upAtk3','downAtk3','airAtk3'].includes(atk.state), ...extra });",
        'v12.7 checkMeleeHit no instant knockdown on single heavy'
    )

    # -------------------------------------------------------------------------
    # 16. DELETE LEGACY renderAnimeCinematic COMPLETELY! + V12 CAMERA & POSE HOOKS
    # -------------------------------------------------------------------------
    html = replace_block(html, '  function renderAnimeCinematic(c) {', '  function getSpritePoseIndex(f) {', '', 'delete renderAnimeCinematic')
    html = must_replace(
        html,
        "  function updateCamera() {\n    const midX =",
        "  function updateCamera() {\n    if (v12VictoryCamera()) return;\n    const midX =",
        'updateCamera victory hook'
    )
    html = must_replace(
        html,
        "      case 'super': case 'upSuper': case 'downSuper':",
        "      case 'super': case 'upSuper': case 'downSuper': case 'airSuper':",
        'getSpritePoseIndex airSuper'
    )
    html = must_replace(
        html,
        "      case 'hurt': case 'knockdown': case 'tired': return 7;",
        "      case 'victory': return 6;\n      case 'hurt': case 'knockdown': case 'guardBreak': return 7;",
        'getSpritePoseIndex guardBreak/victory'
    )

    # -------------------------------------------------------------------------
    # 17. UPGRADE drawRealSprite (DYNAMIC 768x96 + 400x44 MIXED ENGINE + AWAKENING SPRITE SWAP
    #     + SUPPRESS COLOR-DESTROYING FILTER! + REMOVE BLUE GUARD ARC), drawAssistEntity,
    #     drawProjectiles (clone), drawStagePlatformsAndGimmicks, drawHD2DStage,
    #     drawHUDPortrait (SWAP ON AWAKEN!), drawHUD, renderBattle!
    # -------------------------------------------------------------------------
    html = must_replace(
        html,
        "  function drawRealSprite(c, f, x, y, facing, poseIdx, animTick, awakened, alpha = 1, isReflection = false) {\n    const sheet = IMG_SPRITES[f.def.id]; if (!sheet || !sheet.complete) return;",
        "  function drawRealSprite(c, f, x, y, facing, poseIdx, animTick, awakened, alpha = 1, isReflection = false) {\n    const activeId = (awakened && f.def.awakenSpriteId && IMG_SPRITES[f.def.awakenSpriteId]) ? f.def.awakenSpriteId : f.def.id;\n    const sheet = IMG_SPRITES[activeId] || IMG_SPRITES[f.def.id]; if (!sheet || !sheet.complete) return;",
        'drawRealSprite awakenSpriteId swap'
    )
    html = must_replace(
        html,
        "      if (alpha === 1) {\n        const groundRef = f.onPlatform ? y : GROUND_Y;",
        "      if (alpha === 1 && !f._v12NoShadow) {\n        const groundRef = f.onPlatform ? y : GROUND_Y;",
        'drawRealSprite skip duplicate shadow'
    )
    html = must_replace(
        html,
        "    if (!isReflection && f.state === 'guard') { c.strokeStyle = '#60a5fa'; c.fillStyle = 'rgba(59,130,246,0.22)'; c.lineWidth = 3; c.beginPath(); c.arc(22, -48, 42, -1.1, 1.1); c.stroke(); c.fill(); }",
        "    // V12: blue guard arc removed; shield flash rendered by v12DrawShield only on successful block",
        'drawRealSprite remove blue guard arc'
    )
    html = must_replace(
        html,
        "    const dw = 158, dh = 139;",
        "    const { fw, fh } = getSpriteFrameDims(sheet);\n    const targetH = 139, aspect = fw / fh, dw = Math.round(targetH * aspect), dh = targetH;",
        'drawRealSprite dynamic 768x96 + 400x44 frame dims'
    )
    html = must_replace(
        html,
        "    if (!isReflection && f.state === 'hurt' && f.stateTimer % 4 < 2) c.filter = 'brightness(2.2)';\n    else if (!isReflection && awakened) c.filter = awkSpriteFilter;",
        "    const suppressAwkFilter = !!(SILKY_MOD && SILKY_MOD.shouldSuppressAwakenColorFilter && SILKY_MOD.shouldSuppressAwakenColorFilter(f, IMG_SPRITES));\n    if (!isReflection && f.state === 'hurt' && f.stateTimer % 4 < 2) c.filter = 'brightness(2.2)';\n    else if (!isReflection && awakened) c.filter = suppressAwkFilter ? `drop-shadow(0 0 11px ${f.def.awakenColor}) brightness(1.08)` : awkSpriteFilter;",
        'drawRealSprite suppressAwkFilter'
    )
    html = must_replace(
        html,
        "      c.drawImage(sheet, f.ghostPose * CELL_W, 0, CELL_W, CELL_H, -dw * 0.5, -dh + 6, dw, dh);",
        "      c.drawImage(sheet, f.ghostPose * fw, 0, fw, fh, -dw * 0.5, -dh + 6, dw, dh);",
        'drawRealSprite ghost dynamic frame slice'
    )
    html = must_replace(
        html,
        "    c.drawImage(sheet, poseIdx * CELL_W, 0, CELL_W, CELL_H, -dw * 0.5, -dh + 6, dw, dh);",
        "    c.drawImage(sheet, poseIdx * fw, 0, fw, fh, -dw * 0.5, -dh + 6, dw, dh);",
        'drawRealSprite main dynamic frame slice'
    )
    html = must_replace(
        html,
        "  function drawStagePlatformsAndGimmicks(c, stage, tick) {\n    if (stage.platforms) {",
        "  function drawStagePlatformsAndGimmicks(c, stage, tick) {\n    if (typeof drawNewStagePlatforms === 'function' && NEW_STAGE_GIMMICKS && NEW_STAGE_GIMMICKS.has(stage.gimmick)) {\n      drawNewStagePlatforms(c, stage, tick, battle);\n      return;\n    }\n    if (stage.platforms) {",
        'drawStagePlatformsAndGimmicks hook'
    )
    html = must_replace(
        html,
        "    if (im && im.complete) c.drawImage(im, 0, 0, im.width, im.height, 0, -24, WORLD_W, 568);\n    else { c.fillStyle = '#0f172a'; c.fillRect(0, 0, WORLD_W, 540); }",
        "    if (im && im.complete) c.drawImage(im, 0, 0, im.width, im.height, 0, -24, WORLD_W, 568);\n    else { c.fillStyle = '#0f172a'; c.fillRect(0, 0, WORLD_W, 540); }\n    if (typeof drawHD2DStageAtmosphere === 'function') drawHD2DStageAtmosphere(c, stage, tick, battle ? battle.camX : WORLD_W * 0.5);",
        'drawHD2DStage atmosphere hook'
    )
    html = must_replace(
        html,
        "      c.drawImage(sh, (a.fired ? 6 : 0) * CELL_W, 0, CELL_W, CELL_H, -CELL_W * 1.15, -CELL_H * 2.3 + 4, CELL_W * 2.3, CELL_H * 2.3);",
        "      const { fw, fh } = getSpriteFrameDims(sh);\n      const ah = 102, aw = Math.round(ah * (fw / fh));\n      c.drawImage(sh, (a.fired ? 6 : 0) * fw, 0, fw, fh, -aw * 0.5, -ah + 4, aw, ah);",
        'drawAssistEntity dynamic 768x96 + 400x44'
    )
    html = must_replace(
        html,
        "    for (const p of battle.projectiles) {\n      c.save();",
        "    for (const p of battle.projectiles) {\n      if (typeof drawCustomProjectiles === 'function' && drawCustomProjectiles(c, p, tk)) continue;\n      c.save();",
        'drawProjectiles custom hook'
    )
    html = must_replace(
        html,
        "        if (sh && sh.complete) { c.scale(dir, 1); c.globalAlpha = 0.85; c.imageSmoothingEnabled = false; c.drawImage(sh, 1 * CELL_W, 0, CELL_W, CELL_H, -65, -75, 130, 112); }",
        "        if (sh && sh.complete) { const { fw, fh } = getSpriteFrameDims(sh); const ch2 = 112, cw2 = Math.round(ch2 * (fw / fh)); c.scale(dir, 1); c.globalAlpha = 0.85; c.imageSmoothingEnabled = false; c.drawImage(sh, 1 * fw, 0, fw, fh, -cw2 * 0.5, -75, cw2, ch2); }",
        'drawProjectiles clone dynamic 768x96 + 400x44'
    )
    html = must_replace(
        html,
        "    const port = IMG_PORTRAITS[f.def.id];\n    if (port && port.complete) {\n      c.save(); c.imageSmoothingEnabled = false; c.beginPath(); c.rect(x + 2, y + 2, size - 4, size - 4); c.clip();",
        "    const activePid = (f.awakened && f.def.awakenSpriteId && IMG_PORTRAITS[f.def.awakenSpriteId]) ? f.def.awakenSpriteId : f.def.id;\n    const port = IMG_PORTRAITS[activePid] || IMG_PORTRAITS[f.def.id];\n    if (port && port.complete) {\n      const _isHDPort = (port.naturalWidth || port.width || 0) >= 64;\n      c.save(); c.imageSmoothingEnabled = _isHDPort; if (_isHDPort) c.imageSmoothingQuality = 'high'; c.beginPath(); c.rect(x + 2, y + 2, size - 4, size - 4); c.clip();",
        'drawHUDPortrait HD + awaken swap'
    )
    html = must_replace(
        html,
        "    drawSlantedBar(c, 84, topY, barW, barH, p1.displayHp / p1.maxHp, '#dc2626', 'rgba(8,10,16,0.92)', '#94a3b8', false);\n    const g1 = c.createLinearGradient(84, 0, 84 + barW, 0); g1.addColorStop(0, '#f59e0b'); g1.addColorStop(1, '#4ade80');\n    drawSlantedBar(c, 84, topY, barW, barH, p1.hp / p1.maxHp, p1.hp < p1.maxHp * 0.25 ? '#ef4444' : g1, 'transparent', p1.awakened ? '#fde047' : '#e2e8f0', false);",
        """    const drawFighterHpBar = (bx, f, alignRight) => {
      const bars = Math.max(1, appState.hpBars || 1);
      const borderCol = f.awakened ? '#fde047' : '#e2e8f0';
      if (bars <= 1) {
        drawSlantedBar(c, bx, topY, barW, barH, f.displayHp / f.maxHp, '#dc2626', 'rgba(8,10,16,0.92)', '#94a3b8', alignRight);
        const g = c.createLinearGradient(bx, 0, bx + barW, 0);
        if (alignRight) { g.addColorStop(0, '#4ade80'); g.addColorStop(1, '#f59e0b'); }
        else { g.addColorStop(0, '#f59e0b'); g.addColorStop(1, '#4ade80'); }
        drawSlantedBar(c, bx, topY, barW, barH, f.hp / f.maxHp, f.hp < f.maxHp * 0.25 ? '#ef4444' : g, 'transparent', borderCol, alignRight);
        return;
      }
      const perBar = f.maxHp / bars;
      const curIdx = f.hp <= 0 ? 0 : Math.min(bars - 1, Math.floor((f.hp - 0.001) / perBar));
      const curFrac = Math.max(0, Math.min(1, (f.hp - curIdx * perBar) / perBar));
      const dispFrac = Math.max(0, Math.min(1, (f.displayHp - curIdx * perBar) / perBar));
      const layerCol = (idx) => {
        if (idx === 0) {
          if (f.hp < perBar * 0.25) return '#ef4444';
          const g = c.createLinearGradient(bx, 0, bx + barW, 0);
          if (alignRight) { g.addColorStop(0, '#4ade80'); g.addColorStop(1, '#f59e0b'); }
          else { g.addColorStop(0, '#f59e0b'); g.addColorStop(1, '#4ade80'); }
          return g;
        }
        if (idx === 1) {
          const g = c.createLinearGradient(bx, 0, bx + barW, 0);
          if (alignRight) { g.addColorStop(0, '#34d399'); g.addColorStop(1, '#06b6d4'); }
          else { g.addColorStop(0, '#06b6d4'); g.addColorStop(1, '#34d399'); }
          return g;
        }
        const g = c.createLinearGradient(bx, 0, bx + barW, 0);
        if (alignRight) { g.addColorStop(0, '#fde047'); g.addColorStop(1, '#fb923c'); }
        else { g.addColorStop(0, '#fb923c'); g.addColorStop(1, '#fde047'); }
        return g;
      };
      const underBg = curIdx > 0 ? layerCol(curIdx - 1) : 'rgba(8,10,16,0.92)';
      drawSlantedBar(c, bx, topY, barW, barH, dispFrac, '#dc2626', underBg, '#94a3b8', alignRight);
      drawSlantedBar(c, bx, topY, barW, barH, curFrac, layerCol(curIdx), 'transparent', borderCol, alignRight);
      const remBars = curIdx + 1;
      c.save();
      c.font = '900 11px ui-monospace, monospace';
      c.fillStyle = remBars >= 3 ? '#fde047' : (remBars === 2 ? '#67e8f9' : '#fca5a5');
      c.strokeStyle = '#090c16'; c.lineWidth = 3;
      c.textAlign = alignRight ? 'left' : 'right';
      const tagX = alignRight ? (bx + 6) : (bx + barW - 6);
      c.strokeText('×' + remBars, tagX, topY + 14);
      c.fillText('×' + remBars, tagX, topY + 14);
      c.restore();
    };
    drawFighterHpBar(84, p1, false);""",
        'drawHUD p1 multi-bar HP'
    )
    html = must_replace(
        html,
        "    drawSlantedBar(c, p2X, topY, barW, barH, p2.displayHp / p2.maxHp, '#dc2626', 'rgba(8,10,16,0.92)', '#94a3b8', true);\n    const g2 = c.createLinearGradient(p2X, 0, p2X + barW, 0); g2.addColorStop(0, '#4ade80'); g2.addColorStop(1, '#f59e0b');\n    drawSlantedBar(c, p2X, topY, barW, barH, p2.hp / p2.maxHp, p2.hp < p2.maxHp * 0.25 ? '#ef4444' : g2, 'transparent', p2.awakened ? '#fde047' : '#e2e8f0', true);",
        "    drawFighterHpBar(p2X, p2, true);",
        'drawHUD p2 multi-bar HP'
    )
    html = must_replace(
        html,
        "c.fillText(appState.mode === 'train' ? '∞' : String(Math.ceil(battle.timerFrames / 60)).padStart(2, '0'), CANVAS_W * 0.5, 41);",
        "c.fillText((appState.mode === 'train' || battle.timerFrames < 0) ? '∞' : String(Math.ceil(battle.timerFrames / 60)).padStart(2, '0'), CANVAS_W * 0.5, 41);",
        'drawHUD infinite timer display'
    )
    html = must_replace(
        html,
        "else { const wins = slot === 1 ? battle.p1Wins : battle.p2Wins; for (let i = 0; i < 2; i++) {",
        "else { const wins = slot === 1 ? battle.p1Wins : battle.p2Wins; const reqW = appState.roundsToWin || 2; for (let i = 0; i < reqW; i++) {",
        'drawTeamOrWins dynamic roundsToWin pips'
    )
    # Add 3v3 Bench HUD in drawHUD & remove legacy battle.cutIn popup block!
    html = must_replace(
        html,
        "    drawChakraBar(c, 20, CANVAS_H - 34, 275, p1, false);\n    drawChakraBar(c, CANVAS_W - 295, CANVAS_H - 34, 275, p2, true);",
        "    drawChakraBar(c, 20, CANVAS_H - 34, 275, p1, false);\n    drawChakraBar(c, CANVAS_W - 295, CANVAS_H - 34, 275, p2, true);\n    v12RenderMoveFeed(c, p1, false);\n    v12RenderMoveFeed(c, p2, true);\n    if (battle.isTurns && battle.teams) {\n      drawTeam3v3BenchHUD(c, battle, 1, 14, 78, false, IMG_PORTRAITS);\n      drawTeam3v3BenchHUD(c, battle, 2, CANVAS_W - 14, 78, true, IMG_PORTRAITS);\n    }",
        'drawHUD 3v3 bench portraits + v12.3 move feed'
    )
    html = replace_block(html, '    if (battle.cutIn) {', '  function drawTeamOrWins(', '  }\n', 'remove legacy battle.cutIn HUD block')

    # Upgrade renderBattle (remove battle.cinematic branch, add telegraphs, silky afterimages, weapon arcs, impact frame, ult finish v2, v12DrawFighter & Super Flash!)
    new_render_battle = """  function renderBattle() {
    const _rsX = canvas.width / CANVAS_W, _rsY = canvas.height / CANVAS_H;
    ctx.setTransform(_rsX, 0, 0, _rsY, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H); if (!battle) return;
    ctx.save();
    const sx = battle.shake > 0 ? (Math.random() - 0.5) * battle.shake : 0, sy = battle.shake > 0 ? (Math.random() - 0.5) * battle.shake : 0;
    ctx.translate(CANVAS_W * 0.5 + sx, CANVAS_H * 0.5 + sy); ctx.scale(battle.camZoom, battle.camZoom); ctx.translate(-battle.camX, -battle.camY);
    drawHD2DStage(ctx, battle.stage, battle.ambientTick);
    if (battle.skyDarken > 0) {
      ctx.save(); ctx.fillStyle = `rgba(4,6,16,${Math.min(0.58, battle.skyDarken * 0.025)})`; ctx.fillRect(0, -40, WORLD_W, 600);
      if (battle.skyDarken % 8 < 2) { ctx.fillStyle = 'rgba(186,230,253,0.16)'; ctx.fillRect(0, -40, WORLD_W, 240); }
      ctx.restore();
    }
    for (const cr of battle.groundCracks) {
      ctx.save(); ctx.globalAlpha = Math.min(0.85, cr.life / 45);
      ctx.strokeStyle = '#09090b'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cr.x - cr.w*0.5, cr.y); ctx.lineTo(cr.x - cr.w*0.2, cr.y + 7); ctx.lineTo(cr.x + cr.w*0.15, cr.y - 4); ctx.lineTo(cr.x + cr.w*0.5, cr.y + 3); ctx.stroke();
      ctx.strokeStyle = cr.color; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
    }
    if (SILKY_MOD && SILKY_MOD.drawTelegraphs) SILKY_MOD.drawTelegraphs(ctx, battle, GROUND_Y);
    if (battle.stage.reflective) [battle.p1, battle.p2].forEach(f => { if (f.y > GROUND_Y - 120) drawRealSprite(ctx, f, f.x, GROUND_Y + (GROUND_Y - f.y) * 0.4, f.facing, getSpritePoseIndex(f), f.animTick, f.awakened, 0.24, true); });
    for (const a of battle.assists) drawAssistEntity(ctx, a);
    [battle.p1, battle.p2].forEach(f => {
      if (SILKY_MOD && SILKY_MOD.drawSilkyAfterimages) SILKY_MOD.drawSilkyAfterimages(ctx, f, IMG_SPRITES, CELL_W, CELL_H, 158, 139);
      else for (const ai of f.afterimages) drawRealSprite(ctx, f, ai.x, ai.y, ai.facing, ai.pose, f.animTick, f.awakened, ai.alpha * 0.45, false);
    });
    v12DrawFighter(ctx, battle.p1);
    v12DrawFighter(ctx, battle.p2);
    if (SILKY_MOD && SILKY_MOD.drawWeaponArcs) SILKY_MOD.drawWeaponArcs(ctx, battle);
    for (const vb of battle.vfxBursts) {
      const prog = 1 - vb.life / vb.maxLife;
      const sz = vb.size * (0.78 + prog * (vb.grow - 0.78));
      drawVFXCell(ctx, vb.sheet, vb.cell, vb.x, vb.y, sz, sz, { flipX: vb.flipX, rot: vb.rot, alpha: Math.min(1, (vb.life / vb.maxLife) * 1.4), filter: vb.filter });
    }
    drawProjectiles(ctx);
    for (const pt of battle.particles) { ctx.save(); ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife); if (pt.kind === 'smoke') { ctx.fillStyle = pt.color; ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill(); } else if (pt.kind === 'log') { ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot || 0); ctx.fillStyle = '#78350f'; ctx.fillRect(-10, -5, 20, 10); ctx.fillStyle = '#d97706'; ctx.fillRect(-10, -4, 4, 8); } else if (pt.kind === 'crow') { ctx.translate(pt.x, pt.y); const w = pt.size, fl = Math.sin(battle.ambientTick * 0.8 + pt.x) * 4; ctx.fillStyle = pt.color; ctx.beginPath(); ctx.moveTo(-w, fl); ctx.lineTo(0, -3); ctx.lineTo(w, fl); ctx.lineTo(0, 3); ctx.closePath(); ctx.fill(); } else if (pt.kind === 'paper') { ctx.translate(pt.x, pt.y); ctx.rotate(battle.ambientTick * 0.25 + pt.x); ctx.fillStyle = pt.color; ctx.fillRect(-pt.size*0.5, -pt.size*0.35, pt.size, pt.size*0.7); } else { ctx.fillStyle = pt.color; ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size); } ctx.restore(); }
    for (const ft of battle.floatingTexts) {
      const pr = 1 - ft.life / ft.maxLife;
      const popSc = pr < 0.18 ? (0.65 + (pr / 0.18) * 0.55) : (1.2 - pr * 0.22);
      ctx.save(); ctx.translate(Math.round(ft.x), Math.round(ft.y)); ctx.rotate(ft.rot || -0.12); ctx.scale(popSc, popSc);
      ctx.globalAlpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.4));
      ctx.font = `italic 900 ${ft.size}px "Noto Sans TC", sans-serif`; ctx.textAlign = 'center';
      ctx.strokeStyle = '#000'; ctx.lineWidth = 6; ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color; ctx.fillText(ft.text, 0, 0); ctx.restore();
    }
    ctx.restore();
    const vig = ctx.createRadialGradient(CANVAS_W * 0.5, CANVAS_H * 0.5, CANVAS_W * 0.34, CANVAS_W * 0.5, CANVAS_H * 0.5, CANVAS_W * 0.62);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.34)'); ctx.fillStyle = vig; ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    if (battle.flashAlpha > 0) { ctx.fillStyle = battle.flashColor; ctx.globalAlpha = battle.flashAlpha; ctx.fillRect(0, 0, CANVAS_W, CANVAS_H); ctx.globalAlpha = 1; }
    if (typeof renderImpactFrameOverlay === 'function') renderImpactFrameOverlay(ctx, battle, CANVAS_W, CANVAS_H);
    v12RenderSuperFlash(ctx, CANVAS_W, CANVAS_H);
    if (battle.ultFinish) {
      if (typeof renderUltimateFinishOverlay === 'function') renderUltimateFinishOverlay(ctx, battle, CANVAS_W, CANVAS_H);
    }
    drawHUD(ctx);
  }
"""
    html = replace_block(html, '  function renderBattle() {', '  const titleScreen = document.getElementById(', new_render_battle, 'renderBattle')

    # -------------------------------------------------------------------------
    # 18. UPGRADE renderSelectUI & renderSelectPreviews (Cute 32-bit Arcade Pixel-Portrait
    #     Grid matching images.jpeg: Top-Left Golden ? Random Tile, Unobstructed Pixel Portraits,
    #     Tiny Era Color Dot + Awaken Star, Cute Pixel-Portrait Assist Tiles, Instant Hover Preview
    #     with Side-by-Side Portrait + Dynamic 768x96/400x44 Live Animated Combat Sprite!)
    # -------------------------------------------------------------------------
    new_select_ui = """  const selectKb = {
    p1: { zone: 'roster', idx: 1, slot: 0, moved: false },
    p2: { zone: 'roster', idx: 2, slot: 0, moved: false }
  };
  const SELECT_RULE_IDS = ['ruleGimmickBtn', 'ruleTimeBtn', 'ruleHpBtn', 'ruleRoundsBtn'];
  function getSelectTotalPages() {
    return (CHARACTERS.length === 81) ? 5 : Math.max(1, Math.ceil(CHARACTERS.length / 16));
  }
  function getSelectPageCellCount(page) {
    if (page === 4 && CHARACTERS.length === 81) return 18;
    const start = page * 16;
    return 1 + Math.min(16, Math.max(0, CHARACTERS.length - start));
  }
  function getSelectCharIdxFromCell(page, cellIdx) {
    if (cellIdx <= 0) return -1;
    const ci = page * 16 + (cellIdx - 1);
    return (ci >= 0 && ci < CHARACTERS.length) ? ci : -1;
  }
  function getSelectCursorEl(cur) {
    if (!cur) return null;
    if (cur.zone === 'roster') {
      const grid = document.getElementById('rosterGrid');
      if (!grid || !grid.children.length) return null;
      const maxCell = Math.min(grid.children.length - 1, getSelectPageCellCount(appState.rosterPage) - 1);
      const ci = Math.max(0, Math.min(maxCell, cur.idx));
      cur.idx = ci;
      const el = grid.children[ci];
      return (el && !el.classList.contains('p-empty-slot')) ? el : null;
    }
    if (cur.zone === 'assist') {
      const aGrid = document.getElementById('assistGrid');
      if (!aGrid || !aGrid.children.length) return null;
      cur.idx = Math.max(0, Math.min(aGrid.children.length - 1, cur.idx));
      return aGrid.children[cur.idx] || null;
    }
    if (cur.zone === 'stage') {
      const sGrid = document.getElementById('stageGrid');
      if (!sGrid || !sGrid.children.length) return null;
      cur.idx = Math.max(0, Math.min(sGrid.children.length - 1, cur.idx));
      return sGrid.children[cur.idx] || null;
    }
    if (cur.zone === 'rules') {
      cur.idx = Math.max(0, Math.min(SELECT_RULE_IDS.length - 1, cur.idx));
      return document.getElementById(SELECT_RULE_IDS[cur.idx]);
    }
    if (cur.zone === 'start') {
      return document.getElementById('startBattleBtn');
    }
    return null;
  }
  function syncSelectCursorDOM(scrollTargetSide) {
    const root = document.getElementById('selectScreen');
    if (!root) return;
    root.querySelectorAll('.kb-cur-p1, .kb-cur-p2, .kb-cur-both').forEach(el => {
      el.classList.remove('kb-cur-p1', 'kb-cur-p2', 'kb-cur-both');
    });
    root.querySelectorAll('.kb-cur-wrap').forEach(el => el.remove());
    if (appState.screen !== 'select') return;
    const el1 = getSelectCursorEl(selectKb.p1);
    const el2 = getSelectCursorEl(selectKb.p2);
    const addBadge = (el, both, side) => {
      const wrap = document.createElement('span');
      wrap.className = 'kb-cur-wrap';
      if (both) {
        wrap.innerHTML = '<span class="kb-cur-tag p1">1P</span><span class="kb-cur-tag p2">2P</span>';
      } else {
        wrap.innerHTML = side === 1 ? '<span class="kb-cur-tag p1">1P</span>' : '<span class="kb-cur-tag p2">2P</span>';
      }
      el.appendChild(wrap);
    };
    if (el1 && el2 && el1 === el2) {
      el1.classList.add('kb-cur-both');
      addBadge(el1, true, 1);
    } else {
      if (el1) { el1.classList.add('kb-cur-p1'); addBadge(el1, false, 1); }
      if (el2) { el2.classList.add('kb-cur-p2'); addBadge(el2, false, 2); }
    }
    const scrollEl = scrollTargetSide === 1 ? el1 : (scrollTargetSide === 2 ? el2 : null);
    if (scrollEl && typeof scrollEl.scrollIntoView === 'function') {
      try { scrollEl.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
    }
  }
  function handleSelectKeydown(e) {
    if (appState.screen !== 'select') return false;
    const modalIds = ['onlineModal', 'controlsModal', 'resultScreen'];
    for (let i = 0; i < modalIds.length; i++) {
      const m = document.getElementById(modalIds[i]);
      if (m && m.classList.contains('show')) return false;
    }
    const code = e.code;
    let side = 0, act = '';
    if (code === 'KeyW') { side = 1; act = 'up'; }
    else if (code === 'KeyS') { side = 1; act = 'down'; }
    else if (code === 'KeyA') { side = 1; act = 'left'; }
    else if (code === 'KeyD') { side = 1; act = 'right'; }
    else if (code === 'KeyJ') { side = 1; act = 'confirm'; }
    else if (code === 'KeyK') { side = 1; act = 'cancel'; }
    else if (code === 'ArrowUp') { side = 2; act = 'up'; }
    else if (code === 'ArrowDown') { side = 2; act = 'down'; }
    else if (code === 'ArrowLeft') { side = 2; act = 'left'; }
    else if (code === 'ArrowRight') { side = 2; act = 'right'; }
    else if (code === 'Numpad1' || code === 'Digit1') { side = 2; act = 'confirm'; }
    else if (code === 'Numpad2' || code === 'Digit2') { side = 2; act = 'cancel'; }
    else return false;

    e.preventDefault();
    appState.hoverCharIdx = -1;
    const cur = side === 1 ? selectKb.p1 : selectKb.p2;
    const other = side === 1 ? selectKb.p2 : selectKb.p1;
    cur.moved = true;
    const isTurns = appState.mode === 'turns' || (appState.mode === 'online' && !!appState.onlineIsTurns);
    const isOnlineLive = (appState.mode === 'online' && typeof net !== 'undefined' && net.connected);
    const targetSide = isOnlineLive ? (net.role === 'guest' ? 2 : 1) : side;
    const totalPages = getSelectTotalPages();
    const cols = 6;
    let pageChanged = false;

    if (act === 'left' || act === 'right' || act === 'up' || act === 'down') {
      try { sfx.play('select'); } catch (err) {}
      if (cur.zone === 'roster') {
        const cellCount = getSelectPageCellCount(appState.rosterPage);
        cur.idx = Math.max(0, Math.min(cellCount - 1, cur.idx));
        const row = Math.floor(cur.idx / cols);
        const col = cur.idx % cols;
        const maxRow = Math.floor((cellCount - 1) / cols);
        if (act === 'left') {
          if (col > 0) cur.idx--;
          else {
            appState.rosterPage = (appState.rosterPage + totalPages - 1) % totalPages;
            const prevCount = getSelectPageCellCount(appState.rosterPage);
            cur.idx = Math.min(prevCount - 1, row * cols + (cols - 1));
            pageChanged = true;
          }
        } else if (act === 'right') {
          const rowEnd = Math.min(cellCount - 1, row * cols + (cols - 1));
          if (cur.idx < rowEnd) cur.idx++;
          else {
            appState.rosterPage = (appState.rosterPage + 1) % totalPages;
            const nextCount = getSelectPageCellCount(appState.rosterPage);
            cur.idx = Math.min(nextCount - 1, row * cols);
            pageChanged = true;
          }
        } else if (act === 'up') {
          if (row > 0) cur.idx -= cols;
        } else if (act === 'down') {
          if (row < maxRow) {
            cur.idx = Math.min(cellCount - 1, cur.idx + cols);
          } else {
            cur.zone = 'assist';
            cur.idx = Math.max(0, Math.min(ASSISTS.length - 1, targetSide === 1 ? appState.p1AssistIdx : appState.p2AssistIdx));
          }
        }
        if (pageChanged && other.zone === 'roster') {
          other.idx = Math.min(getSelectPageCellCount(appState.rosterPage) - 1, other.idx);
        }
        const previewCi = cur.zone === 'roster' ? getSelectCharIdxFromCell(appState.rosterPage, cur.idx) : -1;
        if (previewCi >= 0 && CHARACTERS[previewCi]) preloadCharForms([CHARACTERS[previewCi]]);
      } else if (cur.zone === 'assist') {
        const aLen = Math.max(1, ASSISTS.length);
        if (act === 'left') cur.idx = (cur.idx + aLen - 1) % aLen;
        else if (act === 'right') cur.idx = (cur.idx + 1) % aLen;
        else if (act === 'up') {
          cur.zone = 'roster';
          const cc = getSelectPageCellCount(appState.rosterPage);
          const bottomStart = Math.floor((cc - 1) / cols) * cols;
          cur.idx = Math.min(cc - 1, bottomStart + Math.min(cols - 1, cur.idx));
        } else if (act === 'down') {
          cur.zone = 'stage';
          cur.idx = Math.max(0, Math.min(STAGES.length, (appState.stageIdx < 0 ? 0 : appState.stageIdx + 1)));
        }
      } else if (cur.zone === 'stage') {
        const sLen = STAGES.length + 1;
        if (act === 'left') cur.idx = (cur.idx + sLen - 1) % sLen;
        else if (act === 'right') cur.idx = (cur.idx + 1) % sLen;
        else if (act === 'up') {
          cur.zone = 'assist';
          cur.idx = Math.max(0, Math.min(ASSISTS.length - 1, targetSide === 1 ? appState.p1AssistIdx : appState.p2AssistIdx));
        } else if (act === 'down') {
          cur.zone = side === 1 ? 'rules' : 'start';
          cur.idx = 0;
        }
      } else if (cur.zone === 'rules') {
        const rLen = SELECT_RULE_IDS.length;
        if (act === 'left') cur.idx = (cur.idx + rLen - 1) % rLen;
        else if (act === 'right') cur.idx = (cur.idx + 1) % rLen;
        else if (act === 'up') {
          cur.zone = 'stage';
          cur.idx = Math.max(0, Math.min(STAGES.length, (appState.stageIdx < 0 ? 0 : appState.stageIdx + 1)));
        } else if (act === 'down') {
          cur.zone = 'start';
          cur.idx = 0;
        }
      } else if (cur.zone === 'start') {
        if (act === 'up') {
          cur.zone = side === 1 ? 'rules' : 'stage';
          cur.idx = cur.zone === 'stage' ? Math.max(0, Math.min(STAGES.length, (appState.stageIdx < 0 ? 0 : appState.stageIdx + 1))) : 0;
        }
      }
      if (pageChanged) renderSelectUI();
      else { updateSidePreviewText(); syncSelectCursorDOM(side); }
      return true;
    }

    if (act === 'confirm') {
      if (cur.zone === 'roster') {
        try { sfx.play('select'); } catch (err) {}
        const slot = isTurns ? cur.slot : 0;
        let pickIdx = -1;
        if (cur.idx === 0) {
          pickIdx = Math.floor(Math.random() * CHARACTERS.length);
          appState.rosterPage = Math.min(totalPages - 1, Math.floor(pickIdx / 16));
        } else {
          pickIdx = getSelectCharIdxFromCell(appState.rosterPage, cur.idx);
        }
        if (pickIdx >= 0) {
          if (targetSide === 1) appState.p1Team[slot] = pickIdx;
          else appState.p2Team[slot] = pickIdx;
          appState.pickTarget = targetSide;
          if (isTurns) {
            cur.slot = (cur.slot + 1) % 3;
            appState.activeTeamSlot = cur.slot;
          }
          if (isOnlineLive && netApi) netApi.sendSelectSync();
          renderSelectUI();
        }
      } else if (cur.zone === 'assist') {
        try { sfx.play('select'); } catch (err) {}
        if (targetSide === 1) appState.p1AssistIdx = cur.idx;
        else appState.p2AssistIdx = cur.idx;
        if (isOnlineLive && netApi) netApi.sendSelectSync();
        renderSelectUI();
      } else if (cur.zone === 'stage') {
        try { sfx.play('select'); } catch (err) {}
        appState.stageIdx = cur.idx - 1;
        if (appState.stageIdx >= 0 && ASSETS && STAGES[appState.stageIdx]) {
          document.getElementById('selectScreen').style.backgroundImage = `url(${ASSETS.stages[STAGES[appState.stageIdx].id]})`;
        }
        if (isOnlineLive && netApi) netApi.sendSelectSync();
        renderSelectUI();
      } else if (cur.zone === 'rules') {
        const rb = document.getElementById(SELECT_RULE_IDS[cur.idx]);
        if (rb) rb.click();
      } else if (cur.zone === 'start') {
        const sb = document.getElementById('startBattleBtn');
        if (sb) sb.click();
      }
      return true;
    }

    if (act === 'cancel') {
      try { sfx.play('select'); } catch (err) {}
      if (cur.zone !== 'roster') {
        cur.zone = 'roster';
        cur.idx = Math.min(getSelectPageCellCount(appState.rosterPage) - 1, side === 1 ? 1 : 2);
        updateSidePreviewText();
        syncSelectCursorDOM(side);
      } else if (isTurns && cur.slot > 0) {
        cur.slot--;
        appState.pickTarget = targetSide;
        appState.activeTeamSlot = cur.slot;
        renderSelectUI();
      } else if (!isOnlineLive) {
        setScreen('title');
      }
      return true;
    }
    return false;
  }
  function getPreviewIndices() {
    const isTurns = appState.mode === 'turns' || (appState.mode === 'online' && !!appState.onlineIsTurns);
    let c1Idx = appState.p1Team[isTurns ? (selectKb.p1.moved ? selectKb.p1.slot : (appState.pickTarget === 1 ? appState.activeTeamSlot : 0)) : 0] || 0;
    let c2Idx = appState.p2Team[isTurns ? (selectKb.p2.moved ? selectKb.p2.slot : (appState.pickTarget === 2 ? appState.activeTeamSlot : 0)) : 0] || 0;
    if (selectKb.p1.moved && selectKb.p1.zone === 'roster') {
      const k1 = getSelectCharIdxFromCell(appState.rosterPage, selectKb.p1.idx);
      if (k1 >= 0) c1Idx = k1;
    }
    if (selectKb.p2.moved && selectKb.p2.zone === 'roster') {
      const k2 = getSelectCharIdxFromCell(appState.rosterPage, selectKb.p2.idx);
      if (k2 >= 0) c2Idx = k2;
    }
    if (appState.hoverCharIdx >= 0 && appState.hoverCharIdx < CHARACTERS.length) {
      if (appState.pickTarget === 1) c1Idx = appState.hoverCharIdx;
      else c2Idx = appState.hoverCharIdx;
    }
    return { c1Idx, c2Idx };
  }
  function updateSidePreviewText() {
    const { c1Idx, c2Idx } = getPreviewIndices();
    const eraStyles = (ROSTER_MOD && ROSTER_MOD.ERA_BADGE_STYLE) || {};
    const c1 = CHARACTERS[c1Idx] || CHARACTERS[0], c2 = CHARACTERS[c2Idx] || CHARACTERS[0];
    const r1 = ROLE_META[c1.role] || ROLE_META.ninjutsu, r2 = ROLE_META[c2.role] || ROLE_META.ninjutsu;
    const setEraPill = (elId, ch) => {
      const el = document.getElementById(elId); if (!el) return;
      const eTxt = ch.era || '疾風傳', st = eraStyles[eTxt] || { bg:'#1e293b', fg:'#fde047', border:'#64748b' };
      el.textContent = ch.awakenSpriteId ? `${eTxt}・覺醒` : eTxt;
      el.style.background = st.bg; el.style.color = st.fg; el.style.border = `1px solid ${st.border}`;
    };
    setEraPill('p1EraBadge', c1); setEraPill('p2EraBadge', c2);
    document.getElementById('p1Name').textContent = c1.name;
    document.getElementById('p1Faction').textContent = `${c1.faction}・${c1.title || ''}`;
    document.getElementById('p1RoleBadge').innerHTML = `<span class="role-badge ${r1.cls}">${r1.label}</span>`;
    document.getElementById('p1Skills').textContent = `⚡ ${c1.moves.i} ／ ${c1.moves.si}`;
    document.getElementById('p2Name').textContent = c2.name;
    document.getElementById('p2Faction').textContent = `${c2.faction}・${c2.title || ''}`;
    document.getElementById('p2RoleBadge').innerHTML = `<span class="role-badge ${r2.cls}">${r2.label}</span>`;
    document.getElementById('p2Skills').textContent = `⚡ ${c2.moves.i} ／ ${c2.moves.si}`;
  }
  function renderSelectUI() {
    const isTurns = appState.mode === 'turns' || (appState.mode === 'online' && !!appState.onlineIsTurns);
    const pgSize = 16, totalPages = Math.ceil(CHARACTERS.length / pgSize);
    appState.rosterPage = ((appState.rosterPage % totalPages) + totalPages) % totalPages;
    const mName = appState.mode === 'train' ? '🎯 練習模式（無限氣＋教學）' : appState.mode === 'single' ? '1V1 單人決戰' : appState.mode === 'online' ? (isTurns ? '🌐 線上 3V3 領隊切換' : '🌐 線上 1V1 對戰') : isTurns ? '🔥 3V3 領隊即時切換戰' : '🎮 雙人對戰 2P';
    document.getElementById('selectTitle').textContent = `忍者選擇 ${CHARACTERS.length}人 (第${appState.rosterPage+1}/${totalPages}頁) — ${mName}`;
    document.getElementById('p2RoleTag').textContent = appState.mode === 'online' ? '好友 2P' : (appState.mode === '2p' ? '2P PLAYER' : (appState.mode === 'train' ? '練習假人' : `CPU Lv.${appState.aiLevel}`));
    document.getElementById('pickP1Btn').classList.toggle('active-toggle', appState.pickTarget === 1);
    document.getElementById('pickP2Btn').classList.toggle('active-toggle', appState.pickTarget === 2);
    const fmtBtn = document.getElementById('onlineFormatBtn');
    if (fmtBtn) {
      fmtBtn.style.display = appState.mode === 'online' ? '' : 'none';
      fmtBtn.textContent = appState.onlineIsTurns ? '線上：3V3切換' : '線上：1V1';
    }
    const p1S = document.getElementById('p1TeamSlots'), p2S = document.getElementById('p2TeamSlots');
    p1S.style.display = isTurns ? 'flex' : 'none'; p2S.style.display = isTurns ? 'flex' : 'none';
    if (isTurns) {
      [{ el: p1S, team: appState.p1Team, target: 1, bondEl: 'p1BondBadge' }, { el: p2S, team: appState.p2Team, target: 2, bondEl: 'p2BondBadge' }].forEach(({ el, team, target, bondEl }) => {
        el.innerHTML = '';
        team.forEach((cid, sIdx) => {
          const ch = CHARACTERS[cid] || CHARACTERS[0];
          const d = document.createElement('div');
          d.className = 'team-pill' + (appState.pickTarget === target && appState.activeTeamSlot === sIdx ? ' active-slot' : '');
          d.textContent = `${sIdx + 1}.${ch.shortName}`;
          d.onclick = () => { sfx.play('select'); appState.pickTarget = target; appState.activeTeamSlot = sIdx; (target === 1 ? selectKb.p1 : selectKb.p2).slot = sIdx; renderSelectUI(); };
          el.appendChild(d);
        });
        const bEl = document.getElementById(bondEl);
        if (bEl) {
          const bond = detectTeamBond(team.map(i => CHARACTERS[i] || CHARACTERS[0]));
          if (bond) { bEl.textContent = bond.label; bEl.classList.add('show'); }
          else { bEl.textContent = ''; bEl.classList.remove('show'); }
        }
      });
    } else {
      appState.activeTeamSlot = 0;
      selectKb.p1.slot = 0; selectKb.p2.slot = 0;
      ['p1BondBadge','p2BondBadge'].forEach(id => { const bEl = document.getElementById(id); if (bEl) { bEl.textContent = ''; bEl.classList.remove('show'); } });
    }
    for (let p = 0; p < totalPages; p++) { const tb = document.getElementById('pgTab' + p); if (tb) tb.classList.toggle('active', appState.rosterPage === p); }
    const grid = document.getElementById('rosterGrid'); grid.innerHTML = '';
    grid.onmouseleave = () => { if (appState.hoverCharIdx !== -1) { appState.hoverCharIdx = -1; updateSidePreviewText(); } };

    // Slot #1 (Top-Left): Iconic Arcade Golden "?" Random Select Tile!
    const rSlot = document.createElement('div');
    rSlot.className = 'p-slot rand-char';
    rSlot.title = '隨機選擇忍者 (Random)';
    rSlot.innerHTML = '<div class="rand-qmark">?</div>';
    rSlot.onclick = () => {
      sfx.play('select');
      appState.hoverCharIdx = -1;
      const rIdx = Math.floor(Math.random() * CHARACTERS.length);
      const slot = isTurns ? appState.activeTeamSlot : 0;
      const isOnlineLive = (appState.mode === 'online' && net.connected);
      const targetSide = isOnlineLive ? (net.role === 'guest' ? 2 : 1) : appState.pickTarget;
      if (targetSide === 1) {
        appState.p1Team[slot] = rIdx;
        if (!isOnlineLive && !isTurns) appState.pickTarget = 2;
        else if (isTurns) { appState.activeTeamSlot = (appState.activeTeamSlot + 1) % 3; selectKb.p1.slot = appState.activeTeamSlot; }
      } else {
        appState.p2Team[slot] = rIdx;
        if (!isOnlineLive && !isTurns) appState.pickTarget = 1;
        else if (isTurns) { appState.activeTeamSlot = (appState.activeTeamSlot + 1) % 3; selectKb.p2.slot = appState.activeTeamSlot; }
      }
      if (isOnlineLive) appState.pickTarget = targetSide;
      appState.rosterPage = Math.min(getSelectTotalPages() - 1, Math.floor(rIdx / pgSize));
      if (isOnlineLive && netApi) netApi.sendSelectSync();
      renderSelectUI();
    };
    grid.appendChild(rSlot);

    // Slots #2..#17: Clean Cute 32-bit Pixel Portrait Cards (Zero Cluttered Text!)
    const startIdx = appState.rosterPage * pgSize, endIdx = Math.min(CHARACTERS.length, startIdx + pgSize);
    const hasHD = !!(ASSETS && ASSETS.portraits && Object.keys(ASSETS.portraits).length > 0);
    const eraStyles = (ROSTER_MOD && ROSTER_MOD.ERA_BADGE_STYLE) || {};
    for (let idx = startIdx; idx < endIdx; idx++) {
      const ch = CHARACTERS[idx];
      const cellNum = 1 + (idx - startIdx);
      const card = document.createElement('div');
      const is1 = isTurns ? appState.p1Team.includes(idx) : appState.p1Team[0] === idx;
      const is2 = isTurns ? appState.p2Team.includes(idx) : appState.p2Team[0] === idx;
      const grpCls = ch.group === 'akatsuki' ? ' ak' : ch.group === 'legend' ? ' lg' : ch.group === 'storm' ? ' st' : '';
      const eraTxt = ch.era || (ROSTER_MOD ? ROSTER_MOD.getEra(ch.id) : '疾風傳');
      const es = eraStyles[eraTxt] || { bg: 'rgba(15,23,42,0.88)', fg: '#e2e8f0', border: '#64748b' };
      const dotCol = es.border || es.fg || '#94a3b8';
      const awkHtml = ch.awakenSpriteId ? '<span class="awk-dot" title="覺醒換圖變身">★</span>' : '';
      card.className = 'p-slot' + grpCls + (is1 && is2 ? ' both-pick' : is1 ? ' p1-pick' : is2 ? ' p2-pick' : '');
      card.title = `${ch.name} (${eraTxt}${ch.awakenSpriteId ? '・覺醒變身' : ''})`;
      card.innerHTML = `${is1 ? '<span class="p-badge b1">P1</span>' : ''}${is2 ? '<span class="p-badge b2">P2</span>' : ''}<span class="era-badge era-dot" style="background:${dotCol};" title="${eraTxt}"></span>${awkHtml}<div class="p-img-wrap"><img class="${hasHD ? 'hd-portrait' : 'sprite-fallback'}" data-pid="${ch.id}" src="${PORTRAIT_URLS[ch.id] || ''}" alt="${ch.name}" /></div>`;
      card.onmouseenter = () => {
        preloadCharForms([ch]);
        if (appState.hoverCharIdx !== idx) {
          appState.hoverCharIdx = idx;
          updateSidePreviewText();
        }
      };
      card.onclick = () => {
        sfx.play('select'); appState.hoverCharIdx = -1;
        const slot = isTurns ? appState.activeTeamSlot : 0;
        const isOnlineLive = (appState.mode === 'online' && net.connected);
        const targetSide = isOnlineLive ? (net.role === 'guest' ? 2 : 1) : appState.pickTarget;
        if (targetSide === 1) {
          appState.p1Team[slot] = idx;
          selectKb.p1.zone = 'roster'; selectKb.p1.idx = cellNum; selectKb.p1.moved = false;
          if (isOnlineLive) { if (isTurns) { appState.activeTeamSlot = (appState.activeTeamSlot + 1) % 3; selectKb.p1.slot = appState.activeTeamSlot; } appState.pickTarget = 1; }
          else if (!isTurns) appState.pickTarget = 2;
          else { appState.activeTeamSlot = (appState.activeTeamSlot + 1) % 3; selectKb.p1.slot = appState.activeTeamSlot; if (appState.activeTeamSlot === 0) appState.pickTarget = 2; }
        } else {
          appState.p2Team[slot] = idx;
          selectKb.p2.zone = 'roster'; selectKb.p2.idx = cellNum; selectKb.p2.moved = false;
          if (isOnlineLive) { if (isTurns) { appState.activeTeamSlot = (appState.activeTeamSlot + 1) % 3; selectKb.p2.slot = appState.activeTeamSlot; } appState.pickTarget = 2; }
          else if (!isTurns) appState.pickTarget = 1;
          else { appState.activeTeamSlot = (appState.activeTeamSlot + 1) % 3; selectKb.p2.slot = appState.activeTeamSlot; if (appState.activeTeamSlot === 0) appState.pickTarget = 1; }
        }
        if (isOnlineLive && netApi) netApi.sendSelectSync();
        renderSelectUI();
      };
      grid.appendChild(card);
    }
    // Slot #18: Subtle empty arcade scanline cell to frame the 6x3 grid cleanly (just like classic NDS/BvN!)
    const renderedCount = 1 + (endIdx - startIdx);
    for (let rem = renderedCount; rem < 18; rem++) {
      const emptyCell = document.createElement('div');
      emptyCell.className = 'p-empty-slot';
      grid.appendChild(emptyCell);
    }

    // Cute 32-bit Pixel Portrait Assist Tiles!
    const aGrid = document.getElementById('assistGrid'); aGrid.innerHTML = '';
    ASSISTS.forEach((a, idx) => {
      const isS1 = appState.p1AssistIdx === idx;
      const isS2 = appState.p2AssistIdx === idx;
      const el = document.createElement('div');
      el.className = 'as-chip as-portrait' + (isS1 ? ' s1' : '') + (isS2 ? ' s2' : '');
      el.title = `援護忍者：${a.name}`;
      el.innerHTML = `${isS1 ? '<span class="as-tag t1">1P</span>' : ''}${isS2 ? '<span class="as-tag t2">2P</span>' : ''}<img data-pid="${a.id}" src="${PORTRAIT_URLS[a.id] || ''}" alt="${a.name}" />`;
      el.onclick = () => {
        sfx.play('select');
        const isOnlineLive = (appState.mode === 'online' && net.connected);
        const targetSide = isOnlineLive ? (net.role === 'guest' ? 2 : 1) : appState.pickTarget;
        if (targetSide === 1) appState.p1AssistIdx = idx; else appState.p2AssistIdx = idx;
        if (isOnlineLive && netApi) netApi.sendSelectSync();
        renderSelectUI();
      };
      aGrid.appendChild(el);
    });

    const sGrid = document.getElementById('stageGrid'); sGrid.innerHTML = '';
    const rTile = document.createElement('div');
    rTile.className = 'st-thumb rand-tile' + (appState.stageIdx === -1 ? ' sel' : '');
    rTile.innerHTML = '<div class="r-ico">🎲</div><span>隨機場地</span>';
    rTile.onclick = () => { sfx.play('select'); appState.stageIdx = -1; if (appState.mode === 'online' && net.connected && netApi) netApi.sendSelectSync(); renderSelectUI(); };
    sGrid.appendChild(rTile);
    STAGES.forEach((st, idx) => {
      const el = document.createElement('div');
      el.className = 'st-thumb' + (appState.stageIdx === idx ? ' sel' : '');
      el.innerHTML = `<img src="${ASSETS ? ASSETS.stages[st.id] : ''}" alt="${st.name}" /><span>${st.name}</span>`;
      el.onclick = () => { sfx.play('select'); appState.stageIdx = idx; if (ASSETS) document.getElementById('selectScreen').style.backgroundImage = `url(${ASSETS.stages[st.id]})`; if (appState.mode === 'online' && net.connected && netApi) netApi.sendSelectSync(); renderSelectUI(); };
      sGrid.appendChild(el);
    });
    document.getElementById('stageGimmickInfo').textContent = appState.stageIdx === -1 ? '🎲 隨機場地 (18座)' : `${STAGES[appState.stageIdx].name}・${STAGES[appState.stageIdx].gimmickDesc}`;
    updateSidePreviewText();
    // Preload 48f/HD sheets for current P1/P2 team + assists so preview & battle start with zero first-frame flash
    preloadCharForms(
      [...(appState.p1Team || []).map(i => CHARACTERS[i]), ...(appState.p2Team || []).map(i => CHARACTERS[i])],
      [ASSISTS[appState.p1AssistIdx], ASSISTS[appState.p2AssistIdx]]
    );
    document.getElementById('p1CardPanel').classList.toggle('picking', appState.pickTarget === 1);
    document.getElementById('p2CardPanel').classList.toggle('picking', appState.pickTarget === 2);
    const dt = document.getElementById('dockRoleTip');
    if (dt) dt.textContent = appState.pickTarget === 1 ? '▶ 選擇 1P' : '▶ 選擇 2P';
    const rgBtn = document.getElementById('ruleGimmickBtn');
    if (rgBtn) {
      const gmOn = isGimmicksActive();
      rgBtn.textContent = gmOn ? '⚠️陷阱:開' : '🛡️陷阱:關';
      rgBtn.style.borderColor = gmOn ? '#facc15' : '#64748b';
      rgBtn.style.color = gmOn ? '#fef08a' : '#94a3b8';
    }
    const rtBtn = document.getElementById('ruleTimeBtn');
    if (rtBtn) {
      const ts = appState.matchTimeSec == null ? 99 : appState.matchTimeSec;
      rtBtn.textContent = ts > 0 ? `⏱${ts}秒` : '⏱無限';
    }
    const rhBtn = document.getElementById('ruleHpBtn');
    if (rhBtn) {
      const hb = appState.hpBars || 1;
      rhBtn.textContent = `❤️血條×${hb}`;
      rhBtn.style.borderColor = hb > 1 ? '#34d399' : '';
    }
    const rrBtn = document.getElementById('ruleRoundsBtn');
    if (rrBtn) {
      const rw = appState.roundsToWin || 2;
      rrBtn.textContent = rw === 1 ? '🏆1戰決勝' : (rw === 3 ? '🏆5戰3勝' : '🏆3戰2勝');
    }
    syncSelectCursorDOM();
    if (typeof Promise !== 'undefined') Promise.resolve().then(() => syncSelectCursorDOM());
  }
  function renderSelectPreviews(tick) {
    if (appState.screen !== 'select') return;
    const { c1Idx, c2Idx } = getPreviewIndices();
    [{ cid: 'p1Preview', idx: c1Idx, facing: 1 }, { cid: 'p2Preview', idx: c2Idx, facing: -1 }].forEach(({ cid, idx, facing }) => {
      const pc = document.getElementById(cid); if (!pc) return;
      const pctx = pc.getContext('2d');
      pctx.clearRect(0, 0, pc.width, pc.height);
      const ch = CHARACTERS[idx] || CHARACTERS[0];
      const port = IMG_PORTRAITS[ch.id];
      const hasHDPort = !!(port && port.complete && (port.naturalWidth > 0 || port.width > 0) && ((ASSETS && ASSETS.portraits && ASSETS.portraits[ch.id]) || PORTRAIT_URLS[ch.id]));

      // LEFT HALF: Crisp 96x96 HD Portrait inside Arcade Frame (high-quality smoothing for >=64px HD portraits!)
      const pBox = 96, px = 6, py = Math.round((pc.height - pBox) * 0.5);
      if (hasHDPort) {
        pctx.save();
        const pbg = pctx.createLinearGradient(px, py, px, py + pBox);
        pbg.addColorStop(0, '#5a7296'); pbg.addColorStop(1, '#334663');
        pctx.fillStyle = pbg;
        pctx.fillRect(px, py, pBox, pBox);
        const _isHDPort = (port.naturalWidth || port.width || 0) >= 64;
        pctx.imageSmoothingEnabled = _isHDPort;
        if (_isHDPort) pctx.imageSmoothingQuality = 'high';
        pctx.beginPath(); pctx.rect(px + 2, py + 2, pBox - 4, pBox - 4); pctx.clip();
        if (facing < 0) {
          pctx.translate(px + pBox, py); pctx.scale(-1, 1);
          pctx.drawImage(port, 0, 0, pBox, pBox);
        } else {
          pctx.drawImage(port, px, py, pBox, pBox);
        }
        pctx.restore();
        pctx.save();
        pctx.strokeStyle = '#f8fafc'; pctx.lineWidth = 2; pctx.strokeRect(px + 1, py + 1, pBox - 2, pBox - 2);
        pctx.strokeStyle = ch.themeColor || '#facc15'; pctx.lineWidth = 1; pctx.strokeRect(px - 0.5, py - 0.5, pBox + 1, pBox + 1);
        pctx.restore();
      }

      // RIGHT HALF: Live Animated 48-frame / HD-2D Combat Preview via ANIM_V12.drawForm (with clean IMG_SPRITES fallback!)
      const spCenterX = hasHDPort ? (px + pBox + (pc.width - (px + pBox)) * 0.52) : (pc.width * 0.5);
      const spBaseY = pc.height - 8;
      pctx.save();
      const grd = pctx.createRadialGradient(spCenterX, spBaseY - 40, 6, spCenterX, spBaseY - 40, 50);
      grd.addColorStop(0, (ch.themeColor || '#f97316') + '77'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      pctx.fillStyle = grd; pctx.beginPath(); pctx.arc(spCenterX, spBaseY - 40, 50, 0, Math.PI * 2); pctx.fill();
      // Ground shadow
      pctx.fillStyle = 'rgba(0,0,0,0.45)';
      pctx.beginPath(); pctx.ellipse(spCenterX, spBaseY, 26, 5.5, 0, 0, Math.PI * 2); pctx.fill();
      pctx.restore();

      const cycleTick = tick % 156;
      const inTease = cycleTick >= 116;
      const prevState = inTease ? ((Math.floor(tick / 156) % 2 === 0) ? 'atk1' : 'spec') : 'idle';
      const prevP = inTease ? Math.min(1, (cycleTick - 116) / 40) : 0;
      let drawnV12 = false;
      if (window.ANIM_V12 && window.ANIM_V12.enabled && typeof window.ANIM_V12.drawForm === 'function') {
        pctx.save();
        drawnV12 = !!window.ANIM_V12.drawForm(pctx, ch.id, Math.round(spCenterX), spBaseY, {
          state: prevState,
          p: prevP,
          tick,
          facing,
          height: 104,
          noTrail: true,
          key: cid,
          color: ch.themeColor || '#9ad7ff',
        });
        pctx.restore();
      }
      if (!drawnV12) {
        const sh = IMG_SPRITES[ch.id]; if (!sh || !sh.complete) return;
        const { fw, fh } = getSpriteFrameDims(sh);
        pctx.save();
        const _isHDSp = fh >= 64;
        pctx.imageSmoothingEnabled = _isHDSp;
        if (_isHDSp) pctx.imageSmoothingQuality = 'high';
        pctx.translate(Math.round(spCenterX), spBaseY); pctx.scale(facing, 1);
        const sy = 1 + Math.sin(tick * 0.13) * 0.03;
        const targetPrevH = 104, aspect = fw / fh;
        const dw = Math.min(108, Math.round(targetPrevH * aspect)), dh = Math.round(dw / aspect);
        pctx.scale(1, sy);
        const pose = (Math.floor(tick / 110) % 4 === 3) ? 6 : 0;
        pctx.drawImage(sh, pose * fw, 0, fw, fh, -dw * 0.5, -dh + 4, dw, dh);
        pctx.restore();
      }
    });
  }
"""
    html = replace_block(html, '  function renderSelectUI() {', "  document.querySelectorAll('#dockTrainBar [data-dummy]')", new_select_ui, 'renderSelectUI + renderSelectPreviews')

    html = must_replace(
        html,
        "  document.getElementById('tpGimmick').onclick = (e) => { appState.gimmicksEnabled = !appState.gimmicksEnabled; e.target.textContent = `機關:${appState.gimmicksEnabled ? '開' : '關'}`; e.target.classList.toggle('on', appState.gimmicksEnabled); canvas.focus(); };",
        "  document.getElementById('tpGimmick').onclick = (e) => { if (appState.mode === 'train') appState.trainGimmicks = !appState.trainGimmicks; else appState.gimmicksEnabled = !appState.gimmicksEnabled; const on = isGimmicksActive(); e.target.textContent = on ? '⚠️陷阱:開' : '🛡️陷阱:關'; e.target.classList.toggle('on', on); canvas.focus(); };",
        'tpGimmick train mode toggle'
    )

    # Update presets to use findCharIdx / findStageIdx + bind Rival Matchup buttons + Match Rules + Online Format toggle!
    old_presets = """  document.getElementById('prevPageBtn').onclick = () => { sfx.play('select'); appState.rosterPage = (appState.rosterPage + 4) % 5; renderSelectUI(); };
  document.getElementById('nextPageBtn').onclick = () => { sfx.play('select'); appState.rosterPage = (appState.rosterPage + 1) % 5; renderSelectUI(); };
  for (let p = 0; p < 5; p++) { const el = document.getElementById('pgTab' + p); if (el) el.onclick = () => { sfx.play('select'); appState.rosterPage = p; renderSelectUI(); }; }
  document.getElementById('presetBorutoBtn').onclick = () => { sfx.play('select'); appState.rosterPage = 4; appState.p1Team = [7, 80, 81]; appState.p2Team = [79, 78, 75]; appState.stageIdx = 1; if (ASSETS) document.getElementById('selectScreen').style.backgroundImage = `url(${ASSETS.stages.moon})`; renderSelectUI(); };
  document.getElementById('presetAkatsukiBtn').onclick = () => { sfx.play('select'); appState.rosterPage = 3; appState.p1Team = [51, 53, 55]; appState.p2Team = [56, 57, 58]; appState.stageIdx = 8; if (ASSETS) document.getElementById('selectScreen').style.backgroundImage = `url(${ASSETS.stages.rain})`; renderSelectUI(); };
  document.getElementById('presetSanninBtn').onclick = () => { sfx.play('select'); appState.rosterPage = 2; appState.p1Team = [34, 35, 36]; appState.p2Team = [63, 64, 65]; appState.stageIdx = 3; if (ASSETS) document.getElementById('selectScreen').style.backgroundImage = `url(${ASSETS.stages.cloud})`; renderSelectUI(); };
  document.getElementById('backTitleBtn').onclick = () => { sfx.play('select'); setScreen('title'); };
  document.getElementById('startBattleBtn').onclick = () => { sfx.play('super'); if (appState.mode === 'online' && net.connected) { if (net.role === 'guest') return; const st = appState.stageIdx < 0 ? Math.floor(Math.random()*STAGES.length) : appState.stageIdx; appState.stageIdx = st; sendNet({ k:'start', p1:appState.p1Team, p2:appState.p2Team, st }); } startBattleMatch(); };"""

    new_presets = """  document.getElementById('prevPageBtn').onclick = () => { sfx.play('select'); appState.hoverCharIdx = -1; const tp = Math.ceil(CHARACTERS.length / 16); appState.rosterPage = (appState.rosterPage + tp - 1) % tp; renderSelectUI(); };
  document.getElementById('nextPageBtn').onclick = () => { sfx.play('select'); appState.hoverCharIdx = -1; const tp = Math.ceil(CHARACTERS.length / 16); appState.rosterPage = (appState.rosterPage + 1) % tp; renderSelectUI(); };
  for (let p = 0; p < 5; p++) { const el = document.getElementById('pgTab' + p); if (el) el.onclick = () => { sfx.play('select'); appState.hoverCharIdx = -1; appState.rosterPage = p; renderSelectUI(); }; }
  document.getElementById('presetBorutoBtn').onclick = () => { sfx.play('select'); appState.hoverCharIdx = -1; appState.rosterPage = 4; appState.p1Team = [findCharIdx('boruto'), findCharIdx('sarada'), findCharIdx('mitsuki')]; appState.p2Team = [findCharIdx('kawaki'), findCharIdx('momoshiki'), findCharIdx('isshiki')]; appState.stageIdx = findStageIdx('moon'); if (ASSETS) document.getElementById('selectScreen').style.backgroundImage = `url(${ASSETS.stages.moon})`; if (appState.mode === 'online' && net.connected && netApi) netApi.sendSelectSync(); renderSelectUI(); };
  document.getElementById('presetAkatsukiBtn').onclick = () => { sfx.play('select'); appState.hoverCharIdx = -1; appState.rosterPage = 3; appState.p1Team = [findCharIdx('itachi'), findCharIdx('pain'), findCharIdx('obito')]; appState.p2Team = [findCharIdx('konan'), findCharIdx('deidara'), findCharIdx('kisame')]; appState.stageIdx = findStageIdx('rain'); if (ASSETS) document.getElementById('selectScreen').style.backgroundImage = `url(${ASSETS.stages.rain})`; if (appState.mode === 'online' && net.connected && netApi) netApi.sendSelectSync(); renderSelectUI(); };
  document.getElementById('presetSanninBtn').onclick = () => { sfx.play('select'); appState.hoverCharIdx = -1; appState.rosterPage = 2; appState.p1Team = [findCharIdx('jiraiya'), findCharIdx('tsunade'), findCharIdx('orochimaru')]; appState.p2Team = [findCharIdx('hashirama'), findCharIdx('tobirama'), findCharIdx('minato')]; appState.stageIdx = findStageIdx('myoboku'); if (ASSETS) document.getElementById('selectScreen').style.backgroundImage = `url(${ASSETS.stages.myoboku})`; if (appState.mode === 'online' && net.connected && netApi) netApi.sendSelectSync(); renderSelectUI(); };
  const onlineFmtBtn = document.getElementById('onlineFormatBtn');
  if (onlineFmtBtn) {
    onlineFmtBtn.onclick = () => {
      sfx.play('select');
      if (netApi && typeof netApi.setOnlineFormat === 'function') netApi.setOnlineFormat(appState.onlineIsTurns ? '1v1' : '3v3');
      else { appState.onlineIsTurns = !appState.onlineIsTurns; if (appState.mode === 'online' && net.connected && netApi) netApi.sendSelectSync(); }
      renderSelectUI();
    };
  }
  const _rgBtn = document.getElementById('ruleGimmickBtn');
  if (_rgBtn) _rgBtn.onclick = () => {
    sfx.play('select');
    if (appState.mode === 'train') appState.trainGimmicks = !appState.trainGimmicks;
    else appState.gimmicksEnabled = !appState.gimmicksEnabled;
    renderSelectUI();
  };
  const _rtBtn = document.getElementById('ruleTimeBtn');
  if (_rtBtn) _rtBtn.onclick = () => {
    sfx.play('select');
    const opts = [60, 99, 180, 0];
    const cur = appState.matchTimeSec == null ? 99 : appState.matchTimeSec;
    appState.matchTimeSec = opts[(opts.indexOf(cur) + 1) % opts.length];
    renderSelectUI();
  };
  const _rhBtn = document.getElementById('ruleHpBtn');
  if (_rhBtn) _rhBtn.onclick = () => {
    sfx.play('select');
    appState.hpBars = ((appState.hpBars || 1) % 3) + 1;
    renderSelectUI();
  };
  const _rrBtn = document.getElementById('ruleRoundsBtn');
  if (_rrBtn) _rrBtn.onclick = () => {
    sfx.play('select');
    appState.roundsToWin = ((appState.roundsToWin || 2) % 3) + 1;
    renderSelectUI();
  };
  document.querySelectorAll('#rivalBar [data-rival]').forEach(btn => {
    btn.onclick = () => {
      const rv = RIVAL_MATCHUPS.find(r => r.id === btn.dataset.rival);
      if (!rv) return;
      sfx.play('super'); appState.hoverCharIdx = -1;
      appState.p1Team[0] = findCharIdx(rv.p1);
      appState.p2Team[0] = findCharIdx(rv.p2);
      appState.stageIdx = findStageIdx(rv.stage);
      if (ASSETS && ASSETS.stages[rv.stage]) document.getElementById('selectScreen').style.backgroundImage = `url(${ASSETS.stages[rv.stage]})`;
      if (appState.mode === 'online' && net.connected && netApi) netApi.sendSelectSync();
      renderSelectUI();
    };
  });
  document.getElementById('backTitleBtn').onclick = () => { sfx.play('select'); setScreen('title'); };
  document.getElementById('startBattleBtn').onclick = () => {
    sfx.play('super');
    if (appState.mode === 'online' && net.connected && netApi) {
      if (net.role === 'guest') return;
      netApi.sendStartBattle();
    } else {
      startBattleMatch();
    }
  };"""
    html = must_replace(html, old_presets, new_presets, 'presets + rival bar + match rules + startBattleBtn')

    # -------------------------------------------------------------------------
    # 19. REPLACE L3050-3520 NETWORKING WITH TEAM 5 NETCODE V2 + 3V3 SYNC +
    #     mainLoop + READ-ONLY __STORM_INSPECT__ / __STORM_TEST_API__!
    # -------------------------------------------------------------------------
    hd26_json = json.dumps(HD2D_26_IDS)
    netcode_and_mainloop = f"""  // === TEAM 5: NETCODE V2 WIRING (3-BROKER MQTT + TRICKLE-ICE P2P + FULL SNAPSHOT + 3V3 SYNC) ===
  const netApi = window.NETCODE_V2.createNetcodeV2({{
    getBattle: () => battle,
    setBattle: (b) => {{ battle = b; }},
    getAppState: () => appState,
    getCharacters: () => CHARACTERS,
    getStages: () => STAGES,
    getAssists: () => ASSISTS,
    getAssets: () => ASSETS,
    getSfx: () => sfx,
    getCanvas: () => canvas,
    WORLD_W, GROUND_Y, P1_KEYS, isDown, isJust,
    getFrameGp1: () => frameGp1,
    getSpritePoseIndex,
    renderSelectUI, setScreen, startBattleMatch, showResultModal,
    updateBattle, updateCamera, updateParticles,
    spawnCustomSubVfx, spawnEnhancedSubVfx, spawnParticles,
    serializeNewStageState: (b) => {{
      const st = (typeof serializeNewStageState === 'function') ? serializeNewStageState(b) : null;
      const t3 = serializeTeam3v3State(b);
      return {{ st, t3 }};
    }},
    applyNewStageState: (b, wrap) => {{
      if (!wrap) return;
      if (wrap.st && typeof applyNewStageState === 'function') applyNewStageState(b, wrap.st);
      if (wrap.t3) applyTeam3v3State(b, wrap.t3, CHARACTERS);
    }}
  }});
  const net = netApi.net;
  const sendNet = netApi.sendNet;
  netApi.bindUI();
  netApi.checkUrlAutoJoin();

  // Read-only Inspection & Deterministic E2E Verification Hooks (Compatible with BOTH single-player & 2-tab online QA!)
  const HD2D_26_IDS = {hd26_json};
  window.__STORM_INSPECT__ = () => {{
    const missingSprites = [], missingAwakenSprites = [], missingStages = [], missingVfx = [], eraMissing = [], rangeMissing = [];
    const seenUri = new Map(), dupSprites = [], reaches = new Set();
    for (const c of CHARACTERS) {{
      const im = IMG_SPRITES[c.id];
      if (!im || !im.complete || !(im.naturalWidth > 0 || im.width > 0)) missingSprites.push(c.id);
      if (ASSETS && ASSETS.sprites && ASSETS.sprites[c.id]) {{
        const u = ASSETS.sprites[c.id];
        if (seenUri.has(u)) dupSprites.push([seenUri.get(u), c.id]); else seenUri.set(u, c.id);
      }}
      if (c.awakenSpriteId) {{
        const aim = IMG_SPRITES[c.awakenSpriteId];
        if (!aim || !aim.complete || !(aim.naturalWidth > 0 || aim.width > 0)) missingAwakenSprites.push(c.awakenSpriteId);
      }}
      if (!c.era) eraMissing.push(c.id);
      const rp = (SILKY_MOD && SILKY_MOD.getCharRangeProfile) ? SILKY_MOD.getCharRangeProfile(c.id, false) : c.rangeProfile;
      if (!rp || !rp.meleeReach) rangeMissing.push(c.id); else reaches.add(rp.meleeReach);
    }}
    for (const st of STAGES) {{
      const im = IMG_STAGES[st.id];
      if (!im || !im.complete || !(im.naturalWidth > 0)) missingStages.push(st.id);
    }}
    for (const vk of Object.keys(IMG_VFX)) {{
      const im = IMG_VFX[vk];
      if (!im || !im.complete || !(im.naturalWidth > 0)) missingVfx.push(vk);
    }}
    const new13Ids = ['kiba_kid','shino_kid','hinata_kid','shikamaru_kid','choji_kid','ino_kid','rocklee_kid','neji_kid','tenten_kid','gaara_kid','kakashi_kid','obito_kid','adult_sasuke'];
    const new13Dims = {{}}, new14Dims = {{}}, hd26Dims = {{}};
    for (const id of new13Ids) {{ const im = IMG_SPRITES[id]; if (im && im.complete) new13Dims[id] = [im.naturalWidth || im.width, im.naturalHeight || im.height]; }}
    for (const id of [...new13Ids, 'sixtails_naruto']) {{ const im = IMG_SPRITES[id]; if (im && im.complete) new14Dims[id] = [im.naturalWidth || im.width, im.naturalHeight || im.height]; }}
    for (const id of HD2D_26_IDS) {{ const im = IMG_SPRITES[id]; if (im && im.complete) hd26Dims[id] = [im.naturalWidth || im.width, im.naturalHeight || im.height]; }}
    const hdSpritesHDIds = Object.keys(IMG_SPRITES).filter(k => {{ const im = IMG_SPRITES[k]; const w = im && (im.naturalWidth || im.width), h = im && (im.naturalHeight || im.height); return im && im.complete && ((w === 512 && h === 64) || (w === 768 && h === 96)); }});
    const newStageIds = ['forest_death','hokage_rock','myoboku','uchiha_shrine','naruto_bridge','suna_arena'];
    const newStageDims = {{}};
    for (const id of newStageIds) {{ const im = IMG_STAGES[id]; if (im && im.complete) newStageDims[id] = [im.naturalWidth, im.naturalHeight]; }}
    const hdPortraitsCount = ASSETS && ASSETS.portraits ? Object.keys(ASSETS.portraits).length : 0;
    const portraitsLoadedCount = ASSETS && ASSETS.portraits ? Object.keys(ASSETS.portraits).filter(k => {{ const im = IMG_PORTRAITS[k]; return im && im.complete && im.naturalWidth > 0; }}).length : 0;
    const ni = netApi.getInspectState ? netApi.getInspectState() : {{}};
    return {{
      ...ni,
      screen: appState.screen, mode: appState.mode,
      charCount: CHARACTERS.length, characterCount: CHARACTERS.length, stageCount: STAGES.length,
      totalSpritesCount: ASSETS && ASSETS.sprites ? Object.keys(ASSETS.sprites).length : 0,
      hdSpritesHDCount: hdSpritesHDIds.length, hdSpritesHDIds,
      vfxKeys: Object.keys(IMG_VFX), hdPortraitsCount, portraitsLoadedCount,
      missingSprites, missingAwakenSprites, duplicatePlayableSprites: dupSprites,
      missingStages, missingVfx, eraMissing, rangeMissing, distinctMeleeReaches: reaches.size,
      hasLegacyCinematic: (typeof startAnimeCinematic === 'function' || typeof renderAnimeCinematic === 'function'),
      new13Dims, new14Dims, hd26Dims, newStageDims,
      p1SelectedId: CHARACTERS[appState.p1Team[0]] ? CHARACTERS[appState.p1Team[0]].id : '',
      p2SelectedId: CHARACTERS[appState.p2Team[0]] ? CHARACTERS[appState.p2Team[0]].id : '',
      selectedStageId: appState.stageIdx >= 0 && STAGES[appState.stageIdx] ? STAGES[appState.stageIdx].id : 'random',
      netConnected: !!net.connected, netRole: net.role, netTransport: net.transport, netPingMs: net.pingMs, netRoomCode: net.roomCode,
      isTurns: battle ? !!battle.isTurns : false,
      stageId: battle && battle.stage ? battle.stage.id : '',
      phase: battle ? battle.phase : '',
      battlePhase: battle ? battle.phase : '',
      battleCinematicActive: !!(battle && battle.cinematic),
      battleUltFinishActive: !!(battle && battle.ultFinish),
      ultFinishActive: !!(battle && battle.ultFinish),
      bannerText: battle ? battle.bannerText : '',
      bannerSub: battle ? battle.bannerSub : '',
      p1Id: battle && battle.p1 ? battle.p1.def.id : '',
      p2Id: battle && battle.p2 ? battle.p2.def.id : '',
      p1Hp: battle && battle.p1 ? Math.round(battle.p1.hp) : 0,
      p2Hp: battle && battle.p2 ? Math.round(battle.p2.hp) : 0,
      p1X: battle && battle.p1 ? Math.round(battle.p1.x) : 0,
      p1Y: battle && battle.p1 ? Math.round(battle.p1.y) : 0,
      p2X: battle && battle.p2 ? Math.round(battle.p2.x) : 0,
      p2Y: battle && battle.p2 ? Math.round(battle.p2.y) : 0,
      p1State: battle && battle.p1 ? battle.p1.state : '',
      p2State: battle && battle.p2 ? battle.p2.state : '',
      p1Facing: battle && battle.p1 ? battle.p1.facing : 0,
      p2Facing: battle && battle.p2 ? battle.p2.facing : 0,
      p1Energy: battle && battle.p1 ? Math.round(battle.p1.energy * 10) / 10 : 0,
      p2Energy: battle && battle.p2 ? Math.round(battle.p2.energy * 10) / 10 : 0,
      p1GuardMeter: battle && battle.p1 ? Math.round(battle.p1.guardMeter) : 0,
      p2GuardMeter: battle && battle.p2 ? Math.round(battle.p2.guardMeter) : 0,
      p1ShieldFlash: battle && battle.p1 ? (battle.p1.shieldFlash || 0) : 0,
      p2ShieldFlash: battle && battle.p2 ? (battle.p2.shieldFlash || 0) : 0,
      p1DashCd: battle && battle.p1 ? (battle.p1.dashCd || 0) : 0,
      p1AirDashesUsed: battle && battle.p1 ? (battle.p1.airDashesUsed || 0) : 0,
      p1AirComboUsed: !!(battle && battle.p1 && battle.p1.airComboUsed),
      p1FastFall: !!(battle && battle.p1 && battle.p1.fastFall),
      p1Vy: battle && battle.p1 ? Math.round(battle.p1.vy * 10) / 10 : 0,
      p2Vy: battle && battle.p2 ? Math.round(battle.p2.vy * 10) / 10 : 0,
      p1Invuln: battle && battle.p1 ? (battle.p1.invuln || 0) : 0,
      p2Invuln: battle && battle.p2 ? (battle.p2.invuln || 0) : 0,
      p1ComboTaken: battle && battle.p1 ? (battle.p1.comboTaken || 0) : 0,
      p2ComboTaken: battle && battle.p2 ? (battle.p2.comboTaken || 0) : 0,
      p1Hitstun: battle && battle.p1 ? (battle.p1.hitstun || 0) : 0,
      p2Hitstun: battle && battle.p2 ? (battle.p2.hitstun || 0) : 0,
      p1HitConnected: !!(battle && battle.p1 && battle.p1.hitConnected),
      p2HitConnected: !!(battle && battle.p2 && battle.p2.hitConnected),
      p1StateTimer: battle && battle.p1 ? (battle.p1.stateTimer || 0) : 0,
      p2StateTimer: battle && battle.p2 ? (battle.p2.stateTimer || 0) : 0,
      p1StateDur: battle && battle.p1 ? (battle.p1.stateDur || 0) : 0,
      p2StateDur: battle && battle.p2 ? (battle.p2.stateDur || 0) : 0,
      p1UpdraftCd: battle && battle.p1 ? (battle.p1.updraftCd || 0) : 0,
      p2UpdraftCd: battle && battle.p2 ? (battle.p2.updraftCd || 0) : 0,
      p1PendingKnockdown: !!(battle && battle.p1 && battle.p1.pendingKnockdown),
      p2PendingKnockdown: !!(battle && battle.p2 && battle.p2.pendingKnockdown),
      p1SubGauge: battle && battle.p1 ? Math.round(battle.p1.subGauge || 0) : 0,
      p2SubGauge: battle && battle.p2 ? Math.round(battle.p2.subGauge || 0) : 0,
      p1MoveFeed: battle && battle.p1 && battle.p1.moveFeed ? {{ text: battle.p1.moveFeed.text, tag: battle.p1.moveFeed.tag }} : null,
      p2MoveFeed: battle && battle.p2 && battle.p2.moveFeed ? {{ text: battle.p2.moveFeed.text, tag: battle.p2.moveFeed.tag }} : null,
      p1LastExchangeTag: battle && battle.p1 ? (battle.p1.lastExchangeTag || '') : '',
      camZoom: battle ? Math.round(battle.camZoom * 1000) / 1000 : 1,
      superFlashActive: !!(battle && battle.superFlash),
      superFlashMoveSlot: battle && battle.superFlash ? (battle.superFlash.moveSlot || '') : '',
      superFlashMoveName: battle && battle.superFlash ? (battle.superFlash.moveName || '') : '',
      superFlashDirBadge: battle && battle.superFlash ? (battle.superFlash.dirBadge || '') : '',
      superBanner: battle && battle.superBanner ? {{ name: battle.superBanner.name, badge: battle.superBanner.badge, timer: battle.superBanner.timer }} : null,
      victoryActive: !!(battle && battle.v12Victory && battle.v12Victory.started),
      p1Awakened: !!(battle && battle.p1 && battle.p1.awakened),
      p2Awakened: !!(battle && battle.p2 && battle.p2.awakened),
      p1ActiveSpriteId: battle && battle.p1 ? getActiveSpriteIdSafe(battle.p1) : '',
      p2ActiveSpriteId: battle && battle.p2 ? getActiveSpriteIdSafe(battle.p2) : '',
      p1AwakenSpriteId: battle && battle.p1 ? (battle.p1._netAwakenSpriteId || (battle.p1.awakened && battle.p1.def.awakenSpriteId ? battle.p1.def.awakenSpriteId : '')) : '',
      p2AwakenSpriteId: battle && battle.p2 ? (battle.p2._netAwakenSpriteId || (battle.p2.awakened && battle.p2.def.awakenSpriteId ? battle.p2.def.awakenSpriteId : '')) : '',
      p1TeamActiveIdx: battle && battle.teams ? battle.teams[1].activeIdx : 0,
      p1TeamBond: battle && battle.teams && battle.teams[1].bond ? battle.teams[1].bond.id : null,
      projectilesCount: battle && battle.projectiles ? battle.projectiles.length : 0,
      floatingTexts: battle && battle.floatingTexts ? battle.floatingTexts.map(f => f.text) : [],
      recentFloatingTexts: battle && battle.recentFloatingLog ? battle.recentFloatingLog.slice(-40) : [],
      netStats: ni
    }};
  }};
  window.__STORM_TEST_API__ = {{
    setupMatch(mode, p1Id, p2Id, stageId, p1Extra, p2Extra) {{
      appState.mode = mode || 'train';
      appState.p1Team = [findCharIdx(p1Id), findCharIdx((p1Extra && p1Extra[0]) || 'sasuke'), findCharIdx((p1Extra && p1Extra[1]) || 'sakura')];
      appState.p2Team = [findCharIdx(p2Id), findCharIdx((p2Extra && p2Extra[0]) || 'pain'), findCharIdx((p2Extra && p2Extra[1]) || 'madara')];
      appState.stageIdx = findStageIdx(stageId);
      startBattleMatch();
    }},
    forceFightState(p1Energy = 300, p1Hp = null, p2Hp = null, gapX = 110) {{
      if (!battle) return;
      battle.phase = 'fight'; battle.phaseTimer = 0; battle.bannerTimer = 0;
      battle.hitstop = 0; battle.slowMo = 0; battle.superFlash = null; battle.superBanner = null; battle.projectiles = []; battle.v12Victory = null;
      if (typeof gapX === 'number') {{
        battle.p1.x = WORLD_W * 0.5 - gapX * 0.5; battle.p2.x = WORLD_W * 0.5 + gapX * 0.5;
        battle.p1.y = GROUND_Y; battle.p2.y = GROUND_Y;
      }}
      battle.p1.vx = 0; battle.p2.vx = 0; battle.p1.vy = 0; battle.p2.vy = 0;
      battle.p1.facing = 1; battle.p2.facing = -1;
      [battle.p1, battle.p2].forEach(f => {{
        f.state = 'idle'; f.stateTimer = 0; f.stateDur = 0; f.hitChecked = false; f.hitConnected = false;
        f.invuln = 0; f.dashCd = 0; f.airDashesUsed = 0; f.airDash = false; f.airComboUsed = false; f.airHoverUsed = false; f.airAtkCd = 0; f.fastFall = false;
        f.guardMeter = 100; f.shieldFlash = 0; f.comboTaken = 0; f.hurtGraceTimer = 0; f.pendingKnockdown = false; f.updraftCd = 0; f.whiffPenaltyApplied = false; f.subGauge = 400;
        f.moveFeed = null; f.lastExchangeTag = ''; f.prevLeft = false; f.prevRight = false; f.lastDir = 0; f.subReactTimer = 0;
        f.buf = {{ atk:0, spec:0, sup:0, jump:0, dash:0 }};
      }});
      if (typeof p1Energy === 'number') {{ battle.p1.energy = p1Energy; if (appState.mode === 'online') battle.p2.energy = p1Energy; }}
      battle.p1.awakenGauge = 100;
      if (appState.mode === 'online') battle.p2.awakenGauge = 100;
      else battle.p2.awakenGauge = 0;
      if (typeof p1Hp === 'number') {{ battle.p1.hp = p1Hp; battle.p1.displayHp = p1Hp; }}
      if (typeof p2Hp === 'number') {{ battle.p2.hp = p2Hp; battle.p2.displayHp = p2Hp; }}
    }},
    getCharIds() {{ return CHARACTERS.map(c => c.id); }},
    stepFrames(n = 1) {{
      for (let i = 0; i < n; i++) {{
        updateBattle();
        justPressed.clear();
      }}
    }},
    setPositions(p1x, p1y, p2x, p2y, p1Facing, p2Facing) {{
      if (!battle) return;
      if (typeof p1x === 'number') battle.p1.x = p1x;
      if (typeof p1y === 'number') {{ battle.p1.y = p1y; battle.p1.prevY = p1y; }}
      if (typeof p2x === 'number') battle.p2.x = p2x;
      if (typeof p2y === 'number') {{ battle.p2.y = p2y; battle.p2.prevY = p2y; }}
      if (typeof p1Facing === 'number') battle.p1.facing = p1Facing;
      if (typeof p2Facing === 'number') battle.p2.facing = p2Facing;
    }},
    getProjectiles() {{
      return battle && battle.projectiles ? battle.projectiles.map(p => ({{ owner: p.owner, kind: p.kind, x: Math.round(p.x), y: Math.round(p.y), vx: p.vx, vy: p.vy, homing: p.homing || 0, isUlt: !!p.isUlt }})) : [];
    }},
    triggerP1Awaken() {{
      if (!battle) return;
      battle.p1.awakenGauge = 100;
      triggerAwakening(battle.p1, battle.p2, false);
    }},
    triggerP2Sub() {{ if (battle) performSubstitution(battle.p2, battle.p1); }},
    spawnTestMangaSfx(txt) {{ if (battle) spawnMangaSfx(WORLD_W * 0.5, 320, txt || 'ドォォン!!', '#fde047', 30); }},
    breakFirstPillar() {{
      if (!battle || !battle.stage || !battle.stage.platforms) return false;
      const pl = battle.stage.platforms.find(p => p.breakable);
      if (!pl) return false;
      pl.hp = 0; pl.broken = true; pl.respawnTimer = 290; pl.x = -9999;
      return true;
    }},
    triggerTestUltFinish() {{
      if (!battle) return false;
      battle.phase = 'fight';
      battle.p2.hp = 0;
      const isUlt = true;
      if (battle.p2.hp <= 0 && isUlt) triggerUltimateFinish(battle.p1, battle.p2, '#facc15');
      return true;
    }},
    selectOnline(p1Id, p2Id, stageId, is3v3) {{
      if (typeof is3v3 === 'boolean') appState.onlineIsTurns = is3v3;
      if (p1Id) appState.p1Team[0] = findCharIdx(p1Id);
      if (p2Id) appState.p2Team[0] = findCharIdx(p2Id);
      if (stageId) appState.stageIdx = findStageIdx(stageId);
      renderSelectUI();
      if (netApi && netApi.syncOnlineSelectUI) netApi.syncOnlineSelectUI();
      if (net.connected && netApi) netApi.sendSelectSync(true);
    }},
    pickMyChar(charId) {{
      const i = findCharIdx(charId);
      if (net.role === 'guest') appState.p2Team[0] = i;
      else appState.p1Team[0] = i;
      renderSelectUI();
      if (netApi && netApi.syncOnlineSelectUI) netApi.syncOnlineSelectUI();
      if (net.connected && netApi) netApi.sendSelectSync(false);
      return true;
    }},
    pickStage(stageId) {{
      appState.stageIdx = findStageIdx(stageId);
      renderSelectUI();
      if (netApi && netApi.syncOnlineSelectUI) netApi.syncOnlineSelectUI();
      if (net.connected && netApi) netApi.sendSelectSync(false);
      return true;
    }},
    setOnlineFormat(fmt) {{
      if (netApi && typeof netApi.setOnlineFormat === 'function') return netApi.setOnlineFormat(fmt);
      appState.onlineIsTurns = (fmt === '3v3' || fmt === true);
      renderSelectUI();
      return appState.onlineIsTurns;
    }}
  }};

  let lastTime = performance.now(), acc = 0, previewTick = 0;
  const STEP = 1000 / 60;
  function mainLoop(now) {{
    const dt = Math.min(50, now - lastTime); lastTime = now; acc += dt;
    while (acc >= STEP) {{
      previewTick++;
      frameGp1 = pollGamepad(0); frameGp2 = pollGamepad(1);
      if (appState.screen === 'battle' && (frameGp1.pauseTap || frameGp2.pauseTap)) togglePause();
      else if (appState.screen === 'title' && (frameGp1.pauseTap || frameGp1.jump)) {{ sfx.play('select'); appState.mode = 'train'; setScreen('select'); }}
      else if (appState.screen === 'select' && frameGp1.pauseTap) {{ sfx.play('super'); startBattleMatch(); }}
      if (appState.mode === 'online' && net.connected) {{
        netApi.stepOnlineTick();
      }} else if (appState.screen === 'battle') {{
        updateBattle();
      }}
      justPressed.clear(); acc -= STEP;
    }}
    renderBattle(); renderSelectPreviews(previewTick);
    requestAnimationFrame(mainLoop);
  }}
  preloadCharForms(
    [...(appState.p1Team || []).map(i => CHARACTERS[i]), ...(appState.p2Team || []).map(i => CHARACTERS[i])],
    [ASSISTS[appState.p1AssistIdx], ASSISTS[appState.p2AssistIdx]]
  );
  requestAnimationFrame(mainLoop);
}})();
</script>
</body>
</html>
"""
    html = replace_block(html, "\n  const net = {\n    role: null, // 'host' | 'guest' | null", '</html>', '\n' + netcode_and_mainloop, 'netcode_v2 + mainLoop', include_end=True)

    # Upgrade gameCanvas to True 1080p (1920x1080) & enable smooth high-quality HD rendering across entire HTML
    html = html.replace('<canvas id="gameCanvas" width="960" height="540"', '<canvas id="gameCanvas" width="1920" height="1080"')
    html = html.replace('image-rendering: pixelated', 'image-rendering: auto')
    html = html.replace('imageSmoothingEnabled = false', 'imageSmoothingEnabled = true')
    html = html.replace('max-width: 960px', 'max-width: 1920px').replace('max-width:960px', 'max-width:1920px')
    html = html.replace('max-width: 1120px', 'max-width: 1920px').replace('max-width:1120px', 'max-width:1920px')
    html = html.replace('max-width: 1200px', 'max-width: 1920px').replace('max-width:1200px', 'max-width:1920px')

    OUT_HTML.write_text(html, encoding='utf-8')
    out_bytes = len(html.encode('utf-8'))
    print(f"[BUILD] Wrote {OUT_HTML} ({out_bytes:,} bytes / {out_bytes / (1024*1024):.2f} MB)")

    # Immediate JS syntax check via node --check
    scripts = re.findall(r'<script[^>]*>(.*?)</script>', html, flags=re.S)
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as tf:
        tf.write(scripts[0])
        tf_path = tf.name
    proc = subprocess.run(['node', '--check', tf_path], capture_output=True, text=True)
    Path(tf_path).unlink(missing_ok=True)
    if proc.returncode != 0:
        print("[ERROR] node --check FAILED:\n", proc.stderr)
        return 1
    print(f"[PASS] node --check passed cleanly ({len(scripts[0]):,} JS chars)!")
    return 0


if __name__ == '__main__':
    assets_str = build_assets()
    sys.exit(build_html(assets_str))
