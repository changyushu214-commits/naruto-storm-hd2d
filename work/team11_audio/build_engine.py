#!/usr/bin/env python3
"""Assemble ../team3_vfx_sfx/sound_engine_v2.js = legacy engine (renamed SoundEngineLegacy) + engine_v12_part.js"""
import re, pathlib
d = pathlib.Path(__file__).parent
leg = (d/'sound_engine_legacy_backup.js').read_text()
leg = leg.replace('class SoundEngine {', 'class SoundEngineLegacy {', 1)
leg = re.sub(r"\nif \(typeof module.*?\n}\n?$", "\n", leg, flags=re.S)
out = leg + (d/'engine_v12_part.js').read_text()
(d.parent/'team3_vfx_sfx'/'sound_engine_v2.js').write_text(out)
print('wrote', len(out))
