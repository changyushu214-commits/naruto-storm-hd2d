/* ============================================================================
 * NARUTO STORM HD-2D — New 6 Classic Stages, Interactive Gimmicks & HD-2D Atmosphere
 * Module: /home/antigravity/work/team2_stages/stages_new6_code.js
 * Coordinate System: WORLD_W = 1280, GROUND_Y = 472, CANVAS_W = 960, CANVAS_H = 540
 * Canvas Text Rule: STRICTLY ZERO Chinese text in Canvas rendering
 *   (only '!', geometric runes, or Japanese manga SFX e.g. ゴゴゴ!!, バリッ!!).
 * ============================================================================ */

const STAGE_WORLD_W = 1280;
const STAGE_GROUND_Y = 472;

const NEW_STAGE_GIMMICKS = new Set([
  'forestVenom',
  'cliffQuake',
  'sageOil',
  'kirinStorm',
  'iceMirrors',
  'sandVortex',
]);

const NEW_STAGES = [
  {
    id: 'forest_death',
    name: '死亡森林・巨樹樹幹',
    reflective: false,
    weather: 'forest_spores',
    gimmick: 'forestVenom',
    gimmickDesc: '機關：巨樹多層樹枝 + 紫綠毒霧＆巨蛇側襲預警',
    gravityMult: 1.0,
    platforms: [
      { x: 185, y: 356, w: 205, style: 'branch', tier: 1 },
      { x: 890, y: 356, w: 205, style: 'branch', tier: 1 },
      { x: 510, y: 254, w: 260, style: 'branch', tier: 2 },
      { x: 110, y: 238, w: 155, style: 'branch', tier: 2 },
      { x: 1015, y: 238, w: 155, style: 'branch', tier: 2 },
    ],
  },
  {
    id: 'hokage_rock',
    name: '火影岩・山頂斷崖',
    reflective: false,
    weather: 'sunset_leaves',
    gimmick: 'cliffQuake',
    gimmickDesc: '機關：懸崖高差石階 + 斷崖落石震盪＆查克拉晶石',
    gravityMult: 1.0,
    platforms: [
      { x: 170, y: 368, w: 195, style: 'cliff', step: 1 },
      { x: 390, y: 282, w: 185, style: 'cliff', step: 2 },
      { x: 705, y: 244, w: 195, style: 'cliff', step: 3 },
      { x: 925, y: 344, w: 185, style: 'cliff', step: 1 },
    ],
  },
  {
    id: 'myoboku',
    name: '妙木山・蛤蟆仙境',
    reflective: true,
    weather: 'sage_spores',
    gimmick: 'sageOil',
    gimmickDesc: '機關：彈跳巨型荷葉空戰 + 中央仙術油瀑(高速回氣覺醒)',
    gravityMult: 0.94,
    platforms: [
      { x: 220, y: 352, w: 185, style: 'lotus', bouncy: true, bounceVy: -18.2 },
      { x: 875, y: 352, w: 185, style: 'lotus', bouncy: true, bounceVy: -18.2 },
      { x: 530, y: 248, w: 220, style: 'lotus', bouncy: true, bounceVy: -16.8 },
    ],
  },
  {
    id: 'uchiha_shrine',
    name: '宇智波・崩壞神殿',
    reflective: true,
    weather: 'storm_rain',
    gimmick: 'kirinStorm',
    gimmickDesc: '機關：可踩塌重生石柱(5秒重組) + 天際聚雲麒麟巨雷',
    gravityMult: 1.0,
    platforms: [
      { x: 245, y: 344, w: 175, baseX: 245, style: 'shrine', breakable: true, maxHp: 90, hp: 90, broken: false, respawnTimer: 0, standTicks: 0 },
      { x: 860, y: 344, w: 175, baseX: 860, style: 'shrine', breakable: true, maxHp: 90, hp: 90, broken: false, respawnTimer: 0, standTicks: 0 },
      { x: 545, y: 248, w: 190, baseX: 545, style: 'shrine', breakable: true, maxHp: 110, hp: 110, broken: false, respawnTimer: 0, standTicks: 0 },
    ],
  },
  {
    id: 'naruto_bridge',
    name: '波之國・大鳴人大橋',
    reflective: false,
    weather: 'sea_mist',
    gimmick: 'iceMirrors',
    gimmickDesc: '機關：兩側魔鏡冰晶(反彈加速飛行道具＋衝刺閃影加速)',
    gravityMult: 1.0,
    platforms: [
      { x: 235, y: 348, w: 195, style: 'mirror' },
      { x: 850, y: 348, w: 195, style: 'mirror' },
      { x: 540, y: 256, w: 200, style: 'mirror' },
    ],
  },
  {
    id: 'suna_arena',
    name: '砂隱村・風沙競技場',
    reflective: false,
    weather: 'sandstorm',
    gimmick: 'sandVortex',
    gimmickDesc: '機關：左右移動砂岩浮台 + 中央流沙漩渦拉扯＆邊緣砂柱彈射',
    gravityMult: 1.0,
    platforms: [
      { x: 250, y: 348, w: 185, style: 'sandstone', moving: true, baseX: 250, ampX: 95, spd: 0.022, phase: 0 },
      { x: 845, y: 348, w: 185, style: 'sandstone', moving: true, baseX: 845, ampX: 95, spd: 0.022, phase: Math.PI },
      { x: 545, y: 248, w: 190, style: 'sandstone', moving: true, baseX: 545, ampX: 120, spd: 0.018, phase: Math.PI * 0.5 },
    ],
  },
];

/* ============================================================================
 * HD-2D Atmosphere Presets for ALL 18 Stages (12 Existing + 6 New)
 * Lightweight volumetric god rays, parallax motes, horizon haze & ground sheen
 * ============================================================================ */
