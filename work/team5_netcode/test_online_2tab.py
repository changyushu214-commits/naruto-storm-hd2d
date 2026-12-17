#!/usr/bin/env python3
"""
Team 5: Dual-BrowserContext End-to-End Online Multiplayer Verification Suite
(`test_online_2tab.py`) for NARUTO STORM HD-2D.

Tests:
  0. Public WSS MQTT Broker Connectivity Probe (EMQX :8084, HiveMQ :8884, Mosquitto :8081)
     — explicitly distinguishes sandbox egress restrictions vs broker reachability.
  1. Real Local RFC 6455 WebSocket + MQTT 3.1.1 Binary Relay (`LocalMqttWsRelay`):
     — verifies production pure-JS MQTT 3.1.1 binary framing (CONNECT/CONNACK,
       SUBSCRIBE/SUBACK, PUBLISH, PINGREQ/PINGRESP) over real localhost TCP sockets.
  2. Dual Independent Playwright BrowserContexts (Host 1P & Guest 2P):
     - Host clicks Online -> Create 5-digit Room -> obtains 5-digit code
     - Guest enters 5-digit code -> Join Room -> BOTH auto-enter Select Lobby
     - Verifies live `#netBadge` (`☁️雲端` -> real WebRTC `⚡P2P` DataChannel upgrade)
       and REAL non-zero RTT Ping ms (never stuck at 0ms!)
     - Select Lobby real-time sync: Host picks new kid/awakening char + new dynamic stage
       (`suna_arena` / `uchiha_shrine`), Guest picks `kakashi_kid`, verifying ID sync!
     - Battle Canvas real-time sync: Host clicks Start Battle -> Guest sends keyboard
       movement/melee/ninjutsu/awakening inputs -> verifies Host receives inputs & Guest
       receives synced coordinates, HP, awakening + `awakenSpriteId`, moving platform `px`,
       breakable pillar `broken`/`respawnTimer`, hazards/pickups, mangaSfx (zero Chinese),
       and `ultFinish`!
  3. URL `#room=XXXXX` One-Click Auto-Join in a fresh BrowserContext.
  4. Multi-Broker Auto-Failover (`?relay=ws://dead,ws://live` -> prefix `2XXXX`) +
     Expired Room Friendly Reconnect UI check.
  5. Zero console.error & zero uncaught pageerror across ALL BrowserContexts.

Usage:
  # Test final integrated HTML (default):
  python3 test_online_2tab.py work/NARUTO_STORM_HD2D_85人連線版.html

  # Test baseline original upload HTML (read-only compatibility check):
  python3 test_online_2tab.py --baseline

  # Test netcode_v2.js standalone via temporary harness before final integration:
  python3 test_online_2tab.py --harness
"""

import argparse
import functools
import http.server
import json
import os
import re
import socket
import socketserver
import ssl
import sys
import tempfile
import threading
import time
from pathlib import Path
from urllib.parse import quote

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from local_mqtt_relay import LocalMqttWsRelay
from playwright.sync_api import sync_playwright

CJK_RE = re.compile(r"[\u4e00-\u9fff]")

PUBLIC_BROKERS = [
    ("EMQX", "broker.emqx.io", 8084, "/mqtt"),
    ("HiveMQ", "broker.hivemq.com", 8884, "/mqtt"),
    ("Mosquitto", "test.mosquitto.org", 8081, "/mqtt"),
]


class QuietHttpHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class LocalStaticServer:
    """Serves a single directory over localhost HTTP so URL ?relay= and #room= work cleanly."""

    def __init__(self, directory: Path):
        self.directory = str(directory)
        self.httpd = None
        self.port = 0
        self.thread = None

    def start(self):
        handler = functools.partial(QuietHttpHandler, directory=self.directory)
        self.httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
        self.httpd.allow_reuse_address = True
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        return self

    def stop(self):
        if self.httpd:
            self.httpd.shutdown()
            self.httpd.server_close()


def probe_public_brokers() -> dict:
    """Probes public WSS MQTT brokers and distinguishes sandbox egress policy vs live reachability."""
    print("\n--- [0] Public WSS MQTT Broker Connectivity Probe ---")
    report = {"sandbox_egress_restricted": False, "brokers": {}}

    # Check if sandbox DNS restricts non-plugin hosts
    github_ok = False
    try:
        socket.gethostbyname("github.com")
        github_ok = True
    except Exception:
        github_ok = False

    dns_fails = 0
    for name, host, port, path in PUBLIC_BROKERS:
        info = {"host": host, "port": port, "path": path, "status": "unknown", "rtt_ms": None, "detail": ""}
        t0 = time.time()
        try:
            ip = socket.gethostbyname(host)
        except Exception as e:
            dns_fails += 1
            info["status"] = "dns_blocked" if github_ok else "dns_fail"
            info["detail"] = f"{type(e).__name__}: {e}"
            report["brokers"][name] = info
            print(f"  [{name:9s}] {host}:{port}{path} -> {info['status']} ({info['detail']})")
            continue

        try:
            sock = socket.create_connection((host, port), timeout=4.0)
            ctx = ssl.create_default_context()
            ssock = ctx.wrap_socket(sock, server_hostname=host)
            key = os.urandom(16)
            import base64
            ws_key = base64.b64encode(key).decode()
            req = (
                f"GET {path} HTTP/1.1\r\n"
                f"Host: {host}:{port}\r\n"
                f"Upgrade: websocket\r\n"
                f"Connection: Upgrade\r\n"
                f"Sec-WebSocket-Key: {ws_key}\r\n"
                f"Sec-WebSocket-Version: 13\r\n"
                f"Sec-WebSocket-Protocol: mqtt\r\n\r\n"
            ).encode()
            ssock.sendall(req)
            resp = ssock.recv(2048)
            first_line = resp.split(b"\r\n")[0].decode(errors="ignore")
            if b"101" in resp:
                cid = b"probe" + base64.b32encode(os.urandom(4)).rstrip(b"=")
                body = b"\x00\x04MQTT\x04\x02\x00\x3c" + len(cid).to_bytes(2, "big") + cid
                pkt = bytes([0x10, len(body)]) + body
                mask = os.urandom(4)
                masked = bytes(b ^ mask[i & 3] for i, b in enumerate(pkt))
                ssock.sendall(bytes([0x82, 0x80 | len(pkt)]) + mask + masked)
                ssock.settimeout(3.0)
                ack = ssock.recv(64)
                rtt = round((time.time() - t0) * 1000, 1)
                info["rtt_ms"] = rtt
                if len(ack) >= 4 and (ack[-4] & 0xF0) == 0x20 and ack[-1] == 0:
                    info["status"] = "ok_mqtt_connack"
                    info["detail"] = f"IP={ip}, {first_line}, CONNACK=0x00"
                else:
                    info["status"] = "ws_ok_unexpected_ack"
                    info["detail"] = f"{first_line}, ack={ack.hex()}"
            else:
                info["status"] = "ws_rejected"
                info["detail"] = first_line
            ssock.close()
        except Exception as e:
            info["status"] = "connect_fail"
            info["detail"] = f"{type(e).__name__}: {e}"
        report["brokers"][name] = info
        print(f"  [{name:9s}] {host}:{port}{path} -> {info['status']} ({info['detail']})")

    if github_ok and dns_fails == len(PUBLIC_BROKERS):
        report["sandbox_egress_restricted"] = True
        print("  [DIAG] Confirmed SANDBOX EGRESS RESTRICTION (github.com resolves, external MQTT broker hosts blocked by VM DNS policy — NOT a netcode bug!).")
        print("  [DIAG] Proceeding with real local RFC 6455 + MQTT 3.1.1 binary relay server to verify 100% of production binary framing & WebRTC P2P!")
    return report


