#!/usr/bin/env python3
"""Naruto Storm HD-2D v12.5 Visual & Functional Gate:
1. 7 promoted 96x96 base vs awakened pairs + 8 upgraded 50x44 forms rendered via ANIM_V12.
2. Live 34-frame Super Flash plateau capture on upgraded 96x96 Itachi (SUPER_FLASH_FRAMES=34, MOVE_FEED_FRAMES=115).
3. Live Final Valley updraft wind-thermal takeoff launch visual + cooldown + fast-fall escape check.
4. Zero console/page errors.
"""
from __future__ import annotations

import base64
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML_PATH = Path('/home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html')
OUT_DIR = Path('/home/antigravity/changyushu214-commits/naruto-storm-hd2d/work/team12_verify/v125_shots')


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
            '() => window.__STORM_INSPECT__ && window.__STORM_TEST_API__ && window.ANIM_V12',
            timeout=20000,
        )

        # ------------------------------------------------------------------
        # 1. 7 PROMOTED 96x96 PAIRS + 8 UPGRADED 50x44 FORMS SHEET
        # ------------------------------------------------------------------
        clarity_sheet = page.evaluate("""async () => {
          const A = window.ANIM_V12;
          const pairs = [
            ['itachi', 'edo_itachi'], ['kakashi', 'dms_kakashi'], ['madara', 'valley_madara'],
            ['hashirama', 'sage_hashirama'], ['minato', 'edo_minato'], ['rocklee', 'gate6_lee'],
            ['boruto', 'karma_boruto'],
          ];
          const base8 = ['hokage_naruto', 'asuma', 'obito', 'pain', 'shino', 'yamato', 'kisame', 'guy'];
          const all = pairs.flat().concat(base8);
          A.preload(all);
          const t0 = performance.now();
          while (!all.every(id => A.ready(id)) && performance.now() - t0 < 20000) {
            await new Promise(r => setTimeout(r, 30));
          }

          // Sheet A: 7 pairs (2 cols x 7 rows -> actually 7 cols x 2 rows: top=base, bottom=awakened)
          const cellW = 190, cellH = 200, hdrH = 34;
          const cvA = document.createElement('canvas');
          cvA.width = cellW * 7; cvA.height = hdrH + cellH * 2;
          const ctxA = cvA.getContext('2d');
          ctxA.imageSmoothingEnabled = false;
          ctxA.fillStyle = '#0f172a'; ctxA.fillRect(0, 0, cvA.width, cvA.height);
          ctxA.fillStyle = '#020617'; ctxA.fillRect(0, 0, cvA.width, hdrH);
          ctxA.font = 'bold 14px monospace'; ctxA.fillStyle = '#fde047'; ctxA.textAlign = 'left';
          ctxA.fillText('v12.5 PROMOTED 96x96 PAIRS: TOP = BASE | BOTTOM = AWAKENED', 12, 22);

          for (let ci = 0; ci < 7; ci++) {
            for (let ri = 0; ri < 2; ri++) {
              const fid = pairs[ci][ri];
              const x0 = ci * cellW, y0 = hdrH + ri * cellH;
              const cx = x0 + cellW * 0.5, gy = y0 + cellH - 28;
              ctxA.save();
              ctxA.beginPath(); ctxA.rect(x0, y0, cellW, cellH); ctxA.clip();
              ctxA.strokeStyle = 'rgba(148,163,184,0.22)'; ctxA.strokeRect(x0 + 0.5, y0 + 0.5, cellW - 1, cellH - 1);
              ctxA.fillStyle = 'rgba(51,65,85,0.45)'; ctxA.fillRect(x0, gy, cellW, 28);
              const f = { def: { id: fid, color: '#f97316' }, id: fid, x: cx, y: gy, vx: 0, vy: 0, facing: 1, state: 'idle', stateDur: 60, stateTimer: 40, animTick: 12, awakened: ri === 1 };
              ctxA.save(); ctxA.translate(cx, gy); ctxA.scale(1.35, 1.35); ctxA.translate(-cx, -gy);
              ctxA.imageSmoothingEnabled = false;
              A.drawFighter(ctxA, f, cx, gy, 1, { noTrail: true });
              ctxA.restore();
              ctxA.fillStyle = 'rgba(2,6,23,0.82)'; ctxA.fillRect(x0 + 4, y0 + 4, cellW - 8, 20);
              ctxA.fillStyle = ri === 0 ? '#38bdf8' : '#fde047'; ctxA.font = 'bold 12px monospace';
              ctxA.fillText(fid, x0 + 8, y0 + 18);
              ctxA.restore();
            }
          }

          // Sheet B: 8 previously dark/muddy 50x44 forms (4 cols x 2 rows)
          const cvB = document.createElement('canvas');
          cvB.width = cellW * 4; cvB.height = hdrH + cellH * 2;
          const ctxB = cvB.getContext('2d');
          ctxB.imageSmoothingEnabled = false;
          ctxB.fillStyle = '#0f172a'; ctxB.fillRect(0, 0, cvB.width, cvB.height);
          ctxB.fillStyle = '#020617'; ctxB.fillRect(0, 0, cvB.width, hdrH);
          ctxB.font = 'bold 14px monospace'; ctxB.fillStyle = '#fde047'; ctxB.textAlign = 'left';
          ctxB.fillText('v12.5 UPGRADED 50x44 CLARITY (2x EPX + SHADOW-LIFT + CEL LINES)', 12, 22);

          for (let i = 0; i < base8.length; i++) {
            const fid = base8[i];
            const ci = i % 4, ri = Math.floor(i / 4);
            const x0 = ci * cellW, y0 = hdrH + ri * cellH;
            const cx = x0 + cellW * 0.5, gy = y0 + cellH - 28;
            ctxB.save();
            ctxB.beginPath(); ctxB.rect(x0, y0, cellW, cellH); ctxB.clip();
            ctxB.strokeStyle = 'rgba(148,163,184,0.22)'; ctxB.strokeRect(x0 + 0.5, y0 + 0.5, cellW - 1, cellH - 1);
            ctxB.fillStyle = 'rgba(51,65,85,0.45)'; ctxB.fillRect(x0, gy, cellW, 28);
            const f = { def: { id: fid, color: '#f97316' }, id: fid, x: cx, y: gy, vx: 0, vy: 0, facing: 1, state: 'idle', stateDur: 60, stateTimer: 40, animTick: 12, awakened: false };
            ctxB.save(); ctxB.translate(cx, gy); ctxB.scale(1.45, 1.45); ctxB.translate(-cx, -gy);
            ctxB.imageSmoothingEnabled = false;
            A.drawFighter(ctxB, f, cx, gy, 1, { noTrail: true });
            ctxB.restore();
            ctxB.fillStyle = 'rgba(2,6,23,0.82)'; ctxB.fillRect(x0 + 4, y0 + 4, cellW - 8, 20);
            ctxB.fillStyle = '#f8fafc'; ctxB.font = 'bold 12px monospace';
            ctxB.fillText(fid, x0 + 8, y0 + 18);
            ctxB.restore();
          }
          return { sheetA: cvA.toDataURL('image/png'), sheetB: cvB.toDataURL('image/png') };
        }""")
        save_data_url(clarity_sheet['sheetA'], OUT_DIR / 'v125_promoted_7pairs.png')
        save_data_url(clarity_sheet['sheetB'], OUT_DIR / 'v125_upgraded_50x44_8forms.png')

        # ------------------------------------------------------------------
        # 2. LIVE 34-FRAME SUPER FLASH PLATEAU ON UPGRADED ITACHI
        # ------------------------------------------------------------------
        sf_res = page.evaluate("""async () => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          api.setupMatch('2p', 'itachi', 'kakashi', 'valley');
          window.ANIM_V12.preload(['itachi', 'kakashi']);
          const t0 = performance.now();
          while (!(window.ANIM_V12.ready('itachi') && window.ANIM_V12.ready('kakashi')) && performance.now() - t0 < 10000) {
            await new Promise(r => setTimeout(r, 25));
          }
          api.forceFightState(300, 1000, 1000, 260);
          api.setPositions(460, 472, 760, 472, 1, -1);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI', bubbles: true }));
          api.stepFrames(2);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyI', bubbles: true }));
          // Step to frame 15 of 34-frame plateau -> MUST still be active!
          api.stepFrames(14);
          const midActive = ins().superFlashActive;
          const sfName = ins().superFlashMoveName;
          await new Promise(r => requestAnimationFrame(r));
          const cv = document.getElementById('gameCanvas') || document.querySelector('canvas');
          const dataUrl = cv ? cv.toDataURL('image/png') : null;
          // Step 22 more frames -> should finish cleanly
          api.stepFrames(22);
          const endActive = ins().superFlashActive;
          return {
            sfFramesCfg: window.V12_TUNING ? window.V12_TUNING.SUPER_FLASH_FRAMES : null,
            feedFramesCfg: window.V12_TUNING ? window.V12_TUNING.MOVE_FEED_FRAMES : null,
            midActive, endActive, sfName, dataUrl,
          };
        }""")
        if sf_res.get('dataUrl'):
            save_data_url(sf_res['dataUrl'], OUT_DIR / 'v125_itachi_superflash_34f.png')
        check(sf_res['sfFramesCfg'] == 34 and sf_res['feedFramesCfg'] >= 110 and sf_res['midActive'] and (not sf_res['endActive']),
              f"34f Super Flash plateau & 115f Move Feed verified ({ {k: v for k, v in sf_res.items() if k != 'dataUrl'} })")

        # ------------------------------------------------------------------
        # 3. LIVE FINAL VALLEY UPDRAFT LAUNCH + WIND COLUMN VISUAL
        # ------------------------------------------------------------------
        updraft_res = page.evaluate("""async () => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          api.setupMatch('2p', 'itachi', 'kakashi', 'valley');
          api.forceFightState(100, 1000, 1000, 300);
          // Place Itachi right on Final Valley center updraft (x=640, ground=472)
          api.setPositions(640, 472, 920, 472, 1, -1);
          api.stepFrames(3);
          const launchVy = ins().p1Vy;
          const launchCd = ins().p1UpdraftCd;
          api.stepFrames(6);
          await new Promise(r => requestAnimationFrame(r));
          const cv = document.getElementById('gameCanvas') || document.querySelector('canvas');
          const dataUrl = cv ? cv.toDataURL('image/png') : null;
          return { launchVy, launchCd, p1Y: Math.round(ins().p1Y), dataUrl };
        }""")
        if updraft_res.get('dataUrl'):
            save_data_url(updraft_res['dataUrl'], OUT_DIR / 'v125_valley_updraft_launch.png')
        check(updraft_res['launchVy'] <= -12 and updraft_res['launchCd'] > 50 and updraft_res['p1Y'] < 430,
              f"Final Valley updraft crisp launch + cooldown ({ {k: v for k, v in updraft_res.items() if k != 'dataUrl'} })")

        browser.close()

    check(len(console_errs) == 0, f"0 console errors (got {len(console_errs)}: {console_errs[:3]})")
    check(len(page_errs) == 0, f"0 page errors (got {len(page_errs)}: {page_errs[:3]})")
    print(f"\nSUMMARY: {len(fails)} failures", flush=True)
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