const STAGE_ATMOSPHERE_PRESETS = {
  // --- 6 New Classic Stages ---
  forest_death: {
    rayColor: 'rgba(190,242,100,0.13)',
    rayCount: 5,
    rayAngle: 0.34,
    moteColor: '#a3e635',
    moteAlt: '#c084fc',
    moteCount: 18,
    moteDir: 'float',
    fogColor: 'rgba(20,58,48,0.28)',
    fogHeight: 92,
    tintTop: 'rgba(6,38,28,0.14)',
    sheenColor: 'rgba(132,204,22,0.08)',
  },
  hokage_rock: {
    rayColor: 'rgba(253,186,116,0.16)',
    rayCount: 5,
    rayAngle: -0.32,
    moteColor: '#fde047',
    moteAlt: '#fb923c',
    moteCount: 16,
    moteDir: 'driftRight',
    fogColor: 'rgba(234,88,12,0.18)',
    fogHeight: 84,
    tintTop: 'rgba(124,45,18,0.12)',
    sheenColor: 'rgba(251,191,36,0.11)',
  },
  myoboku: {
    rayColor: 'rgba(103,232,249,0.14)',
    rayCount: 4,
    rayAngle: 0.12,
    moteColor: '#5eead4',
    moteAlt: '#fde047',
    moteCount: 20,
    moteDir: 'rise',
    fogColor: 'rgba(45,212,191,0.16)',
    fogHeight: 88,
    tintTop: 'rgba(17,94,89,0.10)',
    sheenColor: 'rgba(94,234,212,0.16)',
  },
  uchiha_shrine: {
    rayColor: 'rgba(147,197,253,0.11)',
    rayCount: 4,
    rayAngle: -0.22,
    moteColor: '#93c5fd',
    moteAlt: '#c084fc',
    moteCount: 16,
    moteDir: 'spark',
    fogColor: 'rgba(30,27,75,0.32)',
    fogHeight: 96,
    tintTop: 'rgba(15,23,42,0.22)',
    sheenColor: 'rgba(129,140,248,0.15)',
    stormFlash: true,
  },
  naruto_bridge: {
    rayColor: 'rgba(224,242,254,0.13)',
    rayCount: 4,
    rayAngle: 0.24,
    moteColor: '#bae6fd',
    moteAlt: '#e2e8f0',
    moteCount: 18,
    moteDir: 'driftLeft',
    fogColor: 'rgba(148,163,184,0.26)',
    fogHeight: 112,
    tintTop: 'rgba(30,41,59,0.14)',
    sheenColor: 'rgba(186,230,253,0.10)',
  },
  suna_arena: {
    rayColor: 'rgba(253,224,71,0.15)',
    rayCount: 5,
    rayAngle: 0.38,
    moteColor: '#fcd34d',
    moteAlt: '#f59e0b',
    moteCount: 22,
    moteDir: 'sandWind',
    fogColor: 'rgba(217,119,6,0.22)',
    fogHeight: 94,
    tintTop: 'rgba(120,53,15,0.10)',
    sheenColor: 'rgba(251,191,36,0.12)',
  },
  // --- 12 Existing Stages ---
  otsutsuki: {
    rayColor: 'rgba(244,63,94,0.12)',
    rayCount: 4,
    rayAngle: 0.18,
    moteColor: '#fb7185',
    moteAlt: '#c084fc',
    moteCount: 16,
    moteDir: 'rise',
    fogColor: 'rgba(76,5,25,0.24)',
    fogHeight: 82,
    tintTop: 'rgba(30,10,40,0.14)',
    sheenColor: 'rgba(244,63,94,0.10)',
  },
  moon: {
    rayColor: 'rgba(45,212,191,0.12)',
    rayCount: 4,
    rayAngle: -0.15,
    moteColor: '#2dd4bf',
    moteAlt: '#e0f2fe',
    moteCount: 18,
    moteDir: 'rise',
    fogColor: 'rgba(15,23,42,0.22)',
    fogHeight: 74,
    tintTop: 'rgba(2,6,23,0.14)',
    sheenColor: 'rgba(45,212,191,0.12)',
  },
  godtree: {
    rayColor: 'rgba(239,68,68,0.13)',
    rayCount: 4,
    rayAngle: -0.25,
    moteColor: '#f87171',
    moteAlt: '#fb923c',
    moteCount: 18,
    moteDir: 'rise',
    fogColor: 'rgba(69,10,10,0.26)',
    fogHeight: 86,
    tintTop: 'rgba(69,10,10,0.16)',
    sheenColor: 'rgba(239,68,68,0.11)',
  },
  cloud: {
    rayColor: 'rgba(254,240,138,0.15)',
    rayCount: 5,
    rayAngle: 0.28,
    moteColor: '#fef08a',
    moteAlt: '#7dd3fc',
    moteCount: 16,
    moteDir: 'float',
    fogColor: 'rgba(226,232,240,0.18)',
    fogHeight: 84,
    tintTop: 'rgba(30,41,59,0.08)',
    sheenColor: 'rgba(254,240,138,0.10)',
  },
  bridge: {
    rayColor: 'rgba(224,242,254,0.13)',
    rayCount: 4,
    rayAngle: 0.22,
    moteColor: '#e0f2fe',
    moteAlt: '#fdba74',
    moteCount: 16,
    moteDir: 'driftRight',
    fogColor: 'rgba(148,163,184,0.22)',
    fogHeight: 92,
    tintTop: 'rgba(15,23,42,0.10)',
    sheenColor: 'rgba(224,242,254,0.11)',
  },
  war: {
    rayColor: 'rgba(251,146,60,0.14)',
    rayCount: 4,
    rayAngle: 0.16,
    moteColor: '#fb923c',
    moteAlt: '#fde047',
    moteCount: 20,
    moteDir: 'rise',
    fogColor: 'rgba(124,45,18,0.24)',
    fogHeight: 88,
    tintTop: 'rgba(67,20,7,0.14)',
    sheenColor: 'rgba(249,115,22,0.12)',
  },
  chunin: {
    rayColor: 'rgba(254,249,195,0.13)',
    rayCount: 5,
    rayAngle: 0.30,
    moteColor: '#fef08a',
    moteAlt: '#86efac',
    moteCount: 14,
    moteDir: 'float',
    fogColor: 'rgba(161,98,7,0.12)',
    fogHeight: 68,
    tintTop: 'rgba(20,83,45,0.06)',
    sheenColor: 'rgba(253,224,71,0.08)',
  },
  ice: {
    rayColor: 'rgba(125,211,252,0.15)',
    rayCount: 5,
    rayAngle: -0.20,
    moteColor: '#bae6fd',
    moteAlt: '#67e8f9',
    moteCount: 18,
    moteDir: 'float',
    fogColor: 'rgba(14,116,144,0.20)',
    fogHeight: 82,
    tintTop: 'rgba(12,74,110,0.14)',
    sheenColor: 'rgba(186,230,253,0.18)',
  },
  rain: {
    rayColor: 'rgba(125,211,252,0.10)',
    rayCount: 4,
    rayAngle: 0.25,
    moteColor: '#7dd3fc',
    moteAlt: '#94a3b8',
    moteCount: 16,
    moteDir: 'driftLeft',
    fogColor: 'rgba(15,23,42,0.30)',
    fogHeight: 96,
    tintTop: 'rgba(2,6,23,0.18)',
    sheenColor: 'rgba(56,189,248,0.16)',
  },
  konoha: {
    rayColor: 'rgba(251,191,36,0.15)',
    rayCount: 5,
    rayAngle: -0.28,
    moteColor: '#fde047',
    moteAlt: '#fb923c',
    moteCount: 16,
    moteDir: 'driftRight',
    fogColor: 'rgba(180,83,9,0.16)',
    fogHeight: 76,
    tintTop: 'rgba(120,53,15,0.08)',
    sheenColor: 'rgba(251,191,36,0.10)',
  },
  valley: {
    rayColor: 'rgba(254,249,195,0.15)',
    rayCount: 5,
    rayAngle: 0.24,
    moteColor: '#bae6fd',
    moteAlt: '#fef08a',
    moteCount: 18,
    moteDir: 'rise',
    fogColor: 'rgba(186,230,253,0.18)',
    fogHeight: 90,
    tintTop: 'rgba(12,74,110,0.08)',
    sheenColor: 'rgba(125,211,252,0.18)',
  },
  hideout: {
    rayColor: 'rgba(239,68,68,0.11)',
    rayCount: 4,
    rayAngle: 0.10,
    moteColor: '#f87171',
    moteAlt: '#c084fc',
    moteCount: 16,
    moteDir: 'rise',
    fogColor: 'rgba(69,10,10,0.28)',
    fogHeight: 90,
    tintTop: 'rgba(24,24,27,0.20)',
    sheenColor: 'rgba(239,68,68,0.12)',
  },
};

/* ============================================================================
 * Helper Resolution (works standalone, via helpers arg, or inside main HTML)
 * ============================================================================ */
function _resolveHelpers(helpers) {
  const h = helpers || {};
  return {
    WORLD_W: h.WORLD_W || (typeof WORLD_W === 'number' ? WORLD_W : STAGE_WORLD_W),
    GROUND_Y: h.GROUND_Y || (typeof GROUND_Y === 'number' ? GROUND_Y : STAGE_GROUND_Y),
    gimmicksEnabled:
      typeof h.gimmicksEnabled === 'boolean'
        ? h.gimmicksEnabled
        : typeof appState !== 'undefined' && appState
        ? !!appState.gimmicksEnabled
        : true,
    sfxPlay: (name) => {
      if (h.sfx && typeof h.sfx.play === 'function') h.sfx.play(name);
      else if (typeof sfx !== 'undefined' && sfx && typeof sfx.play === 'function') sfx.play(name);
    },
    spawnVfxBurst:
      h.spawnVfxBurst ||
      (typeof spawnVfxBurst === 'function' ? spawnVfxBurst : () => {}),
    spawnGroundCrack:
      h.spawnGroundCrack ||
      (typeof spawnGroundCrack === 'function' ? spawnGroundCrack : () => {}),
    spawnParticles:
      h.spawnParticles ||
      (typeof spawnParticles === 'function' ? spawnParticles : () => {}),
    spawnMangaSfx:
      h.spawnMangaSfx ||
      (typeof spawnMangaSfx === 'function' ? spawnMangaSfx : () => {}),
  };
}

/**
 * Reset mutable per-match state on platforms (moving positions, breakable pillars, bounce anims).
 */
function resetNewStageState(stage) {
  if (!stage || !stage.platforms) return;
  for (const pl of stage.platforms) {
    if (pl.moving && typeof pl.baseX === 'number') {
      pl.x = pl.baseX;
      pl._dx = 0;
    }
    if (pl.breakable) {
      if (typeof pl.baseX === 'number') pl.x = pl.baseX;
      pl.broken = false;
      pl.hp = pl.maxHp || 90;
      pl.respawnTimer = 0;
      pl.standTicks = 0;
      pl._reformedFlash = 0;
      pl._shake = 0;
    }
    if (pl.bouncy) {
      pl._bounceAnim = 0;
    }
  }
}

/* ============================================================================
 * Platform Dynamic Physics & 6 New Interactive Stage Gimmicks
 * ============================================================================ */
function _damageBreakablePillar(pl, amount, battle, H) {
  if (!pl.breakable || pl.broken) return;
  pl.hp = Math.max(0, (typeof pl.hp === 'number' ? pl.hp : (pl.maxHp || 90)) - amount);
  pl._shake = 8;
  if (pl.hp <= 0) {
    const cx = pl.baseX + pl.w * 0.5;
    pl.broken = true;
    pl.respawnTimer = 300; // 5 seconds at 60fps
    pl.standTicks = 0;
    pl.x = -9999; // Guarantee non-collision even with standard platform physics
    H.sfxPlay('heavy');
    battle.shake = Math.max(battle.shake || 0, 9);
    H.spawnParticles(cx, pl.y + 6, 18, '#94a3b8', 6.5, 6, 0.28, 28);
    H.spawnParticles(cx, pl.y + 6, 10, '#818cf8', 5, 4, 0.08, 22);
    H.spawnMangaSfx(cx, pl.y - 22, 'バリッ!!', '#c084fc', 24);
  }
}

function _applyStageHazardDamage(f, srcX, dmg, kbX, kbY, hitstun, sfxText, sfxColor, battle, H, opts) {
  if (!f || f.invuln > 0 || f.hp <= 0) return false;
  const o = opts || {};
  if (f.state === 'guard' && !o.unblockable) {
    f.energy = Math.min(300, f.energy + 24);
    H.sfxPlay('guard');
    H.spawnParticles(f.x, f.y - 46, 8, '#60a5fa', 4, 4, 0.05, 16);
    H.spawnMangaSfx(f.x, f.y - 84, 'ガキィン!!', '#60a5fa', 20);
    return false;
  }
  f.hp = Math.max(1, f.hp - dmg);
  f.vy = kbY;
  f.vx = (f.x >= srcX ? 1 : -1) * Math.abs(kbX);
  f.state = 'hurt';
  f.stateTimer = hitstun;
  f.onPlatform = false;
  if (o.poisonTicks) {
    f._poisonTimer = Math.max(f._poisonTimer || 0, o.poisonTicks);
  }
  if (sfxText) H.spawnMangaSfx(f.x, f.y - 92, sfxText, sfxColor || '#f97316', 24);
  return true;
}

/**
 * Updates moving / bouncy / breakable platforms and all 6 new stage gimmicks.
 * Safe to call every fight frame alongside existing updateStageGimmicks().
 * Returns true if the current stage uses one of the 6 new gimmicks.
 */
