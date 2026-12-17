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
    def do_GET(self):
        # Chrome probes for an optional tab icon on the local test server.
        if self.path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        super().do_GET()

    def log_error(self, fmt, *args):
        print(f"[HTTP] {self.path}: {fmt % args}", file=sys.stderr)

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
    shots = Path(os.environ.get("STORM_SHOTS_DIR") or HERE / "shots")
    shots.mkdir(parents=True, exist_ok=True)
    srv, port = _serve(HERE)
    errors = []
    has_atlas48 = (HERE / 'atlas48' / 'manifest.json').exists()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, channel=os.getenv("STORM_BROWSER_CHANNEL"))
            page = browser.new_page(viewport={'width': 1280, 'height': 720})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(f"{m.location}: {m.text}") if m.type == 'error' else None)
            page.goto(f'http://127.0.0.1:{port}/preview.html', wait_until='networkidle')
            page.wait_for_function('() => window.__ANIM_PREVIEW__ && window.__ANIM_PREVIEW__.forms.length >= 96', timeout=15000)
            page.wait_for_function('() => window.ANIM_V12.ready("naruto") && window.ANIM_V12.ready("sasuke")', timeout=10000)
            if has_atlas48:
                page.wait_for_function('() => window.ANIM_V12.formIds48 && window.ANIM_V12.formIds48().length > 0', timeout=10000)
            # Let 2-fighter match run ~120 frames cycling moves
            page.wait_for_timeout(2000)
            res = page.evaluate("""async () => {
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
              // Explicitly benchmark & verify 48f HD + legacy 8f side-by-side
              const ids48 = A.formIds48 ? A.formIds48() : [];
              let hd48 = null;
              if (ids48.length > 0) {
                const id48 = ids48.includes('hokage_naruto') ? 'hokage_naruto' : ids48[0];
                const allIds = A.formIds();
                const id8 = allIds.find(id => !ids48.includes(id)) || 'gaara';
                A.preload([id48, id8]);
                const t0Wait = performance.now();
                while (!(A.ready48(id48) && A.ready(id8)) && performance.now() - t0Wait < 8000) {
                  await new Promise(r => setTimeout(r, 25));
                }
                const cv = document.createElement('canvas'); cv.width = 960; cv.height = 540;
                const ctx = cv.getContext('2d');
                const states = ['idle','walk','dash','jump','fall','guard','hurt','guardBreak','knockdown',
                  'atk1','atk2','atk3','atk4','fwdAtk','upAtk','upAtk2','upAtk3','downAtk','downAtk2','downAtk3',
                  'airAtk','airAtk2','airAtk3','airDownAtk','spec','upSpec','subSpec','super','upSuper','downSuper','awaken','charge','victory'];
                const f48 = { def: { id: id48, color: '#facc15', awakenColor: '#f97316' }, state: 'idle', stateDur: 30, stateTimer: 15, animTick: 0, facing: 1, vx: 0, vy: 0, hp: 100, awakened: false };
                const f8 = { def: { id: id8, color: '#d97706', awakenColor: '#fbbf24' }, state: 'idle', stateDur: 30, stateTimer: 15, animTick: 0, facing: -1, vx: 0, vy: 0, hp: 100, awakened: false };
                const times = [];
                let allDrawn = true;
                for (let i = 0; i < 66; i++) {
                  const sName = states[i % states.length];
                  f48.state = sName; f48.animTick = i; f48.stateTimer = Math.max(1, 30 - (i % 30));
                  f48.vy = sName === 'jump' ? -9 : (sName === 'fall' ? 6 : 0);
                  f8.state = sName; f8.animTick = i; f8.stateTimer = Math.max(1, 30 - (i % 30));
                  const t0 = performance.now();
                  ctx.clearRect(0, 0, 960, 540);
                  const d1 = A.drawFighter(ctx, f48, 300, 420, 1);
                  const d2 = A.drawFighter(ctx, f8, 660, 420, 1);
                  times.push(performance.now() - t0);
                  if (!d1 || !d2) allDrawn = false;
                }
                // Verify KO knockdown stays on frame 15 when hp <= 0
                f48.state = 'knockdown'; f48.hp = 0; f48.stateDur = 40; f48.stateTimer = 1;
                A.drawFighter(ctx, f48, 300, 420, 1);
                const koCell = f48.__v12 && f48.__v12.last ? f48.__v12.last.c : -1;
                const anc48 = {};
                for (const n of ['hand_L','hand_R','weapon_tip','chest','head','feet']) anc48[n] = A.getAnchor(f48, n);
                const ph48 = A.getPhase(f48);
                hd48 = {
                  count: ids48.length, id48, id8, ready48: A.ready48(id48), allDrawn, koCell,
                  avgMs: times.reduce((a,b)=>a+b,0) / times.length,
                  stats48: A.stats(id48), anc48, ph48,
                };
              }
              return { forms: P.forms.length, poses: st.poses, moves: st.moves, avg, p95, samples: ft.length, anchors, hasVictory: !!window.V12_VICTORY_POSE, hd48 };
            }""")
            page.screenshot(path=shots / 'anim_preview_match.png')
            # Also check 96-form grid mode loads all atlases
            page.evaluate('() => window.__ANIM_PREVIEW__.setMode("grid")')
            page.wait_for_function("""() => {
              const ids = window.ANIM_V12.formIds();
              return ids.length >= 96 && ids.every(id => window.ANIM_V12.ready(id));
            }""", timeout=20000)
            page.wait_for_timeout(400)
            page.screenshot(path=shots / 'anim_preview_grid.png')
            browser.close()
    finally:
        srv.shutdown()
        srv.server_close()

    print(f"[preview] forms={res['forms']} poses={res['poses']} moves={res['moves']} "
          f"avg={res['avg']:.2f}ms p95={res['p95']:.2f}ms samples={res['samples']} errors={len(errors)}")
    assert res['forms'] >= 96, f"Expected >=96 forms, got {res['forms']}"
    assert res['poses'] >= 45, f"Expected >=45 distinct poses, got {res['poses']}"
    assert res['hasVictory'], "Missing window.V12_VICTORY_POSE"
    for k, v in res['anchors'].items():
        assert v and all(isinstance(v[c], (int, float)) for c in ('x', 'y', 'angle')), f"Bad anchor {k}: {v}"
    assert res['avg'] < 16.7, f"Avg frame time {res['avg']:.2f}ms >= 16.7ms"
    if has_atlas48:
        h = res['hd48']
        assert h and h['count'] > 0, f"Expected 48f forms, got {h}"
        print(f"[preview-48f] count={h['count']} id48={h['id48']} id8={h['id8']} ready48={h['ready48']} "
              f"koCell={h['koCell']} avg={h['avgMs']:.2f}ms cells={h['stats48']['cells']}")
        assert h['ready48'], f"48f form {h['id48']} not ready48"
        assert h['allDrawn'], "drawFighter returned false during 48f+8f state sweep"
        assert h['koCell'] == 15, f"Expected KO knockdown cell 15, got {h['koCell']}"
        assert h['stats48']['is48'] and h['stats48']['cells'] == 48, f"Bad 48f stats: {h['stats48']}"
        for k, v in h['anc48'].items():
            assert v and all(isinstance(v[c], (int, float)) for c in ('x', 'y', 'angle')), f"Bad 48f anchor {k}: {v}"
        assert h['avgMs'] < 16.7, f"48f+8f avg draw time {h['avgMs']:.2f}ms >= 16.7ms"
    assert not errors, f"Console/page errors: {errors}"
    print("[preview] PASS")


