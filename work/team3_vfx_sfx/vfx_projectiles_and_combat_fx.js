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
      ultKind: id === 'sasuke_kid' ? (awakened ? 'cm2BlackChidori' : 'lionBarrage') : (id === 'sasuke' ? (awakened ? 'susanooFlameArrow' : 'kirinStrike') : (id === 'adult_sasuke' ? 'indrasArrow' : (id === 'taka_sasuke' ? 'susanooFlameArrow' : 'indrasArrow')))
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
      ultKind: id === 'shisui' ? 'kotoamatsukamiRing' : 'tsukuyomiMoon'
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
      ultKind: id === 'kisame' ? 'megaShark' : (id === 'tobirama' ? 'tandemPaperBombs' : (id === 'zabuza' ? 'demonMistExecution' : (id === 'suigetsu' ? 'waterDemonWave' : 'lavaBoilCataclysm')))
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
      ultKind: id === 'sasori' ? 'ironPyramid' : 'blackSecretMachine'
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
      ultKind: id === 'yamato' ? 'woodHokageSeal' : (id === 'ashura' ? 'ashuraAvatarArms' : 'buddhaHands')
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
// <<V12_MOVES_BEGIN>> (generated block — source: work/team6_audit/v12_engine.js + v12_data.js; spliced by splice_v12.py)
// ---------------------------------------------------------------------------
// V12 CANON MOVE ENGINE: every slot (U, W+U, S+U, I, W+I, S+I) of every form is a
// (kind, template, opts) triple looked up in V12_MOVES. Kinds not drawn elsewhere are
// drawn procedurally by drawV12Styled() from V12_KIND_STYLE (shape + palette) so
// @vfx-art can replace them with multi-frame animations by kind id.
// ---------------------------------------------------------------------------
const V12_PAL = {
  fire: ['#f97316', '#fde047'], water: ['#38bdf8', '#e0f2fe'], wind: ['#6ee7b7', '#ecfeff'],
  lightning: ['#60a5fa', '#fde047'], earth: ['#a16207', '#d6a85f'], wood: ['#22c55e', '#bbf7d0'],
  dark: ['#7c3aed', '#1e1b4b'], blood: ['#dc2626', '#450a0a'], ice: ['#7dd3fc', '#f0f9ff'],
  lava: ['#ea580c', '#7f1d1d'], sand: ['#d97706', '#fde68a'], light: ['#facc15', '#fff7ed'],
  ink: ['#1f2937', '#9ca3af'], chakra: ['#38bdf8', '#ffffff'], pink: ['#f472b6', '#fbcfe8'],
  poison: ['#84cc16', '#3f6212'], steel: ['#94a3b8', '#f1f5f9'], bone: ['#e2e8f0', '#94a3b8'],
  paper: ['#e0f2fe', '#ffffff'], purple: ['#a855f7', '#f5d0fe'], kurama: ['#f59e0b', '#dc2626'],
  mist: ['#cbd5e1', '#64748b'], green: ['#4ade80', '#14532d'], gold: ['#fbbf24', '#fffbeb'],
  steam: ['#bae6fd', '#ffffff'], slime: ['#a3e635', '#ecfccb'], boil: ['#f0abfc', '#be185d'],
  red: ['#ef4444', '#fecaca'], black: ['#0f172a', '#a855f7'], white: ['#ffffff', '#93c5fd']
};
// kind -> [shape, palette]; registered by the data table (V12_KIND_STYLE[kind] = ...)
const V12_KIND_STYLE = {};
const V12_MOVES = {};
const V12_SLOT_TIER = {
  U:  { dmg: 52,  kbX: 7,  kbY: -5,  hs: 24, life: 48 },
  WU: { dmg: 58,  kbX: 4,  kbY: -11, hs: 28, life: 44 },
  SU: { dmg: 56,  kbX: 9,  kbY: -6,  hs: 26, life: 48 },
  I:  { dmg: 168, kbX: 14, kbY: -9,  hs: 44, life: 54 },
  WI: { dmg: 150, kbX: 8,  kbY: -13, hs: 42, life: 52 },
  SI: { dmg: 250, kbX: 19, kbY: -11, hs: 50, life: 60 },
  AI: { dmg: 162, kbX: 12, kbY: 8,   hs: 42, life: 46 }
};
const V12_SLOT_OF_MODE = { U: { neutral: 'U', air: 'U', up: 'WU', down: 'SU' }, I: { neutral: 'I', air: 'AI', up: 'WI', down: 'SI' } };

function v12DefKey(f) {
  const id = f.def.id;
  if (f.awakened && V12_MOVES[id + '*']) return id + '*';
  return V12_MOVES[id] ? id : null;
}

function v12Spec(f, group, mode) {
  const key = v12DefKey(f);
  if (!key) return null;
  let slot = V12_SLOT_OF_MODE[group][mode] || V12_SLOT_OF_MODE[group].neutral;
  let row = V12_MOVES[key];
  let s = row[slot];
  if (!s && key.endsWith('*')) { row = V12_MOVES[f.def.id]; s = row && row[slot]; }
  if (!s && slot === 'AI') {
    slot = 'I';
    row = V12_MOVES[key];
    s = row[slot];
    if (!s && key.endsWith('*')) { row = V12_MOVES[f.def.id]; s = row && row[slot]; }
  }
  return s ? { slot, spec: s } : null;
}

// Returns true when handled. group: 'U' (special) | 'I' (super)
function v12Fire(f, opp, mode, group) {
  const hit = v12Spec(f, group, mode);
  if (!hit) return false;
  const { slot, spec } = hit;
  const kind = spec[0];
  const tmpl = spec[1];
  const o = spec[2] || {};
  const T = V12_SLOT_TIER[slot] || V12_SLOT_TIER.I;
  const awk = !!f.awakened;
  const col = (V12_KIND_STYLE[kind] && V12_PAL[V12_KIND_STYLE[kind][1]]) ? V12_PAL[V12_KIND_STYLE[kind][1]][0] : (awk ? f.def.awakenColor : f.def.themeColor);
  const dir = f.facing;
  const GY = typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472;
  const WW = typeof WORLD_W !== 'undefined' ? WORLD_W : 1280;
  const big = slot === 'SI', sup = group === 'I';
  const dm = (o.dm || 1) * (awk ? 1.16 : 1);
  const w = Math.round((o.w || (sup ? (big ? 200 : 150) : 96)) * (awk ? 1.08 : 1));
  const h = Math.round(o.h || (sup ? (big ? 170 : 125) : 80));
  const base = {
    owner: f.slot, kind, charId: f.def.id, color: o.col || col,
    w, h, dmg: Math.round(T.dmg * dm),
    kbX: o.kbX !== undefined ? o.kbX : T.kbX,
    kbY: o.kbY !== undefined ? o.kbY : T.kbY,
    hitstun: T.hs,
    life: o.life || T.life, heavy: sup || !!o.heavy, pierce: o.pierce !== undefined ? o.pierce : true
  };
  if (awk) base.awakened = true;
  if (o.col) base.awakenTint = true;
  if (sup) { base.isUlt = true; if (big) base.unblockable = true; }
  if (o.ex) base.explodeRadius = o.ex;
  if (o.md) base.multiHitCd = o.md;
  if (o.hom) base.homing = o.hom;
  if (o.fz) base.freeze = o.fz;
  if (o.dc) base.drainChakra = o.dc;
  if (o.gb) base.guardBreak = true;
  if (o.bounce) base.bounce = true;
  if (o.grav) base.grav = o.grav;
  if (o.unb) base.unblockable = true;
  if (o.tel) base.telegraph = o.tel;
  if (o.pull) {
    base.pull = o.pull;
    base.pullForce = (typeof o.pull === 'number' && o.pull > 1) ? o.pull : 10;
    base.pullOwner = f;
  }
  const push = (p) => { battle.projectiles.push(Object.assign({}, base, p)); };
  const air = mode === 'air' || slot === 'AI' || f.y < GY - 24;
  const sfxName = o.sfx || (V12_KIND_STYLE[kind] ? ({ water: 'water', fire: 'fire', lightning: 'chidori', wind: 'swing', blood: 'heavy', sand: 'sand_wave', steam: 'water', ice: 'water' }[V12_KIND_STYLE[kind][1]]) : null) || 'slash';
  try { sfx.play(sfxName); } catch (e) { /* ignore */ }
  spawnMangaSfx(f.x, f.y - 100, o.manga || (big ? MANGA_SFX.boom : (sup ? MANGA_SFX.slash : MANGA_SFX.smash)), base.color, big ? 30 : 22);
  // Gravitational pull impulse (e.g. Bansho Ten'in / Universal Pull)
  if (o.pull && opp) {
    const pullTargetX = Math.max(60, Math.min(WW - 60, f.x + dir * 74));
    const dxPull = pullTargetX - opp.x;
    if (Math.abs(opp.x - f.x) < 540 && (opp.invuln || 0) <= 0) {
      opp.x = Math.max(50, Math.min(WW - 50, opp.x + dxPull * 0.44));
      opp.vx = Math.sign(dxPull || -dir) * Math.min(15, Math.max(8, Math.abs(dxPull) * 0.08));
      opp.vy = Math.min(opp.vy || 0, -7.2);
      if (opp.state !== 'guard') opp.hitstun = Math.max(opp.hitstun || 0, 22);
      spawnParticles(opp.x, opp.y - 48, 18, base.color, 7, 4.5, -0.06, 22);
    }
    base.pullTargetX = pullTargetX;
  }
  const n = o.n || 1, sp = o.sp || 0;
  const spd = Math.max(12.5, o.spd || (sup ? 14.5 : 13));
  switch (tmpl) {
    case 'sh': {
      const shSpd = Math.max(12.5, o.spd || (sup ? 14.5 : 13));
      const shLife = Math.max(52, o.life || base.life || 54);
      let baseVx = dir * shSpd;
      let baseVy = 0;
      if (air) {
        if (opp) {
          const dx = Math.max(68, Math.abs(opp.x - f.x));
          const dy = (opp.y - 46) - (f.y - 56 + (o.oy || 0));
          const ang = Math.atan2(Math.max(-36, Math.min(340, dy)), dx);
          baseVx = dir * Math.max(shSpd * 0.72, Math.cos(ang) * shSpd);
          baseVy = Math.sin(ang) * shSpd;
          if (dy > 14 && baseVy < 2.8) baseVy = Math.min(shSpd * 0.55, Math.max(2.8, dy * 0.045));
        } else {
          baseVx = dir * (shSpd * 0.88);
          baseVy = shSpd * 0.42;
        }
      }
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        push({
          x: f.x + dir * (54 + (o.dx || 0)),
          y: f.y - 56 + (o.oy || 0) + k * (o.sy || 0),
          vx: baseVx,
          vy: baseVy + k * sp,
          dir, dirHint: dir,
          life: shLife
        });
      }
      break;
    }
    case 'bm': {
      const beamMaxW = o.w || (big ? 480 : (sup ? 420 : 320));
      const beamStartW = Math.min(beamMaxW, o.startW || 48);
      const growSpd = o.growSpd || Math.max(44, Math.ceil(beamMaxW / 6));
      const offX = o.dx !== undefined ? o.dx : 34;
      const offY = -(54 - (o.oy || 0));
      const origX = f.x + dir * offX;
      const origY = f.y + offY;
      if (air) f.vy = Math.min(f.vy || 0, 0.5);
      push({
        isBeam: true, beamGrow: true, dir, dirHint: dir,
        originX: origX, originY: origY,
        x: origX + dir * (beamStartW * 0.5), y: origY,
        vx: 0, vy: 0,
        w: beamStartW, h: o.h || (big ? 136 : (sup ? 96 : 62)),
        beamStartW, beamCurW: beamStartW, beamMaxW,
        beamGrowSpd: growSpd, beamGrowSpeed: growSpd,
        followOwner: o.follow !== false ? f : null,
        offsetX: offX, offsetY: offY,
        life: o.life || (big ? 30 : (sup ? 26 : 22)),
        md: o.md || 6, multiHitCd: o.md || 6, pierce: true
      });
      break;
    }
    case 'da': {
      const dashSpd = o.ds || (big ? 23 : (sup ? 20 : 17));
      const dashLife = o.life || (big ? 24 : 20);
      f.vx = dir * dashSpd;
      f.moveDrag = o.drag || 0.96;
      f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, dashLife);
      f.invuln = Math.max(f.invuln || 0, o.inv || 14);
      if (o.bounce) {
        if (f.y >= GY - 10) f.vy = -(o.bvy || 6.4);
        if (typeof battle !== 'undefined') battle.shake = Math.max(battle.shake || 0, 8);
        if (typeof spawnGroundCrack === 'function') spawnGroundCrack(f.x, GY, 110, base.color);
      } else if (air) {
        f.vy = o.vy !== undefined ? o.vy : Math.max(f.vy || 0, 2.5);
      }
      const offX = o.dx !== undefined ? o.dx : (o.bounce ? 12 : 48);
      const offY = -(o.oy || (o.bounce ? 48 : 54));
      push({
        followOwner: f, offsetX: offX, offsetY: offY,
        x: f.x + dir * offX, y: f.y + offY,
        vx: 0, vy: 0, dir, dirHint: dir,
        life: dashLife, multiHitCd: o.md || 8, pierce: true,
        bounce: !!o.bounce
      });
      break;
    }
    case 'ri': {
      const riseLife = o.life || 20;
      f.vy = -(o.rv || (o.pull ? 6.0 : 12.6));
      f.vx = dir * (o.ds || (o.pull ? 3.5 : 6.5));
      f.moveDrag = o.drag || 0.94;
      f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, Math.min(16, riseLife));
      f.invuln = Math.max(f.invuln || 0, 10);
      f.canJumpCancelOnHit = true;
      if (o.pull) {
        const pullX = opp ? Math.max(60, Math.min(WW - 60, f.x + dir * Math.min(200, Math.max(88, Math.abs(opp.x - f.x) * 0.55)))) : (f.x + dir * 110);
        push({
          followOwner: null,
          x: pullX, y: (opp ? opp.y : f.y) - 54,
          vx: -dir * 4.5, vy: 0, dir, dirHint: dir,
          w: Math.max(w, 175), h: Math.max(h, 130),
          kbX: 0, kbY: o.kbY !== undefined ? o.kbY : -9.5,
          life: riseLife, multiHitCd: o.md || 7,
          pull: o.pull, pullForce: base.pullForce || 10
        });
      } else {
        push({
          followOwner: f, offsetX: o.dx || 40, offsetY: -(o.oy || 70),
          x: f.x + dir * (o.dx || 40), y: f.y - (o.oy || 70),
          vx: 0, vy: 0, dir, dirHint: dir,
          kbX: o.kbX !== undefined ? o.kbX : 3.5,
          kbY: o.kbY !== undefined ? o.kbY : -13,
          life: riseLife, multiHitCd: o.md || 7
        });
      }
      break;
    }
    case 'dv': {
      const diveLife = o.life || (sup ? 24 : 20);
      if (air || f.y < GY - 6) {
        f.vy = o.rv || 14;
        f.vx = dir * (o.ds || 11);
        f.moveDrag = o.drag || 0.96;
        f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, Math.min(20, diveLife));
      } else {
        f.vy = -(o.hop || 6.0);
        f.vx = dir * (o.ds || 13);
        f.moveDrag = o.drag || 0.96;
        f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, 18);
      }
      f.invuln = Math.max(f.invuln || 0, o.inv || 10);
      const offX = o.dx !== undefined ? o.dx : 36;
      const offY = -(o.oy || 28);
      push({
        followOwner: f, offsetX: offX, offsetY: offY,
        x: f.x + dir * offX, y: f.y + offY,
        vx: 0, vy: 0, dir, dirHint: dir,
        h: Math.max(h, 112),
        kbX: o.kbX !== undefined ? o.kbX : (sup ? 11 : 8),
        kbY: o.kbY !== undefined ? o.kbY : (air ? 8 : -5),
        life: diveLife,
        multiHitCd: o.md || (o.ex ? 0 : 8),
        explodeRadius: o.ex || (!o.md && sup ? 140 : 0),
        diveSlam: true
      });
      break;
    }
    case 'tg': {
      const tx = Math.max(60, Math.min(WW - 60, opp ? opp.x : (f.x + dir * 180)));
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        push({ x: tx + k * (o.sx || 70), y: (opp ? opp.y : GY) - (o.oy || 60), vx: 0, vy: 0, dir, dirHint: dir, md: o.md || 10, multiHitCd: o.md || 10, telegraph: o.tel || (big ? 10 : 0) });
      }
      break;
    }
    case 'dr': {
      const tx = Math.max(60, Math.min(WW - 60, opp ? opp.x : (f.x + dir * 180)));
      const dropVy = Math.max(13, o.vy || 14.5);
      const dropLife = Math.max(68, o.life || 74);
      const startY = Math.min(60, air ? Math.max(16, f.y - 44) : 48);
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        push({
          x: tx + k * (o.sx || 80), y: startY - i * 28,
          vx: k * 1.2, vy: dropVy, dir, dirHint: dir,
          pierce: false, life: dropLife,
          ex: o.ex || 130, explodeRadius: o.ex || 130,
          telegraph: o.tel || (big ? 8 : 0)
        });
      }
      break;
    }
    case 'gr': {
      const grSpd = Math.max(12, o.spd || spd);
      push({ x: f.x + dir * 56, y: GY - h * 0.5, vx: dir * grSpd, vy: 0, dir, dirHint: dir, life: Math.max(52, o.life || base.life) });
      break;
    }
    case 'bu': {
      f.invuln = Math.max(f.invuln || 0, o.inv || 16);
      push({ followOwner: f, offsetX: 0, offsetY: -(o.oy || 50), x: f.x, y: f.y - (o.oy || 50), vx: 0, vy: 0, dir, dirHint: dir, w: o.w || 176, h: o.h || 140, kbX: o.kbX || 13, kbY: o.kbY || -7, life: o.life || 20, multiHitCd: o.md || 8 });
      break;
    }
    case 'wa': {
      if (opp) {
        f.x = Math.max(60, Math.min(WW - 60, opp.x - dir * (o.back || 84))); f.y = Math.min(f.y, opp.y);
        f.facing = opp.x >= f.x ? 1 : -1;
      }
      f.invuln = Math.max(f.invuln || 0, 12);
      f.moveDrag = 0.92; f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, 10);
      spawnParticles(f.x, f.y - 50, 14, base.color, 5, 4, 0, 18);
      push({ followOwner: f, offsetX: 50 * f.facing, offsetY: -56, x: f.x + f.facing * 50, y: f.y - 56, vx: 0, vy: 0, dir: f.facing, dirHint: f.facing, life: o.life || 20, multiHitCd: o.md || 6 });
      break;
    }
    case 'su': {
      push({ x: f.x + dir * (o.dx || 20), y: GY - h * 0.5 - (o.oy || 0), vx: dir * Math.max(8, o.spd || 9.5), vy: 0, dir, dirHint: dir, md: o.md || 10, multiHitCd: o.md || 10, life: Math.max(56, o.life || (big ? 66 : 56)) });
      break;
    }
    case 'tr': {
      const dist = o.dist || 190;
      const tx = Math.max(60, Math.min(WW - 60, f.x + dir * dist));
      push({ x: tx, y: GY - h * 0.5, vx: 0, vy: 0, dir, dirHint: dir, life: o.life || 64, multiHitCd: o.md || 12 });
      break;
    }
    case 'he': {
      const heal = Math.round((f.maxHp || f.def.maxHp || 1000) * (o.heal || 0.12));
      f.hp = Math.min(f.maxHp || f.def.maxHp || 1000, f.hp + heal);
      spawnParticles(f.x, f.y - 48, 20, '#4ade80', 6, 4.5, -0.08, 26);
      f.invuln = Math.max(f.invuln || 0, 12);
      push({ followOwner: f, offsetX: 0, offsetY: -50, x: f.x, y: f.y - 50, vx: 0, vy: 0, dir, dirHint: dir, w: o.w || 160, h: o.h || 130, life: o.life || 22, multiHitCd: 9 });
      break;
    }
    case 'rn': {
      const tx = Math.max(60, Math.min(WW - 60, opp ? opp.x : (f.x + dir * 160)));
      const rainVy = Math.max(13, o.vy || 13.8);
      const rainLife = Math.max(68, o.life || 72);
      const startY = air ? Math.max(18, Math.min(72, f.y - 68)) : 28;
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        push({
          x: tx + k * (o.sx || 56) - dir * 32, y: startY - (i % 3) * 24,
          vx: dir * (o.vx !== undefined ? o.vx : 1.6), vy: rainVy, dir, dirHint: dir,
          w: o.w || 56, h: o.h || 76,
          pierce: false, explodeRadius: o.ex || (sup ? 75 : 0), life: rainLife
        });
      }
      break;
    }
    default:
      push({ x: f.x + dir * 54, y: f.y - 56, vx: dir * spd, vy: 0, dir, dirHint: dir, life: Math.max(52, base.life) });
  }
  return true;
}

