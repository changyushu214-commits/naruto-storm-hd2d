/**
 * Naruto Storm HD-2D — VFX, Projectiles, In-Arena Ultimates & Combat FX Module
 * File: /home/antigravity/work/team3_vfx_sfx/vfx_projectiles_and_combat_fx.js
 *
 * Covers:
 *   1. Upgraded `drawVFXCell` supporting the 4 new RGBA HD-2D VFX sheets:
 *      - `hyuga_shadow` (0:Bagua64, 1:AirPalm, 2:TwinLions, 3:Kaiten, 4:ShadowWave, 5:ShadowHand, 6:MindWave, 7:SakuraBurst)
 *      - `beast_bug`    (0:FangDrill, 1:BeastClaw, 2:WolfWhirl, 3:ChojiTank, 4:BugVortex, 5:BugSphere, 6:SandShield, 7:SandClaw)
 *      - `gates_weapon` (0:GateSteam, 1:LotusWind, 2:LeafWhirl, 3:NightDragon, 4:TwinScroll, 5:KunaiRain, 6:PaperBomb, 7:SummonSeal)
 *      - `impact_storm` (0:CrossSpark, 1:GuardBreak, 2:Shunshin, 3:GroundSlam, 4:WaterDragon, 5:KirinArc, 6:Amaterasu, 7:SubWoodLog)
 *   2. Per-character VFX / SFX / Range differentiation (`CHAR_AV_PROFILES` & `getCharAudioVisualProfile`)
 *      covering ALL ~80+ characters (including 10 kids + kakashi_kid + obito_kid + adult_sasuke +
 *      awakenSpriteId transformations) with ZERO generic Rasenshuriken fallbacks.
 *   3. Custom Specials (`fireCustomSpecials`), In-Arena Ultimates (`fireCustomUltimates`),
 *      Projectile Physics Hook (`updateCustomProjectileMotion`), and Custom Renderer (`drawCustomProjectiles`)
 *      with telegraph warning rings for huge unblockable AoE ultimates.
 *   4. IRON RULE 1 — Zero Chinese move-name text on the combat canvas (`MANGA_SFX`, sanitized `spawnMangaSfx`/`spawnText`,
 *      in-arena `triggerCutIn` with zero freezing popup window).
 *      NOTE FOR @core-integrator: Delete legacy `startAnimeCinematic`, `updateCinematic`, `renderAnimeCinematic`,
 *      `p.triggersCinematic`, and the `battle.cutIn` popup overlay block in `drawHUD`.
 *   5. IRON RULE 2 — In-arena ultimates with dynamic `camPunch` + `skyDarken` + full-screen shockwaves,
 *      and `triggerUltimateFinish` / `renderUltimateFinishOverlay` triggered ONLY when an ultimate/super
 *      (`options.isUlt === true`) drops opponent HP to 0.
 */

// ---------------------------------------------------------------------------
// 1. PURE JAPANESE MANGA ONOMATOPOEIA & ZERO-CHINESE COMBAT TEXT FILTER
// ---------------------------------------------------------------------------
const MANGA_SFX = Object.freeze({
  boom:       'ドォォン!!',
  slash:      'ズバッ!!',
  zap:        'バチッ!!',
  palm:       'パシッ!!',
  menace:     'ゴゴゴ!!',
  shunshin:   'シュン!!',
  poof:       'ボフッ!!',
  clang:      'ガキィン!!',
  sand:       'ザザッ!!',
  lightning:  'バリバリ!!',
  smash:      'ドカッ!!',
  crack:      'バキッ!!',
  roar:       'ガオォ!!',
  swarm:      'ブゥゥン!!',
  spin:       'ギュルル!!',
  seal:       'ポンッ!!'
});

const CJK_REGEX = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const KANA_SFX_REGEX = /[ァ-ヶー・！!]/;

/**
 * Sanitizes any combat text string so ZERO Chinese characters ever render on the battle canvas.
 * Returns a pure Japanese katakana manga SFX or null if suppressed.
 */
function sanitizeCombatMangaText(text, fallback = 'ゴゴゴ!!') {
  if (!text || typeof text !== 'string') return null;
  if (!CJK_REGEX.test(text) && KANA_SFX_REGEX.test(text)) return text;
  // Map legacy Chinese cues to pure Japanese katakana SFX
  if (/爆|轟|核|天星|隕|炸|夜凱/.test(text)) return MANGA_SFX.boom;
  if (/斬|切|劍|刃|刀|裂/.test(text)) return MANGA_SFX.slash;
  if (/雷|電|千鳥|麒麟/.test(text)) return MANGA_SFX.lightning;
  if (/點穴|八卦|柔拳|回天|掌/.test(text)) return MANGA_SFX.palm;
  if (/破防|碎|崩|壓/.test(text)) return MANGA_SFX.crack;
  if (/砂|沙/.test(text)) return MANGA_SFX.sand;
  if (/替身|木|煙|分身/.test(text)) return MANGA_SFX.poof;
  if (/瞬|飛雷神|天手力/.test(text)) return MANGA_SFX.shunshin;
  if (/蟲|蜂/.test(text)) return MANGA_SFX.swarm;
  if (/覺醒|奧義|萬象|神羅/.test(text)) return MANGA_SFX.menace;
  return fallback;
}

/**
 * Upgraded RGBA-aware `drawVFXCell`:
 * - Black-background RGB sheets ('energy', 'fire') default to 'lighter' (additive).
 * - Crisp RGBA transparent sheets ('special', 'hyuga_shadow', 'beast_bug', 'gates_weapon', 'impact_storm')
 *   default to normal alpha compositing ('source-over') so dark shadows/bugs/Amaterasu/wood/kunai
 *   keep razor-sharp dark pixel-art outlines, while still allowing `opts.additive === true` for radiant bloom.
 */
const RGBA_ALPHA_VFX_SHEETS = new Set([
  'special', 'hyuga_shadow', 'beast_bug', 'gates_weapon', 'impact_storm'
]);

function drawVFXCellV2(c, sheetKey, cellIdx, x, y, w, h, opts = {}) {
  if (typeof IMG_VFX === 'undefined') return false;
  const sh = IMG_VFX[sheetKey];
  if (!sh || !sh.complete) return false;
  const vw = typeof VFX_W !== 'undefined' ? VFX_W : 88;
  const vh = typeof VFX_H !== 'undefined' ? VFX_H : 88;
  const col = cellIdx % 4;
  const row = Math.floor(cellIdx / 4);
  c.save();
  c.translate(Math.round(x), Math.round(y));
  if (opts.flipX) c.scale(-1, 1);
  if (opts.rot) c.rotate(opts.rot);
  if (opts.alpha !== undefined) c.globalAlpha = opts.alpha;
  const useAdditive = opts.additive === true || (opts.additive !== false && !RGBA_ALPHA_VFX_SHEETS.has(sheetKey));
  if (useAdditive) c.globalCompositeOperation = 'lighter';
  if (opts.filter) c.filter = opts.filter;
  c.imageSmoothingEnabled = false;
  c.drawImage(sh, col * vw, row * vh, vw, vh, -w * 0.5, -h * 0.5, w, h);
  c.restore();
  return true;
}