def test_built_html(html_path: Path):
    srv, port = _serve(html_path.parent)
    errors = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, channel=os.getenv("STORM_BROWSER_CHANNEL"))
            page = browser.new_page(viewport={'width': 1280, 'height': 720})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(f'http://127.0.0.1:{port}/{html_path.name}', wait_until='domcontentloaded')
            page.wait_for_function('() => window.ANIM_V12 && window.ANIM_V12.formIds().length >= 96', timeout=15000)
            res = page.evaluate("""async () => {
              const A = window.ANIM_V12;
              const ids48 = A.formIds48 ? A.formIds48() : [];
              const id1 = ids48.includes('hokage_naruto') ? 'hokage_naruto' : (ids48[0] || 'naruto');
              const allIds = A.formIds();
              const id2 = (ids48.length > 0 ? allIds.find(id => !ids48.includes(id)) : null) || 'sasuke';
              A.preload([id1, id2, 'naruto', 'sasuke']);
              const tStart = performance.now();
              while (!(A.ready(id1) && A.ready(id2) && (!ids48.length || A.ready48(id1))) && performance.now() - tStart < 8000) {
                await new Promise(r => setTimeout(r, 25));
              }
              const cv = document.createElement('canvas'); cv.width = 960; cv.height = 540;
              const ctx = cv.getContext('2d');
              const states = ['idle','walk','dash','jump','fall','guard','hurt','knockdown','atk1','atk2','atk3','atk4','fwdAtk','upAtk','downAtk','spec','upSpec','subSpec','super','upSuper','downSuper','awaken','victory'];
              const f1 = { def: { id: id1, color: '#f97316', awakenColor: '#facc15' }, state: 'atk4', stateDur: 30, stateTimer: 18, animTick: 0, facing: 1, vx: 0, vy: 0, hp: 100, awakened: false };
              const f2 = { def: { id: id2, color: '#6366f1', awakenColor: '#a855f7' }, state: 'super', stateDur: 40, stateTimer: 20, animTick: 0, facing: -1, vx: 0, vy: 0, hp: 100, awakened: true };
              const times = [];
              for (let i = 0; i < 60; i++) {
                f1.state = states[i % states.length];
                f1.animTick = i; f1.stateTimer = Math.max(1, 30 - (i % 30));
                f2.state = states[(i + 7) % states.length];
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
              const anc2 = A.getAnchor(f2, 'hand_R');
              return {
                ok: true, forms: A.formIds().length, forms48: ids48.length,
                id1, id2, ready48: ids48.length ? A.ready48(id1) : false,
                poses: A.stats('naruto').poses, avg, anc, anc2,
                hasVictory: !!window.V12_VICTORY_POSE,
              };
            }""")
            browser.close()
    finally:
        srv.shutdown()
        srv.server_close()

    print(f"[built] ok={res.get('ok')} forms={res.get('forms')} forms48={res.get('forms48')} "
          f"id1={res.get('id1')}(48f={res.get('ready48')}) id2={res.get('id2')} "
          f"poses={res.get('poses')} avg={res.get('avg', 99):.2f}ms errors={len(errors)}")
    assert res.get('ok'), f"Built HTML anim test failed: {res}"
    assert res['forms'] >= 96
    assert res['poses'] >= 45
    assert res['hasVictory']
    assert res['anc'] and isinstance(res['anc']['x'], (int, float))
    assert res['anc2'] and isinstance(res['anc2']['x'], (int, float))
    if res.get('forms48', 0) > 0:
        assert res['ready48'], f"Expected 48f form {res['id1']} ready48=True"
    assert res['avg'] < 16.7, f"Avg draw time {res['avg']:.2f}ms >= 16.7ms"
    assert not errors, f"Page errors: {errors}"
    print("[built] PASS")


if __name__ == '__main__':
    if len(sys.argv) > 1:
        test_built_html(Path(sys.argv[1]).resolve())
    else:
        test_preview()
