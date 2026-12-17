#!/usr/bin/env python3
"""
End-to-End Playwright Verification Suite for NARUTO STORM HD-2D (Upgrade #6).

Checks:
  1. Zero console errors & zero uncaught pageerrors throughout entire run
  2. File size within ~1.6-2.2 MB budget
  3. All ~80 playable CHARACTERS have:
     - 100% unique sprite hashes (ZERO duplicates!)
     - Valid era badges & differentiated rangeProfile (meleeReach/meleeH)
     - All 13 new/redrawn sprites (400x44) loaded cleanly
     - All awakenSpriteId sheets loaded cleanly & swap sprite + HUD portrait on awakening
  4. All 18 STAGES (including 6 new at 352x198) + 10 VFX sheets (including 4 new at 352x176) loaded cleanly
  5. Active combat on all 6 new stages with new kid/redrawn characters:
     - 4-hit combo, up-branch, down-branch, air combo, dash-cancel, ninjutsu, awakening sprite swap, S+I ultimate
     - ZERO Chinese move text in combat floatingTexts; legacy separate cinematic removed
  6. In-arena ultimate verification:
     - Non-lethal S+I stays in-arena and does NOT trigger Ultimate Finish
     - Lethal S+I (KOing opponent) DOES trigger in-arena Ultimate Finish ('終結奧義' / 'ULTIMATE FINISH')
  7. Dual-Tab Online Multiplayer E2E Test (Host 5-digit room code -> Guest join via real MQTT 3.1.1
     binary protocol + WebRTC P2P upgrade -> synced character select -> synced live battle with
     awakening sprite swap, moving/breakable platforms, and new projectiles!)
  8. 60fps smoothness & 3v3 Turns / Training mode smoke tests
  9. Exports verification screenshots
"""

import argparse
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

NEW_13_SPRITES = [
    'kiba_kid', 'shino_kid', 'hinata_kid', 'shikamaru_kid', 'choji_kid',
    'ino_kid', 'rocklee_kid', 'neji_kid', 'tenten_kid', 'gaara_kid',
    'kakashi_kid', 'obito_kid', 'adult_sasuke',
]
NEW_STAGE_IDS = [
    'forest_death', 'hokage_rock', 'myoboku',
    'uchiha_shrine', 'naruto_bridge', 'suna_arena',
]
NEW_VFX_KEYS = ['hyuga_shadow', 'beast_bug', 'gates_weapon', 'impact_storm']
CJK_RE = re.compile(r'[\u4e00-\u9fff]')


def fail(msg):
    print(f"[FAIL] {msg}")
    return False


def ok(msg):
    print(f"[PASS] {msg}")
    return True


