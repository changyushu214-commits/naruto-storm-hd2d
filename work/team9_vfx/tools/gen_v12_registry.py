#!/usr/bin/env python3
"""Generate compact V12_REG entries in vfx_anim_v12.js from work/team6_audit/vfx_kinds_v12.json."""
import json, pathlib

WORK = pathlib.Path('/home/antigravity/changyushu214-commits/naruto-storm-hd2d/work')
KINDS_JSON = WORK / 'team6_audit/vfx_kinds_v12.json'
VFX_JS = WORK / 'team9_vfx/vfx_anim_v12.js'

PAL_MAP = {
    'black': 'ink', 'blood': 'chakraR', 'boil': 'lava', 'bone': 'steel',
    'chakra': 'chakra', 'dark': 'dark', 'earth': 'earth', 'fire': 'fire',
    'gold': 'holy', 'green': 'chakraG', 'ice': 'water', 'ink': 'ink',
    'kurama': 'chakraR', 'lava': 'lava', 'lightning': 'lightning', 'mist': 'water',
    'paper': 'steel', 'pink': 'chakraR', 'poison': 'chakraP', 'purple': 'chakraP',
    'red': 'chakraR', 'sand': 'sand', 'slime': 'chakraG', 'steam': 'water',
    'steel': 'steel', 'water': 'water', 'white': 'steel', 'wind': 'wind', 'wood': 'wood',
}

SHAPE_MAP = {
    'beam': 'beam', 'bolt': 'beam', 'bubble': 'ring', 'burst': 'burst',
    'column': 'column', 'crescent': 'slash', 'disc': 'orb', 'fist': 'burst',
    'flame': 'orb', 'gwave': 'wave', 'leaves': 'wave', 'orb': 'orb',
    'rain': 'slash', 'ring': 'ring', 'shard': 'slash', 'skull': 'burst',
    'star': 'spark', 'sword': 'slash', 'tag': 'burst', 'vortex': 'eyes',
    'wall': 'column',
}

def pick_entry(k, spec):
    sh = spec.get('shape', 'orb')
    el = PAL_MAP.get(spec.get('palette', 'chakra'), 'chakra')
    look = (spec.get('look', '') + ' ' + k).lower()
    if sh in ('beast', 'serpent', 'bird', 'hand', 'swarm'):
        if 'shark' in look:
            an = 'shark'
        elif 'katsuyu' in look or 'slug' in look:
            an = 'slug'
        elif 'toad' in look or 'gama' in look or 'frog' in look:
            an = 'toad'
        elif sh == 'bird' or any(w in look for w in ('bird', 'crow', 'phoenix', 'hawk', 'wing')):
            an = 'bird'
        elif sh == 'hand' or any(w in look for w in ('hand', 'palm', 'buddha', 'arm', 'coffin')):
            an = 'hands'
        elif sh == 'swarm' or any(w in look for w in ('bug', 'kikaichu', 'insect', 'puppet')):
            an = 'bugs'
        elif 'dragon' in look:
            an = 'dragon'
        elif sh == 'serpent' or any(w in look for w in ('snake', 'hydra', 'manda', 'serpent', 'tail', 'chain', 'tentacle')):
            an = 'snake'
        else:
            an = 'wolf'
        return ['summon', el, 68, 52, an]
    shape = SHAPE_MAP.get(sh, 'orb')
    r = 66 if shape in ('burst', 'slash', 'ring', 'wave') else (48 if shape in ('beam', 'column', 'eyes') else 32)
    dur = 22 if shape in ('slash', 'spark') else (40 if shape in ('burst', 'beam') else 50)
    return [shape, el, r, dur]

data = json.loads(KINDS_JSON.read_text(encoding='utf-8'))
table = {k: pick_entry(k, v) for k, v in sorted(data.items())}
blob = json.dumps(table, separators=(',', ':'))

js = VFX_JS.read_text(encoding='utf-8')
# Add 'bird' silhouette to S.summon if not present
if "an === 'bird'" not in js:
    target = "} else if (an === 'wolf') {"
    bird_code = """} else if (an === 'bird') {
      c.moveTo(-R * .9, -R * .45 + wob * 8); c.quadraticCurveTo(-R * .2, -R * .95 - wob * 10, R * .35, -R * .5);
      c.lineTo(R * .95, -R * .42); c.lineTo(R * .45, -R * .22); c.quadraticCurveTo(-R * .1, -R * .05 + wob * 6, -R * .85, -R * .25); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-R * .15, -R * .5); c.quadraticCurveTo(-R * .45, -R * 1.15 - wob * 12, R * .15, -R * .85); c.stroke();
      c.fillStyle = P[0]; c.beginPath(); c.arc(R * .58, -R * .44, 2.5, 0, TAU); c.fill();
    } else if (an === 'wolf') {"""
    assert target in js
    js = js.replace(target, bird_code, 1)

# Insert/replace V12_KINDS registration block right before `function resolve(kind)`
start_m = '  // __V12_KINDS_BEGIN__'
end_m = '  // __V12_KINDS_END__'
reg_block = (
    start_m + '\n'
    + '  var V12_KINDS = ' + blob + ';\n'
    + '  Object.keys(V12_KINDS).forEach(function (k) {\n'
    + '    if (D[k]) return;\n'
    + '    var v = V12_KINDS[k], ex = { rim: 1, trail: v[0] === "orb" ? 1 : 0 };\n'
    + '    if (v[4]) ex.animal = v[4];\n'
    + '    def(k, v[0], v[1], v[2], v[3], ex);\n'
    + '  });\n'
    + end_m
)
if start_m in js and end_m in js:
    a = js.index(start_m)
    b = js.index(end_m) + len(end_m)
    js = js[:a] + reg_block + js[b:]
else:
    anchor = '  function resolve(kind)'
    assert anchor in js
    js = js.replace(anchor, reg_block + '\n\n' + anchor, 1)

VFX_JS.write_text(js, encoding='utf-8')
print(f'Registered {len(table)} v12 kinds into {VFX_JS.name} ({len(js)} bytes)')
