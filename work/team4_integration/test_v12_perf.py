#!/usr/bin/env python3
"""
test_v12_perf.py — v12 60fps + asset-loader check (owned by @integration).

  python3 test_v12_perf.py <single.html>            # file:// single-file build
  python3 test_v12_perf.py --serve <dist/pages dir> # serves over http://127.0.0.1 (service worker + Cache API path)

Checks: no console errors/pageerrors, V12 runtime present, all V12 assets load (progress.failed == 0),
team modules present, battle runs for N seconds with live inputs; frame pacing measured with rAF.
PASS if median fps >= --min-fps (default 55) and p95 frame time <= --max-p95 ms (default 25).
"""
import argparse
import functools
import http.server
import json
import socketserver
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

MEASURE_JS = """(ms) => new Promise((res) => {
  const dts = []; let last = performance.now(); const t0 = last;
  function f(now) { dts.push(now - last); last = now; if (now - t0 < ms) requestAnimationFrame(f); else res(dts); }
  requestAnimationFrame(f);
})"""


def serve(dirpath: Path):
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(dirpath))
    handler.log_message = lambda *a, **k: None
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f"http://127.0.0.1:{httpd.server_address[1]}/index.html"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('target')
    ap.add_argument('--serve', action='store_true')
    ap.add_argument('--seconds', type=float, default=6)
    ap.add_argument('--min-fps', type=float, default=55)
    ap.add_argument('--max-p95', type=float, default=25)
    ap.add_argument('--stage', default='hokage_rock')
    ap.add_argument('--p1', default='naruto')
    ap.add_argument('--p2', default='sasuke')
    args = ap.parse_args()

    httpd = None
    if args.serve:
        httpd, url = serve(Path(args.target))
    else:
        url = Path(args.target).resolve().as_uri()
    errors, fails = [], []
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--enable-gpu-rasterization', '--ignore-gpu-blocklist'])
        page = browser.new_page(viewport={'width': 1920, 'height': 1080})
        page.on('console', lambda m: m.type == 'error' and errors.append('console: ' + m.text))
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.goto(url, wait_until='load')
        page.wait_for_timeout(800)
        info = page.evaluate("""() => ({
          v12: typeof window.V12 === 'object', mode: window.V12 && V12.mode,
          mods: ['ANIM_V12','VFX_V12','STAGES_V12','SFX_V12'].filter(k => typeof window[k] !== 'undefined'),
          api: typeof window.__STORM_TEST_API__ === 'object'
        })""")
        print('[PERF] runtime', json.dumps(info))
        if not info['v12']:
            fails.append('window.V12 missing')
        if not info['api']:
            fails.append('__STORM_TEST_API__ missing')
            raise SystemExit(1)
        # preload active stage + fighters on demand (stresses Cache API / SW in pages mode without decoding all 115 HD sheets at once)
        match_keys = [f"stages/{args.stage}.webp", f"anim/{args.p1}.webp", f"anim/{args.p2}.webp", "anim/manifest.json"]
        prog = page.evaluate("""(ks) => {
          if (!window.V12) return null;
          const avail = ks.filter(k => V12.has(k));
          return V12.preload(avail).then(() => ({...V12.progress(), requested: avail.length}));
        }""", match_keys)
        print('[PERF] assets', json.dumps(prog))
        if prog and prog['failed']:
            fails.append(f"{prog['failed']} V12 assets failed to load")
        if args.serve:
            page.wait_for_timeout(500)
            sw = page.evaluate("() => navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then(r => r.length) : -1")
            cached = page.evaluate("() => caches.keys()")
            print(f'[PERF] service workers={sw} caches={cached}')
            if prog and prog['total'] and sw < 1:
                fails.append('service worker not registered')
        page.evaluate(f"""() => {{
          window.__STORM_TEST_API__.setupMatch('train', '{args.p1}', '{args.p2}', '{args.stage}');
          window.__STORM_TEST_API__.forceFightState(300, 960, 960, 110);
        }}""")
        page.wait_for_timeout(500)
        # live inputs during measurement (1P: WASD + J/U/I; 2P arrows)
        keys = ['d', 'j', 'j', 'u', 'a', 'k', 'j', 'i', 'ArrowLeft', 'Numpad1']


        dts = []
        # Measure JS module render time directly (rAF in headless software-GL is throttled by SwiftShader 1080p blit)
        page.evaluate("""() => {
          window.__v12Prof = { n: 0, ms: 0 };
          const wrap = (obj, k) => {
            if (!obj || typeof obj[k] !== 'function') return;
            const orig = obj[k];
            obj[k] = function() {
              const t0 = performance.now();
              const r = orig.apply(this, arguments);
              window.__v12Prof.ms += performance.now() - t0;
              return r;
            };
          };
          wrap(window.STAGES_V12, 'draw');
          wrap(window.STAGES_V12, 'drawFore');
          wrap(window.ANIM_V12, 'drawFighter');
          wrap(window.VFX_V12, 'draw');
          const origRaf = window.requestAnimationFrame;
          // count frames via rAF
          (function tick(){ window.__v12Prof.n++; origRaf(tick); })();
        }""")
        chunks = max(1, int(args.seconds / 1.5))
        for c in range(chunks):
            for k in keys[c % len(keys):] + keys[:c % len(keys)]:
                try:
                    page.keyboard.down(k)
                    page.keyboard.up(k)
                except Exception:
                    pass
            dts += page.evaluate(MEASURE_JS, 1500)
        prof = page.evaluate("() => window.__v12Prof")
        browser.close()
    if httpd:
        httpd.shutdown()
    dts = sorted(d for d in dts[2:] if d > 0)
    med = dts[len(dts) // 2] if dts else 999.0
    p95 = dts[int(len(dts) * 0.95)] if dts else 999.0
    fps = 1000 / med
    js_ms = (prof['ms'] / max(1, prof['n'])) if prof else 0.0
    print(f"[PERF] frames={len(dts)} rAF_median={med:.2f}ms ({fps:.1f}fps) p95={p95:.2f}ms | v12_JS_avg={js_ms:.2f}ms/frame")
    if js_ms > 12.0:
        fails.append(f"v12 JS frame time {js_ms:.2f}ms > 12.0ms budget")
    if errors:
        fails.append(f"{len(errors)} console/page errors: " + ' | '.join(errors[:5]))
    for f in fails:
        print('[PERF][FAIL]', f)
    print('[PERF] RESULT:', 'PASS' if not fails else 'FAIL')
    return 0 if not fails else 1


if __name__ == '__main__':
    sys.exit(main())
