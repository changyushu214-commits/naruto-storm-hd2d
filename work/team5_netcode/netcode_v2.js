/* ============================================================================
 * NARUTO STORM HD-2D — Upgraded Multiplayer Netcode Module (netcode_v2.js)
 * Team 5: Online Netcode Hardening & Dual-Tab E2E Verification
 *
 * Features:
 *   1. 5-Digit Room Code Cloud Relay over pure-JS MQTT 3.1.1 over WSS:
 *      - Prefix 1 -> EMQX      (wss://broker.emqx.io:8084/mqtt)
 *      - Prefix 2 -> HiveMQ    (wss://broker.hivemq.com:8884/mqtt)
 *      - Prefix 3 -> Mosquitto (wss://test.mosquitto.org:8081/mqtt)
 *      - Host auto-failover across brokers + Guest pinned-first & cross-broker retry
 *      - 15s MQTT PINGREQ/PINGRESP keepalive + live peer RTT Ping (never stuck at 0ms!)
 *      - Optional `?relay=ws://...` (dev/automated testing only; prod defaults to WSS brokers)
 *   2. Background WebRTC P2P Upgrade:
 *      - 5 public STUN servers + Trickle ICE with candidate buffering (fixes pre-SDP drop bug)
 *      - Dual DataChannels: 'naruto-p2p' (unordered low-latency snap/inp) +
 *        'naruto-ctrl' (ordered reliable sel/start/rematch/ping)
 *      - Seamless fallback to Cloud Relay + Manual Offer/Answer fallback preserved
 *   3. Full Upgraded Game State Sync (makeNetSnapshot / applyNetSnapshot):
 *      - Fighters: pos, vel, facing, HP, chakra, sub, awakenGauge, awakened + awakenSpriteId,
 *        state, combo, squash/stretch/tilt, status timers
 *      - Dynamic Stages: moving platform px (suna_arena), breakable pillars broken/respawnTimer/hp
 *        (uchiha_shrine), bouncy lotus anims (myoboku), hazards & pickups (integrates with
 *        serializeNewStageState / applyNewStageState + built-in fallback)
 *      - Visual Events: substitution smoke/custom subVfx, dash afterimages, mangaSfx (zero Chinese),
 *        vfxBursts, groundCracks, assists, custom projectiles (incl. telegraph/isUlt/followOwner),
 *        and KO-only ultFinish sync
 *      - Select Lobby Sync: ~80 chars + 18 stages with canonical ID validation & non-clobbering merge
 *   4. UX Polish:
 *      - URL `#room=XXXXX` / `?room=XXXXX` one-click auto-open modal & auto-join
 *      - Room expiry / peer disconnect detection + friendly one-click Reconnect UI & diagnostics
 * ============================================================================ */

