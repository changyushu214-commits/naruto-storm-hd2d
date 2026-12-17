#!/usr/bin/env python3
"""
build_v12.py — NARUTO STORM HD-2D v12 build orchestrator (owned by @integration).

Pipeline:
  1. Runs team4_integration/build_game.py (core game, owned by @core-combat) -> base single-file HTML.
  2. For each output mode ('pages', 'single'):
       html = base; for team in TEAM_ORDER: team/inject.py:inject(html, ctx)  (missing -> stub skip)
       package_v12.finalize_html(...) inserts V12 boot data + runtime + team <script>s before main script.
  3. Writes:
       (a) <repo>/dist/pages/{index.html, sw.js, assets/v12/**, .nojekyll}    (GitHub Pages, gh-pages)
       (b) work/NARUTO_STORM_HD2D_85人連線版.html           (Drive single file)
  4. node --check on every inline <script> of both outputs.

Usage:
  python3 build_v12.py                    # full build (both modes)
  python3 build_v12.py --skip-core        # reuse last build_game.py output (work/team4_integration/_build/base.html)
  python3 build_v12.py --only team9_vfx   # inject only listed teams (repeatable)
  python3 build_v12.py --mode single      # build one mode only
  python3 build_v12.py --test             # then run audit + playwright + online 2-tab + perf on outputs

Team plugin contract: see package_v12.py docstring.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import traceback
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK_DIR = HERE.parent
REPO_DIR = WORK_DIR.resolve().parent
sys.path.insert(0, str(HERE))
import package_v12 as pkg  # noqa: E402
from build_inputs import UPLOAD_DIR  # noqa: E402

VERSION = 'v12'
CORE_BUILD = HERE / 'build_game.py'
CORE_OUT = WORK_DIR / 'NARUTO_STORM_HD2D_85人連線版.html'   # build_game.py writes here
BUILD_DIR = HERE / '_build'
BASE_HTML = BUILD_DIR / 'base.html'
DIST_PAGES = REPO_DIR / 'dist' / 'pages'
SINGLE_OUT = WORK_DIR / 'NARUTO_STORM_HD2D_85人連線版.html'

# Order matters: anim first (exposes ANIM_V12 anchors), audio, stages, vfx (uses anchors), then v12.4 roster expansion.
TEAM_ORDER = ['team8_anim', 'team11_audio', 'team10_stages', 'team9_vfx', 'team13_v124_roster']


def run_core() -> None:
    print(f"[V12] running core build {CORE_BUILD}")
    proc = subprocess.run([sys.executable, str(CORE_BUILD)], cwd=str(WORK_DIR),
                          env={**os.environ, 'STORM_UPLOAD_DIR': str(UPLOAD_DIR)})
    if proc.returncode != 0:
        print(f"[V12][FAIL] build_game.py exited {proc.returncode}", file=sys.stderr)
        raise SystemExit(proc.returncode)
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(CORE_OUT, BASE_HTML)


def load_inject(team: str):
    p = WORK_DIR / team / 'inject.py'
    if not p.exists():
        return None
    spec = importlib.util.spec_from_file_location(f"v12_inject_{team}", p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    if not hasattr(mod, 'inject'):
        # legacy CLI plugin: `inject.py in.html out.html` (scripts land wherever it puts them; no assets)
        class _Cli:
            @staticmethod
            def inject(html, ctx):
                with tempfile.TemporaryDirectory() as td:
                    i, o = Path(td) / 'in.html', Path(td) / 'out.html'
                    i.write_text(html, encoding='utf-8')
                    r = subprocess.run([sys.executable, str(p), str(i), str(o)], capture_output=True, text=True,
                                       cwd=str(p.parent), env={**os.environ, 'V12_MODE': ctx.mode})
                    if r.returncode != 0:
                        raise RuntimeError(f"legacy CLI inject failed: {r.stderr[-1500:]}")
                    ctx.log('legacy CLI inject: ' + r.stdout.strip()[-200:])
                    return o.read_text(encoding='utf-8')
        return _Cli
    return mod


def build_mode(mode: str, base_html: str, teams: list[str], strict: bool) -> tuple[str, pkg.InjectContext, dict]:
    ctx = pkg.InjectContext(mode, WORK_DIR, DIST_PAGES if mode == 'pages' else None, VERSION)
    html = base_html
    status = {}
    for team in TEAM_ORDER:
        if teams and team not in teams:
            status[team] = 'skipped(--only)'
            continue
        ctx.team, ctx.team_dir = team, WORK_DIR / team
        try:
            mod = load_inject(team)
            if mod is None:
                if strict:
                    raise FileNotFoundError(ctx.team_dir / "inject.py")
                status[team] = 'stub(no inject.py)'
                print(f"[V12][{mode}] {team}: no inject.py yet -> stub")
                continue
            n_assets, n_scripts = len(ctx.assets), len(ctx.scripts)
            t0 = time.time()
            out = mod.inject(html, ctx)
            if not isinstance(out, str) or MAIN_MARKER_COUNT(out) != 1:
                raise RuntimeError("inject() must return html str and keep the main game <script> marker intact")
            html = out
            status[team] = (f"ok assets+{len(ctx.assets) - n_assets} scripts+{len(ctx.scripts) - n_scripts} "
                            f"({time.time() - t0:.1f}s)")
            print(f"[V12][{mode}] {team}: {status[team]}")
        except Exception as exc:  # isolate a broken module so the rest still ships
            status[team] = f"FAILED: {exc}"
            print(f"[V12][{mode}][FAIL] {team}: {exc}")
            traceback.print_exc()
            if strict:
                raise
            # roll back anything the failed team registered
            ctx.assets = {k: v for k, v in ctx.assets.items() if v['team'] != team}
            ctx.scripts = [s for s in ctx.scripts if s[0] != team]
    ctx.team = None
    html = pkg.finalize_html(html, ctx)
    return html, ctx, status


def MAIN_MARKER_COUNT(html: str) -> int:
    return html.count(pkg.MAIN_SCRIPT_MARKER)


def node_check_all(html: str, label: str) -> bool:
    scripts = re.findall(r'<script[^>]*>(.*?)</script>', html, flags=re.S | re.I)
    ok = True
    for i, js in enumerate(scripts):
        with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as tf:
            tf.write(js)
            path = tf.name
        proc = subprocess.run(['node', '--check', path], capture_output=True, text=True)
        Path(path).unlink(missing_ok=True)
        if proc.returncode != 0:
            ok = False
            head = js[:80].replace('\n', ' ')
            print(f"[V12][{label}][FAIL] node --check script #{i} ({head}...):\n{proc.stderr[:2000]}")
    print(f"[V12][{label}] node --check {'PASS' if ok else 'FAIL'} ({len(scripts)} scripts)")
    return ok


def run_tests(single: Path, pages_index: Path) -> int:
    logs = HERE / '_logs'
    logs.mkdir(exist_ok=True)
    suites = [
        ('audit', [sys.executable, str(WORK_DIR / 'team6_audit/audit_all_characters.py'), '--mode', 'final', '--html', str(single)]),
        ('playwright', [sys.executable, str(HERE / 'test_game_playwright.py'), str(single)]),
        ('online2tab', [sys.executable, str(WORK_DIR / 'team5_netcode/test_online_2tab.py'), str(single)]),
        ('perf_single', [sys.executable, str(HERE / 'test_v12_perf.py'), str(single)]),
        ('perf_pages', [sys.executable, str(HERE / 'test_v12_perf.py'), '--serve', str(pages_index.parent)]),
    ]
    for team in TEAM_ORDER:
        for t in sorted((WORK_DIR / team).glob('test_*.py')):
            suites.append((f"{team}/{t.name}", [sys.executable, str(t), str(single)]))
    rc_all = 0
    for name, cmd in suites:
        if not Path(cmd[1]).exists():
            print(f"[V12][TEST] {name}: missing script, skipped")
            continue
        t0 = time.time()
        log = logs / (name.replace('/', '__') + '.log')
        with open(log, 'w') as fh:
            rc = subprocess.run(cmd, stdout=fh, stderr=subprocess.STDOUT, cwd=str(WORK_DIR)).returncode
        tail = log.read_text(errors='replace').strip().splitlines()[-3:]
        print(f"[V12][TEST] {name}: rc={rc} ({time.time() - t0:.0f}s) log={log}\n    " + '\n    '.join(tail))
        rc_all |= (rc != 0)
    return rc_all


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--skip-core', action='store_true')
    ap.add_argument('--only', action='append', default=[])
    ap.add_argument('--mode', choices=['pages', 'single', 'both'], default='both')
    ap.add_argument('--strict', action='store_true', help='fail the build if any team inject fails')
    ap.add_argument('--test', action='store_true')
    args = ap.parse_args()

    if args.strict and (args.only or args.skip_core):
        ap.error("--strict requires a fresh core and all teams")
    if args.test and args.mode != "both":
        ap.error("--test requires both output modes")

    if args.skip_core and BASE_HTML.exists():
        print(f"[V12] reusing {BASE_HTML}")
    else:
        run_core()
    base = BASE_HTML.read_text(encoding='utf-8')

    modes = ['pages', 'single'] if args.mode == 'both' else [args.mode]
    summary = {}
    ok = True
    for mode in modes:
        html, ctx, status = build_mode(mode, base, args.only, args.strict)
        ok &= node_check_all(html, mode)
        if mode == 'pages':
            info = pkg.write_pages(html, ctx, DIST_PAGES)
            print(f"[V12][pages] {DIST_PAGES}/index.html {info['index_bytes']:,} B + "
                  f"{info['asset_count']} assets {info['assets_bytes']:,} B")
        else:
            info = pkg.write_single(html, SINGLE_OUT)
            pkg.write_single(html, BUILD_DIR / 'v12_single.html')
            print(f"[V12][single] {SINGLE_OUT} {info['bytes']:,} B ({info['bytes'] / 1048576:.2f} MB)")
        summary[mode] = {'teams': status, **info}
    (BUILD_DIR / 'build_summary.json').write_text(json.dumps(summary, indent=1, ensure_ascii=False), encoding='utf-8')
    if not ok:
        return 1
    if args.test:
        return run_tests(SINGLE_OUT, DIST_PAGES / 'index.html')
    return 0


if __name__ == '__main__':
    sys.exit(main())