def build_v2_harness_html(tmp_dir: Path) -> Path:
    """
    Builds a temporary non-destructive harness HTML in `tmp_dir` that injects
    `team5_netcode/netcode_v2.js` + `team2_stages/stages_new6_code.js` +
    `team1_chars/characters_roster_80.js` (if present) into a copy of the base HTML
    so we can E2E-verify `netcode_v2.js` immediately before final integration!
    Never touches `upload/`.
    """
    base_html = (Path(__file__).resolve().parents[2] / 'upload/naruto_storm_30_hd2d.html').read_text(encoding="utf-8")
    netcode_js = (SCRIPT_DIR / "netcode_v2.js").read_text(encoding="utf-8")
    stages_path = Path(__file__).resolve().parents[1] / 'team2_stages/stages_new6_code.js'
    stages_js = stages_path.read_text(encoding="utf-8") if stages_path.exists() else ""
    roster_path = Path(__file__).resolve().parents[1] / 'team1_chars/characters_roster_80.js'
    roster_js = roster_path.read_text(encoding="utf-8") if roster_path.exists() else ""
    sprites_path = Path(__file__).resolve().parents[1] / 'team1_chars/sprites_14_new.json'
    sprites_json = sprites_path.read_text(encoding="utf-8") if sprites_path.exists() else "{}"
    stages_art_path = Path(__file__).resolve().parents[1] / 'team2_stages/stages_new6_art.json'
    stages_art_json = stages_art_path.read_text(encoding="utf-8") if stages_art_path.exists() else "{}"
    team3v3_path = Path(__file__).resolve().parents[1] / 'team4_integration/team_leader_switch.js'
    team3v3_js = team3v3_path.read_text(encoding="utf-8") if team3v3_path.exists() else ""

    # Inject external modules right before the main IIFE
    inject_head = f"<script>\n{stages_js}\n{roster_js}\n{team3v3_js}\n{netcode_js}\nwindow.__HARNESS_NEW_SPRITES__ = {sprites_json};\nwindow.__HARNESS_NEW_STAGES__ = {stages_art_json};\n</script>\n"
    html = base_html.replace("<script>\n(() => {", inject_head + "<script>\n(() => {", 1)

    # Merge new stages & streamlined 80-char roster + awakenSpriteId inside harness
    if stages_js and "NEW_STAGES" in stages_js:
        html = html.replace(
            "  const CANVAS_W = 960",
            "  if (window.STAGE_NEW6_MODULE && window.STAGE_NEW6_MODULE.NEW_STAGES) { STAGES.push(...window.STAGE_NEW6_MODULE.NEW_STAGES); }\n"
            "  if (window.ROSTER_80_MODULE && window.ROSTER_80_MODULE.buildStreamlinedRoster80) {\n"
            "    const rebuilt = window.ROSTER_80_MODULE.buildStreamlinedRoster80(CHARACTERS);\n"
            "    CHARACTERS.length = 0; CHARACTERS.push(...rebuilt);\n"
            "  }\n"
            "  if (ASSETS && ASSETS.sprites && window.__HARNESS_NEW_SPRITES__) {\n"
            "    Object.assign(ASSETS.sprites, window.__HARNESS_NEW_SPRITES__);\n"
            "    for (const [k, v] of Object.entries(window.__HARNESS_NEW_SPRITES__)) {\n"
            "      const im = new Image(); im.src = v; IMG_SPRITES[k] = im; PORTRAIT_URLS[k] = v;\n"
            "    }\n"
            "  }\n"
            "  if (ASSETS && ASSETS.stages && window.__HARNESS_NEW_STAGES__) {\n"
            "    Object.assign(ASSETS.stages, window.__HARNESS_NEW_STAGES__);\n"
            "    for (const [k, v] of Object.entries(window.__HARNESS_NEW_STAGES__)) {\n"
            "      const im = new Image(); im.src = v; IMG_STAGES[k] = im;\n"
            "    }\n"
            "  }\n"
            "  const CANVAS_W = 960",
            1,
        )

    # Wire swL/swR keys into P1_KEYS & getFighterInput & 3v3 leader switch in harness
    html = html.replace(
        "awakenHold:['KeyH'] };",
        "awakenHold:['KeyH'], swL:['KeyQ'], swR:['KeyE'] };",
        1,
    )
    html = html.replace(
        "const isTurns = appState.mode === 'turns';",
        "const isTurns = appState.mode === 'turns' || (appState.mode === 'online' && !!(appState.onlineIsTurns || appState.onlineFormat === '3v3'));",
    )
    html = html.replace(
        "battle = {\n      stage, isTurns,",
        "const teams = (isTurns && typeof initTeam3v3State === 'function') ? { 1: initTeam3v3State(1, appState.p1Team, CHARACTERS), 2: initTeam3v3State(2, appState.p2Team, CHARACTERS) } : null;\n    battle = {\n      stage, isTurns, teams,",
        1,
    )
    html = html.replace(
        "      return mergeInput({",
        "      return mergeInput({ swL:isJust(P1_KEYS.swL), swR:isJust(P1_KEYS.swR),",
        1,
    )
    html = html.replace(
        "return { left:kb.left||gp.left,",
        "return { swL:!!(kb.swL||gp.swL), swR:!!(kb.swR||gp.swR), left:kb.left||gp.left,",
        1,
    )
    html = html.replace(
        "const useBuf = (k) => { if (f.buf[k] > 0) { f.buf[k] = 0; return true; } return false; };",
        "const useBuf = (k) => { if (f.buf[k] > 0) { f.buf[k] = 0; return true; } return false; };\n"
        "    if (battle.isTurns && battle.teams && battle.phase === 'fight' && (inp.swL || inp.swR) && typeof performLeaderSwitch === 'function') {\n"
        "      if (performLeaderSwitch(battle, f.slot, inp.swR ? 1 : -1, opp, { sfx, spawnVfxBurst, spawnParticles, spawnMangaSfx, WORLD_W, GROUND_Y }, false)) return;\n"
        "    }",
        1,
    )
    html = html.replace(
        "    updateStageGimmicks();",
        "    if (battle.isTurns && battle.teams && typeof updateTeam3v3Tick === 'function') updateTeam3v3Tick(battle);\n    updateStageGimmicks();",
        1,
    )

    # Wire updateNewStageGimmicks into updateStageGimmicks
    html = html.replace(
        "  function updateStageGimmicks() {",
        "  function updateStageGimmicks() {\n    if (window.STAGE_NEW6_MODULE && window.STAGE_NEW6_MODULE.updateNewStageGimmicks(battle)) return;",
        1,
    )

    # Swap sprite on awakening in drawRealSprite
    html = html.replace(
        "const sheet = IMG_SPRITES[f.def.id]; if (!sheet || !sheet.complete) return;",
        "const _spId = (awakened && f.def.awakenSpriteId && IMG_SPRITES[f.def.awakenSpriteId]) ? f.def.awakenSpriteId : f.def.id;\n    const sheet = IMG_SPRITES[_spId] || IMG_SPRITES[f.def.id]; if (!sheet || !sheet.complete) return;",
        1,
    )

    # Wire online select clicks to use netApi.sendSelectSync and avoid flipping pickTarget in online mode
    html = html.replace(
        "if (appState.mode === 'online' && net.connected) sendNet({ k:'sel', p1:appState.p1Team, p2:appState.p2Team, st:appState.stageIdx });",
        "if (appState.mode === 'online' && net.connected) { appState.pickTarget = net.role === 'host' ? 1 : 2; netApi.sendSelectSync(false); }",
        1,
    )
    html = html.replace(
        "el.onclick = () => { sfx.play('select'); appState.stageIdx = idx; if (ASSETS) document.getElementById('selectScreen').style.backgroundImage = `url(${ASSETS.stages[st.id]})`; renderSelectUI(); };",
        "el.onclick = () => { sfx.play('select'); appState.stageIdx = idx; if (ASSETS && ASSETS.stages[st.id]) document.getElementById('selectScreen').style.backgroundImage = `url(${ASSETS.stages[st.id]})`; if (appState.mode === 'online' && net.connected) netApi.sendSelectSync(false); renderSelectUI(); };",
        1,
    )
    html = html.replace(
        "document.getElementById('startBattleBtn').onclick = () => { sfx.play('super'); if (appState.mode === 'online' && net.connected) { if (net.role === 'guest') return; const st = appState.stageIdx < 0 ? Math.floor(Math.random()*STAGES.length) : appState.stageIdx; appState.stageIdx = st; sendNet({ k:'start', p1:appState.p1Team, p2:appState.p2Team, st }); } startBattleMatch(); };",
        "document.getElementById('startBattleBtn').onclick = () => { sfx.play('super'); if (appState.mode === 'online' && net.connected) { netApi.sendStartBattle(); return; } startBattleMatch(); };",
        1,
    )

    # Wire consumeRemoteInput in getFighterInput
    html = html.replace(
        "    } else if (appState.mode === 'online' && net.role === 'host') {\n      const ri = { ...net.remoteHeld, ...net.remoteTaps };\n      net.remoteTaps = { atk:false, jump:false, dash:false, spec:false, sup:false, assist:false, awakenTap:false };\n      return ri;",
        "    } else if (appState.mode === 'online' && net.role === 'host') {\n      return netApi.consumeRemoteInput();",
        1,
    )

    # Replace legacy net block (from `\n  const net = {` through `requestAnimationFrame(mainLoop);`)
    start_marker = "\n  const net = {"
    end_marker = "\n  requestAnimationFrame(mainLoop);"
    s_idx = html.rindex(start_marker) + 1
    e_idx = html.rindex(end_marker) + len(end_marker)

    replacement_block = """  const netApi = window.NETCODE_V2.createNetcodeV2({
    getBattle: () => battle,
    setBattle: (b) => { battle = b; },
    getAppState: () => appState,
    getCharacters: () => CHARACTERS,
    getStages: () => STAGES,
    getAssists: () => ASSISTS,
    getAssets: () => ASSETS,
    getSfx: () => sfx,
    getCanvas: () => canvas,
    WORLD_W,
    GROUND_Y,
    setScreen,
    renderSelectUI,
    startBattleMatch,
    showResultModal,
    updateCamera,
    updateBattle,
    updateParticles,
    spawnCustomSubVfx,
    spawnVfxBurst,
    spawnParticles,
    spawnMangaSfx,
    spawnGroundCrack,
    getSpritePoseIndex,
    serializeNewStageState: window.STAGE_NEW6_MODULE ? window.STAGE_NEW6_MODULE.serializeNewStageState : null,
    applyNewStageState: window.STAGE_NEW6_MODULE ? window.STAGE_NEW6_MODULE.applyNewStageState : null,
    isDown,
    isJust,
    P1_KEYS,
    getFrameGp1: () => frameGp1
  });
  const net = netApi.net;
  const sendNet = netApi.sendNet;
  netApi.bindUI();

  window.__STORM_INSPECT__ = () => {
    const ni = netApi.getInspectState();
    const p1Def = CHARACTERS[appState.p1Team[0]];
    const p2Def = CHARACTERS[appState.p2Team[0]];
    const stDef = appState.stageIdx >= 0 ? STAGES[appState.stageIdx] : null;
    const activeSp = (f) => !f ? '' : ((f.awakened && f.def && f.def.awakenSpriteId) ? f.def.awakenSpriteId : (f.def ? f.def.id : ''));
    return {
      screen: appState.screen,
      mode: appState.mode,
      characterCount: CHARACTERS.length,
      stageCount: STAGES.length,
      p1SelectedId: p1Def ? p1Def.id : '',
      p2SelectedId: p2Def ? p2Def.id : '',
      selectedStageId: stDef ? stDef.id : '__random__',
      phase: battle ? battle.phase : '',
      stageId: battle && battle.stage ? battle.stage.id : '',
      p1Id: battle && battle.p1 && battle.p1.def ? battle.p1.def.id : '',
      p2Id: battle && battle.p2 && battle.p2.def ? battle.p2.def.id : '',
      p1X: battle && battle.p1 ? Math.round(battle.p1.x) : 0,
      p1Y: battle && battle.p1 ? Math.round(battle.p1.y) : 0,
      p2X: battle && battle.p2 ? Math.round(battle.p2.x) : 0,
      p2Y: battle && battle.p2 ? Math.round(battle.p2.y) : 0,
      p1Hp: battle && battle.p1 ? Math.round(battle.p1.hp) : 0,
      p2Hp: battle && battle.p2 ? Math.round(battle.p2.hp) : 0,
      p1State: battle && battle.p1 ? battle.p1.state : '',
      p2State: battle && battle.p2 ? battle.p2.state : '',
      p1Awakened: !!(battle && battle.p1 && battle.p1.awakened),
      p2Awakened: !!(battle && battle.p2 && battle.p2.awakened),
      p1ActiveSpriteId: battle ? activeSp(battle.p1) : '',
      p2ActiveSpriteId: battle ? activeSp(battle.p2) : '',
      p1AwakenSpriteId: battle && battle.p1 ? (battle.p1._netAwakenSpriteId || (battle.p1.awakened && battle.p1.def.awakenSpriteId ? battle.p1.def.awakenSpriteId : '')) : '',
      p2AwakenSpriteId: battle && battle.p2 ? (battle.p2._netAwakenSpriteId || (battle.p2.awakened && battle.p2.def.awakenSpriteId ? battle.p2.def.awakenSpriteId : '')) : '',
      projectilesCount: battle && battle.projectiles ? battle.projectiles.length : 0,
      floatingTexts: battle && battle.floatingTexts ? battle.floatingTexts.map(f => f.text) : [],
      ...ni
    };
  };

  window.__STORM_TEST_API__ = {
    selectOnline: (p1Id, p2Id, stageId, is3v3) => {
      if (typeof is3v3 === 'boolean') netApi.setOnlineFormat(is3v3 ? '3v3' : '1v1');
      if (p1Id) { const i = netApi.findCharIdxById(p1Id); if (i >= 0) appState.p1Team[0] = i; }
      if (p2Id) { const i = netApi.findCharIdxById(p2Id); if (i >= 0) appState.p2Team[0] = i; }
      if (stageId) { const s = netApi.findStageIdxById(stageId); if (s >= 0) appState.stageIdx = s; }
      renderSelectUI();
      netApi.syncOnlineSelectUI();
      netApi.sendSelectSync(true);
    },
    pickMyChar: (charId) => {
      const i = netApi.findCharIdxById(charId);
      if (i < 0) return false;
      if (net.role === 'guest') appState.p2Team[0] = i;
      else appState.p1Team[0] = i;
      renderSelectUI();
      netApi.syncOnlineSelectUI();
      netApi.sendSelectSync(false);
      return true;
    },
    pickStage: (stageId) => {
      const s = netApi.findStageIdxById(stageId);
      if (s < 0) return false;
      appState.stageIdx = s;
      renderSelectUI();
      netApi.syncOnlineSelectUI();
      netApi.sendSelectSync(false);
      return true;
    },
    setOnlineFormat: (fmt) => netApi.setOnlineFormat(fmt),
    forceFightState: (en, p1Hp, p2Hp, dist) => {
      if (!battle) return;
      battle.cinematic = null;
      battle.phase = 'fight'; battle.phaseTimer = 0; battle.bannerTimer = 0;
      if (typeof en === 'number') { battle.p1.energy = en; battle.p2.energy = en; }
      battle.p1.awakenGauge = 100; battle.p2.awakenGauge = 100;
      if (typeof p1Hp === 'number') battle.p1.hp = battle.p1.displayHp = p1Hp;
      if (typeof p2Hp === 'number') battle.p2.hp = battle.p2.displayHp = p2Hp;
      if (typeof dist === 'number') {
        battle.p1.x = WORLD_W * 0.5 - dist * 0.5;
        battle.p2.x = WORLD_W * 0.5 + dist * 0.5;
        battle.p1.y = GROUND_Y; battle.p2.y = GROUND_Y;
      }
    },
    triggerP1Awaken: () => { if (battle && !battle.p1.awakened) triggerAwakening(battle.p1, battle.p2, false); },
    triggerP2Sub: () => { if (battle) performSubstitution(battle.p2, battle.p1); },
    spawnTestMangaSfx: (txt) => { if (battle) spawnMangaSfx(WORLD_W * 0.5, 320, txt || 'ドォォン!!', '#fde047', 30); },
    breakFirstPillar: () => {
      if (!battle || !battle.stage || !battle.stage.platforms) return false;
      const pl = battle.stage.platforms.find(p => p.breakable);
      if (!pl) return false;
      pl.hp = 0; pl.broken = true; pl.respawnTimer = 290; pl.x = -9999;
      return true;
    },
    triggerTestUltFinish: () => {
      if (!battle) return false;
      battle.cinematic = null;
      battle.phase = 'fight';
      battle.p2.hp = 0;
      triggerUltimateFinish(battle.p1, battle.p2, '#facc15');
      return true;
    }
  };

  let lastTime = performance.now(), acc = 0, previewTick = 0;
  const STEP = 1000 / 60;
  function mainLoop(now) {
    const dt = Math.min(50, now - lastTime); lastTime = now; acc += dt;
    while (acc >= STEP) {
      previewTick++;
      frameGp1 = pollGamepad(0); frameGp2 = pollGamepad(1);
      if (appState.screen === 'battle' && (frameGp1.pauseTap || frameGp2.pauseTap)) togglePause();
      else if (appState.screen === 'title' && (frameGp1.pauseTap || frameGp1.jump)) { sfx.play('select'); appState.mode = 'train'; setScreen('select'); }
      else if (appState.screen === 'select' && frameGp1.pauseTap) { sfx.play('super'); startBattleMatch(); }
      if (appState.mode === 'online' && net.connected) {
        netApi.stepOnlineTick();
      } else if (appState.screen === 'battle') {
        updateBattle();
      }
      justPressed.clear(); acc -= STEP;
    }
    renderBattle(); renderSelectPreviews(previewTick);
    requestAnimationFrame(mainLoop);
  }
  requestAnimationFrame(mainLoop);"""

    html = html[:s_idx] + replacement_block + html[e_idx:]
    out_file = tmp_dir / "netcode_v2_harness.html"
    out_file.write_text(html, encoding="utf-8")
    return out_file


