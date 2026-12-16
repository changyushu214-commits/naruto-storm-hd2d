#!/usr/bin/env python3
"""Playwright visual + runtime + perf probe for Naruto Storm HD-2D v12.1.

Verifies:
1. Live Naruto vs Sasuke match screenshots:
   - (a) running stride
   - (b) melee combo smear arc
   - (c) super/special charge & lunge with hand-anchored VFX (Naruto + Sasuke)
   - (d) dash smoke_puff_anime
   - (e) victory pose
2. 12-form diverse cross-inspection contact sheets (rendered with real ANIM_V12 + VFX_V12
   inside the built single-file HTML):
   naruto_kid, naruto, kcm_naruto, sasuke_kid, sasuke, tsunade,
   tobirama, itachi, gaara, madara, rocklee, kakashi
   across: Run, Melee Smear, Super Charge, Super Release/Lunge, Dash Smoke, Victory Pose.
3. Runtime checks: ANIM_V12.getPhase contract, 96-form victory pose coverage,
   0 console/page errors, avg frame time << 16.7ms.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML_PATH = Path('/home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html')
OUT_DIR = Path('/home/antigravity/changyushu214-commits/naruto-storm-hd2d/work/team12_verify/v121_shots')

FORMS_12 = [
    'naruto_kid', 'naruto', 'kcm_naruto', 'sasuke_kid', 'sasuke', 'tsunade',
    'tobirama', 'itachi', 'gaara', 'madara', 'rocklee', 'kakashi',
]


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    console_errs: list[str] = []
    page_errs: list[str] = []
    fails: list[str] = []

    def check(cond: bool, msg: str):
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
            '() => window.__STORM_INSPECT__ && window.__STORM_TEST_API__ && window.ANIM_V12 && window.VFX_V12',
            timeout=20000,
        )

        # ------------------------------------------------------------------
        # 1. API & CONTRACT CHECKS (96 forms, getPhase, victory profiles)
        # ------------------------------------------------------------------
        contract = page.evaluate("""() => {
          const A = window.ANIM_V12;
          const V = window.VFX_V12;
          const ids = A.formIds();
          const phases = {};
          for (const [label, st, dur, rem] of [
            ['sup_windup', 'super', 50, 44],   // p = 0.12
            ['sup_charge', 'super', 50, 31],   // p = 0.38
            ['sup_release', 'super', 50, 18],  // p = 0.64
            ['sup_recover', 'super', 50, 5],   // p = 0.90
            ['spec_charge', 'spec', 30, 19],   // p = 0.37
            ['dash_rel', 'dash', 16, 8],       // p = 0.50
          ]) {
            const ph = A.getPhase({ state: st, stateDur: dur, stateTimer: rem });
            phases[label] = ph ? ph.phase : null;
          }
          const vp = window.V12_VICTORY_POSE || {};
          const byForm = vp.byForm || {};
          const missingVic = ids.filter(id => !byForm[id] && !(window.V12_VICTORY_PROFILES && window.V12_VICTORY_PROFILES[id]));
          const hasSmoke = !!(V && typeof V.spawn === 'function');
          return {
            formCount: ids.length,
            phases,
            missingVicCount: missingVic.length,
            missingVicSample: missingVic.slice(0, 5),
            hasSmoke,
          };
        }""")
        check(contract['formCount'] == 96, f"ANIM_V12 exposes 96 forms (got {contract['formCount']})")
        exp_phases = {
            'sup_windup': 'windup', 'sup_charge': 'charge',
            'sup_release': 'release', 'sup_recover': 'recover',
            'spec_charge': 'charge', 'dash_rel': 'release',
        }
        check(contract['phases'] == exp_phases, f"ANIM_V12.getPhase contract matches: {contract['phases']}")
        check(contract['missingVicCount'] == 0, f"All 96 forms have victory pose mapping (missing={contract['missingVicCount']} {contract['missingVicSample']})")
        check(contract['hasSmoke'], "VFX_V12.spawn available")

        # ------------------------------------------------------------------
        # 2. LIVE MATCH: NARUTO vs SASUKE (a-e screenshots + real perf)
        # ------------------------------------------------------------------
        page.evaluate("""async () => {
          window.__STORM_TEST_API__.setupMatch('2p', 'naruto', 'sasuke', 'final_valley');
          window.ANIM_V12.preload(['naruto', 'sasuke']);
          const t0 = performance.now();
          while (!(window.ANIM_V12.ready('naruto') && window.ANIM_V12.ready('sasuke')) && performance.now() - t0 < 10000) {
            await new Promise(r => setTimeout(r, 25));
          }
          window.__STORM_TEST_API__.forceFightState(300, 1000, 1000, 260);
        }""")
        page.wait_for_timeout(120)

        # (a) Running stride (grounded on flat final_valley floor)
        run_st = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          api.forceFightState(300, 1000, 1000, 380);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', bubbles: true }));
          api.stepFrames(14);
          return { p1State: ins().p1State, p1X: ins().p1X, p1Y: ins().p1Y };
        }""")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'match_a_run.png'))
        page.evaluate("() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', bubbles: true }))")
        print(f"[INFO] match_a_run: {run_st}", flush=True)

        # (b) Melee combo smear arc (Naruto grounded atk1->atk2->atk3 active frame)
        melee_st = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          api.forceFightState(300, 1000, 1000, 95);
          const tap = (c, f=2) => {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true }));
            api.stepFrames(f);
            window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true }));
          };
          tap('KeyJ', 2); api.stepFrames(9);
          tap('KeyJ', 2); api.stepFrames(9);
          tap('KeyJ', 2); api.stepFrames(4); // active smear frame of atk3
          return { p1State: ins().p1State, p1Y: ins().p1Y, p2Hp: ins().p2Hp };
        }""")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'match_b_melee_smear.png'))
        print(f"[INFO] match_b_melee_smear: {melee_st}", flush=True)

        # (c1) Super charge & (c2) Super lunge/release (Naruto KeyI)
        sup_info = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          api.forceFightState(300, 1000, 1000, 260);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI', bubbles: true }));
          api.stepFrames(2);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyI', bubbles: true }));
          let chargeSt = null;
          for (let i = 0; i < 40; i++) {
            api.stepFrames(1);
            const s = ins();
            if (s.p1State === 'super' && i >= 12) { chargeSt = s.p1State; break; }
          }
          return { chargeSt, p1State: ins().p1State };
        }""")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'match_c1_naruto_super_charge.png'))

        page.evaluate("() => window.__STORM_TEST_API__.stepFrames(12)")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'match_c2_naruto_super_lunge.png'))
        print(f"[INFO] match_c_naruto_super: {sup_info}", flush=True)

        # (c3) Sasuke Chidori super charge & lunge (1P as Sasuke so energy=300 is instant)
        page.evaluate("""async () => {
          const api = window.__STORM_TEST_API__;
          api.setupMatch('2p', 'sasuke', 'naruto', 'konoha');
          api.forceFightState(300, 1000, 1000, 280);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI', bubbles: true }));
          api.stepFrames(2);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyI', bubbles: true }));
          api.stepFrames(14);
        }""")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'match_c3_sasuke_super_charge.png'))
        page.evaluate("() => window.__STORM_TEST_API__.stepFrames(12)")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'match_c4_sasuke_super_lunge.png'))

        # (d) Dash smoke_puff_anime
        dash_info = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          api.setupMatch('2p', 'naruto', 'sasuke', 'konoha');
          api.forceFightState(300, 1000, 1000, 320);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL', bubbles: true }));
          api.stepFrames(2);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyL', bubbles: true }));
          api.stepFrames(4);
          return { p1State: ins().p1State, p1Y: ins().p1Y };
        }""")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'match_d_dash_smoke.png'))
        print(f"[INFO] match_d_dash_smoke: {dash_info}", flush=True)
        check(dash_info['p1State'] == 'dash', f"Naruto entered dash state ({dash_info['p1State']})")

        # (e) Victory pose (KO P2 cleanly, step until victoryActive)
        vic_info = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          api.forceFightState(300, 1000, 10, 85);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', bubbles: true }));
          api.stepFrames(2);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ', bubbles: true }));
          let vicSeen = false;
          for (let i = 0; i < 140; i++) {
            api.stepFrames(1);
            if (ins().victoryActive) { vicSeen = true; break; }
          }
          api.stepFrames(18);
          return { vicSeen, victoryActive: ins().victoryActive, p2Hp: ins().p2Hp, phase: ins().phase };
        }""")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'match_e_victory.png'))
        print(f"[INFO] match_e_victory: {vic_info}", flush=True)
        check(vic_info['vicSeen'] or vic_info['victoryActive'], f"Victory pose triggered after KO ({vic_info})")

        # ------------------------------------------------------------------
        # 3. LIVE FRAME-TIME PERF MEASUREMENT (90 active combat frames)
        # ------------------------------------------------------------------
        perf = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          api.setupMatch('2p', 'naruto', 'sasuke', 'konoha');
          api.forceFightState(300, 1000, 1000, 180);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI', bubbles: true }));
          api.stepFrames(2);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyI', bubbles: true }));
          const times = [];
          for (let i = 0; i < 90; i++) {
            if (i === 35) {
              window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL', bubbles: true }));
              api.stepFrames(1);
              window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyL', bubbles: true }));
            }
            const t0 = performance.now();
            api.stepFrames(1);
            times.push(performance.now() - t0);
          }
          const avg = times.reduce((a, b) => a + b, 0) / times.length;
          const sorted = times.slice().sort((a, b) => a - b);
          const p95 = sorted[Math.floor(sorted.length * 0.95)];
          return { avg, p95, max: sorted[sorted.length - 1] };
        }""")
        check(perf['avg'] < 16.7, f"Live combat step avg={perf['avg']:.2f}ms p95={perf['p95']:.2f}ms max={perf['max']:.2f}ms (<< 16.7ms)")

        # ------------------------------------------------------------------
        # 4. 12-FORM CROSS-INSPECTION CONTACT SHEETS (2 sheets x 6 forms x 6 states)
        # ------------------------------------------------------------------
        sheet_res = page.evaluate("""async (forms) => {
          const A = window.ANIM_V12;
          const V = window.VFX_V12;
          A.preload(forms);
          const t0 = performance.now();
          while (!forms.every(id => A.ready(id)) && performance.now() - t0 < 15000) {
            await new Promise(r => setTimeout(r, 30));
          }
          const loaded = forms.filter(id => A.ready(id));
          if (loaded.length !== forms.length) {
            return { ok: false, loadedCount: loaded.length, missing: forms.filter(id => !A.ready(id)) };
          }

          const cols = [
            { label: 'RUN (8f)',       state: 'walk',    dur: 32, rem: 16, vx: 8.5, animTick: 10 },
            { label: 'MELEE SMEAR',    state: 'atk3',    dur: 24, rem: 12, vx: 2.0, animTick: 12 },
            { label: 'SUPER CHARGE',   state: 'super',   dur: 50, rem: 31, vx: 0.0, animTick: 18 },
            { label: 'SUPER LUNGE',    state: 'super',   dur: 50, rem: 18, vx: 14,  animTick: 32 },
            { label: 'DASH + SMOKE',   state: 'dash',    dur: 16, rem: 11, vx: 13,  animTick: 5, smoke: true },
            { label: 'VICTORY POSE',   state: 'victory', dur: 60, rem: 20, vx: 0.0, animTick: 40 },
          ];

          const cellW = 240, cellH = 190, hdrH = 34;
          const W = cellW * cols.length;
          const H = hdrH + cellH * 6;
          const dataUrls = [];
          const prevFightersFn = V.__fighters;

          for (let sheet = 0; sheet < 2; sheet++) {
            const slice = forms.slice(sheet * 6, sheet * 6 + 6);
            const cv = document.createElement('canvas');
            cv.width = W; cv.height = H;
            const ctx = cv.getContext('2d');

            const grad = ctx.createLinearGradient(0, 0, 0, H);
            grad.addColorStop(0, '#1e293b');
            grad.addColorStop(1, '#0f172a');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, W, H);

            ctx.fillStyle = '#020617';
            ctx.fillRect(0, 0, W, hdrH);
            ctx.font = 'bold 14px monospace';
            ctx.fillStyle = '#f8fafc';
            ctx.textAlign = 'center';
            cols.forEach((c, ci) => {
              ctx.fillText(c.label, ci * cellW + cellW / 2, 22);
            });

            for (let ri = 0; ri < slice.length; ri++) {
              const fid = slice[ri];
              const yTop = hdrH + ri * cellH;
              const groundY = yTop + cellH - 28;

              for (let ci = 0; ci < cols.length; ci++) {
                const col = cols[ci];
                const xLeft = ci * cellW;
                const cx = xLeft + cellW * 0.54;

                ctx.save();
                ctx.beginPath();
                ctx.rect(xLeft, yTop, cellW, cellH);
                ctx.clip();

                ctx.strokeStyle = 'rgba(148,163,184,0.18)';
                ctx.strokeRect(xLeft + 0.5, yTop + 0.5, cellW - 1, cellH - 1);
                ctx.fillStyle = 'rgba(51,65,85,0.45)';
                ctx.fillRect(xLeft, groundY, cellW, cellH - (groundY - yTop));
                ctx.strokeStyle = 'rgba(203,213,225,0.35)';
                ctx.beginPath(); ctx.moveTo(xLeft, groundY); ctx.lineTo(xLeft + cellW, groundY); ctx.stroke();

                const isAwk = ['kcm_naruto', 'kurama_naruto', 'sixtails_naruto', 'cm2_sasuke', 'guy_gate8', 'gate6_lee'].includes(fid);
                const f = {
                  def: { id: fid, color: '#f97316', awakenColor: '#facc15' },
                  id: fid,
                  x: cx, y: groundY,
                  vx: col.vx, vy: 0,
                  facing: 1,
                  state: col.state,
                  stateDur: col.dur,
                  stateTimer: col.rem,
                  animTick: col.animTick,
                  awakened: isAwk,
                  victoryTimer: 40,
                };

                // Clear VFX pool and register fighter properly via V.fighters(fn)
                if (V.clear) V.clear();
                V.fighters(() => [f]);

                // Draw fighter (updates anchors + draws smear arcs)
                A.drawFighter(ctx, f, cx, groundY, 1, { noTrail: false });

                // If dash smoke cell, clear any auto-spawned age=0 puff and spawn at age=8 for clear billowing inspection
                if (col.smoke && V.spawn) {
                  if (V.clear) V.clear();
                  V.spawn('smoke_puff_anime', { x: cx - 22, y: groundY - 38, facing: 1, scale: 1.05 });
                  if (V.update) { for (let k = 0; k < 8; k++) V.update(); }
                } else if (col.state === 'super' && V.clear) {
                  // Clear auto-triggered clone/summon age=0 smoke puff so hand-anchored charge/lunge VFX is unobstructed
                  V.clear();
                }

                // Draw VFX (hand-anchored charge/lunge-wrap + smoke puff)
                if (V.draw) V.draw(ctx);

                if (ci === 0) {
                  ctx.fillStyle = 'rgba(2,6,23,0.78)';
                  ctx.fillRect(xLeft + 4, yTop + 4, 118, 20);
                  ctx.fillStyle = '#fde047';
                  ctx.font = 'bold 12px monospace';
                  ctx.textAlign = 'left';
                  ctx.fillText(fid, xLeft + 8, yTop + 18);
                }

                ctx.restore();
              }
            }
            dataUrls.push(cv.toDataURL('image/png'));
          }
          if (prevFightersFn) V.fighters(prevFightersFn);
          return { ok: true, count: dataUrls.length, dataUrls };
        }""", FORMS_12)

        check(sheet_res['ok'], f"12-form contact sheets rendered (ok={sheet_res.get('ok')})")
        if sheet_res.get('ok'):
            import base64
            for idx, du in enumerate(sheet_res['dataUrls']):
                b64 = du.split(',', 1)[1]
                out_p = OUT_DIR / f'sheet_12forms_{idx + 1}.png'
                out_p.write_bytes(base64.b64decode(b64))
                print(f"[INFO] wrote {out_p}", flush=True)

        browser.close()

    check(len(console_errs) == 0, f"0 console errors (got {len(console_errs)}: {console_errs[:3]})")
    check(len(page_errs) == 0, f"0 page errors (got {len(page_errs)}: {page_errs[:3]})")
    print(f"\nSUMMARY: {len(fails)} failures", flush=True)
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