// ---------------------------------------------------------------------------
// 2. COMPLETE PER-CHARACTER AUDIO / VISUAL / RANGE PROFILE TABLE (~80+ CHARS)
//    Zero generic fallbacks: every ninja has distinct reach, VFX, SFX, & manga cue.
// ---------------------------------------------------------------------------
function getCharAudioVisualProfile(charId, awakened = false) {
  const id = charId || 'naruto';

  // --- Konoha 12 & Kids ---
  if (id === 'kiba_kid' || id === 'kiba') {
    return {
      group: 'fang_beast', rangeTier: 'short', meleeReach: 84, meleeH: 76,
      hitSheet: 'beast_bug', hitCell: 1, heavySheet: 'beast_bug', heavyCell: 0,
      hitSfx: 'slash', heavySfx: 'fang_drill', specSfx: 'fang_drill', ultSfx: 'fang_drill',
      subSfx: 'sub_wood', awakenSfx: 'fang_drill', manga: MANGA_SFX.roar, ultManga: MANGA_SFX.spin,
      ultKind: awakened ? 'wolfWhirlwind' : 'fangDrillUltra'
    };
  }
  if (id === 'shino_kid' || id === 'shino') {
    return {
      group: 'insect_trap', rangeTier: 'long', meleeReach: 132, meleeH: 82,
      hitSheet: 'beast_bug', hitCell: 4, heavySheet: 'beast_bug', heavyCell: 5,
      hitSfx: 'bug_swarm', heavySfx: 'bug_swarm', specSfx: 'bug_swarm', ultSfx: 'bug_swarm',
      subSfx: 'bug_swarm', awakenSfx: 'bug_swarm', manga: MANGA_SFX.swarm, ultManga: MANGA_SFX.swarm,
      ultKind: 'bugSphereUlt'
    };
  }
  if (id === 'hinata_kid' || id === 'hinata') {
    return {
      group: 'gentle_fist', rangeTier: 'short', meleeReach: 82, meleeH: 76,
      hitSheet: 'hyuga_shadow', hitCell: 1, heavySheet: 'hyuga_shadow', heavyCell: 2,
      hitSfx: 'gentle_fist', heavySfx: 'byakugan', specSfx: 'gentle_fist', ultSfx: 'byakugan',
      subSfx: 'sub_wood', awakenSfx: 'byakugan', manga: MANGA_SFX.palm, ultManga: MANGA_SFX.palm,
      ultKind: awakened ? 'twinLionsBarrage' : 'bagua64Array'
    };
  }
  if (id === 'neji_kid' || id === 'neji') {
    return {
      group: 'gentle_fist', rangeTier: 'short', meleeReach: 86, meleeH: 78,
      hitSheet: 'hyuga_shadow', hitCell: 1, heavySheet: 'hyuga_shadow', heavyCell: 3,
      hitSfx: 'gentle_fist', heavySfx: 'byakugan', specSfx: 'gentle_fist', ultSfx: 'byakugan',
      subSfx: 'sub_wood', awakenSfx: 'byakugan', manga: MANGA_SFX.palm, ultManga: MANGA_SFX.boom,
      ultKind: 'bagua64Array'
    };
  }
  if (id === 'shikamaru_kid' || id === 'shikamaru') {
    return {
      group: 'shadow_tactics', rangeTier: 'long', meleeReach: 138, meleeH: 78,
      hitSheet: 'hyuga_shadow', hitCell: 4, heavySheet: 'hyuga_shadow', heavyCell: 5,
      hitSfx: 'shadow_bind', heavySfx: 'paper_bomb', specSfx: 'shadow_bind', ultSfx: 'paper_bomb',
      subSfx: 'sub_wood', awakenSfx: 'shadow_bind', manga: MANGA_SFX.menace, ultManga: MANGA_SFX.boom,
      ultKind: 'shadowPaperUlt'
    };
  }
  if (id === 'choji_kid' || id === 'choji') {
    return {
      group: 'expansion_tank', rangeTier: 'long', meleeReach: 134, meleeH: 94,
      hitSheet: 'impact_storm', hitCell: 3, heavySheet: 'beast_bug', heavyCell: 3,
      hitSfx: 'heavy', heavySfx: 'boulder_roll', specSfx: 'boulder_roll', ultSfx: 'boulder_roll',
      subSfx: 'sub_wood', awakenSfx: 'gates_open', manga: MANGA_SFX.smash, ultManga: MANGA_SFX.boom,
      ultKind: 'butterflyBoulderUlt'
    };
  }
  if (id === 'ino_kid' || id === 'ino') {
    return {
      group: 'mind_flower', rangeTier: 'mid', meleeReach: 108, meleeH: 78,
      hitSheet: 'hyuga_shadow', hitCell: 7, heavySheet: 'hyuga_shadow', heavyCell: 6,
      hitSfx: 'slash', heavySfx: 'paper_bomb', specSfx: 'byakugan', ultSfx: 'paper_bomb',
      subSfx: 'sub_wood', awakenSfx: 'byakugan', manga: MANGA_SFX.zap, ultManga: MANGA_SFX.boom,
      ultKind: 'mindSakuraUlt'
    };
  }
  if (id === 'rocklee_kid' || id === 'rocklee' || id === 'gate6_lee') {
    return {
      group: 'lotus_taijutsu', rangeTier: 'short', meleeReach: 78, meleeH: 76,
      hitSheet: 'gates_weapon', hitCell: 2, heavySheet: 'gates_weapon', heavyCell: 1,
      hitSfx: 'hit', heavySfx: 'heavy', specSfx: 'gates_open', ultSfx: 'gates_open',
      subSfx: 'sub_wood', awakenSfx: 'gates_open', manga: MANGA_SFX.smash, ultManga: MANGA_SFX.boom,
      ultKind: (awakened || id === 'gate6_lee') ? 'hiddenLotusUlt' : 'primaryLotusUlt'
    };
  }
  if (id === 'guy' || id === 'guy_gate6' || id === 'guy_gate7' || id === 'guy_gate8') {
    const isDeadGate = awakened || id === 'guy_gate8';
    return {
      group: 'lotus_taijutsu', rangeTier: 'short', meleeReach: isDeadGate ? 96 : 84, meleeH: 82,
      hitSheet: 'gates_weapon', hitCell: isDeadGate ? 3 : 2, heavySheet: 'gates_weapon', heavyCell: isDeadGate ? 3 : 0,
      hitSfx: 'heavy', heavySfx: 'gates_open', specSfx: 'gates_open', ultSfx: isDeadGate ? 'shinra' : 'gates_open',
      subSfx: 'sub_wood', awakenSfx: 'gates_open', manga: MANGA_SFX.smash, ultManga: MANGA_SFX.boom,
      ultKind: isDeadGate ? 'nightDragonCrimson' : (id === 'guy_gate7' ? 'hirudoraTiger' : 'morningPeacock')
    };
  }
  if (id === 'tenten_kid' || id === 'tenten') {
    return {
      group: 'weapon_master', rangeTier: 'long', meleeReach: 146, meleeH: 84,
      hitSheet: 'gates_weapon', hitCell: 5, heavySheet: 'gates_weapon', heavyCell: 4,
      hitSfx: 'kunai_ring', heavySfx: 'scroll_summon', specSfx: 'kunai_ring', ultSfx: 'scroll_summon',
      subSfx: 'sub_wood', awakenSfx: 'scroll_summon', manga: MANGA_SFX.clang, ultManga: MANGA_SFX.boom,
      ultKind: 'twinDragonScrollsUlt'
    };
  }
  if (id === 'gaara_kid' || id === 'gaara') {
    return {
      group: 'sand_control', rangeTier: 'long', meleeReach: 156, meleeH: 92,
      hitSheet: 'beast_bug', hitCell: 7, heavySheet: 'beast_bug', heavyCell: 6,
      hitSfx: 'sand_wave', heavySfx: 'sand_wave', specSfx: 'sand_wave', ultSfx: 'sand_wave',
      subSfx: 'sand_wave', awakenSfx: 'sand_wave', manga: MANGA_SFX.sand, ultManga: MANGA_SFX.boom,
      ultKind: 'sandCoffinCrushUlt'
    };
  }

  // --- New Kids & Adult Sasuke (from #6) ---
  if (id === 'kakashi_kid' || id === 'anbu_kakashi' || id === 'kakashi' || id === 'dms_kakashi') {
    return {
      group: 'uchiha_blade', rangeTier: 'mid', meleeReach: 112, meleeH: 82,
      hitSheet: 'impact_storm', hitCell: 0, heavySheet: 'impact_storm', heavyCell: 5,
      hitSfx: id === 'kakashi_kid' ? 'kunai_ring' : 'slash', heavySfx: 'chidori', specSfx: 'chidori',
      ultSfx: (awakened || id === 'dms_kakashi') ? 'sharingan' : 'chidori',
      subSfx: 'chidori', awakenSfx: 'sharingan', manga: MANGA_SFX.slash, ultManga: MANGA_SFX.lightning,
      ultKind: (awakened || id === 'dms_kakashi') ? 'kamuiRaikiriUlt' : 'chidoriLightningUlt'
    };
  }
  if (id === 'obito_kid' || id === 'obito' || id === 'war_obito' || id === 'juubito') {
    return {
      group: 'uchiha_blade', rangeTier: 'mid', meleeReach: 108, meleeH: 82,
      hitSheet: 'fire', hitCell: 0, heavySheet: 'impact_storm', heavyCell: 6,
      hitSfx: 'hit', heavySfx: 'fire', specSfx: id === 'obito_kid' ? 'fire' : 'sharingan',
      ultSfx: id === 'obito_kid' ? 'fire' : 'sharingan',
      subSfx: id === 'obito_kid' ? 'sub_wood' : 'sharingan', awakenSfx: 'sharingan',
      manga: MANGA_SFX.menace, ultManga: MANGA_SFX.boom,
      ultKind: id === 'obito_kid' ? 'obitoFireballUlt' : (id === 'juubito' ? 'kaguyaOrb' : 'kamuiFireStormUlt')
    };
  }
  if (id === 'adult_sasuke' || id === 'rinne_sasuke' || id === 'sasuke' || id === 'sasuke_kid' || id === 'cm2_sasuke' || id === 'taka_sasuke' || id === 'indra') {
    return {
      group: 'uchiha_blade', rangeTier: 'mid', meleeReach: id === 'adult_sasuke' ? 124 : 114, meleeH: 82,
      hitSheet: 'impact_storm', hitCell: 5, heavySheet: 'impact_storm', heavyCell: 6,
      hitSfx: 'slash', heavySfx: 'chidori', specSfx: 'chidori',
      ultSfx: (id === 'sasuke_kid' || id === 'cm2_sasuke') ? 'chidori' : 'sharingan',
      subSfx: (id === 'adult_sasuke' || id === 'rinne_sasuke') ? 'sharingan' : 'chidori',
      awakenSfx: 'sharingan', manga: MANGA_SFX.slash, ultManga: MANGA_SFX.lightning,
      ultKind: id === 'adult_sasuke' ? 'amenotejikaraUlt' : (id === 'taka_sasuke' ? 'amaterasuStormUlt' : 'indrasBow')
    };
  }

  // --- Six-Tails Skeletal Kyuubi (sage_naruto awakened -> sixtails_naruto!) ---
  if (id === 'sixtails_naruto' || (id === 'sage_naruto' && awakened)) {
    return {
      group: 'fang_beast', rangeTier: 'long', meleeReach: 134, meleeH: 94,
      hitSheet: 'beast_bug', hitCell: 1, heavySheet: 'impact_storm', heavyCell: 6,
      hitSfx: 'slash', heavySfx: 'bijuu_roar', specSfx: 'bijuu_roar', ultSfx: 'bijuu_roar',
      subSfx: 'bijuu_roar', awakenSfx: 'bijuu_roar', manga: MANGA_SFX.roar, ultManga: MANGA_SFX.boom,
      ultKind: 'sixTailsBijuudamaUlt'
    };
  }

  // --- Naruto Family & Rasengan Users ---
  if (['naruto_kid','naruto','sage_naruto','kurama_naruto','kcm_naruto','sixpaths_naruto','hokage_naruto','baryon'].includes(id)) {
    return {
      group: 'rasengan_brawler', rangeTier: 'mid', meleeReach: (id === 'sage_naruto' || id === 'baryon') ? 104 : 92, meleeH: 80,
      hitSheet: 'energy', hitCell: 0, heavySheet: 'energy', heavyCell: 3,
      hitSfx: 'hit', heavySfx: 'rasengan', specSfx: 'rasengan', ultSfx: 'rasenshuriken',
      subSfx: 'sub_wood', awakenSfx: id === 'sage_naruto' ? 'bijuu_roar' : 'awaken', manga: MANGA_SFX.smash, ultManga: MANGA_SFX.boom,
      ultKind: 'kuramaShurikenUlt'
    };
  }
  if (id === 'minato' || id === 'edo_minato') {
    return {
      group: 'rasengan_brawler', rangeTier: 'mid', meleeReach: 104, meleeH: 80,
      hitSheet: 'impact_storm', hitCell: 2, heavySheet: 'energy', heavyCell: 2,
      hitSfx: 'kunai_ring', heavySfx: 'rasengan', specSfx: 'dash', ultSfx: 'rasengan',
      subSfx: 'dash', awakenSfx: 'awaken', manga: MANGA_SFX.shunshin, ultManga: MANGA_SFX.zap,
      ultKind: 'raijinFlash'
    };
  }
  if (id === 'boruto' || id === 'karma_boruto') {
    return {
      group: 'rasengan_brawler', rangeTier: 'mid', meleeReach: 98, meleeH: 78,
      hitSheet: 'energy', hitCell: 1, heavySheet: 'boruto', heavyCell: 0,
      hitSfx: 'slash', heavySfx: 'rasengan', specSfx: 'rasengan', ultSfx: 'rasenshuriken',
      subSfx: 'sub_wood', awakenSfx: 'awaken', manga: MANGA_SFX.zap, ultManga: MANGA_SFX.boom,
      ultKind: 'karmaRasen'
    };
  }
  if (id === 'jiraiya') {
    return {
      group: 'shinobi_ninjutsu', rangeTier: 'mid', meleeReach: 108, meleeH: 84,
      hitSheet: 'gates_weapon', hitCell: 7, heavySheet: 'energy', heavyCell: 2,
      hitSfx: 'heavy', heavySfx: 'rasengan', specSfx: 'scroll_summon', ultSfx: 'rasengan',
      subSfx: 'scroll_summon', awakenSfx: 'awaken', manga: MANGA_SFX.boom, ultManga: MANGA_SFX.boom,
      ultKind: 'jiraiyaGoemonUlt'
    };
  }

  // --- Sakura / Tsunade Medical Taijutsu ---
  if (id === 'sakura_kid' || id === 'sakura' || id === 'tsunade') {
    return {
      group: 'expansion_tank', rangeTier: 'short', meleeReach: 92, meleeH: 84,
      hitSheet: 'hyuga_shadow', hitCell: 7, heavySheet: 'impact_storm', heavyCell: 3,
      hitSfx: 'heavy', heavySfx: 'heavy', specSfx: 'heavy', ultSfx: 'explode',
      subSfx: 'sub_wood', awakenSfx: 'awaken', manga: MANGA_SFX.smash, ultManga: MANGA_SFX.boom,
      ultKind: 'cherryEarthquakeUlt'
    };
  }

  // --- Uchiha Genjutsu / Susanoo ---
  if (['itachi','edo_itachi','shisui'].includes(id)) {
    return {
      group: 'uchiha_blade', rangeTier: 'mid', meleeReach: 112, meleeH: 82,
      hitSheet: 'impact_storm', hitCell: 6, heavySheet: 'akatsuki', heavyCell: 1,
      hitSfx: 'slash', heavySfx: 'sharingan', specSfx: 'fire', ultSfx: 'sharingan',
      subSfx: 'sharingan', awakenSfx: 'sharingan', manga: MANGA_SFX.slash, ultManga: MANGA_SFX.menace,
      ultKind: 'tsukuyomiMoon'
    };
  }
  if (['madara','valley_madara','juubidara'].includes(id)) {
    return {
      group: 'uchiha_blade', rangeTier: 'mid', meleeReach: 124, meleeH: 88,
      hitSheet: 'fire', hitCell: 1, heavySheet: 'boruto', heavyCell: 7,
      hitSfx: 'slash', heavySfx: 'fire', specSfx: 'fire', ultSfx: 'shinra',
      subSfx: 'sharingan', awakenSfx: 'sharingan', manga: MANGA_SFX.boom, ultManga: MANGA_SFX.boom,
      ultKind: 'twinMeteors'
    };
  }

  // --- Water / Mist Swordsmen ---
  if (['kisame','tobirama','suigetsu','zabuza','mei'].includes(id)) {
    return {
      group: 'uchiha_blade', rangeTier: 'mid', meleeReach: (id === 'zabuza' || id === 'kisame') ? 128 : 114, meleeH: 86,
      hitSheet: 'impact_storm', hitCell: 4, heavySheet: 'impact_storm', heavyCell: 4,
      hitSfx: 'slash', heavySfx: 'water', specSfx: 'water', ultSfx: 'water',
      subSfx: 'water', awakenSfx: 'water', manga: MANGA_SFX.slash, ultManga: MANGA_SFX.boom,
      ultKind: 'megaShark'
    };
  }

  // --- Ice / Lightning / Cloud / Blades ---
  if (id === 'haku') {
    return {
      group: 'weapon_master', rangeTier: 'mid', meleeReach: 106, meleeH: 80,
      hitSheet: 'impact_storm', hitCell: 2, heavySheet: 'gates_weapon', heavyCell: 5,
      hitSfx: 'kunai_ring', heavySfx: 'slash', specSfx: 'kunai_ring', ultSfx: 'slash',
      subSfx: 'dash', awakenSfx: 'byakugan', manga: MANGA_SFX.shunshin, ultManga: MANGA_SFX.slash,
      ultKind: 'iceMirrorUlt'
    };
  }
  if (id === 'raikage' || id === 'killerbee' || id === 'darui') {
    return {
      group: 'uchiha_blade', rangeTier: 'mid', meleeReach: 112, meleeH: 84,
      hitSheet: 'impact_storm', hitCell: 5, heavySheet: 'energy', heavyCell: 5,
      hitSfx: id === 'killerbee' ? 'slash' : 'heavy', heavySfx: 'chidori', specSfx: 'chidori', ultSfx: 'chidori',
      subSfx: 'chidori', awakenSfx: 'chidori', manga: MANGA_SFX.lightning, ultManga: MANGA_SFX.boom,
      ultKind: id === 'killerbee' ? 'eightTailsUlt' : 'raikageLariatUlt'
    };
  }
  if (id === 'asuma' || id === 'kimimaro') {
    return {
      group: 'uchiha_blade', rangeTier: 'mid', meleeReach: 118, meleeH: 82,
      hitSheet: 'impact_storm', hitCell: 0, heavySheet: 'fire', heavyCell: 5,
      hitSfx: 'slash', heavySfx: 'heavy', specSfx: id === 'asuma' ? 'fire' : 'kunai_ring', ultSfx: 'explode',
      subSfx: 'sub_wood', awakenSfx: 'awaken', manga: MANGA_SFX.slash, ultManga: MANGA_SFX.boom,
      ultKind: id === 'asuma' ? 'ashBurnUlt' : 'boneForestUlt'
    };
  }

  // --- Wind / Sand / Puppets / Ink ---
  if (id === 'temari') {
    return {
      group: 'sand_control', rangeTier: 'long', meleeReach: 142, meleeH: 90,
      hitSheet: 'gates_weapon', hitCell: 2, heavySheet: 'gates_weapon', heavyCell: 1,
      hitSfx: 'swing', heavySfx: 'rasengan', specSfx: 'rasengan', ultSfx: 'rasenshuriken',
      subSfx: 'sand_wave', awakenSfx: 'rasengan', manga: MANGA_SFX.spin, ultManga: MANGA_SFX.boom,
      ultKind: 'temariCycloneUlt'
    };
  }
  if (id === 'kankuro' || id === 'sasori') {
    return {
      group: 'weapon_master', rangeTier: 'long', meleeReach: 148, meleeH: 84,
      hitSheet: 'gates_weapon', hitCell: 5, heavySheet: 'akatsuki', heavyCell: 7,
      hitSfx: 'kunai_ring', heavySfx: 'heavy', specSfx: 'kunai_ring', ultSfx: 'explode',
      subSfx: 'sub_wood', awakenSfx: 'scroll_summon', manga: MANGA_SFX.clang, ultManga: MANGA_SFX.boom,
      ultKind: 'ironPyramid'
    };
  }
  if (id === 'sai') {
    return {
      group: 'weapon_master', rangeTier: 'long', meleeReach: 134, meleeH: 82,
      hitSheet: 'hyuga_shadow', hitCell: 4, heavySheet: 'gates_weapon', heavyCell: 4,
      hitSfx: 'slash', heavySfx: 'scroll_summon', specSfx: 'scroll_summon', ultSfx: 'scroll_summon',
      subSfx: 'scroll_summon', awakenSfx: 'scroll_summon', manga: MANGA_SFX.slash, ultManga: MANGA_SFX.boom,
      ultKind: 'inkBeastsUlt'
    };
  }

  // --- Wood / Snakes / Hokages ---
  if (['hashirama','sage_hashirama','yamato','ashura'].includes(id)) {
    return {
      group: 'shinobi_ninjutsu', rangeTier: 'long', meleeReach: 136, meleeH: 92,
      hitSheet: 'hero', hitCell: 6, heavySheet: 'boruto', heavyCell: 6,
      hitSfx: 'heavy', heavySfx: 'boulder_roll', specSfx: 'scroll_summon', ultSfx: 'shinra',
      subSfx: 'sub_wood', awakenSfx: 'awaken', manga: MANGA_SFX.smash, ultManga: MANGA_SFX.boom,
      ultKind: 'buddhaHands'
    };
  }
  if (id === 'orochimaru' || id === 'kabuto' || id === 'mitsuki') {
    return {
      group: 'shadow_tactics', rangeTier: 'long', meleeReach: 136, meleeH: 84,
      hitSheet: 'hyuga_shadow', hitCell: 5, heavySheet: 'gates_weapon', heavyCell: 7,
      hitSfx: 'slash', heavySfx: 'shadow_bind', specSfx: 'shadow_bind', ultSfx: 'scroll_summon',
      subSfx: 'shadow_bind', awakenSfx: 'awaken', manga: MANGA_SFX.menace, ultManga: MANGA_SFX.boom,
      ultKind: 'hydraSerpentUlt'
    };
  }
  if (id === 'hiruzen') {
    return {
      group: 'shinobi_ninjutsu', rangeTier: 'mid', meleeReach: 122, meleeH: 84,
      hitSheet: 'fire', hitCell: 1, heavySheet: 'impact_storm', heavyCell: 5,
      hitSfx: 'heavy', heavySfx: 'fire', specSfx: 'fire', ultSfx: 'explode',
      subSfx: 'sub_wood', awakenSfx: 'scroll_summon', manga: MANGA_SFX.smash, ultManga: MANGA_SFX.boom,
      ultKind: 'fiveElementsUlt'
    };
  }

  // --- Akatsuki ---
  if (id === 'pain' || id === 'edo_nagato') {
    return {
      group: 'shinobi_ninjutsu', rangeTier: 'mid', meleeReach: 112, meleeH: 84,
      hitSheet: 'akatsuki', hitCell: 0, heavySheet: 'hero', heavyCell: 3,
      hitSfx: 'heavy', heavySfx: 'shinra', specSfx: 'shinra', ultSfx: 'shinra',
      subSfx: 'sharingan', awakenSfx: 'shinra', manga: MANGA_SFX.boom, ultManga: MANGA_SFX.boom,
      ultKind: 'chibakuCore'
    };
  }
  if (id === 'konan') {
    return {
      group: 'weapon_master', rangeTier: 'long', meleeReach: 138, meleeH: 84,
      hitSheet: 'akatsuki', hitCell: 3, heavySheet: 'gates_weapon', heavyCell: 6,
      hitSfx: 'slash', heavySfx: 'paper_bomb', specSfx: 'paper_bomb', ultSfx: 'paper_bomb',
      subSfx: 'dash', awakenSfx: 'awaken', manga: MANGA_SFX.slash, ultManga: MANGA_SFX.boom,
      ultKind: 'paperStorm'
    };
  }
  if (id === 'deidara') {
    return {
      group: 'weapon_master', rangeTier: 'long', meleeReach: 142, meleeH: 86,
      hitSheet: 'akatsuki', hitCell: 2, heavySheet: 'gates_weapon', heavyCell: 6,
      hitSfx: 'paper_bomb', heavySfx: 'explode', specSfx: 'paper_bomb', ultSfx: 'explode',
      subSfx: 'paper_bomb', awakenSfx: 'explode', manga: MANGA_SFX.boom, ultManga: MANGA_SFX.boom,
      ultKind: 'c3Dragon'
    };
  }
  if (id === 'hidan') {
    return {
      group: 'uchiha_blade', rangeTier: 'mid', meleeReach: 126, meleeH: 86,
      hitSheet: 'akatsuki', hitCell: 5, heavySheet: 'akatsuki', heavyCell: 5,
      hitSfx: 'slash', heavySfx: 'heavy', specSfx: 'slash', ultSfx: 'shinra',
      subSfx: 'sub_wood', awakenSfx: 'shadow_bind', manga: MANGA_SFX.slash, ultManga: MANGA_SFX.boom,
      ultKind: 'bloodScythe'
    };
  }
  if (id === 'kakuzu') {
    return {
      group: 'shinobi_ninjutsu', rangeTier: 'long', meleeReach: 136, meleeH: 86,
      hitSheet: 'akatsuki', hitCell: 6, heavySheet: 'fire', heavyCell: 1,
      hitSfx: 'heavy', heavySfx: 'fire', specSfx: 'fire', ultSfx: 'explode',
      subSfx: 'sub_wood', awakenSfx: 'awaken', manga: MANGA_SFX.smash, ultManga: MANGA_SFX.boom,
      ultKind: 'maskBeam'
    };
  }

  // --- Otsutsuki / Boruto Era ---
  if (id === 'kawaki') {
    return {
      group: 'shinobi_ninjutsu', rangeTier: 'mid', meleeReach: 112, meleeH: 84,
      hitSheet: 'boruto', hitCell: 1, heavySheet: 'impact_storm', heavyCell: 3,
      hitSfx: 'heavy', heavySfx: 'shinra', specSfx: 'beam', ultSfx: 'shinra',
      subSfx: 'dash', awakenSfx: 'awaken', manga: MANGA_SFX.smash, ultManga: MANGA_SFX.boom,
      ultKind: 'daikokutenStorm'
    };
  }
  if (id === 'momoshiki') {
    return {
      group: 'shinobi_ninjutsu', rangeTier: 'mid', meleeReach: 116, meleeH: 86,
      hitSheet: 'boruto', hitCell: 2, heavySheet: 'boruto', heavyCell: 2,
      hitSfx: 'heavy', heavySfx: 'fire', specSfx: 'beam', ultSfx: 'shinra',
      subSfx: 'sharingan', awakenSfx: 'awaken', manga: MANGA_SFX.boom, ultManga: MANGA_SFX.boom,
      ultKind: 'momoPhoenix'
    };
  }
  if (id === 'isshiki') {
    return {
      group: 'shinobi_ninjutsu', rangeTier: 'mid', meleeReach: 118, meleeH: 86,
      hitSheet: 'boruto', hitCell: 3, heavySheet: 'boruto', heavyCell: 1,
      hitSfx: 'heavy', heavySfx: 'shinra', specSfx: 'kunai_ring', ultSfx: 'shinra',
      subSfx: 'dash', awakenSfx: 'shinra', manga: MANGA_SFX.crack, ultManga: MANGA_SFX.boom,
      ultKind: 'dharmaRing'
    };
  }
  if (id === 'kaguya' || id === 'toneri') {
    return {
      group: 'shinobi_ninjutsu', rangeTier: 'long', meleeReach: 132, meleeH: 88,
      hitSheet: 'boruto', hitCell: 4, heavySheet: 'boruto', heavyCell: 4,
      hitSfx: 'beam', heavySfx: 'shinra', specSfx: 'byakugan', ultSfx: 'shinra',
      subSfx: 'sharingan', awakenSfx: 'byakugan', manga: MANGA_SFX.menace, ultManga: MANGA_SFX.boom,
      ultKind: 'kaguyaOrb'
    };
  }

  if (id === 'onoki') {
    return {
      group: 'shinobi_ninjutsu', rangeTier: 'long', meleeReach: 138, meleeH: 88,
      hitSheet: 'impact_storm', hitCell: 1, heavySheet: 'boruto', heavyCell: 1,
      hitSfx: 'beam', heavySfx: 'shinra', specSfx: 'beam', ultSfx: 'shinra',
      subSfx: 'boulder_roll', awakenSfx: 'shinra', manga: MANGA_SFX.crack, ultManga: MANGA_SFX.boom,
      ultKind: 'dustCubeUlt'
    };
  }
  if (id === 'sarada') {
    return {
      group: 'uchiha_blade', rangeTier: 'mid', meleeReach: 102, meleeH: 82,
      hitSheet: 'hyuga_shadow', hitCell: 7, heavySheet: 'impact_storm', heavyCell: 5,
      hitSfx: 'heavy', heavySfx: 'chidori', specSfx: 'chidori', ultSfx: 'sharingan',
      subSfx: 'sharingan', awakenSfx: 'sharingan', manga: MANGA_SFX.smash, ultManga: MANGA_SFX.lightning,
      ultKind: 'saradaChidoriSlamUlt'
    };
  }
  if (id === 'mitsuki') {
    return {
      group: 'shadow_tactics', rangeTier: 'long', meleeReach: 136, meleeH: 84,
      hitSheet: 'impact_storm', hitCell: 5, heavySheet: 'gates_weapon', heavyCell: 0,
      hitSfx: 'slash', heavySfx: 'chidori', specSfx: 'chidori', ultSfx: 'chidori',
      subSfx: 'shadow_bind', awakenSfx: 'gates_open', manga: MANGA_SFX.lightning, ultManga: MANGA_SFX.lightning,
      ultKind: 'sageSnakeLightningUlt'
    };
  }

  // Fallback (never reached by the 79 golden roster characters)
  return {
    group: 'shinobi_ninjutsu', rangeTier: 'mid', meleeReach: 102, meleeH: 80,
    hitSheet: 'impact_storm', hitCell: 0, heavySheet: 'impact_storm', heavyCell: 3,
    hitSfx: 'hit', heavySfx: 'heavy', specSfx: 'seal', ultSfx: 'explode',
    subSfx: 'sub_wood', awakenSfx: 'awaken', manga: MANGA_SFX.smash, ultManga: MANGA_SFX.boom,
    ultKind: 'shinobiStormUlt'
  };
}