// ---------------------------------------------------------------------------
// Procedural styled-projectile renderer (shape families x palettes)
// ---------------------------------------------------------------------------
function drawV12Styled(c, p, tk) {
  const st = V12_KIND_STYLE[p.kind];
  if (!st) return false;
  const shape = st[0];
  const pal = V12_PAL[st[1]] || V12_PAL.chakra;
  const c1 = p.color && p.awakenTint ? p.color : pal[0], c2 = pal[1];
  const dir = p.dir || (p.vx < 0 ? -1 : (p.vx > 0 ? 1 : (p.followOwner ? p.followOwner.facing : (p.dirHint || 1))));
  const w = p.w || 90, h = p.h || 80;
  const t = tk * 0.25;
  const GY = typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472;
  c.save();
  c.translate(Math.round(p.x), Math.round(p.y));
  c.scale(dir, 1);
  const glow = (r, a) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, c2); g.addColorStop(0.45, c1); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = a; c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
  };
  c.globalCompositeOperation = 'lighter';
  switch (shape) {
    case 'orb': {
      glow(Math.max(w, h) * 0.62, 0.9);
      c.fillStyle = c2; c.beginPath(); c.arc(0, 0, Math.min(w, h) * 0.22, 0, 6.3); c.fill();
      c.strokeStyle = c1; c.lineWidth = 3;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(0, 0, Math.min(w, h) * (0.3 + i * 0.1), t * (i + 1), t * (i + 1) + 2.2); c.stroke(); }
      break;
    }
    case 'beam': {
      const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.32, c1); g.addColorStop(0.5, c2); g.addColorStop(0.68, c1); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h);
      // Muzzle charge ring at beam origin (-w / 2) and leading tip (+w / 2)
      c.fillStyle = c2; c.globalAlpha = 0.85;
      c.beginPath(); c.ellipse(-w / 2, 0, Math.min(26, h * 0.34), h * 0.56, 0, 0, 6.3); c.fill();
      c.beginPath(); c.ellipse(w / 2, 0, Math.min(22, h * 0.28), h * 0.42, 0, 0, 6.3); c.fill();
      c.globalAlpha = 0.72;
      for (let i = 0; i < 6; i++) { const xx = -w / 2 + ((i * 61 + tk * 18) % Math.max(24, w)); c.fillRect(xx, -3 + Math.sin(i + t) * h * 0.18, Math.min(30, w * 0.22), 5); }
      break;
    }
    case 'crescent': {
      c.fillStyle = c1; c.shadowColor = c1; c.shadowBlur = 12;
      c.beginPath(); c.moveTo(-w * 0.12, -h / 2); c.quadraticCurveTo(w * 0.62, -h * 0.25, w * 0.34, h / 2); c.quadraticCurveTo(w * 0.1, 0, -w * 0.12, -h / 2); c.fill();
      c.fillStyle = c2; c.beginPath(); c.moveTo(0, -h * 0.4); c.quadraticCurveTo(w * 0.45, -h * 0.18, w * 0.28, h * 0.38); c.quadraticCurveTo(w * 0.12, 0, 0, -h * 0.4); c.fill();
      break;
    }
    case 'gwave': {
      c.fillStyle = c1;
      c.beginPath(); c.moveTo(-w / 2, h / 2);
      for (let i = 0; i <= 8; i++) { const xx = -w / 2 + (w * i) / 8; c.lineTo(xx, h / 2 - h * (0.35 + 0.65 * Math.sin((i / 8) * Math.PI)) * (0.8 + 0.2 * Math.sin(t * 2 + i))); }
      c.lineTo(w / 2, h / 2); c.closePath(); c.fill();
      c.fillStyle = c2; c.globalAlpha = 0.6; c.beginPath(); c.moveTo(w * 0.1, h / 2); c.lineTo(w * 0.32, -h * 0.35); c.lineTo(w * 0.42, h / 2); c.fill();
      break;
    }
    case 'burst': {
      glow(Math.max(w, h) * 0.6, 0.55);
      c.fillStyle = c1;
      const sp = 12;
      c.beginPath();
      for (let i = 0; i < sp * 2; i++) { const a = (i / (sp * 2)) * 6.283 + t * 0.4; const r = (i % 2 ? 0.34 : 0.62) * Math.max(w, h) * 0.5 * (0.9 + 0.1 * Math.sin(t * 3 + i)); c.lineTo(Math.cos(a) * r * (w / Math.max(w, h)), Math.sin(a) * r * (h / Math.max(w, h))); }
      c.closePath(); c.fill();
      c.fillStyle = c2; c.beginPath(); c.arc(0, 0, Math.min(w, h) * 0.18, 0, 6.3); c.fill();
      break;
    }
    case 'column': {
      const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.3, c2); g.addColorStop(0.7, c1); g.addColorStop(1, 'rgba(0,0,0,0.2)');
      c.fillStyle = g; c.beginPath(); c.moveTo(-w * 0.22, -h / 2); c.lineTo(w * 0.22, -h / 2); c.lineTo(w * 0.5, h / 2); c.lineTo(-w * 0.5, h / 2); c.closePath(); c.fill();
      c.strokeStyle = c2; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-w * 0.3 + i * w * 0.2, h / 2); c.lineTo(-w * 0.1 + i * w * 0.07 - 6, -h / 2 + 8 * Math.sin(t + i)); c.stroke(); }
      break;
    }
    case 'rain': {
      c.strokeStyle = c1; c.lineWidth = 5; c.lineCap = 'round';
      for (let i = 0; i < 5; i++) { const xx = (i - 2) * w * 0.2; c.beginPath(); c.moveTo(xx - 6, -h * 0.5 + (i % 2) * 8); c.lineTo(xx + 4, h * 0.45); c.stroke(); }
      c.strokeStyle = c2; c.lineWidth = 2; for (let i = 0; i < 5; i++) { const xx = (i - 2) * w * 0.2; c.beginPath(); c.moveTo(xx - 6, -h * 0.5 + (i % 2) * 8); c.lineTo(xx + 4, h * 0.45); c.stroke(); }
      break;
    }
    case 'serpent': {
      c.strokeStyle = c1; c.lineWidth = Math.max(10, h * 0.3); c.lineCap = 'round';
      c.beginPath();
      for (let i = 0; i <= 14; i++) { const xx = -w / 2 + (w * i) / 14; const yy = Math.sin(i * 0.9 - t * 2.2) * h * 0.3; if (i) c.lineTo(xx, yy); else c.moveTo(xx, yy); }
      c.stroke();
      c.strokeStyle = c2; c.lineWidth = Math.max(4, h * 0.1); c.stroke();
      c.fillStyle = c2; c.beginPath(); c.arc(w / 2, Math.sin(14 * 0.9 - t * 2.2) * h * 0.3, h * 0.2, 0, 6.3); c.fill();
      break;
    }
    case 'swarm': {
      c.fillStyle = c1;
      for (let i = 0; i < 26; i++) { const a = i * 2.4 + t * (1 + (i % 3) * 0.3); const r = (0.2 + ((i * 37) % 80) / 100) * Math.max(w, h) * 0.5; c.globalAlpha = 0.85; c.beginPath(); c.arc(Math.cos(a) * r * (w / h > 1 ? 1 : 0.8), Math.sin(a * 1.3) * r * 0.7, 2 + (i % 3), 0, 6.3); c.fill(); }
      c.globalAlpha = 0.35; glow(Math.max(w, h) * 0.5, 0.35);
      break;
    }
    case 'ring': {
      c.strokeStyle = c1; c.lineWidth = 7; c.beginPath(); c.ellipse(0, 0, w * 0.5, h * 0.5, 0, 0, 6.3); c.stroke();
      c.strokeStyle = c2; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, w * 0.4, h * 0.4, 0, t, t + 4.4); c.stroke();
      c.beginPath(); c.ellipse(0, 0, w * 0.3, h * 0.3, 0, -t, -t + 3); c.stroke();
      glow(Math.min(w, h) * 0.35, 0.4);
      break;
    }
    case 'fist': {
      c.fillStyle = c1; c.shadowColor = c1; c.shadowBlur = 14;
      c.beginPath(); c.roundRect ? c.roundRect(-w * 0.36, -h * 0.34, w * 0.62, h * 0.68, 14) : c.rect(-w * 0.36, -h * 0.34, w * 0.62, h * 0.68); c.fill();
      c.fillStyle = c2; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(w * 0.14, -h * 0.22 + i * h * 0.15, h * 0.075, 0, 6.3); c.fill(); }
      c.strokeStyle = c2; c.lineWidth = 3; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(-w * 0.5 - i * 10, -h * 0.2 + i * 9); c.lineTo(-w * 0.2, -h * 0.2 + i * 9); c.stroke(); }
      break;
    }
    case 'hand': {
      c.fillStyle = c1; c.shadowColor = c1; c.shadowBlur = 16;
      c.beginPath(); c.ellipse(0, h * 0.12, w * 0.3, h * 0.28, 0, 0, 6.3); c.fill();
      for (let i = 0; i < 5; i++) { const a = -1.15 + i * 0.5; c.save(); c.translate(Math.cos(a - 1.57) * -w * 0.1, -h * 0.05); c.rotate(a * 0.55); c.beginPath(); c.ellipse(0, -h * 0.3, w * 0.065, h * 0.26, 0, 0, 6.3); c.fill(); c.restore(); }
      c.strokeStyle = c2; c.lineWidth = 2; c.beginPath(); c.ellipse(0, h * 0.12, w * 0.3, h * 0.28, 0, 0, 6.3); c.stroke();
      break;
    }
    case 'sword': {
      c.fillStyle = c1; c.shadowColor = c2; c.shadowBlur = 12;
      c.beginPath(); c.moveTo(-w * 0.5, -h * 0.08); c.lineTo(w * 0.42, -h * 0.14); c.lineTo(w * 0.55, 0); c.lineTo(w * 0.42, h * 0.14); c.lineTo(-w * 0.5, h * 0.08); c.closePath(); c.fill();
      c.fillStyle = c2; c.fillRect(-w * 0.45, -h * 0.025, w * 0.9, h * 0.05);
      c.fillStyle = '#111827'; c.fillRect(-w * 0.58, -h * 0.2, w * 0.08, h * 0.4);
      break;
    }
    case 'vortex': {
      c.strokeStyle = c1; c.lineWidth = 5;
      for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(0, 0, w * (0.18 + i * 0.1), h * (0.14 + i * 0.1), t * (i % 2 ? -1 : 1), 0, 4.4); c.stroke(); }
      glow(Math.min(w, h) * 0.3, 0.7);
      break;
    }
    case 'beast': {
      c.fillStyle = c1; c.shadowColor = c1; c.shadowBlur = 14;
      c.beginPath(); c.ellipse(-w * 0.08, h * 0.08, w * 0.34, h * 0.26, 0, 0, 6.3); c.fill();
      c.beginPath(); c.ellipse(w * 0.3, -h * 0.1, w * 0.17, h * 0.2, 0, 0, 6.3); c.fill();
      c.beginPath(); c.moveTo(w * 0.26, -h * 0.28); c.lineTo(w * 0.31, -h * 0.5); c.lineTo(w * 0.38, -h * 0.26); c.fill();
      c.beginPath(); c.moveTo(-w * 0.4, 0); c.quadraticCurveTo(-w * 0.62, -h * 0.3 + Math.sin(t * 3) * 10, -w * 0.55, h * 0.2); c.lineTo(-w * 0.38, h * 0.1); c.fill();
      c.fillStyle = c2; c.beginPath(); c.arc(w * 0.36, -h * 0.14, h * 0.04, 0, 6.3); c.fill();
      c.beginPath(); c.moveTo(w * 0.42, -h * 0.02); c.lineTo(w * 0.5, 0); c.lineTo(w * 0.42, h * 0.03); c.fill();
      break;
    }
    case 'tag': {
      c.fillStyle = c2; c.strokeStyle = c1; c.lineWidth = 2;
      for (let i = 0; i < 5; i++) { c.save(); c.translate((i - 2) * w * 0.2, Math.sin(t + i) * h * 0.2); c.rotate(Math.sin(t * 1.4 + i) * 0.5); c.fillRect(-7, -16, 14, 32); c.strokeRect(-7, -16, 14, 32); c.fillStyle = c1; c.fillRect(-2, -12, 4, 24); c.fillStyle = c2; c.restore(); }
      break;
    }
    case 'bolt': {
      c.strokeStyle = c2; c.lineWidth = 4; c.shadowColor = c1; c.shadowBlur = 14;
      for (let k = 0; k < 3; k++) {
        c.beginPath(); let yy = (k - 1) * h * 0.16; c.moveTo(-w / 2, yy);
        for (let i = 1; i <= 9; i++) { yy += ((Math.sin(i * 12.9 + k * 7 + Math.floor(tk / 2)) * 43758) % 1) * h * 0.3 - h * 0.15; c.lineTo(-w / 2 + (w * i) / 9, Math.max(-h / 2, Math.min(h / 2, yy))); }
        c.stroke();
      }
      c.strokeStyle = c1; c.lineWidth = 9; c.globalAlpha = 0.28; c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(w / 2, 0); c.stroke();
      break;
    }
    case 'flame': {
      for (let i = 0; i < 4; i++) {
        c.fillStyle = i % 2 ? c2 : c1; c.globalAlpha = 0.8;
        c.beginPath(); c.moveTo(-w * 0.45 + i * 6, h * 0.35);
        c.quadraticCurveTo(-w * 0.1, -h * (0.5 - i * 0.07) + Math.sin(t * 3 + i) * 8, w * 0.5 - i * 12, h * 0.05 * Math.sin(t + i));
        c.quadraticCurveTo(-w * 0.05, h * 0.5 - i * 6, -w * 0.45 + i * 6, h * 0.35); c.fill();
      }
      break;
    }
    case 'shard': {
      c.fillStyle = c1; c.strokeStyle = c2; c.lineWidth = 2;
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.32; c.save(); c.rotate(a); c.beginPath(); c.moveTo(-w * 0.1, 0); c.lineTo(w * 0.5, -6 - (i % 3) * 3); c.lineTo(w * 0.5 + 12, 0); c.lineTo(w * 0.5, 6 + (i % 3) * 3); c.closePath(); c.fill(); c.stroke(); c.restore(); }
      break;
    }
    case 'leaves': {
      c.fillStyle = c1;
      for (let i = 0; i < 18; i++) { const a = i * 0.9 + t * 1.5; const r = (0.25 + (i % 6) * 0.1) * Math.max(w, h); c.save(); c.translate(Math.cos(a) * r * 0.5, Math.sin(a * 1.2) * r * 0.35); c.rotate(a); c.fillStyle = i % 2 ? c1 : c2; c.beginPath(); c.ellipse(0, 0, 10, 4, 0, 0, 6.3); c.fill(); c.restore(); }
      break;
    }
    case 'wall': {
      c.fillStyle = c1; c.strokeStyle = c2; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-w * 0.5, h / 2); c.lineTo(-w * 0.42, -h * 0.35); c.lineTo(-w * 0.1, -h * 0.5); c.lineTo(w * 0.2, -h * 0.4); c.lineTo(w * 0.5, -h * 0.1); c.lineTo(w * 0.5, h / 2); c.closePath(); c.fill(); c.stroke();
      c.globalAlpha = 0.5; c.fillStyle = c2; for (let i = 0; i < 5; i++) c.fillRect(-w * 0.4 + i * w * 0.18, -h * 0.3 + (i % 2) * 20, 6, h * 0.5);
      break;
    }
    case 'skull': {
      c.fillStyle = c2; c.shadowColor = c1; c.shadowBlur = 12;
      c.beginPath(); c.ellipse(0, -h * 0.05, w * 0.3, h * 0.34, 0, 0, 6.3); c.fill(); c.fillRect(-w * 0.16, h * 0.18, w * 0.32, h * 0.2);
      c.fillStyle = '#0f172a'; c.beginPath(); c.ellipse(-w * 0.12, -h * 0.05, w * 0.08, h * 0.1, 0, 0, 6.3); c.ellipse(w * 0.12, -h * 0.05, w * 0.08, h * 0.1, 0, 0, 6.3); c.fill();
      break;
    }
    case 'bird': {
      c.fillStyle = c1; c.shadowColor = c1; c.shadowBlur = 10;
      const fl = Math.sin(t * 4) * h * 0.25;
      c.beginPath(); c.moveTo(w * 0.45, 0); c.lineTo(w * 0.1, -h * 0.1); c.lineTo(-w * 0.1, -h * 0.5 + fl); c.lineTo(-w * 0.18, -h * 0.05); c.lineTo(-w * 0.1, h * 0.4 - fl); c.lineTo(w * 0.1, h * 0.1); c.closePath(); c.fill();
      c.fillStyle = c2; c.beginPath(); c.arc(w * 0.32, -h * 0.02, h * 0.05, 0, 6.3); c.fill();
      break;
    }
    case 'bubble': {
      c.strokeStyle = c2; c.lineWidth = 2; c.fillStyle = c1; c.globalAlpha = 0.5;
      for (let i = 0; i < 7; i++) { const a = i * 2.1 + t; const r = h * (0.1 + (i % 3) * 0.08); c.beginPath(); c.arc(Math.cos(a) * w * 0.3, Math.sin(a * 1.1) * h * 0.3, r, 0, 6.3); c.fill(); c.stroke(); }
      glow(Math.max(w, h) * 0.45, 0.35);
      break;
    }
    case 'star': {
      c.rotate(t * 2); c.fillStyle = c1; c.strokeStyle = c2; c.lineWidth = 2;
      c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; const r = i % 2 ? 0.14 : 0.5; c.lineTo(Math.cos(a) * r * Math.min(w, h), Math.sin(a) * r * Math.min(w, h)); } c.closePath(); c.fill(); c.stroke();
      break;
    }
    case 'disc': {
      c.rotate(t * 2.5); c.fillStyle = c1; c.beginPath(); c.arc(0, 0, Math.min(w, h) * 0.5, 0, 6.3); c.fill();
      c.strokeStyle = c2; c.lineWidth = 3; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(i * 1.05) * Math.min(w, h) * 0.5, Math.sin(i * 1.05) * Math.min(w, h) * 0.5); c.stroke(); }
      break;
    }
    default:
      glow(Math.max(w, h) * 0.5, 0.8);
  }
  c.restore();
  return true;
}
// <<V12_MOVES_END>>
// <<V12_DATA_BEGIN>>
Object.assign(V12_KIND_STYLE, {"cloneRush":["burst","gold"],"kunaiBarrage":["shard","steel"],"upRasengan":["orb","chakra"],"kidRasengan":["orb","chakra"],"uzumakiBarrage":["burst","gold"],"kyuubiClawSlash":["crescent","red"],"kyuubiRoarWave":["ring","red"],"vermilionRasengan":["orb","red"],"odamaRasengan":["orb","chakra"],"rasenBarrage":["orb","chakra"],"rasenshuriken":["star","chakra"],"kcmChakraArms":["hand","kurama"],"kcmMiniBijuudama":["orb","kurama"],"kcmPlanetaryRasen":["ring","kurama"],"kcmKuramaBeam":["beam","kurama"],"frogKataPalm":["fist","gold"],"sageDoubleRasen":["orb","gold"],"sageRasenShuriken":["star","gold"],"gamabuntaOilFlame":["flame","fire"],"sixTailsClaw":["crescent","blood"],"sixTailsOrb":["orb","blood"],"sixTailsBijuudamaUlt":["beam","blood"],"sixTailsBoneSlam":["gwave","blood"],"truthSeekerOrb":["orb","black"],"lavaRasenShuriken":["star","lava"],"magnetRasen":["orb","sand"],"sixPathsUltraShuriken":["star","kurama"],"hokageRasenFlash":["orb","gold"],"kuramaTailSweep":["crescent","kurama"],"hokageKuramaAvatar":["beast","kurama"],"baryonJab":["fist","kurama"],"baryonTailWhip":["serpent","kurama"],"baryonRasenBurst":["burst","kurama"],"baryonFinalFlare":["column","kurama"],"grandFireball":["flame","fire"],"lionBarrage":["burst","steel"],"chidoriThrust":["bolt","lightning"],"dragonFlameJutsu":["serpent","fire"],"cm2BlackChidori":["bolt","dark"],"cm2WingRush":["crescent","dark"],"cm2OnyxBlast":["orb","dark"],"chidoriStream":["ring","lightning"],"chidoriSpear":["beam","lightning"],"kirinStrike":["column","lightning"],"susanooRibSlash":["crescent","purple"],"amaterasuFlames":["flame","black"],"kagutsuchiSpikes":["shard","black"],"susanooFlameArrow":["beam","purple"],"amenotejikaraSlash":["crescent","purple"],"planetaryChibaku":["orb","dark"],"indrasArrow":["beam","lightning"],"adultSwordWave":["crescent","purple"],"adultFlameSword":["sword","black"],"adultSusanooCleaver":["crescent","purple"],"leafHurricane":["vortex","wind"],"dynamicEntry":["fist","green"],"gateSteamAura":["burst","green"],"morningPeacock":["flame","fire"],"hirudoraTiger":["beast","steam"],"sekizoCannon":["fist","blood"],"nightGuyDragon":["serpent","blood"],"primaryLotus":["vortex","wind"],"hiddenLotus":["burst","green"],"leafRisingWind":["crescent","wind"],"drunkenFistFlurry":["fist","gold"],"gate6PeacockRush":["flame","green"],"cherryBlossomPunch":["fist","pink"],"cherryGroundShatter":["gwave","pink"],"hundredHealingsBurst":["ring","pink"],"cherryBlossomImpactUlt":["column","pink"],"kunaiTrapWire":["shard","steel"],"innerSakuraUpper":["fist","pink"],"logDecoyExplosion":["burst","fire"],"innerSakuraBarrageUlt":["burst","pink"],"heavenlyKick":["column","gold"],"nerveScrambleStrike":["bolt","green"],"katsuyuAcid":["bubble","slime"],"mitoticRegen":["ring","green"],"katsuyuSummonUlt":["beast","slime"],"airPalmWave":["ring","chakra"],"gentleFistStep":["hand","purple"],"twinLionsFist":["beast","purple"],"protective64Palms":["vortex","purple"],"eightTrigrams64":["ring","chakra"],"kaitenSpin":["vortex","chakra"],"mountainCrusher":["hand","chakra"],"eightTrigrams128":["ring","white"],"fangOverFang":["vortex","sand"],"passingFang":["crescent","sand"],"beastMarkingSpray":["bubble","poison"],"twoHeadedWolf":["beast","red"],"threeHeadedWolf":["beast","kurama"],"kikaichuSwarm":["swarm","dark"],"beetleSphere":["orb","dark"],"insectJamming":["ring","dark"],"parasiteSpindle":["vortex","dark"],"shadowPossession":["gwave","black"],"shadowSewing":["shard","black"],"shadowStrangle":["hand","black"],"paperBombTrap":["tag","fire"],"shadowPitfallUlt":["column","black"],"humanBoulder":["disc","earth"],"spikyBoulder":["disc","steel"],"partialExpansionPalm":["hand","earth"],"butterflyBombFist":["fist","pink"],"superExpansionSlam":["column","pink"],"flowerPetalShuriken":["leaves","pink"],"mindTransferWave":["ring","pink"],"poisonFlowerMist":["bubble","pink"],"mindDestructionPulse":["burst","purple"],"kunaiFanRain":["rain","steel"],"chainSickleSpin":["vortex","steel"],"twinDragonScrolls":["serpent","gold"],"bashosenElemental":["flame","fire"],"inkBirdStrike":["bird","ink"],"inkSnakeBind":["serpent","ink"],"inkLionRush":["beast","ink"],"inkTigerSeal":["beast","ink"],"inkGodsScroll":["column","ink"],"raikiriDash":["bolt","lightning"],"lightningHound":["beast","lightning"],"mudWallGuard":["wall","earth"],"kamuiWarp":["vortex","dark"],"kamuiRaikiri":["bolt","dark"],"kamuiShuriken":["star","dark"],"dmsSusanooSlash":["crescent","chakra"],"whiteLightBlade":["sword","white"],"anbuSilentFlash":["crescent","steel"],"chakraTrenchSlash":["crescent","wind"],"burningAshCloud":["bubble","fire"],"welcomingApproach":["hand","gold"],"woodBeamSnare":["serpent","wood"],"woodDomedWall":["wall","wood"],"woodFourPillar":["column","wood"],"woodHokageSeal":["ring","wood"],"toadFlameBullet":["flame","fire"],"needleJizo":["shard","white"],"swampUnderworld":["gwave","earth"],"massiveRasengan":["orb","chakra"],"goemonOilFire":["beam","fire"],"hiddenShadowSnakes":["serpent","poison"],"kusanagiExtend":["sword","steel"],"rashomonGate":["wall","steel"],"mandaStrike":["serpent","purple"],"eightBranchesHydra":["serpent","white"],"sandWave":["gwave","sand"],"sandShieldRing":["ring","sand"],"sandShuriken":["shard","sand"],"sandCoffin":["hand","sand"],"sandTsunami":["gwave","sand"],"sandMausoleum":["column","sand"],"shukakuSandSpear":["beam","sand"],"windScytheFan":["crescent","wind"],"windNetGust":["vortex","wind"],"weaselKamaitachi":["beast","wind"],"windSeaDragon":["serpent","wind"],"puppetPoisonDarts":["shard","poison"],"kuroariTrap":["ring","dark"],"sanshouoShield":["wall","earth"],"blackSecretMachine":["column","purple"],"waterGunShot":["orb","water"],"hydrificationDash":["gwave","water"],"waterBlobGuard":["bubble","water"],"waterGreatSword":["sword","water"],"waterArmCrush":["fist","water"],"waterDemonWave":["beast","water"],"silentMistBlade":["crescent","mist"],"executionerCleave":["sword","steel"],"hiddenMistShroud":["bubble","mist"],"waterPrisonOrb":["orb","water"],"waterDragonFang":["serpent","water"],"demonMistExecution":["crescent","blood"],"iceSenbonRain":["rain","ice"],"iceMirrorDash":["shard","ice"],"iceDomeShield":["ring","ice"],"crystalIceMirrorsUlt":["column","ice"],"fingerBoneBullets":["shard","bone"],"camelliaBoneSword":["sword","bone"],"larchBoneBurst":["burst","bone"],"clematisBoneDrill":["beam","bone"],"brackenBoneForest":["column","bone"],"acrobatSevenBlades":["crescent","lightning"],"lightningLariat":["fist","lightning"],"inkOctopusClone":["bubble","ink"],"gyukiTentacleSlam":["serpent","purple"],"eightTailsTwister":["vortex","kurama"],"gyukiBijuudama":["beam","purple"],"bodyFlickerMirage":["crescent","fire"],"haloDanceFlame":["flame","fire"],"shisuiSusanooDrill":["vortex","green"],"kotoamatsukamiRing":["ring","red"],"chakraScalpel":["crescent","chakra"],"sageWhiteRage":["ring","white"],"inorganicReanimation":["wall","earth"],"sageTayuyaFlute":["vortex","purple"],"sageSnakeDragonUlt":["serpent","white"],"crowCloneFeint":["bird","black"],"phoenixFlowerShuriken":["flame","fire"],"tsukuyomiMoon":["ring","blood"],"totsukaBlade":["sword","kurama"],"yasakaMagatama":["star","kurama"],"izanamiLoop":["vortex","purple"],"almightyPush":["ring","chakra"],"universalPull":["vortex","dark"],"blackReceiverRod":["shard","black"],"asuraMissileSalvo":["rain","fire"],"chibakuCore":["orb","earth"],"nagatoSoulDragon":["serpent","purple"],"nagatoLaserCannon":["beam","gold"],"paperShuriken":["star","paper"],"paperWingDive":["bird","paper"],"paperLance":["beam","paper"],"paperOceanUlt":["column","paper"],"clayBird":["bird","gold"],"claySpider":["burst","gold"],"c2ClayDragon":["serpent","gold"],"c3Dragon":["orb","gold"],"c4Karura":["skull","gold"],"waterSharkBullet":["beast","water"],"samehadaDrain":["sword","water"],"fiveFeedingSharks":["swarm","water"],"waterPrisonSharkDome":["bubble","water"],"megaShark":["beast","water"],"kamuiPhaseStrike":["vortex","dark"],"bombBlastDance":["vortex","fire"],"woodCuttingSprigs":["shard","wood"],"gunbaiReflect":["ring","purple"],"gedoChainBind":["serpent","purple"],"tenTailsCataclysm":["column","red"],"tripleScytheThrow":["crescent","blood"],"jashinBloodCircle":["ring","blood"],"bloodScythe":["crescent","blood"],"earthSpearFist":["fist","earth"],"searingMigraine":["flame","fire"],"falseDarkness":["bolt","lightning"],"maskBeam":["beam","fire"],"hirukoTailWhip":["serpent","poison"],"ironSandDrizzle":["rain","black"],"ironPyramid":["wall","black"],"hundredPuppetsUlt":["swarm","red"],"woodDragon":["serpent","wood"],"deepForestBloom":["leaves","wood"],"deityGates":["wall","red"],"woodGolemPunch":["fist","wood"],"buddhaHands":["hand","gold"],"waterSeveringWave":["beam","water"],"ftgSlice":["crescent","white"],"waterDragonWall":["wall","water"],"waterDragonBullet":["serpent","water"],"ftgMutualSlash":["bolt","chakra"],"tandemPaperBombs":["tag","fire"],"enmaStaffStrike":["sword","gold"],"shurikenShadowClone":["star","steel"],"mudDragonFlame":["flame","fire"],"fiveElementsCombo":["beam","gold"],"reaperDeathSeal":["skull","purple"],"ftgKunaiThrow":["shard","gold"],"raijinRasengan":["orb","gold"],"guidingThunder":["ring","gold"],"raijinFlash":["bolt","gold"],"kcmMinatoBijuudama":["orb","kurama"],"lightningElbow":["fist","lightning"],"ligerBomb":["column","lightning"],"guillotineDrop":["gwave","lightning"],"lightBoulderFist":["fist","earth"],"dustBeam":["beam","white"],"dustCubeTrap":["ring","white"],"dustDetachmentCube":["column","white"],"lavaMonsterGlob":["bubble","lava"],"boilMistCloud":["bubble","boil"],"waterPillarWall":["wall","water"],"lavaCorrosiveWave":["gwave","lava"],"boilAcidVapor":["ring","boil"],"lavaBoilCataclysm":["column","lava"],"majesticDestroyerFlame":["flame","fire"],"susanooTwinSlash":["crescent","chakra"],"twinMeteors":["orb","fire"],"majesticAttireKurama":["beast","purple"],"limboBorderJail":["hand","purple"],"stormReleaseFang":["beam","purple"],"infiniteTsukuyomi":["ring","red"],"juubitoTruthShield":["wall","black"],"nunobokoSword":["sword","black"],"fourCrimsonBarrier":["column","red"],"allKillingAshBones":["shard","bone"],"eightyGodsVacuum":["fist","white"],"expansiveTruthOrb":["orb","black"],"tenseiganOrbs":["orb","green"],"silverWheelRebirth":["vortex","green"],"goldenWheelSlice":["beam","gold"],"indraLightningRain":["rain","purple"],"indraSusanooArrow":["beam","purple"],"ashuraWindOrbs":["orb","chakra"],"ashuraAvatarArms":["hand","gold"],"momoTakamimusubi":["orb","red"],"momoInukaiTakeru":["serpent","fire"],"momoPhoenix":["bird","fire"],"isshikiBlackRods":["shard","black"],"daikokutenStorm":["wall","black"],"dharmaRing":["ring","gold"],"vanishingRasengan":["orb","chakra"],"borutoStream":["bolt","lightning"],"highCompressionRasen":["orb","white"],"karmaRasen":["orb","chakra"],"karmaRasenDan":["beam","purple"],"kawakiArmBlade":["sword","red"],"kawakiKarmaBlast":["beam","red"],"kawakiCubeDrop":["wall","black"],"saradaFireball":["flame","fire"],"saradaShannaroSlam":["gwave","red"],"saradaChidoriBurst":["bolt","lightning"],"mitsukiWindScythe":["crescent","wind"],"mitsukiSnakeLightning":["bolt","green"],"sageSnakeLightningUlt":["serpent","green"],"adultAirKagutsuchi":["sword","black"],"anbuAirRaikiriDive":["bolt","lightning"],"ashuraAirWindOrbs":["orb","chakra"],"asumaAirHienCross":["crescent","wind"],"baryonAirMeteorJab":["fist","kurama"],"borutoAirVanishingRasen":["orb","chakra"],"chojiAirBoulderDrop":["disc","earth"],"chojiKidAirSpikyDrop":["disc","steel"],"cm2AirOnyxMeteor":["bolt","dark"],"deidaraAirClayBombing":["bird","gold"],"dmsAirKamuiShuriken":["star","dark"],"edoItachiAirYasaka":["star","kurama"],"edoMinatoAirRaijinDrop":["orb","gold"],"edoNagatoAirMissile":["rain","fire"],"gaaraAirSandHail":["rain","sand"],"gaaraKidAirSandShuriken":["shard","sand"],"gate6LeeAirLotus":["vortex","green"],"guyAirDynamicEntry":["fist","green"],"guyGate8AirSekizoDive":["fist","blood"],"hakuAirSenbonRain":["rain","ice"],"hashiramaAirDeityGate":["wall","red"],"hidanAirScytheCleave":["crescent","blood"],"hinataAirVacuumPalm":["ring","purple"],"hinataKidAirSpinPalms":["vortex","purple"],"hiruzenAirShurikenClone":["star","steel"],"hokageAirRasenshuriken":["star","kurama"],"indraAirLightningRain":["rain","purple"],"inoAirPetalStorm":["leaves","pink"],"inoKidAirMindPulse":["ring","pink"],"isshikiAirCubeDrop":["wall","black"],"itachiAirPhoenixFlower":["flame","fire"],"jiraiyaAirMassiveRasen":["orb","chakra"],"airAlmightyPush":["ring","chakra"],"airGuillotineDrop":["gwave","lightning"],"airKagutsuchiArrow":["flame","black"],"airPrimaryLotus":["vortex","wind"],"airPrimaryLotusKid":["vortex","wind"],"airDeityGates":["wall","red"],"airSageRasenShuriken":["star","gold"],"airInkBombBirds":["bird","ink"],"airCherryDiveSlam":["fist","pink"],"airKunaiBombDrop":["tag","fire"],"airSaradaFireball":["flame","fire"],"airIronSandRain":["rain","black"],"airChidoriSpear":["beam","lightning"],"airLionBarrage":["burst","steel"],"airPaperBombDrop":["tag","fire"],"airPaperBombKunai":["tag","fire"],"airKikaichuDive":["swarm","dark"],"airKikaichuOrbKid":["orb","dark"],"airHaloDance":["flame","fire"],"airTruthSeekerBarrage":["orb","black"],"airSixTailsOrb":["orb","blood"],"airWaterGreatSword":["sword","water"],"airSusanooArrow":["beam","purple"],"airWindScythe":["crescent","wind"],"airKunaiRain":["rain","steel"],"airKunaiFanKid":["rain","steel"],"airWaterSeveringWave":["beam","water"],"airSilverWheel":["vortex","green"],"airHeavenlyKick":["column","gold"],"airDestroyerFlame":["flame","fire"],"airBombBlastDance":["vortex","fire"],"yamatoAirWoodDrop":["wall","wood"],"zabuzaAirExecutionCleave":["sword","mist"]});
Object.assign(V12_MOVES, {"naruto_kid":{"U":["kunaiBarrage","sh",{"n":3,"sp":1.2,"w":44,"h":28,"dm":0.42}],"WU":["upRasengan","ri",{"w":86,"h":86}],"SU":["cloneRush","da",{"ds":15,"w":102,"h":82}],"I":["kidRasengan","da",{"ds":18,"w":128,"h":118,"ex":120}],"WI":["uzumakiBarrage","ri",{"rv":13,"w":142,"h":120,"md":7}],"SI":["vermilionRasengan","da",{"ds":22,"w":186,"h":170,"ex":210,"col":"#ef4444"}],"AI":["kidRasengan","dv",{"w":132,"h":122,"ex":130}]},"naruto_kid*":{"U":["kyuubiClawSlash","sh",{"w":112,"h":78,"spd":14,"col":"#fbbf24"}],"WU":["kyuubiClawSlash","ri",{"w":118,"h":106,"col":"#fbbf24"}],"SU":["kyuubiRoarWave","bu",{"w":185,"h":145,"gb":1,"col":"#fbbf24"}],"I":["kyuubiClawSlash","da",{"ds":22,"w":156,"h":122,"md":7,"col":"#fbbf24"}],"WI":["kyuubiRoarWave","tg",{"w":200,"h":170,"md":8,"col":"#fbbf24"}],"SI":["vermilionRasengan","bm",{"w":480,"h":140,"life":28,"md":6,"col":"#fbbf24"}],"AI":["kyuubiRoarWave","dr",{"w":175,"h":175,"ex":185,"col":"#fbbf24"}]},"naruto":{"U":["cloneRush","sh",{"w":96,"h":76,"spd":12.5}],"WU":["upRasengan","ri",{"w":94,"h":94}],"SU":["kunaiBarrage","sh",{"n":3,"sp":1.4,"w":44,"h":28,"dm":0.42}],"I":["odamaRasengan","da",{"ds":18,"w":154,"h":144,"ex":160}],"WI":["rasenBarrage","sh",{"n":2,"sy":34,"w":128,"h":120,"dm":0.65}],"SI":["rasenshuriken","sh",{"spd":14.5,"w":196,"h":186,"ex":245}],"AI":["odamaRasengan","dv",{"w":152,"h":144,"ex":160}]},"naruto*":{"U":["kcmChakraArms","bm",{"w":260,"h":64}],"WU":["kcmMiniBijuudama","ri",{"w":110,"h":110}],"SU":["kcmChakraArms","wa",{"w":140,"h":100}],"I":["kcmPlanetaryRasen","da",{"ds":20,"w":168,"h":160,"ex":180}],"WI":["kcmMiniBijuudama","sh",{"n":2,"sp":1.4,"w":120,"h":120,"dm":0.65,"ex":130}],"SI":["kcmKuramaBeam","bm",{"w":460,"h":132,"life":28,"md":6}],"AI":["kcmPlanetaryRasen","dv",{"w":168,"h":156,"ex":175}]},"sage_naruto":{"U":["frogKataPalm","da",{"ds":15,"w":114,"h":86,"gb":1}],"WU":["upRasengan","ri",{"w":98,"h":98}],"SU":["gamabuntaOilFlame","sh",{"w":128,"h":90,"spd":12}],"I":["sageDoubleRasen","da",{"ds":19,"w":168,"h":150,"ex":180}],"WI":["gamabuntaOilFlame","bm",{"w":360,"h":112,"life":24,"md":7}],"SI":["sageRasenShuriken","sh",{"spd":15.5,"w":210,"h":200,"ex":260}],"AI":["airSageRasenShuriken","sh",{"w":180,"h":170,"spd":15,"ex":210}]},"sage_naruto*":{"U":["sixTailsOrb","sh",{"w":102,"h":100,"spd":14,"ex":145}],"WU":["sixTailsClaw","ri",{"w":140,"h":116}],"SU":["sixTailsBoneSlam","gr",{"w":162,"h":100,"gb":1}],"I":["sixTailsClaw","da",{"ds":23,"w":182,"h":136,"md":7}],"WI":["sixTailsBoneSlam","tg",{"w":225,"h":165,"md":8}],"SI":["sixTailsBijuudamaUlt","bm",{"w":500,"h":156,"life":30,"md":6}],"AI":["airSixTailsOrb","sh",{"w":124,"h":120,"spd":14.5,"ex":165}]},"sixpaths_naruto":{"U":["truthSeekerOrb","sh",{"n":2,"sy":28,"w":68,"h":68,"dm":0.6,"spd":14}],"WU":["magnetRasen","ri",{"w":108,"h":108,"fz":36}],"SU":["truthSeekerOrb","bu",{"w":172,"h":144}],"I":["magnetRasen","da",{"ds":20,"w":166,"h":156,"fz":50,"ex":175}],"WI":["lavaRasenShuriken","sh",{"spd":14.5,"w":176,"h":170,"ex":210}],"SI":["sixPathsUltraShuriken","sh",{"spd":16,"w":240,"h":225,"ex":285}],"AI":["airTruthSeekerBarrage","sh",{"n":3,"sy":26,"w":72,"h":72,"spd":15,"dm":0.52}]},"hokage_naruto":{"U":["hokageRasenFlash","da",{"ds":18,"w":108,"h":92}],"WU":["kuramaTailSweep","ri",{"w":134,"h":108}],"SU":["kcmChakraArms","bm",{"w":244,"h":66}],"I":["odamaRasengan","da",{"ds":20,"w":170,"h":158,"ex":175}],"WI":["rasenshuriken","sh",{"spd":15.5,"w":180,"h":170,"ex":210}],"SI":["hokageKuramaAvatar","su",{"w":252,"h":218,"spd":9.5,"md":8}],"AI":["hokageAirRasenshuriken","sh",{"w":168,"h":158,"spd":15.5,"ex":195}]},"hokage_naruto*":{"U":["baryonJab","da",{"ds":22,"w":116,"h":84,"dc":24,"gb":1}],"WU":["baryonTailWhip","ri",{"w":140,"h":112,"dc":22}],"SU":["baryonTailWhip","wa",{"w":144,"h":98,"dc":28}],"I":["baryonJab","da",{"ds":26,"w":168,"h":126,"dc":55,"md":6}],"WI":["baryonRasenBurst","bu",{"w":230,"h":190,"dc":60,"md":7}],"SI":["baryonFinalFlare","tg",{"w":265,"h":265,"dc":90,"md":7,"tel":8}],"AI":["baryonAirMeteorJab","dv",{"w":162,"h":120,"dc":36,"gb":1}]},"sasuke_kid":{"U":["grandFireball","sh",{"w":96,"h":84,"spd":12}],"WU":["lionBarrage","ri",{"w":98,"h":94}],"SU":["kunaiBarrage","sh",{"n":3,"sp":1.4,"w":42,"h":26,"dm":0.42,"spd":14.5}],"I":["chidoriThrust","da",{"ds":23,"w":152,"h":110}],"WI":["dragonFlameJutsu","sh",{"n":4,"sp":1.3,"w":72,"h":58,"spd":14,"dm":0.42}],"SI":["lionBarrage","wa",{"w":185,"h":165,"md":6,"life":30}],"AI":["airLionBarrage","dv",{"w":155,"h":130,"md":7,"ex":135}]},"sasuke_kid*":{"U":["cm2OnyxBlast","sh",{"w":102,"h":92,"spd":13.5}],"WU":["cm2WingRush","ri",{"w":124,"h":106}],"SU":["cm2WingRush","wa",{"w":126,"h":96}],"I":["cm2WingRush","dv",{"w":164,"h":128,"md":7}],"WI":["cm2OnyxBlast","dr",{"w":178,"h":178,"ex":185}],"SI":["cm2BlackChidori","da",{"ds":26,"w":212,"h":148,"ex":225}],"AI":["cm2AirOnyxMeteor","dv",{"w":172,"h":136,"ex":170}]},"sasuke":{"U":["grandFireball","sh",{"w":100,"h":88,"spd":12.5}],"WU":["chidoriSpear","ri",{"w":96,"h":130}],"SU":["chidoriStream","bu",{"w":184,"h":138}],"I":["chidoriThrust","da",{"ds":23,"w":160,"h":116}],"WI":["chidoriSpear","bm",{"w":390,"h":68,"life":22,"md":6}],"SI":["kirinStrike","dr",{"w":225,"h":255,"vy":16,"ex":245,"tel":8}],"AI":["airChidoriSpear","bm",{"w":320,"h":64,"life":20,"md":6}]},"sasuke*":{"U":["amaterasuFlames","tg",{"w":112,"h":96,"life":34,"md":10}],"WU":["susanooRibSlash","ri",{"w":136,"h":118}],"SU":["kagutsuchiSpikes","bu",{"w":190,"h":146}],"I":["susanooRibSlash","da",{"ds":21,"w":182,"h":140,"md":7}],"WI":["kagutsuchiSpikes","tg",{"w":215,"h":175,"md":8}],"SI":["susanooFlameArrow","bm",{"w":470,"h":132,"life":26,"md":6}],"AI":["airSusanooArrow","sh",{"w":165,"h":92,"spd":18,"ex":150}]},"rinne_sasuke":{"U":["kagutsuchiSpikes","sh",{"n":3,"sp":1.2,"w":56,"h":42,"dm":0.45,"spd":15}],"WU":["chidoriSpear","ri",{"w":102,"h":134}],"SU":["amenotejikaraSlash","wa",{"w":132,"h":106}],"I":["amaterasuFlames","tg",{"w":186,"h":152,"md":8}],"WI":["planetaryChibaku","dr",{"w":200,"h":200,"ex":215,"tel":8}],"SI":["indrasArrow","bm",{"w":520,"h":148,"life":28,"md":6}],"AI":["airKagutsuchiArrow","sh",{"w":150,"h":115,"spd":16,"ex":130}]},"adult_sasuke":{"U":["adultSwordWave","sh",{"w":106,"h":84,"spd":15}],"WU":["chidoriThrust","ri",{"w":104,"h":110}],"SU":["amenotejikaraSlash","wa",{"w":134,"h":106}],"I":["adultFlameSword","da",{"ds":22,"w":176,"h":124,"md":7}],"WI":["adultSusanooCleaver","sh",{"spd":16,"w":196,"h":160}],"SI":["indrasArrow","bm",{"w":490,"h":140,"life":28,"md":6}],"AI":["adultAirKagutsuchi","dv",{"w":164,"h":124,"md":7}]},"guy":{"U":["leafHurricane","da",{"ds":17,"w":108,"h":84}],"WU":["leafRisingWind","ri",{"w":100,"h":104}],"SU":["dynamicEntry","da",{"ds":21,"w":116,"h":84,"gb":1}],"I":["morningPeacock","sh",{"n":3,"sp":1.6,"w":92,"h":74,"dm":0.52,"spd":15.5}],"WI":["hirudoraTiger","sh",{"spd":16.5,"w":192,"h":152,"ex":200}],"SI":["gateSteamAura","bu",{"w":258,"h":212,"md":8,"ex":225}],"AI":["guyAirDynamicEntry","dv",{"w":156,"h":116,"gb":1,"ds":22}]},"guy*":{"U":["sekizoCannon","sh",{"n":2,"sp":1.2,"w":112,"h":88,"dm":0.65,"spd":17.5,"gb":1}],"WU":["sekizoCannon","ri",{"w":130,"h":112}],"SU":["gateSteamAura","bu",{"w":200,"h":154,"gb":1}],"I":["sekizoCannon","sh",{"n":3,"sy":24,"w":128,"h":98,"dm":0.55,"spd":18.5}],"WI":["gateSteamAura","tg",{"w":238,"h":198,"md":7}],"SI":["nightGuyDragon","da",{"ds":28,"w":240,"h":180,"ex":255}],"AI":["guyGate8AirSekizoDive","dv",{"w":184,"h":146,"gb":1,"ex":185}]},"rocklee":{"U":["leafHurricane","da",{"ds":17,"w":106,"h":82}],"WU":["leafRisingWind","ri",{"w":98,"h":104}],"SU":["drunkenFistFlurry","bu",{"w":148,"h":112}],"I":["primaryLotus","dv",{"w":158,"h":136,"md":7}],"WI":["hiddenLotus","da",{"ds":23,"w":176,"h":138,"ex":175}],"SI":["gate6PeacockRush","sh",{"n":3,"sp":1.4,"w":124,"h":100,"dm":0.58,"spd":16.5}],"AI":["airPrimaryLotus","dv",{"w":162,"h":140,"md":7,"ex":145}]},"rocklee*":{"U":["gate6PeacockRush","sh",{"n":2,"sp":1.3,"w":94,"h":78,"dm":0.62,"spd":16}],"WU":["leafRisingWind","ri",{"w":116,"h":114}],"SU":["gateSteamAura","bu",{"w":180,"h":144,"gb":1}],"I":["primaryLotus","dv",{"w":174,"h":146,"md":7}],"WI":["hiddenLotus","da",{"ds":25,"w":196,"h":150,"ex":195}],"SI":["morningPeacock","sh",{"n":4,"sp":1.8,"w":120,"h":96,"dm":0.46,"spd":17}],"AI":["gate6LeeAirLotus","dv",{"w":164,"h":138,"md":7,"gb":1}]},"rocklee_kid":{"U":["leafHurricane","da",{"ds":16,"w":98,"h":78}],"WU":["leafRisingWind","ri",{"w":94,"h":98}],"SU":["drunkenFistFlurry","bu",{"w":138,"h":102}],"I":["dynamicEntry","da",{"ds":21,"w":148,"h":106,"gb":1}],"WI":["primaryLotus","dv",{"w":160,"h":136,"md":7}],"SI":["hiddenLotus","da",{"ds":25,"w":198,"h":158,"ex":215}],"AI":["airPrimaryLotusKid","dv",{"w":155,"h":135,"md":7,"ex":140}]},"sakura":{"U":["cherryBlossomPunch","da",{"ds":15,"w":110,"h":88,"gb":1}],"WU":["cherryBlossomPunch","ri",{"w":104,"h":104}],"SU":["cherryGroundShatter","gr",{"w":144,"h":90,"gb":1}],"I":["cherryGroundShatter","gr",{"w":190,"h":128,"spd":13,"gb":1}],"WI":["hundredHealingsBurst","he",{"heal":0.18,"w":200,"h":160}],"SI":["cherryBlossomImpactUlt","tg",{"w":250,"h":230,"ex":245,"tel":8}],"AI":["airCherryDiveSlam","dv",{"w":175,"h":140,"gb":1,"ex":165}]},"sakura_kid":{"U":["kunaiTrapWire","sh",{"n":3,"sp":1.3,"w":42,"h":26,"dm":0.42,"spd":14}],"WU":["innerSakuraUpper","ri",{"w":96,"h":96}],"SU":["logDecoyExplosion","tr",{"w":116,"h":94,"ex":115}],"I":["innerSakuraUpper","da",{"ds":18,"w":150,"h":120,"gb":1}],"WI":["logDecoyExplosion","tg",{"w":182,"h":150,"ex":165}],"SI":["innerSakuraBarrageUlt","da",{"ds":21,"w":202,"h":168,"md":7}],"AI":["airKunaiBombDrop","rn",{"n":4,"sx":48,"w":56,"h":64,"ex":100,"dm":0.41}]},"tsunade":{"U":["heavenlyKick","dv",{"w":126,"h":98,"gb":1}],"WU":["nerveScrambleStrike","ri",{"w":106,"h":104,"fz":38}],"SU":["katsuyuAcid","sh",{"w":116,"h":80,"spd":11.5}],"I":["heavenlyKick","tg",{"w":210,"h":184,"ex":195,"gb":1}],"WI":["mitoticRegen","he",{"heal":0.2,"w":210,"h":168}],"SI":["katsuyuSummonUlt","su",{"w":250,"h":210,"spd":8,"md":8}],"AI":["airHeavenlyKick","dv",{"w":185,"h":150,"gb":1,"ex":180}]},"hinata":{"U":["airPalmWave","sh",{"w":98,"h":80,"spd":13.5,"dc":16}],"WU":["gentleFistStep","ri",{"w":100,"h":98,"dc":18}],"SU":["protective64Palms","bu",{"w":170,"h":134,"dc":22}],"I":["twinLionsFist","da",{"ds":19,"w":166,"h":128,"dc":42,"md":8}],"WI":["protective64Palms","bu",{"w":212,"h":174,"dc":48,"md":7}],"SI":["eightTrigrams64","tg",{"w":238,"h":192,"dc":70,"md":7,"tel":8}],"AI":["hinataAirVacuumPalm","sh",{"w":106,"h":88,"spd":14,"dc":22}]},"hinata_kid":{"U":["airPalmWave","sh",{"w":90,"h":74,"spd":13,"dc":14}],"WU":["gentleFistStep","ri",{"w":94,"h":92,"dc":16}],"SU":["protective64Palms","bu",{"w":158,"h":126,"dc":18}],"I":["gentleFistStep","da",{"ds":17,"w":144,"h":112,"dc":34,"md":8}],"WI":["protective64Palms","bu",{"w":198,"h":162,"dc":42,"md":7}],"SI":["eightTrigrams64","tg",{"w":222,"h":182,"dc":60,"md":7,"tel":8}],"AI":["hinataKidAirSpinPalms","dv",{"w":148,"h":132,"dc":28,"md":7}]},"neji":{"U":["airPalmWave","sh",{"w":98,"h":80,"spd":13.5,"dc":18}],"WU":["mountainCrusher","ri",{"w":102,"h":100,"dc":20}],"SU":["kaitenSpin","bu",{"w":172,"h":138,"dc":24}],"I":["mountainCrusher","da",{"ds":20,"w":164,"h":124,"dc":44,"gb":1}],"WI":["kaitenSpin","bu",{"w":220,"h":180,"dc":50,"md":7}],"SI":["eightTrigrams128","tg",{"w":240,"h":195,"dc":80,"md":6,"tel":8}],"AI":["airPalmWave","sh",{"w":120,"h":92,"spd":14.5,"dc":26}]},"neji_kid":{"U":["airPalmWave","sh",{"w":90,"h":74,"spd":13,"dc":15}],"WU":["gentleFistStep","ri",{"w":94,"h":92,"dc":16}],"SU":["kaitenSpin","bu",{"w":160,"h":128,"dc":20}],"I":["airPalmWave","bm",{"w":310,"h":86,"dc":38,"md":7}],"WI":["kaitenSpin","bu",{"w":205,"h":168,"dc":45,"md":7}],"SI":["eightTrigrams64","tg",{"w":225,"h":185,"dc":65,"md":7,"tel":8}],"AI":["kaitenSpin","dv",{"w":152,"h":134,"dc":30,"md":7}]},"kiba":{"U":["fangOverFang","da",{"ds":18,"w":114,"h":76,"md":8}],"WU":["passingFang","ri",{"w":102,"h":98}],"SU":["beastMarkingSpray","sh",{"w":108,"h":82,"spd":11}],"I":["passingFang","da",{"ds":22,"w":162,"h":110,"md":7}],"WI":["twoHeadedWolf","da",{"ds":22,"w":190,"h":145,"md":7}],"SI":["threeHeadedWolf","da",{"ds":26,"w":235,"h":185,"md":6}],"AI":["fangOverFang","dv",{"w":148,"h":112,"md":7}]},"kiba_kid":{"U":["fangOverFang","da",{"ds":17,"w":104,"h":70,"md":8}],"WU":["passingFang","ri",{"w":96,"h":92}],"SU":["beastMarkingSpray","sh",{"w":98,"h":76,"spd":10.5}],"I":["fangOverFang","da",{"ds":20,"w":152,"h":104,"md":7}],"WI":["passingFang","da",{"ds":21,"w":164,"h":118,"md":7}],"SI":["twoHeadedWolf","da",{"ds":24,"w":210,"h":165,"md":7}],"AI":["fangOverFang","dv",{"w":140,"h":104,"md":7}]},"shino":{"U":["kikaichuSwarm","sh",{"w":96,"h":84,"spd":10,"hom":0.15,"dc":24}],"WU":["kikaichuSwarm","ri",{"w":98,"h":100,"dc":22}],"SU":["insectJamming","bu",{"w":170,"h":138,"dc":28}],"I":["kikaichuSwarm","sh",{"w":160,"h":140,"spd":11,"hom":0.14,"dc":50,"md":8}],"WI":["parasiteSpindle","tg",{"w":200,"h":182,"dc":58,"md":7}],"SI":["beetleSphere","tg",{"w":234,"h":220,"dc":88,"fz":54,"md":8,"tel":8}],"AI":["airKikaichuDive","sh",{"w":128,"h":115,"spd":11.5,"hom":0.16,"dc":36}]},"shino_kid":{"U":["kikaichuSwarm","sh",{"w":90,"h":78,"spd":9.5,"hom":0.14,"dc":20}],"WU":["kikaichuSwarm","ri",{"w":92,"h":94,"dc":20}],"SU":["insectJamming","bu",{"w":156,"h":128,"dc":24}],"I":["kikaichuSwarm","sh",{"w":146,"h":128,"spd":10.5,"hom":0.14,"dc":42,"md":8}],"WI":["parasiteSpindle","tg",{"w":186,"h":168,"dc":50,"md":8}],"SI":["beetleSphere","tg",{"w":218,"h":204,"dc":75,"fz":50,"md":8,"tel":8}],"AI":["airKikaichuOrbKid","sh",{"w":118,"h":110,"spd":10.5,"hom":0.15,"dc":32}]},"shikamaru":{"U":["shadowPossession","gr",{"w":134,"h":58,"spd":13,"fz":44}],"WU":["shadowSewing","ri",{"w":108,"h":122}],"SU":["paperBombTrap","tr",{"w":100,"h":86,"ex":120}],"I":["shadowSewing","tg",{"w":182,"h":152,"fz":48,"md":8}],"WI":["shadowStrangle","tg",{"w":196,"h":166,"fz":56,"md":8}],"SI":["shadowPitfallUlt","tg",{"w":245,"h":225,"ex":240,"fz":60,"tel":8}],"AI":["airPaperBombDrop","rn",{"n":4,"sx":50,"w":60,"h":66,"ex":115,"dm":0.41}]},"shikamaru_kid":{"U":["shadowPossession","gr",{"w":122,"h":54,"spd":12.5,"fz":40}],"WU":["paperBombTrap","sh",{"n":2,"sp":1.4,"w":56,"h":44,"dm":0.55,"ex":90}],"SU":["paperBombTrap","tr",{"w":94,"h":80,"ex":110}],"I":["shadowPossession","bm",{"w":315,"h":68,"fz":46,"md":8}],"WI":["shadowStrangle","tg",{"w":180,"h":152,"fz":50,"md":8}],"SI":["shadowPitfallUlt","tg",{"w":228,"h":210,"ex":220,"fz":54,"tel":8}],"AI":["airPaperBombKunai","sh",{"n":3,"sp":1.2,"w":56,"h":42,"spd":14,"ex":95,"dm":0.55}]},"choji":{"U":["humanBoulder","da",{"ds":17,"w":116,"h":110,"bounce":1,"gb":1}],"WU":["partialExpansionPalm","ri",{"w":120,"h":114}],"SU":["spikyBoulder","da",{"ds":18,"w":122,"h":114,"gb":1}],"I":["spikyBoulder","da",{"bounce":1,"ds":20,"w":170,"h":160,"gb":1,"md":8}],"WI":["butterflyBombFist","da",{"ds":21,"w":188,"h":148,"ex":180,"gb":1}],"SI":["superExpansionSlam","tg",{"w":248,"h":225,"ex":240,"tel":8}],"AI":["chojiAirBoulderDrop","dv",{"w":156,"h":148,"gb":1,"ex":155}]},"choji_kid":{"U":["humanBoulder","da",{"ds":16,"w":108,"h":102,"bounce":1,"gb":1}],"WU":["partialExpansionPalm","ri",{"w":110,"h":106}],"SU":["spikyBoulder","da",{"ds":17,"w":112,"h":108,"gb":1}],"I":["humanBoulder","da",{"bounce":1,"ds":19,"w":158,"h":150,"gb":1,"md":8}],"WI":["partialExpansionPalm","tg",{"w":188,"h":160,"gb":1}],"SI":["butterflyBombFist","da",{"ds":22,"w":212,"h":172,"ex":225}],"AI":["chojiKidAirSpikyDrop","dv",{"w":148,"h":140,"gb":1,"ex":145}]},"ino":{"U":["flowerPetalShuriken","sh",{"n":3,"sp":1.4,"w":58,"h":44,"dm":0.46}],"WU":["flowerPetalShuriken","ri",{"w":98,"h":98}],"SU":["poisonFlowerMist","tr",{"w":130,"h":100,"fz":36}],"I":["mindTransferWave","bm",{"fz":56,"w":360,"h":72,"md":8}],"WI":["flowerPetalShuriken","tg",{"w":198,"h":170,"md":7}],"SI":["mindDestructionPulse","tg",{"w":238,"h":208,"fz":64,"md":8,"tel":8}],"AI":["inoAirPetalStorm","sh",{"n":4,"sp":1.4,"w":62,"h":48,"spd":14.5,"dm":0.44}]},"ino_kid":{"U":["flowerPetalShuriken","sh",{"n":3,"sp":1.3,"w":52,"h":40,"dm":0.44}],"WU":["flowerPetalShuriken","ri",{"w":90,"h":90}],"SU":["poisonFlowerMist","tr",{"w":120,"h":94,"fz":32}],"I":["mindTransferWave","sh",{"spd":13.5,"w":146,"h":126,"fz":50}],"WI":["poisonFlowerMist","tg",{"w":184,"h":154,"fz":42,"md":8}],"SI":["mindDestructionPulse","tg",{"w":220,"h":194,"fz":56,"md":8,"tel":8}],"AI":["inoKidAirMindPulse","sh",{"w":118,"h":96,"spd":14,"fz":42}]},"tenten":{"U":["kunaiFanRain","sh",{"n":4,"sp":1.2,"w":44,"h":28,"dm":0.35,"spd":15}],"WU":["chainSickleSpin","ri",{"w":114,"h":110}],"SU":["paperBombTrap","tr",{"w":100,"h":84,"ex":115}],"I":["kunaiFanRain","rn",{"n":6,"sx":48,"w":50,"h":74,"dm":0.36}],"WI":["twinDragonScrolls","tg",{"w":205,"h":180,"md":7}],"SI":["bashosenElemental","bm",{"w":465,"h":140,"life":28,"md":6}],"AI":["airKunaiRain","rn",{"n":6,"sx":46,"w":48,"h":72,"dm":0.35}]},"tenten_kid":{"U":["kunaiFanRain","sh",{"n":4,"sp":1.2,"w":42,"h":26,"dm":0.35,"spd":14}],"WU":["chainSickleSpin","ri",{"w":106,"h":102}],"SU":["paperBombTrap","tr",{"w":94,"h":80,"ex":105}],"I":["chainSickleSpin","da",{"ds":19,"w":160,"h":124,"md":7}],"WI":["kunaiFanRain","rn",{"n":5,"sx":52,"w":48,"h":70,"dm":0.38}],"SI":["twinDragonScrolls","tg",{"w":230,"h":200,"md":7,"tel":8}],"AI":["airKunaiFanKid","rn",{"n":5,"sx":48,"w":46,"h":68,"dm":0.38}]},"sai":{"U":["inkBirdStrike","sh",{"n":2,"sy":28,"w":82,"h":58,"dm":0.58,"spd":14}],"WU":["inkBirdStrike","ri",{"w":106,"h":102}],"SU":["inkSnakeBind","gr",{"w":134,"h":72,"fz":42}],"I":["inkLionRush","sh",{"spd":14.5,"w":168,"h":130,"md":8}],"WI":["inkTigerSeal","tg",{"w":200,"h":172,"fz":54,"md":8}],"SI":["inkGodsScroll","tg",{"w":248,"h":228,"ex":240,"tel":8}],"AI":["airInkBombBirds","rn",{"n":4,"sx":54,"w":72,"h":64,"ex":105,"dm":0.41}]},"kakashi":{"U":["lightningHound","sh",{"w":114,"h":74,"spd":14,"hom":0.12}],"WU":["raikiriDash","ri",{"w":98,"h":106}],"SU":["mudWallGuard","bu",{"w":156,"h":128}],"I":["raikiriDash","da",{"ds":22,"w":158,"h":112}],"WI":["lightningHound","bm",{"w":360,"h":86,"md":7}],"SI":["kamuiWarp","tg",{"w":230,"h":215,"md":7,"tel":8}],"AI":["raikiriDash","dv",{"w":152,"h":114,"ds":20}]},"kakashi*":{"U":["kamuiShuriken","sh",{"n":2,"sy":30,"w":88,"h":88,"dm":0.62,"spd":15.5}],"WU":["kamuiRaikiri","ri",{"w":116,"h":116}],"SU":["kamuiWarp","wa",{"w":144,"h":120}],"I":["kamuiRaikiri","da",{"ds":26,"w":188,"h":134}],"WI":["kamuiShuriken","rn",{"n":4,"sx":66,"w":92,"h":92,"dm":0.46}],"SI":["dmsSusanooSlash","bm",{"w":490,"h":150,"life":28,"md":6}],"AI":["dmsAirKamuiShuriken","sh",{"n":3,"sp":1.4,"w":88,"h":88,"spd":16,"dm":0.5}]},"anbu_kakashi":{"U":["kunaiBarrage","sh",{"n":3,"sp":1.2,"w":44,"h":28,"dm":0.42,"spd":15.5}],"WU":["raikiriDash","ri",{"w":102,"h":108}],"SU":["anbuSilentFlash","wa",{"w":124,"h":98}],"I":["anbuSilentFlash","da",{"ds":23,"w":160,"h":112,"md":7}],"WI":["lightningHound","sh",{"spd":15.5,"w":170,"h":112}],"SI":["raikiriDash","wa",{"w":210,"h":160,"ex":215}],"AI":["anbuAirRaikiriDive","dv",{"w":156,"h":118,"md":7}]},"kakashi_kid":{"U":["kunaiBarrage","sh",{"n":3,"sp":1.2,"w":42,"h":26,"dm":0.42,"spd":14.5}],"WU":["whiteLightBlade","ri",{"w":102,"h":98}],"SU":["whiteLightBlade","wa",{"w":116,"h":86}],"I":["whiteLightBlade","da",{"ds":20,"w":154,"h":106}],"WI":["chidoriThrust","ri",{"w":148,"h":138}],"SI":["raikiriDash","da",{"ds":24,"w":196,"h":142,"ex":195}],"AI":["chidoriThrust","dv",{"w":150,"h":116,"ds":22}]},"obito_kid":{"U":["grandFireball","sh",{"w":94,"h":84,"spd":12}],"WU":["dragonFlameJutsu","ri",{"w":96,"h":104}],"SU":["kunaiBarrage","sh",{"n":3,"sp":1.3,"w":42,"h":26,"dm":0.42}],"I":["grandFireball","sh",{"spd":13,"w":158,"h":144,"ex":155}],"WI":["phoenixFlowerShuriken","rn",{"n":5,"sx":56,"w":64,"h":64,"dm":0.4}],"SI":["dragonFlameJutsu","bm",{"w":420,"h":120,"life":26,"md":6}],"AI":["phoenixFlowerShuriken","rn",{"n":5,"sx":52,"w":60,"h":60,"dm":0.42}]},"asuma":{"U":["chakraTrenchSlash","sh",{"w":106,"h":78,"spd":14.5}],"WU":["chakraTrenchSlash","ri",{"w":106,"h":106}],"SU":["burningAshCloud","tr",{"w":136,"h":104,"ex":135}],"I":["chakraTrenchSlash","da",{"ds":20,"w":162,"h":116,"md":7}],"WI":["burningAshCloud","tg",{"w":204,"h":172,"ex":195}],"SI":["welcomingApproach","tg",{"w":244,"h":218,"md":7,"tel":8}],"AI":["asumaAirHienCross","dv",{"w":152,"h":118,"md":7}]},"yamato":{"U":["woodBeamSnare","sh",{"w":114,"h":66,"spd":13,"fz":32}],"WU":["woodBeamSnare","ri",{"w":98,"h":112}],"SU":["woodDomedWall","bu",{"w":164,"h":134}],"I":["woodDomedWall","gr",{"w":178,"h":138,"spd":11.5}],"WI":["woodFourPillar","tg",{"w":200,"h":190,"fz":48,"md":8}],"SI":["woodHokageSeal","tg",{"w":240,"h":215,"dc":70,"fz":54,"md":8,"tel":8}],"AI":["yamatoAirWoodDrop","dr",{"w":176,"h":164,"ex":155,"fz":36}]},"jiraiya":{"U":["toadFlameBullet","sh",{"w":112,"h":84,"spd":13}],"WU":["upRasengan","ri",{"w":98,"h":98}],"SU":["needleJizo","bu",{"w":168,"h":138}],"I":["swampUnderworld","tg",{"w":198,"h":112,"fz":56,"md":9}],"WI":["massiveRasengan","da",{"ds":19,"w":188,"h":180,"ex":195}],"SI":["goemonOilFire","bm",{"w":470,"h":146,"life":28,"md":6}],"AI":["jiraiyaAirMassiveRasen","dv",{"w":176,"h":168,"ex":190,"gb":1}]},"orochimaru":{"U":["hiddenShadowSnakes","sh",{"w":118,"h":68,"spd":13.5}],"WU":["kusanagiExtend","ri",{"w":96,"h":126}],"SU":["rashomonGate","bu",{"w":164,"h":148}],"I":["kusanagiExtend","bm",{"w":370,"h":68,"md":7}],"WI":["mandaStrike","su",{"w":210,"h":150,"spd":10,"md":8}],"SI":["eightBranchesHydra","su",{"w":265,"h":215,"spd":8.5,"md":7}],"AI":["hiddenShadowSnakes","sh",{"w":136,"h":82,"spd":14.5}]},"gaara":{"U":["sandWave","gr",{"w":132,"h":86,"spd":12.5}],"WU":["sandShuriken","ri",{"w":106,"h":106}],"SU":["sandShieldRing","bu",{"w":176,"h":144}],"I":["sandCoffin","tg",{"w":178,"h":170,"fz":52,"md":8}],"WI":["sandTsunami","gr",{"w":228,"h":168,"spd":13,"md":8}],"SI":["sandMausoleum","dr",{"w":232,"h":224,"ex":245,"tel":8}],"AI":["gaaraAirSandHail","rn",{"n":6,"sx":46,"w":52,"h":64,"dm":0.36}]},"gaara_kid":{"U":["sandWave","gr",{"w":122,"h":80,"spd":12}],"WU":["sandShuriken","sh",{"n":3,"sp":1.3,"w":54,"h":40,"dm":0.44}],"SU":["sandShieldRing","bu",{"w":166,"h":136}],"I":["sandCoffin","tg",{"w":168,"h":158,"fz":48,"md":8}],"WI":["sandTsunami","gr",{"w":208,"h":152,"spd":12.5,"md":8}],"SI":["shukakuSandSpear","bm",{"w":440,"h":126,"life":26,"md":6}],"AI":["gaaraKidAirSandShuriken","sh",{"n":3,"sp":1.3,"w":56,"h":44,"spd":14.5,"dm":0.48}]},"temari":{"U":["windScytheFan","sh",{"w":118,"h":88,"spd":14.5}],"WU":["windNetGust","ri",{"w":116,"h":114}],"SU":["windNetGust","bu",{"w":176,"h":140}],"I":["windScytheFan","sh",{"n":3,"sp":1.5,"w":122,"h":92,"dm":0.52,"spd":15.5}],"WI":["weaselKamaitachi","su",{"w":195,"h":165,"spd":11,"md":7}],"SI":["windSeaDragon","su",{"w":245,"h":225,"spd":10,"md":7}],"AI":["airWindScythe","sh",{"n":2,"sp":1.3,"w":115,"h":88,"spd":15.5}]},"kankuro":{"U":["puppetPoisonDarts","sh",{"n":4,"sp":1.1,"w":44,"h":26,"dm":0.36,"spd":14}],"WU":["puppetPoisonDarts","ri",{"w":96,"h":98}],"SU":["sanshouoShield","bu",{"w":168,"h":136}],"I":["kuroariTrap","tg",{"w":174,"h":156,"fz":52,"md":8}],"WI":["sanshouoShield","da",{"ds":18,"w":186,"h":148,"gb":1}],"SI":["blackSecretMachine","tg",{"w":232,"h":215,"ex":225,"tel":8}],"AI":["puppetPoisonDarts","rn",{"n":6,"sx":46,"w":46,"h":68,"dm":0.36}]},"suigetsu":{"U":["waterGunShot","sh",{"w":92,"h":58,"spd":16}],"WU":["hydrificationDash","ri",{"w":108,"h":104}],"SU":["waterBlobGuard","bu",{"w":168,"h":136}],"I":["waterGreatSword","da",{"ds":20,"w":178,"h":130,"gb":1}],"WI":["waterArmCrush","tg",{"w":198,"h":166,"gb":1}],"SI":["waterDemonWave","su",{"w":255,"h":210,"spd":10,"md":7}],"AI":["airWaterGreatSword","dv",{"w":168,"h":132,"gb":1,"ex":140}]},"zabuza":{"U":["silentMistBlade","sh",{"w":114,"h":82,"spd":13.5}],"WU":["executionerCleave","ri",{"w":116,"h":108}],"SU":["hiddenMistShroud","wa",{"w":134,"h":108}],"I":["waterPrisonOrb","tg",{"w":168,"h":164,"fz":56,"md":9}],"WI":["waterDragonFang","sh",{"spd":13.5,"w":196,"h":138,"md":8}],"SI":["demonMistExecution","wa",{"w":228,"h":186,"md":6,"life":32}],"AI":["zabuzaAirExecutionCleave","dv",{"ds":16,"w":174,"h":130,"ex":135,"gb":1}]},"haku":{"U":["iceSenbonRain","sh",{"n":4,"sp":1.1,"w":48,"h":28,"dm":0.36,"spd":15.5}],"WU":["iceMirrorDash","ri",{"w":104,"h":104}],"SU":["iceDomeShield","bu",{"w":168,"h":138}],"I":["iceSenbonRain","rn",{"n":6,"sx":48,"w":48,"h":76,"dm":0.35}],"WI":["iceMirrorDash","wa",{"w":184,"h":150,"md":6}],"SI":["crystalIceMirrorsUlt","tg",{"w":244,"h":224,"md":6,"tel":8}],"AI":["hakuAirSenbonRain","rn",{"n":6,"sx":46,"w":46,"h":74,"dm":0.36}]},"kimimaro":{"U":["fingerBoneBullets","sh",{"n":4,"sp":1.0,"w":48,"h":26,"dm":0.36,"spd":15}],"WU":["camelliaBoneSword","ri",{"w":108,"h":104}],"SU":["larchBoneBurst","bu",{"w":174,"h":138}],"I":["camelliaBoneSword","da",{"ds":21,"w":164,"h":116,"md":7}],"WI":["clematisBoneDrill","bm",{"w":380,"h":92,"gb":1,"md":7}],"SI":["brackenBoneForest","tg",{"w":255,"h":220,"md":7,"tel":8}],"AI":["camelliaBoneSword","dv",{"w":152,"h":118,"gb":1}]},"killerbee":{"U":["acrobatSevenBlades","da",{"ds":18,"w":114,"h":86,"md":8}],"WU":["acrobatSevenBlades","ri",{"w":108,"h":106}],"SU":["inkOctopusClone","bu",{"w":162,"h":130}],"I":["lightningLariat","da",{"ds":23,"w":174,"h":124,"gb":1}],"WI":["eightTailsTwister","bu",{"w":235,"h":195,"md":7}],"SI":["gyukiBijuudama","bm",{"w":480,"h":146,"life":28,"md":6}],"AI":["acrobatSevenBlades","dv",{"w":152,"h":120,"md":7}]},"shisui":{"U":["haloDanceFlame","sh",{"w":116,"h":84,"spd":15}],"WU":["bodyFlickerMirage","ri",{"w":106,"h":104}],"SU":["bodyFlickerMirage","wa",{"w":132,"h":102}],"I":["haloDanceFlame","sh",{"n":3,"sp":1.4,"w":120,"h":90,"dm":0.52,"spd":15.5}],"WI":["shisuiSusanooDrill","da",{"ds":22,"w":192,"h":148,"md":7}],"SI":["kotoamatsukamiRing","tg",{"w":245,"h":225,"fz":64,"md":7,"tel":8}],"AI":["airHaloDance","sh",{"w":138,"h":96,"spd":15.5,"ex":120}]},"kabuto":{"U":["chakraScalpel","da",{"ds":16,"w":102,"h":78}],"WU":["inorganicReanimation","ri",{"w":104,"h":112}],"SU":["sageTayuyaFlute","bu",{"w":168,"h":136,"fz":36}],"I":["inorganicReanimation","tg",{"w":196,"h":168,"md":8}],"WI":["sageWhiteRage","bu",{"w":230,"h":195,"fz":54,"md":7}],"SI":["sageSnakeDragonUlt","su",{"w":255,"h":205,"spd":9.5,"md":7}],"AI":["sageWhiteRage","dr",{"w":168,"h":168,"fz":46,"ex":165}]},"itachi":{"U":["phoenixFlowerShuriken","sh",{"n":3,"sp":1.3,"w":58,"h":46,"dm":0.46,"spd":14.5}],"WU":["crowCloneFeint","ri",{"w":106,"h":100}],"SU":["crowCloneFeint","wa",{"w":128,"h":100}],"I":["amaterasuFlames","tg",{"w":188,"h":154,"md":8}],"WI":["yasakaMagatama","sh",{"n":3,"sp":1.4,"w":100,"h":100,"dm":0.54,"spd":15.5}],"SI":["tsukuyomiMoon","tg",{"w":248,"h":228,"fz":54,"md":8,"tel":8}],"AI":["itachiAirPhoenixFlower","sh",{"n":3,"sp":1.4,"w":76,"h":62,"spd":15,"dm":0.48}]},"itachi*":{"U":["yasakaMagatama","sh",{"n":2,"sp":1.2,"w":86,"h":86,"dm":0.6,"spd":15.5}],"WU":["totsukaBlade","ri",{"w":124,"h":120}],"SU":["crowCloneFeint","wa",{"w":136,"h":106}],"I":["totsukaBlade","bm",{"w":390,"h":96,"md":7}],"WI":["izanamiLoop","tg",{"w":210,"h":195,"fz":60,"md":8}],"SI":["tsukuyomiMoon","tg",{"w":255,"h":235,"fz":58,"md":7,"tel":8}],"AI":["edoItachiAirYasaka","sh",{"n":3,"sp":1.4,"w":88,"h":88,"spd":15.5,"dm":0.52}]},"pain":{"U":["blackReceiverRod","sh",{"n":3,"sp":1.1,"w":52,"h":26,"dm":0.44,"spd":15.5}],"WU":["universalPull","ri",{"w":130,"h":115,"pull":1}],"SU":["almightyPush","bu",{"w":195,"h":155,"gb":1}],"I":["almightyPush","bu",{"w":250,"h":200,"gb":1}],"WI":["asuraMissileSalvo","rn",{"n":5,"sx":56,"w":66,"h":78,"dm":0.42,"ex":110}],"SI":["chibakuCore","dr",{"w":230,"h":230,"ex":260,"tel":8}],"AI":["airAlmightyPush","dv",{"w":190,"h":160,"gb":1,"ex":150}]},"pain*":{"U":["asuraMissileSalvo","sh",{"n":3,"sp":1.3,"w":64,"h":44,"dm":0.48,"spd":15,"ex":85}],"WU":["universalPull","ri",{"w":124,"h":118,"pull":1}],"SU":["almightyPush","bu",{"w":204,"h":164,"gb":1}],"I":["nagatoLaserCannon","bm",{"w":445,"h":108,"md":6}],"WI":["nagatoSoulDragon","sh",{"spd":14.5,"w":208,"h":146,"dc":65,"md":8}],"SI":["chibakuCore","dr",{"w":240,"h":240,"ex":270,"tel":8}],"AI":["edoNagatoAirMissile","rn",{"n":5,"sx":54,"w":64,"h":72,"dm":0.42,"ex":95}]},"konan":{"U":["paperShuriken","sh",{"n":3,"sp":1.3,"w":52,"h":52,"dm":0.45,"spd":14.5}],"WU":["paperWingDive","ri",{"w":108,"h":102}],"SU":["paperWingDive","da",{"ds":18,"w":116,"h":86}],"I":["paperLance","bm",{"w":370,"h":84,"md":7}],"WI":["paperWingDive","rn",{"n":5,"sx":54,"w":64,"h":64,"dm":0.42,"ex":90}],"SI":["paperOceanUlt","tg",{"w":255,"h":230,"ex":245,"md":7,"tel":8}],"AI":["paperShuriken","rn",{"n":5,"sx":50,"w":56,"h":56,"dm":0.42}]},"deidara":{"U":["clayBird","sh",{"n":2,"sp":1.3,"w":68,"h":48,"dm":0.58,"spd":13.5,"ex":95,"hom":0.08}],"WU":["clayBird","ri",{"w":98,"h":92,"ex":95}],"SU":["claySpider","tr",{"w":98,"h":78,"ex":120}],"I":["c2ClayDragon","sh",{"spd":13.5,"w":182,"h":136,"ex":185}],"WI":["c3Dragon","dr",{"w":198,"h":192,"ex":225,"tel":8}],"SI":["c4Karura","tg",{"w":258,"h":238,"ex":265,"tel":10}],"AI":["deidaraAirClayBombing","rn",{"n":4,"sx":54,"w":68,"h":54,"dm":0.42,"ex":105}]},"kisame":{"U":["waterSharkBullet","sh",{"w":112,"h":78,"spd":13.5,"dc":22}],"WU":["samehadaDrain","ri",{"w":116,"h":108,"dc":24}],"SU":["samehadaDrain","da",{"ds":16,"w":122,"h":88,"dc":30,"gb":1}],"I":["fiveFeedingSharks","sh",{"n":3,"sy":30,"w":118,"h":76,"dm":0.55,"spd":14,"dc":42}],"WI":["waterPrisonSharkDome","tg",{"w":220,"h":195,"dc":55,"fz":48,"md":8}],"SI":["megaShark","sh",{"spd":14.5,"w":235,"h":180,"dc":90,"md":7}],"AI":["samehadaDrain","dv",{"w":164,"h":132,"dc":35,"gb":1}]},"obito":{"U":["grandFireball","sh",{"w":98,"h":86,"spd":12.5}],"WU":["woodCuttingSprigs","ri",{"w":106,"h":108}],"SU":["kamuiPhaseStrike","wa",{"w":128,"h":104}],"I":["woodCuttingSprigs","tg",{"w":186,"h":164,"md":8}],"WI":["bombBlastDance","sh",{"spd":13,"w":205,"h":172,"md":7}],"SI":["kamuiWarp","tg",{"w":240,"h":220,"md":7,"tel":8}],"AI":["bombBlastDance","sh",{"w":176,"h":148,"spd":13.5,"md":7}]},"obito*":{"U":["bombBlastDance","sh",{"w":134,"h":108,"spd":14}],"WU":["gedoChainBind","ri",{"w":122,"h":118,"fz":34}],"SU":["gunbaiReflect","bu",{"w":192,"h":154,"gb":1}],"I":["gedoChainBind","bm",{"w":385,"h":88,"fz":50,"md":7}],"WI":["gunbaiReflect","sh",{"spd":16.5,"w":200,"h":160,"gb":1}],"SI":["tenTailsCataclysm","tg",{"w":265,"h":250,"ex":265,"md":7,"tel":10}],"AI":["airBombBlastDance","sh",{"w":165,"h":125,"spd":14.5,"ex":150}]},"hidan":{"U":["tripleScytheThrow","sh",{"w":112,"h":78,"spd":14.5}],"WU":["tripleScytheThrow","ri",{"w":112,"h":106}],"SU":["jashinBloodCircle","tr",{"w":144,"h":68,"dc":24}],"I":["tripleScytheThrow","da",{"ds":20,"w":170,"h":126,"md":7}],"WI":["jashinBloodCircle","tg",{"w":208,"h":178,"md":8}],"SI":["bloodScythe","tg",{"w":238,"h":218,"md":7,"tel":8}],"AI":["hidanAirScytheCleave","dv",{"w":164,"h":132,"md":7}]},"kakuzu":{"U":["searingMigraine","sh",{"w":112,"h":84,"spd":13}],"WU":["falseDarkness","ri",{"w":104,"h":112}],"SU":["earthSpearFist","da",{"ds":16,"w":116,"h":88,"gb":1}],"I":["falseDarkness","bm",{"w":380,"h":84,"md":7}],"WI":["searingMigraine","sh",{"n":2,"sy":32,"w":142,"h":112,"dm":0.62,"spd":14}],"SI":["maskBeam","bm",{"w":480,"h":142,"life":28,"md":6}],"AI":["searingMigraine","dr",{"w":165,"h":145,"ex":155}]},"sasori":{"U":["hirukoTailWhip","bm",{"w":260,"h":58}],"WU":["ironSandDrizzle","ri",{"w":112,"h":110}],"SU":["ironSandDrizzle","tr",{"w":134,"h":102,"fz":34}],"I":["ironSandDrizzle","rn",{"n":6,"sx":50,"w":52,"h":78,"dm":0.36}],"WI":["ironPyramid","dr",{"w":210,"h":195,"ex":205,"tel":8}],"SI":["hundredPuppetsUlt","su",{"w":260,"h":210,"spd":10,"md":6}],"AI":["airIronSandRain","rn",{"n":6,"sx":48,"w":48,"h":76,"dm":0.38}]},"hashirama":{"U":["woodDragon","sh",{"w":128,"h":86,"spd":13.5,"dc":22}],"WU":["deepForestBloom","ri",{"w":120,"h":114}],"SU":["deityGates","dr",{"w":130,"h":114,"fz":42}],"I":["woodDragon","sh",{"spd":14.5,"w":198,"h":144,"dc":55,"md":8}],"WI":["woodGolemPunch","da",{"ds":20,"w":212,"h":170,"gb":1}],"SI":["deityGates","dr",{"n":2,"sx":90,"w":190,"h":190,"fz":56,"ex":230,"tel":8}],"AI":["hashiramaAirDeityGate","dr",{"w":176,"h":172,"fz":46,"ex":180}]},"hashirama*":{"U":["woodGolemPunch","da",{"ds":18,"w":140,"h":110,"gb":1}],"WU":["deityGates","dr",{"w":148,"h":130,"fz":46}],"SU":["deepForestBloom","bu",{"w":205,"h":160,"fz":38}],"I":["woodGolemPunch","da",{"ds":22,"w":220,"h":180,"gb":1}],"WI":["deityGates","dr",{"n":3,"sx":78,"w":160,"h":160,"fz":58,"ex":215}],"SI":["buddhaHands","tg",{"w":275,"h":255,"md":6,"tel":8}],"AI":["airDeityGates","dr",{"w":175,"h":165,"fz":48,"ex":175}]},"tobirama":{"U":["waterSeveringWave","bm",{"w":320,"h":46,"life":16,"spd":26}],"WU":["ftgSlice","ri",{"w":110,"h":108}],"SU":["waterDragonWall","bu",{"w":172,"h":140}],"I":["waterDragonBullet","sh",{"spd":15,"w":192,"h":140,"md":8}],"WI":["ftgMutualSlash","wa",{"w":210,"h":168,"md":6}],"SI":["tandemPaperBombs","tg",{"w":252,"h":230,"ex":260,"md":7,"tel":8}],"AI":["airWaterSeveringWave","bm",{"w":300,"h":44,"life":16,"md":6}]},"hiruzen":{"U":["enmaStaffStrike","bm",{"w":248,"h":58}],"WU":["shurikenShadowClone","ri",{"w":110,"h":106}],"SU":["mudDragonFlame","sh",{"w":126,"h":88,"spd":12.5}],"I":["shurikenShadowClone","rn",{"n":6,"sx":48,"w":56,"h":56,"dm":0.36}],"WI":["fiveElementsCombo","bm",{"w":425,"h":120,"md":6}],"SI":["reaperDeathSeal","tg",{"w":238,"h":222,"fz":58,"md":7,"tel":8}],"AI":["hiruzenAirShurikenClone","rn",{"n":6,"sx":46,"w":52,"h":52,"dm":0.36}]},"minato":{"U":["ftgKunaiThrow","sh",{"n":3,"sp":1.2,"w":46,"h":28,"dm":0.44,"spd":16}],"WU":["raijinRasengan","ri",{"w":98,"h":98}],"SU":["guidingThunder","wa",{"w":128,"h":104}],"I":["raijinRasengan","wa",{"w":164,"h":148,"ex":165}],"WI":["ftgKunaiThrow","rn",{"n":5,"sx":56,"w":56,"h":66,"dm":0.4}],"SI":["raijinFlash","tg",{"w":245,"h":215,"md":6,"tel":8}],"AI":["raijinRasengan","dv",{"w":164,"h":142,"ex":165}]},"minato*":{"U":["raijinRasengan","wa",{"w":118,"h":108}],"WU":["kcmChakraArms","ri",{"w":122,"h":116}],"SU":["guidingThunder","bu",{"w":186,"h":148}],"I":["raijinRasengan","wa",{"w":184,"h":162,"ex":185}],"WI":["kcmMinatoBijuudama","sh",{"spd":15.5,"w":188,"h":188,"ex":215}],"SI":["raijinFlash","tg",{"w":260,"h":225,"md":6,"tel":8}],"AI":["edoMinatoAirRaijinDrop","dv",{"w":164,"h":146,"ex":170}]},"raikage":{"U":["lightningElbow","da",{"ds":21,"w":116,"h":86,"gb":1}],"WU":["lightningElbow","ri",{"w":106,"h":108}],"SU":["guillotineDrop","dv",{"w":130,"h":100,"gb":1}],"I":["lightningLariat","da",{"ds":25,"w":182,"h":128,"gb":1}],"WI":["guillotineDrop","dv",{"gb":1,"ex":195,"w":205,"h":172}],"SI":["ligerBomb","tg",{"w":245,"h":230,"ex":250,"tel":8}],"AI":["airGuillotineDrop","dv",{"w":185,"h":150,"gb":1,"ex":175}]},"onoki":{"U":["lightBoulderFist","da",{"ds":15,"w":108,"h":86,"gb":1}],"WU":["dustCubeTrap","ri",{"w":102,"h":102}],"SU":["mudWallGuard","bu",{"w":164,"h":134}],"I":["dustBeam","bm",{"w":390,"h":86,"md":7}],"WI":["dustCubeTrap","tg",{"w":196,"h":186,"fz":46,"md":8}],"SI":["dustDetachmentCube","tg",{"w":255,"h":240,"ex":255,"tel":8}],"AI":["dustBeam","bm",{"w":360,"h":84,"md":7}]},"mei":{"U":["lavaMonsterGlob","sh",{"n":2,"sp":1.2,"w":76,"h":66,"dm":0.58,"spd":12}],"WU":["boilMistCloud","ri",{"w":114,"h":106}],"SU":["waterPillarWall","bu",{"w":172,"h":140}],"I":["lavaCorrosiveWave","gr",{"w":196,"h":136,"spd":13,"md":8}],"WI":["boilAcidVapor","tg",{"w":215,"h":185,"dc":42,"md":7}],"SI":["lavaBoilCataclysm","tg",{"w":255,"h":235,"ex":250,"tel":8}],"AI":["lavaMonsterGlob","rn",{"n":4,"sx":56,"w":68,"h":64,"dm":0.45}]},"madara":{"U":["majesticDestroyerFlame","sh",{"w":128,"h":96,"spd":13}],"WU":["susanooTwinSlash","ri",{"w":122,"h":116}],"SU":["gunbaiReflect","bu",{"w":178,"h":144}],"I":["majesticDestroyerFlame","bm",{"w":420,"h":126,"md":7}],"WI":["susanooTwinSlash","sh",{"spd":16,"w":198,"h":156}],"SI":["twinMeteors","dr",{"n":2,"sx":100,"w":195,"h":195,"ex":255,"tel":10}],"AI":["twinMeteors","dr",{"w":180,"h":180,"ex":200}]},"madara*":{"U":["susanooTwinSlash","sh",{"w":138,"h":106,"spd":15.5}],"WU":["majesticDestroyerFlame","ri",{"w":132,"h":120}],"SU":["gunbaiReflect","bu",{"w":196,"h":158,"gb":1}],"I":["susanooTwinSlash","bm",{"w":455,"h":136,"md":6}],"WI":["majesticAttireKurama","su",{"w":240,"h":200,"spd":10,"md":7}],"SI":["twinMeteors","dr",{"n":2,"sx":110,"w":220,"h":220,"ex":275,"tel":10}],"AI":["airDestroyerFlame","sh",{"w":185,"h":145,"spd":14,"ex":175}]},"juubidara":{"U":["stormReleaseFang","bm",{"w":320,"h":46,"life":18}],"WU":["limboBorderJail","ri",{"w":118,"h":114}],"SU":["truthSeekerOrb","bu",{"w":182,"h":146}],"I":["limboBorderJail","tg",{"w":198,"h":168,"gb":1,"md":7}],"WI":["stormReleaseFang","bm",{"w":460,"h":98,"md":6}],"SI":["infiniteTsukuyomi","tg",{"w":270,"h":250,"fz":64,"md":7,"tel":10}],"AI":["truthSeekerOrb","dr",{"n":2,"sx":72,"w":110,"h":110,"ex":150}]},"juubito":{"U":["truthSeekerOrb","sh",{"n":2,"sy":30,"w":68,"h":68,"dm":0.6,"spd":14}],"WU":["nunobokoSword","ri",{"w":120,"h":122}],"SU":["juubitoTruthShield","bu",{"w":182,"h":148}],"I":["nunobokoSword","da",{"ds":22,"w":192,"h":142,"gb":1}],"WI":["truthSeekerOrb","dr",{"n":3,"sx":78,"w":120,"h":120,"ex":160}],"SI":["fourCrimsonBarrier","tg",{"w":265,"h":245,"ex":265,"tel":10}],"AI":["nunobokoSword","dv",{"w":176,"h":138,"gb":1}]},"kaguya":{"U":["allKillingAshBones","sh",{"n":3,"sp":1.1,"w":58,"h":28,"dm":0.46,"spd":15.5}],"WU":["eightyGodsVacuum","ri",{"w":114,"h":110}],"SU":["kamuiWarp","wa",{"w":134,"h":112}],"I":["allKillingAshBones","sh",{"n":4,"sy":22,"w":96,"h":36,"dm":0.45,"spd":16.5}],"WI":["eightyGodsVacuum","sh",{"n":3,"sy":28,"w":128,"h":106,"dm":0.55,"spd":15,"gb":1}],"SI":["expansiveTruthOrb","sh",{"spd":11.5,"w":245,"h":245,"ex":285,"tel":8}],"AI":["allKillingAshBones","rn",{"n":5,"sx":54,"w":56,"h":72,"dm":0.42}]},"toneri":{"U":["tenseiganOrbs","sh",{"n":3,"sp":1.2,"w":60,"h":60,"dm":0.46,"spd":15}],"WU":["silverWheelRebirth","ri",{"w":120,"h":116}],"SU":["tenseiganOrbs","bu",{"w":178,"h":146}],"I":["tenseiganOrbs","rn",{"n":5,"sx":58,"w":78,"h":78,"dm":0.44,"ex":115}],"WI":["silverWheelRebirth","sh",{"spd":15,"w":215,"h":185,"md":7}],"SI":["goldenWheelSlice","bm",{"w":520,"h":148,"life":28,"md":6}],"AI":["airSilverWheel","sh",{"w":190,"h":160,"spd":15,"md":7}]},"indra":{"U":["indraLightningRain","sh",{"n":3,"sp":1.2,"w":66,"h":44,"dm":0.46,"spd":15.5}],"WU":["susanooRibSlash","ri",{"w":118,"h":114}],"SU":["amaterasuFlames","tg",{"w":116,"h":100,"md":10}],"I":["indraLightningRain","rn",{"n":5,"sx":58,"w":70,"h":94,"dm":0.44}],"WI":["susanooRibSlash","da",{"ds":22,"w":198,"h":152,"md":7}],"SI":["indraSusanooArrow","bm",{"w":500,"h":144,"life":28,"md":6}],"AI":["indraAirLightningRain","rn",{"n":5,"sx":56,"w":68,"h":90,"dm":0.44}]},"ashura":{"U":["ashuraWindOrbs","sh",{"n":3,"sp":1.3,"w":68,"h":68,"dm":0.46,"spd":14.5}],"WU":["ashuraWindOrbs","ri",{"w":112,"h":112}],"SU":["woodDomedWall","bu",{"w":176,"h":144}],"I":["ashuraWindOrbs","sh",{"n":3,"sy":30,"w":124,"h":124,"dm":0.54,"spd":15,"ex":145}],"WI":["woodDragon","sh",{"spd":14,"w":196,"h":146,"md":8}],"SI":["ashuraAvatarArms","bm",{"w":480,"h":150,"life":28,"md":6}],"AI":["ashuraAirWindOrbs","sh",{"n":3,"sp":1.4,"w":96,"h":96,"spd":15,"dm":0.52}]},"momoshiki":{"U":["momoTakamimusubi","sh",{"w":98,"h":98,"spd":14,"ex":110}],"WU":["momoInukaiTakeru","ri",{"w":114,"h":108}],"SU":["momoTakamimusubi","bu",{"w":176,"h":142}],"I":["momoInukaiTakeru","sh",{"spd":14.5,"w":188,"h":142,"md":8}],"WI":["momoTakamimusubi","dr",{"w":205,"h":205,"ex":225,"tel":8}],"SI":["momoPhoenix","sh",{"spd":16,"w":240,"h":186,"ex":250}],"AI":["momoTakamimusubi","dr",{"w":185,"h":185,"ex":205}]},"isshiki":{"U":["isshikiBlackRods","sh",{"n":4,"sp":1.0,"w":54,"h":24,"dm":0.36,"spd":17}],"WU":["isshikiBlackRods","ri",{"w":110,"h":114}],"SU":["dharmaRing","wa",{"w":136,"h":114}],"I":["isshikiBlackRods","rn",{"n":6,"sx":48,"w":50,"h":88,"dm":0.36}],"WI":["daikokutenStorm","dr",{"n":2,"sx":90,"w":182,"h":182,"ex":215,"tel":8}],"SI":["dharmaRing","tg",{"w":258,"h":244,"md":6,"tel":8}],"AI":["isshikiAirCubeDrop","dr",{"w":168,"h":168,"ex":185,"gb":1}]},"boruto":{"U":["vanishingRasengan","sh",{"w":84,"h":84,"spd":14}],"WU":["borutoStream","ri",{"w":98,"h":100}],"SU":["cloneRush","da",{"ds":18,"w":106,"h":84}],"I":["borutoStream","da",{"ds":22,"w":160,"h":116}],"WI":["highCompressionRasen","da",{"ds":20,"w":166,"h":156,"ex":175,"gb":1}],"SI":["karmaRasen","sh",{"spd":15.5,"w":212,"h":206,"ex":245}],"AI":["borutoAirVanishingRasen","sh",{"w":92,"h":92,"spd":14.5,"ex":110}]},"boruto*":{"U":["karmaRasenDan","sh",{"w":96,"h":66,"spd":16.5}],"WU":["borutoStream","ri",{"w":114,"h":110}],"SU":["karmaRasen","wa",{"w":138,"h":120}],"I":["karmaRasenDan","bm",{"w":420,"h":88,"md":6}],"WI":["vanishingRasengan","dr",{"w":196,"h":196,"ex":210}],"SI":["karmaRasen","sh",{"spd":16,"w":235,"h":225,"ex":265}],"AI":["karmaRasen","dv",{"w":182,"h":168,"ex":190}]},"kawaki":{"U":["kawakiArmBlade","da",{"ds":17,"w":112,"h":78}],"WU":["kawakiArmBlade","ri",{"w":104,"h":106}],"SU":["kawakiKarmaBlast","bu",{"w":168,"h":136}],"I":["kawakiArmBlade","da",{"ds":22,"w":168,"h":122,"gb":1}],"WI":["kawakiKarmaBlast","bm",{"w":410,"h":106,"md":6}],"SI":["kawakiCubeDrop","dr",{"n":2,"sx":86,"w":190,"h":190,"ex":235,"tel":8}],"AI":["kawakiArmBlade","dv",{"w":156,"h":124,"gb":1}]},"sarada":{"U":["saradaFireball","sh",{"w":100,"h":86,"spd":13}],"WU":["saradaChidoriBurst","ri",{"w":104,"h":104}],"SU":["saradaShannaroSlam","gr",{"w":140,"h":88,"gb":1}],"I":["saradaShannaroSlam","tg",{"w":196,"h":164,"ex":175,"gb":1}],"WI":["saradaFireball","sh",{"n":2,"sy":28,"w":178,"h":150,"dm":0.62,"spd":14,"ex":175}],"SI":["saradaChidoriBurst","da",{"ds":24,"w":215,"h":155,"ex":230}],"AI":["airSaradaFireball","sh",{"w":125,"h":105,"spd":14,"ex":125}]},"mitsuki":{"U":["mitsukiWindScythe","sh",{"w":104,"h":78,"spd":14.5}],"WU":["mitsukiSnakeLightning","ri",{"w":104,"h":108}],"SU":["hiddenShadowSnakes","gr",{"w":128,"h":66,"fz":36}],"I":["mitsukiWindScythe","sh",{"n":3,"sp":1.3,"w":118,"h":88,"dm":0.52,"spd":15}],"WI":["mitsukiSnakeLightning","bm",{"w":390,"h":92,"md":6}],"SI":["sageSnakeLightningUlt","su",{"w":248,"h":205,"spd":10,"md":6}],"AI":["mitsukiWindScythe","sh",{"n":2,"sp":1.2,"w":102,"h":76,"spd":15}]}});
const V12_VICTORY_PROFILES = {"naruto_kid":{"pose":"Grins wide, adjusts headband and flashes thumbs-up with golden chakra spark","calloutId":"vic_believe_it"},"kurama_naruto":{"pose":"[Awakened] Grins wide, adjusts headband and flashes thumbs-up with golden chakra spark (radiating intense awakened aura)","calloutId":"vic_believe_it_awk"},"naruto":{"pose":"Grins wide, adjusts headband and flashes thumbs-up with golden chakra spark","calloutId":"vic_believe_it"},"kcm_naruto":{"pose":"[Awakened] Grins wide, adjusts headband and flashes thumbs-up with golden chakra spark (radiating intense awakened aura)","calloutId":"vic_believe_it_awk"},"sage_naruto":{"pose":"Grins wide, adjusts headband and flashes thumbs-up with golden chakra spark","calloutId":"vic_believe_it"},"sixtails_naruto":{"pose":"[Awakened] Grins wide, adjusts headband and flashes thumbs-up with golden chakra spark (radiating intense awakened aura)","calloutId":"vic_believe_it_awk"},"sixpaths_naruto":{"pose":"Grins wide, adjusts headband and flashes thumbs-up with golden chakra spark","calloutId":"vic_believe_it"},"hokage_naruto":{"pose":"Grins wide, adjusts headband and flashes thumbs-up with golden chakra spark","calloutId":"vic_believe_it"},"baryon":{"pose":"[Awakened] Grins wide, adjusts headband and flashes thumbs-up with golden chakra spark (radiating intense awakened aura)","calloutId":"vic_believe_it_awk"},"sasuke_kid":{"pose":"Sheathes Kusanagi calmly, turns shoulder with Sharingan glint","calloutId":"vic_hmph_blade"},"cm2_sasuke":{"pose":"[Awakened] Sheathes Kusanagi calmly, turns shoulder with Sharingan glint (radiating intense awakened aura)","calloutId":"vic_hmph_blade_awk"},"sasuke":{"pose":"Sheathes Kusanagi calmly, turns shoulder with Sharingan glint","calloutId":"vic_hmph_blade"},"taka_sasuke":{"pose":"[Awakened] Sheathes Kusanagi calmly, turns shoulder with Sharingan glint (radiating intense awakened aura)","calloutId":"vic_hmph_blade_awk"},"rinne_sasuke":{"pose":"Sheathes Kusanagi calmly, turns shoulder with Sharingan glint","calloutId":"vic_hmph_blade"},"adult_sasuke":{"pose":"Sheathes Kusanagi calmly, turns shoulder with Sharingan glint","calloutId":"vic_hmph_blade"},"guy":{"pose":"Flashes Nice Guy thumbs-up with gleaming tooth sparkle and green aura","calloutId":"vic_youth_burn"},"guy_gate8":{"pose":"[Awakened] Flashes Nice Guy thumbs-up with gleaming tooth sparkle and green aura (radiating intense awakened aura)","calloutId":"vic_youth_burn_awk"},"rocklee":{"pose":"Drops into dynamic martial-arts salute with gleaming thumbs-up","calloutId":"vic_youth_salute"},"gate6_lee":{"pose":"[Awakened] Drops into dynamic martial-arts salute with gleaming thumbs-up (radiating intense awakened aura)","calloutId":"vic_youth_salute_awk"},"rocklee_kid":{"pose":"Drops into dynamic martial-arts salute with gleaming thumbs-up","calloutId":"vic_youth_salute"},"sakura":{"pose":"Cracks knuckles with confident smirk as pink cherry petals drift","calloutId":"vic_shannaro"},"sakura_kid":{"pose":"Cracks knuckles with confident smirk as pink cherry petals drift","calloutId":"vic_shannaro"},"tsunade":{"pose":"Crosses arms confidently as Byakugo seal fades with golden dust","calloutId":"vic_hokage_smirk"},"hinata":{"pose":"Lowers Gentle Fist stance, exhales calmly with Byakugan veins receding","calloutId":"vic_gentle_bow"},"hinata_kid":{"pose":"Lowers Gentle Fist stance, exhales calmly with Byakugan veins receding","calloutId":"vic_gentle_bow"},"neji":{"pose":"Lowers Gentle Fist stance, exhales calmly with Byakugan veins receding","calloutId":"vic_gentle_bow"},"neji_kid":{"pose":"Lowers Gentle Fist stance, exhales calmly with Byakugan veins receding","calloutId":"vic_gentle_bow"},"kiba":{"pose":"Pumps fist while Akamaru barks happily beside him","calloutId":"vic_wolf_howl"},"kiba_kid":{"pose":"Pumps fist while Akamaru barks happily beside him","calloutId":"vic_wolf_howl"},"shino":{"pose":"Adjusts sunglasses calmly as Kikaichu beetles settle into coat","calloutId":"vic_calm_logic"},"shino_kid":{"pose":"Adjusts sunglasses calmly as Kikaichu beetles settle into coat","calloutId":"vic_calm_logic"},"shikamaru":{"pose":"Scratches back of head with a lazy sigh, hands in pockets","calloutId":"vic_what_a_drag"},"shikamaru_kid":{"pose":"Scratches back of head with a lazy sigh, hands in pockets","calloutId":"vic_what_a_drag"},"choji":{"pose":"Pats stomach proudly with a cheerful grin","calloutId":"vic_feast_time"},"choji_kid":{"pose":"Pats stomach proudly with a cheerful grin","calloutId":"vic_feast_time"},"ino":{"pose":"Flips hair gracefully as flower petals swirl around","calloutId":"vic_bloom_grace"},"ino_kid":{"pose":"Flips hair gracefully as flower petals swirl around","calloutId":"vic_bloom_grace"},"tenten":{"pose":"Spins scroll shut and rests it over shoulder with a proud grin","calloutId":"vic_bullseye"},"tenten_kid":{"pose":"Spins scroll shut and rests it over shoulder with a proud grin","calloutId":"vic_bullseye"},"sai":{"pose":"Closes ink scroll with a polite practiced smile","calloutId":"vic_ink_smile"},"kakashi":{"pose":"Pulls headband back over Sharingan and pulls out Icha Icha book","calloutId":"vic_copy_casual"},"dms_kakashi":{"pose":"[Awakened] Pulls headband back over Sharingan and pulls out Icha Icha book (radiating intense awakened aura)","calloutId":"vic_copy_casual_awk"},"anbu_kakashi":{"pose":"Pulls headband back over Sharingan and pulls out Icha Icha book","calloutId":"vic_copy_casual"},"kakashi_kid":{"pose":"Pulls headband back over Sharingan and pulls out Icha Icha book","calloutId":"vic_copy_casual"},"obito_kid":{"pose":"Turns away calmly as Kamui vortex closes over mask","calloutId":"vic_kamui_void"},"asuma":{"pose":"Tucks chakra blades away with a relaxed veteran nod","calloutId":"vic_king_guard"},"yamato":{"pose":"Folds arms with calm ANBU poise as small sprouts bloom underfoot","calloutId":"vic_wood_calm"},"jiraiya":{"pose":"Strikes dramatic Kabuki Toad Sage pose with wooden geta clack","calloutId":"vic_toad_sage"},"orochimaru":{"pose":"Smirks sinisterly as pale snakes coil back into sleeves","calloutId":"vic_serpent_hiss"},"gaara":{"pose":"Folds arms stoically as orbiting sand returns to gourd","calloutId":"vic_sand_still"},"gaara_kid":{"pose":"Folds arms stoically as orbiting sand returns to gourd","calloutId":"vic_sand_still"},"temari":{"pose":"Rests giant folding fan over shoulder with a sharp smirk","calloutId":"vic_wind_smirk"},"kankuro":{"pose":"Snaps chakra threads off with a cocky puppet-master grin","calloutId":"vic_puppet_bow"},"suigetsu":{"pose":"Rests great blade on shoulder as cool mist curls around","calloutId":"vic_mist_cold"},"zabuza":{"pose":"Rests great blade on shoulder as cool mist curls around","calloutId":"vic_mist_cold"},"haku":{"pose":"Bows gently with serene poise as snowflakes dissolve","calloutId":"vic_ice_serene"},"kimimaro":{"pose":"Retracts bone blade with quiet, stoic loyalty","calloutId":"vic_bone_stoic"},"killerbee":{"pose":"Throws up rap hand-signs with sunglasses glint and rhyming swagger","calloutId":"vic_fool_ya_fool"},"shisui":{"pose":"Lowers eyes stoically as black crows scatter into the sky","calloutId":"vic_crow_quiet"},"kabuto":{"pose":"Pushes up glasses with a sly smirk as snake hood shifts","calloutId":"vic_sage_smirk"},"itachi":{"pose":"Lowers eyes stoically as black crows scatter into the sky","calloutId":"vic_crow_quiet"},"edo_itachi":{"pose":"[Awakened] Lowers eyes stoically as black crows scatter into the sky (radiating intense awakened aura)","calloutId":"vic_crow_quiet_awk"},"pain":{"pose":"Floats slightly with arms open in solemn divine stillness","calloutId":"vic_know_pain"},"edo_nagato":{"pose":"[Awakened] Floats slightly with arms open in solemn divine stillness (radiating intense awakened aura)","calloutId":"vic_know_pain_awk"},"konan":{"pose":"Folds origami wings back into paper sheets with quiet grace","calloutId":"vic_paper_angel"},"deidara":{"pose":"Laughs wildly holding a clay sculpture aloft, art-is-an-explosion pose","calloutId":"vic_art_bang"},"kisame":{"pose":"Slings Samehada over shoulder with a shark-toothed grin","calloutId":"vic_shark_grin"},"obito":{"pose":"Turns away calmly as Kamui vortex closes over mask","calloutId":"vic_kamui_void"},"war_obito":{"pose":"[Awakened] Turns away calmly as Kamui vortex closes over mask (radiating intense awakened aura)","calloutId":"vic_kamui_void_awk"},"hidan":{"pose":"Rests triple-bladed scythe across shoulders with manic laugh","calloutId":"vic_jashin_laugh"},"kakuzu":{"pose":"Counts bounty mentally as masks retract into cloak","calloutId":"vic_bounty_cold"},"sasori":{"pose":"Stands motionless with puppet-string fingers poised","calloutId":"vic_eternal_art"},"hashirama":{"pose":"Laughs heartily with hands on hips, then strikes proud Hokage pose","calloutId":"vic_first_laugh"},"sage_hashirama":{"pose":"[Awakened] Laughs heartily with hands on hips, then strikes proud Hokage pose (radiating intense awakened aura)","calloutId":"vic_first_laugh_awk"},"tobirama":{"pose":"Folds arms sharply with stern tactical gaze","calloutId":"vic_second_stern"},"hiruzen":{"pose":"Plants Enma staff firmly with wise Professor stance","calloutId":"vic_third_wise"},"minato":{"pose":"Twirls Flying Raijin kunai on finger with a warm confident smile","calloutId":"vic_yellow_flash"},"edo_minato":{"pose":"[Awakened] Twirls Flying Raijin kunai on finger with a warm confident smile (radiating intense awakened aura)","calloutId":"vic_yellow_flash_awk"},"raikage":{"pose":"Flexes crackling lightning biceps with a thunderous roar","calloutId":"vic_thunder_flex"},"onoki":{"pose":"Hovers cross-armed with grumpy veteran pride, patting his back","calloutId":"vic_fence_sitter"},"mei":{"pose":"Touches lips playfully with a confident Mizukage smile","calloutId":"vic_melt_smile"},"madara":{"pose":"Folds arms imperiously looking down with glowing Rinnegan/Sharingan","calloutId":"vic_dance_more"},"valley_madara":{"pose":"[Awakened] Folds arms imperiously looking down with glowing Rinnegan/Sharingan (radiating intense awakened aura)","calloutId":"vic_dance_more_awk"},"juubidara":{"pose":"Folds arms imperiously looking down with glowing Rinnegan/Sharingan","calloutId":"vic_dance_more"},"juubito":{"pose":"Turns away calmly as Kamui vortex closes over mask","calloutId":"vic_kamui_void"},"kaguya":{"pose":"Hovers serenely above ground with cold celestial arrogance","calloutId":"vic_celestial"},"toneri":{"pose":"Hovers serenely above ground with cold celestial arrogance","calloutId":"vic_celestial"},"indra":{"pose":"Sheathes Kusanagi calmly, turns shoulder with Sharingan glint","calloutId":"vic_hmph_blade"},"ashura":{"pose":"Laughs heartily with hands on hips, then strikes proud Hokage pose","calloutId":"vic_first_laugh"},"momoshiki":{"pose":"Hovers serenely above ground with cold celestial arrogance","calloutId":"vic_celestial"},"isshiki":{"pose":"Hovers serenely above ground with cold celestial arrogance","calloutId":"vic_celestial"},"boruto":{"pose":"Grins brashly, tosses headband tail and pumps fist","calloutId":"vic_new_gen"},"karma_boruto":{"pose":"[Awakened] Grins brashly, tosses headband tail and pumps fist (radiating intense awakened aura)","calloutId":"vic_new_gen_awk"},"kawaki":{"pose":"Stuffs hands in pockets, glances away with Karma fading","calloutId":"vic_karma_cool"},"sarada":{"pose":"Adjusts red glasses with Sharingan glint and Shannaro grin","calloutId":"vic_future_hokage"},"mitsuki":{"pose":"Tilts head with serene smile as pale snake peeks from sleeve","calloutId":"vic_sun_smile"}};
if (typeof window !== 'undefined') { window.V12_MOVES = V12_MOVES; window.V12_KIND_STYLE = V12_KIND_STYLE; window.V12_VICTORY_PROFILES = V12_VICTORY_PROFILES; }
// <<V12_DATA_END>>

