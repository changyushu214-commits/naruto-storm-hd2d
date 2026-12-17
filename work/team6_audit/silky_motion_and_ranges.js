/**
 * Naruto Storm HD-2D — Super-Silky Motion Physics, Weapon Arcs & Differentiated Range System
 * Module: silky_motion_and_ranges.js (Team 6: audit-feel-team)
 *
 * Drop-in, zero-dependency, 60fps-optimized combat feel & attack-range upgrade module.
 * Works seamlessly in Browser (window.SILKY_MOTION_MODULE + global helpers) and Node.js (module.exports).
 *
 * Core Features:
 *  1. CHAR_RANGE_TABLE: 80 playable characters + 16 awakened forms (96 entries) with distinct
 *     meleeReach (72px..165px), meleeH, arcStyle, specialRange (tight/mid/wide),
 *     ultRange (precision/beam/cataclysm + telegraphFrames), and sfxSig.
 *  2. 8-Frame Edge-Triggered Input Buffer + Coyote Time + Hit-Cancel / Dash-Cancel / Jump-Cancel / Super-Cancel.
 *  3. Spring-Damped Squash & Stretch (visSx/visSy), Forward Lean (visRot), Anticipation & Follow-Through Arcs.
 *  4. Cached Offscreen-Tinted Multi-Layer Afterimages (zero ctx.filter per-frame overhead, 60fps locked).
 *  5. Hitbox-Exact HD-2D Weapon / Fist / Jutsu Slash Arcs (drawWeaponArcs) matching actual meleeReach 1:1.
 *  6. HD-2D Danger Telegraph Warning System (drawTelegraphs) for wide/cataclysm moves (ZERO Chinese text!).
 *  7. Awakening Sprite Swap Helpers (getActiveSpriteId, shouldSuppressAwakenColorFilter).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.SILKY_MOTION_MODULE = api;
    // Expose key helpers directly if not already defined
    Object.keys(api).forEach((k) => {
      if (root[k] === undefined) root[k] = api[k];
    });
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  // =========================================================================
  // 1. CONSTANTS & MOVE-STATE MULTIPLIERS
  // =========================================================================
  const INPUT_BUFFER_FRAMES = 8;
  const COYOTE_FRAMES = 5;
  const MAX_AFTERIMAGES = 7;
  const MAX_WEAPON_ARCS = 14;
  const MAX_TELEGRAPHS = 16;

  // Compact helper to construct strongly-typed range entries
  function R(
    meleeReach, meleeH, arcStyle, arcColor, arcCore,
    specCls, specW, specH, specSpd, specTele,
    ultCls, ultRad, ultW, ultH, ultTele, ultTeleStyle,
    sfxMelee, sfxSpec, sfxUlt, awakenBonus
  ) {
    const tier = meleeReach <= 92 ? 'short' : (meleeReach <= 126 ? 'mid' : 'long');
    return {
      tier,
      meleeReach,
      meleeH,
      awakenReachBonus: awakenBonus || 12,
      arcStyle,
      arcColor,
      arcCore,
      specialRange: {
        cls: specCls,       // 'tight' | 'mid' | 'wide'
        wMult: specW,
        hMult: specH,
        spdMult: specSpd,
        telegraphFrames: specTele
      },
      ultRange: {
        cls: ultCls,        // 'precision' | 'beam' | 'cataclysm'
        radius: ultRad,
        wMult: ultW,
        hMult: ultH,
        telegraphFrames: ultTele,
        telegraphStyle: ultTeleStyle // 'none' | 'beamLane' | 'circle' | 'skyDrop' | 'shockwave'
      },
      sfxSig: {
        melee: sfxMelee,
        spec: sfxSpec,
        ult: sfxUlt
      }
    };
  }

  // =========================================================================
  // 2. FULL 96-CHARACTER DIFFERENTIATED ATTACK RANGE MATRIX
  //    (80 Playable Characters + 16 Awakened Forms)
  // =========================================================================
  const CHAR_RANGE_TABLE = {
    // -----------------------------------------------------------------------
    // A. KID ERA — KONOHA 12 + GAARA + KAKASHI + OBITO (15 Playable)
    // -----------------------------------------------------------------------
    rocklee_kid:   R(72,  68, 'gates',       '#22c55e', '#dcfce7', 'tight', 0.84, 0.86, 1.24, 0,  'precision', 110, 0.90, 0.92, 6,  'none',      'hit',         'gates_open',    'gates_open',    12),
    hinata_kid:    R(74,  70, 'gentle_fist', '#a855f7', '#f3e8ff', 'tight', 0.86, 0.88, 1.15, 0,  'precision', 120, 0.95, 0.96, 8,  'circle',    'gentle_fist', 'byakugan',      'gentle_fist',   10),
    neji_kid:      R(78,  72, 'gentle_fist', '#38bdf8', '#e0f2fe', 'mid',   1.02, 1.00, 1.12, 0,  'precision', 142, 1.08, 1.06, 10, 'shockwave', 'gentle_fist', 'byakugan',      'byakugan',      12),
    kiba_kid:      R(80,  70, 'fang_spin',   '#f97316', '#fff7ed', 'tight', 0.90, 0.88, 1.28, 0,  'beam',      150, 1.12, 0.95, 12, 'beamLane',  'fang_drill',  'fang_drill',    'fang_drill',    14),
    naruto_kid:    R(82,  74, 'rasen_brawl', '#fb923c', '#fef3c7', 'tight', 0.92, 0.92, 1.14, 0,  'precision', 128, 1.00, 1.00, 8,  'none',      'hit',         'rasengan',      'rasengan',      22),
    sakura_kid:    R(84,  72, 'flower_mind', '#f472b6', '#fce7f3', 'tight', 0.88, 0.90, 1.12, 0,  'precision', 135, 1.02, 1.02, 10, 'circle',    'hit',         'paper_bomb',    'heavy',         10),
    choji_kid:     R(90,  82, 'boulder_slam','#ec4899', '#fbcfe8', 'mid',   1.12, 1.10, 0.96, 0,  'cataclysm', 200, 1.24, 1.20, 22, 'shockwave', 'boulder_roll','boulder_roll',  'boulder_roll',  18),
    obito_kid:     R(96,  78, 'clay_fire',   '#f97316', '#fde047', 'mid',   1.08, 1.04, 1.04, 0,  'beam',      165, 1.16, 1.08, 14, 'beamLane',  'hit',         'fire',          'sharingan',     16),
    sasuke_kid:    R(98,  78, 'blade',       '#38bdf8', '#e0f2fe', 'tight', 0.94, 0.94, 1.18, 0,  'precision', 132, 1.00, 0.98, 8,  'beamLane',  'slash',       'chidori',       'chidori',       18),
    kakashi_kid:   R(104, 80, 'blade',       '#e2e8f0', '#7dd3fc', 'tight', 0.92, 0.90, 1.24, 0,  'precision', 130, 0.98, 0.96, 8,  'beamLane',  'kunai_ring',  'chidori',       'chidori',       14),
    ino_kid:       R(128, 76, 'flower_mind', '#c084fc', '#fdf4ff', 'mid',   1.06, 1.02, 1.06, 0,  'beam',      175, 1.15, 1.05, 14, 'beamLane',  'kunai_ring',  'paper_bomb',    'sharingan',     12),
    shino_kid:     R(134, 82, 'bug_cloud',   '#7c3aed', '#ddd6fe', 'wide',  1.24, 1.16, 0.90, 10, 'cataclysm', 210, 1.25, 1.22, 22, 'circle',    'bug_swarm',   'bug_swarm',     'bug_swarm',     14),
    shikamaru_kid: R(136, 74, 'shadow_spike','#475569', '#94a3b8', 'wide',  1.28, 0.92, 0.98, 10, 'cataclysm', 205, 1.26, 1.12, 22, 'circle',    'shadow_bind', 'shadow_bind',   'paper_bomb',    14),
    tenten_kid:    R(146, 84, 'weapon_fan',  '#f97316', '#fef08a', 'wide',  1.26, 1.14, 1.18, 8,  'cataclysm', 220, 1.28, 1.20, 22, 'skyDrop',   'kunai_ring',  'scroll_summon', 'scroll_summon', 16),
    gaara_kid:     R(148, 88, 'sand_hand',   '#d97706', '#fef3c7', 'wide',  1.30, 1.20, 0.94, 10, 'cataclysm', 228, 1.30, 1.24, 24, 'circle',    'sand_wave',   'sand_wave',     'sand_wave',     18),

    // -----------------------------------------------------------------------
    // B. KONOHA SHIPPUDEN / WAR / ADULT (24 Playable; incl. sage_naruto)
    // -----------------------------------------------------------------------
    rocklee:       R(76,  72, 'gates',       '#22c55e', '#bbf7d0', 'tight', 0.86, 0.88, 1.26, 0,  'precision', 120, 0.94, 0.94, 6,  'none',      'hit',         'gates_open',    'gates_open',    14),
    guy:           R(78,  76, 'gates',       '#16a34a', '#fde047', 'mid',   1.04, 1.00, 1.22, 0,  'precision', 155, 1.12, 1.08, 10, 'beamLane',  'heavy',       'gates_open',    'gates_open',    28),
    hinata:        R(79,  74, 'gentle_fist', '#a855f7', '#e9d5ff', 'tight', 0.90, 0.92, 1.14, 0,  'precision', 142, 1.06, 1.04, 10, 'circle',    'gentle_fist', 'byakugan',      'gentle_fist',   14),
    neji:          R(83,  76, 'gentle_fist', '#38bdf8', '#f0f9ff', 'mid',   1.08, 1.04, 1.12, 0,  'cataclysm', 195, 1.22, 1.16, 20, 'shockwave', 'gentle_fist', 'byakugan',      'byakugan',      14),
    kiba:          R(85,  74, 'fang_spin',   '#ea580c', '#ffedd5', 'tight', 0.94, 0.92, 1.30, 0,  'beam',      168, 1.18, 1.00, 12, 'beamLane',  'fang_drill',  'fang_drill',    'fang_drill',    16),
    sakura:        R(88,  80, 'boulder_slam','#ec4899', '#fce7f3', 'mid',   1.10, 1.06, 1.00, 0,  'cataclysm', 220, 1.28, 1.22, 22, 'shockwave', 'heavy',       'boulder_roll',  'explode',       16),
    naruto:        R(96,  78, 'rasen_brawl', '#f97316', '#fef08a', 'mid',   1.04, 1.02, 1.10, 0,  'cataclysm', 230, 1.26, 1.24, 24, 'beamLane',  'hit',         'rasengan',      'rasenshuriken', 22),
    minato:        R(106, 78, 'weapon_fan',  '#facc15', '#fef9c3', 'tight', 0.90, 0.88, 1.34, 0,  'precision', 148, 1.06, 1.02, 8,  'circle',    'kunai_ring',  'dash',          'rasengan',      14),
    kakashi:       R(108, 82, 'blade',       '#22d3ee', '#cffafe', 'mid',   1.04, 1.00, 1.16, 0,  'beam',      175, 1.16, 1.10, 14, 'circle',    'slash',       'chidori',       'sharingan',     26),
    anbu_kakashi:  R(112, 80, 'blade',       '#94a3b8', '#e0f2fe', 'tight', 0.92, 0.90, 1.26, 0,  'precision', 140, 1.02, 0.98, 8,  'beamLane',  'slash',       'kunai_ring',    'chidori',       12),
    hokage_naruto: R(112, 84, 'rasen_brawl', '#f97316', '#fef08a', 'wide',  1.22, 1.16, 1.12, 8,  'cataclysm', 250, 1.34, 1.30, 26, 'beamLane',  'heavy',       'rasengan',      'rasenshuriken', 16),
    shisui:        R(113, 80, 'blade',       '#10b981', '#d1fae5', 'tight', 0.94, 0.92, 1.32, 0,  'precision', 158, 1.10, 1.08, 10, 'circle',    'slash',       'fire',          'sharingan',     16),
    sasuke:        R(115, 84, 'blade',       '#38bdf8', '#e0f2fe', 'mid',   1.06, 1.02, 1.16, 0,  'cataclysm', 225, 1.26, 1.32, 24, 'skyDrop',   'slash',       'chidori',       'chidori',       16),
    sage_naruto:   R(116, 86, 'rasen_brawl', '#ef4444', '#fde047', 'wide',  1.24, 1.18, 1.14, 8,  'cataclysm', 250, 1.34, 1.30, 26, 'beamLane',  'heavy',       'rasengan',      'rasenshuriken', 24),
    sixpaths_naruto:R(118,86, 'rasen_brawl', '#fde047', '#ffffff', 'wide',  1.26, 1.20, 1.12, 8,  'cataclysm', 265, 1.38, 1.34, 28, 'skyDrop',   'heavy',       'rasenshuriken', 'rasenshuriken', 18),
    asuma:         R(118, 82, 'blade',       '#38bdf8', '#fed7aa', 'mid',   1.12, 1.06, 1.04, 0,  'cataclysm', 210, 1.24, 1.18, 22, 'shockwave', 'slash',       'fire',          'explode',       14),
    rinne_sasuke:  R(124, 86, 'blade',       '#a855f7', '#e0f2fe', 'mid',   1.10, 1.06, 1.24, 0,  'beam',      220, 1.32, 1.16, 18, 'beamLane',  'slash',       'sharingan',     'chidori',       16),
    adult_sasuke:  R(125, 86, 'blade',       '#6366f1', '#c7d2fe', 'tight', 0.96, 0.94, 1.28, 0,  'beam',      210, 1.28, 1.14, 16, 'beamLane',  'slash',       'chidori',       'sharingan',     14),
    choji:         R(130, 92, 'boulder_slam','#ec4899', '#fbcfe8', 'wide',  1.28, 1.24, 0.94, 10, 'cataclysm', 240, 1.35, 1.30, 26, 'skyDrop',   'boulder_roll','boulder_roll',  'explode',       22),
    ino:           R(132, 78, 'flower_mind', '#c084fc', '#fce7f3', 'mid',   1.10, 1.06, 1.08, 0,  'beam',      185, 1.18, 1.10, 14, 'beamLane',  'kunai_ring',  'paper_bomb',    'sharingan',     12),
    sai:           R(135, 82, 'wind_paper',  '#94a3b8', '#f8fafc', 'mid',   1.12, 1.08, 1.08, 0,  'beam',      190, 1.20, 1.12, 16, 'beamLane',  'scroll_summon','scroll_summon','scroll_summon', 14),
    yamato:        R(138, 90, 'wood_vine',   '#22c55e', '#bbf7d0', 'wide',  1.26, 1.20, 0.98, 10, 'cataclysm', 225, 1.28, 1.26, 24, 'circle',    'sub_wood',    'sub_wood',      'boulder_roll',  16),
    shino:         R(140, 84, 'bug_cloud',   '#7c3aed', '#e9d5ff', 'wide',  1.30, 1.22, 0.92, 12, 'cataclysm', 228, 1.30, 1.26, 24, 'circle',    'bug_swarm',   'bug_swarm',     'bug_swarm',     16),
    shikamaru:     R(144, 76, 'shadow_spike','#334155', '#38bdf8', 'wide',  1.34, 0.94, 1.00, 12, 'cataclysm', 220, 1.32, 1.15, 24, 'circle',    'shadow_bind', 'shadow_bind',   'paper_bomb',    16),
    tenten:        R(154, 88, 'weapon_fan',  '#f97316', '#fde047', 'wide',  1.34, 1.22, 1.20, 10, 'cataclysm', 240, 1.34, 1.26, 24, 'skyDrop',   'kunai_ring',  'scroll_summon', 'scroll_summon', 18),

    // -----------------------------------------------------------------------
    // C. SANNIN / KAGE / LEGENDS / ALLIED VILLAGES (19 Playable; Minato above)
    // -----------------------------------------------------------------------
    raikage:       R(86,  80, 'gates',       '#38bdf8', '#fef08a', 'tight', 0.92, 0.92, 1.30, 0,  'precision', 150, 1.10, 1.06, 8,  'none',      'heavy',       'chidori',       'chidori',       16),
    tsunade:       R(91,  84, 'boulder_slam','#22c55e', '#fef08a', 'mid',   1.14, 1.10, 0.96, 0,  'cataclysm', 232, 1.32, 1.24, 24, 'shockwave', 'heavy',       'boulder_roll',  'explode',       16),
    tobirama:      R(114, 82, 'blade',       '#38bdf8', '#e0f2fe', 'mid',   1.08, 1.02, 1.24, 0,  'beam',      195, 1.22, 1.12, 14, 'beamLane',  'slash',       'water',         'water',         14),
    killerbee:     R(122, 86, 'blade',       '#ef4444', '#fde047', 'mid',   1.12, 1.06, 1.16, 0,  'beam',      215, 1.26, 1.20, 16, 'beamLane',  'slash',       'kunai_ring',    'explode',       20),
    madara:        R(126, 90, 'greatblade',  '#dc2626', '#93c5fd', 'wide',  1.30, 1.22, 1.04, 10, 'cataclysm', 280, 1.44, 1.42, 32, 'skyDrop',   'slash',       'fire',          'shinra',        22),
    suigetsu:      R(132, 88, 'greatblade',  '#38bdf8', '#e0f2fe', 'mid',   1.14, 1.10, 1.04, 0,  'beam',      195, 1.24, 1.16, 16, 'beamLane',  'slash',       'water',         'water',         16),
    jiraiya:       R(132, 86, 'rasen_brawl', '#ef4444', '#fde047', 'wide',  1.22, 1.14, 1.02, 8,  'cataclysm', 235, 1.30, 1.26, 24, 'shockwave', 'heavy',       'fire',          'rasengan',      18),
    mei:           R(134, 86, 'clay_fire',   '#f97316', '#7dd3fc', 'wide',  1.26, 1.18, 1.02, 10, 'cataclysm', 230, 1.28, 1.24, 24, 'beamLane',  'water',       'fire',          'water',         14),
    kabuto:        R(136, 84, 'wood_vine',   '#e2e8f0', '#c084fc', 'mid',   1.16, 1.10, 1.08, 0,  'cataclysm', 220, 1.26, 1.22, 22, 'circle',    'shadow_bind', 'shadow_bind',   'shinra',        16),
    indra:         R(136, 88, 'blade',       '#9333ea', '#e9d5ff', 'mid',   1.12, 1.08, 1.22, 0,  'beam',      230, 1.34, 1.20, 18, 'beamLane',  'slash',       'chidori',       'chidori',       16),
    ashura:        R(138, 88, 'rasen_brawl', '#38bdf8', '#fef08a', 'wide',  1.26, 1.20, 1.10, 8,  'cataclysm', 248, 1.34, 1.30, 26, 'shockwave', 'heavy',       'rasengan',      'rasenshuriken', 18),
    orochimaru:    R(142, 84, 'wood_vine',   '#a855f7', '#4ade80', 'mid',   1.18, 1.06, 1.10, 0,  'cataclysm', 220, 1.26, 1.22, 22, 'circle',    'slash',       'shadow_bind',   'shinra',        16),
    onoki:         R(142, 86, 'otsutsuki_rod','#e2e8f0','#38bdf8', 'wide',  1.28, 1.24, 1.04, 12, 'cataclysm', 242, 1.32, 1.30, 26, 'circle',    'beam',        'beam',          'shinra',        16),
    hashirama:     R(146, 94, 'wood_vine',   '#22c55e', '#fde047', 'wide',  1.34, 1.26, 1.00, 12, 'cataclysm', 278, 1.44, 1.42, 30, 'circle',    'sub_wood',    'sub_wood',      'boulder_roll',  20),
    hiruzen:       R(148, 86, 'clay_fire',   '#f97316', '#fef08a', 'wide',  1.28, 1.16, 1.04, 10, 'cataclysm', 238, 1.32, 1.24, 24, 'beamLane',  'heavy',       'fire',          'explode',       14),
    kankuro:       R(148, 86, 'puppet_iron', '#a855f7', '#fda4af', 'mid',   1.18, 1.10, 1.02, 0,  'cataclysm', 210, 1.24, 1.20, 22, 'circle',    'kunai_ring',  'shadow_bind',   'paper_bomb',    14),
    juubito:       R(148, 92, 'otsutsuki_rod','#c084fc','#f8fafc', 'wide',  1.32, 1.24, 1.08, 10, 'cataclysm', 268, 1.40, 1.36, 28, 'skyDrop',   'heavy',       'shinra',        'explode',       18),
    temari:        R(152, 92, 'wind_paper',  '#2dd4bf', '#ccfbf1', 'wide',  1.38, 1.26, 1.06, 12, 'cataclysm', 245, 1.38, 1.28, 24, 'beamLane',  'swing',       'rasenshuriken', 'rasenshuriken', 16),
    juubidara:     R(154, 96, 'otsutsuki_rod','#f8fafc','#ef4444', 'wide',  1.36, 1.28, 1.08, 12, 'cataclysm', 288, 1.46, 1.44, 32, 'skyDrop',   'slash',       'shinra',        'shinra',        18),
    gaara:         R(158, 94, 'sand_hand',   '#d97706', '#fde68a', 'wide',  1.38, 1.28, 0.96, 12, 'cataclysm', 262, 1.40, 1.34, 28, 'circle',    'sand_wave',   'sand_wave',     'sand_wave',     18),

    // -----------------------------------------------------------------------
    // D. AKATSUKI & VILLAINS (12 Playable)
    // -----------------------------------------------------------------------
    itachi:        R(110, 82, 'blade',       '#ef4444', '#fca5a5', 'mid',   1.06, 1.02, 1.18, 0,  'cataclysm', 235, 1.30, 1.26, 24, 'circle',    'slash',       'fire',          'sharingan',     18),
    obito:         R(119, 84, 'clay_fire',   '#f97316', '#dc2626', 'mid',   1.12, 1.08, 1.14, 0,  'beam',      205, 1.24, 1.18, 16, 'beamLane',  'heavy',       'fire',          'sharingan',     18),
    kimimaro:      R(120, 84, 'blade',       '#e2e8f0', '#c084fc', 'tight', 0.96, 0.94, 1.20, 0,  'cataclysm', 225, 1.28, 1.24, 22, 'circle',    'slash',       'kunai_ring',    'heavy',         16),
    haku:          R(122, 80, 'weapon_fan',  '#38bdf8', '#f0f9ff', 'tight', 0.92, 0.90, 1.28, 0,  'precision', 165, 1.14, 1.12, 12, 'circle',    'kunai_ring',  'kunai_ring',    'water',         14),
    zabuza:        R(154, 94, 'greatblade',  '#0284c7', '#e0f2fe', 'mid',   1.16, 1.12, 1.00, 0,  'beam',      215, 1.26, 1.18, 16, 'beamLane',  'slash',       'water',         'water',         16),
    pain:          R(136, 90, 'otsutsuki_rod','#c084fc','#e0f2fe', 'wide',  1.34, 1.26, 1.04, 12, 'cataclysm', 285, 1.48, 1.42, 30, 'shockwave', 'kunai_ring',  'shinra',        'shinra',        18),
    hidan:         R(137, 88, 'greatblade',  '#dc2626', '#fecaca', 'mid',   1.16, 1.10, 1.02, 0,  'precision', 190, 1.20, 1.18, 18, 'circle',    'slash',       'slash',         'heavy',         16),
    kisame:        R(139, 94, 'greatblade',  '#0ea5e9', '#bae6fd', 'wide',  1.30, 1.24, 0.98, 10, 'beam',      240, 1.36, 1.26, 20, 'beamLane',  'heavy',       'water',         'water',         18),
    kakuzu:        R(142, 88, 'clay_fire',   '#10b981', '#fca5a5', 'wide',  1.28, 1.18, 1.04, 10, 'beam',      235, 1.36, 1.20, 18, 'beamLane',  'heavy',       'fire',          'beam',          16),
    deidara:       R(144, 86, 'clay_fire',   '#fbbf24', '#fef08a', 'wide',  1.32, 1.22, 1.02, 12, 'cataclysm', 270, 1.42, 1.38, 30, 'skyDrop',   'paper_bomb',  'paper_bomb',    'explode',       16),
    konan:         R(146, 86, 'wind_paper',  '#e2e8f0', '#38bdf8', 'wide',  1.30, 1.20, 1.10, 10, 'cataclysm', 252, 1.38, 1.32, 26, 'circle',    'kunai_ring',  'paper_bomb',    'explode',       16),
    sasori:        R(156, 88, 'puppet_iron', '#f43f5e', '#c084fc', 'wide',  1.32, 1.18, 1.04, 10, 'beam',      225, 1.30, 1.20, 18, 'beamLane',  'kunai_ring',  'fire',          'boulder_roll',  16),

    // -----------------------------------------------------------------------
    // E. OTSUTSUKI & BORUTO ERA (8 Playable; Ashura above)
    // -----------------------------------------------------------------------
    sarada:        R(90,  78, 'flower_mind', '#ef4444', '#7dd3fc', 'tight', 0.94, 0.94, 1.16, 0,  'precision', 152, 1.08, 1.04, 10, 'beamLane',  'heavy',       'chidori',       'chidori',       14),
    boruto:        R(102, 80, 'rasen_brawl', '#38bdf8', '#e0f2fe', 'tight', 0.94, 0.94, 1.20, 0,  'beam',      185, 1.18, 1.14, 14, 'beamLane',  'hit',         'rasengan',      'rasengan',      18),
    isshiki:       R(116, 86, 'otsutsuki_rod','#be123c','#fde047', 'tight', 0.92, 0.92, 1.32, 0,  'cataclysm', 255, 1.36, 1.34, 26, 'skyDrop',   'kunai_ring',  'shinra',        'shinra',        18),
    kawaki:        R(118, 86, 'otsutsuki_rod','#e11d48','#fda4af', 'mid',   1.12, 1.08, 1.18, 0,  'cataclysm', 238, 1.32, 1.28, 24, 'skyDrop',   'slash',       'beam',          'explode',       16),
    mitsuki:       R(140, 84, 'wood_vine',   '#2dd4bf', '#ccfbf1', 'mid',   1.16, 1.08, 1.18, 0,  'beam',      205, 1.24, 1.16, 16, 'beamLane',  'slash',       'chidori',       'chidori',       16),
    momoshiki:     R(146, 90, 'otsutsuki_rod','#f43f5e','#fde047', 'wide',  1.28, 1.22, 1.12, 10, 'cataclysm', 262, 1.38, 1.34, 28, 'skyDrop',   'beam',        'fire',          'explode',       18),
    toneri:        R(152, 90, 'otsutsuki_rod','#2dd4bf','#fef08a', 'wide',  1.32, 1.22, 1.12, 10, 'beam',      268, 1.44, 1.28, 22, 'beamLane',  'slash',       'beam',          'shinra',        18),
    kaguya:        R(162, 96, 'otsutsuki_rod','#a855f7','#f5d0fe', 'wide',  1.38, 1.30, 1.04, 12, 'cataclysm', 290, 1.48, 1.46, 32, 'circle',    'shadow_bind', 'shinra',        'shinra',        20),

    // -----------------------------------------------------------------------
    // F. 16 AWAKENED SPRITE FORMS (Used automatically when f.awakened === true)
    // -----------------------------------------------------------------------
    guy_gate8:     R(108, 92, 'gates',       '#dc2626', '#fef08a', 'wide',  1.34, 1.26, 1.34, 8,  'precision', 210, 1.32, 1.24, 14, 'beamLane',  'heavy',       'gates_open',    'gates_open',    0),
    gate6_lee:     R(90,  80, 'gates',       '#4ade80', '#fef08a', 'mid',   1.08, 1.04, 1.32, 0,  'precision', 150, 1.10, 1.06, 8,  'beamLane',  'heavy',       'gates_open',    'gates_open',    0),
    kurama_naruto: R(118, 86, 'bone_claw',   '#dc2626', '#fb923c', 'wide',  1.24, 1.18, 1.22, 6,  'beam',      215, 1.28, 1.22, 16, 'beamLane',  'fang_drill',  'bijuu_roar',    'explode',       0),
    sixtails_naruto:R(138,94, 'bone_claw',   '#991b1b', '#fef3c7', 'wide',  1.38, 1.28, 1.20, 10, 'cataclysm', 272, 1.42, 1.36, 26, 'beamLane',  'heavy',       'bijuu_roar',    'bijuu_roar',    0),
    kcm_naruto:    R(128, 88, 'rasen_brawl', '#facc15', '#ffffff', 'wide',  1.28, 1.22, 1.22, 8,  'cataclysm', 268, 1.38, 1.34, 26, 'beamLane',  'heavy',       'rasengan',      'rasenshuriken', 0),
    baryon:        R(102, 84, 'rasen_brawl', '#ef4444', '#fde047', 'tight', 1.00, 0.98, 1.38, 0,  'precision', 185, 1.18, 1.16, 12, 'shockwave', 'heavy',       'rasengan',      'explode',       0),
    cm2_sasuke:    R(116, 86, 'blade',       '#a855f7', '#e9d5ff', 'mid',   1.12, 1.08, 1.24, 0,  'beam',      195, 1.22, 1.14, 14, 'beamLane',  'slash',       'chidori',       'chidori',       0),
    taka_sasuke:   R(124, 88, 'blade',       '#dc2626', '#c084fc', 'mid',   1.16, 1.12, 1.18, 0,  'cataclysm', 235, 1.30, 1.26, 22, 'circle',    'slash',       'sharingan',     'fire',          0),
    dms_kakashi:   R(136, 92, 'blade',       '#38bdf8', '#f0f9ff', 'wide',  1.30, 1.24, 1.22, 8,  'cataclysm', 255, 1.36, 1.32, 24, 'beamLane',  'slash',       'sharingan',     'rasenshuriken', 0),
    war_obito:     R(134, 90, 'greatblade',  '#e2e8f0', '#c084fc', 'wide',  1.28, 1.22, 1.16, 8,  'cataclysm', 250, 1.34, 1.30, 24, 'circle',    'slash',       'fire',          'shinra',        0),
    sage_hashirama:R(164, 98, 'wood_vine',   '#10b981', '#fef08a', 'wide',  1.42, 1.32, 1.04, 12, 'cataclysm', 295, 1.48, 1.46, 32, 'circle',    'sub_wood',    'sub_wood',      'boulder_roll',  0),
    valley_madara: R(146, 94, 'greatblade',  '#b91c1c', '#60a5fa', 'wide',  1.36, 1.28, 1.12, 10, 'cataclysm', 290, 1.48, 1.44, 32, 'skyDrop',   'slash',       'fire',          'shinra',        0),
    edo_itachi:    R(126, 88, 'blade',       '#f97316', '#fde047', 'wide',  1.24, 1.18, 1.20, 8,  'cataclysm', 248, 1.34, 1.30, 24, 'circle',    'slash',       'sharingan',     'sharingan',     0),
    edo_minato:    R(118, 84, 'weapon_fan',  '#fde047', '#ffffff', 'tight', 0.96, 0.94, 1.38, 0,  'precision', 175, 1.16, 1.12, 10, 'circle',    'kunai_ring',  'dash',          'rasengan',      0),
    edo_nagato:    R(148, 94, 'otsutsuki_rod','#e11d48','#e879f9', 'wide',  1.38, 1.28, 1.08, 12, 'cataclysm', 292, 1.48, 1.44, 30, 'skyDrop',   'beam',        'shinra',        'shinra',        0),
    karma_boruto:  R(118, 86, 'rasen_brawl', '#0ea5e9', '#e0f2fe', 'mid',   1.14, 1.10, 1.26, 0,  'beam',      225, 1.30, 1.22, 16, 'beamLane',  'heavy',       'rasengan',      'rasengan',      0),
    danzo:         R(122, 84, 'wind_paper',  '#2dd4bf', '#ccfbf1', 'mid',   1.18, 1.12, 1.12, 0,  'cataclysm', 228, 1.28, 1.24, 22, 'circle',    'slash',       'rasenshuriken', 'sharingan',     14),
    danzo_izanagi: R(136, 90, 'wind_paper',  '#ef4444', '#fde047', 'wide',  1.26, 1.20, 1.16, 8,  'cataclysm', 262, 1.38, 1.34, 26, 'circle',    'slash',       'sharingan',     'shinra',        0)
  };

  const DEFAULT_RANGE = R(
    102, 80, 'rasen_brawl', '#f97316', '#ffffff',
    'mid', 1.0, 1.0, 1.0, 0,
    'beam', 180, 1.15, 1.10, 14, 'beamLane',
    'hit', 'beam', 'super', 12
  );

  // =========================================================================
  // 2B. SPRITE-MEASURED HD48 RANGE PROFILES (94 HD48 Sheets + 4 Legacy/Extra)
  // Auto-generated by work/team6_audit/tools/calibrate_ranges_48.py
  // Format: [meleeRx, meleeRy, upMult, downMult, fwdMult, uW, wuW, suW, iW, wiW, siW]
  // =========================================================================
  const SPRITE48_RANGE_PROFILES = {
    adult_sasuke: [124, 88, 1.03, 1.0, 0.9, 0.99, 0.97, 0.99, 1.27, 1.33, 1.29],
    anbu_kakashi: [122, 84, 1.01, 1.0, 0.88, 0.96, 1.01, 0.85, 1.09, 1.09, 1.08],
    ashura: [125, 83, 1.04, 0.98, 1.13, 1.31, 1.31, 1.37, 1.37, 1.37, 1.38],
    asuma: [118, 86, 1.01, 1.0, 1.03, 1.21, 1.09, 1.26, 1.3, 1.3, 1.28],
    baryon: [108, 83, 1.08, 0.97, 1.02, 1.02, 1.02, 1.08, 1.18, 1.19, 1.18],
    boruto: [100, 77, 1.01, 1.0, 1.01, 0.85, 0.85, 0.92, 1.03, 1.0, 0.99],
    choji: [117, 93, 1.01, 1.0, 1.1, 1.3, 1.35, 1.4, 1.4, 1.45, 1.38],
    choji_kid: [94, 80, 1.04, 1.0, 1.2, 0.97, 1.01, 1.08, 1.12, 1.09, 1.09],
    cm2_sasuke: [123, 88, 1.01, 0.99, 1.03, 1.16, 1.16, 1.09, 1.24, 1.23, 1.23],
    deidara: [125, 83, 1.02, 0.98, 0.88, 1.18, 1.18, 1.22, 1.34, 1.33, 1.12],
    dms_kakashi: [122, 90, 1.02, 1.0, 1.15, 1.33, 1.3, 1.41, 1.35, 1.36, 1.38],
    edo_itachi: [120, 85, 1.02, 1.0, 0.88, 1.24, 0.98, 1.02, 1.07, 1.31, 1.28],
    edo_minato: [115, 87, 1.05, 1.0, 0.91, 0.97, 0.99, 1.07, 1.05, 1.11, 1.19],
    edo_nagato: [128, 88, 1.06, 1.0, 1.08, 1.28, 1.28, 1.2, 1.22, 1.41, 1.38],
    gaara: [140, 82, 1.1, 0.92, 1.03, 1.35, 1.35, 1.27, 1.24, 1.25, 1.25],
    gaara_kid: [124, 73, 1.05, 1.0, 1.09, 1.08, 1.03, 1.08, 1.03, 1.03, 1.05],
    gate6_lee: [95, 78, 1.03, 1.0, 0.98, 0.86, 1.04, 0.89, 1.01, 1.05, 0.98],
    guy: [99, 90, 1.0, 0.91, 0.88, 1.06, 1.1, 1.07, 1.17, 1.22, 1.21],
    guy_gate8: [121, 96, 1.03, 0.92, 0.93, 1.4, 1.22, 1.36, 1.43, 1.31, 1.31],
    haku: [113, 84, 0.99, 0.95, 0.88, 0.9, 0.85, 0.85, 1.06, 0.93, 1.06],
    hashirama: [133, 93, 1.01, 0.89, 0.96, 1.41, 1.33, 1.22, 1.45, 1.3, 1.29],
    hidan: [128, 90, 1.04, 0.94, 0.92, 1.21, 1.2, 1.09, 1.23, 1.07, 1.12],
    hinata: [92, 85, 0.98, 1.0, 0.88, 0.87, 0.85, 0.85, 0.96, 0.85, 1.0],
    hinata_kid: [86, 72, 1.01, 0.98, 0.89, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85],
    hiruzen: [136, 97, 0.96, 1.0, 1.02, 1.17, 1.25, 1.21, 1.28, 1.19, 1.17],
    hokage_naruto: [116, 86, 1.01, 1.0, 1.03, 1.27, 1.19, 1.3, 1.35, 1.42, 1.4],
    indra: [125, 92, 1.0, 1.0, 1.09, 1.19, 1.16, 1.27, 1.36, 1.39, 1.39],
    ino: [119, 85, 0.94, 1.0, 0.88, 1.04, 1.02, 1.07, 1.17, 1.08, 1.16],
    ino_kid: [110, 75, 1.0, 1.0, 0.89, 0.9, 0.9, 0.93, 0.97, 0.97, 0.99],
    isshiki: [123, 94, 0.88, 0.88, 0.88, 1.03, 1.02, 1.0, 1.38, 1.01, 1.28],
    itachi: [106, 84, 1.03, 1.0, 1.02, 1.01, 0.97, 1.01, 1.02, 1.22, 1.26],
    jiraiya: [132, 90, 1.02, 1.0, 1.03, 1.34, 1.32, 1.26, 1.4, 1.35, 1.38],
    juubidara: [128, 91, 1.03, 1.0, 1.04, 1.38, 1.14, 1.31, 1.26, 1.44, 1.26],
    juubito: [136, 88, 1.0, 0.91, 1.02, 1.32, 1.38, 1.28, 1.44, 1.39, 1.29],
    kabuto: [135, 87, 1.02, 1.0, 0.96, 1.16, 1.17, 1.2, 1.25, 1.23, 1.29],
    kaguya: [148, 91, 1.01, 1.0, 0.99, 1.41, 1.4, 1.31, 1.45, 1.33, 1.18],
    kakashi: [103, 83, 0.99, 0.96, 0.94, 1.01, 1.03, 0.87, 1.12, 1.09, 0.89],
    kakashi_kid: [99, 75, 1.04, 1.0, 1.12, 0.85, 0.85, 0.85, 0.85, 0.85, 0.92],
    kakuzu: [131, 90, 1.06, 0.92, 0.88, 1.36, 1.34, 1.34, 1.41, 1.41, 1.38],
    kankuro: [140, 87, 0.96, 0.88, 1.02, 1.23, 1.22, 1.28, 1.27, 1.27, 1.3],
    karma_boruto: [104, 83, 0.98, 0.95, 1.0, 0.91, 0.97, 1.01, 1.08, 0.97, 1.08],
    kawaki: [111, 79, 1.07, 0.9, 0.88, 1.03, 1.0, 1.11, 1.17, 1.22, 1.18],
    kcm_naruto: [115, 82, 1.1, 1.0, 0.99, 1.17, 1.14, 1.21, 1.24, 1.23, 1.29],
    kiba: [122, 95, 1.03, 1.0, 0.99, 1.19, 1.2, 1.18, 1.42, 1.4, 1.4],
    kiba_kid: [90, 72, 1.0, 1.0, 1.05, 0.85, 0.85, 0.85, 0.89, 0.9, 0.95],
    killerbee: [122, 94, 1.02, 0.99, 1.03, 1.18, 1.2, 1.23, 1.36, 1.33, 1.36],
    kimimaro: [117, 85, 1.01, 0.98, 1.11, 0.97, 1.03, 0.85, 1.28, 1.28, 1.24],
    kisame: [128, 94, 1.0, 0.92, 1.14, 1.21, 1.24, 1.32, 1.29, 1.31, 1.3],
    konan: [135, 82, 1.05, 1.0, 0.95, 1.29, 1.28, 1.24, 1.34, 1.24, 1.42],
    kurama_naruto: [114, 83, 1.03, 0.97, 1.2, 1.29, 1.11, 1.34, 1.33, 1.31, 1.26],
    madara: [122, 91, 1.07, 1.0, 1.12, 1.36, 1.32, 1.34, 1.45, 1.44, 1.41],
    mei: [120, 85, 1.02, 0.96, 0.97, 1.22, 1.24, 1.1, 1.24, 1.25, 1.23],
    minato: [105, 89, 0.99, 0.96, 0.95, 0.95, 0.96, 0.85, 1.08, 1.11, 1.09],
    mitsuki: [123, 77, 0.96, 0.88, 0.88, 1.03, 1.06, 1.07, 1.08, 1.11, 0.93],
    momoshiki: [139, 90, 1.02, 1.0, 0.96, 1.28, 1.27, 1.36, 1.38, 1.41, 1.39],
    naruto: [102, 83, 1.01, 1.0, 0.98, 0.98, 0.98, 0.87, 1.14, 1.31, 1.08],
    naruto_kid: [90, 73, 1.03, 1.0, 1.02, 0.86, 0.85, 0.9, 0.89, 0.92, 0.87],
    neji: [99, 81, 1.04, 1.0, 1.01, 1.12, 1.11, 1.17, 1.22, 1.23, 1.17],
    neji_kid: [86, 73, 1.03, 0.99, 1.1, 0.95, 0.98, 0.93, 0.98, 0.93, 1.0],
    obito: [123, 80, 0.99, 0.88, 0.92, 1.14, 1.07, 1.04, 1.15, 1.22, 1.16],
    obito_kid: [96, 76, 0.99, 0.96, 1.02, 1.01, 1.01, 0.99, 1.06, 1.01, 1.05],
    onoki: [119, 74, 0.98, 1.0, 1.03, 1.1, 1.04, 1.12, 1.16, 1.06, 1.14],
    orochimaru: [132, 85, 1.1, 1.0, 0.93, 1.2, 1.28, 1.15, 1.34, 1.28, 1.26],
    pain: [126, 88, 0.99, 0.95, 1.06, 1.17, 1.26, 1.42, 1.45, 1.44, 1.22],
    raikage: [107, 88, 1.04, 0.98, 1.08, 1.09, 1.09, 0.99, 1.24, 1.16, 1.17],
    rinne_sasuke: [126, 84, 1.01, 1.0, 1.02, 1.05, 1.05, 0.94, 1.2, 1.2, 1.28],
    rocklee: [92, 81, 1.03, 0.97, 1.06, 0.85, 0.85, 0.97, 0.89, 0.99, 0.96],
    rocklee_kid: [85, 72, 1.01, 0.96, 1.07, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85],
    sage_hashirama: [138, 95, 1.05, 1.0, 1.12, 1.42, 1.42, 1.42, 1.29, 1.45, 1.45],
    sage_naruto: [110, 88, 0.98, 1.0, 0.95, 1.13, 1.24, 1.17, 1.32, 1.2, 1.33],
    sai: [119, 80, 1.05, 1.0, 0.92, 1.04, 1.04, 1.11, 1.07, 1.15, 1.12],
    sakura: [99, 86, 0.93, 1.0, 0.89, 1.06, 1.06, 1.11, 1.19, 0.96, 1.21],
    sakura_kid: [89, 73, 1.05, 0.98, 1.09, 0.85, 0.85, 0.85, 0.96, 0.89, 0.85],
    sarada: [97, 75, 1.02, 1.0, 1.01, 0.89, 0.87, 0.96, 1.02, 0.98, 0.97],
    sasori: [130, 90, 1.02, 0.99, 0.94, 1.25, 1.25, 1.29, 1.23, 1.07, 1.16],
    sasuke: [106, 86, 1.02, 1.0, 0.93, 1.01, 1.06, 0.97, 1.2, 1.2, 1.07],
    sasuke_kid: [95, 79, 0.97, 0.98, 0.99, 0.92, 0.92, 0.9, 0.85, 0.96, 0.96],
    shikamaru: [125, 77, 0.99, 1.0, 0.88, 1.19, 1.18, 1.13, 1.16, 1.16, 1.05],
    shikamaru_kid: [116, 72, 0.97, 1.0, 0.88, 1.06, 1.03, 1.07, 1.04, 1.01, 1.03],
    shino: [119, 87, 0.96, 1.0, 1.01, 1.17, 1.17, 1.15, 1.17, 1.1, 1.15],
    shino_kid: [109, 76, 1.07, 1.0, 0.91, 1.06, 1.05, 1.11, 1.06, 1.07, 1.03],
    shisui: [112, 81, 1.09, 0.97, 0.88, 0.96, 0.96, 1.0, 1.07, 1.14, 1.12],
    sixpaths_naruto: [110, 82, 1.03, 1.0, 1.01, 1.09, 0.98, 1.04, 1.05, 1.23, 1.2],
    sixtails_naruto: [135, 90, 1.01, 1.0, 1.01, 1.42, 1.42, 1.42, 1.45, 1.45, 1.45],
    suigetsu: [125, 85, 0.99, 0.9, 1.01, 1.07, 1.0, 1.01, 1.15, 1.02, 1.13],
    taka_sasuke: [122, 84, 1.02, 0.97, 1.03, 1.12, 1.11, 1.14, 1.21, 1.14, 1.19],
    temari: [130, 84, 1.03, 1.0, 0.88, 1.28, 1.35, 1.32, 1.27, 1.07, 1.33],
    tenten: [134, 85, 1.03, 0.93, 1.05, 1.3, 1.28, 1.33, 1.29, 1.31, 1.31],
    tenten_kid: [120, 78, 1.02, 1.0, 1.02, 1.0, 1.09, 1.03, 1.1, 1.0, 1.12],
    tobirama: [122, 90, 1.02, 1.0, 0.88, 1.23, 1.12, 1.24, 1.34, 1.24, 1.28],
    toneri: [127, 86, 1.02, 1.0, 1.05, 1.25, 1.31, 1.26, 1.34, 1.4, 1.35],
    tsunade: [101, 87, 1.0, 0.99, 1.2, 1.15, 1.04, 1.23, 1.33, 1.31, 1.32],
    valley_madara: [127, 96, 1.02, 0.97, 1.07, 1.42, 1.42, 1.26, 1.45, 1.45, 1.45],
    war_obito: [126, 97, 1.02, 0.91, 1.18, 1.28, 1.33, 1.42, 1.38, 1.31, 1.18],
  };

  // Distinct calibrated profiles for the 4 non-HD48 / legacy forms (total 98 forms)
  const LEGACY_RANGE_PROFILES = {
    zabuza:        [154, 94, 1.08, 1.12, 1.18, 1.16, 1.14, 1.18, 1.26, 1.24, 1.28],
    yamato:        [138, 90, 1.10, 1.12, 1.14, 1.24, 1.22, 1.26, 1.28, 1.26, 1.32],
    danzo:         [122, 84, 1.04, 1.06, 1.14, 1.18, 1.16, 1.14, 1.28, 1.26, 1.30],
    danzo_izanagi: [136, 90, 1.08, 1.10, 1.18, 1.26, 1.24, 1.22, 1.38, 1.34, 1.42],
  };

  // Move-state reach & vertical hitbox scaling relative to character's base meleeReach
  const MOVE_REACH_SCALE = {
    atk1:       { rx: 0.86, ry: 0.92, ox: 0.46, hitstop: 3, shake: 3.5, camPunch: 0.018 },
    atk2:       { rx: 0.95, ry: 0.96, ox: 0.50, hitstop: 3, shake: 4.5, camPunch: 0.024 },
    atk3:       { rx: 1.04, ry: 1.02, ox: 0.54, hitstop: 4, shake: 6.0, camPunch: 0.036 },
    atk4:       { rx: 1.24, ry: 1.18, ox: 0.60, hitstop: 7, shake: 11.5, camPunch: 0.088 },
    fwdAtk:     { rx: 1.20, ry: 1.00, ox: 0.58, hitstop: 6, shake: 9.5, camPunch: 0.070 },
    upAtk:      { rx: 0.98, ry: 1.48, ox: 0.44, hitstop: 4, shake: 7.0, camPunch: 0.045 },
    upAtk2:     { rx: 1.04, ry: 1.44, ox: 0.48, hitstop: 4, shake: 8.0, camPunch: 0.052 },
    upAtk3:     { rx: 1.16, ry: 1.54, ox: 0.52, hitstop: 7, shake: 12.5, camPunch: 0.092 },
    downAtk:    { rx: 1.10, ry: 0.84, ox: 0.54, hitstop: 5, shake: 7.5, camPunch: 0.048 },
    downAtk2:   { rx: 1.14, ry: 0.92, ox: 0.56, hitstop: 5, shake: 8.5, camPunch: 0.056 },
    downAtk3:   { rx: 1.26, ry: 1.12, ox: 0.60, hitstop: 8, shake: 14.0, camPunch: 0.100 },
    airAtk:     { rx: 0.96, ry: 1.10, ox: 0.48, hitstop: 3, shake: 4.5, camPunch: 0.025 },
    airAtk2:    { rx: 1.04, ry: 1.16, ox: 0.52, hitstop: 4, shake: 6.5, camPunch: 0.040 },
    airAtk3:    { rx: 1.18, ry: 1.26, ox: 0.56, hitstop: 7, shake: 13.0, camPunch: 0.095 },
    airDownAtk: { rx: 1.14, ry: 1.22, ox: 0.32, hitstop: 8, shake: 14.5, camPunch: 0.105 }
  };

  // =========================================================================
  // 3. AWAKENING SPRITE SWAP & RANGE LOOKUP HELPERS
  // =========================================================================
  const AWAKEN_DURATION_FRAMES = 840; // 14 seconds @ 60fps
  const SUPER_ARMOR_AWAKEN_IDS = new Set([
    'guy', 'sage_naruto', 'naruto_kid', 'hokage_naruto',
    'killerbee', 'juubito', 'juubidara', 'raikage',
    'choji', 'choji_kid', 'tsunade', 'hashirama'
  ]);
  const BIJUU_AWAKEN_SFX_IDS = new Set([
    'sage_naruto', 'naruto_kid', 'naruto', 'hokage_naruto', 'sixpaths_naruto', 'killerbee', 'gaara_kid', 'gaara'
  ]);
  const GATES_AWAKEN_SFX_IDS = new Set(['guy', 'rocklee', 'rocklee_kid']);
  const DOUJUTSU_SHARINGAN_IDS = new Set([
    'sasuke_kid', 'sasuke', 'rinne_sasuke', 'adult_sasuke',
    'itachi', 'shisui', 'madara', 'juubidara', 'obito_kid', 'obito', 'juubito',
    'kakashi_kid', 'kakashi', 'anbu_kakashi', 'indra', 'sarada', 'pain'
  ]);
  const DOUJUTSU_BYAKUGAN_IDS = new Set(['hinata_kid', 'hinata', 'neji_kid', 'neji', 'kaguya', 'toneri', 'momoshiki']);

  function getActiveSpriteId(f, imgSprites) {
    if (!f || !f.def) return '';
    if (f.awakened && f.def.awakenSpriteId) {
      if (!imgSprites || imgSprites[f.def.awakenSpriteId]) {
        return f.def.awakenSpriteId;
      }
    }
    return f.def.id;
  }

  function shouldSuppressAwakenColorFilter(f, imgSprites) {
    if (!f || !f.awakened || !f.def || !f.def.awakenSpriteId) return false;
    return !imgSprites || !!imgSprites[f.def.awakenSpriteId];
  }

  /**
   * Under 40% HP: Storm comeback boost accelerates awakening gauge charging by 1.75x!
   */
  function getAwakenGaugeMultiplier(f) {
    if (!f || !f.maxHp) return 1.0;
    return (f.hp / f.maxHp) < 0.40 ? 1.75 : 1.0;
  }

  /**
   * Awakened Bijuu / 8-Gates / heavy juggernauts resist light hitstun interruption!
   */
  function hasAwakenSuperArmor(f, hitOptions) {
    if (!f || !f.awakened || !f.def) return false;
    if (!SUPER_ARMOR_AWAKEN_IDS.has(f.def.id)) return false;
    const opts = hitOptions || {};
    if (opts.heavy || opts.isUlt || opts.guardBreak || opts.knockdown || opts.unblockable) return false;
    return true;
  }

  function getAwakenSfxKey(f) {
    const id = f && f.def ? f.def.id : (typeof f === 'string' ? f : '');
    if (BIJUU_AWAKEN_SFX_IDS.has(id)) return 'bijuu_roar';
    if (GATES_AWAKEN_SFX_IDS.has(id)) return 'gates_open';
    if (DOUJUTSU_SHARINGAN_IDS.has(id)) return 'sharingan';
    if (DOUJUTSU_BYAKUGAN_IDS.has(id)) return 'byakugan';
    return 'awaken';
  }

  function getActiveRangeId(charIdOrFighter) {
    if (!charIdOrFighter) return '';
    if (typeof charIdOrFighter === 'string') return charIdOrFighter;
    const f = charIdOrFighter;
    if (f.awakened && f.def && f.def.awakenSpriteId &&
        (CHAR_RANGE_TABLE[f.def.awakenSpriteId] || SPRITE48_RANGE_PROFILES[f.def.awakenSpriteId] || LEGACY_RANGE_PROFILES[f.def.awakenSpriteId])) {
      return f.def.awakenSpriteId;
    }
    return (f.def ? f.def.id : f.id) || '';
  }

  function getSpriteRangeProfile(charIdOrFighter) {
    const id = getActiveRangeId(charIdOrFighter);
    if (!id) return null;
    return SPRITE48_RANGE_PROFILES[id] || LEGACY_RANGE_PROFILES[id] || null;
  }

  function getCharRangeProfile(charIdOrFighter) {
    if (!charIdOrFighter) return DEFAULT_RANGE;
    const id = getActiveRangeId(charIdOrFighter);
    return CHAR_RANGE_TABLE[id] || DEFAULT_RANGE;
  }

  /**
   * Computes exact melee hitbox dimensions { rx, ry, ox, profile, spriteProfile, moveScale }
   * for a fighter & moveState using real sprite-measured HD48 reach profiles.
   * Guarantees melee hitboxes match drawWeaponArcs 1:1 while staying in gameplay-safe bounds (78..172px)!
   */
  function getFighterReach(f, moveState) {
    const prof = getCharRangeProfile(f);
    const sp = getSpriteRangeProfile(f);
    const sc = MOVE_REACH_SCALE[moveState] || MOVE_REACH_SCALE.atk1;
    const usesAwakenTable = !!(f && f.awakened && f.def && f.def.awakenSpriteId &&
      (CHAR_RANGE_TABLE[f.def.awakenSpriteId] || SPRITE48_RANGE_PROFILES[f.def.awakenSpriteId] || LEGACY_RANGE_PROFILES[f.def.awakenSpriteId]));
    const awkAdd = (f && f.awakened && !usesAwakenTable) ? (prof.awakenReachBonus || 12) : 0;

    const rawMeleeRx = sp ? sp[0] : prof.meleeReach;
    const rawMeleeRy = sp ? sp[1] : prof.meleeH;
    const baseReach = rawMeleeRx + awkAdd;

    // Per-character directional melee adjustments measured from Row 2 cells (16..23)
    let dirRxMult = 1.0;
    let dirRyMult = 1.0;
    if (sp) {
      if (moveState === 'fwdAtk') {
        dirRxMult = sp[4]; // cell 23 forward lunge
      } else if (moveState === 'upAtk' || moveState === 'upAtk2' || moveState === 'upAtk3' ||
                 moveState === 'airAtk' || moveState === 'airAtk2' || moveState === 'airAtk3') {
        dirRxMult = 0.45 + 0.55 * sp[2]; // cells 20..22 upward anti-air
        dirRyMult = sp[2];
      } else if (moveState === 'downAtk' || moveState === 'downAtk2' || moveState === 'downAtk3' ||
                 moveState === 'airDownAtk') {
        dirRxMult = sp[3]; // cells 18..19 low sweep
        dirRyMult = 0.65 + 0.35 * sp[3];
      }
    }

    const rx = Math.round(Math.max(78, Math.min(172, baseReach * sc.rx * dirRxMult)));
    const ry = Math.round(Math.max(66, Math.min(168, rawMeleeRy * sc.ry * dirRyMult)));
    const ox = Math.round(rx * sc.ox);
    return { rx, ry, ox, baseReach, profile: prof, spriteProfile: sp, moveScale: sc };
  }

  /**
   * Scales a newly created special/ultimate projectile according to sprite-measured
   * Row 3 / Row 4 / Row 5 jutsu footprints (U, W+U, S+U, I, W+I, S+I) + CHAR_RANGE_TABLE.
   */
  function applyRangeToProjectile(f, proj, tier) {
    if (!f || !proj) return proj;
    const prof = getCharRangeProfile(f);
    const sp = getSpriteRangeProfile(f);
    const st = f.state || '';
    const isUlt = !!proj.isUlt || tier === 'ult' ||
      tier === 'super' || tier === 'upSuper' || tier === 'downSuper' || tier === 'airSuper' ||
      st === 'super' || st === 'upSuper' || st === 'downSuper' || st === 'airSuper';

    if (isUlt) {
      const ur = prof.ultRange;
      let rawW = ur.wMult;
      if (sp) {
        if (st === 'upSuper' || tier === 'upSuper') rawW = sp[9];       // W+I
        else if (st === 'downSuper' || tier === 'downSuper') rawW = sp[10]; // S+I
        else rawW = sp[8];                                              // I / AIR I
      }
      const wMult = Math.max(0.85, Math.min(1.45, rawW));
      const hMult = Math.max(0.85, Math.min(1.45, 0.55 * wMult + 0.45 * ur.hMult));
      proj.w = Math.round((proj.w || 140) * wMult);
      proj.h = Math.round((proj.h || 140) * hMult);
      if (proj.beamMaxW) proj.beamMaxW = Math.round(proj.beamMaxW * wMult);
      if (proj.explodeRadius) {
        const scaledRad = Math.round(proj.explodeRadius * wMult);
        const tierRad = Math.round(ur.radius * 0.92);
        proj.explodeRadius = Math.min(340, Math.max(scaledRad, tierRad));
      }
      proj.rangeClass = ur.cls;
      proj.telegraphFrames = ur.telegraphFrames;
      proj.telegraphStyle = ur.telegraphStyle;
    } else {
      const sr = prof.specialRange;
      let rawW = sr.wMult;
      if (sp) {
        if (st === 'upSpec' || tier === 'upSpec') rawW = sp[6];         // W+U
        else if (st === 'subSpec' || tier === 'subSpec') rawW = sp[7];  // S+U
        else rawW = sp[5];                                              // U / airSpec
      }
      const wMult = Math.max(0.85, Math.min(1.45, rawW));
      const hMult = Math.max(0.85, Math.min(1.45, 0.55 * wMult + 0.45 * sr.hMult));
      proj.w = Math.round((proj.w || 64) * wMult);
      proj.h = Math.round((proj.h || 56) * hMult);
      if (proj.beamMaxW) proj.beamMaxW = Math.round(proj.beamMaxW * wMult);
      if (proj.explodeRadius) {
        proj.explodeRadius = Math.min(260, Math.round(proj.explodeRadius * wMult));
      }
      if (proj.vx) proj.vx = Number((proj.vx * sr.spdMult).toFixed(2));
      if (proj.vy && Math.abs(proj.vy) > 1.5) proj.vy = Number((proj.vy * (0.5 + 0.5 * sr.spdMult)).toFixed(2));
      proj.rangeClass = sr.cls;
      proj.telegraphFrames = sr.telegraphFrames;
    }
    return proj;
  }

  // =========================================================================
  // 4. SUPER-SILKY INPUT BUFFER, COYOTE TIME & CANCEL WINDOW SYSTEM
  // =========================================================================
  function initSilkyState(f) {
    if (!f) return f;
    if (f.visSx === undefined) f.visSx = 1;
    if (f.visSy === undefined) f.visSy = 1;
    if (f.visRot === undefined) f.visRot = 0;
    if (f.visOx === undefined) f.visOx = 0;
    if (f.visOy === undefined) f.visOy = 0;
    if (f.visSxVel === undefined) f.visSxVel = 0;
    if (f.visSyVel === undefined) f.visSyVel = 0;
    if (f.visRotVel === undefined) f.visRotVel = 0;
    if (!Array.isArray(f.afterimages)) f.afterimages = [];
    if (!f.buf) f.buf = { atk: 0, spec: 0, sup: 0, jump: 0, dash: 0 };
    if (!f.prevInp) f.prevInp = { atk: false, spec: false, sup: false, jump: false, dash: false };
    if (f.coyoteTimer === undefined) f.coyoteTimer = 0;
    if (f.dashCancelCd === undefined) f.dashCancelCd = 0;
    if (f.prevState === undefined) f.prevState = f.state || 'idle';
    if (f.lastHitstopTick === undefined) f.lastHitstopTick = 0;
    return f;
  }

  /**
   * Edge-aware 8-frame input buffer:
   * - Fresh press sets buffer to 8 frames (snappy, zero dropped inputs during hitstop/recovery).
   * - Holding a button does NOT keep refilling buffer after it's consumed, preventing accidental double-casts.
   */
  function updateInputBuffer(f, inp, bufferFrames) {
    initSilkyState(f);
    const maxF = bufferFrames || INPUT_BUFFER_FRAMES;
    const keys = ['atk', 'spec', 'sup', 'jump', 'dash'];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const pressed = !!(inp && inp[k]);
      const wasPressed = !!f.prevInp[k];
      if (pressed && !wasPressed) {
        f.buf[k] = maxF;
      } else if (f.buf[k] > 0) {
        f.buf[k]--;
      }
      f.prevInp[k] = pressed;
    }
    if (f.dashCancelCd > 0) f.dashCancelCd--;
  }

  function consumeBuffer(f, key) {
    if (f && f.buf && f.buf[key] > 0) {
      f.buf[key] = 0;
      return true;
    }
    return false;
  }

  function peekBuffer(f, key) {
    return !!(f && f.buf && f.buf[key] > 0);
  }

  /**
   * Computes crisp Bleach-vs-Naruto / Little-Fighter style cancel permissions.
   */
  const MELEE_STATES = new Set([
    'atk1', 'atk2', 'atk3', 'atk4', 'fwdAtk',
    'upAtk', 'upAtk2', 'upAtk3',
    'downAtk', 'downAtk2', 'downAtk3',
    'airAtk', 'airAtk2', 'airAtk3', 'airDownAtk'
  ]);
  const SPEC_STATES = new Set(['spec', 'upSpec', 'subSpec', 'airSpec']);
  const LAUNCH_STATES = new Set(['upAtk', 'upAtk2', 'upAtk3', 'airAtk', 'airAtk2']);
  const ACTABLE_STATES = new Set(['idle', 'walk', 'jump', 'fall', 'guard', 'charge']);

  function getCancelPermissions(f, onGround) {
    initSilkyState(f);
    if (onGround) f.coyoteTimer = COYOTE_FRAMES;
    else if (f.coyoteTimer > 0) f.coyoteTimer--;

    const isMelee = MELEE_STATES.has(f.state);
    const isSpec = SPEC_STATES.has(f.state);
    const canAct = ACTABLE_STATES.has(f.state);
    const canHitCancel = isMelee && !!f.hitConnected;
    const canSuperCancel = (isMelee || isSpec) && !!f.hitConnected;
    // Dash-cancel available on hit connect (either melee or special) when not on tiny cooldown
    const canDashCancel = (isMelee || isSpec) && !!f.hitConnected && f.dashCancelCd <= 0;
    const canJumpCancel = LAUNCH_STATES.has(f.state) && !!f.hitConnected && (f.jumpsLeft > 0);
    const canCoyoteJump = (onGround || f.coyoteTimer > 0);

    return {
      canAct,
      isMelee,
      isSpec,
      canHitCancel,
      canSuperCancel,
      canDashCancel,
      canJumpCancel,
      canCoyoteJump
    };
  }

  /**
   * Executes a super-silky Shunshin Dash-Cancel burst (resets attack recovery, spawns colored afterimages).
   */
  function triggerDashCancelBurst(battle, f, dir, sfx) {
    initSilkyState(f);
    f.dashCancelCd = 14;
    f.hitConnected = false;
    f.visSx = 1.32;
    f.visSy = 0.76;
    f.visRot = dir * 0.22;
    const col = (f.awakened ? f.def.awakenColor : f.def.themeColor) || '#38bdf8';
    const spId = getActiveSpriteId(f);
    // Burst 3 staggered residual afterimages immediately for unmistakable Shunshin flash feel!
    for (let i = 0; i < 3; i++) {
      pushAfterimage(f, {
        x: f.x - dir * (i * 14),
        y: f.y,
        facing: f.facing,
        pose: 1,
        sx: 1.24 - i * 0.06,
        sy: 0.82 + i * 0.04,
        rot: dir * 0.16,
        alpha: 0.68 - i * 0.14,
        color: col,
        spriteId: spId
      });
    }
    if (battle && Array.isArray(battle.vfxBursts)) {
      battle.vfxBursts.push({
        sheet: 'impact_storm', cell: 2,
        x: f.x, y: f.y - 44, size: 108, grow: 1.35,
        life: 11, maxLife: 11, flipX: dir < 0, rot: 0
      });
    }
    if (sfx && typeof sfx.play === 'function') sfx.play('dash');
  }

  // =========================================================================
  // 5. SPRING-DAMPED MOTION INTERPOLATION, ANTICIPATION & AFTERIMAGES
  // =========================================================================
  function pushAfterimage(f, entry) {
    initSilkyState(f);
    f.afterimages.push({
      x: entry.x,
      y: entry.y,
      facing: entry.facing,
      pose: entry.pose,
      sx: entry.sx || 1,
      sy: entry.sy || 1,
      rot: entry.rot || 0,
      alpha: entry.alpha !== undefined ? entry.alpha : 0.56,
      maxAlpha: entry.alpha !== undefined ? entry.alpha : 0.56,
      color: entry.color || ((f.awakened ? f.def.awakenColor : f.def.themeColor) || '#38bdf8'),
      spriteId: entry.spriteId || getActiveSpriteId(f)
    });
    while (f.afterimages.length > MAX_AFTERIMAGES) {
      f.afterimages.shift();
    }
  }

  /**
   * Computes crisp anticipation (wind-up), active lunge, and follow-through visual transforms.
   * Returns { sx, sy, rot, ox, oy } in fighter-local coordinates (facing already applied).
   */
  function computeAttackMotionTransform(f) {
    const st = f.state;
    const dur = Math.max(1, f.stateDur || 16);
    const p = Math.max(0, Math.min(1, 1 - (f.stateTimer / dur)));
    let sx = 1, sy = 1, rot = 0, ox = 0, oy = 0;

    if (st === 'idle') {
      const breath = Math.sin((f.animTick || 0) * 0.13);
      sy = 1 + breath * 0.032;
      sx = 1 - breath * 0.018;
    } else if (st === 'walk') {
      const stride = Math.sin((f.animTick || 0) * 0.42);
      oy = -Math.abs(stride) * 5.2;
      rot = 0.09 + Math.min(0.10, Math.abs(f.vx || 0) * 0.012);
      sx = 1 + Math.abs(stride) * 0.04;
      sy = 1 - Math.abs(stride) * 0.03;
    } else if (st === 'dash') {
      sx = 1.20; sy = 0.85; rot = 0.18; ox = 8;
    } else if (st === 'jump') {
      const upRatio = Math.min(1, Math.max(0, -(f.vy || 0) / 14));
      sx = 0.86 + (1 - upRatio) * 0.12;
      sy = 1.18 - (1 - upRatio) * 0.14;
      rot = Math.min(0.14, Math.abs(f.vx || 0) * 0.015);
    } else if (st === 'fall') {
      const fallRatio = Math.min(1, Math.max(0, (f.vy || 0) / 15));
      sx = 0.90 + (1 - fallRatio) * 0.08;
      sy = 1.12 - (1 - fallRatio) * 0.08;
      rot = -0.06;
    } else if (st === 'knockdown') {
      rot = -Math.PI * 0.38; oy = -14; sx = 1.06; sy = 0.92;
    } else if (st === 'hurt') {
      rot = -0.22; sx = 0.88; sy = 1.12; ox = -6;
    } else if (MELEE_STATES.has(st)) {
      // Three-phase anime motion curve: Windup -> Explosive Lunge -> Follow-through!
      const isHeavy = (st === 'atk4' || st === 'upAtk3' || st === 'downAtk3' || st === 'airAtk3' || st === 'fwdAtk');
      const isUp = st.startsWith('upAtk');
      const isDown = st.startsWith('downAtk');
      const isAirDive = st === 'airDownAtk';

      if (p < 0.22) {
        // Anticipation coil
        const w = p / 0.22;
        sx = 1 + w * (isHeavy ? 0.12 : 0.07);
        sy = 1 - w * (isHeavy ? 0.12 : 0.07);
        rot = -w * (isHeavy ? 0.18 : 0.11);
        ox = -w * (isHeavy ? 10 : 6);
        oy = isDown ? w * 7 : 0;
      } else if (p < 0.56) {
        // Peak extension snap
        const k = Math.sin(((p - 0.22) / 0.34) * Math.PI);
        sx = 1 + k * (isHeavy ? 0.22 : 0.14);
        sy = 1 - k * (isHeavy ? 0.14 : 0.08);
        rot = isUp ? (-0.20 * k) : (isAirDive ? (0.52 * k) : ((isHeavy ? 0.26 : 0.16) * k));
        ox = k * (isHeavy ? 20 : 12);
        oy = isUp ? (-10 * k) : (isDown ? 8 * k : 0);
      } else {
        // Elastic follow-through recovery
        const r = 1 - (p - 0.56) / 0.44;
        const ease = r * r;
        sx = 1 + ease * 0.06;
        sy = 1 - ease * 0.04;
        rot = (isUp ? -0.08 : (isAirDive ? 0.28 : 0.10)) * ease;
        ox = (isHeavy ? 8 : 4) * ease;
        oy = isDown ? 4 * ease : 0;
      }
    } else if (SPEC_STATES.has(st) || st === 'super' || st === 'upSuper' || st === 'downSuper' || st === 'airSuper') {
      if (p < 0.26) {
        const w = p / 0.26;
        sx = 1 + 0.10 * w; sy = 1 - 0.10 * w; rot = -0.10 * w; ox = -5 * w;
      } else {
        const s = Math.sin(Math.min(1, (p - 0.26) / 0.35) * Math.PI);
        sx = 1 + 0.16 * s; sy = 1 - 0.10 * s; rot = 0.15 * s; ox = 11 * s;
      }
    }

    return { sx, sy, rot, ox, oy };
  }

  /**
   * Spring-damped per-frame visual physics update + automatic afterimage trail generation.
   */
  function updateSilkyVisuals(f, getPoseFn) {
    initSilkyState(f);

    // Critically-damped spring toward neutral (1, 1, 0) for buttery squash/stretch!
    const stiffness = 0.28;
    const damping = 0.62;
    f.visSxVel = (f.visSxVel + (1 - f.visSx) * stiffness) * damping;
    f.visSyVel = (f.visSyVel + (1 - f.visSy) * stiffness) * damping;
    f.visRotVel = (f.visRotVel + (0 - f.visRot) * 0.26) * 0.64;

    f.visSx += f.visSxVel;
    f.visSy += f.visSyVel;
    f.visRot += f.visRotVel;
    f.visOx += (0 - f.visOx) * 0.28;
    f.visOy += (0 - f.visOy) * 0.28;

    // Clamp extreme deformation so sprites always look sharp
    f.visSx = Math.max(0.68, Math.min(1.42, f.visSx));
    f.visSy = Math.max(0.68, Math.min(1.42, f.visSy));

    // Spawn tinted afterimages during high-speed moves, combos, dash, or awakening
    const highSpeed = Math.abs(f.vx || 0) > 7.5 || Math.abs(f.vy || 0) > 11.5;
    const trailState = (
      f.state === 'dash' || f.state === 'fwdAtk' || f.state === 'atk4' ||
      f.state === 'upAtk' || f.state === 'upAtk2' || f.state === 'upAtk3' ||
      f.state === 'downAtk2' || f.state === 'downAtk3' ||
      f.state === 'airAtk2' || f.state === 'airAtk3' || f.state === 'airDownAtk' ||
      f.state === 'subSpec' || f.state === 'super' || f.state === 'upSuper' || f.state === 'downSuper' || f.state === 'airSuper'
    );
    const spawnCadence = (f.state === 'dash' || f.state === 'fwdAtk') ? 2 : (f.awakened ? 2 : 3);
    if ((trailState || (f.awakened && highSpeed)) && ((f.animTick || 0) % spawnCadence === 0)) {
      const m = computeAttackMotionTransform(f);
      const pose = typeof getPoseFn === 'function' ? getPoseFn(f) : (f.lastPose || 1);
      pushAfterimage(f, {
        x: f.x,
        y: f.y,
        facing: f.facing,
        pose,
        sx: f.visSx * m.sx,
        sy: f.visSy * m.sy,
        rot: f.visRot * f.facing + m.rot,
        alpha: f.state === 'dash' ? 0.58 : (f.awakened ? 0.52 : 0.46),
        color: (f.awakened ? f.def.awakenColor : f.def.themeColor) || '#38bdf8',
        spriteId: getActiveSpriteId(f)
      });
    }

    // Fade afterimages smoothly
    for (let i = f.afterimages.length - 1; i >= 0; i--) {
      f.afterimages[i].alpha -= 0.075;
      if (f.afterimages[i].alpha <= 0.02) {
        f.afterimages.splice(i, 1);
      }
    }

    f.prevState = f.state;
  }

  // Reusable 160x160 scratch canvas for zero-allocation tinted afterimage rendering (60fps!)
  let _tintCanvas = null;
  let _tintCtx = null;
  function _ensureTintCanvas() {
    if (_tintCanvas) return _tintCanvas;
    if (typeof document === 'undefined') return null;
    _tintCanvas = document.createElement('canvas');
    _tintCanvas.width = 160;
    _tintCanvas.height = 160;
    _tintCtx = _tintCanvas.getContext('2d');
    if (_tintCtx) _tintCtx.imageSmoothingEnabled = false;
    return _tintCanvas;
  }

  /**
   * Renders theme-color-tinted silky afterimages (Bleach vs Naruto / Little Fighter style)
   * without expensive per-frame ctx.filter calls.
   */
  function drawSilkyAfterimages(c, f, imgSprites, cellW, cellH, drawW, drawH) {
    if (!c || !f || !Array.isArray(f.afterimages) || f.afterimages.length === 0) return;
    const cw = cellW || 50, ch = cellH || 44, dw = drawW || 158, dh = drawH || 139;
    const scratch = _ensureTintCanvas();

    for (let i = 0; i < f.afterimages.length; i++) {
      const ai = f.afterimages[i];
      const spId = ai.spriteId || getActiveSpriteId(f, imgSprites);
      const sheet = imgSprites ? (imgSprites[spId] || imgSprites[f.def.id]) : null;
      if (!sheet || !sheet.complete) continue;

      c.save();
      c.imageSmoothingEnabled = false;
      c.translate(Math.round(ai.x), Math.round(ai.y));
      c.scale(ai.facing, 1);
      if (ai.rot) c.rotate(ai.rot);
      c.scale(ai.sx || 1, ai.sy || 1);

      if (scratch && _tintCtx) {
        _tintCtx.clearRect(0, 0, 160, 160);
        _tintCtx.globalCompositeOperation = 'source-over';
        _tintCtx.imageSmoothingEnabled = false;
        _tintCtx.drawImage(sheet, (ai.pose || 0) * cw, 0, cw, ch, 1, 160 - dh, dw, dh);
        _tintCtx.globalCompositeOperation = 'source-in';
        _tintCtx.fillStyle = ai.color || '#38bdf8';
        _tintCtx.fillRect(0, 0, 160, 160);
        _tintCtx.globalCompositeOperation = 'source-over';

        // Crisp colored silhouette + faint inner sprite core
        c.globalAlpha = ai.alpha * 0.62;
        c.drawImage(scratch, -dw * 0.5 - 1, -160 + 6);
        c.globalAlpha = ai.alpha * 0.24;
        c.drawImage(sheet, (ai.pose || 0) * cw, 0, cw, ch, -dw * 0.5, -dh + 6, dw, dh);
      } else {
        c.globalAlpha = ai.alpha * 0.45;
        c.drawImage(sheet, (ai.pose || 0) * cw, 0, cw, ch, -dw * 0.5, -dh + 6, dw, dh);
      }
      c.restore();
    }
  }

  // =========================================================================
  // 6. HITBOX-EXACT HD-2D WEAPON / FIST / JUTSU ARC RENDERER (drawWeaponArcs)
  // =========================================================================
  function spawnWeaponArc(battle, f, moveState, customRx, customRy) {
    if (!battle || !f) return null;
    if (!Array.isArray(battle.weaponArcs)) battle.weaponArcs = [];

    const info = getFighterReach(f, moveState);
    const rx = customRx || info.rx;
    const ry = customRy || info.ry;
    const prof = info.profile;
    const isHeavy = (moveState === 'atk4' || moveState === 'upAtk3' || moveState === 'downAtk3' || moveState === 'airAtk3' || moveState === 'fwdAtk' || moveState === 'airDownAtk');
    const isUp = moveState.startsWith('upAtk');
    const isDown = moveState.startsWith('downAtk') || moveState === 'airDownAtk';
    const life = isHeavy ? 14 : 10;

    // Angle sweep tuned per directional branch so every attack feels visually distinct!
    let startA = -1.25, endA = 0.85, yOff = -46;
    if (moveState === 'atk2') { startA = 1.05; endA = -1.15; yOff = -48; }
    else if (moveState === 'atk3') { startA = -1.45; endA = 1.15; yOff = -50; }
    else if (moveState === 'atk4') { startA = -1.75; endA = 1.35; yOff = -48; }
    else if (moveState === 'fwdAtk') { startA = -0.52; endA = 0.52; yOff = -46; }
    else if (isUp) { startA = 0.85; endA = -1.95; yOff = -54; }
    else if (isDown) { startA = -0.35; endA = 1.25; yOff = -24; }
    else if (moveState.startsWith('airAtk')) { startA = -1.5; endA = 1.25; yOff = -44; }

    const isAwk = !!(f && f.awakened);
    const susanooAwkIds = new Set(['sasuke', 'rinne_sasuke', 'adult_sasuke', 'itachi', 'shisui', 'madara', 'kakashi', 'indra']);
    let arcStyle = prof.arcStyle;
    if (isAwk && susanooAwkIds.has(f.def && f.def.id)) {
      arcStyle = 'greatblade';
    }

    const arc = {
      x: f.x,
      y: f.y + yOff,
      facing: f.facing,
      rx, // Exact 1:1 horizontal reach matching checkMeleeHit!
      ry,
      style: arcStyle,
      color: (isAwk && f.def && f.def.awakenColor) ? f.def.awakenColor : prof.arcColor,
      core: isAwk ? '#ffffff' : (prof.arcCore || '#ffffff'),
      startA,
      endA,
      isHeavy: isHeavy || isAwk,
      isAwakened: isAwk,
      isThrust: moveState === 'fwdAtk',
      isLow: isDown,
      isUp,
      moveState,
      life: isAwk ? life + 2 : life,
      maxLife: isAwk ? life + 2 : life
    };

    battle.weaponArcs.push(arc);
    while (battle.weaponArcs.length > MAX_WEAPON_ARCS) {
      battle.weaponArcs.shift();
    }
    return arc;
  }

  function updateWeaponArcs(battle) {
    if (!battle || !Array.isArray(battle.weaponArcs)) return;
    for (let i = battle.weaponArcs.length - 1; i >= 0; i--) {
      battle.weaponArcs[i].life--;
      if (battle.weaponArcs[i].life <= 0) {
        battle.weaponArcs.splice(i, 1);
      }
    }
  }

  /**
   * Draws a single HD-2D crescent/weapon/fist/jutsu arc whose outer tip reaches
   * EXACTLY arc.rx pixels in front of the fighter! Zero Chinese text.
   */
  function drawWeaponArc(c, arc) {
    if (!c || !arc) return;
    const prog = 1 - arc.life / Math.max(1, arc.maxLife);
    const alpha = Math.max(0, Math.min(1, (arc.life / arc.maxLife) * 1.45));
    const reach = arc.rx;
    const halfH = Math.max(24, arc.ry * 0.48);

    c.save();
    c.translate(Math.round(arc.x), Math.round(arc.y));
    c.scale(arc.facing, 1);
    c.globalAlpha = alpha;

    const style = arc.style;

    if (style === 'shadow_spike') {
      // Nara jagged black shadow tendrils reaching exactly `reach` px
      const ext = reach * Math.min(1, 0.45 + prog * 0.9);
      c.fillStyle = '#09090b';
      c.strokeStyle = arc.core;
      c.lineWidth = arc.isHeavy ? 2.8 : 2;
      c.beginPath();
      c.moveTo(6, 18);
      c.lineTo(ext * 0.42, 4 - (arc.isUp ? 28 : 0));
      c.lineTo(ext * 0.65, 14 - (arc.isUp ? 42 : 0));
      c.lineTo(ext, -6 - (arc.isUp ? 58 : 0));
      c.lineTo(ext * 0.62, 22 - (arc.isUp ? 24 : 0));
      c.lineTo(ext * 0.35, 16);
      c.closePath();
      c.fill();
      c.stroke();
    } else if (style === 'sand_hand') {
      // Gaara sweeping golden sand claw wave with gritty dust pixels
      const outerR = reach;
      const innerR = reach * 0.56;
      c.fillStyle = arc.color;
      c.beginPath();
      c.ellipse(outerR * 0.25, 0, outerR * 0.75, halfH, 0, arc.startA, arc.endA, arc.endA < arc.startA);
      c.ellipse(outerR * 0.18, 0, innerR * 0.62, halfH * 0.66, 0, arc.endA, arc.startA, arc.endA > arc.startA);
      c.closePath();
      c.fill();
      // Granular sand claw streaks
      c.strokeStyle = arc.core;
      c.lineWidth = arc.isHeavy ? 4 : 2.5;
      for (let g = 0; g < 4; g++) {
        const rr = reach * (0.62 + g * 0.12);
        c.beginPath();
        c.arc(reach * 0.1, (g - 1.5) * 8, rr * 0.85, arc.startA * 0.7, arc.endA * 0.7, arc.endA < arc.startA);
        c.stroke();
      }
    } else if (style === 'fang_spin') {
      // Kiba twin spiraling Fang-over-Fang white/orange tornado cones
      const len = reach * Math.min(1, 0.55 + prog * 0.75);
      c.strokeStyle = arc.color;
      c.lineWidth = arc.isHeavy ? 8 : 5;
      for (let s = 0; s < 2; s++) {
        const yB = s === 0 ? -12 : 12;
        c.beginPath();
        c.moveTo(8, yB);
        for (let t = 1; t <= 8; t++) {
          const frac = t / 8;
          const xx = 8 + frac * (len - 8);
          const yy = yB + Math.sin(frac * Math.PI * 3 + prog * 10 + s * Math.PI) * (14 * (1 - frac * 0.55));
          c.lineTo(xx, yy);
        }
        c.stroke();
        c.strokeStyle = arc.core;
        c.lineWidth = 2.5;
      }
    } else if (style === 'gentle_fist') {
      // Hyuga precision chakra palm rings + 8-trigram angular ticks
      const cx = reach * 0.58;
      const rad = Math.min(reach * 0.44, halfH * 0.95) * (0.72 + prog * 0.36);
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = arc.color;
      c.lineWidth = arc.isHeavy ? 5 : 3;
      c.beginPath();
      c.ellipse(cx, 0, rad * 0.78, rad, 0, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = arc.core;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(12, 0);
      c.lineTo(reach, 0);
      c.stroke();
      // 8 radial trigram dashes
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + prog * 0.8;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * rad * 0.55, Math.sin(a) * rad * 0.7);
        c.lineTo(cx + Math.cos(a) * rad * 0.96, Math.sin(a) * rad * 1.12);
        c.stroke();
      }
    } else if (style === 'bug_cloud') {
      // Shino swarming kikaichu arc + dark violet chakra wave
      c.strokeStyle = arc.color;
      c.lineWidth = arc.isHeavy ? 10 : 6;
      c.beginPath();
      c.ellipse(reach * 0.2, 0, reach * 0.8, halfH * 0.85, 0, arc.startA, arc.endA, arc.endA < arc.startA);
      c.stroke();
      c.fillStyle = '#09090b';
      for (let b = 0; b < 12; b++) {
        const frac = b / 12;
        const ang = arc.startA + (arc.endA - arc.startA) * frac;
        const rad = reach * (0.52 + ((b * 17) % 10) * 0.048);
        const bx = reach * 0.16 + Math.cos(ang) * rad * 0.84;
        const by = Math.sin(ang) * halfH * 0.88;
        c.fillRect(Math.round(bx) - 2, Math.round(by) - 2, 4, 4);
      }
    } else if (style === 'weapon_fan') {
      // Tenten / Haku / Minato steel kunai/blade fan arc
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = arc.color;
      c.lineWidth = arc.isHeavy ? 7 : 4.5;
      c.beginPath();
      c.ellipse(reach * 0.15, 0, reach * 0.85, halfH * 0.9, 0, arc.startA, arc.endA, arc.endA < arc.startA);
      c.stroke();
      // Crisp pixel kunai/needle silhouettes along the outer reach edge
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = arc.core;
      for (let k = 0; k < 5; k++) {
        const ang = arc.startA + (arc.endA - arc.startA) * (k / 4);
        const kx = reach * 0.15 + Math.cos(ang) * reach * 0.82;
        const ky = Math.sin(ang) * halfH * 0.85;
        c.save();
        c.translate(kx, ky);
        c.rotate(ang);
        c.beginPath();
        c.moveTo(-8, -2.5);
        c.lineTo(10, 0);
        c.lineTo(-8, 2.5);
        c.closePath();
        c.fill();
        c.restore();
      }
    } else if (style === 'bone_claw') {
      // Six-Tails Bone-Cloak / Kurama savage 3-claw crimson & ivory bone tear spanning exact `reach` px
      const ext = reach * Math.min(1, 0.52 + prog * 0.82);
      c.lineCap = 'round';
      for (let cl = -1; cl <= 1; cl++) {
        const yOffClaw = cl * (halfH * 0.34);
        c.strokeStyle = arc.color;
        c.lineWidth = arc.isHeavy ? 10 : 7;
        c.beginPath();
        c.moveTo(10, yOffClaw - cl * 6);
        c.quadraticCurveTo(ext * 0.52, yOffClaw - 14 + cl * 4, ext, yOffClaw + 10);
        c.stroke();
        c.strokeStyle = arc.core;
        c.lineWidth = arc.isHeavy ? 3.5 : 2.2;
        c.stroke();
      }
    } else if (style === 'wood_vine' || style === 'puppet_iron') {
      // Extending lash / iron sand / chakra string whip reaching exact `reach` px
      const ext = reach * Math.min(1, 0.5 + prog * 0.85);
      c.strokeStyle = arc.color;
      c.lineWidth = arc.isHeavy ? 9 : 6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(8, 2);
      c.quadraticCurveTo(ext * 0.5, arc.isUp ? -halfH * 0.9 : (arc.isLow ? halfH * 0.6 : -18), ext, arc.isUp ? -halfH * 0.65 : 0);
      c.stroke();
      c.strokeStyle = arc.core;
      c.lineWidth = 2.5;
      c.stroke();
    } else {
      // Universal crisp anime crescent for 'blade', 'greatblade', 'gates', 'rasen_brawl',
      // 'flower_mind', 'boulder_slam', 'wind_paper', 'clay_fire', 'otsutsuki_rod'
      c.globalCompositeOperation = 'lighter';
      const isWideCrescent = (style === 'greatblade' || style === 'gates' || style === 'boulder_slam' || style === 'otsutsuki_rod');
      const thick = (arc.isHeavy ? 18 : 11) * (isWideCrescent ? 1.35 : 1.0) * (1 - prog * 0.35);

      if (arc.isThrust) {
        // Directional piercing thrust lance spanning exactly `reach` px!
        const len = reach * Math.min(1, 0.55 + prog * 0.7);
        c.fillStyle = arc.color;
        c.beginPath();
        c.moveTo(8, -thick * 0.7);
        c.lineTo(len, 0);
        c.lineTo(8, thick * 0.7);
        c.lineTo(22, 0);
        c.closePath();
        c.fill();
        c.fillStyle = arc.core;
        c.beginPath();
        c.moveTo(16, -thick * 0.3);
        c.lineTo(len * 0.96, 0);
        c.lineTo(16, thick * 0.3);
        c.closePath();
        c.fill();
      } else {
        // Sweeping HD-2D crescent whose outer tip touches x = reach!
        const ox = reach * 0.16;
        const radX = reach - ox;
        const radY = halfH * (isWideCrescent ? 1.05 : 0.92);
        const ccw = arc.endA < arc.startA;

        // Outer glowing sweep band
        c.strokeStyle = arc.color;
        c.lineWidth = thick;
        c.lineCap = 'round';
        c.beginPath();
        c.ellipse(ox, 0, radX * 0.92, radY, 0, arc.startA, arc.endA, ccw);
        c.stroke();

        // Razor-sharp inner white/bright core arc
        c.strokeStyle = arc.core;
        c.lineWidth = Math.max(2.5, thick * 0.36);
        c.beginPath();
        c.ellipse(ox + 3, 0, radX * 0.96, radY * 0.96, 0, arc.startA, arc.endA, ccw);
        c.stroke();

        // Extra shockwave ring for Gates / Boulder / Otsutsuki heavy finishers or Awakened hits
        if ((arc.isHeavy && isWideCrescent) || arc.isAwakened) {
          c.strokeStyle = arc.color;
          c.lineWidth = arc.isAwakened ? 4 : 3;
          c.beginPath();
          c.ellipse(reach * 0.68, 0, 14 + prog * 34, halfH * 0.82, 0, 0, Math.PI * 2);
          c.stroke();
        }
      }
    }

    // Awakened state: extra outer energy crescent edge spanning exact reach
    if (arc.isAwakened) {
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = arc.color;
      c.globalAlpha = alpha * 0.55;
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(reach * 0.14, 0, reach * 0.86, halfH * 1.08, 0, arc.startA, arc.endA, arc.endA < arc.startA);
      c.stroke();
    }

    c.restore();
  }

  function drawWeaponArcs(c, battle) {
    if (!c || !battle || !Array.isArray(battle.weaponArcs)) return;
    for (let i = 0; i < battle.weaponArcs.length; i++) {
      drawWeaponArc(c, battle.weaponArcs[i]);
    }
  }

  // =========================================================================
  // 7. HD-2D DANGER TELEGRAPH WARNING SYSTEM (ZERO CHINESE TEXT!)
  // =========================================================================
  /**
   * Spawns a ground/lane HD-2D danger telegraph warning for wide/cataclysm skills
   * so opponents can react with double-jump, platform climb, Shunshin dash, or substitution!
   */
  function spawnTelegraph(battle, opts) {
    if (!battle) return null;
    if (!Array.isArray(battle.telegraphs)) battle.telegraphs = [];
    const frames = Math.max(12, opts.frames || 24);
    const tg = {
      kind: opts.kind || 'circle', // 'circle' | 'skyDrop' | 'beamLane' | 'shockwave'
      x: opts.x || 640,
      y: opts.y || 472,
      w: opts.w || 220,
      h: opts.h || 110,
      radius: opts.radius || 180,
      dir: opts.dir || 1,
      color: opts.color || '#ef4444',
      accent: opts.accent || '#facc15',
      timer: frames,
      maxTimer: frames,
      onComplete: typeof opts.onComplete === 'function' ? opts.onComplete : null,
      fired: false
    };
    battle.telegraphs.push(tg);
    while (battle.telegraphs.length > MAX_TELEGRAPHS) {
      battle.telegraphs.shift();
    }
    return tg;
  }

  function updateTelegraphs(battle) {
    if (!battle || !Array.isArray(battle.telegraphs)) return;
    for (let i = battle.telegraphs.length - 1; i >= 0; i--) {
      const tg = battle.telegraphs[i];
      tg.timer--;
      if (tg.timer <= 0) {
        if (!tg.fired && tg.onComplete) {
          tg.fired = true;
          try { tg.onComplete(tg); } catch (_) { /* keep 60fps safe */ }
        }
        battle.telegraphs.splice(i, 1);
      }
    }
  }

  /**
   * Draws pulsing HD-2D danger zones (red/gold rings, shrinking countdown reticle,
   * directional chevrons, and `!` / `!!` symbol — STRICTLY ZERO CHINESE TEXT!).
   */
  function drawTelegraphs(c, battle, groundY) {
    if (!c || !battle || !Array.isArray(battle.telegraphs) || battle.telegraphs.length === 0) return;
    const gy = groundY || 472;
    const tk = battle.ambientTick || 0;

    for (let i = 0; i < battle.telegraphs.length; i++) {
      const tg = battle.telegraphs[i];
      const prog = 1 - Math.max(0, tg.timer) / Math.max(1, tg.maxTimer);
      const blink = (Math.floor(tk / 3) % 2 === 0);
      const urgent = prog > 0.65;

      c.save();
      if (tg.kind === 'beamLane') {
        // Horizontal piercing beam warning lane
        const len = Math.max(260, tg.w * 2.4);
        const startX = tg.x;
        const endX = tg.x + tg.dir * len;
        const minX = Math.min(startX, endX);
        const laneH = Math.max(46, tg.h * 0.72);
        const topY = tg.y - laneH * 0.5;

        c.fillStyle = urgent ? 'rgba(239,68,68,0.22)' : 'rgba(250,204,21,0.14)';
        c.fillRect(minX, topY, len, laneH);

        // Dashed top/bottom danger rails
        c.strokeStyle = blink ? tg.color : tg.accent;
        c.lineWidth = urgent ? 3 : 2;
        c.setLineDash([12, 8]);
        c.beginPath();
        c.moveTo(minX, topY); c.lineTo(minX + len, topY);
        c.moveTo(minX, topY + laneH); c.lineTo(minX + len, topY + laneH);
        c.stroke();
        c.setLineDash([]);

        // Animated directional chevron arrows (>>>)
        c.strokeStyle = '#fef08a';
        c.lineWidth = 3;
        const shift = ((tk * 7) % 48);
        for (let step = 28; step < len - 24; step += 48) {
          const cx = startX + tg.dir * (step + shift * 0.6);
          c.beginPath();
          c.moveTo(cx - tg.dir * 8, tg.y - 10);
          c.lineTo(cx + tg.dir * 6, tg.y);
          c.lineTo(cx - tg.dir * 8, tg.y + 10);
          c.stroke();
        }

        // Crisp "!" hazard marker at origin
        c.fillStyle = blink ? '#ef4444' : '#fde047';
        c.font = '900 22px monospace';
        c.textAlign = 'center';
        c.fillText('!!', startX + tg.dir * 26, topY - 8);
      } else {
        // 'circle' | 'skyDrop' | 'shockwave' — Ground elliptical danger reticle + countdown ring!
        const rad = Math.max(70, tg.radius || tg.w * 0.5);
        const gx = Math.round(tg.x);
        const gTargetY = tg.kind === 'skyDrop' ? gy : Math.min(gy, Math.max(180, tg.y));

        // Translucent crimson/gold ground danger fill
        c.fillStyle = urgent ? 'rgba(239,68,68,0.26)' : 'rgba(250,204,21,0.16)';
        c.beginPath();
        c.ellipse(gx, gTargetY, rad, rad * 0.22, 0, 0, Math.PI * 2);
        c.fill();

        // Outer exact-radius dashed perimeter
        c.strokeStyle = blink ? '#ef4444' : '#facc15';
        c.lineWidth = urgent ? 3.5 : 2.5;
        c.setLineDash([10, 6]);
        c.beginPath();
        c.ellipse(gx, gTargetY, rad, rad * 0.22, 0, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);

        // Inner converging impact countdown ring (reaches outer edge or center right at impact!)
        const innerR = tg.kind === 'shockwave' ? (rad * prog) : (rad * (1 - prog * 0.82));
        c.strokeStyle = '#ffffff';
        c.lineWidth = 2.5;
        c.beginPath();
        c.ellipse(gx, gTargetY, Math.max(8, innerR), Math.max(3, innerR * 0.22), 0, 0, Math.PI * 2);
        c.stroke();

        // Vertical sky-drop light column for meteors / cubes / Kirin / Chibaku Tensei
        if (tg.kind === 'skyDrop') {
          const grad = c.createLinearGradient(gx, 0, gx, gTargetY);
          grad.addColorStop(0, 'rgba(239,68,68,0.02)');
          grad.addColorStop(1, urgent ? 'rgba(239,68,68,0.34)' : 'rgba(250,204,21,0.20)');
          c.fillStyle = grad;
          c.fillRect(gx - rad * 0.65, 20, rad * 1.3, gTargetY - 20);
        }

        // Crisp "!!" danger beacon above center (ZERO Chinese text!)
        const bounce = Math.sin(tk * 0.45) * 4;
        c.fillStyle = '#09090b';
        c.beginPath();
        c.moveTo(gx, gTargetY - 64 + bounce);
        c.lineTo(gx - 15, gTargetY - 38 + bounce);
        c.lineTo(gx + 15, gTargetY - 38 + bounce);
        c.closePath();
        c.fill();
        c.strokeStyle = blink ? '#ef4444' : '#fde047';
        c.lineWidth = 2.5;
        c.stroke();
        c.fillStyle = '#fef08a';
        c.font = '900 16px monospace';
        c.textAlign = 'center';
        c.fillText('!', gx, gTargetY - 43 + bounce);
      }
      c.restore();
    }
  }

  // =========================================================================
  // 8. PRECISION HITSTOP, SHAKE & IMPACT FEEL HELPER
  // =========================================================================
  function computeHitstop(moveState, options) {
    const opts = options || {};
    if (opts.hitstop) return opts.hitstop;
    if (opts.isUlt) return 11;
    if (opts.guardBreak) return 8;
    const sc = MOVE_REACH_SCALE[moveState];
    if (sc) return sc.hitstop;
    return opts.heavy ? 7 : 3;
  }

  function applySilkyHitFeel(battle, attacker, defender, moveState, options) {
    const opts = options || {};
    initSilkyState(attacker);
    initSilkyState(defender);
    const sc = MOVE_REACH_SCALE[moveState] || null;
    const hs = computeHitstop(moveState, opts);
    const shake = opts.shake || (opts.isUlt ? 18 : (sc ? sc.shake : (opts.heavy ? 12 : 5)));
    const punch = opts.camPunch || (opts.isUlt ? 0.14 : (sc ? sc.camPunch : (opts.heavy ? 0.085 : 0.03)));

    if (battle) {
      battle.hitstop = Math.max(battle.hitstop || 0, hs);
      battle.shake = Math.max(battle.shake || 0, shake);
      battle.camPunch = Math.max(battle.camPunch || 0, punch);
    }

    // Crisp visual punch-squash on defender + subtle follow-through stretch on attacker
    defender.visSx = opts.heavy || opts.isUlt ? 0.72 : 0.82;
    defender.visSy = opts.heavy || opts.isUlt ? 1.28 : 1.18;
    defender.visRot = -defender.facing * (opts.heavy ? 0.24 : 0.14);

    attacker.visSx = opts.heavy ? 1.16 : 1.08;
    attacker.visSy = opts.heavy ? 0.88 : 0.94;
    return { hitstop: hs, shake, camPunch: punch };
  }

  // =========================================================================
  // 9. SUMMARY / DIAGNOSTIC HELPER (Used by Audit & Core Integrator)
  // =========================================================================
  function getRangeDistributionStats(charIds) {
    const ids = charIds || Object.keys(CHAR_RANGE_TABLE);
    const stats = {
      total: ids.length,
      meleeTiers: { short: 0, mid: 0, long: 0 },
      specialClasses: { tight: 0, mid: 0, wide: 0 },
      ultClasses: { precision: 0, beam: 0, cataclysm: 0 },
      minReach: 9999,
      maxReach: 0,
      arcStyles: {}
    };
    for (let i = 0; i < ids.length; i++) {
      const p = CHAR_RANGE_TABLE[ids[i]];
      if (!p) continue;
      stats.meleeTiers[p.tier] = (stats.meleeTiers[p.tier] || 0) + 1;
      stats.specialClasses[p.specialRange.cls] = (stats.specialClasses[p.specialRange.cls] || 0) + 1;
      stats.ultClasses[p.ultRange.cls] = (stats.ultClasses[p.ultRange.cls] || 0) + 1;
      if (p.meleeReach < stats.minReach) stats.minReach = p.meleeReach;
      if (p.meleeReach > stats.maxReach) stats.maxReach = p.meleeReach;
      stats.arcStyles[p.arcStyle] = (stats.arcStyles[p.arcStyle] || 0) + 1;
    }
    return stats;
  }

  return {
    INPUT_BUFFER_FRAMES,
    COYOTE_FRAMES,
    MAX_AFTERIMAGES,
    AWAKEN_DURATION_FRAMES,
    SUPER_ARMOR_AWAKEN_IDS,
    CHAR_RANGE_TABLE,
    SPRITE48_RANGE_PROFILES,
    LEGACY_RANGE_PROFILES,
    MOVE_REACH_SCALE,
    getActiveSpriteId,
    shouldSuppressAwakenColorFilter,
    getAwakenGaugeMultiplier,
    hasAwakenSuperArmor,
    getAwakenSfxKey,
    getSpriteRangeProfile,
    getCharRangeProfile,
    getFighterReach,
    applyRangeToProjectile,
    initSilkyState,
    updateInputBuffer,
    consumeBuffer,
    peekBuffer,
    getCancelPermissions,
    triggerDashCancelBurst,
    pushAfterimage,
    computeAttackMotionTransform,
    updateSilkyVisuals,
    drawSilkyAfterimages,
    spawnWeaponArc,
    updateWeaponArcs,
    drawWeaponArc,
    drawWeaponArcs,
    spawnTelegraph,
    updateTelegraphs,
    drawTelegraphs,
    computeHitstop,
    applySilkyHitFeel,
    getRangeDistributionStats
  };
});
