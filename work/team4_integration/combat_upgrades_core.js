  // =====================================================================
  // === V12 CORE COMBAT MODULE (owned by core-combat) ===================
  // Injected INSIDE the game IIFE by build_game.py (after the Team-3 VFX
  // module), so it can reference battle / sfx / spawn* / IMG_PORTRAITS.
  //  - Storm-style guard durability + guard-break stun (replaces rampage 'tired')
  //  - Shield flash on successful block (cracks / red tint as durability drops)
  //  - Super Flash cut-in freeze (window.SUPER_FLASH)
  //  - Victory pose + camera hook (window.V12_VICTORY)
  //  - Chakra gain tuning, dash/air-dash/fast-fall tuning constants
  //  - Neji ultimate nerf (no lock-on, no invulnerability spam)
  //  - Fighter draw hook for anim-pipeline (window.ANIM_V12.drawFighter)
  // =====================================================================
  const V12_TUNING = {
    GUARD_MAX: 100,
    GUARD_REGEN: 0.42,          // per frame while not guarding (after delay)
    GUARD_REGEN_DELAY: 45,      // frames after last block before regen starts
    GUARD_BREAK_STUN: 105,      // ~1.75s @60fps
    DASH_CD: 34,                // frames between dashes
    DASH_FRAMES: 14,
    DASH_SPEED: 19.5,
    DASH_SPEED_AWK: 22.5,
    DASH_DECAY: 0.93,
    AIR_DASHES: 1,              // per airtime, reset on landing
    FASTFALL_VY: 15.5,
    FASTFALL_MIN_AIR: 7,        // frames airborne before fast-fall allowed (unless past apex)
    CHAKRA_HIT_ATK: 2.6, CHAKRA_HEAVY_ATK: 4.2,
    CHAKRA_HIT_DEF: 2.2, CHAKRA_HEAVY_DEF: 3.5,
    CHAKRA_GUARD_ATK: 1.3, CHAKRA_GUARD_DEF: 2.0,
    REGEN_MULT: 0.25,           // passive role regen multiplier (~4x slower)
    SUPER_FLASH_FRAMES: 78,
    SUPER_BANNER_FRAMES: 75,
    SHIELD_FLASH_FRAMES: 9,
    VICTORY_FRAMES: 120,
    VICTORY_DELAY: 36,
    VICTORY_CAM_ZOOM: 1.28,
    WHIFF_RECOVERY_EXTRA: 5,
    ANTI_INFINITE_KNOCKDOWN_HIT: 8,
    ANTI_INFINITE_GRACE_FRAMES: 10,
    KNOCKDOWN_FRAMES: 38,
    WAKEUP_INVULN_FRAMES: 24,
    SUB_INVULN_FRAMES: 14,
    COMBO_DMG_SCALE_STEP: 0.08,
    COMBO_DMG_SCALE_MIN: 0.45,
    AIR_ATK_CD: 12,
    AIR_HOVER_VY: -1.5,
    COUNTER_PUNISH_DMG_MULT: 1.12,
    MOVE_FEED_FRAMES: 150
  };
  const V12_MELEE_HITSTUN_MIN = {
    atk1: 24, atk2: 26, atk3: 28, atk4: 35,
    fwdAtk: 28,
    upAtk: 28, upAtk2: 28, upAtk3: 34,
    downAtk: 26, downAtk2: 28, downAtk3: 34,
    airAtk: 26, airAtk2: 26, airAtk3: 32, airDownAtk: 30
  };
  function v12GetMeleeHitstun(moveState, specHitstun) {
    const minHs = V12_MELEE_HITSTUN_MIN[moveState] || 24;
    return Math.max(minHs, specHitstun || 0);
  }
  window.V12_TUNING = V12_TUNING;

  function v12InitFighter(f) {
    if (!f) return f;
    if (typeof f.guardMeter !== 'number') f.guardMeter = V12_TUNING.GUARD_MAX;
    f.guardRegenDelay = f.guardRegenDelay || 0;
    f.shieldFlash = 0;
    f.dashCd = f.dashCd || 0;
    f.airDashesUsed = 0;
    f.airDash = false;
    f.airTime = 0;
    f.airComboUsed = false;
    f.airHoverUsed = false;
    f.airAtkCd = 0;
    f.fastFall = false;
    f.ffReq = false;
    f.prevDownHeld = false;
    f.noChakraFlash = 0;
    f.comboTaken = 0;
    f.hurtGraceTimer = 0;
    f.pendingKnockdown = false;
    f.whiffPenaltyApplied = false;
    f.moveFeed = null;
    f.lastExchangeTag = '';
    f.updraftCd = 0;
    f.subReactTimer = 0;
    f.dashMomentumTimer = 0;
    f.moveDrag = 0;
    f.airDownHold = false;
    f.airDownLanded = false;
    f.overTired = 0; f.rampage = 0;
    return f;
  }

  // Per-frame bookkeeping (called at top of updateFighter)
  function v12TickFighter(f, onGround) {
    if (f.dashCd > 0) f.dashCd--;
    if (f.shieldFlash > 0) f.shieldFlash--;
    if (f.noChakraFlash > 0) f.noChakraFlash--;
    if ((f.airAtkCd || 0) > 0) f.airAtkCd--;
    if ((f.updraftCd || 0) > 0) f.updraftCd--;
    if ((f.subReactTimer || 0) > 0) f.subReactTimer--;
    if ((f.dashMomentumTimer || 0) > 0) {
      f.dashMomentumTimer--;
      if (f.dashMomentumTimer === 0) f.moveDrag = 0;
    }
    if (f.moveFeed) {
      f.moveFeed.timer--;
      if (f.moveFeed.timer <= 0) f.moveFeed = null;
    }
    if (onGround) {
      f.airTime = 0; f.airDashesUsed = 0; f.fastFall = false; f.ffReq = false;
      f.airComboUsed = false; f.airHoverUsed = false; f.airAtkCd = 0;
      f.airDownHold = false;
    } else f.airTime++;
    if (f.state === 'hurt' || f.state === 'guardBreak') {
      f.hurtGraceTimer = V12_TUNING.ANTI_INFINITE_GRACE_FRAMES;
    } else if (f.state === 'guard' || f.state === 'knockdown') {
      f.comboTaken = 0;
      f.hurtGraceTimer = 0;
      f.pendingKnockdown = false;
    } else {
      if ((f.hurtGraceTimer || 0) > 0) f.hurtGraceTimer--;
      else { f.comboTaken = 0; f.pendingKnockdown = false; }
    }
    if (f.state !== 'guard' && f.state !== 'guardBreak') {
      if (f.guardRegenDelay > 0) f.guardRegenDelay--;
      else if (f.guardMeter < V12_TUNING.GUARD_MAX) f.guardMeter = Math.min(V12_TUNING.GUARD_MAX, f.guardMeter + V12_TUNING.GUARD_REGEN);
    }
    // Hard guarantee: legacy rampage freeze can never come back
    f.overTired = 0; f.rampage = 0;
    if (f.state === 'tired') { f.state = onGround ? 'idle' : 'fall'; f.stateTimer = 0; }
  }

  // Called from applyHit when a hit is blocked (not parried). Returns true if guard broke.
  function v12OnGuardBlock(attacker, defender, dmg, options) {
    const base = options.isUlt ? 26 : (options.heavy ? 17 : (options.chip ? 9 : 11));
    const drain = Math.max(6, Math.min(34, base + dmg * 0.04));
    defender.guardMeter = Math.max(0, (typeof defender.guardMeter === 'number' ? defender.guardMeter : V12_TUNING.GUARD_MAX) - drain);
    defender.guardRegenDelay = V12_TUNING.GUARD_REGEN_DELAY;
    defender.shieldFlash = V12_TUNING.SHIELD_FLASH_FRAMES;
    if (defender.guardMeter <= 0) { v12GuardBreak(defender, attacker); return true; }
    return false;
  }

  function v12GuardBreak(f, attacker) {
    f.state = 'guardBreak'; f.stateTimer = V12_TUNING.GUARD_BREAK_STUN; f.stateDur = V12_TUNING.GUARD_BREAK_STUN;
    f.hitstun = 0; f.comboStep = 0; f.hitChecked = true; f.hitConnected = false;
    f.vx = (attacker ? Math.sign(f.x - attacker.x || -f.facing) : -f.facing) * 6.5;
    f.vy = Math.min(f.vy, 0);
    f.guardMeter = 0; f.guardRegenDelay = 0; f.shieldFlash = 14; f.guardBroke = 14;
    f.visSx = 0.8; f.visSy = 1.22;
    if (typeof f.buf === 'object') { for (const k in f.buf) f.buf[k] = 0; }
    battle.hitstop = Math.max(battle.hitstop, 10);
    battle.shake = Math.max(battle.shake, 14);
    battle.camPunch = Math.max(battle.camPunch, 0.09);
    battle.flashAlpha = Math.max(battle.flashAlpha, 0.22); battle.flashColor = '#fca5a5';
    sfx.play('guard_break');
    if (window.SFX_V12 && typeof SFX_V12.voice === 'function') { try { SFX_V12.voice(f.def.id, 'guardbreak'); } catch (e) {} }
    v12PushMoveFeed(f, 'ガードブレイク!!', 'BREAK', '#f87171');
    if (attacker) v12PushMoveFeed(attacker, 'ガードブレイク!!', 'GUARD BREAK', '#facc15');
    spawnMangaSfx(f.x, f.y - 112, 'バキィィン!!', '#f87171', 30);
    spawnVfxBurst('impact_storm', 1, f.x + f.facing * 20, f.y - 48, 170, 16);
    spawnParticles(f.x + f.facing * 22, f.y - 50, 26, '#93c5fd', 8.5, 4.5, 0.18, 26);
  }

  // Runs inside updateFighter's timed-state branch for 'guardBreak' (refill meter while stunned)
  function v12GuardBreakTick(f) {
    f.vx *= 0.86;
    f.guardMeter = V12_TUNING.GUARD_MAX * (1 - Math.max(0, f.stateTimer) / Math.max(1, f.stateDur));
    if (f.animTick % 10 === 0) spawnParticles(f.x + (Math.random() - 0.5) * 30, f.y - 96, 2, '#fde047', 1.6, 3, -0.02, 18);
    if (f.stateTimer <= 1) f.guardMeter = V12_TUNING.GUARD_MAX;
  }

  // ---------------- V12.3 JAPANESE MOVE CALLOUT & HUD MOVE FEED ----------------
  function v12GetMoveNameJP(f, slot) {
    if (!f || !f.def) return 'オウギ!!';
    const activeId = (f.awakened && f.def.awakenSpriteId) ? f.def.awakenSpriteId : f.def.id;
    const normSlot = slot === 'airSpec' ? 'spec' : (slot || 'super');
    if (window.V12_JP_MOVES) {
      const rec = window.V12_JP_MOVES[activeId] || window.V12_JP_MOVES[f.def.id];
      if (rec && rec[normSlot]) return rec[normSlot];
    }
    if (window.SFX_V12 && typeof SFX_V12.getMoveNameJP === 'function') {
      try {
        const querySlot = normSlot === 'airSuper' ? 'super' : normSlot;
        const res = SFX_V12.getMoveNameJP(activeId, querySlot) || SFX_V12.getMoveNameJP(f.def.id, querySlot);
        if (res) return res;
      } catch (e) {}
    }
    if (window.V12_JP_MOVES) {
      const rec = window.V12_JP_MOVES[activeId] || window.V12_JP_MOVES[f.def.id];
      if (normSlot === 'airSuper' && rec && rec.super) return rec.super;
    }
    if (normSlot === 'upSuper') return 'テンショウ・オウギ!!';
    if (normSlot === 'downSuper') return 'シン・オウギ!!';
    if (normSlot === 'airSuper') return 'クウチュウ・オウギ!!';
    if (normSlot === 'super') return 'オウギ!!';
    if (normSlot === 'upSpec') return 'タイクウ・ニンジュツ!';
    if (normSlot === 'subSpec') return 'ゲダン・ニンジュツ!';
    if (normSlot === 'awaken') return 'カクセイ!!';
    return 'ニンジュツ!';
  }

  function v12PushMoveFeed(f, text, tag, col) {
    if (!f || !text) return;
    f.moveFeed = {
      text: String(text),
      tag: tag ? String(tag) : '',
      col: col || (f.awakened ? (f.def && f.def.awakenColor) : (f.def && f.def.themeColor)) || '#fde047',
      timer: V12_TUNING.MOVE_FEED_FRAMES,
      max: V12_TUNING.MOVE_FEED_FRAMES
    };
  }

  function v12RenderMoveFeed(c, f, isRight) {
    if (!f || !f.moveFeed) return;
    const mf = f.moveFeed;
    const prog = 1 - mf.timer / Math.max(1, mf.max);
    const inP = Math.min(1, prog / 0.14);
    const outP = prog > 0.78 ? (prog - 0.78) / 0.22 : 0;
    const alpha = Math.max(0, Math.min(1, inP * (1 - outP)));
    const slideX = (1 - inP) * (isRight ? 28 : -28);
    const boxW = 216, boxH = 30;
    const bx = (isRight ? (CANVAS_W - 18 - boxW) : 18) + slideX;
    const by = 82;
    c.save();
    c.globalAlpha = alpha;
    // Sleek dark-glass pill with colored accent bar
    c.fillStyle = 'rgba(9,13,24,0.84)';
    c.beginPath(); c.roundRect(bx, by, boxW, boxH, 5); c.fill();
    c.strokeStyle = mf.col; c.lineWidth = 1.6;
    c.beginPath(); c.roundRect(bx, by, boxW, boxH, 5); c.stroke();
    c.fillStyle = mf.col;
    c.fillRect(isRight ? bx + boxW - 5 : bx + 1, by + 2, 4, boxH - 4);
    // Optional direction / action tag badge
    let textX = isRight ? (bx + boxW - 12) : (bx + 12);
    if (mf.tag) {
      c.font = '900 10px "Noto Sans TC", sans-serif';
      const tw = Math.min(72, Math.ceil(c.measureText(mf.tag).width) + 10);
      const tx = isRight ? (bx + boxW - 10 - tw) : (bx + 10);
      c.fillStyle = mf.col;
      c.beginPath(); c.roundRect(tx, by + 6, tw, 18, 3); c.fill();
      c.fillStyle = '#090d16'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(mf.tag, tx + tw * 0.5, by + 15.5);
      textX = isRight ? (tx - 6) : (tx + tw + 6);
    }
    // Move name / action label (dynamic variable — zero hardcoded CJK!)
    c.font = 'italic 900 14px "Noto Sans TC", sans-serif';
    c.textAlign = isRight ? 'right' : 'left';
    c.textBaseline = 'middle';
    c.strokeStyle = '#000'; c.lineWidth = 3.5;
    c.strokeText(mf.text, textX, by + 15.5, boxW - 24);
    c.fillStyle = '#f8fafc';
    c.fillText(mf.text, textX, by + 15.5, boxW - 24);
    c.restore();
  }

  // ---------------- SUPER FLASH CUT-IN (non-blocking 4-way directional freeze) ----------------
  function SUPER_FLASH(f, moveSlot) {
    if (!battle || !f) return;
    const mSlot = moveSlot || ((f.state === 'upSuper' || f.state === 'downSuper' || f.state === 'airSuper') ? f.state : 'super');
    const col = f.awakened ? (f.def.awakenColor || f.def.themeColor) : f.def.themeColor;
    const pid = (f.awakened && f.def.awakenSpriteId && IMG_PORTRAITS[f.def.awakenSpriteId]) ? f.def.awakenSpriteId : f.def.id;
    const activeId = (f.awakened && f.def.awakenSpriteId) ? f.def.awakenSpriteId : f.def.id;
    const moveName = v12GetMoveNameJP(f, mSlot);
    const dirBadge = mSlot === 'upSuper' ? 'W+I' : (mSlot === 'downSuper' ? 'S+I' : (mSlot === 'airSuper' ? 'AIR I' : 'I'));
    battle.superFlash = {
      slot: f.slot, moveSlot: mSlot, moveName, dirBadge, pid,
      col: col || '#fde047', side: f.slot === 1 ? 1 : -1,
      timer: V12_TUNING.SUPER_FLASH_FRAMES, max: V12_TUNING.SUPER_FLASH_FRAMES
    };
    v12PushMoveFeed(f, moveName, dirBadge, col);
    if (window.SFX_V12 && typeof SFX_V12.play === 'function') { try { SFX_V12.play('super_flash'); } catch (e) {} }
    if (window.SFX_V12 && typeof SFX_V12.voice === 'function') { try { SFX_V12.voice(activeId, 'super', mSlot); } catch (e) {} }
  }
  window.SUPER_FLASH = SUPER_FLASH;

  // returns true while the battle simulation must stay frozen
  function v12SuperFlashTick() {
    if (!battle) return false;
    const sf = battle.superFlash;
    if (!sf) {
      if (battle.superBanner) {
        battle.superBanner.timer--;
        if (battle.superBanner.timer <= 0) battle.superBanner = null;
      }
      return false;
    }
    sf.timer--;
    if (sf.timer <= 0) {
      battle.superBanner = {
        name: sf.moveName,
        badge: sf.dirBadge,
        col: sf.col,
        moveSlot: sf.moveSlot,
        side: sf.side,
        timer: V12_TUNING.SUPER_BANNER_FRAMES,
        max: V12_TUNING.SUPER_BANNER_FRAMES
      };
      battle.superFlash = null;
      return false;
    }
    return true;
  }

  function v12RenderSuperBanner(c, W, H) {
    const sb = battle && battle.superBanner;
    if (!sb) return;
    const prog = 1 - sb.timer / Math.max(1, sb.max);
    const inP = Math.min(1, prog / 0.14);
    const outP = prog > 0.78 ? (prog - 0.78) / 0.22 : 0;
    const alpha = Math.max(0, Math.min(1, inP * (1 - outP)));
    const isUp = sb.moveSlot === 'upSuper';
    const isDown = sb.moveSlot === 'downSuper';
    const isAir = sb.moveSlot === 'airSuper';
    const side = sb.side || 1;
    const slideX = (1 - inP) * side * -60;
    const ribW = 360, ribH = 44;
    const cx = (side > 0 ? W * 0.28 : W * 0.72) + slideX;
    const cy = 136;
    c.save();
    c.globalAlpha = alpha;
    c.translate(cx, cy);
    // Slanted dark anime ribbon
    c.beginPath();
    c.moveTo(-ribW * 0.5 + 14, -ribH * 0.5);
    c.lineTo(ribW * 0.5, -ribH * 0.5);
    c.lineTo(ribW * 0.5 - 14, ribH * 0.5);
    c.lineTo(-ribW * 0.5, ribH * 0.5);
    c.closePath();
    const bg = c.createLinearGradient(-ribW * 0.5, 0, ribW * 0.5, 0);
    bg.addColorStop(0, 'rgba(9,13,24,0.92)');
    bg.addColorStop(0.75, 'rgba(15,23,42,0.86)');
    bg.addColorStop(1, 'rgba(9,13,24,0.35)');
    c.fillStyle = bg; c.fill();
    c.strokeStyle = isDown ? '#f59e0b' : (isAir ? '#22d3ee' : (isUp ? '#38bdf8' : sb.col));
    c.lineWidth = 2.2; c.stroke();
    // Accent underline
    c.fillStyle = isDown ? '#ef4444' : (isAir ? '#22d3ee' : (isUp ? '#38bdf8' : sb.col));
    c.fillRect(-ribW * 0.5 + 8, ribH * 0.5 - 4, ribW - 24, 3);
    // Direction badge pill
    const badgeW = sb.badge.length > 3 ? 58 : (sb.badge.length > 1 ? 46 : 28);
    const bx = -ribW * 0.5 + 22;
    c.fillStyle = isDown ? '#ef4444' : (isAir ? '#22d3ee' : (isUp ? '#38bdf8' : '#facc15'));
    c.beginPath(); c.roundRect(bx, -11, badgeW, 22, 4); c.fill();
    c.font = '900 12px "Noto Sans TC", sans-serif';
    c.fillStyle = '#090d16'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(sb.badge, bx + badgeW * 0.5, 0.5);
    // Bold Japanese jutsu name
    c.font = 'italic 900 22px "Noto Sans TC", "Hiragino Kaku Gothic ProN", sans-serif';
    c.textAlign = 'left'; c.textBaseline = 'middle';
    c.strokeStyle = '#000'; c.lineWidth = 5; c.lineJoin = 'round';
    c.strokeText(sb.name, bx + badgeW + 12, 1, ribW - badgeW - 44);
    c.fillStyle = '#f8fafc';
    c.fillText(sb.name, bx + badgeW + 12, 1, ribW - badgeW - 44);
    c.restore();
  }

  function v12RenderSuperFlash(c, W, H) {
    const sf = battle && battle.superFlash;
    if (!sf) {
      v12RenderSuperBanner(c, W, H);
      return;
    }
    const t = 1 - sf.timer / sf.max;            // 0 -> 1
    const inP = Math.min(1, t / 0.12), outP = t > 0.88 ? (t - 0.88) / 0.12 : 0;
    const side = sf.side;
    const isUp = sf.moveSlot === 'upSuper';
    const isDown = sf.moveSlot === 'downSuper';
    const isAir = sf.moveSlot === 'airSuper';
    c.save();
    // darken world
    c.globalAlpha = 0.52 * (1 - outP); c.fillStyle = isDown ? '#120508' : (isAir ? '#04141d' : (isUp ? '#040a18' : '#05060c'));
    c.fillRect(0, 0, W, H);
    c.globalAlpha = 1;

    // Extra directional background motif: rising sky pillars (W+I), aerial dive streaks (AIR I), or floor shockwave (S+I)
    if (isUp) {
      c.save(); c.globalAlpha = 0.34 * (1 - outP);
      for (let i = 0; i < 8; i++) {
        const bx = ((i * 137 + sf.timer * 14) % W);
        const bw2 = 16 + (i % 3) * 14;
        const gUp = c.createLinearGradient(0, H, 0, 0);
        gUp.addColorStop(0, sf.col); gUp.addColorStop(0.55, '#bae6fd'); gUp.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = gUp; c.fillRect(bx, 0, bw2, H);
      }
      c.restore();
    } else if (isAir) {
      c.save(); c.globalAlpha = 0.36 * (1 - outP);
      c.strokeStyle = '#67e8f9'; c.lineWidth = 3;
      for (let i = 0; i < 10; i++) {
        const sx = ((i * 123 + sf.timer * 18) % (W + 240)) - 120;
        c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx + side * 140, H); c.stroke();
      }
      c.restore();
    } else if (isDown) {
      c.save(); c.globalAlpha = 0.45 * (1 - outP);
      const rad = 110 + t * 340;
      c.strokeStyle = '#facc15'; c.lineWidth = 6 * (1 - t * 0.5);
      c.beginPath(); c.ellipse(W * 0.5, H * 0.78, rad, rad * 0.26, 0, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#ef4444'; c.lineWidth = 3.5;
      c.beginPath(); c.ellipse(W * 0.5, H * 0.78, rad * 0.74, rad * 0.19, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
    }

    // 4-way directional slash band angle & vertical anchor
    const bandH = H * 0.34;
    const cy = isUp ? H * 0.44 : (isDown ? H * 0.56 : (isAir ? H * 0.42 : H * 0.5));
    const angle = isUp ? (-0.34 * side) : (isDown ? (0.26 * side) : (isAir ? (0.16 * side) : (-0.05 * side)));
    const slide = (1 - inP) * W * 1.1 * side;
    c.translate(W * 0.5 - slide, cy); c.rotate(angle);
    const bw = W * 1.65;
    c.globalAlpha = (1 - outP);
    const g = c.createLinearGradient(0, -bandH * 0.5, 0, bandH * 0.5);
    if (isDown) {
      g.addColorStop(0, '#000'); g.addColorStop(0.12, '#dc2626'); g.addColorStop(0.5, '#1c1014'); g.addColorStop(0.88, '#f59e0b'); g.addColorStop(1, '#000');
    } else if (isAir) {
      g.addColorStop(0, '#000'); g.addColorStop(0.12, '#22d3ee'); g.addColorStop(0.5, '#0c1c28'); g.addColorStop(0.88, sf.col); g.addColorStop(1, '#000');
    } else if (isUp) {
      g.addColorStop(0, '#000'); g.addColorStop(0.12, '#38bdf8'); g.addColorStop(0.5, '#0f172a'); g.addColorStop(0.88, sf.col); g.addColorStop(1, '#000');
    } else {
      g.addColorStop(0, '#000'); g.addColorStop(0.12, sf.col); g.addColorStop(0.5, '#111827'); g.addColorStop(0.88, sf.col); g.addColorStop(1, '#000');
    }
    c.fillStyle = g; c.fillRect(-bw * 0.5, -bandH * 0.5, bw, bandH);
    // speed lines
    c.strokeStyle = isDown ? 'rgba(254,240,138,0.82)' : (isAir ? 'rgba(165,243,252,0.88)' : (isUp ? 'rgba(186,230,253,0.85)' : 'rgba(255,255,255,0.78)'));
    c.lineWidth = isDown ? 2.6 : 2;
    for (let i = 0; i < 28; i++) {
      const yy = ((i * 37) % bandH) - bandH * 0.5;
      const len = 80 + ((i * 53) % 170);
      const xx = (((i * 97 + sf.timer * 48 * side) % bw) + bw) % bw - bw * 0.5;
      c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx - side * len, yy); c.stroke();
    }
    // portrait
    const port = IMG_PORTRAITS[sf.pid];
    if (port && port.complete && port.naturalWidth > 0) {
      const ps = bandH * 1.05;
      c.save();
      c.beginPath(); c.rect(-bw * 0.5, -bandH * 0.5 + 4, bw, bandH - 8); c.clip();
      c.imageSmoothingEnabled = false;
      const px = -side * W * 0.22 - ps * 0.5;
      if (side < 0) { c.translate(px + ps * 0.5, 0); c.scale(-1, 1); c.drawImage(port, -ps * 0.5, -ps * 0.5, ps, ps); }
      else c.drawImage(port, px, -ps * 0.5, ps, ps);
      c.restore();
    }
    // Big anime brush Japanese jutsu name + direction badge (I / W+I / S+I / AIR I)
    const txCenter = side * W * 0.08;
    const popSc = inP < 1 ? (0.72 + inP * 0.36) : 1.04;
    c.save();
    c.translate(txCenter, 0); c.scale(popSc, popSc);
    // Direction badge pill
    const badgeW = sf.dirBadge.length > 3 ? 70 : (sf.dirBadge.length > 1 ? 58 : 34);
    c.fillStyle = isDown ? '#ef4444' : (isAir ? '#22d3ee' : (isUp ? '#38bdf8' : '#facc15'));
    c.beginPath(); c.roundRect(-badgeW * 0.5, -bandH * 0.37, badgeW, 22, 5); c.fill();
    c.strokeStyle = '#090d16'; c.lineWidth = 2;
    c.beginPath(); c.roundRect(-badgeW * 0.5, -bandH * 0.37, badgeW, 22, 5); c.stroke();
    c.font = '900 13px "Noto Sans TC", sans-serif';
    c.fillStyle = '#090d16'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(sf.dirBadge, 0, -bandH * 0.37 + 11.5);
    // Bold Japanese jutsu name
    c.font = 'italic 900 38px "Noto Sans TC", "Hiragino Kaku Gothic ProN", sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.strokeStyle = '#000000'; c.lineWidth = 9; c.lineJoin = 'round';
    c.strokeText(sf.moveName, 0, 12, W * 0.54);
    const tg = c.createLinearGradient(0, -14, 0, 34);
    tg.addColorStop(0, '#ffffff');
    tg.addColorStop(0.55, isDown ? '#fde047' : (isAir ? '#a5f3fc' : (isUp ? '#bae6fd' : '#fef08a')));
    tg.addColorStop(1, isDown ? '#f97316' : sf.col);
    c.fillStyle = tg;
    c.fillText(sf.moveName, 0, 12, W * 0.54);
    c.restore();
    // bright slash edge
    c.fillStyle = isDown ? 'rgba(253,224,71,0.95)' : 'rgba(255,255,255,0.92)';
    c.fillRect(-bw * 0.5, -bandH * 0.5 - 3, bw, 3); c.fillRect(-bw * 0.5, bandH * 0.5, bw, 3);
    c.restore();
    // white flash on entry
    if (t < 0.12) { c.save(); c.globalAlpha = 0.55 * (1 - t / 0.12); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.restore(); }
  }

  // ---------------- VICTORY ----------------
  function V12_VICTORY(f) {
    if (!battle || !f) return;
    battle.v12Victory = { slot: f.slot, delay: V12_TUNING.VICTORY_DELAY, started: false };
  }
  window.V12_VICTORY = V12_VICTORY;

  function v12VictoryTick() {
    const v = battle && battle.v12Victory;
    if (!v || battle.phase === 'fight') return;
    const f = v.slot === 1 ? battle.p1 : battle.p2;
    if (!f) return;
    if (!v.started) {
      if (v.delay > 0) { v.delay--; return; }
      const grounded = f.y >= GROUND_Y - 0.5 || f.onPlatform;
      if (!grounded && v.delay > -40) { v.delay--; return; }
      v.started = true;
      f.state = 'victory'; f.stateTimer = V12_TUNING.VICTORY_FRAMES; f.stateDur = V12_TUNING.VICTORY_FRAMES;
      f.vx = 0; f.hitChecked = true; f.invuln = 999;
      if (window.SFX_V12 && typeof SFX_V12.voice === 'function') { try { SFX_V12.voice(f.def.id, 'victory'); } catch (e) {} }
    }
  }

  // camera override while the victory pose plays; returns true if handled
  function v12VictoryCamera() {
    const v = battle && battle.v12Victory;
    if (!v || !v.started || battle.phase === 'fight') return false;
    const f = v.slot === 1 ? battle.p1 : battle.p2;
    if (!f) return false;
    battle.camZoom += (V12_TUNING.VICTORY_CAM_ZOOM - battle.camZoom) * 0.08;
    const hw = (CANVAS_W * 0.5) / battle.camZoom, hh = (CANVAS_H * 0.5) / battle.camZoom;
    battle.camX += (Math.max(hw, Math.min(WORLD_W - hw, f.x)) - battle.camX) * 0.1;
    battle.camY += (Math.max(hh, Math.min(540 - hh, f.y - 70)) - battle.camY) * 0.1;
    if (battle.ultFinish) { battle.ultFinish.timer--; if (battle.ultFinish.timer <= 0) battle.ultFinish = null; }
    return true;
  }

  // ---------------- SHIELD FLASH (drawn in world space) ----------------
  function v12DrawShield(c, f) {
    if (!f || !(f.shieldFlash > 0)) return;
    const k = f.shieldFlash / V12_TUNING.SHIELD_FLASH_FRAMES;
    const dur = Math.max(0, Math.min(1, (f.guardMeter || 0) / V12_TUNING.GUARD_MAX));
    const r = Math.round(125 + (239 - 125) * (1 - dur)), gch = Math.round(211 * dur + 68 * (1 - dur)), b = Math.round(252 * dur + 68 * (1 - dur));
    const col = `rgb(${r},${gch},${b})`;
    c.save();
    c.translate(Math.round(f.x + f.facing * 26), Math.round(f.y - 50));
    c.scale(f.facing, 1);
    c.globalAlpha = Math.min(1, k * 1.2) * 0.55;
    c.globalCompositeOperation = 'lighter';
    const grd = c.createRadialGradient(-20, 0, 8, -20, 0, 60);
    grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.7, col); grd.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = grd;
    c.beginPath(); c.ellipse(0, 0, 22 + (1 - k) * 6, 56 + (1 - k) * 6, 0, 0, Math.PI * 2); c.fill();
    // hex facets
    c.globalAlpha = Math.min(1, k * 1.2) * 0.7; c.strokeStyle = col; c.lineWidth = 1.5;
    for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(-6, i * 20 - 8); c.lineTo(8, i * 20); c.lineTo(-6, i * 20 + 8); c.stroke(); }
    // cracks as durability drops
    const cracks = dur > 0.66 ? 0 : (dur > 0.33 ? 2 : 4);
    c.globalCompositeOperation = 'source-over'; c.strokeStyle = 'rgba(255,240,240,0.9)'; c.lineWidth = 1.6;
    for (let i = 0; i < cracks; i++) {
      const sy = -40 + i * 24;
      c.beginPath(); c.moveTo(2, sy); c.lineTo(-8, sy + 9); c.lineTo(4, sy + 17); c.lineTo(-4, sy + 26); c.stroke();
    }
    c.restore();
  }

  // ground shadow (drawn by core so anim-pipeline need not)
  function v12DrawShadow(c, f) {
    const groundRef = f.onPlatform ? f.y : GROUND_Y;
    const sc = Math.max(0.32, 1 - (groundRef - f.y) / 260);
    c.save(); c.fillStyle = 'rgba(0,0,0,0.52)';
    c.beginPath(); c.ellipse(f.x, groundRef + 3, 30 * sc, 6.5 * sc, 0, 0, Math.PI * 2); c.fill(); c.restore();
  }

  // Wrapped fighter draw: ANIM_V12 hook first, legacy drawRealSprite fallback.
  function v12DrawFighter(c, f) {
    const hitVib = (f.state === 'hurt' && battle.hitstop > 0) ? ((f.animTick % 2) * 6 - 3) : 0;
    let drawn = false;
    if (window.ANIM_V12 && typeof ANIM_V12.drawFighter === 'function') {
      v12DrawShadow(c, f);
      try { drawn = ANIM_V12.drawFighter(c, f, f.x + (f.visOx || 0) + hitVib, f.y + (f.visOy || 0), 1) === true; } catch (e) { drawn = false; if (!v12DrawFighter._warned) { v12DrawFighter._warned = true; console.warn('ANIM_V12.drawFighter failed', e); } }
      if (!drawn) { f._v12NoShadow = true; drawRealSprite(c, f, f.x, f.y, f.facing, getSpritePoseIndex(f), f.animTick, f.awakened, 1, false); f._v12NoShadow = false; }
    } else {
      drawRealSprite(c, f, f.x, f.y, f.facing, getSpritePoseIndex(f), f.animTick, f.awakened, 1, false);
    }
    v12DrawShield(c, f);
    if (f.noChakraFlash > 0 && f.noChakraFlash % 4 < 2) {
      c.save(); c.globalAlpha = 0.5; c.strokeStyle = '#64748b'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(f.x, f.y - 48, 34, 58, 0, 0, Math.PI * 2); c.stroke(); c.restore();
    }
  }

  // ---------------- CHARACTER-SPECIFIC BALANCE ----------------
  const V12_NEJI_IDS = new Set(['neji', 'neji_kid']);
  // Called right after fireSuper(f, ...) with the projectile count before the call.
  function v12PostSuper(f, opp, mode, preLen) {
    if (!V12_NEJI_IDS.has(f.def.id)) return;
    // No invulnerability spam
    f.invuln = Math.min(f.invuln || 0, 4);
    for (let i = preLen; i < battle.projectiles.length; i++) {
      const p = battle.projectiles[i];
      if (!p || p.owner !== f.slot) continue;
      // No lock-on: arrays spawn at a fixed distance in front of Neji instead of on the target
      if (p.kind === 'bagua64Array' || (!p.followOwner && p.vx === 0 && Math.abs(p.x - opp.x) < 2)) {
        p.x = f.x + f.facing * 125; p.y = f.y - 52;
      }
      delete p.homing; p.homing = 0;
      if (p.kind === 'kaitenDome') { p.dmg = Math.round(p.dmg * 0.8); }
      if (p.drainChakra) p.drainChakra = Math.round(p.drainChakra * 0.5);
      if (p.unblockable) p.unblockable = false;
    }
  }

  // Strip unintended projectile homing while preserving canon tracking jutsu (Lightning Hound, Kikaichu Swarm, Clay Birds, etc.)
  const V12_CANON_HOMING = new Set(['lightningHound', 'kikaichuSwarm', 'clayBird', 'c2ClayDragon', 'inkBirdStrike', 'momoInukaiTakeru', 'fiveFeedingSharks']);
  function v12StripHoming(preLen) {
    for (let i = preLen; i < battle.projectiles.length; i++) {
      const p = battle.projectiles[i];
      if (!p || !p.homing) continue;
      if (V12_CANON_HOMING.has(p.kind)) p.homing = Math.min(0.14, p.homing);
      else p.homing = 0;
    }
  }