// ---------------------------------------------------------------------------
// 3. CUSTOM SPECIALS (U / W+U / S+U / Air+U) FOR KONOHA 12 + NEW KIDS
//    Returns true if handled; otherwise core fireSpecial handles existing chars.
// ---------------------------------------------------------------------------
function fireCustomSpecials(f, opp, mode) {
  const id = f.def.id;
  const awk = f.awakened;
  const col = awk ? f.def.awakenColor : f.def.themeColor;
  const dir = f.facing;
  const GY = typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472;
  const WW = typeof WORLD_W !== 'undefined' ? WORLD_W : 1280;

  // --- Six-Tails Skeletal Kyuubi (sage_naruto awakened -> sixtails_naruto!) ---
  if (id === 'sixtails_naruto' || (id === 'sage_naruto' && awk)) {
    sfx.play('bijuu_roar');
    spawnMangaSfx(f.x, f.y - 102, MANGA_SFX.roar, '#dc2626', 28);
    if (mode === 'down') {
      // Wide bone-claw shockwave burst (136px reach + guardBreak!)
      f.vx = dir * 15; f.invuln = 14;
      spawnGroundCrack(f.x + dir * 48, GY, 150, '#dc2626');
      battle.projectiles.push({
        owner: f.slot, kind: 'sixTailsClaw', x: f.x + dir * 68, y: f.y - 52,
        vx: dir * 11, vy: 0, w: 142, h: 102, dmg: 84, kbX: 13.5, kbY: -7.5,
        hitstun: 30, color: '#991b1b', life: 22, pierce: true, heavy: true, guardBreak: true
      });
      return true;
    }
    if (mode === 'up') {
      f.vy = -12.4; f.vx = dir * 7.5;
      battle.projectiles.push({
        owner: f.slot, kind: 'sixTailsClaw', followOwner: f, offsetX: 46, offsetY: -64,
        x: f.x + dir * 46, y: f.y - 64, vx: 0, vy: 0, w: 136, h: 112,
        dmg: 78, kbX: 8, kbY: -12.5, hitstun: 30, color: '#dc2626', life: 18, pierce: true, heavy: true
      });
      return true;
    }
    // Neutral / Air U: Compressed Black-Red Six-Tails Bijuu-dama Orb
    battle.projectiles.push({
      owner: f.slot, kind: 'sixTailsOrb', x: f.x + dir * 56, y: f.y - 56,
      vx: dir * 13.8, vy: mode === 'air' ? 5.2 : 0, w: 94, h: 94,
      dmg: 86, kbX: 12.5, kbY: -7.5, hitstun: 30, color: '#dc2626',
      life: 54, heavy: true, explodeRadius: 148
    });
    return true;
  }

  // --- Kiba & Kiba Kid (牙通牙 / 野獸利爪 / 雙頭狼) ---
  if (id === 'kiba_kid' || id === 'kiba') {
    if (mode === 'up') {
      sfx.play('fang_drill');
      f.vy = -12.6; f.vx = dir * 8.5; f.invuln = 12;
      spawnMangaSfx(f.x, f.y - 96, MANGA_SFX.spin, '#f97316', 24);
      battle.projectiles.push({
        owner: f.slot, kind: 'fangDrill', followOwner: f, offsetX: 34, offsetY: -56,
        x: f.x + dir * 34, y: f.y - 56, vx: 0, vy: 0, w: 92, h: 78,
        dmg: awk ? 74 : 62, kbX: 6, kbY: -12.5, hitstun: 30, color: '#fb923c', life: 20, pierce: true, heavy: true
      });
      return true;
    }
    if (mode === 'down') {
      sfx.play('fang_drill');
      f.vx = dir * 16; f.invuln = 10;
      spawnVfxBurst('beast_bug', 1, f.x + dir * 46, f.y - 46, 125, 13, { flipX: dir < 0 });
      spawnMangaSfx(f.x + dir * 36, f.y - 92, MANGA_SFX.roar, '#ef4444', 24);
      battle.projectiles.push({
        owner: f.slot, kind: 'beastClaw', x: f.x + dir * 56, y: f.y - 48,
        vx: dir * 12.5, vy: 0, w: 98, h: 78, dmg: awk ? 72 : 58, kbX: 9.5, kbY: -5.5,
        hitstun: 26, color: '#f97316', life: 18, pierce: true, guardBreak: true
      });
      return true;
    }
    if (mode === 'air') {
      sfx.play('fang_drill');
      f.vx = dir * 13; f.vy = 8.5;
      battle.projectiles.push({
        owner: f.slot, kind: 'fangDrill', followOwner: f, offsetX: 38, offsetY: -36,
        x: f.x + dir * 38, y: f.y - 36, vx: dir * 10, vy: 6, w: 92, h: 66,
        dmg: 54, kbX: 8, kbY: -4, hitstun: 24, color: '#ef4444', life: 22, pierce: true
      });
      return true;
    }
    // Neutral U: 牙通牙雙旋鑽頭
    sfx.play('fang_drill');
    f.vx = dir * 14.5;
    spawnMangaSfx(f.x, f.y - 92, MANGA_SFX.spin, '#f97316', 22);
    battle.projectiles.push({
      owner: f.slot, kind: 'fangDrill', x: f.x + dir * 48, y: f.y - 48,
      vx: dir * 15.2, vy: 0, w: 108, h: 64, dmg: awk ? 68 : 56, kbX: 9, kbY: -5,
      hitstun: 24, color: '#ef4444', life: 36, pierce: true, multiHitCd: 9
    });
    return true;
  }

  // --- Shino & Shino Kid (寄壞蟲追蹤蟲群 / 蟲玉) ---
  if (id === 'shino_kid' || id === 'shino') {
    sfx.play('bug_swarm');
    spawnMangaSfx(f.x, f.y - 94, MANGA_SFX.swarm, '#a855f7', 22);
    if (mode === 'down') {
      const tx = Math.abs(opp.x - f.x) < 420 ? opp.x : f.x + dir * 200;
      battle.projectiles.push({
        owner: f.slot, kind: 'bugSphere', x: tx, y: opp.y - 48, vx: 0, vy: 0,
        w: awk ? 116 : 96, h: awk ? 116 : 96, dmg: 58, kbX: 2, kbY: -3, hitstun: 36,
        color: '#7c3aed', life: 34, pierce: true, freeze: 72, drainChakra: 38, multiHitCd: 11
      });
      return true;
    }
    if (mode === 'up') {
      battle.projectiles.push({
        owner: f.slot, kind: 'bugSwarm', homing: 0.14, x: f.x + dir * 50, y: f.y - 76,
        vx: dir * 6.5, vy: -5.5, w: 86, h: 86, dmg: 60, kbX: 5, kbY: -9.5,
        hitstun: 26, color: '#9333ea', life: 56, drainChakra: 28
      });
      return true;
    }
    // Neutral / Air U: Homing Kikaichu swarm
    battle.projectiles.push({
      owner: f.slot, kind: 'bugSwarm', homing: 0.16,
      x: f.x + dir * 46, y: f.y - 52, vx: dir * 8.2, vy: mode === 'air' ? 3.5 : 0,
      w: 88, h: 80, dmg: awk ? 64 : 52, kbX: 6, kbY: -4, hitstun: 24,
      color: '#7c3aed', life: 68, drainChakra: 26
    });
    return true;
  }

  // --- Hinata & Neji (Kid & Shippuden): 八卦空掌 / 回天 / 雙獅拳 ---
  if (id === 'hinata_kid' || id === 'hinata' || id === 'neji_kid' || id === 'neji') {
    const isNeji = id === 'neji_kid' || id === 'neji';
    if (mode === 'down') {
      // Kaiten defensive dome (invuln + knockback + reflect feel!)
      sfx.play('byakugan');
      f.invuln = 20;
      spawnMangaSfx(f.x, f.y - 98, MANGA_SFX.spin, '#38bdf8', 24);
      battle.projectiles.push({
        owner: f.slot, kind: 'kaitenDome', followOwner: f, offsetX: 0, offsetY: -46,
        x: f.x, y: f.y - 46, vx: 0, vy: 0, w: awk ? 172 : 148, h: awk ? 148 : 132,
        dmg: isNeji ? 70 : 60, kbX: 13.5, kbY: -7.5, hitstun: 30, color: '#38bdf8',
        life: 22, pierce: true, heavy: true, drainChakra: 22
      });
      return true;
    }
    if (mode === 'up') {
      sfx.play('gentle_fist');
      f.vy = -10.5; f.vx = dir * 5.2;
      battle.projectiles.push({
        owner: f.slot, kind: isNeji ? 'airPalm' : 'twinLions', followOwner: f, offsetX: 44, offsetY: -64,
        x: f.x + dir * 44, y: f.y - 64, vx: dir * 4, vy: -4, w: 96, h: 96,
        dmg: 64, kbX: 5.5, kbY: -11.5, hitstun: 28, color: col, life: 18, pierce: true, drainChakra: 24
      });
      return true;
    }
    // Neutral / Air U: Eight Trigrams Air Palm (short-to-mid shockwave burst!)
    sfx.play('gentle_fist');
    spawnMangaSfx(f.x + dir * 24, f.y - 88, MANGA_SFX.palm, '#7dd3fc', 22);
    battle.projectiles.push({
      owner: f.slot, kind: (!isNeji && awk) ? 'twinLions' : 'airPalm',
      x: f.x + dir * 48, y: f.y - 50, vx: dir * 14.5, vy: mode === 'air' ? 5.5 : 0,
      w: 84, h: 72, dmg: awk ? 64 : 52, kbX: 9.5, kbY: -4.5, hitstun: 24,
      color: col, life: 34, drainChakra: 24
    });
    return true;
  }

  // --- Shikamaru & Shikamaru Kid (影子模仿術 / 影子絞首 / 起爆符) ---
  if (id === 'shikamaru_kid' || id === 'shikamaru') {
    if (mode === 'down') {
      sfx.play('shadow_bind');
      spawnMangaSfx(f.x, f.y - 96, MANGA_SFX.menace, '#94a3b8', 22);
      const tx = Math.abs(opp.x - f.x) < 420 ? opp.x : f.x + dir * 210;
      battle.projectiles.push({
        owner: f.slot, kind: 'shadowStitch', fromX: f.x, x: tx, y: opp.y - 24,
        vx: 0, vy: 0, w: awk ? 112 : 94, h: 78, dmg: 46, kbX: 1, kbY: -2, hitstun: 40,
        color: '#6366f1', life: 30, pierce: true, freeze: 88
      });
      return true;
    }
    if (mode === 'up') {
      sfx.play('shadow_bind');
      battle.projectiles.push({
        owner: f.slot, kind: 'shadowStrangle', x: f.x + dir * 95, y: f.y - 92,
        vx: 0, vy: 0, w: 94, h: 155, dmg: 64, kbX: 4, kbY: -10.5, hitstun: 32,
        color: '#4c1d95', life: 24, pierce: true, freeze: 55
      });
      return true;
    }
    // Neutral / Air U: Paper bomb kunai arc
    sfx.play('paper_bomb');
    battle.projectiles.push({
      owner: f.slot, kind: 'paperBombTag', x: f.x + dir * 42, y: f.y - 54,
      vx: dir * 11.5, vy: mode === 'air' ? 5.5 : -2.2, gravity: 0.22,
      w: 44, h: 44, dmg: 58, kbX: 8, kbY: -6.5, hitstun: 26,
      color: '#f97316', life: 52, explodeRadius: 112
    });
    return true;
  }

  // --- Choji & Choji Kid (肉彈戰車彈跳翻滾 / 部分倍化重拳) ---
  if (id === 'choji_kid' || id === 'choji') {
    if (mode === 'down' || mode === 'neutral' || !mode) {
      sfx.play('boulder_roll');
      f.vx = dir * 14.5; f.invuln = 14;
      spawnMangaSfx(f.x, f.y - 96, MANGA_SFX.smash, '#ec4899', 26);
      battle.projectiles.push({
        owner: f.slot, kind: 'humanBoulder', followOwner: mode === 'down' ? f : null,
        offsetX: 12, offsetY: -44, bounce: mode !== 'down', gravity: mode !== 'down' ? 0.42 : 0,
        x: f.x + dir * 32, y: f.y - 46, vx: mode === 'down' ? 0 : dir * 12.2, vy: mode === 'down' ? 0 : -6.5,
        w: 96, h: 96, dmg: awk ? 78 : 64, kbX: 12.5, kbY: -8, hitstun: 30,
        color: '#f43f5e', life: 42, pierce: true, heavy: true, guardBreak: true, multiHitCd: 12
      });
      return true;
    }
    if (mode === 'up') {
      sfx.play('heavy');
      f.vy = -10.5;
      battle.projectiles.push({
        owner: f.slot, kind: 'groundSlamWave', x: f.x + dir * 64, y: f.y - 54,
        vx: dir * 4, vy: -5, w: 118, h: 118, dmg: 70, kbX: 7, kbY: -12, hitstun: 30,
        color: '#ec4899', life: 20, pierce: true, heavy: true
      });
      return true;
    }
  }

  // --- Ino & Ino Kid (心轉身精神衝擊波 / 百花爆散) ---
  if (id === 'ino_kid' || id === 'ino') {
    if (mode === 'down') {
      sfx.play('byakugan');
      spawnMangaSfx(f.x, f.y - 94, MANGA_SFX.zap, '#e879f9', 22);
      battle.projectiles.push({
        owner: f.slot, kind: 'mindTransferWave', x: f.x + dir * 48, y: f.y - 50,
        vx: dir * 12.5, vy: 0, w: 108, h: 66, dmg: 52, kbX: 2, kbY: -2, hitstun: 42,
        color: '#e879f9', life: 42, freeze: 82
      });
      return true;
    }
    sfx.play('paper_bomb');
    for (let i = -1; i <= 1; i++) {
      battle.projectiles.push({
        owner: f.slot, kind: 'sakuraBurst', x: f.x + dir * (40 + Math.abs(i) * 14), y: f.y - 52 + i * 16,
        vx: dir * 11.5, vy: mode === 'up' ? (-5.5 - Math.abs(i)) : (mode === 'air' ? 5.5 + i : i * 1.1),
        w: 48, h: 48, dmg: awk ? 32 : 26, kbX: 5.5, kbY: -4.5, hitstun: 20,
        color: '#f472b6', life: 44, explodeRadius: i === 0 ? 78 : 0
      });
    }
    return true;
  }

  // --- Rock Lee & Guy (八門蒸汽 / 木葉烈風 / 表蓮華旋風) ---
  if (['rocklee_kid','rocklee','gate6_lee','guy','guy_gate6','guy_gate7','guy_gate8'].includes(id)) {
    const isRed = (id === 'guy' && awk) || id === 'guy_gate8';
    if (mode === 'down') {
      sfx.play('gates_open');
      f.invuln = 14;
      spawnMangaSfx(f.x, f.y - 100, MANGA_SFX.boom, isRed ? '#ef4444' : '#22c55e', 26);
      battle.projectiles.push({
        owner: f.slot, kind: isRed ? 'nightDragonCrimson' : 'gateSteamBurst',
        followOwner: f, offsetX: 0, offsetY: -50, x: f.x, y: f.y - 50, vx: 0, vy: 0,
        w: 152, h: 132, dmg: isRed ? 82 : 66, kbX: 13, kbY: -9, hitstun: 30,
        color: isRed ? '#ef4444' : '#22c55e', life: 18, pierce: true, heavy: true
      });
      return true;
    }
    if (mode === 'up') {
      sfx.play('gates_open');
      f.vy = -13.5; f.vx = dir * 6.5; f.invuln = 12;
      battle.projectiles.push({
        owner: f.slot, kind: 'lotusCyclone', followOwner: f, offsetX: 14, offsetY: -56,
        x: f.x + dir * 14, y: f.y - 56, vx: 0, vy: 0, w: 108, h: 124,
        dmg: 68, kbX: 5.5, kbY: -13.2, hitstun: 32, color: '#e2e8f0', life: 22, pierce: true, heavy: true, multiHitCd: 7
      });
      return true;
    }
    if (mode === 'neutral' || !mode) {
      sfx.play('heavy');
      f.vx = dir * 15;
      battle.projectiles.push({
        owner: f.slot, kind: 'leafWhirlwind', x: f.x + dir * 48, y: f.y - 46,
        vx: dir * 13.5, vy: 0, w: 96, h: 72, dmg: isRed ? 74 : 58, kbX: 10.5, kbY: -5.5,
        hitstun: 26, color: isRed ? '#ef4444' : '#22c55e', life: 30, pierce: true
      });
      return true;
    }
  }

  // --- Tenten & Tenten Kid (苦無扇形鋼雨 / 起爆符 / 卷軸通靈) ---
  if (id === 'tenten_kid' || id === 'tenten') {
    if (mode === 'down') {
      sfx.play('scroll_summon');
      spawnVfxBurst('gates_weapon', 7, f.x + dir * 32, f.y - 36, 118, 16);
      for (let i = -1; i <= 1; i++) {
        battle.projectiles.push({
          owner: f.slot, kind: 'paperBombTag', x: f.x + dir * (68 + i * 36), y: f.y - 44,
          vx: dir * (7.5 + i * 1.5), vy: -4.2, gravity: 0.25, w: 46, h: 46,
          dmg: 42, kbX: 7, kbY: -7, hitstun: 24, color: '#f97316', life: 48, explodeRadius: 96
        });
      }
      return true;
    }
    sfx.play('kunai_ring');
    spawnMangaSfx(f.x + dir * 30, f.y - 90, MANGA_SFX.clang, '#fde047', 22);
    const vyBase = mode === 'up' ? -6.5 : (mode === 'air' ? 6.5 : 0);
    battle.projectiles.push({
      owner: f.slot, kind: 'kunaiFanRain', x: f.x + dir * 52, y: f.y - 54,
      vx: dir * 15.5, vy: vyBase, w: 102, h: 86, dmg: awk ? 66 : 54, kbX: 7.5, kbY: -4,
      hitstun: 22, color: '#f97316', life: 44, pierce: true, multiHitCd: 11
    });
    return true;
  }

  // --- Gaara & Gaara Kid (流砂護盾 / 砂手抓取 / 流砂浪) ---
  if (id === 'gaara_kid' || id === 'gaara') {
    if (mode === 'down') {
      sfx.play('sand_wave');
      f.invuln = 18;
      spawnMangaSfx(f.x, f.y - 96, MANGA_SFX.sand, '#f59e0b', 22);
      battle.projectiles.push({
        owner: f.slot, kind: 'sandShieldRing', followOwner: f, offsetX: 0, offsetY: -48,
        x: f.x, y: f.y - 48, vx: 0, vy: 0, w: 164, h: 144, dmg: 64, kbX: 13.5, kbY: -7.5,
        hitstun: 28, color: '#d97706', life: 22, pierce: true, heavy: true
      });
      return true;
    }
    if (mode === 'up') {
      sfx.play('sand_wave');
      battle.projectiles.push({
        owner: f.slot, kind: 'sandClawGrab', x: opp.x, y: opp.y - 44, vx: 0, vy: 0,
        w: 102, h: 112, dmg: 62, kbX: 4, kbY: -10.5, hitstun: 32, color: '#d97706',
        life: 24, pierce: true, freeze: 48
      });
      return true;
    }
    if (mode === 'neutral' || !mode) {
      sfx.play('sand_wave');
      battle.projectiles.push({
        owner: f.slot, kind: 'sandWave', x: f.x + dir * 56, y: f.y - 46, vx: dir * 11.4, vy: 0,
        w: 112, h: 74, dmg: awk ? 72 : 60, kbX: 10, kbY: -5, hitstun: 26, color: '#d97706', life: 54, pierce: true
      });
      return true;
    }
  }

  // --- Kakashi Kid & Obito Kid & Adult Sasuke (from #6) ---
  if (id === 'kakashi_kid') {
    if (mode === 'down') {
      sfx.play('dash');
      f.x = Math.max(60, Math.min(WW - 60, opp.x - opp.facing * 64));
      f.y = opp.y; f.facing = opp.x >= f.x ? 1 : -1; f.invuln = 14;
      spawnVfxBurst('impact_storm', 2, f.x, f.y - 46, 128, 12, { flipX: f.facing < 0 });
      sfx.play('kunai_ring');
      battle.projectiles.push({
        owner: f.slot, kind: 'chidori', followOwner: f, offsetX: 38, offsetY: -46,
        x: f.x + f.facing * 38, y: f.y - 46, vx: 0, vy: 0, w: 94, h: 76,
        dmg: 66, kbX: 9.5, kbY: -5.5, hitstun: 26, color: '#38bdf8', life: 14, pierce: true, heavy: true
      });
      return true;
    }
    if (mode === 'up') {
      sfx.play('chidori');
      battle.projectiles.push({
        owner: f.slot, kind: 'kirinArc', x: f.x + dir * 86, y: f.y - 120, vx: 0, vy: 0,
        w: 88, h: 220, dmg: 68, kbX: 6, kbY: -11, hitstun: 28, color: '#38bdf8', life: 20, pierce: true, heavy: true
      });
      return true;
    }
  }

  if (id === 'obito_kid') {
    if (mode === 'down') {
      sfx.play('sharingan');
      spawnVfxBurst('impact_storm', 2, f.x, f.y - 48, 118, 12, { flipX: dir < 0 });
      f.vx = dir * 15; f.invuln = 12;
      battle.projectiles.push({
        owner: f.slot, kind: 'fireball', x: f.x + dir * 48, y: f.y - 48,
        vx: dir * 12.2, vy: 0, w: 86, h: 68, dmg: 64, kbX: 9, kbY: -5.5,
        hitstun: 26, color: '#f97316', life: 48, burn: 80
      });
      return true;
    }
    if (mode === 'neutral' || !mode) {
      sfx.play('fire');
      for (let i = -1; i <= 1; i++) {
        battle.projectiles.push({
          owner: f.slot, kind: 'fireball', x: f.x + dir * 42, y: f.y - 52 + i * 12,
          vx: dir * (11.5 - Math.abs(i) * 1.1), vy: i * 1.4, w: 56, h: 46,
          dmg: awk ? 30 : 25, kbX: 5.5, kbY: -3.5, hitstun: 18, color: '#f97316', life: 46, burn: 65
        });
      }
      return true;
    }
  }

  if (id === 'adult_sasuke' && mode === 'down') {
    // Amenotejikara instant swap-behind slash!
    sfx.play('sharingan');
    spawnVfxBurst('impact_storm', 2, f.x, f.y - 46, 130, 12, { flipX: dir < 0 });
    f.x = Math.max(60, Math.min(WW - 60, opp.x - opp.facing * 68));
    f.y = opp.y; f.facing = opp.x >= f.x ? 1 : -1; f.invuln = 16;
    spawnMangaSfx(f.x, f.y - 96, MANGA_SFX.shunshin, '#a855f7', 24);
    sfx.play('slash');
    battle.projectiles.push({
      owner: f.slot, kind: 'kirinArc', x: f.x + f.facing * 52, y: f.y - 68, vx: 0, vy: 0,
      w: 112, h: 120, dmg: 76, kbX: 10.5, kbY: -6.5, hitstun: 28, color: '#a855f7', life: 16, pierce: true, heavy: true
    });
    return true;
  }

  return false;
}

