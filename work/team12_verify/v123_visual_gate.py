#!/usr/bin/env python3
"""Naruto Storm HD-2D v12.3 Visual Gate & Gameplay Verification.

Captures and verifies:
1. Live in-match Super Flash Japanese banners for I (super), W+I (upSuper), S+I (downSuper)
   on naruto and sasuke (verifying distinct visual themes, Japanese move names, badges, and HUD Move Feed).
2. 4-form x 8-move zoomed contact sheet (naruto, sasuke, tsunade, tobirama) comparing:
   spec (U), upSpec (W+U), subSpec (S+U), super (I), upSuper (W+I), downSuper (S+I), airAtk3, airDownAtk.
3. Live COUNTER/PUNISH + HUD Move Feed capture.
4. Independent runtime checks:
   - SFX_V12.voiceEnabled === false by default (0 speechSynthesis calls on super/victory).
   - Air combo cap: max 1 air melee chain per airtime, natural descent, resets on landing.
   - Distinct Japanese move names across all 6 slots for naruto, sasuke, tsunade, tobirama, hokage_naruto.
"""
from __future__ import annotations

import base64
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML_PATH = Path('/home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html')
OUT_DIR = Path('/home/antigravity/changyushu214-commits/naruto-storm-hd2d/work/team12_verify/v123_shots')