function fireCustomSpecials(f, opp, mode) {
  if (typeof v12Fire === 'function' && v12Fire(f, opp, mode, 'U')) return true;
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
  if (typeof v12Fire === 'function' && v12Fire(f, opp, mode, 'I')) {
    if (mode === 'down') { battle.shake = Math.max(battle.shake, 20); battle.skyDarken = Math.max(battle.skyDarken, 52); battle.camPunch = Math.max(battle.camPunch, 0.16); spawnGroundCrack(f.x, f.y, 190, f.awakened ? f.def.awakenColor : f.def.themeColor); if (f.slot === 1 && typeof completeTut === 'function') completeTut('cine'); } else { battle.camPunch = Math.max(battle.camPunch, 0.08); battle.skyDarken = Math.max(battle.skyDarken, 24); }
    return true;
  }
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
    return { skipHit: true, handledPos: true };
  }
  // Penetrating growing beam physics (extends rapidly from originX/originY toward dir)
  if (p.isBeam || p.beamGrow) {
    const dir = p.dir || (p.vx < 0 ? -1 : (p.vx > 0 ? 1 : (p.followOwner ? p.followOwner.facing : (atk ? atk.facing : 1))));
    p.dir = dir;
    if (p.beamMaxW === undefined) p.beamMaxW = Math.max(p.w || 340, 120);
    if (p.beamCurW === undefined) p.beamCurW = Math.min(p.beamMaxW, Math.max(48, p.beamStartW || 64));
    if (p.followOwner) {
      p.dir = p.followOwner.facing || p.dir;
      p.originX = p.followOwner.x + p.dir * (p.offsetX !== undefined ? p.offsetX : 42);
      p.originY = p.followOwner.y + (p.offsetY !== undefined ? p.offsetY : -56);
    } else {
      if (p.originX === undefined) p.originX = p.x - p.dir * (p.w || 64) * 0.5;
      if (p.originY === undefined) p.originY = p.y;
    }
    const growStep = p.beamGrowSpd || p.beamGrowSpeed || Math.max(48, Math.ceil(p.beamMaxW / 5));
    p.beamCurW = Math.min(p.beamMaxW, p.beamCurW + growStep);
    p.w = p.beamCurW;
    p.x = p.originX + p.dir * p.beamCurW * 0.5;
    p.y = p.originY;
    return { skipHit: false, handledPos: true };
  }
  // Gravitational pull (e.g., Pain's Bansho Ten'in) draws opponent toward caster
  if (p.pull && def && atk && def.invuln <= 0 && def.state !== 'knockdown') {
    const WW = typeof WORLD_W !== 'undefined' ? WORLD_W : 1280;
    const dx = (atk.x + (atk.facing || 1) * 64) - def.x;
    const maxRange = Math.max((p.w || 180) * 1.4, 340);
    if (Math.abs(dx) > 22 && Math.abs(dx) < maxRange) {
      const pullSpd = typeof p.pull === 'number' && p.pull > 1 ? p.pull : 9.5;
      def.x = Math.max(48, Math.min(WW - 48, def.x + Math.sign(dx) * Math.min(Math.abs(dx) * 0.35, pullSpd)));
      if (def.y > atk.y - 24) def.vy = Math.min(def.vy || 0, -2.2);
    }
  }
  // Gentle homing for Shino's Kikaichu swarm (adjusts vx/vy; updateProjectiles integrates x/y)
  if (p.homing && def && !p.followOwner) {
    const dx = def.x - p.x;
    const dy = (def.y - 46) - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const spd = Math.max(6.5, Math.hypot(p.vx, p.vy));
    p.vx += ((dx / d) * spd - p.vx) * p.homing;
    p.vy += ((dy / d) * spd - p.vy) * p.homing;
  }
  // Ground bounce for Choji's Human Boulder (pre-step bounce guard; post-step also handled in updateProjectiles)
  if (p.bounce && p.y >= GY - p.h * 0.35 && p.vy > 0) {
    p.y = GY - p.h * 0.35;
    p.vy = -Math.max(6.5, Math.abs(p.vy) * 0.78);
    if (typeof battle !== 'undefined') battle.shake = Math.max(battle.shake, 7);
    if (typeof spawnGroundCrack === 'function') spawnGroundCrack(p.x, GY, 95, p.color);
    if (typeof sfx !== 'undefined') sfx.play('boulder_roll');
  }
  return { skipHit: false, handledPos: false };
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
      if (typeof drawV12Styled === 'function' && drawV12Styled(c, p, tk)) return true;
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
  if (typeof v12Fire === 'function' && v12Fire(f, opp, mode, 'U')) return true;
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
  if (typeof v12Fire === 'function' && v12Fire(f, opp, mode, 'I')) {
    battle.shake = Math.max(battle.shake, 22); battle.skyDarken = Math.max(battle.skyDarken, 44); battle.camPunch = Math.max(battle.camPunch, 0.16); triggerImpactFrame(battle, 2); spawnGroundCrack(f.x, f.y, 195, f.def.awakenColor || f.def.themeColor || '#ef4444');
    return true;
  }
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
  if (fireCustomUltimates(f, opp, mode)) return true;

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



