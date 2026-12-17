#!/usr/bin/env python3
"""
V12 Canon Move Verification Script (work/team6_audit/check_moves_v12.py).
Asserts across ALL 96 forms (80 base + 16 awakened):
  1. Every form fires valid projectiles for U, W+U, S+U, I, W+I, S+I.
  2. I, W+I, S+I use 3 DISTINCT visual projectile kinds per form (zero duplicates).
  3. Zero forbidden cross-character kinds (both in emitted projectiles and roster metadata):
     - shark / megaShark / shark_prison / waterShark* / fiveFeedingSharks -> ONLY kisame
     - clay / clayBird / c2ClayDragon / c3Dragon / c4Karura -> ONLY deidara
     - peacock / morningPeacock / gate6PeacockRush -> ONLY guy / guy_gate6 / rocklee (adult)
     - tsukuyomiMoon -> ONLY itachi / edo_itachi
     - buddhaHands -> ONLY hashirama / sage_hashirama
     - ironPyramid -> ONLY sasori
     - indrasBow / indrasArrow / indraSusanooArrow -> ONLY rinne_sasuke / adult_sasuke / indra
     - so6pShuriken / kuramaHead -> ONLY Naruto forms
  4. Every emitted kind is drawable (in V12_KIND_STYLE or built-in renderer).
  5. Zero Chinese characters in V12_MOVES / battle canvas SFX.
  6. All 96 forms have victory pose + calloutId in victory_profiles_v12.json.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

WORK = Path(__file__).resolve().parents[1]
AUDIT_DIR = WORK / 'team6_audit'

NODE_CHECK = r"""
const fs = require('fs'), vm = require('vm');
const W = process.argv[1];
const html = fs.readFileSync(W + '/NARUTO_STORM_HD2D_85人連線版.html', 'utf8');
let i = html.indexOf('const BASE_CHARACTERS = [');
let j = html.indexOf('\n  ];', i);
const base = vm.runInNewContext('(' + html.slice(i + 'const BASE_CHARACTERS ='.length, j + 5).replace(/;\s*$/, '') + ')');
const root = {}, m = { exports: {} };
vm.runInNewContext(fs.readFileSync(W + '/team1_chars/characters_roster_80.js', 'utf8'), { module: m, window: root, globalThis: root, console });
const api = root.ROSTER_80_MODULE || m.exports;
const chars = api.buildStreamlinedRoster80(base);
const awkMap = api.AWAKEN_SPRITE_MAP;