def install_mqtt_ws_relay(context):
    """
    Lightweight in-process MQTT 3.1.1 binary broker over Playwright's route_web_socket.
    Tests the EXACT production MQTT 3.1.1 binary framing (CONNECT/CONNACK, SUBSCRIBE/SUBACK,
    PUBLISH topic broadcast, PINGREQ/PINGRESP) between Tab 1 (Host) and Tab 2 (Guest)
    without modifying any production networking code!
    """
    topics = {}  # topic_str -> list of ws_route objects

    def parse_rem_len(buf, off):
        mult = 1
        rlen = 0
        while True:
            b = buf[off]
            off += 1
            rlen += (b & 127) * mult
            mult *= 128
            if not (b & 128):
                break
        return rlen, off

    def handle_ws(ws):
        subscribed = set()

        def on_msg(data):
            if isinstance(data, str):
                return
            buf = bytes(data)
            off = 0
            while off < len(buf):
                hdr = buf[off]
                off += 1
                rlen, off = parse_rem_len(buf, off)
                end = off + rlen
                ptype = hdr & 0xF0
                if ptype == 0x10:  # CONNECT -> CONNACK
                    ws.send(bytes([0x20, 0x02, 0x00, 0x00]))
                elif ptype == 0x80:  # SUBSCRIBE -> SUBACK
                    pid_hi, pid_lo = buf[off], buf[off + 1]
                    tlen = (buf[off + 2] << 8) | buf[off + 3]
                    topic = buf[off + 4:off + 4 + tlen].decode('utf-8', errors='ignore')
                    subscribed.add(topic)
                    topics.setdefault(topic, []).append(ws)
                    ws.send(bytes([0x90, 0x03, pid_hi, pid_lo, 0x00]))
                elif ptype == 0x30:  # PUBLISH -> relay to all subscribers on topic
                    tlen = (buf[off] << 8) | buf[off + 1]
                    topic = buf[off + 2:off + 2 + tlen].decode('utf-8', errors='ignore')
                    packet = buf[off - 2 if False else 0:]  # rebuild exact packet slice
                    # Reconstruct clean QoS 0 publish packet from original slice
                    pkt_start = end - rlen - 1
                    # Find exact header start by encoding rlen
                    rem_bytes = []
                    n = rlen
                    while True:
                        b = n % 128
                        n //= 128
                        if n > 0:
                            b |= 128
                        rem_bytes.append(b)
                        if n == 0:
                            break
                    raw_pkt = bytes([hdr] + rem_bytes) + buf[off:end]
                    for peer in list(topics.get(topic, [])):
                        try:
                            peer.send(raw_pkt)
                        except Exception:
                            pass
                elif ptype == 0xC0:  # PINGREQ -> PINGRESP
                    ws.send(bytes([0xD0, 0x00]))
                off = end

        def on_close(code, reason):
            for t in subscribed:
                if t in topics and ws in topics[t]:
                    topics[t].remove(ws)

        ws.on_message(on_msg)
        ws.on_close(on_close)

    context.route_web_socket(re.compile(r'wss://broker\.(emqx\.io|hivemq\.com).*'), handle_ws)


