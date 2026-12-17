#!/usr/bin/env python3
"""Generate v13.2 V12_KINDS, HD_PART_KEYS, CHAR_VFX_HD, and clean SIGNATURE_HD blocks in vfx_anim_v12.js."""
import json, pathlib, re

REPO = pathlib.Path('/home/antigravity/changyushu214-commits/naruto-storm-hd2d')
WORK = REPO / 'work'
AUDIT = pathlib.Path('/home/antigravity/work/_v132_audit')
KINDS_JSON = WORK / 'team6_audit/vfx_kinds_v12.json'
V12_DATA_JS = WORK / 'team6_audit/v12_data.js'
AI_KINDS_JSON = AUDIT / 'ai_kinds_v132.json'
CHAR_VFX_MAP_JSON = AUDIT / 'char_vfx_hd_map.json'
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


def replace_block(js, start_m, end_m, body):
    assert start_m in js and end_m in js, f'Missing markers: {start_m} .. {end_m}'
    a = js.index(start_m)
    b = js.index(end_m) + len(end_m)
    return js[:a] + start_m + '\n' + body + '\n' + end_m + js[b:]


# 1) Build merged V12_KINDS from vfx_kinds_v12.json + ai_kinds_v132.json + v12_data.js V12_KIND_STYLE
data = json.loads(KINDS_JSON.read_text(encoding='utf-8'))
if AI_KINDS_JSON.is_file():
    ai_raw = json.loads(AI_KINDS_JSON.read_text(encoding='utf-8'))
    new_ai = ai_raw.get('new_ai_kinds', ai_raw)
    for k, pair in new_ai.items():
        if k not in data and isinstance(pair, list) and len(pair) >= 2:
            data[k] = {'shape': pair[0], 'palette': pair[1], 'look': ''}
if V12_DATA_JS.is_file():
    m = re.search(r'Object\.assign\(V12_KIND_STYLE,\s*(\{.*?\})\);', V12_DATA_JS.read_text(encoding='utf-8'))
    if m:
        ks = json.loads(m.group(1))
        for k, pair in ks.items():
            if k not in data and isinstance(pair, list) and len(pair) >= 2:
                data[k] = {'shape': pair[0], 'palette': pair[1], 'look': ''}

table = {k: pick_entry(k, v) for k, v in sorted(data.items())}
blob = json.dumps(table, separators=(',', ':'))

js = VFX_JS.read_text(encoding='utf-8')
# Replace V12_KINDS block
v12_body = (
    '  var V12_KINDS = ' + blob + ';\n'
    '  Object.keys(V12_KINDS).forEach(function (k) {\n'
    '    if (D[k]) return;\n'
    '    var v = V12_KINDS[k], ex = { rim: 1, trail: v[0] === "orb" ? 1 : 0 };\n'
    '    if (v[4]) ex.animal = v[4];\n'
    '    def(k, v[0], v[1], v[2], v[3], ex);\n'
    '  });'
)
js = replace_block(js, '  // __V12_KINDS_BEGIN__', '  // __V12_KINDS_END__', v12_body)

# 2) Inject HD_PART_KEYS, CHAR_VFX_HD, and clean SIGNATURE_HD from char_vfx_hd_map.json
if CHAR_VFX_MAP_JSON.is_file():
    cmap = json.loads(CHAR_VFX_MAP_JSON.read_text(encoding='utf-8'))
    hd_keys = sorted(cmap['hd_part_keys'])
    sig_clean = dict(sorted(cmap['signature_hd_clean'].items()))
    char_hd = dict(sorted(cmap['char_vfx_hd'].items()))

    hd_body = '  var HD_PART_KEYS = ' + json.dumps(hd_keys, separators=(',', ':')) + ';'
    char_body = '  var CHAR_VFX_HD = ' + json.dumps(char_hd, separators=(',', ':')) + ';'
    sig_body = '  var SIGNATURE_HD = ' + json.dumps(sig_clean, separators=(',', ':')) + ';'

    js = replace_block(js, '  // __HD_PART_KEYS_BEGIN__', '  // __HD_PART_KEYS_END__', hd_body)
    js = replace_block(js, '  // __CHAR_VFX_HD_BEGIN__', '  // __CHAR_VFX_HD_END__', char_body)
    js = replace_block(js, '  // __SIGNATURE_HD_BEGIN__', '  // __SIGNATURE_HD_END__', sig_body)
    print(f'Injected {len(hd_keys)} HD_PART_KEYS, {len(char_hd)} CHAR_VFX_HD, {len(sig_clean)} clean SIGNATURE_HD')

VFX_JS.write_text(js, encoding='utf-8')
print(f'Registered {len(table)} V12_KINDS into {VFX_JS.name} ({len(js)} bytes)')

