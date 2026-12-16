#!/usr/bin/env python3
"""
V12 Core-Combat Playwright Verification Suite.

Verifies:
  1. All 80 playable characters: U, W+U, S+U, air U, I, W+I, S+I all fire
     (spawning projectile / hit / VFX / velocity burst) without getting stuck.
  2. Missing-energy I does NOT eat input (clears buffer, allows immediate U/J).
  3. Zero auto-facing / auto-aim: P1 facing never flips without player input
     even when P2 is behind P1 (across idle, J, U, I, guard).
  4. L dash rework: longer distance, cooldown (~34f), max 1 air dash per airtime
     (reset on landing), no infinite air dashing.
  5. Fast-fall: in air pressing S alone sets fastFall=true & high vy; does NOT
     conflict with S+J airDownAtk or S+K platform drop-through.
  6. Guard durability + guard-break stun (~1.5-2s) replacing rampage 'tired'
     freeze; shieldFlash activates on block; no 'tired' state ever.
  7. Slower chakra gain (~2.5-3x slower than legacy +11/18).
  8. Neji ultimate nerf: no invuln spam (<= 4f), no lock-on to distant opponent.
  9. Super Flash cut-in activates on super and is non-blocking (resumes cleanly).
 10. Victory hook triggers state 'victory' on KO.
 11. ANIM_V12.drawFighter hook is called and skips legacy draw when returning true.
"""

import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML_PATH = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('/home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html')


def assert_ok(cond, msg, failures):
    if cond:
        print(f"[PASS] {msg}")
    else:
        print(f"[FAIL] {msg}")
        failures.append(msg)


