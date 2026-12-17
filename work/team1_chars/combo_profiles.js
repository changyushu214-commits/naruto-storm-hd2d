// ============================================================================
// Naruto Storm HD-2D — 12-Archetype Silky Combo System & Special Combo Hooks
// Inspired by Ultimate Ninja Storm 3/Connections + Bleach vs Naruto + Little Fighter
// Zero Chinese text in combat VFX/onomatopoeia (Japanese manga SFX only!).
// Covers all 80 selectable characters + 16 awakened forms = 96 unique forms.
// ============================================================================
(function (root) {
  'use strict';

  const AWAKEN_RULES = {
    durationFrames: 840,      // 14 seconds @ 60fps (#13)
    lowHpThreshold: 0.40,     // < 40% HP comeback trigger
    lowHpChargeMult: 1.75,    // x1.75 awakening gauge charge below 40% HP
    inputBufferFrames: 8,     // Silky 8-frame input buffer
    superArmorIds: new Set([
      'guy', 'guy_gate8', 'rocklee', 'gate6_lee',
      'sage_naruto', 'sixtails_naruto', 'naruto_kid', 'kurama_naruto',
      'hokage_naruto', 'baryon', 'sixpaths_naruto', 'kcm_naruto',
      'killerbee', 'juubito', 'juubidara', 'choji', 'choji_kid',
      'tsunade', 'raikage', 'hashirama', 'sage_hashirama', 'madara', 'valley_madara',
    ]),
  };

  function hasAwakenSuperArmor(f) {
    if (!f || !f.def) return false;
    if (f.awakened && AWAKEN_RULES.superArmorIds.has(f.def.id)) return true;
    const activeId = getActiveFormId(f);
    return !!(f.awakened && AWAKEN_RULES.superArmorIds.has(activeId));
  }

  function getActiveFormId(f) {
    if (!f || !f.def) return 'naruto';
    if (f.awakened) {
      if (f.def.awakenSpriteId) return f.def.awakenSpriteId;
      if (root && root.AWAKEN_SPRITE_MAP && root.AWAKEN_SPRITE_MAP[f.def.id]) {
        return root.AWAKEN_SPRITE_MAP[f.def.id];
      }
    }
    return f.def.id;
  }

  // Normalize state aliases (upAtk <-> upAtk1, downAtk <-> downAtk1, airAtk <-> airAtk1)
  function normalizeMoveState(state) {
    if (state === 'upAtk1') return 'upAtk';
    if (state === 'downAtk1') return 'downAtk';
    if (state === 'airAtk1') return 'airAtk';
    return state;
  }

  // Helper to build a complete 14-move template for an archetype
  function makeMoveSet(cfg) {
    const {
      baseDur = 13, reachScale = 1.0, dmgScale = 1.0, spdScale = 1.0,
      vfxSheet, vfxCell, heavySheet, heavyCell,
      sfxLight = 'hit', sfxMed = 'slash', sfxHeavy = 'heavy', sfxSwing = 'swing',
      mangaLight = 'バシッ!', mangaMed = 'ズバッ!!', mangaHeavy = 'ドォォン!!',
      mangaUp = 'シュバッ!', mangaDown = 'ドカッ!!',
      drainChakra = 0, guardBreakHeavy = false, superArmorHeavy = false,
      multiHitAtks = {}, hitCancel = 7, dashCancel = 6, magnetRange = 148, magnetPull = 4.6,
    } = cfg;

    const d = (n) => Math.max(9, Math.round(n * (baseDur / 13)));
    const r = (n) => Math.round(n * reachScale);
    const dm = (n) => Math.round(n * dmgScale);
    const v = (n) => +(n * spdScale).toFixed(2);

    return {
      atk1: {
        dur: d(12), hitFrames: multiHitAtks.atk1 || [8], vx: v(4.5), vy: 0, rampage: 4,
        reach: r(92), hitH: 76, dmg: dm(28), kbX: 4.0, kbY: -1.4, hitstun: 19,
        heavy: false, knockdown: false, guardBreak: false, launch: false, slam: false,
        drainChakra, superArmor: false,
        vfx: { sheet: vfxSheet, cell: vfxCell, size: 92, life: 9, rot: 0 },
        sfxStart: sfxSwing, sfxHit: sfxLight, manga: mangaLight,
        hitCancelWindow: hitCancel + 1, dashCancelWindow: dashCancel, magnetRange, magnetPull,
        leanAngle: 0.10, squashX: 1.16, squashY: 0.88,
      },
      atk2: {
        dur: d(13), hitFrames: multiHitAtks.atk2 || [9], vx: v(6.6), vy: 0, rampage: 5,
        reach: r(98), hitH: 80, dmg: dm(36), kbX: 4.8, kbY: -2.0, hitstun: 21,
        heavy: false, knockdown: false, guardBreak: false, launch: false, slam: false,
        drainChakra, superArmor: false,
        vfx: { sheet: vfxSheet, cell: vfxCell, size: 108, life: 10, rot: 0.32 },
        sfxStart: sfxMed, sfxHit: sfxLight, manga: mangaMed,
        hitCancelWindow: hitCancel + 2, dashCancelWindow: dashCancel, magnetRange, magnetPull: magnetPull + 0.6,
        leanAngle: 0.14, squashX: 1.20, squashY: 0.85,
      },
      atk3: {
        dur: d(15), hitFrames: multiHitAtks.atk3 || [10], vx: v(8.0), vy: 0, rampage: 6,
        reach: r(106), hitH: 84, dmg: dm(46), kbX: 5.8, kbY: -3.8, hitstun: 24,
        heavy: false, knockdown: false, guardBreak: false, launch: false, slam: false,
        drainChakra: drainChakra ? Math.round(drainChakra * 1.25) : 0, superArmor: false,
        vfx: { sheet: heavySheet, cell: heavyCell, size: 126, life: 11, rot: -0.22 },
        sfxStart: sfxMed, sfxHit: sfxMed, manga: mangaMed,
        hitCancelWindow: hitCancel + 2, dashCancelWindow: dashCancel + 1, magnetRange: magnetRange + 10, magnetPull: magnetPull + 1.0,
        leanAngle: 0.18, squashX: 1.22, squashY: 0.84,
      },
      atk4: {
        dur: d(20), hitFrames: multiHitAtks.atk4 || [12], vx: v(11.2), vy: 0, rampage: 9,
        reach: r(126), hitH: 94, dmg: dm(82), kbX: 15.5, kbY: -8.8, hitstun: 35,
        heavy: true, knockdown: true, guardBreak: guardBreakHeavy, launch: false, slam: false,
        drainChakra: drainChakra ? Math.round(drainChakra * 1.8) : 0, superArmor: superArmorHeavy,
        vfx: { sheet: heavySheet, cell: heavyCell, size: 168, life: 15, rot: 0, secondarySheet: 'impact_storm', secondaryCell: 0 },
        sfxStart: sfxHeavy, sfxHit: sfxHeavy, manga: mangaHeavy,
        hitCancelWindow: hitCancel + 1, dashCancelWindow: dashCancel + 2, magnetRange: magnetRange + 16, magnetPull: magnetPull + 1.4,
        leanAngle: 0.24, squashX: 1.28, squashY: 0.80,
      },
      fwdAtk: {
        dur: d(18), hitFrames: multiHitAtks.fwdAtk || [11], vx: v(16.2), vy: 0, rampage: 7,
        reach: r(132), hitH: 82, dmg: dm(60), kbX: 11.0, kbY: -4.8, hitstun: 28,
        heavy: true, knockdown: false, guardBreak: false, launch: false, slam: false,
        drainChakra, superArmor: superArmorHeavy, invuln: 5,
        vfx: { sheet: heavySheet, cell: heavyCell, size: 150, life: 13, rot: 0, secondarySheet: 'impact_storm', secondaryCell: 2 },
        sfxStart: 'dash', sfxHit: sfxHeavy, manga: mangaMed,
        hitCancelWindow: hitCancel + 2, dashCancelWindow: dashCancel + 1, magnetRange: magnetRange + 28, magnetPull: magnetPull + 1.5,
        leanAngle: 0.26, squashX: 1.26, squashY: 0.82,
      },
      upAtk: {
        dur: d(18), hitFrames: multiHitAtks.upAtk || [12], vx: v(5.0), vy: -8.8, rampage: 7,
        reach: r(104), hitH: 128, dmg: dm(44), kbX: 3.8, kbY: -12.6, hitstun: 32,
        heavy: false, knockdown: false, guardBreak: false, launch: true, slam: false,
        drainChakra, superArmor: false,
        vfx: { sheet: vfxSheet, cell: vfxCell, size: 140, life: 12, rot: -1.05 },
        sfxStart: sfxMed, sfxHit: sfxMed, manga: mangaUp,
        hitCancelWindow: hitCancel + 2, dashCancelWindow: dashCancel + 1, magnetRange, magnetPull,
        leanAngle: -0.14, squashX: 0.84, squashY: 1.24,
      },
      upAtk2: {
        dur: d(15), hitFrames: multiHitAtks.upAtk2 || [10], vx: v(5.4), vy: -6.8, rampage: 6,
        reach: r(108), hitH: 126, dmg: dm(50), kbX: 4.5, kbY: -10.4, hitstun: 32,
        heavy: false, knockdown: false, guardBreak: false, launch: true, slam: false,
        drainChakra, superArmor: false,
        vfx: { sheet: heavySheet, cell: heavyCell, size: 142, life: 12, rot: -0.68 },
        sfxStart: sfxMed, sfxHit: sfxLight, manga: mangaLight,
        hitCancelWindow: hitCancel + 2, dashCancelWindow: dashCancel + 1, magnetRange, magnetPull,
        leanAngle: -0.10, squashX: 0.88, squashY: 1.20,
      },
      upAtk3: {
        dur: d(20), hitFrames: multiHitAtks.upAtk3 || [12], vx: v(6.8), vy: -4.4, rampage: 8,
        reach: r(122), hitH: 136, dmg: dm(76), kbX: 9.8, kbY: -14.6, hitstun: 38,
        heavy: true, knockdown: true, guardBreak: false, launch: true, slam: false,
        drainChakra: drainChakra ? Math.round(drainChakra * 1.5) : 0, superArmor: false,
        vfx: { sheet: heavySheet, cell: heavyCell, size: 176, life: 15, rot: -0.35, secondarySheet: 'impact_storm', secondaryCell: 0 },
        sfxStart: sfxHeavy, sfxHit: sfxHeavy, manga: mangaHeavy,
        hitCancelWindow: hitCancel, dashCancelWindow: dashCancel + 2, magnetRange, magnetPull,
        leanAngle: -0.18, squashX: 0.82, squashY: 1.28,
      },
      downAtk: {
        dur: d(17), hitFrames: multiHitAtks.downAtk || [11], vx: v(10.6), vy: 0, rampage: 7,
        reach: r(114), hitH: 72, dmg: dm(42), kbX: 5.2, kbY: -6.2, hitstun: 28,
        heavy: false, knockdown: false, guardBreak: true, launch: false, slam: false,
        drainChakra, superArmor: false,
        vfx: { sheet: vfxSheet, cell: vfxCell, size: 130, life: 11, rot: 0.65, secondarySheet: 'impact_storm', secondaryCell: 1 },
        sfxStart: sfxMed, sfxHit: 'guard_break', manga: mangaDown,
        hitCancelWindow: hitCancel + 2, dashCancelWindow: dashCancel + 1, magnetRange: magnetRange + 12, magnetPull,
        leanAngle: 0.22, squashX: 1.22, squashY: 0.78,
      },
      downAtk2: {
        dur: d(16), hitFrames: multiHitAtks.downAtk2 || [10], vx: v(8.8), vy: 0, rampage: 6,
        reach: r(118), hitH: 76, dmg: dm(50), kbX: 6.2, kbY: -7.8, hitstun: 30,
        heavy: false, knockdown: false, guardBreak: false, launch: false, slam: false,
        drainChakra, superArmor: superArmorHeavy,
        vfx: { sheet: heavySheet, cell: heavyCell, size: 138, life: 12, rot: 0.5 },
        sfxStart: sfxMed, sfxHit: sfxMed, manga: mangaMed,
        hitCancelWindow: hitCancel + 2, dashCancelWindow: dashCancel + 1, magnetRange: magnetRange + 10, magnetPull,
        leanAngle: 0.16, squashX: 1.18, squashY: 0.84,
      },
      downAtk3: {
        dur: d(21), hitFrames: multiHitAtks.downAtk3 || [13], vx: v(10.4), vy: 0, rampage: 9,
        reach: r(132), hitH: 94, dmg: dm(82), kbX: 11.8, kbY: -11.4, hitstun: 36,
        heavy: true, knockdown: true, guardBreak: true, launch: false, slam: true,
        drainChakra: drainChakra ? Math.round(drainChakra * 1.5) : 0, superArmor: superArmorHeavy,
        vfx: { sheet: heavySheet, cell: heavyCell, size: 174, life: 15, rot: 0.2, secondarySheet: 'impact_storm', secondaryCell: 3 },
        sfxStart: sfxHeavy, sfxHit: sfxHeavy, manga: mangaHeavy,
        hitCancelWindow: hitCancel, dashCancelWindow: dashCancel + 2, magnetRange: magnetRange + 14, magnetPull,
        leanAngle: 0.24, squashX: 1.28, squashY: 0.78,
      },
      airAtk: {
        dur: d(14), hitFrames: multiHitAtks.airAtk || [9], vx: v(4.4), vy: -3.2, rampage: 5,
        reach: r(98), hitH: 88, dmg: dm(36), kbX: 5.0, kbY: -4.4, hitstun: 24,
        heavy: false, knockdown: false, guardBreak: false, launch: false, slam: false,
        drainChakra, superArmor: false,
        vfx: { sheet: vfxSheet, cell: vfxCell, size: 116, life: 10, rot: 0.2 },
        sfxStart: sfxSwing, sfxHit: sfxLight, manga: mangaLight,
        hitCancelWindow: hitCancel + 1, dashCancelWindow: dashCancel, magnetRange, magnetPull: magnetPull * 0.85,
        leanAngle: 0.12, squashX: 1.14, squashY: 0.90,
      },
      airAtk2: {
        dur: d(15), hitFrames: multiHitAtks.airAtk2 || [10], vx: v(5.8), vy: -3.5, rampage: 6,
        reach: r(106), hitH: 94, dmg: dm(46), kbX: 5.8, kbY: -4.8, hitstun: 26,
        heavy: false, knockdown: false, guardBreak: false, launch: false, slam: false,
        drainChakra, superArmor: false,
        vfx: { sheet: heavySheet, cell: heavyCell, size: 136, life: 12, rot: 0.48 },
        sfxStart: sfxMed, sfxHit: sfxMed, manga: mangaMed,
        hitCancelWindow: hitCancel + 1, dashCancelWindow: dashCancel + 1, magnetRange, magnetPull: magnetPull * 0.9,
        leanAngle: 0.18, squashX: 1.16, squashY: 0.88,
      },
      airAtk3: {
        dur: d(19), hitFrames: multiHitAtks.airAtk3 || [12], vx: v(7.8), vy: -1.4, rampage: 8,
        reach: r(118), hitH: 104, dmg: dm(74), kbX: 10.6, kbY: 15.2, hitstun: 36,
        heavy: true, knockdown: true, guardBreak: false, launch: false, slam: true,
        drainChakra, superArmor: false,
        vfx: { sheet: heavySheet, cell: heavyCell, size: 170, life: 15, rot: 0.85, secondarySheet: 'impact_storm', secondaryCell: 3 },
        sfxStart: sfxHeavy, sfxHit: sfxHeavy, manga: mangaHeavy,
        hitCancelWindow: hitCancel, dashCancelWindow: dashCancel + 1, magnetRange, magnetPull,
        leanAngle: 0.28, squashX: 1.22, squashY: 0.82,
      },
      airDownAtk: {
        dur: d(20), hitFrames: multiHitAtks.airDownAtk || [13], vx: v(6.5), vy: 16.5, rampage: 8,
        reach: r(122), hitH: 98, dmg: dm(78), kbX: 9.0, kbY: 15.0, hitstun: 36,
        heavy: true, knockdown: true, guardBreak: true, launch: false, slam: true,
        drainChakra, superArmor: superArmorHeavy,
        vfx: { sheet: heavySheet, cell: heavyCell, size: 176, life: 15, rot: 0.95, secondarySheet: 'impact_storm', secondaryCell: 3 },
        sfxStart: sfxHeavy, sfxHit: sfxHeavy, manga: mangaHeavy,
        hitCancelWindow: 6, dashCancelWindow: 6, magnetRange, magnetPull: 3.0,
        leanAngle: 0.32, squashX: 0.84, squashY: 1.30,
      },
    };
  }

  // ============================================================================
  // 12 SHINOBI COMBAT ARCHETYPES
  // ============================================================================
  const COMBO_ARCHETYPES = {
    fang_beast: {
      id: 'fang_beast',
      styleTag: 'fang_beast',
      arcColor: '#fb923c',
      afterimageColor: '#f97316',
      afterimageCount: 4,
      moves: makeMoveSet({
        baseDur: 11, reachScale: 0.94, dmgScale: 1.0, spdScale: 1.28,
        vfxSheet: 'beast_bug', vfxCell: 1, heavySheet: 'beast_bug', heavyCell: 0,
        sfxLight: 'slash', sfxMed: 'fang_drill', sfxHeavy: 'fang_drill', sfxSwing: 'dash',
        mangaLight: 'ザッ!', mangaMed: 'ギュルル!!', mangaHeavy: 'ガォォン!!', mangaUp: 'シュバッ!', mangaDown: 'ガリッ!!',
        multiHitAtks: { atk3: [10, 7], atk4: [14, 10, 6], fwdAtk: [12, 8] },
        hitCancel: 8, dashCancel: 8, magnetRange: 175, magnetPull: 6.2,
      }),
    },
    insect_trap: {
      id: 'insect_trap',
      styleTag: 'insect_trap',
      arcColor: '#a855f7',
      afterimageColor: '#7c3aed',
      afterimageCount: 3,
      moves: makeMoveSet({
        baseDur: 14, reachScale: 1.28, dmgScale: 0.96, spdScale: 0.92,
        vfxSheet: 'beast_bug', vfxCell: 4, heavySheet: 'beast_bug', heavyCell: 5,
        sfxLight: 'bug_swarm', sfxMed: 'bug_swarm', sfxHeavy: 'bug_swarm', sfxSwing: 'bug_swarm',
        mangaLight: 'ブゥン!', mangaMed: 'ザワワ!!', mangaHeavy: 'ゴゴゴ!!', mangaUp: 'ブワァッ!', mangaDown: 'ザザッ!!',
        drainChakra: 14,
        multiHitAtks: { atk3: [11, 7], downAtk3: [15, 10] },
        hitCancel: 7, dashCancel: 6, magnetRange: 140, magnetPull: 3.4,
      }),
    },
    gentle_fist: {
      id: 'gentle_fist',
      styleTag: 'gentle_fist',
      arcColor: '#38bdf8',
      afterimageColor: '#c084fc',
      afterimageCount: 4,
      moves: makeMoveSet({
        baseDur: 11, reachScale: 0.88, dmgScale: 0.98, spdScale: 1.12,
        vfxSheet: 'hyuga_shadow', vfxCell: 1, heavySheet: 'hyuga_shadow', heavyCell: 0,
        sfxLight: 'gentle_fist', sfxMed: 'gentle_fist', sfxHeavy: 'byakugan', sfxSwing: 'swing',
        mangaLight: 'パシッ!', mangaMed: 'タタタッ!!', mangaHeavy: 'ドォン!!', mangaUp: 'シュパッ!', mangaDown: 'バシッ!!',
        drainChakra: 16,
        multiHitAtks: { atk2: [10, 7], atk3: [11, 8, 5], atk4: [14, 10, 6], upAtk2: [11, 8] },
        hitCancel: 9, dashCancel: 7, magnetRange: 158, magnetPull: 5.5,
      }),
    },
    shadow_tactics: {
      id: 'shadow_tactics',
      styleTag: 'shadow_tactics',
      arcColor: '#84cc16',
      afterimageColor: '#6366f1',
      afterimageCount: 3,
      moves: makeMoveSet({
        baseDur: 13, reachScale: 1.32, dmgScale: 0.96, spdScale: 0.96,
        vfxSheet: 'hyuga_shadow', vfxCell: 4, heavySheet: 'hyuga_shadow', heavyCell: 5,
        sfxLight: 'kunai_ring', sfxMed: 'shadow_bind', sfxHeavy: 'shadow_bind', sfxSwing: 'kunai_ring',
        mangaLight: 'スッ!', mangaMed: 'ザッ!!', mangaHeavy: 'ギギギ!!', mangaUp: 'シュッ!', mangaDown: 'ズズッ!!',
        guardBreakHeavy: true,
        multiHitAtks: { downAtk3: [14, 9] },
        hitCancel: 8, dashCancel: 7, magnetRange: 146, magnetPull: 3.8,
      }),
    },
    expansion_tank: {
      id: 'expansion_tank',
      styleTag: 'expansion_tank',
      arcColor: '#ec4899',
      afterimageColor: '#f43f5e',
      afterimageCount: 3,
      moves: makeMoveSet({
        baseDur: 15, reachScale: 1.18, dmgScale: 1.18, spdScale: 0.94,
        vfxSheet: 'beast_bug', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 3,
        sfxLight: 'heavy', sfxMed: 'boulder_roll', sfxHeavy: 'boulder_roll', sfxSwing: 'heavy',
        mangaLight: 'ドッ!', mangaMed: 'ドカッ!!', mangaHeavy: 'ドォォン!!', mangaUp: 'ゴッ!!', mangaDown: 'ズドォン!!',
        guardBreakHeavy: true, superArmorHeavy: true,
        hitCancel: 6, dashCancel: 6, magnetRange: 142, magnetPull: 4.0,
      }),
    },
    mind_flower: {
      id: 'mind_flower',
      styleTag: 'mind_flower',
      arcColor: '#f472b6',
      afterimageColor: '#c084fc',
      afterimageCount: 4,
      moves: makeMoveSet({
        baseDur: 12, reachScale: 1.08, dmgScale: 0.95, spdScale: 1.08,
        vfxSheet: 'hyuga_shadow', vfxCell: 7, heavySheet: 'hyuga_shadow', heavyCell: 6,
        sfxLight: 'kunai_ring', sfxMed: 'paper_bomb', sfxHeavy: 'paper_bomb', sfxSwing: 'swing',
        mangaLight: 'ヒュッ!', mangaMed: 'パァン!!', mangaHeavy: 'ドォン!!', mangaUp: 'フワッ!', mangaDown: 'バチッ!!',
        multiHitAtks: { atk3: [11, 7], atk4: [13, 8] },
        hitCancel: 8, dashCancel: 8, magnetRange: 152, magnetPull: 4.8,
      }),
    },
    lotus_taijutsu: {
      id: 'lotus_taijutsu',
      styleTag: 'lotus_taijutsu',
      arcColor: '#22c55e',
      afterimageColor: '#4ade80',
      afterimageCount: 5,
      moves: makeMoveSet({
        baseDur: 10, reachScale: 0.84, dmgScale: 1.02, spdScale: 1.36,
        vfxSheet: 'gates_weapon', vfxCell: 2, heavySheet: 'gates_weapon', heavyCell: 0,
        sfxLight: 'hit', sfxMed: 'gates_open', sfxHeavy: 'gates_open', sfxSwing: 'dash',
        mangaLight: 'バキッ!', mangaMed: 'ボゴッ!!', mangaHeavy: 'ドォォン!!', mangaUp: 'ビュン!!', mangaDown: 'ドカッ!!',
        multiHitAtks: { atk2: [9, 6], atk3: [10, 7, 4], upAtk2: [11, 8, 5], upAtk3: [14, 10, 6], airAtk2: [10, 7] },
        hitCancel: 9, dashCancel: 9, magnetRange: 178, magnetPull: 6.8,
      }),
    },
    weapon_master: {
      id: 'weapon_master',
      styleTag: 'weapon_master',
      arcColor: '#fbbf24',
      afterimageColor: '#f472b6',
      afterimageCount: 3,
      moves: makeMoveSet({
        baseDur: 13, reachScale: 1.36, dmgScale: 1.02, spdScale: 1.02,
        vfxSheet: 'gates_weapon', vfxCell: 5, heavySheet: 'gates_weapon', heavyCell: 4,
        sfxLight: 'kunai_ring', sfxMed: 'slash', sfxHeavy: 'scroll_summon', sfxSwing: 'kunai_ring',
        mangaLight: 'キンッ!', mangaMed: 'ズバッ!!', mangaHeavy: 'ガキィン!!', mangaUp: 'シュパッ!', mangaDown: 'ザンッ!!',
        multiHitAtks: { atk3: [11, 7], atk4: [14, 10], airAtk2: [10, 7] },
        hitCancel: 8, dashCancel: 7, magnetRange: 155, magnetPull: 4.2,
      }),
    },
    sand_control: {
      id: 'sand_control',
      styleTag: 'sand_control',
      arcColor: '#f59e0b',
      afterimageColor: '#d97706',
      afterimageCount: 3,
      moves: makeMoveSet({
        baseDur: 14, reachScale: 1.48, dmgScale: 1.04, spdScale: 0.88,
        vfxSheet: 'beast_bug', vfxCell: 6, heavySheet: 'beast_bug', heavyCell: 7,
        sfxLight: 'sand_wave', sfxMed: 'sand_wave', sfxHeavy: 'sand_wave', sfxSwing: 'sand_wave',
        mangaLight: 'ザッ!', mangaMed: 'ザザッ!!', mangaHeavy: 'ゴゴゴ!!', mangaUp: 'ズバッ!', mangaDown: 'ドォン!!',
        guardBreakHeavy: true,
        multiHitAtks: { atk4: [14, 9] },
        hitCancel: 7, dashCancel: 6, magnetRange: 148, magnetPull: 3.2,
      }),
    },
    rasengan_brawler: {
      id: 'rasengan_brawler',
      styleTag: 'rasengan_brawler',
      arcColor: '#fb923c',
      afterimageColor: '#facc15',
      afterimageCount: 4,
      moves: makeMoveSet({
        baseDur: 12, reachScale: 1.0, dmgScale: 1.04, spdScale: 1.14,
        vfxSheet: 'energy', vfxCell: 0, heavySheet: 'energy', heavyCell: 1,
        sfxLight: 'hit', sfxMed: 'hit', sfxHeavy: 'rasengan', sfxSwing: 'swing',
        mangaLight: 'ドン!', mangaMed: 'バキッ!!', mangaHeavy: 'ドォォン!!', mangaUp: 'シュバッ!', mangaDown: 'ドカッ!!',
        multiHitAtks: { atk3: [10, 7], atk4: [14, 10] },
        hitCancel: 8, dashCancel: 8, magnetRange: 164, magnetPull: 5.4,
      }),
    },
    uchiha_blade: {
      id: 'uchiha_blade',
      styleTag: 'uchiha_blade',
      arcColor: '#38bdf8',
      afterimageColor: '#a855f7',
      afterimageCount: 5,
      moves: makeMoveSet({
        baseDur: 11, reachScale: 1.14, dmgScale: 1.04, spdScale: 1.22,
        vfxSheet: 'fire', vfxCell: 4, heavySheet: 'impact_storm', heavyCell: 5,
        sfxLight: 'slash', sfxMed: 'slash', sfxHeavy: 'chidori', sfxSwing: 'kunai_ring',
        mangaLight: 'ザンッ!', mangaMed: 'ズバッ!!', mangaHeavy: 'バリバリ!!', mangaUp: 'シュバッ!', mangaDown: 'バチッ!!',
        multiHitAtks: { atk3: [10, 7], fwdAtk: [12, 8] },
        hitCancel: 9, dashCancel: 9, magnetRange: 170, magnetPull: 5.8,
      }),
    },
    shinobi_ninjutsu: {
      id: 'shinobi_ninjutsu',
      styleTag: 'shinobi_ninjutsu',
      arcColor: '#c084fc',
      afterimageColor: '#38bdf8',
      afterimageCount: 4,
      moves: makeMoveSet({
        baseDur: 13, reachScale: 1.16, dmgScale: 1.06, spdScale: 1.04,
        vfxSheet: 'akatsuki', vfxCell: 0, heavySheet: 'boruto', heavyCell: 3,
        sfxLight: 'beam', sfxMed: 'shinra', sfxHeavy: 'shinra', sfxSwing: 'dash',
        mangaLight: 'ゴッ!', mangaMed: 'バチッ!!', mangaHeavy: 'ドォォン!!', mangaUp: 'ギュン!', mangaDown: 'ズドォン!!',
        guardBreakHeavy: true,
        multiHitAtks: { atk4: [14, 9] },
        hitCancel: 8, dashCancel: 8, magnetRange: 160, magnetPull: 5.0,
      }),
    },
  };

  // ============================================================================
  // PER-CHARACTER INDIVIDUAL TUNING (All 80 Selectable + 16 Awakened = 96 Forms!)
  // Ensures zero clone feel: unique reach, speed, VFX sheet/cell, SFX, & hooks!
  // ============================================================================
  const CHAR_TUNING = {
    // --- 12 New Kid Characters + Part 1 Team 7 ---
    kiba_kid: { arch: 'fang_beast', reach: 82, hitH: 74, spdM: 1.06, vfxSheet: 'beast_bug', vfxCell: 1, heavySheet: 'beast_bug', heavyCell: 0, sfxHit: 'fang_drill', arcColor: '#f97316', hook: 'akamaru_rush' },
    shino_kid: { arch: 'insect_trap', reach: 132, hitH: 82, spdM: 0.96, vfxSheet: 'beast_bug', vfxCell: 4, heavySheet: 'beast_bug', heavyCell: 5, sfxHit: 'bug_swarm', arcColor: '#7c3aed', hook: 'kikaichu_trap' },
    hinata_kid: { arch: 'gentle_fist', reach: 78, hitH: 76, spdM: 1.02, vfxSheet: 'hyuga_shadow', vfxCell: 1, heavySheet: 'hyuga_shadow', heavyCell: 2, sfxHit: 'gentle_fist', arcColor: '#c084fc', hook: 'gentle_drain' },
    shikamaru_kid: { arch: 'shadow_tactics', reach: 138, hitH: 78, spdM: 0.98, vfxSheet: 'hyuga_shadow', vfxCell: 4, heavySheet: 'hyuga_shadow', heavyCell: 5, sfxHit: 'shadow_bind', arcColor: '#84cc16', hook: 'shadow_spike' },
    choji_kid: { arch: 'expansion_tank', reach: 130, hitH: 92, spdM: 0.92, vfxSheet: 'beast_bug', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'boulder_roll', arcColor: '#ec4899', hook: 'expansion_slam' },
    ino_kid: { arch: 'mind_flower', reach: 102, hitH: 78, spdM: 1.04, vfxSheet: 'hyuga_shadow', vfxCell: 7, heavySheet: 'hyuga_shadow', heavyCell: 6, sfxHit: 'paper_bomb', arcColor: '#f472b6', hook: 'flower_burst' },
    rocklee_kid: { arch: 'lotus_taijutsu', reach: 76, hitH: 76, spdM: 1.12, vfxSheet: 'gates_weapon', vfxCell: 1, heavySheet: 'gates_weapon', heavyCell: 0, sfxHit: 'gates_open', arcColor: '#22c55e', hook: 'lotus_juggle' },
    neji_kid: { arch: 'gentle_fist', reach: 84, hitH: 80, spdM: 1.05, vfxSheet: 'hyuga_shadow', vfxCell: 0, heavySheet: 'hyuga_shadow', heavyCell: 3, sfxHit: 'byakugan', arcColor: '#38bdf8', hook: 'gentle_drain' },
    tenten_kid: { arch: 'weapon_master', reach: 146, hitH: 82, spdM: 1.02, vfxSheet: 'gates_weapon', vfxCell: 5, heavySheet: 'gates_weapon', heavyCell: 4, sfxHit: 'kunai_ring', arcColor: '#f472b6', hook: 'kunai_barrage' },
    gaara_kid: { arch: 'sand_control', reach: 158, hitH: 88, spdM: 0.92, vfxSheet: 'beast_bug', vfxCell: 6, heavySheet: 'beast_bug', heavyCell: 7, sfxHit: 'sand_wave', arcColor: '#d97706', hook: 'sand_grab' },
    kakashi_kid: { arch: 'uchiha_blade', reach: 112, hitH: 80, spdM: 1.10, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'energy', heavyCell: 5, sfxHit: 'chidori', arcColor: '#38bdf8', hook: 'chidori_arc' },
    obito_kid: { arch: 'uchiha_blade', reach: 98, hitH: 80, spdM: 1.04, vfxSheet: 'fire', vfxCell: 0, heavySheet: 'fire', heavyCell: 2, sfxHit: 'fire', arcColor: '#f97316', hook: 'katon_spark' },
    naruto_kid: { arch: 'rasengan_brawler', reach: 90, hitH: 78, spdM: 1.04, vfxSheet: 'energy', vfxCell: 0, heavySheet: 'energy', heavyCell: 1, sfxHit: 'rasengan', arcColor: '#fb923c', hook: 'clone_pop' },
    sasuke_kid: { arch: 'uchiha_blade', reach: 96, hitH: 80, spdM: 1.08, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'energy', heavyCell: 5, sfxHit: 'chidori', arcColor: '#38bdf8', hook: 'chidori_arc' },
    sakura_kid: { arch: 'expansion_tank', reach: 80, hitH: 76, spdM: 1.06, vfxSheet: 'hyuga_shadow', vfxCell: 7, heavySheet: 'gates_weapon', heavyCell: 6, sfxHit: 'paper_bomb', arcColor: '#f472b6', hook: 'flower_burst' },

    // --- Shippuden / War / Boruto / Legends Core ---
    naruto: { arch: 'rasengan_brawler', reach: 96, hitH: 82, spdM: 1.02, vfxSheet: 'energy', vfxCell: 0, heavySheet: 'energy', heavyCell: 1, sfxHit: 'rasengan', arcColor: '#f97316', hook: 'clone_pop' },
    sage_naruto: { arch: 'rasengan_brawler', reach: 116, hitH: 88, spdM: 1.06, vfxSheet: 'energy', vfxCell: 1, heavySheet: 'hero', heavyCell: 0, sfxHit: 'rasenshuriken', arcColor: '#ef4444', hook: 'clone_pop' },
    sixtails_naruto: { arch: 'fang_beast', reach: 134, hitH: 94, spdM: 1.18, vfxSheet: 'gates_weapon', vfxCell: 3, heavySheet: 'beast_bug', heavyCell: 2, sfxHit: 'bijuu_roar', arcColor: '#dc2626', hook: 'sixtails_rend' },
    kurama_naruto: { arch: 'fang_beast', reach: 114, hitH: 88, spdM: 1.14, vfxSheet: 'gates_weapon', vfxCell: 3, heavySheet: 'beast_bug', heavyCell: 1, sfxHit: 'bijuu_roar', arcColor: '#dc2626', hook: 'sixtails_rend' },
    kcm_naruto: { arch: 'rasengan_brawler', reach: 106, hitH: 84, spdM: 1.14, vfxSheet: 'hero', vfxCell: 0, heavySheet: 'energy', heavyCell: 1, sfxHit: 'rasengan', arcColor: '#facc15', hook: 'clone_pop' },
    sixpaths_naruto: { arch: 'rasengan_brawler', reach: 112, hitH: 88, spdM: 1.10, vfxSheet: 'hero', vfxCell: 0, heavySheet: 'hero', heavyCell: 1, sfxHit: 'rasenshuriken', arcColor: '#fde047', hook: 'clone_pop' },
    hokage_naruto: { arch: 'rasengan_brawler', reach: 104, hitH: 86, spdM: 1.08, vfxSheet: 'hero', vfxCell: 0, heavySheet: 'energy', heavyCell: 1, sfxHit: 'rasengan', arcColor: '#f97316', hook: 'clone_pop' },
    baryon: { arch: 'lotus_taijutsu', reach: 84, hitH: 82, spdM: 1.22, vfxSheet: 'gates_weapon', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 0, sfxHit: 'heavy', arcColor: '#ef4444', hook: 'gentle_drain' },

    sasuke: { arch: 'uchiha_blade', reach: 114, hitH: 84, spdM: 1.06, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'energy', heavyCell: 5, sfxHit: 'chidori', arcColor: '#38bdf8', hook: 'chidori_arc' },
    cm2_sasuke: { arch: 'uchiha_blade', reach: 108, hitH: 86, spdM: 1.12, vfxSheet: 'impact_storm', vfxCell: 6, heavySheet: 'impact_storm', heavyCell: 5, sfxHit: 'chidori', arcColor: '#a855f7', hook: 'chidori_arc' },
    taka_sasuke: { arch: 'uchiha_blade', reach: 116, hitH: 86, spdM: 1.08, vfxSheet: 'impact_storm', vfxCell: 6, heavySheet: 'impact_storm', heavyCell: 5, sfxHit: 'sharingan', arcColor: '#dc2626', hook: 'katon_spark' },
    rinne_sasuke: { arch: 'uchiha_blade', reach: 120, hitH: 88, spdM: 1.14, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 6, sfxHit: 'chidori', arcColor: '#a855f7', hook: 'chidori_arc' },
    adult_sasuke: { arch: 'uchiha_blade', reach: 124, hitH: 86, spdM: 1.16, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'energy', heavyCell: 5, sfxHit: 'slash', arcColor: '#6366f1', hook: 'chidori_arc' },

    guy: { arch: 'lotus_taijutsu', reach: 80, hitH: 80, spdM: 1.12, vfxSheet: 'gates_weapon', vfxCell: 0, heavySheet: 'gates_weapon', heavyCell: 2, sfxHit: 'gates_open', arcColor: '#22c55e', hook: 'lotus_juggle' },
    guy_gate8: { arch: 'lotus_taijutsu', reach: 96, hitH: 92, spdM: 1.24, vfxSheet: 'gates_weapon', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'gates_open', arcColor: '#dc2626', hook: 'lotus_juggle' },
    rocklee: { arch: 'lotus_taijutsu', reach: 78, hitH: 78, spdM: 1.14, vfxSheet: 'gates_weapon', vfxCell: 2, heavySheet: 'gates_weapon', heavyCell: 1, sfxHit: 'gates_open', arcColor: '#22c55e', hook: 'lotus_juggle' },
    gate6_lee: { arch: 'lotus_taijutsu', reach: 82, hitH: 80, spdM: 1.20, vfxSheet: 'gates_weapon', vfxCell: 0, heavySheet: 'gates_weapon', heavyCell: 2, sfxHit: 'gates_open', arcColor: '#4ade80', hook: 'lotus_juggle' },

    sakura: { arch: 'expansion_tank', reach: 98, hitH: 86, spdM: 0.98, vfxSheet: 'hyuga_shadow', vfxCell: 7, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'heavy', arcColor: '#f472b6', hook: 'expansion_slam' },
    hinata: { arch: 'gentle_fist', reach: 82, hitH: 78, spdM: 1.04, vfxSheet: 'hyuga_shadow', vfxCell: 2, heavySheet: 'hyuga_shadow', heavyCell: 0, sfxHit: 'gentle_fist', arcColor: '#a855f7', hook: 'gentle_drain' },
    kiba: { arch: 'fang_beast', reach: 88, hitH: 78, spdM: 1.08, vfxSheet: 'beast_bug', vfxCell: 0, heavySheet: 'beast_bug', heavyCell: 2, sfxHit: 'fang_drill', arcColor: '#f97316', hook: 'akamaru_rush' },
    shino: { arch: 'insect_trap', reach: 138, hitH: 86, spdM: 0.95, vfxSheet: 'beast_bug', vfxCell: 4, heavySheet: 'beast_bug', heavyCell: 5, sfxHit: 'bug_swarm', arcColor: '#7c3aed', hook: 'kikaichu_trap' },
    shikamaru: { arch: 'shadow_tactics', reach: 146, hitH: 80, spdM: 0.98, vfxSheet: 'hyuga_shadow', vfxCell: 4, heavySheet: 'hyuga_shadow', heavyCell: 5, sfxHit: 'shadow_bind', arcColor: '#94a3b8', hook: 'shadow_spike' },
    choji: { arch: 'expansion_tank', reach: 138, hitH: 96, spdM: 0.92, vfxSheet: 'beast_bug', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'boulder_roll', arcColor: '#ec4899', hook: 'expansion_slam' },
    ino: { arch: 'mind_flower', reach: 108, hitH: 80, spdM: 1.04, vfxSheet: 'hyuga_shadow', vfxCell: 7, heavySheet: 'hyuga_shadow', heavyCell: 6, sfxHit: 'paper_bomb', arcColor: '#c084fc', hook: 'flower_burst' },
    neji: { arch: 'gentle_fist', reach: 86, hitH: 82, spdM: 1.06, vfxSheet: 'hyuga_shadow', vfxCell: 0, heavySheet: 'hyuga_shadow', heavyCell: 3, sfxHit: 'byakugan', arcColor: '#38bdf8', hook: 'gentle_drain' },
    tenten: { arch: 'weapon_master', reach: 152, hitH: 86, spdM: 1.02, vfxSheet: 'gates_weapon', vfxCell: 5, heavySheet: 'gates_weapon', heavyCell: 4, sfxHit: 'scroll_summon', arcColor: '#f97316', hook: 'kunai_barrage' },
    sai: { arch: 'shadow_tactics', reach: 136, hitH: 82, spdM: 1.04, vfxSheet: 'hyuga_shadow', vfxCell: 5, heavySheet: 'gates_weapon', heavyCell: 7, sfxHit: 'scroll_summon', arcColor: '#94a3b8', hook: 'kunai_barrage' },

    kakashi: { arch: 'uchiha_blade', reach: 106, hitH: 82, spdM: 1.04, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'energy', heavyCell: 5, sfxHit: 'chidori', arcColor: '#22d3ee', hook: 'chidori_arc' },
    anbu_kakashi: { arch: 'uchiha_blade', reach: 116, hitH: 82, spdM: 1.14, vfxSheet: 'fire', vfxCell: 4, heavySheet: 'impact_storm', heavyCell: 5, sfxHit: 'slash', arcColor: '#94a3b8', hook: 'chidori_arc' },
    dms_kakashi: { arch: 'uchiha_blade', reach: 124, hitH: 90, spdM: 1.12, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 2, sfxHit: 'sharingan', arcColor: '#38bdf8', hook: 'chidori_arc' },
    asuma: { arch: 'weapon_master', reach: 112, hitH: 84, spdM: 1.00, vfxSheet: 'fire', vfxCell: 4, heavySheet: 'gates_weapon', heavyCell: 6, sfxHit: 'slash', arcColor: '#f97316', hook: 'katon_spark' },
    yamato: { arch: 'sand_control', reach: 132, hitH: 88, spdM: 0.96, vfxSheet: 'hero', vfxCell: 6, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'boulder_roll', arcColor: '#22c55e', hook: 'shadow_spike' },

    jiraiya: { arch: 'rasengan_brawler', reach: 108, hitH: 86, spdM: 0.98, vfxSheet: 'fire', vfxCell: 2, heavySheet: 'energy', heavyCell: 0, sfxHit: 'rasengan', arcColor: '#ef4444', hook: 'katon_spark' },
    tsunade: { arch: 'expansion_tank', reach: 102, hitH: 90, spdM: 0.94, vfxSheet: 'impact_storm', vfxCell: 1, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'heavy', arcColor: '#22c55e', hook: 'expansion_slam' },
    orochimaru: { arch: 'insect_trap', reach: 146, hitH: 86, spdM: 1.04, vfxSheet: 'hyuga_shadow', vfxCell: 5, heavySheet: 'beast_bug', heavyCell: 1, sfxHit: 'slash', arcColor: '#a855f7', hook: 'shadow_spike' },

    gaara: { arch: 'sand_control', reach: 165, hitH: 92, spdM: 0.92, vfxSheet: 'beast_bug', vfxCell: 6, heavySheet: 'beast_bug', heavyCell: 7, sfxHit: 'sand_wave', arcColor: '#d97706', hook: 'sand_grab' },
    temari: { arch: 'weapon_master', reach: 148, hitH: 90, spdM: 1.00, vfxSheet: 'gates_weapon', vfxCell: 2, heavySheet: 'impact_storm', heavyCell: 2, sfxHit: 'scroll_summon', arcColor: '#2dd4bf', hook: 'kunai_barrage' },
    kankuro: { arch: 'shadow_tactics', reach: 150, hitH: 84, spdM: 0.96, vfxSheet: 'gates_weapon', vfxCell: 5, heavySheet: 'hyuga_shadow', heavyCell: 5, sfxHit: 'kunai_ring', arcColor: '#a855f7', hook: 'kunai_barrage' },

    suigetsu: { arch: 'weapon_master', reach: 132, hitH: 88, spdM: 1.02, vfxSheet: 'impact_storm', vfxCell: 4, heavySheet: 'impact_storm', heavyCell: 4, sfxHit: 'water', arcColor: '#38bdf8', hook: 'water_wave' },
    zabuza: { arch: 'weapon_master', reach: 134, hitH: 90, spdM: 0.98, vfxSheet: 'impact_storm', vfxCell: 4, heavySheet: 'fire', heavyCell: 5, sfxHit: 'slash', arcColor: '#0284c7', hook: 'water_wave' },
    haku: { arch: 'weapon_master', reach: 88, hitH: 80, spdM: 1.14, vfxSheet: 'gates_weapon', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 2, sfxHit: 'kunai_ring', arcColor: '#7dd3fc', hook: 'kunai_barrage' },
    kimimaro: { arch: 'lotus_taijutsu', reach: 114, hitH: 84, spdM: 1.08, vfxSheet: 'gates_weapon', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 1, sfxHit: 'slash', arcColor: '#cbd5e1', hook: 'lotus_juggle' },
    killerbee: { arch: 'weapon_master', reach: 120, hitH: 88, spdM: 1.08, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'beast_bug', heavyCell: 2, sfxHit: 'slash', arcColor: '#fbbf24', hook: 'chidori_arc' },
    shisui: { arch: 'uchiha_blade', reach: 114, hitH: 82, spdM: 1.18, vfxSheet: 'fire', vfxCell: 4, heavySheet: 'impact_storm', heavyCell: 2, sfxHit: 'sharingan', arcColor: '#10b981', hook: 'katon_spark' },
    kabuto: { arch: 'insect_trap', reach: 134, hitH: 86, spdM: 1.04, vfxSheet: 'hyuga_shadow', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 5, sfxHit: 'shadow_bind', arcColor: '#e2e8f0', hook: 'kikaichu_trap' },

    itachi: { arch: 'uchiha_blade', reach: 104, hitH: 82, spdM: 1.06, vfxSheet: 'impact_storm', vfxCell: 6, heavySheet: 'fire', heavyCell: 2, sfxHit: 'sharingan', arcColor: '#ef4444', hook: 'katon_spark' },
    edo_itachi: { arch: 'uchiha_blade', reach: 112, hitH: 86, spdM: 1.10, vfxSheet: 'impact_storm', vfxCell: 6, heavySheet: 'impact_storm', heavyCell: 0, sfxHit: 'sharingan', arcColor: '#f97316', hook: 'katon_spark' },
    pain: { arch: 'shinobi_ninjutsu', reach: 108, hitH: 86, spdM: 1.00, vfxSheet: 'akatsuki', vfxCell: 0, heavySheet: 'impact_storm', heavyCell: 1, sfxHit: 'shinra', arcColor: '#c084fc', hook: 'shinra_push' },
    edo_nagato: { arch: 'shinobi_ninjutsu', reach: 118, hitH: 88, spdM: 1.04, vfxSheet: 'akatsuki', vfxCell: 0, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'shinra', arcColor: '#e11d48', hook: 'shinra_push' },
    konan: { arch: 'mind_flower', reach: 138, hitH: 86, spdM: 1.02, vfxSheet: 'akatsuki', vfxCell: 3, heavySheet: 'gates_weapon', heavyCell: 6, sfxHit: 'paper_bomb', arcColor: '#e2e8f0', hook: 'flower_burst' },
    deidara: { arch: 'mind_flower', reach: 144, hitH: 86, spdM: 1.00, vfxSheet: 'akatsuki', vfxCell: 2, heavySheet: 'gates_weapon', heavyCell: 6, sfxHit: 'paper_bomb', arcColor: '#fbbf24', hook: 'flower_burst' },
    kisame: { arch: 'weapon_master', reach: 136, hitH: 92, spdM: 0.94, vfxSheet: 'impact_storm', vfxCell: 4, heavySheet: 'impact_storm', heavyCell: 4, sfxHit: 'water', arcColor: '#0ea5e9', hook: 'gentle_drain' },
    obito: { arch: 'uchiha_blade', reach: 104, hitH: 84, spdM: 1.06, vfxSheet: 'impact_storm', vfxCell: 2, heavySheet: 'fire', heavyCell: 2, sfxHit: 'sharingan', arcColor: '#f97316', hook: 'katon_spark' },
    war_obito: { arch: 'uchiha_blade', reach: 122, hitH: 88, spdM: 1.10, vfxSheet: 'impact_storm', vfxCell: 6, heavySheet: 'impact_storm', heavyCell: 2, sfxHit: 'sharingan', arcColor: '#a855f7', hook: 'katon_spark' },
    hidan: { arch: 'weapon_master', reach: 140, hitH: 86, spdM: 0.98, vfxSheet: 'fire', vfxCell: 5, heavySheet: 'beast_bug', heavyCell: 1, sfxHit: 'slash', arcColor: '#dc2626', hook: 'kunai_barrage' },
    kakuzu: { arch: 'expansion_tank', reach: 124, hitH: 88, spdM: 0.94, vfxSheet: 'fire', vfxCell: 2, heavySheet: 'impact_storm', heavyCell: 5, sfxHit: 'heavy', arcColor: '#10b981', hook: 'katon_spark' },
    sasori: { arch: 'shadow_tactics', reach: 154, hitH: 86, spdM: 0.98, vfxSheet: 'akatsuki', vfxCell: 7, heavySheet: 'gates_weapon', heavyCell: 5, sfxHit: 'kunai_ring', arcColor: '#f43f5e', hook: 'kunai_barrage' },

    hashirama: { arch: 'sand_control', reach: 132, hitH: 92, spdM: 0.98, vfxSheet: 'hero', vfxCell: 6, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'boulder_roll', arcColor: '#4ade80', hook: 'expansion_slam' },
    sage_hashirama: { arch: 'sand_control', reach: 142, hitH: 96, spdM: 1.02, vfxSheet: 'hero', vfxCell: 6, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'boulder_roll', arcColor: '#fde047', hook: 'expansion_slam' },
    tobirama: { arch: 'uchiha_blade', reach: 116, hitH: 84, spdM: 1.14, vfxSheet: 'impact_storm', vfxCell: 4, heavySheet: 'impact_storm', heavyCell: 2, sfxHit: 'water', arcColor: '#38bdf8', hook: 'water_wave' },
    hiruzen: { arch: 'weapon_master', reach: 144, hitH: 86, spdM: 0.98, vfxSheet: 'fire', vfxCell: 2, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'boulder_roll', arcColor: '#f97316', hook: 'katon_spark' },
    minato: { arch: 'rasengan_brawler', reach: 102, hitH: 80, spdM: 1.18, vfxSheet: 'impact_storm', vfxCell: 2, heavySheet: 'energy', heavyCell: 0, sfxHit: 'rasengan', arcColor: '#facc15', hook: 'chidori_arc' },
    edo_minato: { arch: 'rasengan_brawler', reach: 110, hitH: 84, spdM: 1.22, vfxSheet: 'hero', vfxCell: 0, heavySheet: 'energy', heavyCell: 0, sfxHit: 'rasengan', arcColor: '#fde047', hook: 'clone_pop' },
    raikage: { arch: 'expansion_tank', reach: 86, hitH: 84, spdM: 1.18, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'chidori', arcColor: '#38bdf8', hook: 'chidori_arc' },
    onoki: { arch: 'sand_control', reach: 138, hitH: 86, spdM: 0.98, vfxSheet: 'boruto', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 1, sfxHit: 'beam', arcColor: '#e2e8f0', hook: 'shinra_push' },
    mei: { arch: 'mind_flower', reach: 112, hitH: 84, spdM: 1.00, vfxSheet: 'impact_storm', vfxCell: 4, heavySheet: 'fire', heavyCell: 2, sfxHit: 'water', arcColor: '#f97316', hook: 'water_wave' },
    madara: { arch: 'uchiha_blade', reach: 124, hitH: 88, spdM: 1.04, vfxSheet: 'fire', vfxCell: 2, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'sharingan', arcColor: '#dc2626', hook: 'katon_spark' },
    valley_madara: { arch: 'uchiha_blade', reach: 130, hitH: 92, spdM: 1.10, vfxSheet: 'fire', vfxCell: 5, heavySheet: 'gates_weapon', heavyCell: 3, sfxHit: 'sharingan', arcColor: '#b91c1c', hook: 'katon_spark' },
    juubidara: { arch: 'shinobi_ninjutsu', reach: 128, hitH: 92, spdM: 1.10, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 1, sfxHit: 'shinra', arcColor: '#f8fafc', hook: 'shinra_push' },
    juubito: { arch: 'shinobi_ninjutsu', reach: 126, hitH: 90, spdM: 1.08, vfxSheet: 'boruto', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 6, sfxHit: 'shinra', arcColor: '#c084fc', hook: 'shinra_push' },

    kaguya: { arch: 'gentle_fist', reach: 140, hitH: 92, spdM: 1.02, vfxSheet: 'hyuga_shadow', vfxCell: 1, heavySheet: 'boruto', heavyCell: 4, sfxHit: 'byakugan', arcColor: '#e879f9', hook: 'gentle_drain' },
    toneri: { arch: 'shinobi_ninjutsu', reach: 136, hitH: 90, spdM: 1.06, vfxSheet: 'gates_weapon', vfxCell: 0, heavySheet: 'boruto', heavyCell: 3, sfxHit: 'beam', arcColor: '#2dd4bf', hook: 'shinra_push' },
    indra: { arch: 'uchiha_blade', reach: 122, hitH: 86, spdM: 1.10, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 6, sfxHit: 'chidori', arcColor: '#9333ea', hook: 'chidori_arc' },
    ashura: { arch: 'rasengan_brawler', reach: 114, hitH: 88, spdM: 1.06, vfxSheet: 'energy', vfxCell: 0, heavySheet: 'hero', heavyCell: 0, sfxHit: 'rasengan', arcColor: '#38bdf8', hook: 'clone_pop' },
    momoshiki: { arch: 'shinobi_ninjutsu', reach: 112, hitH: 86, spdM: 1.06, vfxSheet: 'boruto', vfxCell: 2, heavySheet: 'impact_storm', heavyCell: 0, sfxHit: 'shinra', arcColor: '#f43f5e', hook: 'gentle_drain' },
    isshiki: { arch: 'shinobi_ninjutsu', reach: 108, hitH: 84, spdM: 1.12, vfxSheet: 'boruto', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 1, sfxHit: 'shinra', arcColor: '#be123c', hook: 'shinra_push' },
    boruto: { arch: 'rasengan_brawler', reach: 94, hitH: 80, spdM: 1.08, vfxSheet: 'energy', vfxCell: 0, heavySheet: 'impact_storm', heavyCell: 5, sfxHit: 'rasengan', arcColor: '#38bdf8', hook: 'clone_pop' },
    karma_boruto: { arch: 'rasengan_brawler', reach: 104, hitH: 84, spdM: 1.16, vfxSheet: 'boruto', vfxCell: 1, heavySheet: 'energy', heavyCell: 0, sfxHit: 'rasengan', arcColor: '#0ea5e9', hook: 'gentle_drain' },
    kawaki: { arch: 'shinobi_ninjutsu', reach: 116, hitH: 84, spdM: 1.08, vfxSheet: 'boruto', vfxCell: 1, heavySheet: 'boruto', heavyCell: 3, sfxHit: 'heavy', arcColor: '#e11d48', hook: 'gentle_drain' },
    sarada: { arch: 'expansion_tank', reach: 86, hitH: 80, spdM: 1.06, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 3, sfxHit: 'chidori', arcColor: '#ef4444', hook: 'expansion_slam' },
    mitsuki: { arch: 'shinobi_ninjutsu', reach: 142, hitH: 84, spdM: 1.08, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'gates_weapon', heavyCell: 0, sfxHit: 'chidori', arcColor: '#2dd4bf', hook: 'chidori_arc' },
    danzo: { arch: 'uchiha_blade', reach: 114, hitH: 84, spdM: 1.04, vfxSheet: 'gates_weapon', vfxCell: 2, heavySheet: 'impact_storm', heavyCell: 2, sfxHit: 'slash', arcColor: '#38bdf8', hook: 'katon_spark' },
    danzo_izanagi: { arch: 'uchiha_blade', reach: 122, hitH: 88, spdM: 1.10, vfxSheet: 'impact_storm', vfxCell: 2, heavySheet: 'impact_storm', heavyCell: 5, sfxHit: 'sharingan', arcColor: '#a855f7', hook: 'katon_spark' },
  };

  // ============================================================================
  // ALL 94 ATLAS48 + 4 LEGACY FORMS (98 TOTAL) ROW-2 EXCLUSIVE J BEHAVIOR TABLE
  // Derived from visual audit (all94.json): ranged_proj, puppet_attack,
  // chain_whip, long_melee, roll_charge/beast_rush, and standard melee.
  // ============================================================================
  const CHAR_ROW2_BEHAVIOR = {
    adult_sasuke: {"type":"long_melee","style":"melee_blade","reach":115},
    anbu_kakashi: {"type":"long_melee","style":"melee_blade","reach":115},
    ashura: {"type":"long_melee","style":"melee_blade","reach":125},
    asuma: {"type":"melee","style":"melee_blade","reach":95},
    baryon: {"type":"melee","style":"melee_brawl","reach":100},
    boruto: {"type":"melee","style":"melee_brawl","reach":88},
    choji: {"type":"melee","style":"roll_charge","reach":96,"rushBoost":1.18},
    choji_kid: {"type":"melee","style":"roll_charge","reach":88,"rushBoost":1.18},
    cm2_sasuke: {"type":"melee","style":"beast_rush","reach":108,"rushBoost":1.15},
    deidara: {"type":"ranged_proj","style":"ranged_throw","reach":112,"projKind":"clayBird","projSpd":13.5,"projW":44,"projH":34,"projLife":30,"projEx":54,"projColor":"#fbbf24","projSfx":"paper_bomb","projManga":"\u30dc\u30f3\u30c3!","projMoves":["atk1","atk2","atk3","atk4","fwdAtk","upAtk","airAtk","airAtk2"]},
    dms_kakashi: {"type":"melee","style":"melee_blade","reach":105},
    edo_itachi: {"type":"melee","style":"melee_blade","reach":102},
    edo_minato: {"type":"melee","style":"melee_blade","reach":110},
    edo_nagato: {"type":"long_melee","style":"melee_brawl","reach":115},
    gaara: {"type":"chain_whip","style":"puppet_remote","reach":134,"extReach":162,"projKind":"sandShuriken","projSpd":14.5,"projW":78,"projH":56,"projLife":20,"projColor":"#d97706","projSfx":"sand_wave","projManga":"\u30b6\u30b6\u30c3!!","pullIn":0.24,"projMoves":["atk2","atk3","atk4","fwdAtk","downAtk","airAtk"]},
    gaara_kid: {"type":"chain_whip","style":"puppet_remote","reach":126,"extReach":152,"projKind":"sandShuriken","projSpd":14.0,"projW":72,"projH":52,"projLife":18,"projColor":"#d97706","projSfx":"sand_wave","projManga":"\u30b6\u30b6\u30c3!!","pullIn":0.22,"projMoves":["atk2","atk3","atk4","fwdAtk","downAtk","airAtk"]},
    gate6_lee: {"type":"melee","style":"melee_brawl","reach":100,"rushBoost":1.15},
    guy: {"type":"melee","style":"melee_brawl","reach":102,"rushBoost":1.15},
    guy_gate8: {"type":"melee","style":"melee_brawl","reach":112,"rushBoost":1.15},
    haku: {"type":"ranged_proj","style":"ranged_throw","reach":108,"projKind":"iceSenbonRain","projSpd":16.5,"projW":38,"projH":18,"projLife":28,"projCount":2,"projColor":"#7dd3fc","projSfx":"kunai_ring","projManga":"\u30b7\u30e5\u30d1\u30c3!","projMoves":["atk1","atk2","atk3","atk4","fwdAtk","upAtk","downAtk","airAtk","airAtk2"]},
    hashirama: {"type":"long_melee","style":"melee_blade","reach":120},
    hidan: {"type":"chain_whip","style":"chain_long","reach":118,"extReach":152,"projKind":"tripleScytheThrow","projSpd":15.0,"projW":78,"projH":50,"projLife":20,"projColor":"#dc2626","projSfx":"slash","projManga":"\u30ae\u30e9\u30c3!!","pullIn":0.22,"projMoves":["atk3","atk4","fwdAtk","downAtk","airAtk2"]},
    hinata: {"type":"melee","style":"chakra_palm","reach":92},
    hinata_kid: {"type":"melee","style":"chakra_palm","reach":86},
    hiruzen: {"type":"long_melee","style":"melee_blade","reach":135},
    hokage_naruto: {"type":"melee","style":"melee_brawl","reach":98},
    indra: {"type":"long_melee","style":"melee_blade","reach":118},
    ino: {"type":"ranged_proj","style":"ranged_throw","reach":108,"projKind":"flowerPetalShuriken","projSpd":14.2,"projW":42,"projH":30,"projLife":28,"projCount":2,"projColor":"#f472b6","projSfx":"kunai_ring","projManga":"\u30d2\u30e5\u30c3!","projMoves":["atk1","atk2","atk3","atk4","fwdAtk","upAtk","airAtk"]},
    ino_kid: {"type":"ranged_proj","style":"ranged_throw","reach":102,"projKind":"flowerPetalShuriken","projSpd":13.8,"projW":38,"projH":28,"projLife":26,"projColor":"#f472b6","projSfx":"kunai_ring","projManga":"\u30d2\u30e5\u30c3!","projMoves":["atk1","atk2","atk3","atk4","fwdAtk","airAtk"]},
    isshiki: {"type":"long_melee","style":"melee_blade","reach":112},
    itachi: {"type":"melee","style":"melee_blade","reach":98},
    jiraiya: {"type":"melee","style":"melee_brawl","reach":104},
    juubidara: {"type":"long_melee","style":"melee_blade","reach":118},
    juubito: {"type":"long_melee","style":"melee_blade","reach":118},
    kabuto: {"type":"melee","style":"melee_blade","reach":96},
    kaguya: {"type":"ranged_proj","style":"chakra_palm","reach":130,"projKind":"eightyGodsVacuum","projFinisherKind":"allKillingAshBones","projSpd":14.8,"projW":58,"projH":48,"projLife":26,"projColor":"#e879f9","projSfx":"byakugan","projManga":"\u30c9\u30a9\u30c3!","projMoves":["atk1","atk2","atk3","atk4","fwdAtk","upAtk","downAtk","airAtk","airAtk2"]},
    kakashi: {"type":"melee","style":"melee_brawl","reach":92},
    kakashi_kid: {"type":"melee","style":"melee_blade","reach":98},
    kakuzu: {"type":"chain_whip","style":"chain_long","reach":118,"extReach":154,"projKind":"earthSpearFist","projSpd":15.0,"projW":82,"projH":50,"projLife":18,"projColor":"#10b981","projSfx":"heavy","projManga":"\u30ba\u30c9\u30f3!!","pullIn":0.2,"projMoves":["atk3","atk4","fwdAtk","downAtk"]},
    kankuro: {"type":"puppet_attack","style":"puppet_remote","reach":178,"projKind":"puppetPoisonDarts","projSpd":14.5,"projW":76,"projH":54,"projLife":20,"projColor":"#a855f7","projSfx":"kunai_ring","projManga":"\u30ac\u30b7\u30e3\u30c3!","puppetRange":178,"projMoves":["atk1","atk2","atk3","atk4","fwdAtk","upAtk","downAtk","airAtk","airAtk2"]},
    karma_boruto: {"type":"melee","style":"melee_brawl","reach":94},
    kawaki: {"type":"long_melee","style":"melee_blade","reach":116},
    kcm_naruto: {"type":"melee","style":"melee_brawl","reach":100},
    kiba: {"type":"melee","style":"beast_rush","reach":102,"rushBoost":1.15},
    kiba_kid: {"type":"melee","style":"beast_rush","reach":96,"rushBoost":1.15},
    killerbee: {"type":"melee","style":"melee_blade","reach":108},
    kimimaro: {"type":"long_melee","style":"melee_blade","reach":110},
    kisame: {"type":"long_melee","style":"melee_blade","reach":126},
    konan: {"type":"ranged_proj","style":"ranged_throw","reach":145,"projKind":"paperShuriken","projSpd":15.5,"projW":38,"projH":34,"projLife":30,"projCount":2,"projColor":"#e0f2fe","projSfx":"kunai_ring","projManga":"\u30b7\u30e5\u30c3!","projMoves":["atk1","atk2","atk3","atk4","fwdAtk","upAtk","airAtk","airAtk2"]},
    kurama_naruto: {"type":"melee","style":"beast_rush","reach":106,"rushBoost":1.15},
    madara: {"type":"long_melee","style":"melee_blade","reach":122},
    mei: {"type":"melee","style":"melee_brawl","reach":98},
    minato: {"type":"melee","style":"melee_blade","reach":98},
    mitsuki: {"type":"melee","style":"melee_brawl","reach":96},
    momoshiki: {"type":"long_melee","style":"melee_blade","reach":114},
    naruto: {"type":"melee","style":"melee_brawl","reach":92},
    naruto_kid: {"type":"melee","style":"melee_brawl","reach":88},
    neji: {"type":"melee","style":"chakra_palm","reach":96},
    neji_kid: {"type":"melee","style":"chakra_palm","reach":90},
    obito: {"type":"chain_whip","style":"chain_long","reach":116,"extReach":148,"projKind":"gedoChainBind","projSpd":14.5,"projW":86,"projH":44,"projLife":16,"projColor":"#f97316","projSfx":"slash","projManga":"\u30b8\u30e3\u30e9\u30c3!!","pullIn":0.24,"projMoves":["atk3","atk4","fwdAtk","downAtk"]},
    obito_kid: {"type":"melee","style":"melee_brawl","reach":88},
    onoki: {"type":"melee","style":"melee_brawl","reach":102},
    orochimaru: {"type":"long_melee","style":"melee_blade","reach":122},
    pain: {"type":"melee","style":"melee_blade","reach":94},
    raikage: {"type":"melee","style":"melee_brawl","reach":96,"rushBoost":1.15},
    rinne_sasuke: {"type":"long_melee","style":"melee_blade","reach":108},
    rocklee: {"type":"melee","style":"melee_brawl","reach":88,"rushBoost":1.15},
    rocklee_kid: {"type":"melee","style":"melee_brawl","reach":82,"rushBoost":1.15},
    sage_hashirama: {"type":"long_melee","style":"chakra_palm","reach":108},
    sage_naruto: {"type":"melee","style":"chakra_palm","reach":94},
    sai: {"type":"ranged_proj","style":"ranged_throw","reach":116,"projKind":"inkBirdStrike","projSpd":14.5,"projW":56,"projH":40,"projLife":28,"projColor":"#94a3b8","projSfx":"scroll_summon","projManga":"\u30b9\u30d0\u30c3!","projMoves":["atk1","atk2","atk3","atk4","fwdAtk","upAtk","airAtk","airAtk2"]},
    sakura: {"type":"melee","style":"melee_brawl","reach":90},
    sakura_kid: {"type":"melee","style":"melee_brawl","reach":80},
    sarada: {"type":"melee","style":"melee_brawl","reach":88},
    sasori: {"type":"puppet_attack","style":"puppet_remote","reach":170,"projKind":"puppetPoisonDarts","projFinisherKind":"hirukoTailWhip","projSpd":15.2,"projW":78,"projH":50,"projLife":20,"projColor":"#f43f5e","projSfx":"kunai_ring","projManga":"\u30b6\u30b7\u30e5\u30c3!","puppetRange":170,"projMoves":["atk1","atk2","atk3","atk4","fwdAtk","upAtk","downAtk","airAtk","airAtk2"]},
    sasuke: {"type":"long_melee","style":"melee_blade","reach":106},
    sasuke_kid: {"type":"melee","style":"melee_brawl","reach":86},
    shikamaru: {"type":"melee","style":"melee_blade","reach":92},
    shikamaru_kid: {"type":"melee","style":"melee_brawl","reach":86},
    shino: {"type":"ranged_proj","style":"ranged_throw","reach":122,"projKind":"kikaichuSwarm","projSpd":12.0,"projW":52,"projH":44,"projLife":32,"projHom":0.08,"projDrain":10,"projColor":"#7c3aed","projSfx":"bug_swarm","projManga":"\u30d6\u30a5\u30f3!","projMoves":["atk1","atk2","atk3","atk4","fwdAtk","downAtk","airAtk","airAtk2"]},
    shino_kid: {"type":"ranged_proj","style":"ranged_throw","reach":114,"projKind":"kikaichuSwarm","projSpd":11.5,"projW":48,"projH":40,"projLife":30,"projHom":0.08,"projDrain":8,"projColor":"#7c3aed","projSfx":"bug_swarm","projManga":"\u30d6\u30a5\u30f3!","projMoves":["atk1","atk2","atk3","atk4","fwdAtk","downAtk","airAtk","airAtk2"]},
    shisui: {"type":"long_melee","style":"melee_blade","reach":105},
    sixpaths_naruto: {"type":"long_melee","style":"melee_blade","reach":108},
    sixtails_naruto: {"type":"long_melee","style":"beast_rush","reach":116,"rushBoost":1.15},
    suigetsu: {"type":"long_melee","style":"melee_blade","reach":116},
    taka_sasuke: {"type":"long_melee","style":"melee_blade","reach":108},
    temari: {"type":"ranged_proj","style":"ranged_throw","reach":130,"projKind":"windScytheFan","projSpd":14.5,"projW":64,"projH":50,"projLife":24,"projPierce":true,"projColor":"#2dd4bf","projSfx":"swing","projManga":"\u30d3\u30e5\u30a9\u30c3!","projMoves":["atk1","atk2","atk3","atk4","fwdAtk","upAtk","airAtk","airAtk2"]},
    tenten: {"type":"ranged_proj","style":"ranged_throw","reach":132,"projKind":"kunaiFanRain","projSpd":15.5,"projW":34,"projH":18,"projLife":28,"projCount":2,"projColor":"#f97316","projSfx":"kunai_ring","projManga":"\u30ad\u30f3\u30c3!","projMoves":["atk1","atk2","atk3","atk4","fwdAtk","upAtk","downAtk","airAtk","airAtk2"]},
    tenten_kid: {"type":"ranged_proj","style":"ranged_throw","reach":126,"projKind":"kunaiFanRain","projSpd":15.0,"projW":32,"projH":16,"projLife":28,"projCount":2,"projColor":"#f472b6","projSfx":"kunai_ring","projManga":"\u30ad\u30f3\u30c3!","projMoves":["atk1","atk2","atk3","atk4","fwdAtk","upAtk","downAtk","airAtk","airAtk2"]},
    tobirama: {"type":"long_melee","style":"melee_blade","reach":106},
    toneri: {"type":"long_melee","style":"chakra_palm","reach":115},
    tsunade: {"type":"melee","style":"melee_brawl","reach":92},
    valley_madara: {"type":"long_melee","style":"melee_blade","reach":118},
    war_obito: {"type":"chain_whip","style":"chain_long","reach":122,"extReach":156,"projKind":"gedoChainBind","projSpd":15.5,"projW":92,"projH":46,"projLife":18,"projColor":"#a855f7","projSfx":"slash","projManga":"\u30b8\u30e3\u30e9\u30c3!!","pullIn":0.24,"projMoves":["atk3","atk4","fwdAtk","downAtk","airAtk2"]},
    yamato: {"type":"long_melee","style":"melee_blade","reach":130},
    zabuza: {"type":"long_melee","style":"melee_blade","reach":134},
    danzo: {"type":"long_melee","style":"melee_blade","reach":114},
    danzo_izanagi: {"type":"long_melee","style":"melee_blade","reach":122},
  };

  function getRow2Behavior(activeId, fallbackId) {
    return CHAR_ROW2_BEHAVIOR[activeId] || (fallbackId && CHAR_ROW2_BEHAVIOR[fallbackId]) || null;
  }

  // ============================================================================
  // AUTHENTIC ULTIMATE NINJA STORM AWAKENED COMBO MUTATION SYSTEM (#22)
  // When f.awakened === true, basic combos (atk1..4, fwdAtk, upAtk1..3,
  // downAtk1..3, airAtk1..3, airDownAtk) mutate in reach, speed, multi-hit,
  // VFX, SFX, onomatopoeia, AND fire iconic awakened combo hooks!
  // ============================================================================
  const AWAKENED_COMBO_MUTATIONS = {
    // 邁特凱覺醒（八門死門・夜凱）：赤紅血霧瞬閃猛踢、前+J夕象空氣砲、下+J紅炎震地！
    guy_gate8: {
      variant: 'night_guy_gates', reachBonus: 26, hitHBonus: 16, spdMult: 1.24, dmgMult: 1.28,
      vfxSheet: 'gates_weapon', vfxCell: 3, heavySheet: 'gates_weapon', heavyCell: 3,
      sfxStart: 'gates_open', sfxHit: 'heavy', arcColor: '#dc2626', manga: 'ドォォン!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_sekizo_flame',
    },
    // 仙人鳴人覺醒（六尾骨甲）：四足狂野骨爪超長撕裂(138px+)、上+J黑紅查克拉柱、下+J骨尾重砸！
    sixtails_naruto: {
      variant: 'sixtails_skeletal', reachBonus: 24, hitHBonus: 18, spdMult: 1.18, dmgMult: 1.26,
      vfxSheet: 'gates_weapon', vfxCell: 3, heavySheet: 'beast_bug', heavyCell: 2,
      sfxStart: 'bijuu_roar', sfxHit: 'bijuu_roar', arcColor: '#dc2626', manga: 'ガォォン!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_sixtails_beast',
    },
    // 七代鳴人覺醒（重粒子模式）：極速金紅連擊＋每擊吸削對手查克拉＆覺醒條！
    baryon: {
      variant: 'baryon_life_drain', reachBonus: 16, hitHBonus: 12, spdMult: 1.28, dmgMult: 1.22,
      vfxSheet: 'gates_weapon', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 0,
      sfxStart: 'dash', sfxHit: 'heavy', arcColor: '#ef4444', manga: 'バキバキッ!!',
      extraHit: true, drainChakra: 26, drainAwaken: 7, awkHook: 'awk_baryon_drain',
    },
    // 少年鳴人（妖狐外衣）／疾風傳鳴人（九尾金身）／六道鳴人（阿修羅求道玉）：延伸查克拉巨手多段抓砸！
    kurama_naruto: {
      variant: 'kurama_chakra_arm', reachBonus: 32, hitHBonus: 14, spdMult: 1.16, dmgMult: 1.22,
      vfxSheet: 'beast_bug', vfxCell: 1, heavySheet: 'gates_weapon', heavyCell: 3,
      sfxStart: 'bijuu_roar', sfxHit: 'heavy', arcColor: '#ef4444', manga: 'ガォッ!!',
      extraHit: true, awkHook: 'awk_chakra_arm',
    },
    kcm_naruto: {
      variant: 'kcm_golden_arm', reachBonus: 34, hitHBonus: 14, spdMult: 1.20, dmgMult: 1.22,
      vfxSheet: 'hero', vfxCell: 0, heavySheet: 'energy', heavyCell: 1,
      sfxStart: 'dash', sfxHit: 'rasengan', arcColor: '#facc15', manga: 'ギュィン!!',
      extraHit: true, awkHook: 'awk_chakra_arm',
    },
    sixpaths_naruto: {
      variant: 'asura_truth_orbs', reachBonus: 30, hitHBonus: 16, spdMult: 1.16, dmgMult: 1.24,
      vfxSheet: 'hero', vfxCell: 0, heavySheet: 'hero', heavyCell: 1,
      sfxStart: 'rasenshuriken', sfxHit: 'rasenshuriken', arcColor: '#fde047', manga: 'ゴォォン!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_chakra_arm',
    },
    // 須佐能乎／咒印二／雙神威／白面具群：巨型須佐劍氣斬波＋上/下分支天照炎遁／神威扭曲！
    cm2_sasuke: {
      variant: 'cm2_dark_chidori', reachBonus: 28, hitHBonus: 14, spdMult: 1.18, dmgMult: 1.22,
      vfxSheet: 'impact_storm', vfxCell: 6, heavySheet: 'impact_storm', heavyCell: 5,
      sfxStart: 'chidori', sfxHit: 'chidori', arcColor: '#a855f7', manga: 'バリバリ!!',
      extraHit: true, awkHook: 'awk_susanoo_slash',
    },
    taka_sasuke: {
      variant: 'susanoo_amaterasu', reachBonus: 34, hitHBonus: 16, spdMult: 1.14, dmgMult: 1.24,
      vfxSheet: 'impact_storm', vfxCell: 6, heavySheet: 'impact_storm', heavyCell: 5,
      sfxStart: 'sharingan', sfxHit: 'slash', arcColor: '#dc2626', manga: 'ズバァン!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_susanoo_slash',
    },
    rinne_sasuke: {
      variant: 'susanoo_indra_blade', reachBonus: 36, hitHBonus: 18, spdMult: 1.18, dmgMult: 1.25,
      vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 6,
      sfxStart: 'chidori', sfxHit: 'chidori', arcColor: '#a855f7', manga: 'バリバリ!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_susanoo_slash',
    },
    adult_sasuke: {
      variant: 'shadow_hokage_blade', reachBonus: 34, hitHBonus: 16, spdMult: 1.22, dmgMult: 1.24,
      vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 2,
      sfxStart: 'slash', sfxHit: 'chidori', arcColor: '#6366f1', manga: 'ザンッ!!',
      extraHit: true, awkHook: 'awk_susanoo_slash',
    },
    edo_itachi: {
      variant: 'totsuka_susanoo', reachBonus: 36, hitHBonus: 16, spdMult: 1.14, dmgMult: 1.24,
      vfxSheet: 'impact_storm', vfxCell: 6, heavySheet: 'fire', heavyCell: 2,
      sfxStart: 'sharingan', sfxHit: 'slash', arcColor: '#f97316', manga: 'ズバァン!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_susanoo_slash',
    },
    valley_madara: {
      variant: 'majestic_attire_susanoo', reachBonus: 38, hitHBonus: 18, spdMult: 1.14, dmgMult: 1.28,
      vfxSheet: 'fire', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 3,
      sfxStart: 'sharingan', sfxHit: 'heavy', arcColor: '#3b82f6', manga: 'ドォォン!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_susanoo_slash',
    },
    dms_kakashi: {
      variant: 'kamui_susanoo_blade', reachBonus: 36, hitHBonus: 16, spdMult: 1.18, dmgMult: 1.25,
      vfxSheet: 'impact_storm', vfxCell: 2, heavySheet: 'impact_storm', heavyCell: 5,
      sfxStart: 'sharingan', sfxHit: 'chidori', arcColor: '#38bdf8', manga: 'シュバッ!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_kamui_warp',
    },
    war_obito: {
      variant: 'kamui_rinne_flame', reachBonus: 32, hitHBonus: 16, spdMult: 1.16, dmgMult: 1.24,
      vfxSheet: 'impact_storm', vfxCell: 2, heavySheet: 'impact_storm', heavyCell: 6,
      sfxStart: 'sharingan', sfxHit: 'fire', arcColor: '#a855f7', manga: 'ゴォォッ!!',
      extraHit: true, awkHook: 'awk_kamui_warp',
    },
    // 小李覺醒（景門朝孔雀炎拳）
    gate6_lee: {
      variant: 'morning_peacock_flurry', reachBonus: 20, hitHBonus: 12, spdMult: 1.24, dmgMult: 1.22,
      vfxSheet: 'gates_weapon', vfxCell: 0, heavySheet: 'gates_weapon', heavyCell: 3,
      sfxStart: 'gates_open', sfxHit: 'fire', arcColor: '#4ade80', manga: 'ボゴゴッ!!',
      extraHit: true, awkHook: 'awk_peacock_fists',
    },
    rocklee_kid: {
      variant: 'fifth_gate_lotus', reachBonus: 18, hitHBonus: 12, spdMult: 1.22, dmgMult: 1.20,
      vfxSheet: 'gates_weapon', vfxCell: 1, heavySheet: 'gates_weapon', heavyCell: 0,
      sfxStart: 'gates_open', sfxHit: 'heavy', arcColor: '#4ade80', manga: 'ビュン!!',
      extraHit: true, awkHook: 'awk_peacock_fists',
    },
    // 雛田＆少年雛田（柔步雙獅拳紫藍獅頭連咬）
    hinata: {
      variant: 'twin_lion_fists', reachBonus: 22, hitHBonus: 14, spdMult: 1.14, dmgMult: 1.20,
      vfxSheet: 'hyuga_shadow', vfxCell: 2, heavySheet: 'hyuga_shadow', heavyCell: 2,
      sfxStart: 'byakugan', sfxHit: 'gentle_fist', arcColor: '#c084fc', manga: 'ガブッ!!',
      extraHit: true, drainChakra: 24, awkHook: 'awk_twin_lions',
    },
    hinata_kid: {
      variant: 'byakugan_guardian_palms', reachBonus: 18, hitHBonus: 12, spdMult: 1.14, dmgMult: 1.18,
      vfxSheet: 'hyuga_shadow', vfxCell: 1, heavySheet: 'hyuga_shadow', heavyCell: 0,
      sfxStart: 'byakugan', sfxHit: 'gentle_fist', arcColor: '#c084fc', manga: 'パシパシッ!!',
      extraHit: true, drainChakra: 22, awkHook: 'awk_twin_lions',
    },
    // 牙＆少年牙（雙頭狼超高速雙旋衝）
    kiba: {
      variant: 'two_headed_wolf', reachBonus: 28, hitHBonus: 14, spdMult: 1.22, dmgMult: 1.22,
      vfxSheet: 'beast_bug', vfxCell: 2, heavySheet: 'beast_bug', heavyCell: 0,
      sfxStart: 'fang_drill', sfxHit: 'fang_drill', arcColor: '#ef4444', manga: 'ギュルルル!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_double_wolf',
    },
    kiba_kid: {
      variant: 'fang_wolf_frenzy', reachBonus: 24, hitHBonus: 12, spdMult: 1.20, dmgMult: 1.20,
      vfxSheet: 'beast_bug', vfxCell: 0, heavySheet: 'beast_bug', heavyCell: 2,
      sfxStart: 'fang_drill', sfxHit: 'fang_drill', arcColor: '#ef4444', manga: 'ギュルル!!',
      extraHit: true, awkHook: 'awk_double_wolf',
    },
    // 志乃＆少年志乃（全場蟲玉爆散）
    shino: {
      variant: 'insect_sphere_swarm', reachBonus: 28, hitHBonus: 16, spdMult: 1.08, dmgMult: 1.20,
      vfxSheet: 'beast_bug', vfxCell: 5, heavySheet: 'beast_bug', heavyCell: 4,
      sfxStart: 'bug_swarm', sfxHit: 'bug_swarm', arcColor: '#a855f7', manga: 'ブワァァッ!!',
      extraHit: true, drainChakra: 26, awkHook: 'awk_bug_nova',
    },
    shino_kid: {
      variant: 'kikaichu_hive_burst', reachBonus: 24, hitHBonus: 14, spdMult: 1.08, dmgMult: 1.18,
      vfxSheet: 'beast_bug', vfxCell: 5, heavySheet: 'beast_bug', heavyCell: 4,
      sfxStart: 'bug_swarm', sfxHit: 'bug_swarm', arcColor: '#a855f7', manga: 'ザワワ!!',
      extraHit: true, drainChakra: 22, awkHook: 'awk_bug_nova',
    },
    // 丁次＆少年丁次（蝶化查克拉雙翼衝撞）
    choji: {
      variant: 'butterfly_wing_charge', reachBonus: 32, hitHBonus: 18, spdMult: 1.16, dmgMult: 1.28,
      vfxSheet: 'beast_bug', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 3,
      sfxStart: 'boulder_roll', sfxHit: 'heavy', arcColor: '#f43f5e', manga: 'ズドォォン!!',
      guardBreakFinisher: true, awkHook: 'awk_butterfly_crush',
    },
    choji_kid: {
      variant: 'red_pill_butterfly', reachBonus: 28, hitHBonus: 16, spdMult: 1.16, dmgMult: 1.25,
      vfxSheet: 'beast_bug', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 3,
      sfxStart: 'boulder_roll', sfxHit: 'heavy', arcColor: '#f43f5e', manga: 'ドォォン!!',
      guardBreakFinisher: true, awkHook: 'awk_butterfly_crush',
    },
    // 鹿丸＆少年鹿丸（多方向影縫突刺）
    shikamaru: {
      variant: 'multi_shadow_stitch', reachBonus: 34, hitHBonus: 14, spdMult: 1.10, dmgMult: 1.18,
      vfxSheet: 'hyuga_shadow', vfxCell: 5, heavySheet: 'hyuga_shadow', heavyCell: 4,
      sfxStart: 'shadow_bind', sfxHit: 'shadow_bind', arcColor: '#38bdf8', manga: 'ズズズッ!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_shadow_trident',
    },
    shikamaru_kid: {
      variant: 'tactical_shadow_web', reachBonus: 28, hitHBonus: 12, spdMult: 1.10, dmgMult: 1.18,
      vfxSheet: 'hyuga_shadow', vfxCell: 4, heavySheet: 'hyuga_shadow', heavyCell: 5,
      sfxStart: 'shadow_bind', sfxHit: 'shadow_bind', arcColor: '#38bdf8', manga: 'ギギギ!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_shadow_trident',
    },
    // 我愛羅＆少年我愛羅（守鶴巨砂臂橫掃）
    gaara: {
      variant: 'shukaku_giant_sand_arm', reachBonus: 34, hitHBonus: 18, spdMult: 1.08, dmgMult: 1.24,
      vfxSheet: 'beast_bug', vfxCell: 7, heavySheet: 'beast_bug', heavyCell: 6,
      sfxStart: 'sand_wave', sfxHit: 'sand_wave', arcColor: '#f59e0b', manga: 'ザザァァン!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_shukaku_arm',
    },
    gaara_kid: {
      variant: 'partial_shukaku_claw', reachBonus: 30, hitHBonus: 16, spdMult: 1.10, dmgMult: 1.22,
      vfxSheet: 'beast_bug', vfxCell: 7, heavySheet: 'beast_bug', heavyCell: 7,
      sfxStart: 'sand_wave', sfxHit: 'bijuu_roar', arcColor: '#ef4444', manga: 'ガォッ!!',
      extraHit: true, guardBreakFinisher: true, awkHook: 'awk_shukaku_arm',
    },
    // 鬼鮫（鮫肌融合水牢撕咬）
    kisame: {
      variant: 'samehada_shark_fusion', reachBonus: 28, hitHBonus: 16, spdMult: 1.16, dmgMult: 1.24,
      vfxSheet: 'impact_storm', vfxCell: 4, heavySheet: 'impact_storm', heavyCell: 4,
      sfxStart: 'water', sfxHit: 'water', arcColor: '#0284c7', manga: 'ザバァァン!!',
      extraHit: true, drainChakra: 32, awkHook: 'awk_shark_bite',
    },
    // 蠍（百機操演齊射）
    sasori: {
      variant: 'hundred_puppets_barrage', reachBonus: 30, hitHBonus: 16, spdMult: 1.12, dmgMult: 1.22,
      vfxSheet: 'gates_weapon', vfxCell: 5, heavySheet: 'akatsuki', heavyCell: 7,
      sfxStart: 'kunai_ring', sfxHit: 'kunai_ring', arcColor: '#f43f5e', manga: 'ガキィン!!',
      extraHit: true, awkHook: 'awk_puppet_volley',
    },
    // 大野木（塵遁光束橫掃）
    onoki: {
      variant: 'particle_beam_sweep', reachBonus: 36, hitHBonus: 16, spdMult: 1.12, dmgMult: 1.25,
      vfxSheet: 'boruto', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 1,
      sfxStart: 'beam', sfxHit: 'shinra', arcColor: '#38bdf8', manga: 'ビィィン!!',
      guardBreakFinisher: true, awkHook: 'awk_particle_beam',
    },
    // 小櫻／綱手（百豪怪力碎地衝擊）
    sakura: {
      variant: 'byakugo_earth_shatter', reachBonus: 24, hitHBonus: 16, spdMult: 1.14, dmgMult: 1.26,
      vfxSheet: 'impact_storm', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 1,
      sfxStart: 'heavy', sfxHit: 'boulder_roll', arcColor: '#ec4899', manga: 'ドォォン!!',
      guardBreakFinisher: true, awkHook: 'awk_butterfly_crush',
    },
    tsunade: {
      variant: 'creation_rebirth_quake', reachBonus: 26, hitHBonus: 18, spdMult: 1.12, dmgMult: 1.28,
      vfxSheet: 'impact_storm', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 1,
      sfxStart: 'heavy', sfxHit: 'boulder_roll', arcColor: '#4ade80', manga: 'ズドォン!!',
      guardBreakFinisher: true, awkHook: 'awk_butterfly_crush',
    },
  };

  // Fallback Awakened Combo Mutation per 12 Archetypes (so ALL 80 characters mutate in Awakening!)
  const ARCHETYPE_AWAKENED_MUTATION = {
    fang_beast: { variant: 'awk_fang_frenzy', reachBonus: 24, hitHBonus: 12, spdMult: 1.18, dmgMult: 1.20, vfxSheet: 'beast_bug', vfxCell: 2, heavySheet: 'beast_bug', heavyCell: 0, sfxStart: 'fang_drill', sfxHit: 'fang_drill', arcColor: '#ef4444', manga: 'ギュルル!!', extraHit: true, awkHook: 'awk_double_wolf' },
    insect_trap: { variant: 'awk_insect_hive', reachBonus: 24, hitHBonus: 14, spdMult: 1.10, dmgMult: 1.18, vfxSheet: 'beast_bug', vfxCell: 5, heavySheet: 'beast_bug', heavyCell: 4, sfxStart: 'bug_swarm', sfxHit: 'bug_swarm', arcColor: '#a855f7', manga: 'ザワワ!!', extraHit: true, drainChakra: 22, awkHook: 'awk_bug_nova' },
    gentle_fist: { variant: 'awk_byakugan_128', reachBonus: 20, hitHBonus: 12, spdMult: 1.16, dmgMult: 1.20, vfxSheet: 'hyuga_shadow', vfxCell: 0, heavySheet: 'hyuga_shadow', heavyCell: 3, sfxStart: 'byakugan', sfxHit: 'gentle_fist', arcColor: '#bae6fd', manga: 'パシパシッ!!', extraHit: true, drainChakra: 24, awkHook: 'awk_twin_lions' },
    shadow_tactics: { variant: 'awk_shadow_web', reachBonus: 28, hitHBonus: 12, spdMult: 1.12, dmgMult: 1.18, vfxSheet: 'hyuga_shadow', vfxCell: 5, heavySheet: 'hyuga_shadow', heavyCell: 4, sfxStart: 'shadow_bind', sfxHit: 'shadow_bind', arcColor: '#38bdf8', manga: 'ズズズッ!!', extraHit: true, guardBreakFinisher: true, awkHook: 'awk_shadow_trident' },
    expansion_tank: { variant: 'awk_titan_crush', reachBonus: 26, hitHBonus: 16, spdMult: 1.12, dmgMult: 1.24, vfxSheet: 'impact_storm', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 1, sfxStart: 'boulder_roll', sfxHit: 'heavy', arcColor: '#f43f5e', manga: 'ズドォン!!', guardBreakFinisher: true, awkHook: 'awk_butterfly_crush' },
    mind_flower: { variant: 'awk_blossom_storm', reachBonus: 24, hitHBonus: 14, spdMult: 1.14, dmgMult: 1.18, vfxSheet: 'hyuga_shadow', vfxCell: 6, heavySheet: 'gates_weapon', heavyCell: 6, sfxStart: 'paper_bomb', sfxHit: 'paper_bomb', arcColor: '#f472b6', manga: 'パァァン!!', extraHit: true, awkHook: 'awk_bug_nova' },
    lotus_taijutsu: { variant: 'awk_gates_blitz', reachBonus: 20, hitHBonus: 12, spdMult: 1.22, dmgMult: 1.22, vfxSheet: 'gates_weapon', vfxCell: 0, heavySheet: 'gates_weapon', heavyCell: 3, sfxStart: 'gates_open', sfxHit: 'heavy', arcColor: '#4ade80', manga: 'ボゴゴッ!!', extraHit: true, awkHook: 'awk_peacock_fists' },
    weapon_master: { variant: 'awk_steel_tempest', reachBonus: 28, hitHBonus: 14, spdMult: 1.14, dmgMult: 1.20, vfxSheet: 'gates_weapon', vfxCell: 4, heavySheet: 'gates_weapon', heavyCell: 5, sfxStart: 'scroll_summon', sfxHit: 'kunai_ring', arcColor: '#fde047', manga: 'ガキィン!!', extraHit: true, awkHook: 'awk_puppet_volley' },
    sand_control: { variant: 'awk_element_surge', reachBonus: 30, hitHBonus: 16, spdMult: 1.10, dmgMult: 1.22, vfxSheet: 'beast_bug', vfxCell: 7, heavySheet: 'impact_storm', heavyCell: 3, sfxStart: 'sand_wave', sfxHit: 'sand_wave', arcColor: '#f59e0b', manga: 'ゴゴゴ!!', extraHit: true, guardBreakFinisher: true, awkHook: 'awk_shukaku_arm' },
    rasengan_brawler: { variant: 'awk_chakra_flurry', reachBonus: 26, hitHBonus: 14, spdMult: 1.18, dmgMult: 1.22, vfxSheet: 'hero', vfxCell: 0, heavySheet: 'energy', heavyCell: 1, sfxStart: 'rasengan', sfxHit: 'rasengan', arcColor: '#facc15', manga: 'ギュィン!!', extraHit: true, awkHook: 'awk_chakra_arm' },
    uchiha_blade: { variant: 'awk_susanoo_edge', reachBonus: 30, hitHBonus: 16, spdMult: 1.16, dmgMult: 1.22, vfxSheet: 'impact_storm', vfxCell: 5, heavySheet: 'impact_storm', heavyCell: 6, sfxStart: 'sharingan', sfxHit: 'chidori', arcColor: '#a855f7', manga: 'ズバァン!!', extraHit: true, guardBreakFinisher: true, awkHook: 'awk_susanoo_slash' },
    shinobi_ninjutsu: { variant: 'awk_god_repulse', reachBonus: 30, hitHBonus: 16, spdMult: 1.14, dmgMult: 1.24, vfxSheet: 'boruto', vfxCell: 3, heavySheet: 'impact_storm', heavyCell: 1, sfxStart: 'shinra', sfxHit: 'shinra', arcColor: '#e879f9', manga: 'ドォォン!!', extraHit: true, guardBreakFinisher: true, awkHook: 'awk_particle_beam' },
  };

  function getAwakenedMutation(activeId, archetypeId) {
    return AWAKENED_COMBO_MUTATIONS[activeId] || ARCHETYPE_AWAKENED_MUTATION[archetypeId] || ARCHETYPE_AWAKENED_MUTATION.shinobi_ninjutsu;
  }

  function getComboProfile(charId, awakened = false) {
    let id = charId;
    if (awakened && root && root.AWAKEN_SPRITE_MAP && root.AWAKEN_SPRITE_MAP[charId]) {
      id = root.AWAKEN_SPRITE_MAP[charId];
    }
    const tuning = CHAR_TUNING[id] || CHAR_TUNING[charId] || {
      arch: 'shinobi_ninjutsu', reach: 104, hitH: 82, spdM: 1.0,
      vfxSheet: 'impact_storm', vfxCell: 0, heavySheet: 'impact_storm', heavyCell: 3,
      sfxHit: 'hit', arcColor: '#38bdf8', hook: null,
    };
    const archetype = COMBO_ARCHETYPES[tuning.arch] || COMBO_ARCHETYPES.shinobi_ninjutsu;
    const awkMut = awakened ? getAwakenedMutation(id, archetype.id) : null;
    const row2 = getRow2Behavior(id, charId);
    const effReach = row2
      ? (row2.type === 'puppet_attack'
          ? Math.max(tuning.reach, row2.puppetRange || row2.reach || 170)
          : (row2.type === 'long_melee' ? Math.max(tuning.reach, row2.reach || tuning.reach) : tuning.reach))
      : tuning.reach;
    return {
      charId: id,
      archetypeId: archetype.id,
      archetype,
      tuning,
      row2,
      awakened: !!awakened,
      awakenMutation: awkMut,
      meleeReach: effReach + (awkMut ? awkMut.reachBonus : 0),
      meleeH: tuning.hitH + (awkMut ? awkMut.hitHBonus : 0),
      arcColor: (awkMut && awkMut.arcColor) || tuning.arcColor || archetype.arcColor,
      afterimageColor: (awkMut && awkMut.arcColor) || tuning.arcColor || archetype.afterimageColor,
      afterimageCount: archetype.afterimageCount + (awkMut ? 2 : 0),
      hook: (awkMut && awkMut.awkHook) || tuning.hook || null,
    };
  }

  const MOVE_REACH_RATIO = {
    atk1: 0.94, atk2: 1.00, atk3: 1.06, atk4: 1.22, fwdAtk: 1.26,
    upAtk: 1.02, upAtk2: 1.06, upAtk3: 1.16,
    downAtk: 1.10, downAtk2: 1.14, downAtk3: 1.24,
    airAtk: 0.98, airAtk2: 1.04, airAtk3: 1.14, airDownAtk: 1.16,
  };

  function getComboMoveSpec(f, moveState) {
    const norm = normalizeMoveState(moveState);
    const activeId = getActiveFormId(f);
    const awk = !!(f && f.awakened);
    const prof = getComboProfile(activeId, false);
    const awkMut = awk ? getAwakenedMutation(activeId, prof.archetypeId) : null;
    const base = prof.archetype.moves[norm] || prof.archetype.moves.atk1;
    const t = prof.tuning;

    const r2 = getRow2Behavior(activeId, f && f.def ? f.def.id : null);
    // Character-differentiated reach (76..185px) from CHAR_ROW2_BEHAVIOR + CHAR_TUNING + Awakened bonus
    const stateReachRatio = MOVE_REACH_RATIO[norm] || 1.0;
    let baseCharReach = t.reach;
    if (r2) {
      if (r2.type === 'puppet_attack') {
        baseCharReach = Math.max(t.reach, r2.puppetRange || r2.reach || 172);
      } else if (r2.type === 'chain_whip') {
        const isExtendedChain = (norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk' || norm === 'downAtk' || norm === 'downAtk2' || norm === 'downAtk3');
        baseCharReach = isExtendedChain
          ? Math.max(t.reach, r2.extReach || 148)
          : Math.min(Math.max(t.reach, r2.reach || 116), (r2.reach || 120) + 12);
      } else if (r2.type === 'long_melee' || r2.type === 'ranged_proj') {
        baseCharReach = Math.max(t.reach, r2.reach || t.reach);
      }
    }
    const finalReach = Math.round(baseCharReach * stateReachRatio + (awkMut ? awkMut.reachBonus : 0));
    const finalHitH = Math.round(Math.max(base.hitH, t.hitH) + (awkMut ? awkMut.hitHBonus : 0));

    // Speed & frame calculation (Awakened forms speed up dramatically!)
    const spdFactor = (t.spdM || 1.0) * (awkMut ? awkMut.spdMult : 1.0);
    const dur = Math.max(8, Math.round(base.dur / Math.min(1.36, Math.max(0.86, spdFactor))));
    const scaleFrame = (fr) => Math.max(2, Math.min(dur - 1, Math.round(fr * (dur / base.dur))));
    const hitFrames = base.hitFrames.map(scaleFrame);
    // Awakened multi-hit mutation: add an extra rapid hit on atk2/atk3/atk4/fwdAtk/upAtk2!
    if (awkMut && awkMut.extraHit && (norm === 'atk2' || norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk' || norm === 'upAtk2') && hitFrames.length < 3) {
      hitFrames.push(Math.max(2, hitFrames[hitFrames.length - 1] - 3));
    }
    const uniqueHitFrames = Array.from(new Set(hitFrames)).sort((a, b) => b - a);

    // VFX & SFX mutate visibly in Awakening; long_melee weapons get wider slash arcs
    const isHeavy = base.heavy || norm === 'atk4' || norm === 'upAtk3' || norm === 'downAtk3' || norm === 'airAtk3' || norm === 'airDownAtk';
    const vfxSheet = awkMut
      ? (isHeavy ? awkMut.heavySheet : awkMut.vfxSheet)
      : (isHeavy ? (t.heavySheet || base.vfx.sheet) : (t.vfxSheet || base.vfx.sheet));
    const vfxCell = awkMut
      ? (isHeavy ? awkMut.heavyCell : awkMut.vfxCell)
      : (isHeavy ? (t.heavyCell ?? base.vfx.cell) : (t.vfxCell ?? base.vfx.cell));
    const bladeArcMult = (r2 && (r2.type === 'long_melee' || r2.type === 'chain_whip' || r2.type === 'puppet_attack')) ? 1.12 : 1.0;
    const vfxSize = Math.round(Math.max(base.vfx.size, finalReach * (isHeavy ? 1.36 : 1.14)) * bladeArcMult * (awk ? 1.12 : 1.0));

    // Forward lunge & rush momentum scaling (roll_charge / beast_rush / long_melee / fwdAtk)
    let vxMult = (t.spdM || 1.0) * (awkMut ? awkMut.spdMult : 1.0);
    if (r2 && r2.rushBoost && (norm === 'fwdAtk' || norm === 'atk3' || norm === 'atk4')) {
      vxMult *= r2.rushBoost;
    } else if (r2 && r2.type === 'long_melee' && (norm === 'fwdAtk' || norm === 'atk3' || norm === 'atk4')) {
      vxMult *= 1.08;
    }
    const finalVx = +(Math.max(norm === 'fwdAtk' ? 15.2 : 0, base.vx * vxMult)).toFixed(2);

    // Universal directional J guarantees: upAtk launches + jump-cancel, downAtk sweeps/bounces
    const isUpLaunch = norm === 'upAtk' || norm === 'upAtk2' || norm === 'upAtk3';
    const finalVy = norm === 'upAtk' ? Math.min(base.vy, -8.8) : base.vy;
    const finalKbY = norm === 'upAtk'
      ? Math.min(base.kbY, -12.6)
      : (norm === 'downAtk' ? Math.min(base.kbY, -6.5) : (norm === 'downAtk3' ? Math.min(base.kbY, -11.4) : base.kbY));

    return {
      moveState: norm,
      archetypeId: prof.archetypeId,
      charId: activeId,
      row2Type: r2 ? r2.type : 'melee',
      row2Style: r2 ? r2.style : 'melee_brawl',
      isAwakenedMutated: awk,
      awakenVariantId: awkMut ? awkMut.variant : null,
      dur,
      hitFrame: uniqueHitFrames[0],
      hitFrames: uniqueHitFrames,
      vx: finalVx,
      vy: finalVy,
      rampage: base.rampage,
      reach: finalReach,
      hitH: finalHitH,
      dmg: Math.round(base.dmg * (awkMut ? awkMut.dmgMult : 1.0)),
      kbX: +(base.kbX * (awk ? 1.12 : 1.0)).toFixed(2),
      kbY: finalKbY,
      hitstun: base.hitstun + (awk ? 3 : 0),
      heavy: isHeavy,
      knockdown: base.knockdown,
      guardBreak: base.guardBreak || norm === 'downAtk' || norm === 'downAtk3' || !!(awkMut && awkMut.guardBreakFinisher && isHeavy),
      launch: base.launch || isUpLaunch,
      canJumpCancelOnHit: norm === 'upAtk' || norm === 'upAtk2',
      slam: base.slam || norm === 'downAtk3',
      invuln: (base.invuln || 0) + (awk && norm === 'fwdAtk' ? 4 : 0),
      drainChakra: (awkMut && awkMut.drainChakra) || base.drainChakra || (prof.hook === 'gentle_drain' ? 14 : 0),
      drainAwaken: (awkMut && awkMut.drainAwaken) || 0,
      superArmor: base.superArmor || (awk && hasAwakenSuperArmor(f)),
      vfx: {
        sheet: vfxSheet,
        cell: vfxCell,
        size: vfxSize,
        life: base.vfx.life + (awk ? 2 : 0),
        rot: base.vfx.rot,
        secondarySheet: base.vfx.secondarySheet || (awk ? 'impact_storm' : null),
        secondaryCell: base.vfx.secondaryCell ?? (awk ? 0 : null),
      },
      sfxStart: (awkMut && awkMut.sfxStart) || base.sfxStart,
      sfxHit: (awkMut && awkMut.sfxHit) || (isHeavy ? (t.sfxHit || base.sfxHit) : (base.sfxHit || t.sfxHit)),
      manga: (awkMut && isHeavy ? awkMut.manga : base.manga),
      hitCancelWindow: base.hitCancelWindow + (awk ? 2 : 0),
      dashCancelWindow: base.dashCancelWindow + (awk ? 2 : 0),
      inputBufferFrames: AWAKEN_RULES.inputBufferFrames,
      magnetRange: base.magnetRange + (awk ? 26 : 0),
      magnetPull: +(base.magnetPull + (awk ? 1.2 : 0)).toFixed(2),
      arcColor: (awkMut && awkMut.arcColor) || prof.arcColor,
      afterimageColor: (awkMut && awkMut.arcColor) || prof.afterimageColor,
      afterimageCount: prof.afterimageCount + (awk ? 2 : 0),
      leanAngle: base.leanAngle,
      squashX: base.squashX,
      squashY: base.squashY,
      hook: (awkMut && awkMut.awkHook) || prof.hook,
    };
  }

  // ============================================================================
  // SIGNATURE SPECIAL COMBO HOOKS (Base + Awakened Mutated Hooks, Zero Chinese!)
  // ============================================================================
  // Per-character Row-2 J attack physics hook (ranged_proj, puppet_attack, chain_whip, rush momentum, upAtk jump-cancel)
  function runRow2BehaviorHook(f, opp, norm, activeId, prof, helpers) {
    const r2 = getRow2Behavior(activeId, f && f.def ? f.def.id : null);
    const { playSfx, pushProj, spawnVfx, spawnPart, spawnManga, col } = helpers;
    const dir = f.facing || 1;
    const WW = helpers.WORLD_W || 1280;

    // 1. Universal directional J guarantees: upAtk opens jump-cancel air combo; fwdAtk & rushBoost keep lunge momentum
    if (norm === 'upAtk' || norm === 'upAtk2') {
      f.canJumpCancelOnHit = true;
    }
    if (norm === 'fwdAtk' || (r2 && r2.rushBoost && (norm === 'atk3' || norm === 'atk4'))) {
      f.moveDrag = Math.max(f.moveDrag || 0, (r2 && r2.rushBoost) ? 0.95 : 0.93);
      f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, (r2 && r2.rushBoost) ? 11 : 8);
    }

    if (!r2 || !r2.projKind || !Array.isArray(r2.projMoves) || !r2.projMoves.includes(norm)) {
      return false;
    }

    const isAir = norm === 'airAtk' || norm === 'airAtk2' || norm === 'airAtk3';
    const isFinisher = norm === 'atk4' || norm === 'fwdAtk';
    const kind = (isFinisher || norm === 'downAtk') && r2.projFinisherKind ? r2.projFinisherKind : r2.projKind;
    const pCol = r2.projColor || col;

    // 2. Ranged J projectile characters (Deidara, Tenten, Temari, Konan, Shino, Sai, Ino, Haku, Kaguya)
    if (r2.type === 'ranged_proj') {
      const spd = r2.projSpd || 14;
      const baseDmg = norm === 'atk4' ? 28 : (norm === 'fwdAtk' ? 24 : (norm === 'atk3' ? 22 : (norm === 'atk2' || isAir ? 18 : 16)));
      const count = (norm === 'atk4' && r2.projCount) ? Math.min(3, r2.projCount + 1) : ((norm === 'atk3' || norm === 'fwdAtk' || isAir) && r2.projCount ? r2.projCount : 1);
      const perDmg = Math.max(10, Math.round(baseDmg / (count > 1 ? (1 + (count - 1) * 0.45) : 1)));
      let vx = dir * spd;
      let vy = 0;
      if (isAir) {
        const dx = Math.max(70, Math.abs((opp ? opp.x : f.x + dir * 180) - f.x));
        const dy = ((opp ? opp.y : 472) - 46) - (f.y - 50);
        const ang = Math.atan2(Math.max(18, Math.min(240, dy)), dx);
        vx = dir * Math.max(spd * 0.78, Math.cos(ang) * spd);
        vy = Math.max(2.6, Math.min(spd * 0.55, Math.sin(ang) * spd));
      } else if (norm === 'upAtk') {
        vx = dir * (spd * 0.85);
        vy = -5.2;
      }
      const startY = norm === 'downAtk' ? (f.y - 28) : (f.y - 50);
      playSfx(r2.projSfx || 'kunai_ring');
      if (isFinisher || norm === 'atk3') {
        spawnManga(f.x + dir * 48, f.y - 90, r2.projManga || 'シュッ!', pCol, 20);
      }
      for (let i = 0; i < count; i++) {
        const k = i - (count - 1) * 0.5;
        pushProj({
          owner: f.slot, kind, charId: activeId, isBasicProj: true,
          x: f.x + dir * (40 + i * 8), y: startY + k * 12,
          vx, vy: vy + k * 0.95, dir, dirHint: dir,
          w: r2.projW || 40, h: r2.projH || 28,
          dmg: perDmg,
          kbX: norm === 'atk4' ? 9.5 : (norm === 'fwdAtk' ? 7.5 : 4.2),
          kbY: norm === 'upAtk' ? -8.5 : (norm === 'atk4' ? -5.5 : -2.2),
          hitstun: isFinisher ? 22 : 17,
          color: pCol, life: r2.projLife || 28,
          heavy: isFinisher,
          pierce: !!r2.projPierce,
          explodeRadius: (r2.projEx && (isFinisher || norm === 'atk3' || norm === 'atk1' || norm === 'atk2')) ? r2.projEx : 0,
          homing: r2.projHom || 0,
          drainChakra: r2.projDrain || 0,
        });
      }
      return true;
    }

    // 3. Puppet remote J characters (Kankuro, Sasori): 165-185px puppet slash + dart strikes
    if (r2.type === 'puppet_attack') {
      const pRange = r2.puppetRange || r2.reach || 172;
      const dist = isFinisher ? pRange : Math.round(pRange * 0.78);
      const px = Math.max(48, Math.min(WW - 48, f.x + dir * dist));
      const py = norm === 'upAtk' ? (f.y - 84) : (norm === 'downAtk' ? (f.y - 26) : (f.y - 48));
      playSfx(r2.projSfx || 'kunai_ring');
      spawnVfx('gates_weapon', 5, px, py, isFinisher ? 142 : 112, 11, { flipX: dir < 0 });
      spawnPart(px, py, 8, pCol, 5.5, 3.5, 0.04, 16);
      if (isFinisher || norm === 'atk3') {
        spawnManga(px, py - 46, r2.projManga || 'ガシャッ!', pCol, 22);
      }
      const firesDart = norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk' || isAir;
      pushProj({
        owner: f.slot, kind, charId: activeId, isBasicProj: true,
        x: firesDart ? (f.x + dir * Math.round(dist * 0.55)) : px,
        y: py,
        vx: firesDart ? dir * (r2.projSpd || 14.5) : dir * 3.0,
        vy: isAir ? 3.8 : (norm === 'upAtk' ? -3.5 : 0),
        dir, dirHint: dir,
        w: r2.projW || 78, h: r2.projH || 54,
        dmg: isFinisher ? 26 : 18,
        kbX: norm === 'atk4' ? 10.5 : (norm === 'fwdAtk' ? 8.0 : 4.5),
        kbY: norm === 'upAtk' ? -9.5 : (isFinisher ? -5.5 : -2.6),
        hitstun: isFinisher ? 24 : 18,
        color: pCol, life: firesDart ? (r2.projLife || 20) : 10,
        heavy: isFinisher, pierce: !firesDart || norm === 'atk4',
      });
      return true;
    }

    // 4. Chain / Sickle / Sand-Spear mid-long J characters (Hidan, Obito, War Obito, Kakuzu, Gaara, Gaara Kid)
    if (r2.type === 'chain_whip') {
      const extDist = Math.round((r2.extReach || 150) * (isFinisher ? 0.92 : 0.78));
      const exX = Math.max(48, Math.min(WW - 48, f.x + dir * extDist));
      const exY = norm === 'downAtk' ? (f.y - 28) : (f.y - 46);
      playSfx(r2.projSfx || 'slash');
      spawnPart(exX, exY, 10, pCol, 5.5, 4, 0.08, 18);
      if (isFinisher || norm === 'atk3') {
        spawnManga(exX, exY - 46, r2.projManga || 'ジャラッ!!', pCol, 22);
      }
      // Gentle chain/sand hook pull-in on atk3 / fwdAtk
      if ((norm === 'atk3' || norm === 'fwdAtk') && opp && Math.abs(opp.x - exX) < 105 && (opp.invuln || 0) <= 0 && opp.state !== 'guard') {
        opp.x += (f.x + dir * 92 - opp.x) * (r2.pullIn || 0.22);
      }
      pushProj({
        owner: f.slot, kind, charId: activeId, isBasicProj: true,
        x: exX, y: exY,
        vx: dir * (isFinisher ? (r2.projSpd || 14.5) * 0.55 : 4.2),
        vy: isAir ? 3.5 : 0,
        dir, dirHint: dir,
        w: r2.projW || 84, h: r2.projH || 50,
        dmg: isFinisher ? 26 : 20,
        kbX: norm === 'atk4' ? 10.0 : 5.2,
        kbY: norm === 'downAtk' ? -6.2 : -4.2,
        hitstun: isFinisher ? 24 : 20,
        color: pCol, life: r2.projLife || 18,
        heavy: isFinisher, pierce: true,
      });
      return true;
    }

    return false;
  }

  function executeSpecialComboHook(f, opp, moveState, helpers) {
    if (!f || !opp) return false;
    const norm = normalizeMoveState(moveState);
    const activeId = getActiveFormId(f);
    const prof = getComboProfile(activeId, !!f.awakened);
    const hook = prof.hook;

    const h = helpers || {};
    const battleObj = h.battle || (root && root.battle) || null;
    const sfxObj = h.sfx || (root && root.sfx) || null;
    const spawnVfx = h.spawnVfxBurst || (root && root.spawnVfxBurst) || (() => {});
    const spawnCrack = h.spawnGroundCrack || (root && root.spawnGroundCrack) || (() => {});
    const spawnPart = h.spawnParticles || (root && root.spawnParticles) || (() => {});
    const spawnManga = h.spawnMangaSfx || (root && root.spawnMangaSfx) || (() => {});
    const col = f.awakened ? (f.def.awakenColor || prof.arcColor) : (f.def.themeColor || prof.arcColor);
    const playSfx = (k) => { if (sfxObj && typeof sfxObj.play === 'function') sfxObj.play(k); };
    const pushProj = (p) => { if (battleObj && Array.isArray(battleObj.projectiles)) battleObj.projectiles.push(p); };

    const didRow2Proj = runRow2BehaviorHook(f, opp, norm, activeId, prof, {
      playSfx, pushProj, spawnVfx, spawnCrack, spawnPart, spawnManga, col,
      WORLD_W: h.WORLD_W || (root && root.WORLD_W) || 1280,
    });
    if (!hook) return didRow2Proj;

    // ==================== AWAKENED MUTATED COMBO HOOKS (#22) ====================
    if (f.awakened) {
      // A1. Night Guy (guy_gate8): fwdAtk blasts Evening Elephant Air Cannon, downAtk erupts Crimson Flame Quake!
      if (hook === 'awk_sekizo_flame') {
        if (norm === 'fwdAtk' || norm === 'atk4') {
          playSfx('gates_open');
          spawnVfx('gates_weapon', 3, f.x + f.facing * 72, f.y - 46, 178, 15, { flipX: f.facing < 0 });
          spawnManga(f.x + f.facing * 64, f.y - 96, 'ドォォン!!', '#ef4444', 26);
          pushProj({
            owner: f.slot, kind: 'sekizoCannon', charId: activeId,
            x: f.x + f.facing * 64, y: f.y - 46, vx: f.facing * 18.5, vy: 0,
            w: 92, h: 78, dmg: 44, kbX: 13.5, kbY: -6.5, hitstun: 28,
            color: '#dc2626', life: 24, pierce: true, heavy: true, vfxSheet: 'gates_weapon', vfxCell: 3,
          });
          return true;
        }
        if (norm === 'downAtk' || norm === 'downAtk3') {
          playSfx('explode');
          spawnCrack(f.x + f.facing * 68, f.y, 210, '#dc2626');
          spawnVfx('impact_storm', 3, f.x + f.facing * 68, f.y - 24, 185, 16);
          spawnManga(f.x + f.facing * 64, f.y - 96, 'ゴォォン!!', '#ef4444', 26);
          return true;
        }
      }

      // A2. Six-Tails Skeletal Naruto (sixtails_naruto): upAtk Black-Crimson Chakra Pillar, downAtk Bone-Tail Smash, atk3/4 Bone Rend!
      if (hook === 'awk_sixtails_beast') {
        if (norm === 'upAtk' || norm === 'upAtk3') {
          playSfx('bijuu_roar');
          const px = f.x + f.facing * 88;
          spawnVfx('gates_weapon', 3, px, f.y - 82, 175, 16);
          spawnManga(px, f.y - 110, 'ガォォン!!', '#dc2626', 26);
          pushProj({
            owner: f.slot, kind: 'pillar', charId: activeId,
            x: px, y: f.y - 84, vx: 0, vy: 0, w: 86, h: 190,
            dmg: 42, kbX: 6.5, kbY: -12.5, hitstun: 30,
            color: '#991b1b', life: 20, pierce: true, heavy: true, vfxSheet: 'gates_weapon', vfxCell: 3,
          });
          return true;
        }
        if (norm === 'downAtk' || norm === 'downAtk3') {
          playSfx('boulder_roll');
          spawnCrack(f.x + f.facing * 84, f.y, 210, '#dc2626');
          spawnVfx('impact_storm', 3, f.x + f.facing * 84, f.y - 24, 188, 16);
          spawnManga(f.x + f.facing * 80, f.y - 96, 'ズドォン!!', '#ef4444', 26);
          return true;
        }
        if (norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk') {
          playSfx('bijuu_roar');
          spawnVfx('beast_bug', 2, f.x + f.facing * 82, f.y - 46, 174, 15, { flipX: f.facing < 0 });
          spawnManga(f.x + f.facing * 76, f.y - 92, 'ガリィッ!!', '#ef4444', 24);
          return true;
        }
      }

      // A3. Baryon Mode Naruto (baryon): Every melee hit drains opponent's chakra AND awakening gauge!
      if (hook === 'awk_baryon_drain') {
        if (f.hitConnected) {
          opp.energy = Math.max(0, opp.energy - 24);
          if (typeof opp.awakenGauge === 'number') opp.awakenGauge = Math.max(0, opp.awakenGauge - 7);
          f.energy = Math.min(300, f.energy + 10);
        }
        if (norm === 'atk4' || norm === 'fwdAtk' || norm === 'upAtk3') {
          playSfx('heavy');
          spawnVfx('gates_weapon', 3, f.x + f.facing * 56, f.y - 48, 158, 14);
          spawnManga(f.x + f.facing * 56, f.y - 96, 'バキバキッ!!', '#ef4444', 24);
        }
        return true;
      }

      // A4. Kurama Cloak / KCM / Six Paths Naruto: Extended Chakra Arm Multi-Hit Sweep!
      if (hook === 'awk_chakra_arm' && (norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk' || norm === 'upAtk2')) {
        playSfx('rasengan');
        const ax = f.x + f.facing * 108;
        spawnVfx('hero', 0, ax, f.y - 46, 162, 14, { flipX: f.facing < 0 });
        spawnManga(ax, f.y - 94, 'ギュィン!!', col, 23);
        pushProj({
          owner: f.slot, kind: 'chakraArm', charId: activeId,
          x: ax, y: f.y - 46, vx: f.facing * 8.0, vy: 0,
          w: 96, h: 64, dmg: 32, kbX: 8.5, kbY: -5.5, hitstun: 26,
          color: col, life: 16, pierce: true, vfxSheet: 'hero', vfxCell: 0,
        });
        return true;
      }

      // A5. Susanoo / CM2 / Uchiha Masters: Giant Susanoo Sword Wave + Amaterasu on upAtk/downAtk!
      if (hook === 'awk_susanoo_slash') {
        if (norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk') {
          playSfx('slash');
          spawnVfx('impact_storm', 5, f.x + f.facing * 88, f.y - 50, 182, 15, { flipX: f.facing < 0 });
          spawnManga(f.x + f.facing * 84, f.y - 98, 'ズバァン!!', col, 25);
          pushProj({
            owner: f.slot, kind: 'susanooWave', charId: activeId,
            x: f.x + f.facing * 78, y: f.y - 50, vx: f.facing * 16.5, vy: 0,
            w: 78, h: 112, dmg: 38, kbX: 11.0, kbY: -5.0, hitstun: 26,
            color: col, life: 22, pierce: true, vfxSheet: 'impact_storm', vfxCell: 5,
          });
          return true;
        }
        if (norm === 'upAtk' || norm === 'downAtk' || norm === 'downAtk3') {
          playSfx('fire');
          const fx = Math.abs(opp.x - f.x) < 260 ? opp.x : f.x + f.facing * 115;
          spawnVfx('impact_storm', 6, fx, opp.y - 42, 152, 16);
          spawnManga(fx, opp.y - 92, 'ゴォォッ!!', '#dc2626', 23);
          pushProj({
            owner: f.slot, kind: 'amaterasu', charId: activeId,
            x: fx, y: opp.y - 42, vx: 0, vy: 0, w: 86, h: 92,
            dmg: 32, kbX: 4.0, kbY: -5.5, hitstun: 26,
            color: '#dc2626', life: 24, pierce: true, burn: 90, vfxSheet: 'impact_storm', vfxCell: 6,
          });
          return true;
        }
      }

      // A6. DMS Kakashi / White Mask Obito: Kamui Spatial Distortion Warp Strike!
      if (hook === 'awk_kamui_warp' && (norm === 'atk4' || norm === 'fwdAtk' || norm === 'downAtk3')) {
        playSfx('sharingan');
        const kx = Math.abs(opp.x - f.x) < 280 ? opp.x : f.x + f.facing * 125;
        spawnVfx('impact_storm', 2, kx, opp.y - 48, 164, 16);
        spawnManga(kx, opp.y - 96, 'グニャッ!!', col, 24);
        pushProj({
          owner: f.slot, kind: 'aoe', charId: activeId,
          x: kx, y: opp.y - 48, vx: 0, vy: 0, w: 102, h: 102,
          dmg: 36, kbX: 8.0, kbY: -6.5, hitstun: 28,
          color: col, life: 16, pierce: true, vfxSheet: 'impact_storm', vfxCell: 2,
        });
        return true;
      }

      // A7. Gate 6 Lee / Kid Lee: Morning Peacock Blazing Fire-Air Punches!
      if (hook === 'awk_peacock_fists' && (norm === 'atk3' || norm === 'atk4' || norm === 'upAtk2' || norm === 'upAtk3')) {
        playSfx('gates_open');
        spawnVfx('gates_weapon', 3, f.x + f.facing * 56, f.y - 48, 152, 13);
        spawnManga(f.x + f.facing * 52, f.y - 94, 'ボゴゴッ!!', '#fb923c', 23);
        for (let i = -1; i <= 1; i++) {
          pushProj({
            owner: f.slot, kind: 'fireball', charId: activeId,
            x: f.x + f.facing * 42, y: f.y - 48 + i * 14, vx: f.facing * 14.5, vy: i * 1.4,
            w: 44, h: 38, dmg: 18, kbX: 5.5, kbY: -3.5, hitstun: 20,
            color: '#fb923c', life: 22, vfxSheet: 'gates_weapon', vfxCell: 3,
          });
        }
        return true;
      }

      // A8. Hinata / Neji Awakened: Twin Lion Fists Chakra Bite + Air Palm!
      if (hook === 'awk_twin_lions') {
        if (f.hitConnected && opp.energy > 0) {
          const stolen = Math.min(opp.energy, 24);
          opp.energy -= stolen;
          f.energy = Math.min(300, f.energy + stolen * 0.75);
        }
        if (norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk') {
          playSfx('byakugan');
          spawnVfx('hyuga_shadow', 2, f.x + f.facing * 68, f.y - 46, 166, 15, { flipX: f.facing < 0 });
          spawnManga(f.x + f.facing * 66, f.y - 94, 'ガブッ!!', '#c084fc', 24);
          pushProj({
            owner: f.slot, kind: 'lionFist', charId: activeId,
            x: f.x + f.facing * 56, y: f.y - 46, vx: f.facing * 13.5, vy: 0,
            w: 76, h: 62, dmg: 30, kbX: 8.5, kbY: -4.5, hitstun: 24,
            color: '#c084fc', life: 18, pierce: true, drainChakra: 26, vfxSheet: 'hyuga_shadow', vfxCell: 2,
          });
          return true;
        }
      }

      // A9. Kiba / Kid Kiba Awakened: Double-Headed Wolf Crimson Fang Drill!
      if (hook === 'awk_double_wolf' && (norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk')) {
        playSfx('fang_drill');
        spawnVfx('beast_bug', 2, f.x + f.facing * 64, f.y - 44, 174, 15, { flipX: f.facing < 0 });
        spawnManga(f.x + f.facing * 60, f.y - 94, 'ギュルルル!!', '#ef4444', 25);
        pushProj({
          owner: f.slot, kind: 'fangDrill', charId: activeId,
          x: f.x + f.facing * 52, y: f.y - 42, vx: f.facing * 17.5, vy: 0,
          w: 96, h: 64, dmg: 38, kbX: 11.5, kbY: -6.0, hitstun: 26,
          color: '#ef4444', life: 24, pierce: true, vfxSheet: 'beast_bug', vfxCell: 2,
        });
        return true;
      }

      // A10. Shino / Ino / Konan / Deidara Awakened: Full-Field Bug Sphere / Blossom Bomb Detonation!
      if (hook === 'awk_bug_nova' && (norm === 'atk3' || norm === 'atk4' || norm === 'downAtk' || norm === 'downAtk3')) {
        playSfx(prof.archetypeId === 'insect_trap' ? 'bug_swarm' : 'paper_bomb');
        const tx = Math.abs(opp.x - f.x) < 320 ? opp.x : f.x + f.facing * 150;
        const sh = prof.archetypeId === 'insect_trap' ? 'beast_bug' : 'hyuga_shadow';
        const ce = prof.archetypeId === 'insect_trap' ? 5 : 6;
        spawnVfx(sh, ce, tx, opp.y - 44, 168, 16);
        spawnManga(tx, opp.y - 94, prof.archetypeId === 'insect_trap' ? 'ブワァァッ!!' : 'パァァン!!', col, 24);
        pushProj({
          owner: f.slot, kind: 'bugSwarm', charId: activeId,
          x: tx, y: opp.y - 44, vx: 0, vy: 0, w: 112, h: 102,
          dmg: 34, kbX: 6.5, kbY: -6.5, hitstun: 26,
          color: col, life: 22, pierce: true, drainChakra: 28, vfxSheet: sh, vfxCell: ce,
        });
        return true;
      }

      // A11. Choji / Sakura / Tsunade Awakened: Butterfly Wing Charge / Byakugo Quake!
      if (hook === 'awk_butterfly_crush' && (norm === 'atk3' || norm === 'atk4' || norm === 'downAtk3' || norm === 'fwdAtk')) {
        playSfx('boulder_roll');
        spawnCrack(f.x + f.facing * 78, f.y, 225, col);
        spawnVfx('beast_bug', 3, f.x + f.facing * 74, f.y - 40, 186, 16);
        spawnManga(f.x + f.facing * 74, f.y - 98, 'ズドォォン!!', '#fde047', 26);
        return true;
      }

      // A12. Shikamaru Awakened: Multi-Directional Shadow Stitching Spikes!
      if (hook === 'awk_shadow_trident' && (norm === 'atk4' || norm === 'downAtk' || norm === 'downAtk2' || norm === 'downAtk3')) {
        playSfx('shadow_bind');
        for (let i = 0; i < 3; i++) {
          const sx = f.x + f.facing * (76 + i * 54);
          spawnVfx('hyuga_shadow', 5, sx, f.y - 32, 138, 14, { flipX: f.facing < 0 });
          pushProj({
            owner: f.slot, kind: 'groundTrail', charId: activeId,
            fromX: f.x, x: sx, y: f.y - 34, vx: 0, vy: 0, w: 72, h: 84,
            dmg: 22, kbX: 2.5, kbY: -5.5, hitstun: 30,
            color: '#4c1d95', life: 18, pierce: true, freeze: 36, guardBreak: true, vfxSheet: 'hyuga_shadow', vfxCell: 5,
          });
        }
        spawnManga(f.x + f.facing * 120, f.y - 92, 'ズズズッ!!', '#a78bfa', 24);
        return true;
      }

      // A13. Gaara / Hashirama Awakened: Shukaku Giant Sand Arm / Wood Dragon Sweep!
      if (hook === 'awk_shukaku_arm' && (norm === 'atk2' || norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk')) {
        playSfx('sand_wave');
        const gx = f.x + f.facing * 145;
        spawnVfx('beast_bug', 7, gx, f.y - 46, 184, 15, { flipX: f.facing < 0 });
        spawnManga(gx, f.y - 96, 'ザザァァン!!', col, 24);
        pushProj({
          owner: f.slot, kind: 'sandClaw', charId: activeId,
          x: gx, y: f.y - 46, vx: f.facing * 6.5, vy: 0,
          w: 118, h: 86, dmg: 32, kbX: 9.5, kbY: -6.0, hitstun: 26,
          color: col, life: 16, pierce: true, guardBreak: norm === 'atk4', vfxSheet: 'beast_bug', vfxCell: 7,
        });
        return true;
      }

      // A14. Kisame Awakened: Samehada Shark Fusion Water Bite!
      if (hook === 'awk_shark_bite' && (norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk')) {
        playSfx('water');
        spawnVfx('impact_storm', 4, f.x + f.facing * 78, f.y - 46, 178, 15, { flipX: f.facing < 0 });
        spawnManga(f.x + f.facing * 76, f.y - 94, 'ザバァァン!!', '#38bdf8', 25);
        pushProj({
          owner: f.slot, kind: 'waterdragon', charId: activeId,
          x: f.x + f.facing * 64, y: f.y - 46, vx: f.facing * 14.5, vy: 0,
          w: 102, h: 74, dmg: 36, kbX: 10.0, kbY: -5.5, hitstun: 26,
          color: '#0284c7', life: 22, pierce: true, drainChakra: 34, vfxSheet: 'impact_storm', vfxCell: 4,
        });
        return true;
      }

      // A15. Sasori / Tenten / Weapon Masters Awakened: Hundred Puppets / Twin Dragons Steel Barrage!
      if (hook === 'awk_puppet_volley' && (norm === 'atk2' || norm === 'atk3' || norm === 'atk4' || norm === 'airAtk2')) {
        playSfx('scroll_summon');
        spawnVfx('gates_weapon', 5, f.x + f.facing * 52, f.y - 48, 146, 13, { flipX: f.facing < 0 });
        for (let i = 0; i < 4; i++) {
          pushProj({
            owner: f.slot, kind: 'kunai', charId: activeId,
            x: f.x + f.facing * (36 + i * 12), y: f.y - 62 + i * 12,
            vx: f.facing * (16.5 + i * 0.9), vy: (i - 1.5) * 0.8,
            w: 36, h: 14, dmg: 18, kbX: 4.5, kbY: -2.2, hitstun: 18,
            color: col, life: 36,
          });
        }
        return true;
      }

      // A16. Onoki / Pain / Isshiki / Juubidara / Juubito Awakened: Atomic Particle Beam / Gravity Repulsion!
      if (hook === 'awk_particle_beam' && (norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk' || norm === 'downAtk3')) {
        playSfx('shinra');
        spawnVfx('boruto', 3, f.x + f.facing * 92, f.y - 48, 178, 15, { flipX: f.facing < 0 });
        spawnManga(f.x + f.facing * 88, f.y - 96, 'ビィィン!!', col, 25);
        pushProj({
          owner: f.slot, kind: 'cube', charId: activeId,
          x: f.x + f.facing * 84, y: f.y - 48, vx: f.facing * 15.5, vy: 0,
          w: 96, h: 78, dmg: 38, kbX: 11.5, kbY: -6.0, hitstun: 28,
          color: col, life: 22, pierce: true, guardBreak: true, vfxSheet: 'boruto', vfxCell: 3,
        });
        return true;
      }
    }

    // ==================== BASE FORM SPECIAL COMBO HOOKS ====================
    // 1. Kiba / Kiba Kid: atk4 / fwdAtk summons Akamaru Twin Fang Spiral Rush!
    if (hook === 'akamaru_rush' && (norm === 'atk4' || norm === 'fwdAtk')) {
      playSfx('fang_drill');
      spawnVfx('beast_bug', 0, f.x + f.facing * 52, f.y - 44, 145, 14, { flipX: f.facing < 0 });
      spawnManga(f.x + f.facing * 50, f.y - 90, 'ギュルル!!', '#fb923c', 22);
      pushProj({
        owner: f.slot, kind: 'fangDrill', charId: activeId,
        x: f.x + f.facing * 44, y: f.y - 40, vx: f.facing * 15.5, vy: 0,
        w: 68, h: 48, dmg: 32, kbX: 8.5, kbY: -5.2, hitstun: 24,
        color: '#fb923c', life: 22, pierce: true, vfxSheet: 'beast_bug', vfxCell: 0,
      });
      return true;
    }

    // 2. Shino / Shino Kid / Kabuto: downAtk / downAtk3 plants Kikaichu insect burst draining chakra!
    if (hook === 'kikaichu_trap' && (norm === 'downAtk' || norm === 'downAtk3' || norm === 'atk4')) {
      playSfx('bug_swarm');
      const tx = Math.abs(opp.x - f.x) < 260 ? opp.x : f.x + f.facing * 135;
      spawnVfx('beast_bug', 4, tx, opp.y - 36, 130, 16);
      spawnPart(tx, opp.y - 34, 14, '#7c3aed', 4.5, 4, -0.04, 24);
      spawnManga(tx, opp.y - 84, 'ザワワ!!', '#a855f7', 20);
      pushProj({
        owner: f.slot, kind: 'bugSwarm', charId: activeId,
        x: tx, y: opp.y - 34, vx: f.facing * 2.5, vy: 0,
        w: 76, h: 68, dmg: 26, kbX: 3.5, kbY: -3.5, hitstun: 22,
        color: '#7c3aed', life: 26, pierce: true, drainChakra: 24,
        vfxSheet: 'beast_bug', vfxCell: 4,
      });
      return true;
    }

    // 3. Shikamaru / Shikamaru Kid / Orochimaru / Yamato: downAtk / downAtk2 / downAtk3 extends Shadow Spike!
    if (hook === 'shadow_spike' && (norm === 'downAtk' || norm === 'downAtk2' || norm === 'downAtk3')) {
      playSfx('shadow_bind');
      const sx = f.x + f.facing * 112;
      spawnVfx('hyuga_shadow', 4, sx, f.y - 26, 148, 14, { flipX: f.facing < 0 });
      spawnCrack(sx, f.y, 120, '#6366f1');
      spawnManga(sx, f.y - 76, 'ズズッ!!', '#a78bfa', 22);
      pushProj({
        owner: f.slot, kind: 'groundTrail', charId: activeId,
        fromX: f.x, x: sx, y: f.y - 30, vx: f.facing * 3.5, vy: 0,
        w: 96, h: 68, dmg: 28, kbX: 2.0, kbY: -4.2, hitstun: 28,
        color: '#4c1d95', life: 18, pierce: true, freeze: norm === 'downAtk3' ? 42 : 20,
        guardBreak: true, vfxSheet: 'hyuga_shadow', vfxCell: 4,
      });
      return true;
    }

    // 4. Rock Lee / Kid Lee / Guy / Kimimaro: upAtk / upAtk2 / upAtk3 ultra-fast aerial Lotus flurry!
    if (hook === 'lotus_juggle' && (norm === 'upAtk' || norm === 'upAtk2' || norm === 'upAtk3')) {
      playSfx('gates_open');
      f.vy = Math.min(f.vy, norm === 'upAtk3' ? -7.2 : -9.4);
      f.vx = f.facing * (norm === 'upAtk3' ? 8.5 : 6.4);
      spawnVfx('gates_weapon', norm === 'upAtk3' ? 0 : 1, f.x + f.facing * 32, f.y - 54, 134, 13);
      spawnPart(f.x, f.y - 40, 10, col, 6.0, 4, -0.06, 18);
      spawnManga(f.x + f.facing * 26, f.y - 96, norm === 'upAtk3' ? 'ドォォン!!' : 'ビュン!!', col, 22);
      return true;
    }

    // 5. Tenten / Kid Tenten / Temari / Kankuro / Sasori / Haku / Sai / Hidan: combo launches kunai/steel projectiles!
    if (!didRow2Proj && hook === 'kunai_barrage' && (norm === 'atk2' || norm === 'atk3' || norm === 'atk4' || norm === 'airAtk2')) {
      playSfx('kunai_ring');
      const count = norm === 'atk4' ? 3 : 2;
      spawnVfx('gates_weapon', 5, f.x + f.facing * 42, f.y - 48, 112, 11, { flipX: f.facing < 0 });
      for (let i = 0; i < count; i++) {
        pushProj({
          owner: f.slot, kind: 'kunai', charId: activeId,
          x: f.x + f.facing * (34 + i * 10), y: f.y - 52 + (i - (count - 1) * 0.5) * 14,
          vx: f.facing * (15.0 + i * 1.1), vy: (i - (count - 1) * 0.5) * 0.9,
          w: 32, h: 12, dmg: 16, kbX: 3.5, kbY: -1.8, hitstun: 16,
          color: col, life: 34,
        });
      }
      return true;
    }

    // 6. Gaara / Kid Gaara: atk3 / atk4 / fwdAtk extends golden Sand Hand claw & pulls opponent into range!
    if (!didRow2Proj && hook === 'sand_grab' && (norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk' || norm === 'downAtk2')) {
      playSfx('sand_wave');
      const reachX = f.x + f.facing * 124;
      spawnVfx('beast_bug', 7, reachX, f.y - 44, 152, 14, { flipX: f.facing < 0 });
      spawnPart(reachX, f.y - 40, 12, '#f59e0b', 5.0, 5, 0.22, 22);
      spawnManga(reachX, f.y - 90, 'ザザッ!!', '#fbbf24', 22);
      if (Math.abs(opp.x - reachX) < 95 && opp.invuln <= 0 && opp.state !== 'guard') {
        opp.x += (f.x + f.facing * 92 - opp.x) * 0.28;
      }
      pushProj({
        owner: f.slot, kind: 'sandClaw', charId: activeId,
        x: reachX, y: f.y - 44, vx: f.facing * 4.5, vy: 0,
        w: 88, h: 74, dmg: 24, kbX: 5.5, kbY: -4.8, hitstun: 24,
        color: '#d97706', life: 14, pierce: true, vfxSheet: 'beast_bug', vfxCell: 7,
      });
      return true;
    }

    // 7. Neji / Kid Neji / Hinata / Kid Hinata / Kisame / Kaguya: Gentle Fist Tenketsu chakra drain + trigram pulse!
    if (hook === 'gentle_drain') {
      if (f.hitConnected && opp.energy > 0) {
        const drain = norm === 'atk4' || norm === 'downAtk3' ? 24 : 12;
        const stolen = Math.min(opp.energy, drain);
        opp.energy -= stolen;
        f.energy = Math.min(300, f.energy + stolen * 0.7);
      }
      if (norm === 'atk4' || norm === 'downAtk3') {
        playSfx('byakugan');
        spawnVfx('hyuga_shadow', 0, f.x + f.facing * 46, f.y - 46, 156, 15);
        spawnManga(f.x + f.facing * 48, f.y - 92, 'パシッ!!', '#38bdf8', 22);
      }
      return true;
    }

    // 8. Choji / Kid Choji / Sakura / Tsunade / Hashirama: Expansion / Monster Strength ground-shatter shockwave!
    if (hook === 'expansion_slam' && (norm === 'atk4' || norm === 'downAtk3' || norm === 'airDownAtk')) {
      playSfx('boulder_roll');
      spawnCrack(f.x + f.facing * 64, f.y, 185, col);
      spawnVfx('impact_storm', 3, f.x + f.facing * 64, f.y - 26, 175, 16);
      spawnManga(f.x + f.facing * 64, f.y - 96, 'ズドォン!!', '#fde047', 26);
      return true;
    }

    // 9. Ino / Kid Ino / Konan / Deidara / Kid Sakura: Explosive flower/paper-bomb petal burst!
    if (!didRow2Proj && hook === 'flower_burst' && (norm === 'atk4' || norm === 'downAtk2' || norm === 'upAtk3')) {
      playSfx('paper_bomb');
      const bx = f.x + f.facing * 76;
      spawnVfx('hyuga_shadow', 7, bx, f.y - 48, 138, 14);
      spawnManga(bx, f.y - 90, 'パァン!!', '#f472b6', 22);
      pushProj({
        owner: f.slot, kind: 'paper', charId: activeId,
        x: bx, y: f.y - 48, vx: f.facing * 9.5, vy: -0.8,
        w: 44, h: 36, dmg: 22, kbX: 6.0, kbY: -4.5, hitstun: 22,
        color: col, life: 24, explodeRadius: 72, vfxSheet: 'hyuga_shadow', vfxCell: 7,
      });
      return true;
    }

    // 10. Six-Tails / Kurama Cloak fallback
    if (hook === 'sixtails_rend' && (norm === 'atk3' || norm === 'atk4' || norm === 'fwdAtk')) {
      playSfx('bijuu_roar');
      spawnVfx('gates_weapon', 3, f.x + f.facing * 64, f.y - 46, 165, 15, { flipX: f.facing < 0 });
      spawnPart(f.x + f.facing * 62, f.y - 44, 14, '#dc2626', 7.0, 5, 0.08, 22);
      spawnManga(f.x + f.facing * 58, f.y - 96, 'ガォォン!!', '#ef4444', 25);
      return true;
    }

    // 11. Chidori / Lightning Blade / White Fang / Kusanagi users
    if (hook === 'chidori_arc' && (norm === 'atk4' || norm === 'fwdAtk')) {
      playSfx('chidori');
      spawnVfx('impact_storm', 5, f.x + f.facing * 68, f.y - 48, 158, 14, { flipX: f.facing < 0 });
      spawnManga(f.x + f.facing * 64, f.y - 92, 'バリバリ!!', '#38bdf8', 23);
      return true;
    }

    // 12. Katon / Uchiha flame users
    if (hook === 'katon_spark' && (norm === 'atk4' || norm === 'downAtk3')) {
      playSfx('fire');
      spawnVfx('impact_storm', 6, f.x + f.facing * 62, f.y - 46, 152, 15);
      spawnManga(f.x + f.facing * 58, f.y - 92, 'ゴォォッ!!', '#fb923c', 23);
      return true;
    }

    // 13. Naruto / Minato / Boruto / Ashura
    if (hook === 'clone_pop' && (norm === 'atk4' || norm === 'upAtk3')) {
      playSfx('rasengan');
      spawnVfx('energy', 0, f.x + f.facing * 56, f.y - 50, 146, 14);
      spawnManga(f.x + f.facing * 52, f.y - 94, 'ギュィン!!', '#38bdf8', 22);
      return true;
    }

    // 14. Water blade users
    if (hook === 'water_wave' && (norm === 'atk4' || norm === 'fwdAtk')) {
      playSfx('water');
      spawnVfx('impact_storm', 4, f.x + f.facing * 68, f.y - 44, 156, 14, { flipX: f.facing < 0 });
      spawnManga(f.x + f.facing * 64, f.y - 90, 'ザバァッ!!', '#38bdf8', 22);
      return true;
    }

    // 15. Pain / Nagato / Juubidara / Juubito / Isshiki / Toneri / Onoki
    if (hook === 'shinra_push' && (norm === 'atk4' || norm === 'downAtk3')) {
      playSfx('shinra');
      spawnVfx('impact_storm', 1, f.x + f.facing * 54, f.y - 48, 168, 14);
      spawnManga(f.x + f.facing * 54, f.y - 96, 'ドォォン!!', '#c084fc', 25);
      return true;
    }

    return didRow2Proj;
  }

  // Helper to compute subtle BvN / Little Fighter magnetic approach impulse toward opponent
  function computeMagnetBoost(f, opp, moveSpec) {
    if (!f || !opp || !moveSpec) return 0;
    const dist = Math.abs(opp.x - f.x);
    if (dist > 36 && dist < (moveSpec.magnetRange || 150)) {
      return Math.min(moveSpec.magnetPull || 4.5, (dist - 36) * 0.055);
    }
    return 0;
  }

  const api = {
    AWAKEN_RULES,
    COMBO_ARCHETYPES,
    CHAR_TUNING,
    CHAR_ROW2_BEHAVIOR,
    getRow2Behavior,
    AWAKENED_COMBO_MUTATIONS,
    ARCHETYPE_AWAKENED_MUTATION,
    getActiveFormId,
    getAwakenedMutation,
    hasAwakenSuperArmor,
    getComboProfile,
    getComboMoveSpec,
    executeSpecialComboHook,
    computeMagnetBoost,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.COMBO_PROFILES_MODULE = api;
    root.COMBO_ARCHETYPES = COMBO_ARCHETYPES;
    root.CHAR_ROW2_BEHAVIOR = CHAR_ROW2_BEHAVIOR;
    root.getRow2Behavior = getRow2Behavior;
    root.AWAKEN_RULES = AWAKEN_RULES;
    root.AWAKENED_COMBO_MUTATIONS = AWAKENED_COMBO_MUTATIONS;
    root.getComboProfile = getComboProfile;
    root.getComboMoveSpec = getComboMoveSpec;
    root.executeSpecialComboHook = executeSpecialComboHook;
    root.hasAwakenSuperArmor = hasAwakenSuperArmor;
    root.computeMagnetBoost = computeMagnetBoost;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