let src = fs.readFileSync(W + '/team3_vfx_sfx/vfx_projectiles_and_combat_fx.js', 'utf8');
src = src.replace(/if \(typeof module !== 'undefined' && module\.exports\) \{[\s\S]*$/, '');
const battle = { projectiles: [], shake: 0, skyDarken: 0, camPunch: 0, floatingTexts: [], particles: [] };
const ctx = { battle, GROUND_Y: 472, WORLD_W: 1280 };
const noop = () => {};
const S = new Proxy(ctx, {
  has(t, k) {
    return typeof k === 'string' && !['undefined','Math','Object','Array','Set','Map','JSON','Number','String','Boolean','Date','RegExp','Symbol','Infinity','NaN','console','Error','Float32Array','Uint8Array','Reflect','Proxy','isFinite','isNaN','parseInt','parseFloat','Promise'].includes(k) && k !== 'arguments';
  },
  get(t, k) {
    if (k === Symbol.unscopables) return undefined;
    if (k in t) return t[k];
    return new Proxy(function(){}, { get: (a, b) => b === Symbol.toPrimitive ? () => 0 : (b === 'play' ? noop : new Proxy(noop, {})), apply: () => 0 });
  },
  set(t, k, v) { t[k] = v; return true; }
});
const fns = new Function('S', `with(S){ ${src}\n return {fireCustomSpecials,fireCustomUltimates,fireAwakenedSpecial,fireAwakenedAction,getCharAudioVisualProfile,V12_KIND_STYLE,V12_MOVES}; }`)(S);

const results = [];
for (const c of chars) {
  const forms = [{ awk: false, formId: c.id }];
  if (awkMap[c.id]) forms.push({ awk: true, formId: awkMap[c.id] });
  for (const { awk, formId } of forms) {
    const f = { def: c, slot: 1, x: 300, y: 472, facing: 1, vx: 0, vy: 0, awakened: awk, invuln: 0, hp: 500, maxHp: c.maxHp || 1000 };
    const o = { def: chars[1], slot: 2, x: 600, y: 472, facing: -1, hp: 1000, maxHp: 1000 };
    const slots = {};
    for (const [slot, mode, isU] of [['U','neutral',true],['WU','up',true],['SU','down',true],['I','neutral',false],['WI','up',false],['SI','down',false]]) {
      battle.projectiles.length = 0;
      let ok = false;
      if (isU) {
        if (awk) ok = !!fns.fireAwakenedSpecial(f, o, mode);
        if (!ok) ok = !!fns.fireCustomSpecials(f, o, mode);
      } else {
        if (awk) ok = !!fns.fireAwakenedAction(f, o, mode);
        if (!ok) ok = !!fns.fireCustomUltimates(f, o, mode);
      }
      slots[slot] = { ok, kinds: [...new Set(battle.projectiles.map(p => p.kind))] };
    }
    const av = fns.getCharAudioVisualProfile(c.id, awk);
    results.push({
      baseId: c.id, formId, awakened: awk,
      meta: { uKind: c.uKind, wuKind: c.wuKind, suKind: c.suKind, iKind: c.iKind, wiKind: c.wiKind, cineType: c.cineType },
      avUltKind: av.ultKind,
      slots
    });
  }
}
console.log(JSON.stringify({ totalChars: chars.length, totalForms: results.length, styledKinds: Object.keys(fns.V12_KIND_STYLE), results }));
"""

FORBIDDEN_RULES = [
    # (label, regex_on_kind, allowed_base_ids)
    ('shark',   re.compile(r'shark', re.I), {'kisame'}),
    ('clay',    re.compile(r'(^clay|clayBird|c2Clay|c3Dragon|c4Karura)', re.I), {'deidara'}),
    ('peacock', re.compile(r'peacock', re.I), {'guy', 'guy_gate6', 'rocklee'}),
    ('tsukuyomiMoon', re.compile(r'^tsukuyomiMoon$'), {'itachi'}),
    ('buddhaHands',   re.compile(r'^buddhaHands$'), {'hashirama'}),
    ('ironPyramid',   re.compile(r'^ironPyramid$'), {'sasori'}),
    ('indrasArrow',   re.compile(r'^indras?(Bow|Arrow|SusanooArrow)$'), {'rinne_sasuke', 'adult_sasuke', 'indra'}),
    ('so6pShuriken',  re.compile(r'^(so6pShuriken|kuramaHead)$'), {'naruto_kid', 'naruto', 'sage_naruto', 'sixpaths_naruto', 'hokage_naruto'}),
]

def main():
    proc = subprocess.run(['node', '-e', NODE_CHECK, str(WORK)], capture_output=True, text=True, check=True)
    data = json.loads(proc.stdout)
    errors = []

    if data['totalChars'] != 80:
        errors.append(f"Expected 80 selectable chars, got {data['totalChars']}")
    if data['totalForms'] != 96:
        errors.append(f"Expected 96 total forms (80+16), got {data['totalForms']}")

    styled = set(data['styledKinds'])
    for r in data['results']:
        fid = r['formId']
        bid = r['baseId']
        slots = r['slots']
        # 1. All 6 slots handled & emit >= 1 projectile
        for s in ('U', 'WU', 'SU', 'I', 'WI', 'SI'):
            if not slots[s]['ok'] or not slots[s]['kinds']:
                errors.append(f"{fid}.{s}: did not fire projectile ({slots[s]})")
            for k in slots[s]['kinds']:
                if k not in styled:
                    errors.append(f"{fid}.{s}: emitted kind '{k}' not in V12_KIND_STYLE")
                # 3. Forbidden cross-char kinds
                for label, rx, allowed in FORBIDDEN_RULES:
                    if rx.search(k) and bid not in allowed:
                        errors.append(f"{fid}.{s}: FORBIDDEN {label} kind '{k}' on {bid}")
        # 2. I / WI / SI strict uniqueness
        i_set = set(slots['I']['kinds'])
        wi_set = set(slots['WI']['kinds'])
        si_set = set(slots['SI']['kinds'])
        if (i_set & wi_set) or (i_set & si_set) or (wi_set & si_set):
            errors.append(f"{fid}: I/WI/SI share kind! I={sorted(i_set)} WI={sorted(wi_set)} SI={sorted(si_set)}")

        # Check metadata + avUltKind for forbidden kinds
        if not r['awakened']:
            for mk, mv in r['meta'].items():
                if not mv:
                    continue
                for label, rx, allowed in FORBIDDEN_RULES:
                    if rx.search(str(mv)) and bid not in allowed:
                        errors.append(f"{fid}.meta.{mk}: FORBIDDEN {label} '{mv}' on {bid}")
        if r['avUltKind']:
            for label, rx, allowed in FORBIDDEN_RULES:
                if rx.search(str(r['avUltKind'])) and bid not in allowed:
                    errors.append(f"{fid}.avUltKind: FORBIDDEN {label} '{r['avUltKind']}' on {bid}")

    # 5. Zero Chinese characters in v12_data.js
    v12_data_txt = (AUDIT_DIR / 'v12_data.js').read_text(encoding='utf-8')
    if re.search(r'[\u3400-\u9FFF\uF900-\uFAFF]', v12_data_txt):
        errors.append("Found CJK Chinese characters inside v12_data.js!")

    # 6. Victory profiles for all 96 forms
    vic = json.loads((AUDIT_DIR / 'victory_profiles_v12.json').read_text(encoding='utf-8'))
    expected_forms = {r['formId'] for r in data['results']}
    missing_vic = expected_forms - set(vic.keys())
    if missing_vic:
        errors.append(f"Missing victory profiles for: {sorted(missing_vic)}")

    if errors:
        print(f"FAIL ({len(errors)} errors):")
        for e in errors[:40]:
            print("  -", e)
        sys.exit(1)

    print(f"PASS! 96/96 forms verified: 0 forbidden kinds, 96/96 I/W+I/S+I distinct, {len(styled)} styled kinds, 96/96 victory profiles, 0 Chinese canvas text.")

if __name__ == '__main__':
    main()
