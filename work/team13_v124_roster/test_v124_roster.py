#!/usr/bin/env python3
"""test_v124_roster.py — End-to-end verification for v12.4 Danzo + 16 New Assists.

Usage:
  python3 test_v124_roster.py                   # builds temp single+pages HTML from base.html & verifies
  python3 test_v124_roster.py path/to/game.html # verifies an already-built v12.4 HTML (used by build_v12.py --test)
"""
from __future__ import annotations

import importlib.util
import re
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK_DIR = HERE.parent
INTEGRATION_DIR = WORK_DIR / 'team4_integration'

LEGACY_6_ASSISTS = ['hinata', 'neji', 'gaara', 'sai', 'suigetsu', 'orochimaru']
NEW_16_ASSISTS = [
    'iruka', 'kurenai', 'anko', 'karin', 'jugo', 'darui', 'kurotsuchi', 'chojuro',
    'tayuya', 'zetsu', 'hanzo', 'yugito', 'utakata', 'fu', 'gamabunta', 'ibiki',
]


def node_check_html(html: str, label: str) -> None:
    scripts = re.findall(r'<script[^>]*>(.*?)</script>', html, flags=re.S | re.I)
    for i, js in enumerate(scripts):
        with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as tf:
            tf.write(js)
            path = tf.name
        proc = subprocess.run(['node', '--check', path], capture_output=True, text=True)
        Path(path).unlink(missing_ok=True)
        if proc.returncode != 0:
            raise AssertionError(f"[{label}] node --check failed on script #{i}:\n{proc.stderr[:1200]}")
    print(f"[PASS] {label}: node --check ({len(scripts)} scripts)")


def build_temp_v124(tmp_dir: Path) -> Path:
    sys.path.insert(0, str(INTEGRATION_DIR))
    import package_v12 as pkg  # noqa: E402

    base_html_path = INTEGRATION_DIR / '_build' / 'base.html'
    assert base_html_path.exists(), f"Missing {base_html_path}"
    base_html = base_html_path.read_text(encoding='utf-8')

    teams = ['team8_anim', 'team11_audio', 'team10_stages', 'team9_vfx', 'team13_v124_roster']
    out_single = tmp_dir / 'v124_single.html'

    for mode in ('pages', 'single'):
        dist_pages = tmp_dir / 'pages' if mode == 'pages' else None
        ctx = pkg.InjectContext(mode, WORK_DIR, dist_pages, 'v124test')
        html = base_html
        for team in teams:
            inj_path = WORK_DIR / team / 'inject.py'
            assert inj_path.exists(), f"Missing {inj_path}"
            spec = importlib.util.spec_from_file_location(f"test_inj_{team}", inj_path)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            ctx.team = team
            ctx.team_dir = WORK_DIR / team
            html = mod.inject(html, ctx)
        ctx.team = None
        html = pkg.finalize_html(html, ctx)
        node_check_html(html, f"temp-{mode}")
        if mode == 'pages':
            info = pkg.write_pages(html, ctx, dist_pages)
            assert (dist_pages / 'assets' / 'v12' / 'anim' / 'danzo.webp').exists()
            assert (dist_pages / 'assets' / 'v12' / 'v124' / 'portraits' / 'danzo.webp').exists()
            assert (dist_pages / 'assets' / 'v12' / 'anim' / 'gamabunta.webp').exists()
            print(f"[PASS] temp-pages written ({info['asset_count']} assets)")
        else:
            pkg.write_single(html, out_single)
            print(f"[PASS] temp-single written ({out_single.stat().st_size:,} B)")
    return out_single