// ---------------------------------------------------------------------------
// 4. CUSTOM IN-ARENA ULTIMATES & SUPERS (I / W+I / S+I)
//    IRON RULE 2: All ultimates happen IN-ARENA (camPunch + skyDarken + shockwave)
//    with `isUlt: true` so `applyHit` triggers Ultimate Finish ONLY on KO!
//    Huge unblockable AoEs include a brief `telegraph` warning ring for skill dodges.
// ---------------------------------------------------------------------------
function fireCustomUltimates(f, opp, mode) {
  const id = f.def.id;
  const awk = f.awakened;
  const col = awk ? f.def.awakenColor : f.def.themeColor;
  const dir = f.facing;
  const GY = typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472;
  const isTrueUlt = mode === 'down';
  const av = getCharAudioVisualProfile(id, awk);

  // Enhance in-arena dramatic camera & sky darkening for ALL S+I ultimates
  if (isTrueUlt) {
    battle.shake = Math.max(battle.shake, 20);
    battle.skyDarken = Math.max(battle.skyDarken, 52);
    battle.camPunch = Math.max(battle.camPunch, 0.16);
    spawnGroundCrack(f.x, f.y, 190, col);
    spawnMangaSfx(f.x, f.y - 108, av.ultManga || MANGA_SFX.boom, col, 32);
    if (f.slot === 1 && typeof completeTut === 'function') completeTut('cine');
  } else {
    battle.camPunch = Math.max(battle.camPunch, 0.08);
    battle.skyDarken = Math.max(battle.skyDarken, 24);
  }

  // --- Six-Tails Skeletal Kyuubi (sage_naruto awakened -> sixtails_naruto!) ---
  if (id === 'sixtails_naruto' || (id === 'sage_naruto' && awk)) {
    sfx.play('bijuu_roar');
    battle.shake = Math.max(battle.shake, 24);
    battle.skyDarken = Math.max(battle.skyDarken, 60);
    battle.camPunch = Math.max(battle.camPunch, 0.18);
    spawnGroundCrack(f.x, f.y, 220, '#dc2626');
    spawnMangaSfx(f.x, f.y - 114, MANGA_SFX.roar, '#ef4444', 34);
    battle.projectiles.push({
      owner: f.slot, kind: 'sixTailsBijuudamaUlt', charId: 'sixtails_naruto',
      x: f.x + dir * 74, y: f.y - 68, vx: dir * (isTrueUlt ? 14.5 : 13.2), vy: 0,
      w: isTrueUlt ? 195 : 145, h: isTrueUlt ? 195 : 145,
      dmg: isTrueUlt ? 268 : 205, kbX: 20, kbY: -12, hitstun: 52,
      color: '#dc2626', life: 64, heavy: true, isUlt: true,
      unblockable: isTrueUlt, explodeRadius: isTrueUlt ? 255 : 185, telegraph: isTrueUlt ? 8 : 0
    });
    return true;
  }

  // --- Kiba & Kiba Kid: 牙狼牙雙頭狼紅蓮旋風 / 超牙通牙 ---
  if (id === 'kiba_kid' || id === 'kiba') {
    sfx.play('fang_drill');
    f.vx = dir * (isTrueUlt ? 24 : 18); f.invuln = 26;
    battle.projectiles.push({
      owner: f.slot, kind: isTrueUlt || mode === 'up' ? 'wolfWhirlwind' : 'fangDrill',
      charId: id, x: f.x + dir * 68, y: f.y - 62, vx: dir * (isTrueUlt ? 16.5 : 15), vy: 0,
      w: isTrueUlt ? 195 : 145, h: isTrueUlt ? 158 : 112,
      dmg: isTrueUlt ? 245 : 178, kbX: 18, kbY: -11, hitstun: 46,
      color: '#ef4444', life: isTrueUlt ? 54 : 42, pierce: true, heavy: true,
      isUlt: true, unblockable: isTrueUlt, multiHitCd: isTrueUlt ? 9 : 10
    });
    return true;
  }

  // --- Shino & Shino Kid: 秘術蟲玉 / 萬蟲漩渦吞噬 ---
  if (id === 'shino_kid' || id === 'shino') {
    sfx.play('bug_swarm');
    battle.projectiles.push({
      owner: f.slot, kind: isTrueUlt ? 'bugSphere' : 'bugSwarm',
      charId: id, homing: isTrueUlt ? 0.08 : 0.14,
      x: isTrueUlt ? opp.x : f.x + dir * 60, y: (isTrueUlt ? opp.y : f.y) - 62,
      vx: isTrueUlt ? 0 : dir * 10.5, vy: 0,
      w: isTrueUlt ? 220 : 155, h: isTrueUlt ? 210 : 145,
      dmg: isTrueUlt ? 240 : 172, kbX: 10, kbY: -10, hitstun: 48,
      color: '#7c3aed', life: isTrueUlt ? 52 : 54, pierce: true, heavy: true,
      isUlt: true, unblockable: isTrueUlt, drainChakra: isTrueUlt ? 90 : 48,
      freeze: isTrueUlt ? 52 : 0, multiHitCd: 10, telegraph: isTrueUlt ? 10 : 0
    });
    return true;
  }

  // --- Hinata & Neji (Kid & Shippuden): 八卦六十四掌同視窗陣法連擊 / 柔步雙獅拳 / 大回天 ---
  if (id === 'hinata_kid' || id === 'hinata' || id === 'neji_kid' || id === 'neji') {
    const isHinata = id === 'hinata_kid' || id === 'hinata';
    sfx.play(isTrueUlt ? 'byakugan' : 'gentle_fist');
    if (isTrueUlt || mode === 'up') {
      // In-arena Bagua 64/128 Palms Array directly around target!
      const tx = Math.abs(opp.x - f.x) < 360 ? opp.x : f.x + dir * 150;
      battle.projectiles.push({
        owner: f.slot, kind: 'bagua64Array', charId: id,
        x: tx, y: opp.y - 52, vx: 0, vy: 0,
        w: isTrueUlt ? 235 : 185, h: isTrueUlt ? 195 : 165,
        dmg: isTrueUlt ? 248 : 180, kbX: 14, kbY: -10, hitstun: 50,
        color: isHinata ? '#a855f7' : '#38bdf8', life: isTrueUlt ? 48 : 36,
        pierce: true, heavy: true, isUlt: true, unblockable: isTrueUlt,
        drainChakra: isTrueUlt ? 85 : 45, multiHitCd: 7, telegraph: isTrueUlt ? 9 : 0
      });
    } else {
      f.vx = dir * 16; f.invuln = 20;
      battle.projectiles.push({
        owner: f.slot, kind: isHinata ? 'twinLions' : 'kaitenDome', charId: id,
        followOwner: isHinata ? null : f, offsetX: 0, offsetY: -48,
        x: f.x + dir * 54, y: f.y - 54, vx: isHinata ? dir * 14.2 : 0, vy: 0,
        w: 165, h: 140, dmg: 182, kbX: 15, kbY: -9, hitstun: 42,
        color: col, life: isHinata ? 42 : 28, pierce: true, heavy: true,
        isUlt: true, drainChakra: 50
      });
    }
    return true;
  }

  // --- Shikamaru & Shikamaru Kid: 影子絞首起爆符陣 ---
  if (id === 'shikamaru_kid' || id === 'shikamaru') {
    sfx.play(isTrueUlt ? 'paper_bomb' : 'shadow_bind');
    battle.projectiles.push({
      owner: f.slot, kind: 'shadowStrangle', charId: id, fromX: f.x,
      x: opp.x, y: opp.y - 58, vx: 0, vy: 0,
      w: isTrueUlt ? 215 : 155, h: isTrueUlt ? 190 : 150,
      dmg: isTrueUlt ? 238 : 172, kbX: 12, kbY: -11, hitstun: 48,
      color: '#6366f1', life: isTrueUlt ? 46 : 36, pierce: true, heavy: true,
      isUlt: true, unblockable: isTrueUlt, freeze: 70, multiHitCd: 10,
      explodeRadius: isTrueUlt ? 195 : 0, telegraph: isTrueUlt ? 10 : 0
    });
    if (isTrueUlt) {
      battle.projectiles.push({
        owner: f.slot, kind: 'paperBombTag', charId: id,
        x: opp.x, y: opp.y - 80, vx: 0, vy: 2.5, w: 125, h: 125,
        dmg: 145, kbX: 16, kbY: -12, hitstun: 46, color: '#f97316',
        life: 30, heavy: true, isUlt: true, explodeRadius: 215, unblockable: true
      });
    }
    return true;
  }

  // --- Choji & Choji Kid: 超倍化肉彈戰車 / 蝶彈爆擊 ---
  if (id === 'choji_kid' || id === 'choji') {
    sfx.play('boulder_roll');
    f.vx = dir * 19; f.invuln = 26;
    battle.projectiles.push({
      owner: f.slot, kind: 'humanBoulder', charId: id,
      bounce: true, gravity: 0.45,
      x: f.x + dir * 56, y: f.y - 68, vx: dir * 14.5, vy: -8.5,
      w: isTrueUlt ? 195 : 148, h: isTrueUlt ? 185 : 142,
      dmg: isTrueUlt ? 255 : 186, kbX: 20, kbY: -12, hitstun: 48,
      color: '#ec4899', life: isTrueUlt ? 58 : 44, pierce: true, heavy: true,
      isUlt: true, unblockable: isTrueUlt, guardBreak: true, multiHitCd: 11
    });
    return true;
  }

  // --- Ino & Ino Kid: 心轉身百花繚亂連環爆 ---
  if (id === 'ino_kid' || id === 'ino') {
    sfx.play(isTrueUlt ? 'paper_bomb' : 'byakugan');
    battle.projectiles.push({
      owner: f.slot, kind: isTrueUlt ? 'sakuraStormUlt' : 'mindTransferWave', charId: id,
      x: isTrueUlt ? opp.x : f.x + dir * 56, y: (isTrueUlt ? opp.y : f.y) - 58,
      vx: isTrueUlt ? 0 : dir * 14.5, vy: 0,
      w: isTrueUlt ? 230 : 156, h: isTrueUlt ? 210 : 112,
      dmg: isTrueUlt ? 242 : 174, kbX: 14, kbY: -10, hitstun: 48,
      color: '#f472b6', life: isTrueUlt ? 48 : 44, pierce: true, heavy: true,
      isUlt: true, unblockable: isTrueUlt, freeze: 48, multiHitCd: 9, telegraph: isTrueUlt ? 9 : 0
    });
    return true;
  }

  // --- Rock Lee & Guy (表蓮華 / 裡蓮華 / 死門血龍夜凱) ---
  if (['rocklee_kid','rocklee','gate6_lee','guy','guy_gate6','guy_gate7','guy_gate8'].includes(id)) {
    const isDeadGate = (id === 'guy' && awk) || id === 'guy_gate8';
    sfx.play(isDeadGate ? 'shinra' : 'gates_open');
    f.vx = dir * (isDeadGate ? 26 : 21); f.invuln = 28;
    const isLee = id === 'rocklee_kid' || id === 'rocklee' || id === 'gate6_lee';
    if (isLee) {
      // 表蓮華 / 裡蓮華高速旋轉墜擊
      battle.projectiles.push({
        owner: f.slot, kind: 'lotusCyclone', charId: id, followOwner: f, offsetX: 28, offsetY: -56,
        x: f.x + dir * 28, y: f.y - 56, vx: 0, vy: 0,
        w: isTrueUlt ? 195 : 152, h: isTrueUlt ? 185 : 145,
        dmg: isTrueUlt ? 255 : 184, kbX: 19, kbY: -12, hitstun: 48,
        color: isTrueUlt ? '#22c55e' : '#e2e8f0', life: isTrueUlt ? 42 : 30,
        pierce: true, heavy: true, isUlt: true, unblockable: isTrueUlt, multiHitCd: 8
      });
      if (isTrueUlt) spawnGroundCrack(opp.x, GY, 220, '#22c55e');
    } else {
      const gk = isDeadGate ? 'nightDragonCrimson' : (id === 'guy_gate7' ? 'hirudoraTiger' : 'morningPeacock');
      battle.projectiles.push({
        owner: f.slot, kind: gk, charId: id,
        followOwner: isDeadGate ? f : null, offsetX: 64, offsetY: -56,
        x: f.x + dir * 64, y: f.y - 58, vx: isDeadGate ? 0 : dir * 17, vy: 0,
        w: isTrueUlt ? 215 : 168, h: isTrueUlt ? 170 : 138,
        dmg: isTrueUlt ? 268 : 192, kbX: 22, kbY: -12, hitstun: 50,
        color: isDeadGate ? '#ef4444' : col, life: isTrueUlt ? 46 : 36,
        pierce: true, heavy: true, isUlt: true, unblockable: isTrueUlt
      });
    }
    return true;
  }

  // --- Tenten & Tenten Kid: 雙昇龍雙卷軸忍具暴雨 ---
  if (id === 'tenten_kid' || id === 'tenten') {
    sfx.play('scroll_summon');
    spawnVfxBurst('gates_weapon', 4, f.x, f.y - 78, 175, 24);
    battle.projectiles.push({
      owner: f.slot, kind: 'twinDragonScrolls', charId: id,
      x: opp.x, y: opp.y - 68, vx: 0, vy: 0,
      w: isTrueUlt ? 245 : 185, h: isTrueUlt ? 215 : 165,
      dmg: isTrueUlt ? 245 : 178, kbX: 14, kbY: -10, hitstun: 46,
      color: '#f97316', life: isTrueUlt ? 50 : 38, pierce: true, heavy: true,
      isUlt: true, unblockable: isTrueUlt, multiHitCd: 8, telegraph: isTrueUlt ? 9 : 0
    });
    for (let m = -1; m <= 1; m++) {
      battle.projectiles.push({
        owner: f.slot, kind: 'kunaiFanRain', charId: id,
        x: f.x + dir * (58 + m * 24), y: f.y - 94, vx: dir * 15.5, vy: 3.2 + m * 1.2,
        w: 98, h: 82, dmg: 64, kbX: 9, kbY: -6, hitstun: 30,
        color: '#fde047', life: 42, pierce: true, isUlt: true
      });
    }
    return true;
  }

  // --- Gaara & Gaara Kid: 砂瀑送葬砂手抓取擠爆 ---
  if (id === 'gaara_kid' || id === 'gaara') {
    sfx.play('sand_wave');
    battle.projectiles.push({
      owner: f.slot, kind: 'sandClawGrab', charId: id,
      x: opp.x, y: opp.y - 54, vx: 0, vy: 0,
      w: isTrueUlt ? 225 : 168, h: isTrueUlt ? 205 : 158,
      dmg: isTrueUlt ? 252 : 182, kbX: 16, kbY: -12, hitstun: 50,
      color: '#d97706', life: isTrueUlt ? 48 : 36, pierce: true, heavy: true,
      isUlt: true, unblockable: isTrueUlt, freeze: 56, multiHitCd: 10,
      explodeRadius: isTrueUlt ? 215 : 140, telegraph: isTrueUlt ? 10 : 0
    });
    return true;
  }

  // --- Kakashi Kid / Obito Kid / Adult Sasuke (from #6) ---
  if (id === 'kakashi_kid') {
    sfx.play('chidori');
    f.vx = dir * 22; f.invuln = 24;
    battle.projectiles.push({
      owner: f.slot, kind: isTrueUlt ? 'kirinArc' : 'chidori', charId: id,
      followOwner: isTrueUlt ? null : f, offsetX: 48, offsetY: -48,
      x: isTrueUlt ? opp.x : f.x + dir * 48, y: isTrueUlt ? GY - 165 : f.y - 48,
      vx: 0, vy: 0, w: isTrueUlt ? 185 : 128, h: isTrueUlt ? 340 : 104,
      dmg: isTrueUlt ? 245 : 178, kbX: 16, kbY: -11, hitstun: 46,
      color: '#38bdf8', life: isTrueUlt ? 34 : 24, pierce: true, heavy: true,
      isUlt: true, unblockable: isTrueUlt, telegraph: isTrueUlt ? 8 : 0
    });
    return true;
  }

  if (id === 'obito_kid') {
    sfx.play(isTrueUlt ? 'sharingan' : 'fire');
    battle.projectiles.push({
      owner: f.slot, kind: 'fireDragon', charId: id,
      x: f.x + dir * 64, y: f.y - 60, vx: dir * 15, vy: 0,
      w: isTrueUlt ? 205 : 152, h: isTrueUlt ? 165 : 124,
      dmg: isTrueUlt ? 242 : 176, kbX: 17, kbY: -10, hitstun: 46,
      color: '#f97316', life: 56, pierce: true, heavy: true,
      isUlt: true, unblockable: isTrueUlt, burn: 150, explodeRadius: isTrueUlt ? 205 : 0
    });
    return true;
  }

  if (id === 'adult_sasuke' && isTrueUlt) {
    sfx.play('sharingan');
    f.x = Math.max(60, Math.min((typeof WORLD_W !== 'undefined' ? WORLD_W : 1280) - 60, opp.x - dir * 92));
    f.facing = opp.x >= f.x ? 1 : -1;
    battle.projectiles.push({
      owner: f.slot, kind: 'indrasBow', charId: id,
      x: f.x + f.facing * 82, y: f.y - 70, vx: f.facing * 20, vy: 0,
      w: 195, h: 150, dmg: 255, kbX: 19, kbY: -11, hitstun: 50,
      color: '#a855f7', life: 50, pierce: true, heavy: true,
      isUlt: true, unblockable: true, explodeRadius: 200
    });
    return true;
  }

  // --- Non-Naruto Bespoke S+I Ultimates (eliminates generic so6pShuriken fallback!) ---
  if (isTrueUlt) {
    if (id === 'sakura_kid' || id === 'sakura' || id === 'tsunade') {
      sfx.play('explode');
      battle.projectiles.push({
        owner: f.slot, kind: 'groundSlamWave', charId: id,
        x: f.x + dir * 72, y: GY - 68, vx: 0, vy: 0,
        w: 310, h: 190, dmg: 250, kbX: 18, kbY: -13, hitstun: 50,
        color: '#f472b6', life: 32, pierce: true, heavy: true, isUlt: true, unblockable: true
      });
      return true;
    }
    if (id === 'temari') {
      sfx.play('rasenshuriken');
      battle.projectiles.push({
        owner: f.slot, kind: 'lotusCyclone', charId: id,
        x: f.x + dir * 74, y: f.y - 76, vx: dir * 13.5, vy: 0,
        w: 225, h: 215, dmg: 245, kbX: 20, kbY: -12, hitstun: 48,
        color: '#2dd4bf', life: 56, pierce: true, heavy: true, isUlt: true, unblockable: true, multiHitCd: 10
      });
      return true;
    }
    if (id === 'zabuza' || id === 'suigetsu' || id === 'mei') {
      sfx.play('water');
      battle.projectiles.push({
        owner: f.slot, kind: 'waterDragonV2', charId: id,
        x: f.x + dir * 78, y: f.y - 68, vx: dir * 15, vy: 0,
        w: 215, h: 168, dmg: 248, kbX: 18, kbY: -10, hitstun: 48,
        color: '#0ea5e9', life: 56, pierce: true, heavy: true, isUlt: true, unblockable: true
      });
      return true;
    }
    if (id === 'raikage' || id === 'killerbee' || id === 'kakashi' || id === 'anbu_kakashi' || id === 'dms_kakashi') {
      sfx.play('chidori');
      battle.projectiles.push({
        owner: f.slot, kind: 'kirinArc', charId: id,
        x: opp.x, y: GY - 185, vx: 0, vy: 0,
        w: 195, h: 380, dmg: 252, kbX: 16, kbY: -12, hitstun: 50,
        color: col, life: 34, pierce: true, heavy: true, isUlt: true, unblockable: true, telegraph: 8
      });
      return true;
    }
    if (id === 'orochimaru' || id === 'kabuto' || id === 'mitsuki' || id === 'jiraiya' || id === 'hiruzen') {
      sfx.play(id === 'mitsuki' ? 'chidori' : 'scroll_summon');
      battle.projectiles.push({
        owner: f.slot, kind: id === 'mitsuki' ? 'kirinArc' : 'summonBlastUlt', charId: id,
        x: opp.x, y: id === 'mitsuki' ? GY - 180 : opp.y - 66, vx: 0, vy: 0,
        w: 225, h: id === 'mitsuki' ? 360 : 210, dmg: 248, kbX: 16, kbY: -12, hitstun: 48,
        color: col, life: 42, pierce: true, heavy: true, isUlt: true, unblockable: true,
        explodeRadius: id === 'mitsuki' ? 0 : 210, telegraph: 9
      });
      return true;
    }
    if (id === 'haku' || id === 'kankuro' || id === 'sai') {
      sfx.play(id === 'sai' ? 'scroll_summon' : 'kunai_ring');
      battle.projectiles.push({
        owner: f.slot, kind: id === 'sai' ? 'twinDragonScrolls' : 'kunaiFanRain', charId: id,
        x: id === 'haku' ? opp.x : f.x + dir * 64, y: (id === 'haku' ? opp.y : f.y) - 62,
        vx: id === 'haku' ? 0 : dir * 16.5, vy: 0,
        w: 215, h: 185, dmg: 245, kbX: 16, kbY: -11, hitstun: 48,
        color: col, life: 46, pierce: true, heavy: true, isUlt: true, unblockable: true, multiHitCd: 8
      });
      return true;
    }
    if (id === 'asuma' || id === 'kimimaro') {
      sfx.play(id === 'asuma' ? 'paper_bomb' : 'kunai_ring');
      battle.projectiles.push({
        owner: f.slot, kind: id === 'asuma' ? 'paperBombTag' : 'groundSlamWave', charId: id,
        x: opp.x, y: opp.y - 64, vx: 0, vy: 0,
        w: 235, h: 195, dmg: 248, kbX: 17, kbY: -12, hitstun: 48,
        color: col, life: 40, pierce: true, heavy: true, isUlt: true, unblockable: true,
        explodeRadius: id === 'asuma' ? 225 : 0, telegraph: 8
      });
      return true;
    }
    if (id === 'onoki') {
      sfx.play('shinra');
      battle.projectiles.push({
        owner: f.slot, kind: 'cube', charId: id,
        x: opp.x, y: opp.y - 72, vx: 0, vy: 0,
        w: 215, h: 215, dmg: 258, kbX: 16, kbY: -12, hitstun: 50,
        color: '#e0f2fe', life: 44, pierce: true, heavy: true, isUlt: true, unblockable: true,
        explodeRadius: 230, telegraph: 10
      });
      return true;
    }
    if (id === 'sarada') {
      sfx.play('sharingan');
      battle.projectiles.push({
        owner: f.slot, kind: 'groundSlamWave', charId: id,
        x: f.x + dir * 74, y: GY - 68, vx: 0, vy: 0,
        w: 265, h: 185, dmg: 246, kbX: 17, kbY: -12, hitstun: 48,
        color: '#ef4444', life: 34, pierce: true, heavy: true, isUlt: true, unblockable: true
      });
      battle.projectiles.push({
        owner: f.slot, kind: 'kirinArc', charId: id,
        x: opp.x, y: GY - 175, vx: 0, vy: 0,
        w: 155, h: 330, dmg: 125, kbX: 14, kbY: -10, hitstun: 44,
        color: '#38bdf8', life: 28, pierce: true, heavy: true, isUlt: true, unblockable: true
      });
      return true;
    }
    if (id === 'ashura') {
      sfx.play('shinra');
      battle.projectiles.push({
        owner: f.slot, kind: 'buddhaHands', charId: id,
        x: opp.x, y: opp.y - 74, vx: 0, vy: 0,
        w: 255, h: 235, dmg: 255, kbX: 17, kbY: -12, hitstun: 50,
        color: '#4ade80', life: 48, pierce: true, heavy: true, isUlt: true, unblockable: true, multiHitCd: 9, telegraph: 9
      });
      return true;
    }
    if (id === 'obito' || id === 'war_obito') {
      sfx.play('sharingan');
      battle.projectiles.push({
        owner: f.slot, kind: 'amaterasu', charId: id,
        x: opp.x, y: opp.y - 68, vx: 0, vy: 0,
        w: 240, h: 215, dmg: 252, kbX: 16, kbY: -11, hitstun: 48,
        color: '#f97316', life: 48, pierce: true, heavy: true, isUlt: true, unblockable: true,
        burn: 180, multiHitCd: 10, telegraph: 9
      });
      return true;
    }
  }

  return false;
}

