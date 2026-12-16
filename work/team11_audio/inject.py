#!/usr/bin/env python3
"""team11_audio inject: SoundEngine v12 (SFX + per-character voices + mixer).

Plugin API: inject(html, ctx) -> html.  Legacy CLI: inject.py in.html out.html
The engine is wrapped in an IIFE (no clash with the game's own `class SoundEngine`);
exports window.SoundEngineV12, window.SFX_V12, window.V12_CHAR_IDS, window.V12_AWAKEN_MAP.
The only game hook: `const sfx = new SoundEngine();` -> V12 engine + SFX_V12.watch(...) which derives
voices / land / fast-fall from f.state transitions (no other edits to the game logic).
"""
import pathlib, re, sys, subprocess
D = pathlib.Path(__file__).resolve().parent
OLD = 'const sfx = new SoundEngine();'
NEW = ("const sfx = new (window.SoundEngineV12 || SoundEngine)(); "
       "if (window.SFX_V12) { SFX_V12.attach(sfx); SFX_V12.watch(() => { try { return (typeof battle !== 'undefined' && battle && battle.p1) ? [battle.p1, battle.p2] : null; } catch (e) { return null; } }); }")

def script_text():
    subprocess.run([sys.executable, str(D / 'build_engine.py')], check=True, stdout=subprocess.DEVNULL)
    eng = (D.parent / 'team3_vfx_sfx' / 'sound_engine_v2.js').read_text(encoding='utf-8')
    eng = re.sub(r"\nif \(typeof module !== 'undefined' && module\.exports\) \{.*?\n\}\n?$", "\n", eng, flags=re.S)
    ids = (D / 'char_ids.js').read_text(encoding='utf-8')
    return ids + "(function(){\n" + eng + "\n}());\n"

def inject(html, ctx):
    ctx.add_script('sound_engine_v12', script_text())
    if OLD not in html:
        ctx.log('audio: sfx constructor not found; engine loaded but not bound')
        return html
    return ctx.must_replace(html, OLD, NEW, 'audio: sfx ctor')

if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    h = pathlib.Path(src).read_text(encoding='utf-8')
    assert OLD in h, 'ctor not found'
    h = h.replace(OLD, NEW, 1)
    tag = '<script>\n' + script_text() + '</script>\n'
    i = h.index('<script>\n(() =>') if '<script>\n(() =>' in h else h.rindex('<script>')
    pathlib.Path(dst).write_text(h[:i] + tag + h[i:], encoding='utf-8')
    print('ok', dst)
