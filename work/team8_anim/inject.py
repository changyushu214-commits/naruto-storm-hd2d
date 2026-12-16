#!/usr/bin/env python3
"""work/team8_anim/inject.py — injects ANIM_V12 runtime + 96-form HD rig atlases.

Supports both:
  * v12 plugin contract: `inject(html, ctx) -> html` (called by build_v12.py)
    - pages mode: external WebP atlases in dist/pages/assets/v12/anim/
    - single mode: compact WebP atlases lazily decoded from <template id="v12-embed">
  * legacy CLI: `python3 inject.py in.html out.html` (embeds compact rig + script)
"""
from __future__ import annotations

import base64
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ATLAS_HD = HERE / 'atlas'
ATLAS_SINGLE = HERE / 'atlas_single'
ATLAS48_HD = HERE / 'atlas48'
ATLAS48_SINGLE = HERE / 'atlas48_single'
PORTRAITS48_DIR = HERE / 'portraits48'
RUNTIME_JS = HERE / 'anim_v12.js'

ANIM_TAIL_JS = r"""
    // ANIM_V12 integration glue inside main game IIFE:
    // - handles reflections, skips duplicate old afterimages when ANIM_V12 owns them,
    //   and falls back cleanly to old drawRealSprite while an atlas is still loading.
    if (window.ANIM_V12 && typeof drawRealSprite === 'function') {
      const _v12_drawReal = drawRealSprite;
      drawRealSprite = function (c, f, x, y, facing, poseIdx, animTick, awakened, alpha, isReflection) {
        const A = window.ANIM_V12;
        if (A && A.enabled && f && f.def) {
          const a = (alpha == null) ? 1 : alpha;
          if (isReflection) {
            if (A.drawFighter(c, f, x, y, 1, { alpha: a, reflect: true, noTrail: true })) return;
          } else if (a < 0.99 && A.ownsAfterimages(f)) {
            return; // ANIM_V12 renders its own smooth part-rigged afterimages
          } else if (a >= 0.99) {
            // Draw shadow only if caller hasn't already (core-combat calls ANIM_V12.drawFighter directly)
            if (A.drawFighter(c, f, x, y, 1, { alpha: a })) return;
          }
        }
        return _v12_drawReal.apply(this, arguments);
      };
    }
    if (window.ANIM_V12 && typeof getSpriteFrameDims === 'function') {
      const _v12_dims = getSpriteFrameDims;
      getSpriteFrameDims = function (sheet) {
        if (sheet && sheet.__v12Cols && sheet.__v12Rows) {
          const sw = sheet.naturalWidth || sheet.width || 400;
          const sh = sheet.naturalHeight || sheet.height || 44;
          return {
            fw: Math.max(1, Math.round(sw / sheet.__v12Cols)),
            fh: Math.max(1, Math.round(sh / sheet.__v12Rows)),
            cols: sheet.__v12Cols,
            rows: sheet.__v12Rows,
            isHD: sh >= 64,
          };
        }
        return _v12_dims.apply(this, arguments);
      };
    }
    if (window.ANIM_V12 && typeof drawAssists === 'function') {
      const _v12_assists = drawAssists;
      drawAssists = function (c) {
        if (typeof battle !== 'undefined' && battle && Array.isArray(battle.assists) && window.ANIM_V12.enabled) {
          const A = window.ANIM_V12;
          let handledAll = battle.assists.length > 0;
          for (const a of battle.assists) {
            const id = a && (a.id || (a.def && a.def.id));
            if (!id || !A.ready(id)) { handledAll = false; break; }
          }
          if (handledAll) {
            for (const a of battle.assists) {
              const id = a.id || (a.def && a.def.id);
              const st = a.fired ? 'spec' : 'idle';
              A.drawForm(c, id, a.x, a.y, {
                state: st, p: a.fired ? 0.55 : 0, facing: a.facing || 1,
                height: 102, alpha: a.alpha == null ? 1 : a.alpha, noTrail: true,
                key: 'assist_' + id,
              });
            }
            return;
          }
        }
        return _v12_assists.apply(this, arguments);
      };
    }
    // v13.1: Upgrade all 78 48-frame forms with crisp 96x96 HD portraits across select grid, preview box & battle HUD
    if (window.V12 && typeof window.V12.keys === 'function') {
      const p48Keys = window.V12.keys('portraits48/');
      for (let i = 0; i < p48Keys.length; i++) {
        const k = p48Keys[i];
        if (!k.endsWith('.webp')) continue;
        const id = k.slice('portraits48/'.length, -5);
        const u = window.V12.url(k);
        if (!u) continue;
        if (typeof PORTRAIT_URLS !== 'undefined') PORTRAIT_URLS[id] = u;
        if (typeof ASSETS !== 'undefined' && ASSETS && ASSETS.portraits) ASSETS.portraits[id] = u;
        const pi = new Image();
        pi.onload = () => {
          if (typeof IMG_PORTRAITS !== 'undefined') IMG_PORTRAITS[id] = pi;
          document.querySelectorAll('img[data-pid="' + id + '"]').forEach(el => {
            if (el.getAttribute('src') !== u) el.src = u;
            el.classList.add('hd-portrait');
            el.style.imageRendering = 'auto';
          });
        };
        pi.src = u;
        if (typeof IMG_PORTRAITS !== 'undefined') IMG_PORTRAITS[id] = pi;
      }
    }
"""