// ---------------------------------------------------------------------------
// 5. CUSTOM PROJECTILE PHYSICS UPDATE (homing bugs, bouncing boulder, telegraph)
// ---------------------------------------------------------------------------
function updateCustomProjectileMotion(p, atk, def) {
  const GY = typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472;
  // Brief telegraph countdown before active hitbox engages on massive unblockable AoEs
  if (p.telegraph && p.telegraph > 0) {
    p.telegraph--;
    return { skipHit: true };
  }
  // Gentle homing for Shino's Kikaichu swarm
  if (p.homing && def && !p.followOwner) {
    const dx = def.x - p.x;
    const dy = (def.y - 46) - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const spd = Math.max(6.5, Math.hypot(p.vx, p.vy));
    p.vx += ((dx / d) * spd - p.vx) * p.homing;
    p.vy += ((dy / d) * spd - p.vy) * p.homing;
  }
  // Ground bounce for Choji's Human Boulder
  if (p.bounce && p.y >= GY - p.h * 0.35 && p.vy > 0) {
    p.y = GY - p.h * 0.35;
    p.vy = -Math.max(6.5, Math.abs(p.vy) * 0.78);
    if (typeof battle !== 'undefined') battle.shake = Math.max(battle.shake, 7);
    if (typeof spawnGroundCrack === 'function') spawnGroundCrack(p.x, GY, 95, p.color);
    if (typeof sfx !== 'undefined') sfx.play('boulder_roll');
  }
  return { skipHit: false };
}

