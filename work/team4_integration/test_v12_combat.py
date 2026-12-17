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

HTML_PATH = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / 'NARUTO_STORM_HD2D_85人連線版.html'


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
        assert_ok(len(char_ids) >= 80, f"Roster has >=80 playable characters (got {len(char_ids)})", failures)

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
              const maxFrames = v.name.includes('I') ? 155 : 45;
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
        assert_ok(ui_result['totalTested'] == len(char_ids) * 7, f"Tested all {len(char_ids)}x7 = {ui_result['totalTested']} U/I moves", failures)
        assert_ok(len(ui_result['stuck']) == 0, f"Zero stuck U/I states across all {len(char_ids)} chars (stuck={ui_result['stuck'][:10]})", failures)
        assert_ok(len(ui_result['noFire']) == 0, f"All {len(char_ids)}x7 U/I moves fired/spawned effect (noFire={ui_result['noFire'][:10]})", failures)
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
          // Super I (78f Super Flash + super recovery)
          sendKey('keydown', 'KeyI'); api.stepFrames(4); sendKey('keyup', 'KeyI'); api.stepFrames(125); log.push(['sup', ins().p1Facing]);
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
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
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
          for (let hit = 0; hit < 18 && !broke; hit++) {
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
        assert_ok(res_guard['eGainBlock'] < 3.6,
                  f"Chakra gain on guard is further slowed (delta={res_guard['eGainBlock']:.2f} < 3.6)", failures)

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
          for (let f = 0; f < 115; f++) {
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
        # 8. VICTORY HOOK + VICTORY CAM ZOOM (1.28) + ANIM_V12.drawFighter HOOK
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
          // Step additional frames for victory camera zoom to settle near 1.28
          api.stepFrames(50);
          const vicZoom = ins().camZoom;
          // Test ANIM_V12 hook
          let hookCalls = 0;
          window.ANIM_V12 = { drawFighter(ctx, f, x, y, sc) { hookCalls++; return true; } };
          return new Promise(resolve => {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                delete window.ANIM_V12;
                resolve({ vicSeen, vicZoom, hookCalls });
              });
            });
          });
        }""")
        assert_ok(res_hooks['vicSeen'], f"Victory hook sets state 'victory' on KO ({res_hooks})", failures)
        assert_ok(1.18 <= res_hooks['vicZoom'] <= 1.32, f"Victory camera zoom toned down to ~1.28 (got {res_hooks['vicZoom']})", failures)
        assert_ok(res_hooks['hookCalls'] >= 2, f"ANIM_V12.drawFighter hook invoked cleanly (calls={res_hooks['hookCalls']})", failures)

        # ------------------------------------------------------------------
        # 9. V12.2: ZERO MELEE CLASH & FORCE-INTERRUPT ON HIT (NO TRADING)
        # ------------------------------------------------------------------
        res_no_clash = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          // Case A: Simultaneous J vs Digit1 on exact same tick
          api.setupMatch('2p', 'naruto', 'naruto', 'valley');
          api.forceFightState(0, 1000, 1000, 72);
          sendKey('keydown', 'KeyJ'); sendKey('keydown', 'Digit1');
          api.stepFrames(2);
          sendKey('keyup', 'KeyJ'); sendKey('keyup', 'Digit1');
          let bothDamaged = false;
          let clashTextSeen = false;
          for (let f = 0; f < 22; f++) {
            api.stepFrames(1);
            const st = ins();
            if (st.p1Hp < 1000 && st.p2Hp < 1000) bothDamaged = true;
            if (st.floatingTexts.some(t => t.includes('キィィン'))) clashTextSeen = true;
          }
          const endA = ins();
          // Case B: P1 starts atk1 2 frames earlier -> must force-interrupt P2's startup
          api.forceFightState(0, 1000, 1000, 72);
          sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
          sendKey('keydown', 'Digit1'); api.stepFrames(2); sendKey('keyup', 'Digit1');
          let p2Interrupted = false;
          for (let f = 0; f < 20; f++) {
            api.stepFrames(1);
            const st = ins();
            if (st.p2State === 'hurt') p2Interrupted = true;
          }
          const endB = ins();
          return {
            bothDamaged, clashTextSeen,
            aP1Hp: endA.p1Hp, aP2Hp: endA.p2Hp,
            p2Interrupted, bP1Hp: endB.p1Hp, bP2Hp: endB.p2Hp
          };
        }""")
        one_hit_only_a = (res_no_clash['aP1Hp'] < 1000) != (res_no_clash['aP2Hp'] < 1000)
        assert_ok((not res_no_clash['bothDamaged']) and (not res_no_clash['clashTextSeen']) and one_hit_only_a,
                  f"Zero melee clash & zero simultaneous hit trading ({res_no_clash})", failures)
        assert_ok(res_no_clash['p2Interrupted'] and res_no_clash['bP1Hp'] == 1000 and res_no_clash['bP2Hp'] < 1000,
                  f"Hit force-interrupts opponent startup with zero trade ({res_no_clash})", failures)

        # ------------------------------------------------------------------
        # 10. V12.2: TRUE HITSTUN & COMBO RHYTHM (NO MID-COMBO MASH-OUT)
        # ------------------------------------------------------------------
        res_combo = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          api.forceFightState(0, 1000, 1000, 68);
          let firstHitstun = 0;
          const seenStates = new Set();
          let p2BrokeOut = false;
          let knockdownSeen = false;
          let atk4Seen = false;
          for (let f = 0; f < 130; f++) {
            // P1 initiates on f=0 and chains J1 -> J2 -> J3 -> J4, then stops so natural end-of-combo knockdown triggers!
            if (!atk4Seen) {
              if (f % 4 === 0) sendKey('keydown', 'KeyJ');
              if (f % 4 === 1) sendKey('keyup', 'KeyJ');
            }
            if (f >= 2) {
              if (f % 2 === 0) sendKey('keydown', 'Digit1');
              else sendKey('keyup', 'Digit1');
            }
            api.stepFrames(1);
            const st = ins();
            seenStates.add(st.p1State);
            if (st.p1State === 'atk4') atk4Seen = true;
            if (!firstHitstun && st.p2State === 'hurt') firstHitstun = st.p2Hitstun;
            if (st.p2State === 'atk1' && st.p2Hp < 1000) p2BrokeOut = true;
            if (st.p2State === 'knockdown') { knockdownSeen = true; break; }
          }
          sendKey('keyup', 'KeyJ'); sendKey('keyup', 'Digit1');
          const end = ins();
          return {
            firstHitstun,
            seenStates: [...seenStates],
            p2BrokeOut,
            knockdownSeen,
            p1Hp: end.p1Hp,
            p2Hp: end.p2Hp
          };
        }""")
        combo_chained = all(s in res_combo['seenStates'] for s in ['atk1', 'atk2', 'atk3', 'atk4'])
        assert_ok(res_combo['firstHitstun'] >= 24 and combo_chained and (not res_combo['p2BrokeOut']) and res_combo['p1Hp'] == 1000 and res_combo['knockdownSeen'],
                  f"True hitstun (>=24f) locks defender through J1->J2->J3->J4 into knockdown ({res_combo})", failures)

        # ------------------------------------------------------------------
        # 11. V12.7: ANTI-INFINITE COMBO PROTECTION (HIT 8+ KNOCKDOWN + WAKEUP INVULN)
        # ------------------------------------------------------------------
        res_anti_inf = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          api.forceFightState(0, 1000, 2000, 68);
          // Repeated non-ender atk1 hits (waiting for P1 idle between each hit, still inside P2's hitstun)
          const hitDmgs = [];
          let prevHp = ins().p2Hp;
          let kdTriggered = false;
          let maxComboTaken = 0;
          for (let rep = 0; rep < 10 && !kdTriggered; rep++) {
            // Wait until P1 is back in idle before pressing J so it's always non-ender atk1
            for (let w = 0; w < 18; w++) {
              if (ins().p1State === 'idle') break;
              api.stepFrames(1);
            }
            api.setPositions(600, 472, 666, 472, 1, -1);
            sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
            for (let f = 0; f < 16; f++) {
              api.stepFrames(1);
              const st = ins();
              if (st.p2ComboTaken > maxComboTaken) maxComboTaken = st.p2ComboTaken;
              if (st.p2Hp < prevHp) {
                hitDmgs.push(prevHp - st.p2Hp);
                prevHp = st.p2Hp;
                if (st.p2State === 'knockdown') { kdTriggered = true; }
                break;
              }
            }
          }
          // Wait for P2 to rise from knockdown and verify 24f wakeup invuln
          let wakeupInvuln = 0;
          if (kdTriggered) {
            for (let f = 0; f < 65; f++) {
              api.stepFrames(1);
              const st = ins();
              if (st.p2State !== 'knockdown') { wakeupInvuln = st.p2Invuln; break; }
            }
          }
          return { hitDmgs, maxComboTaken, kdTriggered, wakeupInvuln };
        }""")
        dmg_scaled = len(res_anti_inf['hitDmgs']) >= 8 and res_anti_inf['hitDmgs'][-1] < res_anti_inf['hitDmgs'][0]
        assert_ok(res_anti_inf['kdTriggered'] and dmg_scaled and 20 <= res_anti_inf['wakeupInvuln'] <= 24,
                  f"Anti-infinite triggers hard knockdown at hit 8+ with dmg scaling & 24f wakeup invuln ({res_anti_inf})", failures)

        # ------------------------------------------------------------------
        # 12. V12.2: WHIFF RECOVERY / PUNISH WINDOWS (NO EARLY CANCEL ON WHIFF)
        # ------------------------------------------------------------------
        res_whiff = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          // Far apart -> atk1 whiffs into thin air
          api.forceFightState(300, 1000, 1000, 420);
          sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
          let whiffAtk1Frames = 2;
          let canceledEarly = false;
          for (let f = 0; f < 25; f++) {
            // Try to cancel into atk2, spec, or dash mid-whiff
            if (f === 7) sendKey('keydown', 'KeyJ');
            if (f === 8) sendKey('keyup', 'KeyJ');
            if (f === 9) sendKey('keydown', 'KeyU');
            if (f === 10) sendKey('keyup', 'KeyU');
            if (f === 11) sendKey('keydown', 'KeyL');
            if (f === 12) sendKey('keyup', 'KeyL');
            api.stepFrames(1);
            const st = ins();
            if (st.p1State === 'atk1') whiffAtk1Frames++;
            else {
              if (f < 14 && ['atk2', 'spec', 'dash'].includes(st.p1State)) canceledEarly = true;
              break;
            }
          }
          sendKey('keyup', 'KeyJ'); sendKey('keyup', 'KeyU'); sendKey('keyup', 'KeyL');
          // Now verify that when atk1 CONNECTS, it CAN early-cancel into atk2!
          api.forceFightState(300, 1000, 1000, 68);
          sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
          let hitCanceledToAtk2 = false;
          for (let f = 0; f < 25; f++) {
            if (f === 8) sendKey('keydown', 'KeyJ');
            if (f === 9) sendKey('keyup', 'KeyJ');
            api.stepFrames(1);
            if (ins().p1State === 'atk2') { hitCanceledToAtk2 = true; break; }
          }
          sendKey('keyup', 'KeyJ');
          return { whiffAtk1Frames, canceledEarly, hitCanceledToAtk2 };
        }""")
        assert_ok((not res_whiff['canceledEarly']) and res_whiff['whiffAtk1Frames'] >= 16 and res_whiff['hitCanceledToAtk2'],
                  f"Whiff blocks early cancel & adds +5 recovery frames; hit allows atk2 cancel ({res_whiff})", failures)

        # ------------------------------------------------------------------
        # 13. V12.2: DIRECTIONAL SUBSTITUTION (NEUTRAL / LEFT / RIGHT / UP / DOWN)
        # ------------------------------------------------------------------
        res_dir_sub = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          let smokeSpawns = 0;
          const prevVfx = window.VFX_V12;
          window.VFX_V12 = { spawn(name, opts) { if (name === 'smoke_puff_anime') smokeSpawns++; } };

          const runSub = (holdKey) => {
            api.forceFightState(0, 1000, 1000, 72);
            // Put P1 at 600, P2 at 672 (P2 facing -1 -> left)
            api.setPositions(600, 472, 672, 472, 1, -1);
            // P2 hits P1 into 'hurt'
            sendKey('keydown', 'Digit1'); api.stepFrames(2); sendKey('keyup', 'Digit1');
            for (let f = 0; f < 16; f++) {
              api.stepFrames(1);
              if (ins().p1State === 'hurt') break;
            }
            const pre = ins();
            if (holdKey) sendKey('keydown', holdKey);
            sendKey('keydown', 'KeyL');
            for (let f = 0; f < 6; f++) {
              api.stepFrames(1);
              if (ins().p1Invuln > 0) break;
            }
            sendKey('keyup', 'KeyL');
            if (holdKey) sendKey('keyup', holdKey);
            const post = ins();
            return { preX: pre.p1X, preY: pre.p1Y, p2X: pre.p2X, p2Facing: pre.p2Facing, postX: post.p1X, postY: post.p1Y, postVy: post.p1Vy, postFacing: post.p1Facing, invuln: post.p1Invuln, comboTaken: post.p1ComboTaken };
          };

          const neutral = runSub(null);
          const left = runSub('KeyA');
          const right = runSub('KeyD');
          const up = runSub('KeyW');
          const down = runSub('KeyS');
          window.VFX_V12 = prevVfx;
          return { neutral, left, right, up, down, smokeSpawns };
        }""")
        n_ok = res_dir_sub['neutral']['postX'] > res_dir_sub['neutral']['p2X'] + 50 and res_dir_sub['neutral']['postFacing'] == -1 and res_dir_sub['neutral']['comboTaken'] == 0 and res_dir_sub['neutral']['invuln'] >= 12
        l_ok = res_dir_sub['left']['postX'] <= res_dir_sub['left']['preX'] - 150 and res_dir_sub['left']['postFacing'] == 1
        r_ok = res_dir_sub['right']['postX'] >= res_dir_sub['right']['preX'] + 150 and res_dir_sub['right']['postFacing'] == -1
        u_ok = res_dir_sub['up']['postY'] <= res_dir_sub['up']['preY'] - 110 and res_dir_sub['up']['postVy'] < 0
        d_ok = res_dir_sub['down']['postX'] <= res_dir_sub['down']['preX'] - 140 and res_dir_sub['down']['postY'] >= 470
        assert_ok(n_ok and l_ok and r_ok and u_ok and d_ok and res_dir_sub['smokeSpawns'] == 5,
                  f"Directional Substitution works for Neutral/Left/Right/Up/Down + smoke_puff_anime ({res_dir_sub})", failures)

        # ------------------------------------------------------------------
        # 14. V12.3: AIR COMBO CAP (1 CHAIN PER AIRTIME) + NATURAL DESCENT + RESET ON LAND
        # ------------------------------------------------------------------
        res_air_cap = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          api.forceFightState(300, 1000, 1000, 400);
          // Place P1 high in the air and perform 1 airAtk (whiffs)
          api.setPositions(440, 160, 840, 472, 1, -1);
          sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
          const firstAirState = ins().p1State;
          // Wait for airAtk + whiff recovery to finish while keeping P1 airborne
          for (let f = 0; f < 24; f++) {
            if (ins().p1Y > 300) api.setPositions(440, 180, 840, 472, 1, -1);
            api.stepFrames(1);
            if (ins().p1State !== 'airAtk') break;
          }
          const after1 = ins();
          // Try a 2nd airAtk while still airborne -> MUST be blocked by airComboUsed!
          api.setPositions(440, 200, 840, 472, 1, -1);
          sendKey('keydown', 'KeyJ'); api.stepFrames(3); sendKey('keyup', 'KeyJ');
          const secondAirAtkState = ins().p1State;
          const vyFalling = ins().p1Vy;
          // Try airSpec while still airborne -> MUST also be blocked by airComboUsed!
          sendKey('keydown', 'KeyU'); api.stepFrames(3); sendKey('keyup', 'KeyU');
          const secondAirSpecState = ins().p1State;
          // Land on ground -> airComboUsed must reset to false!
          api.setPositions(440, 472, 840, 472, 1, -1);
          api.stepFrames(2);
          const afterLandUsed = ins().p1AirComboUsed;
          return { firstAirState, usedAfter1: after1.p1AirComboUsed, secondAirAtkState, vyFalling, secondAirSpecState, afterLandUsed };
        }""")
        assert_ok(
            res_air_cap['firstAirState'] == 'airAtk'
            and res_air_cap['usedAfter1']
            and res_air_cap['secondAirAtkState'] != 'airAtk'
            and res_air_cap['secondAirSpecState'] != 'airSpec'
            and res_air_cap['vyFalling'] > 0
            and (not res_air_cap['afterLandUsed']),
            f"Air combo capped to 1 chain per airtime with natural descent & reset on landing ({res_air_cap})",
            failures,
        )

        # ------------------------------------------------------------------
        # 15. V12.3: DISTINCT 3-WAY SUPER_FLASH JAPANESE BANNERS (I / W+I / S+I)
        # ------------------------------------------------------------------
        res_sf3 = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          const probe = (keys) => {
            api.forceFightState(300, 1000, 1000, 240);
            for (const k of keys) sendKey('keydown', k);
            api.stepFrames(1);
            for (const k of keys) sendKey('keyup', k);
            const st = ins();
            return { active: st.superFlashActive, slot: st.superFlashMoveSlot, name: st.superFlashMoveName, badge: st.superFlashDirBadge, feed: st.p1MoveFeed };
          };
          return {
            n: probe(['KeyI']),
            u: probe(['KeyW', 'KeyI']),
            d: probe(['KeyS', 'KeyI']),
          };
        }""")
        sf_names = {res_sf3['n']['name'], res_sf3['u']['name'], res_sf3['d']['name']}
        sf_ok = (
            res_sf3['n']['active'] and res_sf3['n']['slot'] == 'super' and res_sf3['n']['badge'] == 'I'
            and res_sf3['u']['active'] and res_sf3['u']['slot'] == 'upSuper' and res_sf3['u']['badge'] == 'W+I'
            and res_sf3['d']['active'] and res_sf3['d']['slot'] == 'downSuper' and res_sf3['d']['badge'] == 'S+I'
            and len(sf_names) == 3 and all(bool(x) for x in sf_names)
        )
        assert_ok(sf_ok, f"3-way SUPER_FLASH has distinct slots, badges & Japanese move names ({res_sf3})", failures)

        # ------------------------------------------------------------------
        # 16. V12.3: COUNTER / PUNISH (+12% BONUS DMG) & HUD MOVE FEED
        # ------------------------------------------------------------------
        res_counter = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          // Baseline neutral hit damage
          api.forceFightState(300, 1000, 1000, 70);
          sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
          for (let f = 0; f < 16; f++) { api.stepFrames(1); if (ins().p2Hp < 1000) break; }
          const normalDmg = 1000 - ins().p2Hp;
          // COUNTER hit: P1 starts atk1 2f before P2 starts atk1 -> hits P2 during startup!
          api.forceFightState(300, 1000, 1000, 70);
          sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
          sendKey('keydown', 'Digit1'); api.stepFrames(2); sendKey('keyup', 'Digit1');
          for (let f = 0; f < 16; f++) { api.stepFrames(1); if (ins().p2Hp < 1000) break; }
          const ctrSt = ins();
          const counterDmg = 1000 - ctrSt.p2Hp;
          // Special move feed check (KeyU)
          api.forceFightState(300, 1000, 1000, 220);
          sendKey('keydown', 'KeyU'); api.stepFrames(2); sendKey('keyup', 'KeyU');
          const specFeed = ins().p1MoveFeed;
          return { normalDmg, counterDmg, tag: ctrSt.p1LastExchangeTag, ctrFeed: ctrSt.p1MoveFeed, specFeed };
        }""")
        assert_ok(
            res_counter['tag'] == 'COUNTER'
            and res_counter['counterDmg'] > res_counter['normalDmg']
            and res_counter['ctrFeed'] is not None and 'カウンター' in res_counter['ctrFeed']['text']
            and res_counter['specFeed'] is not None and res_counter['specFeed']['tag'] == 'U' and bool(res_counter['specFeed']['text']),
            f"COUNTER (+12% dmg) & HUD Move Feed work cleanly ({res_counter})",
            failures,
        )

        # ------------------------------------------------------------------
        # 18. V12.4 KNOCKDOWN REGRESSION: No re-knockdown loop while down &
        #     KO knockdown stays flat at stateTimer === 0 (never loops 10->0->10)
        # ------------------------------------------------------------------
        res_kd = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          // (A) Live knockdown on Sasuke: full J1->J4 natural knockdown, then keep pressing J while P2 is down
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          api.forceFightState(300, 1000, 1000, 68);
          let kdEntered = false, kdDur = 0, hpOnKd = 1000, atk4Done = false;
          for (let f = 0; f < 130 && !kdEntered; f++) {
            if (!atk4Done) {
              if (f % 4 === 0) sendKey('keydown', 'KeyJ');
              if (f % 4 === 1) sendKey('keyup', 'KeyJ');
            }
            api.stepFrames(1);
            const s = ins();
            if (s.p1State === 'atk4') atk4Done = true;
            if (s.p2State === 'knockdown') {
              kdEntered = true; kdDur = s.p2StateDur; hpOnKd = s.p2Hp; break;
            }
          }
          sendKey('keyup', 'KeyJ');
          let prevTimer = ins().p2StateTimer;
          let timerIncreased = false, dmgWhileDown = false, roseOnce = false, wakeupInvuln = 0;
          for (let f = 0; f < 65; f++) {
            // Try hitting Sasuke while he is already knocked down
            if (f % 8 === 0) { sendKey('keydown', 'KeyJ'); api.stepFrames(1); sendKey('keyup', 'KeyJ'); }
            else api.stepFrames(1);
            const s = ins();
            if (s.p2State === 'knockdown') {
              if (s.p2StateTimer > prevTimer) timerIncreased = true;
              if (s.p2Hp < hpOnKd) dmgWhileDown = true;
              prevTimer = s.p2StateTimer;
            } else {
              roseOnce = true;
              wakeupInvuln = s.p2Invuln;
              break;
            }
          }
          // (B) KO knockdown across multiple fighters (incl. Sasuke & Danzo if present)
          const testLosers = ['sasuke', 'naruto', 'hokage_naruto'];
          if (api.getCharIds().includes('danzo')) testLosers.push('danzo');
          const koResults = [];
          for (const lid of testLosers) {
            api.setupMatch('2p', 'naruto', lid, 'chunin');
            api.forceFightState(300, 1000, 10, 68);
            sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
            let koSeen = false, koDur = 0, prevT = 999, koOscillated = false, stayedZero = 0;
            for (let f = 0; f < 140; f++) {
              api.stepFrames(1);
              const s = ins();
              if (s.p2Hp <= 0 && s.p2State === 'knockdown') {
                if (!koSeen) { koSeen = true; koDur = s.p2StateDur; prevT = s.p2StateTimer; }
                else {
                  if (s.p2StateTimer > prevT) koOscillated = true;
                  prevT = s.p2StateTimer;
                }
                if (s.p2StateTimer === 0) stayedZero++;
              }
            }
            koResults.push({ id: lid, koSeen, koDur, finalT: prevT, koOscillated, stayedZero });
          }
          return { kdEntered, kdDur, timerIncreased, dmgWhileDown, roseOnce, wakeupInvuln, koResults };
        }""")
        assert_ok(
            res_kd['kdEntered'] and res_kd['kdDur'] in (30, 38)
            and not res_kd['timerIncreased'] and not res_kd['dmgWhileDown']
            and res_kd['roseOnce'] and res_kd['wakeupInvuln'] >= 20,
            f"Live knockdown monotonic ->0 with 0 re-hit loop & wakeup invuln ({res_kd})",
            failures,
        )
        assert_ok(
            all(r['koSeen'] and r['koDur'] == 38 and not r['koOscillated'] and r['finalT'] == 0 and r['stayedZero'] >= 20
                for r in res_kd['koResults']),
            f"KO knockdown stays flat at stateTimer=0 with 0 oscillation across fighters ({res_kd['koResults']})",
            failures,
        )

        # ------------------------------------------------------------------
        # 19. V12.5 SUPER FLASH 34f, MOVE FEED 115f & UPDRAFT CRISP LAUNCH
        # ------------------------------------------------------------------
        res_v125 = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          const tuning = window.V12_TUNING || {};
          // Test crisp updraft takeoff launch on Final Valley ('valley', zone at WORLD_W * 0.5 = 640)
          api.setupMatch('2p', 'naruto', 'sasuke', 'valley');
          api.forceFightState(300, 1000, 1000, 220);
          api.setPositions(640, 472, 920, 472, 1, -1);
          api.stepFrames(2);
          const afterLaunch = ins();
          // Verify no infinite mid-air bobbing: vy monotonically increases under gravity (never yanked back up)
          let prevVy = afterLaunch.p1Vy;
          let yankedMidAir = false;
          let maxAirHeight = 472 - afterLaunch.p1Y;
          for (let f = 0; f < 14; f++) {
            api.stepFrames(1);
            const s = ins();
            if (s.p1Vy < prevVy - 0.1) yankedMidAir = true;
            prevVy = s.p1Vy;
            maxAirHeight = Math.max(maxAirHeight, 472 - s.p1Y);
          }
          // Fast-fall escape immediately overrides updraft arc
          sendKey('keydown', 'KeyS'); api.stepFrames(2); sendKey('keyup', 'KeyS');
          const afterFF = ins();
          return {
            superFlashFrames: tuning.SUPER_FLASH_FRAMES,
            moveFeedFrames: tuning.MOVE_FEED_FRAMES,
            launchVy: afterLaunch.p1Vy,
            updraftCd: afterLaunch.p1UpdraftCd,
            yankedMidAir,
            maxAirHeight: Math.round(maxAirHeight),
            ffActive: afterFF.p1FastFall,
            ffVy: afterFF.p1Vy
          };
        }""")
        assert_ok(
            res_v125['superFlashFrames'] == 78 and res_v125['moveFeedFrames'] >= 150,
            f"V12.6 Super Flash (78f) & Move Feed (>=150f) durations OK ({res_v125})",
            failures,
        )
        assert_ok(
            res_v125['launchVy'] <= -13.0 and res_v125['updraftCd'] >= 70
            and not res_v125['yankedMidAir'] and res_v125['maxAirHeight'] >= 80
            and res_v125['ffActive'] and res_v125['ffVy'] >= 14.0,
            f"V12.5 Updraft crisp takeoff launch, cooldown, zero mid-air bobbing & fast-fall escape OK ({res_v125})",
            failures,
        )

        # ------------------------------------------------------------------
        # 20. V12.6 FEEL TUNING: SUPER BANNER POST-FLASH RIBBON, COMPACT
        #     KNOCKDOWN DISTANCE (<= 190px) & ANTI_INFINITE_KNOCKDOWN_HIT=6
        # ------------------------------------------------------------------
        res_v126 = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          const tuning = window.V12_TUNING || {};
          // (A) Post-flash superBanner persistence after 78f Super Flash
          api.setupMatch('2p', 'naruto', 'sasuke', 'konoha');
          api.forceFightState(300, 1000, 1000, 200);
          sendKey('keydown', 'KeyI'); api.stepFrames(2); sendKey('keyup', 'KeyI');
          let flashFrames = 0;
          for (let f = 0; f < 95; f++) {
            const st = ins();
            if (st.superFlashActive) { flashFrames++; api.stepFrames(1); }
            else break;
          }
          api.stepFrames(2);
          const bannerAfterFlash = ins().superBanner;
          // (B) Compact knockdown horizontal travel distance (<= 190px)
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          api.forceFightState(300, 1000, 1000, 68);
          let kdStartX = 0, kdEndX = 0, kdSeen = false, atk4Done2 = false;
          for (let f = 0; f < 130 && !kdSeen; f++) {
            if (!atk4Done2) {
              if (f % 4 === 0) sendKey('keydown', 'KeyJ');
              if (f % 4 === 1) sendKey('keyup', 'KeyJ');
            }
            api.stepFrames(1);
            const s = ins();
            if (s.p1State === 'atk4') atk4Done2 = true;
            if (s.p2State === 'knockdown') { kdSeen = true; kdStartX = s.p2X; break; }
          }
          sendKey('keyup', 'KeyJ');
          for (let f = 0; f < 45; f++) {
            api.stepFrames(1);
            const s = ins();
            kdEndX = s.p2X;
            if (s.p2State !== 'knockdown') break;
          }
          const kdDist = Math.round(Math.abs(kdEndX - kdStartX));
          return {
            antiInfHit: tuning.ANTI_INFINITE_KNOCKDOWN_HIT,
            flashFrames,
            bannerAfterFlash,
            kdSeen,
            kdDist
          };
        }""")
        assert_ok(
            res_v126['antiInfHit'] == 8
            and res_v126['flashFrames'] >= 74
            and res_v126['bannerAfterFlash'] is not None
            and res_v126['bannerAfterFlash']['badge'] == 'I'
            and res_v126['bannerAfterFlash']['timer'] >= 65
            and res_v126['kdSeen'] and res_v126['kdDist'] <= 190,
            f"V12.6/12.7 post-flash superBanner ribbon, ANTI_INFINITE_KNOCKDOWN_HIT=8 & compact knockdown distance <=190px OK ({res_v126})",
            failures,
        )

        # ------------------------------------------------------------------
        # 21. V12.7 COMBO CONTINUITY, NATURAL END-OF-COMBO KNOCKDOWN &
        #     GUARANTEED ULTIMATE (I / W+I / S+I) KNOCKDOWN
        # ------------------------------------------------------------------
        res_v127 = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          // (A) fwdAtk (D+J) on hit #1 keeps defender in 'hurt' stagger (NOT instant knockdown!) and allows follow-up J
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          api.forceFightState(300, 1000, 1000, 74);
          sendKey('keydown', 'KeyD'); sendKey('keydown', 'KeyJ'); api.stepFrames(2);
          sendKey('keyup', 'KeyJ'); sendKey('keyup', 'KeyD');
          let fwdHitState = '', fwdHp1 = 1000;
          for (let f = 0; f < 22; f++) {
            api.stepFrames(1);
            const s = ins();
            if (s.p2Hp < 1000) { fwdHitState = s.p2State; fwdHp1 = s.p2Hp; break; }
          }
          // Follow up immediately with KeyJ while defender is staggered
          api.stepFrames(8);
          sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
          let fwdHp2 = fwdHp1;
          for (let f = 0; f < 18; f++) {
            api.stepFrames(1);
            if (ins().p2Hp < fwdHp1) { fwdHp2 = ins().p2Hp; break; }
          }
          // (B) U special on hit #1 keeps defender in 'hurt' stagger (NOT instant knockdown!)
          api.setupMatch('2p', 'sasuke', 'naruto', 'chunin');
          api.forceFightState(300, 1000, 1000, 110);
          sendKey('keydown', 'KeyU'); api.stepFrames(2); sendKey('keyup', 'KeyU');
          let specHitState = '', specHp1 = 1000;
          for (let f = 0; f < 30; f++) {
            api.stepFrames(1);
            const s = ins();
            if (s.p2Hp < 1000) { specHitState = s.p2State; specHp1 = s.p2Hp; break; }
          }
          // (C) J1->J2->J3->J4 leaves defender in 'hurt' with pendingKnockdown=true -> attacker CAN follow up with U!
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          api.forceFightState(300, 1000, 1000, 68);
          let atk4HitState = '', atk4Pending = false, atk4Hp = 1000;
          for (let f = 0; f < 80; f++) {
            if (f % 4 === 0) sendKey('keydown', 'KeyJ');
            if (f % 4 === 1) sendKey('keyup', 'KeyJ');
            api.stepFrames(1);
            const s = ins();
            if (s.p1State === 'atk4' && s.p2PendingKnockdown) {
              atk4HitState = s.p2State; atk4Pending = s.p2PendingKnockdown; atk4Hp = s.p2Hp; break;
            }
          }
          sendKey('keyup', 'KeyJ');
          // Cancel/follow up into U before stagger ends
          sendKey('keydown', 'KeyU'); api.stepFrames(2); sendKey('keyup', 'KeyU');
          let postAtk4SpecHp = atk4Hp;
          for (let f = 0; f < 32; f++) {
            api.stepFrames(1);
            if (ins().p2Hp < atk4Hp) { postAtk4SpecHp = ins().p2Hp; break; }
          }
          // (D) Single-hit Ultimate (Naruto I Rasengan) & Multi-hit Ultimate (Naruto W+I Rasenshuriken) BOTH end in knockdown!
          const checkUltKd = (keys) => {
            api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
            api.forceFightState(300, 1000, 1500, 130);
            for (const k of keys) sendKey('keydown', k);
            api.stepFrames(2);
            for (const k of keys) sendKey('keyup', k);
            let ultHit = false, ultKd = false;
            for (let f = 0; f < 190; f++) {
              api.stepFrames(1);
              const s = ins();
              if (s.p2Hp < 1500) ultHit = true;
              if (ultHit && s.p2State === 'knockdown') { ultKd = true; break; }
            }
            return { ultHit, ultKd };
          };
          const ultSingle = checkUltKd(['KeyI']);
          const ultMulti = checkUltKd(['KeyW', 'KeyI']);
          return {
            fwdHitState, fwdFollowConnected: fwdHp2 < fwdHp1,
            specHitState,
            atk4HitState, atk4Pending, atk4CancelConnected: postAtk4SpecHp < atk4Hp,
            ultSingle, ultMulti
          };
        }""")
        assert_ok(
            res_v127['fwdHitState'] == 'hurt' and res_v127['fwdFollowConnected']
            and res_v127['specHitState'] == 'hurt'
            and res_v127['atk4HitState'] == 'hurt' and res_v127['atk4Pending'] and res_v127['atk4CancelConnected']
            and res_v127['ultSingle']['ultHit'] and res_v127['ultSingle']['ultKd']
            and res_v127['ultMulti']['ultHit'] and res_v127['ultMulti']['ultKd'],
            f"V12.7 combo continuity (fwdAtk/U/atk4 stay hurt + follow-up connects) & guaranteed single/multi Ult knockdown OK ({res_v127})",
            failures,
        )

        # ------------------------------------------------------------------
        # 22. V13 INSTANT FRAME-1 LEFT/RIGHT TURN + LAST-KEY-WINS SOCD
        # ------------------------------------------------------------------
        res_turn = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          const checkInstantTurn = (actionCode) => {
            api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
            api.forceFightState(300, 1000, 1000, 300);
            // P1 starts facing +1; press A + action simultaneously -> must flip to -1 on Frame 1!
            sendKey('keydown', 'KeyA'); sendKey('keydown', actionCode);
            api.stepFrames(1);
            const st = ins();
            sendKey('keyup', actionCode); sendKey('keyup', 'KeyA');
            return { facing: st.p1Facing, state: st.p1State };
          };
          const aj = checkInstantTurn('KeyJ');
          const au = checkInstantTurn('KeyU');
          const ai = checkInstantTurn('KeyI');
          // Turn while holding S guard
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          api.forceFightState(300, 1000, 1000, 300);
          sendKey('keydown', 'KeyS'); api.stepFrames(2);
          sendKey('keydown', 'KeyA'); api.stepFrames(1);
          const guardLeft = ins().p1Facing;
          sendKey('keyup', 'KeyA');
          sendKey('keydown', 'KeyD'); api.stepFrames(1);
          const guardRight = ins().p1Facing;
          sendKey('keyup', 'KeyD'); sendKey('keyup', 'KeyS');
          // Last-key-wins SOCD: hold A, then also press D -> must face +1; release D -> back to -1
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          api.forceFightState(300, 1000, 1000, 300);
          sendKey('keydown', 'KeyA'); api.stepFrames(2);
          const socdA = ins().p1Facing;
          sendKey('keydown', 'KeyD'); api.stepFrames(1);
          const socdAD = ins().p1Facing;
          sendKey('keyup', 'KeyD'); api.stepFrames(1);
          const socdBackA = ins().p1Facing;
          sendKey('keyup', 'KeyA');
          return { aj, au, ai, guardLeft, guardRight, socdA, socdAD, socdBackA };
        }""")
        assert_ok(
            res_turn['aj']['facing'] == -1
            and res_turn['au']['facing'] == -1
            and res_turn['ai']['facing'] == -1
            and res_turn['guardLeft'] == -1 and res_turn['guardRight'] == 1
            and res_turn['socdA'] == -1 and res_turn['socdAD'] == 1 and res_turn['socdBackA'] == -1,
            f"V13 Frame-1 instant turn (A+J/U/I, guard turn) & last-key-wins SOCD OK ({res_turn})",
            failures,
        )

        # ------------------------------------------------------------------
        # 23. V13 ANTI-SUBSTITUTION SNAP-TURN/GUARD & INTERRUPTIBLE SUPER STARTUP
        # ------------------------------------------------------------------
        res_v13_combat = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const sendKey = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          // (A) Anti-Sub Snap-Turn & Guard: P1 hits P2 -> P2 substitutes behind P1 (Digit3) -> P1 is mid-attack and IMMEDIATELY snaps left & guards on Frame 1!
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          api.forceFightState(300, 1000, 1000, 68);
          sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
          for (let f = 0; f < 14; f++) { api.stepFrames(1); if (ins().p2State === 'hurt') break; }
          // P2 substitutes behind P1 while P1 is still in atk1 (step past 3f hitstop)
          sendKey('keydown', 'Digit3');
          for (let f = 0; f < 8; f++) { api.stepFrames(1); if (ins().p2X < ins().p1X) break; }
          sendKey('keyup', 'Digit3');
          const p2BehindP1 = ins().p2X < ins().p1X;
          // P1 immediately presses A + S (snap-turn left + guard) on Frame 1!
          sendKey('keydown', 'KeyA'); sendKey('keydown', 'KeyS'); api.stepFrames(1);
          const afterSubGuard = ins();
          sendKey('keyup', 'KeyA'); sendKey('keyup', 'KeyS');

          // (B) Interruptible Super Startup: P1 starts KeyJ 2f BEFORE P2 starts super (Digit5 = 2P super) -> P1 interrupts P2!
          api.setupMatch('2p', 'naruto', 'sasuke', 'chunin');
          api.forceFightState(300, 1000, 1000, 68);
          sendKey('keydown', 'KeyJ'); api.stepFrames(2); sendKey('keyup', 'KeyJ');
          sendKey('keydown', 'Digit5'); api.stepFrames(2); sendKey('keyup', 'Digit5');
          // Wait out P2's 78f Super Flash, then step 12f -> P1's active atk1 interrupts P2's super startup!
          for (let f = 0; f < 95; f++) {
            api.stepFrames(1);
            if (!ins().superFlashActive && ins().p2Hp < 1000) break;
          }
          const supIntSt = ins();
          const p2Projs = api.getProjectiles().filter(p => p.owner === 2).length;
          return {
            p2BehindP1,
            subGuardFacing: afterSubGuard.p1Facing,
            subGuardState: afterSubGuard.p1State,
            p2InterruptedState: supIntSt.p2State,
            p2InterruptedHp: supIntSt.p2Hp,
            p2SuperProjFired: p2Projs > 0
          };
        }""")
        assert_ok(
            res_v13_combat['p2BehindP1']
            and res_v13_combat['subGuardFacing'] == -1
            and res_v13_combat['subGuardState'] == 'guard',
            f"V13 Anti-Substitution Frame-1 snap-turn & guard OK ({res_v13_combat})",
            failures,
        )
        assert_ok(
            res_v13_combat['p2InterruptedState'] == 'hurt'
            and res_v13_combat['p2InterruptedHp'] < 1000
            and not res_v13_combat['p2SuperProjFired'],
            f"V13 Interruptible Super Startup (先手打斷大招) OK ({res_v13_combat})",
            failures,
        )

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