def _ensure_atlases():
    if not (ATLAS_HD / 'rig.json').exists():
        raise FileNotFoundError(f"Missing {ATLAS_HD / 'rig.json'} — run tools/build_rig.py first")


def inject(html: str, ctx) -> str:
    """v12/v13 plugin entrypoint for work/team4_integration/build_v12.py."""
    _ensure_atlases()
    rig_hd = ATLAS_HD / 'rig.json'
    rig_single = (ATLAS_SINGLE / 'rig.json') if (ATLAS_SINGLE / 'rig.json').exists() else rig_hd
    ctx.add_asset('anim/rig.json', rig_hd, mime='application/json', single_src=rig_single)
    rig = json.loads(rig_hd.read_text(encoding='utf8'))
    count = 0
    for fid in sorted(rig.get('forms', {}).keys()):
        hd_p = ATLAS_HD / f'{fid}.webp'
        sg_p = (ATLAS_SINGLE / f'{fid}.webp') if (ATLAS_SINGLE / f'{fid}.webp').exists() else hd_p
        if hd_p.exists():
            ctx.add_asset(f'anim/{fid}.webp', hd_p, mime='image/webp', single_src=sg_p)
            count += 1
    count48 = 0
    m48_hd = ATLAS48_HD / 'manifest.json'
    if m48_hd.exists():
        m48_single = (ATLAS48_SINGLE / 'manifest.json') if (ATLAS48_SINGLE / 'manifest.json').exists() else m48_hd
        ctx.add_asset('anim48/manifest.json', m48_hd, mime='application/json', single_src=m48_single)
        m48 = json.loads(m48_hd.read_text(encoding='utf8'))
        for fid in sorted(m48.get('forms', {}).keys()):
            hd_p = ATLAS48_HD / f'{fid}.webp'
            sg_p = (ATLAS48_SINGLE / f'{fid}.webp') if (ATLAS48_SINGLE / f'{fid}.webp').exists() else hd_p
            if hd_p.exists():
                ctx.add_asset(f'anim48/{fid}.webp', hd_p, mime='image/webp', single_src=sg_p)
                count48 += 1
    count_p48 = 0
    if PORTRAITS48_DIR.exists():
        for p in sorted(PORTRAITS48_DIR.glob('*.webp')):
            ctx.add_asset(f'portraits48/{p.stem}.webp', p, mime='image/webp')
            count_p48 += 1
    js = RUNTIME_JS.read_text(encoding='utf8')
    ctx.add_script('anim_v12', js)
    if hasattr(ctx, 'add_main_tail'):
        ctx.add_main_tail('anim_glue', ANIM_TAIL_JS)
    ctx.log(f'anim_v12 injected ({count} 8f forms, {count48} 48f HD forms, {count_p48} HD portraits, mode={ctx.mode})')
    return html