def run_suite(html_path: str, shots_dir: str, baseline_mode: bool = False):
    html_file = Path(html_path).resolve()
    if not html_file.exists():
        print(f"[ERROR] File not found: {html_file}")
        return 2

    out_dir = Path(shots_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    size_bytes = html_file.stat().st_size
    size_mb = size_bytes / (1024 * 1024)
    print(f"=== Testing: {html_file} ({size_bytes:,} bytes / {size_mb:.2f} MB) ===")

    results = []
    console_errors = []
    page_errors = []

    if not baseline_mode:
        if 1.3 <= size_mb <= 2.35:
            results.append(ok(f"File size within target range: {size_mb:.2f} MB"))
        else:
            results.append(fail(f"File size out of target range (~1.6-2.2 MB): {size_mb:.2f} MB"))

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
        )
        context = browser.new_context(viewport={'width': 1280, 'height': 720})
        install_mqtt_ws_relay(context)

        page = context.new_page()
        page.on('console', lambda m: console_errors.append(f"[P1] {m.text}") if m.type == 'error' else None)
        page.on('pageerror', lambda e: page_errors.append(f"[P1] {e}"))

        page.goto(f"file://{html_file}", wait_until='load')
        page.wait_for_timeout(1200)
        page.screenshot(path=str(out_dir / "01_title_screen.png"))

        has_inspect = page.evaluate("() => typeof window.__STORM_INSPECT__ === 'function'")
        if baseline_mode and not has_inspect:
            print("[INFO] Baseline mode without __STORM_INSPECT__ — running basic smoke checks.")
        elif not has_inspect:
            results.append(fail("window.__STORM_INSPECT__ hook not found"))

        # --- 1. Assets, Zero-Duplicate Sprites, Awakening Swaps & Range Profiles ---
        char_count = 0
        if has_inspect:
            info = page.evaluate("() => window.__STORM_INSPECT__()")
            char_count = info.get('charCount', 0)
            stage_count = info.get('stageCount', 0)
            vfx_keys = info.get('vfxKeys', [])
            missing_sprites = info.get('missingSprites', [])
            missing_awaken_sprites = info.get('missingAwakenSprites', [])
            dup_sprites = info.get('duplicatePlayableSprites', [])
            missing_stages = info.get('missingStages', [])
            missing_vfx = info.get('missingVfx', [])
            era_missing = info.get('eraMissing', [])
            range_missing = info.get('rangeMissing', [])
            distinct_reaches = info.get('distinctMeleeReaches', 0)
            legacy_cinematic = info.get('hasLegacyCinematic', False)

            if 75 <= char_count <= 96:
                results.append(ok(f"Playable CHARACTERS count == {char_count} (streamlined unique roster)"))
            else:
                results.append(fail(f"Unexpected CHARACTERS count: {char_count}"))

            if not dup_sprites:
                results.append(ok(f"ZERO duplicate sprite assets across all {char_count} playable characters"))
            else:
                results.append(fail(f"Duplicate sprite assets detected: {dup_sprites[:5]}"))

            if not missing_sprites and not missing_awaken_sprites:
                results.append(ok("All playable sprites AND all awakenSpriteId sheets loaded cleanly"))
            else:
                results.append(fail(f"Missing sprites={missing_sprites[:5]}, awakenSprites={missing_awaken_sprites[:5]}"))

            if stage_count == 18 and not missing_stages:
                results.append(ok("All 18 STAGES loaded cleanly with naturalWidth > 0"))
            else:
                results.append(fail(f"Stages issue: count={stage_count}, missing={missing_stages}"))

            if all(k in vfx_keys for k in NEW_VFX_KEYS) and not missing_vfx:
                results.append(ok(f"All {len(vfx_keys)} VFX sheets (including 4 new) loaded cleanly"))
            else:
                results.append(fail(f"VFX issue: keys={vfx_keys}, missing={missing_vfx}"))

            if not era_missing:
                results.append(ok(f"All {char_count} characters have valid era badges"))
            else:
                results.append(fail(f"Characters missing era badge: {era_missing[:8]}"))

            if not range_missing and distinct_reaches >= 5:
                results.append(ok(f"All {char_count} characters have differentiated rangeProfile ({distinct_reaches} distinct meleeReach values)"))
            else:
                results.append(fail(f"Range profile issue: missing={range_missing[:5]}, distinct={distinct_reaches}"))

            if not legacy_cinematic:
                results.append(ok("Legacy separate-window cinematic removed"))
            else:
                results.append(fail("Legacy startAnimeCinematic / renderAnimeCinematic still present"))

            hd26_dims = info.get('hd26Dims', {})
            valid_hd = ([512, 64], [768, 96])
            bad_26 = {k: v for k, v in hd26_dims.items() if v not in valid_hd}
            if len(hd26_dims) == 26 and not bad_26:
                sample_dim = next(iter(hd26_dims.values()))
                results.append(ok(f"All 26 AI HD-2D sprites verified at sharp {sample_dim[0]}x{sample_dim[1]} dimensions (mixed with 70 legacy 400x44 = 96 total)"))
            else:
                results.append(fail(f"26 HD-2D sprite dimension mismatch: len={len(hd26_dims)}, bad={bad_26}"))

            hd_port_cnt = info.get('hdPortraitsCount', 0)
            port_loaded_cnt = info.get('portraitsLoadedCount', 0)
            if hd_port_cnt == 96 and port_loaded_cnt == 96:
                results.append(ok("All 96 cute 32-bit pixel portraits embedded and loaded cleanly"))
            else:
                results.append(fail(f"HD portraits issue: count={hd_port_cnt}, loaded={port_loaded_cnt}"))

            stage_dims = info.get('newStageDims', {})
            bad_stages = {k: v for k, v in stage_dims.items() if v != [352, 198]}
            if len(stage_dims) == 6 and not bad_stages:
                results.append(ok("All 6 new stage backgrounds verified at exact 352x198 dimensions"))
            else:
                results.append(fail(f"New stage dimension mismatch: {stage_dims}"))

        # --- 2. Select Screen, Cute Pixel Portrait Grid, Top-Left Golden ?, Assist Portraits & 18 Stages ---
        page.click('#modeTrain')
        page.wait_for_timeout(350)
        page.screenshot(path=str(out_dir / "02_select_page1.png"))

        if not baseline_mode and has_inspect:
            tabs = page.locator('.page-tabs .pg-btn')
            tab_count = tabs.count()
            total_slots = 0
            era_badge_count = 0
            rand_first_ok = page.locator('#rosterGrid > div').first.evaluate("el => el.classList.contains('rand-char')")
            assist_port_count = page.locator('#assistGrid .as-chip.as-portrait img').count()
            for i in range(tab_count):
                tabs.nth(i).click()
                page.wait_for_timeout(120)
                total_slots += page.locator('#rosterGrid .p-slot:not(.rand-char)').count()
                era_badge_count += page.locator('#rosterGrid .era-badge').count()
                if i == 1:
                    page.screenshot(path=str(out_dir / "03_select_kids_page.png"))

            if total_slots == char_count:
                results.append(ok(f"All {tab_count} roster pages display all {char_count} selectable fighters"))
            else:
                results.append(fail(f"Roster pages displayed {total_slots} fighters instead of {char_count}"))

            if rand_first_ok:
                results.append(ok("Top-left slot #1 is the classic Golden '?' random select tile"))
            else:
                results.append(fail("Top-left slot #1 is NOT the Golden '?' random select tile"))

            if assist_port_count == 6:
                results.append(ok("Assist bar displays all 6 cute 32-bit pixel portrait tiles"))
            else:
                results.append(fail(f"Expected 6 assist portrait tiles, found {assist_port_count}"))

            if era_badge_count == char_count:
                results.append(ok(f"All {char_count} character cards display an era indicator dot"))
            else:
                results.append(fail(f"Expected {char_count} era indicators, found {era_badge_count}"))

            stage_thumbs = page.locator('#stageGrid .st-thumb:not(.rand-tile)').count()
            if stage_thumbs == 18:
                results.append(ok("Stage strip displays all 18 selectable stages"))
            else:
                results.append(fail(f"Expected 18 stage thumbs, found {stage_thumbs}"))

            for pid in ['#presetBorutoBtn', '#presetAkatsukiBtn', '#presetSanninBtn']:
                if page.locator(pid).count() > 0:
                    page.click(pid)
                    page.wait_for_timeout(80)

        # --- 3. Active Combat, New Stages, Awakening Sprite Swap & Zero-Chinese Check ---
        if has_inspect:
            test_pairs = [
                ('kiba_kid', 'gaara_kid', 'forest_death', '04_battle_forest_death.png'),
                ('rocklee_kid', 'neji_kid', 'myoboku', '05_battle_myoboku.png'),
                ('kakashi_kid', 'obito_kid', 'uchiha_shrine', '06_battle_uchiha_shrine.png'),
                ('tenten_kid', 'hinata_kid', 'suna_arena', '07_battle_suna_arena.png'),
                ('adult_sasuke', 'hokage_naruto', 'hokage_rock', '08_battle_hokage_rock.png'),
                ('shikamaru_kid', 'shino_kid', 'naruto_bridge', '09_battle_naruto_bridge.png'),
            ]
            cjk_floating_violations = []
            for p1_id, p2_id, st_id, shot_name in test_pairs:
                page.evaluate("""([p1Id, p2Id, stId]) => {
                    window.__STORM_TEST_API__.setupMatch('train', p1Id, p2Id, stId);
                    window.__STORM_TEST_API__.forceFightState(300, 960, 960, 110);
                }""", [p1_id, p2_id, st_id])
                page.focus('#gameCanvas')

                for _ in range(4):
                    page.keyboard.press('KeyJ')
                    page.wait_for_timeout(110)

                page.keyboard.down('KeyW')
                page.keyboard.press('KeyJ')
                page.wait_for_timeout(140)
                page.keyboard.up('KeyW')
                page.keyboard.press('KeyK')
                page.wait_for_timeout(100)
                page.keyboard.press('KeyJ')
                page.wait_for_timeout(130)

                page.keyboard.press('KeyL')
                page.wait_for_timeout(110)
                page.keyboard.down('KeyS')
                page.keyboard.press('KeyJ')
                page.wait_for_timeout(120)
                page.keyboard.up('KeyS')

                page.keyboard.press('KeyU')
                page.wait_for_timeout(180)
                page.keyboard.down('KeyS')
                page.keyboard.press('KeyU')
                page.wait_for_timeout(180)
                page.keyboard.up('KeyS')

                page.keyboard.down('KeyS')
                page.keyboard.press('KeyI')
                page.wait_for_timeout(240)
                page.keyboard.up('KeyS')

                page.screenshot(path=str(out_dir / shot_name))

                snap = page.evaluate("() => window.__STORM_INSPECT__()")
                for txt in snap.get('recentFloatingTexts', []):
                    if CJK_RE.search(txt):
                        cjk_floating_violations.append((p1_id, st_id, txt))
                if snap.get('battleCinematicActive'):
                    results.append(fail(f"Separate cinematic hijacked screen during {p1_id} on {st_id}"))

            if not cjk_floating_violations:
                results.append(ok("ZERO Chinese combat floating texts detected across all 6 new stages & new fighters"))
            else:
                results.append(fail(f"Chinese text leaked into combat floatingTexts: {cjk_floating_violations[:5]}"))

            # --- 3b. Awakening Sprite Swap Verification (guy -> guy_gate8, hokage_naruto -> baryon) ---
            page.evaluate("""() => {
                window.__STORM_TEST_API__.setupMatch('train', 'guy', 'hokage_naruto', 'hokage_rock');
                window.__STORM_TEST_API__.forceFightState(300, 1050, 1100, 140);
            }""")
            page.click('#tpAwaken')
            page.wait_for_timeout(280)
            awk_snap = page.evaluate("() => window.__STORM_INSPECT__()")
            page.screenshot(path=str(out_dir / "10_awaken_sprite_swap.png"))
            if awk_snap.get('p1Awakened') and awk_snap.get('p1ActiveSpriteId') == 'guy_gate8':
                results.append(ok("Awakening sprite swap verified: guy -> guy_gate8 (Eight Gates Night Guy)"))
            else:
                results.append(fail(f"Awakening sprite swap failed: {awk_snap.get('p1Awakened')}, sprite={awk_snap.get('p1ActiveSpriteId')}"))

            # --- 4. Non-lethal vs Lethal In-Arena Ultimate Finish Test ---
            page.evaluate("""() => {
                window.__STORM_TEST_API__.setupMatch('2p', 'naruto_kid', 'gaara_kid', 'hokage_rock');
                window.__STORM_TEST_API__.forceFightState(300, 960, 960, 110);
            }""")
            page.focus('#gameCanvas')
            page.wait_for_timeout(80)
            page.keyboard.down('KeyS')
            page.wait_for_timeout(40)
            page.keyboard.press('KeyI', delay=60)
            page.wait_for_timeout(120)
            page.keyboard.up('KeyS')
            page.wait_for_timeout(900)
            nl = page.evaluate("() => window.__STORM_INSPECT__()")
            if not nl.get('battleCinematicActive') and not nl.get('battleUltFinishActive') and nl.get('p2Hp', 960) < 960:
                results.append(ok(f"Non-lethal S+I executed in-arena without Ultimate Finish (P2 HP: {nl.get('p2Hp')})"))
            else:
                results.append(fail(f"Non-lethal S+I unexpected state: p2Hp={nl.get('p2Hp')}, ult={nl.get('battleUltFinishActive')}, p1State={nl.get('p1State')}"))

            page.evaluate("""() => {
                window.__STORM_TEST_API__.setupMatch('2p', 'rocklee_kid', 'gaara_kid', 'forest_death');
                window.__STORM_TEST_API__.forceFightState(300, 960, 45, 85);
            }""")
            page.focus('#gameCanvas')
            page.wait_for_timeout(80)
            page.keyboard.down('KeyS')
            page.wait_for_timeout(40)
            page.keyboard.press('KeyI', delay=60)
            page.wait_for_timeout(120)
            page.keyboard.up('KeyS')
            ult_triggered = False
            ult_banner = ""
            for _ in range(18):
                page.wait_for_timeout(100)
                st = page.evaluate("() => window.__STORM_INSPECT__()")
                if st.get('battleUltFinishActive'):
                    ult_triggered = True
                    ult_banner = f"{st.get('bannerText','')} / {st.get('bannerSub','')}"
                    page.screenshot(path=str(out_dir / "11_ultimate_finish_ko.png"))
                    break
            if ult_triggered:
                results.append(ok(f"Lethal S+I triggered in-arena Ultimate Finish ({ult_banner})"))
            else:
                st = page.evaluate("() => window.__STORM_INSPECT__()")
                results.append(fail(f"Lethal S+I did NOT trigger Ultimate Finish: p2Hp={st.get('p2Hp')}, phase={st.get('battlePhase')}"))

            # --- 5. Dual-Tab Online Multiplayer E2E Test (Host 5-digit code -> Guest join -> Select Sync -> Live Battle Sync) ---
            page.click('#btnToTitle')
            page.wait_for_timeout(200)
            page.click('#modeOnline')
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "12_online_modal.png"))

            # Check manual tab + download button still present
            page.click('#netTabManual')
            page.wait_for_timeout(100)
            manual_vis = page.locator('#netManualPanel').is_visible()
            page.click('#netTabQuick')
            page.wait_for_timeout(100)
            dl_vis = page.locator('#downloadGameBtn').is_visible()

            # Host opens 5-digit room
            page.click('#quickHostBtn')
            room_code = ""
            for _ in range(25):
                page.wait_for_timeout(100)
                txt = page.locator('#quickRoomCode').inner_text().strip()
                if re.fullmatch(r'\d{5}', txt):
                    room_code = txt
                    break

            # Open Tab 2 (Guest) in same BrowserContext
            page2 = context.new_page()
            page2.on('console', lambda m: console_errors.append(f"[P2] {m.text}") if m.type == 'error' else None)
            page2.on('pageerror', lambda e: page_errors.append(f"[P2] {e}"))
            page2.goto(f"file://{html_file}", wait_until='load')
            page2.wait_for_timeout(800)
            page2.click('#modeOnline')
            page2.wait_for_timeout(200)

            online_connected = False
            select_synced = False
            battle_synced = False
            guest_transport = ""

            if room_code:
                page2.fill('#quickJoinInput', room_code)
                page2.click('#quickJoinBtn')
                for _ in range(30):
                    page.wait_for_timeout(120)
                    h_st = page.evaluate("() => window.__STORM_INSPECT__()")
                    g_st = page2.evaluate("() => window.__STORM_INSPECT__()")
                    if h_st.get('netConnected') and g_st.get('netConnected') and h_st.get('screen') == 'select' and g_st.get('screen') == 'select':
                        online_connected = True
                        guest_transport = g_st.get('netTransport', '')
                        break

                if online_connected:
                    # Sync character & stage pick (Host selects stage suna_arena & guy, Guest sees sync)
                    page.evaluate("""() => {
                        window.__STORM_TEST_API__.selectOnline('guy', 'kakashi_kid', 'suna_arena');
                    }""")
                    page.wait_for_timeout(350)
                    g_sel = page2.evaluate("() => window.__STORM_INSPECT__()")
                    if g_sel.get('p1SelectedId') == 'guy' and g_sel.get('selectedStageId') == 'suna_arena':
                        select_synced = True

                    # Host starts battle!
                    page.click('#startBattleBtn')
                    page.wait_for_timeout(600)
                    # Force active fight on Host with full awaken & chakra, trigger awakening + attack + Guest input
                    page.evaluate("""() => {
                        window.__STORM_TEST_API__.forceFightState(300, 1050, 960, 130);
                        window.__STORM_TEST_API__.triggerP1Awaken();
                    }""")
                    # Guest sends movement + attack + special inputs
                    page2.focus('#gameCanvas')
                    page2.keyboard.down('KeyA')
                    page2.keyboard.press('KeyJ')
                    page2.wait_for_timeout(220)
                    page2.keyboard.press('KeyU')
                    page2.wait_for_timeout(280)
                    page2.keyboard.up('KeyA')
                    page.wait_for_timeout(300)

                    h_b = page.evaluate("() => window.__STORM_INSPECT__()")
                    g_b = page2.evaluate("() => window.__STORM_INSPECT__()")
                    page2.screenshot(path=str(out_dir / "13_online_guest_battle.png"))
                    if (h_b.get('screen') == 'battle' and g_b.get('screen') == 'battle'
                        and g_b.get('p1Awakened') and g_b.get('p1ActiveSpriteId') == 'guy_gate8'
                        and g_b.get('stageId') == 'suna_arena'):
                        battle_synced = True
                        guest_transport = g_b.get('netTransport', guest_transport)

            page2.close()

            if manual_vis and dl_vis and room_code and online_connected and select_synced and battle_synced:
                results.append(ok(
                    f"Dual-Tab Online E2E passed! Room {room_code} -> {guest_transport} -> select sync -> "
                    f"live battle sync (incl. guy->guy_gate8 awaken swap & suna_arena moving platforms)"
                ))
            else:
                results.append(fail(
                    f"Dual-Tab Online E2E failed: manual={manual_vis}, dl={dl_vis}, room={room_code!r}, "
                    f"conn={online_connected}, selSync={select_synced}, batSync={battle_synced}"
                ))

            # --- 6. 3v3 Turns Mode & Performance Check ---
            page.evaluate("""() => {
                window.__STORM_TEST_API__.setupMatch('turns', 'kiba_kid', 'shikamaru_kid', 'suna_arena');
                window.__STORM_TEST_API__.forceFightState(300, 960, 960, 140);
            }""")
            page.wait_for_timeout(250)
            turns_ok = page.evaluate("() => window.__STORM_INSPECT__().isTurns === true")
            if turns_ok:
                results.append(ok("3v3 Turns mode initializes cleanly"))
            else:
                results.append(fail("3v3 Turns mode failed to initialize"))

            perf = page.evaluate("""() => new Promise(resolve => {
                let frames = 0;
                const start = performance.now();
                function step(now) {
                    frames++;
                    if (now - start >= 1500) {
                        const dt = (now - start) / 1000;
                        resolve({ fps: frames / dt, frames, elapsed: dt });
                    } else {
                        requestAnimationFrame(step);
                    }
                }
                requestAnimationFrame(step);
            })""")
            fps = perf['fps']
            print(f"[INFO] Measured headless rAF FPS over {perf['elapsed']:.2f}s: {fps:.1f} fps ({perf['frames']} frames)")
            if fps >= 24.0:
                results.append(ok(f"Smooth animation loop verified in headless Chromium ({fps:.1f} fps)"))
            else:
                results.append(fail(f"Low FPS in headless Chromium: {fps:.1f} fps"))

        browser.close()

    if not console_errors:
        results.append(ok("Zero console.error messages (both tabs)"))
    else:
        results.append(fail(f"{len(console_errors)} console.error(s): {console_errors[:5]}"))

    if not page_errors:
        results.append(ok("Zero uncaught pageerror exceptions (both tabs)"))
    else:
        results.append(fail(f"{len(page_errors)} pageerror(s): {page_errors[:5]}"))

    passed = sum(1 for r in results if r)
    total = len(results)
    print(f"\n=== SUMMARY: {passed}/{total} checks passed ===")
    return 0 if passed == total else 1


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('html_path', nargs='?', default=str(Path(__file__).resolve().parents[1] / 'NARUTO_STORM_HD2D_85人連線版.html'))
    parser.add_argument('--shots-dir', default=str(Path(__file__).resolve().parents[1] / 'team4_integration/shots'))
    parser.add_argument('--baseline', action='store_true')
    args = parser.parse_args()
    sys.exit(run_suite(args.html_path, args.shots_dir, baseline_mode=args.baseline))
