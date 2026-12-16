#!/usr/bin/env python3
"""Smoke test for team10_stages (run by build_v12.py --test with html path as argv[1])."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

EXPECTED_IDS = [
    'forest_death', 'hokage_rock', 'myoboku', 'uchiha_shrine',
    'naruto_bridge', 'suna_arena', 'otsutsuki', 'moon',
    'godtree', 'cloud', 'bridge', 'war',
    'chunin', 'ice', 'rain', 'konoha',
    'valley', 'hideout',
]


def main():
    if len(sys.argv) < 2:
        print("Usage: test_stages_v12.py <built_html>", file=sys.stderr)
        sys.exit(2)
    html_path = Path(sys.argv[1]).resolve()
    assert html_path.exists(), f"Missing HTML: {html_path}"

    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        pg = b.new_page(viewport={'width': 960, 'height': 600})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'file://{html_path}')
        pg.wait_for_timeout(1500)

        res = pg.evaluate("""(expected) => {
            const S = window.STAGES_V12;
            if (!S) return { ok: false, reason: 'STAGES_V12 missing' };
            const missing = expected.filter(id => !S.has(id));
            if (missing.length) return { ok: false, reason: 'missing ids: ' + missing.join(',') };
            if (S.constants.GROUND !== 472) return { ok: false, reason: 'GROUND != 472' };
            // Verify V12 asset registration when V12 is present
            let missingAssets = [];
            if (window.V12 && typeof window.V12.has === 'function') {
                missingAssets = expected.filter(id => !window.V12.has('stages/' + id + '.webp'));
            }
            if (missingAssets.length) return { ok: false, reason: 'missing V12 assets: ' + missingAssets.join(',') };
            // Test fallback path (oldDraw invoked if not yet decoded) + draw call safety
            const c = document.createElement('canvas'); c.width = 960; c.height = 540;
            const ctx = c.getContext('2d');
            let fallbackCalled = false;
            S.draw(ctx, 'nonexistent_stage', 640, 300, 0, () => { fallbackCalled = true; });
            if (!fallbackCalled) return { ok: false, reason: 'fallback oldDraw not called' };
            return { ok: true, count: S.ids.length };
        }""", EXPECTED_IDS)

        b.close()
        assert not errs, f"Page errors: {errs}"
        assert res.get('ok'), f"STAGES_V12 check failed: {res}"
        print(f"[test_stages_v12] PASS: {res['count']} stages registered, GROUND=472, fallback verified")


if __name__ == '__main__':
    main()
