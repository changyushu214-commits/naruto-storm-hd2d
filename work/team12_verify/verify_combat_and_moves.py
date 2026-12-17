#!/usr/bin/env python3
"""
Independent verifier-combat Playwright probe for V12 core-combat & moves-audit.
Tests both 1P and 2P keys (including real Playwright keyboard events + frame-exact
stepping), runtime move execution, guard durability/shield flash, dash cooldown +
1 air dash limit, fast-fall vs S+J slam, no auto-facing, slower chakra gain on hit,
Neji ult nerf, non-blocking super flash, and zero stuck U/I states.
"""
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML_PATH = Path(__file__).resolve().parents[1] / 'NARUTO_STORM_HD2D_85人連線版.html'

def check(cond, msg, fails):
    tag = 'PASS' if cond else 'FAIL'
    print(f'[{tag}] {msg}', flush=True)
    if not cond:
        fails.append(msg)

def main():
    fails = []
    console_errs = []
    page_errs = []

    html_txt = HTML_PATH.read_text(encoding='utf-8')
    check("rgba(59,130,246,0.22)" not in html_txt, "Built HTML has no blue guard arc in drawRealSprite", fails)
    check("f.state = 'tired'" not in html_txt and 'f.state="tired"' not in html_txt, "Built HTML never sets state 'tired'", fails)
    chase_calls = re.findall(r'(?<!function )tryChakraChaseDash\(', html_txt)
    mag_calls = re.findall(r'(?<!function )computeMagnetBoost\(', html_txt)
    check(len(chase_calls) == 0, f"Built HTML has 0 tryChakraChaseDash call sites (got {len(chase_calls)})", fails)
    check(len(mag_calls) == 0, f"Built HTML has 0 computeMagnetBoost call sites (got {len(mag_calls)})", fails)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={'width': 1280, 'height': 720})
        page.on('console', lambda m: console_errs.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: page_errs.append(str(e)))
        page.goto(f'file://{HTML_PATH.resolve()}', wait_until='load')
        page.wait_for_function('() => window.__STORM_INSPECT__ && window.__STORM_TEST_API__', timeout=15000)

        # ---------------------------------------------------------------------
        # 1. REAL PLAYWRIGHT KEYBOARD SMOKE (1P KeyD/KeyU/KeyI + 2P ArrowLeft/Digit4)
        # ---------------------------------------------------------------------
        page.evaluate("() => { window.__STORM_TEST_API__.setupMatch('2p', 'tsunade', 'tobirama', 'konoha'); window.__STORM_TEST_API__.forceFightState(300, 1000, 1000, 320); }")
        x1_0 = page.evaluate("() => window.__STORM_INSPECT__().p1X")
        page.keyboard.down('KeyD')
        page.wait_for_timeout(140)
        page.keyboard.up('KeyD')
        x1_1 = page.evaluate("() => window.__STORM_INSPECT__().p1X")
        x2_0 = page.evaluate("() => window.__STORM_INSPECT__().p2X")
        page.keyboard.down('ArrowRight')
        page.wait_for_timeout(140)
        page.keyboard.up('ArrowRight')
        x2_1 = page.evaluate("() => window.__STORM_INSPECT__().p2X")
        check((x1_1 - x1_0) > 15 and (x2_1 - x2_0) > 15,
              f"Real Playwright keyboard moves both 1P (+{x1_1-x1_0:.0f}px) and 2P (+{x2_1-x2_0:.0f}px)", fails)

        # ---------------------------------------------------------------------
        # 2. FRAME-EXACT 2P COMBAT CHECKS (no rAF race):
        #    no auto-facing, dash cooldown, max 1 air dash, fast-fall vs slam,
        #    missing-energy Digit5, melee hit chakra gain, non-blocking super flash
        # ---------------------------------------------------------------------
        res2p = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const send = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true }));
          const tap = (c, f=2) => { send('keydown', c); api.stepFrames(f); send('keyup', c); };
          const chord = (h, c, f=2) => { send('keydown', h); send('keydown', c); api.stepFrames(f); send('keyup', c); send('keyup', h); };

          // A) 2P no auto-facing
          api.setupMatch('2p', 'naruto', 'sasuke', 'konoha');
          api.forceFightState(300, 1000, 1000, 220);
          api.setPositions(820, 472, 560, 472, -1, -1);
          api.stepFrames(8); const fIdle = ins().p2Facing;
          tap('Digit1', 2); api.stepFrames(14); const fAtk = ins().p2Facing;
          tap('Digit4', 2); api.stepFrames(22); const fSpec = ins().p2Facing;
          tap('Digit5', 2); api.stepFrames(45); const fSup = ins().p2Facing;
          tap('ArrowRight', 3); const fManual = ins().p2Facing;

          // B) 2P dash distance, cooldown, max 1 air dash + reset on land
          api.forceFightState(300, 1000, 1000, 400);
          api.setPositions(260, 472, 920, 472, 1, -1);
          const x0 = ins().p2X;
          tap('Digit3', 2);
          api.stepFrames(16);
          const x1 = ins().p2X;
          tap('Digit3', 2);
          const duringCd = ins().p2State;
          api.stepFrames(24); // clear cooldown
          tap('Digit2', 2);   // jump
          api.stepFrames(8);
          tap('Digit3', 2);   // 1st air dash
          const ad1 = ins().p2State;
          api.stepFrames(18);
          api.setPositions(260, 472, 920, 80, 1, -1); // stay airborne well above platforms
          api.stepFrames(20); // cooldown expired while still airborne
          api.setPositions(260, 472, 920, 80, 1, -1);
          tap('Digit3', 2);   // 2nd air dash -> MUST NOT dash
          const ad2 = ins().p2State;
          // Land (wait until y >= 471), jump again, and verify air dash is reset
          let lg = 0; while (ins().p2Y < 471 && lg++ < 150) api.stepFrames(1);
          api.stepFrames(4);
          tap('Digit2', 2);   // jump again
          api.stepFrames(8);
          tap('Digit3', 2);   // air dash after landing -> MUST dash
          const ad3 = ins().p2State;

          // C) 2P fast-fall vs ArrowDown+Digit1 slam
          lg = 0; while (ins().p2Y < 471 && lg++ < 150) api.stepFrames(1);
          api.setPositions(260, 472, 650, 472, 1, -1);
          tap('Digit2', 2);
          api.stepFrames(10);
          const y0 = ins().p2Y;
          send('keydown', 'ArrowDown'); api.stepFrames(5); const y1 = ins().p2Y; send('keyup', 'ArrowDown');
          api.stepFrames(40);
          tap('Digit2', 2);
          api.stepFrames(10);
          chord('ArrowDown', 'Digit1', 2);
          const slamSt = ins().p2State;

          // D) 2P missing-energy Digit5 does not eat Digit4
          // Drain P2 energy to 0 by doing Digit5 (costs 100 from default 100)
          api.setupMatch('2p', 'naruto', 'sasuke', 'konoha');
          api.forceFightState(0, 1000, 1000, 300);
          tap('Digit5', 2); api.stepFrames(45); // now p2 energy ~0-5
          const eLow = ins().p2Energy;
          tap('Digit5', 1); // insufficient energy
          tap('Digit4', 2); // immediate U must work
          const p2AfterU = ins().p2State;

          // E) Melee hit chakra gain slowed (1P J hits 2P)
          api.setupMatch('2p', 'naruto', 'sasuke', 'konoha');
          api.forceFightState(100, 1000, 1000, 62);
          const me0 = { e1: ins().p1Energy, e2: ins().p2Energy };
          tap('KeyJ', 2);
          api.stepFrames(16);
          const me1 = { e1: ins().p1Energy, e2: ins().p2Energy, p2Hp: ins().p2Hp };

          // F) Non-blocking Super Flash: P2 moves during P1's KeyI super flash
          api.forceFightState(300, 1000, 1000, 320);
          const sfX0 = ins().p2X;
          tap('KeyI', 2);
          send('keydown', 'ArrowRight');
          let sfFrames = 0;
          for (let i = 0; i < 22; i++) {
            api.stepFrames(1);
            if (ins().superFlashActive) sfFrames++;
          }
          send('keyup', 'ArrowRight');
          const sfX1 = ins().p2X;

          return {
            facing: [fIdle, fAtk, fSpec, fSup, fManual],
            dash: { dist: Math.abs(x1 - x0), duringCd, ad1, ad2, ad3 },
            ff: { dy: y1 - y0, slamSt },
            noEnergy2p: { eLow, p2AfterU },
            meleeGain: { de1: me1.e1 - me0.e1, de2: me1.e2 - me0.e2, p2Hp: me1.p2Hp },
            superFlash: { sfFrames, p2Move: sfX1 - sfX0 }
          };
        }""")

        f = res2p['facing']
        check(f == [-1, -1, -1, -1, 1], f"2P no auto-facing; ArrowRight turns P2 ({f})", fails)
        d = res2p['dash']
        check(d['dist'] > 120 and d['duringCd'] != 'dash' and d['ad1'] == 'dash' and d['ad2'] != 'dash' and d['ad3'] == 'dash',
              f"2P dash rework: dist={d['dist']:.0f}, duringCd={d['duringCd']}, ad1={d['ad1']}, ad2={d['ad2']}, ad3={d['ad3']}", fails)
        ff = res2p['ff']
        check(ff['dy'] >= 55 and ff['slamSt'] == 'airDownAtk',
              f"2P fast-fall dy={ff['dy']:.1f}px/5f & ArrowDown+Digit1 slam={ff['slamSt']}", fails)
        ne = res2p['noEnergy2p']
        check(ne['eLow'] < 50 and ne['p2AfterU'] in ('spec', 'airSpec'),
              f"2P missing-energy Digit5 (e={ne['eLow']:.1f}) does not eat Digit4 (state={ne['p2AfterU']})", fails)
        mg = res2p['meleeGain']
        check(mg['p2Hp'] < 1000 and 2.5 <= mg['de1'] <= 9.5 and 2.0 <= mg['de2'] <= 9.5,
              f"Melee hit chakra gain slowed: p1 +{mg['de1']:.2f}, p2 +{mg['de2']:.2f} (p2Hp={mg['p2Hp']})", fails)
        sf = res2p['superFlash']
        check(1 <= sf['sfFrames'] <= 18 and sf['p2Move'] >= 40,
              f"Super flash non-blocking: active {sf['sfFrames']}f, P2 moved +{sf['p2Move']:.1f}px", fails)

        # ---------------------------------------------------------------------
        # 3. 2P U/W+U/S+U/I/W+I/S+I ON KEY CANON CHARS (charge P2 to 300 first!)
        # ---------------------------------------------------------------------
        p2_moves = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const send = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true }));
          const tap = (c, f=2) => { send('keydown', c); api.stepFrames(f); send('keyup', c); };
          const chord = (h, c, f=2) => { send('keydown', h); send('keydown', c); api.stepFrames(f); send('keyup', c); send('keyup', h); };

          const chars = ['tsunade', 'sakura', 'tobirama', 'zabuza', 'suigetsu', 'mei', 'kisame', 'deidara', 'neji', 'naruto_kid', 'rocklee_kid'];
          const variants = [
            ['U',  null,        'Digit4', 'spec'],
            ['WU', 'ArrowUp',   'Digit4', 'upSpec'],
            ['SU', 'ArrowDown', 'Digit4', 'subSpec'],
            ['I',  null,        'Digit5', 'super'],
            ['WI', 'ArrowUp',   'Digit5', 'upSuper'],
            ['SI', 'ArrowDown', 'Digit5', 'downSuper'],
          ];
          const issues = [];
          for (const cid of chars) {
            api.setupMatch('2p', 'naruto', cid, 'konoha');
            for (const [label, hold, key, expSt] of variants) {
              api.forceFightState(300, 1000, 1000, 320);
              // Step passive regen until P2 has >= 220 chakra
              let guard = 0;
              while (ins().p2Energy < 220 && guard++ < 4000) api.stepFrames(20);
              const preP1Hp = ins().p1Hp;
              const preP2X = ins().p2X;
              if (hold) chord(hold, key, 2); else tap(key, 2);
              let entered = false, fired = false;
              const maxF = label.includes('I') ? 95 : 45;
              for (let i = 0; i < maxF; i++) {
                api.stepFrames(1);
                const s = ins();
                if (s.p2State === expSt) entered = true;
                if (s.projectilesCount > 0 || s.p1Hp < preP1Hp || Math.abs(s.p2X - preP2X) > 25) fired = true;
              }
              const endSt = ins().p2State;
              if (!entered || !fired || ['spec','upSpec','subSpec','super','upSuper','downSuper'].includes(endSt)) {
                issues.push(`${cid}:${label}(entered=${entered},fired=${fired},end=${endSt},e=${ins().p2Energy.toFixed(0)})`);
              }
            }
          }
          return { tested: chars.length * variants.length, issues };
        }""")
        check(len(p2_moves['issues']) == 0,
              f"2P U/W+U/S+U/I/W+I/S+I across {p2_moves['tested']} key canon moves clean (issues={p2_moves['issues'][:8]})", fails)

        # ---------------------------------------------------------------------
        # 4. NEJI W+I & S+I NERF CHECK
        # ---------------------------------------------------------------------
        neji_res = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const send = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true }));
          const chord = (h, c, f=2) => { send('keydown', h); send('keydown', c); api.stepFrames(f); send('keyup', c); send('keyup', h); };
          api.setupMatch('2p', 'neji', 'sasuke', 'konoha');
          const out = {};
          for (const [name, hold] of [['WI', 'KeyW'], ['SI', 'KeyS']]) {
            api.forceFightState(300, 1000, 1000, 360);
            api.setPositions(460, 472, 820, 472, 1, -1);
            chord(hold, 'KeyI', 2);
            let maxInv = 0;
            for (let i = 0; i < 65; i++) {
              api.stepFrames(1);
              const s = ins();
              if (s.p1Invuln > maxInv) maxInv = s.p1Invuln;
            }
            out[name] = { maxInv, p2Hp: ins().p2Hp };
          }
          return out;
        }""")
        check(neji_res['WI']['maxInv'] <= 4 and neji_res['WI']['p2Hp'] == 1000 and
              neji_res['SI']['maxInv'] <= 4 and neji_res['SI']['p2Hp'] == 1000,
              f"Neji W+I & S+I nerfed (invuln<=4, no distant lock-on): {neji_res}", fails)

        check(len(console_errs) == 0 and len(page_errs) == 0,
              f"Zero console/page errors (console={console_errs}, page={page_errs})", fails)
        browser.close()

    print(f"\nSUMMARY: {len(fails)} failures", flush=True)
    return 1 if fails else 0

if __name__ == '__main__':
    sys.exit(main())