// ---------------------------------------------------------------------------
// 6. CUSTOM PROJECTILE RENDERER (`drawCustomProjectiles`)
//    Returns true if `p.kind` was drawn using our 4 new RGBA VFX sheets.
// ---------------------------------------------------------------------------
function drawCustomProjectiles(c, p, tk) {
  const dir = p.vx < 0 ? -1 : (p.vx > 0 ? 1 : (p.followOwner ? p.followOwner.facing : 1));

  // Optional pre-impact telegraph ring for huge unblockable AoE ultimates
  if (p.telegraph && p.telegraph > 0) {
    const GY = typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472;
    c.save();
    const pulse = 0.6 + 0.4 * Math.sin(tk * 0.8);
    c.strokeStyle = p.color || '#facc15';
    c.fillStyle = 'rgba(250, 204, 21, 0.14)';
    c.lineWidth = 3.5;
    c.globalAlpha = pulse;
    c.beginPath();
    c.ellipse(p.x, Math.min(GY - 2, p.y + p.h * 0.32), p.w * 0.52, 18, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
    return true;
  }

  switch (p.kind) {
    // --- hyuga_shadow sheet ---
    case 'bagua64Array': {
      // Spinning ground Bagua circle + alternating Air Palm/Twin Lion strikes
      const GY = typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472;
      c.save();
      c.translate(Math.round(p.x), Math.round(Math.min(GY - 4, p.y + 44)));
      c.scale(1, 0.34);
      drawVFXCellV2(c, 'hyuga_shadow', 0, 0, 0, p.w * 1.45, p.w * 1.45, { rot: tk * 0.14, alpha: 0.92 });
      c.restore();
      drawVFXCellV2(c, 'hyuga_shadow', 0, p.x, p.y, p.w * 1.12, p.h * 1.12, { rot: -tk * 0.12, alpha: 0.48, additive: true });
      const strikeCell = (Math.floor(tk / 3) % 2 === 0) ? 1 : 2;
      drawVFXCellV2(c, 'hyuga_shadow', strikeCell, p.x + Math.sin(tk * 0.9) * 32, p.y + Math.cos(tk * 0.7) * 18, p.w * 0.68, p.h * 0.68, { flipX: (tk % 6) < 3 });
      return true;
    }
    case 'airPalm':
      drawVFXCellV2(c, 'hyuga_shadow', 1, p.x, p.y, p.w * 1.5, p.h * 1.45, { flipX: dir < 0 });
      return true;
    case 'twinLions':
      drawVFXCellV2(c, 'hyuga_shadow', 2, p.x, p.y, p.w * 1.55, p.h * 1.5, { flipX: dir < 0 });
      return true;
    case 'kaitenDome':
      drawVFXCellV2(c, 'hyuga_shadow', 3, p.x, p.y, p.w * 1.25, p.h * 1.25, { rot: tk * 0.42 });
      return true;
    case 'shadowStitch':
      if (p.fromX !== undefined) {
        c.save();
        c.strokeStyle = '#1e1b4b';
        c.lineWidth = 10;
        c.beginPath();
        c.moveTo(p.fromX, p.y + 26);
        c.quadraticCurveTo((p.fromX + p.x) * 0.5, p.y + 18 + Math.sin(tk * 0.45) * 6, p.x, p.y + 26);
        c.stroke();
        c.strokeStyle = '#7c3aed';
        c.lineWidth = 2.5;
        c.stroke();
        c.restore();
      }
      drawVFXCellV2(c, 'hyuga_shadow', 4, p.x, p.y, p.w * 1.45, p.h * 1.35, { flipX: p.fromX !== undefined && p.x < p.fromX });
      return true;
    case 'shadowStrangle':
      drawVFXCellV2(c, 'hyuga_shadow', 5, p.x, p.y, p.w * 1.35, p.h * 1.25, { rot: Math.sin(tk * 0.25) * 0.12 });
      return true;
    case 'mindTransferWave':
      drawVFXCellV2(c, 'hyuga_shadow', 6, p.x, p.y, p.w * 1.5, p.h * 1.4, { flipX: dir < 0 });
      return true;
    case 'sakuraBurst':
    case 'sakuraStormUlt':
      drawVFXCellV2(c, 'hyuga_shadow', 7, p.x, p.y, p.w * 1.45, p.h * 1.45, { rot: tk * 0.18 });
      if (p.kind === 'sakuraStormUlt') {
        drawVFXCellV2(c, 'hyuga_shadow', 6, p.x, p.y, p.w * 1.2, p.h * 0.9, { rot: -tk * 0.22, alpha: 0.78 });
      }
      return true;

    // --- beast_bug sheet ---
    case 'fangDrill':
      drawVFXCellV2(c, 'beast_bug', 0, p.x, p.y, p.w * 1.55, p.h * 1.45, { flipX: dir < 0, rot: Math.sin(tk * 0.9) * 0.08 });
      return true;
    case 'beastClaw':
      drawVFXCellV2(c, 'beast_bug', 1, p.x, p.y, p.w * 1.45, p.h * 1.45, { flipX: dir < 0 });
      return true;
    case 'wolfWhirlwind':
      drawVFXCellV2(c, 'beast_bug', 2, p.x, p.y, p.w * 1.5, p.h * 1.5, { flipX: dir < 0 });
      return true;
    case 'humanBoulder':
      drawVFXCellV2(c, 'beast_bug', 3, p.x, p.y, p.w * 1.35, p.h * 1.35, { rot: tk * 0.42 * dir });
      return true;
    case 'bugSwarm':
      drawVFXCellV2(c, 'beast_bug', 4, p.x, p.y, p.w * 1.45, p.h * 1.45, { rot: Math.sin(tk * 0.3) * 0.15 });
      return true;
    case 'bugSphere':
      drawVFXCellV2(c, 'beast_bug', 5, p.x, p.y, p.w * 1.35, p.h * 1.35, { rot: tk * 0.22 });
      return true;
    case 'sandShieldRing':
      drawVFXCellV2(c, 'beast_bug', 6, p.x, p.y, p.w * 1.28, p.h * 1.28, { rot: tk * 0.34 });
      return true;
    case 'sandClawGrab':
      drawVFXCellV2(c, 'beast_bug', 7, p.x, p.y, p.w * 1.38, p.h * 1.38, { flipX: dir < 0 });
      return true;

    // --- gates_weapon sheet ---
    case 'gateSteamBurst':
      drawVFXCellV2(c, 'gates_weapon', 0, p.x, p.y, p.w * 1.35, p.h * 1.35);
      return true;
    case 'lotusCyclone':
      drawVFXCellV2(c, 'gates_weapon', 1, p.x, p.y, p.w * 1.35, p.h * 1.38, { flipX: (tk % 4) < 2 });
      return true;
    case 'leafWhirlwind':
      drawVFXCellV2(c, 'gates_weapon', 2, p.x, p.y, p.w * 1.45, p.h * 1.4, { rot: tk * 0.38 });
      return true;
    case 'nightDragonCrimson':
      drawVFXCellV2(c, 'gates_weapon', 3, p.x, p.y, p.w * 1.58, p.h * 1.52, { flipX: dir < 0 });
      return true;
    case 'twinDragonScrolls':
      drawVFXCellV2(c, 'gates_weapon', 4, p.x, p.y - 24, p.w * 1.15, p.h * 1.15);
      drawVFXCellV2(c, 'gates_weapon', 5, p.x, p.y + 12, p.w * 1.22, p.h * 1.05, { rot: Math.sin(tk * 0.6) * 0.35 });
      return true;
    case 'kunaiFanRain':
      drawVFXCellV2(c, 'gates_weapon', 5, p.x, p.y, p.w * 1.45, p.h * 1.45, { flipX: dir < 0, rot: Math.atan2(p.vy, Math.abs(p.vx) || 1) * (dir < 0 ? -1 : 1) });
      return true;
    case 'paperBombTag':
      drawVFXCellV2(c, 'gates_weapon', 6, p.x, p.y, p.w * 1.45, p.h * 1.45, { rot: tk * 0.25 });
      return true;
    case 'summonBlastUlt':
      drawVFXCellV2(c, 'gates_weapon', 7, p.x, p.y, p.w * 1.4, p.h * 1.4);
      return true;

    // --- impact_storm sheet ---
    case 'groundSlamWave':
      drawVFXCellV2(c, 'impact_storm', 3, p.x, p.y, p.w * 1.35, p.h * 1.35);
      return true;
    case 'waterDragonV2':
      drawVFXCellV2(c, 'impact_storm', 4, p.x, p.y, p.w * 1.55, p.h * 1.48, { flipX: dir < 0 });
      return true;
    case 'kirinArc':
      drawVFXCellV2(c, 'impact_storm', 5, p.x, p.y, p.w * 1.48, p.h * 1.08, { flipX: (tk % 4) < 2 });
      return true;
    case 'amaterasu':
      drawVFXCellV2(c, 'impact_storm', 6, p.x, p.y, p.w * 1.42, p.h * 1.42, { flipX: (tk % 6) < 3 });
      return true;

    // --- Six-Tails Skeletal Kyuubi (sage_naruto awakened) ---
    case 'sixTailsClaw':
      drawVFXCellV2(c, 'beast_bug', 1, p.x, p.y, p.w * 1.5, p.h * 1.45, {
        flipX: dir < 0,
        filter: 'hue-rotate(-22deg) saturate(2.2) contrast(1.25)'
      });
      drawVFXCellV2(c, 'impact_storm', 6, p.x, p.y, p.w * 1.05, p.h * 1.05, { alpha: 0.72 });
      return true;
    case 'sixTailsOrb':
    case 'sixTailsBijuudamaUlt': {
      const r = Math.max(p.w, p.h) * (p.kind === 'sixTailsBijuudamaUlt' ? 0.56 : 0.48);
      // Swirling black-crimson flame aura
      drawVFXCellV2(c, 'impact_storm', 6, p.x, p.y, r * 3.1, r * 3.1, { rot: tk * 0.24, alpha: 0.9 });
      c.save();
      c.translate(Math.round(p.x), Math.round(p.y));
      // Crimson plasma rim
      const g = c.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 1.35);
      g.addColorStop(0, '#090205');
      g.addColorStop(0.55, '#450a0a');
      g.addColorStop(0.78, '#dc2626');
      g.addColorStop(1, 'rgba(220,38,38,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r * 1.35, 0, Math.PI * 2);
      c.fill();
      // Pitch-black dense Bijuu core with red lightning arcs
      c.fillStyle = '#070104';
      c.strokeStyle = '#ef4444';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
      return true;
    }

    default:
      return false;
  }
}

// ---------------------------------------------------------------------------
// 7. UPGRADED COMBAT VFX HELPERS (Hit Sparks, Guard Break, Sub Wood, Cut-In,
//    and KO-Only In-Arena Ultimate Finish)
// ---------------------------------------------------------------------------
function spawnEnhancedSubVfx(f) {
  const sf = f.def.subFx || 'wood';
  const x = f.x, y = f.y;
  if (sf === 'wood') {
    spawnVfxBurst('impact_storm', 7, x, y - 44, 128, 18);
    if (typeof spawnSmokeLog === 'function') spawnSmokeLog(x, y);
    sfx.play('sub_wood');
    return true;
  }
  if (sf === 'bug') {
    spawnVfxBurst('beast_bug', 4, x, y - 46, 120, 16);
    sfx.play('bug_swarm');
    return true;
  }
  if (sf === 'sand') {
    spawnVfxBurst('beast_bug', 6, x, y - 46, 122, 16);
    sfx.play('sand_wave');
    return true;
  }
  if (sf === 'lightning') {
    spawnVfxBurst('impact_storm', 5, x, y - 48, 124, 14);
    sfx.play('chidori');
    return true;
  }
  if (sf === 'water') {
    spawnVfxBurst('impact_storm', 4, x, y - 46, 120, 15);
    sfx.play('water');
    return true;
  }
  if (sf === 'kamui') {
    spawnVfxBurst('impact_storm', 2, x, y - 46, 132, 14);
    sfx.play('sharingan');
    return true;
  }
  return false;
}

function spawnEnhancedHitVfx(attacker, defender, options = {}) {
  const av = getCharAudioVisualProfile(attacker.def.id, attacker.awakened);
  if (options.guardBreak) {
    sfx.play('guard_break');
    spawnVfxBurst('impact_storm', 1, defender.x, defender.y - 46, 148, 15);
    spawnMangaSfx(defender.x, defender.y - 102, MANGA_SFX.crack, '#facc15', 28);
    return;
  }
  // Sharp anime cross-star hit spark on every impact!
  spawnVfxBurst('impact_storm', 0, defender.x, defender.y - 46, options.heavy ? 132 : 84, options.heavy ? 12 : 8, {
    rot: Math.random() * 1.4
  });
  if (options.heavy) {
    spawnVfxBurst(av.heavySheet, av.heavyCell, defender.x, defender.y - 46, 136, 13, {
      flipX: attacker.facing < 0
    });
  }
}

function spawnShunshinCancelVfx(f) {
  spawnVfxBurst('impact_storm', 2, f.x - f.facing * 14, f.y - 44, 108, 11, { flipX: f.facing < 0 });
  spawnMangaSfx(f.x, f.y - 84, MANGA_SFX.shunshin, '#7dd3fc', 20);
}

/**
 * In-Arena Cut-In Replacement (IRON RULE 1 & 2):
 * ZERO freezing window, ZERO Chinese move name banner!
 * Just punchy camera zoom, sky darkening, flash, and pure Japanese katakana SFX.
 */
function triggerCutInV2(fighter, _unusedText, _unusedSub, color) {
  if (!battle) return;
  const col = color || (fighter.awakened ? fighter.def.awakenColor : fighter.def.themeColor);
  battle.flashAlpha = Math.max(battle.flashAlpha, 0.32);
  battle.flashColor = col;
  battle.shake = Math.max(battle.shake, 10);
  battle.camPunch = Math.max(battle.camPunch, 0.11);
  battle.skyDarken = Math.max(battle.skyDarken, 26);
  spawnVfxBurst('impact_storm', 2, fighter.x, fighter.y - 52, 142, 12, { flipX: fighter.facing < 0 });
  spawnMangaSfx(fighter.x, fighter.y - 110, MANGA_SFX.menace, col, 28);
}

/**
 * KO-ONLY In-Arena Ultimate Finish (IRON RULE 2):
 * Invoked ONLY when `options.isUlt === true` drops `loser.hp <= 0`.
 * Renders dramatic slow-motion closeup, radiant starburst background, and "終結奧義 / ULTIMATE FINISH!"
 */
function triggerUltimateFinishV2(winner, loser, ultColor) {
  if (!battle || battle.phase !== 'fight') return;
  const col = ultColor || (winner.awakened ? winner.def.awakenColor : winner.def.themeColor) || '#facc15';
  battle.phase = 'ko';
  battle.phaseTimer = 142;
  battle.slowMo = 64;
  battle.shake = 28;
  battle.flashAlpha = 0.92;
  battle.flashColor = '#ffffff';
  battle.camPunch = 0.28;
  battle.skyDarken = 48;

  loser.state = 'knockdown';
  loser.vx = (loser.x >= winner.x ? 1 : -1) * 19;
  loser.vy = -14.5;

  battle.ultFinish = {
    winner,
    loser,
    color: col,
    timer: 132,
    maxTimer: 132
  };

  sfx.play('ult_finish');
  sfx.play('ko');
  spawnVfxBurst('impact_storm', 0, loser.x, loser.y - 46, 320, 28);
  spawnVfxBurst('fire', 2, loser.x, loser.y - 46, 290, 28);
  spawnVfxBurst('impact_storm', 3, loser.x, (typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472) - 18, 260, 26);
  spawnMangaSfx(loser.x, loser.y - 102, MANGA_SFX.boom, '#fde047', 42);

  battle.bannerText = '終結奧義';
  battle.bannerSub = 'ULTIMATE FINISH!';
  battle.bannerTimer = 132;
}

/**
 * Dramatic Storm-style starburst radial overlay for `battle.ultFinish` in `renderBattle`.
 */
function renderUltimateFinishOverlay(c, battleRef, canvasW, canvasH) {
  if (!battleRef || !battleRef.ultFinish) return;
  const uf = battleRef.ultFinish;
  const p = 1 - uf.timer / uf.maxTimer;
  const tk = battleRef.ambientTick || 0;
  const cx = canvasW * 0.5;
  const cy = canvasH * 0.5;

  c.save();
  // Golden-tinted cinematic vignette wash
  const grad = c.createRadialGradient(cx, cy, 80, cx, cy, canvasW * 0.65);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(10,6,20,0.68)');
  c.fillStyle = grad;
  c.fillRect(0, 0, canvasW, canvasH);

  // Rotating anime starburst speed lines
  c.translate(cx, cy);
  const rayAlpha = Math.min(0.75, (1 - p) * 1.15);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2 + tk * 0.035;
    const r1 = 125 + ((i * 29 + tk * 14) % 135);
    c.strokeStyle = i % 3 === 0 ? '#fef08a' : (i % 3 === 1 ? '#ffffff' : uf.color);
    c.globalAlpha = rayAlpha * (i % 2 === 0 ? 0.9 : 0.55);
    c.lineWidth = i % 4 === 0 ? 4.5 : 2.2;
    c.beginPath();
    c.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    c.lineTo(Math.cos(a) * 660, Math.sin(a) * 660);
    c.stroke();
  }

  // Expanding golden shockwave ring
  if (p < 0.45) {
    const rp = p / 0.45;
    c.globalAlpha = (1 - rp) * 0.85;
    c.strokeStyle = '#fde047';
    c.lineWidth = 8 * (1 - rp) + 2;
    c.beginPath();
    c.arc(0, 0, 60 + rp * 420, 0, Math.PI * 2);
    c.stroke();
  }
  c.restore();
}

// ---------------------------------------------------------------------------
// 8. STORM-STYLE AWAKENING TRANSFORMATION (840f / 14s, Knockback, Super Armor,
//    <40% HP Comeback ×1.75 Charge, Bespoke Awakening VFX & SFX, Zero Chinese)
// ---------------------------------------------------------------------------
const AWAKEN_DURATION_FRAMES = 840; // 14s @ 60fps
const AWAKEN_SUPER_ARMOR_IDS = new Set([
  'guy', 'guy_gate8', 'sage_naruto', 'sixtails_naruto',
  'naruto_kid', 'kurama_naruto', 'hokage_naruto', 'baryon',
  'killerbee', 'juubito', 'juubidara', 'choji', 'choji_kid'
]);

function hasAwakenSuperArmor(f) {
  return !!(f && f.awakened && AWAKEN_SUPER_ARMOR_IDS.has(f.def.id));
}

function getAwakenChargeMultiplier(f) {
  if (!f || !f.maxHp) return 1.0;
  return (f.hp / f.maxHp) < 0.40 ? 1.75 : 1.0;
}

