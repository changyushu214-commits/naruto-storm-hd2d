#!/usr/bin/env python3
"""Playwright verification & 60fps perf test for ANIM_V12 (work/team8_anim).

Usage:
  python3 test_anim_perf.py                  # test preview.html (all 96 forms + 2-fighter perf)
  python3 test_anim_perf.py <built_game.html> # test injected game HTML (called by build_v12.py --test)
"""
from __future__ import annotations

import http.server
import os
import socketserver
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def _serve(directory: Path):
    handler = lambda *a, **kw: _QuietHandler(*a, directory=str(directory), **kw)
    srv = socketserver.TCPServer(('127.0.0.1', 0), handler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    return srv, port


def test_preview():
    srv, port = _serve(HERE)
    errors = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={'width': 1280, 'height': 720})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            page.goto(f'http://127.0.0.1:{port}/preview.html', wait_until='networkidle')
            page.wait_for_function('() => window.__ANIM_PREVIEW__ && window.__ANIM_PREVIEW__.forms.length === 96', timeout=15000)
            page.wait_for_function('() => window.ANIM_V12.ready("naruto") && window.ANIM_V12.ready("sasuke")', timeout=10000)
            # Let 2-fighter match run ~120 frames cycling moves
            page.wait_for_timeout(2000)
            res = page.evaluate("""() => {
              const P = window.__ANIM_PREVIEW__, A = window.ANIM_V12;
              const ft = P.frameTimes.slice(-120);
              const avg = ft.reduce((a,b)=>a+b,0) / Math.max(1, ft.length);
              const p95 = ft.slice().sort((a,b)=>a-b)[Math.floor(ft.length * 0.95)] || 0;
              const st = A.stats('naruto');
              const p1 = P.getP1();
              const anchors = {};
              for (const n of ['hand_L','hand_R','weapon_tip','chest','head','feet']) {
                anchors[n] = A.getAnchor(p1, n);
              }
              return { forms: P.forms.length, poses: st.poses, moves: st.moves, avg, p95, samples: ft.length, anchors, hasVictory: !!window.V12_VICTORY_POSE };
            }""")
            page.screenshot(path='/tmp/anim_preview_match.png')
            # Also check 96-form grid mode loads all 96 atlases
            page.evaluate('() => window.__ANIM_PREVIEW__.setMode("grid")')
            page.wait_for_function("""() => {
              const ids = window.ANIM_V12.formIds();
              return ids.length === 96 && ids.every(id => window.ANIM_V12.ready(id));
            }""", timeout=20000)
            page.wait_for_timeout(400)
            page.screenshot(path='/tmp/anim_preview_grid.png')
            browser.close()
    finally:
        srv.shutdown()

    print(f"[preview] forms={res['forms']} poses={res['poses']} moves={res['moves']} "
          f"avg={res['avg']:.2f}ms p95={res['p95']:.2f}ms samples={res['samples']} errors={len(errors)}")
    assert res['forms'] == 96, f"Expected 96 forms, got {res['forms']}"
    assert res['poses'] >= 45, f"Expected >=45 distinct poses, got {res['poses']}"
    assert res['hasVictory'], "Missing window.V12_VICTORY_POSE"
    for k, v in res['anchors'].items():
        assert v and all(isinstance(v[c], (int, float)) for c in ('x', 'y', 'angle')), f"Bad anchor {k}: {v}"
    assert res['avg'] < 16.7, f"Avg frame time {res['avg']:.2f}ms >= 16.7ms"
    assert not errors, f"Console/page errors: {errors}"
    print("[preview] PASS")


def test_built_html(html_path: Path):
    srv, port = _serve(html_path.parent)
    errors = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={'width': 1280, 'height': 720})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(f'http://127.0.0.1:{port}/{html_path.name}', wait_until='domcontentloaded')
            page.wait_for_function('() => window.ANIM_V12 && window.ANIM_V12.formIds().length === 96', timeout=15000)
            res = page.evaluate("""async () => {
              const A = window.ANIM_V12;
              A.preload(['naruto', 'sasuke']);
              const tStart = performance.now();
              while (!(A.ready('naruto') && A.ready('sasuke')) && performance.now() - tStart < 8000) {
                await new Promise(r => setTimeout(r, 25));
              }
              const cv = document.createElement('canvas'); cv.width = 960; cv.height = 540;
              const ctx = cv.getContext('2d');
              const f1 = { def: { id: 'naruto', color: '#f97316', awakenColor: '#facc15' }, state: 'atk4', stateDur: 30, stateTimer: 18, animTick: 0, facing: 1, vx: 0, vy: 0, awakened: false };
              const f2 = { def: { id: 'sasuke', color: '#6366f1', awakenColor: '#a855f7' }, state: 'super', stateDur: 40, stateTimer: 20, animTick: 0, facing: -1, vx: 0, vy: 0, awakened: true };
              const times = [];
              for (let i = 0; i < 60; i++) {
                f1.animTick = i; f1.stateTimer = Math.max(1, 30 - (i % 30));
                f2.animTick = i; f2.stateTimer = Math.max(1, 40 - (i % 40));
                const t0 = performance.now();
                ctx.clearRect(0, 0, 960, 540);
                const d1 = A.drawFighter(ctx, f1, 300, 420, 1);
                const d2 = A.drawFighter(ctx, f2, 660, 420, 1);
                times.push(performance.now() - t0);
                if (!d1 || !d2) return { ok: false, reason: 'drawFighter returned false' };
              }
              const avg = times.reduce((a,b)=>a+b,0) / times.length;
              const anc = A.getAnchor(f1, 'hand_R');
              return { ok: true, forms: A.formIds().length, poses: A.stats('naruto').poses, avg, anc, hasVictory: !!window.V12_VICTORY_POSE };
            }""")
            browser.close()
    finally:
        srv.shutdown()

    print(f"[built] ok={res.get('ok')} forms={res.get('forms')} poses={res.get('poses')} avg={res.get('avg', 99):.2f}ms errors={len(errors)}")
    assert res.get('ok'), f"Built HTML anim test failed: {res}"
    assert res['forms'] == 96
    assert res['poses'] >= 45
    assert res['hasVictory']
    assert res['anc'] and isinstance(res['anc']['x'], (int, float))
    assert res['avg'] < 16.7, f"Avg draw time {res['avg']:.2f}ms >= 16.7ms"
    assert not errors, f"Page errors: {errors}"
    print("[built] PASS")


if __name__ == '__main__':
    if len(sys.argv) > 1:
        test_built_html(Path(sys.argv[1]).resolve())
    else:
        test_preview()
