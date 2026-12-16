#!/usr/bin/env python3
"""VFX_V12 injector for build_v12.py (`def inject(html, ctx) -> html`).
Legacy CLI fallback: `inject.py in.html out.html`.

- Loads vfx_anim_v12.js via ctx.add_script (before main game script, defines window.VFX_V12).
- Wraps IIFE-scoped drawCustomProjectiles, spawnEnhancedHitVfx, and spawnShunshinCancelVfx
  via ctx.add_main_tail so mapped projectile kinds render via VFX_V12.drawProjectile and
  combat impacts / guard breaks / dashes spawn animated sparks & dust.
- VFX_V12.update(), VFX_V12.draw(c), and VFX_V12.fighters(...) are driven by INTEGRATION_GLUE_JS.
"""
import pathlib
import sys

HERE = pathlib.Path(__file__).parent
JS = HERE / 'vfx_anim_v12.js'

TAIL_GLUE = r"""
  (function () {
    const V = window.VFX_V12;
    if (!V) return;
    if (typeof drawCustomProjectiles === 'function') {
      const _dcp = drawCustomProjectiles;
      drawCustomProjectiles = function (c, p, tk) {
        if (p && !(p.telegraph > 0) && V.drawProjectile(c, p, tk)) return true;
        return _dcp.apply(this, arguments);
      };
    }
    if (typeof spawnEnhancedHitVfx === 'function') {
      const _eh = spawnEnhancedHitVfx;
      spawnEnhancedHitVfx = function (a, d, o) {
        _eh.apply(this, arguments);
        if (!d) return;
        try {
          const isGB = !!(o && typeof o === 'object' && o.guardBreak);
          const isHeavy = (typeof o === 'boolean') ? o : !!(o && o.heavy);
          const kind = isGB ? 'guard_shatter' : (isHeavy ? 'hit_heavy' : 'hit_light');
          V.spawn(kind, { x: d.x, y: d.y - 46, facing: (a && a.facing) || 1 });
        } catch (e) {}
      };
    }
    if (typeof spawnShunshinCancelVfx === 'function') {
      const _sh = spawnShunshinCancelVfx;
      spawnShunshinCancelVfx = function (f) {
        _sh.apply(this, arguments);
        if (!f) return;
        try {
          V.spawn('smoke_puff_anime', { x: f.x, y: f.y - 36, facing: f.facing || 1, scale: 1.05 });
          V.spawn('dust_dash', { x: f.x, y: f.y, facing: f.facing || 1 });
          V.spawn('speed_wind', { x: f.x, y: f.y - 44, facing: f.facing || 1 });
        } catch (e) {}
      };
    }
  }());
"""


def inject(html: str, ctx) -> str:
    ctx.add_script('vfx_anim_v12', JS.read_text(encoding='utf-8'))
    ctx.add_main_tail('vfx_glue', TAIL_GLUE)
    return html


if __name__ == '__main__':
    src = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
    if 'window.VFX_V12' in src or 'vfx_anim_v12' in src:
        pathlib.Path(sys.argv[2]).write_text(src, encoding='utf-8')
        sys.exit(0)
    block = '<script>\n' + JS.read_text(encoding='utf-8') + '\n</script>\n'
    marker = '<script>\n(() => {'
    i = src.find(marker)
    if i >= 0:
        end = src.find('</script>', i)
        close = src.rfind('})();', i, end)
        if close >= 0:
            src = src[:close] + '\n' + TAIL_GLUE + '\n' + src[close:]
        src = src[:i] + block + src[i:]
    else:
        src = src + block
    pathlib.Path(sys.argv[2]).write_text(src, encoding='utf-8')
    print('injected VFX_V12 (legacy CLI)')