def save_data_url(data_url: str, path: Path) -> None:
    b64 = data_url.split(',', 1)[1]
    path.write_bytes(base64.b64decode(b64))
    print(f'[SHOT] {path}', flush=True)


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    console_errs: list[str] = []
    page_errs: list[str] = []
    fails: list[str] = []

    def check(cond: bool, msg: str) -> None:
        tag = 'PASS' if cond else 'FAIL'
        print(f'[{tag}] {msg}', flush=True)
        if not cond:
            fails.append(msg)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={'width': 1280, 'height': 720})
        page.on('console', lambda m: console_errs.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: page_errs.append(str(e)))
        page.goto(f'file://{HTML_PATH.resolve()}', wait_until='load')
        page.wait_for_function(
            '() => window.__STORM_INSPECT__ && window.__STORM_TEST_API__ && window.ANIM_V12 && window.SFX_V12',
            timeout=20000,
        )

        # ------------------------------------------------------------------
        # 1. TTS OFF BY DEFAULT + DISTINCT 6-SLOT JAPANESE MOVE NAMES
        # ------------------------------------------------------------------
        audio_chk = page.evaluate("""() => {
          const S = window.SFX_V12;
          let ttsCalls = 0;
          const origSpeak = window.speechSynthesis && window.speechSynthesis.speak;
          if (window.speechSynthesis) {
            window.speechSynthesis.speak = () => { ttsCalls++; };
          }
          S.voice('naruto', 'super', 'super');
          S.voice('naruto', 'victory');
          S.voice('sasuke', 'super', 'upSuper');
          if (window.speechSynthesis && origSpeak) window.speechSynthesis.speak = origSpeak;

          const slots = ['spec', 'upSpec', 'subSpec', 'super', 'upSuper', 'downSuper'];
          const samples = {};
          let allDistinct = true;
          for (const cid of ['naruto', 'sasuke', 'tsunade', 'tobirama', 'hokage_naruto']) {
            const names = slots.map(sl => S.getMoveNameJP(cid, sl));
            samples[cid] = names;
            if (new Set(names).size !== 6) allDistinct = false;
          }
          return { voiceEnabled: S.voiceEnabled, ttsCalls, allDistinct, samples };
        }""")
        check(audio_chk['voiceEnabled'] is False and audio_chk['ttsCalls'] == 0,
              f"TTS disabled by default (voiceEnabled={audio_chk['voiceEnabled']}, ttsCalls={audio_chk['ttsCalls']})")
        check(audio_chk['allDistinct'], f"All 6 directional move names distinct per char: {audio_chk['samples']}")

        # ------------------------------------------------------------------
        # 2. LIVE SUPER FLASH JAPANESE BANNERS: I vs W+I vs S+I (naruto & sasuke)
        # ------------------------------------------------------------------
        def capture_super(char_id: str, opp_id: str, slot_label: str, hold_dir: str | None, out_name: str):
            res = page.evaluate("""async ({charId, oppId, holdDir}) => {
              const api = window.__STORM_TEST_API__;
              const ins = window.__STORM_INSPECT__;
              api.setupMatch('2p', charId, oppId, 'final_valley');
              window.ANIM_V12.preload([charId, oppId]);
              const t0 = performance.now();
              while (!(window.ANIM_V12.ready(charId) && window.ANIM_V12.ready(oppId)) && performance.now() - t0 < 10000) {
                await new Promise(r => setTimeout(r, 25));
              }
              api.forceFightState(300, 1000, 1000, 260);
              api.setPositions(460, 472, 760, 472, 1, -1);
              if (holdDir) window.dispatchEvent(new KeyboardEvent('keydown', { code: holdDir, bubbles: true }));
              window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI', bubbles: true }));
              api.stepFrames(2);
              window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyI', bubbles: true }));
              if (holdDir) window.dispatchEvent(new KeyboardEvent('keyup', { code: holdDir, bubbles: true }));
              // Step to mid-flash (t ~ 0.45, band fully slid in) and capture exact canvas frame
              api.stepFrames(5);
              const s = ins();
              const cv = document.getElementById('gameCanvas') || document.querySelector('canvas');
              const dataUrl = cv ? cv.toDataURL('image/png') : null;
              return {
                p1State: s.p1State,
                superFlashActive: s.superFlashActive,
                moveSlot: s.superFlashMoveSlot,
                moveName: s.superFlashMoveName,
                dirBadge: s.superFlashDirBadge,
                p1MoveFeed: s.p1MoveFeed,
                dataUrl,
              };
            }""", {'charId': char_id, 'oppId': opp_id, 'holdDir': hold_dir})
            if res.get('dataUrl'):
                save_data_url(res['dataUrl'], OUT_DIR / out_name)
            info = {k: v for k, v in res.items() if k != 'dataUrl'}
            print(f'[INFO] {char_id} {slot_label} -> {info}', flush=True)
            return info

        n_i = capture_super('naruto', 'sasuke', 'I (super)', None, 'live_naruto_I_super.png')
        n_wi = capture_super('naruto', 'sasuke', 'W+I (upSuper)', 'KeyW', 'live_naruto_WI_upSuper.png')
        n_si = capture_super('naruto', 'sasuke', 'S+I (downSuper)', 'KeyS', 'live_naruto_SI_downSuper.png')
        s_wi = capture_super('sasuke', 'naruto', 'W+I (upSuper)', 'KeyW', 'live_sasuke_WI_upSuper.png')
        s_si = capture_super('sasuke', 'naruto', 'S+I (downSuper)', 'KeyS', 'live_sasuke_SI_downSuper.png')
        check(
            n_i['superFlashActive'] and n_wi['superFlashActive'] and n_si['superFlashActive'] and
            len({n_i['moveName'], n_wi['moveName'], n_si['moveName']}) == 3 and
            [n_i['dirBadge'], n_wi['dirBadge'], n_si['dirBadge']] == ['I', 'W+I', 'S+I'],
            f"Naruto 3-way SUPER_FLASH active with distinct JP names & badges ({n_i['moveName']}, {n_wi['moveName']}, {n_si['moveName']})"
        )
        check(
            s_wi['superFlashActive'] and s_si['superFlashActive'] and
            s_wi['moveName'] != s_si['moveName'] and
            [s_wi['dirBadge'], s_si['dirBadge']] == ['W+I', 'S+I'],
            f"Sasuke W+I & S+I SUPER_FLASH active with distinct JP names ({s_wi['moveName']}, {s_si['moveName']})"
        )

        # ------------------------------------------------------------------
        # 3. LIVE COUNTER / PUNISH + HUD MOVE FEED SCREENSHOT
        # ------------------------------------------------------------------
        counter_info = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          api.setupMatch('2p', 'naruto', 'sasuke', 'final_valley');
          api.forceFightState(100, 1000, 1000, 80);
          api.setPositions(580, 472, 660, 472, 1, -1);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Numpad1', bubbles: true }));
          api.stepFrames(2);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Numpad1', bubbles: true }));
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', bubbles: true }));
          api.stepFrames(2);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ', bubbles: true }));
          api.stepFrames(8);
          return { p1Hp: ins().p1Hp, p2Hp: ins().p2Hp, p2State: ins().p2State, p2MoveFeed: ins().p2MoveFeed };
        }""")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'live_counter_feed.png'))
        print(f'[INFO] live_counter_feed: {counter_info}', flush=True)

        # ------------------------------------------------------------------
        # 4. INDEPENDENT AIR COMBO CAP PROBE (1 chain per jump, resets on land)
        # ------------------------------------------------------------------
        air_res = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const down = c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true }));
          const up = c => window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true }));
          api.setupMatch('2p', 'naruto', 'sasuke', 'final_valley');
          api.forceFightState(100, 1000, 1000, 260);
          api.setPositions(480, 472, 740, 472, 1, -1);

          // Jump up
          down('KeyK'); api.stepFrames(2); up('KeyK');
          api.stepFrames(8);
          // Whiff first airAtk -> should finish and set airComboUsed = true
          down('KeyJ'); api.stepFrames(2); up('KeyJ');
          let sawFirstAirAtk = false;
          let sawSecondAirAtk = false;
          for (let f = 0; f < 50; f++) {
            api.stepFrames(1);
            const s = ins();
            if (s.p1State === 'airAtk') sawFirstAirAtk = true;
            if (sawFirstAirAtk && s.p1State === 'fall') {
              down('KeyJ'); api.stepFrames(2); up('KeyJ');
              const s2 = ins();
              if (s2.p1State === 'airAtk' || s2.p1State === 'airAtk2') sawSecondAirAtk = true;
            }
            if (s.p1Y >= 471 && f > 12) break;
          }
          api.stepFrames(8); // settle on ground
          const landedY = ins().p1Y;
          const usedAfterLand = ins().p1AirComboUsed;
          // Jump again after landing -> airAtk MUST work again!
          down('KeyK'); api.stepFrames(2); up('KeyK');
          for (let f = 0; f < 10; f++) { api.stepFrames(1); if (ins().p1Y < 450) break; }
          const airY2 = ins().p1Y;
          down('KeyJ'); api.stepFrames(2); up('KeyJ');
          api.stepFrames(2);
          const afterRelandState = ins().p1State;
          return { sawFirstAirAtk, sawSecondAirAtk, landedY: Math.round(landedY), usedAfterLand, airY2: Math.round(airY2), afterRelandState };
        }""")
        check(air_res['sawFirstAirAtk'] and (not air_res['sawSecondAirAtk']) and air_res['landedY'] >= 471 and (not air_res['usedAfterLand']) and air_res['afterRelandState'] == 'airAtk',
              f"Air combo cap (1 chain per jump, natural land, resets on land): {air_res}")

        # ------------------------------------------------------------------
        # 5. 4-FORM x 8-MOVE DIRECTIONAL SILHOUETTE CONTACT SHEET
        # ------------------------------------------------------------------
        sheet = page.evaluate("""async () => {
          const A = window.ANIM_V12;
          const forms = ['naruto', 'sasuke', 'tsunade', 'tobirama'];
          A.preload(forms);
          const t0 = performance.now();
          while (!forms.every(id => A.ready(id)) && performance.now() - t0 < 15000) {
            await new Promise(r => setTimeout(r, 30));
          }
          const cols = [
            { label: 'U (spec)',       state: 'spec',       dur: 30, rem: 12, vx: 10 },
            { label: 'W+U (upSpec)',   state: 'upSpec',     dur: 30, rem: 12, vx: 2  },
            { label: 'S+U (subSpec)',  state: 'subSpec',    dur: 30, rem: 12, vx: 0  },
            { label: 'I (super)',      state: 'super',      dur: 50, rem: 18, vx: 14 },
            { label: 'W+I (upSuper)',  state: 'upSuper',    dur: 50, rem: 18, vx: 0  },
            { label: 'S+I (downSuper)',state: 'downSuper',  dur: 50, rem: 18, vx: 0  },
            { label: 'AIR ATK 3',      state: 'airAtk3',    dur: 22, rem: 10, vx: 2  },
            { label: 'S+J DIVE',       state: 'airDownAtk', dur: 24, rem: 10, vx: 2  },
          ];
          const cellW = 200, cellH = 200, hdrH = 34;
          const cv = document.createElement('canvas');
          cv.width = cellW * cols.length;
          cv.height = hdrH + cellH * forms.length;
          const ctx = cv.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.fillStyle = '#020617';
          ctx.fillRect(0, 0, cv.width, hdrH);
          ctx.font = 'bold 13px monospace';
          ctx.fillStyle = '#fde047';
          ctx.textAlign = 'center';
          cols.forEach((c, ci) => ctx.fillText(c.label, ci * cellW + cellW / 2, 22));

          for (let ri = 0; ri < forms.length; ri++) {
            const fid = forms[ri];
            const yTop = hdrH + ri * cellH;
            const groundY = yTop + cellH - 32;
            for (let ci = 0; ci < cols.length; ci++) {
              const col = cols[ci];
              const xLeft = ci * cellW;
              const cx = xLeft + cellW * 0.50;
              ctx.save();
              ctx.beginPath(); ctx.rect(xLeft, yTop, cellW, cellH); ctx.clip();
              ctx.strokeStyle = 'rgba(148,163,184,0.22)';
              ctx.strokeRect(xLeft + 0.5, yTop + 0.5, cellW - 1, cellH - 1);
              ctx.fillStyle = 'rgba(51,65,85,0.45)';
              ctx.fillRect(xLeft, groundY, cellW, cellH - (groundY - yTop));
              const f = {
                def: { id: fid, color: '#f97316', awakenColor: '#facc15' },
                id: fid, x: cx, y: groundY, vx: col.vx, vy: 0, facing: 1,
                state: col.state, stateDur: col.dur, stateTimer: col.rem, animTick: 24, awakened: false,
              };
              ctx.save();
              ctx.translate(cx, groundY);
              ctx.scale(1.35, 1.35);
              ctx.translate(-cx, -groundY);
              ctx.imageSmoothingEnabled = false;
              A.drawFighter(ctx, f, cx, groundY, 1, { noTrail: false });
              ctx.restore();
              if (ci === 0) {
                ctx.fillStyle = 'rgba(2,6,23,0.82)';
                ctx.fillRect(xLeft + 4, yTop + 4, 96, 20);
                ctx.fillStyle = '#f8fafc';
                ctx.font = 'bold 12px monospace';
                ctx.textAlign = 'left';
                ctx.fillText(fid, xLeft + 8, yTop + 18);
              }
              ctx.restore();
            }
          }
          return cv.toDataURL('image/png');
        }""")
        save_data_url(sheet, OUT_DIR / 'sheet_v123_directional_poses.png')

        browser.close()

    check(len(console_errs) == 0, f"0 console errors (got {len(console_errs)}: {console_errs[:3]})")
    check(len(page_errs) == 0, f"0 page errors (got {len(page_errs)}: {page_errs[:3]})")
    print(f"\nSUMMARY: {len(fails)} failures", flush=True)
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