(function (root) {
  'use strict';

  const DEFAULT_MQTT_BROKERS = [
    { id: 1, name: 'EMQX',      url: 'wss://broker.emqx.io:8084/mqtt' },
    { id: 2, name: 'HiveMQ',    url: 'wss://broker.hivemq.com:8884/mqtt' },
    { id: 3, name: 'Mosquitto', url: 'wss://test.mosquitto.org:8081/mqtt' }
  ];

  const DEFAULT_ICE_CFG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' }
    ]
  };

  const CJK_RE = /[\u4e00-\u9fff]/;

  function parseRelayParam(searchStr) {
    try {
      const q = new URLSearchParams(searchStr || (typeof location !== 'undefined' ? location.search : ''));
      const raw = (q.get('relay') || '').trim();
      if (!raw) return null;
      const urls = raw.split(',').map((s) => s.trim()).filter((u) => /^wss?:\/\/[^\s]+$/i.test(u));
      if (!urls.length) return null;
      return urls.map((url, idx) => ({
        id: idx + 1,
        name: urls.length > 1 ? `Relay#${idx + 1}` : 'LocalRelay',
        url
      }));
    } catch (_) {
      return null;
    }
  }

  function parseRoomFromUrl() {
    try {
      const hash = (typeof location !== 'undefined' && location.hash) ? location.hash : '';
      const search = (typeof location !== 'undefined' && location.search) ? location.search : '';
      const hm = hash.match(/room=(\d{4,6})/i);
      if (hm) return hm[1];
      const q = new URLSearchParams(search);
      const qr = (q.get('room') || '').replace(/\D/g, '');
      if (qr.length >= 4 && qr.length <= 6) return qr;
    } catch (_) {}
    return '';
  }

  function isAutoJoinDisabled() {
    try {
      const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
      return q.get('autojoin') === '0';
    } catch (_) {
      return false;
    }
  }

  function encodeSignal(desc) {
    return btoa(unescape(encodeURIComponent(JSON.stringify({ t: desc.type, s: desc.sdp }))));
  }

  function decodeSignal(str) {
    const o = JSON.parse(decodeURIComponent(escape(atob(String(str || '').trim()))));
    return { type: o.t, sdp: o.s };
  }

  function clampInt(val, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return min;
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  /**
   * Create and bind the complete Netcode V2 controller.
   * `env` supplies accessors to the core game engine state and functions.
   */
  function createNetcodeV2(env) {
    const E = env || {};
    const getBattle = () => (typeof E.getBattle === 'function' ? E.getBattle() : null);
    const getAppState = () => (typeof E.getAppState === 'function' ? E.getAppState() : E.appState);
    const getCharacters = () => (typeof E.getCharacters === 'function' ? E.getCharacters() : (E.CHARACTERS || []));
    const getStages = () => (typeof E.getStages === 'function' ? E.getStages() : (E.STAGES || []));
    const getAssists = () => (typeof E.getAssists === 'function' ? E.getAssists() : (E.ASSISTS || []));
    const getAssets = () => (typeof E.getAssets === 'function' ? E.getAssets() : (E.ASSETS || null));
    const getSfx = () => (typeof E.getSfx === 'function' ? E.getSfx() : (E.sfx || { play() {} }));
    const getCanvas = () => (typeof E.getCanvas === 'function' ? E.getCanvas() : document.getElementById('gameCanvas'));
    const WORLD_W = E.WORLD_W || 1280;
    const GROUND_Y = E.GROUND_Y || 472;

    const customRelayBrokers = parseRelayParam();
    const MQTT_BROKERS = DEFAULT_MQTT_BROKERS.slice();
    const ICE_CFG = DEFAULT_ICE_CFG;

    function getActiveBrokers() {
      return customRelayBrokers || MQTT_BROKERS;
    }

    const net = {
      role: null,          // 'host' | 'guest' | null
      transport: 'none',   // 'relay' | 'p2p' | 'none'
      pc: null,
      dc: null,            // fast game channel ('naruto-p2p', unordered)
      ctrlDc: null,        // reliable control channel ('naruto-ctrl', ordered)
      ws: null,
      pub: null,
      connected: false,
      pingMs: 0,
      brokerPingMs: 0,
      roomCode: '',
      brokerIdx: 0,
      brokerName: '',
      iceState: 'new',
      p2pState: 'idle',
      disconnectedReason: '',
      customRelay: customRelayBrokers ? customRelayBrokers.map((b) => b.url).join(',') : '',
      sessionGen: 0,
      intentionalClose: false,
      pingTimer: null,
      appPingTimer: null,
      healthTimer: null,
      sigTimer: null,
      joinTimeout: null,
      lastPingReqAt: 0,
      lastBrokerPongAt: 0,
      lastPeerMsgAt: 0,
      matchGen: 0,
      lastSnapSeq: 0,
      snapSeqOut: 0,
      inpSeqOut: 0,
      lastInpSeqIn: 0,
      pendingIce: [],
      remoteDescReady: false,
      lastSentTapCounts: { a: 0, j: 0, s: 0, sp: 0, su: 0, as: 0, aw: 0, swL: 0, swR: 0 },
      lastRecvTapCounts: { a: 0, j: 0, s: 0, sp: 0, su: 0, as: 0, aw: 0, swL: 0, swR: 0 },
      remoteHeld: { left: false, right: false, up: false, down: false, awakenHold: false },
      remoteTaps: { atk: false, jump: false, dash: false, spec: false, sup: false, assist: false, awakenTap: false, swL: false, swR: false },
      remoteInput: { left: false, right: false, up: false, down: false, atk: false, jump: false, dash: false, spec: false, sup: false, assist: false, awakenHold: false, awakenTap: false, swL: false, swR: false },
      guestLastMask: '',
      guestPendingTaps: { a: 0, j: 0, s: 0, sp: 0, su: 0, as: 0, aw: 0, swL: 0, swR: 0 },
      syncTick: 0,
      lastSnapshotSentAt: 0,
      lastUltFinishActive: false,
      stats: {
        packetsSent: 0,
        packetsRecv: 0,
        snapSent: 0,
        snapRecv: 0,
        inpSent: 0,
        inpRecv: 0,
        mqttPingSent: 0,
        mqttPongRecv: 0,
        p2pUpgrades: 0,
        brokerRetries: 0
      }
    };

    // ------------------------------------------------------------------------
    // Diagnostics & Reconnect UI Helpers
    // ------------------------------------------------------------------------
    function setNetStatus(txt) {
      const el = document.getElementById('netStatusText');
      if (el) el.textContent = txt;
    }

    function setNetDiag(txt) {
      const el = document.getElementById('netDiagText');
      if (el) el.textContent = txt;
    }

    function ensureReconnectUI() {
      if (typeof document === 'undefined') return;
      const modalCard = document.querySelector('#onlineModal .modal-card');
      if (modalCard && !document.getElementById('netReconnectBar')) {
        const bar = document.createElement('div');
        bar.id = 'netReconnectBar';
        bar.style.cssText = 'display:none;margin:0 0 8px;padding:8px 10px;border-radius:8px;background:rgba(239,68,68,0.16);border:1px solid rgba(248,113,113,0.55);text-align:center;font-size:11.5px;color:#fecaca;';
        bar.innerHTML =
          '<div id="netReconnectMsg" style="margin-bottom:6px;font-weight:800;">連線已中斷或房間已過期</div>' +
          '<div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">' +
          '<button id="netReconnectBtn" class="btn primary" style="font-size:11px;padding:4px 10px;">🔄 一鍵重新連線</button>' +
          '<button id="netFallbackManualBtn" class="btn gold" style="font-size:11px;padding:4px 10px;">📋 改用手動邀請碼</button>' +
          '</div>';
        const diagEl = document.getElementById('netDiagText');
        if (diagEl && diagEl.parentNode) diagEl.parentNode.insertBefore(bar, diagEl.nextSibling);
        else modalCard.appendChild(bar);

        const rBtn = document.getElementById('netReconnectBtn');
        const mBtn = document.getElementById('netFallbackManualBtn');
        if (rBtn) rBtn.onclick = () => triggerFriendlyReconnect();
        if (mBtn) mBtn.onclick = () => { hideReconnectUI(); switchNetTab('manual'); };
      }

      if (!document.getElementById('netDisconnectToast') && document.body) {
        const toast = document.createElement('div');
        toast.id = 'netDisconnectToast';
        toast.style.cssText = 'display:none;position:fixed;top:52px;left:50%;transform:translateX(-50%);z-index:9999;background:rgba(15,23,42,0.95);border:2px solid #f87171;color:#fef2f2;padding:8px 14px;border-radius:10px;font-size:12px;font-weight:800;box-shadow:0 8px 24px rgba(0,0,0,0.55);align-items:center;gap:10px;';
        toast.innerHTML =
          '<span id="netToastText">⚠️ 與對手連線中斷</span>' +
          '<button id="netToastReconnectBtn" class="btn primary" style="font-size:11px;padding:4px 10px;">🔄 重連</button>' +
          '<button id="netToastCloseBtn" class="btn" style="font-size:11px;padding:4px 8px;">關閉</button>';
        document.body.appendChild(toast);
        const tr = document.getElementById('netToastReconnectBtn');
        const tc = document.getElementById('netToastCloseBtn');
        if (tr) tr.onclick = () => {
          toast.style.display = 'none';
          const modal = document.getElementById('onlineModal');
          if (modal) modal.classList.add('show');
          triggerFriendlyReconnect();
        };
        if (tc) tc.onclick = () => { toast.style.display = 'none'; };
      }
    }

    function showReconnectUI(reasonText, showToastIfInGame) {
      ensureReconnectUI();
      net.disconnectedReason = reasonText || '連線中斷';
      const bar = document.getElementById('netReconnectBar');
      const msg = document.getElementById('netReconnectMsg');
      if (msg) msg.textContent = `⚠️ ${net.disconnectedReason}`;
      if (bar) bar.style.display = 'block';
      setNetStatus(`⚠️ ${net.disconnectedReason}`);
      const appState = getAppState();
      const modal = document.getElementById('onlineModal');
      const modalOpen = modal && modal.classList.contains('show');
      if (showToastIfInGame && !modalOpen && appState && appState.mode === 'online') {
        const toast = document.getElementById('netDisconnectToast');
        const tt = document.getElementById('netToastText');
        if (tt) tt.textContent = `⚠️ ${net.disconnectedReason}`;
        if (toast) toast.style.display = 'flex';
      }
    }

    function hideReconnectUI() {
      net.disconnectedReason = '';
      const bar = document.getElementById('netReconnectBar');
      if (bar) bar.style.display = 'none';
      const toast = document.getElementById('netDisconnectToast');
      if (toast) toast.style.display = 'none';
    }

    function triggerFriendlyReconnect() {
      hideReconnectUI();
      const prevRole = net.role;
      const prevCode = net.roomCode;
      if (prevRole === 'guest' && prevCode && prevCode.length >= 4) {
        const inp = document.getElementById('quickJoinInput');
        if (inp) inp.value = prevCode;
        switchNetTab('quick');
        const jb = document.getElementById('quickJoinBtn');
        if (jb) jb.click();
      } else {
        switchNetTab('quick');
        const hb = document.getElementById('quickHostBtn');
        if (hb) hb.click();
      }
    }

    function updateNetBadge() {
      const el = document.getElementById('netBadge');
      if (!el) return;
      if (!net.connected) {
        el.style.display = 'none';
        el.classList.remove('connected');
        return;
      }
      el.style.display = 'inline-flex';
      el.classList.add('connected');
      const tag = net.transport === 'p2p' ? '⚡P2P' : '☁️雲端';
      const pingDisplay = net.pingMs > 0 ? `${net.pingMs}ms` : (net.brokerPingMs > 0 ? `${net.brokerPingMs}ms` : '測速中...');
      el.textContent = `${tag} ${net.role === 'host' ? '房主1P' : '好友2P'} (${pingDisplay})`;
    }

    function updateLiveDiagLine() {
      if (!net.connected) return;
      const modeTxt = net.transport === 'p2p' ? '⚡Direct P2P' : `☁️${net.brokerName || '雲端'}中繼`;
      const pingTxt = net.pingMs > 0 ? `${net.pingMs}ms` : '測速中';
      setNetDiag(`🟢 房號 ${net.roomCode || 'P2P'}｜${modeTxt}｜Ping ${pingTxt}｜ICE:${net.iceState}｜收${net.stats.packetsRecv}/發${net.stats.packetsSent}`);
    }

    // ------------------------------------------------------------------------
    // Connection Lifecycle & Cleanup
    // ------------------------------------------------------------------------
    function closeSig() {
      net.intentionalClose = true;
      try {
        if (net.sigTimer) clearInterval(net.sigTimer);
        if (net.pingTimer) clearInterval(net.pingTimer);
        if (net.appPingTimer) clearInterval(net.appPingTimer);
        if (net.healthTimer) clearInterval(net.healthTimer);
        if (net.joinTimeout) clearTimeout(net.joinTimeout);
        if (net.ws) {
          if (net.ws.readyState === 1) {
            try { net.ws.send(new Uint8Array([0xE0, 0x00])); } catch (_) {}
          }
          try { net.ws.close(); } catch (_) {}
        }
      } catch (_) {}
      net.sigTimer = null;
      net.pingTimer = null;
      net.appPingTimer = null;
      net.healthTimer = null;
      net.joinTimeout = null;
      net.ws = null;
      net.pub = null;
    }

    function closeNet() {
      net.sessionGen++;
      closeSig();
      try { if (net.dc) net.dc.close(); } catch (_) {}
      try { if (net.ctrlDc) net.ctrlDc.close(); } catch (_) {}
      try { if (net.pc) net.pc.close(); } catch (_) {}
      net.role = null;
      net.transport = 'none';
      net.pc = null;
      net.dc = null;
      net.ctrlDc = null;
      net.connected = false;
      net.pingMs = 0;
      net.brokerPingMs = 0;
      net.iceState = 'new';
      net.p2pState = 'idle';
      net.pendingIce = [];
      net.remoteDescReady = false;
      net.lastSnapSeq = 0;
      net.snapSeqOut = 0;
      net.inpSeqOut = 0;
      net.lastInpSeqIn = 0;
      net.lastSentTapCounts = { a: 0, j: 0, s: 0, sp: 0, su: 0, as: 0, aw: 0, swL: 0, swR: 0 };
      net.lastRecvTapCounts = { a: 0, j: 0, s: 0, sp: 0, su: 0, as: 0, aw: 0, swL: 0, swR: 0 };
      net.remoteHeld = { left: false, right: false, up: false, down: false, awakenHold: false };
      net.remoteTaps = { atk: false, jump: false, dash: false, spec: false, sup: false, assist: false, awakenTap: false, swL: false, swR: false };
      net.guestPendingTaps = { a: 0, j: 0, s: 0, sp: 0, su: 0, as: 0, aw: 0, swL: 0, swR: 0 };
      net.guestLastMask = '';
      net.lastUltFinishActive = false;
      updateNetBadge();
    }

    // ------------------------------------------------------------------------
    // Send Layer (Reliable Ctrl Channel + Fast Unordered Game Channel + Relay)
    // ------------------------------------------------------------------------
    const RELIABLE_KINDS = new Set(['sel', 'start', 'rematch', 'rematchReq', 'toSelect', 'ping', 'pong', 'bye']);

    function sendNet(obj, opts) {
      if (!obj || !obj.k) return false;
      const reliable = (opts && opts.reliable) || RELIABLE_KINDS.has(obj.k);
      const raw = JSON.stringify(obj);

      if (reliable) {
        if (net.ctrlDc && net.ctrlDc.readyState === 'open') {
          try {
            net.ctrlDc.send(raw);
            net.stats.packetsSent++;
            return true;
          } catch (_) {}
        }
        // Fallback to live MQTT WebSocket relay for critical control messages (TCP-ordered)
        if (net.pub && net.ws && net.ws.readyState === 1) {
          try {
            net.pub({ type: 'game', m: obj });
            net.stats.packetsSent++;
            return true;
          } catch (_) {}
        }
        if (net.dc && net.dc.readyState === 'open') {
          try {
            net.dc.send(raw);
            net.stats.packetsSent++;
            return true;
          } catch (_) {}
        }
        return false;
      }

      // Real-time game packets ('snap', 'inp'): prefer fast WebRTC DataChannel
      if (net.dc && net.dc.readyState === 'open' && net.dc.bufferedAmount < 65536) {
        try {
          net.dc.send(raw);
          net.stats.packetsSent++;
          return true;
        } catch (_) {}
      }
      if (net.pub && net.ws && net.ws.readyState === 1) {
        try {
          net.pub({ type: 'game', m: obj });
          net.stats.packetsSent++;
          return true;
        } catch (_) {}
      }
      return false;
    }

    function sendImmediatePing() {
      if (!net.connected) return;
      sendNet({ k: 'ping', ts: performance.now(), tr: net.transport }, { reliable: true });
    }

    // ------------------------------------------------------------------------
    // Roster / Stage ID Resolution & Anti-Mismatch Validation (防呆校驗)
    // ------------------------------------------------------------------------
    function findCharIdxById(id) {
      if (!id) return -1;
      const chars = getCharacters();
      for (let i = 0; i < chars.length; i++) {
        if (chars[i] && chars[i].id === id) return i;
      }
      return -1;
    }

    function findStageIdxById(id) {
      if (!id) return -1;
      if (id === '__random__') return -1;
      const stages = getStages();
      for (let i = 0; i < stages.length; i++) {
        if (stages[i] && stages[i].id === id) return i;
      }
      return -1;
    }

    function teamIdxToIds(teamArr) {
      const chars = getCharacters();
      return (teamArr || [0, 1, 2]).map((idx) => {
        const ch = chars[idx];
        return ch ? ch.id : (chars[0] ? chars[0].id : '');
      });
    }

    function resolveTeamFromPayload(indices, ids, fallbackTeam) {
      const chars = getCharacters();
      const maxIdx = Math.max(0, chars.length - 1);
      const out = [];
      let mismatched = false;
      const len = Math.max(Array.isArray(ids) ? ids.length : 0, Array.isArray(indices) ? indices.length : 0, 3);
      for (let i = 0; i < Math.min(3, len); i++) {
        let resolved = -1;
        if (Array.isArray(ids) && ids[i]) {
          resolved = findCharIdxById(ids[i]);
          if (resolved < 0) mismatched = true;
        }
        if (resolved < 0 && Array.isArray(indices) && typeof indices[i] === 'number') {
          resolved = clampInt(indices[i], 0, maxIdx);
        }
        if (resolved < 0) {
          resolved = (fallbackTeam && typeof fallbackTeam[i] === 'number') ? clampInt(fallbackTeam[i], 0, maxIdx) : 0;
        }
        out.push(resolved);
      }
      return { team: out, mismatched };
    }

    function resolveStageFromPayload(stIdx, stId, fallbackIdx) {
      const stages = getStages();
      if (stId === '__random__' || stIdx === -1) return { idx: -1, mismatched: false };
      if (stId) {
        const found = findStageIdxById(stId);
        if (found >= 0) return { idx: found, mismatched: false };
        return { idx: clampInt(stIdx, 0, Math.max(0, stages.length - 1)), mismatched: true };
      }
      if (typeof stIdx === 'number') {
        if (stIdx < 0) return { idx: -1, mismatched: false };
        return { idx: clampInt(stIdx, 0, Math.max(0, stages.length - 1)), mismatched: false };
      }
      return { idx: fallbackIdx, mismatched: false };
    }

    function getOnlineIs3v3(appState) {
      if (!appState) return false;
      if (typeof appState.onlineIsTurns === 'boolean') return appState.onlineIsTurns;
      return appState.onlineFormat === '3v3';
    }

    function syncOnlineFormatState(appState, is3) {
      if (!appState) return;
      const flag = !!is3;
      appState.onlineIsTurns = flag;
      appState.onlineFormat = flag ? '3v3' : '1v1';
    }

    function setOnlineFormat(fmt) {
      const appState = getAppState();
      if (!appState) return;
      const is3 = (fmt === '3v3' || fmt === true);
      syncOnlineFormatState(appState, is3);
      if (appState.mode === 'online' && net.connected && net.role === 'host') {
        sendSelectSync(true);
      }
      if (typeof E.renderSelectUI === 'function') E.renderSelectUI();
      syncOnlineSelectUI();
    }

    function sendSelectSync(forceFull) {
      const appState = getAppState();
      if (!appState || appState.mode !== 'online' || !net.connected) return;
      const stages = getStages();
      const chars = getCharacters();
      const is3 = getOnlineIs3v3(appState);
      syncOnlineFormatState(appState, is3);
      const stId = appState.stageIdx < 0 ? '__random__' : (stages[appState.stageIdx] ? stages[appState.stageIdx].id : '__random__');
      const payload = {
        k: 'sel',
        role: net.role,
        full: !!forceFull,
        rc: chars.length,
        sc: stages.length
      };
      if (net.role === 'host' || forceFull) {
        payload.p1 = appState.p1Team.slice();
        payload.p1Ids = teamIdxToIds(appState.p1Team);
        payload.p1As = appState.p1AssistIdx;
        payload.st = appState.stageIdx;
        payload.stId = stId;
        payload.fmt = is3 ? '3v3' : '1v1';
        payload.isTurns = is3;
      }
      if (net.role === 'guest' || forceFull) {
        payload.p2 = appState.p2Team.slice();
        payload.p2Ids = teamIdxToIds(appState.p2Team);
        payload.p2As = appState.p2AssistIdx;
      }
      sendNet(payload, { reliable: true });
    }

    function sendStartBattle() {
      const appState = getAppState();
      if (!appState || appState.mode !== 'online' || !net.connected) return false;
      if (net.role === 'guest') {
        setNetDiag('⏳ 請由房主 (1P) 點擊「開始對戰」！');
        return false;
      }
      const stages = getStages();
      const chars = getCharacters();
      const st = appState.stageIdx < 0 ? Math.floor(Math.random() * stages.length) : clampInt(appState.stageIdx, 0, Math.max(0, stages.length - 1));
      appState.stageIdx = st;
      const stId = stages[st] ? stages[st].id : '';
      const is3 = getOnlineIs3v3(appState);
      syncOnlineFormatState(appState, is3);
      const fmt = is3 ? '3v3' : '1v1';
      net.matchGen = (net.matchGen || 0) + 1;
      net.lastRecvTapCounts = { a: 0, j: 0, s: 0, sp: 0, su: 0, as: 0, aw: 0, swL: 0, swR: 0 };
      net.lastUltFinishActive = false;
      net._lastSentUlt = false;
      net._lastSentP1Awk = false;
      net._lastSentP2Awk = false;
      net._lastSentP1Ti = -1;
      net._lastSentP2Ti = -1;
      net._lastSentPh = '';
      net._lastSentBrokenMask = '';
      sendNet({
        k: 'start',
        mg: net.matchGen,
        p1: appState.p1Team.slice(),
        p2: appState.p2Team.slice(),
        p1Ids: teamIdxToIds(appState.p1Team),
        p2Ids: teamIdxToIds(appState.p2Team),
        p1As: appState.p1AssistIdx,
        p2As: appState.p2AssistIdx,
        st,
        stId,
        fmt,
        isTurns: is3,
        rc: chars.length
      }, { reliable: true });
      if (typeof E.startBattleMatch === 'function') E.startBattleMatch();
      return true;
    }

    function syncOnlineSelectUI() {
      const appState = getAppState();
      if (!appState || appState.mode !== 'online') return;
      const chars = getCharacters();
      const is3 = getOnlineIs3v3(appState);
      syncOnlineFormatState(appState, is3);
      const titleEl = document.getElementById('selectTitle');
      if (titleEl) {
        const totalPages = Math.max(1, Math.ceil(chars.length / 16));
        const roleLabel = net.role === 'host' ? '👑 房主1P' : '🎮 好友2P';
        titleEl.textContent = `忍者選擇 ${chars.length}人 (第${appState.rosterPage + 1}/${totalPages}頁) — 🌐 線上${is3 ? '3V3切換' : '1V1'} (${roleLabel})`;
      }
      const p2Tag = document.getElementById('p2RoleTag');
      if (p2Tag) p2Tag.textContent = net.role === 'guest' ? '2P 你（好友）' : '好友 2P（線上）';

      const startBtn = document.getElementById('startBattleBtn');
      if (startBtn) {
        if (net.role === 'guest') {
          startBtn.textContent = '⏳ 等待房主開始...';
          startBtn.style.opacity = '0.7';
        } else {
          startBtn.textContent = '⚔️ 開始線上對戰！';
          startBtn.style.opacity = '1';
        }
      }
      const dt = document.getElementById('dockRoleTip');
      if (dt) {
        dt.textContent = net.role === 'host' ? '👑 房主請選 1P 角色與場地' : '🎮 好友請選 2P 角色（等待房主開戰）';
      }
    }

    // ------------------------------------------------------------------------
    // Incoming Game Message Handler
    // ------------------------------------------------------------------------
    function onGameNetMessage(m) {
      if (!m || !m.k) return;
      net.stats.packetsRecv++;
      net.lastPeerMsgAt = performance.now();
      const appState = getAppState();
      const battle = getBattle();
      const assists = getAssists();
      const stages = getStages();
      const assets = getAssets();

      if (m.k === 'ping') {
        sendNet({ k: 'pong', ts: m.ts }, { reliable: true });
        return;
      }
      if (m.k === 'pong') {
        const rawRtt = performance.now() - Number(m.ts || 0);
        if (Number.isFinite(rawRtt) && rawRtt >= 0 && rawRtt < 10000) {
          const sample = Math.max(1, Math.round(rawRtt));
          net.pingMs = net.pingMs > 0 ? Math.max(1, Math.round(net.pingMs * 0.6 + sample * 0.4)) : sample;
          updateNetBadge();
          updateLiveDiagLine();
        }
        return;
      }
      if (m.k === 'bye') {
        showReconnectUI('對方已離開線上房間', true);
        return;
      }
      if (m.k === 'sel') {
        let warnMismatch = false;
        // Authoritative non-clobbering merge: Host owns p1 + stage, Guest owns p2!
        if (m.full || m.role === 'host' || !m.role) {
          if (m.p1 || m.p1Ids) {
            const r1 = resolveTeamFromPayload(m.p1, m.p1Ids, appState.p1Team);
            appState.p1Team = r1.team;
            if (r1.mismatched) warnMismatch = true;
          }
          if (typeof m.p1As === 'number') appState.p1AssistIdx = clampInt(m.p1As, 0, Math.max(0, assists.length - 1));
          if (typeof m.isTurns === 'boolean') syncOnlineFormatState(appState, m.isTurns);
          else if (m.fmt === '3v3' || m.fmt === '1v1') syncOnlineFormatState(appState, m.fmt === '3v3');
          if (m.st !== undefined || m.stId !== undefined) {
            const rs = resolveStageFromPayload(m.st, m.stId, appState.stageIdx);
            appState.stageIdx = rs.idx;
            if (rs.mismatched) warnMismatch = true;
            if (appState.stageIdx >= 0 && stages[appState.stageIdx] && assets && assets.stages) {
              const selSc = document.getElementById('selectScreen');
              const stUrl = assets.stages[stages[appState.stageIdx].id];
              if (selSc && stUrl) selSc.style.backgroundImage = `url(${stUrl})`;
            }
          }
        }
        if (m.full || m.role === 'guest' || !m.role) {
          if (m.p2 || m.p2Ids) {
            const r2 = resolveTeamFromPayload(m.p2, m.p2Ids, appState.p2Team);
            appState.p2Team = r2.team;
            if (r2.mismatched) warnMismatch = true;
          }
          if (typeof m.p2As === 'number') appState.p2AssistIdx = clampInt(m.p2As, 0, Math.max(0, assists.length - 1));
        }
        if (warnMismatch || (m.rc && m.rc !== getCharacters().length)) {
          setNetDiag(`⚠️ 雙方遊戲版本角色數不同（本機${getCharacters().length} / 對方${m.rc || '?'}），已自動以角色 ID 校驗對齊！`);
        }
        if (appState.screen === 'select') {
          if (typeof E.renderSelectUI === 'function') E.renderSelectUI();
          syncOnlineSelectUI();
        }
        return;
      }
      if (m.k === 'start') {
        const r1 = resolveTeamFromPayload(m.p1, m.p1Ids, appState.p1Team);
        const r2 = resolveTeamFromPayload(m.p2, m.p2Ids, appState.p2Team);
        const rs = resolveStageFromPayload(m.st, m.stId, appState.stageIdx);
        appState.p1Team = r1.team;
        appState.p2Team = r2.team;
        appState.stageIdx = rs.idx >= 0 ? rs.idx : 0;
        if (typeof m.isTurns === 'boolean') syncOnlineFormatState(appState, m.isTurns);
        else if (m.fmt === '3v3' || m.fmt === '1v1') syncOnlineFormatState(appState, m.fmt === '3v3');
        if (typeof m.p1As === 'number') appState.p1AssistIdx = clampInt(m.p1As, 0, Math.max(0, assists.length - 1));
        if (typeof m.p2As === 'number') appState.p2AssistIdx = clampInt(m.p2As, 0, Math.max(0, assists.length - 1));
        if (typeof m.mg === 'number') net.matchGen = m.mg;
        else net.matchGen = (net.matchGen || 0) + 1;
        net.lastSnapSeq = 0;
        net.lastSentTapCounts = { a: 0, j: 0, s: 0, sp: 0, su: 0, as: 0, aw: 0, swL: 0, swR: 0 };
        net.guestPendingTaps = { a: 0, j: 0, s: 0, sp: 0, su: 0, as: 0, aw: 0, swL: 0, swR: 0 };
        net.lastUltFinishActive = false;
        hideReconnectUI();
        if (typeof E.startBattleMatch === 'function') E.startBattleMatch();
        return;
      }
      if (m.k === 'rematchReq' && net.role === 'host') {
        sendStartBattle();
        return;
      }
      if (m.k === 'toSelect') {
        if (typeof E.setBattle === 'function') E.setBattle(null);
        appState.pickTarget = net.role === 'host' ? 1 : 2;
        if (typeof E.setScreen === 'function') E.setScreen('select');
        syncOnlineSelectUI();
        return;
      }
      if (m.k === 'inp' && net.role === 'host') {
        if (typeof m.seq === 'number' && m.seq < net.lastInpSeqIn && net.lastInpSeqIn - m.seq < 1000) {
          return; // drop stale out-of-order UDP input packet
        }
        if (typeof m.seq === 'number') net.lastInpSeqIn = m.seq;
        net.stats.inpRecv++;
        const h = m.d || {};
        const t = m.t || {};
        const tc = m.tc || null;
        net.remoteHeld = {
          left: !!h.l,
          right: !!h.r,
          up: !!h.u,
          down: !!h.d,
          awakenHold: !!h.aw
        };
        const tapMap = [
          ['a', 'atk'], ['j', 'jump'], ['s', 'dash'],
          ['sp', 'spec'], ['su', 'sup'], ['as', 'assist'], ['aw', 'awakenTap'],
          ['swL', 'swL'], ['swR', 'swR']
        ];
        for (let i = 0; i < tapMap.length; i++) {
          const shortK = tapMap[i][0];
          const fullK = tapMap[i][1];
          if (t[shortK]) net.remoteTaps[fullK] = true;
          if (tc && typeof tc[shortK] === 'number' && tc[shortK] > (net.lastRecvTapCounts[shortK] || 0)) {
            net.lastRecvTapCounts[shortK] = tc[shortK];
            net.remoteTaps[fullK] = true;
          }
        }
        net.remoteInput = { ...net.remoteHeld, ...net.remoteTaps };
        return;
      }
      if (m.k === 'snap' && net.role === 'guest' && battle) {
        net.stats.snapRecv++;
        applyNetSnapshot(m.s);
      }
    }

    // ------------------------------------------------------------------------
    // Lobby Entry & Health Monitor
    // ------------------------------------------------------------------------
    function startPeerTimers() {
      if (net.appPingTimer) clearInterval(net.appPingTimer);
      if (net.healthTimer) clearInterval(net.healthTimer);
      net.lastPeerMsgAt = performance.now();

      // Immediate ping probes so real RTT appears within <200ms (never stuck at 0ms!)
      sendImmediatePing();
      setTimeout(() => { if (net.connected) sendImmediatePing(); }, 320);

      net.appPingTimer = setInterval(() => {
        if (net.connected) sendImmediatePing();
      }, 1500);

      net.healthTimer = setInterval(() => {
        if (!net.connected) return;
        const silenceMs = performance.now() - net.lastPeerMsgAt;
        if (silenceMs > 7500) {
          const stillRelay = net.ws && net.ws.readyState === 1;
          const stillP2P = net.dc && net.dc.readyState === 'open';
          if (!stillRelay && !stillP2P) {
            net.connected = false;
            updateNetBadge();
            showReconnectUI('雲端與 P2P 連線均已斷開，請點「一鍵重新連線」', true);
          } else {
            showReconnectUI(`對方超過 ${Math.round(silenceMs / 1000)} 秒無回應（可能已離開或網路不穩）`, true);
          }
        }
      }, 2500);
    }

    function enterOnlineLobby(transportMode) {
      const firstJoin = !net.connected;
      const upgraded = net.transport !== 'p2p' && transportMode === 'p2p';
      net.connected = true;
      net.transport = transportMode;
      net.lastPeerMsgAt = performance.now();
      hideReconnectUI();
      if (upgraded) net.stats.p2pUpgrades++;
      updateNetBadge();
      updateLiveDiagLine();

      if (firstJoin) {
        const modal = document.getElementById('onlineModal');
        if (modal) modal.classList.remove('show');
        const appState = getAppState();
        appState.mode = 'online';
        appState.pickTarget = net.role === 'host' ? 1 : 2;
        getSfx().play('awaken');
        if (typeof E.setScreen === 'function') E.setScreen('select');
        syncOnlineSelectUI();
        startPeerTimers();
        if (net.role === 'host') {
          sendSelectSync(true);
        } else {
          // Guest also shares its default P2 pick
          setTimeout(() => { if (net.connected) sendSelectSync(false); }, 180);
        }
      } else if (upgraded) {
        sendImmediatePing();
      }
    }

    // ------------------------------------------------------------------------
    // WebRTC P2P DataChannel & Trickle ICE Candidate Buffering
    // ------------------------------------------------------------------------
    function bindDataChannel(dc) {
      if (!dc) return;
      if (dc.label === 'naruto-ctrl') {
        bindCtrlChannel(dc);
        return;
      }
      net.dc = dc;
      dc.onopen = () => {
        net.p2pState = 'open';
        setNetDiag('⚡ 已自動升級為 Direct P2P 超低延遲直連！');
        enterOnlineLobby('p2p');
      };
      dc.onclose = () => {
        net.p2pState = 'closed';
        if (net.pub && net.ws && net.ws.readyState === 1) {
          net.transport = 'relay';
          updateNetBadge();
          updateLiveDiagLine();
        } else if (!net.intentionalClose) {
          net.connected = false;
          updateNetBadge();
          showReconnectUI('P2P 直連已中斷，請重新連線', true);
        }
      };
      dc.onmessage = (ev) => {
        let m;
        try { m = JSON.parse(ev.data); } catch (_) { return; }
        onGameNetMessage(m);
      };
    }

    function bindCtrlChannel(dc) {
      net.ctrlDc = dc;
      dc.onopen = () => {
        if (net.connected) sendImmediatePing();
      };
      dc.onmessage = (ev) => {
        let m;
        try { m = JSON.parse(ev.data); } catch (_) { return; }
        onGameNetMessage(m);
      };
    }

    async function queueOrAddIceCandidate(pc, cand) {
      if (!pc || !cand) return;
      if (!net.remoteDescReady || !pc.remoteDescription) {
        net.pendingIce.push(cand);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch (_) {}
    }

    async function flushPendingIce(pc) {
      if (!pc || !net.pendingIce.length) return;
      const list = net.pendingIce.splice(0, net.pendingIce.length);
      for (let i = 0; i < list.length; i++) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(list[i]));
        } catch (_) {}
      }
    }

    function attachPcTelemetry(pc) {
      pc.oniceconnectionstatechange = () => {
        net.iceState = pc.iceConnectionState || 'unknown';
        if (net.connected) updateLiveDiagLine();
      };
    }

    // ------------------------------------------------------------------------
    // Snapshot Serialization & Deserialization (Full Upgraded Game State!)
    // ------------------------------------------------------------------------
    function serializeStageFallback(b) {
      if (!b || !b.stage) return null;
      const pls = b.stage.platforms || [];
      const hz = b.hazards || [];
      const pks = b.pickups || [];
      return {
        at: b.ambientTick || 0,
        pl: pls.map((p) => {
          const o = { x: Math.round(p.x) };
          if (p.breakable) {
            o.b = p.broken ? 1 : 0;
            o.rt = p.respawnTimer || 0;
            o.hp = typeof p.hp === 'number' ? Math.round(p.hp) : 0;
          }
          if (p.bouncy && p._bounceAnim) o.ba = p._bounceAnim;
          return o;
        }),
        hz: hz.map((h) => {
          const o = {
            k: h.kind,
            x: Math.round(h.x || 0),
            y: Math.round(h.y || 0),
            w: h.warn || 0,
            a: h.active || 0,
            r: Math.round(h.r || 48)
          };
          if (h.dir !== undefined) o.d = h.dir;
          if (h.fromLeft !== undefined) o.fl = h.fromLeft ? 1 : 0;
          if (h.rot) o.rot = Math.round(h.rot * 100) / 100;
          if (h.w) o.mw = h.w;
          if (h.h) o.mh = h.h;
          if (h.flash) o.f = h.flash;
          if (h.timer !== undefined) o.t = h.timer;
          return o;
        }),
        pk: pks.map((pk) => ({
          k: pk.kind,
          x: Math.round(pk.x || 0),
          y: Math.round(pk.y || 0),
          l: pk.life || 0
        }))
      };
    }

    function applyStageFallback(b, snap) {
      if (!b || !b.stage || !snap) return;
      if (typeof snap.at === 'number') b.ambientTick = snap.at;
      if (Array.isArray(snap.pl) && b.stage.platforms) {
        const n = Math.min(snap.pl.length, b.stage.platforms.length);
        for (let i = 0; i < n; i++) {
          const src = snap.pl[i];
          const dst = b.stage.platforms[i];
          if (dst.breakable) {
            dst.broken = !!src.b;
            dst.respawnTimer = src.rt || 0;
            if (typeof src.hp === 'number') dst.hp = src.hp;
            dst.x = dst.broken ? -9999 : (typeof src.x === 'number' ? src.x : dst.baseX);
          } else if (dst.moving && typeof src.x === 'number') {
            dst.x = Math.abs(src.x - dst.x) > 80 ? src.x : dst.x + (src.x - dst.x) * 0.68;
          }
          if (dst.bouncy && typeof src.ba === 'number') {
            dst._bounceAnim = src.ba;
          }
        }
      }
      if (Array.isArray(snap.hz)) {
        b.hazards = snap.hz.map((h) => ({
          kind: h.k,
          x: h.x,
          y: h.y,
          warn: h.w || 0,
          active: h.a || 0,
          r: h.r || 48,
          dir: h.d !== undefined ? h.d : 1,
          fromLeft: !!h.fl,
          rot: h.rot || 0,
          w: h.mw || 0,
          h: h.mh || 0,
          flash: h.f || 0,
          timer: h.t || 0
        }));
      }
      if (Array.isArray(snap.pk)) {
        b.pickups = snap.pk.map((pk) => ({
          kind: pk.k,
          x: pk.x,
          y: pk.y,
          life: pk.l || 0
        }));
      }
    }

    function makeNetSnapshot() {
      const battle = getBattle();
      if (!battle) return null;
      net.snapSeqOut++;

      const packF = (f) => ({
        cid: f.def ? f.def.id : '',
        x: Math.round(f.x),
        y: Math.round(f.y),
        vx: Math.round((f.vx || 0) * 10) / 10,
        vy: Math.round((f.vy || 0) * 10) / 10,
        f: f.facing,
        op: f.onPlatform ? 1 : 0,
        hp: Math.round(f.hp),
        dhp: Math.round(f.displayHp),
        mhp: Math.round(f.maxHp || 1000),
        en: Math.round(f.energy),
        sub: Math.round(f.subGauge),
        awg: Math.round(f.awakenGauge),
        awk: f.awakened ? 1 : 0,
        awt: Math.round(f.awakenTimer || 0),
        asi: (f.awakened && f.def && f.def.awakenSpriteId) ? f.def.awakenSpriteId : '',
        st: f.state,
        stt: f.stateTimer,
        sd: f.stateDur,
        cc: f.comboCount,
        cdt: f.comboDisplayTimer,
        mc: f.maxCombo || 0,
        td: f.totalDamage || 0,
        su: f.supersUsed || 0,
        inv: f.invuln || 0,
        frz: f.freezeTimer || 0,
        brn: f.burnTimer || 0,
        rmp: Math.round(f.rampage || 0),
        ot: f.overTired || 0,
        acd: f.assistCd || 0,
        sx: Math.round((f.visSx || 1) * 100),
        sy: Math.round((f.visSy || 1) * 100),
        rot: Math.round((f.visRot || 0) * 100),
        lp: f.lastPose || 0,
        gm: typeof f.guardMeter === 'number' ? Math.round(f.guardMeter) : 100,
        ff: f.fastFall ? 1 : 0,
        ad: f.airDash ? 1 : 0,
        cs: f.comboStep || 0,
        sf: f.shieldFlash || 0,
        ct: f.comboTaken || 0,
        hc: f.hitConnected ? 1 : 0,
        acu: f.airComboUsed ? 1 : 0
      });

      // Stage state (moving platforms px, breakable pillars broken/respawnTimer, hazards, pickups)
      const stg = (typeof E.serializeNewStageState === 'function')
        ? E.serializeNewStageState(battle)
        : (typeof root !== 'undefined' && root.STAGE_NEW6_MODULE && typeof root.STAGE_NEW6_MODULE.serializeNewStageState === 'function')
          ? root.STAGE_NEW6_MODULE.serializeNewStageState(battle)
          : serializeStageFallback(battle);

      // Capture newly spawned transient mangaSfx / vfxBursts / groundCracks once (zero coupling!)
      const newMangaSfx = [];
      if (Array.isArray(battle.floatingTexts)) {
        for (let i = 0; i < battle.floatingTexts.length; i++) {
          const ft = battle.floatingTexts[i];
          if (!ft._netSent && ft.text && !CJK_RE.test(ft.text)) {
            ft._netSent = true;
            newMangaSfx.push({
              x: Math.round(ft.x),
              y: Math.round(ft.y),
              tx: ft.text,
              c: ft.color || '#fde047',
              sz: ft.size || 24,
              r: Math.round((ft.rot || 0) * 100) / 100,
              l: ft.life || 28
            });
          }
        }
      }

      const newVfx = [];
      if (Array.isArray(battle.vfxBursts)) {
        for (let i = 0; i < battle.vfxBursts.length; i++) {
          const vb = battle.vfxBursts[i];
          if (!vb._netSent) {
            vb._netSent = true;
            newVfx.push({
              sh: vb.sheet,
              cl: vb.cell,
              x: Math.round(vb.x),
              y: Math.round(vb.y),
              sz: Math.round(vb.size || 80),
              l: vb.life || 12,
              fx: vb.flipX ? 1 : 0,
              r: Math.round((vb.rot || 0) * 100) / 100,
              g: vb.grow || 1.25,
              f: vb.filter || ''
            });
          }
        }
      }

      const newCracks = [];
      if (Array.isArray(battle.groundCracks)) {
        for (let i = 0; i < battle.groundCracks.length; i++) {
          const cr = battle.groundCracks[i];
          if (!cr._netSent) {
            cr._netSent = true;
            newCracks.push({
              x: Math.round(cr.x),
              y: Math.round(cr.y),
              w: Math.round(cr.w || 110),
              c: cr.color || '#fbbf24'
            });
          }
        }
      }

      const getTeamActiveIdx = (slot) => {
        if (battle.teams && battle.teams[slot] && typeof battle.teams[slot].activeIdx === 'number') {
          return battle.teams[slot].activeIdx;
        }
        return (slot === 1 ? battle.p1TeamIdx : battle.p2TeamIdx) || 0;
      };

      const snap = {
        seq: net.snapSeqOut,
        mg: net.matchGen || 0,
        tf: battle.timerFrames,
        ph: battle.phase,
        rd: battle.round || 1,
        p1ti: getTeamActiveIdx(1),
        p2ti: getTeamActiveIdx(2),
        bt: battle.bannerText,
        bs: battle.bannerSub,
        btm: battle.bannerTimer,
        p1w: battle.p1Wins,
        p2w: battle.p2Wins,
        sk: Math.round(battle.shake || 0),
        sd: battle.skyDarken || 0,
        fa: Math.round((battle.flashAlpha || 0) * 100),
        fc: battle.flashColor || '#ffffff',
        cp: Math.round((battle.camPunch || 0) * 100),
        hs: battle.hitstop || 0,
        sm: battle.slowMo || 0,
        imf: battle.impactFrame || 0,
        wf: Math.round((battle.windForce || 0) * 10) / 10,
        p1: packF(battle.p1),
        p2: packF(battle.p2),
        stg,
        pr: (battle.projectiles || []).map((p) => {
          const o = {
            k: p.kind,
            x: Math.round(p.x),
            y: Math.round(p.y),
            w: Math.round(p.w || 32),
            h: Math.round(p.h || 32),
            vx: Math.round((p.vx || 0) * 10) / 10,
            vy: Math.round((p.vy || 0) * 10) / 10,
            c: p.color || '#fde047',
            l: p.life || 1,
            ml: p.maxLife || 38,
            cid: p.charId || '',
            o: p.owner || 1
          };
          if (p.heavy) o.hv = 1;
          if (p.isUlt) o.ul = 1;
          if (p.unblockable) o.ub = 1;
          if (p.telegraph > 0) o.tg = p.telegraph;
          if (p.followOwner && p.followOwner.slot) o.fo = p.followOwner.slot;
          if (p.explodeRadius) o.er = Math.round(p.explodeRadius);
          if (p.isBeam) o.bm = 1;
          if (p.dir) o.dr = p.dir;
          return o;
        })
      };

      if (Array.isArray(battle.assists) && battle.assists.length) {
        snap.as = battle.assists.map((a) => ({
          o: a.owner,
          id: a.def ? a.def.id : 'hinata',
          x: Math.round(a.x),
          y: Math.round(a.y),
          f: a.facing,
          t: a.timer,
          mt: a.maxTimer || 54
        }));
      }
      if (newMangaSfx.length) snap.msfx = newMangaSfx;
      if (newVfx.length) snap.vb = newVfx;
      if (newCracks.length) snap.gc = newCracks;
      // Sync 3v3 Leader Switch state (supports both battle.teams[1|2].members and legacy p1TeamState/p2TeamState)
      const packTeamSlot = (slot) => {
        const tObj = battle.teams && battle.teams[slot];
        if (tObj && Array.isArray(tObj.members) && tObj.members.length) {
          return {
            ai: tObj.activeIdx || 0,
            scd: Math.round(tObj.switchCd || 0),
            hp: tObj.members.map((m) => Math.round(m ? (m.hp || 0) : 0)),
            rhp: tObj.members.map((m) => Math.round(m ? (m.redHp !== undefined ? m.redHp : (m.hp || 0)) : 0)),
            mhp: tObj.members.map((m) => Math.round(m ? (m.maxHp || 1000) : 1000)),
            awk: tObj.members.map((m) => (m && m.awakened ? 1 : 0)),
            awt: tObj.members.map((m) => Math.round(m ? (m.awakenTimer || 0) : 0))
          };
        }
        const legArr = slot === 1 ? battle.p1TeamState : battle.p2TeamState;
        if (Array.isArray(legArr) && legArr.length) {
          return {
            ai: (slot === 1 ? battle.p1TeamIdx : battle.p2TeamIdx) || 0,
            scd: Math.round((slot === 1 ? battle.p1SwitchCd : battle.p2SwitchCd) || 0),
            hp: legArr.map((m) => Math.round(m ? (m.hp || 0) : 0)),
            rhp: legArr.map((m) => Math.round(m ? (m.redHp !== undefined ? m.redHp : (m.hp || 0)) : 0)),
            mhp: legArr.map((m) => Math.round(m ? (m.maxHp || 1000) : 1000))
          };
        }
        return null;
      };
      const t1Pack = packTeamSlot(1);
      const t2Pack = packTeamSlot(2);
      if (t1Pack) snap.t1 = t1Pack;
      if (t2Pack) snap.t2 = t2Pack;

      if (battle.ultFinish) {
        const uf = battle.ultFinish;
        snap.uf = {
          ws: uf.winner ? uf.winner.slot : 1,
          ls: uf.loser ? uf.loser.slot : 2,
          c: uf.color || '#facc15',
          t: uf.timer || 0,
          mt: uf.maxTimer || 120
        };
      }
      if (battle.phase === 'matchOver') {
        snap.win = battle.p1Wins >= battle.p2Wins ? 1 : 2;
      }

      return snap;
    }

    function applyNetSnapshot(s) {
      const battle = getBattle();
      if (!battle || !s) return;

      // Discard late in-flight snapshots from a previous match!
      if (typeof s.mg === 'number' && net.matchGen > 0 && s.mg < net.matchGen) {
        return;
      }

      // Discard stale out-of-order UDP snapshots (allow reset when seq restarts near 1)
      if (typeof s.seq === 'number') {
        if (s.seq <= net.lastSnapSeq && (net.lastSnapSeq - s.seq) < 60) {
          return;
        }
        net.lastSnapSeq = s.seq;
      }

      const sfx = getSfx();
      const chars = getCharacters();
      const assists = getAssists();
      const prevPhase = battle.phase;

      // 3v3 Leader Switch / round fighter swap + teamHp[] synchronization
      const applyTeamSlot = (pack, slot, fighterData) => {
        if (!pack) return false;
        let switched = false;
        const f = slot === 1 ? battle.p1 : battle.p2;
        if (slot === 1) battle.p1SwitchCd = pack.scd || 0;
        else battle.p2SwitchCd = pack.scd || 0;

        const tObj = battle.teams && battle.teams[slot];
        if (tObj && Array.isArray(tObj.members)) {
          tObj.switchCd = pack.scd || 0;
          if (Array.isArray(pack.hp)) {
            for (let i = 0; i < Math.min(tObj.members.length, pack.hp.length); i++) {
              const m = tObj.members[i];
              if (!m) continue;
              m.hp = pack.hp[i];
              m.displayHp = pack.hp[i];
              if (Array.isArray(pack.rhp) && typeof pack.rhp[i] === 'number') m.redHp = pack.rhp[i];
              if (Array.isArray(pack.mhp) && typeof pack.mhp[i] === 'number') m.maxHp = pack.mhp[i];
              if (Array.isArray(pack.awk)) m.awakened = !!pack.awk[i];
              if (Array.isArray(pack.awt) && typeof pack.awt[i] === 'number') m.awakenTimer = pack.awt[i];
            }
          }
          if (typeof pack.ai === 'number' && pack.ai !== tObj.activeIdx && tObj.members[pack.ai]) {
            tObj.activeIdx = pack.ai;
            if (slot === 1) battle.p1TeamIdx = pack.ai;
            else battle.p2TeamIdx = pack.ai;
            if (f) {
              f.def = tObj.members[pack.ai].def;
              f.maxHp = tObj.members[pack.ai].maxHp || f.maxHp;
            }
            switched = true;
          }
          return switched;
        }

        const legArr = slot === 1 ? battle.p1TeamState : battle.p2TeamState;
        if (Array.isArray(legArr) && Array.isArray(pack.hp)) {
          for (let i = 0; i < Math.min(legArr.length, pack.hp.length); i++) {
            if (!legArr[i]) continue;
            legArr[i].hp = pack.hp[i];
            if (Array.isArray(pack.rhp) && typeof pack.rhp[i] === 'number') legArr[i].redHp = pack.rhp[i];
            if (Array.isArray(pack.mhp) && typeof pack.mhp[i] === 'number') legArr[i].maxHp = pack.mhp[i];
          }
        }
        return switched;
      };
      const p1SwitchedByPack = s.t1 ? applyTeamSlot(s.t1, 1, s.p1) : false;
      const p2SwitchedByPack = s.t2 ? applyTeamSlot(s.t2, 2, s.p2) : false;

      if (p1SwitchedByPack || (typeof s.p1ti === 'number' && s.p1ti !== battle.p1TeamIdx && s.p1 && s.p1.cid)) {
        battle.p1TeamIdx = typeof s.p1ti === 'number' ? s.p1ti : battle.p1TeamIdx;
        if (battle.teams && battle.teams[1] && battle.teams[1].members[battle.p1TeamIdx]) {
          battle.teams[1].activeIdx = battle.p1TeamIdx;
        }
        const cIdx = s.p1 && s.p1.cid ? findCharIdxById(s.p1.cid) : -1;
        if (cIdx >= 0 && chars[cIdx]) battle.p1.def = chars[cIdx];
        if (typeof E.spawnEnhancedSubVfx === 'function') E.spawnEnhancedSubVfx(battle.p1);
        else if (typeof E.spawnCustomSubVfx === 'function') E.spawnCustomSubVfx(battle.p1);
        sfx.play('sub');
      }
      if (p2SwitchedByPack || (typeof s.p2ti === 'number' && s.p2ti !== battle.p2TeamIdx && s.p2 && s.p2.cid)) {
        battle.p2TeamIdx = typeof s.p2ti === 'number' ? s.p2ti : battle.p2TeamIdx;
        if (battle.teams && battle.teams[2] && battle.teams[2].members[battle.p2TeamIdx]) {
          battle.teams[2].activeIdx = battle.p2TeamIdx;
        }
        const cIdx = s.p2 && s.p2.cid ? findCharIdxById(s.p2.cid) : -1;
        if (cIdx >= 0 && chars[cIdx]) battle.p2.def = chars[cIdx];
        if (typeof E.spawnEnhancedSubVfx === 'function') E.spawnEnhancedSubVfx(battle.p2);
        else if (typeof E.spawnCustomSubVfx === 'function') E.spawnCustomSubVfx(battle.p2);
        sfx.play('sub');
      }

      const unpackF = (f, d) => {
        if (!f || !d) return;
        const prevX = f.x;
        const prevY = f.y;
        const prevHp = f.hp;
        const prevSub = f.subGauge;
        const prevAwk = f.awakened;
        const prevState = f.state;

        // Character ID defensive alignment
        if (d.cid && (!f.def || f.def.id !== d.cid)) {
          const cIdx = findCharIdxById(d.cid);
          if (cIdx >= 0 && chars[cIdx]) f.def = chars[cIdx];
        }

        // Detect substitution (subGauge dropped >= 90 or large instant teleport > 95px)
        const jumpDist = Math.hypot(d.x - prevX, d.y - prevY);
        const didSub = (prevSub - d.sub >= 85) && jumpDist > 40;
        if (didSub) {
          if (typeof E.spawnEnhancedSubVfx === 'function') E.spawnEnhancedSubVfx(f);
          else if (typeof E.spawnCustomSubVfx === 'function') E.spawnCustomSubVfx(f);
          sfx.play('sub');
        }

        // Smooth interpolation for regular motion; immediate snap on substitution / round reset
        if (jumpDist > 95 || s.rd !== battle.round) {
          f.x = d.x;
          f.y = d.y;
        } else {
          f.x += (d.x - f.x) * 0.65;
          f.y += (d.y - f.y) * 0.65;
        }
        f.prevY = prevY;
        f.vx = d.vx || 0;
        f.vy = d.vy || 0;
        f.facing = d.f;
        f.onPlatform = !!d.op;
        f.hp = d.hp;
        f.displayHp = d.dhp;
        if (d.mhp) f.maxHp = d.mhp;
        f.energy = d.en;
        f.subGauge = d.sub;
        f.awakenGauge = d.awg;
        f.awakened = !!d.awk;
        f.awakenTimer = d.awt || 0;
        f._netAwakenSpriteId = d.asi || (f.awakened && f.def && f.def.awakenSpriteId ? f.def.awakenSpriteId : '');
        f.state = d.st;
        f.stateTimer = d.stt;
        f.stateDur = d.sd;
        f.comboCount = d.cc;
        f.comboDisplayTimer = d.cdt;
        if (typeof d.mc === 'number') f.maxCombo = d.mc;
        if (typeof d.td === 'number') f.totalDamage = d.td;
        if (typeof d.su === 'number') f.supersUsed = d.su;
        f.invuln = d.inv || 0;
        f.freezeTimer = d.frz || 0;
        f.burnTimer = d.brn || 0;
        f.rampage = d.rmp || 0;
        f.overTired = d.ot || 0;
        f.assistCd = d.acd || 0;
        if (typeof d.sx === 'number') f.visSx = d.sx / 100;
        if (typeof d.sy === 'number') f.visSy = d.sy / 100;
        if (typeof d.rot === 'number') f.visRot = d.rot / 100;
        if (typeof d.lp === 'number') f.lastPose = d.lp;
        if (typeof d.gm === 'number') f.guardMeter = d.gm;
        f.fastFall = !!d.ff;
        f.airDash = !!d.ad;
        if (typeof d.cs === 'number') f.comboStep = d.cs;
        if (typeof d.sf === 'number') f.shieldFlash = d.sf;
        if (typeof d.ct === 'number') f.comboTaken = d.ct;
        if (typeof d.hc === 'number') f.hitConnected = !!d.hc;
        if (typeof d.acu === 'number') f.airComboUsed = !!d.acu;
        f.animTick++;

        // Guard-break shatter FX + SFX on Guest
        if (prevState !== 'guardBreak' && f.state === 'guardBreak') {
          sfx.play('guard_break');
          if (typeof window !== 'undefined' && window.VFX_V12) {
            try { window.VFX_V12.spawn('guard_shatter', { x: f.x, y: f.y - 46, facing: f.facing || 1 }); } catch (e) {}
          }
        }

        // Awakening burst FX + audio on Guest when awakening engages
        if (!prevAwk && f.awakened) {
          sfx.play('awaken');
          if (typeof E.spawnParticles === 'function') {
            E.spawnParticles(f.x, f.y - 48, 28, (f.def && f.def.awakenColor) || '#fde047', 8.5, 5.5, -0.05, 28);
          }
        }

        // Hit sparks & sound feedback on Guest when HP drops
        if (d.hp < prevHp && prevHp - d.hp >= 6) {
          sfx.play((prevHp - d.hp) >= 45 ? 'heavy' : 'hit');
          if (typeof E.spawnParticles === 'function') {
            E.spawnParticles(f.x, f.y - 46, 8, '#fde047', 6.5, 4.5, 0.12, 14);
          }
        }

        // Dash sound feedback on Guest
        if (prevState !== 'dash' && f.state === 'dash') {
          sfx.play('dash');
        }

        // Generate silky local afterimages on Guest during dash / high-speed / combo / awakened movement
        const highSpeedState = (
          f.state === 'dash' || f.state === 'fwdAtk' || f.state === 'airDownAtk' ||
          f.state === 'super' || f.state === 'upSuper' || f.state === 'downSuper' || f.state === 'airSuper' || f.state === 'subSpec' ||
          f.state === 'upAtk' || f.state === 'upAtk2' || f.state === 'upAtk3' ||
          f.state === 'downAtk2' || f.state === 'downAtk3' || f.state === 'airAtk2' || f.state === 'airAtk3'
        );
        if (Array.isArray(f.afterimages) && (highSpeedState || (f.awakened && jumpDist > 9))) {
          const pose = typeof E.getSpritePoseIndex === 'function' ? E.getSpritePoseIndex(f) : (f.lastPose || 1);
          f.afterimages.push({ x: prevX, y: prevY, facing: f.facing, pose, alpha: 0.56 });
          if (f.afterimages.length > 7) f.afterimages.shift();
        }
      };

      battle.timerFrames = s.tf;
      battle.phase = s.ph;
      battle.round = s.rd || battle.round;
      battle.bannerText = s.bt;
      battle.bannerSub = s.bs;
      battle.bannerTimer = s.btm;
      battle.p1Wins = s.p1w;
      battle.p2Wins = s.p2w;
      battle.shake = Math.max(battle.shake || 0, s.sk || 0);
      battle.skyDarken = s.sd || 0;
      if (typeof s.fa === 'number') battle.flashAlpha = Math.max(battle.flashAlpha || 0, s.fa / 100);
      if (s.fc) battle.flashColor = s.fc;
      if (typeof s.cp === 'number') battle.camPunch = Math.max(battle.camPunch || 0, s.cp / 100);
      if (typeof s.hs === 'number') battle.hitstop = s.hs;
      if (typeof s.sm === 'number') battle.slowMo = s.sm;
      if (typeof s.imf === 'number') battle.impactFrame = Math.max(battle.impactFrame || 0, s.imf);
      if (typeof s.wf === 'number') battle.windForce = s.wf;

      unpackF(battle.p1, s.p1);
      unpackF(battle.p2, s.p2);

      // Sync dynamic stage platforms (moving px, breakable broken/respawnTimer, bouncy), hazards & pickups
      if (s.stg) {
        if (typeof E.applyNewStageState === 'function') {
          E.applyNewStageState(battle, s.stg);
        } else if (typeof root !== 'undefined' && root.STAGE_NEW6_MODULE && typeof root.STAGE_NEW6_MODULE.applyNewStageState === 'function') {
          root.STAGE_NEW6_MODULE.applyNewStageState(battle, s.stg);
        } else {
          applyStageFallback(battle, s.stg);
        }
      }

      // Sync projectiles (preserving custom team3/team6 fields!)
      battle.projectiles = (s.pr || []).map((p) => ({
        kind: p.k,
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        vx: p.vx,
        vy: p.vy,
        color: p.c,
        life: p.l,
        maxLife: p.ml || 38,
        charId: p.cid || '',
        owner: p.o || 1,
        heavy: !!p.hv,
        isUlt: !!p.ul,
        unblockable: !!p.ub,
        telegraph: p.tg || 0,
        followOwner: p.fo === 1 ? battle.p1 : (p.fo === 2 ? battle.p2 : null),
        explodeRadius: p.er || 0,
        isBeam: !!p.bm,
        dir: p.dr || 0
      }));

      // Sync assists
      if (Array.isArray(s.as)) {
        battle.assists = s.as.map((a) => {
          const def = assists.find((x) => x.id === a.id) || assists[0] || { id: a.id, name: a.id, color: '#a78bfa' };
          return { owner: a.o, def, x: a.x, y: a.y, facing: a.f, timer: a.t, maxTimer: a.mt || 54, fired: true };
        });
      } else {
        battle.assists = [];
      }

      // Append synced Manga SFX (strictly zero Chinese)
      if (Array.isArray(s.msfx) && Array.isArray(battle.floatingTexts)) {
        for (let i = 0; i < s.msfx.length; i++) {
          const m = s.msfx[i];
          if (m && m.tx && !CJK_RE.test(m.tx)) {
            battle.floatingTexts.push({
              x: m.x,
              y: m.y,
              text: m.tx,
              color: m.c || '#fde047',
              size: m.sz || 24,
              vy: -0.9,
              rot: m.r || 0,
              life: m.l || 28,
              maxLife: m.l || 28
            });
            if (Array.isArray(battle.recentFloatingLog)) {
              battle.recentFloatingLog.push(m.tx);
              if (battle.recentFloatingLog.length > 60) battle.recentFloatingLog.shift();
            }
          }
        }
      }

      // Append synced VFX Bursts
      if (Array.isArray(s.vb) && Array.isArray(battle.vfxBursts)) {
        for (let i = 0; i < s.vb.length; i++) {
          const v = s.vb[i];
          battle.vfxBursts.push({
            sheet: v.sh,
            cell: v.cl,
            x: v.x,
            y: v.y,
            size: v.sz,
            life: v.l,
            maxLife: v.l,
            flipX: !!v.fx,
            rot: v.r || 0,
            grow: v.g || 1.25,
            filter: v.f || ''
          });
        }
      }

      // Append synced Ground Cracks
      if (Array.isArray(s.gc) && Array.isArray(battle.groundCracks)) {
        for (let i = 0; i < s.gc.length; i++) {
          const cr = s.gc[i];
          battle.groundCracks.push({
            x: cr.x,
            y: Math.min(GROUND_Y, cr.y),
            w: cr.w,
            color: cr.c,
            life: 165,
            maxLife: 165
          });
        }
      }

      // Sync KO-Only Ultimate Finish
      if (s.uf) {
        if (!net.lastUltFinishActive) {
          net.lastUltFinishActive = true;
          sfx.play('ko');
        }
        battle.ultFinish = {
          winner: s.uf.ws === 1 ? battle.p1 : battle.p2,
          loser: s.uf.ls === 1 ? battle.p1 : battle.p2,
          color: s.uf.c || '#facc15',
          timer: s.uf.t,
          maxTimer: s.uf.mt || 120
        };
      } else {
        net.lastUltFinishActive = false;
        battle.ultFinish = null;
      }

      // Sync Match Over modal on Guest
      if (s.ph === 'matchOver' && prevPhase !== 'matchOver') {
        if (typeof E.showResultModal === 'function') {
          E.showResultModal(s.win || (battle.p1Wins >= battle.p2Wins ? 1 : 2));
        }
      }

      if (typeof E.updateCamera === 'function') E.updateCamera();
    }

    // ------------------------------------------------------------------------
    // 60Hz MainLoop Online Tick & Input Consumption
    // ------------------------------------------------------------------------
    function consumeRemoteInput() {
      const ri = { ...net.remoteHeld, ...net.remoteTaps };
      net.remoteTaps = { atk: false, jump: false, dash: false, spec: false, sup: false, assist: false, awakenTap: false, swL: false, swR: false };
      return ri;
    }

    function stepOnlineTick() {
      const appState = getAppState();
      const battle = getBattle();
      if (!appState || appState.mode !== 'online' || !net.connected) return false;

      net.syncTick++;
      if (appState.screen !== 'battle') return true;

      if (net.role === 'host') {
        const readTi = (b, slot) => {
          if (!b) return 0;
          if (b.teams && b.teams[slot] && typeof b.teams[slot].activeIdx === 'number') return b.teams[slot].activeIdx;
          return (slot === 1 ? b.p1TeamIdx : b.p2TeamIdx) || 0;
        };

        if (typeof E.updateBattle === 'function') E.updateBattle();

        const bNow = getBattle();
        if (bNow) {
          const curUlt = !!bNow.ultFinish;
          const curP1Awk = !!(bNow.p1 && bNow.p1.awakened);
          const curP2Awk = !!(bNow.p2 && bNow.p2.awakened);
          const curP1Ti = readTi(bNow, 1);
          const curP2Ti = readTi(bNow, 2);
          const curPh = bNow.phase || '';
          const curBrokenMask = (bNow.stage && Array.isArray(bNow.stage.platforms))
            ? bNow.stage.platforms.map((p) => (p && p.breakable ? (p.broken ? '1' : '0') : '')).join('')
            : '';
          const criticalChange =
            (curUlt !== !!net._lastSentUlt) ||
            (curP1Awk !== !!net._lastSentP1Awk) ||
            (curP2Awk !== !!net._lastSentP2Awk) ||
            (curP1Ti !== net._lastSentP1Ti) ||
            (curP2Ti !== net._lastSentP2Ti) ||
            (curPh !== net._lastSentPh) ||
            (curBrokenMask !== (net._lastSentBrokenMask || ''));
          const snapEvery = net.transport === 'p2p' ? 2 : 3;
          if (criticalChange || net.syncTick % snapEvery === 0) {
            const snap = makeNetSnapshot();
            if (snap) {
              net._lastSentUlt = curUlt;
              net._lastSentP1Awk = curP1Awk;
              net._lastSentP2Awk = curP2Awk;
              net._lastSentP1Ti = curP1Ti;
              net._lastSentP2Ti = curP2Ti;
              net._lastSentPh = curPh;
              net._lastSentBrokenMask = curBrokenMask;
              sendNet({ k: 'snap', s: snap }, { reliable: criticalChange });
              net.stats.snapSent++;
              net.lastSnapshotSentAt = performance.now();
            }
          }
        }
      } else if (net.role === 'guest') {
        if (battle) {
          battle.ambientTick++;
          if (battle.flashAlpha > 0) battle.flashAlpha = Math.max(0, battle.flashAlpha - 0.045);
          if (battle.shake > 0) battle.shake = Math.max(0, battle.shake - 0.9);
          if (battle.impactFrame > 0) battle.impactFrame--;
          if (battle.bannerTimer > 0) battle.bannerTimer--;
          // Smoothly decay particles, mangaSfx, vfxBursts, groundCracks & afterimages at 60fps on Guest
          if (typeof E.updateParticles === 'function') E.updateParticles();
          [battle.p1, battle.p2].forEach((f) => {
            if (!f || !Array.isArray(f.afterimages)) return;
            for (let i = f.afterimages.length - 1; i >= 0; i--) {
              f.afterimages[i].alpha -= 0.095;
              if (f.afterimages[i].alpha <= 0) f.afterimages.splice(i, 1);
            }
          });
          if (typeof E.updateCamera === 'function') E.updateCamera();
        }

        const isDown = E.isDown || (() => false);
        const isJust = E.isJust || (() => false);
        const P1_KEYS = E.P1_KEYS || {
          left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'],
          atk: ['KeyJ'], jump: ['KeyK'], dash: ['KeyL'], spec: ['KeyU'],
          sup: ['KeyI'], assist: ['KeyO'], awakenHold: ['KeyH'],
          swL: ['KeyQ'], swR: ['KeyE']
        };
        const gp = (typeof E.getFrameGp1 === 'function' ? E.getFrameGp1() : {}) || {};
        const held = {
          l: (isDown(P1_KEYS.left) || gp.left) ? 1 : 0,
          r: (isDown(P1_KEYS.right) || gp.right) ? 1 : 0,
          u: (isDown(P1_KEYS.up) || gp.up) ? 1 : 0,
          d: (isDown(P1_KEYS.down) || gp.down) ? 1 : 0,
          aw: (isDown(P1_KEYS.awakenHold) || gp.awakenHold) ? 1 : 0
        };
        const t = net.guestPendingTaps;
        const tc = net.lastSentTapCounts;
        if (isJust(P1_KEYS.atk) || gp.atk) { t.a = 1; tc.a++; }
        if (isJust(P1_KEYS.jump) || gp.jump) { t.j = 1; tc.j++; }
        if (isJust(P1_KEYS.dash) || gp.dash) { t.s = 1; tc.s++; }
        if (isJust(P1_KEYS.spec) || gp.spec) { t.sp = 1; tc.sp++; }
        if (isJust(P1_KEYS.sup) || gp.sup) { t.su = 1; tc.su++; }
        if (isJust(P1_KEYS.assist) || gp.assist) { t.as = 1; tc.as++; }
        if (isJust(P1_KEYS.swL || ['KeyQ']) || gp.swL) { t.swL = 1; tc.swL++; }
        if (isJust(P1_KEYS.swR || ['KeyE']) || gp.swR) { t.swR = 1; tc.swR++; }
        const comboAwk = isDown(P1_KEYS.atk) && isDown(P1_KEYS.jump) && (isJust(P1_KEYS.atk) || isJust(P1_KEYS.jump));
        if (isJust(P1_KEYS.awakenHold) || gp.awakenTap || comboAwk) { t.aw = 1; tc.aw++; }

        const hasTap = !!(t.a || t.j || t.s || t.sp || t.su || t.as || t.aw || t.swL || t.swR);
        const criticalTap = !!(t.swL || t.swR || t.aw);
        const mask = `${held.l}${held.r}${held.u}${held.d}${held.aw}`;
        if (hasTap || mask !== net.guestLastMask || net.syncTick % 4 === 0) {
          net.guestLastMask = mask;
          net.inpSeqOut++;
          sendNet({
            k: 'inp',
            seq: net.inpSeqOut,
            d: held,
            t: hasTap ? { ...t } : {},
            tc: { ...tc }
          }, { reliable: criticalTap });
          net.stats.inpSent++;
          net.guestPendingTaps = { a: 0, j: 0, s: 0, sp: 0, su: 0, as: 0, aw: 0, swL: 0, swR: 0 };
        }
      }
      return true;
    }

    // ------------------------------------------------------------------------
    // Pure-JS MQTT 3.1.1 over WSS Broker Client (Streaming Parser + Heartbeat)
    // ------------------------------------------------------------------------
    function connectRoomBroker(roomCode, brokerOrder, onMsg, onDisconnect) {
      const te = new TextEncoder();
      const td = new TextDecoder();
      const encRemLen = (n) => {
        const a = [];
        do {
          let b = n % 128;
          n = Math.floor(n / 128);
          if (n > 0) b |= 128;
          a.push(b);
        } while (n > 0);
        return a;
      };
      const encStr = (s) => {
        const b = te.encode(s);
        return [(b.length >> 8) & 255, b.length & 255, ...b];
      };

      const brokers = getActiveBrokers();
      const topic = 'naruto-storm-hd2d-v11/r/' + roomCode;
      const myUid = 'u' + Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(2, 10);
      const clientId = 'ns11' + myUid; // Strictly alphanumeric <= 23 chars per MQTT 3.1.1 spec!
      const myGen = net.sessionGen;
      const order = Array.isArray(brokerOrder)
        ? brokerOrder.filter((i) => i >= 0 && i < brokers.length)
        : (typeof brokerOrder === 'number' && brokerOrder >= 0 && brokerOrder < brokers.length
          ? [brokerOrder]
          : brokers.map((_, i) => i));

      if (!order.length && brokers.length) order.push(0);

      const tryPos = (pos) => new Promise((resolve, reject) => {
        if (myGen !== net.sessionGen) { reject(new Error('CANCELLED')); return; }
        if (pos >= order.length) { reject(new Error('BROKER_FAIL')); return; }

        const bIdx = order[pos];
        const broker = brokers[bIdx];
        setNetDiag(`📡 連線至雲端伺服器 ${broker.name} (${pos + 1}/${order.length})...`);

        let settled = false;
        let rxBuf = new Uint8Array(0);
        let ws;
        try {
          ws = new WebSocket(broker.url, ['mqtt']);
        } catch (err) {
          net.stats.brokerRetries++;
          tryPos(pos + 1).then(resolve, reject);
          return;
        }
        ws.binaryType = 'arraybuffer';

        const failAndNext = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          try { ws.close(); } catch (_) {}
          if (myGen !== net.sessionGen) { reject(new Error('CANCELLED')); return; }
          net.stats.brokerRetries++;
          tryPos(pos + 1).then(resolve, reject);
        };

        const timer = setTimeout(failAndNext, 3800);
        ws.onerror = failAndNext;
        ws.onclose = () => {
          if (!settled) {
            failAndNext();
            return;
          }
          if (net.ws === ws && myGen === net.sessionGen && !net.intentionalClose && typeof onDisconnect === 'function') {
            onDisconnect(broker.name);
          }
        };

        ws.onopen = () => {
          if (myGen !== net.sessionGen) { try { ws.close(); } catch (_) {} return; }
          // MQTT 3.1.1 CONNECT: Protocol="MQTT", Level=4, CleanSession=1 (0x02), KeepAlive=60s
          const body = [...encStr('MQTT'), 4, 2, 0, 60, ...encStr(clientId)];
          ws.send(new Uint8Array([0x10, ...encRemLen(body.length), ...body]));
        };

        const handleBytes = (chunk) => {
          if (myGen !== net.sessionGen) return;
          // Append to streaming buffer in case a broker splits/coalesces MQTT packets across WS frames
          const merged = new Uint8Array(rxBuf.length + chunk.length);
          merged.set(rxBuf, 0);
          merged.set(chunk, rxBuf.length);
          let off = 0;

          while (off < merged.length) {
            const startOff = off;
            if (off + 2 > merged.length) break;
            const hdr = merged[off++];
            let mult = 1;
            let rlen = 0;
            let byte = 0;
            let completeLen = false;
            let lenBytes = 0;
            while (off < merged.length && lenBytes < 4) {
              byte = merged[off++];
              lenBytes++;
              rlen += (byte & 127) * mult;
              mult *= 128;
              if ((byte & 128) === 0) { completeLen = true; break; }
            }
            if (!completeLen) { off = startOff; break; }
            const end = off + rlen;
            if (end > merged.length) { off = startOff; break; }

            const ptype = hdr & 0xF0;
            if (ptype === 0x20 && !settled) {
              // CONNACK: verify return code == 0
              const rc = (rlen >= 2) ? merged[off + 1] : 0;
              if (rc !== 0) { failAndNext(); return; }
              const subBody = [0, 1, ...encStr(topic), 0];
              ws.send(new Uint8Array([0x82, ...encRemLen(subBody.length), ...subBody]));
            } else if (ptype === 0x90 && !settled) {
              // SUBACK: verify return code !== 0x80
              const subRc = (rlen >= 3) ? merged[off + 2] : 0;
              if (subRc === 0x80) { failAndNext(); return; }
              settled = true;
              clearTimeout(timer);
              net.intentionalClose = false;
              net.ws = ws;
              net.brokerIdx = bIdx;
              net.brokerName = broker.name;

              const pub = (obj) => {
                if (ws.readyState !== 1) return;
                const payload = te.encode(JSON.stringify({ ...obj, uid: myUid }));
                const pb = [...encStr(topic), ...payload];
                ws.send(new Uint8Array([0x30, ...encRemLen(pb.length), ...pb]));
              };
              net.pub = pub;

              // MQTT PINGREQ heartbeat every 15s (keeps room alive & tracks broker RTT)
              if (net.pingTimer) clearInterval(net.pingTimer);
              const sendMqttPing = () => {
                if (ws.readyState === 1) {
                  try {
                    net.lastPingReqAt = performance.now();
                    ws.send(new Uint8Array([0xC0, 0x00]));
                    net.stats.mqttPingSent++;
                  } catch (_) {}
                }
              };
              // Send an initial broker PINGREQ shortly after subscribe to measure broker RTT right away
              setTimeout(sendMqttPing, 250);
              net.pingTimer = setInterval(sendMqttPing, 15000);

              resolve({ pub, ws, brokerIdx: bIdx, brokerName: broker.name, topic, clientId });
            } else if (ptype === 0xD0) {
              // PINGRESP
              net.stats.mqttPongRecv++;
              net.lastBrokerPongAt = performance.now();
              if (net.lastPingReqAt > 0) {
                net.brokerPingMs = Math.max(1, Math.round(net.lastBrokerPongAt - net.lastPingReqAt));
                if (net.connected && net.pingMs === 0) updateNetBadge();
              }
            } else if (ptype === 0x30) {
              // PUBLISH
              let p = off;
              if (p + 2 <= end) {
                const tl = (merged[p] << 8) | merged[p + 1];
                p += 2 + tl;
                if ((hdr & 0x06) !== 0) p += 2; // QoS > 0 packet id
                if (p <= end) {
                  try {
                    const msg = JSON.parse(td.decode(merged.subarray(p, end)));
                    if (msg && msg.uid !== myUid) onMsg(msg);
                  } catch (_) {}
                }
              }
            }
            off = end;
          }
          rxBuf = off < merged.length ? merged.slice(off) : new Uint8Array(0);
        };

        ws.onmessage = (ev) => {
          if (ev.data instanceof ArrayBuffer) {
            handleBytes(new Uint8Array(ev.data));
          } else if (ev.data && typeof ev.data.arrayBuffer === 'function') {
            ev.data.arrayBuffer().then((ab) => handleBytes(new Uint8Array(ab))).catch(() => {});
          }
        };
      });

      return tryPos(0);
    }

    // ------------------------------------------------------------------------
    // Clipboard & Manual WebRTC Fallback Helpers
    // ------------------------------------------------------------------------
    async function waitIceComplete(pc, maxMs) {
      const limit = maxMs || 3000;
      if (pc.iceGatheringState === 'complete') return;
      await new Promise((res) => {
        const done = () => {
          pc.removeEventListener('icegatheringstatechange', onSt);
          pc.removeEventListener('icecandidate', onCand);
          clearTimeout(tm);
          res();
        };
        const onSt = () => { if (pc.iceGatheringState === 'complete') done(); };
        const onCand = (ev) => {
          if (ev.candidate && ev.candidate.candidate && ev.candidate.candidate.includes('srflx')) {
            setTimeout(done, 220);
          }
        };
        pc.addEventListener('icegatheringstatechange', onSt);
        pc.addEventListener('icecandidate', onCand);
        const tm = setTimeout(done, limit);
      });
    }

    async function copyReliable(text, sourceEl, okMsg) {
      if (!text) { setNetStatus('⚠️ 目前沒有可複製的內容，請先建立房間或產生代碼！'); return false; }
      let copied = false;
      if (sourceEl && (sourceEl.tagName === 'TEXTAREA' || sourceEl.tagName === 'INPUT')) {
        try { sourceEl.focus(); sourceEl.select(); sourceEl.setSelectionRange(0, text.length); } catch (_) {}
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          copied = true;
        }
      } catch (_) {}
      if (!copied) {
        let tmp = null;
        try {
          let target = (sourceEl && (sourceEl.tagName === 'TEXTAREA' || sourceEl.tagName === 'INPUT')) ? sourceEl : null;
          if (!target) {
            tmp = document.createElement('textarea');
            tmp.value = text;
            tmp.style.cssText = 'position:fixed;left:0;top:0;opacity:0.01;user-select:text;';
            document.body.appendChild(tmp);
            target = tmp;
          }
          target.focus();
          target.select();
          target.setSelectionRange(0, text.length);
          copied = document.execCommand('copy');
        } catch (_) {}
        if (tmp) tmp.remove();
      }
      getSfx().play('select');
      setNetStatus(copied ? okMsg : '⚠️ 預覽框限制自動複製：已幫你全選內容，請直接按 Ctrl+C（Mac 按 Cmd+C）！');
      return copied;
    }

    function downloadGameHtml() {
      const clone = document.documentElement.cloneNode(true);
      clone.querySelectorAll('.overlay.modal-bg').forEach((el) => el.classList.remove('show'));
      clone.querySelectorAll('.screen').forEach((el) => el.classList.remove('active'));
      const ts = clone.querySelector('#titleScreen');
      if (ts) ts.classList.add('active');
      ['hostOfferOut', 'hostAnswerIn', 'joinOfferIn', 'joinAnswerOut', 'quickJoinInput'].forEach((id) => {
        const el = clone.querySelector('#' + id);
        if (el) el.value = '';
      });
      ['quickRoomBox', 'netHostBox', 'netJoinBox', 'netReconnectBar', 'netDisconnectToast'].forEach((id) => {
        const el = clone.querySelector('#' + id);
        if (el) el.style.display = 'none';
      });
      const blob = new Blob(['<!DOCTYPE html>\n' + clone.outerHTML], { type: 'text/html;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'NARUTO_STORM_HD2D_85人連線版.html';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      getSfx().play('select');
      setNetStatus('✅ 已下載遊戲檔！傳給朋友雙擊打開就能用 5 碼房號開戰！');
    }

    function switchNetTab(tab) {
      const isQ = tab === 'quick';
      const qp = document.getElementById('netQuickPanel');
      const mp = document.getElementById('netManualPanel');
      const tq = document.getElementById('netTabQuick');
      const tm = document.getElementById('netTabManual');
      if (qp) qp.style.display = isQ ? 'block' : 'none';
      if (mp) mp.style.display = isQ ? 'none' : 'block';
      if (tq) tq.className = isQ ? 'btn primary' : 'btn';
      if (tm) tm.className = isQ ? 'btn' : 'btn primary';
    }

    // ------------------------------------------------------------------------
    // Quick 5-Digit Host (1P) & Guest (2P) Flows
    // ------------------------------------------------------------------------
    async function startQuickHost() {
      closeNet();
      hideReconnectUI();
      net.role = 'host';
      const myGen = net.sessionGen;
      const rand4 = String(Math.floor(1000 + Math.random() * 9000));
      const roomBox = document.getElementById('quickRoomBox');
      const roomCodeEl = document.getElementById('quickRoomCode');
      if (roomBox) roomBox.style.display = 'block';
      if (roomCodeEl) roomCodeEl.textContent = '.....';
      setNetStatus('⏳ 正在開啟雲端房間，請稍候 1 秒...');

      try {
        let guestJoined = false;
        let pcStarted = false;

        const startP2PUpgrade = async (pub) => {
          if (pcStarted || typeof RTCPeerConnection === 'undefined') return;
          pcStarted = true;
          try {
            net.pendingIce = [];
            net.remoteDescReady = false;
            net.pc = new RTCPeerConnection(ICE_CFG);
            attachPcTelemetry(net.pc);
            net.pc.onicecandidate = (ev) => {
              if (ev.candidate) {
                pub({ type: 'ice', c: ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate });
              }
            };
            bindDataChannel(net.pc.createDataChannel('naruto-p2p', { ordered: false, maxRetransmits: 0 }));
            bindCtrlChannel(net.pc.createDataChannel('naruto-ctrl', { ordered: true }));
            const offer = await net.pc.createOffer();
            await net.pc.setLocalDescription(offer);
            pub({ type: 'offer', sdp: encodeSignal(net.pc.localDescription) });
          } catch (_) {}
        };

        const brokers = getActiveBrokers();
        let sig = null;
        for (let bIdx = 0; bIdx < brokers.length; bIdx++) {
          if (myGen !== net.sessionGen) return;
          const prefix = String(brokers[bIdx].id || (bIdx + 1));
          const tryCode = prefix + rand4;
          try {
            sig = await connectRoomBroker(
              tryCode,
              [bIdx],
              async (msg) => {
                if (myGen !== net.sessionGen) return;
                if (msg.type === 'game') { onGameNetMessage(msg.m); return; }
                if (msg.type === 'join') {
                  sig.pub({ type: 'welcome', broker: sig.brokerName, code: tryCode });
                  if (!guestJoined) {
                    guestJoined = true;
                    setNetDiag(`🟢 好友 2P 已進入房間 ${tryCode}！${sig.brokerName} 雲端直連中（背景自動升級P2P）`);
                    enterOnlineLobby('relay');
                    startP2PUpgrade(sig.pub);
                  } else if (net.connected) {
                    // Guest reconnected or re-sent join: re-sync current lobby state
                    sendSelectSync(true);
                  }
                } else if (msg.type === 'answer' && net.pc) {
                  try {
                    await net.pc.setRemoteDescription(new RTCSessionDescription(decodeSignal(msg.sdp)));
                    net.remoteDescReady = true;
                    await flushPendingIce(net.pc);
                  } catch (_) {}
                } else if (msg.type === 'ice' && net.pc && msg.c) {
                  await queueOrAddIceCandidate(net.pc, msg.c);
                }
              },
              (bName) => {
                // Unexpected WS disconnect
                if (net.dc && net.dc.readyState === 'open') {
                  setNetDiag(`⚡ P2P 直連維持中（${bName} 中繼已離線）`);
                } else if (net.connected) {
                  net.connected = false;
                  updateNetBadge();
                  showReconnectUI(`雲端伺服器 ${bName} 連線中斷，請重新開房或重連`, true);
                } else {
                  showReconnectUI(`等待中的房間已逾時離線（${bName}），請點擊重開房間`, false);
                }
              }
            );
            net.roomCode = tryCode;
            break;
          } catch (_) {}
        }

        if (!sig) throw new Error('ALL_BROKERS_FAILED');
        if (roomCodeEl) roomCodeEl.textContent = net.roomCode;
        setNetStatus(`✅ 房間 ${net.roomCode} 已開啟！把「${net.roomCode}」告訴朋友輸入即可秒連！`);
        setNetDiag(`🟢 已連上 ${sig.brokerName}（心跳保活運作中・等待好友輸入 ${net.roomCode}）`);
      } catch (_) {
        if (myGen !== net.sessionGen) return;
        showReconnectUI('無法連上公開雲端伺服器（EMQX / HiveMQ / Mosquitto），可重試或改用「手動邀請碼」', false);
        setNetDiag('🔴 雲端伺服器全線連線失敗（可能受網路防火牆限制）');
      }
    }

    async function startQuickJoin(explicitCode) {
      const inp = document.getElementById('quickJoinInput');
      const raw = String(explicitCode !== undefined ? explicitCode : (inp ? inp.value : '')).replace(/\D/g, '');
      if (raw.length < 4) {
        setNetStatus('❌ 請輸入房主提供的 5 位數字房號！');
        return;
      }
      if (inp) inp.value = raw;
      closeNet();
      hideReconnectUI();
      net.role = 'guest';
      net.roomCode = raw;
      const myGen = net.sessionGen;

      const brokers = getActiveBrokers();
      let pinnedIdx = 0;
      if (raw.length === 5) {
        const prefixNum = Number(raw[0]);
        if (prefixNum >= 1 && prefixNum <= brokers.length) pinnedIdx = prefixNum - 1;
      }
      // Build priority order: pinned broker first, then remaining brokers for cross-broker fallback!
      const brokerOrder = [pinnedIdx];
      for (let i = 0; i < brokers.length; i++) {
        if (i !== pinnedIdx) brokerOrder.push(i);
      }

      setNetStatus(`⏳ 正在進入房間 ${raw}...`);

      let joined = false;
      const attemptOnBroker = async (orderIdx) => {
        if (myGen !== net.sessionGen || joined) return;
        if (orderIdx >= brokerOrder.length) {
          showReconnectUI(`找不到房號 ${raw}（房間可能已過期或房主已關閉視窗）`, false);
          setNetDiag(`🔴 已輪詢全部 ${brokerOrder.length} 台伺服器皆無回應，請確認房號後重試`);
          return;
        }
        const bIdx = brokerOrder[orderIdx];
        if (net.sigTimer) { clearInterval(net.sigTimer); net.sigTimer = null; }
        if (net.joinTimeout) { clearTimeout(net.joinTimeout); net.joinTimeout = null; }
        if (net.ws) {
          net.intentionalClose = true;
          try { net.ws.close(); } catch (_) {}
          net.ws = null;
        }

        let sig;
        try {
          sig = await connectRoomBroker(
            raw,
            [bIdx],
            async (msg) => {
              if (myGen !== net.sessionGen) return;
              if (msg.type === 'game') { onGameNetMessage(msg.m); return; }
              if (msg.type === 'welcome' && !joined) {
                joined = true;
                if (net.sigTimer) { clearInterval(net.sigTimer); net.sigTimer = null; }
                if (net.joinTimeout) { clearTimeout(net.joinTimeout); net.joinTimeout = null; }
                setNetDiag(`🟢 已連線房間 ${raw}（${sig.brokerName} 雲端直連・背景自動升級P2P）`);
                enterOnlineLobby('relay');
              } else if (msg.type === 'offer') {
                try {
                  if (net.pc) { try { net.pc.close(); } catch (_) {} }
                  net.pendingIce = [];
                  net.remoteDescReady = false;
                  net.pc = new RTCPeerConnection(ICE_CFG);
                  attachPcTelemetry(net.pc);
                  net.pc.onicecandidate = (ev) => {
                    if (ev.candidate) {
                      sig.pub({ type: 'ice', c: ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate });
                    }
                  };
                  net.pc.ondatachannel = (ev) => bindDataChannel(ev.channel);
                  await net.pc.setRemoteDescription(new RTCSessionDescription(decodeSignal(msg.sdp)));
                  net.remoteDescReady = true;
                  await flushPendingIce(net.pc);
                  const ans = await net.pc.createAnswer();
                  await net.pc.setLocalDescription(ans);
                  sig.pub({ type: 'answer', sdp: encodeSignal(net.pc.localDescription) });
                } catch (_) {}
              } else if (msg.type === 'ice' && net.pc && msg.c) {
                await queueOrAddIceCandidate(net.pc, msg.c);
              }
            },
            (bName) => {
              if (!joined) return;
              if (net.dc && net.dc.readyState === 'open') {
                setNetDiag(`⚡ P2P 直連維持中（${bName} 中繼已離線）`);
              } else if (net.connected) {
                net.connected = false;
                updateNetBadge();
                showReconnectUI(`與雲端伺服器 ${bName} 連線中斷，點此重連房號 ${raw}`, true);
              }
            }
          );
        } catch (_) {
          if (myGen !== net.sessionGen || joined) return;
          net.stats.brokerRetries++;
          return attemptOnBroker(orderIdx + 1);
        }

        if (myGen !== net.sessionGen || joined) return;
        setNetDiag(`📡 已連上 ${sig.brokerName}，正在呼叫房號 ${raw}...`);
        sig.pub({ type: 'join' });
        net.sigTimer = setInterval(() => {
          if (!joined && myGen === net.sessionGen && sig.ws.readyState === 1) {
            sig.pub({ type: 'join' });
          }
        }, 900);

        const waitMs = orderIdx === 0 ? 4500 : 3500;
        net.joinTimeout = setTimeout(() => {
          if (joined || myGen !== net.sessionGen) return;
          if (orderIdx + 1 < brokerOrder.length) {
            setNetStatus(`🔄 ${sig.brokerName} 尚無回應，自動跨服搜尋房號 ${raw}...`);
            setNetDiag(`🟡 ${sig.brokerName} 找不到房號 ${raw}，正在跨試備援伺服器...`);
            net.stats.brokerRetries++;
            attemptOnBroker(orderIdx + 1);
          } else {
            showReconnectUI(`找不到房號 ${raw}：請確認房主還沒關掉視窗，且兩邊都開啟最新版遊戲檔！`, false);
            setNetDiag(`🟡 已連上 ${sig.brokerName} 但房號 ${raw} 尚無回應（點「一鍵重新連線」可再試）`);
          }
        }, waitMs);
      };

      await attemptOnBroker(0);
    }

    // ------------------------------------------------------------------------
    // URL #room=XXXXX / ?room=XXXXX Auto-Join
    // ------------------------------------------------------------------------
    let _autoJoinScheduledCode = '';
    function checkUrlAutoJoin() {
      const code = parseRoomFromUrl();
      if (!code) return false;
      const inp = document.getElementById('quickJoinInput');
      const modal = document.getElementById('onlineModal');
      switchNetTab('quick');
      if (inp) inp.value = code;
      if (modal) modal.classList.add('show');
      if (isAutoJoinDisabled()) {
        setNetStatus(`🎉 已偵測到邀請房號 ${code}！點右下「🚀 輸入房號立即開戰」即可連線！`);
        return true;
      }
      if (_autoJoinScheduledCode === code || (net.role === 'guest' && net.roomCode === code)) {
        return true;
      }
      _autoJoinScheduledCode = code;
      setNetStatus(`🎉 已偵測到邀請房號 ${code}！正在自動加入房間...`);
      setTimeout(() => {
        if (!net.connected && (!net.role || net.roomCode !== code)) {
          startQuickJoin(code);
        }
      }, 150);
      return true;
    }

    // ------------------------------------------------------------------------
    // Bind All UI Elements (Preserving 100% of Original DOM IDs!)
    // ------------------------------------------------------------------------
    function bindUI() {
      ensureReconnectUI();
      const sfx = getSfx();

      const byId = (id) => document.getElementById(id);
      if (byId('downloadGameBtn')) byId('downloadGameBtn').onclick = downloadGameHtml;
      if (byId('netTabQuick')) byId('netTabQuick').onclick = () => { sfx.play('select'); switchNetTab('quick'); };
      if (byId('netTabManual')) byId('netTabManual').onclick = () => { sfx.play('select'); switchNetTab('manual'); };
      if (byId('modeOnline')) {
        byId('modeOnline').onclick = () => {
          sfx.play('select');
          switchNetTab('quick');
          const m = byId('onlineModal');
          if (m) m.classList.add('show');
        };
      }
      if (byId('netCloseBtn')) {
        byId('netCloseBtn').onclick = () => {
          const m = byId('onlineModal');
          if (m) m.classList.remove('show');
        };
      }
      if (byId('quickJoinInput')) {
        byId('quickJoinInput').addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && byId('quickJoinBtn')) byId('quickJoinBtn').click();
        });
      }
      if (byId('quickHostBtn')) byId('quickHostBtn').onclick = () => startQuickHost();
      if (byId('quickJoinBtn')) byId('quickJoinBtn').onclick = () => startQuickJoin();

      if (byId('copyRoomCodeBtn')) {
        byId('copyRoomCodeBtn').onclick = () => {
          const code = net.roomCode || (byId('quickRoomCode') ? byId('quickRoomCode').textContent.trim() : '');
          const isWeb = location.protocol === 'http:' || location.protocol === 'https:';
          const relayQuery = customRelayBrokers ? `?relay=${encodeURIComponent(customRelayBrokers.map((b) => b.url).join(','))}` : '';
          const text = isWeb ? `${location.origin}${location.pathname}${relayQuery}#room=${code}` : code;
          copyReliable(
            text,
            null,
            isWeb
              ? `✅ 已複製邀請連結（房號 ${code}）！朋友點開自動加入！`
              : `✅ 已複製房號「${code}」！傳給朋友輸入就能直接開打！`
          );
        };
      }

      // Manual WebRTC Offer / Answer fallback (preserved 100%)
      ['hostOfferOut', 'joinAnswerOut'].forEach((id) => {
        const el = byId(id);
        if (el) {
          el.addEventListener('click', () => {
            el.focus();
            el.select();
            el.setSelectionRange(0, el.value.length);
          });
        }
      });

      if (byId('netHostBtn')) {
        byId('netHostBtn').onclick = async () => {
          closeNet();
          hideReconnectUI();
          net.role = 'host';
          if (byId('netHostBox')) byId('netHostBox').style.display = 'block';
          if (byId('netJoinBox')) byId('netJoinBox').style.display = 'none';
          setNetStatus('⏳ 正在收集公網連線位址（約 2 秒）...');
          net.pc = new RTCPeerConnection(ICE_CFG);
          attachPcTelemetry(net.pc);
          bindDataChannel(net.pc.createDataChannel('naruto-p2p', { ordered: false, maxRetransmits: 0 }));
          bindCtrlChannel(net.pc.createDataChannel('naruto-ctrl', { ordered: true }));
          const offer = await net.pc.createOffer();
          await net.pc.setLocalDescription(offer);
          await waitIceComplete(net.pc, 2800);
          const out = byId('hostOfferOut');
          if (out) {
            out.value = encodeSignal(net.pc.localDescription);
            out.focus();
            out.select();
          }
          setNetStatus('✅ 邀請碼已產生！點「一鍵複製邀請碼」傳給朋友');
        };
      }

      if (byId('hostConnectBtn')) {
        byId('hostConnectBtn').onclick = async () => {
          try {
            const ans = decodeSignal(byId('hostAnswerIn').value);
            await net.pc.setRemoteDescription(new RTCSessionDescription(ans));
            net.remoteDescReady = true;
            setNetStatus('🔗 正在建立 P2P 直連，請稍候...');
          } catch (_) {
            setNetStatus('❌ 回應碼格式錯誤，請確認完整複製！');
          }
        };
      }

      if (byId('netJoinBtn')) {
        byId('netJoinBtn').onclick = () => {
          closeNet();
          hideReconnectUI();
          net.role = 'guest';
          if (byId('netHostBox')) byId('netHostBox').style.display = 'none';
          if (byId('netJoinBox')) byId('netJoinBox').style.display = 'block';
          setNetStatus('請貼上房主傳來的邀請碼，然後點「產生我的回應碼」');
        };
      }

      if (byId('joinMakeAnsBtn')) {
        byId('joinMakeAnsBtn').onclick = async () => {
          const raw = (byId('joinOfferIn') ? byId('joinOfferIn').value : '').trim();
          if (/^\d{4,6}$/.test(raw)) {
            switchNetTab('quick');
            startQuickJoin(raw);
            return;
          }
          try {
            const offer = decodeSignal(raw);
            setNetStatus('⏳ 正在產生 P2P 回應碼（約 2 秒）...');
            net.pc = new RTCPeerConnection(ICE_CFG);
            attachPcTelemetry(net.pc);
            net.pc.ondatachannel = (ev) => bindDataChannel(ev.channel);
            await net.pc.setRemoteDescription(new RTCSessionDescription(offer));
            net.remoteDescReady = true;
            const ans = await net.pc.createAnswer();
            await net.pc.setLocalDescription(ans);
            await waitIceComplete(net.pc, 2800);
            const out = byId('joinAnswerOut');
            if (out) {
              out.value = encodeSignal(net.pc.localDescription);
              out.focus();
              out.select();
            }
            setNetStatus('✅ 回應碼已產生！點「一鍵複製回應碼」傳回給房主');
          } catch (_) {
            setNetStatus('❌ 邀請碼格式錯誤（若是 5 位數字房號，請切到「房號快速連線」輸入！）');
          }
        };
      }

      if (byId('copyOfferBtn')) {
        byId('copyOfferBtn').onclick = () => {
          const el = byId('hostOfferOut');
          copyReliable(el ? el.value : '', el, '✅ 已成功複製邀請碼！快傳給朋友吧！');
        };
      }
      if (byId('copyAnswerBtn')) {
        byId('copyAnswerBtn').onclick = () => {
          const el = byId('joinAnswerOut');
          copyReliable(el ? el.value : '', el, '✅ 已成功複製回應碼！傳回給房主即刻開打！');
        };
      }

      // Listen for URL #room=XXXXX on initial load AND dynamic hashchange
      if (typeof window !== 'undefined') {
        window.addEventListener('hashchange', () => { _autoJoinScheduledCode = ''; checkUrlAutoJoin(); });
        window.addEventListener('beforeunload', () => {
          if (net.connected) {
            try { sendNet({ k: 'bye' }, { reliable: true }); } catch (_) {}
          }
        });
      }
      checkUrlAutoJoin();
    }

    // ------------------------------------------------------------------------
    // Telemetry / Inspection Snapshot for __STORM_INSPECT__ & E2E Tests
    // ------------------------------------------------------------------------
    function getInspectState() {
      const appState = getAppState();
      const battle = getBattle();
      const is3 = getOnlineIs3v3(appState);
      const stagePl = (battle && battle.stage && Array.isArray(battle.stage.platforms))
        ? battle.stage.platforms.map((p) => ({
            x: Math.round(p.x),
            px: Math.round(p.x),
            y: p.y,
            moving: !!p.moving,
            breakable: !!p.breakable,
            broken: !!p.broken,
            respawnTimer: p.respawnTimer || 0,
            hp: typeof p.hp === 'number' ? Math.round(p.hp) : null
          }))
        : [];
      const readTeamInspect = (slot) => {
        const t = battle && battle.teams && battle.teams[slot];
        if (t && Array.isArray(t.members)) {
          return {
            activeIdx: t.activeIdx || 0,
            switchCd: Math.round(t.switchCd || 0),
            hp: t.members.map((m) => Math.round(m ? (m.hp || 0) : 0))
          };
        }
        return {
          activeIdx: battle ? ((slot === 1 ? battle.p1TeamIdx : battle.p2TeamIdx) || 0) : 0,
          switchCd: battle ? Math.round((slot === 1 ? battle.p1SwitchCd : battle.p2SwitchCd) || 0) : 0,
          hp: []
        };
      };
      const t1Info = readTeamInspect(1);
      const t2Info = readTeamInspect(2);
      return {
        netRole: net.role,
        netTransport: net.transport,
        netConnected: net.connected,
        netPingMs: net.pingMs,
        netBrokerPingMs: net.brokerPingMs,
        netRoomCode: net.roomCode,
        netBrokerName: net.brokerName,
        netBrokerIdx: net.brokerIdx,
        netIceState: net.iceState,
        netP2PState: net.p2pState,
        netCustomRelay: net.customRelay,
        netDisconnectedReason: net.disconnectedReason,
        netLastSnapSeq: net.lastSnapSeq,
        netPeerAliveMs: net.lastPeerMsgAt > 0 ? Math.round(performance.now() - net.lastPeerMsgAt) : -1,
        netStats: { ...net.stats },
        platforms: stagePl,
        hazardsCount: battle && battle.hazards ? battle.hazards.length : 0,
        pickupsCount: battle && battle.pickups ? battle.pickups.length : 0,
        floatingTextsCount: battle && battle.floatingTexts ? battle.floatingTexts.length : 0,
        ultFinishActive: !!(battle && battle.ultFinish),
        onlineFormat: is3 ? '3v3' : '1v1',
        onlineIsTurns: is3,
        isTurns: !!(battle && battle.isTurns),
        p1TeamActiveIdx: t1Info.activeIdx,
        p2TeamActiveIdx: t2Info.activeIdx,
        p1TeamHp: t1Info.hp,
        p2TeamHp: t2Info.hp,
        p1SwitchCd: t1Info.switchCd,
        p2SwitchCd: t2Info.switchCd
      };
    }

    return {
      net,
      MQTT_BROKERS,
      ICE_CFG,
      getActiveBrokers,
      encodeSignal,
      decodeSignal,
      setNetStatus,
      setNetDiag,
      updateNetBadge,
      closeSig,
      closeNet,
      sendNet,
      sendImmediatePing,
      setOnlineFormat,
      sendSelectSync,
      sendStartBattle,
      syncOnlineSelectUI,
      onGameNetMessage,
      enterOnlineLobby,
      bindDataChannel,
      bindCtrlChannel,
      makeNetSnapshot,
      applyNetSnapshot,
      stepOnlineTick,
      consumeRemoteInput,
      connectRoomBroker,
      startQuickHost,
      startQuickJoin,
      triggerFriendlyReconnect,
      showReconnectUI,
      hideReconnectUI,
      checkUrlAutoJoin,
      downloadGameHtml,
      switchNetTab,
      bindUI,
      getInspectState,
      findCharIdxById,
      findStageIdxById
    };
  }

  const exported = {
    DEFAULT_MQTT_BROKERS,
    DEFAULT_ICE_CFG,
    parseRelayParam,
    parseRoomFromUrl,
    encodeSignal,
    decodeSignal,
    createNetcodeV2
  };

  if (typeof window !== 'undefined') {
    window.NETCODE_V2 = exported;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
