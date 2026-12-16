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
            const eng = SFX_V12.engine();
            eng.ensure();
            const sfxSample = ['hit_light','hit','heavy','counter','slash','blade_clash','guard','guard_break','dash','land','fastfall','super_flash','charge_fire','release_lightning','explode','ko'];
            for (const id of sfxSample) SFX_V12.play(id);
            const chars = (window.V12_CHAR_IDS || ['naruto','sasuke','sakura','kakashi','madara','kaguya']).slice(0, 12);
            let voiceDurs = 0;
            for (const c of chars) {
                for (const k of SFX_V12.VOICE_KINDS) {
                    const d = SFX_V12.voice(c, k);
                    if (d > 0) voiceDurs++;
                }
            }
            SFX_V12.duck(0.5, 0.35);
            const peak = SFX_V12.getPeak();
            return {
                ok: true,
                charCount: (window.V12_CHAR_IDS || []).length,
                sfxCount: SFX_V12.SFX_IDS.length,
                voiceDurs,
                peak
            };
        }""")
        page.wait_for_timeout(200)
        browser.close()

    print("AUDIO_INJECT_TEST:", res, "errs:", errs)
    assert res.get('ok'), f"Audio check failed: {res}"
    assert res['peak'] < 1.0, f"Clipping detected: peak={res['peak']}"
    assert res['voiceDurs'] > 0, "No voices synthesized"
    assert not errs, f"Page/console errors: {errs}"

if __name__ == '__main__':
    main()