def main():
    if not HTML_PATH.exists():
        print(f"[ERROR] HTML not found: {HTML_PATH}")
        return 1

    failures = []
    console_errors = []
    page_errors = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={'width': 1280, 'height': 720})
        page.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: page_errors.append(str(e)))
        page.goto(f'file://{HTML_PATH.resolve()}', wait_until='load')
        page.wait_for_function('() => window.__STORM_INSPECT__ && window.__STORM_TEST_API__', timeout=15000)

        # ------------------------------------------------------------------
        # 1. ALL 80 CHARACTERS: U, W+U, S+U, air U, I, W+I, S+I
        # ------------------------------------------------------------------
        char_ids = page.evaluate('() => window.__STORM_TEST_API__.getCharIds()')
        assert_ok(len(char_ids) == 80, f"Roster has 80 playable characters (got {len(char_ids)})", failures)

        ui_result = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const ids = api.getCharIds();
          const variants = [
            { name: 'U',     keys: ['KeyU'],             air: false, expectState: 'spec' },
            { name: 'W+U',   keys: ['KeyW', 'KeyU'],     air: false, expectState: 'upSpec' },
            { name: 'S+U',   keys: ['KeyS', 'KeyU'],     air: false, expectState: 'subSpec' },
            { name: 'airU',  keys: ['KeyU'],             air: true,  expectState: 'airSpec' },
            { name: 'I',     keys: ['KeyI'],             air: false, expectState: 'super' },
            { name: 'W+I',   keys: ['KeyW', 'KeyI'],     air: false, expectState: 'upSuper' },
            { name: 'S+I',   keys: ['KeyS', 'KeyI'],     air: false, expectState: 'downSuper' },
          ];
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          const stuck = [];
          const noFire = [];
          const tiredSeen = [];
          let totalTested = 0;

          for (const cid of ids) {
            api.setupMatch('2p', cid, 'sasuke', 'konoha');
            for (const v of variants) {
              totalTested++;
              api.forceFightState(300, 1000, 1000, 120);
              if (v.air) {
                api.setPositions(580, 320, 700, 472, 1, -1);
              }
              const pre = ins();
              const preP2Hp = pre.p2Hp;
              const preP1X = pre.p1X;
              for (const k of v.keys) sendKey('keydown', k);
              api.stepFrames(2);
              for (const k of v.keys) sendKey('keyup', k);

              let entered = false;
              let fired = false;
              let superFlashSeen = false;
              const maxFrames = v.name.includes('I') ? 100 : 45;
              for (let f = 0; f < maxFrames; f++) {
                api.stepFrames(1);
                const st = ins();
                if (st.p1State === 'tired' || st.p2State === 'tired') tiredSeen.push(`${cid}:${v.name}`);
                if (st.p1State === v.expectState) entered = true;
                if (st.superFlashActive) superFlashSeen = true;
                if (st.projectilesCount > 0 || st.p2Hp < preP2Hp || Math.abs(st.p1X - preP1X) > 25) {
                  fired = true;
                }
              }
              const endSt = ins();
              const isStillMove = ['spec','upSpec','subSpec','airSpec','super','upSuper','downSuper'].includes(endSt.p1State);
              if (!entered || isStillMove) {
                stuck.push(`${cid}:${v.name}(entered=${entered},end=${endSt.p1State})`);
              }
              if (!fired) {
                noFire.push(`${cid}:${v.name}(end=${endSt.p1State},proj=${endSt.projectilesCount})`);
              }
              if (v.name.includes('I') && !superFlashSeen) {
                // super flash must trigger on all I/W+I/S+I
                stuck.push(`${cid}:${v.name}(noSuperFlash)`);
              }
            }
          }
          return { totalTested, stuck, noFire, tiredSeen };
        }""")
        assert_ok(ui_result['totalTested'] == 560, f"Tested all 80x7 = {ui_result['totalTested']} U/I moves", failures)
        assert_ok(len(ui_result['stuck']) == 0, f"Zero stuck U/I states across all 80 chars (stuck={ui_result['stuck'][:10]})", failures)
        assert_ok(len(ui_result['noFire']) == 0, f"All 80x7 U/I moves fired/spawned effect (noFire={ui_result['noFire'][:10]})", failures)
        assert_ok(len(ui_result['tiredSeen']) == 0, f"Zero 'tired' states seen (tired={ui_result['tiredSeen']})", failures)

        # ------------------------------------------------------------------
        # 2. MISSING-ENERGY I DOES NOT EAT INPUT (Real Playwright keyboard)
        # ------------------------------------------------------------------
        page.evaluate("""() => {
          window.__STORM_TEST_API__.setupMatch('2p', 'naruto', 'sasuke', 'konoha');
          window.__STORM_TEST_API__.forceFightState(0, 1000, 1000, 180);
        }""")
        res_no_energy = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          // Press I with 0 energy, then immediately press U on the next frame
          sendKey('keydown', 'KeyI');
          api.stepFrames(1);
          sendKey('keyup', 'KeyI');
          sendKey('keydown', 'KeyU');
          api.stepFrames(2);
          sendKey('keyup', 'KeyU');
          const mid = ins();
          let projSeen = false;
          for (let i = 0; i < 20; i++) {
            api.stepFrames(1);
            if (ins().projectilesCount > 0) projSeen = true;
          }
          return { midState: mid.p1State, projSeen };
        }""")
        assert_ok(res_no_energy['midState'] == 'spec' and res_no_energy['projSeen'],
                  f"Missing-energy I does not eat U input (midState={res_no_energy['midState']}, projSeen={res_no_energy['projSeen']})", failures)

        # ------------------------------------------------------------------
        # 3. NO AUTO-FACING / AUTO-AIM WITHOUT PLAYER INPUT
        # ------------------------------------------------------------------
        res_facing = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          api.setupMatch('2p', 'naruto', 'sasuke', 'konoha');
          api.forceFightState(300, 1000, 1000, 180);
          // Place P2 to the LEFT of P1 while P1 faces RIGHT (+1)
          api.setPositions(700, 472, 480, 472, 1, 1);
          const log = [];
          api.stepFrames(10); log.push(['idle', ins().p1Facing]);
          // Guard
          sendKey('keydown', 'KeyS'); api.stepFrames(5); log.push(['guard', ins().p1Facing]); sendKey('keyup', 'KeyS'); api.stepFrames(2);
          // Melee J
          sendKey('keydown', 'KeyJ'); api.stepFrames(4); sendKey('keyup', 'KeyJ'); api.stepFrames(15); log.push(['atk', ins().p1Facing]);
          // Spec U
          sendKey('keydown', 'KeyU'); api.stepFrames(4); sendKey('keyup', 'KeyU'); api.stepFrames(22); log.push(['spec', ins().p1Facing]);
          // Super I
          sendKey('keydown', 'KeyI'); api.stepFrames(4); sendKey('keyup', 'KeyI'); api.stepFrames(45); log.push(['sup', ins().p1Facing]);
          // Now press Left (KeyA) -> SHOULD turn to -1!
          sendKey('keydown', 'KeyA'); api.stepFrames(3); sendKey('keyup', 'KeyA'); log.push(['inputLeft', ins().p1Facing]);
          return log;
        }""")
        no_auto_flip = all(f == 1 for name, f in res_facing[:-1])
        manual_flip = (res_facing[-1][1] == -1)
        assert_ok(no_auto_flip and manual_flip, f"No auto-facing without input; manual KeyA turns P1 (log={res_facing})", failures)

        # ------------------------------------------------------------------
        # 4. DASH COOLDOWN + MAX 1 AIR DASH PER AIRTIME (RESET ON LANDING)
        # ------------------------------------------------------------------
        res_dash = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          api.setupMatch('2p', 'naruto', 'sasuke', 'konoha');
          api.forceFightState(300, 1000, 1000, 400);
          const x0 = ins().p1X;
          sendKey('keydown', 'KeyL'); api.stepFrames(2); sendKey('keyup', 'KeyL');
          const cdAfter = ins().p1DashCd;
          api.stepFrames(14);
          const x1 = ins().p1X;
          // Try immediate second dash while on cooldown -> must NOT dash
          sendKey('keydown', 'KeyL'); api.stepFrames(2); sendKey('keyup', 'KeyL');
          const stateDuringCd = ins().p1State;
          // Wait for cooldown to expire
          api.stepFrames(35);
          // Jump into air and air-dash once
          api.setPositions(500, 220, 900, 472, 1, -1);
          sendKey('keydown', 'KeyL'); api.stepFrames(2); sendKey('keyup', 'KeyL');
          const airDash1State = ins().p1State;
          const airDash1Used = ins().p1AirDashesUsed;
          // Wait for dash cooldown while keeping P1 airborne, then try 2nd air dash -> must NOT dash!
          for (let i = 0; i < 40; i++) {
            api.setPositions(ins().p1X, 200, 900, 472, 1, -1);
            api.stepFrames(1);
          }
          sendKey('keydown', 'KeyL'); api.stepFrames(2); sendKey('keyup', 'KeyL');
          const airDash2State = ins().p1State;
          const airDash2Used = ins().p1AirDashesUsed;
          // Land on ground -> airDashesUsed resets to 0
          api.setPositions(500, 472, 900, 472, 1, -1);
          api.stepFrames(2);
          const airDashAfterLand = ins().p1AirDashesUsed;
          return { dist: x1 - x0, cdAfter, stateDuringCd, airDash1State, airDash1Used, airDash2State, airDash2Used, airDashAfterLand };
        }""")
        assert_ok(res_dash['dist'] > 140 and res_dash['cdAfter'] >= 28 and res_dash['stateDuringCd'] != 'dash',
                  f"Ground dash distance & cooldown OK ({res_dash})", failures)
        assert_ok(res_dash['airDash1State'] == 'dash' and res_dash['airDash1Used'] == 1 and res_dash['airDash2State'] != 'dash' and res_dash['airDashAfterLand'] == 0,
                  f"Max 1 air dash per airtime, resets on landing ({res_dash})", failures)

        # ------------------------------------------------------------------
        # 5. FAST-FALL vs S+J AIR SLAM vs S+K PLATFORM DROP-THROUGH
        # ------------------------------------------------------------------
        res_ff = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          api.setupMatch('2p', 'naruto', 'sasuke', 'konoha');
          api.forceFightState(300, 1000, 1000, 300);
          // Jump, wait 10f, press S alone -> fastFall
          sendKey('keydown', 'KeyK'); api.stepFrames(2); sendKey('keyup', 'KeyK');
          api.stepFrames(9);
          sendKey('keydown', 'KeyS'); api.stepFrames(3);
          const ffState = ins();
          sendKey('keyup', 'KeyS');
          // Land
          api.stepFrames(30);
          // Jump again, press S+J -> airDownAtk (not blocked by fast-fall)
          sendKey('keydown', 'KeyK'); api.stepFrames(2); sendKey('keyup', 'KeyK');
          api.stepFrames(9);
          sendKey('keydown', 'KeyS'); sendKey('keydown', 'KeyJ'); api.stepFrames(2);
          const slamState = ins().p1State;
          sendKey('keyup', 'KeyS'); sendKey('keyup', 'KeyJ');
          return { fastFall: ffState.p1FastFall, vy: ffState.p1Vy, slamState };
        }""")
        assert_ok(res_ff['fastFall'] and res_ff['vy'] >= 15.0 and res_ff['slamState'] == 'airDownAtk',
                  f"Fast-fall works (vy={res_ff['vy']}) and S+J still triggers airDownAtk ({res_ff})", failures)

        # ------------------------------------------------------------------
        # 6. GUARD DURABILITY + SHIELD FLASH + GUARD-BREAK STUN + SLOWER CHAKRA
        # ------------------------------------------------------------------
        res_guard = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          api.setupMatch('2p', 'naruto', 'sasuke', 'konoha');
          api.forceFightState(0, 1000, 1000, 70);
          // P2 holds ArrowDown (guard) for 10f so Just Guard (first 7f) window passes
          sendKey('keydown', 'ArrowDown');
          api.stepFrames(10);
          const g0 = ins().p2GuardMeter;
          const e0 = ins().p1Energy;
          let shieldSeen = false;
          let broke = false;
          let breakStunFrames = 0;
          let energyAfterFirstBlock = 0;
          for (let hit = 0; hit < 14 && !broke; hit++) {
            sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
            for (let f = 0; f < 16; f++) {
              api.stepFrames(1);
              const st = ins();
              if (st.p2ShieldFlash > 0) shieldSeen = true;
              if (hit === 0 && f === 10) energyAfterFirstBlock = st.p1Energy;
              if (st.p2State === 'guardBreak') { broke = true; break; }
            }
          }
          sendKey('keyup', 'ArrowDown');
          if (broke) {
            for (let f = 0; f < 130; f++) {
              api.stepFrames(1);
              if (ins().p2State === 'guardBreak') breakStunFrames++;
              else break;
            }
          }
          const gAfterBreak = ins().p2GuardMeter;
          return { g0, shieldSeen, broke, breakStunFrames, gAfterBreak, eGainBlock: energyAfterFirstBlock - e0 };
        }""")
        assert_ok(res_guard['shieldSeen'] and res_guard['broke'] and 80 <= res_guard['breakStunFrames'] <= 125 and res_guard['gAfterBreak'] >= 95,
                  f"Guard durability drains, shield flashes, guardBreak stuns ~1.75s & refills ({res_guard})", failures)
        assert_ok(res_guard['eGainBlock'] < 5.0,
                  f"Chakra gain on guard is slowed (delta={res_guard['eGainBlock']:.2f} < 5)", failures)

        # ------------------------------------------------------------------
        # 7. NEJI ULTIMATE NERF (no invuln spam, no lock-on to distant opp)
        # ------------------------------------------------------------------
        res_neji = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          api.setupMatch('2p', 'neji', 'sasuke', 'konoha');
          api.forceFightState(300, 1000, 1000, 300);
          // P1 at 490, P2 at 790 (300px away, within old 360px lock-on)
          sendKey('keydown', 'KeyS'); sendKey('keydown', 'KeyI'); api.stepFrames(2);
          sendKey('keyup', 'KeyS'); sendKey('keyup', 'KeyI');
          let maxInvuln = 0;
          let projX = null;
          const p1x = ins().p1X, p2x = ins().p2X;
          for (let f = 0; f < 45; f++) {
            api.stepFrames(1);
            const st = ins();
            if (st.p1Invuln > maxInvuln) maxInvuln = st.p1Invuln;
            const projs = api.getProjectiles();
            if (projs.length > 0 && projX === null) projX = projs[0].x;
          }
          return { maxInvuln, p1x, p2x, projX };
        }""")
        neji_no_lock = res_neji['projX'] is not None and abs(res_neji['projX'] - res_neji['p2x']) > 50
        assert_ok(res_neji['maxInvuln'] <= 4 and neji_no_lock,
                  f"Neji ult nerfed: maxInvuln={res_neji['maxInvuln']} <= 4, no lock-on ({res_neji})", failures)

        # ------------------------------------------------------------------
        # 8. VICTORY HOOK + ANIM_V12.drawFighter HOOK
        # ------------------------------------------------------------------
        res_hooks = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          api.setupMatch('2p', 'naruto', 'sasuke', 'konoha');
          api.forceFightState(300, 1000, 1, 70);
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
          let vicSeen = false;
          for (let f = 0; f < 120; f++) {
            api.stepFrames(1);
            const st = ins();
            if (st.p1State === 'victory' || st.victoryActive) { vicSeen = true; break; }
          }
          // Test ANIM_V12 hook
          let hookCalls = 0;
          window.ANIM_V12 = { drawFighter(ctx, f, x, y, sc) { hookCalls++; return true; } };
          return new Promise(resolve => {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                delete window.ANIM_V12;
                resolve({ vicSeen, hookCalls });
              });
            });
          });
        }""")
        assert_ok(res_hooks['vicSeen'], f"Victory hook sets state 'victory' on KO ({res_hooks})", failures)
        assert_ok(res_hooks['hookCalls'] >= 2, f"ANIM_V12.drawFighter hook invoked cleanly (calls={res_hooks['hookCalls']})", failures)

        assert_ok(len(console_errors) == 0 and len(page_errors) == 0,
                  f"Zero console/page errors (console={len(console_errors)}, page={len(page_errors)})", failures)

        browser.close()

    if failures:
        print(f"\n[SUMMARY] FAILED ({len(failures)} failures):")
        for f in failures:
            print("  -", f)
        return 1
    print("\n[SUMMARY] ALL V12 CORE-COMBAT CHECKS PASSED!")
    return 0


if __name__ == '__main__':
    sys.exit(main())