function updateNewStageGimmicks(battle, helpers) {
  if (!battle || !battle.stage) return false;
  const stage = battle.stage;
  const H = _resolveHelpers(helpers);
  const tick = battle.ambientTick || 0;

  if (tick <= 2) {
    resetNewStageState(stage);
  }

  const fighters = [battle.p1, battle.p2].filter(Boolean);

  // 1) Dynamic Platforms (Moving, Bouncy, Breakable) — active whenever stage has them
  if (stage.platforms) {
    for (const pl of stage.platforms) {
      // --- Moving sandstone platforms (suna_arena) ---
      if (pl.moving && typeof pl.baseX === 'number') {
        const oldX = pl.x;
        const newX = pl.baseX + Math.sin(tick * (pl.spd || 0.02) + (pl.phase || 0)) * (pl.ampX || 90);
        const dx = newX - oldX;
        pl.x = newX;
        pl._dx = dx;
        for (const f of fighters) {
          if (f.onPlatform && Math.abs(f.y - pl.y) <= 3 && f.x >= oldX - 18 && f.x <= oldX + pl.w + 18) {
            f.x = Math.max(48, Math.min(H.WORLD_W - 48, f.x + dx));
          }
        }
      }

      // --- Bouncy lotus platforms (myoboku) ---
      if (pl.bouncy) {
        if (pl._bounceAnim > 0) pl._bounceAnim--;
        for (const f of fighters) {
          if (f._lotusBounceCd > 0) continue;
          const onThisLotus =
            f.onPlatform &&
            f.dropThroughTimer <= 0 &&
            f.state !== 'knockdown' &&
            Math.abs(f.y - pl.y) <= 3 &&
            f.x >= pl.x - 16 &&
            f.x <= pl.x + pl.w + 16;
          if (onThisLotus) {
            f.vy = pl.bounceVy || -17.8;
            f.y = pl.y - 4;
            f.onPlatform = false;
            f.jumpsLeft = 2;
            f._lotusBounceCd = 10;
            f.visSx = 0.82;
            f.visSy = 1.24;
            pl._bounceAnim = 18;
            H.sfxPlay('jump');
            H.spawnParticles(f.x, pl.y, 12, '#4ade80', 5.5, 4.5, 0.12, 20);
            H.spawnParticles(f.x, pl.y - 4, 6, '#5eead4', 4.0, 3.5, -0.05, 18);
            H.spawnMangaSfx(f.x, pl.y - 34, 'ビョン!!', '#4ade80', 22);
          }
        }
      }

      // --- Breakable & 5s-reforming shrine pillars (uchiha_shrine) ---
      if (pl.breakable) {
        if (pl._shake > 0) pl._shake--;
        if (pl._reformedFlash > 0) pl._reformedFlash--;
        if (pl.broken) {
          pl.x = -9999;
          pl.respawnTimer = Math.max(0, (pl.respawnTimer || 0) - 1);
          if (pl.respawnTimer === 0) {
            pl.broken = false;
            pl.x = pl.baseX;
            pl.hp = pl.maxHp || 90;
            pl.standTicks = 0;
            pl._reformedFlash = 24;
            H.sfxPlay('charge');
            H.spawnParticles(pl.baseX + pl.w * 0.5, pl.y + 4, 14, '#818cf8', 4.5, 4, -0.06, 22);
            H.spawnMangaSfx(pl.baseX + pl.w * 0.5, pl.y - 22, 'キィン!!', '#93c5fd', 18);
          }
        } else {
          let someoneStanding = false;
          for (const f of fighters) {
            if (f.onPlatform && Math.abs(f.y - pl.y) <= 3 && f.x >= pl.x - 16 && f.x <= pl.x + pl.w + 16) {
              someoneStanding = true;
              pl.standTicks = (pl.standTicks || 0) + 1;
              if (pl.standTicks % 3 === 0) {
                _damageBreakablePillar(pl, 2, battle, H);
              }
              if (pl.broken) {
                f.onPlatform = false;
                f.vy = Math.max(f.vy, 1.5);
              }
            }
          }
          if (!someoneStanding && !pl.broken && pl.standTicks > 0) {
            pl.standTicks = Math.max(0, pl.standTicks - 0.5);
          }
          // Heavy projectiles striking the pillar also fracture it
          if (!pl.broken && battle.projectiles) {
            for (const p of battle.projectiles) {
              if (!p.heavy) continue;
              if (p.x >= pl.x - 24 && p.x <= pl.x + pl.w + 24 && Math.abs(p.y - pl.y) < 58) {
                _damageBreakablePillar(pl, 38, battle, H);
                break;
              }
            }
          }
        }
      }
    }
  }

  // Per-fighter status timers (lotus cooldown, poison DOT, ice mirror speed boost)
  for (const f of fighters) {
    if (f._lotusBounceCd > 0) f._lotusBounceCd--;
    if (f._mirrorTriggerCd > 0) f._mirrorTriggerCd--;
    if (f._poisonTimer > 0) {
      f._poisonTimer--;
      if (f._poisonTimer % 24 === 0 && f.hp > 1 && battle.phase === 'fight') {
        f.hp = Math.max(1, f.hp - 4);
        H.spawnParticles(f.x, f.y - 48, 4, '#a855f7', 2.2, 4, -0.08, 16);
        H.spawnParticles(f.x, f.y - 44, 3, '#4ade80', 1.8, 3.5, -0.06, 14);
      }
    }
    if (f._mirrorBoost > 0) {
      f._mirrorBoost--;
      if (Math.abs(f.vx) > 0.8 && f.state !== 'hurt' && f.state !== 'knockdown') {
        f.x = Math.max(48, Math.min(H.WORLD_W - 48, f.x + f.vx * 0.26));
      }
      if (tick % 4 === 0 && f.afterimages) {
        f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, pose: f.lastPose || 1, alpha: 0.72 });
        if (f.afterimages.length > 6) f.afterimages.shift();
        H.spawnParticles(f.x, f.y - 42, 2, '#7dd3fc', 2.4, 3, -0.03, 12);
      }
    }
  }

  const gm = stage.gimmick;
  if (!NEW_STAGE_GIMMICKS.has(gm)) return false;
  if (!H.gimmicksEnabled || battle.phase !== 'fight') return true;

  if (!battle.hazards) battle.hazards = [];
  if (!battle.pickups) battle.pickups = [];

  battle.gimmickTimer = (typeof battle.gimmickTimer === 'number' ? battle.gimmickTimer : 140) - 1;

  // ==========================================================================
  // GIMMICK 1: forestVenom (Forest of Death — Poison Mist + Giant Snake Lunge)
  // ==========================================================================
  if (gm === 'forestVenom') {
    if (battle.gimmickTimer <= 0) {
      battle._forestCycle = ((battle._forestCycle || 0) + 1) % 3;
      if (battle._forestCycle === 0) {
        // Giant snake ambush from left or right edge
        battle.gimmickTimer = 250;
        const fromLeft = Math.random() < 0.5;
        battle.hazards.push({
          kind: 'giantSnake',
          fromLeft,
          dir: fromLeft ? 1 : -1,
          x: fromLeft ? 44 : H.WORLD_W - 44,
          y: H.GROUND_Y - 34,
          warn: 58,
          active: 96,
          r: 68,
          hitSlots: {},
        });
        H.spawnMangaSfx(fromLeft ? 115 : H.WORLD_W - 115, H.GROUND_Y - 90, 'シャーッ!!', '#a855f7', 24);
      } else {
        // Toxic purple-green mist pool on ground
        battle.gimmickTimer = 215;
        const target = fighters[Math.floor(Math.random() * fighters.length)];
        const mx = Math.max(180, Math.min(H.WORLD_W - 180, (target ? target.x : H.WORLD_W * 0.5) + (Math.random() - 0.5) * 180));
        battle.hazards.push({
          kind: 'venomMist',
          x: mx,
          y: H.GROUND_Y,
          warn: 56,
          active: 115,
          r: 78,
        });
      }
    }
  }

  // ==========================================================================
  // GIMMICK 2: cliffQuake (Hokage Rock — Tremor + Bouncing Boulders + Shards)
  // ==========================================================================
  else if (gm === 'cliffQuake') {
    if (battle.gimmickTimer <= 0) {
      battle.gimmickTimer = 235;
      battle.shake = Math.max(battle.shake || 0, 7);
      H.sfxPlay('heavy');
      H.spawnMangaSfx(H.WORLD_W * 0.5, 130, 'ゴゴゴ!!', '#fb923c', 26);
      const count = 2 + (Math.random() < 0.45 ? 1 : 0);
      for (let k = 0; k < count; k++) {
        const bx = 210 + k * 340 + (Math.random() - 0.5) * 150;
        battle.hazards.push({
          kind: 'cliffBoulder',
          x: Math.max(150, Math.min(H.WORLD_W - 150, bx)),
          y: -24 - k * 28,
          vx: (Math.random() - 0.5) * 2.8,
          vy: 3.5,
          rot: 0,
          bounces: 0,
          warn: 48 + k * 14,
          active: 120,
          r: 34,
          hitSlots: {},
        });
      }
    }
  }

  // ==========================================================================
  // GIMMICK 3: sageOil (Mount Myoboku — Central Glowing Sage Oil Waterfall)
  // ==========================================================================
  else if (gm === 'sageOil') {
    const oilX = H.WORLD_W * 0.5;
    const oilHalfW = 108;
    for (const f of fighters) {
      if (Math.abs(f.x - oilX) <= oilHalfW && f.y >= H.GROUND_Y - 76) {
        f.energy = Math.min(300, f.energy + 1.65);
        if (!f.awakened) f.awakenGauge = Math.min(100, f.awakenGauge + 0.34);
        if (tick % 8 === 0) {
          H.spawnParticles(f.x + (Math.random() - 0.5) * 34, f.y - 12, 3, '#5eead4', 2.6, 4, -0.14, 22);
          H.spawnParticles(f.x + (Math.random() - 0.5) * 28, f.y - 18, 2, '#fde047', 2.2, 3.5, -0.16, 20);
        }
        if (tick % 54 === 0) {
          H.sfxPlay('charge');
          H.spawnMangaSfx(f.x, f.y - 96, 'シュウゥ!!', '#5eead4', 19);
        }
      }
    }
  }

  // ==========================================================================
  // GIMMICK 4: kirinStorm (Uchiha Shrine — Gathering Thundercloud + Kirin Bolt)
  // ==========================================================================
  else if (gm === 'kirinStorm') {
    if (battle.gimmickTimer <= 0) {
      battle.gimmickTimer = 240;
      const target = fighters[Math.floor(Math.random() * fighters.length)];
      const kx = Math.max(190, Math.min(H.WORLD_W - 190, (target ? target.x : H.WORLD_W * 0.5) + (Math.random() - 0.5) * 140));
      battle.skyDarken = Math.max(battle.skyDarken || 0, 34);
      battle.hazards.push({
        kind: 'kirinStrike',
        x: kx,
        y: H.GROUND_Y,
        warn: 68,
        active: 30,
        r: 68,
        struck: false,
      });
      H.spawnMangaSfx(kx, 118, 'ゴロゴロ!!', '#93c5fd', 24);
    }
  }

  // ==========================================================================
  // GIMMICK 5: iceMirrors (Naruto Bridge — Demonic Ice Crystal Mirrors)
  // ==========================================================================
  else if (gm === 'iceMirrors') {
    const activeMirrors = battle.hazards.filter((h) => h.kind === 'iceMirror');
    if (activeMirrors.length === 0 && battle.gimmickTimer <= 0) {
      battle.gimmickTimer = 420;
      const offset = (battle._mirrorPhase = ((battle._mirrorPhase || 0) + 1) % 2) === 0 ? 220 : 300;
      [offset, H.WORLD_W - offset].forEach((mx) => {
        battle.hazards.push({
          kind: 'iceMirror',
          x: mx,
          y: H.GROUND_Y - 70,
          w: 38,
          h: 136,
          warn: 34,
          active: 310,
          r: 46,
          flash: 0,
        });
      });
      H.sfxPlay('select');
      H.spawnMangaSfx(offset, H.GROUND_Y - 148, 'キィン!!', '#bae6fd', 20);
      H.spawnMangaSfx(H.WORLD_W - offset, H.GROUND_Y - 148, 'キィン!!', '#bae6fd', 20);
    }
  }

  // ==========================================================================
  // GIMMICK 6: sandVortex (Sunagakure Arena — Central Pull + Edge Sand Pillars)
  // ==========================================================================
  else if (gm === 'sandVortex') {
    if (battle.gimmickTimer <= 0) {
      battle.gimmickTimer = 310;
      const cx = H.WORLD_W * 0.5;
      battle.hazards.push({
        kind: 'sandVortex',
        x: cx,
        y: H.GROUND_Y,
        warn: 46,
        active: 175,
        r: 235,
        pillarsSpawned: false,
      });
      H.spawnMangaSfx(cx, H.GROUND_Y - 82, 'ゴゴゴ!!', '#fbbf24', 25);
    }
  }

  // ==========================================================================
  // Process Active New-Stage Hazards (leaves legacy hazard kinds untouched)
  // ==========================================================================
  for (let i = battle.hazards.length - 1; i >= 0; i--) {
    const h = battle.hazards[i];
    if (
      h.kind !== 'venomMist' &&
      h.kind !== 'giantSnake' &&
      h.kind !== 'cliffBoulder' &&
      h.kind !== 'kirinStrike' &&
      h.kind !== 'iceMirror' &&
      h.kind !== 'sandVortex' &&
      h.kind !== 'sandPillar'
    ) {
      continue;
    }

    if (h.warn > 0) {
      h.warn--;
      if (h.kind === 'kirinStrike' && h.warn === 10) {
        battle.skyDarken = Math.max(battle.skyDarken || 0, 26);
      }
      continue;
    }

    h.active--;

    if (h.kind === 'venomMist') {
      if (h.active % 6 === 0) {
        H.spawnParticles(h.x + (Math.random() - 0.5) * h.r * 1.4, H.GROUND_Y - 8, 2, Math.random() < 0.5 ? '#a855f7' : '#4ade80', 2.4, 5, -0.09, 22);
      }
      if (h.active % 18 === 0) {
        for (const f of fighters) {
          if (Math.abs(f.x - h.x) < h.r && f.y > H.GROUND_Y - 68 && f.invuln <= 0 && f.state !== 'guard') {
            f.hp = Math.max(1, f.hp - 10);
            f._poisonTimer = Math.max(f._poisonTimer || 0, 125);
            H.spawnParticles(f.x, f.y - 36, 5, '#a855f7', 3, 4, -0.08, 16);
          }
        }
      }
    } else if (h.kind === 'giantSnake') {
      h.x += h.dir * 16.5;
      if (h.active % 3 === 0) {
        H.spawnParticles(h.x - h.dir * 40, h.y + 18, 2, '#9333ea', 3.5, 5, 0.08, 16);
      }
      for (const f of fighters) {
        if (h.hitSlots[f.slot]) continue;
        if (Math.abs(f.x - h.x) < 76 && f.y > H.GROUND_Y - 86) {
          h.hitSlots[f.slot] = true;
          H.sfxPlay('heavy');
          battle.shake = Math.max(battle.shake || 0, 9);
          _applyStageHazardDamage(f, h.x - h.dir * 40, 50, 9.2, -9.8, 26, 'ガブッ!!', '#c084fc', battle, H, {
            poisonTicks: 150,
          });
        }
      }
      if (h.x < -160 || h.x > H.WORLD_W + 160) h.active = 0;
    } else if (h.kind === 'cliffBoulder') {
      h.x += h.vx;
      h.y += h.vy;
      h.vy += 0.62;
      h.rot = (h.rot || 0) + (h.vx >= 0 ? 0.16 : -0.16);
      for (const f of fighters) {
        if (h.hitSlots[f.slot]) continue;
        if (Math.hypot(f.x - h.x, (f.y - 44) - h.y) < h.r + 28) {
          h.hitSlots[f.slot] = true;
          H.sfxPlay('heavy');
          battle.shake = Math.max(battle.shake || 0, 10);
          _applyStageHazardDamage(f, h.x, 42, 8.5, -10.5, 24, 'ドゴォ!!', '#fb923c', battle, H);
        }
      }
      if (h.y >= H.GROUND_Y - h.r * 0.65) {
        h.y = H.GROUND_Y - h.r * 0.65;
        h.bounces++;
        H.sfxPlay('explode');
        battle.shake = Math.max(battle.shake || 0, 8);
        H.spawnGroundCrack(h.x, H.GROUND_Y, 92, '#fb923c');
        H.spawnParticles(h.x, H.GROUND_Y - 4, 12, '#a8a29e', 5.5, 5, 0.25, 22);
        if (h.bounces === 1) {
          h.vy = -10.5;
          h.vx = (h.vx >= 0 ? 1 : -1) * (2.6 + Math.random() * 2.4);
          h.hitSlots = {};
        } else {
          // Shatter into rubble and chance to drop collectible Chakra Shard
          if (battle.pickups.length < 2 && Math.random() < 0.65) {
            battle.pickups.push({
              kind: 'chakraShard',
              x: Math.max(120, Math.min(H.WORLD_W - 120, h.x)),
              y: H.GROUND_Y - 26,
              life: 360,
            });
          }
          h.active = 0;
        }
      }
    } else if (h.kind === 'kirinStrike') {
      if (!h.struck) {
        h.struck = true;
        H.sfxPlay('beam');
        battle.shake = Math.max(battle.shake || 0, 15);
        battle.flashAlpha = 0.28;
        battle.flashColor = '#bae6fd';
        H.spawnGroundCrack(h.x, H.GROUND_Y, 155, '#60a5fa');
        H.spawnVfxBurst('energy', 7, h.x, H.GROUND_Y - 64, 190, 18);
        H.spawnParticles(h.x, H.GROUND_Y - 24, 22, '#93c5fd', 8, 5, 0.08, 24);
        H.spawnMangaSfx(h.x, H.GROUND_Y - 128, 'バリバリ!!', '#7dd3fc', 28);
        for (const f of fighters) {
          if (Math.abs(f.x - h.x) < h.r + 14) {
            _applyStageHazardDamage(f, h.x, 56, 9.5, -12.0, 28, 'ビリッ!!', '#38bdf8', battle, H);
          }
        }
        // Kirin bolt also shatters any breakable shrine pillar directly beneath it
        if (stage.platforms) {
          for (const pl of stage.platforms) {
            if (pl.breakable && !pl.broken && h.x >= pl.x - 36 && h.x <= pl.x + pl.w + 36) {
              _damageBreakablePillar(pl, 999, battle, H);
            }
          }
        }
      }
    } else if (h.kind === 'iceMirror') {
      if (h.flash > 0) h.flash--;
      // Reflect & accelerate projectiles hitting the Ice Mirror
      if (battle.projectiles) {
        for (const p of battle.projectiles) {
          if (p._mirrorCooldown > 0) {
            p._mirrorCooldown--;
            continue;
          }
          if (Math.abs(p.vx) < 0.6) continue;
          if (Math.abs(p.x - h.x) < (h.w * 0.5 + (p.w || 32) * 0.45) && Math.abs(p.y - h.y) < (h.h * 0.5 + (p.h || 32) * 0.45)) {
            p.vx = -p.vx * 1.38;
            p.vy = (p.vy || 0) * 1.1;
            p.owner = p.owner === 1 ? 2 : 1;
            p.dmg = Math.round((p.dmg || 40) * 1.15);
            p.life = Math.max(p.life || 30, 52);
            p._mirrorCooldown = 14;
            h.flash = 14;
            H.sfxPlay('guard');
            H.spawnParticles(h.x, p.y, 12, '#7dd3fc', 6.5, 4, 0.04, 18);
            H.spawnMangaSfx(h.x, p.y - 30, 'キィン!!', '#bae6fd', 22);
          }
        }
      }
      // Fighters dashing near the mirror gain speed boost + icy afterimages
      for (const f of fighters) {
        if (f._mirrorTriggerCd > 0) continue;
        const near = Math.abs(f.x - h.x) < 62 && Math.abs((f.y - 44) - h.y) < 78;
        const movingFast = f.state === 'dash' || Math.abs(f.vx) >= 4.2;
        if (near && movingFast) {
          f._mirrorBoost = 150;
          f._mirrorTriggerCd = 95;
          h.flash = 12;
          H.sfxPlay('dash');
          H.spawnParticles(f.x, f.y - 44, 12, '#bae6fd', 5.5, 4, -0.02, 18);
          H.spawnMangaSfx(f.x, f.y - 96, 'シュン!!', '#7dd3fc', 23);
        }
      }
    } else if (h.kind === 'sandVortex') {
      // Pull fighters toward the center vortex to force melee clashes
      for (const f of fighters) {
        const dx = h.x - f.x;
        if (Math.abs(dx) < h.r + 120 && Math.abs(dx) > 22 && f.y > H.GROUND_Y - 125) {
          const pull = (f.state === 'guard' ? 0.55 : 1.85) * Math.sign(dx);
          f.x = Math.max(48, Math.min(H.WORLD_W - 48, f.x + pull));
        }
      }
      if (h.active % 5 === 0) {
        const ang = tick * 0.25 + Math.random() * Math.PI * 2;
        const rad = 40 + Math.random() * (h.r * 0.75);
        H.spawnParticles(h.x + Math.cos(ang) * rad, H.GROUND_Y - 6, 2, '#f59e0b', 3.2, 4, -0.08, 18);
      }
      // Spawn twin edge sand geyser pillars mid-vortex for aerial launches
      if (!h.pillarsSpawned && h.active === 120) {
        h.pillarsSpawned = true;
        [-225, 225].forEach((off) => {
          battle.hazards.push({
            kind: 'sandPillar',
            x: h.x + off,
            y: H.GROUND_Y,
            warn: 34,
            active: 48,
            r: 44,
          });
        });
      }
    } else if (h.kind === 'sandPillar') {
      if (h.active % 4 === 0) {
        H.spawnParticles(h.x + (Math.random() - 0.5) * 34, H.GROUND_Y - 14, 3, '#fbbf24', 4.5, 5, -0.22, 20);
      }
      for (const f of fighters) {
        if (Math.abs(f.x - h.x) < h.r && f.y > H.GROUND_Y - 145) {
          f.vy = -17.2;
          f.y = Math.min(f.y, H.GROUND_Y - 8);
          f.onPlatform = false;
          f.jumpsLeft = 2;
          if (h.active % 16 === 0) {
            H.sfxPlay('jump');
            H.spawnMangaSfx(f.x, f.y - 88, 'ザザッ!!', '#fcd34d', 22);
          }
        }
      }
    }

    if (h.active <= 0) battle.hazards.splice(i, 1);
  }

  // Process custom pickups (chakraShard from cliffQuake boulders)
  for (let i = battle.pickups.length - 1; i >= 0; i--) {
    const pk = battle.pickups[i];
    if (pk.kind !== 'chakraShard') continue;
    pk.life--;
    let taken = false;
    for (const f of fighters) {
      if (!taken && Math.hypot(f.x - pk.x, (f.y - 44) - pk.y) < 54) {
        taken = true;
        f.energy = Math.min(300, f.energy + 90);
        if (!f.awakened) f.awakenGauge = Math.min(100, f.awakenGauge + 14);
        H.sfxPlay('awaken');
        H.spawnParticles(pk.x, pk.y, 14, '#38bdf8', 5.5, 4, -0.08, 22);
        H.spawnMangaSfx(f.x, f.y - 98, 'キラーン!!', '#38bdf8', 22);
      }
    }
    if (taken || pk.life <= 0) battle.pickups.splice(i, 1);
  }

  return true;
}