def main():
    if len(sys.argv) < 3:
        print('Usage: inject.py <in.html> <out.html>', file=sys.stderr)
        sys.exit(2)
    _ensure_atlases()
    src_dir = ATLAS_SINGLE if (ATLAS_SINGLE / 'rig.json').exists() else ATLAS_HD
    html = Path(sys.argv[1]).read_text(encoding='utf8')
    rig_txt = (src_dir / 'rig.json').read_text(encoding='utf8')
    rig = json.loads(rig_txt)
    emb = {'anim/rig.json': ['application/json', base64.b64encode(rig_txt.encode('utf8')).decode('ascii')]}
    for fid in sorted(rig.get('forms', {}).keys()):
        p = src_dir / f'{fid}.webp'
        if p.exists():
            emb[f'anim/{fid}.webp'] = ['image/webp', base64.b64encode(p.read_bytes()).decode('ascii')]
    src48_dir = ATLAS48_SINGLE if (ATLAS48_SINGLE / 'manifest.json').exists() else ATLAS48_HD
    m48_p = src48_dir / 'manifest.json'
    count48 = 0
    if m48_p.exists():
        m48_txt = m48_p.read_text(encoding='utf8')
        m48 = json.loads(m48_txt)
        emb['anim48/manifest.json'] = ['application/json', base64.b64encode(m48_txt.encode('utf8')).decode('ascii')]
        for fid in sorted(m48.get('forms', {}).keys()):
            p = src48_dir / f'{fid}.webp'
            if p.exists():
                emb[f'anim48/{fid}.webp'] = ['image/webp', base64.b64encode(p.read_bytes()).decode('ascii')]
                count48 += 1
    count_p48 = 0
    if PORTRAITS48_DIR.exists():
        for p in sorted(PORTRAITS48_DIR.glob('*.webp')):
            emb[f'portraits48/{p.stem}.webp'] = ['image/webp', base64.b64encode(p.read_bytes()).decode('ascii')]
            count_p48 += 1
    shim = (
        '<script>window.__ANIM_EMB__=' + json.dumps(emb, separators=(',', ':')) + ';'
        'if(!window.V12){const E=window.__ANIM_EMB__,C={};window.V12={'
        'has:k=>!!E[k],keys:p=>Object.keys(E).filter(k=>!p||k.indexOf(p)===0),'
        'url:k=>E[k]?("data:"+E[k][0]+";base64,"+E[k][1]):null,'
        'json:k=>Promise.resolve(JSON.parse(atob(E[k][1]))),'
        'image:k=>{if(C[k])return C[k].complete?C[k]:null;if(!E[k])return null;'
        'const i=new Image();i.src="data:"+E[k][0]+";base64,"+E[k][1];C[k]=i;return i.complete?i:null;}};}'
        '</script>\n'
        '<script>\n' + RUNTIME_JS.read_text(encoding='utf8') + '\n</script>\n'
    )
    marker = '<script>\n(() => {'
    if marker in html:
        html = html.replace(marker, shim + marker, 1)
        end = html.index('</script>', html.index(marker))
        close = html.rfind('})();', html.index(marker), end)
        if close > 0:
            html = html[:close] + '\ntry {\n' + ANIM_TAIL_JS + '\n} catch (e) {}\n' + html[close:]
    else:
        html = html.replace('</body>', shim + '</body>', 1)
    Path(sys.argv[2]).write_text(html, encoding='utf8')
    print(f'Legacy injected {len(emb) - 1 - (1 if count48 else 0) - count_p48} 8f + {count48} 48f forms + {count_p48} HD portraits -> {sys.argv[2]} ({len(html)} bytes)')


if __name__ == '__main__':
    main()