function triggerAwakeningV2(f, opp, isBurst = false) {
  if (!battle || !f) return;
  const id = f.def.id;
  if (isBurst) {
    f.energy = Math.max(0, f.energy - 100);
  } else {
    f.energy = Math.min(300, f.energy + 60);
  }

  // Shockwave knockback around awakening fighter so transformation is safe & impactful!
  if (opp && Math.abs(opp.x - f.x) < 220 && Math.abs(opp.y - f.y) < 130) {
    opp.vx = (opp.x >= f.x ? 1 : -1) * 16.5;
    opp.vy = -8.8;
    opp.state = 'knockdown';
    opp.stateTimer = 36;
  }

  f.awakened = true;
  f.awakenGauge = 100;
  f.awakenTimer = AWAKEN_DURATION_FRAMES;
  f.awakenMaxTimer = AWAKEN_DURATION_FRAMES;
  f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.1));
  f.state = 'awaken';
  f.stateTimer = 26;
  f.stateDur = 26;
  f.invuln = 44;
  f.vx = 0;
  f.hitstun = 0;

  const av = getCharAudioVisualProfile(id, true);
  const col = f.def.awakenColor || f.def.themeColor || '#facc15';
  sfx.play(av.awakenSfx || 'awaken');

  battle.shake = Math.max(battle.shake, 16);
  battle.flashAlpha = Math.max(battle.flashAlpha, 0.42);
  battle.flashColor = col;
  battle.camPunch = Math.max(battle.camPunch, 0.14);
  battle.skyDarken = Math.max(battle.skyDarken, 34);

  // Bespoke awakening VFX burst
  if (id === 'guy' || id === 'rocklee' || id === 'rocklee_kid') {
    spawnVfxBurst('gates_weapon', id === 'guy' ? 3 : 0, f.x, f.y - 54, 210, 22);
    spawnMangaSfx(f.x, f.y - 114, MANGA_SFX.boom, col, 32);
  } else if (id === 'sage_naruto' || id === 'naruto_kid' || id === 'hokage_naruto' || id === 'killerbee') {
    spawnVfxBurst('impact_storm', 6, f.x, f.y - 54, 215, 22);
    spawnMangaSfx(f.x, f.y - 114, MANGA_SFX.roar, col, 32);
  } else if (id === 'hinata' || id === 'hinata_kid' || id === 'neji' || id === 'neji_kid') {
    spawnVfxBurst('hyuga_shadow', 0, f.x, f.y - 52, 200, 20);
    spawnMangaSfx(f.x, f.y - 112, MANGA_SFX.zap, col, 30);
  } else if (id === 'gaara' || id === 'gaara_kid') {
    spawnVfxBurst('beast_bug', 6, f.x, f.y - 52, 200, 20);
    spawnMangaSfx(f.x, f.y - 112, MANGA_SFX.sand, col, 30);
  } else {
    spawnVfxBurst('impact_storm', 2, f.x, f.y - 52, 185, 18);
    spawnVfxBurst('fire', 7, f.x, f.y - 48, 185, 18);
    spawnMangaSfx(f.x, f.y - 112, MANGA_SFX.menace, col, 30);
  }

  if (typeof spawnGroundCrack === 'function') spawnGroundCrack(f.x, f.y, 175, col);
  if (typeof spawnParticles === 'function') spawnParticles(f.x, f.y - 48, 36, col, 9.5, 6, -0.05, 34);
}

// ---------------------------------------------------------------------------
// 9. STORM 3 CLASH SYSTEM, JUST GUARD PARRY, CHAKRA CHASE DASH & IMPACT FRAMES
//    Aligned with #15 — ultra-lightweight 60fps, zero Chinese text on canvas.
// ---------------------------------------------------------------------------

/**
 * Projectile vs Projectile Clash ("忍術對波"):
 * Call once per frame inside `updateProjectiles()` after moving projectiles.
 * Higher-damage jutsu deducts clash loss and pierces through; evenly matched jutsus detonate together!
 */
function resolveProjectileClashes(battleRef) {
  if (!battleRef || !battleRef.projectiles || battleRef.projectiles.length < 2) return 0;
  const list = battleRef.projectiles;
  let clashes = 0;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!a || a.life <= 0 || (a.telegraph && a.telegraph > 0) || a.kind === 'groundTrail') continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (!b || b.life <= 0 || a.owner === b.owner || (b.telegraph && b.telegraph > 0) || b.kind === 'groundTrail') continue;
      if (Math.abs(a.x - b.x) < (a.w + b.w) * 0.42 && Math.abs(a.y - b.y) < (a.h + b.h) * 0.42) {
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const bigClash = !!(a.isUlt || b.isUlt || a.heavy || b.heavy);
        const da = a.dmg || 40;
        const db = b.dmg || 40;
        const diff = Math.abs(da - db);
        const maxD = Math.max(da, db, 1);

        if (diff > maxD * 0.28) {
          // Stronger jutsu shatters weaker jutsu and surges forward!
          const win = da > db ? a : b;
          const lose = da > db ? b : a;
          win.dmg = Math.max(18, Math.round(win.dmg - lose.dmg * 0.55));
          lose.life = 0;
        } else {
          // Evenly matched — dramatic mutual detonation!
          a.life = 0;
          b.life = 0;
        }

        battleRef.hitstop = Math.max(battleRef.hitstop || 0, bigClash ? 7 : 5);
        battleRef.shake = Math.max(battleRef.shake || 0, bigClash ? 18 : 12);
        battleRef.flashAlpha = Math.max(battleRef.flashAlpha || 0, bigClash ? 0.46 : 0.28);
        battleRef.flashColor = '#ffffff';
        battleRef.camPunch = Math.max(battleRef.camPunch || 0, bigClash ? 0.12 : 0.06);
        if (bigClash) triggerImpactFrame(battleRef, 2);

        if (typeof sfx !== 'undefined') sfx.play(bigClash ? 'shinra' : 'explode');
        if (typeof spawnVfxBurst === 'function') {
          spawnVfxBurst('impact_storm', 0, mx, my, bigClash ? 210 : 138, 16);
          spawnVfxBurst('impact_storm', 1, mx, my, bigClash ? 195 : 122, 14);
          spawnVfxBurst('fire', 7, mx, my, bigClash ? 220 : 140, 14);
        }
        if (typeof spawnParticles === 'function') spawnParticles(mx, my, bigClash ? 28 : 16, '#fef08a', 9, 5, 0.05, 22);
        if (typeof spawnMangaSfx === 'function') spawnMangaSfx(mx, my - 38, MANGA_SFX.boom, '#fde047', bigClash ? 34 : 26);
        clashes++;
        if (a.life <= 0) break;
      }
    }
  }
  return clashes;
}

const MELEE_CLASH_STATES = new Set([
  'atk1', 'atk2', 'atk3', 'atk4', 'fwdAtk',
  'upAtk', 'upAtk2', 'upAtk3', 'downAtk', 'downAtk2', 'downAtk3',
  'airAtk', 'airAtk2', 'airAtk3', 'airDownAtk'
]);

/**
 * Melee Blade / Taijutsu Clash ("拼刀衝突"):
 * Call once per frame in `updateBattle()` when both fighters swing simultaneously at close range.
 */
function resolveMeleeClash(p1, p2, battleRef) {
  if (!p1 || !p2 || !battleRef) return false;
  if (!MELEE_CLASH_STATES.has(p1.state) || !MELEE_CLASH_STATES.has(p2.state)) return false;
  if (p1.hitChecked || p2.hitChecked) return false;
  if (Math.abs(p1.x - p2.x) > 106 || Math.abs(p1.y - p2.y) > 76) return false;

  const mx = (p1.x + p2.x) * 0.5;
  const my = (p1.y + p2.y) * 0.5 - 46;
  const dir = p2.x >= p1.x ? 1 : -1;

  p1.hitChecked = true;
  p2.hitChecked = true;
  p1.vx = -dir * 10.5;
  p2.vx = dir * 10.5;
  p1.invuln = Math.max(p1.invuln || 0, 8);
  p2.invuln = Math.max(p2.invuln || 0, 8);

  battleRef.hitstop = Math.max(battleRef.hitstop || 0, 6);
  battleRef.shake = Math.max(battleRef.shake || 0, 11);
  battleRef.flashAlpha = Math.max(battleRef.flashAlpha || 0, 0.25);
  battleRef.flashColor = '#fef08a';
  battleRef.camPunch = Math.max(battleRef.camPunch || 0, 0.065);

  if (typeof sfx !== 'undefined') sfx.play('kunai_ring');
  if (typeof spawnVfxBurst === 'function') {
    spawnVfxBurst('impact_storm', 0, mx, my, 148, 13);
    spawnVfxBurst('impact_storm', 1, mx, my, 124, 12);
  }
  if (typeof spawnParticles === 'function') spawnParticles(mx, my, 18, '#fde047', 8.5, 4.5, 0.08, 18);
  if (typeof spawnMangaSfx === 'function') spawnMangaSfx(mx, my - 42, MANGA_SFX.clang, '#fde047', 28);
  return true;
}

/**
 * Just Guard Parry ("完美格擋彈反"):
 * Call inside `applyHit` when `isGuard === true`.
 * If defender tapped guard within the last 7 frames (`defender.guardFrames <= 7`):
 * zero chip damage, golden parry burst, staggers attacker for 18 frames, +35 chakra to defender!
 */
function tryJustGuardParry(attacker, defender, battleRef) {
  if (!attacker || !defender || !battleRef) return false;
  const gf = defender.guardFrames || 0;
  if (gf <= 0 || gf > 7) return false;

  const pushDir = attacker.x >= defender.x ? 1 : -1;
  defender.energy = Math.min(300, (defender.energy || 0) + 35);
  if (!defender.awakened) defender.awakenGauge = Math.min(100, (defender.awakenGauge || 0) + 12);
  defender.invuln = Math.max(defender.invuln || 0, 14);

  // Stagger melee/close attacker for 18 frames!
  if (Math.abs(attacker.x - defender.x) < 220) {
    attacker.state = 'hurt';
    attacker.stateTimer = 18;
    attacker.hitstun = 18;
    attacker.vx = pushDir * 11.5;
    attacker.vy = Math.min(attacker.vy || 0, -2.5);
  }

  battleRef.hitstop = Math.max(battleRef.hitstop || 0, 7);
  battleRef.shake = Math.max(battleRef.shake || 0, 10);
  battleRef.flashAlpha = Math.max(battleRef.flashAlpha || 0, 0.28);
  battleRef.flashColor = '#fef08a';
  battleRef.camPunch = Math.max(battleRef.camPunch || 0, 0.08);

  if (typeof sfx !== 'undefined') {
    sfx.play('kunai_ring');
    sfx.play('guard_break');
  }
  if (typeof spawnVfxBurst === 'function') {
    spawnVfxBurst('impact_storm', 1, defender.x + defender.facing * 20, defender.y - 46, 152, 15);
    spawnVfxBurst('impact_storm', 0, defender.x + defender.facing * 20, defender.y - 46, 128, 12);
  }
  if (typeof spawnParticles === 'function') spawnParticles(defender.x + defender.facing * 20, defender.y - 46, 22, '#facc15', 8, 4.5, 0.06, 20);
  if (typeof spawnMangaSfx === 'function') spawnMangaSfx(defender.x, defender.y - 102, MANGA_SFX.clang, '#fde047', 30);
  return true;
}

/**
 * Storm 3 Chakra Air Chase Dash ("查克拉空中追擊"):
 * Call in `performDash` or `updateFighter` when dash is pressed while opponent is launched/hurt.
 * Costs 18 chakra and curves directly toward the airborne/knocked-back opponent for instant air combos!
 */
function tryChakraChaseDash(f, opp, battleRef) {
  if (!f || !opp || !battleRef) return false;
  if (opp.state !== 'hurt' && opp.state !== 'knockdown') return false;
  const dist = Math.hypot(opp.x - f.x, opp.y - f.y);
  if (dist < 72 || dist > 680 || (f.energy || 0) < 18) return false;

  f.energy = Math.max(0, f.energy - 18);
  const dir = opp.x >= f.x ? 1 : -1;
  const tx = opp.x - dir * 42;
  const ty = opp.y - 12;
  const dx = tx - f.x;
  const dy = ty - f.y;
  const len = Math.hypot(dx, dy) || 1;
  const spd = f.awakened ? 22 : 19.5;

  f.facing = dir;
  f.state = 'dash';
  f.stateTimer = 14;
  f.stateDur = 14;
  f.invuln = 11;
  f.vx = (dx / len) * spd;
  f.vy = Math.max(-15, Math.min(12, (dy / len) * spd));
  f.visSx = 1.28;
  f.visSy = 0.78;
  f.visRot = dir * 0.2;

  if (typeof sfx !== 'undefined') sfx.play('dash');
  if (typeof spawnVfxBurst === 'function') {
    spawnVfxBurst('impact_storm', 2, f.x - dir * 16, f.y - 44, 128, 12, { flipX: dir < 0 });
  }
  if (typeof spawnParticles === 'function') spawnParticles(f.x, f.y - 42, 14, '#38bdf8', 6.5, 4.5, 0.02, 18);
  if (typeof spawnMangaSfx === 'function') spawnMangaSfx(f.x, f.y - 88, MANGA_SFX.shunshin, '#38bdf8', 22);
  return true;
}

/**
 * Ultra-lightweight 60fps Anime Impact Frame (2–3 frames of stark high-contrast B&W flash
 * on heavy combo finishers, ult hits, and huge jutsu clashes).
 */
function triggerImpactFrame(battleRef, frames = 2) {
  if (!battleRef) return;
  battleRef.impactFrame = Math.max(battleRef.impactFrame || 0, Math.min(4, frames));
}

function renderImpactFrameOverlay(c, battleRef, canvasW, canvasH) {
  if (!battleRef || !battleRef.impactFrame || battleRef.impactFrame <= 0) return;
  const rem = battleRef.impactFrame;
  c.save();
  // Fast composite-only B&W anime impact flash (zero expensive CSS filter blur/invert!)
  c.globalCompositeOperation = 'difference';
  c.fillStyle = rem % 2 === 0 ? 'rgba(255,255,255,0.88)' : 'rgba(235,245,255,0.65)';
  c.fillRect(0, 0, canvasW, canvasH);
  // Crisp manga impact corner radial spikes
  c.globalCompositeOperation = 'source-over';
  c.strokeStyle = rem % 2 === 0 ? '#000000' : '#ffffff';
  c.lineWidth = 3;
  c.globalAlpha = 0.55;
  const cx = canvasW * 0.5, cy = canvasH * 0.5;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rem * 0.25;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * 260, cy + Math.sin(a) * 180);
    c.lineTo(cx + Math.cos(a) * 640, cy + Math.sin(a) * 440);
    c.stroke();
  }
  c.restore();
  battleRef.impactFrame--;
}

// ---------------------------------------------------------------------------
// 10. AUTHENTIC STORM AWAKENED MOVESET MUTATION (Aligned with #22)
//     - `fireAwakenedSpecial(f, opp, mode)`: Mutated U / W+U / S+U / Air+U jutsu
//       when `f.awakened === true` (distinct range, VFX, SFX vs base state).
//     - `fireAwakenedAction(f, opp, mode)`: Authentic Storm rule — while awakened,
//       regular S+I ultimates are locked; I / W+I / S+I unleash the character's
//       fast-startup Awakened Exclusive Burst Action (100 chakra, `isUlt: true`
//       so it still triggers in-arena ULTIMATE FINISH on KO!).
// ---------------------------------------------------------------------------
const AWAKENED_ACTION_COST = 100;

