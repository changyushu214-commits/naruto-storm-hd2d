#!/usr/bin/env python3
"""
work/team10_stages/inject.py — @stages-art v12 injector.

Supports:
  1) Preferred v12 plugin contract (called by work/team4_integration/build_v12.py):
       inject(html: str, ctx) -> str
     - Registers all 18 HD stage images (1920x1080 WebP) for 'pages' mode,
       with compressed 1280x720 WebP single_src fallback for 'single' mode.
     - Injects stages_v12.js before the main game script.
     - Hooks drawHD2DStage via ctx.add_main_tail (safe inside the main IIFE,
       guarded on window.STAGES_V12, progressive fallback to old stage art
       while loading) and optionally hooks STAGES_V12.drawFore in renderBattle.
  2) Legacy CLI fallback:
       python3 inject.py in.html out.html
     Embeds compressed lite WebPs as data URIs + stages_v12.js + hooks.
"""
from __future__ import annotations

import base64
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
STAGE_IDS = [
    'forest_death', 'hokage_rock', 'myoboku', 'uchiha_shrine',
    'naruto_bridge', 'suna_arena', 'otsutsuki', 'moon',
    'godtree', 'cloud', 'bridge', 'war',
    'chunin', 'ice', 'rain', 'konoha',
    'valley', 'hideout',
]

MAIN_TAIL_GLUE = r"""
  /* === TEAM 10 (STAGES_V12) HOOK === */
  try {
    if (window.STAGES_V12 && typeof drawHD2DStage === 'function') {
      const _origDrawHD2DStage_v12 = drawHD2DStage;
      drawHD2DStage = function (c, stage, tick) {
        if (window.STAGES_V12 && stage && window.STAGES_V12.has(stage.id)) {
          const cx = (typeof battle !== 'undefined' && battle) ? battle.camX : (typeof WORLD_W !== 'undefined' ? WORLD_W * 0.5 : 640);
          const cy = (typeof battle !== 'undefined' && battle) ? battle.camY : 300;
          const drew = window.STAGES_V12.draw(c, stage.id, cx, cy, tick);
          if (drew) {
            if (typeof drawHD2DStageAtmosphere === 'function') drawHD2DStageAtmosphere(c, stage, tick, cx);
            if (typeof drawStagePlatformsAndGimmicks === 'function') drawStagePlatformsAndGimmicks(c, stage, tick);
            return;
          }
        }
        _origDrawHD2DStage_v12(c, stage, tick);
      };
      // Preload active stage when battle starts (non-blocking)
      if (typeof startBattle === 'function') {
        const _origStartBattle_v12 = startBattle;
        startBattle = function () {
          const res = _origStartBattle_v12.apply(this, arguments);
          try {
            if (window.STAGES_V12 && typeof battle !== 'undefined' && battle && battle.stage) {
              window.STAGES_V12.load(battle.stage.id);
            }
          } catch (_) {}
          return res;
        };
      }
    }
  } catch (e) { console.warn('[STAGES_V12] hook error', e); }
"""

FORE_HOOK_OLD = "    for (const ft of battle.floatingTexts) {"
FORE_HOOK_NEW = (
    "    if (window.STAGES_V12 && battle && battle.stage) "
    "window.STAGES_V12.drawFore(ctx, battle.stage.id, battle.camX, battle.camY, battle.ambientTick);\n"
    "    for (const ft of battle.floatingTexts) {"
)


def inject(html: str, ctx) -> str:
    """Plugin entrypoint for build_v12.py."""
    hd_dir = HERE / 'assets' / 'hd'
    lite_dir = HERE / 'assets' / 'lite'
    added = 0
    for sid in STAGE_IDS:
        hd_p = hd_dir / f'{sid}.webp'
        lite_p = lite_dir / f'{sid}.webp'
        if not hd_p.exists():
            raise FileNotFoundError(f"Missing HD stage asset: {hd_p}")
        ctx.add_asset(
            f'stages/{sid}.webp',
            hd_p,
            mime='image/webp',
            single_src=lite_p if lite_p.exists() else hd_p,
        )
        added += 1

    runtime_js = (HERE / 'stages_v12.js').read_text(encoding='utf-8')
    ctx.add_script('stages_v12', runtime_js)
    ctx.add_main_tail('stages_v12_glue', MAIN_TAIL_GLUE)

    # Optional foreground parallax hook inside renderBattle (soft check so core-combat edits never break build)
    if html.count(FORE_HOOK_OLD) == 1:
        html = html.replace(FORE_HOOK_OLD, FORE_HOOK_NEW, 1)
        ctx.log(f"added {added} stages + drawHD2DStage tail + drawFore hook")
    else:
        ctx.log(f"added {added} stages + drawHD2DStage tail (drawFore anchor not unique, skipped)")
    return html


def main():
    if len(sys.argv) != 3:
        print("Usage: inject.py <in.html> <out.html>", file=sys.stderr)
        sys.exit(2)
    in_path, out_path = Path(sys.argv[1]), Path(sys.argv[2])
    html = in_path.read_text(encoding='utf-8')
    lite_dir = HERE / 'assets' / 'lite'
    sources = {}
    for sid in STAGE_IDS:
        p = lite_dir / f'{sid}.webp'
        b64 = base64.b64encode(p.read_bytes()).decode('ascii')
        sources[sid] = f'data:image/webp;base64,{b64}'
    runtime_js = (HERE / 'stages_v12.js').read_text(encoding='utf-8')
    boot = f"<script>\n{runtime_js}\nwindow.STAGES_V12.setSources({json.dumps(sources)});\n</script>\n"
    marker = '<script>\n(() => {'
    if marker not in html:
        raise RuntimeError(f"Could not find main script marker {marker!r}")
    html = html.replace(marker, boot + marker, 1)
    idx = html.rfind('})();')
    if idx < 0:
        raise RuntimeError("Could not find main IIFE end '})();'")
    html = html[:idx] + MAIN_TAIL_GLUE + '\n' + html[idx:]
    if html.count(FORE_HOOK_OLD) == 1:
        html = html.replace(FORE_HOOK_OLD, FORE_HOOK_NEW, 1)
    out_path.write_text(html, encoding='utf-8')
    print(f"[stages_v12 legacy] wrote {out_path} ({len(html) // 1024} KB)")


if __name__ == '__main__':
    main()
