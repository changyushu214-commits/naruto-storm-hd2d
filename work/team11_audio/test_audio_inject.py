#!/usr/bin/env python3
"""Integration smoke test for team11_audio (called by build_v12.py --test <html_path>)."""
import sys, pathlib
from playwright.sync_api import sync_playwright

def main():
    if len(sys.argv) < 2:
        print("usage: test_audio_inject.py <html_path>", file=sys.stderr)
        sys.exit(2)
    html_path = pathlib.Path(sys.argv[1]).resolve()
    assert html_path.exists(), f"missing {html_path}"

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        page = browser.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        page.goto('file://' + str(html_path), wait_until='domcontentloaded')
        page.wait_for_timeout(400)

        res = page.evaluate("""() => {
            if (!window.SFX_V12) return { ok: false, reason: 'missing SFX_V12' };
            if (!window.SoundEngineV12) return { ok: false, reason: 'missing SoundEngineV12' };
            if (!window.V12_JP_MOVES) return { ok: false, reason: 'missing V12_JP_MOVES' };
            if (typeof SFX_V12.getMoveNameJP !== 'function') return { ok: false, reason: 'missing getMoveNameJP' };
            const voiceEnabledDefault = SFX_V12.voiceEnabled;
            const eng = SFX_V12.engine();
            eng.ensure();
            const sfxSample = ['hit_light','hit','heavy','counter','slash','blade_clash','guard','guard_break','dash','land','fastfall','super_flash','charge_fire','release_lightning','explode','ko'];
            for (const id of sfxSample) SFX_V12.play(id);
            const allChars = window.V12_CHAR_IDS || ['naruto','sasuke','sakura','kakashi','madara','kaguya'];
            const chars = allChars.slice(0, 12);
            let voiceDurs = 0;
            for (const c of chars) {
                for (const k of SFX_V12.VOICE_KINDS) {
                    const d = SFX_V12.voice(c, k);
                    if (d > 0) voiceDurs++;
                }
            }
            // Verify 6 distinct Japanese move names + awaken across ALL forms
            const slots = ['spec', 'upSpec', 'subSpec', 'super', 'upSuper', 'downSuper'];
            let badMoveForms = [];
            for (const c of allChars) {
                const names = slots.map(s => SFX_V12.getMoveNameJP(c, s));
                const aw = SFX_V12.getMoveNameJP(c, 'awaken');
                const uniq = new Set(names.map(x => String(x || '').replace(/[!！]+$/, '')));
                if (uniq.size !== 6 || !aw) badMoveForms.push({ c, names, aw });
            }
            const spot = {
                naruto: ['super','upSuper','downSuper'].map(s => SFX_V12.getMoveNameJP('naruto', s)),
                sasuke: ['super','upSuper','downSuper'].map(s => SFX_V12.getMoveNameJP('sasuke', s)),
                tsunade: ['super','upSuper','downSuper'].map(s => SFX_V12.getMoveNameJP('tsunade', s)),
                tobirama: ['super','upSuper','downSuper'].map(s => SFX_V12.getMoveNameJP('tobirama', s))
            };
            SFX_V12.duck(0.5, 0.35);
            const peak = SFX_V12.getPeak();
            return {
                ok: true,
                voiceEnabledDefault,
                charCount: allChars.length,
                jpMoveCount: Object.keys(window.V12_JP_MOVES).length,
                badMoveFormsCount: badMoveForms.length,
                spot,
                sfxCount: SFX_V12.SFX_IDS.length,
                voiceDurs,
                peak
            };
        }""")
        page.wait_for_timeout(200)
        browser.close()

    print("AUDIO_INJECT_TEST:", res, "errs:", errs)
    assert res.get('ok'), f"Audio check failed: {res}"
    assert res['voiceEnabledDefault'] is False, f"voiceEnabled must default to false, got {res['voiceEnabledDefault']}"
    assert res['badMoveFormsCount'] == 0, f"Forms with duplicate/missing JP moves: {res['badMoveFormsCount']}"
    assert res['spot']['naruto'] == ['螺旋丸!!', '風遁・螺旋手裏剣!!', '超大玉螺旋丸!!'], res['spot']
    assert res['spot']['sasuke'] == ['千鳥!!', '麒麟!!', '須佐能乎・炎雷!!'], res['spot']
    assert res['spot']['tsunade'] == ['痛天脚!!', '怪力乱神掌!!', '口寄せ・カツユ!!'], res['spot']
    assert res['spot']['tobirama'] == ['水遁・水龍弾!!', '飛雷神斬り!!', '互乗起爆札!!'], res['spot']
    assert res['peak'] <= 0.65, f"Peak exceeded 0.65: peak={res['peak']}"
    assert res['voiceDurs'] > 0, "No voice cues synthesized"
    assert not errs, f"Page/console errors: {errs}"

if __name__ == '__main__':
    main()
