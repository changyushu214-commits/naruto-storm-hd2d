#!/usr/bin/env python3
"""Assemble ../team3_vfx_sfx/sound_engine_v2.js = legacy engine (renamed SoundEngineLegacy) + jp_moves.js + engine_v12_part.js"""
import re, pathlib, subprocess, sys
d = pathlib.Path(__file__).parent
if not (d / 'jp_moves.js').exists():
    subprocess.run([sys.executable, str(d / 'build_jp_moves.py')], check=True)
leg = (d / 'sound_engine_legacy_backup.js').read_text(encoding='utf-8')
leg = leg.replace('class SoundEngine {', 'class SoundEngineLegacy {', 1)
leg = re.sub(r"\nif \(typeof module.*?\n}\n?$", "\n", leg, flags=re.S)
jpm = (d / 'jp_moves.js').read_text(encoding='utf-8')
jpm = jpm.replace('window.V12_JP_MOVES=', 'const V12_JP_MOVES=', 1)
jpm += "if (typeof window !== 'undefined') window.V12_JP_MOVES = V12_JP_MOVES;\n"
out = leg + "\n" + jpm + (d / 'engine_v12_part.js').read_text(encoding='utf-8')
(d.parent / 'team3_vfx_sfx' / 'sound_engine_v2.js').write_text(out, encoding='utf-8')
print('wrote', len(out))
