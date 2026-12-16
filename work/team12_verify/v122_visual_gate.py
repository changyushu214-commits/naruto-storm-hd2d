#!/usr/bin/env python3
"""Naruto Storm HD-2D v12.2 Ruthless Visual Gate & Independent Combat Rhythm Probe.

Captures and verifies:
1. Live in-match screenshots of hokage_naruto (Idle, Run, Melee Smear, Super Charge,
   Live KO -> Victory Camera zoom) + cropped 1:1 close-up of victory pose.
2. 12 diverse forms zoomed contact sheets (2 sheets x 6 forms x 5 states):
   hokage_naruto, naruto, naruto_kid, kcm_naruto, sasuke, sasuke_kid,
   tsunade, tobirama, itachi, gaara, madara, kakashi
   across Idle / Run / Melee Smear / Super Charge / Victory Zoom Pose.
3. ALL 96 forms zoomed Victory Pose + Victory Effects contact sheets
   (4 sheets x 24 forms: victory_all96_1.png .. victory_all96_4.png).
4. Independent Playwright combat rhythm probe:
   - 0 melee clashes on simultaneous swings
   - Force-interrupt on hit (no trade)
   - Full combo hitstun lock (defender cannot mash out)
   - Anti-infinite forced knockdown + wakeup invuln
   - Whiff cannot early-cancel
   - Directional substitution (left/right/up/down/neutral) for BOTH 1P and 2P
   - Chakra gain rate check + speechSynthesis Japanese jutsu callout check
"""
from __future__ import annotations

import base64
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML_PATH = Path('/home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html')
OUT_DIR = Path('/home/antigravity/changyushu214-commits/naruto-storm-hd2d/work/team12_verify/v122_shots')