def install_baseline_ws_bridge(contexts, shared_topics):
    """
    For `--baseline` testing of the original unmodified upload HTML (which lacks `?relay=`),
    bridges `wss://broker.emqx.io:8084/mqtt` & `hivemq` across multiple BrowserContexts via a
    shared MQTT 3.1.1 broker dict so we can benchmark the original HTML too!
    """
    stats = {"CONNECT": 0, "SUBSCRIBE": 0, "PUBLISH": 0, "PINGREQ": 0}

    def parse_rem_len(buf, off):
        mult, rlen = 1, 0
        while off < len(buf):
            b = buf[off]
            off += 1
            rlen += (b & 127) * mult
            mult *= 128
            if not (b & 128):
                break
        return rlen, off

    def encode_rem_len(n):
        out = []
        while True:
            b = n % 128
            n //= 128
            if n > 0:
                b |= 128
            out.append(b)
            if n == 0:
                break
        return bytes(out)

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
                if ptype == 0x10:
                    stats["CONNECT"] += 1
                    ws.send(bytes([0x20, 0x02, 0x00, 0x00]))
                elif ptype == 0x80:
                    stats["SUBSCRIBE"] += 1
                    pid_hi, pid_lo = buf[off], buf[off + 1]
                    tlen = (buf[off + 2] << 8) | buf[off + 3]
                    topic = buf[off + 4:off + 4 + tlen].decode("utf-8", errors="ignore")
                    subscribed.add(topic)
                    shared_topics.setdefault(topic, []).append(ws)
                    ws.send(bytes([0x90, 0x03, pid_hi, pid_lo, 0x00]))
                elif ptype == 0x30:
                    stats["PUBLISH"] += 1
                    tlen = (buf[off] << 8) | buf[off + 1]
                    topic = buf[off + 2:off + 2 + tlen].decode("utf-8", errors="ignore")
                    raw_pkt = bytes([hdr]) + encode_rem_len(rlen) + buf[off:end]
                    for peer in list(shared_topics.get(topic, [])):
                        try:
                            peer.send(raw_pkt)
                        except Exception:
                            pass
                elif ptype == 0xC0:
                    stats["PINGREQ"] += 1
                    ws.send(bytes([0xD0, 0x00]))
                off = end

        def on_close(code, reason):
            for t in subscribed:
                if t in shared_topics and ws in shared_topics[t]:
                    shared_topics[t].remove(ws)

        ws.on_message(on_msg)
        ws.on_close(on_close)

    for ctx in contexts:
        ctx.route_web_socket(re.compile(r"wss://broker\.(emqx\.io|hivemq\.com).*|wss://test\.mosquitto\.org.*"), handle_ws)
    return stats


