#!/usr/bin/env python3
"""Naruto Storm HD-2D v12.4 Visual Gate:
- Playable #81 Danzo (danzo + danzo_izanagi): 6 U/I moves, 3-way Super Flash banners, Awakening, Victory Pose
- 22 Assists (6 legacy + 16 brand-new non-duplicate): Select UI layout + 0 overlap with 81 playable roster + in-match assist FX
- v12.4 Character Height & Age Proportions (kakashi_kid vs kakashi, naruto_kid vs hokage_naruto)
"""
from __future__ import annotations

import base64
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML_PATH = Path('/home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html')
OUT_DIR = Path('/home/antigravity/changyushu214-commits/naruto-storm-hd2d/work/team12_verify/v124_shots')

NEW_16_ASSISTS = [
    'iruka', 'kurenai', 'anko', 'karin', 'jugo', 'darui', 'kurotsuchi', 'chojuro',
    'tayuya', 'zetsu', 'hanzo', 'yugito', 'utakata', 'fu', 'gamabunta', 'ibiki',
]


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
        # 1. ROSTER & ASSIST NON-DUPLICATION AUDIT + SELECT UI SCREENSHOT
        # ------------------------------------------------------------------
        roster_info = page.evaluate("""(new16) => {
          const api = window.__STORM_TEST_API__;
          const charIds = api.getCharIds ? api.getCharIds() : [];
          const assistIds = api.getAssistIds ? api.getAssistIds() : [];
          const charSet = new Set(charIds);
          const overlap = new16.filter(id => charSet.has(id));
          const missingAssists = new16.filter(id => !assistIds.includes(id));
          const hasDanzo = charSet.has('danzo');
          const jpSlots = ['spec','upSpec','subSpec','super','upSuper','downSuper','awaken'];
          const danzoJP = jpSlots.map(s => window.SFX_V12.getMoveNameJP('danzo', s));
          return {
            charCount: charIds.length,
            assistCount: assistIds.length,
            hasDanzo,
            overlap,
            missingAssists,
            danzoJP,
            danzoDistinct6: new Set(danzoJP.slice(0, 6)).size === 6,
          };
        }""", NEW_16_ASSISTS)
        check(roster_info['charCount'] == 81 and roster_info['hasDanzo'],
              f"81 playable characters including danzo (count={roster_info['charCount']}, hasDanzo={roster_info['hasDanzo']})")
        check(roster_info['assistCount'] == 22 and len(roster_info['overlap']) == 0 and len(roster_info['missingAssists']) == 0,
              f"22 total assists, 0 overlap with 81 playable roster (count={roster_info['assistCount']}, overlap={roster_info['overlap']}, missing={roster_info['missingAssists']})")
        check(roster_info['danzoDistinct6'], f"Danzo has 6 distinct Japanese move names: {roster_info['danzoJP']}")

        # Open Character Select Page 5 (Danzo #81) & 22-assist picker
        page.click('#modeSingle')
        page.wait_for_timeout(250)
        page.click('#pgTab4')
        page.wait_for_timeout(350)
        ui_info = page.evaluate("""() => {
          const grid = document.getElementById('rosterGrid');
          const aGrid = document.getElementById('assistGrid');
          const aChips = aGrid ? aGrid.querySelectorAll('.as-chip').length : 0;
          const danzoImg = grid ? grid.querySelector('img[data-pid="danzo"]') : null;
          return {
            slots: grid ? grid.querySelectorAll('.p-slot').length : 0,
            danzoLoaded: !!(danzoImg && danzoImg.complete && danzoImg.naturalWidth > 0),
            assistChips: aChips,
            overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
          };
        }""")
        page.screenshot(path=str(OUT_DIR / 'select_ui_danzo_22assists.png'))
        check(ui_info['slots'] == 18 and ui_info['danzoLoaded'] and ui_info['assistChips'] == 22 and (not ui_info['overflowX']),
              f"Select UI Page 5 + 22 assists clean: {ui_info}")

        # ------------------------------------------------------------------
        # 2. DANZO IN-MATCH: 3-WAY SUPER FLASH + VICTORY POSE
        # ------------------------------------------------------------------
        def capture_danzo_super(hold_dir: str | None, out_name: str):
            res = page.evaluate("""async (holdDir) => {
              const api = window.__STORM_TEST_API__;
              const ins = window.__STORM_INSPECT__;
              api.setupMatch('2p', 'danzo', 'sasuke', 'final_valley');
              window.ANIM_V12.preload(['danzo', 'danzo_izanagi', 'sasuke']);
              const t0 = performance.now();
              while (!(window.ANIM_V12.ready('danzo') && window.ANIM_V12.ready('sasuke')) && performance.now() - t0 < 10000) {
                await new Promise(r => setTimeout(r, 25));
              }
              api.forceFightState(300, 1000, 1000, 260);
              api.setPositions(460, 472, 760, 472, 1, -1);
              if (holdDir) window.dispatchEvent(new KeyboardEvent('keydown', { code: holdDir, bubbles: true }));
              window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI', bubbles: true }));
              api.stepFrames(2);
              window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyI', bubbles: true }));
              if (holdDir) window.dispatchEvent(new KeyboardEvent('keyup', { code: holdDir, bubbles: true }));
              api.stepFrames(5);
              await new Promise(r => requestAnimationFrame(r));
              const s = ins();
              const cv = document.getElementById('gameCanvas') || document.querySelector('canvas');
              return {
                p1State: s.p1State,
                sfActive: s.superFlashActive,
                sfName: s.superFlashMoveName,
                sfBadge: s.superFlashDirBadge,
                dataUrl: cv ? cv.toDataURL('image/png') : null,
              };
            }""", hold_dir)
            if res.get('dataUrl'):
                save_data_url(res['dataUrl'], OUT_DIR / out_name)
            return {k: v for k, v in res.items() if k != 'dataUrl'}

        d_i = capture_danzo_super(None, 'danzo_I_super.png')
        d_wi = capture_danzo_super('KeyW', 'danzo_WI_baku.png')
        d_si = capture_danzo_super('KeyS', 'danzo_SI_seal.png')
        check(d_i['sfActive'] and d_wi['sfActive'] and d_si['sfActive'] and len({d_i['sfName'], d_wi['sfName'], d_si['sfName']}) == 3,
              f"Danzo 3-way SUPER_FLASH distinct ({d_i['sfName']}, {d_wi['sfName']}, {d_si['sfName']})")

        # Danzo Victory Pose (live KO -> victory camera)
        danzo_vic = page.evaluate("""async () => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          api.setupMatch('2p', 'danzo', 'sasuke', 'final_valley');
          api.forceFightState(300, 1000, 10, 82);
          api.setPositions(580, 472, 662, 472, 1, -1);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', bubbles: true }));
          api.stepFrames(2);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ', bubbles: true }));
          for (let i = 0; i < 160; i++) {
            api.stepFrames(1);
            if (ins().victoryActive) break;
          }
          api.stepFrames(55);
          await new Promise(r => requestAnimationFrame(r));
          const cv = document.getElementById('gameCanvas') || document.querySelector('canvas');
          return { victoryActive: ins().victoryActive, vicUrl: cv ? cv.toDataURL('image/png') : null };
        }""")
        if danzo_vic.get('vicUrl'):
            save_data_url(danzo_vic['vicUrl'], OUT_DIR / 'danzo_victory.png')
        check(danzo_vic['victoryActive'], f"Danzo victory pose triggered (victoryActive={danzo_vic['victoryActive']})")

        # ------------------------------------------------------------------
        # 3. IN-MATCH NEW ASSIST SHOWCASE (gamabunta)
        # ------------------------------------------------------------------
        assist_shot = page.evaluate("""async () => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          api.setupMatch('2p', 'danzo', 'sasuke', 'final_valley');
          if (api.setP1Assist) api.setP1Assist('gamabunta');
          api.forceFightState(100, 700, 1000, 260);
          api.setPositions(460, 472, 740, 472, 1, -1);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyO', bubbles: true }));
          api.stepFrames(2);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyO', bubbles: true }));
          api.stepFrames(14);
          await new Promise(r => requestAnimationFrame(r));
          const cv = document.getElementById('gameCanvas') || document.querySelector('canvas');
          return { dataUrl: cv ? cv.toDataURL('image/png') : null, p1Feed: ins().p1MoveFeed };
        }""")
        if assist_shot.get('dataUrl'):
            save_data_url(assist_shot['dataUrl'], OUT_DIR / 'live_assist_gamabunta.png')
        print(f"[INFO] assist gamabunta feed: {assist_shot.get('p1Feed')}", flush=True)

        # ------------------------------------------------------------------
        # 4. LIVE IN-MATCH HEIGHT PROPORTIONS: kakashi_kid vs kakashi
        # ------------------------------------------------------------------
        prop_shot = page.evaluate("""async () => {
          const api = window.__STORM_TEST_API__;
          api.setupMatch('2p', 'kakashi_kid', 'kakashi', 'final_valley');
          window.ANIM_V12.preload(['kakashi_kid', 'kakashi']);
          const t0 = performance.now();
          while (!(window.ANIM_V12.ready('kakashi_kid') && window.ANIM_V12.ready('kakashi')) && performance.now() - t0 < 10000) {
            await new Promise(r => setTimeout(r, 25));
          }
          api.forceFightState(100, 1000, 1000, 160);
          api.setPositions(560, 472, 720, 472, 1, -1);
          api.stepFrames(4);
          await new Promise(r => requestAnimationFrame(r));
          const cv = document.getElementById('gameCanvas') || document.querySelector('canvas');
          return {
            kidScale: window.ANIM_V12.getFormScale ? window.ANIM_V12.getFormScale('kakashi_kid') : null,
            adultScale: window.ANIM_V12.getFormScale ? window.ANIM_V12.getFormScale('kakashi') : null,
            dataUrl: cv ? cv.toDataURL('image/png') : null,
          };
        }""")
        if prop_shot.get('dataUrl'):
            save_data_url(prop_shot['dataUrl'], OUT_DIR / 'live_proportions_kakashi_kid_vs_adult.png')
        check(prop_shot['kidScale'] is not None and prop_shot['adultScale'] is not None and prop_shot['kidScale'] < prop_shot['adultScale'],
              f"Live proportions kakashi_kid ({prop_shot['kidScale']}) < kakashi ({prop_shot['adultScale']})")

        browser.close()

    check(len(console_errs) == 0, f"0 console errors (got {len(console_errs)}: {console_errs[:3]})")
    check(len(page_errs) == 0, f"0 page errors (got {len(page_errs)}: {page_errs[:3]})")
    print(f"\nSUMMARY: {len(fails)} failures", flush=True)
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