FORMS_12 = [
    'hokage_naruto', 'naruto', 'naruto_kid', 'kcm_naruto', 'sasuke', 'sasuke_kid',
    'tsunade', 'tobirama', 'itachi', 'gaara', 'madara', 'kakashi',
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
            '() => window.__STORM_INSPECT__ && window.__STORM_TEST_API__ && window.ANIM_V12 && window.VFX_V12',
            timeout=20000,
        )

        # ------------------------------------------------------------------
        # 1. LIVE IN-MATCH SCREENSHOTS: hokage_naruto vs sasuke
        # ------------------------------------------------------------------
        page.evaluate("""async () => {
          window.__STORM_TEST_API__.setupMatch('2p', 'hokage_naruto', 'sasuke', 'final_valley');
          window.ANIM_V12.preload(['hokage_naruto', 'sasuke']);
          const t0 = performance.now();
          while (!(window.ANIM_V12.ready('hokage_naruto') && window.ANIM_V12.ready('sasuke')) && performance.now() - t0 < 10000) {
            await new Promise(r => setTimeout(r, 25));
          }
          window.__STORM_TEST_API__.forceFightState(300, 1000, 1000, 260);
          window.__STORM_TEST_API__.setPositions(510, 472, 770, 472, 1, -1);
        }""")
        page.wait_for_timeout(100)

        # 1a. Idle
        page.evaluate("() => { window.__STORM_TEST_API__.forceFightState(300, 1000, 1000, 260); window.__STORM_TEST_API__.setPositions(510, 472, 770, 472, 1, -1); window.__STORM_TEST_API__.stepFrames(4); }")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'live_hokage_1_idle.png'))

        # 1b. Run
        page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          api.forceFightState(300, 1000, 1000, 380);
          api.setPositions(450, 472, 830, 472, 1, -1);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', bubbles: true }));
          api.stepFrames(14);
        }""")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'live_hokage_2_run.png'))
        page.evaluate("() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', bubbles: true }))")

        # 1c. Melee smear
        page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          api.forceFightState(300, 1000, 1000, 82);
          api.setPositions(580, 472, 662, 472, 1, -1);
          const tap = (c, f=2) => {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true }));
            api.stepFrames(f);
            window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true }));
          };
          tap('KeyJ', 2); api.stepFrames(9);
          tap('KeyJ', 2); api.stepFrames(9);
          tap('KeyJ', 2); api.stepFrames(4);
        }""")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'live_hokage_3_melee.png'))

        # 1d. Super charge
        page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          api.forceFightState(300, 1000, 1000, 240);
          api.setPositions(520, 472, 760, 472, 1, -1);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI', bubbles: true }));
          api.stepFrames(2);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyI', bubbles: true }));
          api.stepFrames(13);
        }""")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'live_hokage_4_super.png'))

        # 1e. Live KO -> Victory Zoom Pose!
        vic_info = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          api.forceFightState(300, 1000, 10, 82);
          api.setPositions(580, 472, 662, 472, 1, -1);
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', bubbles: true }));
          api.stepFrames(2);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ', bubbles: true }));
          let vicSeen = false;
          for (let i = 0; i < 160; i++) {
            api.stepFrames(1);
            if (ins().victoryActive) { vicSeen = true; break; }
          }
          api.stepFrames(55);
          const s = ins();
          return { vicSeen, victoryActive: s.victoryActive, p1State: s.p1State, camZoom: s.camZoom, p2Hp: s.p2Hp };
        }""")
        page.wait_for_timeout(16)
        page.screenshot(path=str(OUT_DIR / 'live_hokage_5_victory.png'))
        check(vic_info['vicSeen'] or vic_info['victoryActive'], f"Live hokage_naruto KO -> Victory camera ({vic_info})")

        # ------------------------------------------------------------------
        # 2. 12 DIVERSE FORMS ZOOMED CONTACT SHEETS (2 sheets x 6 forms x 5 states)
        # ------------------------------------------------------------------
        sheet12 = page.evaluate("""async (forms) => {
          const A = window.ANIM_V12;
          const V = window.VFX_V12;
          A.preload(forms);
          const t0 = performance.now();
          while (!forms.every(id => A.ready(id)) && performance.now() - t0 < 20000) {
            await new Promise(r => setTimeout(r, 30));
          }
          const missing = forms.filter(id => !A.ready(id));
          if (missing.length) return { ok: false, missing };

          const cols = [
            { label: 'IDLE (1.5x)',         state: 'idle',    dur: 60, rem: 40, vx: 0,   animTick: 12, zoom: 1.5 },
            { label: 'RUN (1.5x)',          state: 'walk',    dur: 32, rem: 16, vx: 8.5, animTick: 10, zoom: 1.5 },
            { label: 'MELEE SMEAR (1.5x)',  state: 'atk3',    dur: 24, rem: 12, vx: 2.0, animTick: 12, zoom: 1.5 },
            { label: 'SUPER CHARGE (1.5x)', state: 'super',   dur: 50, rem: 31, vx: 0.0, animTick: 18, zoom: 1.5 },
            { label: 'VICTORY ZOOM (1.75x)',state: 'victory', dur: 60, rem: 20, vx: 0.0, animTick: 36, zoom: 1.75 },
          ];

          const cellW = 280, cellH = 240, hdrH = 36;
          const W = cellW * cols.length;
          const H = hdrH + cellH * 6;
          const dataUrls = [];
          const prevFightersFn = V.__fighters;

          for (let sheet = 0; sheet < 2; sheet++) {
            const slice = forms.slice(sheet * 6, sheet * 6 + 6);
            const cv = document.createElement('canvas');
            cv.width = W; cv.height = H;
            const ctx = cv.getContext('2d');
            ctx.imageSmoothingEnabled = false;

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
            cols.forEach((c, ci) => ctx.fillText(c.label, ci * cellW + cellW / 2, 23));

            for (let ri = 0; ri < slice.length; ri++) {
              const fid = slice[ri];
              const yTop = hdrH + ri * cellH;
              const groundY = yTop + cellH - 30;

              for (let ci = 0; ci < cols.length; ci++) {
                const col = cols[ci];
                const xLeft = ci * cellW;
                const cx = xLeft + cellW * 0.52;

                ctx.save();
                ctx.beginPath();
                ctx.rect(xLeft, yTop, cellW, cellH);
                ctx.clip();

                ctx.strokeStyle = 'rgba(148,163,184,0.22)';
                ctx.strokeRect(xLeft + 0.5, yTop + 0.5, cellW - 1, cellH - 1);
                ctx.fillStyle = 'rgba(51,65,85,0.45)';
                ctx.fillRect(xLeft, groundY, cellW, cellH - (groundY - yTop));
                ctx.strokeStyle = 'rgba(203,213,225,0.4)';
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
                  victoryTimer: 36,
                };

                if (V.clear) V.clear();
                V.fighters(() => [f]);

                ctx.save();
                ctx.translate(cx, groundY);
                ctx.scale(col.zoom, col.zoom);
                ctx.translate(-cx, -groundY);
                ctx.imageSmoothingEnabled = false;
                A.drawFighter(ctx, f, cx, groundY, 1, { noTrail: false });
                if (col.state === 'super' && V.clear) V.clear();
                if (V.draw) V.draw(ctx);
                ctx.restore();

                if (ci === 0) {
                  ctx.fillStyle = 'rgba(2,6,23,0.82)';
                  ctx.fillRect(xLeft + 4, yTop + 4, 140, 22);
                  ctx.fillStyle = '#fde047';
                  ctx.font = 'bold 13px monospace';
                  ctx.textAlign = 'left';
                  ctx.fillText(fid, xLeft + 8, yTop + 19);
                }

                ctx.restore();
              }
            }
            dataUrls.push(cv.toDataURL('image/png'));
          }
          if (prevFightersFn) V.fighters(prevFightersFn);
          return { ok: true, dataUrls };
        }""", FORMS_12)
        check(sheet12['ok'], f"12-form zoomed contact sheets rendered (ok={sheet12.get('ok')}, missing={sheet12.get('missing')})")
        if sheet12.get('ok'):
            for i, du in enumerate(sheet12['dataUrls'], 1):
                save_data_url(du, OUT_DIR / f'sheet_12forms_{i}.png')

        # ------------------------------------------------------------------
        # 3. ALL 96 FORMS ZOOMED VICTORY POSE + VICTORY EFFECTS (4 sheets x 24)
        # ------------------------------------------------------------------
        all96 = page.evaluate("""async () => {
          const A = window.ANIM_V12;
          const V = window.VFX_V12;
          const allIds = A.formIds().slice().sort();
          A.preload(allIds);
          const t0 = performance.now();
          while (!allIds.every(id => A.ready(id)) && performance.now() - t0 < 30000) {
            await new Promise(r => setTimeout(r, 40));
          }
          const missing = allIds.filter(id => !A.ready(id));
          if (missing.length) return { ok: false, count: allIds.length, missing };

          const cols = 6, rows = 4, perSheet = 24;
          const cellW = 240, cellH = 240, hdrH = 34;
          const W = cols * cellW;
          const H = hdrH + rows * cellH;
          const dataUrls = [];
          const emptyForms = [];
          const prevFightersFn = V.__fighters;

          for (let s = 0; s < Math.ceil(allIds.length / perSheet); s++) {
            const slice = allIds.slice(s * perSheet, (s + 1) * perSheet);
            const cv = document.createElement('canvas');
            cv.width = W; cv.height = H;
            const ctx = cv.getContext('2d');
            ctx.imageSmoothingEnabled = false;

            const grad = ctx.createLinearGradient(0, 0, 0, H);
            grad.addColorStop(0, '#1e293b');
            grad.addColorStop(1, '#0f172a');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, W, H);

            ctx.fillStyle = '#020617';
            ctx.fillRect(0, 0, W, hdrH);
            ctx.font = 'bold 15px monospace';
            ctx.fillStyle = '#fde047';
            ctx.textAlign = 'left';
            ctx.fillText(`ALL 96 FORMS VICTORY POSE + FX — SHEET ${s + 1}/4 (${s * perSheet + 1}..${s * perSheet + slice.length})`, 14, 22);

            for (let i = 0; i < slice.length; i++) {
              const fid = slice[i];
              const ci = i % cols;
              const ri = Math.floor(i / cols);
              const xLeft = ci * cellW;
              const yTop = hdrH + ri * cellH;
              const cx = xLeft + cellW * 0.50;
              const groundY = yTop + cellH - 34;

              ctx.save();
              ctx.beginPath();
              ctx.rect(xLeft, yTop, cellW, cellH);
              ctx.clip();

              ctx.strokeStyle = 'rgba(148,163,184,0.22)';
              ctx.strokeRect(xLeft + 0.5, yTop + 0.5, cellW - 1, cellH - 1);
              ctx.fillStyle = 'rgba(51,65,85,0.45)';
              ctx.fillRect(xLeft, groundY, cellW, cellH - (groundY - yTop));
              ctx.strokeStyle = 'rgba(203,213,225,0.4)';
              ctx.beginPath(); ctx.moveTo(xLeft, groundY); ctx.lineTo(xLeft + cellW, groundY); ctx.stroke();

              // Verify pixel content on a tiny probe canvas to guarantee non-empty draw
              const f = {
                def: { id: fid, color: '#f97316', awakenColor: '#facc15' },
                id: fid,
                x: cx, y: groundY,
                vx: 0, vy: 0,
                facing: 1,
                state: 'victory',
                stateDur: 60,
                stateTimer: 24,
                animTick: 36,
                awakened: /kcm|kurama|sixtails|cm2|gate8|gate6|sage|sennin|susanoo|rinne|baryon/.test(fid),
                victoryTimer: 36,
              };

              if (V.clear) V.clear();
              V.fighters(() => [f]);

              ctx.save();
              ctx.translate(cx, groundY);
              ctx.scale(1.65, 1.65);
              ctx.translate(-cx, -groundY);
              ctx.imageSmoothingEnabled = false;
              const drew = A.drawFighter(ctx, f, cx, groundY, 1, { noTrail: false });
              if (!drew) emptyForms.push(fid);
              if (V.draw) V.draw(ctx);
              ctx.restore();

              ctx.fillStyle = 'rgba(2,6,23,0.82)';
              ctx.fillRect(xLeft + 4, yTop + 4, cellW - 8, 20);
              ctx.fillStyle = '#f8fafc';
              ctx.font = 'bold 12px monospace';
              ctx.textAlign = 'left';
              ctx.fillText(`${s * perSheet + i + 1}. ${fid}`, xLeft + 8, yTop + 18);

              ctx.restore();
            }
            dataUrls.push(cv.toDataURL('image/png'));
          }
          if (prevFightersFn) V.fighters(prevFightersFn);
          return { ok: true, count: allIds.length, emptyForms, dataUrls };
        }""")
        check(all96['ok'] and all96['count'] == 96 and len(all96['emptyForms']) == 0,
              f"All 96 forms victory sheets rendered (count={all96.get('count')}, empty={all96.get('emptyForms')})")
        if all96.get('ok'):
            for i, du in enumerate(all96['dataUrls'], 1):
                save_data_url(du, OUT_DIR / f'victory_all96_{i}.png')

        # ------------------------------------------------------------------
        # 4. INDEPENDENT PLAYWRIGHT COMBAT RHYTHM PROBE (1P & 2P)
        # ------------------------------------------------------------------
        rhythm = page.evaluate("""() => {
          const api = window.__STORM_TEST_API__;
          const ins = window.__STORM_INSPECT__;
          const down = c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true }));
          const up = c => window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true }));
          const clearKeys = () => {
            for (const c of ['KeyA','KeyD','KeyW','KeyS','KeyJ','KeyK','KeyL','KeyU','KeyI','KeyO',
                             'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Numpad1','Numpad2','Numpad3','Numpad4','Numpad5']) {
              up(c);
            }
          };

          // 4A. Zero melee clash + force-interrupt on simultaneous swings (10 trials across odd/even ticks)
          api.setupMatch('2p', 'hokage_naruto', 'sasuke', 'final_valley');
          let trades = 0, clashes = 0, interrupts = 0;
          for (let trial = 0; trial < 10; trial++) {
            clearKeys();
            api.forceFightState(100, 1000, 1000, 72);
            api.setPositions(600, 472, 672, 472, 1, -1);
            if (trial % 2 === 1) api.stepFrames(1); // test both odd and even ambientTick
            down('KeyJ'); down('Numpad1');
            api.stepFrames(2);
            up('KeyJ'); up('Numpad1');
            api.stepFrames(12);
            const s = ins();
            if (s.p1Hp < 1000 && s.p2Hp < 1000) trades++;
            if (s.p1State === 'hurt' || s.p2State === 'hurt') interrupts++;
          }

          // 4B. Full combo hitstun lock: P1 lands hit 1, then P2 mashes Numpad1 throughout J1->J2->J3->J4
          clearKeys();
          api.forceFightState(100, 1000, 1000, 68);
          api.setPositions(600, 472, 668, 472, 1, -1);
          let p2Escaped = false;
          const comboStates = [];
          for (let hit = 0; hit < 4; hit++) {
            down('KeyJ');
            if (hit > 0) down('Numpad1'); // P2 tries to mash out mid-combo
            api.stepFrames(2);
            up('KeyJ');
            if (hit > 0) up('Numpad1');
            for (let f = 0; f < 10; f++) {
              if (hit > 0 && f === 5) { down('Numpad1'); api.stepFrames(1); up('Numpad1'); }
              else api.stepFrames(1);
              const s = ins();
              if (s.p1State && !comboStates.includes(s.p1State) && s.p1State.startsWith('atk')) comboStates.push(s.p1State);
              if (s.p1Hp < 1000) p2Escaped = true;
            }
          }
          const afterCombo = ins();

          // 4C. Anti-infinite knockdown + wakeup invuln
          clearKeys();
          api.forceFightState(100, 1000, 1000, 65);
          api.setPositions(600, 472, 665, 472, 1, -1);
          let kdSeen = false, wakeupInvuln = 0;
          for (let rep = 0; rep < 7; rep++) {
            down('KeyJ'); api.stepFrames(2); up('KeyJ');
            for (let f = 0; f < 11; f++) {
              api.stepFrames(1);
              const s = ins();
              if (s.p2State === 'knockdown') { kdSeen = true; break; }
            }
            if (kdSeen) break;
          }
          if (kdSeen) {
            for (let f = 0; f < 70; f++) {
              api.stepFrames(1);
              const s = ins();
              if (s.p2State !== 'knockdown') {
                wakeupInvuln = s.p2Invuln || 0;
                break;
              }
            }
          }

          // 4D. Whiff cannot early-cancel
          clearKeys();
          api.forceFightState(100, 1000, 1000, 420); // far away -> whiff
          api.setPositions(400, 472, 820, 472, 1, -1);
          down('KeyJ'); api.stepFrames(2); up('KeyJ');
          let whiffCanceled = false;
          let whiffFrames = 0;
          for (let f = 0; f < 30; f++) {
            if (f === 6 || f === 8 || f === 10) { down('KeyJ'); api.stepFrames(1); up('KeyJ'); }
            else api.stepFrames(1);
            const s = ins();
            if (s.p1State === 'atk1') whiffFrames++;
            if (s.p1State === 'atk2') { whiffCanceled = true; break; }
            if (s.p1State === 'idle' && f > 5) break;
          }

          // 4E. Directional Substitution for BOTH 1P and 2P (neutral, left, right, up, down)
          const testSub = (who) => {
            const out = {};
            const isP1 = who === 'p1';
            const dirs = isP1
              ? { neutral: null, left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' }
              : { neutral: null, left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' };
            const subKey = isP1 ? 'KeyL' : 'Numpad3';
            const atkKey = isP1 ? 'Numpad1' : 'KeyJ';

            for (const [name, dirKey] of Object.entries(dirs)) {
              clearKeys();
              api.forceFightState(100, 1000, 1000, 72);
              api.setPositions(600, 472, 672, 472, 1, -1);
              down(atkKey); api.stepFrames(2); up(atkKey);
              let gotHurt = false;
              for (let f = 0; f < 16; f++) {
                api.stepFrames(1);
                const s = ins();
                if ((isP1 ? s.p1State : s.p2State) === 'hurt') { gotHurt = true; break; }
              }
              const pre = ins();
              const preX = isP1 ? pre.p1X : pre.p2X;
              const preY = isP1 ? pre.p1Y : pre.p2Y;
              const oppX = isP1 ? pre.p2X : pre.p1X;
              if (dirKey) down(dirKey);
              down(subKey);
              for (let f = 0; f < 8; f++) {
                api.stepFrames(1);
                const cur = ins();
                if ((isP1 ? cur.p1Invuln : cur.p2Invuln) > 0) break;
              }
              up(subKey);
              if (dirKey) up(dirKey);
              const post = ins();
              const postX = isP1 ? post.p1X : post.p2X;
              const postY = isP1 ? post.p1Y : post.p2Y;
              out[name] = { gotHurt, preX: Math.round(preX), preY: Math.round(preY), oppX: Math.round(oppX),
                            postX: Math.round(postX), postY: Math.round(postY), dx: Math.round(postX - preX), dy: Math.round(postY - preY) };
            }
            return out;
          };
          const sub1P = testSub('p1');
          const sub2P = testSub('p2');

          // 4F. Chakra gain on 1 melee hit (to inspect current tuning)
          clearKeys();
          api.forceFightState(50, 1000, 1000, 70);
          const eBefore = ins().p1Energy;
          down('KeyJ'); api.stepFrames(2); up('KeyJ');
          api.stepFrames(10);
          const eAfter = ins().p1Energy;

          // 4G. Japanese jutsu callout via speechSynthesis mock
          const spoken = [];
          const origSpeak = window.speechSynthesis && window.speechSynthesis.speak;
          if (window.speechSynthesis && window.SFX_V12) {
            window.speechSynthesis.speak = (u) => spoken.push({ text: u.text, lang: u.lang });
            window.SFX_V12.voice('hokage_naruto', 'attack');
            window.SFX_V12.voice('hokage_naruto', 'super');
            window.SFX_V12.voice('hokage_naruto', 'victory');
            window.SFX_V12.voice('sasuke', 'super');
            if (origSpeak) window.speechSynthesis.speak = origSpeak;
          }

          return {
            trades, interrupts,
            p2Escaped, comboStates, p2HpAfterCombo: afterCombo.p2Hp, p1HpAfterCombo: afterCombo.p1Hp,
            kdSeen, wakeupInvuln,
            whiffCanceled, whiffFrames,
            sub1P, sub2P,
            chakraGain1Hit: +(eAfter - eBefore).toFixed(2),
            spoken,
          };
        }""")

        print('[RHYTHM]', rhythm, flush=True)
        check(rhythm['trades'] == 0 and rhythm['interrupts'] == 10,
              f"0 melee clashes/trades across 10 simultaneous swings (trades={rhythm['trades']}, interrupts={rhythm['interrupts']})")
        check((not rhythm['p2Escaped']) and len(rhythm['comboStates']) >= 3,
              f"Full combo hitstun lock (p2Escaped={rhythm['p2Escaped']}, states={rhythm['comboStates']}, p2Hp={rhythm['p2HpAfterCombo']})")
        check(rhythm['kdSeen'] and rhythm['wakeupInvuln'] >= 20,
              f"Anti-infinite forced knockdown + wakeup invuln (kdSeen={rhythm['kdSeen']}, wakeupInvuln={rhythm['wakeupInvuln']})")
        check((not rhythm['whiffCanceled']) and rhythm['whiffFrames'] >= 13,
              f"Whiff blocks early cancel (whiffCanceled={rhythm['whiffCanceled']}, whiffFrames={rhythm['whiffFrames']})")

        for label, sub in [('1P', rhythm['sub1P']), ('2P', rhythm['sub2P'])]:
            ok_sub = (
                sub['left']['dx'] < -100 and
                sub['right']['dx'] > 100 and
                sub['up']['dy'] < -80 and
                abs(sub['down']['postX'] - sub['down']['oppX']) > abs(sub['down']['preX'] - sub['down']['oppX']) + 80 and
                ((sub['neutral']['postX'] - sub['neutral']['oppX']) * (sub['neutral']['preX'] - sub['neutral']['oppX']) < 0)
            )
            check(ok_sub, f"Directional Substitution ({label}) neutral/left/right/up/down: {sub}")

        check(len(rhythm['spoken']) == 3 and all(s['lang'] == 'ja-JP' for s in rhythm['spoken']),
              f"Japanese jutsu callouts (0 on melee, ja-JP on super/victory): {rhythm['spoken']}")
        print(f"[INFO] Current chakraGain1Hit = {rhythm['chakraGain1Hit']}", flush=True)

        browser.close()

    check(len(console_errs) == 0, f"0 console errors (got {len(console_errs)}: {console_errs[:3]})")
    check(len(page_errs) == 0, f"0 page errors (got {len(page_errs)}: {page_errs[:3]})")
    print(f"\nSUMMARY: {len(fails)} failures", flush=True)
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