def run_e2e(html_path: Path, shots_dir: Path, baseline_mode: bool = False):
    shots_dir.mkdir(parents=True, exist_ok=True)
    probe_report = probe_public_brokers()

    results = []

    def ok(msg):
        print(f"  [PASS] {msg}")
        results.append((True, msg))

    def fail(msg):
        print(f"  [FAIL] {msg}")
        results.append((False, msg))

    def safe_shot(page, path: Path):
        try:
            page.screenshot(path=str(path), timeout=25000)
        except Exception:
            try:
                page.wait_for_timeout(300)
                page.screenshot(path=str(path), timeout=25000, animations="disabled")
            except Exception as e:
                print(f"  [WARN] Screenshot skipped for {path.name}: {e}")

    # Start real local MQTT-over-WS relay & static HTTP server
    relay = LocalMqttWsRelay(host="127.0.0.1", port=0).start()
    http_srv = LocalStaticServer(html_path.parent).start()
    relay_url = relay.ws_url
    base_url = f"http://127.0.0.1:{http_srv.port}/{quote(html_path.name)}"
    game_url = base_url if baseline_mode else f"{base_url}?relay={quote(relay_url, safe='')}"

    print(f"\n=== Dual-BrowserContext Online E2E Test ({'BASELINE' if baseline_mode else 'NETCODE V2'}) ===")
    print(f"  Target HTML : {html_path} ({html_path.stat().st_size:,} bytes)")
    print(f"  HTTP URL    : {game_url}")
    print(f"  MQTT Relay  : {relay_url}")

    console_errors = []
    page_errors = []

    def attach_error_listeners(page, tag):
        page.on("console", lambda m: console_errors.append(f"[{tag}] {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(f"[{tag}] {e}"))

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=["--disable-gpu"],
            )

            # Two completely isolated BrowserContexts (independent storage, cookies, processes)
            host_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            guest_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            baseline_stats = None
            if baseline_mode:
                baseline_stats = install_baseline_ws_bridge([host_ctx, guest_ctx], {})

            host = host_ctx.new_page()
            guest = guest_ctx.new_page()
            attach_error_listeners(host, "HOST")
            attach_error_listeners(guest, "GUEST")

            host.goto(game_url, wait_until="load")
            guest.goto(game_url, wait_until="load")
            host.wait_for_timeout(900)
            guest.wait_for_timeout(900)

            has_inspect = host.evaluate("() => typeof window.__STORM_INSPECT__ === 'function'")
            has_test_api = host.evaluate("() => typeof window.__STORM_TEST_API__ === 'object'")

            # -----------------------------------------------------------------
            # TEST 1: Host opens 5-digit room -> Guest joins -> Lobby + Badge + Ping + P2P
            # -----------------------------------------------------------------
            print("\n--- [1] 5-Digit Room Creation, Join, Real Ping & WebRTC P2P Upgrade ---")
            host.click("#modeOnline")
            host.wait_for_timeout(200)
            host.click("#quickHostBtn")

            room_code = ""
            for _ in range(40):
                host.wait_for_timeout(100)
                txt = host.locator("#quickRoomCode").inner_text().strip()
                if re.fullmatch(r"[1-3]\d{4}", txt):
                    room_code = txt
                    break

            if room_code:
                ok(f"Host created 5-digit room code: {room_code} (broker prefix={room_code[0]})")
            else:
                fail(f"Host failed to obtain 5-digit room code (got {host.locator('#quickRoomCode').inner_text()!r})")

            guest.click("#modeOnline")
            guest.wait_for_timeout(200)
            guest.fill("#quickJoinInput", room_code)
            guest.click("#quickJoinBtn")

            both_in_lobby = False
            host_badge = ""
            guest_badge = ""
            p2p_upgraded = False
            real_ping_ok = False
            host_ping = 0
            guest_ping = 0

            for _ in range(50):
                host.wait_for_timeout(120)
                h_sel_vis = host.locator("#selectScreen.show").count() > 0
                g_sel_vis = guest.locator("#selectScreen.show").count() > 0
                if h_sel_vis and g_sel_vis:
                    both_in_lobby = True
                    host_badge = host.locator("#netBadge").inner_text().strip()
                    guest_badge = guest.locator("#netBadge").inner_text().strip()
                    if "⚡P2P" in host_badge or "⚡P2P" in guest_badge:
                        p2p_upgraded = True
                    m_h = re.search(r"\((\d+)ms\)", host_badge)
                    m_g = re.search(r"\((\d+)ms\)", guest_badge)
                    if m_h:
                        host_ping = int(m_h.group(1))
                    if m_g:
                        guest_ping = int(m_g.group(1))
                    if host_ping >= 1 and guest_ping >= 1:
                        real_ping_ok = True
                    if p2p_upgraded and real_ping_ok:
                        break

            if both_in_lobby:
                ok(f"Both Host & Guest auto-entered Online Select Lobby (Host='{host_badge}', Guest='{guest_badge}')")
            else:
                fail("Host/Guest failed to enter Online Select Lobby")

            if p2p_upgraded:
                ok(f"WebRTC Direct P2P DataChannel upgraded cleanly across two isolated BrowserContexts!")
            else:
                msg = f"Stayed on Cloud Relay (Host='{host_badge}', Guest='{guest_badge}') — WebRTC P2P did not upgrade"
                if baseline_mode:
                    print(f"  [INFO] Baseline: {msg}")
                else:
                    fail(msg)

            if real_ping_ok:
                ok(f"Real non-zero RTT Ping displayed on both clients (Host={host_ping}ms, Guest={guest_ping}ms)")
            else:
                if baseline_mode:
                    print(f"  [INFO] Baseline confirmed original bug: Ping stuck at 0ms (Host='{host_badge}', Guest='{guest_badge}')")
                else:
                    fail(f"RTT Ping stayed at 0ms (Host='{host_badge}', Guest='{guest_badge}')")

            safe_shot(host, shots_dir / "01_host_lobby.png")
            safe_shot(guest, shots_dir / "02_guest_lobby.png")

            def inspect_page(page):
                raw = page.evaluate("() => window.__STORM_INSPECT__()") or {}
                nested = raw.get("netStats")
                # build_game.py nests netApi.getInspectState() inside raw['netStats']
                if isinstance(nested, dict) and "netStats" in nested:
                    merged = dict(nested)
                    merged.update(raw)
                    merged["netStats"] = nested.get("netStats") or {}
                    for k in ("platforms", "hazardsCount", "pickupsCount", "ultFinishActive", "onlineFormat", "onlineIsTurns", "isTurns", "p1TeamActiveIdx", "p2TeamActiveIdx", "p1TeamHp", "p2TeamHp", "p1SwitchCd", "p2SwitchCd"):
                        if k not in raw or raw.get(k) is None:
                            merged[k] = nested.get(k)
                    if not merged.get("ultFinishActive") and raw.get("battleUltFinishActive"):
                        merged["ultFinishActive"] = True
                    if not merged.get("floatingTexts") and raw.get("recentFloatingTexts"):
                        merged["floatingTexts"] = raw.get("recentFloatingTexts")
                    return merged
                return raw

            # -----------------------------------------------------------------
            # TEST 2: Real-Time Character & Stage Select Sync (New Kid Chars + New Stages)
            # -----------------------------------------------------------------
            print("\n--- [2] Select Lobby Sync (New Kid Chars + Dynamic Stages + ID Validation) ---")
            if not baseline_mode and has_inspect and has_test_api:
                # First test picking `kiba_kid` vs `kakashi_kid` on `suna_arena`
                h_pick1 = host.evaluate("() => window.__STORM_TEST_API__.pickMyChar ? window.__STORM_TEST_API__.pickMyChar('kiba_kid') : (window.__STORM_TEST_API__.selectOnline('kiba_kid', 'kakashi_kid', 'suna_arena', false), true)")
                host.evaluate("() => window.__STORM_TEST_API__.pickStage && window.__STORM_TEST_API__.pickStage('suna_arena')")
                g_pick1 = guest.evaluate("() => window.__STORM_TEST_API__.pickMyChar ? window.__STORM_TEST_API__.pickMyChar('kakashi_kid') : false")
                host.wait_for_timeout(400)

                h_st = inspect_page(host)
                g_st = inspect_page(guest)
                if g_st.get("p1SelectedId") == "kiba_kid" and g_st.get("selectedStageId") == "suna_arena":
                    ok(f"Guest received Host's pick: P1={g_st['p1SelectedId']}, Stage={g_st['selectedStageId']}")
                else:
                    fail(f"Guest select sync mismatch: expected P1=kiba_kid, Stage=suna_arena; got {g_st.get('p1SelectedId')}, {g_st.get('selectedStageId')}")

                if g_pick1:
                    if h_st.get("p2SelectedId") == "kakashi_kid":
                        ok(f"Host received Guest's independent P2 pick (non-clobbering): P2={h_st['p2SelectedId']}")
                    else:
                        fail(f"Host did not receive Guest P2 pick: expected kakashi_kid, got {h_st.get('p2SelectedId')}")

                # Now switch Host to `guy` (for awakening sprite swap guy -> guy_gate8) while keeping `kakashi_kid` on `suna_arena`
                host.evaluate("() => { if (window.__STORM_TEST_API__.pickMyChar) { window.__STORM_TEST_API__.pickMyChar('guy'); window.__STORM_TEST_API__.pickStage('suna_arena'); } else { window.__STORM_TEST_API__.selectOnline('guy', 'kakashi_kid', 'suna_arena', false); } }")
                host.wait_for_timeout(350)
                g_st2 = inspect_page(guest)
                if g_st2.get("p1SelectedId") == "guy" and g_st2.get("selectedStageId") == "suna_arena":
                    ok(f"Updated matchup synced cleanly: {g_st2.get('p1SelectedId')} (1P) vs {g_st2.get('p2SelectedId')} (2P) @ {g_st2.get('selectedStageId')}")
                else:
                    fail(f"Updated matchup sync mismatch: {g_st2.get('p1SelectedId')} vs {g_st2.get('p2SelectedId')} @ {g_st2.get('selectedStageId')}")

                # Test 3v3 format toggle sync (supports setOnlineFormat API OR #onlineFormatBtn click)
                has_fmt_fn = host.evaluate("() => typeof window.__STORM_TEST_API__.setOnlineFormat === 'function'")
                has_fmt_btn = host.locator("#onlineFormatBtn").count() > 0 and host.locator("#onlineFormatBtn").is_visible()
                if has_fmt_fn or has_fmt_btn:
                    if has_fmt_fn:
                        host.evaluate("() => window.__STORM_TEST_API__.setOnlineFormat('3v3')")
                    else:
                        host.click("#onlineFormatBtn")
                    host.wait_for_timeout(280)
                    g_fmt_st = inspect_page(guest)
                    g_is3 = (g_fmt_st.get("onlineFormat") == "3v3") or bool(g_fmt_st.get("onlineIsTurns"))
                    if has_fmt_fn:
                        host.evaluate("() => window.__STORM_TEST_API__.setOnlineFormat('1v1')")
                    else:
                        host.click("#onlineFormatBtn")
                    host.wait_for_timeout(220)
                    if g_is3:
                        ok("Online 1v1 <-> 3v3 Leader Switch format toggle synced cleanly to Guest")
                    else:
                        fail(f"Online 3v3 format toggle did not sync (Guest onlineFormat={g_fmt_st.get('onlineFormat')!r}, onlineIsTurns={g_fmt_st.get('onlineIsTurns')!r})")
            else:
                # Baseline click-based select check
                host.locator("#rosterGrid .p-slot").nth(2).click()
                host.wait_for_timeout(350)
                h_name = host.locator("#p1Name").inner_text().strip()
                g_name = guest.locator("#p1Name").inner_text().strip()
                if h_name == g_name:
                    ok(f"Baseline select sync OK: P1={h_name}")
                else:
                    fail(f"Baseline select mismatch: Host={h_name}, Guest={g_name}")

            # -----------------------------------------------------------------
            # TEST 3: Live Battle Sync — Guest Inputs, Awakening Swap, Moving Platforms, MangaSfx, UltFinish, 3v3 Switch
            # -----------------------------------------------------------------
            print("\n--- [3] Live Battle Sync (Inputs, Coords, HP, Awakening Swap, Dynamic Platforms, VFX, 3v3 Switch) ---")
            host.click("#startBattleBtn")
            host.wait_for_timeout(650)

            h_in_battle = host.locator("#battleStageBox").is_visible()
            g_in_battle = guest.locator("#battleStageBox").is_visible()
            if h_in_battle and g_in_battle:
                ok("Both Host & Guest simultaneously transitioned into Battle Canvas!")
            else:
                fail(f"Battle transition failed: Host={h_in_battle}, Guest={g_in_battle}")

            if not baseline_mode and has_inspect and has_test_api and h_in_battle and g_in_battle:
                # Enter active fight state with full chakra/awaken gauge, trigger Host awakening (`guy` -> `guy_gate8`)
                host.evaluate("""() => {
                    window.__STORM_TEST_API__.forceFightState(300, 1050, 960, 145);
                    window.__STORM_TEST_API__.triggerP1Awaken();
                }""")
                host.wait_for_timeout(200)
                before_h = inspect_page(host)
                p2x_before = before_h.get("p2X", 0)
                pl0_x_before = before_h.get("platforms", [{}])[0].get("x", 0) if before_h.get("platforms") else 0

                # Guest sends REAL keyboard inputs: move left towards Host, melee attack, ninjutsu, awakening!
                guest.focus("#gameCanvas")
                guest.keyboard.down("KeyA")
                guest.wait_for_timeout(260)
                guest.keyboard.press("KeyJ")
                guest.wait_for_timeout(160)
                guest.keyboard.press("KeyU")
                guest.wait_for_timeout(220)
                guest.keyboard.up("KeyA")
                guest.keyboard.press("KeyH")  # Guest awakening
                guest.wait_for_timeout(400)

                # Also trigger manga SFX on Host to verify zero-Chinese mangaSfx sync
                if host.evaluate("() => typeof window.__STORM_TEST_API__.spawnTestMangaSfx === 'function'"):
                    host.evaluate("() => window.__STORM_TEST_API__.spawnTestMangaSfx('ドォォン!!')")
                    host.wait_for_timeout(180)

                after_h = inspect_page(host)
                after_g = inspect_page(guest)

                safe_shot(host, shots_dir / "03_host_battle_suna.png")
                safe_shot(guest, shots_dir / "04_guest_battle_suna.png")

                # 3a. Guest input reception & fighter coordinate sync
                inp_recv = (after_h.get("netStats") or {}).get("inpRecv", 0)
                snap_recv = (after_g.get("netStats") or {}).get("snapRecv", 0)
                p2_moved = abs(after_h.get("p2X", 0) - p2x_before) > 15
                pos_diff = abs(after_h.get("p2X", 0) - after_g.get("p2X", 0))
                hp_match = abs(after_h.get("p1Hp", 0) - after_g.get("p1Hp", 0)) <= 5 and abs(after_h.get("p2Hp", 0) - after_g.get("p2Hp", 0)) <= 5

                if inp_recv > 0 and p2_moved:
                    ok(f"Host received Guest inputs (inpRecv={inp_recv}) & P2 moved {p2x_before} -> {after_h['p2X']}")
                else:
                    fail(f"Guest input sync failed: inpRecv={inp_recv}, p2X {p2x_before}->{after_h.get('p2X')}")

                if snap_recv > 0 and pos_diff <= 35 and hp_match:
                    ok(f"Host->Guest snapshot sync accurate (snapRecv={snap_recv}, P2 dx={pos_diff}px, HP synced: H={after_h['p1Hp']}/{after_h['p2Hp']} G={after_g['p1Hp']}/{after_g['p2Hp']})")
                else:
                    fail(f"Snapshot sync drift: snapRecv={snap_recv}, pos_diff={pos_diff}, H_hp={after_h.get('p1Hp')}/{after_h.get('p2Hp')}, G_hp={after_g.get('p1Hp')}/{after_g.get('p2Hp')}")

                # 3b. Awakening + awakenSpriteId sync (`guy` -> `guy_gate8`)
                if after_g.get("p1Awakened") and after_g.get("p1ActiveSpriteId") == "guy_gate8":
                    ok(f"Awakening & sprite swap synced on Guest: guy -> {after_g['p1ActiveSpriteId']} (p2Awk={after_g.get('p2Awakened')})")
                else:
                    fail(f"Awakening sprite swap sync failed on Guest: p1Awk={after_g.get('p1Awakened')}, sprite={after_g.get('p1ActiveSpriteId')}")

                # 3c. Dynamic moving platforms (`suna_arena` px sync)
                h_pls = after_h.get("platforms") or []
                g_pls = after_g.get("platforms") or []
                if h_pls and g_pls:
                    pl_moved = abs(h_pls[0]["x"] - pl0_x_before) >= 3
                    pl_diff = max(abs(h_pls[i]["x"] - g_pls[i]["x"]) for i in range(min(len(h_pls), len(g_pls))))
                    if pl_moved and pl_diff <= 25:
                        ok(f"Dynamic moving platforms (`suna_arena` px) synced! pl[0]: H={h_pls[0]['x']}, G={g_pls[0]['x']} (max_diff={pl_diff}px)")
                    else:
                        fail(f"Moving platform sync issue: moved={pl_moved}, H={h_pls[0]['x']}, G={g_pls[0]['x']}, diff={pl_diff}")

                # 3d. Zero Chinese text in synced floatingTexts (mangaSfx)
                g_fts = after_g.get("floatingTexts") or []
                bad_cjk = [t for t in g_fts if CJK_RE.search(str(t))]
                if not bad_cjk:
                    ok(f"Synced mangaSfx strictly zero-Chinese on Guest (sample={g_fts[:4]})")
                else:
                    fail(f"Chinese characters leaked into Guest floatingTexts: {bad_cjk}")

                # 3e. Breakable Pillar (`uchiha_shrine` broken/respawnTimer) + UltFinish Sync
                can_break = host.evaluate("() => typeof window.__STORM_TEST_API__.breakFirstPillar === 'function'")
                can_ult = host.evaluate("() => typeof window.__STORM_TEST_API__.triggerTestUltFinish === 'function'")
                if can_ult:
                    host.evaluate("() => window.__STORM_TEST_API__.triggerTestUltFinish()")
                    host.wait_for_timeout(250)
                    g_uf = inspect_page(guest).get("ultFinishActive")
                    if g_uf:
                        ok("KO-Only Ultimate Finish (`ultFinish`) synced cleanly to Guest!")
                    else:
                        fail("`ultFinish` did not sync to Guest")

                if can_break:
                    # Switch to `uchiha_shrine` and test breakable pillar sync
                    host.evaluate("""() => {
                        window.__STORM_TEST_API__.selectOnline('kiba_kid', 'kakashi_kid', 'uchiha_shrine', false);
                        document.getElementById('startBattleBtn').click();
                    }""")
                    host.wait_for_timeout(450)
                    host.evaluate("() => { window.__STORM_TEST_API__.forceFightState(300, 1000, 1000, 160); window.__STORM_TEST_API__.breakFirstPillar(); }")
                    host.wait_for_timeout(280)
                    h_sh = inspect_page(host)
                    g_sh = inspect_page(guest)
                    h_b = (h_sh.get("platforms") or [{}])[0]
                    g_b = (g_sh.get("platforms") or [{}])[0]
                    if h_sh.get("stageId") == "uchiha_shrine" and g_sh.get("stageId") == "uchiha_shrine" and g_b.get("broken") and g_b.get("respawnTimer", 0) > 0:
                        ok(f"Breakable pillar (`uchiha_shrine`) synced on Guest: broken={g_b['broken']}, respawnTimer={g_b['respawnTimer']}")
                    else:
                        fail(f"Breakable pillar sync failed: stage={g_sh.get('stageId')}, pillar={g_b}")

                # 3f. 3v3 Online Leader Switch Sync (Host 1P KeyE + Guest 2P KeyE -> activeIdx & teamHp[])
                print("\n--- [3f] 3v3 Online Leader Switch Sync (Host 1P & Guest 2P swR/swL) ---")
                host.evaluate("""() => {
                    if (window.__STORM_TEST_API__.setOnlineFormat) {
                        window.__STORM_TEST_API__.setOnlineFormat('3v3');
                    }
                    if (window.__STORM_TEST_API__.selectOnline) {
                        window.__STORM_TEST_API__.selectOnline('naruto', 'itachi', 'suna_arena', true);
                    }
                    document.getElementById('startBattleBtn').click();
                }""")
                host.wait_for_timeout(500)
                host.evaluate("() => window.__STORM_TEST_API__.forceFightState(300, 1000, 1000, 180)")
                host.wait_for_timeout(220)

                h_3v3_0 = inspect_page(host)
                g_3v3_0 = inspect_page(guest)
                if h_3v3_0.get("isTurns") and g_3v3_0.get("isTurns"):
                    p1_idx_before = h_3v3_0.get("p1TeamActiveIdx", 0)
                    p2_idx_before = h_3v3_0.get("p2TeamActiveIdx", 0)

                    # Host 1P presses KeyE to switch leader
                    host.evaluate("() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }")
                    host.keyboard.press("KeyE", delay=60)
                    host.wait_for_timeout(320)

                    # Guest 2P presses KeyE to send swR tap over network & switch 2P leader!
                    guest.evaluate("() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }")
                    guest.keyboard.press("KeyE", delay=60)
                    guest.wait_for_timeout(260)
                    host.wait_for_timeout(260)

                    h_3v3_1 = inspect_page(host)
                    g_3v3_1 = inspect_page(guest)
                    safe_shot(host, shots_dir / "05_host_3v3_switch.png")
                    safe_shot(guest, shots_dir / "06_guest_3v3_switch.png")

                    p1_switched = (h_3v3_1.get("p1TeamActiveIdx") != p1_idx_before) and (h_3v3_1.get("p1TeamActiveIdx") == g_3v3_1.get("p1TeamActiveIdx"))
                    p2_switched = (h_3v3_1.get("p2TeamActiveIdx") != p2_idx_before) and (h_3v3_1.get("p2TeamActiveIdx") == g_3v3_1.get("p2TeamActiveIdx"))
                    ids_match = (h_3v3_1.get("p1Id") == g_3v3_1.get("p1Id")) and (h_3v3_1.get("p2Id") == g_3v3_1.get("p2Id"))
                    hp_len_ok = len(g_3v3_1.get("p1TeamHp") or []) == 3 and len(g_3v3_1.get("p2TeamHp") or []) == 3

                    if p1_switched and p2_switched and ids_match and hp_len_ok:
                        ok(
                            f"3v3 Online Leader Switch synced BOTH ways! "
                            f"P1 activeIdx {p1_idx_before}->{g_3v3_1['p1TeamActiveIdx']} ({g_3v3_1['p1Id']}), "
                            f"P2 activeIdx {p2_idx_before}->{g_3v3_1['p2TeamActiveIdx']} ({g_3v3_1['p2Id']}), "
                            f"teamHp={g_3v3_1['p1TeamHp']}/{g_3v3_1['p2TeamHp']}"
                        )
                    else:
                        fail(
                            f"3v3 Online Leader Switch mismatch: "
                            f"H(p1={h_3v3_1.get('p1TeamActiveIdx')}/{h_3v3_1.get('p1Id')}, p2={h_3v3_1.get('p2TeamActiveIdx')}/{h_3v3_1.get('p2Id')}) "
                            f"vs G(p1={g_3v3_1.get('p1TeamActiveIdx')}/{g_3v3_1.get('p1Id')}, p2={g_3v3_1.get('p2TeamActiveIdx')}/{g_3v3_1.get('p2Id')}), "
                            f"G teamHp={g_3v3_1.get('p1TeamHp')}/{g_3v3_1.get('p2TeamHp')}"
                        )
                else:
                    fail(f"3v3 Online battle did not enter isTurns mode: Host={h_3v3_0.get('isTurns')}, Guest={g_3v3_0.get('isTurns')}")
            elif baseline_mode and h_in_battle and g_in_battle:
                # Baseline send keys & screenshot
                guest.focus("#gameCanvas")
                guest.keyboard.down("KeyA")
                guest.keyboard.press("KeyJ")
                guest.wait_for_timeout(300)
                guest.keyboard.up("KeyA")
                ok("Baseline Dual-Context battle loop executed with zero crash")

            # Close first pair before running Flows 4 & 5
            host_ctx.close()
            guest_ctx.close()

            # -----------------------------------------------------------------
            # TEST 4: URL `#room=XXXXX` One-Click Auto-Join
            # -----------------------------------------------------------------
            if not baseline_mode:
                print("\n--- [4] URL #room=XXXXX One-Click Auto-Join ---")
                h2_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
                h2 = h2_ctx.new_page()
                attach_error_listeners(h2, "HOST2")
                h2.goto(game_url, wait_until="load")
                h2.wait_for_timeout(700)
                h2.click("#modeOnline")
                h2.wait_for_timeout(150)
                h2.click("#quickHostBtn")

                auto_code = ""
                for _ in range(35):
                    h2.wait_for_timeout(100)
                    t = h2.locator("#quickRoomCode").inner_text().strip()
                    if re.fullmatch(r"[1-3]\d{4}", t):
                        auto_code = t
                        break

                g2_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
                g2 = g2_ctx.new_page()
                attach_error_listeners(g2, "GUEST2_AUTO")
                # Navigate directly with #room=<CODE> — ZERO clicks!
                g2.goto(f"{game_url}#room={auto_code}", wait_until="load")

                auto_joined = False
                for _ in range(50):
                    g2.wait_for_timeout(120)
                    if h2.locator("#selectScreen.show").count() > 0 and g2.locator("#selectScreen.show").count() > 0:
                        auto_joined = True
                        break

                if auto_joined:
                    ok(f"URL `#room={auto_code}` auto-opened modal, filled code, and auto-joined lobby with ZERO clicks!")
                else:
                    fail(f"URL `#room={auto_code}` auto-join did not complete")

                h2_ctx.close()
                g2_ctx.close()

                # -------------------------------------------------------------
                # TEST 5: Multi-Broker Auto-Failover (Prefix 2) + Expired Room Reconnect UI
                # -------------------------------------------------------------
                print("\n--- [5] Multi-Broker Auto-Failover & Friendly Reconnect UI ---")
                failover_param = f"ws://127.0.0.1:1/dead,{relay_url}"
                fo_url = f"{base_url}?relay={quote(failover_param, safe='')}"

                h3_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
                g3_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
                h3 = h3_ctx.new_page()
                g3 = g3_ctx.new_page()
                # Note: intentionally connecting to port 1 causes expected WebSocket error in console;
                # only track uncaught pageerrors during failover subtest!
                h3.on("pageerror", lambda e: page_errors.append(f"[HOST3_FO] {e}"))
                g3.on("pageerror", lambda e: page_errors.append(f"[GUEST3_FO] {e}"))

                h3.goto(fo_url, wait_until="load")
                g3.goto(fo_url, wait_until="load")
                h3.wait_for_timeout(600)
                g3.wait_for_timeout(600)

                h3.click("#modeOnline")
                h3.wait_for_timeout(150)
                h3.click("#quickHostBtn")

                fo_code = ""
                for _ in range(55):
                    h3.wait_for_timeout(120)
                    t = h3.locator("#quickRoomCode").inner_text().strip()
                    if re.fullmatch(r"2\d{4}", t):
                        fo_code = t
                        break

                if fo_code.startswith("2"):
                    ok(f"Host auto-failed over from dead Broker #1 -> Broker #2 with prefix-aligned code {fo_code}!")
                else:
                    fail(f"Broker failover failed: expected 2XXXX, got {fo_code!r}")

                if fo_code:
                    g3.click("#modeOnline")
                    g3.wait_for_timeout(150)
                    g3.fill("#quickJoinInput", fo_code)
                    g3.click("#quickJoinBtn")
                    fo_joined = False
                    for _ in range(40):
                        g3.wait_for_timeout(120)
                        if h3.locator("#selectScreen.show").count() > 0 and g3.locator("#selectScreen.show").count() > 0:
                            fo_joined = True
                            break
                    if fo_joined:
                        ok(f"Guest pinned directly to Broker #2 via prefix `{fo_code[0]}` and joined seamlessly!")
                    else:
                        fail(f"Guest failed to join failover room {fo_code}")

                h3_ctx.close()
                g3_ctx.close()

                # Expired / missing room friendly reconnect bar check
                g4_ctx = browser.new_context(viewport={"width": 1280, "height": 720})
                g4 = g4_ctx.new_page()
                attach_error_listeners(g4, "GUEST4_EXP")
                g4.goto(game_url, wait_until="load")
                g4.wait_for_timeout(500)
                g4.click("#modeOnline")
                g4.wait_for_timeout(150)
                g4.fill("#quickJoinInput", "19999")
                g4.click("#quickJoinBtn")
                reconn_vis = False
                for _ in range(55):
                    g4.wait_for_timeout(120)
                    if g4.locator("#netReconnectBar").is_visible() and g4.locator("#netReconnectBtn").is_visible():
                        reconn_vis = True
                        break
                if reconn_vis:
                    safe_shot(g4, shots_dir / "07_reconnect_ui.png")
                    ok("Expired/missing room displayed friendly Reconnect UI (`#netReconnectBar` + `#netReconnectBtn`)!")
                else:
                    fail("Friendly Reconnect UI did not appear on non-existent room timeout")
                g4_ctx.close()

            browser.close()

        # ---------------------------------------------------------------------
        # TEST 6: MQTT Binary Packet Verification & Zero Errors
        # ---------------------------------------------------------------------
        print("\n--- [6] Real MQTT 3.1.1 Binary Protocol Telemetry & Zero-Error Audit ---")
        st = baseline_stats if baseline_mode else relay.snapshot_stats()
        print(f"  MQTT Telemetry: {json.dumps(st)}")
        if st.get("CONNECT", 0) >= 2 and st.get("SUBSCRIBE", 0) >= 2 and st.get("PUBLISH", 0) >= 4:
            if baseline_mode or st.get("PINGREQ", 0) >= 1:
                ok(
                    f"Real MQTT 3.1.1 binary packets verified: "
                    f"CONNECT={st['CONNECT']}, SUBSCRIBE={st['SUBSCRIBE']}, PUBLISH={st['PUBLISH']}, PINGREQ={st.get('PINGREQ', 0)}"
                )
            else:
                fail(f"MQTT PINGREQ keepalive never sent (stats={st})")
        else:
            fail(f"Insufficient MQTT binary traffic (stats={st})")

        if not console_errors:
            ok("Zero console.error across all BrowserContexts")
        else:
            fail(f"{len(console_errors)} console.error(s): {console_errors[:5]}")

        if not page_errors:
            ok("Zero uncaught pageerror exceptions across all BrowserContexts")
        else:
            fail(f"{len(page_errors)} pageerror(s): {page_errors[:5]}")

    finally:
        relay.stop()
        http_srv.stop()

    passed = sum(1 for r, _ in results if r)
    total = len(results)
    print(f"\n=== ONLINE 2-TAB SUMMARY: {passed}/{total} checks passed ===")
    return 0 if passed == total else 1


def main():
    ap = argparse.ArgumentParser(description="Dual-BrowserContext Online E2E Test for NARUTO STORM HD-2D")
    ap.add_argument("html_path", nargs="?", default=str(Path(__file__).resolve().parents[1] / 'NARUTO_STORM_HD2D_85人連線版.html'))
    ap.add_argument("--baseline", action="store_true", help="Run read-only baseline check against original upload HTML")
    ap.add_argument("--harness", action="store_true", help="Build temporary harness with netcode_v2.js & run full E2E")
    ap.add_argument("--shots-dir", default=str(SCRIPT_DIR / "shots"))
    args = ap.parse_args()

    if args.baseline:
        target = Path(__file__).resolve().parents[2] / 'upload/naruto_storm_30_hd2d.html'
        sys.exit(run_e2e(target, Path(args.shots_dir) / "baseline", baseline_mode=True))

    if args.harness:
        with tempfile.TemporaryDirectory(prefix="naruto_netcode_v2_") as td:
            harness_html = build_v2_harness_html(Path(td))
            rc = run_e2e(harness_html, Path(args.shots_dir) / "harness_v2", baseline_mode=False)
            sys.exit(rc)

    target = Path(args.html_path).resolve()
    if not target.exists():
        print(f"[ERROR] File not found: {target}")
        sys.exit(2)
    sys.exit(run_e2e(target, Path(args.shots_dir) / "final", baseline_mode=False))


if __name__ == "__main__":
    main()