function fireAwakenedSpecial(f, opp, mode = 'neutral') {
  if (!f || !f.awakened || !battle) return false;
  const id = f.def.id;
  const col = f.def.awakenColor || f.def.themeColor || '#facc15';
  const dir = f.facing;
  const GY = typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472;
  const WW = typeof WORLD_W !== 'undefined' ? WORLD_W : 1280;
  const av = getCharAudioVisualProfile(id, true);

  // 1. Guy (8th Gate Night Guy): Sekizo Rapid Crimson Air Cannons!
  if (id === 'guy' || id === 'guy_gate8') {
    sfx.play('gates_open');
    f.vx = dir * 17; f.invuln = 14;
    spawnMangaSfx(f.x, f.y - 104, MANGA_SFX.boom, '#ef4444', 28);
    for (let i = 0; i < (mode === 'up' ? 2 : 3); i++) {
      battle.projectiles.push({
        owner: f.slot, kind: 'nightDragonCrimson', charId: id,
        x: f.x + dir * (56 + i * 28), y: f.y - 54 - (mode === 'up' ? i * 32 : (i - 1) * 14),
        vx: dir * (17.5 + i * 1.4), vy: mode === 'up' ? -5.5 : (mode === 'air' ? 5.5 : 0),
        w: 118, h: 92, dmg: 38, kbX: 11, kbY: -6.5, hitstun: 28,
        color: '#dc2626', life: 36, pierce: true, heavy: true, guardBreak: i === 2
      });
    }
    return true;
  }

  // 2. Sage Naruto (Six-Tails Skeletal Kyuubi): Rapid Black-Red Bijuu-dama Barrage + Bone Claw!
  if (id === 'sage_naruto' || id === 'sixtails_naruto') {
    sfx.play('bijuu_roar');
    spawnMangaSfx(f.x, f.y - 106, MANGA_SFX.roar, '#dc2626', 30);
    if (mode === 'down') {
      f.vx = dir * 16; f.invuln = 14;
      spawnGroundCrack(f.x + dir * 56, GY, 180, '#dc2626');
      battle.projectiles.push({
        owner: f.slot, kind: 'sixTailsClaw', charId: 'sixtails_naruto',
        x: f.x + dir * 74, y: f.y - 54, vx: dir * 12, vy: 0,
        w: 158, h: 114, dmg: 92, kbX: 15, kbY: -8.5, hitstun: 32,
        color: '#991b1b', life: 24, pierce: true, heavy: true, guardBreak: true
      });
      return true;
    }
    const count = mode === 'up' ? 2 : 3;
    for (let i = 0; i < count; i++) {
      battle.projectiles.push({
        owner: f.slot, kind: 'sixTailsOrb', charId: 'sixtails_naruto',
        x: f.x + dir * (52 + i * 24), y: f.y - 58 + (i - 1) * 18,
        vx: dir * (14.5 + i * 1.2), vy: mode === 'up' ? -5.2 : (mode === 'air' ? 5.2 : (i - 1) * 1.3),
        w: 88, h: 88, dmg: 40, kbX: 10, kbY: -6, hitstun: 26,
        color: '#dc2626', life: 48, heavy: true, explodeRadius: i === count - 1 ? 135 : 0
      });
    }
    return true;
  }

  // 3. Hokage Naruto (Baryon Mode): Instant Crimson Flash Rasengan + Chakra/Awaken Drain!
  if (id === 'hokage_naruto' || id === 'baryon') {
    sfx.play('rasengan');
    spawnVfxBurst('impact_storm', 2, f.x, f.y - 46, 138, 12, { flipX: dir < 0 });
    f.x = Math.max(60, Math.min(WW - 60, opp.x - opp.facing * 64));
    f.y = opp.y; f.facing = opp.x >= f.x ? 1 : -1; f.invuln = 16;
    spawnMangaSfx(f.x, f.y - 102, MANGA_SFX.shunshin, '#ef4444', 26);
    battle.projectiles.push({
      owner: f.slot, kind: 'rasengan', charId: 'baryon', followOwner: f, offsetX: 44, offsetY: -48,
      x: f.x + f.facing * 44, y: f.y - 48, vx: 0, vy: 0, w: 118, h: 118,
      dmg: 88, kbX: 13.5, kbY: -7.5, hitstun: 30, color: '#ef4444',
      life: 20, pierce: true, heavy: true, drainChakra: 45
    });
    return true;
  }

  // 4. Naruto Kid / Naruto / Six Paths Naruto (Kurama / KCM / Ashura Awakened Specials)
  if (id === 'naruto_kid' || id === 'kurama_naruto' || id === 'naruto' || id === 'kcm_naruto' || id === 'sixpaths_naruto') {
    const isRed = id === 'naruto_kid' || id === 'kurama_naruto';
    sfx.play(isRed ? 'bijuu_roar' : 'rasenshuriken');
    spawnMangaSfx(f.x, f.y - 98, isRed ? MANGA_SFX.roar : MANGA_SFX.boom, col, 26);
    battle.projectiles.push({
      owner: f.slot, kind: isRed ? 'kuramaHead' : 'so6pShuriken', charId: id,
      x: f.x + dir * 64, y: f.y - 58, vx: dir * 14.5, vy: mode === 'up' ? -4.5 : (mode === 'air' ? 5.0 : 0),
      w: 132, h: 118, dmg: 86, kbX: 13, kbY: -7.5, hitstun: 30,
      color: col, life: 48, pierce: isRed, heavy: true, explodeRadius: isRed ? 0 : 145
    });
    return true;
  }

  // 5. Uchiha / Susanoo / Kakashi / Obito Awakened Specials (Yasaka / Amaterasu / Kamui / Dark Chidori)
  if (['sasuke_kid','cm2_sasuke','sasuke','taka_sasuke','rinne_sasuke','adult_sasuke','itachi','edo_itachi','madara','valley_madara','juubidara','shisui','kakashi','dms_kakashi','anbu_kakashi','kakashi_kid','obito','war_obito','obito_kid','juubito','indra','sarada'].includes(id)) {
    const isLightning = ['sasuke_kid','cm2_sasuke','kakashi','dms_kakashi','anbu_kakashi','kakashi_kid','adult_sasuke','rinne_sasuke','sarada'].includes(id);
    sfx.play(isLightning ? 'chidori' : 'sharingan');
    spawnMangaSfx(f.x, f.y - 102, isLightning ? MANGA_SFX.lightning : MANGA_SFX.slash, col, 26);
    if (mode === 'down') {
      battle.projectiles.push({
        owner: f.slot, kind: 'amaterasu', charId: id,
        x: opp.x, y: opp.y - 54, vx: 0, vy: 0, w: 148, h: 136,
        dmg: 82, kbX: 7, kbY: -7, hitstun: 32, color: '#dc2626',
        life: 32, pierce: true, heavy: true, burn: 140, multiHitCd: 10
      });
    } else if (isLightning) {
      battle.projectiles.push({
        owner: f.slot, kind: mode === 'up' ? 'kirinArc' : 'indrasBow', charId: id,
        x: mode === 'up' ? opp.x : f.x + dir * 68, y: mode === 'up' ? GY - 155 : f.y - 58,
        vx: mode === 'up' ? 0 : dir * 18.5, vy: mode === 'air' ? 5.5 : 0,
        w: mode === 'up' ? 128 : 142, h: mode === 'up' ? 290 : 102,
        dmg: 86, kbX: 13, kbY: -7.5, hitstun: 30, color: col, life: 36, pierce: true, heavy: true
      });
    } else {
      for (let m = -1; m <= 1; m++) {
        battle.projectiles.push({
          owner: f.slot, kind: 'shuriken', charId: id,
          x: f.x + dir * (52 + Math.abs(m) * 16), y: f.y - 58 + m * 22,
          vx: dir * 15, vy: m * 1.4, w: 76, h: 76, dmg: 38, kbX: 8, kbY: -5,
          hitstun: 24, color: col, life: 48, pierce: true, burn: 80
        });
      }
    }
    return true;
  }

  // 6. Rock Lee (6th Gate): Morning Peacock Fire Fist Barrage!
  if (id === 'rocklee' || id === 'rocklee_kid' || id === 'gate6_lee') {
    sfx.play('gates_open');
    f.vx = dir * 16; f.invuln = 14;
    spawnMangaSfx(f.x, f.y - 98, MANGA_SFX.boom, '#22c55e', 26);
    battle.projectiles.push({
      owner: f.slot, kind: 'morningPeacock', charId: id,
      x: f.x + dir * 60, y: f.y - 54, vx: dir * 15.5, vy: mode === 'up' ? -4.5 : (mode === 'air' ? 5 : 0),
      w: 148, h: 124, dmg: 84, kbX: 14, kbY: -7.5, hitstun: 30,
      color: '#4ade80', life: 38, pierce: true, heavy: true, multiHitCd: 9
    });
    return true;
  }

  // 7. Hyuga (Hinata / Neji): Awakened Twin Lions / Super Kaiten
  if (id === 'hinata' || id === 'hinata_kid' || id === 'neji' || id === 'neji_kid') {
    sfx.play('byakugan');
    spawnMangaSfx(f.x, f.y - 98, MANGA_SFX.palm, col, 26);
    battle.projectiles.push({
      owner: f.slot, kind: mode === 'down' ? 'kaitenDome' : 'twinLions', charId: id,
      followOwner: mode === 'down' ? f : null, offsetX: 0, offsetY: -48,
      x: f.x + dir * 56, y: f.y - 52, vx: mode === 'down' ? 0 : dir * 15.5, vy: 0,
      w: 152, h: 132, dmg: 84, kbX: 13.5, kbY: -7.5, hitstun: 30,
      color: col, life: mode === 'down' ? 24 : 40, pierce: true, heavy: true, drainChakra: 48
    });
    return true;
  }

  // 8. Kiba / Shino / Shikamaru / Choji / Ino / Tenten / Gaara Awakened Specials
  if (id === 'kiba' || id === 'kiba_kid') {
    sfx.play('fang_drill');
    f.vx = dir * 18; f.invuln = 14;
    battle.projectiles.push({
      owner: f.slot, kind: 'wolfWhirlwind', charId: id,
      x: f.x + dir * 58, y: f.y - 56, vx: dir * 16, vy: 0, w: 146, h: 122,
      dmg: 86, kbX: 14, kbY: -7.5, hitstun: 30, color: '#ef4444', life: 42, pierce: true, heavy: true, multiHitCd: 9
    });
    return true;
  }
  if (id === 'shino' || id === 'shino_kid') {
    sfx.play('bug_swarm');
    battle.projectiles.push({
      owner: f.slot, kind: 'bugSphere', charId: id, homing: 0.14,
      x: f.x + dir * 54, y: f.y - 54, vx: dir * 10.5, vy: 0, w: 136, h: 136,
      dmg: 80, kbX: 8, kbY: -6, hitstun: 32, color: '#7c3aed', life: 56,
      pierce: true, heavy: true, drainChakra: 48, freeze: 48, multiHitCd: 11
    });
    return true;
  }
  if (id === 'shikamaru' || id === 'shikamaru_kid') {
    sfx.play('shadow_bind');
    battle.projectiles.push({
      owner: f.slot, kind: 'shadowStitch', charId: id, fromX: f.x,
      x: opp.x, y: opp.y - 36, vx: 0, vy: 0, w: 144, h: 112,
      dmg: 74, kbX: 4, kbY: -4, hitstun: 42, color: '#6366f1', life: 34, pierce: true, freeze: 92
    });
    battle.projectiles.push({
      owner: f.slot, kind: 'paperBombTag', charId: id,
      x: opp.x, y: opp.y - 72, vx: 0, vy: 3.5, w: 68, h: 68,
      dmg: 54, kbX: 10, kbY: -8, hitstun: 28, color: '#f97316', life: 24, explodeRadius: 135
    });
    return true;
  }
  if (id === 'choji' || id === 'choji_kid') {
    sfx.play('boulder_roll');
    f.vx = dir * 17; f.invuln = 16;
    battle.projectiles.push({
      owner: f.slot, kind: 'humanBoulder', charId: id, bounce: true, gravity: 0.42,
      x: f.x + dir * 52, y: f.y - 62, vx: dir * 14.5, vy: -7.5, w: 146, h: 146,
      dmg: 92, kbX: 16, kbY: -9, hitstun: 32, color: '#ec4899', life: 48,
      pierce: true, heavy: true, guardBreak: true, multiHitCd: 11
    });
    return true;
  }
  if (id === 'ino' || id === 'ino_kid') {
    sfx.play('paper_bomb');
    battle.projectiles.push({
      owner: f.slot, kind: 'mindTransferWave', charId: id,
      x: f.x + dir * 56, y: f.y - 52, vx: dir * 14.5, vy: 0, w: 138, h: 88,
      dmg: 76, kbX: 5, kbY: -5, hitstun: 42, color: '#f472b6', life: 44, freeze: 82, explodeRadius: 128
    });
    return true;
  }
  if (id === 'tenten' || id === 'tenten_kid') {
    sfx.play('scroll_summon');
    for (let i = -1; i <= 1; i++) {
      battle.projectiles.push({
        owner: f.slot, kind: i === 0 ? 'twinDragonScrolls' : 'kunaiFanRain', charId: id,
        x: f.x + dir * (56 + Math.abs(i) * 18), y: f.y - 58 + i * 24,
        vx: dir * 16.5, vy: i * 1.4, w: 112, h: 92, dmg: 38, kbX: 8.5, kbY: -5,
        hitstun: 24, color: '#f97316', life: 46, pierce: true
      });
    }
    return true;
  }
  if (id === 'gaara' || id === 'gaara_kid') {
    sfx.play('sand_wave');
    battle.projectiles.push({
      owner: f.slot, kind: mode === 'down' ? 'sandShieldRing' : 'sandClawGrab', charId: id,
      followOwner: mode === 'down' ? f : null, offsetX: 0, offsetY: -48,
      x: mode === 'down' ? f.x : opp.x, y: (mode === 'down' ? f.y : opp.y) - 52,
      vx: 0, vy: 0, w: 158, h: 146, dmg: 84, kbX: 13.5, kbY: -9, hitstun: 34,
      color: '#d97706', life: 30, pierce: true, heavy: true, freeze: mode === 'down' ? 0 : 54, explodeRadius: mode === 'down' ? 0 : 138
    });
    return true;
  }

  // 9. All Remaining Awakened Characters — tailored by bespoke AV profile (ZERO generic fallback!)
  sfx.play(av.specSfx || av.heavySfx || 'beam');
  spawnMangaSfx(f.x, f.y - 98, av.manga || MANGA_SFX.boom, col, 26);
  const kindMap = {
    water: 'waterDragonV2',
    sand_control: 'lotusCyclone',
    expansion_tank: 'groundSlamWave',
    shadow_tactics: 'kirinArc',
    weapon_master: 'paperBombTag',
    rasengan_brawler: 'karmaRasen'
  };
  const projKind = (['kisame','tobirama','suigetsu','zabuza','mei'].includes(id)) ? 'waterDragonV2'
    : (id === 'onoki' || id === 'kawaki' || id === 'isshiki') ? 'cube'
    : (id === 'pain' || id === 'edo_nagato') ? 'almightyPush'
    : (id === 'minato' || id === 'edo_minato') ? 'raijinFlash'
    : (id === 'hashirama' || id === 'yamato' || id === 'ashura') ? 'woodDragon'
    : (id === 'deidara') ? 'c3Dragon'
    : (id === 'konan') ? 'paperStorm'
    : (id === 'sasori' || id === 'kankuro') ? 'ironPyramid'
    : (id === 'hidan') ? 'bloodScythe'
    : (id === 'kakuzu' || id === 'hiruzen') ? 'maskBeam'
    : (id === 'momoshiki') ? 'momoPhoenix'
    : (id === 'kaguya' || id === 'toneri') ? 'kaguyaOrb'
    : (id === 'killerbee' || id === 'raikage' || id === 'mitsuki') ? 'kirinArc'
    : (kindMap[av.group] || 'summonBlastUlt');

  const isTargeted = ['cube','almightyPush','raijinFlash','paperStorm','bloodScythe','kirinArc','summonBlastUlt'].includes(projKind);
  battle.projectiles.push({
    owner: f.slot, kind: projKind, charId: id,
    x: isTargeted ? opp.x : f.x + dir * 64,
    y: isTargeted ? (projKind === 'kirinArc' ? GY - 155 : opp.y - 58) : f.y - 56,
    vx: isTargeted ? 0 : dir * 15, vy: 0,
    w: 148, h: projKind === 'kirinArc' ? 300 : 128,
    dmg: 86, kbX: 14, kbY: -8.5, hitstun: 32, color: col,
    life: isTargeted ? 32 : 48, pierce: true, heavy: true,
    explodeRadius: ['cube','c3Dragon','paperBombTag','kaguyaOrb'].includes(projKind) ? 148 : 0
  });
  return true;
}

/**
 * Awakened Exclusive Burst Action (Storm Authentic Rule):
 * While awakened, pressing I / W+I / S+I executes this fast-startup 100-chakra burst
 * instead of standard 200-chakra ultimates. Carries `isUlt: true` so KO triggers ULTIMATE FINISH!
 */
function fireAwakenedAction(f, opp, mode = 'neutral') {
  if (!f || !f.awakened || !battle) return false;
  const id = f.def.id;
  const col = f.def.awakenColor || f.def.themeColor || '#ef4444';
  const dir = f.facing;
  const GY = typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472;
  const av = getCharAudioVisualProfile(id, true);

  battle.shake = Math.max(battle.shake, 22);
  battle.skyDarken = Math.max(battle.skyDarken, 44);
  battle.camPunch = Math.max(battle.camPunch, 0.16);
  triggerImpactFrame(battle, 2);
  spawnGroundCrack(f.x, f.y, 195, col);
  spawnMangaSfx(f.x, f.y - 112, av.ultManga || MANGA_SFX.boom, col, 34);

  // Delegate to custom awakened ultimate visuals first (covers Six-Tails, Night Guy, Konoha 12, Kids, etc.)
  if (fireCustomUltimates(f, opp, 'down')) return true;

  // Bespoke Awakened Burst Actions for Naruto / Sasuke / Akatsuki / Legends / Boruto
  sfx.play(av.ultSfx || 'shinra');
  const ultKind = av.ultKind || 'summonBlastUlt';
  if (['naruto_kid','kurama_naruto','naruto','kcm_naruto','sixpaths_naruto','hokage_naruto','baryon'].includes(id)) {
    battle.projectiles.push({
      owner: f.slot, kind: id === 'hokage_naruto' || id === 'baryon' ? 'kuramaHead' : 'so6pShuriken', charId: id,
      x: f.x + dir * 68, y: f.y - 68, vx: dir * 16.5, vy: 0,
      w: 185, h: 175, dmg: 235, kbX: 19, kbY: -11, hitstun: 48,
      color: col, life: 58, pierce: id === 'hokage_naruto' || id === 'baryon',
      heavy: true, isUlt: true, unblockable: true, explodeRadius: 215,
      drainChakra: (id === 'hokage_naruto' || id === 'baryon') ? 75 : 0
    });
    return true;
  }

  const targeted = ['tsukuyomiMoon','chibakuCore','paperStorm','bloodScythe','buddhaHands','twinMeteors','raijinFlash','daikokutenStorm','dharmaRing'].includes(ultKind);
  battle.projectiles.push({
    owner: f.slot, kind: ultKind, charId: id,
    x: targeted ? opp.x : f.x + dir * 74,
    y: targeted ? (['chibakuCore','twinMeteors','daikokutenStorm'].includes(ultKind) ? 85 : opp.y - 64) : f.y - 66,
    vx: targeted ? 0 : dir * 17.5,
    vy: ['chibakuCore','twinMeteors','daikokutenStorm'].includes(ultKind) ? 10.5 : 0,
    w: 205, h: 185, dmg: 238, kbX: 18, kbY: -11, hitstun: 48,
    color: col, life: 52, pierce: !['chibakuCore','twinMeteors','daikokutenStorm','c3Dragon','karmaRasen','kaguyaOrb'].includes(ultKind),
    heavy: true, isUlt: true, unblockable: true,
    explodeRadius: ['chibakuCore','twinMeteors','daikokutenStorm','c3Dragon','karmaRasen','kaguyaOrb','indrasBow'].includes(ultKind) ? 220 : 0,
    multiHitCd: ['tsukuyomiMoon','paperStorm','bloodScythe','buddhaHands','raijinFlash','dharmaRing'].includes(ultKind) ? 9 : 0
  });
  return true;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    MANGA_SFX,
    RGBA_ALPHA_VFX_SHEETS,
    AWAKEN_DURATION_FRAMES,
    AWAKEN_SUPER_ARMOR_IDS,
    MELEE_CLASH_STATES,
    AWAKENED_ACTION_COST,
    sanitizeCombatMangaText,
    drawVFXCellV2,
    getCharAudioVisualProfile,
    fireCustomSpecials,
    fireCustomUltimates,
    fireAwakenedSpecial,
    fireAwakenedAction,
    updateCustomProjectileMotion,
    drawCustomProjectiles,
    spawnEnhancedSubVfx,
    spawnEnhancedHitVfx,
    spawnShunshinCancelVfx,
    triggerCutInV2,
    triggerUltimateFinishV2,
    renderUltimateFinishOverlay,
    hasAwakenSuperArmor,
    getAwakenChargeMultiplier,
    triggerAwakeningV2,
    resolveProjectileClashes,
    resolveMeleeClash,
    tryJustGuardParry,
    tryChakraChaseDash,
    triggerImpactFrame,
    renderImpactFrameOverlay
  };
}