/* ============================================================================
 * New Weather Layers for the 6 New Stages (called inside atmosphere/stage draw)
 * ============================================================================ */
function drawNewStageWeather(c, stage, tick) {
  if (!stage) return;
  const w = stage.weather;
  c.save();
  if (w === 'forest_spores') {
    for (let i = 0; i < 24; i++) {
      const px = ((i * 73 + Math.sin(tick * 0.02 + i) * 32 + tick * 0.45) % STAGE_WORLD_W + STAGE_WORLD_W) % STAGE_WORLD_W;
      const py = 70 + ((i * 53 + Math.cos(tick * 0.025 + i * 1.7) * 26) % 390);
      c.fillStyle = i % 3 === 0 ? 'rgba(192,132,252,0.68)' : 'rgba(190,242,100,0.72)';
      c.fillRect(px, py, 3, 3);
    }
  } else if (w === 'sunset_leaves') {
    for (let i = 0; i < 22; i++) {
      const lx = ((i * 89 + tick * 2.2) % (STAGE_WORLD_W + 40)) - 20;
      const ly = 55 + ((i * 61 + tick * 0.9) % 410) + Math.sin(tick * 0.06 + i) * 14;
      c.fillStyle = i % 2 === 0 ? '#fb923c' : '#fde047';
      c.fillRect(lx, ly, 6, 3);
    }
  } else if (w === 'sage_spores') {
    for (let i = 0; i < 26; i++) {
      const sx = ((i * 67 + Math.sin(tick * 0.03 + i) * 22) % STAGE_WORLD_W + STAGE_WORLD_W) % STAGE_WORLD_W;
      const sy = STAGE_GROUND_Y - ((tick * 1.1 + i * 39) % 430);
      c.fillStyle = i % 2 === 0 ? 'rgba(94,234,212,0.75)' : 'rgba(253,224,71,0.72)';
      c.beginPath();
      c.arc(sx, sy, 2 + (i % 2), 0, Math.PI * 2);
      c.fill();
    }
  } else if (w === 'storm_rain') {
    c.strokeStyle = 'rgba(191,219,254,0.34)';
    c.lineWidth = 1.4;
    for (let i = 0; i < 72; i++) {
      const rx = ((i * 51 + tick * 5.2) % (STAGE_WORLD_W + 60)) - 30;
      const ry = ((i * 83 + tick * 19) % (STAGE_GROUND_Y + 12)) - 12;
      c.beginPath();
      c.moveTo(rx, ry);
      c.lineTo(rx - 7, ry + 22);
      c.stroke();
    }
  } else if (w === 'sea_mist') {
    c.fillStyle = 'rgba(224,242,254,0.12)';
    for (let i = 0; i < 16; i++) {
      const mx = ((i * 107 - tick * 0.9) % (STAGE_WORLD_W + 140) + STAGE_WORLD_W + 140) % (STAGE_WORLD_W + 140) - 70;
      const my = STAGE_GROUND_Y - 18 - (i % 4) * 26;
      c.beginPath();
      c.ellipse(mx, my, 78 + (i % 3) * 24, 18 + (i % 2) * 8, 0, 0, Math.PI * 2);
      c.fill();
    }
  } else if (w === 'sandstorm') {
    c.strokeStyle = 'rgba(253,224,71,0.28)';
    c.lineWidth = 1.8;
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 71 + tick * 9.5) % (STAGE_WORLD_W + 90)) - 45;
      const sy = 50 + ((i * 47 + tick * 1.4) % 425);
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(sx + 26 + (i % 3) * 10, sy + 4);
      c.stroke();
    }
  }
  c.restore();
}