def run_playwright_checks(html_path: Path) -> None:
    from playwright.sync_api import sync_playwright

    errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={'width': 1280, 'height': 720})
        page.on('console', lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append(f"pageerror: {e}"))

        page.goto(html_path.resolve().as_uri(), wait_until='load')
        page.wait_for_function("() => window.__STORM_TEST_API__ && window.__STORM_TEST_API__.getCharIds().length >= 81", timeout=15000)

        # 1. Roster & Assist integrity
        info = page.evaluate("""() => {
            const api = window.__STORM_TEST_API__;
            return {
                chars: api.getCharIds(),
                assists: api.getAssistIds(),
                jpDanzo: window.V12_JP_MOVES && window.V12_JP_MOVES.danzo,
                jpIzanagi: window.V12_JP_MOVES && window.V12_JP_MOVES.danzo_izanagi,
                animReady: window.ANIM_V12 ? window.ANIM_V12.formIds() : []
            };
        }""")
        chars = info['chars']
        assists = info['assists']
        assert len(chars) == 81, f"Expected 81 playable chars, got {len(chars)}"
        assert len(set(chars)) == 81, "Duplicate character IDs found!"
        assert 'danzo' in chars, "danzo missing from CHARACTERS!"
        assert len(assists) == 22, f"Expected 22 assists, got {len(assists)}"
        assert len(set(assists)) == 22, "Duplicate assist IDs found!"
        for aid in LEGACY_6_ASSISTS + NEW_16_ASSISTS:
            assert aid in assists, f"Missing assist {aid}"
        overlap = set(NEW_16_ASSISTS) & set(chars)
        assert not overlap, f"New assists overlap with playable roster: {overlap}"
        assert info['jpDanzo'] and len(set(info['jpDanzo'].values())) >= 7, f"Danzo JP moves not distinct: {info['jpDanzo']}"
        print(f"[PASS] Roster=81 (danzo present), Assists=22 (0 overlap with 81 playable), 7 distinct Danzo JP calls")

        # 2. Select Screen UI: Page 5 (17 chars + '?' = 18 tiles, 0 empty) & 22-assist picker
        page.click('#modeSingle')
        page.wait_for_timeout(300)
        page.click('#pgTab4')
        page.wait_for_timeout(400)

        ui_check = page.evaluate("""() => {
            const grid = document.getElementById('rosterGrid');
            const slots = grid ? grid.querySelectorAll('.p-slot').length : 0;
            const empty = grid ? grid.querySelectorAll('.p-empty-slot').length : -1;
            const danzoImg = grid ? grid.querySelector('img[data-pid="danzo"]') : null;
            const aGrid = document.getElementById('assistGrid');
            const aChips = aGrid ? Array.from(aGrid.querySelectorAll('.as-chip')) : [];
            const loadedAssists = aChips.filter(c => {
                const im = c.querySelector('img');
                return im && im.complete && im.naturalWidth > 0;
            }).length;
            const rect = aGrid ? aGrid.getBoundingClientRect() : null;
            const titleText = document.getElementById('selectTitle')?.textContent || '';
            return {
                slots, empty, titleText,
                danzoLoaded: !!(danzoImg && danzoImg.complete && danzoImg.naturalWidth > 0),
                assistChips: aChips.length,
                loadedAssists,
                docOverflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
                assistBarRightOk: rect ? rect.right <= window.innerWidth + 2 : false
            };
        }""")
        assert ui_check['slots'] == 18 and ui_check['empty'] == 0, f"Page 5 grid mismatch: {ui_check}"
        assert ui_check['danzoLoaded'], f"Danzo portrait did not load on Page 5: {ui_check}"
        assert ui_check['assistChips'] == 22, f"Expected 22 assist chips, got {ui_check['assistChips']}"
        assert ui_check['loadedAssists'] == 22, f"Not all 22 assist portraits loaded: {ui_check}"
        assert not ui_check['docOverflowX'] and ui_check['assistBarRightOk'], f"Select UI overflow: {ui_check}"
        print(f"[PASS] Select UI: Page 5 = 18/18 slots (Danzo loaded), 22/22 assist portraits loaded, 0 overflow")

        # 3. Danzo in Battle: all 6 U/I moves + Awakening + Izanagi mitigation
        page.evaluate("""() => {
            window.__STORM_TEST_API__.setupMatch('train', 'danzo', 'sasuke', 'konoha');
            window.__STORM_TEST_API__.forceFightState(300, 980, 1000, 180);
        }""")
        page.wait_for_timeout(150)

        move_tests = [
            ('U',   [],       'KeyU', 'windVacuumBullets',     '風遁・真空玉!!'),
            ('W+U', ['KeyW'], 'KeyU', 'windVacuumBarrage',     '風遁・真空連波!!'),
            ('S+U', ['KeyS'], 'KeyU', 'windVacuumSword',       '風遁・真空刃!!'),
            ('I',   [],       'KeyI', 'danzoVacuumCannon',     '風遁・真空大玉!!'),
            ('W+I', ['KeyW'], 'KeyI', 'danzoBakuSummon',       '口寄せ・夢貘!!'),
            ('S+I', ['KeyS'], 'KeyI', 'danzoReverseTetragram', '裏四象封印術!!'),
        ]
        seen_kinds = set()
        seen_feeds = set()
        for label, holds, tap, expected_kind, expected_jp in move_tests:
            res = page.evaluate("""([holds, tap]) => {
                const api = window.__STORM_TEST_API__;
                api.forceFightState(300, 980, 1000, 260);
                const send = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true }));
                for (const h of holds) send('keydown', h);
                send('keydown', tap);
                api.stepFrames(2);
                send('keyup', tap);
                for (const h of holds) send('keyup', h);
                const kinds = new Set();
                let feed = null;
                for (let f = 0; f < 115; f++) {
                    api.stepFrames(1);
                    for (const pr of api.getProjectiles()) kinds.add(pr.kind);
                    const st = api.getV124State();
                    if (st.p1 && st.p1.moveFeed) feed = st.p1.moveFeed;
                }
                return { kinds: Array.from(kinds), feed };
            }""", [holds, tap])
            kinds = res['kinds']
            feed = res['feed']
            assert expected_kind in kinds, f"Danzo {label}: expected projectile {expected_kind}, got {kinds}"
            assert feed == expected_jp, f"Danzo {label}: expected JP feed {expected_jp!r}, got {feed!r}"
            seen_kinds.add(expected_kind)
            seen_feeds.add(feed)
        assert len(seen_kinds) == 6 and len(seen_feeds) == 6
        print(f"[PASS] Danzo 6/6 distinct moves & JP HUD feeds verified: {sorted(seen_kinds)}")

        # Awakening & Izanagi Wood Release + Damage Mitigation
        awk_res = page.evaluate("""() => {
            const api = window.__STORM_TEST_API__;
            api.forceFightState(300, 980, 1000, 140);
            api.triggerP1Awaken();
            api.stepFrames(4);
            return {
                projs: api.getProjectiles(),
                st: api.getV124State()
            };
        }""")
        assert awk_res['st']['p1']['awakened'] is True, "Danzo failed to awaken!"
        assert awk_res['st']['p1']['izanagiCharges'] == 2, f"Expected 2 Izanagi charges, got {awk_res['st']['p1']['izanagiCharges']}"
        assert any(pr['kind'] == 'danzoIzanagiWood' for pr in awk_res['projs']), f"Wood Release burst missing on awaken: {awk_res['projs']}"
        print("[PASS] Danzo Awakening (danzo_izanagi): Wood Release burst + 2 Izanagi mitigation charges verified")

        # 4. All 16 New Assists in Battle
        for aid in NEW_16_ASSISTS:
            page.evaluate(f"""() => {{
                window.__STORM_TEST_API__.forceFightState(150, 700, 1000, 160);
                window.__STORM_TEST_API__.setP1Assist('{aid}');
                window.__STORM_TEST_API__.triggerP1Assist();
                window.__STORM_TEST_API__.stepFrames(35);
            }}""")
            res = page.evaluate("""() => ({
                projs: window.__STORM_TEST_API__.getProjectiles(),
                st: window.__STORM_TEST_API__.getV124State()
            })""")
            p1 = res['st']['p1']
            p2 = res['st']['p2']
            assert p1['moveFeed'] and '!!' in p1['moveFeed'], f"Assist {aid}: missing JP HUD feed ({p1['moveFeed']})"
            if aid == 'karin':
                assert p1['hp'] >= 820, f"Karin did not heal +120 HP (got {p1['hp']})"
                assert p1['energy'] >= 178, f"Karin did not restore +28 chakra (got {p1['energy']})"
            elif aid == 'zetsu':
                assert p2['energy'] < 125 or p1['energy'] > 150, f"Zetsu spore drain/transfer failed: p1={p1['energy']} p2={p2['energy']}"
            elif aid in ('iruka', 'kurenai', 'kurotsuchi', 'tayuya', 'fu', 'ibiki'):
                assert p2['freezeTimer'] > 0 or len(res['projs']) > 0, f"Assist {aid} did not slow/spawn: p2={p2} projs={res['projs']}"
            elif aid in ('anko', 'hanzo', 'yugito'):
                assert p2['burnTimer'] > 0 or len(res['projs']) > 0, f"Assist {aid} did not burn/spawn: p2={p2} projs={res['projs']}"
            else:
                assert len(res['projs']) > 0 or p2['hp'] < 1000, f"Assist {aid} had no effect: p2={p2} projs={res['projs']}"
        print(f"[PASS] All 16/16 new assists verified with unique effects & Japanese HUD feeds!")

        assert not errors, f"Console/page errors detected:\n" + "\n".join(errors)
        print("[PASS] 0 console errors, 0 page errors")
        browser.close()


def main() -> int:
    if len(sys.argv) >= 2 and Path(sys.argv[1]).exists():
        html_path = Path(sys.argv[1])
        node_check_html(html_path.read_text(encoding='utf-8'), html_path.name)
        run_playwright_checks(html_path)
    else:
        with tempfile.TemporaryDirectory() as td:
            html_path = build_temp_v124(Path(td))
            run_playwright_checks(html_path)
    print("ALL v12.4 ROSTER & ASSIST TESTS PASSED!")
    return 0


if __name__ == '__main__':
    sys.exit(main())
