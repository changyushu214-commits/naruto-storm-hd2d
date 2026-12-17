/* VFX_V12 — procedural multi-frame animated VFX (original designs, no external assets).
 * API: VFX_V12.spawn(kind,{x,y,facing,owner,anchor,scale,dur,loop}) / update() / draw(ctx)
 *      VFX_V12.drawProjectile(ctx,p,tk) -> true if kind mapped (use inside drawCustomProjectiles)
 *      VFX_V12.has(kind), VFX_V12.kinds(), VFX_V12.fighters = () => [p1,p2] (for rim light)
 * Every effect: birth -> peak -> dissipate, additive glow, rim-light on nearby fighters.
 * No text is drawn. Pools + caps keep 60fps. */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2, MAX_FX = 56, MAX_PART = 420;

  // ---------- v13.2 HD VFX sprite parts (437 hand-drawn WebP parts in vfx_hd/, on-demand cached) ----------
  // __HD_PART_KEYS_BEGIN__
  var HD_PART_KEYS = ["adult_sasuke_chidori_burst","adult_sasuke_indra_arrow","adult_sasuke_kagutsuchi_flame","adult_sasuke_sword_wave","amaterasu_hd","anbu_kakashi_mud_wall","anbu_kakashi_raikiri_burst","anbu_kakashi_water_dragon","ashura_amenomihashira","ashura_avatar_arms","ashura_avatar_beam","ashura_wind_vortex","ashura_wood_roots","asuma_ash_explosion","asuma_hien_crescent","asuma_hien_cross","asuma_senju_fists","baryon_jab_ring","baryon_rasen_swirl","baryon_solar_flare","baryon_tail_whip","beam_cyan_hd","beam_fire_hd","beam_gold_hd","beam_lightning_hd","bijuudama_hd","boruto_lightning_burst","boruto_rasen_dome","boruto_vanishing_orb","buddha_hd","burst_chakra_hd","burst_crimson_hd","burst_gold_hd","burst_green_hd","choji_boulder_spin1","choji_boulder_spin2","choji_butterfly_fist","choji_giant_slam","choji_kid_boulder","choji_kid_butterfly_burst","choji_kid_spiky_boulder","clay_birds_hd","cm2_sasuke_onyx_bolt","cm2_sasuke_onyx_pillar","cm2_sasuke_onyx_star","crater_rocks_hd","crows_hd","deidara_c2_dragon","deidara_c2_dragon_fire","deidara_c2_missile","deidara_c3_golem","deidara_clay_birds","deidara_clay_spiders","deidara_katsu_boom","deidara_mushroom_cloud","dms_kakashi_kamui_raikiri","dms_kakashi_kamui_shuriken","dms_kakashi_kamui_vortex","dms_kakashi_susanoo_slash","dragon_crimson_hd","dragon_fire_hd","dragon_water_hd","dust_puff_hd","edo_itachi_crow_swarm","edo_itachi_totsuka_arc","edo_itachi_tsukuyomi_flash","edo_itachi_yasaka_blast","edo_minato_bijuudama","edo_minato_ftg_flash","edo_minato_ftg_portal","edo_minato_gold_nova","edo_minato_guiding_kunai","edo_nagato_chibaku","edo_nagato_laser","edo_nagato_missiles","edo_nagato_shinra","edo_nagato_soul_dragon","explosion_hd","fireball_hd","gaara_kid_sand_blast","gaara_kid_sand_tsunami","gaara_kid_shukaku_spear","gaara_mausoleum","gaara_sand_tsunami","gaara_sand_wave","gate6_lee_hidden_rush","gate6_lee_lotus_slam","gate6_lee_peacock_fan","guy_gate8_night_burst","guy_gate8_night_dragon","guy_gate8_sekizo_rings","guy_hirudora_blast","guy_hirudora_tiger","guy_leaf_hurricane","guy_morning_peacock","haku_ice_mirror","haku_ice_shatter","haku_senbon_volley","hashirama_forest_bloom","hashirama_forest_roots","hashirama_wood_dragon","hashirama_wood_golem","hidan_blood_circle","hidan_curse_burst","hidan_scythe_spin","hidan_scythe_wave","hinata_air_palm","hinata_chakra_burst","hinata_giant_lion","hinata_kid_air_palm","hinata_kid_palm_flurry","hinata_kid_protective_dome","hiruzen_fire_dragon","hiruzen_five_elements","hiruzen_mud_dragon","hiruzen_reaper_shinigami","hiruzen_shuriken_swarm","hit_spark_hd","hokage_naruto_kurama_barrier","hokage_naruto_kurama_slam","hokage_naruto_rasen_beam","hokage_naruto_rasen_burst","hokage_naruto_shuriken","ice_crystal_hd","ice_shatter_hd","indra_amaterasu_ground","indra_fire_orb","indra_purple_lightning","indra_susanoo_slash","ino_flower_shuriken","ino_kid_flower_arc","ino_kid_mind_orb","ino_kid_poison_mist","ino_kid_pulse_rings","ino_mind_beam","ino_petal_tornado","isshiki_black_cube","isshiki_black_rods","isshiki_cube_cluster","isshiki_monolith_pillar","itachi_amaterasu","itachi_crow_dissolve","itachi_fireball","itachi_totsuka_slash","jiraiya_oil_flame","jiraiya_rasen_burst","jiraiya_rasen_star","jiraiya_toad_summon","juubidara_limbo_clone","juubidara_storm_fang","juubidara_tso_orb","juubidara_tsukuyomi_rays","juubito_crimson_barrier","juubito_god_tree","juubito_nunoboko_slash","juubito_tso_blast","kabuto_flute_waves","kabuto_hydra_snakes","kabuto_inorganic_spikes","kabuto_white_dragon","kaguya_ash_bones","kaguya_expansive_orb","kaguya_ice_portal","kaguya_portal","kaguya_vacuum_fist","kakashi_kamui_vortex","kakashi_kid_chidori_burst","kakashi_kid_raikiri_surge","kakashi_kid_white_arc","kakashi_lightning_hound","kakashi_lightning_hound_beam","kakashi_raikiri_cone","kakashi_water_arc","kakuzu_false_darkness","kakuzu_mask_beam","kakuzu_searing_flame","kakuzu_thread_burst","kamui_hd","kankuro_black_secret","kankuro_kuroari_trap","kankuro_poison_cloud","kankuro_sasori_flame","karma_boruto_burst","karma_boruto_giant_rasen","karma_boruto_rasendan","karma_boruto_stream","katsuyu_hd","kawaki_arm_blade","kawaki_cube_drop","kawaki_karma_beam","kawaki_karma_burst","kcm_naruto_bijuudama","kcm_naruto_flash","kcm_naruto_mini_shuriken","kcm_naruto_planetary","kiba_fang_drill","kiba_giant_wolf","kiba_kid_fang_drill","kiba_kid_two_headed_wolf","kiba_kid_wolf_tornado","kiba_wolf_tornado","killerbee_eight_tails_twister","killerbee_gyuki_bijuudama","killerbee_ink_blast","killerbee_lariat_cloak","kimimaro_bracken_forest","kimimaro_clematis_drill","kimimaro_finger_bullets","kirin_hd","kisame_five_sharks","kisame_mega_shark","kisame_water_shark","kisame_water_splash","konan_paper_chakram","konan_paper_lance","konan_paper_ocean","konan_paper_scatter","kurama_naruto_beam","kurama_naruto_bijuudama","kurama_naruto_fox_roar","lava_hd","lightning_hd","log_hd","madara_destroyer_flame","madara_magatama","madara_meteor","madara_susanoo_sword","magatama_hd","mei_boil_mist","mei_lava_water_ult","mei_lava_wave","mei_water_dragon","meteor_hd","minato_flash_spark","minato_kunai_flash","minato_rasengan_orb","minato_seal_ring","mitsuki_sage_dragon","mitsuki_shadow_snakes","mitsuki_snake_lightning","mitsuki_wind_gust","momoshiki_crimson_orb","momoshiki_inukai_hounds","momoshiki_orb_burst","momoshiki_phoenix","mushroom_blast_hd","naruto_kid_rasengan_hit","naruto_kid_vermilion_rasengan","naruto_rasen_burst","naruto_rasengan_thrust","naruto_rasenshuriken","naruto_shuriken_detonate","neji_air_palm","neji_kaiten_dome","neji_kid_64palms_burst","neji_kid_air_palm","neji_kid_kaiten","neji_trigram_burst","obito_bomb_blast","obito_kamui_swirl","obito_kamui_ult","obito_kid_dragon_flame","obito_kid_fireball","obito_kid_phoenix_shuriken","obito_wood_sprigs","onoki_dust_beam","onoki_dust_cube","onoki_dust_pillars","onoki_earth_pillar","orochimaru_eight_hydra","orochimaru_kusanagi_wave","orochimaru_manda","orochimaru_shadow_snakes","pain_almighty_push","pain_almighty_ring","pain_asura_missiles","pain_cerberus","pain_chibaku_core","pain_chibaku_meteor","pain_universal_pull","paper_storm_hd","raikage_guillotine_pillars","raikage_lariat_bolt","raikage_liger_bomb","rasengan_hd","rasenshuriken_hd","rinne_sasuke_amaterasu","rinne_sasuke_indras_arrow","rinne_sasuke_kagutsuchi","rinne_sasuke_susanoo_wings","rocklee_gate_aura","rocklee_hurricane_arc","rocklee_kid_hidden_lotus","rocklee_kid_hurricane","rocklee_kid_primary_lotus","rocklee_peacock_burst","rocklee_peacock_flurry","sage_hashirama_buddha","sage_hashirama_deep_forest","sage_hashirama_deity_gate","sage_hashirama_wood_dragon","sage_hashirama_wood_golem","sage_naruto_frog_kata","sage_naruto_gamabunta","sage_naruto_rasengan","sage_naruto_rasenshuriken","sai_ink_bird","sai_ink_bomb_birds","sai_ink_lions","sai_ink_snakes","sai_ink_tiger","sai_seal_scroll","sakura_crater","sakura_ground_shatter","sakura_hundred_healings","sakura_impact_pillar","sakura_kid_blossom_crest","sakura_kid_bomb_exp","sand_wave_hd","sarada_chidori_burst","sarada_fireball","sarada_lightning_ball","sarada_shannaro_slam","sasori_flamethrower","sasori_hundred_puppets","sasori_iron_drizzle","sasori_iron_pyramid","sasori_water_jet","sasuke_chidori_spear","sasuke_chidori_stream","sasuke_chidori_thrust","sasuke_fireball","sasuke_kid_chidori_burst","sasuke_kid_chidori_thrust","sasuke_kid_fireball","sasuke_kid_fuma_shuriken","sasuke_kid_phoenix_fire","sasuke_kirin","shark_hd","shikamaru_bomb_blast","shikamaru_kid_kunai_exp","shikamaru_kid_pitfall_exp","shikamaru_kid_shadow_crawl","shikamaru_kid_shadow_strangle","shikamaru_shadow_hand","shikamaru_shadow_needles","shikamaru_shadow_spikes","shino_beetle_burst","shino_beetle_sphere","shino_giant_tornado","shino_insect_tornado","shino_kid_beetle_burst","shino_kid_beetle_orb","shino_kid_swarm","shino_kid_tornado","shisui_halo_flame","shisui_kotoamatsukami","shisui_susanoo_burst","shisui_susanoo_needles","shuriken_storm_hd","sixpaths_lava_pillar","sixpaths_lava_shuriken","sixpaths_magnet_rasen","sixpaths_nuke_blast","sixpaths_truth_orbs","sixpaths_ultra_shuriken","sixtails_bijuudama_beam","sixtails_bone_slam","sixtails_claw_slash","sixtails_orb_shot","slash_blue_hd","slash_crimson_hd","slash_cyan_hd","slash_fire_hd","slash_gold_hd","slash_violet_hd","slash_wind_hd","smoke_hd","snake_hd","suigetsu_demon_shark","suigetsu_splash","suigetsu_sword_wave","suigetsu_water_gun","suigetsu_water_wave","taka_sasuke_amaterasu","taka_sasuke_chidori_blade","taka_sasuke_flame_arrow","taka_sasuke_kagutsuchi","taka_sasuke_susanoo_bow","temari_crescent_wind","temari_kamatari","temari_triple_wind","temari_wind_net","temari_wind_tornado","tenten_bashosen_beam","tenten_bashosen_fire","tenten_bomb_blast","tenten_kid_chain_spin","tenten_kid_paper_bombs","tenten_kid_twin_scrolls","tenten_kid_weapon_storm","tenten_shuriken_fan","tenten_weapon_barrage","toad_hd","tobirama_ftg_flash","tobirama_tandem_blast","tobirama_tandem_nuke","tobirama_water_dragon","tobirama_water_severing","tobirama_water_wall","toneri_golden_wheel","toneri_orb_burst","toneri_silver_wheel","toneri_tenseigan_shield","tso_orb_hd","tsunade_ground_burst","tsunade_heavenly_kick","tsunade_katsuyu","tsunade_mitotic_regen","tsunade_nerve_scramble","valley_madara_fire_sea","valley_madara_meteor_impact","valley_madara_perfect_susanoo","valley_madara_susanoo_slash","valley_madara_twin_meteors","war_obito_bomb_burst","war_obito_bomb_spiral","war_obito_gedo_chains","war_obito_gunbai_reflect","war_obito_kamui_vortex","war_obito_tentails_cataclysm","water_beam_hd","water_hd","water_splash_hd","wind_hd","wolf_lightning_hd","wood_spike_hd"];
  // __HD_PART_KEYS_END__
  var HD_NAMES = HD_PART_KEYS;
  // Lightweight universal base parts (sparks, smoke, substitution log, dust, slashes) safe for fast startup preload
  var CORE_COMMON_HD = [
    'hit_spark_hd', 'smoke_hd', 'log_hd', 'dust_puff_hd', 'ice_shatter_hd',
    'explosion_hd', 'burst_chakra_hd', 'burst_crimson_hd', 'burst_gold_hd', 'burst_green_hd',
    'crater_rocks_hd', 'slash_cyan_hd', 'slash_blue_hd', 'slash_fire_hd',
    'slash_gold_hd', 'slash_crimson_hd', 'slash_violet_hd', 'slash_wind_hd'
  ];
  var hdFallback = {}, preloadedPartSet = {}, _corePreloaded = false, _lastPreloadSig = '';
  function hdImg(name) {
    if (!name) return null;
    var key = 'vfx_hd/' + name + '.webp';
    var V12 = root.V12;
    if (V12 && typeof V12.image === 'function') {
      // Strictly on-demand single-key fetch (NEVER bulk-preload all 437 parts on frame 1!)
      if (!V12.has || V12.has(key)) {
        var im = V12.image(key);
        if (im && im.complete && im.naturalWidth > 0) return im;
        return null;
      }
    }
    var fb = hdFallback[name];
    if (fb === undefined && typeof Image !== 'undefined') {
      fb = new Image();
      fb.decoding = 'async';
      fb.onerror = function () { hdFallback[name] = false; };
      fb.src = 'hd_parts/' + name + '.webp';
      hdFallback[name] = fb;
    }
    return (fb && fb.complete && fb.naturalWidth > 0) ? fb : null;
  }
  function easeOutBack(u) {
    var x = clamp(u, 0, 1) - 1;
    return 1 + 2.70158 * x * x * x + 1.70158 * x * x;
  }
  function drawHdSprite(c, name, x, y, w, h, rot, alpha, comp) {
    var im = hdImg(name);
    if (!im) return false;
    c.save();
    if (comp) c.globalCompositeOperation = comp;
    c.globalAlpha = clamp(alpha === undefined ? 1 : alpha, 0, 1);
    c.translate(x, y);
    if (rot) c.rotate(rot);
    c.imageSmoothingEnabled = true;
    if (c.imageSmoothingQuality) c.imageSmoothingQuality = 'high';
    c.drawImage(im, -w * .5, -h * .5, w, h);
    c.restore();
    return true;
  }
  // Derivative 1: Multi-layer counter-rotating core + lighter breathing halo
  function drawHdSpinCore(c, name, x, y, w, h, rot, alpha, isDark, haloScale) {
    if (!drawHdSprite(c, name, x, y, w, h, rot, alpha, 'source-over')) return false;
    var hs = haloScale || 1.1;
    var ha = isDark ? alpha * .18 : alpha * .34;
    drawHdSprite(c, name, x, y, w * hs, h * hs, -rot * .52, ha, 'lighter');
    return true;
  }
  // Derivative 2: Directional stretch + 2-3 trailing motion-echo ghost copies
  function drawHdGhostTrail(c, name, x, y, w, h, rot, alpha, dx, dy, count, isDark) {
    if (!hdImg(name)) return false;
    var n = count || 2;
    var alphas = [.45, .22, .11];
    for (var i = n; i >= 1; i--) {
      var sc = 1 - i * .07;
      drawHdSprite(c, name, x - dx * i, y - dy * i, w * sc, h * sc, rot, alpha * (alphas[i - 1] || .12), 'source-over');
    }
    drawHdSprite(c, name, x, y, w, h, rot, alpha, 'source-over');
    if (!isDark) {
      drawHdSprite(c, name, x + 2, y, w * 1.05, h * 1.05, rot, alpha * .28, 'lighter');
    }
    return true;
  }
  function orbHdName(d, o) {
    var k = (o && o.kind) || (d && d.kind) || '';
    if (/amaterasu|kagutsuchi/i.test(k)) return 'amaterasu_hd';
    if (d.hd) return d.hd;
    if (d.el === 'chakra' || d.el === 'holy') return 'rasengan_hd';
    if (d.el === 'wind' || d.el === 'chakraG' || d.el === 'wood') return 'rasenshuriken_hd';
    if (d.el === 'fire') return 'fireball_hd';
    if (d.el === 'lava') return 'lava_hd';
    if (d.el === 'lightning') return 'lightning_hd';
    if (d.el === 'water') return 'water_hd';
    if (d.el === 'ink') return 'tso_orb_hd';
    if (d.el === 'earth' || d.el === 'sand') return 'meteor_hd';
    if (d.el === 'steel') return 'shuriken_storm_hd';
    if (d.el === 'dark' || d.el === 'chakraP' || d.el === 'chakraR') return 'bijuudama_hd';
    return 'rasengan_hd';
  }

  // element palettes: [core, mid, edge, rim]
  var PAL = {
    fire: ['#fff7c2', '#ffb02e', '#e8431a', '#ff8a3c'],
    water: ['#e6fbff', '#58c8ff', '#1f6fe0', '#5fd0ff'],
    wind: ['#f4fff4', '#a8f0c8', '#4fbf9a', '#9bf0c8'],
    lightning: ['#ffffff', '#c9d8ff', '#6f7dff', '#9fb0ff'],
    earth: ['#f1e2bd', '#b98b4e', '#6b4a28', '#d9a85e'],
    sand: ['#fff2c8', '#e8c26a', '#a9803a', '#f0cf7a'],
    lava: ['#fff0a0', '#ff7a1a', '#a31d0c', '#ff6a2a'],
    ink: ['#9aa0b8', '#2a2e44', '#07080f', '#8a90d8'],
    chakra: ['#ffffff', '#7fe3ff', '#2d7bff', '#7fd8ff'],
    chakraR: ['#fff0f0', '#ff8aa0', '#d01848', '#ff7090'],
    chakraP: ['#fff0ff', '#d78bff', '#7a2ad8', '#c890ff'],
    chakraG: ['#f6ffe8', '#b8f060', '#3c9a2a', '#a8e060'],
    dark: ['#d8c0ff', '#6a2aa8', '#14061f', '#a060e0'],
    holy: ['#ffffff', '#ffe27a', '#ff9a2a', '#ffe27a'],
    steel: ['#ffffff', '#cfd8e8', '#6b7894', '#dbe4f4'],
    wood: ['#eaffd0', '#7cc65a', '#3a7a2a', '#8fd070'],
    bug: ['#e0e0c0', '#6a7a3a', '#20280c', '#9aaa50']
  };

  function mul(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function env(t) { // birth(0-.18) peak(.18-.62) dissipate
    if (t < .18) { var u = t / .18; return 1 - (1 - u) * (1 - u); }
    if (t < .62) return 1;
    var d = (t - .62) / .38; return clamp(1 - d * d, 0, 1);
  }
  function glow(c, x, y, r, col, a) {
    if (a <= 0.01 || r < 1) return;
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function rgba(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }

  // ---------- particle pool ----------
  var parts = []; for (var i = 0; i < MAX_PART; i++) parts.push({ on: 0 });
  var pIdx = 0;
  function emit(x, y, vx, vy, life, size, col, kind, grav, add) {
    var p = parts[pIdx]; pIdx = (pIdx + 1) % MAX_PART;
    p.on = 1; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.max = life; p.size = size; p.col = col; p.kind = kind || 0; p.grav = grav || 0; p.add = add !== false; p.rot = Math.random() * TAU;
  }
  function updateParts() {
    for (var i = 0; i < MAX_PART; i++) { var p = parts[i]; if (!p.on) continue; p.x += p.vx; p.y += p.vy; p.vy += p.grav; p.vx *= .97; p.rot += .15; if (--p.life <= 0) p.on = 0; }
  }
  function drawParts(c) {
    for (var i = 0; i < MAX_PART; i++) {
      var p = parts[i]; if (!p.on) continue;
      var k = p.life / p.max, a = k < .5 ? k * 2 : 1; c.globalAlpha = a;
      c.globalCompositeOperation = p.add ? 'lighter' : 'source-over'; c.fillStyle = c.strokeStyle = p.col;
      var s = p.size * (p.kind === 2 ? k : .6 + .4 * k);
      if (p.kind === 1) { // streak
        c.lineWidth = Math.max(1, s * .5); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 3, p.y - p.vy * 3); c.stroke();
      } else if (p.kind === 3) { // shard
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.beginPath(); c.moveTo(s, 0); c.lineTo(-s * .6, s * .5); c.lineTo(-s * .3, -s * .7); c.fill(); c.restore();
      } else { c.beginPath(); c.arc(p.x, p.y, s, 0, TAU); c.fill(); }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  // ---------- element decor: orbiting/rising elemental texture around radius r ----------
  function decor(c, el, r, age, rnd, E, n) {
    var P = PAL[el] || PAL.chakra; n = n || 7;
    for (var i = 0; i < n; i++) {
      var a0 = rnd() * TAU, sp = .06 + rnd() * .08, rr = r * (.35 + rnd() * .75), ang = a0 + age * sp * (i % 2 ? -1 : 1), s = r * (.12 + rnd() * .16);
      var x = Math.cos(ang) * rr, y = Math.sin(ang) * rr * .85;
      c.globalAlpha = E * (.55 + .4 * Math.sin(age * .3 + i));
      switch (el) {
        case 'fire': case 'lava': case 'holy':
          c.fillStyle = P[i % 2 ? 1 : 2]; c.beginPath(); c.moveTo(x, y - s * 1.8 - Math.sin(age * .5 + i) * s * .5); c.quadraticCurveTo(x + s, y, x, y + s * .6); c.quadraticCurveTo(x - s, y, x, y - s * 1.8); c.fill(); break;
        case 'water':
          c.strokeStyle = P[i % 2 ? 0 : 1]; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, s * 1.6, s * .6, ang, 0, TAU); c.stroke();
          c.fillStyle = P[0]; c.beginPath(); c.arc(x * 1.1, y - s, s * .3, 0, TAU); c.fill(); break;
        case 'wind': case 'wood':
          c.strokeStyle = P[i % 2]; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, rr, ang, ang + .9); c.stroke(); break;
        case 'lightning':
          c.strokeStyle = P[i % 2 ? 0 : 1]; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0);
          var bx = 0, by = 0, ba = rnd() * TAU + Math.floor(age / 3) * 1.7 + i; for (var k = 0; k < 4; k++) { bx += Math.cos(ba) * r * .3; by += Math.sin(ba) * r * .3; ba += (rnd() - .5) * 1.6; c.lineTo(bx, by); } c.stroke(); break;
        case 'earth': case 'sand': case 'bug':
          c.fillStyle = P[i % 3]; c.save(); c.translate(x, y); c.rotate(ang * 2); c.beginPath(); c.moveTo(s, 0); c.lineTo(s * .2, s * .9); c.lineTo(-s, s * .3); c.lineTo(-s * .5, -s * .8); c.closePath(); c.fill(); c.restore(); break;
        case 'ink': case 'dark':
          c.fillStyle = P[2]; c.beginPath(); c.arc(x, y, s * 1.1, 0, TAU); c.fill(); c.strokeStyle = P[1]; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x * .5, y * 1.4, 0, 0); c.stroke(); break;
        default: // chakra variants: spiral swirl
          c.strokeStyle = P[i % 2]; c.lineWidth = 2; c.beginPath();
          for (var q = 0; q < 10; q++) { var aa = ang + q * .22, rq = rr * (1 - q * .05); c.lineTo(Math.cos(aa) * rq, Math.sin(aa) * rq); } c.stroke();
      }
    }
  }

  // ---------- v13.2 Wave 1/2 HD part resolver (CHAR_VFX_HD -> SIGNATURE_HD -> fallback) ----------
  function tryCharVfxKey(cid, kind) {
    if (!cid || !kind || !CHAR_VFX_HD) return null;
    var flat = CHAR_VFX_HD[cid + ':' + kind];
    if (flat) return flat;
    var byChar = CHAR_VFX_HD[cid];
    if (byChar && typeof byChar === 'object' && byChar[kind]) return byChar[kind];
    return null;
  }
  function lookupCharVfxHd(charId, kind, fOwner) {
    if (!kind || !CHAR_VFX_HD) return null;
    var hit = null;
    // 1) If owner is currently awakened, prefer awakened sprite form & baseId* first
    if (fOwner && fOwner.awakened) {
      var fDef = fOwner.def || {};
      if (fDef.awakenSpriteId && (hit = tryCharVfxKey(fDef.awakenSpriteId, kind))) return hit;
      if (fDef.id && (hit = tryCharVfxKey(fDef.id + '*', kind))) return hit;
      if (charId && charId.slice(-1) !== '*' && (hit = tryCharVfxKey(charId + '*', kind))) return hit;
    }
    // 2) Direct charId match
    if (charId && (hit = tryCharVfxKey(charId, kind))) return hit;
    // 3) Owner fighter form / base id match
    if (fOwner) {
      var fid = fighterFormId(fOwner);
      if (fid && fid !== charId && (hit = tryCharVfxKey(fid, kind))) return hit;
      if (fOwner.def && fOwner.def.id && fOwner.def.id !== charId && (hit = tryCharVfxKey(fOwner.def.id, kind))) return hit;
    }
    // 4) Cross-form fallback: baseId -> baseId* (handles awakened-only moves carrying base p.charId) or baseId* -> baseId
    if (charId) {
      if (charId.slice(-1) === '*') {
        if ((hit = tryCharVfxKey(charId.slice(0, -1), kind))) return hit;
      } else {
        if ((hit = tryCharVfxKey(charId + '*', kind))) return hit;
      }
    }
    return null;
  }
  function resolveHdPart(d, o, fallbackName) {
    var kind = (o && o.kind) || (d && d.kind) || '';
    var charId = (o && o.charId) || '';
    if (o && o.hdPart) return o.hdPart;
    var charHit = lookupCharVfxHd(charId, kind, o && o.fOwner);
    if (charHit) return charHit;
    if (kind && SIGNATURE_HD && SIGNATURE_HD[kind]) return SIGNATURE_HD[kind];
    if (d && d.hd) return d.hd;
    return fallbackName || null;
  }

  // ---------- v13.2 Elemental Physics Engine Helpers (zero fan-spinning!) ----------
  // Horizontal wave slicing: vertical strips oscillating with traveling wave sin(x - t)
  function drawHdWaveSlicesH(c, im, x, y, w, h, slices, ampY, freq, phase, alpha, comp, swellAmp) {
    if (!im) return false;
    var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    if (!iw || !ih || w <= 1 || h <= 1) return false;
    var n = slices || 8;
    var sw = iw / n, dw = w / n;
    var x0 = x - w * .5, y0 = y - h * .5;
    c.save();
    if (comp) c.globalCompositeOperation = comp;
    c.globalAlpha = clamp(alpha === undefined ? 1 : alpha, 0, 1);
    c.imageSmoothingEnabled = true;
    if (c.imageSmoothingQuality) c.imageSmoothingQuality = 'high';
    for (var i = 0; i < n; i++) {
      var u = (i + .5) / n;
      var ph = u * freq - phase;
      var dy = Math.sin(ph) * ampY;
      var sy = 1 + (swellAmp || 0) * Math.sin(ph + .7);
      var sh = h * sy;
      c.drawImage(im, i * sw, 0, sw, ih, x0 + i * dw - .45, y0 + dy - (sh - h) * .5, dw + .9, sh);
    }
    c.restore();
    return true;
  }
  // Vertical wave slicing: horizontal strips rippling upward for rising flames / Amaterasu / geysers
  function drawHdWaveSlicesV(c, im, x, y, w, h, slices, ampX, freq, phase, alpha, comp, stretchAmp) {
    if (!im) return false;
    var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    if (!iw || !ih || w <= 1 || h <= 1) return false;
    var n = slices || 8;
    var sh = ih / n, dh = h / n;
    var x0 = x - w * .5, y0 = y - h * .5;
    c.save();
    if (comp) c.globalCompositeOperation = comp;
    c.globalAlpha = clamp(alpha === undefined ? 1 : alpha, 0, 1);
    c.imageSmoothingEnabled = true;
    if (c.imageSmoothingQuality) c.imageSmoothingQuality = 'high';
    for (var i = 0; i < n; i++) {
      var u = 1 - (i + .5) / n; // 0 at base, 1 at top tip
      var ph = u * freq - phase;
      var tipWeight = .30 + .70 * u;
      var dx = Math.sin(ph) * ampX * tipWeight;
      var sx = 1 + (stretchAmp || 0) * Math.sin(ph + 1.1) * tipWeight;
      var sw2 = w * sx;
      c.drawImage(im, 0, i * sh, iw, sh, x0 + dx - (sw2 - w) * .5, y0 + i * dh - .45, sw2, dh + .9);
    }
    c.restore();
    return true;
  }
  // Jagged branching lightning bolt (main trunk + 2-3 irregular forks, redrawn every 2 frames)
  function drawJaggedBolt(c, x0, y0, x1, y1, segs, amp, rnd, P, branches, widthScale, alpha) {
    var dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 2) return;
    var nx = -dy / len, ny = dx / len;
    var pts = [[x0, y0]];
    for (var i = 1; i < segs; i++) {
      var u = i / segs;
      var envMid = Math.sin(u * Math.PI);
      var off = (rnd() - .5) * 2 * amp * (.35 + .65 * envMid);
      pts.push([x0 + dx * u + nx * off, y0 + dy * u + ny * off]);
    }
    pts.push([x1, y1]);
    var subForks = [];
    var nb = branches || 0;
    for (var b = 0; b < nb; b++) {
      var idx = 1 + Math.floor(rnd() * Math.max(1, segs - 2));
      var sp = pts[idx];
      var baseAng = Math.atan2(dy, dx) + (rnd() > .5 ? 1 : -1) * (.42 + rnd() * .68);
      var flen = len * (.26 + rnd() * .26);
      var fpts = [[sp[0], sp[1]]];
      var fx = sp[0], fy = sp[1], fa = baseAng;
      for (var k = 0; k < 3; k++) {
        fx += Math.cos(fa) * (flen / 3);
        fy += Math.sin(fa) * (flen / 3);
        fa += (rnd() - .5) * 1.05;
        fpts.push([fx, fy]);
      }
      subForks.push(fpts);
    }
    var ws = widthScale || 1;
    var a = alpha === undefined ? 1 : alpha;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // Pass 1: electric outer glow
    c.strokeStyle = P[2] || '#6f7dff';
    c.lineWidth = 4.2 * ws;
    c.globalAlpha = a * .65;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.stroke();
    c.lineWidth = 2.6 * ws;
    c.globalAlpha = a * .52;
    for (b = 0; b < subForks.length; b++) {
      var fp = subForks[b];
      c.beginPath(); c.moveTo(fp[0][0], fp[0][1]);
      for (k = 1; k < fp.length; k++) c.lineTo(fp[k][0], fp[k][1]);
      c.stroke();
    }
    // Pass 2: pure white razor-crisp hot core filament
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.65 * ws;
    c.globalAlpha = a * .98;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.stroke();
    c.lineWidth = 1.05 * ws;
    c.globalAlpha = a * .88;
    for (b = 0; b < subForks.length; b++) {
      var fp2 = subForks[b];
      c.beginPath(); c.moveTo(fp2[0][0], fp2[0][1]);
      for (k = 1; k < fp2.length; k++) c.lineTo(fp2[k][0], fp2[k][1]);
      c.stroke();
    }
    c.restore();
  }

  // Classify elemental physics profile by hdName, kind, and d.el (Wave 2 all 437 custom-part safe)
  function classifyPhysics(d, o, hdName) {
    var k = (o && o.kind) || (d && d.kind) || '';
    var hn = hdName || '';
    if (/amaterasu|kagutsuchi|black_flame/i.test(hn) || /amaterasu|kagutsuchi|adultFlameSword/i.test(k)) return 'amaterasu';
    if (/rasen.*shuriken/i.test(hn) || /rasen.*shuriken|sixPathsUltraShuriken|hokageAirRasenshuriken/i.test(k)) return 'rasenshuriken';
    if (/bijuudama|tso_orb|truth_orb|truth_seeker|tenseigan_orb/i.test(hn) || /bijuudama|truthSeeker|expansiveTruth|juubitoTruth|tenseiganOrb|sixTailsOrb|vermilionRasengan/i.test(k)) return 'bijuudama';
    if (/rasengan|rasen_swirl|rasen_dome|rasen_orb|rasen_thrust/i.test(hn) || (/rasen/i.test(k) && d && d.shape !== 'beam' && d.shape !== 'burst')) return 'rasengan';
    if (/lightning|kirin|wolf_lightning|chidori|raikiri|thunder|onyx_bolt|raiju/i.test(hn) || (d && d.el === 'lightning') || /chidori|raikiri|kirin|lightning|indras?Bow|indras?Arrow|borutoStream|guillotineDrop/i.test(k)) return 'lightning';
    if ((/water|shark|dragon_water|hydro|torrent/i.test(hn) || (d && d.el === 'water')) && !/ice|haku/i.test(hn) && !/ice|haku/i.test(k)) return 'water';
    if ((d && (d.el === 'fire' || d.el === 'lava')) || /fire|flame|lava|blaze|burn|solar_flare|mushroom_blast|mushroom_cloud|explos|dragon_crimson|night_dragon|peacock/i.test(hn)) return 'fire';
    return 'generic';
  }

  // 1) FIRE / LAVA / AMATERASU PHYSICS — ZERO rigid fan rotation!
  // Multi-layer axial/vertical wave distortion + high/low flicker + dynamic trailing tongues + embers/black ash
  function drawFlamePhysics(c, hdName, x, y, w, h, o, P, opts) {
    opts = opts || {};
    var age = o.age || 0, E = o.E === undefined ? 1 : o.E, seed = o.seed || 17;
    var isAma = !!opts.isAmaterasu, isLava = !!opts.isLava, vertical = !!opts.vertical || isAma;
    var hasTail = opts.hasTail !== false && !vertical;
    var flick = .84 + .10 * Math.sin(age * .78 + seed) + .06 * Math.sin(age * 1.91 + seed * .37);
    var sx = 1 + .11 * Math.sin(age * .56 + seed * .1) + .05 * Math.cos(age * 1.27);
    var sy = 1 + .09 * Math.cos(age * .69 + .8) - .04 * Math.sin(age * 1.43);
    var im = hdName ? hdImg(hdName) : null;
    var drawW = w * sx, drawH = h * sy;

    // A) Dynamic trailing flame tail (tapered ghost wave-slices + flickering procedural tongues)
    if (hasTail) {
      var tailLen = w * (opts.tailMult || 1.35);
      // Soft heat-trail gradient cone behind core
      c.save();
      c.globalCompositeOperation = isAma ? 'source-over' : 'lighter';
      c.globalAlpha = E * .52 * flick;
      var tg = c.createLinearGradient(x - tailLen, y, x + w * .15, y);
      tg.addColorStop(0, 'rgba(0,0,0,0)');
      tg.addColorStop(.55, isAma ? 'rgba(124,58,237,0.45)' : P[2]);
      tg.addColorStop(1, isAma ? 'rgba(15,8,28,0.85)' : P[1]);
      c.fillStyle = tg;
      var tipWave = Math.sin(age * .62) * h * .14;
      c.beginPath();
      c.moveTo(x + w * .08, y - h * .40);
      c.quadraticCurveTo(x - tailLen * .55, y - h * .34 + tipWave * .6, x - tailLen, y + tipWave);
      c.quadraticCurveTo(x - tailLen * .55, y + h * .34 + tipWave * .6, x + w * .08, y + h * .40);
      c.closePath();
      c.fill();
      // 3 flickering dynamic flame tongues licking backward
      for (var tq = 0; tq < 3; tq++) {
        var ty0 = (tq - 1) * h * .24;
        var tLen = tailLen * (.62 + .34 * Math.sin(age * .72 + tq * 2.1));
        var tWob = Math.sin(age * .85 + tq * 1.7) * h * .13;
        c.globalAlpha = E * (.48 + .22 * Math.sin(age * .9 + tq)) * flick;
        c.fillStyle = tq === 1 ? P[0] : (tq === 0 ? P[1] : P[2]);
        c.beginPath();
        c.moveTo(x, y + ty0 - h * .13);
        c.quadraticCurveTo(x - tLen * .5, y + ty0 + tWob - h * .09, x - tLen, y + ty0 + tWob * 1.3);
        c.quadraticCurveTo(x - tLen * .5, y + ty0 + tWob + h * .09, x, y + ty0 + h * .13);
        c.closePath();
        c.fill();
      }
      c.restore();
      // Multi-layer tapering sprite afterimages (NO rotation!)
      if (im) {
        var tailAlphas = [.14, .28, .46];
        for (var ti = 3; ti >= 1; ti--) {
          var tf = 1 - ti * .11;
          var tw = drawW * (1 + ti * .14) * tf;
          var th = drawH * (1 - ti * .15);
          var tyOff = Math.sin(age * .64 - ti * 1.15) * h * .07;
          drawHdWaveSlicesH(c, im, x - ti * w * .26, y + tyOff, tw, th, 6, h * .05, 4.6, age * .52 - ti * .9, E * tailAlphas[3 - ti] * flick, 'source-over', .10);
        }
      }
    }

    // B) Main flame body (zero rotation — wave-sliced distortion!)
    if (im) {
      if (isAma) {
        // Amaterasu: vivid violet outer rim halo + rising pitch-black rippling flame tongues
        drawHdWaveSlicesV(c, im, x, y - h * .02, drawW * 1.12, drawH * 1.10, 8, w * .095, 5.4, age * .44, E * .52 * flick, 'lighter', .13);
        drawHdWaveSlicesV(c, im, x, y, drawW, drawH, 8, w * .085, 5.4, age * .44, E * .98, 'source-over', .11);
      } else if (vertical) {
        drawHdWaveSlicesV(c, im, x, y, drawW, drawH, 8, w * .08, 5.2, age * .46, E * .97, 'source-over', .12);
        drawHdWaveSlicesV(c, im, x, y - h * .03, drawW * .90, drawH * .94, 6, w * .09, 5.6, age * .58 + .7, E * .38 * flick, 'lighter', .14);
      } else {
        drawHdWaveSlicesH(c, im, x, y, drawW, drawH, 8, h * .065, 5.4, age * .52, E * .98, 'source-over', .13);
        drawHdWaveSlicesH(c, im, x + w * .04, y, drawW * .92, drawH * .88, 6, h * .075, 6.0, age * .66 + .6, E * .36 * flick, 'lighter', .12);
      }
    } else {
      // Procedural flame fallback (layered flickering tongues, zero disc spin)
      c.save();
      c.globalCompositeOperation = isAma ? 'source-over' : 'lighter';
      for (var fl = 0; fl < 5; fl++) {
        var fx = x + (fl - 2) * w * .15;
        var fScale = 1 - Math.abs(fl - 2) * .18;
        var fLen = (vertical ? h : w) * (.55 + .22 * Math.sin(age * .65 + fl * 1.4)) * fScale;
        var fWob = Math.sin(age * .78 + fl * 1.9) * (vertical ? w : h) * .12;
        c.globalAlpha = E * (.82 * flick);
        c.fillStyle = isAma ? '#090512' : (fl === 2 ? P[0] : (fl % 2 ? P[1] : P[2]));
        c.strokeStyle = isAma ? '#a855f7' : P[0];
        c.lineWidth = isAma ? 2.4 : 1.2;
        c.beginPath();
        if (vertical) {
          c.moveTo(fx - w * .22 * fScale, y + h * .35);
          c.quadraticCurveTo(fx - w * .24 * fScale + fWob, y, fx + fWob * 1.3, y - fLen);
          c.quadraticCurveTo(fx + w * .24 * fScale + fWob, y, fx + w * .22 * fScale, y + h * .35);
        } else {
          var fy = y + (fl - 2) * h * .14;
          c.moveTo(x + w * .38, fy);
          c.quadraticCurveTo(x, fy - h * .28 * fScale + fWob, x - fLen, fy + fWob * 1.2);
          c.quadraticCurveTo(x, fy + h * .28 * fScale + fWob, x + w * .38, fy);
        }
        c.closePath(); c.fill();
        if (isAma) c.stroke();
      }
      c.restore();
    }

    // C) Amaterasu rising pitch-black violet-rimmed inexorable tongues overlay
    if (isAma) {
      c.save();
      c.globalCompositeOperation = 'source-over';
      for (var am = 0; am < 4; am++) {
        var ax = x + (am - 1.5) * w * .24 + Math.sin(age * .45 + am * 2.2) * w * .05;
        var ah = h * (.36 + .20 * Math.sin(age * .68 + am * 1.7));
        var aw = w * .12;
        var aTip = Math.sin(age * .75 + am * 2.5) * w * .10;
        c.globalAlpha = E * .92;
        c.fillStyle = '#080410';
        c.strokeStyle = am % 2 ? '#c084fc' : '#9333ea';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(ax - aw, y + h * .12);
        c.quadraticCurveTo(ax - aw * .9 + aTip * .5, y - ah * .5, ax + aTip, y - ah - h * .18);
        c.quadraticCurveTo(ax + aw * .9 + aTip * .5, y - ah * .5, ax + aw, y + h * .12);
        c.closePath();
        c.fill(); c.stroke();
      }
      c.restore();
    }

    // D) Continuous trailing embers / Amaterasu black cinders
    var rate = opts.emitRate || 2;
    if (o.wx !== undefined && age % rate === 0) {
      var dDir = o.dir || 1;
      if (isAma) {
        emit(o.wx + (Math.random() - .5) * w * .65, o.wy + (Math.random() - .5) * h * .4, -dDir * (.6 + Math.random() * 1.5), -1.3 - Math.random() * 2.0, 22 + Math.random() * 14, 2.2 + Math.random() * 2.5, '#0c0616', 3, -.02, false);
        emit(o.wx + (Math.random() - .5) * w * .55, o.wy + (Math.random() - .5) * h * .35, -dDir * (.8 + Math.random() * 1.6), -1.5 - Math.random() * 1.8, 16 + Math.random() * 10, 1.8 + Math.random() * 1.6, '#c084fc', 2, -.03, true);
      } else {
        var ec = Math.random() > .45 ? P[0] : (Math.random() > .5 ? P[1] : P[2]);
        emit(o.wx - dDir * w * .25 + (Math.random() - .5) * w * .35, o.wy + (Math.random() - .5) * h * .55, -dDir * (2.2 + Math.random() * 3.4), (isLava ? .3 : -.6) - Math.random() * 1.6, 18 + Math.random() * 14, 1.8 + Math.random() * 2.6, ec, 2, isLava ? .08 : -.03, true);
      }
    }
  }

  // 2) RASENGAN / RASENSHURIKEN PHYSICS
  // Counter-rotating multi-layer vortex + tangential airflow arcs + high-freq core pulse + 4 razor wind blades
  function drawRasenganPhysics(c, hdName, x, y, r, o, P, isShuriken) {
    var age = o.age || 0, E = o.E === undefined ? 1 : o.E;
    var pulse = .94 + .075 * Math.sin(age * .88) + .035 * Math.cos(age * 1.73);
    var rr = r * pulse;
    var sz = rr * (isShuriken ? 2.75 : 2.55);
    var im = hdName ? hdImg(hdName) : null;

    c.save();
    c.translate(x, y);

    // Outer ambient chakra glow
    glow(c, 0, 0, rr * (isShuriken ? 2.45 : 2.05), P[2], .48 * E);
    glow(c, 0, 0, rr * 1.35, P[1], .72 * E);

    // Rasenshuriken: 4 high-speed stretched wind-cutting light blades + screaming wind ring
    if (isShuriken) {
      var bladeRot = age * .56;
      var bladeLen = rr * (2.15 + .16 * Math.sin(age * .95));
      var bladeW = rr * .46;
      c.save();
      c.globalCompositeOperation = 'lighter';
      // Screaming outer wind-shear ring
      var ringR = rr * (1.52 + .12 * Math.sin(age * 1.15));
      c.strokeStyle = P[1]; c.lineWidth = Math.max(1.8, rr * .07); c.globalAlpha = E * .62;
      c.beginPath(); c.arc(0, 0, ringR, 0, TAU); c.stroke();
      for (var sr = 0; sr < 4; sr++) {
        var sa = -age * .44 + sr * TAU * .25;
        c.strokeStyle = P[0]; c.lineWidth = Math.max(1.5, rr * .055); c.globalAlpha = E * .75;
        c.beginPath(); c.arc(0, 0, ringR * 1.12, sa, sa + .95); c.stroke();
      }
      // 4 razor blades with motion smear echoes
      for (var b = 0; b < 4; b++) {
        var ba = bladeRot + b * (TAU * .25);
        for (var sm = 2; sm >= 0; sm--) {
          c.save();
          c.rotate(ba - sm * .19);
          c.globalAlpha = E * (sm === 0 ? .92 : (sm === 1 ? .36 : .16));
          c.fillStyle = sm === 0 ? P[0] : P[1];
          c.beginPath();
          c.moveTo(rr * .28, -bladeW * .16);
          c.quadraticCurveTo(bladeLen * .58, -bladeW * .62, bladeLen, -bladeW * .04);
          c.quadraticCurveTo(bladeLen * .55, bladeW * .24, rr * .28, bladeW * .14);
          c.closePath();
          c.fill();
          if (sm === 0) {
            c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1.4, rr * .045); c.globalAlpha = E * .96;
            c.beginPath();
            c.moveTo(rr * .35, -bladeW * .14);
            c.quadraticCurveTo(bladeLen * .60, -bladeW * .58, bladeLen, -bladeW * .04);
            c.stroke();
          }
          c.restore();
        }
      }
      c.restore();
    }

    // Multi-layer counter-rotating chakra vortex shells
    if (im) {
      // Layer 1: outer semi-transparent tangential wind shell (forward fast)
      drawHdSprite(c, hdName, 0, 0, sz * 1.22, sz * 1.14, age * .34, E * .38, 'lighter');
      // Layer 2: crisp main vortex body (forward)
      drawHdSprite(c, hdName, 0, 0, sz, sz, age * (isShuriken ? .48 : .28), E * .96, 'source-over');
      // Layer 3: high-frequency dense inner core (HIGH-SPEED REVERSE rotation!)
      drawHdSprite(c, hdName, 0, 0, sz * .66, sz * .66, -age * .68, E * .74, 'lighter');
    } else {
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = E * .92;
      c.strokeStyle = '#10182a'; c.lineWidth = Math.max(2, rr * .11);
      c.fillStyle = P[1];
      c.beginPath(); c.arc(0, 0, rr * .92, 0, TAU); c.fill(); c.stroke();
      c.globalCompositeOperation = 'lighter';
      for (var cs = 0; cs < 3; cs++) {
        var dirS = cs % 2 ? -1 : 1;
        var aS = age * (.32 + cs * .18) * dirS + cs * 2.1;
        c.strokeStyle = cs === 2 ? '#ffffff' : P[cs % 2];
        c.lineWidth = Math.max(1.6, rr * (.10 - cs * .02));
        c.globalAlpha = E * .88;
        c.beginPath(); c.arc(0, 0, rr * (.82 - cs * .20), aS, aS + 3.4); c.stroke();
      }
    }

    // Dynamic stretching tangential airflow arcs wrapping the sphere
    c.save();
    c.globalCompositeOperation = 'lighter';
    var nArcs = isShuriken ? 6 : 5;
    for (var ai = 0; ai < nArcs; ai++) {
      var aDir = (ai % 2 === 0) ? 1 : -1;
      var tilt = age * (.16 + ai * .04) * aDir + ai * 1.15;
      var arx = rr * (1.02 + (ai % 3) * .16);
      var ary = rr * (.38 + .16 * Math.sin(age * .42 + ai * 1.3));
      var arcStart = age * (.42 + ai * .07) * aDir + ai * 1.7;
      c.save();
      c.rotate(tilt);
      c.strokeStyle = ai % 2 === 0 ? P[0] : P[1];
      c.lineWidth = Math.max(1.4, rr * (.075 - (ai % 3) * .014));
      c.lineCap = 'round';
      c.globalAlpha = E * (.62 + .28 * Math.sin(age * .6 + ai));
      c.beginPath();
      c.ellipse(0, 0, arx, ary, 0, arcStart, arcStart + 1.95);
      c.stroke();
      c.restore();
    }
    // White-hot pulsing chakra core
    glow(c, 0, 0, rr * .62, '#ffffff', .82 * E);
    c.fillStyle = '#ffffff'; c.globalAlpha = E * .92;
    c.beginPath(); c.arc(0, 0, rr * .24 * pulse, 0, TAU); c.fill();
    c.restore();

    // Tangential wind/chakra streak particles
    if (o.wx !== undefined && age % 3 === 0) {
      var ta = Math.random() * TAU;
      emit(o.wx + Math.cos(ta) * rr * 1.1, o.wy + Math.sin(ta) * rr * 1.1, -Math.sin(ta) * 3.5 - (o.dir || 1) * 1.4, Math.cos(ta) * 3.5, 14, 1.8 + Math.random() * 1.6, P[0], 1, 0, true);
    }
    c.restore();
  }

  // 3) BIJUUDAMA / TRUTH-SEEKER ORB PHYSICS
  // High-density dark compressed spinning core + inward Yin-Yang convergence + 2-frame discharge arcs + dual-ellipse space warp
  function drawBijuudamaPhysics(c, hdName, x, y, r, o, P, isTSO) {
    var age = o.age || 0, E = o.E === undefined ? 1 : o.E;
    var compPulse = .93 + .08 * Math.sin(age * .62) + .04 * Math.sin(age * 1.48);
    var rr = r * compPulse;
    var sz = rr * 2.68;
    var im = hdName ? hdImg(hdName) : null;
    var snapRnd = mul(((o.seed || 31) ^ (Math.floor(age / 2) * 3571)) >>> 0);
    var rimCol = isTSO ? '#a5b4fc' : (P[3] || '#c084fc');
    var yangCol = isTSO ? '#e2e8f0' : '#ff6b9d';

    c.save();
    c.translate(x, y);

    // Outer dark gravity aura
    glow(c, 0, 0, rr * 2.35, P[3] || '#7c3aed', .46 * E);

    // A) Outer space-distortion ripple rings (dual asynchronous tilted elliptical interference waves)
    c.save();
    for (var wr = 0; wr < 2; wr++) {
      var wAng = wr === 0 ? (age * .11) : (-age * .15 + 1.15);
      var wrx = rr * (wr === 0 ? (1.58 + .12 * Math.sin(age * .34)) : (1.46 + .12 * Math.cos(age * .29)));
      var wry = rr * (wr === 0 ? (.88 + .20 * Math.sin(age * .27)) : (.82 + .22 * Math.cos(age * .23 + .9)));
      c.save();
      c.rotate(wAng);
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = 'rgba(18,6,34,0.68)';
      c.lineWidth = Math.max(2.6, rr * .11);
      c.globalAlpha = E * .65;
      c.beginPath(); c.ellipse(0, 0, wrx, wry, 0, 0, TAU); c.stroke();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = wr === 0 ? rimCol : yangCol;
      c.lineWidth = Math.max(1.4, rr * .05);
      c.globalAlpha = E * .68;
      c.beginPath(); c.ellipse(0, 0, wrx, wry, 0, 0, TAU); c.stroke();
      c.restore();
    }
    c.restore();

    // B) Yin-Yang energy particles spiraling INWARD toward core (high-density compression)
    c.save();
    for (var yi = 0; yi < 10; yi++) {
      var u = 1 - ((age * .078 + yi * .10) % 1); // 1 (outer) -> 0 (core)
      var dist = rr * (.38 + u * 1.85);
      var ang = yi * (TAU / 10) + (1 - u) * 2.5 + age * .07;
      var px = Math.cos(ang) * dist, py = Math.sin(ang) * dist;
      var px2 = Math.cos(ang - .16) * (dist + rr * .32), py2 = Math.sin(ang - .16) * (dist + rr * .32);
      var isYang = (yi % 2 === 1);
      c.globalCompositeOperation = isYang ? 'lighter' : 'source-over';
      c.strokeStyle = isYang ? yangCol : '#130722';
      c.lineWidth = Math.max(1.8, rr * .085 * (.45 + .55 * u));
      c.lineCap = 'round';
      c.globalAlpha = E * Math.sin(u * Math.PI) * .92;
      c.beginPath(); c.moveTo(px2, py2); c.lineTo(px, py); c.stroke();
      c.fillStyle = isYang ? '#ffffff' : rimCol;
      c.beginPath(); c.arc(px, py, Math.max(1.5, rr * .065 * u), 0, TAU); c.fill();
    }
    c.restore();

    // C) High-density dark violet-black / pitch-black compressed rotating core
    if (im) {
      drawHdSprite(c, hdName, 0, 0, sz, sz, age * .30, E * .98, 'source-over');
      // Dense counter-spinning inner compression core (stays dark, not washed out)
      drawHdSprite(c, hdName, 0, 0, sz * .72, sz * .72, -age * .50, E * .62, 'source-over');
      // Thin luminous singularity rim
      drawHdSprite(c, hdName, 0, 0, sz * 1.07, sz * 1.07, -age * .22, E * .24, 'lighter');
    } else {
      c.save();
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = E * .96;
      c.fillStyle = '#090512';
      c.strokeStyle = rimCol;
      c.lineWidth = Math.max(2.4, rr * .13);
      c.beginPath(); c.arc(0, 0, rr * .92, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = yangCol; c.lineWidth = Math.max(1.5, rr * .06);
      c.beginPath(); c.arc(0, 0, rr * .66, age * .22, age * .22 + 2.2); c.stroke();
      c.restore();
    }

    // D) Irregular high-frequency crackling discharge lightning arcs (redrawn every 2 frames)
    var arcPal = ['#ffffff', yangCol, rimCol];
    for (var da = 0; da < 4; da++) {
      var a1 = snapRnd() * TAU;
      var a2 = a1 + .9 + snapRnd() * 1.4;
      var r1 = rr * (.42 + snapRnd() * .48);
      var r2 = rr * (1.22 + snapRnd() * .55);
      drawJaggedBolt(c, Math.cos(a1) * r1, Math.sin(a1) * r1, Math.cos(a2) * r2, Math.sin(a2) * r2, 4, rr * .26, snapRnd, arcPal, 1, Math.max(.65, rr / 36), E * .92);
    }

    if (o.wx !== undefined && age % 3 === 0) {
      var ea = Math.random() * TAU;
      emit(o.wx + Math.cos(ea) * rr * 1.6, o.wy + Math.sin(ea) * rr * 1.6, -Math.cos(ea) * 2.8, -Math.sin(ea) * 2.8, 15, 2.2, Math.random() > .5 ? rimCol : '#130722', 0, 0, Math.random() > .4);
    }
    c.restore();
  }

  // 4) WATER / WAVE / WATER DRAGON / SHARK PHYSICS
  // Multi-slice sinusoidal wave-crest deformation sin(x - t) + curling white foam + sliding caustic highlights + mist & droplets
  function drawWaterPhysics(c, hdName, x, y, w, h, o, P, mode) {
    var age = o.age || 0, E = o.E === undefined ? 1 : o.E;
    var im = hdName ? hdImg(hdName) : null;
    var isCol = (mode === 'column');
    var isBeast = (mode === 'beast');
    var phase = age * (isBeast ? .46 : .40);

    // A) Trailing water mist wake behind torrent/dragon/wave
    c.save();
    c.globalCompositeOperation = 'source-over';
    for (var ms = 0; ms < 3; ms++) {
      var mx = isCol ? (x + (ms - 1) * w * .28) : (x - w * (.28 + ms * .20));
      var my = isCol ? (y + h * .34 - ms * 6) : (y + h * (.12 - ms * .04) + Math.sin(age * .3 + ms) * 5);
      var mr = Math.min(w, h) * (.28 + ms * .07);
      var mg = c.createRadialGradient(mx, my, 0, mx, my, mr);
      mg.addColorStop(0, 'rgba(210,245,255,0.34)');
      mg.addColorStop(1, 'rgba(88,200,255,0)');
      c.globalAlpha = E * (.68 - ms * .16);
      c.fillStyle = mg;
      c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill();
    }
    c.restore();

    // B) Multi-slice sinusoidal wave body (NO stiff single-image translation!)
    if (im) {
      if (isCol) {
        drawHdWaveSlicesV(c, im, x, y, w, h, 9, w * .08, 5.2, phase, E * .96, 'source-over', .12);
      } else {
        // Trailing wave ghost echo
        drawHdWaveSlicesH(c, im, x - w * .24, y + h * .04, w * .92, h * .88, 7, h * .09, 5.0, phase - 1.0, E * .32, 'source-over', .12);
        // Primary undulating wave/dragon/shark body
        drawHdWaveSlicesH(c, im, x, y, w, h, 9, h * (mode === 'wave' ? .11 : .085), 5.6, phase, E * .98, 'source-over', .16);
      }
    } else {
      // Procedural rolling sinusoidal water crest fallback
      c.save();
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = E * .92;
      var wg = c.createLinearGradient(x, y - h * .5, x, y + h * .5);
      wg.addColorStop(0, P[0]); wg.addColorStop(.45, P[1]); wg.addColorStop(1, P[2]);
      c.fillStyle = wg;
      c.beginPath();
      c.moveTo(x - w * .5, y + h * .45);
      for (var wi = 0; wi <= 10; wi++) {
        var wu = wi / 10;
        var wx2 = x - w * .5 + wu * w;
        var wy2 = y - h * (.12 + .36 * Math.sin(wu * Math.PI)) + Math.sin(wu * 5.6 - phase) * h * .14;
        c.lineTo(wx2, wy2);
      }
      c.lineTo(x + w * .5, y + h * .45);
      c.closePath();
      c.fill();
      c.restore();
    }

    // C) High-speed sliding water caustic highlight bands along flow direction
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    for (var ca = 0; ca < 4; ca++) {
      var slideU = ((age * .095 + ca * .25) % 1);
      if (isCol) {
        var cy2 = y + h * .45 - slideU * h * .9;
        var cx2 = x + (ca - 1.5) * w * .20 + Math.sin(slideU * 5 - phase) * w * .08;
        c.strokeStyle = ca % 2 ? '#ffffff' : P[0];
        c.lineWidth = Math.max(1.8, w * .04);
        c.globalAlpha = E * Math.sin(slideU * Math.PI) * .72;
        c.beginPath(); c.moveTo(cx2, cy2 + h * .12); c.lineTo(cx2, cy2 - h * .12); c.stroke();
      } else {
        var cx3 = x - w * .42 + slideU * w * .84;
        var cy3 = y + (ca - 1.5) * h * .17 + Math.sin(slideU * 5.6 - phase) * h * .09;
        var bandLen = w * (.18 + .08 * (ca % 2));
        c.strokeStyle = ca % 2 ? '#ffffff' : P[0];
        c.lineWidth = Math.max(2, h * .045);
        c.globalAlpha = E * Math.sin(slideU * Math.PI) * .78;
        c.beginPath();
        c.moveTo(cx3 - bandLen * .5, cy3 + h * .03);
        c.quadraticCurveTo(cx3, cy3 - h * .05, cx3 + bandLen * .5, cy3 + h * .02);
        c.stroke();
      }
    }

    // D) Leading curling white foam crest & bubbles
    c.globalCompositeOperation = 'source-over';
    var fx0 = isCol ? x : (x + w * .34);
    var fy0 = isCol ? (y - h * .38) : (y - h * .12 + Math.sin(5.0 - phase) * h * .10);
    var foamR = Math.min(w, h) * .22;
    c.strokeStyle = '#f0fbff';
    c.lineWidth = Math.max(2.2, foamR * .24);
    c.globalAlpha = E * .90;
    c.beginPath();
    c.arc(fx0, fy0, foamR, -2.35 + Math.sin(age * .35) * .25, .45);
    c.stroke();
    c.fillStyle = '#ffffff';
    for (var fb = 0; fb < 5; fb++) {
      var fAng = -2.2 + fb * .62 + Math.sin(age * .4 + fb) * .2;
      var fDist = foamR * (.85 + .35 * Math.sin(age * .5 + fb * 1.4));
      c.globalAlpha = E * (.68 + .25 * Math.sin(age * .6 + fb));
      c.beginPath();
      c.arc(fx0 + Math.cos(fAng) * fDist, fy0 + Math.sin(fAng) * fDist, Math.max(1.8, foamR * (.14 + (fb % 2) * .08)), 0, TAU);
      c.fill();
    }
    c.restore();

    // E) High-speed splashing water spray droplets
    if (o.wx !== undefined && age % 2 === 0) {
      var dDir = o.dir || 1;
      emit(o.wx + dDir * w * .25 + (Math.random() - .5) * w * .35, o.wy - h * .12 + (Math.random() - .5) * h * .3, dDir * (1.8 + Math.random() * 3.4), -2.2 - Math.random() * 2.8, 18 + Math.random() * 10, 2 + Math.random() * 2.4, Math.random() > .4 ? '#e6fbff' : P[1], 0, .20, true);
    }
  }

  // 5) LIGHTNING / CHIDORI / WOLF LIGHTNING / KIRIN PHYSICS
  // ZERO smooth slow rotation! 2-frame jagged forked bolts + micro-strobe + ±2px jitter + electric sparks
  function drawLightningPhysics(c, hdName, x, y, w, h, o, P, mode) {
    var age = o.age || 0, E = o.E === undefined ? 1 : o.E;
    var snap = Math.floor(age / 2);
    var rnd = mul(((o.seed || 73) ^ (snap * 7919)) >>> 0);
    var jx = (rnd() - .5) * 4.2, jy = (rnd() - .5) * 4.2; // crisp ±2px snap jitter
    var strobe = (age % 5 === 0 || age % 7 === 0);
    var im = hdName ? hdImg(hdName) : null;
    var isCol = (mode === 'column');
    var isBeast = (mode === 'beast');
    var ws = clamp(Math.min(w, h) / 72, .65, 1.85);

    // Pure-white micro-strobe flash glow
    if (strobe) {
      glow(c, x + jx, y + jy, Math.max(w, h) * .78, '#ffffff', .62 * E);
    } else {
      glow(c, x + jx, y + jy, Math.max(w, h) * .68, P[2], .44 * E);
    }

    // HD sprite without smooth fan spin
    if (im) {
      var snapRot = (isCol || isBeast) ? ((rnd() - .5) * .07) : ((rnd() - .5) * .52);
      drawHdSprite(c, hdName, x + jx, y + jy, w, h, snapRot, E * .96, 'source-over');
      if (strobe) {
        drawHdSprite(c, hdName, x + jx, y + jy, w * 1.10, h * 1.10, snapRot, E * .58, 'lighter');
      }
    } else if (!isCol && !isBeast) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      glow(c, x + jx, y + jy, Math.min(w, h) * .45, P[1], E * .85);
      c.fillStyle = '#ffffff'; c.globalAlpha = E * (strobe ? 1 : .85);
      c.beginPath(); c.arc(x + jx, y + jy, Math.min(w, h) * .16, 0, TAU); c.fill();
      c.restore();
    }

    // High-frequency jagged branching lightning trunks (redrawn every 2 frames)
    if (isCol) {
      // Kirin / vertical lightning strike: crashing main trunk + 3 violent forks + 2 side arcs
      drawJaggedBolt(c, x + jx, y - h * .56, x + jx * .5, y + h * .48, 8, w * .22, rnd, P, 3, ws * 1.25, E);
      drawJaggedBolt(c, x - w * .18 + jx, y - h * .46, x + w * .12, y + h * .42, 6, w * .18, rnd, P, 2, ws * .8, E * .85);
    } else if (isBeast) {
      // Lightning Hound / Raijuu: surging horizontal lightning spine + 3 forks licking outward
      drawJaggedBolt(c, x - w * .48, y + jy, x + w * .52, y - h * .06 + jy, 7, h * .24, rnd, P, 3, ws * 1.05, E);
      drawJaggedBolt(c, x - w * .28, y - h * .24 + jy, x + w * .44, y + h * .14, 5, h * .18, rnd, P, 2, ws * .75, E * .82);
    } else {
      // Chidori / Lightning Orb / Burst: 3 crackling radial/trailing trunks with 2 branches each
      var rr = Math.min(w, h) * .48;
      for (var lb = 0; lb < 3; lb++) {
        var ba = (lb === 0 ? Math.PI : (lb * TAU / 3)) + (rnd() - .5) * .9;
        var bLen = rr * (1.05 + rnd() * .65);
        drawJaggedBolt(c, x + jx, y + jy, x + Math.cos(ba) * bLen, y + Math.sin(ba) * bLen, 5, rr * .28, rnd, P, 2, ws * .9, E);
      }
    }

    // Crisp scattering electric micro-sparks
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = '#ffffff';
    for (var sp = 0; sp < 6; sp++) {
      var sa = rnd() * TAU;
      var sd = Math.max(w, h) * (.22 + rnd() * .38);
      var spx = x + Math.cos(sa) * sd, spy = y + Math.sin(sa) * sd * (isCol ? 1.2 : .85);
      var ssz = 2 + rnd() * 2.5;
      c.globalAlpha = E * (strobe ? 1 : .82);
      c.beginPath();
      c.moveTo(spx, spy - ssz); c.lineTo(spx + ssz * .6, spy); c.lineTo(spx, spy + ssz); c.lineTo(spx - ssz * .6, spy);
      c.closePath(); c.fill();
    }
    c.restore();

    if (o.wx !== undefined && age % 2 === 0) {
      var ea = Math.random() * TAU, ev = 3.2 + Math.random() * 4.5;
      emit(o.wx + (Math.random() - .5) * w * .4, o.wy + (Math.random() - .5) * h * .4, Math.cos(ea) * ev, Math.sin(ea) * ev, 10 + Math.random() * 8, 2 + Math.random() * 1.5, Math.random() > .4 ? '#ffffff' : P[1], 1, 0, true);
    }
  }

  // ---------- shapes ----------
  var S = {};
  S.orb = function (c, d, o) { // charged sphere / projectile body (v13.2 real elemental physics)
    var baseR = Math.max(11, d.r * o.scale);
    var breathe = .92 + .08 * Math.sin(o.age * .45);
    var r = baseR * breathe * (.58 + .42 * o.E), P = PAL[d.el] || PAL.chakra;
    var isDark = (d.el === 'ink' || d.el === 'dark');
    var hdName = resolveHdPart(d, o, orbHdName(d, o));
    var phys = classifyPhysics(d, o, hdName);

    if (phys === 'amaterasu' || phys === 'fire') {
      var isAma = (phys === 'amaterasu');
      glow(c, 0, 0, r * 2.2, isAma ? '#9333ea' : P[2], (isAma ? .44 : .56) * o.E);
      drawFlamePhysics(c, hdName, 0, 0, r * 2.85, r * (isAma ? 2.75 : 2.38), o, P, { isAmaterasu: isAma, isLava: d.el === 'lava', vertical: isAma, hasTail: !isAma && d.trail !== 0 });
      return;
    }
    if (phys === 'rasenshuriken' || phys === 'rasengan') {
      drawRasenganPhysics(c, hdName, 0, 0, r, o, P, phys === 'rasenshuriken');
      return;
    }
    if (phys === 'bijuudama') {
      drawBijuudamaPhysics(c, hdName, 0, 0, r, o, P, /tso_orb|truth_orb|truth_seeker|truthSeeker|expansiveTruth|juubitoTruth|tenseigan/i.test((hdName || '') + (o.kind || '')));
      return;
    }
    if (phys === 'water') {
      glow(c, 0, 0, r * 2.0, P[1], .48 * o.E);
      drawWaterPhysics(c, hdName, 0, 0, r * 2.85, r * 2.35, o, P, 'orb');
      return;
    }
    if (phys === 'lightning') {
      drawLightningPhysics(c, hdName, 0, 0, r * 2.55, r * 2.55, o, P, 'orb');
      return;
    }

    // Generic orbs (meteor, earth, sand, shuriken, wind, ink, etc.)
    glow(c, 0, 0, r * 2.2, isDark ? P[3] : P[2], (isDark ? .48 : .52) * o.E);
    glow(c, 0, 0, r * 1.4, P[1], (isDark ? .62 : .78) * o.E);
    if (d.trail) {
      c.globalAlpha = (isDark ? .64 : .52) * o.E;
      var g = c.createLinearGradient(-r * 4.0, 0, 0, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, isDark ? P[3] : P[1]);
      c.fillStyle = g;
      c.beginPath(); c.moveTo(0, -r * .78); c.lineTo(-r * 4.0, 0); c.lineTo(0, r * .78); c.fill();
    }
    if (hdName && hdImg(hdName)) {
      var isSpinWeapon = /shuriken_storm|magatama|yasaka|boulder|spiky/i.test(hdName);
      var sz = r * (/meteor|chibaku/i.test(hdName) ? 2.85 : 2.55);
      if (isSpinWeapon) {
        drawHdGhostTrail(c, hdName, 0, 0, sz, sz, o.age * .30, o.E * .98, r * .52, 0, 2, isDark);
      } else {
        // Directional squash-stretch pulse instead of fan rotation
        var gx = 1 + .07 * Math.sin(o.age * .45), gy = 1 - .06 * Math.sin(o.age * .45);
        drawHdGhostTrail(c, hdName, 0, 0, sz * 1.15 * gx, sz * .96 * gy, 0, o.E * .98, r * .52, 0, 2, isDark);
      }
      if (o.looping && o.age % 3 === 0) emit(o.wx - o.dir * r, o.wy + (Math.random() - .5) * r, -o.dir * 1.5, (Math.random() - .5) * 1.5, 16, 2 + Math.random() * 3, isDark ? P[3] : P[1], 2);
      return;
    }
    decor(c, d.el, r * 1.25, o.age, mul(o.seed), o.E, 8);
    var prevOp = c.globalCompositeOperation;
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = o.E * .92;
    c.strokeStyle = '#121521';
    c.lineWidth = Math.max(2.2, r * .13);
    c.beginPath(); c.arc(0, 0, r * .98, 0, TAU); c.stroke();
    c.fillStyle = isDark ? '#0b0d17' : P[1];
    c.beginPath(); c.arc(0, 0, r * .92, 0, TAU); c.fill();
    c.globalCompositeOperation = isDark ? 'source-over' : prevOp;
    c.globalAlpha = o.E;
    c.strokeStyle = isDark ? P[3] : P[0];
    c.lineWidth = Math.max(2, r * (isDark ? .15 : .1));
    c.beginPath(); c.arc(0, 0, r * .9, 0, TAU); c.stroke();
    if (isDark) {
      c.strokeStyle = P[0]; c.lineWidth = Math.max(1.4, r * .07);
      c.beginPath(); c.arc(0, 0, r * .72, -2.3 + o.age * .08, -0.7 + o.age * .08); c.stroke();
      glow(c, 0, 0, r * .55, P[3], .7 * o.E);
    } else {
      c.globalAlpha = o.E * .85;
      c.strokeStyle = P[0]; c.lineWidth = Math.max(1.5, r * .08);
      c.beginPath(); c.arc(0, 0, r * .64, o.age * .18, o.age * .18 + TAU * .72); c.stroke();
      glow(c, 0, 0, r * .82, P[0], .95 * o.E);
      c.fillStyle = P[0]; c.globalAlpha = o.E * .95;
      c.beginPath(); c.arc(0, 0, r * .4, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = prevOp;
    if (o.looping && o.age % 3 === 0) emit(o.wx - o.dir * r, o.wy + (Math.random() - .5) * r, -o.dir * 1.5, (Math.random() - .5) * 1.5, 16, 2 + Math.random() * 3, isDark ? P[3] : P[1], 2);
  };
  S.burst = function (c, d, o) { // explosion / impact burst (v13.2 real physics punch, ZERO fan spin)
    var P = PAL[d.el] || PAL.chakra, R = d.r * o.scale, t = o.t, rnd = mul(o.seed);
    var punch = easeOutBack(clamp(t * 4.5, 0, 1));
    var rr = R * Math.min(1.24, punch * (.85 + t * .28));
    if (t < .18) glow(c, 0, 0, R * 1.65, P[0], 1 - t / .18);
    glow(c, 0, 0, rr * 1.3, P[2], .55 * o.E); glow(c, 0, 0, rr * .9, P[1], .75 * o.E);
    var fbHd = (d.el === 'fire' ? 'explosion_hd'
      : (d.el === 'lava' ? 'lava_hd'
        : (d.el === 'holy' ? 'burst_gold_hd'
          : (d.el === 'lightning' ? 'lightning_hd'
            : (d.el === 'water' ? 'water_splash_hd'
              : (d.el === 'chakra' ? 'burst_chakra_hd'
                : (d.el === 'chakraG' ? 'burst_green_hd'
                  : (d.el === 'earth' || d.el === 'sand' ? 'crater_rocks_hd'
                    : (d.el === 'wood' ? 'wood_spike_hd'
                      : (d.el === 'steel' ? 'hit_spark_hd'
                        : 'burst_crimson_hd'))))))))));
    var bHd = resolveHdPart(d, o, fbHd);
    var phys = classifyPhysics(d, o, bHd);
    if (t > .08 && hdImg('dust_puff_hd')) {
      var dsz = rr * (1.2 + t * .85);
      drawHdSprite(c, 'dust_puff_hd', 0, rr * .14, dsz * 1.15, dsz * .82, 0, o.E * .42 * (1 - t * .4), 'source-over');
    }
    if (phys === 'fire' || phys === 'amaterasu') {
      drawFlamePhysics(c, bHd, 0, -rr * .08, rr * 2.45, rr * 2.10, o, P, { isAmaterasu: phys === 'amaterasu', isLava: d.el === 'lava', vertical: true, hasTail: false });
      c.globalAlpha = o.E * (1 - t * .75); c.strokeStyle = P[0]; c.lineWidth = Math.max(1.5, 6 * (1 - t));
      c.beginPath(); c.arc(0, 0, rr * (1.02 + t * .36), 0, TAU); c.stroke();
      if (o.age === 1) for (var jf = 0; jf < 14; jf++) { var aaf = rnd() * TAU, vf = 2.5 + rnd() * 5.2; emit(o.wx, o.wy, Math.cos(aaf) * vf, Math.sin(aaf) * vf - 1.2, 20 + rnd() * 18, 2 + rnd() * 3, P[jf % 3], 2, .06); }
      return;
    }
    if (phys === 'lightning') {
      drawLightningPhysics(c, bHd, 0, 0, rr * 2.35, rr * 2.35, o, P, 'burst');
      c.globalAlpha = o.E * (1 - t * .75); c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1.5, 5 * (1 - t));
      c.beginPath(); c.arc(0, 0, rr * (1.0 + t * .38), 0, TAU); c.stroke();
      return;
    }
    if (phys === 'water') {
      drawWaterPhysics(c, bHd, 0, -rr * .14, rr * 2.55, rr * 1.75, o, P, 'wave');
      return;
    }
    if (bHd && hdImg(bHd)) {
      var isGround = (bHd === 'crater_rocks_hd' || bHd === 'water_splash_hd' || bHd === 'wood_spike_hd' || bHd === 'mushroom_blast_hd');
      var isWide = (bHd === 'burst_chakra_hd' || bHd === 'burst_crimson_hd' || bHd === 'burst_gold_hd' || bHd === 'burst_green_hd' || bHd === 'explosion_hd');
      var squashX = 1 + .08 * Math.sin(o.age * .55), squashY = 1 - .06 * Math.sin(o.age * .55);
      var bw = rr * (isGround ? 2.55 : (isWide ? 2.45 : 2.2)) * squashX;
      var bh = rr * (isGround ? 1.65 : (isWide ? 2.05 : 2.2)) * squashY;
      var by = isGround ? -bh * .18 : (isWide ? -rr * .08 : 0);
      // Radial expansion pulse (zero fan spin!)
      drawHdSprite(c, bHd, 0, by, bw, bh, 0, o.E * .98, 'source-over');
      if (d.el !== 'ink' && d.el !== 'dark') {
        drawHdSprite(c, bHd, 0, by, bw * 1.12, bh * 1.12, 0, o.E * .34 * (1 - t * .4), 'lighter');
      }
      c.globalAlpha = o.E * (1 - t * .75); c.strokeStyle = P[0]; c.lineWidth = Math.max(1.5, 6 * (1 - t));
      c.beginPath(); c.arc(0, 0, rr * (1.02 + t * .34), 0, TAU); c.stroke();
      if (o.age === 1) for (var j2 = 0; j2 < 12; j2++) { var aa2 = rnd() * TAU, v2 = 2.5 + rnd() * 5; emit(o.wx, o.wy, Math.cos(aa2) * v2, Math.sin(aa2) * v2 - 1, 20 + rnd() * 18, 2 + rnd() * 3, P[j2 % 3], j2 % 3 ? 2 : 3, .12); }
      return;
    }
    c.globalAlpha = o.E; c.strokeStyle = P[0]; c.lineWidth = Math.max(1, 8 * (1 - t)); c.beginPath(); c.arc(0, 0, rr * 1.05, 0, TAU); c.stroke();
    for (var i = 0; i < 12; i++) { var a = i / 12 * TAU + rnd() * .3, l = rr * (.7 + rnd() * .6); c.lineWidth = 3 * (1 - t) + 1; c.strokeStyle = P[i % 2]; c.beginPath(); c.moveTo(Math.cos(a) * rr * .5, Math.sin(a) * rr * .5); c.lineTo(Math.cos(a) * l, Math.sin(a) * l); c.stroke(); }
    decor(c, d.el, rr, o.age, rnd, o.E, 12);
    if (o.age === 1) for (var j = 0; j < 14; j++) { var aa = rnd() * TAU, v = 2 + rnd() * 5; emit(o.wx, o.wy, Math.cos(aa) * v, Math.sin(aa) * v - 1, 22 + rnd() * 20, 2 + rnd() * 3, P[j % 3], j % 3 ? 2 : 3, .12); }
  };
  S.slash = function (c, d, o) { // crescent blade / projectile slash (v13.2 + CHAR_VFX_HD + element physics)
    var P = PAL[d.el] || PAL.steel, R = d.r * o.scale, t = o.t, sw = clamp(t * 3.2, 0, 1), a0 = -1.25, a1 = a0 + 2.5 * sw, a2 = Math.max(a0, a1 - 1.85);
    c.rotate(d.tilt || 0);
    var fbSlash = ((d.el === 'fire' || d.el === 'lava') ? 'slash_fire_hd'
      : ((d.el === 'holy' || d.el === 'sand' || d.el === 'earth') ? 'slash_gold_hd'
        : (d.el === 'chakraR' ? 'slash_crimson_hd'
          : ((d.el === 'wind' || d.el === 'wood' || d.el === 'chakraG') ? 'slash_wind_hd'
            : ((d.el === 'ink' || d.el === 'dark' || d.el === 'chakraP') ? 'slash_violet_hd'
              : ((d.el === 'water' || d.el === 'steel') ? 'slash_blue_hd' : 'slash_cyan_hd'))))));
    var sHd = resolveHdPart(d, o, fbSlash);
    if (sHd === 'amaterasu_hd' || classifyPhysics(d, o, sHd) === 'amaterasu') {
      drawFlamePhysics(c, sHd, R * (.15 + sw * .25), 0, R * 1.9, R * 1.65, o, P, { isAmaterasu: true, vertical: true, hasTail: false });
      return;
    }
    if (sHd && hdImg(sHd)) {
      var isStorm = (sHd === 'shuriken_storm_hd' || sHd === 'paper_storm_hd' || sHd === 'ice_crystal_hd' || sHd === 'wood_spike_hd');
      if (isStorm) {
        var stW = R * 1.95 * (.75 + .35 * sw), stH = R * 1.55 * (.75 + .35 * sw);
        var stRot = (sHd === 'shuriken_storm_hd') ? o.age * .34 : (sHd === 'paper_storm_hd' ? Math.sin(o.age * .35) * .16 : 0);
        drawHdGhostTrail(c, sHd, R * (.15 + sw * .25), 0, stW, stH, stRot, o.E * .98, R * .38, 0, 2, d.el === 'ink' || d.el === 'dark');
        if (o.age % 2 === 0 && sw < 1) emit(o.wx + o.dir * R * .4, o.wy, o.dir * 2, (Math.random() - .5) * 1.5, 14, 2.2, P[0], 2, .05);
        return;
      }
      var pop = .72 + .42 * easeOutBack(sw);
      var sx = R * (.1 + sw * .28), swW = R * 1.48 * pop, swH = R * 1.98 * pop;
      var sRot = -.24 + sw * .38;
      drawHdSprite(c, sHd, sx - R * .22, 0, swW * .90, swH * .90, sRot - .30, o.E * .22, 'source-over');
      drawHdSprite(c, sHd, sx - R * .11, 0, swW * .95, swH * .95, sRot - .15, o.E * .45, 'source-over');
      drawHdSprite(c, sHd, sx, 0, swW, swH, sRot, o.E * .98, 'source-over');
      if (d.el !== 'ink' && d.el !== 'dark') {
        drawHdSprite(c, sHd, sx + 2, 0, swW * 1.07, swH * 1.07, sRot + .03, o.E * .38, 'lighter');
      }
      if (d.el === 'lightning') {
        var slRnd = mul(((o.seed || 19) ^ (Math.floor(o.age / 2) * 3989)) >>> 0);
        drawJaggedBolt(c, sx - swW * .25, -swH * .38, sx + swW * .35, swH * .36, 5, R * .20, slRnd, P, 2, .85, o.E);
      }
      var txHd = sx + swW * .25, tyHd = Math.sin(sRot) * R * .6;
      glow(c, txHd, tyHd, R * .35, P[0], o.E * .75);
      if (o.age % 2 === 0 && sw < 1) emit(o.wx + o.dir * txHd, o.wy + tyHd, o.dir * 1.8, (Math.random() - .5) * 1.5, 14, 2.5, P[0], 2, .05);
      return;
    }
    var prevOp = c.globalCompositeOperation;
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = o.E * .88;
    c.strokeStyle = '#121520';
    c.lineWidth = Math.max(4, 15 * o.scale * (1 - t * .38));
    c.lineCap = 'round';
    c.beginPath(); c.arc(-R * .5, 0, R * 1.02, a2, a1); c.stroke();
    c.globalCompositeOperation = (d.el === 'ink' || d.el === 'dark') ? 'source-over' : prevOp;
    for (var k = 0; k < 3; k++) {
      c.globalAlpha = o.E * (k === 0 ? .42 : k === 1 ? .82 : 1);
      c.strokeStyle = (d.el === 'ink' && k === 2) ? P[3] : P[2 - k];
      c.lineWidth = (k === 0 ? 19 : k === 1 ? 10.5 : 3.8) * o.scale * (1 - t * .38);
      c.lineCap = 'round';
      c.beginPath(); c.arc(-R * .5, 0, R, a2, a1); c.stroke();
    }
    c.globalAlpha = o.E * .95;
    c.strokeStyle = '#ffffff';
    c.lineWidth = Math.max(1.6, 2.4 * o.scale * (1 - t * .3));
    c.beginPath(); c.arc(-R * .5, 0, R * 1.01, Math.max(a2, a1 - 1.15), a1); c.stroke();
    c.globalCompositeOperation = prevOp;
    var tx = -R * .5 + Math.cos(a1) * R, ty = Math.sin(a1) * R; glow(c, tx, ty, R * .38, P[0], o.E);
    if (o.age % 2 === 0 && sw < 1) emit(o.wx + o.dir * tx, o.wy + ty, o.dir * 1.5, 1, 14, 2.5, P[0], 2, .05);
  };
  // Substitution spinning wood log (v13 HD log_hd.webp + physics arc & bounce)
  S.log = function (c, d, o) {
    var R = d.r * o.scale, t = clamp(o.t, 0, 1), rnd = mul(o.seed);
    var vx = (rnd() - .5) * 3.4, vy0 = -5.8, g = 0.44, spin = (rnd() > .5 ? 1 : -1) * .25;
    var age = o.age;
    var dx = vx * age, dy = vy0 * age + 0.5 * g * age * age;
    if (dy > 36) {
      var over = dy - 36;
      dy = 36 - Math.min(18, over * .35) * Math.max(0, 1 - (t - .55) * 2.2);
      if (dy > 36) dy = 36;
    }
    var alpha = t < .75 ? 1 : clamp(1 - (t - .75) / .25, 0, 1);
    if (alpha <= .02) return;
    var rot = age * spin;
    if (drawHdSprite(c, 'log_hd', dx, dy, R * 1.95, R * 1.95, rot, alpha, 'source-over')) return;
    c.save();
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = alpha;
    c.translate(dx, dy); c.rotate(rot);
    c.fillStyle = '#8b5a2b'; c.strokeStyle = '#1e140c'; c.lineWidth = 2;
    c.fillRect(-R * .35, -R * .65, R * .7, R * 1.3);
    c.strokeRect(-R * .35, -R * .65, R * .7, R * 1.3);
    c.restore();
  };
  // 6-frame anime billowy ninja smoke puff (v13 HD smoke_hd.webp + procedural fallback)
  S.smoke = function (c, d, o) {
    var R = d.r * o.scale, t = clamp(o.t, 0, 1), rnd = mul(o.seed);
    if (hdImg('smoke_hd')) {
      var pop = t < .16 ? (.42 + .68 * Math.sin((t / .16) * Math.PI * .5))
        : (t < .32 ? (1.10 - .05 * ((t - .16) / .16)) : (1.05 + .42 * ((t - .32) / .68)));
      var alpha = t < .62 ? .98 : clamp(1 - (t - .62) / .38, 0, 1);
      if (alpha <= .02) return;
      var driftY = t < .22 ? 0 : -(t - .22) * R * .48;
      var baseSz = R * 2.35 * pop;
      var baseRot = (rnd() - .5) * .6 + (t * .35 * (rnd() > .5 ? 1 : -1));
      if (t > .12 && t < .92) {
        var subT = clamp((t - .12) / .80, 0, 1);
        var spread = R * (.38 + .58 * subT);
        var subSz = R * 1.18 * (1 - subT * .32);
        var subA = alpha * .72 * (1 - subT * .35);
        for (var k = 0; k < 2; k++) {
          var ang = (k === 0 ? -2.35 : -0.78) + (rnd() - .5) * .4;
          drawHdSprite(c, 'smoke_hd', Math.cos(ang) * spread, Math.sin(ang) * spread * .75 + driftY * 1.2, subSz, subSz, baseRot + k * 1.9 + subT * .7, subA, 'source-over');
        }
      }
      drawHdSprite(c, 'smoke_hd', 0, driftY, baseSz, baseSz, baseRot, alpha, 'source-over');
      return;
    }
    var outW = Math.max(1.8, R * .065);
    c.globalCompositeOperation = 'source-over';
    if (t < .14) {
      var u0 = t / .14, br = R * (.22 + .35 * u0);
      c.globalAlpha = .95;
      c.strokeStyle = '#1e2230'; c.lineWidth = Math.max(1.5, outW * .85);
      for (var q = 0; q < 5; q++) {
        var qa = -Math.PI + (q + .5) / 5 * Math.PI;
        c.beginPath(); c.moveTo(Math.cos(qa) * br * .9, Math.sin(qa) * br * .75);
        c.lineTo(Math.cos(qa) * br * 1.45, Math.sin(qa) * br * 1.25); c.stroke();
      }
      var bLobes = [[-br * .42, br * .06, br * .46], [br * .42, br * .06, br * .46], [0, -br * .18, br * .56]];
      c.fillStyle = '#1e2230';
      for (q = 0; q < bLobes.length; q++) { c.beginPath(); c.arc(bLobes[q][0], bLobes[q][1], bLobes[q][2] + outW, 0, TAU); c.fill(); }
      c.fillStyle = '#d4dce8';
      for (q = 0; q < bLobes.length; q++) { c.beginPath(); c.arc(bLobes[q][0], bLobes[q][1], bLobes[q][2], 0, TAU); c.fill(); }
      c.fillStyle = '#f8faff';
      for (q = 0; q < bLobes.length; q++) { c.beginPath(); c.arc(bLobes[q][0] - br * .06, bLobes[q][1] - br * .08, bLobes[q][2] * .78, 0, TAU); c.fill(); }
      return;
    }
    var stage = t < .30 ? 1 : (t < .52 ? 2 : (t < .72 ? 3 : (t < .88 ? 4 : 5)));
    var grow = t < .30 ? (.55 + .45 * ((t - .14) / .16)) : (t < .72 ? (1 + .22 * ((t - .30) / .42)) : (1.22 + .18 * ((t - .72) / .28)));
    var alpha = t < .68 ? .97 : clamp(1 - (t - .68) / .32, 0, 1);
    if (alpha <= .02) return;
    var spread = stage <= 2 ? 1.0 : (stage === 3 ? 1.18 : (stage === 4 ? 1.42 : 1.65));
    var shrink = stage <= 3 ? 1.0 : (stage === 4 ? .72 : .46);
    var driftY = stage <= 2 ? 0 : -(t - .50) * R * .55;
    var lobes = [];
    if (stage <= 3) {
      lobes.push([0, -R * .04 * grow, R * .46 * grow, 0]);
    } else {
      lobes.push([(rnd() - .5) * R * .45, -R * .12 + driftY * 1.15, R * (stage === 4 ? .28 : .16) * grow, 1.2]);
      lobes.push([(rnd() - .5) * R * .55, R * .18 + driftY * .8, R * (stage === 4 ? .22 : .13) * grow, 3.8]);
    }
    var nL = 8;
    for (var i = 0; i < nL; i++) {
      var ang = (i / nL) * TAU - Math.PI * .5 + (rnd() - .5) * (stage >= 4 ? .65 : .32);
      var distVar = (stage >= 4) ? (.26 + rnd() * .42) : (.38 + rnd() * .16);
      var dist = R * distVar * grow * spread;
      var sizeVar = (stage >= 4) ? (.18 + rnd() * .24) : (.28 + rnd() * .13);
      var lr = R * sizeVar * grow * shrink;
      var lx = Math.cos(ang) * dist;
      var ly = Math.sin(ang) * dist * .9 + driftY * (.75 + rnd() * .5);
      if (stage === 1 && ly > R * .16) ly = R * .16;
      lobes.push([lx, ly, lr, ang]);
    }
    c.globalAlpha = alpha;
    c.fillStyle = '#1d2130';
    for (i = 0; i < lobes.length; i++) {
      c.beginPath(); c.arc(lobes[i][0], lobes[i][1], lobes[i][2] + outW, 0, TAU); c.fill();
    }
    c.fillStyle = '#bcc6d6';
    for (i = 0; i < lobes.length; i++) {
      c.beginPath(); c.arc(lobes[i][0], lobes[i][1], lobes[i][2], 0, TAU); c.fill();
    }
    c.fillStyle = '#f8faff';
    for (i = 0; i < lobes.length; i++) {
      var off = lobes[i][2] * .16;
      c.beginPath(); c.arc(lobes[i][0] - off * .6, lobes[i][1] - off, lobes[i][2] * .84, 0, TAU); c.fill();
    }
    c.strokeStyle = '#6e7a90';
    c.lineWidth = Math.max(1.2, outW * .72);
    c.lineCap = 'round';
    var curlStart = (stage <= 3) ? 1 : 0;
    for (i = curlStart; i < lobes.length; i += (stage >= 4 ? 1 : 2)) {
      var lb = lobes[i], cr = lb[2] * .55, ca = (lb[3] || 0) + .5 + t * .6;
      if (cr < 3) continue;
      c.beginPath();
      c.arc(lb[0], lb[1], cr, ca, ca + 2.1);
      c.stroke();
    }
  };
  S.beam = function (c, d, o) { // v13.2 True Elongating Beam (muzzle energy ring + rapid growth + flowing streaks + Mach shockwaves)
    var P = PAL[d.el] || PAL.chakra;
    var age = o.age || 0, E = o.E === undefined ? 1 : o.E;
    var pulse = .92 + .10 * Math.sin(age * .78) + .04 * Math.cos(age * 1.65);
    var L = (typeof o.beamLen === 'number' && o.beamLen > 0)
      ? o.beamLen
      : (d.r * o.scale * 3.4 * clamp(o.t * 6.5 + .18, 0, 1));
    var bh = clamp((typeof o.beamH === 'number' && o.beamH > 0 ? o.beamH * 1.18 : d.r * o.scale * 1.48) * pulse, 26, 220);
    var W = bh * .42 * E;
    var fbBeam = ((d.el === 'fire' || d.el === 'lava') ? 'beam_fire_hd'
      : ((d.el === 'holy' || d.el === 'sand' || d.el === 'chakraR') ? 'beam_gold_hd'
        : (d.el === 'water' ? 'water_beam_hd'
          : ((d.el === 'lightning' || d.el === 'steel') ? 'beam_lightning_hd' : 'beam_cyan_hd'))));
    var bmHd = resolveHdPart(d, o, fbBeam);
    var phys = classifyPhysics(d, o, bmHd);
    var snapRnd = mul(((o.seed || 41) ^ (Math.floor(age / 2) * 5381)) >>> 0);
    var isDark = (d.el === 'ink' || d.el === 'dark');

    // 1) High-energy Muzzle Emitter Charge Ring at (0, 0) — ZERO fan-spinning!
    c.save();
    glow(c, 0, 0, bh * 1.25, P[1], .72 * E);
    glow(c, 0, 0, bh * .72, P[0], .92 * E);
    c.globalCompositeOperation = isDark ? 'source-over' : 'lighter';
    // Dual compressed elliptical emitter rings at mouth/hand
    for (var mr = 0; mr < 2; mr++) {
      var mPulse = 1 + .14 * Math.sin(age * .85 + mr * 1.8);
      c.strokeStyle = mr === 0 ? P[0] : P[1];
      c.lineWidth = Math.max(2, bh * (mr === 0 ? .065 : .045));
      c.globalAlpha = E * (mr === 0 ? .95 : .72);
      c.beginPath();
      c.ellipse(mr * bh * .13, 0, bh * (.22 - mr * .05) * mPulse, bh * (.68 - mr * .14) * mPulse, 0, 0, TAU);
      c.stroke();
    }
    // Forward-swept radial muzzle flare spikes
    for (var mf = 0; mf < 6; mf++) {
      var mAng = (mf / 6 - .5) * 2.1 + Math.sin(age * .5 + mf) * .08;
      var mLen = bh * (.55 + .32 * Math.sin(age * .9 + mf * 1.7));
      c.strokeStyle = mf % 2 ? P[0] : P[1];
      c.lineWidth = Math.max(1.5, bh * .04);
      c.globalAlpha = E * .82;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(mAng) * mLen, Math.sin(mAng) * mLen);
      c.stroke();
    }
    c.restore();

    // 2) Elongating Beam Body from x=0 to x=L with element-authentic physics
    var im = bmHd ? hdImg(bmHd) : null;
    var jx = (phys === 'lightning') ? (snapRnd() - .5) * 3.6 : 0;
    var jy = (phys === 'lightning') ? (snapRnd() - .5) * 3.6 : 0;
    var strobe = (phys === 'lightning') && (age % 5 === 0);

    if (im && L > 4) {
      if (phys === 'water') {
        drawHdWaveSlicesH(c, im, L * .5, 0, L, bh, 10, bh * .09, 6.2, age * .58, E * .96, 'source-over', .14);
        drawHdWaveSlicesH(c, im, L * .5, 0, L, bh * .82, 8, bh * .07, 7.0, age * .72 + .8, E * .38, 'lighter', .12);
      } else if (phys === 'fire' || phys === 'amaterasu') {
        var fFlick = .86 + .14 * Math.sin(age * .92);
        drawHdWaveSlicesH(c, im, L * .5, 0, L, bh * fFlick, 10, bh * .08, 6.8, age * .62, E * .98, 'source-over', .15);
        drawHdWaveSlicesH(c, im, L * .5, 0, L, bh * .78 * fFlick, 8, bh * .09, 7.4, age * .78 + 1, E * .42, 'lighter', .14);
      } else {
        drawHdSprite(c, bmHd, L * .5 + jx, jy, L, bh, 0, E * .97, 'source-over');
        drawHdSprite(c, bmHd, L * .5 + jx, jy, L * 1.02, bh * (strobe ? 1.18 : 1.08), 0, E * (strobe ? .62 : .34), 'lighter');
      }
    } else if (L > 4) {
      c.save();
      c.globalCompositeOperation = isDark ? 'source-over' : 'lighter';
      var bg = c.createLinearGradient(0, -W, 0, W);
      bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(.2, P[2]); bg.addColorStop(.5, P[0]); bg.addColorStop(.8, P[2]); bg.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = E * .95; c.fillStyle = bg;
      c.beginPath(); c.moveTo(0, -W * .55); c.lineTo(L, -W); c.lineTo(L, W); c.lineTo(0, W * .55); c.closePath(); c.fill();
      c.restore();
    }

    // 3) High-speed flowing internal energy streaks + element overlays
    c.save();
    c.globalCompositeOperation = isDark ? 'source-over' : 'lighter';
    // Razor-bright inner beam core spine
    var coreH = bh * (.22 + .05 * Math.sin(age * 1.1));
    var cg = c.createLinearGradient(0, -coreH, 0, coreH);
    cg.addColorStop(0, 'rgba(255,255,255,0)');
    cg.addColorStop(.5, isDark ? P[3] : '#ffffff');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = cg; c.globalAlpha = E * .78;
    c.fillRect(0, -coreH, L, coreH * 2);

    // High-velocity flowing energy streaks racing from muzzle (0) -> tip (L)
    var nStreaks = 9;
    var span = Math.max(24, L);
    for (var si = 0; si < nStreaks; si++) {
      var stPos = ((age * 24 + si * (span / nStreaks + 31)) % span);
      var stLen = Math.min(span - stPos, bh * (.75 + (si % 3) * .35));
      if (stLen < 4) continue;
      var stY = ((si / (nStreaks - 1)) - .5) * bh * .62 + Math.sin(age * .4 + si) * bh * .06;
      c.strokeStyle = si % 2 === 0 ? '#ffffff' : P[0];
      c.lineWidth = Math.max(1.5, bh * (si % 3 === 0 ? .055 : .032));
      c.lineCap = 'round';
      c.globalAlpha = E * .82 * Math.sin(clamp(stPos / span, .05, .95) * Math.PI);
      c.beginPath();
      c.moveTo(stPos, stY);
      c.lineTo(stPos + stLen, stY);
      c.stroke();
    }

    if (phys === 'lightning') {
      // Twin high-voltage jagged forked lightning trunks along full beam length
      drawJaggedBolt(c, 0, jy, L, jy, Math.max(5, Math.min(12, Math.floor(L / 38))), bh * .34, snapRnd, P, 3, clamp(bh / 54, .75, 1.5), E);
      drawJaggedBolt(c, 0, -bh * .16, L, bh * .14, Math.max(4, Math.min(10, Math.floor(L / 44))), bh * .26, snapRnd, P, 2, clamp(bh / 70, .6, 1.15), E * .82);
    } else if (phys === 'water') {
      // Curling foam wave-collar & mist spray along water beam
      c.fillStyle = '#e6fbff';
      for (var wf = 0; wf < 6; wf++) {
        var wfx = ((age * 20 + wf * (span / 6)) % span);
        var wfy = (wf % 2 ? 1 : -1) * bh * .34 + Math.sin(age * .6 + wf) * 4;
        c.globalAlpha = E * .75;
        c.beginPath(); c.arc(wfx, wfy, Math.max(2.2, bh * .08), 0, TAU); c.fill();
      }
    } else {
      // Dual counter-phase helical energy ribbons spiraling around beam
      c.lineWidth = Math.max(1.8, bh * .042);
      for (var hl = 0; hl < 2; hl++) {
        c.strokeStyle = hl === 0 ? P[0] : P[1];
        c.globalAlpha = E * .62;
        c.beginPath();
        var steps = Math.max(10, Math.min(26, Math.floor(L / 18)));
        for (var hs = 0; hs <= steps; hs++) {
          var hu = hs / steps;
          var hx = hu * L;
          var hy = Math.sin(hu * 10 - age * .65 + hl * Math.PI) * bh * .38 * (.45 + .55 * Math.sin(hu * Math.PI));
          if (hs === 0) c.moveTo(hx, hy); else c.lineTo(hx, hy);
        }
        c.stroke();
      }
    }

    // 4) Outer airflow shockwave cones / supersonic Mach rings racing along the beam
    var nRings = Math.max(2, Math.min(4, Math.floor(L / 75) + 1));
    for (var rk = 0; rk < nRings; rk++) {
      var rPos = ((age * 15 + rk * (span / nRings)) % span);
      var rFrac = clamp(rPos / span, 0, 1);
      var ringH = bh * (.64 + .24 * Math.sin(rFrac * Math.PI));
      c.strokeStyle = rk % 2 ? P[0] : P[1];
      c.lineWidth = Math.max(1.5, bh * .04);
      c.globalAlpha = E * .66 * (1 - Math.abs(rFrac - .5) * 1.4);
      c.beginPath();
      c.ellipse(rPos, 0, bh * .16, ringH, 0, -Math.PI * .65, Math.PI * .65);
      c.stroke();
    }
    // Swept outer Mach airflow shear lines flanking top & bottom
    c.strokeStyle = P[0]; c.lineWidth = 1.6; c.globalAlpha = E * .48;
    for (var shSide = -1; shSide <= 1; shSide += 2) {
      c.beginPath();
      c.moveTo(bh * .1, shSide * bh * .52);
      c.lineTo(L * .94, shSide * bh * .70);
      c.stroke();
    }

    // 5) Leading piercing wavefront head at (L, 0) — feathered luminous flare (no hard solid egg cap)
    glow(c, L, 0, bh * .88, P[1], E * .65);
    c.save();
    c.translate(L, 0);
    c.scale(.72, 1);
    var capR = Math.min(bh * .56, 68);
    var capG = c.createRadialGradient(0, 0, 0, 0, 0, capR);
    capG.addColorStop(0, 'rgba(255,255,255,' + (E * .92).toFixed(3) + ')');
    capG.addColorStop(.38, rgba(P[0], E * .68));
    capG.addColorStop(.72, rgba(P[1], E * .28));
    capG.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = capG;
    c.beginPath(); c.arc(0, 0, capR, 0, TAU); c.fill();
    c.restore();
    if (phys === 'water') {
      // Curling white spray crest at water beam cutting edge
      c.strokeStyle = '#f0fbff'; c.lineWidth = Math.max(2.2, bh * .08); c.globalAlpha = E * .92;
      c.beginPath(); c.arc(L - bh * .06, -bh * .12, bh * .34, -2.2, .5); c.stroke();
      c.beginPath(); c.arc(L - bh * .06, bh * .12, bh * .34, -.5, 2.2); c.stroke();
    } else if (hdImg('hit_spark_hd')) {
      var spSz = Math.min(bh * .85, 118);
      drawHdSprite(c, 'hit_spark_hd', L, 0, spSz, spSz, phys === 'lightning' ? (snapRnd() - .5) * .6 : 0, E * .76, 'lighter');
    }
    c.restore();

    if (o.wx !== undefined && age % 2 === 0) {
      var dDir = o.dir || 1;
      emit(o.wx + dDir * L, o.wy + (Math.random() - .5) * bh * .45, -dDir * (2 + Math.random() * 3), (Math.random() - .5) * 4, 14, 2 + Math.random() * 2, P[0], 1, 0, true);
    }
  };
  S.wave = function (c, d, o) { // ground crest sweeping forward (v13.2 real wave undulation & foam)
    var P = PAL[d.el] || PAL.water, R = d.r * o.scale, t = o.t, rnd = mul(o.seed);
    var fbWave = ((d.el === 'water') ? 'water_splash_hd'
      : (d.el === 'sand' ? 'sand_wave_hd'
        : ((d.el === 'earth' || d.el === 'chakraR' || d.el === 'ink') ? 'crater_rocks_hd'
          : ((d.el === 'lava' || d.el === 'fire') ? 'lava_hd'
            : (d.el === 'wood' ? 'wood_spike_hd'
              : (d.el === 'wind' ? 'wind_hd'
                : (d.el === 'lightning' ? 'beam_lightning_hd' : 'burst_chakra_hd')))))));
    var wHd = resolveHdPart(d, o, fbWave);
    var phys = classifyPhysics(d, o, wHd);
    var punch = easeOutBack(clamp(t * 4, 0, 1));
    var wx = R * (.40 + t * .90), wz = R * (1.88 + .16 * Math.sin(o.age * .28)) * Math.min(1.16, .66 + .44 * punch);

    if (hdImg('dust_puff_hd') && phys !== 'water') {
      drawHdSprite(c, 'dust_puff_hd', wx * .55, -wz * .14, wz * 1.1, wz * .58, 0, o.E * .42, 'source-over');
    }
    if (phys === 'water') {
      glow(c, wx, -R * .2, R * 1.1, P[1], .36 * o.E);
      drawWaterPhysics(c, wHd, wx, -wz * .34, wz * 1.38, wz * .98, o, P, 'wave');
      return;
    }
    if (phys === 'fire' || phys === 'amaterasu') {
      glow(c, wx, -R * .25, R * 1.15, P[2], .42 * o.E);
      drawFlamePhysics(c, wHd, wx, -wz * .36, wz * 1.32, wz * 1.0, o, P, { isAmaterasu: phys === 'amaterasu', isLava: d.el === 'lava', vertical: true, hasTail: false });
      return;
    }
    if (phys === 'lightning') {
      drawLightningPhysics(c, wHd, wx, -wz * .32, wz * 1.35, wz * .92, o, P, 'beast');
      return;
    }
    if (wHd && hdImg(wHd)) {
      var imW = hdImg(wHd);
      if (d.el === 'sand' || d.el === 'wind') {
        drawHdWaveSlicesH(c, imW, wx, -wz * .36, wz * 1.34, wz * .98, 8, wz * .09, 5.0, o.age * .38, o.E * .98, 'source-over', .12);
      } else {
        drawHdGhostTrail(c, wHd, wx, -wz * .36, wz * 1.32, wz * .96, 0, o.E * .98, R * .48, 0, 2, d.el === 'ink' || d.el === 'dark');
      }
      glow(c, wx, -R * .2, R, P[1], .32 * o.E);
      if (o.age % 2 === 0) emit(o.wx + o.dir * rnd() * R * 1.2, o.wy - rnd() * R * .4, o.dir * 1.2, -1.5 - rnd() * 1.5, 18, 2 + rnd() * 2, P[1], 2, .05);
      return;
    }
    c.globalAlpha = o.E;
    for (var i = 0; i < 9; i++) {
      var x = i * R * .28 * (.4 + t), h = R * (.5 + .5 * Math.sin(i * .9 - o.age * .32)) * (1 - i * .07) * o.E, w = R * .2;
      var g = c.createLinearGradient(0, -h, 0, 0); g.addColorStop(0, P[0]); g.addColorStop(.5, P[1]); g.addColorStop(1, P[2]);
      c.fillStyle = g; c.beginPath(); c.moveTo(x - w, 0); c.quadraticCurveTo(x - w * .2, -h * 1.1, x + w * .6, -h); c.quadraticCurveTo(x + w * .2, -h * .3, x + w, 0); c.fill();
    }
    glow(c, R * .5, -R * .2, R, P[1], .35 * o.E);
    if (o.age % 2 === 0) emit(o.wx + o.dir * rnd() * R * 1.2, o.wy - rnd() * R * .4, o.dir * 1.2, -1.5 - rnd() * 1.5, 18, 2 + rnd() * 2, P[1], 2, .05);
  };
  S.column = function (c, d, o) { // pillar / strike / eruption (v13.2 Kirin / Amaterasu / Fire / Water pillar physics)
    var P = PAL[d.el] || PAL.chakra, R = d.r * o.scale, punch = easeOutBack(clamp(o.t * 4.5, 0, 1));
    var h = R * 2.6 * clamp(o.t * 5, 0, 1), w = R * .55 * o.E, rnd = mul(o.seed);
    var fbCol = (d.el === 'lightning' ? 'kirin_hd'
      : ((d.el === 'ink' || d.el === 'dark') ? 'amaterasu_hd'
        : ((d.el === 'fire' || d.el === 'chakraR') ? 'mushroom_blast_hd'
          : (d.el === 'lava' ? 'lava_hd'
            : (d.el === 'water' ? 'water_splash_hd'
              : (d.el === 'wind' ? 'wind_hd'
                : (d.el === 'wood' ? 'wood_spike_hd'
                  : ((d.el === 'earth' || d.el === 'sand') ? 'crater_rocks_hd'
                    : (d.el === 'steel' ? 'ice_crystal_hd'
                      : (d.el === 'holy' ? 'burst_gold_hd' : 'burst_chakra_hd'))))))))));
    var colHd = resolveHdPart(d, o, fbCol);
    var phys = classifyPhysics(d, o, colHd);
    var isDark = (d.el === 'ink' || d.el === 'dark');
    var tw = R * 2.35 * (.92 + .08 * Math.sin(o.age * .35)) * Math.min(1.16, .62 + .46 * punch);
    var th = Math.max(R * 1.95, h * 1.04) * Math.min(1.14, .65 + .42 * punch);

    if (colHd !== 'crater_rocks_hd' && hdImg('crater_rocks_hd')) {
      drawHdSprite(c, 'crater_rocks_hd', 0, -R * .18, tw * 1.05, R * 1.05, 0, o.E * .72, 'source-over');
    }
    if (phys === 'lightning') {
      drawLightningPhysics(c, colHd, 0, -th * .48, tw, th, o, P, 'column');
      return;
    }
    if (phys === 'amaterasu' || phys === 'fire') {
      glow(c, 0, -th * .36, R * 1.35, phys === 'amaterasu' ? '#9333ea' : P[1], .48 * o.E);
      drawFlamePhysics(c, colHd, 0, -th * .46, tw, th, o, P, { isAmaterasu: phys === 'amaterasu', isLava: d.el === 'lava', vertical: true, hasTail: false });
      return;
    }
    if (phys === 'water') {
      glow(c, 0, -th * .36, R * 1.25, P[1], .45 * o.E);
      drawWaterPhysics(c, colHd, 0, -th * .46, tw, th, o, P, 'column');
      return;
    }
    if (colHd && hdImg(colHd)) {
      glow(c, 0, -th * .36, R * 1.25, P[1], .45 * o.E);
      drawHdWaveSlicesV(c, hdImg(colHd), 0, -th * .46, tw, th, 7, tw * .04, 4.2, o.age * .32, o.E * .98, 'source-over', .06);
      if (!isDark) {
        drawHdSprite(c, colHd, 0, -th * .48, tw * 1.07, th * 1.05, 0, o.E * .28, 'lighter');
      }
      return;
    }
    var g = c.createLinearGradient(0, 0, 0, -h); g.addColorStop(0, P[2]); g.addColorStop(.5, P[1]); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = o.E; c.fillStyle = g; c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(-w * .4, -h * .5, -w * .2, -h); c.lineTo(w * .2, -h); c.quadraticCurveTo(w * .4, -h * .5, w, 0); c.fill();
    glow(c, 0, 0, R, P[0], .7 * o.E); c.save(); c.translate(0, -h * .45); decor(c, d.el, w * 1.6, o.age, rnd, o.E, 9); c.restore();
  };
  S.ring = function (c, d, o) { // dome / array / shield / regen (v13.2 real physics, no fan-spinning fire/lightning)
    var P = PAL[d.el] || PAL.chakra, R = d.r * o.scale * (.6 + .4 * Math.min(1, o.t * 5)), rnd = mul(o.seed);
    var isDark = (d.el === 'ink' || d.el === 'dark');
    var fbRing = (d.el === 'water' ? 'water_splash_hd'
      : ((d.el === 'sand' || d.el === 'earth') ? 'sand_wave_hd'
        : (d.el === 'lava' ? 'lava_hd'
          : (d.el === 'fire' ? 'explosion_hd'
            : (d.el === 'lightning' ? 'lightning_hd'
              : ((d.el === 'chakraG' || d.el === 'wood') ? 'burst_green_hd'
                : (d.el === 'holy' ? 'burst_gold_hd'
                  : ((d.el === 'chakraR' || d.el === 'chakraP') ? 'burst_crimson_hd'
                    : (isDark ? 'kamui_hd' : 'burst_chakra_hd')))))))));
    var rHd = resolveHdPart(d, o, fbRing);
    var phys = classifyPhysics(d, o, rHd);
    c.save(); if (d.flat) c.scale(1, .35);
    glow(c, 0, 0, R * 1.2, P[2], .38 * o.E);

    if (phys === 'fire' || phys === 'amaterasu') {
      drawFlamePhysics(c, rHd, 0, 0, R * 2.15, R * 2.15, o, P, { isAmaterasu: phys === 'amaterasu', isLava: d.el === 'lava', vertical: true, hasTail: false });
      c.restore();
      return;
    }
    if (phys === 'lightning') {
      drawLightningPhysics(c, rHd, 0, 0, R * 2.15, R * 2.15, o, P, 'orb');
      c.globalAlpha = o.E * .85; c.strokeStyle = '#ffffff'; c.lineWidth = 2.5;
      c.beginPath(); c.arc(0, 0, R * 1.02, 0, TAU); c.stroke();
      c.restore();
      return;
    }
    if (phys === 'bijuudama') {
      drawBijuudamaPhysics(c, rHd, 0, 0, R * .88, o, P, true);
      c.restore();
      return;
    }
    if (phys === 'water') {
      drawWaterPhysics(c, rHd, 0, 0, R * 2.25, R * 2.0, o, P, 'wave');
      c.globalAlpha = o.E * .8; c.strokeStyle = P[0]; c.lineWidth = 2.5;
      c.beginPath(); c.arc(0, 0, R * 1.02, o.age * .1, o.age * .1 + TAU * .72); c.stroke();
      c.restore();
      return;
    }
    if (rHd && hdImg(rHd)) {
      var rsz = R * 2.15 * (.94 + .06 * Math.sin(o.age * .3));
      var isVortexRing = (rHd === 'kamui_hd' || rHd === 'burst_chakra_hd' || rHd === 'burst_crimson_hd' || rHd === 'burst_gold_hd' || rHd === 'burst_green_hd');
      if (isVortexRing) {
        // Counter-rotating chakra vortex rings + radial breathing
        drawHdSprite(c, rHd, 0, 0, rsz, rsz, 0, o.E * .86, 'source-over');
        drawHdSprite(c, rHd, 0, 0, rsz * 1.08, rsz * 1.08, 0, o.E * .24, isDark ? 'source-over' : 'lighter');
      } else {
        drawHdSprite(c, rHd, 0, 0, rsz, rsz * (rHd === 'sand_wave_hd' ? .78 : 1), 0, o.E * .88, 'source-over');
      }
      c.globalAlpha = o.E * .88;
      for (var k2 = 0; k2 < 2; k2++) {
        c.strokeStyle = P[k2]; c.lineWidth = 4 - k2 * 1.5;
        c.beginPath(); c.arc(0, 0, R * (1.02 - k2 * .09), o.age * .11 * (k2 % 2 ? -1 : 1), o.age * .11 * (k2 % 2 ? -1 : 1) + TAU * .78); c.stroke();
      }
      c.restore();
      return;
    }
    c.globalAlpha = o.E; for (var k = 0; k < 3; k++) { c.strokeStyle = P[k]; c.lineWidth = 6 - k * 2; c.beginPath(); c.arc(0, 0, R * (1 - k * .06), o.age * .07 * (k % 2 ? -1 : 1), o.age * .07 * (k % 2 ? -1 : 1) + TAU * .8); c.stroke(); }
    decor(c, d.el, R * .8, o.age, rnd, o.E, 10); c.restore();
  };
  S.shatter = function (c, d, o) { // guard shield break (v13.2 HD ice_shatter_hd + scale-punch)
    var P = PAL[d.el] || PAL.chakra, R = d.r * o.scale, t = o.t;
    if (o.age === 1) for (var i = 0; i < 16; i++) { var a = i / 16 * TAU, v = 3 + Math.random() * 4; emit(o.wx + Math.cos(a) * R * .7, o.wy + Math.sin(a) * R * .8, Math.cos(a) * v, Math.sin(a) * v - 1, 34, 5 + Math.random() * 5, P[i % 3], 3, .2); }
    var shHd = resolveHdPart(d, o, 'ice_shatter_hd');
    if (shHd && hdImg(shHd)) {
      var punch = easeOutBack(clamp(t * 5, 0, 1));
      var ssz = R * (2.1 + t * .9) * Math.min(1.2, punch);
      drawHdSprite(c, shHd, 0, 0, ssz, ssz, 0, o.E * (1 - t * .55), 'source-over');
      drawHdSprite(c, shHd, 0, 0, ssz * 1.12, ssz * 1.12, 0, o.E * .30 * (1 - t), 'lighter');
      if (t < .25 && hdImg('hit_spark_hd')) drawHdSprite(c, 'hit_spark_hd', 0, 0, R * 1.9, R * 1.9, 0, (1 - t / .25) * .9, 'lighter');
      c.globalAlpha = o.E * (1 - t); c.strokeStyle = P[0]; c.lineWidth = Math.max(1.5, 4 * (1 - t));
      c.beginPath(); c.arc(0, 0, R * (1 + t * .65), 0, TAU); c.stroke();
      return;
    }
    c.globalAlpha = o.E * (1 - t); c.strokeStyle = P[0]; c.lineWidth = 3;
    var rr = R * (1 + t * .5), rnd = mul(o.seed); c.beginPath();
    for (var j = 0; j < 12; j++) { var aa = j / 12 * TAU, rj = rr * (.9 + rnd() * .15); c.lineTo(Math.cos(aa) * rj, Math.sin(aa) * rj * 1.15); } c.closePath(); c.stroke();
    for (var k = 0; k < 6; k++) { var ak = k / 6 * TAU + rnd(); c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(ak) * rr * t * 3, Math.sin(ak) * rr * t * 3); c.stroke(); }
    if (t < .15) glow(c, 0, 0, R * 1.5, P[0], 1 - t / .15);
  };
  S.spark = function (c, d, o) { // hit sparks & star projectiles (v13.2 Rasenshuriken & Lightning physics)
    var P = PAL[d.el] || PAL.steel, R = d.r * o.scale, t = o.t, rnd = mul(o.seed);
    var fbSp = (d.el === 'lightning' ? 'lightning_hd' : (d.el === 'chakra' ? 'burst_chakra_hd' : 'hit_spark_hd'));
    var spHd = resolveHdPart(d, o, fbSp);
    var phys = classifyPhysics(d, o, spHd);

    if (phys === 'rasenshuriken' || phys === 'rasengan') {
      drawRasenganPhysics(c, spHd, 0, 0, R * 1.05, o, P, phys === 'rasenshuriken');
      return;
    }
    if (phys === 'lightning') {
      drawLightningPhysics(c, spHd, 0, 0, R * 2.35, R * 2.35, o, P, 'burst');
      if (o.age === 1) for (var jl = 0; jl < (d.sparks || 9); jl++) { var aal = rnd() * TAU, vl = 3.5 + rnd() * 5.5; emit(o.wx, o.wy, Math.cos(aal) * vl, Math.sin(aal) * vl, 12 + rnd() * 8, 2, jl % 2 ? '#ffffff' : P[1], 1, 0); }
      return;
    }
    if (spHd && hdImg(spHd)) {
      var isProj = /kamui|shuriken|paper|magatama|yasaka/i.test(spHd);
      glow(c, 0, 0, R * (isProj ? 1.85 : 1.35), P[1], o.E * .6);
      if (/magatama|yasaka/i.test(spHd)) {
        drawHdGhostTrail(c, spHd, 0, 0, R * 2.1, R * 2.6, o.age * .24, o.E * .98, R * .5, 0, 2, false);
      } else if (isProj) {
        var ssz = R * 2.75;
        if (/paper/i.test(spHd)) {
          drawHdWaveSlicesH(c, hdImg(spHd), 0, 0, ssz * 1.15, ssz * .92, 6, R * .14, 4.5, o.age * .36, o.E * .98, 'source-over', .08);
        } else {
          drawHdSpinCore(c, spHd, 0, 0, ssz, ssz, o.age * .34, o.E * .98, d.el === 'dark' || d.el === 'ink', 1.10);
        }
      } else {
        var punch = easeOutBack(clamp(t * 5.2, 0, 1));
        var hsz = R * 2.45 * Math.min(1.22, punch);
        var hRot = rnd() * TAU;
        drawHdSprite(c, spHd, 0, 0, hsz, hsz, hRot, o.E * .98, 'source-over');
        drawHdSprite(c, spHd, 0, 0, hsz * 1.14, hsz * 1.14, hRot, o.E * .38, 'lighter');
      }
      if (o.age === 1 && !isProj) for (var j2 = 0; j2 < (d.sparks || 7); j2++) { var aa2 = rnd() * TAU, v2 = 3 + rnd() * 5; emit(o.wx, o.wy, Math.cos(aa2) * v2, Math.sin(aa2) * v2, 12 + rnd() * 8, 2, P[j2 % 2], 1, .1); }
      return;
    }
    glow(c, 0, 0, R * (.8 + t), P[1], o.E * .8); c.globalAlpha = o.E; c.fillStyle = P[0];
    var n = d.n || 4, rot = rnd() * TAU; c.save(); c.rotate(rot); c.beginPath();
    for (var i = 0; i < n * 2; i++) { var a = i / (n * 2) * TAU, rr = i % 2 ? R * .12 : R * (.9 + t * .5) * (i % 4 === 0 ? 1 : .6); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.fill(); c.restore();
    if (o.age === 1) for (var j = 0; j < (d.sparks || 7); j++) { var aa = rnd() * TAU, v = 3 + rnd() * 5; emit(o.wx, o.wy, Math.cos(aa) * v, Math.sin(aa) * v, 12 + rnd() * 8, 2, P[j % 2], 1, .1); }
  };
  S.dust = function (c, d, o) { // landing & dash dust (v13.1 HD dust_puff_hd billowing clouds)
    var R = d.r * o.scale, t = clamp(o.t, 0, 1);
    if (hdImg('dust_puff_hd')) {
      var a = t < .55 ? .82 : clamp((1 - (t - .55) / .45) * .82, 0, .82);
      if (a > .02) {
        var sp = (d.spread || 1) * R * (.55 + t * 1.35);
        var sz = R * (1.85 + t * 1.15);
        drawHdSprite(c, 'dust_puff_hd', -sp, -sz * .22 - t * 8, sz, sz * .78, -t * .35, a, 'source-over');
        drawHdSprite(c, 'dust_puff_hd', sp, -sz * .22 - t * 8, sz * .92, sz * .72, t * .35, a * .88, 'source-over');
      }
    }
    if (o.age === 1) for (var i = 0; i < (d.n || 9); i++) emit(o.wx + (Math.random() - .5) * 24, o.wy, (Math.random() - .5) * 3 * (d.spread || 1), -Math.random() * 1.8, 30 + Math.random() * 20, 6 + Math.random() * 8, d.col || '#cbb797', 0, -.02, false);
  };
  S.speed = function (c, d, o) {
    var P = PAL[d.el], R = d.r * o.scale, rnd = mul(o.seed); c.globalAlpha = o.E * .8;
    for (var i = 0; i < 14; i++) { var y = (rnd() - .5) * R * 1.4, l = R * (.6 + rnd()), x0 = -R * .3 + (rnd() * R) - o.age * (6 + rnd() * 4); x0 = ((x0 % (R * 2)) + R * 2) % (R * 2) - R; c.strokeStyle = P[i % 2]; c.lineWidth = 1 + rnd() * 2; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 - l * .5, y); c.stroke(); }
  };
  S.summon = function (c, d, o) { // stylized summons & beasts (v13.2 real water-dragon / lightning-hound / fire-dragon physics)
    var P = PAL[d.el] || PAL.chakra, R = d.r * o.scale, t = o.t, rise = clamp(t * 4, 0, 1), an = d.animal;
    var lunge = Math.sin(clamp((t - .15) / .5, 0, 1) * Math.PI) * R * .4;
    var fbSum = (an === 'slug' ? 'katsuyu_hd'
      : (an === 'shark' ? 'shark_hd'
        : (an === 'toad' ? 'toad_hd'
          : (an === 'hands' ? 'buddha_hd'
            : (an === 'snake' ? 'snake_hd'
              : (an === 'wolf' ? (d.el === 'lightning' ? 'wolf_lightning_hd' : (d.el === 'water' ? 'dragon_water_hd' : (d.el === 'wind' ? 'wind_hd' : 'dragon_crimson_hd')))
                : (an === 'bird' ? (d.el === 'ink' ? 'crows_hd' : (d.el === 'holy' ? 'clay_birds_hd' : (d.el === 'steel' ? 'paper_storm_hd' : 'dragon_fire_hd')))
                  : (an === 'dragon' ? ((d.el === 'water' || d.el === 'wind' || d.el === 'chakra') ? 'dragon_water_hd' : (d.el === 'chakraR' ? 'dragon_crimson_hd' : (d.el === 'wood' ? 'wood_spike_hd' : 'dragon_fire_hd')))
                    : 'crows_hd'))))))));
    var sumHd = resolveHdPart(d, o, fbSum);
    var phys = classifyPhysics(d, o, sumHd);
    if (sumHd && hdImg(sumHd)) {
      var isRising = /toad|buddha|katsuyu|wood_spike|golem|deity_gate|pillar|wall|pyramid|cube|scroll|avatar_arms|kurama_slam/i.test(sumHd);
      var isLunging = /shark|dragon|wolf|hound|snake|hydra|manda|bird|phoenix|tiger|lion|clay|beast|fox|dog/i.test(sumHd);
      var punch = easeOutBack(rise);
      c.save();
      c.translate(isRising ? lunge * .25 : lunge, isRising ? (1 - rise) * R * .48 : 0);
      glow(c, 0, -R * .38, R * 1.15, P[2], .42 * o.E);
      if (isRising && t < .45 && hdImg('smoke_hd')) {
        drawHdSprite(c, 'smoke_hd', 0, -R * .12, R * 1.9 * (1 + t), R * 1.25 * (1 + t), 0, (1 - t / .45) * .68, 'source-over');
      }
      var sw = R * (isLunging ? 2.42 : 2.2) * Math.min(1.12, .68 + .38 * punch);
      var sh = R * (isRising ? 2.1 : 1.78) * Math.min(1.12, .68 + .38 * punch);

      if (phys === 'water') {
        drawWaterPhysics(c, sumHd, 0, -sh * .38, sw, sh, o, P, 'beast');
      } else if (phys === 'lightning') {
        drawLightningPhysics(c, sumHd, 0, -sh * .38, sw, sh, o, P, 'beast');
      } else if (phys === 'fire' || phys === 'amaterasu') {
        drawFlamePhysics(c, sumHd, 0, -sh * .38, sw, sh, o, P, { isAmaterasu: phys === 'amaterasu', isLava: d.el === 'lava', vertical: false, hasTail: true, tailMult: 1.15 });
      } else if (/snake|hydra|manda|tail|tentacle|chain/i.test(sumHd)) {
        // Slithering sinusoidal wave motion along serpent/chain/tail length
        drawHdWaveSlicesH(c, hdImg(sumHd), 0, -sh * .38, sw, sh, 9, sh * .10, 6.2, o.age * .44, o.E * .98, 'source-over', .08);
      } else if (/crow|paper|petal|bug|insect|swarm|puppet/i.test(sumHd)) {
        // Fluttering flock drift (zero pinwheel rotation!)
        var bob1 = Math.sin(o.age * .34) * R * .10, bob2 = Math.cos(o.age * .42) * R * .12;
        drawHdSprite(c, sumHd, -R * .32, -sh * .46 + bob2, sw * .84, sh * .84, Math.sin(o.age * .25) * .06, o.E * .55, 'source-over');
        drawHdSprite(c, sumHd, 0, -sh * .38 + bob1, sw, sh, -Math.sin(o.age * .22) * .05, o.E * .98, 'source-over');
      } else if (isLunging) {
        drawHdGhostTrail(c, sumHd, 0, -sh * .38, sw, sh, 0, o.E * .98, R * .42, 0, 2, d.el === 'ink' || d.el === 'dark');
      } else {
        var breathY = 1 + .04 * Math.sin(o.age * .28);
        drawHdSprite(c, sumHd, 0, -sh * .38, sw, sh * breathY, 0, o.E * .98, 'source-over');
      }
      c.restore();
      return;
    }
    c.save(); c.translate(lunge, (1 - rise) * R * .6);
    glow(c, 0, -R * .3, R * 1.1, P[2], .45 * o.E);
    var body = rgba(P[2], .85 * o.E), lit = P[1];
    c.globalAlpha = 1; c.fillStyle = body; c.strokeStyle = lit; c.lineWidth = 2.5;
    var wob = Math.sin(o.age * .3);
    c.beginPath();
    if (an === 'snake' || an === 'dragon') {
      var segs = 18, pts = [];
      for (var i = 0; i <= segs; i++) { var u = i / segs; pts.push([-R * 1.3 + u * R * 2.2, -R * .35 - Math.sin(u * 7 - o.age * .2) * R * .22 * (1 - u * .3) - u * R * .25]); }
      for (i = 0; i <= segs; i++) { var w = (an === 'dragon' ? 7 : 5) * o.scale * (.4 + (i / segs) * 1.2); if (i === 0) c.moveTo(pts[i][0], pts[i][1] - w); else c.lineTo(pts[i][0], pts[i][1] - w); }
      for (i = segs; i >= 0; i--) c.lineTo(pts[i][0], pts[i][1] + (an === 'dragon' ? 7 : 5) * o.scale * (.4 + (i / segs) * 1.2));
      c.closePath(); c.fill(); c.stroke();
      var hp = pts[segs], hs = R * .2; c.beginPath(); c.moveTo(hp[0] - hs * .3, hp[1] - hs * .8); c.lineTo(hp[0] + hs * 1.4, hp[1] - hs * .1); c.lineTo(hp[0] - hs * .3, hp[1] + hs * .8); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = PAL.holy[0]; c.beginPath(); c.arc(hp[0] + hs * .3, hp[1] - hs * .25, 2.5, 0, TAU); c.fill();
    } else if (an === 'shark') {
      c.moveTo(-R, -R * .2); c.quadraticCurveTo(-R * .2, -R * .75 - wob * 4, R * .9, -R * .25); c.lineTo(R * 1.1, -R * .15); c.quadraticCurveTo(R * .3, R * .1, -R * .2, 0); c.quadraticCurveTo(-R * .6, 0, -R, -R * .2); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-R * .1, -R * .55); c.lineTo(-R * .35, -R * 1.05); c.lineTo(R * .2, -R * .6); c.fill(); c.stroke();
      c.fillStyle = P[0]; c.beginPath(); for (i = 0; i < 5; i++) { c.moveTo(R * (.55 + i * .1), -R * .2); c.lineTo(R * (.6 + i * .1), -R * .05); c.lineTo(R * (.65 + i * .1), -R * .2); } c.fill();
      c.beginPath(); c.arc(R * .6, -R * .38, 3, 0, TAU); c.fill();
    } else if (an === 'toad') {
      c.ellipse(0, -R * .5, R * .75, R * .5, 0, 0, TAU); c.fill(); c.stroke();
      c.beginPath(); c.arc(R * .45, -R * .95, R * .16, 0, TAU); c.arc(R * .15, -R * .98, R * .16, 0, TAU); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-R * .6, -R * .15); c.lineTo(-R * .95, 0); c.lineTo(-R * .2, 0); c.fill(); c.beginPath(); c.moveTo(R * .5, -R * .15); c.lineTo(R * .95, 0); c.lineTo(R * .2, 0); c.fill();
      c.fillStyle = PAL.holy[0]; c.beginPath(); c.arc(R * .45, -R * .97, 3, 0, TAU); c.arc(R * .15, -R * 1, 3, 0, TAU); c.fill();
    } else if (an === 'slug') {
      for (i = 0; i < 6; i++) { var u2 = i / 5; c.beginPath(); c.ellipse(-R * .9 + u2 * R * 1.5, -R * (.28 + .22 * Math.sin(u2 * 3.1 + o.age * .15)), R * (.34 - u2 * .06), R * (.26 - u2 * .03), 0, 0, TAU); c.fill(); c.stroke(); }
      c.beginPath(); c.moveTo(R * .5, -R * .55); c.lineTo(R * .68, -R * .9); c.moveTo(R * .62, -R * .5); c.lineTo(R * .88, -R * .78); c.stroke();
      c.fillStyle = P[0]; c.beginPath(); c.arc(R * .68, -R * .9, 3, 0, TAU); c.arc(R * .88, -R * .78, 3, 0, TAU); c.fill();
    } else if (an === 'bird') {
      c.moveTo(-R * .9, -R * .45 + wob * 8); c.quadraticCurveTo(-R * .2, -R * .95 - wob * 10, R * .35, -R * .5);
      c.lineTo(R * .95, -R * .42); c.lineTo(R * .45, -R * .22); c.quadraticCurveTo(-R * .1, -R * .05 + wob * 6, -R * .85, -R * .25); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-R * .15, -R * .5); c.quadraticCurveTo(-R * .45, -R * 1.15 - wob * 12, R * .15, -R * .85); c.stroke();
      c.fillStyle = P[0]; c.beginPath(); c.arc(R * .58, -R * .44, 2.5, 0, TAU); c.fill();
    } else if (an === 'wolf') {
      c.moveTo(-R * .8, -R * .3); c.quadraticCurveTo(-R * .2, -R * .9, R * .5, -R * .55); c.lineTo(R * .95, -R * .5); c.lineTo(R * .6, -R * .3); c.lineTo(R * .5, 0); c.lineTo(R * .3, -R * .2); c.lineTo(-R * .4, -R * .15); c.lineTo(-R * .5, 0); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(R * .45, -R * .55); c.lineTo(R * .5, -R * .85); c.lineTo(R * .65, -R * .55); c.fill();
    } else if (an === 'hands') {
      for (i = -2; i <= 2; i++) { c.save(); c.rotate(i * .22); c.beginPath(); c.moveTo(-R * .08, 0); c.lineTo(-R * .1, -R * (.6 + .15 * Math.cos(i))); c.lineTo(R * .1, -R * (.6 + .15 * Math.cos(i))); c.lineTo(R * .08, 0); c.fill(); c.stroke(); c.restore(); }
    } else { // bug swarm
      var rr = mul(o.seed); c.fillStyle = P[1]; for (i = 0; i < 40; i++) { var ax = (rr() - .5) * R * 2, ay = -rr() * R * .9 + Math.sin(o.age * .4 + i) * 4; c.fillRect(ax, ay, 3, 2); }
    }
    c.restore();
    decor(c, d.el, R * .9, o.age, mul(o.seed), o.E * .6, 6);
  };
  S.eyes = function (c, d, o) { // kamui / vortex / kaiten / lotus (v13.2 vortex physics, zero fire fan-spin)
    var P = PAL[d.el] || PAL.dark, R = d.r * o.scale;
    var isDark = (d.el === 'dark' || d.el === 'ink');
    var fbEyes = ((d.el === 'wind' || d.el === 'chakraG') ? 'wind_hd'
      : (d.el === 'fire' ? 'fireball_hd'
        : (d.el === 'sand' ? 'sand_wave_hd'
          : ((d.el === 'chakra' || d.el === 'steel') ? 'rasengan_hd'
            : (d.el === 'chakraR' ? 'burst_crimson_hd' : 'kamui_hd')))));
    var vHd = resolveHdPart(d, o, fbEyes);
    var phys = classifyPhysics(d, o, vHd);

    if (phys === 'fire' || phys === 'amaterasu') {
      glow(c, 0, 0, R * 1.4, P[2], .55 * o.E);
      drawFlamePhysics(c, vHd, 0, 0, R * 2.3, R * 2.3, o, P, { isAmaterasu: phys === 'amaterasu', isLava: d.el === 'lava', vertical: true, hasTail: false });
      return;
    }
    if (phys === 'rasengan' || phys === 'rasenshuriken' || d.el === 'wind' || d.el === 'chakra' || d.el === 'chakraG') {
      drawRasenganPhysics(c, vHd, 0, 0, R * .92, o, P, false);
      return;
    }
    if (vHd && hdImg(vHd)) {
      var breathe = 1 + .08 * Math.sin(o.age * .35);
      var vsz = R * 2.3 * breathe;
      glow(c, 0, 0, R * 1.35, P[2], .58 * o.E);
      // Space-distortion Kamui / vortex interference ellipses + counter-rotating spiral
      c.save();
      for (var kw = 0; kw < 2; kw++) {
        c.save();
        c.rotate(o.age * (kw === 0 ? .12 : -.16) + kw * 1.1);
        c.strokeStyle = kw === 0 ? P[1] : P[0];
        c.lineWidth = Math.max(1.6, R * .045);
        c.globalAlpha = o.E * .55;
        c.beginPath(); c.ellipse(0, 0, R * 1.25, R * (.62 + .16 * Math.sin(o.age * .3 + kw)), 0, 0, TAU); c.stroke();
        c.restore();
      }
      c.restore();
      drawHdSpinCore(c, vHd, 0, 0, vsz, vsz, o.age * (vHd === 'kamui_hd' ? .22 : .16), o.E * .98, isDark, 1.12);
      glow(c, 0, 0, R * .35, P[0], o.E * .65);
      return;
    }
    glow(c, 0, 0, R * 1.3, P[2], .7 * o.E); c.globalAlpha = o.E; c.strokeStyle = P[1]; c.lineWidth = 3;
    for (var k = 0; k < 3; k++) { c.beginPath(); for (var q = 0; q < 28; q++) { var a = q * .28 + k * TAU / 3 + o.age * .12, r = R * q / 28 * .95; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.stroke(); }
    glow(c, 0, 0, R * .3, P[0], o.E);
  };

  // ---------- effect definitions ----------
  var D = {};
  function def(id, shape, el, r, dur, extra) { var o = extra || {}; o.kind = id; o.shape = shape; o.el = el; o.r = r; o.dur = dur; D[id] = o; }
  // generic library
  ['fire', 'water', 'wind', 'lightning', 'earth', 'sand', 'lava', 'ink', 'chakra', 'wood', 'dark', 'holy'].forEach(function (e) {
    def('orb_' + e, 'orb', e, 32, 50, { trail: 1, rim: 1 });
    def('burst_' + e, 'burst', e, 70, 36, { rim: 1 });
    def('slash_' + e, 'slash', e, 70, 20, { rim: 1 });
    def('beam_' + e, 'beam', e, 40, 40, { rim: 1 });
    def('wave_' + e, 'wave', e, 60, 46, { rim: 1 });
    def('column_' + e, 'column', e, 50, 44, { rim: 1 });
    def('dome_' + e, 'ring', e, 70, 50, { rim: 1 });
  });
  def('slash_steel', 'slash', 'steel', 64, 18, { rim: 1 }); def('slash_chakra', 'slash', 'chakra', 70, 20, { rim: 1 });
  def('sphere_blue', 'orb', 'chakra', 26, 50, { trail: 1, hd: 'rasengan_hd' }); def('sphere_red', 'orb', 'chakraR', 26, 50, { trail: 1, hd: 'bijuudama_hd' });
  def('sphere_purple', 'orb', 'chakraP', 26, 50, { trail: 1, hd: 'bijuudama_hd' }); def('sphere_green', 'orb', 'chakraG', 26, 50, { trail: 1, hd: 'rasenshuriken_hd' });
  def('summon_slug', 'summon', 'chakra', 64, 56, { animal: 'slug' }); def('summon_toad', 'summon', 'earth', 68, 56, { animal: 'toad' });
  def('summon_snake', 'summon', 'dark', 72, 56, { animal: 'snake' }); def('summon_shark', 'summon', 'water', 70, 50, { animal: 'shark' });
  def('summon_wolf', 'summon', 'wind', 60, 50, { animal: 'wolf' }); def('summon_dragon_fire', 'summon', 'fire', 78, 56, { animal: 'dragon' });
  def('summon_dragon_water', 'summon', 'water', 78, 56, { animal: 'dragon' }); def('summon_hands', 'summon', 'holy', 70, 56, { animal: 'hands' });
  def('summon_bugs', 'summon', 'bug', 70, 56, { animal: 'bugs' });
  def('guard_shatter', 'shatter', 'chakra', 52, 38, { rim: 1 });
  def('hit_light', 'spark', 'steel', 30, 16, { n: 4, sparks: 5 }); def('hit_heavy', 'spark', 'fire', 52, 22, { n: 5, sparks: 10, rim: 1 });
  def('hit_counter', 'spark', 'chakra', 56, 24, { n: 6, sparks: 12, rim: 1 }); def('hit_lightning', 'spark', 'lightning', 46, 20, { n: 8, sparks: 10, rim: 1 });
  def('dust_land', 'dust', 'earth', 20, 40, { n: 9, spread: 1.4 }); def('dust_dash', 'dust', 'earth', 16, 36, { n: 6, spread: .8 });
  def('dust_big', 'dust', 'earth', 24, 50, { n: 16, spread: 2.2 });
  def('speed_lines', 'speed', 'steel', 90, 24, {}); def('speed_wind', 'speed', 'wind', 90, 26, {});
  def('vortex_kamui', 'eyes', 'dark', 54, 50, { rim: 1 });
  def('smoke_puff_anime', 'smoke', 'steel', 46, 26, { opaque: 1 });
  def('sub_log_hd', 'log', 'wood', 30, 46, { opaque: 1 });

  // existing projectile kinds -> animation (shape defs with overrides)
  var REG = {
    amaterasu: 'orb_ink', bagua64Array: 'dome_chakra', beastClaw: 'slash_chakra', buddhaHands: 'summon_hands', bugSphere: 'orb_wood', bugSwarm: 'summon_bugs',
    chidori: 'orb_lightning', cube: 'dome_earth', fangDrill: 'orb_wind', fireball: 'orb_fire', fireDragon: 'summon_dragon_fire', gateSteamBurst: 'burst_water',
    groundSlamWave: 'wave_earth', humanBoulder: 'orb_earth', indrasBow: 'beam_lightning', kaitenDome: 'dome_chakra', kirinArc: 'column_lightning',
    kunaiFanRain: 'slash_steel', leafWhirlwind: 'orb_wind', lotusCyclone: 'column_wind', mindTransferWave: 'wave_dark', morningPeacock: 'beam_fire',
    nightDragonCrimson: 'beam_holy', paperBombTag: 'burst_fire', rasengan: 'sphere_blue', sakuraBurst: 'burst_chakra', sakuraStormUlt: 'column_wind',
    sandClawGrab: 'wave_sand', sandShieldRing: 'dome_sand', sandWave: 'wave_sand', shadowStitch: 'wave_ink', shadowStrangle: 'orb_ink', shuriken: 'slash_steel',
    sixTailsBijuudamaUlt: 'sphere_purple', sixTailsClaw: 'slash_chakra', sixTailsOrb: 'sphere_purple', summonBlastUlt: 'burst_chakra', twinDragonScrolls: 'summon_dragon_water',
    twinLions: 'slash_chakra', airPalm: 'wave_chakra', waterDragonV2: 'summon_dragon_water', wolfWhirlwind: 'summon_wolf',
    // extra aliases for upcoming moves (summons, elements, smoke, substitution log, combo_profiles basic/hook projs)
    smoke_puff: 'smoke_puff_anime', sub_log: 'sub_log_hd',
    slug: 'summon_slug', toad: 'summon_toad', snake: 'summon_snake', shark: 'summon_shark', lava: 'wave_lava', sand: 'wave_sand', ink: 'orb_ink',
    rasenshuriken: 'orb_wind', susanoo: 'dome_chakra', explosion: 'burst_fire', kamui: 'vortex_kamui', lightning: 'beam_lightning', water: 'wave_water', fire: 'orb_fire',
    aoe: 'burst_chakra', chakraArm: 'summon_hands', groundTrail: 'wave_earth', kunai: 'slash_steel', lionFist: 'slash_chakra',
    paper: 'paperShuriken', pillar: 'column_earth', sandClaw: 'wave_sand', susanooWave: 'slash_chakra', waterdragon: 'summon_dragon_water'
  };
  // kinds that should be drawn translucent-flat or w/ custom scale
  var SCALE = { fireDragon: 1.3, waterDragonV2: 1.3, sixTailsBijuudamaUlt: 2.2, rasengan: 1, kirinArc: 1.4, sakuraStormUlt: 1.6, buddhaHands: 1.3, summonBlastUlt: 1.6 };

  // __V12_KINDS_BEGIN__
  var V12_KINDS = {"acrobatSevenBlades":["slash","lightning",66,22],"adultAirKagutsuchi":["slash","ink",66,22],"adultFlameSword":["slash","ink",66,22],"adultSusanooCleaver":["slash","chakraP",66,22],"adultSwordWave":["slash","chakraP",66,22],"airAlmightyPush":["ring","chakra",66,50],"airBombBlastDance":["eyes","fire",48,50],"airCherryDiveSlam":["burst","chakraR",66,40],"airChidoriSpear":["beam","lightning",48,40],"airDeityGates":["column","chakraR",48,50],"airDestroyerFlame":["orb","fire",32,50],"airGuillotineDrop":["wave","lightning",66,50],"airHaloDance":["orb","fire",32,50],"airHeavenlyKick":["column","holy",48,50],"airInkBombBirds":["summon","ink",68,52,"bird"],"airIronSandRain":["slash","ink",66,22],"airKagutsuchiArrow":["orb","ink",32,50],"airKikaichuDive":["summon","dark",68,52,"bugs"],"airKikaichuOrbKid":["orb","dark",32,50],"airKunaiBombDrop":["burst","fire",66,40],"airKunaiFanKid":["slash","steel",66,22],"airKunaiRain":["slash","steel",66,22],"airLionBarrage":["burst","steel",66,40],"airPalmWave":["ring","chakra",66,50],"airPaperBombDrop":["burst","fire",66,40],"airPaperBombKunai":["burst","fire",66,40],"airPrimaryLotus":["eyes","wind",48,50],"airPrimaryLotusKid":["eyes","wind",48,50],"airSageRasenShuriken":["spark","holy",32,22],"airSaradaFireball":["orb","fire",32,50],"airSilverWheel":["eyes","chakraG",48,50],"airSixTailsOrb":["orb","chakraR",32,50],"airSusanooArrow":["beam","chakraP",48,40],"airTruthSeekerBarrage":["orb","ink",32,50],"airWaterGreatSword":["slash","water",66,22],"airWaterSeveringWave":["beam","water",48,40],"airWindScythe":["slash","wind",66,22],"allKillingAshBones":["slash","steel",66,22],"almightyPush":["ring","chakra",66,50],"amaterasuFlames":["orb","ink",32,50],"amenotejikaraSlash":["slash","chakraP",66,22],"anbuAirRaikiriDive":["beam","lightning",48,40],"anbuSilentFlash":["slash","steel",66,22],"ashuraAirWindOrbs":["orb","chakra",32,50],"ashuraAvatarArms":["summon","holy",68,52,"hands"],"ashuraWindOrbs":["orb","chakra",32,50],"asumaAirHienCross":["slash","wind",66,22],"asuraMissileSalvo":["slash","fire",66,22],"baryonAirMeteorJab":["burst","chakraR",66,40],"baryonFinalFlare":["column","chakraR",48,50],"baryonJab":["burst","chakraR",66,40],"baryonRasenBurst":["burst","chakraR",66,40],"baryonTailWhip":["summon","chakraR",68,52,"snake"],"bashosenElemental":["orb","fire",32,50],"beastMarkingSpray":["ring","chakraP",66,50],"beetleSphere":["orb","dark",32,50],"blackReceiverRod":["slash","ink",66,22],"blackSecretMachine":["column","chakraP",48,50],"bloodScythe":["slash","chakraR",66,22],"bodyFlickerMirage":["slash","fire",66,22],"boilAcidVapor":["ring","lava",66,50],"boilMistCloud":["ring","lava",66,50],"bombBlastDance":["eyes","fire",48,50],"borutoAirVanishingRasen":["orb","chakra",32,50],"borutoStream":["beam","lightning",48,40],"brackenBoneForest":["column","steel",48,50],"buddhaHands":["summon","holy",68,52,"hands"],"burningAshCloud":["ring","fire",66,50],"butterflyBombFist":["burst","chakraR",66,40],"c2ClayDragon":["summon","holy",68,52,"dragon"],"c3Dragon":["orb","holy",32,50],"c4Karura":["burst","holy",66,40],"camelliaBoneSword":["slash","steel",66,22],"chainSickleSpin":["eyes","steel",48,50],"chakraScalpel":["slash","chakra",66,22],"chakraTrenchSlash":["slash","wind",66,22],"cherryBlossomImpactUlt":["column","chakraR",48,50],"cherryBlossomPunch":["burst","chakraR",66,40],"cherryGroundShatter":["wave","chakraR",66,50],"chibakuCore":["orb","earth",32,50],"chidoriSpear":["beam","lightning",48,40],"chidoriStream":["ring","lightning",66,50],"chidoriThrust":["beam","lightning",48,40],"chojiAirBoulderDrop":["orb","earth",32,50],"chojiKidAirSpikyDrop":["orb","steel",32,50],"clayBird":["summon","holy",68,52,"bird"],"claySpider":["burst","holy",66,40],"clematisBoneDrill":["beam","steel",48,40],"cloneRush":["burst","holy",66,40],"cm2AirOnyxMeteor":["beam","dark",48,40],"cm2BlackChidori":["beam","dark",48,40],"cm2OnyxBlast":["orb","dark",32,50],"cm2WingRush":["slash","dark",66,22],"crowCloneFeint":["summon","ink",68,52,"bird"],"crystalIceMirrorsUlt":["column","water",48,50],"daikokutenStorm":["column","ink",48,50],"deepForestBloom":["wave","wood",66,50],"deidaraAirClayBombing":["summon","holy",68,52,"bird"],"deityGates":["column","chakraR",48,50],"demonMistExecution":["slash","chakraR",66,22],"dharmaRing":["ring","holy",66,50],"dmsAirKamuiShuriken":["spark","dark",32,22],"dmsSusanooSlash":["slash","chakra",66,22],"dragonFlameJutsu":["summon","fire",68,52,"dragon"],"drunkenFistFlurry":["burst","holy",66,40],"dustBeam":["beam","steel",48,40],"dustCubeTrap":["ring","steel",66,50],"dustDetachmentCube":["column","steel",48,50],"dynamicEntry":["burst","chakraG",66,40],"earthSpearFist":["burst","earth",66,40],"edoItachiAirYasaka":["spark","chakraR",32,22],"edoMinatoAirRaijinDrop":["orb","holy",32,50],"edoNagatoAirMissile":["slash","fire",66,22],"eightBranchesHydra":["summon","steel",68,52,"snake"],"eightTailsTwister":["eyes","chakraR",48,50],"eightTrigrams128":["ring","steel",66,50],"eightTrigrams64":["ring","chakra",66,50],"eightyGodsVacuum":["burst","steel",66,40],"enmaStaffStrike":["slash","holy",66,22],"executionerCleave":["slash","steel",66,22],"expansiveTruthOrb":["orb","ink",32,50],"falseDarkness":["beam","lightning",48,40],"fangOverFang":["eyes","sand",48,50],"fingerBoneBullets":["slash","steel",66,22],"fiveElementsCombo":["beam","holy",48,40],"fiveFeedingSharks":["summon","water",68,52,"shark"],"flowerPetalShuriken":["wave","chakraR",66,50],"fourCrimsonBarrier":["column","chakraR",48,50],"frogKataPalm":["burst","holy",66,40],"ftgKunaiThrow":["slash","holy",66,22],"ftgMutualSlash":["beam","chakra",48,40],"ftgSlice":["slash","steel",66,22],"gaaraAirSandHail":["slash","sand",66,22],"gaaraKidAirSandShuriken":["slash","sand",66,22],"gamabuntaOilFlame":["orb","fire",32,50],"gate6LeeAirLotus":["eyes","chakraG",48,50],"gate6PeacockRush":["orb","chakraG",32,50],"gateSteamAura":["burst","chakraG",66,40],"gedoChainBind":["summon","chakraP",68,52,"snake"],"gentleFistStep":["summon","chakraP",68,52,"hands"],"goemonOilFire":["beam","fire",48,40],"goldenWheelSlice":["beam","holy",48,40],"grandFireball":["orb","fire",32,50],"guidingThunder":["ring","holy",66,50],"guillotineDrop":["wave","lightning",66,50],"gunbaiReflect":["ring","chakraP",66,50],"guyAirDynamicEntry":["burst","chakraG",66,40],"guyGate8AirSekizoDive":["burst","chakraR",66,40],"gyukiBijuudama":["beam","chakraP",48,40],"gyukiTentacleSlam":["summon","chakraP",68,52,"snake"],"hakuAirSenbonRain":["slash","water",66,22],"haloDanceFlame":["orb","fire",32,50],"hashiramaAirDeityGate":["column","chakraR",48,50],"heavenlyKick":["column","holy",48,50],"hidanAirScytheCleave":["slash","chakraR",66,22],"hiddenLotus":["burst","chakraG",66,40],"hiddenMistShroud":["ring","water",66,50],"hiddenShadowSnakes":["summon","chakraP",68,52,"hands"],"highCompressionRasen":["orb","steel",32,50],"hinataAirVacuumPalm":["ring","chakraP",66,50],"hinataKidAirSpinPalms":["eyes","chakraP",48,50],"hirudoraTiger":["summon","water",68,52,"wolf"],"hirukoTailWhip":["summon","chakraP",68,52,"snake"],"hiruzenAirShurikenClone":["spark","steel",32,22],"hokageAirRasenshuriken":["spark","chakraR",32,22],"hokageKuramaAvatar":["summon","chakraR",68,52,"wolf"],"hokageRasenFlash":["orb","holy",32,50],"humanBoulder":["orb","earth",32,50],"hundredHealingsBurst":["ring","chakraR",66,50],"hundredPuppetsUlt":["summon","chakraR",68,52,"bugs"],"hydrificationDash":["wave","water",66,50],"iceDomeShield":["ring","water",66,50],"iceMirrorDash":["slash","water",66,22],"iceSenbonRain":["slash","water",66,22],"indraAirLightningRain":["slash","chakraP",66,22],"indraLightningRain":["slash","chakraP",66,22],"indraSusanooArrow":["beam","chakraP",48,40],"indrasArrow":["beam","lightning",48,40],"infiniteTsukuyomi":["ring","chakraR",66,50],"inkBirdStrike":["summon","ink",68,52,"bird"],"inkGodsScroll":["column","ink",48,50],"inkLionRush":["summon","ink",68,52,"wolf"],"inkOctopusClone":["ring","ink",66,50],"inkSnakeBind":["summon","ink",68,52,"snake"],"inkTigerSeal":["summon","ink",68,52,"wolf"],"innerSakuraBarrageUlt":["burst","chakraR",66,40],"innerSakuraUpper":["burst","chakraR",66,40],"inoAirPetalStorm":["wave","chakraR",66,50],"inoKidAirMindPulse":["ring","chakraR",66,50],"inorganicReanimation":["column","earth",48,50],"insectJamming":["ring","dark",66,50],"ironPyramid":["column","ink",48,50],"ironSandDrizzle":["slash","ink",66,22],"isshikiAirCubeDrop":["column","ink",48,50],"isshikiBlackRods":["slash","ink",66,22],"itachiAirPhoenixFlower":["orb","fire",32,50],"izanamiLoop":["eyes","chakraP",48,50],"jashinBloodCircle":["ring","chakraR",66,50],"jiraiyaAirMassiveRasen":["orb","chakra",32,50],"juubitoTruthShield":["column","ink",48,50],"kagutsuchiSpikes":["slash","ink",66,22],"kaitenSpin":["eyes","chakra",48,50],"kamuiPhaseStrike":["eyes","dark",48,50],"kamuiRaikiri":["beam","dark",48,40],"kamuiShuriken":["spark","dark",32,22],"kamuiWarp":["eyes","dark",48,50],"karmaRasen":["orb","chakra",32,50],"karmaRasenDan":["beam","chakraP",48,40],"katsuyuAcid":["ring","chakraG",66,50],"katsuyuSummonUlt":["summon","chakraG",68,52,"slug"],"kawakiArmBlade":["slash","chakraR",66,22],"kawakiCubeDrop":["column","ink",48,50],"kawakiKarmaBlast":["beam","chakraR",48,40],"kcmChakraArms":["summon","chakraR",68,52,"hands"],"kcmKuramaBeam":["beam","chakraR",48,40],"kcmMinatoBijuudama":["orb","chakraR",32,50],"kcmMiniBijuudama":["orb","chakraR",32,50],"kcmPlanetaryRasen":["ring","chakraR",66,50],"kidRasengan":["orb","chakra",32,50],"kikaichuSwarm":["summon","dark",68,52,"hands"],"kirinStrike":["column","lightning",48,50],"kotoamatsukamiRing":["ring","chakraR",66,50],"kunaiBarrage":["slash","steel",66,22],"kunaiFanRain":["slash","steel",66,22],"kunaiTrapWire":["slash","steel",66,22],"kuramaTailSweep":["slash","chakraR",66,22],"kuroariTrap":["ring","dark",66,50],"kusanagiExtend":["slash","steel",66,22],"kyuubiClawSlash":["slash","chakraR",66,22],"kyuubiRoarWave":["ring","chakraR",66,50],"larchBoneBurst":["burst","steel",66,40],"lavaBoilCataclysm":["column","lava",48,50],"lavaCorrosiveWave":["wave","lava",66,50],"lavaMonsterGlob":["ring","lava",66,50],"lavaRasenShuriken":["spark","lava",32,22],"leafHurricane":["eyes","wind",48,50],"leafRisingWind":["slash","wind",66,22],"ligerBomb":["column","lightning",48,50],"lightBoulderFist":["burst","earth",66,40],"lightningElbow":["burst","lightning",66,40],"lightningHound":["summon","lightning",68,52,"wolf"],"lightningLariat":["burst","lightning",66,40],"limboBorderJail":["summon","chakraP",68,52,"hands"],"lionBarrage":["burst","steel",66,40],"logDecoyExplosion":["burst","fire",66,40],"magnetRasen":["orb","sand",32,50],"majesticAttireKurama":["summon","chakraP",68,52,"hands"],"majesticDestroyerFlame":["orb","fire",32,50],"mandaStrike":["summon","chakraP",68,52,"snake"],"maskBeam":["beam","fire",48,40],"massiveRasengan":["orb","chakra",32,50],"megaShark":["summon","water",68,52,"shark"],"mindDestructionPulse":["burst","chakraP",66,40],"mindTransferWave":["ring","chakraR",66,50],"mitoticRegen":["ring","chakraG",66,50],"mitsukiSnakeLightning":["beam","chakraG",48,40],"mitsukiWindScythe":["slash","wind",66,22],"momoInukaiTakeru":["summon","fire",68,52,"snake"],"momoPhoenix":["summon","fire",68,52,"bird"],"momoTakamimusubi":["orb","chakraR",32,50],"morningPeacock":["orb","fire",32,50],"mountainCrusher":["summon","chakra",68,52,"hands"],"mudDragonFlame":["orb","fire",32,50],"mudWallGuard":["column","earth",48,50],"nagatoLaserCannon":["beam","holy",48,40],"nagatoSoulDragon":["summon","chakraP",68,52,"dragon"],"needleJizo":["slash","steel",66,22],"nerveScrambleStrike":["beam","chakraG",48,40],"nightGuyDragon":["summon","chakraR",68,52,"dragon"],"nunobokoSword":["slash","ink",66,22],"odamaRasengan":["orb","chakra",32,50],"paperBombTrap":["burst","fire",66,40],"paperLance":["beam","steel",48,40],"paperOceanUlt":["column","steel",48,50],"paperShuriken":["spark","steel",32,22],"paperWingDive":["summon","steel",68,52,"bird"],"parasiteSpindle":["eyes","dark",48,50],"partialExpansionPalm":["summon","earth",68,52,"hands"],"passingFang":["slash","sand",66,22],"phoenixFlowerShuriken":["orb","fire",32,50],"planetaryChibaku":["orb","dark",32,50],"poisonFlowerMist":["ring","chakraR",66,50],"primaryLotus":["eyes","wind",48,50],"protective64Palms":["eyes","chakraP",48,50],"puppetPoisonDarts":["slash","chakraP",66,22],"raijinFlash":["beam","holy",48,40],"raijinRasengan":["orb","holy",32,50],"raikiriDash":["beam","lightning",48,40],"rasenBarrage":["orb","chakra",32,50],"rasenshuriken":["spark","chakra",32,22],"rashomonGate":["column","steel",48,50],"reaperDeathSeal":["burst","chakraP",66,40],"sageDoubleRasen":["orb","holy",32,50],"sageRasenShuriken":["spark","holy",32,22],"sageSnakeDragonUlt":["summon","steel",68,52,"dragon"],"sageSnakeLightningUlt":["summon","chakraG",68,52,"bird"],"sageTayuyaFlute":["eyes","chakraP",48,50],"sageWhiteRage":["ring","steel",66,50],"samehadaDrain":["slash","water",66,22],"sandCoffin":["summon","sand",68,52,"hands"],"sandMausoleum":["column","sand",48,50],"sandShieldRing":["ring","sand",66,50],"sandShuriken":["slash","sand",66,22],"sandTsunami":["wave","sand",66,50],"sandWave":["wave","sand",66,50],"sanshouoShield":["column","earth",48,50],"saradaChidoriBurst":["beam","lightning",48,40],"saradaFireball":["orb","fire",32,50],"saradaShannaroSlam":["wave","chakraR",66,50],"searingMigraine":["orb","fire",32,50],"sekizoCannon":["burst","chakraR",66,40],"shadowPitfallUlt":["column","ink",48,50],"shadowPossession":["wave","ink",66,50],"shadowSewing":["slash","ink",66,22],"shadowStrangle":["summon","ink",68,52,"hands"],"shisuiSusanooDrill":["eyes","chakraG",48,50],"shukakuSandSpear":["beam","sand",48,40],"shurikenShadowClone":["spark","steel",32,22],"silentMistBlade":["slash","water",66,22],"silverWheelRebirth":["eyes","chakraG",48,50],"sixPathsUltraShuriken":["spark","chakraR",32,22],"sixTailsBijuudamaUlt":["beam","chakraR",48,40],"sixTailsBoneSlam":["wave","chakraR",66,50],"sixTailsClaw":["slash","chakraR",66,22],"sixTailsOrb":["orb","chakraR",32,50],"spikyBoulder":["orb","steel",32,50],"stormReleaseFang":["beam","chakraP",48,40],"superExpansionSlam":["column","chakraR",48,50],"susanooFlameArrow":["beam","chakraP",48,40],"susanooRibSlash":["slash","chakraP",66,22],"susanooTwinSlash":["slash","chakra",66,22],"swampUnderworld":["wave","earth",66,50],"tandemPaperBombs":["burst","fire",66,40],"tenTailsCataclysm":["column","chakraR",48,50],"tenseiganOrbs":["orb","chakraG",32,50],"threeHeadedWolf":["summon","chakraR",68,52,"wolf"],"toadFlameBullet":["orb","fire",32,50],"totsukaBlade":["slash","chakraR",66,22],"tripleScytheThrow":["slash","chakraR",66,22],"truthSeekerOrb":["orb","ink",32,50],"tsukuyomiMoon":["ring","chakraR",66,50],"twinDragonScrolls":["summon","holy",68,52,"dragon"],"twinLionsFist":["summon","chakraP",68,52,"bird"],"twinMeteors":["orb","fire",32,50],"twoHeadedWolf":["summon","chakraR",68,52,"wolf"],"universalPull":["eyes","dark",48,50],"upRasengan":["orb","chakra",32,50],"uzumakiBarrage":["burst","holy",66,40],"vanishingRasengan":["orb","chakra",32,50],"vermilionRasengan":["orb","chakraR",32,50],"waterArmCrush":["burst","water",66,40],"waterBlobGuard":["ring","water",66,50],"waterDemonWave":["summon","water",68,52,"wolf"],"waterDragonBullet":["summon","water",68,52,"dragon"],"waterDragonFang":["summon","water",68,52,"dragon"],"waterDragonWall":["column","water",48,50],"waterGreatSword":["slash","water",66,22],"waterGunShot":["orb","water",32,50],"waterPillarWall":["column","water",48,50],"waterPrisonOrb":["orb","water",32,50],"waterPrisonSharkDome":["ring","water",66,50],"waterSeveringWave":["beam","water",48,40],"waterSharkBullet":["summon","water",68,52,"shark"],"weaselKamaitachi":["summon","wind",68,52,"wolf"],"welcomingApproach":["summon","holy",68,52,"hands"],"whiteLightBlade":["slash","steel",66,22],"windNetGust":["eyes","wind",48,50],"windScytheFan":["slash","wind",66,22],"windSeaDragon":["summon","wind",68,52,"dragon"],"woodBeamSnare":["summon","wood",68,52,"snake"],"woodCuttingSprigs":["slash","wood",66,22],"woodDomedWall":["column","wood",48,50],"woodDragon":["summon","wood",68,52,"dragon"],"woodFourPillar":["column","wood",48,50],"woodGolemPunch":["burst","wood",66,40],"woodHokageSeal":["ring","wood",66,50],"yamatoAirWoodDrop":["column","wood",48,50],"yasakaMagatama":["spark","chakraR",32,22],"zabuzaAirExecutionCleave":["slash","water",66,22]};
  Object.keys(V12_KINDS).forEach(function (k) {
    if (D[k]) return;
    var v = V12_KINDS[k], ex = { rim: 1, trail: v[0] === "orb" ? 1 : 0 };
    if (v[4]) ex.animal = v[4];
    def(k, v[0], v[1], v[2], v[3], ex);
  });
  // __V12_KINDS_END__
  // Wave 2 per-character extracted HD VFX lookup (priority: CHAR_VFX_HD[charId+':'+kind] -> SIGNATURE_HD[kind] -> fallback).
  // Supports both flat "charId:kind": "part_name" keys and nested charId: { kind: "part_name" } objects.
  // __CHAR_VFX_HD_BEGIN__
  var CHAR_VFX_HD = {"adult_sasuke:adultAirKagutsuchi":"adult_sasuke_kagutsuchi_flame","adult_sasuke:adultFlameSword":"adult_sasuke_kagutsuchi_flame","adult_sasuke:adultSusanooCleaver":"adult_sasuke_sword_wave","adult_sasuke:adultSwordWave":"adult_sasuke_sword_wave","adult_sasuke:amenotejikaraSlash":"adult_sasuke_chidori_burst","adult_sasuke:chidoriThrust":"adult_sasuke_chidori_burst","adult_sasuke:indrasArrow":"adult_sasuke_indra_arrow","anbu_kakashi:anbuAirRaikiriDive":"anbu_kakashi_raikiri_burst","anbu_kakashi:anbuSilentFlash":"anbu_kakashi_water_dragon","anbu_kakashi:kunaiBarrage":"anbu_kakashi_water_dragon","anbu_kakashi:lightningHound":"anbu_kakashi_raikiri_burst","anbu_kakashi:mudWallGuard":"anbu_kakashi_mud_wall","anbu_kakashi:raikiriDash":"anbu_kakashi_raikiri_burst","ashura:ashuraAirWindOrbs":"ashura_wind_vortex","ashura:ashuraAvatarArms":"ashura_avatar_arms","ashura:ashuraWindOrbs":"ashura_amenomihashira","ashura:woodDomedWall":"ashura_wood_roots","ashura:woodDragon":"ashura_wood_roots","asuma:asumaAirHienCross":"asuma_hien_cross","asuma:burningAshCloud":"asuma_ash_explosion","asuma:chakraTrenchSlash":"asuma_hien_crescent","asuma:welcomingApproach":"asuma_senju_fists","baryon:baryonAirMeteorJab":"baryon_jab_ring","baryon:baryonFinalFlare":"baryon_solar_flare","baryon:baryonJab":"baryon_jab_ring","baryon:baryonRasenBurst":"baryon_rasen_swirl","baryon:baryonTailWhip":"baryon_tail_whip","boruto*:borutoStream":"karma_boruto_stream","boruto*:karmaRasen":"karma_boruto_burst","boruto*:karmaRasenDan":"karma_boruto_rasendan","boruto*:vanishingRasengan":"karma_boruto_giant_rasen","boruto:borutoAirVanishingRasen":"boruto_vanishing_orb","boruto:borutoStream":"boruto_lightning_burst","boruto:cloneRush":"boruto_lightning_burst","boruto:highCompressionRasen":"boruto_rasen_dome","boruto:karmaRasen":"boruto_rasen_dome","boruto:vanishingRasengan":"boruto_vanishing_orb","choji:butterflyBombFist":"choji_butterfly_fist","choji:chojiAirBoulderDrop":"choji_boulder_spin1","choji:humanBoulder":"choji_boulder_spin1","choji:partialExpansionPalm":"choji_giant_slam","choji:spikyBoulder":"choji_boulder_spin1","choji:superExpansionSlam":"choji_giant_slam","choji_kid:butterflyBombFist":"choji_kid_butterfly_burst","choji_kid:chojiKidAirSpikyDrop":"choji_kid_spiky_boulder","choji_kid:humanBoulder":"choji_kid_boulder","choji_kid:partialExpansionPalm":"choji_kid_boulder","choji_kid:spikyBoulder":"choji_kid_spiky_boulder","cm2_sasuke:cm2AirOnyxMeteor":"cm2_sasuke_onyx_bolt","cm2_sasuke:cm2BlackChidori":"cm2_sasuke_onyx_star","cm2_sasuke:cm2OnyxBlast":"cm2_sasuke_onyx_star","cm2_sasuke:cm2WingRush":"cm2_sasuke_onyx_star","deidara:c2ClayDragon":"deidara_c2_dragon_fire","deidara:c3Dragon":"deidara_c3_golem","deidara:c4Karura":"deidara_mushroom_cloud","deidara:clayBird":"deidara_clay_birds","deidara:claySpider":"deidara_clay_spiders","deidara:deidaraAirClayBombing":"deidara_c2_missile","dms_kakashi:dmsAirKamuiShuriken":"dms_kakashi_kamui_shuriken","dms_kakashi:dmsSusanooSlash":"dms_kakashi_susanoo_slash","dms_kakashi:kamuiRaikiri":"dms_kakashi_kamui_raikiri","dms_kakashi:kamuiShuriken":"dms_kakashi_kamui_shuriken","dms_kakashi:kamuiWarp":"dms_kakashi_kamui_vortex","edo_itachi:crowCloneFeint":"edo_itachi_crow_swarm","edo_itachi:edoItachiAirYasaka":"edo_itachi_yasaka_blast","edo_itachi:izanamiLoop":"edo_itachi_tsukuyomi_flash","edo_itachi:totsukaBlade":"edo_itachi_totsuka_arc","edo_itachi:tsukuyomiMoon":"edo_itachi_tsukuyomi_flash","edo_itachi:yasakaMagatama":"edo_itachi_yasaka_blast","edo_minato:edoMinatoAirRaijinDrop":"edo_minato_ftg_portal","edo_minato:guidingThunder":"edo_minato_ftg_portal","edo_minato:kcmChakraArms":"edo_minato_ftg_flash","edo_minato:kcmMinatoBijuudama":"edo_minato_bijuudama","edo_minato:raijinFlash":"edo_minato_ftg_flash","edo_minato:raijinRasengan":"edo_minato_gold_nova","edo_nagato:almightyPush":"edo_nagato_shinra","edo_nagato:asuraMissileSalvo":"edo_nagato_missiles","edo_nagato:chibakuCore":"edo_nagato_chibaku","edo_nagato:edoNagatoAirMissile":"edo_nagato_missiles","edo_nagato:nagatoLaserCannon":"edo_nagato_laser","edo_nagato:nagatoSoulDragon":"edo_nagato_soul_dragon","edo_nagato:universalPull":"edo_nagato_missiles","gaara:gaaraAirSandHail":"gaara_mausoleum","gaara:sandCoffin":"gaara_sand_wave","gaara:sandMausoleum":"gaara_mausoleum","gaara:sandShieldRing":"gaara_sand_wave","gaara:sandShuriken":"gaara_sand_wave","gaara:sandTsunami":"gaara_sand_tsunami","gaara:sandWave":"gaara_sand_wave","gaara_kid:gaaraKidAirSandShuriken":"gaara_kid_sand_blast","gaara_kid:sandCoffin":"gaara_kid_sand_blast","gaara_kid:sandShieldRing":"gaara_kid_sand_tsunami","gaara_kid:sandShuriken":"gaara_kid_sand_tsunami","gaara_kid:sandTsunami":"gaara_kid_sand_tsunami","gaara_kid:sandWave":"gaara_kid_sand_tsunami","gaara_kid:shukakuSandSpear":"gaara_kid_shukaku_spear","gate6_lee:gate6LeeAirLotus":"gate6_lee_lotus_slam","gate6_lee:gate6PeacockRush":"gate6_lee_peacock_fan","gate6_lee:gateSteamAura":"gate6_lee_hidden_rush","gate6_lee:hiddenLotus":"gate6_lee_hidden_rush","gate6_lee:leafRisingWind":"gate6_lee_lotus_slam","gate6_lee:morningPeacock":"gate6_lee_peacock_fan","gate6_lee:primaryLotus":"gate6_lee_lotus_slam","guy*:gateSteamAura":"guy_gate8_night_burst","guy*:guyGate8AirSekizoDive":"guy_gate8_night_burst","guy*:nightGuyDragon":"guy_gate8_night_dragon","guy*:sekizoCannon":"guy_gate8_sekizo_rings","guy:dynamicEntry":"guy_leaf_hurricane","guy:gateSteamAura":"guy_hirudora_blast","guy:guyAirDynamicEntry":"guy_leaf_hurricane","guy:hirudoraTiger":"guy_hirudora_tiger","guy:leafHurricane":"guy_leaf_hurricane","guy:leafRisingWind":"guy_morning_peacock","guy:morningPeacock":"guy_morning_peacock","guy_gate8:gateSteamAura":"guy_gate8_night_burst","guy_gate8:guyGate8AirSekizoDive":"guy_gate8_night_burst","guy_gate8:nightGuyDragon":"guy_gate8_night_dragon","guy_gate8:sekizoCannon":"guy_gate8_sekizo_rings","haku:crystalIceMirrorsUlt":"haku_ice_mirror","haku:hakuAirSenbonRain":"haku_senbon_volley","haku:iceDomeShield":"haku_ice_shatter","haku:iceMirrorDash":"haku_ice_mirror","haku:iceSenbonRain":"haku_senbon_volley","hashirama*:airDeityGates":"sage_hashirama_deity_gate","hashirama*:buddhaHands":"sage_hashirama_buddha","hashirama*:deepForestBloom":"sage_hashirama_deep_forest","hashirama*:deityGates":"sage_hashirama_deity_gate","hashirama*:woodDragon":"sage_hashirama_wood_dragon","hashirama*:woodGolemPunch":"sage_hashirama_wood_golem","hashirama:deepForestBloom":"hashirama_forest_roots","hashirama:deityGates":"hashirama_forest_bloom","hashirama:hashiramaAirDeityGate":"hashirama_forest_bloom","hashirama:woodDragon":"hashirama_wood_dragon","hashirama:woodGolemPunch":"hashirama_wood_golem","hidan:bloodScythe":"hidan_curse_burst","hidan:hidanAirScytheCleave":"hidan_scythe_spin","hidan:jashinBloodCircle":"hidan_blood_circle","hidan:tripleScytheThrow":"hidan_scythe_wave","hinata:airPalmWave":"hinata_air_palm","hinata:eightTrigrams64":"hinata_giant_lion","hinata:gentleFistStep":"hinata_chakra_burst","hinata:hinataAirVacuumPalm":"hinata_air_palm","hinata:protective64Palms":"hinata_chakra_burst","hinata:twinLionsFist":"hinata_giant_lion","hinata_kid:airPalmWave":"hinata_kid_air_palm","hinata_kid:eightTrigrams64":"hinata_kid_palm_flurry","hinata_kid:gentleFistStep":"hinata_kid_palm_flurry","hinata_kid:hinataKidAirSpinPalms":"hinata_kid_protective_dome","hinata_kid:protective64Palms":"hinata_kid_protective_dome","hiruzen:enmaStaffStrike":"hiruzen_fire_dragon","hiruzen:fiveElementsCombo":"hiruzen_five_elements","hiruzen:hiruzenAirShurikenClone":"hiruzen_shuriken_swarm","hiruzen:mudDragonFlame":"hiruzen_fire_dragon","hiruzen:reaperDeathSeal":"hiruzen_reaper_shinigami","hiruzen:shurikenShadowClone":"hiruzen_shuriken_swarm","hokage_naruto*:baryonAirMeteorJab":"baryon_jab_ring","hokage_naruto*:baryonFinalFlare":"baryon_solar_flare","hokage_naruto*:baryonJab":"baryon_jab_ring","hokage_naruto*:baryonRasenBurst":"baryon_rasen_swirl","hokage_naruto*:baryonTailWhip":"baryon_tail_whip","hokage_naruto:hokageAirRasenshuriken":"hokage_naruto_shuriken","hokage_naruto:hokageKuramaAvatar":"hokage_naruto_kurama_slam","hokage_naruto:hokageRasenFlash":"hokage_naruto_rasen_beam","hokage_naruto:kcmChakraArms":"hokage_naruto_kurama_barrier","hokage_naruto:kuramaTailSweep":"hokage_naruto_kurama_slam","hokage_naruto:odamaRasengan":"hokage_naruto_rasen_burst","hokage_naruto:rasenshuriken":"hokage_naruto_shuriken","indra:amaterasuFlames":"indra_fire_orb","indra:indraAirLightningRain":"indra_purple_lightning","indra:indraLightningRain":"indra_purple_lightning","indra:indraSusanooArrow":"indra_susanoo_slash","indra:susanooRibSlash":"indra_susanoo_slash","ino:flowerPetalShuriken":"ino_flower_shuriken","ino:inoAirPetalStorm":"ino_flower_shuriken","ino:mindDestructionPulse":"ino_petal_tornado","ino:mindTransferWave":"ino_mind_beam","ino:poisonFlowerMist":"ino_flower_shuriken","ino_kid:flowerPetalShuriken":"ino_kid_flower_arc","ino_kid:inoKidAirMindPulse":"ino_kid_mind_orb","ino_kid:mindDestructionPulse":"ino_kid_pulse_rings","ino_kid:mindTransferWave":"ino_kid_mind_orb","ino_kid:poisonFlowerMist":"ino_kid_poison_mist","isshiki:daikokutenStorm":"isshiki_black_cube","isshiki:dharmaRing":"isshiki_monolith_pillar","isshiki:isshikiAirCubeDrop":"isshiki_black_cube","isshiki:isshikiBlackRods":"isshiki_black_rods","itachi*:crowCloneFeint":"edo_itachi_crow_swarm","itachi*:edoItachiAirYasaka":"edo_itachi_yasaka_blast","itachi*:izanamiLoop":"edo_itachi_tsukuyomi_flash","itachi*:totsukaBlade":"edo_itachi_totsuka_arc","itachi*:tsukuyomiMoon":"edo_itachi_tsukuyomi_flash","itachi*:yasakaMagatama":"edo_itachi_yasaka_blast","itachi:amaterasuFlames":"itachi_amaterasu","itachi:crowCloneFeint":"itachi_crow_dissolve","itachi:itachiAirPhoenixFlower":"itachi_fireball","itachi:phoenixFlowerShuriken":"itachi_fireball","itachi:tsukuyomiMoon":"itachi_totsuka_slash","itachi:yasakaMagatama":"itachi_totsuka_slash","jiraiya:goemonOilFire":"jiraiya_oil_flame","jiraiya:jiraiyaAirMassiveRasen":"jiraiya_rasen_burst","jiraiya:massiveRasengan":"jiraiya_rasen_burst","jiraiya:needleJizo":"jiraiya_rasen_burst","jiraiya:swampUnderworld":"jiraiya_toad_summon","jiraiya:toadFlameBullet":"jiraiya_oil_flame","jiraiya:upRasengan":"jiraiya_rasen_burst","juubidara:infiniteTsukuyomi":"juubidara_tsukuyomi_rays","juubidara:limboBorderJail":"juubidara_limbo_clone","juubidara:stormReleaseFang":"juubidara_storm_fang","juubidara:truthSeekerOrb":"juubidara_tso_orb","juubito:fourCrimsonBarrier":"juubito_crimson_barrier","juubito:juubitoTruthShield":"juubito_crimson_barrier","juubito:nunobokoSword":"juubito_nunoboko_slash","juubito:truthSeekerOrb":"juubito_tso_blast","kabuto:chakraScalpel":"kabuto_inorganic_spikes","kabuto:inorganicReanimation":"kabuto_inorganic_spikes","kabuto:sageSnakeDragonUlt":"kabuto_hydra_snakes","kabuto:sageTayuyaFlute":"kabuto_flute_waves","kabuto:sageWhiteRage":"kabuto_white_dragon","kaguya:allKillingAshBones":"kaguya_ash_bones","kaguya:eightyGodsVacuum":"kaguya_vacuum_fist","kaguya:expansiveTruthOrb":"kaguya_expansive_orb","kaguya:kamuiWarp":"kaguya_ice_portal","kakashi*:dmsAirKamuiShuriken":"dms_kakashi_kamui_shuriken","kakashi*:dmsSusanooSlash":"dms_kakashi_susanoo_slash","kakashi*:kamuiRaikiri":"dms_kakashi_kamui_raikiri","kakashi*:kamuiShuriken":"dms_kakashi_kamui_shuriken","kakashi*:kamuiWarp":"dms_kakashi_kamui_vortex","kakashi:kamuiWarp":"kakashi_kamui_vortex","kakashi:lightningHound":"kakashi_lightning_hound","kakashi:mudWallGuard":"kakashi_water_arc","kakashi:raikiriDash":"kakashi_raikiri_cone","kakashi_kid:chidoriThrust":"kakashi_kid_chidori_burst","kakashi_kid:kunaiBarrage":"kakashi_kid_white_arc","kakashi_kid:raikiriDash":"kakashi_kid_chidori_burst","kakashi_kid:whiteLightBlade":"kakashi_kid_white_arc","kakuzu:earthSpearFist":"kakuzu_thread_burst","kakuzu:falseDarkness":"kakuzu_false_darkness","kakuzu:maskBeam":"kakuzu_mask_beam","kakuzu:searingMigraine":"kakuzu_searing_flame","kankuro:blackSecretMachine":"kankuro_black_secret","kankuro:kuroariTrap":"kankuro_kuroari_trap","kankuro:puppetPoisonDarts":"kankuro_poison_cloud","kankuro:sanshouoShield":"kankuro_kuroari_trap","karma_boruto:borutoStream":"karma_boruto_stream","karma_boruto:karmaRasen":"karma_boruto_burst","karma_boruto:karmaRasenDan":"karma_boruto_rasendan","karma_boruto:vanishingRasengan":"karma_boruto_giant_rasen","kawaki:kawakiArmBlade":"kawaki_arm_blade","kawaki:kawakiCubeDrop":"kawaki_cube_drop","kawaki:kawakiKarmaBlast":"kawaki_karma_beam","kcm_naruto:kcmChakraArms":"kcm_naruto_flash","kcm_naruto:kcmKuramaBeam":"kcm_naruto_bijuudama","kcm_naruto:kcmMiniBijuudama":"kcm_naruto_mini_shuriken","kcm_naruto:kcmPlanetaryRasen":"kcm_naruto_planetary","kiba:beastMarkingSpray":"kiba_wolf_tornado","kiba:fangOverFang":"kiba_fang_drill","kiba:passingFang":"kiba_fang_drill","kiba:threeHeadedWolf":"kiba_wolf_tornado","kiba:twoHeadedWolf":"kiba_wolf_tornado","kiba_kid:beastMarkingSpray":"kiba_kid_two_headed_wolf","kiba_kid:fangOverFang":"kiba_kid_fang_drill","kiba_kid:passingFang":"kiba_kid_fang_drill","kiba_kid:twoHeadedWolf":"kiba_kid_two_headed_wolf","killerbee:acrobatSevenBlades":"killerbee_eight_tails_twister","killerbee:eightTailsTwister":"killerbee_eight_tails_twister","killerbee:gyukiBijuudama":"killerbee_gyuki_bijuudama","killerbee:inkOctopusClone":"killerbee_ink_blast","killerbee:lightningLariat":"killerbee_lariat_cloak","kimimaro:brackenBoneForest":"kimimaro_bracken_forest","kimimaro:camelliaBoneSword":"kimimaro_bracken_forest","kimimaro:clematisBoneDrill":"kimimaro_clematis_drill","kimimaro:fingerBoneBullets":"kimimaro_finger_bullets","kimimaro:larchBoneBurst":"kimimaro_clematis_drill","kisame:fiveFeedingSharks":"kisame_five_sharks","kisame:megaShark":"kisame_mega_shark","kisame:samehadaDrain":"kisame_water_splash","kisame:waterPrisonSharkDome":"kisame_water_splash","kisame:waterSharkBullet":"kisame_water_shark","konan:paperLance":"konan_paper_lance","konan:paperOceanUlt":"konan_paper_ocean","konan:paperShuriken":"konan_paper_chakram","konan:paperWingDive":"konan_paper_scatter","kurama_naruto:kyuubiClawSlash":"kurama_naruto_fox_roar","kurama_naruto:kyuubiRoarWave":"kurama_naruto_fox_roar","kurama_naruto:vermilionRasengan":"kurama_naruto_bijuudama","madara*:airDestroyerFlame":"valley_madara_fire_sea","madara*:gunbaiReflect":"valley_madara_susanoo_slash","madara*:majesticAttireKurama":"valley_madara_perfect_susanoo","madara*:majesticDestroyerFlame":"valley_madara_fire_sea","madara*:susanooTwinSlash":"valley_madara_susanoo_slash","madara*:twinMeteors":"valley_madara_twin_meteors","madara:gunbaiReflect":"madara_magatama","madara:majesticDestroyerFlame":"madara_destroyer_flame","madara:susanooTwinSlash":"madara_magatama","madara:twinMeteors":"madara_meteor","mei:boilAcidVapor":"mei_boil_mist","mei:boilMistCloud":"mei_boil_mist","mei:lavaBoilCataclysm":"mei_lava_water_ult","mei:lavaCorrosiveWave":"mei_lava_wave","mei:lavaMonsterGlob":"mei_lava_wave","mei:waterPillarWall":"mei_water_dragon","minato*:edoMinatoAirRaijinDrop":"edo_minato_ftg_portal","minato*:guidingThunder":"edo_minato_ftg_portal","minato*:kcmChakraArms":"edo_minato_ftg_flash","minato*:kcmMinatoBijuudama":"edo_minato_bijuudama","minato*:raijinFlash":"edo_minato_ftg_flash","minato*:raijinRasengan":"edo_minato_gold_nova","minato:ftgKunaiThrow":"minato_flash_spark","minato:guidingThunder":"minato_seal_ring","minato:raijinFlash":"minato_flash_spark","minato:raijinRasengan":"minato_rasengan_orb","mitsuki:hiddenShadowSnakes":"mitsuki_shadow_snakes","mitsuki:mitsukiSnakeLightning":"mitsuki_snake_lightning","mitsuki:mitsukiWindScythe":"mitsuki_wind_gust","mitsuki:sageSnakeLightningUlt":"mitsuki_sage_dragon","momoshiki:momoInukaiTakeru":"momoshiki_inukai_hounds","momoshiki:momoPhoenix":"momoshiki_phoenix","momoshiki:momoTakamimusubi":"momoshiki_crimson_orb","naruto*:kcmChakraArms":"kcm_naruto_flash","naruto*:kcmKuramaBeam":"kcm_naruto_bijuudama","naruto*:kcmMiniBijuudama":"kcm_naruto_mini_shuriken","naruto*:kcmPlanetaryRasen":"kcm_naruto_planetary","naruto:cloneRush":"naruto_rasengan_thrust","naruto:kunaiBarrage":"naruto_rasen_burst","naruto:odamaRasengan":"naruto_rasengan_thrust","naruto:rasenBarrage":"naruto_rasen_burst","naruto:rasenshuriken":"naruto_rasenshuriken","naruto:upRasengan":"naruto_rasengan_thrust","naruto_kid*:kyuubiClawSlash":"kurama_naruto_fox_roar","naruto_kid*:kyuubiRoarWave":"kurama_naruto_fox_roar","naruto_kid*:vermilionRasengan":"kurama_naruto_bijuudama","naruto_kid:cloneRush":"naruto_kid_vermilion_rasengan","naruto_kid:kidRasengan":"naruto_kid_rasengan_hit","naruto_kid:kunaiBarrage":"naruto_kid_rasengan_hit","naruto_kid:upRasengan":"naruto_kid_rasengan_hit","naruto_kid:uzumakiBarrage":"naruto_kid_vermilion_rasengan","naruto_kid:vermilionRasengan":"naruto_kid_vermilion_rasengan","neji:airPalmWave":"neji_air_palm","neji:eightTrigrams128":"neji_trigram_burst","neji:kaitenSpin":"neji_kaiten_dome","neji:mountainCrusher":"neji_air_palm","neji_kid:airPalmWave":"neji_kid_air_palm","neji_kid:eightTrigrams64":"neji_kid_64palms_burst","neji_kid:gentleFistStep":"neji_kid_air_palm","neji_kid:kaitenSpin":"neji_kid_kaiten","obito*:airBombBlastDance":"war_obito_bomb_spiral","obito*:bombBlastDance":"war_obito_bomb_spiral","obito*:gedoChainBind":"war_obito_gedo_chains","obito*:gunbaiReflect":"war_obito_gunbai_reflect","obito*:kamuiPhaseStrike":"war_obito_kamui_vortex","obito*:kamuiWarp":"war_obito_kamui_vortex","obito*:tenTailsCataclysm":"war_obito_tentails_cataclysm","obito:bombBlastDance":"obito_bomb_blast","obito:grandFireball":"obito_bomb_blast","obito:kamuiPhaseStrike":"obito_kamui_swirl","obito:kamuiWarp":"obito_kamui_ult","obito:woodCuttingSprigs":"obito_wood_sprigs","obito_kid:dragonFlameJutsu":"obito_kid_dragon_flame","obito_kid:grandFireball":"obito_kid_fireball","obito_kid:kunaiBarrage":"obito_kid_phoenix_shuriken","obito_kid:phoenixFlowerShuriken":"obito_kid_phoenix_shuriken","onoki:dustBeam":"onoki_dust_beam","onoki:dustCubeTrap":"onoki_dust_cube","onoki:dustDetachmentCube":"onoki_dust_cube","onoki:lightBoulderFist":"onoki_earth_pillar","onoki:mudWallGuard":"onoki_earth_pillar","orochimaru:eightBranchesHydra":"orochimaru_eight_hydra","orochimaru:hiddenShadowSnakes":"orochimaru_shadow_snakes","orochimaru:kusanagiExtend":"orochimaru_kusanagi_wave","orochimaru:mandaStrike":"orochimaru_manda","orochimaru:rashomonGate":"orochimaru_kusanagi_wave","pain*:almightyPush":"edo_nagato_shinra","pain*:asuraMissileSalvo":"edo_nagato_missiles","pain*:chibakuCore":"edo_nagato_chibaku","pain*:edoNagatoAirMissile":"edo_nagato_missiles","pain*:nagatoLaserCannon":"edo_nagato_laser","pain*:nagatoSoulDragon":"edo_nagato_soul_dragon","pain*:universalPull":"edo_nagato_missiles","pain:airAlmightyPush":"pain_almighty_ring","pain:almightyPush":"pain_almighty_push","pain:asuraMissileSalvo":"pain_asura_missiles","pain:blackReceiverRod":"pain_chibaku_core","pain:chibakuCore":"pain_chibaku_meteor","pain:universalPull":"pain_universal_pull","raikage:airGuillotineDrop":"raikage_guillotine_pillars","raikage:guillotineDrop":"raikage_guillotine_pillars","raikage:ligerBomb":"raikage_liger_bomb","raikage:lightningElbow":"raikage_lariat_bolt","raikage:lightningLariat":"raikage_lariat_bolt","rinne_sasuke:airKagutsuchiArrow":"rinne_sasuke_kagutsuchi","rinne_sasuke:amaterasuFlames":"rinne_sasuke_amaterasu","rinne_sasuke:amenotejikaraSlash":"rinne_sasuke_amaterasu","rinne_sasuke:chidoriSpear":"rinne_sasuke_kagutsuchi","rinne_sasuke:indrasArrow":"rinne_sasuke_susanoo_wings","rinne_sasuke:kagutsuchiSpikes":"rinne_sasuke_kagutsuchi","rinne_sasuke:planetaryChibaku":"rinne_sasuke_susanoo_wings","rocklee*:gate6LeeAirLotus":"gate6_lee_lotus_slam","rocklee*:gate6PeacockRush":"gate6_lee_peacock_fan","rocklee*:gateSteamAura":"gate6_lee_hidden_rush","rocklee*:hiddenLotus":"gate6_lee_hidden_rush","rocklee*:leafRisingWind":"gate6_lee_lotus_slam","rocklee*:morningPeacock":"gate6_lee_peacock_fan","rocklee*:primaryLotus":"gate6_lee_lotus_slam","rocklee:airPrimaryLotus":"rocklee_peacock_burst","rocklee:drunkenFistFlurry":"rocklee_gate_aura","rocklee:gate6PeacockRush":"rocklee_peacock_flurry","rocklee:gateSteamAura":"rocklee_gate_aura","rocklee:hiddenLotus":"rocklee_gate_aura","rocklee:leafHurricane":"rocklee_hurricane_arc","rocklee:leafRisingWind":"rocklee_hurricane_arc","rocklee:primaryLotus":"rocklee_hurricane_arc","rocklee_kid:airPrimaryLotusKid":"rocklee_kid_primary_lotus","rocklee_kid:drunkenFistFlurry":"rocklee_kid_primary_lotus","rocklee_kid:dynamicEntry":"rocklee_kid_hurricane","rocklee_kid:hiddenLotus":"rocklee_kid_hidden_lotus","rocklee_kid:leafHurricane":"rocklee_kid_hurricane","rocklee_kid:leafRisingWind":"rocklee_kid_hurricane","rocklee_kid:primaryLotus":"rocklee_kid_primary_lotus","sage_hashirama:airDeityGates":"sage_hashirama_deity_gate","sage_hashirama:buddhaHands":"sage_hashirama_buddha","sage_hashirama:deepForestBloom":"sage_hashirama_deep_forest","sage_hashirama:deityGates":"sage_hashirama_deity_gate","sage_hashirama:woodDragon":"sage_hashirama_wood_dragon","sage_hashirama:woodGolemPunch":"sage_hashirama_wood_golem","sage_naruto*:airSixTailsOrb":"sixtails_orb_shot","sage_naruto*:sixTailsBijuudamaUlt":"sixtails_bijuudama_beam","sage_naruto*:sixTailsBoneSlam":"sixtails_bone_slam","sage_naruto*:sixTailsClaw":"sixtails_claw_slash","sage_naruto*:sixTailsOrb":"sixtails_orb_shot","sage_naruto:airSageRasenShuriken":"sage_naruto_rasenshuriken","sage_naruto:frogKataPalm":"sage_naruto_frog_kata","sage_naruto:gamabuntaOilFlame":"sage_naruto_gamabunta","sage_naruto:sageDoubleRasen":"sage_naruto_rasengan","sage_naruto:sageRasenShuriken":"sage_naruto_rasenshuriken","sage_naruto:upRasengan":"sage_naruto_rasengan","sai:airInkBombBirds":"sai_ink_bomb_birds","sai:inkBirdStrike":"sai_ink_bird","sai:inkGodsScroll":"sai_seal_scroll","sai:inkLionRush":"sai_ink_lions","sai:inkSnakeBind":"sai_ink_snakes","sai:inkTigerSeal":"sai_ink_tiger","sakura:airCherryDiveSlam":"sakura_ground_shatter","sakura:cherryBlossomImpactUlt":"sakura_impact_pillar","sakura:cherryBlossomPunch":"sakura_ground_shatter","sakura:cherryGroundShatter":"sakura_ground_shatter","sakura:hundredHealingsBurst":"sakura_hundred_healings","sakura_kid:airKunaiBombDrop":"sakura_kid_bomb_exp","sakura_kid:cherryBlossomPunch":"sakura_kid_blossom_crest","sakura_kid:innerSakuraBarrageUlt":"sakura_kid_blossom_crest","sakura_kid:innerSakuraUpper":"sakura_kid_bomb_exp","sakura_kid:kunaiTrapWire":"sakura_kid_bomb_exp","sakura_kid:logDecoyExplosion":"sakura_kid_bomb_exp","sarada:airSaradaFireball":"sarada_fireball","sarada:saradaChidoriBurst":"sarada_lightning_ball","sarada:saradaFireball":"sarada_fireball","sarada:saradaShannaroSlam":"sarada_shannaro_slam","sasori:airIronSandRain":"sasori_iron_drizzle","sasori:hirukoTailWhip":"sasori_flamethrower","sasori:hundredPuppetsUlt":"sasori_hundred_puppets","sasori:ironPyramid":"sasori_iron_pyramid","sasori:ironSandDrizzle":"sasori_iron_drizzle","sasuke*:airSusanooArrow":"taka_sasuke_flame_arrow","sasuke*:amaterasuFlames":"taka_sasuke_amaterasu","sasuke*:kagutsuchiSpikes":"taka_sasuke_kagutsuchi","sasuke*:susanooFlameArrow":"taka_sasuke_susanoo_bow","sasuke*:susanooRibSlash":"taka_sasuke_chidori_blade","sasuke:airChidoriSpear":"sasuke_chidori_spear","sasuke:chidoriSpear":"sasuke_chidori_spear","sasuke:chidoriStream":"sasuke_chidori_stream","sasuke:chidoriThrust":"sasuke_chidori_thrust","sasuke:grandFireball":"sasuke_fireball","sasuke:kirinStrike":"sasuke_kirin","sasuke_kid*:cm2AirOnyxMeteor":"cm2_sasuke_onyx_bolt","sasuke_kid*:cm2BlackChidori":"cm2_sasuke_onyx_star","sasuke_kid*:cm2OnyxBlast":"cm2_sasuke_onyx_star","sasuke_kid*:cm2WingRush":"cm2_sasuke_onyx_star","sasuke_kid:airLionBarrage":"sasuke_kid_chidori_burst","sasuke_kid:chidoriThrust":"sasuke_kid_chidori_thrust","sasuke_kid:dragonFlameJutsu":"sasuke_kid_phoenix_fire","sasuke_kid:grandFireball":"sasuke_kid_fireball","sasuke_kid:kunaiBarrage":"sasuke_kid_fuma_shuriken","sasuke_kid:lionBarrage":"sasuke_kid_fireball","shikamaru:airPaperBombDrop":"shikamaru_bomb_blast","shikamaru:paperBombTrap":"shikamaru_bomb_blast","shikamaru:shadowPitfallUlt":"shikamaru_bomb_blast","shikamaru:shadowPossession":"shikamaru_shadow_spikes","shikamaru:shadowSewing":"shikamaru_shadow_spikes","shikamaru:shadowStrangle":"shikamaru_shadow_hand","shikamaru_kid:airPaperBombKunai":"shikamaru_kid_kunai_exp","shikamaru_kid:paperBombTrap":"shikamaru_kid_kunai_exp","shikamaru_kid:shadowPitfallUlt":"shikamaru_kid_pitfall_exp","shikamaru_kid:shadowPossession":"shikamaru_kid_shadow_crawl","shikamaru_kid:shadowStrangle":"shikamaru_kid_shadow_strangle","shino:airKikaichuDive":"shino_beetle_sphere","shino:beetleSphere":"shino_beetle_sphere","shino:insectJamming":"shino_beetle_burst","shino:kikaichuSwarm":"shino_beetle_sphere","shino:parasiteSpindle":"shino_insect_tornado","shino_kid:airKikaichuOrbKid":"shino_kid_beetle_orb","shino_kid:beetleSphere":"shino_kid_beetle_orb","shino_kid:insectJamming":"shino_kid_tornado","shino_kid:kikaichuSwarm":"shino_kid_swarm","shino_kid:parasiteSpindle":"shino_kid_tornado","shisui:airHaloDance":"shisui_halo_flame","shisui:bodyFlickerMirage":"shisui_halo_flame","shisui:haloDanceFlame":"shisui_halo_flame","shisui:kotoamatsukamiRing":"shisui_kotoamatsukami","shisui:shisuiSusanooDrill":"shisui_susanoo_needles","sixpaths_naruto:airTruthSeekerBarrage":"sixpaths_truth_orbs","sixpaths_naruto:lavaRasenShuriken":"sixpaths_lava_shuriken","sixpaths_naruto:magnetRasen":"sixpaths_magnet_rasen","sixpaths_naruto:sixPathsUltraShuriken":"sixpaths_ultra_shuriken","sixpaths_naruto:truthSeekerOrb":"sixpaths_truth_orbs","sixtails_naruto:airSixTailsOrb":"sixtails_orb_shot","sixtails_naruto:sixTailsBijuudamaUlt":"sixtails_bijuudama_beam","sixtails_naruto:sixTailsBoneSlam":"sixtails_bone_slam","sixtails_naruto:sixTailsClaw":"sixtails_claw_slash","sixtails_naruto:sixTailsOrb":"sixtails_orb_shot","suigetsu:airWaterGreatSword":"suigetsu_sword_wave","suigetsu:hydrificationDash":"suigetsu_water_wave","suigetsu:waterArmCrush":"suigetsu_water_wave","suigetsu:waterBlobGuard":"suigetsu_splash","suigetsu:waterDemonWave":"suigetsu_demon_shark","suigetsu:waterGreatSword":"suigetsu_sword_wave","suigetsu:waterGunShot":"suigetsu_water_gun","taka_sasuke:airSusanooArrow":"taka_sasuke_flame_arrow","taka_sasuke:amaterasuFlames":"taka_sasuke_amaterasu","taka_sasuke:kagutsuchiSpikes":"taka_sasuke_kagutsuchi","taka_sasuke:susanooFlameArrow":"taka_sasuke_susanoo_bow","taka_sasuke:susanooRibSlash":"taka_sasuke_chidori_blade","temari:airWindScythe":"temari_triple_wind","temari:weaselKamaitachi":"temari_kamatari","temari:windNetGust":"temari_wind_net","temari:windScytheFan":"temari_crescent_wind","temari:windSeaDragon":"temari_wind_tornado","tenten:airKunaiRain":"tenten_shuriken_fan","tenten:bashosenElemental":"tenten_bashosen_fire","tenten:chainSickleSpin":"tenten_shuriken_fan","tenten:kunaiFanRain":"tenten_shuriken_fan","tenten:paperBombTrap":"tenten_bomb_blast","tenten:twinDragonScrolls":"tenten_weapon_barrage","tenten_kid:airKunaiFanKid":"tenten_kid_weapon_storm","tenten_kid:chainSickleSpin":"tenten_kid_chain_spin","tenten_kid:kunaiFanRain":"tenten_kid_weapon_storm","tenten_kid:paperBombTrap":"tenten_kid_paper_bombs","tenten_kid:twinDragonScrolls":"tenten_kid_twin_scrolls","tobirama:airWaterSeveringWave":"tobirama_water_severing","tobirama:ftgMutualSlash":"tobirama_ftg_flash","tobirama:ftgSlice":"tobirama_ftg_flash","tobirama:tandemPaperBombs":"tobirama_tandem_blast","tobirama:waterDragonBullet":"tobirama_water_dragon","tobirama:waterDragonWall":"tobirama_water_wall","tobirama:waterSeveringWave":"tobirama_water_severing","toneri:airSilverWheel":"toneri_silver_wheel","toneri:goldenWheelSlice":"toneri_golden_wheel","toneri:silverWheelRebirth":"toneri_silver_wheel","toneri:tenseiganOrbs":"toneri_orb_burst","tsunade:airHeavenlyKick":"tsunade_heavenly_kick","tsunade:heavenlyKick":"tsunade_heavenly_kick","tsunade:katsuyuAcid":"tsunade_katsuyu","tsunade:katsuyuSummonUlt":"tsunade_katsuyu","tsunade:mitoticRegen":"tsunade_mitotic_regen","tsunade:nerveScramble":"tsunade_nerve_scramble","tsunade:nerveScrambleStrike":"tsunade_nerve_scramble","valley_madara:airDestroyerFlame":"valley_madara_fire_sea","valley_madara:gunbaiReflect":"valley_madara_susanoo_slash","valley_madara:majesticAttireKurama":"valley_madara_perfect_susanoo","valley_madara:majesticDestroyerFlame":"valley_madara_fire_sea","valley_madara:susanooTwinSlash":"valley_madara_susanoo_slash","valley_madara:twinMeteors":"valley_madara_twin_meteors","war_obito:airBombBlastDance":"war_obito_bomb_spiral","war_obito:bombBlastDance":"war_obito_bomb_spiral","war_obito:gedoChainBind":"war_obito_gedo_chains","war_obito:gunbaiReflect":"war_obito_gunbai_reflect","war_obito:kamuiPhaseStrike":"war_obito_kamui_vortex","war_obito:kamuiWarp":"war_obito_kamui_vortex","war_obito:tenTailsCataclysm":"war_obito_tentails_cataclysm"};
  // __CHAR_VFX_HD_END__
  // __SIGNATURE_HD_BEGIN__
  var SIGNATURE_HD = {"acrobatSevenBlades":"killerbee_eight_tails_twister","adultAirKagutsuchi":"adult_sasuke_kagutsuchi_flame","adultFlameSword":"adult_sasuke_kagutsuchi_flame","adultSusanooCleaver":"adult_sasuke_sword_wave","adultSwordWave":"adult_sasuke_sword_wave","airAlmightyPush":"pain_almighty_ring","airBombBlastDance":"war_obito_bomb_spiral","airCherryDiveSlam":"sakura_ground_shatter","airChidoriSpear":"sasuke_chidori_spear","airDeityGates":"sage_hashirama_deity_gate","airDestroyerFlame":"valley_madara_fire_sea","airGuillotineDrop":"raikage_guillotine_pillars","airHaloDance":"shisui_halo_flame","airHeavenlyKick":"tsunade_heavenly_kick","airInkBombBirds":"sai_ink_bomb_birds","airIronSandRain":"sasori_iron_drizzle","airKagutsuchiArrow":"rinne_sasuke_kagutsuchi","airKikaichuDive":"shino_beetle_sphere","airKikaichuOrbKid":"shino_kid_beetle_orb","airKunaiBombDrop":"sakura_kid_bomb_exp","airKunaiFanKid":"tenten_kid_weapon_storm","airKunaiRain":"tenten_shuriken_fan","airLionBarrage":"sasuke_kid_chidori_burst","airPaperBombDrop":"shikamaru_bomb_blast","airPaperBombKunai":"shikamaru_kid_kunai_exp","airPrimaryLotus":"rocklee_peacock_burst","airPrimaryLotusKid":"rocklee_kid_primary_lotus","airSageRasenShuriken":"sage_naruto_rasenshuriken","airSaradaFireball":"sarada_fireball","airSilverWheel":"toneri_silver_wheel","airSixTailsOrb":"sixtails_orb_shot","airSusanooArrow":"taka_sasuke_flame_arrow","airTruthSeekerBarrage":"sixpaths_truth_orbs","airWaterGreatSword":"suigetsu_sword_wave","airWaterSeveringWave":"tobirama_water_severing","airWindScythe":"temari_triple_wind","allKillingAshBones":"kaguya_ash_bones","anbuAirRaikiriDive":"anbu_kakashi_raikiri_burst","anbuSilentFlash":"anbu_kakashi_water_dragon","ashuraAirWindOrbs":"ashura_wind_vortex","ashuraAvatarArms":"ashura_avatar_arms","ashuraWindOrbs":"ashura_amenomihashira","asumaAirHienCross":"asuma_hien_cross","baryonAirMeteorJab":"baryon_jab_ring","baryonFinalFlare":"baryon_solar_flare","baryonJab":"baryon_jab_ring","baryonRasenBurst":"baryon_rasen_swirl","baryonTailWhip":"baryon_tail_whip","bashosenElemental":"tenten_bashosen_fire","blackReceiverRod":"pain_chibaku_core","blackSecretMachine":"kankuro_black_secret","bloodScythe":"hidan_curse_burst","bodyFlickerMirage":"shisui_halo_flame","boilAcidVapor":"mei_boil_mist","boilMistCloud":"mei_boil_mist","borutoAirVanishingRasen":"boruto_vanishing_orb","brackenBoneForest":"kimimaro_bracken_forest","buddhaHands":"sage_hashirama_buddha","burningAshCloud":"asuma_ash_explosion","c2ClayDragon":"deidara_c2_dragon_fire","c3Dragon":"deidara_c3_golem","c4Karura":"deidara_mushroom_cloud","camelliaBoneSword":"kimimaro_bracken_forest","chakraScalpel":"kabuto_inorganic_spikes","chakraTrenchSlash":"asuma_hien_crescent","cherryBlossomImpactUlt":"sakura_impact_pillar","cherryGroundShatter":"sakura_ground_shatter","chidoriStream":"sasuke_chidori_stream","chojiAirBoulderDrop":"choji_boulder_spin1","chojiKidAirSpikyDrop":"choji_kid_spiky_boulder","clayBird":"deidara_clay_birds","claySpider":"deidara_clay_spiders","clematisBoneDrill":"kimimaro_clematis_drill","cm2AirOnyxMeteor":"cm2_sasuke_onyx_bolt","cm2BlackChidori":"cm2_sasuke_onyx_star","cm2OnyxBlast":"cm2_sasuke_onyx_star","cm2WingRush":"cm2_sasuke_onyx_star","crystalIceMirrorsUlt":"haku_ice_mirror","daikokutenStorm":"isshiki_black_cube","deidaraAirClayBombing":"deidara_c2_missile","dharmaRing":"isshiki_monolith_pillar","dmsAirKamuiShuriken":"dms_kakashi_kamui_shuriken","dmsSusanooSlash":"dms_kakashi_susanoo_slash","dustBeam":"onoki_dust_beam","dustCubeTrap":"onoki_dust_cube","dustDetachmentCube":"onoki_dust_cube","earthSpearFist":"kakuzu_thread_burst","edoItachiAirYasaka":"edo_itachi_yasaka_blast","edoMinatoAirRaijinDrop":"edo_minato_ftg_portal","edoNagatoAirMissile":"edo_nagato_missiles","eightBranchesHydra":"orochimaru_eight_hydra","eightTailsTwister":"killerbee_eight_tails_twister","eightTrigrams128":"neji_trigram_burst","eightyGodsVacuum":"kaguya_vacuum_fist","enmaStaffStrike":"hiruzen_fire_dragon","expansiveTruthOrb":"kaguya_expansive_orb","falseDarkness":"kakuzu_false_darkness","fingerBoneBullets":"kimimaro_finger_bullets","fiveElementsCombo":"hiruzen_five_elements","fiveFeedingSharks":"kisame_five_sharks","fourCrimsonBarrier":"juubito_crimson_barrier","frogKataPalm":"sage_naruto_frog_kata","ftgKunaiThrow":"minato_flash_spark","ftgMutualSlash":"tobirama_ftg_flash","ftgSlice":"tobirama_ftg_flash","gaaraAirSandHail":"gaara_mausoleum","gaaraKidAirSandShuriken":"gaara_kid_sand_blast","gamabuntaOilFlame":"sage_naruto_gamabunta","gate6LeeAirLotus":"gate6_lee_lotus_slam","gedoChainBind":"war_obito_gedo_chains","goemonOilFire":"jiraiya_oil_flame","goldenWheelSlice":"toneri_golden_wheel","guard_shatter":"ice_shatter_hd","guillotineDrop":"raikage_guillotine_pillars","guyAirDynamicEntry":"guy_leaf_hurricane","guyGate8AirSekizoDive":"guy_gate8_night_burst","gyukiBijuudama":"killerbee_gyuki_bijuudama","hakuAirSenbonRain":"haku_senbon_volley","haloDanceFlame":"shisui_halo_flame","hashiramaAirDeityGate":"hashirama_forest_bloom","heavenlyKick":"tsunade_heavenly_kick","hidanAirScytheCleave":"hidan_scythe_spin","highCompressionRasen":"boruto_rasen_dome","hinataAirVacuumPalm":"hinata_air_palm","hinataKidAirSpinPalms":"hinata_kid_protective_dome","hirudoraTiger":"guy_hirudora_tiger","hirukoTailWhip":"sasori_flamethrower","hiruzenAirShurikenClone":"hiruzen_shuriken_swarm","hit_counter":"burst_chakra_hd","hit_heavy":"hit_spark_hd","hit_light":"hit_spark_hd","hit_lightning":"lightning_hd","hokageAirRasenshuriken":"hokage_naruto_shuriken","hokageKuramaAvatar":"hokage_naruto_kurama_slam","hokageRasenFlash":"hokage_naruto_rasen_beam","hundredHealingsBurst":"sakura_hundred_healings","hundredPuppetsUlt":"sasori_hundred_puppets","hydrificationDash":"suigetsu_water_wave","iceDomeShield":"haku_ice_shatter","iceMirrorDash":"haku_ice_mirror","iceSenbonRain":"haku_senbon_volley","indraAirLightningRain":"indra_purple_lightning","indraLightningRain":"indra_purple_lightning","indraSusanooArrow":"indra_susanoo_slash","infiniteTsukuyomi":"juubidara_tsukuyomi_rays","inkBirdStrike":"sai_ink_bird","inkGodsScroll":"sai_seal_scroll","inkLionRush":"sai_ink_lions","inkOctopusClone":"killerbee_ink_blast","inkSnakeBind":"sai_ink_snakes","inkTigerSeal":"sai_ink_tiger","innerSakuraBarrageUlt":"sakura_kid_blossom_crest","innerSakuraUpper":"sakura_kid_bomb_exp","inoAirPetalStorm":"ino_flower_shuriken","inoKidAirMindPulse":"ino_kid_mind_orb","inorganicReanimation":"kabuto_inorganic_spikes","ironPyramid":"sasori_iron_pyramid","ironSandDrizzle":"sasori_iron_drizzle","isshikiAirCubeDrop":"isshiki_black_cube","isshikiBlackRods":"isshiki_black_rods","itachiAirPhoenixFlower":"itachi_fireball","izanamiLoop":"edo_itachi_tsukuyomi_flash","jashinBloodCircle":"hidan_blood_circle","jiraiyaAirMassiveRasen":"jiraiya_rasen_burst","juubitoTruthShield":"juubito_crimson_barrier","kamuiRaikiri":"dms_kakashi_kamui_raikiri","kamuiShuriken":"dms_kakashi_kamui_shuriken","karmaRasenDan":"karma_boruto_rasendan","katsuyuAcid":"tsunade_katsuyu","katsuyuSummonUlt":"tsunade_katsuyu","kawakiArmBlade":"kawaki_arm_blade","kawakiCubeDrop":"kawaki_cube_drop","kawakiKarmaBlast":"kawaki_karma_beam","kcmKuramaBeam":"kcm_naruto_bijuudama","kcmMinatoBijuudama":"edo_minato_bijuudama","kcmMiniBijuudama":"kcm_naruto_mini_shuriken","kcmPlanetaryRasen":"kcm_naruto_planetary","kidRasengan":"naruto_kid_rasengan_hit","kirinStrike":"sasuke_kirin","kotoamatsukamiRing":"shisui_kotoamatsukami","kunaiTrapWire":"sakura_kid_bomb_exp","kuramaTailSweep":"hokage_naruto_kurama_slam","kuroariTrap":"kankuro_kuroari_trap","kusanagiExtend":"orochimaru_kusanagi_wave","kyuubiClawSlash":"kurama_naruto_fox_roar","kyuubiRoarWave":"kurama_naruto_fox_roar","larchBoneBurst":"kimimaro_clematis_drill","lavaBoilCataclysm":"mei_lava_water_ult","lavaCorrosiveWave":"mei_lava_wave","lavaMonsterGlob":"mei_lava_wave","lavaRasenShuriken":"sixpaths_lava_shuriken","ligerBomb":"raikage_liger_bomb","lightBoulderFist":"onoki_earth_pillar","lightningElbow":"raikage_lariat_bolt","limboBorderJail":"juubidara_limbo_clone","lionBarrage":"sasuke_kid_fireball","logDecoyExplosion":"sakura_kid_bomb_exp","magnetRasen":"sixpaths_magnet_rasen","majesticAttireKurama":"valley_madara_perfect_susanoo","mandaStrike":"orochimaru_manda","maskBeam":"kakuzu_mask_beam","massiveRasengan":"jiraiya_rasen_burst","megaShark":"kisame_mega_shark","mitoticRegen":"tsunade_mitotic_regen","mitsukiSnakeLightning":"mitsuki_snake_lightning","mitsukiWindScythe":"mitsuki_wind_gust","momoInukaiTakeru":"momoshiki_inukai_hounds","momoPhoenix":"momoshiki_phoenix","momoTakamimusubi":"momoshiki_crimson_orb","mountainCrusher":"neji_air_palm","mudDragonFlame":"hiruzen_fire_dragon","nagatoLaserCannon":"edo_nagato_laser","nagatoSoulDragon":"edo_nagato_soul_dragon","needleJizo":"jiraiya_rasen_burst","nerveScramble":"tsunade_nerve_scramble","nerveScrambleStrike":"tsunade_nerve_scramble","nightGuyDragon":"guy_gate8_night_dragon","nunobokoSword":"juubito_nunoboko_slash","orb_ink":"tso_orb_hd","paperLance":"konan_paper_lance","paperOceanUlt":"konan_paper_ocean","paperShuriken":"konan_paper_chakram","paperWingDive":"konan_paper_scatter","planetaryChibaku":"rinne_sasuke_susanoo_wings","puppetPoisonDarts":"kankuro_poison_cloud","rasenBarrage":"naruto_rasen_burst","rashomonGate":"orochimaru_kusanagi_wave","reaperDeathSeal":"hiruzen_reaper_shinigami","sageDoubleRasen":"sage_naruto_rasengan","sageRasenShuriken":"sage_naruto_rasenshuriken","sageSnakeDragonUlt":"kabuto_hydra_snakes","sageSnakeLightningUlt":"mitsuki_sage_dragon","sageTayuyaFlute":"kabuto_flute_waves","sageWhiteRage":"kabuto_white_dragon","samehadaDrain":"kisame_water_splash","sandMausoleum":"gaara_mausoleum","sanshouoShield":"kankuro_kuroari_trap","saradaChidoriBurst":"sarada_lightning_ball","saradaFireball":"sarada_fireball","saradaShannaroSlam":"sarada_shannaro_slam","searingMigraine":"kakuzu_searing_flame","sekizoCannon":"guy_gate8_sekizo_rings","shadowSewing":"shikamaru_shadow_spikes","shisuiSusanooDrill":"shisui_susanoo_needles","shukakuSandSpear":"gaara_kid_shukaku_spear","shurikenShadowClone":"hiruzen_shuriken_swarm","silverWheelRebirth":"toneri_silver_wheel","sixPathsUltraShuriken":"sixpaths_ultra_shuriken","sixTailsBijuudamaUlt":"sixtails_bijuudama_beam","sixTailsBoneSlam":"sixtails_bone_slam","sixTailsClaw":"sixtails_claw_slash","sixTailsOrb":"sixtails_orb_shot","smoke_puff_anime":"smoke_hd","stormReleaseFang":"juubidara_storm_fang","sub_log_hd":"log_hd","superExpansionSlam":"choji_giant_slam","susanooFlameArrow":"taka_sasuke_susanoo_bow","swampUnderworld":"jiraiya_toad_summon","tandemPaperBombs":"tobirama_tandem_blast","tenTailsCataclysm":"war_obito_tentails_cataclysm","tenseiganOrbs":"toneri_orb_burst","threeHeadedWolf":"kiba_wolf_tornado","toadFlameBullet":"jiraiya_oil_flame","totsukaBlade":"edo_itachi_totsuka_arc","tripleScytheThrow":"hidan_scythe_wave","twinLionsFist":"hinata_giant_lion","uzumakiBarrage":"naruto_kid_vermilion_rasengan","waterArmCrush":"suigetsu_water_wave","waterBlobGuard":"suigetsu_splash","waterDemonWave":"suigetsu_demon_shark","waterDragonBullet":"tobirama_water_dragon","waterDragonWall":"tobirama_water_wall","waterGreatSword":"suigetsu_sword_wave","waterGunShot":"suigetsu_water_gun","waterPillarWall":"mei_water_dragon","waterPrisonSharkDome":"kisame_water_splash","waterSeveringWave":"tobirama_water_severing","waterSharkBullet":"kisame_water_shark","weaselKamaitachi":"temari_kamatari","welcomingApproach":"asuma_senju_fists","whiteLightBlade":"kakashi_kid_white_arc","windNetGust":"temari_wind_net","windScytheFan":"temari_crescent_wind","windSeaDragon":"temari_wind_tornado","woodCuttingSprigs":"obito_wood_sprigs"};
  // __SIGNATURE_HD_END__
  Object.keys(SIGNATURE_HD).forEach(function (k) {
    if (D[k]) D[k].hd = SIGNATURE_HD[k];
  });

  function resolve(kind) { return D[kind] ? kind : REG[kind]; }

  // ---------- v12.1 96-form canonical Charge & Lunge-Wrap VFX profiles ----------
  // formId -> [archetype, primaryEl, secondaryEl, anchor]
  // archetypes: 'rasengan' | 'chidori' | 'fist' | 'palm' | 'flame' | 'water' | 'sand' | 'ink'
  var CHAR_STYLE = {
    // Naruto eras & Rasengan/Sage/KCM/Baryon users
    naruto_kid: ['rasengan', 'chakra', 'wind'],
    naruto: ['rasengan', 'chakra', 'wind'],
    sage_naruto: ['rasengan', 'chakra', 'holy'],
    kcm_naruto: ['rasengan', 'holy', 'chakra'],
    hokage_naruto: ['rasengan', 'holy', 'fire'],
    sixpaths_naruto: ['rasengan', 'holy', 'chakra'],
    kurama_naruto: ['fist', 'chakraR', 'fire'],
    sixtails_naruto: ['fist', 'chakraR', 'dark'],
    baryon: ['fist', 'chakraR', 'holy'],
    minato: ['rasengan', 'holy', 'chakra'],
    edo_minato: ['rasengan', 'holy', 'fire'],
    jiraiya: ['rasengan', 'chakra', 'fire'],
    boruto: ['rasengan', 'chakra', 'lightning'],
    karma_boruto: ['rasengan', 'chakra', 'chakraP'],
    ashura: ['rasengan', 'holy', 'wind'],
    toneri: ['rasengan', 'chakraG', 'wind'],
    // Sasuke eras & Lightning/Chidori/Susanoo users
    sasuke_kid: ['chidori', 'lightning', 'chakra'],
    sasuke: ['chidori', 'lightning', 'chakra'],
    cm2_sasuke: ['chidori', 'dark', 'chakraP'],
    taka_sasuke: ['chidori', 'lightning', 'chakraP'],
    rinne_sasuke: ['chidori', 'chakraP', 'lightning'],
    adult_sasuke: ['chidori', 'chakraP', 'lightning'],
    kakashi_kid: ['chidori', 'lightning', 'steel'],
    kakashi: ['chidori', 'lightning', 'chakra'],
    anbu_kakashi: ['chidori', 'lightning', 'steel'],
    dms_kakashi: ['chidori', 'chakra', 'dark'],
    raikage: ['chidori', 'lightning', 'holy'],
    killerbee: ['chidori', 'lightning', 'chakraR'],
    sarada: ['chidori', 'lightning', 'fire'],
    indra: ['chidori', 'chakraP', 'lightning'],
    mitsuki: ['chidori', 'chakraG', 'wind'],
    // Taijutsu / Chakra-Fist / Strength / Karma users
    tsunade: ['fist', 'chakraG', 'chakraR'],
    sakura: ['fist', 'chakraR', 'chakra'],
    sakura_kid: ['fist', 'chakraR', 'steel'],
    rocklee: ['fist', 'chakraG', 'wind'],
    rocklee_kid: ['fist', 'chakraG', 'wind'],
    gate6_lee: ['fist', 'chakraG', 'fire'],
    guy: ['fist', 'chakraG', 'wind'],
    guy_gate8: ['fist', 'chakraR', 'fire'],
    choji: ['fist', 'chakraR', 'earth'],
    choji_kid: ['fist', 'earth', 'chakraR'],
    kiba: ['fist', 'sand', 'wind'],
    kiba_kid: ['fist', 'sand', 'wind'],
    kawaki: ['fist', 'chakraR', 'ink'],
    momoshiki: ['fist', 'chakraR', 'holy'],
    // Byakugan / Rinnegan / Dust / Mind Palm users
    neji: ['palm', 'chakra', 'steel'],
    neji_kid: ['palm', 'chakra', 'steel'],
    hinata: ['palm', 'chakraP', 'chakra'],
    hinata_kid: ['palm', 'chakra', 'chakraP'],
    pain: ['palm', 'chakraP', 'dark'],
    edo_nagato: ['palm', 'chakraP', 'chakraR'],
    kaguya: ['palm', 'steel', 'chakraP'],
    onoki: ['palm', 'steel', 'earth'],
    ino: ['palm', 'chakraP', 'chakraR'],
    ino_kid: ['palm', 'chakraP', 'chakraR'],
    // Fire / Amaterasu / Lava / Clay / Blood users
    itachi: ['flame', 'fire', 'ink'],
    edo_itachi: ['flame', 'fire', 'ink'],
    shisui: ['flame', 'fire', 'chakraG'],
    madara: ['flame', 'fire', 'chakraP'],
    valley_madara: ['flame', 'fire', 'chakraP'],
    obito: ['flame', 'fire', 'dark'],
    obito_kid: ['flame', 'fire', 'chakraR'],
    war_obito: ['flame', 'dark', 'chakraP'],
    hiruzen: ['flame', 'fire', 'holy'],
    asuma: ['flame', 'wind', 'fire'],
    mei: ['flame', 'lava', 'water'],
    deidara: ['flame', 'holy', 'fire'],
    kakuzu: ['flame', 'fire', 'lightning'],
    hidan: ['flame', 'chakraR', 'dark'],
    // Water / Ice / FTG-Water blade users
    tobirama: ['water', 'water', 'holy'],
    kisame: ['water', 'water', 'chakra'],
    zabuza: ['water', 'water', 'steel', 'weapon_tip'],
    suigetsu: ['water', 'water', 'steel', 'weapon_tip'],
    haku: ['water', 'water', 'steel'],
    // Sand / Wood / Wind / Paper / Bone / Bug / Puppet / Weapon users
    gaara: ['sand', 'sand', 'earth'],
    gaara_kid: ['sand', 'sand', 'earth'],
    hashirama: ['sand', 'wood', 'holy'],
    sage_hashirama: ['sand', 'wood', 'holy'],
    yamato: ['sand', 'wood', 'earth'],
    temari: ['sand', 'wind', 'steel', 'weapon_tip'],
    konan: ['sand', 'steel', 'chakra'],
    kimimaro: ['sand', 'steel', 'earth'],
    shino: ['sand', 'bug', 'dark'],
    shino_kid: ['sand', 'bug', 'dark'],
    sasori: ['sand', 'chakraR', 'ink'],
    kankuro: ['sand', 'chakraP', 'dark'],
    tenten: ['sand', 'steel', 'holy'],
    tenten_kid: ['sand', 'steel', 'holy'],
    // Ink / Shadow / Truth-Seeker / Snake users
    sai: ['ink', 'ink', 'steel'],
    shikamaru: ['ink', 'ink', 'dark'],
    shikamaru_kid: ['ink', 'ink', 'dark'],
    juubito: ['ink', 'ink', 'chakraR'],
    juubidara: ['ink', 'ink', 'chakraP'],
    isshiki: ['ink', 'ink', 'chakraR'],
    orochimaru: ['ink', 'dark', 'chakraP'],
    kabuto: ['ink', 'steel', 'chakraG']
  };

  function fighterFormId(f) {
    if (!f) return '';
    var d = f.def || {};
    if (f.awakened && d.awakenSpriteId) return d.awakenSpriteId;
    if (f.formId) return f.formId;
    return d.id || '';
  }
  function getCharStyle(f) {
    var fid = fighterFormId(f);
    var entry = CHAR_STYLE[fid] || (f && f.def && CHAR_STYLE[f.def.id]);
    if (entry) {
      return {
        arch: entry[0],
        el: entry[1],
        el2: entry[2] || entry[1],
        anchor: entry[3] || 'hand_R',
        pal: PAL[entry[1]] || PAL.chakra,
        pal2: PAL[entry[2] || entry[1]] || PAL.chakra
      };
    }
    return { arch: 'rasengan', el: 'chakra', el2: 'wind', anchor: 'hand_R', pal: PAL.chakra, pal2: PAL.wind };
  }

  // Hand-anchored Charge VFX (synced to ANIM_V12.getPhase === 'charge')
  function drawChargeFX(c, x, y, dir, st, cp, isSuper, isAwaken, seed) {
    var P = st.pal, P2 = st.pal2, arch = st.arch;
    var r = (isAwaken ? 30 : (isSuper ? 22 : 16)) * (.55 + .55 * cp) * (.92 + .1 * Math.sin(tick * .55));
    var rnd = mul((seed ^ (tick >> 1) * 131) >>> 0);
    var isDark = (st.el === 'ink' || st.el === 'dark');
    c.save();
    c.translate(x, y);
    c.scale(dir, 1);

    // Outer ambient gather glow
    c.globalCompositeOperation = 'lighter';
    glow(c, 0, 0, r * 2.1, isDark ? P[3] : P[2], .45 * (.4 + .6 * cp));
    glow(c, 0, 0, r * 1.25, P[1], .7 * (.4 + .6 * cp));

    if (arch === 'rasengan') {
      drawRasenganPhysics(c, 'rasengan_hd', 0, 0, r, { age: tick, E: .65 + .35 * cp, seed: seed, dir: dir }, P, false);
    } else if (arch === 'chidori') {
      drawLightningPhysics(c, 'lightning_hd', 0, 0, r * 2.55, r * 2.55, { age: tick, E: .72 + .28 * cp, seed: seed, dir: dir }, P, 'orb');
    } else if (arch === 'fist') {
      // Condensed chakra-impact fist sheath + 4-point anime flare + rising sparks
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = '#161220'; c.lineWidth = 2.4; c.globalAlpha = .88;
      c.beginPath(); c.arc(0, 0, r * .92, 0, TAU); c.stroke();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = P[1]; c.lineWidth = 3; c.globalAlpha = .9;
      c.beginPath(); c.arc(0, 0, r * .86, 0, TAU); c.stroke();
      // anime 4-point impact star
      c.fillStyle = P[0]; c.globalAlpha = .95;
      c.beginPath();
      for (var p = 0; p < 8; p++) {
        var pa = p * Math.PI / 4 + tick * .08, pr2 = (p % 2 === 0) ? r * 1.45 : r * .34;
        if (p === 0) c.moveTo(Math.cos(pa) * pr2, Math.sin(pa) * pr2); else c.lineTo(Math.cos(pa) * pr2, Math.sin(pa) * pr2);
      }
      c.closePath(); c.fill();
      // secondary pulsing ring
      c.strokeStyle = P2[1]; c.lineWidth = 2; c.globalAlpha = .72;
      c.beginPath(); c.arc(0, 0, r * (1.1 + .25 * ((tick % 12) / 12)), 0, TAU); c.stroke();
    } else if (arch === 'palm') {
      // Twin rotating gentle-fist / Rinnegan trigrams rings
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = '#141828'; c.lineWidth = 2.4; c.globalAlpha = .82;
      c.beginPath(); c.arc(0, 0, r * 1.05, 0, TAU); c.stroke();
      c.globalCompositeOperation = 'lighter';
      for (var g2 = 0; g2 < 2; g2++) {
        var rr2 = r * (g2 === 0 ? 1.0 : .68), dir2 = g2 === 0 ? 1 : -1;
        c.strokeStyle = g2 === 0 ? P[1] : P2[0]; c.lineWidth = 2.2; c.globalAlpha = .9;
        c.beginPath(); c.arc(0, 0, rr2, tick * .15 * dir2, tick * .15 * dir2 + TAU * .75); c.stroke();
      }
      c.fillStyle = P[0]; c.globalAlpha = .92;
      c.beginPath(); c.arc(0, 0, r * .34, 0, TAU); c.fill();
    } else if (arch === 'flame') {
      // Rising flickering flame / Amaterasu tongues circling hand (ZERO fan spin!)
      var darkCore = (st.el2 === 'ink' || st.el === 'dark');
      drawFlamePhysics(c, darkCore ? 'amaterasu_hd' : 'fireball_hd', 0, 0, r * 2.45, r * 2.55, { age: tick, E: .72 + .28 * cp, seed: seed, dir: dir }, P, { isAmaterasu: darkCore, isLava: st.el === 'lava', vertical: true, hasTail: false });
    } else if (arch === 'water') {
      // Orbiting hydro ribbons + foam highlights + golden FTG glint if secondary is holy
      for (var w = 0; w < 3; w++) {
        var wa = tick * .18 + w * TAU / 3;
        c.globalCompositeOperation = 'source-over';
        c.strokeStyle = '#0e2038'; c.lineWidth = 4.2; c.globalAlpha = .7;
        c.beginPath(); c.arc(0, 0, r * (.75 + w * .18), wa, wa + 1.8); c.stroke();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = (w === 2 && st.el2 === 'holy') ? P2[1] : P[w % 2]; c.lineWidth = 2.4; c.globalAlpha = .92;
        c.beginPath(); c.arc(0, 0, r * (.75 + w * .18), wa, wa + 1.8); c.stroke();
      }
      c.fillStyle = P[0]; c.globalAlpha = .9; c.beginPath(); c.arc(0, 0, r * .36, 0, TAU); c.fill();
    } else if (arch === 'sand') {
      // Orbiting sand / wood / petal / bone shards with crisp ink edges
      c.globalCompositeOperation = 'source-over';
      for (var sd2 = 0; sd2 < 7; sd2++) {
        var sa2 = sd2 / 7 * TAU + tick * .16, sdist = r * (.7 + .35 * Math.sin(tick * .2 + sd2));
        var sx2 = Math.cos(sa2) * sdist, sy2 = Math.sin(sa2) * sdist * .85, ss2 = r * .28;
        c.save(); c.translate(sx2, sy2); c.rotate(sa2 * 1.6);
        c.fillStyle = P[sd2 % 2 ? 1 : 2]; c.strokeStyle = '#1c1814'; c.lineWidth = 1.4; c.globalAlpha = .92;
        c.beginPath(); c.moveTo(ss2, 0); c.lineTo(0, ss2 * .7); c.lineTo(-ss2, 0); c.lineTo(0, -ss2 * .7); c.closePath(); c.fill(); c.stroke();
        c.restore();
      }
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = P[0]; c.lineWidth = 1.8; c.globalAlpha = .8;
      c.beginPath(); c.arc(0, 0, r * .62, tick * .2, tick * .2 + TAU * .7); c.stroke();
    } else {
      // 'ink': high-contrast black-ink sphere with bright luminous rim + swirling brush tendrils
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#090b14'; c.strokeStyle = P2[3] || P[3]; c.lineWidth = 2.6; c.globalAlpha = .96;
      c.beginPath(); c.arc(0, 0, r * .88, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = P[0]; c.lineWidth = 1.5;
      for (var ik = 0; ik < 3; ik++) {
        var ia = tick * .2 + ik * TAU / 3;
        c.beginPath(); c.arc(0, 0, r * (1.1 + ik * .12), ia, ia + 1.5); c.stroke();
      }
    }
    c.restore();
  }

  // Directional anime speed/element Lunge-Wrap VFX (synced to ANIM_V12.getPhase === 'release')
  function drawLungeWrapFX(c, cx, cy, hx, hy, dir, st, rp, isSuper, isDash, seed) {
    var P = st.pal, P2 = st.pal2, arch = st.arch;
    var envR = Math.sin(clamp(rp, 0, 1) * Math.PI);
    if (envR <= .04) return;
    var rnd = mul((seed ^ (tick >> 1) * 257) >>> 0);
    var len = (isDash ? 58 : (isSuper ? 128 : 94)) * (.75 + .35 * envR);
    var spreadY = isDash ? 26 : (isSuper ? 44 : 34);
    var isDark = (st.el === 'ink' || st.el === 'dark');

    c.save();
    c.translate(cx, cy);
    c.scale(dir, 1);

    // 1) Razor-sharp tapered anime speed/element wedges trailing behind the body
    var nLines = isDash ? 4 : (isSuper ? 8 : 6);
    for (var i = 0; i < nLines; i++) {
      var ly = ((i / (nLines - 1 || 1)) - .5) * 2 * spreadY + (rnd() - .5) * 6;
      var xLead = 20 - Math.abs(ly) * .32;
      var xTail = xLead - len * (.5 + rnd() * .55);
      var hw = (i % 3 === 0 ? 2.4 : 1.5) * (isSuper ? 1.2 : 1);
      // dark-ink backing wedge for anime crispness
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = envR * (isDash ? .42 : .68);
      c.fillStyle = '#121624';
      c.beginPath();
      c.moveTo(xLead + 7, ly);
      c.lineTo(xLead - 4, ly - hw - 1.3);
      c.lineTo(xTail, ly);
      c.lineTo(xLead - 4, ly + hw + 1.3);
      c.closePath(); c.fill();
      // vivid tapered element wedge
      c.globalCompositeOperation = isDark ? 'source-over' : 'lighter';
      c.globalAlpha = envR * (isDash ? .78 : .94);
      c.fillStyle = (i % 3 === 0) ? P[0] : (i % 2 ? P[1] : P2[1]);
      c.beginPath();
      c.moveTo(xLead + 5, ly);
      c.lineTo(xLead - 4, ly - hw);
      c.lineTo(xTail, ly);
      c.lineTo(xLead - 4, ly + hw);
      c.closePath(); c.fill();
    }

    // 2) Archetype-specific body-wrap sheath (e.g. Sasuke horizontal Chidori lightning wrap!)
    if (!isDash) {
      if (arch === 'chidori') {
        c.globalCompositeOperation = 'lighter';
        var bolts = isSuper ? 5 : 4;
        for (var b = 0; b < bolts; b++) {
          var by0 = (b - (bolts - 1) * .5) * 14;
          var pts = [[24, by0 * .5]];
          var bx = 24, by = by0 * .5;
          for (var seg = 0; seg < 5; seg++) {
            bx -= len * .18;
            by = by0 + (rnd() - .5) * 18;
            pts.push([bx, by]);
          }
          c.strokeStyle = P[2]; c.lineWidth = 3.8; c.globalAlpha = envR * .75;
          c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (seg = 1; seg < pts.length; seg++) c.lineTo(pts[seg][0], pts[seg][1]); c.stroke();
          c.strokeStyle = P[0]; c.lineWidth = 1.7; c.globalAlpha = envR * .98;
          c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (seg = 1; seg < pts.length; seg++) c.lineTo(pts[seg][0], pts[seg][1]); c.stroke();
        }
      } else if (arch === 'rasengan' || arch === 'palm') {
        // forward wind-chakra cone + concentric shockwave rings
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = P[0]; c.lineWidth = 2.4; c.globalAlpha = envR * .85;
        c.beginPath(); c.moveTo(32, 0); c.lineTo(-len * .45, -spreadY * .78); c.moveTo(32, 0); c.lineTo(-len * .45, spreadY * .78); c.stroke();
        for (var rg = 0; rg < 2; rg++) {
          var rx = 10 - rg * 28 - rp * 18;
          c.strokeStyle = rg === 0 ? P[0] : P[1]; c.lineWidth = 2.2; c.globalAlpha = envR * .78;
          c.beginPath(); c.ellipse(rx, 0, 8, spreadY * (.45 + rg * .22), 0, 0, TAU); c.stroke();
        }
      } else if (arch === 'fist') {
        // kinetic thrust shockwave cone + twin power rings
        c.globalCompositeOperation = 'lighter';
        for (var fr = 0; fr < 2; fr++) {
          var frx = 16 - fr * 26;
          c.strokeStyle = fr === 0 ? P[0] : P2[1]; c.lineWidth = 3.2 - fr; c.globalAlpha = envR * .88;
          c.beginPath(); c.ellipse(frx, 0, 9, spreadY * (.52 + fr * .22), 0, 0, TAU); c.stroke();
        }
      } else if (arch === 'flame' || arch === 'water' || arch === 'sand' || arch === 'ink') {
        // sweeping curved elemental wake ribbons hugging the body
        c.globalCompositeOperation = isDark ? 'source-over' : 'lighter';
        for (var rb = 0; rb < 3; rb++) {
          var rby = (rb - 1) * 18;
          c.strokeStyle = isDark ? (rb === 1 ? P2[3] || P[3] : '#0b0e18') : (rb === 1 ? P[0] : P[1]);
          c.lineWidth = rb === 1 ? 3.2 : 2.2; c.globalAlpha = envR * .88;
          c.beginPath();
          c.moveTo(22, rby * .5);
          c.quadraticCurveTo(-len * .35, rby + Math.sin(tick * .4 + rb) * 14, -len * .85, rby * 1.15);
          c.stroke();
        }
      }
    }
    c.restore();

    // 3) Carry a vivid hand-anchored impact glow on hand_R during early-to-mid release of skill/super
    if (!isDash && rp < .72 && (arch === 'rasengan' || arch === 'chidori' || arch === 'fist' || arch === 'palm')) {
      drawChargeFX(c, hx, hy, dir, st, 1.0 - rp * .35, isSuper, false, seed + 19);
    }
  }

  // v13.1 Zero-Occlusion helpers for 48-frame HD characters (NEVER draw over face/torso)
  function drawTrailingDash48FX(c, cx, cy, dir, st, rp, maxAlpha, seed) {
    var P = st.pal, P2 = st.pal2;
    var envR = Math.sin(clamp(rp, 0, 1) * Math.PI);
    if (envR <= .04) return;
    var rnd = mul((seed ^ (tick >> 1) * 257) >>> 0);
    var len = 56 * (.75 + .35 * envR);
    var isDark = (st.el === 'ink' || st.el === 'dark');
    c.save();
    c.translate(cx, cy);
    c.scale(dir, 1);
    for (var i = 0; i < 4; i++) {
      var ly = ((i / 3) - .5) * 44 + (rnd() - .5) * 5;
      // Strictly behind the character's back (xLead <= -24px), NEVER touching torso/face
      var xLead = -24 - Math.abs(ly) * .2;
      var xTail = xLead - len * (.55 + rnd() * .5);
      var hw = (i % 2 === 0 ? 2.0 : 1.3);
      c.globalCompositeOperation = isDark ? 'source-over' : 'lighter';
      c.globalAlpha = envR * maxAlpha;
      c.fillStyle = (i % 2 === 0) ? P[0] : (P2[1] || P[1]);
      c.beginPath();
      c.moveTo(xLead, ly);
      c.lineTo(xLead - 7, ly - hw);
      c.lineTo(xTail, ly);
      c.lineTo(xLead - 7, ly + hw);
      c.closePath(); c.fill();
    }
    c.restore();
  }

  function drawPeripheralAwaken48FX(c, fx, fy, dir, st, cp) {
    var P = st.pal;
    var a = clamp((.18 + .17 * cp), 0, .35);
    if (a <= .02) return;
    c.save();
    c.translate(fx, fy - 4);
    // Subtle peripheral ground ring & outer rim burst outside torso center
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = a;
    c.strokeStyle = P[1];
    c.lineWidth = 3;
    var rx = 44 + 14 * cp + Math.sin(tick * .35) * 3;
    c.beginPath();
    c.ellipse(0, 0, rx, rx * .26, 0, 0, TAU);
    c.stroke();
    c.strokeStyle = P[0];
    c.lineWidth = 1.6;
    c.globalAlpha = a * .85;
    c.beginPath();
    c.ellipse(0, 0, rx * 1.18, rx * .30, 0, tick * .12, tick * .12 + TAU * .72);
    c.stroke();
    c.restore();
  }

  function drawFighterSync(c, fs) {
    if (!fs || !fs.length) return;
    var A = root.ANIM_V12;
    for (var j = 0; j < fs.length; j++) {
      var f = fs[j];
      if (!f) continue;
      var ph = null;
      try { if (A && A.getPhase) ph = A.getPhase(f); } catch (e) { }
      if (!ph && f.__phase) ph = f.__phase;
      if (!ph || !ph.phase || ph.phase === 'idle' || ph.phase === 'windup' || ph.phase === 'recover') continue;
      var stName = ph.state || f.state || '';
      var isSkill = /^(spec|upSpec|subSpec|airSpec|super|upSuper|downSuper|airSuper)$/.test(stName);
      var isSuper = /^(super|upSuper|downSuper|airSuper)$/.test(stName);
      var isAwaken = stName === 'awaken';
      var isDash = stName === 'dash' || stName === 'airdash';
      if (!isSkill && !isAwaken && !isDash) continue;
      var is48 = !!(f.__v12 && f.__v12.last && f.__v12.last.is48);
      var style = getCharStyle(f);
      var dir = f.facing < 0 ? -1 : 1;
      var seed = (j + 1) * 4099;

      // CRITICAL v13.1: Zero occlusion on native 48-frame HD characters!
      // 48f sheets already contain the character's hand-drawn jutsu art — never cover face/torso.
      if (is48) {
        if (isDash && ph.phase === 'release') {
          var chest48 = anchorPos(f, 'chest');
          var rp48 = clamp((ph.p - .15) / .70, 0, 1);
          if (chest48) drawTrailingDash48FX(c, chest48.x, chest48.y, dir, style, rp48, .55, seed);
        } else if (isAwaken && (ph.phase === 'charge' || ph.phase === 'release')) {
          var cp48 = clamp((ph.p - .20) / .50, 0, 1);
          drawPeripheralAwaken48FX(c, f.x, f.y, dir, style, cp48);
        } else if (isSkill && ph.phase === 'release' && Math.abs(f.vx || 0) > 7) {
          // Ultra-subtle trailing speedlines strictly behind -24px during fast dash-lunge specials
          var chestLunge = anchorPos(f, 'chest');
          var rpLunge = clamp((ph.p - .50) / .30, 0, 1);
          if (chestLunge) drawTrailingDash48FX(c, chestLunge.x, chestLunge.y, dir, style, rpLunge, .28, seed);
        }
        continue;
      }

      // Legacy non-48f characters (remaining 2 playable chars + 8f forms): full charge + lunge-wrap
      if (ph.phase === 'charge' && (isSkill || isAwaken)) {
        var anc = anchorPos(f, isAwaken ? 'chest' : style.anchor);
        var cp = isAwaken ? clamp((ph.p - .25) / .30, 0, 1) : clamp((ph.p - .26) / .24, 0, 1);
        if (anc) drawChargeFX(c, anc.x, anc.y, dir, style, cp, isSuper, isAwaken, seed);
      } else if (ph.phase === 'release') {
        var chest = anchorPos(f, 'chest');
        var hand = anchorPos(f, style.anchor);
        var rp = isDash ? clamp((ph.p - .15) / .70, 0, 1) : clamp((ph.p - .50) / .30, 0, 1);
        if (chest && hand) drawLungeWrapFX(c, chest.x, chest.y, hand.x, hand.y, dir, style, rp, isSuper, isDash, seed);
      }
    }
  }

  // ---------- instances ----------
  var fx = []; for (i = 0; i < MAX_FX; i++) fx.push({ on: 0 });
  var fxIdx = 0, tick = 0, i;
  var FALLBACK = {
    hand_R: [28, -58], hand_L: [-6, -58], weapon_tip: [46, -54], mouth: [14, -72], chest: [6, -62], head: [4, -88], feet: [0, 0], back: [-18, -60], foot_R: [14, -6]
  };
  function anchorPos(owner, name) {
    if (!owner) return null;
    try {
      var A = root.ANIM_V12;
      if (A && A.getAnchor) { var r = A.getAnchor(owner, name); if (r) { if (typeof r.x === 'number') return { x: r.x, y: r.y }; if (r.length) return { x: r[0], y: r[1] }; } }
    } catch (e) { }
    var f = FALLBACK[name] || FALLBACK.chest, fc = owner.facing || 1;
    return { x: owner.x + f[0] * fc, y: owner.y + f[1] };
  }

  function spawn(kind, o) {
    o = o || {}; var id = resolve(kind); if (!id) return null; var d = D[id];
    var e = null; for (var k = 0; k < MAX_FX; k++) { var c = fx[(fxIdx + k) % MAX_FX]; if (!c.on) { e = c; break; } }
    if (!e) e = fx[fxIdx]; fxIdx = (fxIdx + 1) % MAX_FX; // overwrite oldest-ish when capped
    e.on = 1; e.id = id; e.kind = kind; e.d = d; e.x = o.x || 0; e.y = o.y || 0; e.dir = (o.facing < 0) ? -1 : 1; e.owner = o.owner || null; e.anchor = o.anchor || null;
    e.charId = o.charId || (o.owner && typeof o.owner === 'object' ? fighterFormId(o.owner) : '');
    e.hdPart = o.hdPart || null;
    e.scale = (o.scale || 1) * (SCALE[kind] || 1); e.age = 0; e.dur = o.dur || d.dur; e.loop = !!o.loop; e.seed = (Math.random() * 1e9) | 0; e.rot = o.rot || 0;
    return e;
  }
  function update() {
    tick++;
    for (var k = 0; k < MAX_FX; k++) {
      var e = fx[k]; if (!e.on) continue; e.age++;
      if (e.anchor && e.owner) { var p = anchorPos(e.owner, e.anchor); if (p) { e.x = p.x; e.y = p.y; e.dir = e.owner.facing < 0 ? -1 : 1; } }
      if (!e.loop && e.age > e.dur) e.on = 0;
    }
    updateParts();
  }
  function renderOne(c, d, x, y, dir, scale, age, dur, seed, loop, rot, kind, charId, hdPart, fOwner) {
    var t = loop ? Math.min(.5, age / 30) : clamp(age / dur, 0, 1), E = loop ? Math.min(1, .25 + age / 10) : env(t);
    c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(dir, 1); c.globalCompositeOperation = (d.el === 'ink' || d.opaque) ? 'source-over' : 'lighter';
    // ink/dark/smoke use normal compositing for body so they read crisply
    var o = { t: t, E: E, age: age, scale: scale, seed: seed, dir: dir, wx: x, wy: y, looping: loop, kind: kind || d.kind, charId: charId || '', hdPart: hdPart || null, fOwner: fOwner || null };
    S[d.shape](c, d, o);
    c.restore(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  var _fighters = function () { return root.__fighters ? root.__fighters() : []; };
  function rim(c, e, f) {
    var dx = e.x - f.x, dy = e.y - (f.y - 45), dist = Math.sqrt(dx * dx + dy * dy), reach = 190 * e.scale + 60;
    if (dist > reach || f === e.owner && e.anchor) return;
    var P = PAL[e.d.el][3], k = (1 - dist / reach) * env(clamp(e.age / e.dur, 0, 1)), side = dx >= 0 ? 1 : -1;
    c.save(); c.beginPath(); c.ellipse(f.x, f.y - 46, 26, 48, 0, 0, TAU); c.clip();
    c.globalCompositeOperation = 'lighter'; glow(c, e.x, e.y, reach, P, .5 * k);
    c.globalAlpha = .9 * k; c.strokeStyle = P; c.lineWidth = 3; c.beginPath(); c.ellipse(f.x, f.y - 46, 25, 47, 0, side > 0 ? -1.2 : Math.PI - 1.2 + 0, side > 0 ? 1.2 : Math.PI + 1.2); c.stroke();
    c.restore();
  }
  function draw(c) {
    var fs = _fighters(), k;
    if (fs && fs.length) {
      var sig = '';
      for (var fi = 0; fi < fs.length; fi++) {
        var ff = fs[fi];
        if (!ff || !ff.def) continue;
        sig += (ff.def.id || '') + (ff.awakened ? '*' : '') + '|';
      }
      if (sig && sig !== _lastPreloadSig) {
        _lastPreloadSig = sig;
        preloadCharVfx(fs);
      }
    }
    c.save();
    drawFighterSync(c, fs);
    for (k = 0; k < MAX_FX; k++) { var e = fx[k]; if (!e.on) continue; renderOne(c, e.d, e.x, e.y, e.dir, e.scale, e.age, e.dur, e.seed, e.loop, e.rot, e.kind, e.charId, e.hdPart, e.owner); }
    drawParts(c);
    for (k = 0; k < MAX_FX; k++) { e = fx[k]; if (!e.on || !e.d.rim) continue; for (var j = 0; j < fs.length; j++) if (fs[j]) rim(c, e, fs[j]); }
    c.restore();
  }
  // v13.1 Universal V12_KIND_STYLE -> HD VFX mapper (100% coverage for all U/WU/SU/I/WI/SI/Air-I projectiles)
  var KS_PAL_MAP = {
    gold: 'holy', kurama: 'chakraR', red: 'chakraR', blood: 'chakraR', pink: 'chakraR',
    purple: 'chakraP', green: 'chakraG', slime: 'chakraG', poison: 'chakraG',
    black: 'ink', ink: 'ink', dark: 'dark', fire: 'fire', lava: 'lava', boil: 'lava',
    lightning: 'lightning', water: 'water', mist: 'water', ice: 'water', steam: 'water',
    wind: 'wind', sand: 'sand', earth: 'earth', wood: 'wood',
    steel: 'steel', white: 'steel', bone: 'steel', paper: 'steel', chakra: 'chakra'
  };
  function synthFromKindStyle(p) {
    if (!p || !p.kind) return null;
    var k = p.kind;
    if (D[k]) return D[k];
    var ks = root.V12_KIND_STYLE && root.V12_KIND_STYLE[k];
    var ksShape = ks ? ks[0] : ((p.isBeam || p.beamGrow || (p.w || 0) > (p.h || 50) * 2.2) ? 'beam' : 'orb');
    var ksPal = ks ? ks[1] : 'chakra';
    var el = KS_PAL_MAP[ksPal] || 'chakra';
    var shape = 'orb', r = 42, dur = 44, ex = { rim: 1, trail: 1 };
    if (ksShape === 'flame') { shape = 'orb'; r = 34; ex.hd = (ksPal === 'black') ? 'amaterasu_hd' : 'fireball_hd'; }
    else if (ksShape === 'crescent' || ksShape === 'sword') { shape = 'slash'; r = 64; dur = 22; ex.trail = 0; }
    else if (ksShape === 'shard' || ksShape === 'rain') {
      shape = 'slash'; r = 56; dur = 22; ex.trail = 0;
      ex.hd = (ksPal === 'ice') ? 'ice_crystal_hd' : (ksPal === 'wood' ? 'wood_spike_hd' : (ksPal === 'black' ? 'amaterasu_hd' : 'shuriken_storm_hd'));
    } else if (ksShape === 'star') {
      shape = 'spark'; r = 34; dur = 24; ex.trail = 0;
      ex.hd = (ksPal === 'paper') ? 'paper_storm_hd' : (ksPal === 'dark' ? 'kamui_hd' : (ksPal === 'kurama' ? 'magatama_hd' : 'rasenshuriken_hd'));
    } else if (ksShape === 'beam' || ksShape === 'bolt') { shape = 'beam'; r = 48; dur = 40; ex.trail = 0; }
    else if (ksShape === 'burst' || ksShape === 'fist' || ksShape === 'skull' || ksShape === 'tag') {
      shape = 'burst'; r = 64; dur = 38; ex.trail = 0;
      if (ksShape === 'tag') ex.hd = 'explosion_hd';
    } else if (ksShape === 'ring' || ksShape === 'bubble') {
      shape = 'ring'; r = 64; dur = 48; ex.trail = 0;
      if (ksPal === 'slime') ex.hd = 'katsuyu_hd';
    } else if (ksShape === 'gwave' || ksShape === 'leaves') { shape = 'wave'; r = 64; dur = 46; ex.trail = 0; }
    else if (ksShape === 'column' || ksShape === 'wall') {
      shape = 'column'; r = 48; dur = 48; ex.trail = 0;
      if (ksPal === 'ice') ex.hd = 'ice_crystal_hd';
      else if (ksPal === 'paper') ex.hd = 'paper_storm_hd';
    } else if (ksShape === 'vortex') { shape = 'eyes'; r = 50; dur = 48; ex.trail = 0; }
    else if (ksShape === 'beast') {
      shape = 'summon'; r = 66; dur = 52; ex.trail = 0;
      ex.animal = (ksPal === 'slime') ? 'slug' : (ksPal === 'water' ? 'shark' : 'wolf');
    } else if (ksShape === 'serpent') {
      shape = 'summon'; r = 66; dur = 52; ex.trail = 0;
      ex.animal = (ksPal === 'water' || ksPal === 'fire' || ksPal === 'wood' || ksPal === 'blood') ? 'dragon' : 'snake';
    } else if (ksShape === 'bird') { shape = 'summon'; r = 64; dur = 50; ex.trail = 0; ex.animal = 'bird'; }
    else if (ksShape === 'hand') { shape = 'summon'; r = 66; dur = 50; ex.trail = 0; ex.animal = 'hands'; }
    else if (ksShape === 'swarm') { shape = 'summon'; r = 64; dur = 50; ex.trail = 0; ex.animal = (ksPal === 'water') ? 'shark' : 'bugs'; }
    def(k, shape, el, r, dur, ex);
    return D[k];
  }

  // Existing projectiles: draws with p.kind via CHAR_VFX_HD -> SIGNATURE_HD -> fallback + elongating beam + airSuper support.
  function drawProjectile(c, p, tk) {
    if (!p) return false;
    var id = resolve(p.kind);
    var d = id ? D[id] : synthFromKindStyle(p);
    if (!d) return false;
    var isBeam = (d.shape === 'beam') || !!p.isBeam || !!p.beamGrow;
    var dir = (isBeam && p.dir) ? (p.dir < 0 ? -1 : 1)
      : (p.vx < -.05 ? -1 : (p.vx > .05 ? 1 : (p.dir ? (p.dir < 0 ? -1 : 1) : (p.followOwner ? (p.followOwner.facing < 0 ? -1 : 1) : 1))));
    var sc = ((p.w || 50) / (d.r * 1.6)) * (SCALE[p.kind] ? 1 : 1); sc = clamp(sc, .6, 2.6);
    var age = (p.age !== undefined ? p.age : tk) | 0;
    var fOwner = (p.followOwner && typeof p.followOwner === 'object') ? p.followOwner
      : ((p.owner && typeof p.owner === 'object') ? p.owner : null);
    if (!fOwner && typeof p.owner === 'number') {
      var fsOwner = _fighters();
      if (fsOwner && fsOwner[p.owner]) fOwner = fsOwner[p.owner];
    }
    var charId = p.charId || (fOwner ? fighterFormId(fOwner) : '') || '';
    var isAirSuper = !!(p.isAirSuper || p.slot === 'AI' || (fOwner && fOwner.state === 'airSuper'));
    var drawX = p.x, drawY = p.y, beamLen = 0, beamH = 0;
    if (isBeam) {
      if (typeof p.beamCurW === 'number' && p.beamCurW > 0) {
        beamLen = p.beamCurW;
      } else {
        var targetW = p.beamMaxW || p.w || (d.r * 3.4 * sc);
        beamLen = targetW * clamp((age + 1.5) / 6.5, .24, 1);
      }
      beamH = p.h || (d.r * 1.45 * sc);
      if (typeof p.originX === 'number') {
        drawX = p.originX;
        drawY = (typeof p.originY === 'number') ? p.originY : p.y;
      } else {
        drawX = p.x - dir * ((p.w || beamLen) * .5);
        drawY = p.y;
      }
    }
    var pitch = 0;
    if (typeof p.beamAngle === 'number') {
      pitch = p.beamAngle;
    } else if (!p.followOwner && Math.abs(p.vy || 0) > 2.0 && (isBeam || d.shape === 'orb' || d.shape === 'slash')) {
      var peekHd = resolveHdPart(d, { kind: p.kind, charId: charId, hdPart: p.hdPart, fOwner: fOwner }, null);
      if (classifyPhysics(d, { kind: p.kind }, peekHd) !== 'amaterasu') {
        pitch = clamp(Math.atan2(p.vy || 0, Math.max(.5, Math.abs(p.vx || 0))), -1.45, 1.45);
      }
    }
    c.save(); c.globalCompositeOperation = (d.el === 'ink' || d.opaque) ? 'source-over' : 'lighter';
    var t = Math.min(.5, age / 30);
    var o = {
      t: t, E: Math.min(1, .3 + age / 8), age: age, scale: sc,
      seed: (p.id || 7) * 977 | 0, dir: dir, wx: drawX, wy: drawY, looping: true,
      kind: p.kind, charId: charId, hdPart: p.hdPart || null, fOwner: fOwner, isAirSuper: isAirSuper,
      beamLen: isBeam ? beamLen : undefined, beamH: isBeam ? beamH : undefined,
      beamMaxW: isBeam ? (p.beamMaxW || p.w || beamLen) : undefined, p: p
    };
    c.translate(drawX, drawY); c.scale(dir, 1);
    if (pitch) c.rotate(pitch);
    var shapeFn = isBeam ? S.beam : (S[d.shape] || S.orb);
    shapeFn(c, d, o);
    c.restore(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (d.rim) { var fs = _fighters(), pe = { x: p.x, y: p.y, scale: sc, age: Math.min(age, 12), dur: 40, d: d, owner: p.owner || p.followOwner, anchor: null }; for (var j = 0; j < fs.length; j++) if (fs[j]) rim(c, pe, fs[j]); }
    return true;
  }
  function clear() { for (var k = 0; k < MAX_FX; k++) fx[k].on = 0; for (k = 0; k < MAX_PART; k++) parts[k].on = 0; }
  function registerCharHd(charId, kind, partName) {
    if (!charId || !kind || !partName) return;
    CHAR_VFX_HD[charId + ':' + kind] = partName;
  }
  function registerCharHdMap(map) {
    if (!map || typeof map !== 'object') return;
    Object.keys(map).forEach(function (k) { CHAR_VFX_HD[k] = map[k]; });
  }
  // On-demand per-character VFX preloader (preloads active fighters' own parts + lightweight common sparks/smoke, NEVER all 437 at startup!)
  function preloadCharVfx(charIds) {
    var list = Array.isArray(charIds) ? charIds : (charIds ? [charIds] : []);
    var prefixes = {};
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item) continue;
      if (typeof item === 'string') {
        prefixes[item] = 1;
        if (item.slice(-1) !== '*') prefixes[item + '*'] = 1;
        else prefixes[item.slice(0, -1)] = 1;
      } else if (typeof item === 'object') {
        var d0 = item.def || item;
        if (d0.id) { prefixes[d0.id] = 1; prefixes[d0.id + '*'] = 1; }
        if (d0.awakenSpriteId) prefixes[d0.awakenSpriteId] = 1;
        if (item.formId) prefixes[item.formId] = 1;
      }
    }
    var toLoad = [];
    if (!_corePreloaded) {
      _corePreloaded = true;
      for (var ci = 0; ci < CORE_COMMON_HD.length; ci++) {
        var cp = CORE_COMMON_HD[ci];
        if (!preloadedPartSet[cp]) { preloadedPartSet[cp] = 1; toLoad.push(cp); }
      }
    }
    if (Object.keys(prefixes).length > 0) {
      var cvKeys = Object.keys(CHAR_VFX_HD);
      for (var j = 0; j < cvKeys.length; j++) {
        var ck = cvKeys[j], cv = CHAR_VFX_HD[ck];
        var colon = ck.indexOf(':');
        if (colon > 0) {
          var cid = ck.slice(0, colon);
          if (prefixes[cid] && typeof cv === 'string' && !preloadedPartSet[cv]) {
            preloadedPartSet[cv] = 1; toLoad.push(cv);
          }
        } else if (prefixes[ck] && cv && typeof cv === 'object') {
          var sub = Object.keys(cv);
          for (var s = 0; s < sub.length; s++) {
            var sv = cv[sub[s]];
            if (typeof sv === 'string' && !preloadedPartSet[sv]) { preloadedPartSet[sv] = 1; toLoad.push(sv); }
          }
        }
      }
    }
    if (!toLoad.length) return [];
    var V12 = root.V12;
    if (V12 && typeof V12.preload === 'function') {
      var v12Keys = [];
      for (var t = 0; t < toLoad.length; t++) {
        var key = 'vfx_hd/' + toLoad[t] + '.webp';
        if (!V12.has || V12.has(key)) v12Keys.push(key);
      }
      if (v12Keys.length) {
        try { V12.preload(v12Keys); } catch (e) {}
      }
    } else {
      for (var f = 0; f < toLoad.length; f++) hdImg(toLoad[f]);
    }
    return toLoad;
  }
  function preloadHdSafe(charIds) {
    return preloadCharVfx(charIds || []);
  }

  root.VFX_V12 = {
    spawn: spawn, update: update, draw: draw, drawProjectile: drawProjectile, clear: clear,
    has: function (k) { return !!resolve(k); }, kinds: function () { return Object.keys(D); }, aliases: function () { return Object.keys(REG); },
    register: function (alias, id) { if (D[id]) REG[alias] = id; },
    fighters: function (fn) { root.__fighters = fn; }, palette: PAL, charStyle: getCharStyle,
    CHAR_VFX_HD: CHAR_VFX_HD, SIGNATURE_HD: SIGNATURE_HD,
    resolveHdPart: function (charId, kind, fallbackName, fOwner) { return resolveHdPart(D[resolve(kind)] || null, { charId: charId, kind: kind, fOwner: fOwner || null }, fallbackName); },
    registerCharHd: registerCharHd, registerCharHdMap: registerCharHdMap,
    hasHdPart: function (name) { return !!hdImg(name); },
    hdParts: function () { return HD_NAMES.slice(); },
    preloadCharVfx: preloadCharVfx,
    preloadHd: preloadHdSafe,
    activeCount: function () { var n = 0; for (var k = 0; k < MAX_FX; k++) n += fx[k].on; return n; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