/* ============================================================================
 * Render 6 New Stage Platform Styles + New Stage Interactive Gimmicks
 * ZERO Chinese text in all Canvas rendering!
 * ============================================================================ */
function drawNewStagePlatforms(c, stage, tick, battleRef) {
  if (!stage || !stage.platforms) return;

  for (const pl of stage.platforms) {
    const st = pl.style;
    if (
      st !== 'branch' &&
      st !== 'cliff' &&
      st !== 'lotus' &&
      st !== 'shrine' &&
      st !== 'mirror' &&
      st !== 'sandstone'
    ) {
      continue;
    }

    c.save();

    if (st === 'branch') {
      // Multi-tier ancient gnarled Forest of Death tree branch with moss & vines
      const x = pl.x, y = pl.y, w = pl.w;
      c.fillStyle = '#3b2214';
      c.beginPath();
      c.moveTo(x - 6, y + 2);
      c.lineTo(x + w + 6, y + 2);
      c.lineTo(x + w - 4, y + 15);
      c.lineTo(x + w * 0.52, y + 18);
      c.lineTo(x + 6, y + 14);
      c.closePath();
      c.fill();
      c.strokeStyle = '#1c1008';
      c.lineWidth = 2;
      c.stroke();

      // Bark grain ridges
      c.strokeStyle = '#5c3822';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x + 12, y + 8);
      c.lineTo(x + w * 0.45, y + 10);
      c.moveTo(x + w * 0.55, y + 7);
      c.lineTo(x + w - 14, y + 11);
      c.stroke();

      // Vibrant moss top cap
      c.fillStyle = '#4d7c0f';
      c.fillRect(x - 3, y - 1, w + 6, 5);
      c.fillStyle = '#84cc16';
      c.fillRect(x + 4, y - 1, w - 8, 2);

      // Hanging swaying vines
      c.strokeStyle = '#65a30d';
      c.lineWidth = 2;
      const sway = Math.sin(tick * 0.05 + x * 0.02) * 5;
      for (let v = 0; v < 3; v++) {
        const vx = x + 22 + v * ((w - 44) / 2);
        const vh = 16 + (v % 2) * 10;
        c.beginPath();
        c.moveTo(vx, y + 13);
        c.quadraticCurveTo(vx + sway, y + 13 + vh * 0.6, vx + sway * 1.4, y + 13 + vh);
        c.stroke();
      }
    } else if (st === 'cliff') {
      // Stepped Hokage Rock sunlit cliff ledge
      const x = pl.x, y = pl.y, w = pl.w;
      c.fillStyle = '#573d2c';
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + w, y);
      c.lineTo(x + w - 10, y + 19);
      c.lineTo(x + w * 0.65, y + 23);
      c.lineTo(x + w * 0.3, y + 18);
      c.lineTo(x + 8, y + 21);
      c.closePath();
      c.fill();
      c.strokeStyle = '#291a12';
      c.lineWidth = 2;
      c.stroke();

      // Warm sunset rim highlight on stone edge
      c.fillStyle = '#d97706';
      c.fillRect(x - 2, y, w + 4, 5);
      c.fillStyle = '#fde68a';
      c.fillRect(x, y, w, 2);

      // Subtle rock fissure details
      c.strokeStyle = 'rgba(28,15,10,0.55)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x + w * 0.35, y + 5);
      c.lineTo(x + w * 0.31, y + 16);
      c.moveTo(x + w * 0.72, y + 5);
      c.lineTo(x + w * 0.76, y + 18);
      c.stroke();
    } else if (st === 'lotus') {
      // Bouncy giant Mount Myoboku lotus lily pad
      const x = pl.x, w = pl.w;
      const bounceOffset = pl._bounceAnim > 0 ? Math.sin(pl._bounceAnim * 0.75) * 6 : Math.sin(tick * 0.05 + x * 0.01) * 1.5;
      const y = pl.y + bounceOffset;

      // Glowing sage underside aura
      c.fillStyle = 'rgba(45,212,191,0.22)';
      c.beginPath();
      c.ellipse(x + w * 0.5, y + 10, w * 0.52, 9, 0, 0, Math.PI * 2);
      c.fill();

      // Thick green lotus leaf body
      c.fillStyle = '#15803d';
      c.beginPath();
      c.ellipse(x + w * 0.5, y + 6, w * 0.52, 9, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#052e16';
      c.lineWidth = 2;
      c.stroke();

      // Bright top surface & leaf veins
      c.fillStyle = '#4ade80';
      c.beginPath();
      c.ellipse(x + w * 0.5, y + 3, w * 0.49, 5.5, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#bbf7d0';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(x + 16, y + 3);
      c.lineTo(x + w - 16, y + 3);
      c.stroke();

      // Spring chevrons (pure icon, zero text)
      const pulse = 0.5 + 0.5 * Math.sin(tick * 0.14);
      c.strokeStyle = `rgba(254,240,138,${0.45 + pulse * 0.4})`;
      c.lineWidth = 2;
      const cx = x + w * 0.5;
      c.beginPath();
      c.moveTo(cx - 10, y - 4);
      c.lineTo(cx, y - 10);
      c.lineTo(cx + 10, y - 4);
      c.stroke();
    } else if (st === 'shrine') {
      // Breakable & 5s-reforming Uchiha Shrine stone pillar slab
      const drawX = pl.broken ? pl.baseX : pl.x;
      const shakeX = pl._shake > 0 ? (Math.random() - 0.5) * 4 : 0;
      const x = drawX + shakeX, y = pl.y, w = pl.w;

      if (pl.broken) {
        // Reforming ghostly energy frame + progress fill
        const prog = 1 - Math.max(0, (pl.respawnTimer || 0) / 300);
        c.strokeStyle = `rgba(129,140,248,${0.35 + prog * 0.55})`;
        c.setLineDash([6, 4]);
        c.lineWidth = 2;
        c.strokeRect(x, y, w, 15);
        c.setLineDash([]);
        c.fillStyle = 'rgba(99,102,241,0.22)';
        c.fillRect(x, y, w * prog, 15);
        // Floating reforming crystal sparks
        c.fillStyle = '#c4b5fd';
        for (let k = 0; k < 4; k++) {
          const sx = x + ((k * 47 + tick * 2.5) % w);
          const sy = y + 8 + Math.sin(tick * 0.15 + k) * 6;
          c.fillRect(sx, sy, 3, 3);
        }
      } else {
        const hpRatio = (typeof pl.hp === 'number' ? pl.hp : 90) / (pl.maxHp || 90);
        // Stone pillar slab
        c.fillStyle = pl._reformedFlash > 0 ? '#6366f1' : '#334155';
        c.fillRect(x, y, w, 15);
        c.fillStyle = '#94a3b8';
        c.fillRect(x - 3, y, w + 6, 4);
        // Uchiha crimson trim line
        c.fillStyle = hpRatio < 0.45 ? '#ef4444' : '#b91c1c';
        c.fillRect(x + 8, y + 6, w - 16, 3);
        c.strokeStyle = '#0f172a';
        c.lineWidth = 2;
        c.strokeRect(x, y, w, 15);

        // Progressive crack lines when damaged
        if (hpRatio < 0.78) {
          c.strokeStyle = hpRatio < 0.4 ? '#f87171' : '#0f172a';
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(x + w * 0.32, y);
          c.lineTo(x + w * 0.38, y + 8);
          c.lineTo(x + w * 0.34, y + 15);
          if (hpRatio < 0.48) {
            c.moveTo(x + w * 0.68, y);
            c.lineTo(x + w * 0.62, y + 7);
            c.lineTo(x + w * 0.70, y + 15);
          }
          c.stroke();
        }
      }
    } else if (st === 'mirror') {
      // Great Naruto Bridge steel girder & timber plank scaffold
      const x = pl.x, y = pl.y, w = pl.w;
      c.fillStyle = '#475569';
      c.fillRect(x, y + 4, w, 11);
      // Truss cross-bracing
      c.strokeStyle = '#94a3b8';
      c.lineWidth = 1.5;
      c.beginPath();
      for (let gx = x + 6; gx < x + w - 12; gx += 22) {
        c.moveTo(gx, y + 5);
        c.lineTo(gx + 16, y + 14);
        c.moveTo(gx + 16, y + 5);
        c.lineTo(gx, y + 14);
      }
      c.stroke();
      // Timber top deck
      c.fillStyle = '#92400e';
      c.fillRect(x - 3, y, w + 6, 5);
      c.fillStyle = '#d97706';
      c.fillRect(x - 2, y, w + 4, 2);
      c.strokeStyle = '#0f172a';
      c.lineWidth = 1.8;
      c.strokeRect(x, y, w, 15);
    } else if (st === 'sandstone') {
      // Horizontally moving Sunagakure floating sandstone slab
      const x = pl.x, y = pl.y, w = pl.w;
      // Wind-sand cushion underneath
      c.fillStyle = 'rgba(251,191,36,0.28)';
      c.beginPath();
      c.ellipse(x + w * 0.5, y + 18, w * 0.44, 6, 0, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#b45309';
      c.fillRect(x, y, w, 14);
      c.fillStyle = '#f59e0b';
      c.fillRect(x - 2, y, w + 4, 4);
      c.fillStyle = '#fef08a';
      c.fillRect(x + 2, y, w - 4, 2);
      c.strokeStyle = '#451a03';
      c.lineWidth = 2;
      c.strokeRect(x, y, w, 14);

      // Carved wind-rune accent in center
      c.fillStyle = '#14b8a6';
      c.fillRect(x + w * 0.5 - 12, y + 6, 24, 3);
    }

    c.restore();
  }

  // Also draw the 6 new interactive gimmicks if battle context is available
  const b = battleRef || (typeof battle !== 'undefined' ? battle : null);
  if (b && b.stage && NEW_STAGE_GIMMICKS.has(b.stage.gimmick)) {
    drawNewStageGimmicks(c, b, tick);
  }
}

/**
 * Draws active hazards, interactive zones, and custom pickups for the 6 new stages.
 * Guarded against double-drawing in the same tick.
 */
function drawNewStageGimmicks(c, b, tick) {
  if (!b || !b.stage) return;
  if (typeof appState !== 'undefined' && appState && !appState.gimmicksEnabled) return;
  if (b._lastNewGimmickDrawTick === tick) return;
  b._lastNewGimmickDrawTick = tick;

  const gm = b.stage.gimmick;

  // Persistent Stage Zone: Mount Myoboku Sage Oil Waterfall & Glowing Pool
  if (gm === 'sageOil') {
    const cx = STAGE_WORLD_W * 0.5;
    const pulse = 0.5 + 0.5 * Math.sin(tick * 0.1);
    c.save();
    // Vertical glowing sage waterfall veil
    const wfGrad = c.createLinearGradient(cx, 120, cx, STAGE_GROUND_Y);
    wfGrad.addColorStop(0, 'rgba(94,234,212,0.06)');
    wfGrad.addColorStop(0.55, 'rgba(253,224,71,0.18)');
    wfGrad.addColorStop(1, 'rgba(45,212,191,0.42)');
    c.fillStyle = wfGrad;
    c.fillRect(cx - 56, 120, 112, STAGE_GROUND_Y - 120);

    // Shimmer streaks falling inside the waterfall
    c.strokeStyle = 'rgba(254,249,195,0.45)';
    c.lineWidth = 2;
    for (let k = 0; k < 5; k++) {
      const sx = cx - 36 + k * 18;
      const sy = 140 + ((tick * 6 + k * 68) % (STAGE_GROUND_Y - 170));
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(sx, sy + 28);
      c.stroke();
    }

    // Glowing floor pool ellipse
    c.fillStyle = `rgba(45,212,191,${0.26 + pulse * 0.14})`;
    c.strokeStyle = `rgba(253,224,71,${0.55 + pulse * 0.35})`;
    c.lineWidth = 2.5;
    c.beginPath();
    c.ellipse(cx, STAGE_GROUND_Y - 2, 108, 15, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
  }

  // Draw active new-stage hazards
  if (b.hazards) {
    for (const h of b.hazards) {
      c.save();

      if (h.kind === 'venomMist') {
        if (h.warn > 0) {
          const flash = h.warn % 10 < 5;
          c.fillStyle = 'rgba(168,85,247,0.22)';
          c.strokeStyle = flash ? '#a3e635' : '#a855f7';
          c.lineWidth = 3;
          c.beginPath();
          c.ellipse(h.x, STAGE_GROUND_Y - 2, h.r, 15, 0, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          if (flash) {
            c.font = '900 20px sans-serif';
            c.fillStyle = '#d9f99d';
            c.textAlign = 'center';
            c.fillText('!', h.x, STAGE_GROUND_Y - 26);
          }
        } else {
          // Bubbling toxic mist clouds
          const alpha = Math.min(1, h.active / 24);
          c.globalAlpha = alpha * 0.72;
          for (let k = -2; k <= 2; k++) {
            const bx = h.x + k * (h.r * 0.34);
            const by = STAGE_GROUND_Y - 14 - Math.abs(Math.sin(tick * 0.1 + k)) * 18;
            c.fillStyle = k % 2 === 0 ? '#7e22ce' : '#4d7c0f';
            c.beginPath();
            c.arc(bx, by, 24 + (k % 2) * 6, 0, Math.PI * 2);
            c.fill();
          }
        }
      } else if (h.kind === 'giantSnake') {
        if (h.warn > 0) {
          const ex = h.fromLeft ? 58 : STAGE_WORLD_W - 58;
          const flash = h.warn % 8 < 4;
          // Danger lane pulse line along ground
          c.fillStyle = 'rgba(147,51,234,0.18)';
          c.fillRect(0, STAGE_GROUND_Y - 64, STAGE_WORLD_W, 64);
          c.strokeStyle = flash ? '#facc15' : '#a855f7';
          c.lineWidth = 3;
          c.beginPath();
          c.arc(ex, h.y, 24, 0, Math.PI * 2);
          c.stroke();
          // Glowing reptile slit eye
          c.fillStyle = '#facc15';
          c.beginPath();
          c.ellipse(ex, h.y, 12, 7, 0, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#09090b';
          c.fillRect(ex - 1.5, h.y - 6, 3, 12);
          if (flash) {
            c.font = '900 22px sans-serif';
            c.fillStyle = '#fde047';
            c.textAlign = 'center';
            c.fillText('!', ex, h.y - 34);
          }
        } else {
          // Giant serpent body + fanged head lunging across ground
          c.translate(h.x, h.y);
          c.scale(h.dir, 1);
          // Undulating scaled segments
          for (let seg = 4; seg >= 1; seg--) {
            const sy = Math.sin(tick * 0.45 + seg * 1.1) * 11;
            const sr = 24 - seg * 2.5;
            c.fillStyle = seg % 2 === 0 ? '#581c87' : '#3b0764';
            c.beginPath();
            c.arc(-seg * 28, sy, sr, 0, Math.PI * 2);
            c.fill();
            c.strokeStyle = '#a855f7';
            c.lineWidth = 2;
            c.stroke();
          }
          // Head & open jaw
          c.fillStyle = '#6b21a8';
          c.beginPath();
          c.ellipse(6, 0, 34, 22, 0, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = '#d8b4fe';
          c.lineWidth = 2;
          c.stroke();
          // Glowing yellow snake eye
          c.fillStyle = '#facc15';
          c.beginPath();
          c.arc(16, -7, 5, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#000';
          c.fillRect(15.5, -11, 1.5, 8);
          // White fangs
          c.fillStyle = '#f8fafc';
          c.beginPath();
          c.moveTo(24, 4);
          c.lineTo(31, 15);
          c.lineTo(20, 9);
          c.closePath();
          c.fill();
        }
      } else if (h.kind === 'cliffBoulder') {
        if (h.warn > 0) {
          const flash = h.warn % 10 < 5;
          c.fillStyle = 'rgba(251,146,60,0.22)';
          c.strokeStyle = flash ? '#fef08a' : '#f97316';
          c.lineWidth = 2.5;
          c.beginPath();
          c.ellipse(h.x, STAGE_GROUND_Y - 2, 42, 11, 0, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          if (flash) {
            c.font = '900 20px sans-serif';
            c.fillStyle = '#fef08a';
            c.textAlign = 'center';
            c.fillText('!', h.x, STAGE_GROUND_Y - 24);
          }
        } else {
          c.translate(h.x, h.y);
          c.rotate(h.rot || 0);
          c.fillStyle = '#78716c';
          c.beginPath();
          c.moveTo(-28, -10);
          c.lineTo(-12, -29);
          c.lineTo(16, -24);
          c.lineTo(30, -4);
          c.lineTo(20, 24);
          c.lineTo(-14, 28);
          c.lineTo(-30, 12);
          c.closePath();
          c.fill();
          c.strokeStyle = '#292524';
          c.lineWidth = 2.5;
          c.stroke();
          // Warm sunset rim facet
          c.fillStyle = '#fdba74';
          c.beginPath();
          c.moveTo(-12, -26);
          c.lineTo(14, -21);
          c.lineTo(6, -6);
          c.lineTo(-14, -10);
          c.closePath();
          c.fill();
        }
      } else if (h.kind === 'kirinStrike') {
        if (h.warn > 0) {
          const flash = h.warn % 8 < 4;
          // Gathering electric thundercloud overhead
          c.fillStyle = 'rgba(30,41,59,0.78)';
          c.beginPath();
          c.ellipse(h.x, 78, 92, 30, 0, 0, Math.PI * 2);
          c.fill();
          // Vertical ionization guide beam
          c.fillStyle = flash ? 'rgba(125,211,252,0.22)' : 'rgba(56,189,248,0.09)';
          c.fillRect(h.x - h.r * 0.65, 84, h.r * 1.3, STAGE_GROUND_Y - 84);
          // Ground strike ring
          c.strokeStyle = flash ? '#ffffff' : '#38bdf8';
          c.lineWidth = 3;
          c.beginPath();
          c.ellipse(h.x, STAGE_GROUND_Y - 2, h.r, 15, 0, 0, Math.PI * 2);
          c.stroke();
          if (flash) {
            c.font = '900 22px sans-serif';
            c.fillStyle = '#e0f2fe';
            c.textAlign = 'center';
            c.fillText('!', h.x, STAGE_GROUND_Y - 28);
          }
        } else {
          // Blinding Kirin blue-white dragon lightning column
          const alpha = Math.max(0, h.active / 30);
          c.globalAlpha = alpha;
          c.fillStyle = 'rgba(56,189,248,0.34)';
          c.fillRect(h.x - h.r * 0.85, 0, h.r * 1.7, STAGE_GROUND_Y);
          c.strokeStyle = '#ffffff';
          c.lineWidth = 8 * alpha + 2;
          c.beginPath();
          c.moveTo(h.x, 0);
          for (let yy = 48; yy < STAGE_GROUND_Y; yy += 44) {
            c.lineTo(h.x + Math.sin(tick * 1.7 + yy) * 24, yy);
          }
          c.lineTo(h.x, STAGE_GROUND_Y);
          c.stroke();
          c.strokeStyle = '#38bdf8';
          c.lineWidth = 18 * alpha;
          c.stroke();
        }
      } else if (h.kind === 'iceMirror') {
        const sc = h.warn > 0 ? Math.max(0.15, 1 - h.warn / 34) : Math.min(1, h.active / 20);
        c.translate(h.x, h.y);
        c.scale(sc, sc);
        const hw = h.w * 0.5, hh = h.h * 0.5;
        // Demonic Ice Crystal Mirror (hexagonal translucent icy prism)
        c.fillStyle = h.flash > 0 ? 'rgba(255,255,255,0.85)' : 'rgba(186,230,253,0.42)';
        c.strokeStyle = h.flash > 0 ? '#ffffff' : '#38bdf8';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(0, -hh);
        c.lineTo(hw, -hh * 0.72);
        c.lineTo(hw, hh * 0.72);
        c.lineTo(0, hh);
        c.lineTo(-hw, hh * 0.72);
        c.lineTo(-hw, -hh * 0.72);
        c.closePath();
        c.fill();
        c.stroke();
        // Diagonal specular reflection sheen
        c.strokeStyle = 'rgba(255,255,255,0.75)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(-hw * 0.55, -hh * 0.35);
        c.lineTo(hw * 0.45, -hh * 0.65);
        c.moveTo(-hw * 0.45, hh * 0.15);
        c.lineTo(hw * 0.55, -hh * 0.15);
        c.stroke();
      } else if (h.kind === 'sandVortex') {
        const alpha = h.warn > 0 ? 0.45 : Math.min(0.95, h.active / 24);
        c.globalAlpha = alpha;
        for (let ring = 0; ring < 3; ring++) {
          const phase = ((tick * 0.045 + ring * 0.33) % 1);
          const rx = h.r * (1 - phase * 0.82);
          const ry = 18 * (1 - phase * 0.78);
          c.strokeStyle = ring === 0 ? '#fde047' : '#d97706';
          c.lineWidth = 3 - ring * 0.6;
          c.beginPath();
          c.ellipse(h.x, STAGE_GROUND_Y - 2, rx, ry, 0, 0, Math.PI * 2);
          c.stroke();
        }
        if (h.warn > 0 && h.warn % 10 < 5) {
          c.font = '900 20px sans-serif';
          c.fillStyle = '#fde047';
          c.textAlign = 'center';
          c.fillText('!', h.x, STAGE_GROUND_Y - 28);
        }
      } else if (h.kind === 'sandPillar') {
        if (h.warn > 0) {
          const flash = h.warn % 8 < 4;
          c.strokeStyle = flash ? '#fef08a' : '#f59e0b';
          c.fillStyle = 'rgba(245,158,11,0.22)';
          c.lineWidth = 2.5;
          c.beginPath();
          c.ellipse(h.x, STAGE_GROUND_Y - 2, h.r, 12, 0, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          if (flash) {
            c.font = '900 18px sans-serif';
            c.fillStyle = '#fef08a';
            c.textAlign = 'center';
            c.fillText('!', h.x, STAGE_GROUND_Y - 24);
          }
        } else {
          const grd = c.createLinearGradient(h.x, STAGE_GROUND_Y, h.x, 210);
          grd.addColorStop(0, 'rgba(245,158,11,0.82)');
          grd.addColorStop(0.6, 'rgba(253,224,71,0.45)');
          grd.addColorStop(1, 'rgba(253,224,71,0)');
          c.fillStyle = grd;
          c.fillRect(h.x - h.r * 0.62, 210, h.r * 1.24, STAGE_GROUND_Y - 210);
        }
      }

      c.restore();
    }
  }

  // Draw custom pickups (Chakra Crystal Shards from cliffQuake)
  if (b.pickups) {
    for (const pk of b.pickups) {
      if (pk.kind !== 'chakraShard') continue;
      const bob = Math.sin(tick * 0.16) * 6;
      c.save();
      c.translate(pk.x, pk.y + bob);
      c.fillStyle = '#38bdf8';
      c.strokeStyle = '#e0f2fe';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, -16);
      c.lineTo(11, 0);
      c.lineTo(0, 16);
      c.lineTo(-11, 0);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
  }
}

/* ============================================================================
 * HD-2D Stage Atmosphere & Parallax Enhancement for ALL 18 Stages (60fps)
 * Adds volumetric god rays, dual-layer parallax motes, horizon mist, and
 * subtle ground reflection shimmer. Zero per-frame allocations / zero shadowBlur.
 * ============================================================================ */
function drawHD2DStageAtmosphere(c, stage, tick, camX) {
  if (!stage || !c) return;
  const preset = STAGE_ATMOSPHERE_PRESETS[stage.id] || STAGE_ATMOSPHERE_PRESETS.konoha;
  const pxOffset = (typeof camX === 'number' ? camX : STAGE_WORLD_W * 0.5) - STAGE_WORLD_W * 0.5;

  // Draw specialized weather for the 6 new stages
  if (
    stage.weather === 'forest_spores' ||
    stage.weather === 'sunset_leaves' ||
    stage.weather === 'sage_spores' ||
    stage.weather === 'storm_rain' ||
    stage.weather === 'sea_mist' ||
    stage.weather === 'sandstorm'
  ) {
    drawNewStageWeather(c, stage, tick);
  }

  c.save();

  // 1) Subtle upper atmospheric sky vignette tint
  if (preset.tintTop) {
    const topGrad = c.createLinearGradient(0, -24, 0, 180);
    topGrad.addColorStop(0, preset.tintTop);
    topGrad.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = topGrad;
    c.fillRect(0, -24, STAGE_WORLD_W, 204);
  }

  // 2) Parallax Volumetric God Rays (0.22x camera parallax)
  const rayShift = -pxOffset * 0.22;
  const rayCount = preset.rayCount || 4;
  const tilt = (preset.rayAngle || 0.25) * 480;
  c.fillStyle = preset.rayColor;
  for (let i = 0; i < rayCount; i++) {
    const base = 110 + (i / Math.max(1, rayCount - 1)) * (STAGE_WORLD_W - 220);
    const sway = Math.sin(tick * 0.012 + i * 1.9) * 18;
    const xTop = base + rayShift + sway;
    const wTop = 44 + (i % 3) * 18;
    const wBot = wTop * 2.1;
    c.globalAlpha = 0.72 + 0.28 * Math.sin(tick * 0.02 + i * 2.3);
    c.beginPath();
    c.moveTo(xTop - wTop * 0.5, -24);
    c.lineTo(xTop + wTop * 0.5, -24);
    c.lineTo(xTop + tilt + wBot * 0.5, STAGE_GROUND_Y + 8);
    c.lineTo(xTop + tilt - wBot * 0.5, STAGE_GROUND_Y + 8);
    c.closePath();
    c.fill();
  }
  c.globalAlpha = 1;

  // 3) Distant storm cloud flicker for Uchiha Shrine / Cloud
  if (preset.stormFlash && (tick % 210 === 0 || tick % 210 === 3)) {
    c.fillStyle = 'rgba(191,219,254,0.14)';
    c.fillRect(0, -24, STAGE_WORLD_W, 260);
  }

  // 4) Low-lying HD-2D Horizon Fog / Tilt-Shift Depth Band (0.12x parallax)
  const fogH = preset.fogHeight || 82;
  const fogGrad = c.createLinearGradient(0, STAGE_GROUND_Y - fogH, 0, STAGE_GROUND_Y + 14);
  fogGrad.addColorStop(0, 'rgba(0,0,0,0)');
  fogGrad.addColorStop(0.72, preset.fogColor);
  fogGrad.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = fogGrad;
  c.fillRect(0, STAGE_GROUND_Y - fogH, STAGE_WORLD_W, fogH + 14);

  // 5) Ground Contact Specular Sheen (stronger on reflective water/ice/wet stone stages)
  if (preset.sheenColor) {
    const sheenAlpha = stage.reflective ? 1.0 : 0.55;
    c.globalAlpha = sheenAlpha;
    c.fillStyle = preset.sheenColor;
    c.fillRect(0, STAGE_GROUND_Y - 3, STAGE_WORLD_W, 24);
    if (stage.reflective) {
      // Lightweight horizontal water/ice shimmer ripples
      c.fillStyle = 'rgba(255,255,255,0.18)';
      for (let r = 0; r < 8; r++) {
        const rx = ((r * 173 + tick * 0.9 - pxOffset * 0.35) % STAGE_WORLD_W + STAGE_WORLD_W) % STAGE_WORLD_W;
        const ry = STAGE_GROUND_Y + 4 + (r % 3) * 11;
        c.fillRect(rx, ry, 42 + (r % 3) * 18, 2);
      }
    }
    c.globalAlpha = 1;
  }

  // 6) Dual-Depth Parallax Floating Ambient Motes (0.35x far + 0.65x near)
  const motes = preset.moteCount || 16;
  const dir = preset.moteDir || 'float';
  for (let i = 0; i < motes; i++) {
    const near = i % 3 === 0;
    const par = near ? -pxOffset * 0.52 : -pxOffset * 0.24;
    let mx, my;
    if (dir === 'rise') {
      mx = ((i * 83 + Math.sin(tick * 0.025 + i) * 26 + par) % STAGE_WORLD_W + STAGE_WORLD_W) % STAGE_WORLD_W;
      my = STAGE_GROUND_Y - ((tick * (near ? 1.15 : 0.7) + i * 41) % 440);
    } else if (dir === 'driftRight' || dir === 'sandWind') {
      const spd = dir === 'sandWind' ? (near ? 4.4 : 2.6) : (near ? 1.5 : 0.85);
      mx = ((i * 79 + tick * spd + par) % STAGE_WORLD_W + STAGE_WORLD_W) % STAGE_WORLD_W;
      my = 64 + ((i * 59 + Math.sin(tick * 0.04 + i) * 20) % 390);
    } else if (dir === 'driftLeft') {
      mx = ((i * 89 - tick * (near ? 1.3 : 0.75) + par) % STAGE_WORLD_W + STAGE_WORLD_W) % STAGE_WORLD_W;
      my = 72 + ((i * 53 + Math.cos(tick * 0.03 + i) * 18) % 385);
    } else if (dir === 'spark') {
      mx = ((i * 97 + Math.sin(tick * 0.08 + i * 2) * 16 + par) % STAGE_WORLD_W + STAGE_WORLD_W) % STAGE_WORLD_W;
      my = 58 + ((i * 67 + tick * 0.55) % 400);
    } else {
      mx = ((i * 87 + Math.sin(tick * 0.02 + i * 1.4) * 32 + par) % STAGE_WORLD_W + STAGE_WORLD_W) % STAGE_WORLD_W;
      my = 62 + ((i * 57 + Math.cos(tick * 0.024 + i) * 24) % 392);
    }
    const sz = near ? 3.5 : 2.2;
    c.globalAlpha = (near ? 0.65 : 0.42) * (0.65 + 0.35 * Math.sin(tick * 0.09 + i * 1.7));
    c.fillStyle = i % 2 === 0 ? preset.moteColor : preset.moteAlt;
    c.fillRect(mx, my, sz, sz);
  }

  c.restore();
}

/* ============================================================================
 * Compact P2P / Cloud Relay Network Snapshot Sync for Platforms & Hazards
 * Ensures moving platforms, breakable/reforming pillars, bouncy lotus pads,
 * and all stage hazards/pickups stay 100% synced between Host (1P) and Guest (2P).
 * ============================================================================ */
function serializeNewStageState(b) {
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
        x: Math.round(h.x),
        y: Math.round(h.y),
        w: h.warn || 0,
        a: h.active || 0,
        r: Math.round(h.r || 48),
      };
      if (h.dir !== undefined) o.d = h.dir;
      if (h.fromLeft !== undefined) o.fl = h.fromLeft ? 1 : 0;
      if (h.rot) o.rot = Math.round(h.rot * 100) / 100;
      if (h.w) o.mw = h.w;
      if (h.h) o.mh = h.h;
      if (h.flash) o.f = h.flash;
      return o;
    }),
    pk: pks.map((pk) => ({
      k: pk.kind,
      x: Math.round(pk.x),
      y: Math.round(pk.y),
      l: pk.life || 0,
    })),
  };
}

function applyNewStageState(b, snap) {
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
        dst.x = Math.abs(src.x - dst.x) > 80 ? src.x : dst.x + (src.x - dst.x) * 0.65;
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
    }));
  }
  if (Array.isArray(snap.pk)) {
    b.pickups = snap.pk.map((pk) => ({
      kind: pk.k,
      x: pk.x,
      y: pk.y,
      life: pk.l || 0,
    }));
  }
}

// Dual Browser / Node.js Export
if (typeof window !== 'undefined') {
  window.STAGE_NEW6_MODULE = {
    NEW_STAGES,
    STAGE_ATMOSPHERE_PRESETS,
    updateNewStageGimmicks,
    drawNewStagePlatforms,
    drawNewStageGimmicks,
    drawHD2DStageAtmosphere,
    drawNewStageWeather,
    resetNewStageState,
    serializeNewStageState,
    applyNewStageState,
  };
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    NEW_STAGES,
    STAGE_ATMOSPHERE_PRESETS,
    updateNewStageGimmicks,
    drawNewStagePlatforms,
    drawNewStageGimmicks,
    drawHD2DStageAtmosphere,
    drawNewStageWeather,
    resetNewStageState,
    serializeNewStageState,
    applyNewStageState,
  };
}
